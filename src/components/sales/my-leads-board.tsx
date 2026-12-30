"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { groupOf, MY_LEADS_COLUMNS, myLeadsColumnOf, SETTER_STATUS_COLOR, type CloserStatus, type SetterStatus } from "@/config/statuses";
import { initials } from "@/components/pipeline/lead-card";
import { TopScrollbar, useCardsThatFit, useFitHeight } from "@/components/pipeline/board-layout";
import { listMyLeads, type SetterLead } from "@/data/sales";
import { memory, readStored, remember } from "./my-leads-cache";
import { createClient } from "@/lib/supabase/client";

const REFRESH_MS = 30_000;
const MOVED_FOR_MS = 12_000;
/**
 * The setter's leads as a board with a few columns (MY_LEADS_COLUMNS groups the statuses). Read-only: setters don't move cards.
 * Laid out like the ops board: columns end at the bottom of the screen with "Show N more", and the scrollbar sits on top.
 * Ops and closers change statuses in their portals, and the cards move here on the next refresh
 * (every 30 seconds, and whenever the tab comes back into view).
 */
export function MyLeadsBoard({ userId }: { userId: string }) {
  // Only the in-memory copy here: sessionStorage isn't readable while the server renders the page.
  const [leads, setLeads] = useState<SetterLead[] | null>(() => memory.get(userId) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [moved, setMoved] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const height = useFitHeight(rowRef);
  const previous = useRef<Map<string, string> | null>(statusById(memory.get(userId)));

  const load = useCallback(async () => {
    try {
      const next = await listMyLeads(createClient());
      // A card whose status changed since the last check gets a "Moved" badge for a moment.
      const before = previous.current;
      if (before) {
        const changed = next.filter((l) => before.has(l.id) && before.get(l.id) !== statusKey(l)).map((l) => l.id);
        if (changed.length) {
          const until = Date.now() + MOVED_FOR_MS;
          setMoved((m) => ({ ...m, ...Object.fromEntries(changed.map((id) => [id, until])) }));
        }
      }
      previous.current = statusById(next);
      remember(userId, next);
      setLeads(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your leads.");
    }
  }, [userId]);

  useEffect(() => {
    // After a page reload, show the copy saved in this tab while the fresh one loads.
    if (!memory.has(userId)) {
      const stored = readStored(userId);
      if (stored) {
        memory.set(userId, stored);
        previous.current = statusById(stored);
        const t = setTimeout(() => setLeads((cur) => cur ?? stored), 0);
        return () => clearTimeout(t);
      }
    }
  }, [userId]);

  useEffect(() => {
    // The first load runs from a timer callback, like the refreshes, rather than in the effect itself.
    const first = setTimeout(load, 0);
    const timer = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [load]);

  // Drop "Moved" badges once they've had their moment.
  useEffect(() => {
    const ids = Object.keys(moved);
    if (!ids.length) return;
    const soonest = Math.min(...Object.values(moved));
    const t = setTimeout(() => setMoved((m) => Object.fromEntries(Object.entries(m).filter(([, until]) => until > Date.now()))), Math.max(0, soonest - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [moved]);

  const shown = useMemo(() => {
    if (!leads) return [];
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    if (!q) return leads;
    return leads.filter(
      (l) => l.name.toLowerCase().includes(q) || l.address.toLowerCase().includes(q) || l.number.toLowerCase().includes(q) || (digits.length >= 3 && (l.phone ?? "").replace(/\D/g, "").includes(digits)),
    );
  }, [leads, query]);

  const columns = useMemo(() => {
    const by = new Map<string, SetterLead[]>();
    for (const l of shown) {
      const name = myLeadsColumnOf(l.status, l.closerStatus);
      by.set(name, [...(by.get(name) ?? []), l]);
    }
    return MY_LEADS_COLUMNS.map((c) => ({ ...c, leads: by.get(c.name) ?? [] }));
  }, [shown]);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-1 flex-col gap-1">
          <h1 className="text-[26px] font-bold tracking-tight">My leads</h1>
          <p className="flex items-center gap-2 text-[14px] text-muted">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            {leads ? `${leads.length} lead${leads.length === 1 ? "" : "s"}` : "Loading"} · updates by itself as ops and closers move them
          </p>
        </div>
        <label className="flex h-11 w-full max-w-[320px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-muted focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Search my leads</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, address or phone" className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-[#A3AFB1]" />
        </label>
        <Link
          href="/sales/add"
          className="flex h-11 items-center gap-2 rounded-xl bg-brand px-4 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(11,127,128,.25)] hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add a lead
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-4 py-2.5 text-[13px] text-danger-ink">
          {error}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <TopScrollbar target={scrollRef} content={rowRef} />
        {/* The scrollbar is drawn on top (TopScrollbar); this one is hidden but still scrolls with a trackpad, Shift+wheel or touch. */}
        <div ref={scrollRef} className="board-no-scrollbar -mx-1 overflow-x-auto px-1 pb-2 max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-1" role="region" aria-label="My leads by status" tabIndex={-1}>
          <div ref={rowRef} className="flex w-full items-start gap-3">
            {columns.map((c) => (
              <Column
                key={c.name}
                name={c.name}
                color={c.color}
                leads={c.leads}
                loading={leads === null}
                searching={query.trim() !== ""}
                moved={moved}
                height={height}
                expanded={expanded.has(c.name)}
                onToggle={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(c.name)) next.add(c.name);
                    return next;
                  })
                }
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Changes whenever the lead's status changes, on the setter or the closer side. */
function statusKey(l: SetterLead): string {
  return `${l.status}|${l.closerStatus ?? ""}`;
}

function statusById(leads: SetterLead[] | undefined | null): Map<string, string> | null {
  return leads ? new Map(leads.map((l) => [l.id, statusKey(l)])) : null;
}

/** The status to show on a card: where the job is once signed, otherwise the exact setter status. */
export function cardStatus(l: Pick<SetterLead, "status" | "closerStatus">): { label: string; color: string } {
  if (l.closerStatus) return { label: l.closerStatus, color: groupOf(l.closerStatus as CloserStatus)?.color ?? "#5B6B6E" };
  return { label: l.status, color: SETTER_STATUS_COLOR[l.status as SetterStatus] ?? "#5B6B6E" };
}

function Column({
  name,
  color,
  leads,
  loading,
  searching,
  moved,
  height,
  expanded,
  onToggle,
}: {
  name: string;
  color: string;
  leads: SetterLead[];
  loading: boolean;
  searching: boolean;
  moved: Record<string, number>;
  height: number | null;
  expanded: boolean;
  onToggle: () => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const collapsed = !expanded && height !== null;
  const fit = useCardsThatFit(listRef, collapsed, [leads, loading]);
  const hidden = collapsed && !loading ? Math.max(0, leads.length - fit) : 0;

  return (
    <section
      ref={sectionRef}
      aria-label={`${name}, ${leads.length} leads`}
      // The columns share the screen's width (at least 216px each; narrower screens scroll sideways).
      style={{
        ...(height === null ? undefined : collapsed ? { height } : { minHeight: height }),
        background: `color-mix(in srgb, ${color} 6%, #F0F3F3)`,
        borderTopColor: color,
      }}
      className={`@container flex min-w-[216px] flex-1 basis-0 snap-start flex-col max-sm:min-w-[calc(100vw-64px)] gap-2.5 rounded-2xl border-t-[3px] p-2.5 ${height === null ? "min-h-[420px]" : ""}`}
    >
      <header className="flex items-center gap-2 px-1.5 pb-1 pt-1.5">
        <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: color }} aria-hidden="true" />
        <h2 title={name} className="min-w-0 flex-1 truncate text-[13px] font-semibold @[260px]:text-[14px]">{name}</h2>
        <span className="min-w-7 rounded-full bg-white px-2 py-0.5 text-center text-xs font-semibold tabular-nums shadow-[0_1px_2px_rgba(15,26,28,.06)]" style={{ color }}>
          {loading ? "–" : leads.length}
        </span>
      </header>

      {/* Collapsed: only the cards that fully fit show; the rest wait behind "Show more". */}
      <ul ref={listRef} className={`relative flex flex-col gap-2.5 ${collapsed ? "min-h-0 flex-1 overflow-hidden" : ""}`}>
        {loading ? (
          <>
            <li className="h-[86px] rounded-xl bg-white/80 motion-safe:animate-pulse" />
            <li className="h-[86px] rounded-xl bg-white/80 motion-safe:animate-pulse" />
          </>
        ) : leads.length === 0 ? (
          <li className="px-2 py-6 text-center text-xs text-muted">{searching ? "No matches" : "Nobody here"}</li>
        ) : (
          leads.map((l, i) => {
            const off = i >= leads.length - hidden;
            return <LeadCard key={l.id} lead={l} color={color} moved={!!moved[l.id]} delay={Math.min(i, 8) * 30} hidden={off} />;
          })
        )}
      </ul>
      {(hidden > 0 || (expanded && !loading && leads.length > 0)) && (
        <footer className="mt-auto">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => {
              onToggle();
              if (expanded) requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ block: "nearest" }));
            }}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-[13px] font-semibold text-brand-ink hover:bg-[#F3F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {expanded ? "Show less" : `Show ${hidden} more`}
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={expanded ? "rotate-180" : undefined}>
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </footer>
      )}
    </section>
  );
}

function StatusChip({ lead }: { lead: SetterLead }) {
  const st = cardStatus(lead);
  return (
    <span className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${st.color} 12%, white)`, color: `color-mix(in srgb, ${st.color} 85%, #0F1A1C)` }}>
      <span aria-hidden="true" className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: st.color }} />
      <span className="sr-only">Status: </span>
      <span className="truncate">{st.label}</span>
    </span>
  );
}

function LeadCard({ lead, color, moved, delay, hidden }: { lead: SetterLead; color: string; moved: boolean; delay: number; hidden: boolean }) {
  const scheduled = myLeadsColumnOf(lead.status, lead.closerStatus) === "Inspection Scheduled";
  const when = scheduled && lead.inspectionAt ? new Date(lead.inspectionAt).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(",", " ·") : null;
  return (
    <li aria-hidden={hidden || undefined} style={{ animationDelay: `${delay}ms` }} className={`${hidden ? "invisible" : ""} motion-safe:animate-step-in`}>
      <Link
        href={`/sales/leads/${encodeURIComponent(lead.number)}`}
        tabIndex={hidden ? -1 : undefined}
        className={`group flex gap-3 rounded-xl border bg-surface px-3 py-2.5 @[270px]:p-3 shadow-[0_1px_2px_rgba(15,26,28,.05)] transition-[box-shadow,border-color,transform] duration-150 hover:-translate-y-px hover:shadow-[0_8px_20px_rgba(15,26,28,.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
          moved ? "border-brand shadow-[0_0_0_3px_rgba(11,127,128,.18)] motion-safe:animate-settle" : "border-transparent hover:border-line"
        }`}
      >
        <span
          aria-hidden="true"
          className="hidden h-9 w-9 flex-none items-center justify-center rounded-full text-[12px] font-bold @[270px]:flex"
          style={{ background: `color-mix(in srgb, ${color} 14%, white)`, color: `color-mix(in srgb, ${color} 80%, #0F1A1C)` }}
        >
          {initials(lead.name)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold group-hover:text-brand-ink">{lead.name}</span>
            {moved ? (
              <span className="flex-none rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">Moved</span>
            ) : (
              <span className="hidden flex-none text-[11px] text-muted @[250px]:inline">{lead.number}</span>
            )}
          </span>
          {lead.place && (
            <span className="flex items-center gap-1.5 text-[12px] text-[#3E4C4F]">
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-muted">
                <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              <span className="truncate">{lead.place}</span>
            </span>
          )}
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
            {lead.phone && (
              <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="flex-none">
                  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
                </svg>
                {lead.phone}
              </span>
            )}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusChip lead={lead} />
            {when && <span className="ml-auto whitespace-nowrap rounded-full bg-[#E3F1F1] px-2 py-0.5 text-[11px] font-semibold text-brand-ink">{when}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}
