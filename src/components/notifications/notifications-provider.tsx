"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { activityApi, toNotification, type ActivityApi, type AppNotification, type NotificationRow } from "@/data/activity";
import { useLeads } from "@/components/leads/leads-provider";
import { createClient } from "@/lib/supabase/client";

type NotificationsValue = {
  activity: ActivityApi;
  items: AppNotification[];
  unread: number;
  loading: boolean;
  /** Marks the given ones read, or every one when ids is omitted. */
  markRead: (ids?: string[]) => void;
  /** Marks everything about one lead read (used when its Activity tab is open). */
  markLeadRead: (leadId: string) => void;
};

const Ctx = createContext<NotificationsValue | null>(null);

export function useNotifications(): NotificationsValue {
  const v = use(Ctx);
  if (!v) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return v;
}

export function sentence(n: Pick<AppNotification, "kind" | "actorName">): string {
  return n.kind === "mention" ? `${n.actorName} tagged you` : n.kind === "reply" ? `${n.actorName} replied` : `${n.actorName} wrote`;
}

/** The bell's list for the signed-in person, kept live. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { viewer, notify } = useLeads();
  const [sb] = useState(createClient);
  const activity = useMemo(() => activityApi(sb), [sb]);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    activity.notifications().then(
      (list) => {
        if (cancelled) return;
        setItems(list);
        setLoading(false);
      },
      () => !cancelled && setLoading(false),
    );

    const channel = sb
      .channel(`notifications-${viewer.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${viewer.id}`,
        },
        (p: { new: Record<string, unknown> }) => {
          const n = toNotification(p.new as unknown as NotificationRow);
          setItems((list) => (list.some((x) => x.id === n.id) ? list : [n, ...list]));
          notify({
            tone: "default",
            title: `${sentence(n)} on ${n.leadName}`,
            body: n.preview,
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${viewer.id}`,
        },
        (p: { new: Record<string, unknown> }) => {
          const n = toNotification(p.new as unknown as NotificationRow);
          setItems((list) => list.map((x) => (x.id === n.id ? n : x)));
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void sb.removeChannel(channel);
    };
  }, [activity, sb, viewer.id, notify]);

  const markRead = useCallback(
    (ids?: string[]) => {
      const now = new Date().toISOString();
      const target = new Set(ids ?? []);
      setItems((list) => list.map((n) => (!n.readAt && (!ids || target.has(n.id)) ? { ...n, readAt: now } : n)));
      activity.markRead(ids ?? null).catch(() => {});
    },
    [activity],
  );

  const markLeadRead = useCallback(
    (leadId: string) => {
      const ids = items.filter((n) => n.leadId === leadId && !n.readAt).map((n) => n.id);
      if (ids.length) markRead(ids);
    },
    [items, markRead],
  );

  const value = useMemo(
    () => ({
      activity,
      items,
      unread: items.filter((n) => !n.readAt).length,
      loading,
      markRead,
      markLeadRead,
    }),
    [activity, items, loading, markRead, markLeadRead],
  );

  return <Ctx value={value}>{children}</Ctx>;
}
