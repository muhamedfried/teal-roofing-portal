"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { sortTasks, tasksApi, type Task, type TaskInput } from "@/data/tasks";
import { useLeads } from "@/components/leads/leads-provider";
import { createClient } from "@/lib/supabase/client";

/** Owners and ops can see and change tasks (the database enforces it too). */
export function useCanTask(): boolean {
  const { viewer } = useLeads();
  return viewer.role === "owner" || viewer.role === "ops";
}

/**
 * Tasks for one lead, or (leadId "all") every open task plus the last 30 days of done ones.
 * Updates by itself when anyone adds, checks off or changes a task.
 */
export function useTasks(leadId: string | "all" | null) {
  const { notify } = useLeads();
  const can = useCanTask();
  const [sb] = useState(createClient);
  const api = useMemo(() => tasksApi(sb), [sb]);
  const [list, setList] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const uid = useId();

  useEffect(() => {
    if (!leadId || !can) return;
    let cancelled = false;
    (leadId === "all" ? api.all() : api.forLead(leadId)).then(
      (l) => {
        if (cancelled) return;
        setList(l);
        setFailed(false);
      },
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [api, leadId, can, attempt]);

  useEffect(() => {
    if (!leadId || !can) return;
    const channel = sb
      .channel(`tasks-${leadId}-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "lead_tasks", ...(leadId === "all" ? {} : { filter: `lead_id=eq.${leadId}` }) },
        () => setAttempt((n) => n + 1),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [sb, leadId, can, uid]);

  /** Keeps the lead (shown on the Tasks page) when a saved copy comes back without it. */
  const put = useCallback((t: Task) => setList((l) => sortTasks((l ?? []).map((x) => (x.id === t.id ? { ...t, lead: t.lead ?? x.lead } : x)))), []);

  const fail = useCallback(
    (e: unknown) => {
      notify({ tone: "error", title: "That didn't save", body: e instanceof Error ? e.message : "Try again." });
      return false;
    },
    [notify],
  );

  const add = useCallback(
    async (forLead: string, input: TaskInput) => {
      try {
        const t = await api.create(forLead, input);
        setList((l) => sortTasks([...(l ?? []), t]));
        notify({ tone: "default", title: "Task added" });
        return true;
      } catch (e) {
        return fail(e);
      }
    },
    [api, notify, fail],
  );

  const edit = useCallback(
    async (id: string, input: TaskInput) => {
      try {
        put(await api.update(id, input));
        return true;
      } catch (e) {
        return fail(e);
      }
    },
    [api, put, fail],
  );

  /** Checks the box right away; puts it back if the save fails. */
  const toggle = useCallback(
    async (task: Task) => {
      const done = !task.doneAt;
      put({ ...task, doneAt: done ? new Date().toISOString() : null, doneByName: done ? task.doneByName : null });
      try {
        put(await api.setDone(task.id, done));
        if (done) notify({ tone: "default", title: "Task done", body: task.title, undo: () => void toggleBack(task) });
      } catch (e) {
        put(task);
        fail(e);
      }
      async function toggleBack(t: Task) {
        try {
          put(await api.setDone(t.id, !done));
        } catch (err) {
          fail(err);
        }
      }
    },
    [api, put, notify, fail],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await api.remove(id);
        setList((l) => (l ?? []).filter((x) => x.id !== id));
        notify({ tone: "default", title: "Task deleted" });
        return true;
      } catch (e) {
        return fail(e);
      }
    },
    [api, notify, fail],
  );

  return { can, list, failed, retry: () => setAttempt((n) => n + 1), add, edit, toggle, remove };
}

/** How many open tasks are past due, for the sidebar. Checks every minute and when the page changes. */
export function useOverdueTaskCount(refreshKey: string): number | null {
  const can = useCanTask();
  const [sb] = useState(createClient);
  const [count, setCount] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!can) return;
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, [can]);

  useEffect(() => {
    if (!can) return;
    let cancelled = false;
    tasksApi(sb)
      .overdueCount()
      .then((n) => !cancelled && setCount(n), () => {});
    return () => {
      cancelled = true;
    };
  }, [sb, can, tick, refreshKey]);

  return can ? count : null;
}
