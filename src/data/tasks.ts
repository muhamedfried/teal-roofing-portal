import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Lead tasks, like GoHighLevel's: a title, an optional description and a due date and time.
 * A task stays open until someone checks it off; once its time passes it shows as overdue (red).
 * Owners and ops only (the database enforces it).
 */

export type Task = {
  id: string;
  leadId: string;
  title: string;
  description: string | null;
  dueAt: string;
  doneAt: string | null;
  doneByName: string | null;
  createdByName: string;
  createdAt: string;
  /** Only on the Tasks page: which lead it's for. */
  lead?: { number: string; name: string; place: string; phone: string | null } | null;
};

type TaskRow = {
  id: string;
  lead_id: string;
  title: string;
  description: string | null;
  due_at: string;
  done_at: string | null;
  done_by_name: string | null;
  created_by_name: string;
  created_at: string;
  leads?: { lead_number: string; name: string; street: string | null; city: string | null; phone?: string | null } | null;
};

export function toTask(r: TaskRow): Task {
  return {
    id: r.id,
    leadId: r.lead_id,
    title: r.title,
    description: r.description,
    dueAt: r.due_at,
    doneAt: r.done_at,
    doneByName: r.done_by_name,
    createdByName: r.created_by_name,
    createdAt: r.created_at,
    lead: r.leads ? { number: r.leads.lead_number, name: r.leads.name, place: [r.leads.street, r.leads.city].filter(Boolean).join(", "), phone: r.leads.phone ?? null } : undefined,
  };
}

export type TaskInput = { title: string; description: string; dueAt: string };

export type TaskState = "done" | "overdue" | "today" | "upcoming";

const ZONE = "America/Chicago";
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: ZONE });

/** Done, overdue (its time has passed), due later today, or upcoming. Days are Kansas City days. */
export function taskState(t: Pick<Task, "dueAt" | "doneAt">, now: number = Date.now()): TaskState {
  if (t.doneAt) return "done";
  const due = new Date(t.dueAt);
  if (due.getTime() < now) return "overdue";
  return dayKey(due) === dayKey(new Date(now)) ? "today" : "upcoming";
}

/** Open tasks first (soonest due first), then done ones (most recently done first). */
export function sortTasks(list: Task[]): Task[] {
  return [...list].sort((a, b) => {
    if (!a.doneAt !== !b.doneAt) return a.doneAt ? 1 : -1;
    if (a.doneAt && b.doneAt) return b.doneAt.localeCompare(a.doneAt);
    return a.dueAt.localeCompare(b.dueAt);
  });
}

/** "Today, 3:00 PM" · "Tomorrow, 9:00 AM" · "Yesterday, 5:30 PM" · "Mon, Jan 5, 9:00 AM" · "Dec 3, 2025, 9:00 AM". */
export function dueLabel(iso: string, now: number = Date.now()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" });
  const today = dayKey(new Date(now));
  const key = dayKey(d);
  const shift = (n: number) => dayKey(new Date(new Date(today + "T12:00:00Z").getTime() + n * 86400000));
  if (key === today) return `Today, ${time}`;
  if (key === shift(1)) return `Tomorrow, ${time}`;
  if (key === shift(-1)) return `Yesterday, ${time}`;
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  const date = d.toLocaleDateString("en-US", { timeZone: ZONE, ...(sameYear ? { weekday: "short" } : {}), month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
  return `${date}, ${time}`;
}

/** The date and time inputs' values (the browser's local time) → an ISO time. Null if either is empty or bad. */
export function fromInputs(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** An ISO time → the date and time inputs' values, in the browser's local time. */
export function toInputs(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** A new task's default due time: tomorrow at 9:00 AM. */
export function defaultDue(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  return d.toISOString();
}

const LEAD_FIELDS = "leads(lead_number, name, street, city, phone)";

export function tasksApi(sb: SupabaseClient) {
  return {
    async forLead(leadId: string): Promise<Task[]> {
      const { data, error } = await sb.from("lead_tasks").select("*").eq("lead_id", leadId);
      if (error) throw error;
      return sortTasks((data as TaskRow[]).map(toTask));
    },

    /** Every open task, plus tasks checked off in the last 30 days. */
    async all(): Promise<Task[]> {
      const since = new Date(Date.now() - 30 * 86400000).toISOString();
      const { data, error } = await sb.from("lead_tasks").select(`*, ${LEAD_FIELDS}`).or(`done_at.is.null,done_at.gte.${since}`).limit(1000);
      if (error) throw error;
      return sortTasks((data as TaskRow[]).map(toTask));
    },

    /** How many open tasks are past due (for the sidebar). */
    async overdueCount(): Promise<number> {
      const { count, error } = await sb.from("lead_tasks").select("id", { count: "exact", head: true }).is("done_at", null).lt("due_at", new Date().toISOString());
      if (error) throw error;
      return count ?? 0;
    },

    async create(leadId: string, input: TaskInput): Promise<Task> {
      const { data, error } = await sb
        .from("lead_tasks")
        .insert({ lead_id: leadId, title: input.title, description: input.description, due_at: input.dueAt })
        .select("*")
        .single<TaskRow>();
      if (error) throw error;
      return toTask(data);
    },

    async update(id: string, input: TaskInput): Promise<Task> {
      const { data, error } = await sb
        .from("lead_tasks")
        .update({ title: input.title, description: input.description, due_at: input.dueAt })
        .eq("id", id)
        .select("*")
        .single<TaskRow>();
      if (error) throw error;
      return toTask(data);
    },

    /** Check off (the server stamps who and when) or reopen. */
    async setDone(id: string, done: boolean): Promise<Task> {
      const { data, error } = await sb
        .from("lead_tasks")
        .update({ done_at: done ? new Date().toISOString() : null })
        .eq("id", id)
        .select("*")
        .single<TaskRow>();
      if (error) throw error;
      return toTask(data);
    },

    async remove(id: string): Promise<void> {
      const { error } = await sb.from("lead_tasks").delete().eq("id", id);
      if (error) throw error;
    },
  };
}

export type TasksApi = ReturnType<typeof tasksApi>;
