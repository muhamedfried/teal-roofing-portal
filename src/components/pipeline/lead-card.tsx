"use client";

import Link from "next/link";
import { useDraggable } from "@dnd-kit/core";
import { daysSinceUpdate, isOverdue, needsClaimFollowUp } from "@/domain/rules/alerts";
import type { Lead } from "@/domain/types";
import { LeadTaskLines } from "@/components/tasks/pipeline-tasks";

export type CardDensity = "comfortable" | "compact";

type Props = {
  lead: Lead;
  now: Date;
  density: CardDensity;
  settled?: boolean;
  overlay?: boolean;
};

export function initials(name: string | null): string {
  if (!name) return "–";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");
}

/** Draggable wrapper used on the board. */
export function DraggableLeadCard(props: Props) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: props.lead.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      aria-roledescription="Lead card. Press space to pick up, arrow keys to move between statuses, space to drop."
      className={`touch-manipulation select-none rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-[#EBEFEF] ${isDragging ? "opacity-40" : ""}`}
    >
      <LeadCard {...props} />
    </div>
  );
}

export function LeadCard({ lead, now, density, settled, overlay }: Props) {
  const days = daysSinceUpdate(lead, now);
  const overdue = isOverdue(lead, now);
  const claimDue = needsClaimFollowUp(lead, now);
  const compact = density === "compact";
  const address = [lead.street, lead.city].filter(Boolean).join(", ");

  return (
    <article
      className={`group flex cursor-grab flex-col rounded-[10px] border transition-[box-shadow,transform] duration-150 ease-out active:cursor-grabbing ${compact ? "gap-1.5 p-2.5" : "gap-2 p-3"} ${
        overdue ? "border-[#F0B8AD] bg-[#FFF6F4] shadow-[inset_3px_0_0_#B42318]" : "border-line bg-surface"
      } ${
        overlay ? "rotate-[1.5deg] shadow-[0_12px_28px_rgba(15,26,28,.18)]" : "hover:-translate-y-px hover:shadow-[0_4px_14px_rgba(15,26,28,.08)]"
      } ${settled ? "animate-settle" : ""}`}
    >
      <div className="flex items-start gap-2">
        <Link
          href={`/ops/leads/${lead.number}`}
          className="min-w-0 flex-1 truncate text-sm font-semibold text-ink hover:text-brand-ink hover:underline"
          onPointerDown={(e) => e.stopPropagation()}
          draggable={false}
        >
          {lead.name}
        </Link>
        <span className="flex-none text-[11px] tabular-nums text-muted">{lead.number}</span>
      </div>

      {!compact && <p className={`truncate text-xs ${address ? "text-muted" : "text-[#8A5200]"}`}>{address || "Address needed"}</p>}

      <p className="truncate text-xs text-[#3E4C4F]">
        {lead.carrier ?? <span className="text-muted">No carrier yet</span>}
        {lead.claimNumber && <span className="text-muted"> · #{lead.claimNumber}</span>}
      </p>

      {lead.nextStep && !compact && (
        <p className="truncate rounded-md bg-[#F3F7F7] px-2 py-1 text-xs text-[#3E4C4F]" title={lead.nextStep}>
          <span className="font-semibold">Next:</span> {lead.nextStep}
        </p>
      )}

      {claimDue && <p className="rounded-md bg-[#FFF4E0] px-2 py-1 text-xs font-semibold text-[#8A5200]">Claim # follow-up due</p>}

      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#E4EAEA] text-[10px] font-bold" aria-hidden="true">
          {initials(lead.closer)}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-[#3E4C4F]">{lead.closer ?? "No closer"}</span>
        <span className={`text-xs tabular-nums ${overdue ? "font-semibold text-[#B42318]" : "text-muted"}`} title={`Last update ${days} day${days === 1 ? "" : "s"} ago (status change or activity)`}>
          {days === 0 ? "Today" : `${days}d`}
          {overdue && " · overdue"}
        </span>
      </div>

      <LeadTaskLines leadId={lead.id} now={now.getTime()} max={compact ? 1 : 2} />
    </article>
  );
}

export function LeadCardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-line bg-surface p-3" aria-hidden="true">
      <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#E9EEEE]" />
      <div className="h-3 w-5/6 animate-pulse rounded bg-[#EEF2F2]" />
      <div className="h-3 w-1/2 animate-pulse rounded bg-[#EEF2F2]" />
    </div>
  );
}
