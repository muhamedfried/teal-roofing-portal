"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useLeads } from "@/components/leads/leads-provider";
import { initials } from "@/components/pipeline/lead-card";
import { fullDate, relative } from "@/lib/format";
import { sentence, useNotifications } from "./notifications-provider";

/**
 * The bell: messages where someone tagged you or replied.
 * Jobs that need attention stay one click away at the bottom.
 */
export function NotificationBell({ alertCount = 0, alertsHref = "/ops/pipeline#needs-attention" }: { alertCount?: number; alertsHref?: string }) {
  const { items, unread, loading, markRead } = useNotifications();
  const { now } = useLeads();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={`relative flex h-11 w-11 items-center justify-center rounded-lg border bg-surface hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand ${open ? "border-brand" : "border-line-strong"}`}
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0F1A1C" strokeWidth="2" strokeLinecap="round">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          className="animate-toast-in absolute right-0 top-[calc(100%+8px)] z-40 flex max-h-[min(560px,calc(100dvh-120px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-[0_16px_40px_rgba(15,26,28,.16)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <p className="text-[15px] font-bold">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={() => markRead()} className="rounded-md px-2 py-1 text-[13px] font-semibold text-brand-ink hover:bg-canvas">
                Mark all read
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {loading ? (
              <p className="px-4 py-8 text-center text-[13px] text-muted">Loading…</p>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-1 px-6 py-10 text-center">
                <p className="text-[13px] font-semibold">You&apos;re all caught up</p>
                <p className="text-xs text-muted">When someone tags you or replies on a job, it shows up here.</p>
              </div>
            ) : (
              <ul>
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.readAt) markRead([n.id]);
                        setOpen(false);
                        router.push(`/ops/leads/${encodeURIComponent(n.leadNumber)}?activity=${n.activityId}`);
                      }}
                      className={`flex w-full gap-3 border-b border-[#EEF2F2] px-4 py-3 text-left transition-colors duration-150 hover:bg-canvas focus-visible:bg-canvas ${n.readAt ? "" : "bg-[#F1FAFA]"}`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#DDF0F0] text-[11px] font-bold text-[#065E5F]"
                      >
                        {initials(n.actorName)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-[13px]">
                          <span className="font-semibold">{sentence(n)}</span> on <span className="font-semibold">{n.leadName}</span>
                          <span className="text-muted"> · {n.leadNumber}</span>
                        </span>
                        <span className="line-clamp-2 text-[13px] text-[#3E4C4F]">“{n.preview}”</span>
                        <span className="text-[11px] text-muted" title={fullDate(n.createdAt)}>
                          {relative(n.createdAt, now)}
                        </span>
                      </span>
                      {!n.readAt && <span aria-label="Unread" className="mt-1.5 h-2 w-2 flex-none rounded-full bg-brand" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {alertCount > 0 && (
            <Link
              href={alertsHref}
              onClick={() => setOpen(false)}
              className="flex items-center justify-between gap-2 border-t border-line bg-[#FFF8F6] px-4 py-3 text-[13px] font-semibold text-danger-ink hover:bg-[#FFF1EC]"
            >
              {alertCount === 1 ? "1 job needs attention" : `${alertCount} jobs need attention`}
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
