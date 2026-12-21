"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { invoicesApi, type Invoice, type InvoiceKind } from "@/data/invoices";
import type { Lead } from "@/domain/types";
import { useLeads } from "@/components/leads/leads-provider";
import { createClient } from "@/lib/supabase/client";

/** A job's invoices. Owners and ops get the full list; everyone else only learns which kinds exist. */
export function useInvoices(lead: Lead | null) {
  const { viewer } = useLeads();
  const canInvoice = viewer.role === "owner" || viewer.role === "ops";
  const [sb] = useState(createClient);
  const api = useMemo(() => invoicesApi(sb), [sb]);
  const [list, setList] = useState<Invoice[]>([]);
  const [kinds, setKinds] = useState<{ kind: InvoiceKind; number: string }[]>([]);
  const [attempt, setAttempt] = useState(0);
  const leadId = lead?.id ?? null;
  const status = lead?.closerStatus ?? null;

  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    api.kinds(leadId).then((k) => !cancelled && setKinds(k), () => {});
    if (canInvoice) api.list(leadId).then((l) => !cancelled && setList(l), () => {});
    return () => {
      cancelled = true;
    };
    // The status is a dependency on purpose: a move elsewhere can follow a new invoice.
  }, [api, leadId, canInvoice, attempt, status]);

  // Owners and ops see invoices made by someone else appear right away.
  useEffect(() => {
    if (!leadId || !canInvoice) return;
    const channel = sb
      .channel(`invoices-${leadId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "invoices", filter: `lead_id=eq.${leadId}` }, () => setAttempt((n) => n + 1))
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [sb, leadId, canInvoice]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const has = useCallback((kind: InvoiceKind) => kinds.some((k) => k.kind === kind) || list.some((i) => i.kind === kind && i.filePath), [kinds, list]);

  return { api, canInvoice, list, kinds, has, reload };
}

export type InvoicesState = ReturnType<typeof useInvoices>;
