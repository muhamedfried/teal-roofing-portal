"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CLOSER_STATUSES, STAGES, stageIndexOf, type CloserStatus } from "@/config/statuses";
import type { Lead, LeadEdit } from "@/domain/types";
import { useLeads } from "@/components/leads/leads-provider";
import { CurrentStep } from "./current-step";
import { AlertsCard, ClaimChain, EstimateCard, FinancialsCard, InsuranceCard } from "./lead-cards";
import { FilesCard } from "./files-card";
import { NotesActivity } from "./notes-card";
import { EditDetailsDialog } from "./details-card";
import { InvoiceDialog } from "./invoice-dialog";
import { useInvoices } from "./use-invoices";
import { invoiceStepFor } from "@/data/invoices";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { alertsFor } from "@/domain/rules/alerts";
import { TasksCard } from "@/components/tasks/tasks-card";
import { columnNeighbors, savedSortKey, type SortKey } from "@/components/pipeline/column-order";

export function LeadProfile({ number }: { number: string }) {
  const { leads, api, replaceLead, moveLead, notify } = useLeads();
  const fromList = leads.find((l) => l.number === number) ?? null;
  const [fresh, setFresh] = useState<Lead | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [editing, setEditing] = useState(false);
  const [invoicing, setInvoicing] = useState(false);
  // The status lives in the shared list (so a move, or its Undo, shows here and on the board at once).
  const lead = fresh && fromList ? { ...fresh, ...pickStatus(fromList) } : (fresh ?? fromList);
  const invoices = useInvoices(lead);

  // Always read the latest copy (with links to open files), even if the list already has one.
  useEffect(() => {
    let cancelled = false;
    api.get(number).then(
      (l) => {
        if (cancelled) return;
        setFresh(l);
        setState(l ? "ready" : "missing");
      },
      () => !cancelled && setState("error"),
    );
    return () => {
      cancelled = true;
    };
  }, [api, number]);

  const apply = (l: Lead) => {
    setFresh(l);
    replaceLead(l);
  };

  /** Saves a change; returns false (and says why) if it didn't save. */
  const save = async (edit: LeadEdit, success?: string): Promise<boolean> => {
    if (!lead) return false;
    try {
      apply(await api.update(lead.id, edit));
      if (success) notify({ tone: "default", title: success });
      return true;
    } catch (e) {
      notify({ tone: "error", title: "That didn't save", body: e instanceof Error ? e.message : "Try again." });
      return false;
    }
  };

  const setStatus = (to: CloserStatus | null) => {
    if (!lead) return;
    if (to && lead.closerStatus) {
      moveLead(lead.id, to); // same as dragging on the board, with Undo
    } else {
      void save({ closerStatus: to }, to ? `Moved to ${to}` : "Taken off the closer board");
    }
  };

  if (state === "missing" && !lead) {
    return (
      <Shell number={number}>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <p className="font-semibold">No lead with number {number}.</p>
          <p className="text-[13px] text-muted">The link may be wrong, or you may not have access to it.</p>
          <Link href="/ops/pipeline" className="rounded-lg bg-brand px-4 py-2.5 text-[13px] font-semibold text-white">
            Back to Pipeline
          </Link>
        </div>
      </Shell>
    );
  }
  if (state === "error" && !lead) {
    return (
      <Shell number={number}>
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <p className="font-semibold">We couldn&apos;t load this lead.</p>
          <button type="button" onClick={() => window.location.reload()} className="h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white">
            Try again
          </button>
        </div>
      </Shell>
    );
  }
  if (!lead) return <ProfileSkeleton number={number} />;

  const stage = STAGES[Math.min(stageIndexOf(lead.closerStatus), STAGES.length - 1)];
  const statusLabel = lead.closerStatus ?? lead.setterStatus;
  const phoneDigits = (lead.phone ?? "").replace(/\D/g, "").slice(-10);
  const address = [lead.street, lead.city, [lead.state, lead.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <Shell number={number} stageName={statusLabel} lead={lead}>
      {/* Header */}
      <section aria-label="Homeowner" className="flex flex-col gap-4 rounded-xl border border-line bg-surface px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex min-w-[260px] flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold">{lead.name}</h1>
              <span className="flex items-center gap-1.5 rounded-full bg-[#EEF2F2] px-2.5 py-1 text-xs font-semibold">
                <span className="h-2 w-2 rounded-full" style={{ background: stage.color }} aria-hidden="true" />
                {statusLabel}
              </span>
              <span className="rounded-full bg-[#EEF2F2] px-2.5 py-1 text-xs font-semibold text-[#3E4C4F]">Insurance</span>
            </div>
            <p className="text-muted">
              {address || <span className="text-[#8A5200]">Address needed</span>} · {lead.number}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[13px] text-muted">
              Status
              <select
                value={lead.closerStatus ?? ""}
                onChange={(e) => setStatus((e.target.value || null) as CloserStatus | null)}
                className="h-11 rounded-lg border border-line-strong bg-surface px-2.5 text-[13px] font-medium text-ink focus-visible:ring-2 focus-visible:ring-brand"
              >
                {!lead.closerStatus && <option value="">Not signed yet</option>}
                {CLOSER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                    {s === lead.closerStatus ? " (current)" : ""}
                  </option>
                ))}
              </select>
            </label>
            {phoneDigits && (
              <>
                <a href={`tel:+1${phoneDigits}`} className="flex h-11 items-center gap-1.5 rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold text-ink hover:bg-canvas">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
                  </svg>
                  Call
                </a>
                <a href={`sms:+1${phoneDigits}`} className="flex h-11 items-center gap-1.5 rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold text-ink hover:bg-canvas">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                  Text
                </a>
              </>
            )}
            <button type="button" onClick={() => setEditing(true)} className="flex h-11 items-center gap-1.5 rounded-lg border border-line-strong px-3.5 text-[13px] font-semibold text-ink hover:bg-canvas">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
              Edit
            </button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5 border-t border-[#EEF2F2] pt-4 text-[13px] sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Phone">
            {phoneDigits ? (
              <a href={`tel:+1${phoneDigits}`} className="hover:text-brand-ink hover:underline">
                {lead.phone}
              </a>
            ) : (
              <span className="font-normal text-muted">Not on file</span>
            )}
          </Field>
          <Field label="Email">
            {lead.email ? (
              <a href={`mailto:${lead.email}`} title={lead.email} className="block truncate hover:text-brand-ink hover:underline">
                {lead.email}
              </a>
            ) : (
              <span className="font-normal text-muted">Not on file</span>
            )}
          </Field>
          <Field label="Setter">{lead.setter ?? "—"}</Field>
          <Field label="Closer">{lead.closer ?? "—"}</Field>
          <Field label="Lead source">{lead.leadSource ?? "—"}</Field>
          <Field label="Roof">
            <span className="font-normal text-muted">Not measured yet</span>
          </Field>
          {lead.nextStep && <Field label="Next step">{lead.nextStep}</Field>}
          <Field label="Setter status">{lead.setterStatus}</Field>
          {lead.photosUrl && (
            <Field label="Photos">
              <a href={lead.photosUrl} target="_blank" rel="noreferrer" className="text-brand-ink hover:underline">
                Open in CompanyCam ↗
              </a>
            </Field>
          )}
        </dl>
      </section>

      <ClaimChain lead={lead} />

      {/* Two columns from 1024px wide, like the design. On narrower screens notes come first so nobody scrolls for them. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="lg:hidden">
            <NotesActivity lead={lead} onChange={apply} />
          </div>
          <CurrentStep lead={lead} onMove={(to) => setStatus(to)} invoices={invoices} onInvoice={() => setInvoicing(true)} onSave={(edit) => save(edit, "Colors saved")} />
          <EstimateCard />
          <FilesCard lead={lead} onChange={apply} invoices={invoices} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <TasksCard lead={lead} />
          <InsuranceCard lead={lead} onEdit={() => setEditing(true)} />
          <FinancialsCard />
          <AlertsCard lead={lead} />
          <div className="hidden lg:block">
            <NotesActivity lead={lead} onChange={apply} />
          </div>
        </div>
      </div>

      {editing && <EditDetailsDialog lead={lead} onClose={() => setEditing(false)} onSave={(edit) => save(edit, "Saved")} />}
      {invoicing && invoiceStepFor(lead.closerStatus) && (
        <InvoiceDialog
          lead={lead}
          kind={invoiceStepFor(lead.closerStatus)!.kind}
          defaultTitle={invoiceStepFor(lead.closerStatus)!.title}
          invoices={invoices}
          onClose={() => setInvoicing(false)}
        />
      )}
    </Shell>
  );
}

function pickStatus(l: Lead): Pick<Lead, "closerStatus" | "closerStatusChangedAt"> {
  return { closerStatus: l.closerStatus, closerStatusChangedAt: l.closerStatusChangedAt };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

function Shell({ number, stageName, lead, children }: { number: string; stageName?: string; lead?: Lead; children: React.ReactNode }) {
  return (
    <main className="flex flex-col gap-4 px-5 pb-12 pt-5 sm:px-7">
      <div className="flex items-center gap-3">
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1 text-[13px] text-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/ops/pipeline" className="font-medium text-brand-ink hover:underline">
                Pipeline
              </Link>
            </li>
            {stageName && (
              <>
                <li aria-hidden="true">/</li>
                <li>{stageName}</li>
              </>
            )}
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-ink">
              {number}
            </li>
          </ol>
        </nav>
        {lead && <LeadPager lead={lead} />}
        <ShellBell />
      </div>
      {children}
    </main>
  );
}

/** Previous / next lead in the same Pipeline column, in the board's order. Greyed out at either end. */
function LeadPager({ lead }: { lead: Lead }) {
  const { leads, now } = useLeads();
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  useEffect(() => {
    const t = setTimeout(() => setSortKey(savedSortKey()), 0);
    return () => clearTimeout(t);
  }, []);
  const { prev, next, position, total, column } = useMemo(() => columnNeighbors(leads, lead, sortKey, now), [leads, lead, sortKey, now]);

  const btn = "flex h-10 w-10 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink focus-visible:ring-2 focus-visible:ring-brand";
  const off = "flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-lg border border-line bg-canvas text-[#B8C2C3]";
  const arrow = (d: string) => (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );

  return (
    <nav aria-label={`Leads in ${column}`} className="flex items-center gap-1.5">
      <span className="hidden whitespace-nowrap text-[12px] tabular-nums text-muted sm:inline" title={`Position in ${column}, in the Pipeline's sort order`}>
        {position} of {total} in {column}
      </span>
      {prev ? (
        <Link href={`/ops/leads/${prev.number}`} className={`${btn} hover:bg-canvas`} aria-label={`Previous lead: ${prev.name}`} title={`Previous: ${prev.name}`}>
          {arrow("m15 18-6-6 6-6")}
        </Link>
      ) : (
        <button type="button" disabled className={off} aria-label="No previous lead in this column">
          {arrow("m15 18-6-6 6-6")}
        </button>
      )}
      {next ? (
        <Link href={`/ops/leads/${next.number}`} className={`${btn} hover:bg-canvas`} aria-label={`Next lead: ${next.name}`} title={`Next: ${next.name}`}>
          {arrow("m9 18 6-6-6-6")}
        </Link>
      ) : (
        <button type="button" disabled className={off} aria-label="No next lead in this column">
          {arrow("m9 18 6-6-6-6")}
        </button>
      )}
    </nav>
  );
}

function ShellBell() {
  const { leads, now, loading } = useLeads();
  return <NotificationBell alertCount={loading ? 0 : alertsFor(leads, now).length} />;
}

function ProfileSkeleton({ number }: { number: string }) {
  const block = "animate-pulse rounded-xl border border-line bg-surface";
  return (
    <Shell number={number}>
      <div aria-busy="true" aria-label="Loading lead" className="flex flex-col gap-4">
        <div className={`${block} h-40`} />
        <div className={`${block} h-28`} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className={`${block} h-96`} />
          <div className={`${block} h-96`} />
        </div>
      </div>
    </Shell>
  );
}
