import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The activity feed on a lead (actions + messages) and the bell notifications.
 * Actions are written by a database trigger. Messages, mentions and notifications
 * go through post_lead_message(); nobody can write these tables directly.
 */

export type ActivityKind = "message" | "status" | "edit" | "file" | "form" | "invoice";

export type Activity = {
  id: string;
  leadId: string;
  kind: ActivityKind;
  authorId: string | null;
  authorName: string;
  body: string | null;
  meta: Record<string, unknown>;
  parentId: string | null;
  mentions: string[];
  createdAt: string;
};

export type NotificationKind = "mention" | "reply" | "message";

export type AppNotification = {
  id: string;
  leadId: string;
  activityId: string;
  kind: NotificationKind;
  actorName: string;
  leadNumber: string;
  leadName: string;
  preview: string;
  readAt: string | null;
  createdAt: string;
};

export type MentionTarget = { id: string; name: string };

/* ---------- rows ---------- */

export type ActivityRow = {
  id: string;
  lead_id: string;
  kind: ActivityKind;
  author_id: string | null;
  author_name: string;
  body: string | null;
  meta: Record<string, unknown> | null;
  parent_id: string | null;
  mentions: string[] | null;
  created_at: string;
};

export type NotificationRow = {
  id: string;
  lead_id: string;
  activity_id: string;
  kind: NotificationKind;
  actor_name: string;
  lead_number: string;
  lead_name: string;
  preview: string;
  read_at: string | null;
  created_at: string;
};

export function toActivity(r: ActivityRow): Activity {
  return {
    id: r.id,
    leadId: r.lead_id,
    kind: r.kind,
    authorId: r.author_id,
    authorName: r.author_name,
    body: r.body,
    meta: r.meta ?? {},
    parentId: r.parent_id,
    mentions: r.mentions ?? [],
    createdAt: r.created_at,
  };
}

export function toNotification(r: NotificationRow): AppNotification {
  return {
    id: r.id,
    leadId: r.lead_id,
    activityId: r.activity_id,
    kind: r.kind,
    actorName: r.actor_name,
    leadNumber: r.lead_number,
    leadName: r.lead_name,
    preview: r.preview,
    readAt: r.read_at,
    createdAt: r.created_at,
  };
}

/* ---------- reading the feed ---------- */

export type FeedEntry = { item: Activity; replies: Activity[] };

/** Newest first. Replies sit under the message they answer, oldest first. */
export function buildFeed(items: Activity[]): FeedEntry[] {
  const byNew = (a: Activity, b: Activity) => b.createdAt.localeCompare(a.createdAt);
  const replies = new Map<string, Activity[]>();
  for (const a of items) {
    if (a.parentId) replies.set(a.parentId, [...(replies.get(a.parentId) ?? []), a]);
  }
  return items
    .filter((a) => !a.parentId)
    .sort(byNew)
    .map((item) => ({
      item,
      replies: (replies.get(item.id) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    }));
}

/** Adds or replaces items by id (a message can arrive from the save and from live updates). */
export function mergeActivity(list: Activity[], more: Activity[]): Activity[] {
  const map = new Map(list.map((a) => [a.id, a]));
  for (const a of more) map.set(a.id, a);
  return [...map.values()];
}

/** The word people type after @ for a closer: their first name. */
export function handleOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Which closers the text tags, by @FirstName (any case). */
export function mentionedIds(text: string, targets: MentionTarget[]): string[] {
  const words = new Set([...text.matchAll(/(?:^|[^\w@])@(\w+)/g)].map((m) => m[1].toLowerCase()));
  return targets.filter((t) => words.has(handleOf(t.name).toLowerCase())).map((t) => t.id);
}

type Change = { label: string; from: string | null; to: string | null };

/** Portal names for the fields a GoHighLevel form can fill. */
export const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  phone: "Phone",
  email: "Email",
  street: "Street",
  city: "City",
  state: "State",
  zip: "ZIP",
  lead_source: "Lead source",
  setter: "Setter",
  closer: "Closer",
  carrier: "Carrier",
  claim_number: "Claim #",
  inspection_at: "Inspection",
  next_step: "Next step",
  photos_url: "Photos link",
  setter_notes: "Setter note",
  closer_notes: "Closer note",
};

const list = (items: string[]) => (items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** One line for an action, e.g. "moved the job to Claim Filed". */
export function describeAction(a: Activity, fmtDate: (iso: string) => string): { text: string; details: string[] } {
  const m = a.meta;
  if (a.kind === "status") {
    const who = m.which === "setter" ? "setter status" : "job";
    const to = (m.to as string | null) ?? "no status";
    const from = m.from as string | null;
    return {
      text: m.which === "setter" ? `changed the ${who} to ${to}` : `moved the ${who} to ${to}`,
      details: from ? [`Was ${from}`] : [],
    };
  }
  if (a.kind === "file") {
    const folder = (m.folder as string | null) ?? "Files";
    return {
      text: m.action === "removed" ? `removed ${m.name} from ${folder}` : `added ${m.name} to ${folder}`,
      details: [],
    };
  }
  if (a.kind === "invoice") {
    return { text: `made the ${m.kind === "final" || m.kind === "walkthrough" ? m.kind : "deposit"} invoice ${m.number}`, details: [] };
  }
  if (a.kind === "form") {
    if (m.form === "portal") return { text: "added this lead in the setter portal", details: [] };
    const form = m.form === "closer" ? "closer form" : "setter form";
    const filled = ((m.filled as string[] | undefined) ?? []).map((f) => FIELD_LABELS[f] ?? f);
    if (m.appointment && m.action !== "created")
      return { text: "booked the inspection", details: [filled.length ? `Filled ${list(filled)}` : "The inspection time was already set"] };
    if (m.action === "created") return { text: `created this lead from the ${form}`, details: filled.length ? [`Filled ${list(filled)}`] : [] };
    return { text: `sent the ${form}`, details: [filled.length ? `Filled ${list(filled)}` : "Nothing new: every field already had a value"] };
  }
  if (a.kind === "edit") {
    const changes = (m.changes as Change[] | undefined) ?? [];
    const show = (label: string, v: string | null) => {
      if (v === null || v === "") return "empty";
      return label === "Inspection" ? fmtDate(v) : v;
    };
    const text = `changed ${list(changes.map((c) => c.label))}`;
    return {
      text,
      details: changes.map((c) => `${c.label}: ${show(c.label, c.from)} → ${show(c.label, c.to)}`),
    };
  }
  return { text: "", details: [] };
}

/* ---------- api ---------- */

let targetsCache: Promise<MentionTarget[]> | null = null;

export function activityApi(sb: SupabaseClient) {
  return {
    async list(leadId: string): Promise<Activity[]> {
      const { data, error } = await sb.from("lead_activity").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return (data as ActivityRow[]).map(toActivity);
    },

    async post(leadId: string, body: string, parentId: string | null, mentions: string[]): Promise<Activity> {
      const { data, error } = await sb.rpc("post_lead_message", {
        p_lead: leadId,
        p_body: body,
        p_parent: parentId,
        p_mentions: mentions,
      });
      if (error) throw new Error(error.message);
      return toActivity(data as ActivityRow);
    },

    /** Active closers. Asked once per page load. */
    mentionTargets(): Promise<MentionTarget[]> {
      targetsCache ??= Promise.resolve(sb.rpc("mention_targets")).then(({ data, error }) => {
        if (error) {
          targetsCache = null;
          throw error;
        }
        return (data as MentionTarget[]) ?? [];
      });
      return targetsCache;
    },

    async notifications(limit = 40): Promise<AppNotification[]> {
      const { data, error } = await sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return (data as NotificationRow[]).map(toNotification);
    },

    async markRead(ids: string[] | null): Promise<void> {
      const { error } = await sb.rpc("mark_notifications_read", { p_ids: ids });
      if (error) throw error;
    },
  };
}

export type ActivityApi = ReturnType<typeof activityApi>;
