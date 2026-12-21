import type { SupabaseClient } from "@supabase/supabase-js";
import type { CloserStatus } from "@/config/statuses";

/**
 * Invoices: a deposit invoice at Approved/Scope Review and a final invoice at Installed.
 * Only owners and ops can read them (amounts and PDFs). Everyone who can see a job
 * can ask which kinds exist, so the lock on moving the job makes sense to them.
 */

export type InvoiceKind = "deposit" | "final" | "walkthrough";

/** Short name of each kind, for badges ("Final") and sentences ("the final invoice"). */
export const INVOICE_KIND_NAME: Record<InvoiceKind, string> = { deposit: "Deposit", final: "Final", walkthrough: "Walkthrough" };
export type InvoiceItem = { description: string; amount: number };

export type Invoice = {
  id: string;
  leadId: string;
  kind: InvoiceKind;
  number: string;
  title: string;
  date: string; // YYYY-MM-DD
  terms: string;
  items: InvoiceItem[];
  total: number;
  filePath: string | null;
  fileSize: number | null;
  createdByName: string;
  createdAt: string;
  /** Short-lived download link, when the PDF exists. */
  url?: string;
};

export type InvoiceRow = {
  id: string;
  lead_id: string;
  kind: InvoiceKind;
  number: string;
  title: string;
  invoice_date: string;
  terms: string;
  items: { description: string; amount: number | string }[];
  total: number | string;
  file_path: string | null;
  file_size: number | null;
  created_by_name: string;
  created_at: string;
};

export function toInvoice(r: InvoiceRow): Invoice {
  return {
    id: r.id,
    leadId: r.lead_id,
    kind: r.kind,
    number: r.number,
    title: r.title,
    date: r.invoice_date,
    terms: r.terms,
    items: (r.items ?? []).map((i) => ({ description: i.description, amount: Number(i.amount) })),
    total: Number(r.total),
    filePath: r.file_path,
    fileSize: r.file_size,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
  };
}

/** Where each invoice is due, and what it's called by default. */
export const INVOICE_STEPS: { status: CloserStatus; kind: InvoiceKind; label: string; title: string }[] = [
  { status: "Approved/Scope Review", kind: "deposit", label: "Deposit invoice", title: "Deposit" },
  { status: "Installed", kind: "final", label: "Final invoice", title: "Final payment" },
  { status: "Final Walkthrough", kind: "walkthrough", label: "Walkthrough invoice", title: "Final walkthrough" },
];

export function invoiceStepFor(status: CloserStatus | null) {
  return INVOICE_STEPS.find((s) => s.status === status) ?? null;
}

/** Cents-safe sum. */
export function sumItems(items: { amount: number }[]): number {
  return Math.round(items.reduce((t, i) => t + Math.round((Number.isFinite(i.amount) ? i.amount : 0) * 100), 0)) / 100;
}

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** $21,938.53 and, for payments and credits, ($10,969.26) like the sample invoice. */
export function money(n: number): string {
  return n < 0 ? `(${USD.format(-n)})` : USD.format(n);
}

/** "12,345.6" / "$1,000" / "(500)" / "-500" → number; null if it isn't one. */
export function parseMoney(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const negative = /^\(.*\)$/.test(t) || t.startsWith("-");
  const digits = t.replace(/[()$,\s-]/g, "");
  if (!/^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(digits)) return null;
  const n = Number(digits);
  return negative ? -n : n;
}

/** 2026-12-03 → 12/03/2026, as on the sample. */
export function usDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${m}/${d}/${y}`;
}

export const BUCKET = "invoices";

export function invoicesApi(sb: SupabaseClient) {
  return {
    /** Owner and ops only; others get an empty list. */
    async list(leadId: string): Promise<Invoice[]> {
      const { data, error } = await sb.from("invoices").select("*").eq("lead_id", leadId).order("created_at", { ascending: false });
      if (error) throw error;
      const list = (data as InvoiceRow[]).map(toInvoice);
      const paths = list.map((i) => i.filePath).filter((p): p is string => Boolean(p));
      if (paths.length) {
        const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
        const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
        for (const i of list) if (i.filePath) i.url = byPath.get(i.filePath) ?? undefined;
      }
      return list;
    },

    /** Which invoices exist (no amounts). Anyone who can see the job. */
    async kinds(leadId: string): Promise<{ kind: InvoiceKind; number: string }[]> {
      const { data, error } = await sb.rpc("lead_invoice_kinds", { p_lead: leadId });
      if (error) throw error;
      return (data as { kind: InvoiceKind; number: string }[]) ?? [];
    },

    /** Saves the invoice, uploads its PDF, then attaches it (which unlocks the next status). */
    async create(
      leadId: string,
      input: { kind: InvoiceKind; title: string; date: string; terms: string; items: InvoiceItem[] },
      makePdf: (inv: Invoice) => Promise<Uint8Array>,
    ): Promise<Invoice> {
      const { data, error } = await sb.rpc("create_invoice", {
        p_lead: leadId,
        p_kind: input.kind,
        p_title: input.title,
        p_date: input.date,
        p_terms: input.terms,
        p_items: input.items,
      });
      if (error) throw new Error(error.message);
      const inv = toInvoice(data as InvoiceRow);
      const bytes = await makePdf(inv);
      const path = `${leadId}/${inv.number}.pdf`;
      const up = await sb.storage.from(BUCKET).upload(path, new Blob([bytes as BlobPart], { type: "application/pdf" }), {
        contentType: "application/pdf",
        upsert: false,
      });
      if (up.error) throw new Error(`The invoice was saved as ${inv.number}, but the PDF didn't upload. ${up.error.message}`);
      const att = await sb.rpc("attach_invoice_pdf", { p_invoice: inv.id, p_path: path, p_size: bytes.byteLength });
      if (att.error) throw new Error(att.error.message);
      return toInvoice(att.data as InvoiceRow);
    },
  };
}

export type InvoicesApi = ReturnType<typeof invoicesApi>;
