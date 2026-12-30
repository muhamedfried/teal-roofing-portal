"use client";

import { useEffect, useRef, useState } from "react";
import { defaultDue, fromInputs, toInputs, type Task, type TaskInput } from "@/data/tasks";

/** Add or edit a task: title, description, due date and time. */
export function TaskDialog({
  task,
  leadName,
  onClose,
  onSave,
  onDelete,
}: {
  /** The task being edited; leave out to add a new one. */
  task?: Task;
  leadName: string;
  onClose: () => void;
  onSave: (input: TaskInput) => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = toInputs(task?.dueAt ?? defaultDue());
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const dueAt = fromInputs(date, time);
    if (!title.trim()) return setProblem("Give the task a name.");
    if (!dueAt) return setProblem("Pick a due date and time.");
    setProblem(null);
    setBusy(true);
    const ok = await onSave({ title: title.trim(), description: description.trim(), dueAt });
    setBusy(false);
    if (ok) ref.current?.close();
  }

  async function remove() {
    if (!onDelete) return;
    setBusy(true);
    const ok = await onDelete();
    setBusy(false);
    if (ok) ref.current?.close();
  }

  const input = "h-11 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink focus-visible:ring-2 focus-visible:ring-brand";

  return (
    <dialog
      ref={ref}
      aria-labelledby="task-title"
      onClose={onClose}
      className="m-auto max-h-[90dvh] w-[min(520px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-line p-0 shadow-[0_20px_50px_rgba(15,26,28,.25)] backdrop:bg-ink/40"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-6">
        <div>
          <h3 id="task-title" className="text-lg font-bold">
            {task ? "Edit task" : "Add a task"}
          </h3>
          <p className="text-[13px] text-muted">For {leadName}</p>
        </div>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Task
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
            autoFocus
            placeholder="e.g. Call the adjuster"
            className={input}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          <span>
            Description <span className="font-normal">(optional)</span>
          </span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={4}
            placeholder="What needs to happen?"
            className="rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-[14px] text-ink focus-visible:ring-2 focus-visible:ring-brand"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Due date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">
            Time
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className={input} />
          </label>
        </div>

        {problem && (
          <p role="alert" className="text-[13px] font-medium text-danger">
            {problem}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[#EEF2F2] pt-3">
          {task && onDelete && (
            confirmDelete ? (
              <span className="flex items-center gap-2 text-[13px]">
                Delete this task?
                <button type="button" onClick={remove} disabled={busy} className="h-9 rounded-lg bg-danger px-3 text-[13px] font-semibold text-white disabled:opacity-60">
                  Delete
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="h-9 rounded-lg px-2 text-[13px] font-semibold hover:bg-canvas">
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="h-11 rounded-lg px-3 text-[13px] font-semibold text-danger hover:bg-danger-soft">
                Delete
              </button>
            )
          )}
          <span className="flex-1" />
          <button type="button" onClick={() => ref.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="h-11 rounded-lg bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
            {busy ? "Saving…" : task ? "Save" : "Submit"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
