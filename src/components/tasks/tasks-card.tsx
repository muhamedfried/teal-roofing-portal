"use client";

import { useState } from "react";
import type { Lead } from "@/domain/types";
import { taskState, type Task } from "@/data/tasks";
import { Card } from "@/components/lead/card";
import { TaskDialog } from "./task-dialog";
import { TaskItem, useNow } from "./task-item";
import { useTasks } from "./use-tasks";

/** The Tasks box on a lead's page (owners and ops only): open tasks, then the completed ones folded away. */
export function TasksCard({ lead }: { lead: Lead }) {
  const tasks = useTasks(lead.id);
  const now = useNow();
  const [dialog, setDialog] = useState<{ task?: Task } | null>(null);
  const [showDone, setShowDone] = useState(false);

  if (!tasks.can) return null;

  const list = tasks.list ?? [];
  const open = list.filter((t) => !t.doneAt);
  const done = list.filter((t) => t.doneAt);
  const overdue = open.filter((t) => taskState(t, now) === "overdue").length;

  return (
    <Card
      title="Tasks"
      aside={
        <div className="flex items-center gap-2">
          {overdue > 0 && <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[12px] font-semibold text-danger-ink">{overdue} overdue</span>}
          <button
            type="button"
            onClick={() => setDialog({})}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-[13px] font-semibold text-white hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add task
          </button>
        </div>
      }
    >
      {tasks.list === null ? (
        tasks.failed ? (
          <p role="alert" className="text-[13px] text-muted">
            Couldn&apos;t load tasks.{" "}
            <button type="button" onClick={tasks.retry} className="font-semibold text-brand-ink hover:underline">
              Try again
            </button>
          </p>
        ) : (
          <div className="h-16 rounded-lg bg-canvas motion-safe:animate-pulse" aria-label="Loading tasks" />
        )
      ) : (
        <>
          {open.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line-strong px-3 py-4 text-center text-[13px] text-muted">
              {done.length ? "All tasks are done." : "No tasks yet. Add one to keep track of what's next."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Open tasks">
              {open.map((t) => (
                <TaskItem key={t.id} task={t} now={now} onToggle={() => void tasks.toggle(t)} onEdit={() => setDialog({ task: t })} />
              ))}
            </ul>
          )}

          {done.length > 0 && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                aria-expanded={showDone}
                onClick={() => setShowDone((v) => !v)}
                className="flex items-center gap-1.5 self-start rounded-md px-1 py-1 text-[13px] font-semibold text-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
              >
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className={`transition-transform ${showDone ? "rotate-90" : ""}`}>
                  <path d="m9 6 6 6-6 6" />
                </svg>
                Completed ({done.length})
              </button>
              {showDone && (
                <ul className="flex flex-col gap-2" aria-label="Completed tasks">
                  {done.map((t) => (
                    <TaskItem key={t.id} task={t} now={now} onToggle={() => void tasks.toggle(t)} onEdit={() => setDialog({ task: t })} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      {dialog && (
        <TaskDialog
          task={dialog.task}
          leadName={lead.name}
          onClose={() => setDialog(null)}
          onSave={(input) => (dialog.task ? tasks.edit(dialog.task.id, input) : tasks.add(lead.id, input))}
          onDelete={dialog.task ? () => tasks.remove(dialog.task!.id) : undefined}
        />
      )}
    </Card>
  );
}
