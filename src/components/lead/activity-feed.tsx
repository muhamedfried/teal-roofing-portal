"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  buildFeed,
  describeAction,
  handleOf,
  mentionedIds,
  mergeActivity,
  toActivity,
  type Activity,
  type ActivityRow,
  type MentionTarget,
} from "@/data/activity";
import type { Lead } from "@/domain/types";
import { fullDate, relative } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";
import { useNotifications } from "@/components/notifications/notifications-provider";
import { initials } from "@/components/pipeline/lead-card";
import { createClient } from "@/lib/supabase/client";

/** Live list of this lead's actions and messages. */
function useActivity(leadId: string) {
  const { activity } = useNotifications();
  const [sb] = useState(createClient);
  const channelKey = useId();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    activity.list(leadId).then(
      (list) => {
        if (cancelled) return;
        setItems((cur) => mergeActivity(cur ?? [], list));
        setFailed(false);
      },
      () => !cancelled && setFailed(true),
    );
    const channel = sb
      .channel(`activity-${leadId}-${channelKey}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "lead_activity",
          filter: `lead_id=eq.${leadId}`,
        },
        (p: { new: Record<string, unknown> }) => {
          setItems((cur) => mergeActivity(cur ?? [], [toActivity(p.new as unknown as ActivityRow)]));
        },
      )
      .subscribe();
    return () => {
      cancelled = true;
      void sb.removeChannel(channel);
    };
  }, [activity, sb, leadId, channelKey, attempt]);

  return {
    items,
    failed,
    retry: () => setAttempt((n) => n + 1),
    add: (a: Activity) => setItems((cur) => mergeActivity(cur ?? [], [a])),
  };
}

function useMentionTargets() {
  const { activity } = useNotifications();
  const [targets, setTargets] = useState<MentionTarget[]>([]);
  useEffect(() => {
    let cancelled = false;
    activity.mentionTargets().then(
      (t) => !cancelled && setTargets(t),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [activity]);
  return targets;
}

/** The Activity tab: every action on the job, plus messages with @mentions and replies. */
/** `readOnly`: the list without the message box or Reply (setters read a lead's activity, they don't post). */
export function ActivityFeed({ lead, highlight, readOnly = false }: { lead: Lead; highlight: string | null; readOnly?: boolean }) {
  const { notify, now, viewer, replaceLead } = useLeads();
  const { activity, markLeadRead, items: notes } = useNotifications();
  const { items, failed, retry, add } = useActivity(lead.id);
  const targets = useMentionTargets();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [onlyMessages, setOnlyMessages] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const names = useMemo(() => new Map(targets.map((t) => [t.id, t.name])), [targets]);

  const feed = useMemo(() => {
    const all = buildFeed(items ?? []);
    return onlyMessages ? all.filter((e) => e.item.kind === "message") : all;
  }, [items, onlyMessages]);

  // Seeing the conversation clears its bell notifications.
  const unreadHere = notes.some((n) => n.leadId === lead.id && !n.readAt);
  useEffect(() => {
    if (unreadHere) markLeadRead(lead.id);
  }, [unreadHere, lead.id, markLeadRead]);

  // Coming from the bell: bring that message into view and flash it.
  const loaded = items !== null;
  useEffect(() => {
    if (!highlight || !loaded) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-activity-id="${CSS.escape(highlight)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("activity-flash");
    const t = setTimeout(() => el.classList.remove("activity-flash"), 2400);
    return () => clearTimeout(t);
  }, [highlight, loaded]);

  const send = async (text: string, parentId: string | null): Promise<boolean> => {
    try {
      add(await activity.post(lead.id, text, parentId, mentionedIds(text, targets)));
      // Posting resets the overdue clock (the database records it too); show that right away.
      replaceLead({ ...lead, lastActivityAt: new Date().toISOString() });
      if (parentId) setReplyTo(null);
      return true;
    } catch (e) {
      notify({
        tone: "error",
        title: "Message didn't send",
        body: e instanceof Error ? e.message : "Your text is still in the box. Try again.",
      });
      return false;
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {!readOnly && <Composer targets={targets} onSend={(t) => send(t, null)} placeholder="Write an update · type @ to tag a closer" submitLabel="Send" />}

      <div className={`flex items-center justify-between gap-2 ${readOnly ? "" : "border-t border-[#EEF2F2] pt-2.5"}`}>
        <span className="text-xs text-muted">{items ? `${items.length} ${items.length === 1 ? "entry" : "entries"}` : " "}</span>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-[#3E4C4F]">
          <input type="checkbox" checked={onlyMessages} onChange={(e) => setOnlyMessages(e.target.checked)} className="h-4 w-4 accent-[#0B7F80]" />
          Messages only
        </label>
      </div>

      {failed && items === null ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <p className="text-[13px] text-muted">Activity didn&apos;t load.</p>
          <button type="button" onClick={retry} className="h-9 rounded-lg border border-line-strong px-3 text-[13px] font-semibold hover:bg-canvas">
            Try again
          </button>
        </div>
      ) : items === null ? (
        <ul aria-busy="true" aria-label="Loading activity" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-12 animate-pulse rounded-lg bg-[#EEF2F2]" />
          ))}
        </ul>
      ) : feed.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-muted">
          {onlyMessages ? "No messages yet." : "Nothing here yet. Status changes, edits, files and messages will show up here."}
        </p>
      ) : (
        <ol ref={listRef} className="flex flex-col">
          {feed.map(({ item, replies }) =>
            item.kind === "message" ? (
              <li key={item.id} className="border-t border-[#EEF2F2] py-3 first:border-t-0">
                <Message a={item} names={names} now={now} mine={item.authorId === viewer.id} onReply={readOnly ? undefined : () => setReplyTo(replyTo === item.id ? null : item.id)} />
                {(replies.length > 0 || replyTo === item.id) && (
                  <ol className="ml-[13px] mt-2 flex flex-col gap-2.5 border-l-2 border-[#DDF0F0] pl-[18px]">
                    {replies.map((r) => (
                      <li key={r.id}>
                        <Message a={r} names={names} now={now} mine={r.authorId === viewer.id} small onReply={readOnly ? undefined : () => setReplyTo(item.id)} />
                      </li>
                    ))}
                    {replyTo === item.id && (
                      <li>
                        <Composer
                          targets={targets}
                          autoFocus
                          compact
                          placeholder={`Reply to ${handleOf(item.authorName)}`}
                          submitLabel="Reply"
                          onSend={(t) => send(t, item.id)}
                          onCancel={() => setReplyTo(null)}
                        />
                      </li>
                    )}
                  </ol>
                )}
              </li>
            ) : (
              <li key={item.id} data-activity-id={item.id} className="rounded-lg border-t border-[#EEF2F2] py-2.5 first:border-t-0">
                <ActionRow a={item} now={now} />
              </li>
            ),
          )}
        </ol>
      )}
    </div>
  );
}

function Message({
  a,
  names,
  now,
  mine,
  small,
  onReply,
}: {
  a: Activity;
  names: Map<string, string>;
  now: Date;
  mine: boolean;
  small?: boolean;
  /** Left out where the viewer can only read (the setter portal). */
  onReply?: () => void;
}) {
  const size = small ? "h-6 w-6 text-[9px]" : "h-7 w-7 text-[10px]";
  return (
    <div data-activity-id={a.id} className="-mx-2 flex gap-2.5 rounded-lg px-2 py-0.5">
      <span
        aria-hidden="true"
        className={`flex flex-none items-center justify-center rounded-full font-bold ${size} ${mine ? "bg-brand text-white" : "bg-[#DDF0F0] text-[#065E5F]"}`}
      >
        {initials(a.authorName)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px]">
          <span className="font-semibold">{a.authorName}</span>
          <span className="text-[11px] text-muted" title={fullDate(a.createdAt)}>
            {" "}
            · {relative(a.createdAt, now)}
          </span>
        </p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px]">{withMentions(a.body ?? "", a.mentions, names)}</p>
        {onReply && (
          <button
            type="button"
            onClick={onReply}
            className="-ml-1 mt-0.5 rounded px-1 py-0.5 text-xs font-semibold text-brand-ink hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand"
          >
            Reply
          </button>
        )}
      </div>
    </div>
  );
}

/** Highlights @FirstName for the closers the message tagged. */
function withMentions(text: string, ids: string[], names: Map<string, string>): ReactNode[] {
  const handles = new Set(
    ids
      .map((id) => names.get(id))
      .filter((n): n is string => Boolean(n))
      .map((n) => handleOf(n).toLowerCase()),
  );
  return text.split(/(@\w+)/g).map((part, i) =>
    part.startsWith("@") && handles.has(part.slice(1).toLowerCase()) ? (
      <span key={i} className="rounded bg-[#DDF0F0] px-1 font-semibold text-[#065E5F]">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

const ACTION_ICON: Record<string, { bg: string; fg: string; path: string }> = {
  status: { bg: "#E8F0FE", fg: "#2563EB", path: "M5 12h14M13 6l6 6-6 6" },
  edit: {
    bg: "#F1ECFE",
    fg: "#7C3AED",
    path: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  },
  file: {
    bg: "#FFF4E5",
    fg: "#B45309",
    path: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5",
  },
  invoice: {
    bg: "#E8F0FE",
    fg: "#0B7F80",
    path: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21zM10 8h4M10 12h4",
  },
  form: {
    bg: "#E7F6EC",
    fg: "#16A34A",
    path: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2zM9 13l2 2 4-4",
  },
};

function ActionRow({ a, now }: { a: Activity; now: Date }) {
  const { text, details } = describeAction(a, fullDate);
  const icon = ACTION_ICON[a.kind] ?? ACTION_ICON.edit;
  return (
    <div className="flex gap-2.5">
      <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full" style={{ background: icon.bg, color: icon.fg }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d={icon.path} />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-[#3E4C4F]">
          <span className="font-semibold text-ink">{a.authorName}</span> {text}
        </p>
        {details.length > 0 && (
          <ul className="mt-0.5 flex flex-col">
            {details.map((d, i) => (
              <li key={i} className="break-words text-xs text-muted">
                {d}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-0.5 text-[11px] text-muted" title={fullDate(a.createdAt)}>
          {relative(a.createdAt, now)}
        </p>
      </div>
    </div>
  );
}

/** Text box with @closer suggestions. Enter sends, Shift+Enter makes a new line. */
function Composer({
  targets,
  onSend,
  onCancel,
  placeholder,
  submitLabel,
  autoFocus,
  compact,
}: {
  targets: MentionTarget[];
  onSend: (text: string) => Promise<boolean>;
  onCancel?: () => void;
  placeholder: string;
  submitLabel: string;
  autoFocus?: boolean;
  compact?: boolean;
}) {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [sending, setSending] = useState(false);
  const [pick, setPick] = useState(0);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();
  const listId = useId();

  const token = /(^|\s)@(\w*)$/.exec(text.slice(0, caret));
  const query = token ? token[2] : null;
  const suggestions =
    query !== null && dismissed !== `${caret}:${query}`
      ? targets
          .filter((t) =>
            t.name
              .toLowerCase()
              .split(/\s+/)
              .some((w) => w.startsWith(query.toLowerCase())),
          )
          .slice(0, 6)
      : [];
  const active = suggestions.length ? Math.min(pick, suggestions.length - 1) : 0;

  const choose = (t: MentionTarget) => {
    if (!token) return;
    const start = caret - (query?.length ?? 0) - 1;
    const insert = `@${handleOf(t.name)} `;
    const next = text.slice(0, start) + insert + text.slice(caret);
    setText(next);
    const pos = start + insert.length;
    setCaret(pos);
    setPick(0);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(pos, pos);
    });
  };

  const submit = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const ok = await onSend(body);
    setSending(false);
    if (ok) {
      setText("");
      setCaret(0);
    }
  };

  const tagged = mentionedIds(text, targets)
    .map((id) => targets.find((t) => t.id === id)?.name)
    .filter(Boolean);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="relative flex flex-col gap-2"
    >
      <label htmlFor={fieldId} className="sr-only">
        {placeholder}
      </label>
      <textarea
        ref={box}
        id={fieldId}
        value={text}
        autoFocus={autoFocus}
        rows={compact ? 2 : 3}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={suggestions.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={suggestions.length ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          setCaret(e.target.selectionStart);
          setPick(0);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (suggestions.length) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setPick((active + (e.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              choose(suggestions[active]);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setDismissed(`${caret}:${query}`);
              return;
            }
          }
          if (e.key === "Escape" && onCancel && !text) onCancel();
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void submit();
          }
        }}
        className="resize-y rounded-lg border border-line-strong px-3 py-2.5 text-[13px] focus-visible:ring-2 focus-visible:ring-brand"
      />
      {suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Tag a closer"
          className={`absolute left-2 z-10 w-60 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-[0_8px_24px_rgba(15,26,28,.12)] ${compact ? "top-[58px]" : "top-[76px]"}`}
        >
          <li role="presentation" className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">
            Closers
          </li>
          {suggestions.map((t, i) => (
            <li
              key={t.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => {
                e.preventDefault();
                choose(t);
              }}
              onPointerEnter={() => setPick(i)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] ${i === active ? "bg-[#EAF5F5]" : ""}`}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#DDF0F0] text-[10px] font-bold text-[#065E5F]">
                {initials(t.name)}
              </span>
              <span className="flex-1">{t.name}</span>
              <span className="text-xs text-muted">@{handleOf(t.name)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 flex-1 text-[11px] text-muted">
          {tagged.length ? (
            <>
              Notifies <span className="font-semibold text-brand-ink">{tagged.join(", ")}</span>
            </>
          ) : (
            "Enter to send · Shift+Enter for a new line"
          )}
        </span>
        <div className="flex gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="h-9 rounded-lg px-3 text-[13px] font-semibold text-[#3E4C4F] hover:bg-canvas">
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="h-9 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
          >
            {sending ? "Sending…" : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
