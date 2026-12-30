"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { taskState, type Task } from "@/data/tasks";
import { useTasks } from "./use-tasks";

type PipelineTasks = { list: Task[] | null; openFor: (leadId: string) => Task[] };

const Ctx = createContext<PipelineTasks>({ list: null, openFor: () => [] });

/**
 * Loads every task once for the Pipeline page (owners and ops only) and shares it with the cards,
 * the list and Needs attention. Updates by itself.
 */
export function PipelineTasksProvider({ children }: { children: ReactNode }) {
  const tasks = useTasks("all");
  const value = useMemo<PipelineTasks>(() => {
    const byLead = new Map<string, Task[]>();
    for (const t of tasks.list ?? []) {
      if (t.doneAt) continue;
      byLead.set(t.leadId, [...(byLead.get(t.leadId) ?? []), t]);
    }
    return { list: tasks.list, openFor: (id) => byLead.get(id) ?? [] };
  }, [tasks.list]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePipelineTasks(): PipelineTasks {
  return useContext(Ctx);
}

/** A lead's open tasks, soonest first, for a card or a table row. Empty for anyone who can't see tasks. */
export function LeadTaskLines({ leadId, now, max = 2 }: { leadId: string; now: number; max?: number }) {
  const open = usePipelineTasks().openFor(leadId);
  if (open.length === 0) return null;
  const shown = open.slice(0, max);
  return (
    <ul className="flex flex-col gap-1" aria-label="Open tasks">
      {shown.map((t) => {
        const state = taskState(t, now);
        const late = state === "overdue";
        return (
          <li key={t.id} className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11.5px] ${late ? "bg-danger-soft text-danger-ink" : "bg-[#F3F7F7] text-[#3E4C4F]"}`} title={t.description ?? t.title}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="flex-none">
              <circle cx="12" cy="12" r="9" />
            </svg>
            <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
            <span className={`flex-none tabular-nums ${late ? "font-semibold" : state === "today" ? "font-semibold text-[#92400E]" : "text-muted"}`}>{shortDue(t.dueAt, now, late)}</span>
          </li>
        );
      })}
      {open.length > max && <li className="px-1.5 text-[11px] text-muted">+{open.length - max} more task{open.length - max === 1 ? "" : "s"}</li>}
    </ul>
  );
}

const ZONE = "America/Chicago";

/** "Overdue" · "3:00 PM" (today) · "Tomorrow" · "Jan 5". */
function shortDue(iso: string, now: number, late: boolean): string {
  if (late) return "Overdue";
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: ZONE });
  const d = new Date(iso);
  const today = day(new Date(now));
  if (day(d) === today) return d.toLocaleTimeString("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" });
  if (day(d) === day(new Date(new Date(today + "T12:00:00Z").getTime() + 86400000))) return "Tomorrow";
  return d.toLocaleDateString("en-US", { timeZone: ZONE, month: "short", day: "numeric" });
}
