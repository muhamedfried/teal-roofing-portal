"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { taskState, type Task, type TaskState } from "@/data/tasks";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { useLeads } from "@/components/leads/leads-provider";
import { alertsFor } from "@/domain/rules/alerts";
import { TaskDialog } from "./task-dialog";
import { TaskItem, useNow } from "./task-item";
import { useTasks } from "./use-tasks";

type Filter = "open" | Exclude<TaskState, "done"> | "done";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "open", label: "All open" },
  { key: "overdue", label: "Overdue" },
  { key: "today", label: "Due today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "done", label: "Completed" },
];

/** Every task across all leads, like GoHighLevel's Tasks tab. Tasks are added from a lead's page. */
export function TasksPage() {
  const tasks = useTasks("all");
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Task | null>(null);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { open: 0, overdue: 0, today: 0, upcoming: 0, done: 0 };
    for (const t of tasks.list ?? []) {
      const s = taskState(t, now);
      c[s] += 1;
      if (s !== "done") c.open += 1;
    }
    return c;
  }, [tasks.list, now]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (tasks.list ?? []).filter((t) => {
      const s = taskState(t, now);
      const inFilter = filter === "open" ? s !== "done" : s === filter;
      if (!inFilter) return false;
      if (!q) return true;
      return [t.title, t.description, t.lead?.name, t.lead?.number, t.lead?.place, t.lead?.phone, t.createdByName].some((v) => v?.toLowerCase().includes(q));
    });
  }, [tasks.list, filter, query, now]);

  return (
    <main className="flex flex-col gap-5 px-5 pb-12 pt-5 sm:px-7">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">Tasks</h1>
          <p className="text-[13px] text-muted">Every open task across all leads. Add tasks from a lead&apos;s page.</p>
        </div>
        <Bell />
      </div>

      {!tasks.can ? (
        <p className="rounded-xl border border-line bg-surface px-5 py-10 text-center text-[14px] text-muted">Tasks are for owners and operations.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" aria-label="Show" className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
              {FILTERS.map((f) => {
                const on = f.key === filter;
                const red = f.key === "overdue" && counts.overdue > 0;
                return (
                  <button
                    key={f.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setFilter(f.key)}
                    className={`flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand ${
                      on ? "bg-brand text-white" : "text-muted hover:text-ink"
                    }`}
                  >
                    {f.label}
                    <span
                      className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? "bg-white/20" : red ? "bg-danger-soft text-danger-ink" : "bg-[#EEF2F2]"}`}
                    >
                      {counts[f.key]}
                    </span>
                  </button>
                );
              })}
            </div>
            <label className="relative ml-auto w-full sm:w-[280px]">
              <span className="sr-only">Search tasks</span>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tasks or leads"
                className="h-11 w-full rounded-xl border border-line-strong bg-surface pl-9 pr-3 text-[14px] focus-visible:ring-2 focus-visible:ring-brand"
              />
            </label>
          </div>

          {tasks.list === null ? (
            tasks.failed ? (
              <p role="alert" className="rounded-xl border border-line bg-surface px-5 py-10 text-center text-[14px]">
                Couldn&apos;t load tasks.{" "}
                <button type="button" onClick={tasks.retry} className="font-semibold text-brand-ink hover:underline">
                  Try again
                </button>
              </p>
            ) : (
              <div className="flex flex-col gap-2" aria-label="Loading tasks">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[74px] rounded-lg border border-line bg-surface motion-safe:animate-pulse" />
                ))}
              </div>
            )
          ) : shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface px-5 py-12 text-center">
              <p className="font-semibold">{query ? "No tasks match your search." : EMPTY[filter]}</p>
              {!query && filter === "open" && (
                <Link href="/ops/pipeline" className="text-[13px] font-semibold text-brand-ink hover:underline">
                  Open a lead from the Pipeline to add one
                </Link>
              )}
            </div>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Tasks">
              {shown.map((t) => (
                <TaskItem key={t.id} task={t} now={now} showLead onToggle={() => void tasks.toggle(t)} onEdit={() => setEditing(t)} />
              ))}
            </ul>
          )}
          {filter === "done" && shown.length > 0 && <p className="text-[12px] text-muted">Showing tasks checked off in the last 30 days.</p>}
        </>
      )}

      {editing && (
        <TaskDialog
          task={editing}
          leadName={editing.lead ? `${editing.lead.name} · ${editing.lead.number}` : "this lead"}
          onClose={() => setEditing(null)}
          onSave={(input) => tasks.edit(editing.id, input)}
          onDelete={() => tasks.remove(editing.id)}
        />
      )}
    </main>
  );
}

const EMPTY: Record<Filter, string> = {
  open: "No open tasks.",
  overdue: "Nothing overdue. Nice work.",
  today: "Nothing due today.",
  upcoming: "Nothing coming up.",
  done: "No tasks checked off in the last 30 days.",
};

function Bell() {
  const { leads, now, loading } = useLeads();
  return <NotificationBell alertCount={loading ? 0 : alertsFor(leads, now).length} />;
}
