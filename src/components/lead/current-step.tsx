"use client";

import { nextCloserStatus, STAGES, stageIndexOf, type CloserStatus } from "@/config/statuses";
import type { Lead } from "@/domain/types";
import { Placeholder } from "./lead-cards";

/**
 * Current step, as in the design. The checklist inside it is a placeholder
 * until checklists come back; moving to the next status already works.
 */
export function CurrentStep({ lead, onMove }: { lead: Lead; onMove: (to: CloserStatus) => void }) {
  const next = nextCloserStatus(lead.closerStatus);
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

      <div className="flex flex-wrap items-center gap-3 border-t border-[#EEF2F2] pt-3.5">
        <p className="min-w-[220px] flex-1 text-[13px] text-muted">
          {next
            ? `When this step is done, move it to ${next}.`
            : lead.closerStatus === "On Hold"
              ? "This job is on hold. Pick a status at the top to pick it back up."
              : lead.closerStatus === "Cancelled"
                ? "This job was cancelled."
                : "This job is finished."}
        </p>
        {next && (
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
