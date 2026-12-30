"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dueLabel, taskState, type Task } from "@/data/tasks";

/** The current time, ticking every 30 seconds so a task turns red as soon as it's past due. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** One task: a round check box, the title and description, and when it's due (red once it's past due). */
export function TaskItem({
  task,
  now,
  onToggle,
  onEdit,
  showLead = false,
}: {
  task: Task;
  now: number;
  onToggle: () => void;
  onEdit: () => void;
  /** On the Tasks page: which lead it's for, with a link. */
  showLead?: boolean;
}) {
  const state = taskState(task, now);
  const done = state === "done";

  return (
    <li className={`group flex items-start gap-3 rounded-lg border px-3 py-2.5 ${state === "overdue" ? "border-[#F3C7BF] bg-[#FFF8F6]" : "border-line bg-surface"}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
        onClick={onToggle}
        className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 ${
          done ? "border-brand bg-brand text-white" : state === "overdue" ? "border-danger hover:bg-danger-soft" : "border-line-strong hover:border-brand hover:bg-[#E6F4F4]"
        }`}
      >
        {done && (
          <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button type="button" onClick={onEdit} className="text-left focus-visible:ring-2 focus-visible:ring-brand" title="Edit task">
          <span className={`block text-[14px] font-semibold leading-snug ${done ? "text-muted line-through" : "text-ink"}`}>{task.title}</span>
          {task.description && <span className={`mt-0.5 line-clamp-2 block whitespace-pre-line text-[13px] ${done ? "text-muted/80" : "text-muted"}`}>{task.description}</span>}
        </button>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
          <DueChip task={task} now={now} />
          {showLead && task.lead && (
            <>
              <Link href={`/ops/leads/${task.lead.number}`} className="min-w-0 truncate font-medium text-brand-ink hover:underline">
                {task.lead.name} · {task.lead.number}
                {task.lead.place ? <span className="font-normal text-muted"> · {task.lead.place}</span> : null}
              </Link>
              {task.lead.phone && (
                <a href={`tel:${task.lead.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-ink hover:text-brand-ink hover:underline">
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
                  </svg>
                  {task.lead.phone}
                </a>
              )}
            </>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit "${task.title}"`}
        className="flex h-8 w-8 flex-none items-center justify-center rounded-md text-muted opacity-70 hover:bg-canvas hover:text-ink focus-visible:ring-2 focus-visible:ring-brand group-hover:opacity-100"
      >
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
        </svg>
      </button>
    </li>
  );
}

function DueChip({ task, now }: { task: Task; now: number }) {
  const state = taskState(task, now);
  if (state === "done") {
    return (
      <span className="text-muted">
        Done {task.doneAt ? soft(dueLabel(task.doneAt, now)) : ""}
        {task.doneByName ? ` by ${task.doneByName}` : ""}
      </span>
    );
  }
  const style =
    state === "overdue"
      ? "bg-danger-soft text-danger-ink"
      : state === "today"
        ? "bg-[#FEF3C7] text-[#92400E]"
        : "bg-[#EEF2F2] text-[#3E4C4F]";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${style}`}>
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      {state === "overdue" ? "Overdue · " : "Due "}
      {soft(dueLabel(task.dueAt, now))}
    </span>
  );
}

/** "Today, 3:00 PM" → "today, 3:00 PM", for the middle of a sentence. */
function soft(label: string): string {
  return label.replace(/^(Today|Tomorrow|Yesterday)/, (w) => w.toLowerCase());
}
