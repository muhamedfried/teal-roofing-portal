"use client";

import { useEffect, useId, useRef, useState } from "react";
import { COMPANY, COMPANY_INFO } from "@/config/company";
import { INVOICE_KIND_NAME, INVOICE_STEPS, money, parseMoney, sumItems, type Invoice, type InvoiceKind } from "@/data/invoices";
import type { Lead } from "@/domain/types";
import { addressLines, buildInvoicePdf } from "@/lib/invoice-pdf";
import { useLeads } from "@/components/leads/leads-provider";
import type { InvoicesState } from "./use-invoices";

type Row = { key: number; description: string; amount: string };

function today(): string {
  // The office is in Kansas City; the date on the invoice is theirs.
  return new Intl.DateTimeFormat("en-CA", { timeZone: COMPANY.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function startingRows(kind: InvoiceKind, invoices: Invoice[]): Row[] {
  if (kind === "deposit") return [{ key: 1, description: "Roof replacement - deposit", amount: "" }];
  const rows: Row[] = [{ key: 1, description: "Roof replacement - job total", amount: "" }];
  // Later invoices start by crediting the earlier ones (deposit, then final); edit or remove any that wasn't paid.
  const earlier = INVOICE_STEPS.slice(0, INVOICE_STEPS.findIndex((s) => s.kind === kind)).map((s) => s.kind);
  invoices
    .filter((i) => earlier.includes(i.kind) && i.filePath)
    .sort((a, b) => earlier.indexOf(a.kind) - earlier.indexOf(b.kind) || a.number.localeCompare(b.number, undefined, { numeric: true }))
    .forEach((d, n) =>
      rows.push({ key: 2 + n, description: `Paid (${INVOICE_KIND_NAME[d.kind].toLowerCase()} invoice ${d.number})`, amount: (-d.total).toFixed(2) }),
    );
  return rows;
}

const fileName = (inv: Invoice, lead: Lead) => `Invoice ${inv.number} ${lead.name}`.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() + ".pdf";

/**
 * The invoice form: lines (payments as negatives), live totals, then "Generate PDF",
 * which saves it, makes the PDF in the sample's layout, and files it under Invoices.
 */
export function InvoiceDialog({
  lead,
  kind,
  defaultTitle,
  invoices,
  onClose,
}: {
  lead: Lead;
  kind: InvoiceKind;
  defaultTitle: string;
  invoices: InvoicesState;
  onClose: () => void;
}) {
  const { notify } = useLeads();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [title, setTitle] = useState(defaultTitle);
  const [date, setDate] = useState(today);
  const [terms, setTerms] = useState("Upon Receipt");
  const [rows, setRows] = useState<Row[]>(() => startingRows(kind, invoices.list));
  const [nextKey, setNextKey] = useState(100);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ inv: Invoice; url: string } | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Free the in-memory PDF link when the dialog goes away.
  useEffect(
    () => () => {
      if (done) URL.revokeObjectURL(done.url);
    },
    [done],
  );

  const parsed = rows.map((r) => ({ ...r, value: parseMoney(r.amount) }));
  const total = sumItems(parsed.map((r) => ({ amount: r.value ?? 0 })));
  const problems = [
    ...(rows.length === 0 ? ["Add at least one line."] : []),
    ...(parsed.some((r) => !r.description.trim()) ? ["Every line needs a description."] : []),
    ...(parsed.some((r) => r.value === null) ? ["Every line needs an amount, like 9500 or -500."] : []),
    ...(!title.trim() ? ["Give the invoice a name."] : []),
    ...(!date ? ["Pick the invoice date."] : []),
  ];
  const address = addressLines(lead);

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = (payment: boolean) => {
    setRows((rs) => [...rs, { key: nextKey, description: payment ? "Paid" : "", amount: payment ? "-" : "" }]);
    setNextKey((k) => k + 1);
    requestAnimationFrame(() => document.getElementById(`${uid}-d-${nextKey}`)?.focus());
  };

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (problems.length || saving) return;
    setSaving(true);
    setError(null);
    let bytes: Uint8Array | null = null;
    try {
      const logo = await fetch(COMPANY_INFO.logo)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
      const inv = await invoices.api.create(
        lead.id,
        { kind, title: title.trim(), date, terms: terms.trim(), items: parsed.map((r) => ({ description: r.description.trim(), amount: r.value ?? 0 })) },
        async (saved) => {
          bytes = await buildInvoicePdf({
            company: COMPANY_INFO,
            logoPng: logo,
            invoice: saved,
            job: lead,
          });
          return bytes;
        },
      );
      const url = URL.createObjectURL(new Blob([bytes! as BlobPart], { type: "application/pdf" }));
      setDone({ inv, url });
      invoices.reload();
      notify({ tone: "default", title: `Invoice ${inv.number} is ready`, body: "It's saved in the job's files under Invoices." });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The invoice didn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const field = "h-10 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink focus-visible:ring-2 focus-visible:ring-brand";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${uid}-title`}
      onClose={onClose}
      className="m-auto max-h-[92dvh] w-[min(760px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-line p-0 shadow-[0_20px_50px_rgba(15,26,28,.25)] backdrop:bg-ink/40"
    >
      {done ? (
        <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E7F6EC] text-[#16A34A]" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <h3 id={`${uid}-title`} className="text-lg font-bold">
            Invoice {done.inv.number} is ready
          </h3>
          <p className="max-w-[420px] text-[13px] text-muted">
            {money(done.inv.total)} balance due. It&apos;s saved in this job&apos;s files under <b className="text-ink">Invoices</b>
            {`, and the job can now move past ${INVOICE_STEPS.find((s) => s.kind === kind)?.status ?? "this step"}.`}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <a href={done.url} download={fileName(done.inv, lead)} className="flex h-11 items-center rounded-lg bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-hover">
              Download PDF
            </a>
            <a href={done.url} target="_blank" rel="noreferrer" className="flex h-11 items-center rounded-lg border border-line-strong px-4 text-[13px] font-semibold hover:bg-canvas">
              Open
            </a>
            <button type="button" onClick={() => dialogRef.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas">
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={generate} className="flex flex-col gap-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 id={`${uid}-title`} className="text-lg font-bold">
                {INVOICE_KIND_NAME[kind]} invoice · {lead.name}
              </h3>
              <p className="text-[13px] text-muted">
                {lead.number}
                {address.length ? ` · ${address.join(", ")}` : ""}
              </p>
            </div>
            <span className="rounded-full bg-[#EEF2F2] px-2.5 py-1 text-xs font-semibold text-[#3E4C4F]">Number is given when you generate it</span>
          </div>

          {!address.length && (
            <p role="alert" className="rounded-lg border border-[#F3D9B1] bg-[#FFF6E8] px-3 py-2 text-[13px] text-[#6E3B00]">
              This job has no address yet, so the invoice won&apos;t show one. Close this, add it with <b>Edit</b>, then come back.
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Invoice name
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required className={field} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Invoice date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={field} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Terms
              <input value={terms} onChange={(e) => setTerms(e.target.value)} maxLength={120} className={field} />
            </label>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[.05em] text-muted">What they pay for</legend>
            <div className="hidden grid-cols-[minmax(0,1fr)_150px_40px] gap-2 px-0.5 text-xs text-muted sm:grid">
              <span>Description</span>
              <span className="text-right">Amount</span>
              <span />
            </div>
            <ul className="flex flex-col gap-2">
              {parsed.map((r, i) => (
                <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_120px_40px] gap-2 sm:grid-cols-[minmax(0,1fr)_150px_40px]">
                  <label className="sr-only" htmlFor={`${uid}-d-${r.key}`}>
                    Line {i + 1} description
                  </label>
                  <input
                    id={`${uid}-d-${r.key}`}
                    value={r.description}
                    onChange={(e) => update(r.key, { description: e.target.value })}
                    maxLength={200}
                    placeholder="e.g. Roof replacement, full plywood, 3 exterior lights"
                    className={field}
                  />
                  <label className="sr-only" htmlFor={`${uid}-a-${r.key}`}>
                    Line {i + 1} amount
                  </label>
                  <input
                    id={`${uid}-a-${r.key}`}
                    value={r.amount}
                    inputMode="decimal"
                    onChange={(e) => update(r.key, { amount: e.target.value })}
                    onBlur={() => r.value !== null && update(r.key, { amount: r.value.toFixed(2) })}
                    placeholder="0.00"
                    aria-invalid={r.amount.trim() !== "" && r.value === null}
                    className={`${field} text-right tabular-nums ${r.value !== null && r.value < 0 ? "text-[#B42318]" : ""} ${r.amount.trim() !== "" && r.value === null ? "border-danger" : ""}`}
                  />
                  <button
                    type="button"
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    aria-label={`Remove line ${i + 1}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-danger-ink"
                  >
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => add(false)} className="h-9 rounded-lg border border-line-strong px-3 text-[13px] font-semibold hover:bg-canvas">
                + Add line
              </button>
              <button type="button" onClick={() => add(true)} className="h-9 rounded-lg border border-line-strong px-3 text-[13px] font-semibold hover:bg-canvas">
                + Add payment or credit
              </button>
            </div>
            <p className="text-xs text-muted">Payments and credits are negative amounts (type -500). They print in brackets, like ($500.00).</p>
          </fieldset>

          <dl className="ml-auto grid w-full max-w-[320px] grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-lg bg-[#F5F7F7] px-4 py-3 text-[13px]">
            <dt className="text-muted">Subtotal</dt>
            <dd className="text-right tabular-nums">{money(total)}</dd>
            <dt className="font-semibold">Grand total</dt>
            <dd className="text-right font-semibold tabular-nums">{money(total)}</dd>
            <dt className="font-bold">Balance due</dt>
            <dd className={`text-right font-bold tabular-nums ${total < 0 ? "text-[#B42318]" : ""}`}>{money(total)}</dd>
          </dl>

          <p className="text-xs text-muted">
            Bills <b className="text-ink">{lead.name}</b>. On the PDF:{" "}
            {COMPANY_INFO.owners.map((o, i) => (
              <span key={o.email}>
                {i > 0 && " and "}
                <b className="text-ink">{o.name}</b> ({o.phone}, {o.email})
              </span>
            ))}
            .
          </p>

          {(error || (problems.length > 0 && rows.some((r) => r.amount || r.description))) && (
            <p role="alert" className="rounded-lg border border-[#F5C2B8] bg-danger-soft px-3 py-2 text-[13px] text-danger-ink">
              {error ?? problems[0]}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-[#EEF2F2] pt-3">
            <button type="button" onClick={() => dialogRef.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas">
              Cancel
            </button>
            <button type="submit" disabled={saving || problems.length > 0} className="h-11 rounded-lg bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
              {saving ? "Generating…" : "Generate PDF"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
