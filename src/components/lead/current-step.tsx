"use client";

import { nextCloserStatus, STAGES, stageIndexOf, type CloserStatus } from "@/config/statuses";
import { invoiceStepFor } from "@/data/invoices";
import type { Lead, LeadEdit } from "@/domain/types";
import { COLOR_STEPS, ColorsBox, colorsKey } from "./colors-box";
import { Placeholder } from "./lead-cards";
import type { InvoicesState } from "./use-invoices";

/**
 * Current step, as in the design. The checklist inside it is a placeholder
 * until checklists come back; moving to the next status already works.
 */
export function CurrentStep({
  lead,
  onMove,
  invoices,
  onInvoice,
  onSave,
}: {
  lead: Lead;
  onMove: (to: CloserStatus) => void;
  invoices: InvoicesState;
  onInvoice: () => void;
  /** Saves details shown in this card (the colors). */
  onSave: (edit: LeadEdit) => Promise<boolean>;
}) {
  const next = nextCloserStatus(lead.closerStatus);
  // Supplement needs the deposit invoice and Installed the final one before the job moves on.
  const step = invoiceStepFor(lead.closerStatus);
  const invoiced = step ? invoices.has(step.kind) : true;
  const made = step ? invoices.kinds.filter((k) => k.kind === step.kind).map((k) => k.number) : [];
  const stage = STAGES[Math.min(stageIndexOf(lead.closerStatus), STAGES.length - 1)];

  return (
    <section aria-labelledby="step-title" className="flex flex-col gap-4 rounded-xl border-2 border-brand bg-surface px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-[220px] flex-1">
          <p className="text-xs font-semibold uppercase tracking-[.05em] text-brand-ink">Current step</p>
          <h2 id="step-title" className="mt-0.5 text-lg font-bold">
            {lead.closerStatus ?? "Not signed yet"} <span className="text-sm font-medium text-muted">· Next: {next ?? "Close job"}</span>
          </h2>
        </div>
        <span className="rounded-full bg-[#EEF2F2] px-3 py-1 text-[13px] font-semibold text-muted">{stage.name}</span>
      </div>

      <Placeholder title="Step checklist · coming soon">
        The checklist for each step (claim #, adjuster meeting, Xactimate, shingle color, 50% of RCV…) will show here.
      </Placeholder>

      {lead.closerStatus && COLOR_STEPS.includes(lead.closerStatus) && <ColorsBox key={colorsKey(lead)} lead={lead} onSave={onSave} />}

      {step && (
        <div
          className={`flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 ${invoiced ? "border-[#CDEBD8] bg-[#F1FAF4]" : "border-[#F3D9B1] bg-[#FFF6E8]"}`}
        >
          <span aria-hidden="true" className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${invoiced ? "bg-[#DDF3E5] text-[#16A34A]" : "bg-[#FDECD3] text-[#B45309]"}`}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              {invoiced ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v10H6z" />}
            </svg>
          </span>
          <div className="min-w-[200px] flex-1">
            <p className={`text-[13px] font-semibold ${invoiced ? "text-[#14532D]" : "text-[#6E3B00]"}`}>
              {invoiced ? `${step.label} made${made.length ? ` · ${made.join(", ")}` : ""}` : `${step.label} needed`}
            </p>
            <p className={`text-xs ${invoiced ? "text-[#3F6B4E]" : "text-[#8A5A1F]"}`}>
              {invoiced
                ? "It's in this job's files under Invoices."
                : invoices.canInvoice
                  ? `Make it to move this job on${next ? ` to ${next}` : ""}.`
                  : `Ops needs to make it before this job can move on${next ? ` to ${next}` : ""}.`}
            </p>
          </div>
          {invoices.canInvoice && (
            <button
              type="button"
              onClick={onInvoice}
              className={
                invoiced
                  ? "h-10 rounded-lg border border-line-strong bg-surface px-4 text-[13px] font-semibold hover:bg-canvas"
                  : "h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover"
              }
            >
              {invoiced ? "Make another invoice" : `Make ${step.kind} invoice`}
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-[#EEF2F2] pt-3.5">
        <p className="min-w-[220px] flex-1 text-[13px] text-muted">
          {!invoiced
            ? `Locked until the ${step?.kind} invoice is made.`
            : next
            ? `When this step is done, move it to ${next}.`
            : lead.closerStatus === "On Hold"
              ? "This job is on hold. Pick a status at the top to pick it back up."
              : lead.closerStatus === "Cancelled"
                ? "This job was cancelled."
                : "This job is finished."}
        </p>
        {next && invoiced && (
          <button
            type="button"
            onClick={() => onMove(next)}
            className="flex h-11 items-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white transition-[background-color] duration-150 ease-out hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            Move to {next}
          </button>
        )}
      </div>
    </section>
  );
}
