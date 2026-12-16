"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { stageOf, STAGES } from "@/config/workflow";
import { doneCount, isReady, missingRequirements } from "@/domain/rules/gating";
import { daysInStage, isOverdue } from "@/domain/rules/alerts";
import type { Job, Person } from "@/domain/types";
import { money } from "@/lib/format";

export type CardDensity = "comfortable" | "compact";

type Props = {
  job: Job;
  setter: Person | undefined;
  now: Date;
  canSeeMoney: boolean;
  density: CardDensity;
  shake?: boolean;
  settled?: boolean;
  overlay?: boolean;
};

/** Draggable wrapper used on the board. */
export function DraggableJobCard(props: Props) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: props.job.id, data: { job: props.job } });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      aria-roledescription="Job card. Press space to pick up, arrow keys to move, space to drop."
      className={`touch-manipulation select-none rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-[#EBEFEF] ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <JobCard {...props} />
    </div>
  );
}

export function JobCard({ job, setter, now, canSeeMoney, density, shake, settled, overlay }: Props) {
  const [showMissing, setShowMissing] = useState(false);
  const listId = useId();
  const stage = stageOf(job.stage);
  const ready = isReady(job);
  const { done, total } = doneCount(job);
  const missing = missingRequirements(job);
  const next = STAGES[stage.order + 1];
  const days = daysInStage(job, now);
  const overdue = isOverdue(job, now);
  const compact = density === "compact";

  return (
    <article
      className={`group flex cursor-grab flex-col rounded-[10px] border border-line bg-surface transition-[box-shadow,transform] duration-150 ease-out active:cursor-grabbing ${
        compact ? "gap-1.5 p-2.5" : "gap-2 p-3"
      } ${overlay ? "rotate-[1.5deg] shadow-[0_12px_28px_rgba(15,26,28,.18)]" : "hover:-translate-y-px hover:shadow-[0_4px_14px_rgba(15,26,28,.08)]"} ${
        shake ? "animate-nope" : settled ? "animate-settle" : ""
      } ${ready ? "" : "bg-[#FCFDFD]"}`}
    >
      <div className="flex items-start gap-2">
        <Link
          href={`/ops/jobs/${job.id}`}
          className="min-w-0 flex-1 truncate text-sm font-semibold text-ink hover:text-brand-ink hover:underline"
          onPointerDown={(e) => e.stopPropagation()}
          draggable={false}
        >
          {job.homeowner.name}
        </Link>
        {job.peril && <span className="flex-none rounded bg-[#EEF2F2] px-1.5 py-0.5 text-[11px] font-semibold text-[#3E4C4F]">{job.peril}</span>}
      </div>

      {!compact && (
        <p className="truncate text-xs text-muted">
          {[job.property.street, job.property.city].filter(Boolean).join(", ")}
        </p>
      )}

      <div className="flex items-center gap-1.5 text-xs text-[#3E4C4F]">
        <span className={`truncate ${job.carrier ? "" : "text-muted"}`}>{job.carrier ?? "No carrier yet"}</span>
        <span className="text-[#B8C4C5]">·</span>
        <span className="tabular-nums">{job.id}</span>
        {canSeeMoney && (
          <>
            <span className="text-[#B8C4C5]">·</span>
            <span className="font-medium tabular-nums">{money(job.rcvCents, { compact: true })}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-[#E4EAEA] text-[10px] font-bold" aria-hidden="true">
          {setter?.initials ?? "–"}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-[#3E4C4F]">{setter?.name ?? "No setter"}</span>
        <span className={`text-xs tabular-nums ${overdue ? "font-semibold text-[#B42318]" : "text-muted"}`} title={`${days} days in ${stage.name}`}>
          {days === 0 ? "Today" : `${days}d`}
          {overdue && " · overdue"}
        </span>
      </div>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => !ready && setShowMissing((v) => !v)}
        aria-expanded={ready ? undefined : showMissing}
        aria-controls={ready ? undefined : listId}
        className={`flex min-h-8 w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-semibold ${
          ready ? "cursor-grab bg-success-soft text-success" : "cursor-pointer bg-[#FFF4E0] text-[#8A5200] hover:bg-[#FFEDCC]"
        }`}
      >
        {ready ? (
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        ) : (
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        )}
        <span className="min-w-0 flex-1 truncate">{ready ? `Ready → ${next ? next.name : "Close job"}` : missing[0]?.label}</span>
        <span className="tabular-nums">
          {done}/{total}
        </span>
      </button>

      {!ready && showMissing && (
        <ul id={listId} className="flex flex-col gap-1 rounded-md border border-[#F5DDB0] bg-[#FFFBF2] px-2.5 py-2 text-xs text-[#6E4100]">
          <li className="font-semibold">Still needed before {next?.name ?? "closing"}:</li>
          {missing.map((m) => (
            <li key={m.key} className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" aria-hidden="true" />
              {m.label}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function JobCardSkeleton() {
  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-line bg-surface p-3" aria-hidden="true">
      <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#E9EEEE]" />
      <div className="h-3 w-5/6 animate-pulse rounded bg-[#EEF2F2]" />
      <div className="h-3 w-1/2 animate-pulse rounded bg-[#EEF2F2]" />
      <div className="h-7 w-full animate-pulse rounded-md bg-[#EEF2F2]" />
    </div>
  );
}
