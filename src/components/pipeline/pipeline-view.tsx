"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { COMPANY } from "@/config/company";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { BOARD_STATUSES, CLOSER_STATUSES, groupOf, isActive, isClosed, ON_HOLD, OPEN_STATUSES } from "@/config/statuses";
import { alertsFor, daysInStatus, isOverdue } from "@/domain/rules/alerts";
import type { Lead } from "@/domain/types";
import { useLeads } from "@/components/leads/leads-provider";
import { Board } from "./board";
import { ListTable } from "./list-table";
import { NeedsAttention } from "./side-panels";
import type { CardDensity } from "./lead-card";

type SavedView = "all" | "hold" | "mine" | "overdue";
type SortKey = "newest" | "days" | "updated" | "name";
type Prefs = {
  view: "board" | "list";
  saved: SavedView;
  setter: string;
  closer: string;
  carrier: string;
  status: string;
  sort: SortKey;
  density: CardDensity;
  hideEmpty: boolean;
  showClosed: boolean;
};

const DEFAULTS: Prefs = { view: "board", saved: "all", setter: "", closer: "", carrier: "", status: "", sort: "newest", density: "comfortable", hideEmpty: false, showClosed: false };
const PREFS_KEY = "tr.pipeline.prefs.v3";
/** Settings saved before "Newest first" existed: kept, except the old default sort. */
const OLD_PREFS_KEY = "tr.pipeline.prefs.v2";

/** Pipeline view settings, remembered between visits in this browser. */
const prefsStore = (() => {
  let current: Prefs | null = null;
  const listeners = new Set<() => void>();
  const read = (): Prefs => {
    if (current) return current;
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      const old = raw ? null : localStorage.getItem(OLD_PREFS_KEY);
      const stored: Partial<Prefs> = raw ? JSON.parse(raw) : old ? { ...JSON.parse(old), sort: undefined } : {};
      if (stored.sort === undefined) delete stored.sort;
      const fromUrl = new URLSearchParams(window.location.search).get("view");
      current = { ...DEFAULTS, ...stored, ...(fromUrl === "overdue" ? { saved: "overdue" as const } : {}) };
    } catch {
      current = DEFAULTS; // storage unavailable: defaults are fine
    }
    return current;
  };
  return {
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get: read,
    set(p: Partial<Prefs>) {
      current = { ...read(), ...p };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(current));
      } catch {
        /* ignore */
      }
      listeners.forEach((fn) => fn());
    },
  };
})();

function usePrefs(): [Prefs, (p: Partial<Prefs>) => void] {
  const prefs = useSyncExternalStore(prefsStore.subscribe, prefsStore.get, () => DEFAULTS);
  return [prefs, prefsStore.set];
}

const same = (a: string | null, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
const options = (values: (string | null)[]) =>
  [...new Set(values.filter((v): v is string => Boolean(v?.trim())))].sort((a, b) => a.localeCompare(b)).map((v) => ({ value: v, label: v }));

/** The closer side: every lead whose contingency is signed. */
export function PipelineView() {
  const { leads: all, now, viewer, loading, loadError, retry } = useLeads();
  const [prefs, setPref] = usePrefs();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" focuses search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "/" && !(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable))) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const jobs = useMemo(() => all.filter((l) => l.closerStatus !== null), [all]);
  const open = useMemo(() => jobs.filter((l) => !isClosed(l.closerStatus)), [jobs]);
  const onHold = useMemo(() => jobs.filter((l) => l.closerStatus === ON_HOLD), [jobs]);
  const active = useMemo(() => jobs.filter((l) => isActive(l.closerStatus)), [jobs]);
  const holdTab = prefs.saved === "hold";
  const closedStatusPicked = isClosed((prefs.status || null) as Lead["closerStatus"]);
  const includeClosed = prefs.view === "list" && (prefs.showClosed || closedStatusPicked);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (includeClosed ? jobs : open).filter((l) => {
      // On Hold only shows in its own tab.
      if (l.closerStatus === ON_HOLD && !holdTab) return false;
      if (prefs.saved === "overdue" && !isOverdue(l, now)) return false;
      if (prefs.saved === "mine" && !(viewer.name && (same(l.closer, viewer.name) || same(l.setter, viewer.name)))) return false;
      if (prefs.setter && !same(l.setter, prefs.setter)) return false;
      if (prefs.closer && !same(l.closer, prefs.closer)) return false;
      if (prefs.carrier && !same(l.carrier, prefs.carrier)) return false;
      if (prefs.status && l.closerStatus !== prefs.status) return false;
      if (q) {
        const hay = `${l.name} ${l.street ?? ""} ${l.city ?? ""} ${l.phone ?? ""} ${l.claimNumber ?? ""} ${l.number}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, open, includeClosed, prefs, query, now, viewer.name, holdTab]);

  const sortKey = prefs.sort;
  // "Newest first": the job that most recently entered its column sits on top.
  const enteredAt = (l: Lead) => l.closerStatusChangedAt ?? l.createdAt;
  const sort = (a: Lead, b: Lead) =>
    sortKey === "name"
      ? a.name.localeCompare(b.name)
      : sortKey === "updated"
        ? b.updatedAt.localeCompare(a.updatedAt)
        : sortKey === "days"
          ? daysInStatus(b, now) - daysInStatus(a, now)
          : enteredAt(b).localeCompare(enteredAt(a));

  const filtersOn = Boolean(prefs.setter || prefs.closer || prefs.carrier || prefs.status || query);
  const alertCount = loading ? 0 : alertsFor(jobs, now).length;
  const inGroup = (name: string) => active.filter((l) => l.closerStatus && groupOf(l.closerStatus).name === name).length;
  const usedStatuses = new Set(active.map((l) => l.closerStatus)).size;

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line bg-surface px-5 py-4 sm:px-7">
        <div className="flex min-w-[220px] flex-1 flex-col">
          <h1 className="text-2xl font-bold">Pipeline</h1>
          <p className="text-[13px] text-muted">Every signed contingency · drag a card to any status</p>
        </div>
        <label className="flex h-11 min-w-0 flex-[1_1_260px] items-center gap-2 rounded-lg border border-line-strong bg-[#F8FAFA] px-3 focus-within:ring-2 focus-within:ring-brand sm:max-w-[380px]">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5B6B6E" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Search leads</span>
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search name, address, phone, claim #, TR number"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
          />
          <kbd className="hidden rounded border border-line-strong px-1.5 text-[11px] text-muted sm:inline">/</kbd>
        </label>
        <NotificationBell alertCount={alertCount} alertsHref="#needs-attention" />
      </header>

      <div className="flex flex-col gap-[18px] px-5 pb-10 pt-5 sm:px-7">
        <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
          <Kpi label="Active jobs" value={loading ? null : String(active.length)} sub={`across ${usedStatuses} statuses · ${onHold.length} on hold`} />
          <Kpi label="With insurance" value={loading ? null : String(inGroup("Insurance"))} sub="claim filed to approved" />
          <Kpi label="Supplement & deposit" value={loading ? null : String(inGroup("Supplement"))} sub="supplement or deposit collected" />
          <Kpi label="Install" value={loading ? null : String(inGroup("Install"))} sub="materials ordered to walkthrough" />
          <div className="col-span-2 rounded-[10px] border border-line bg-surface px-4 py-3.5 sm:col-span-1">
            <p className="text-xs text-muted">5★ Google reviews</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {COMPANY.fiveStarReviews} <span className="text-[13px] font-medium text-muted">/ {COMPANY.reviewGoal}</span>
            </p>
            <div className="mt-2 h-1.5 rounded-full bg-[#E6EBEB]" role="progressbar" aria-label="Progress to review goal" aria-valuemin={0} aria-valuemax={COMPANY.reviewGoal} aria-valuenow={COMPANY.fiveStarReviews}>
              <div className="h-1.5 rounded-full bg-brand-art" style={{ width: `${(COMPANY.fiveStarReviews / COMPANY.reviewGoal) * 100}%` }} />
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Saved views"
            value={prefs.saved}
            onChange={(v) => setPref({ saved: v as SavedView })}
            options={[
              { value: "all", label: "All jobs" },
              {
                value: "hold",
                label: (
                  <span className="flex items-center gap-1.5">
                    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                      <path d="M9 5v14M15 5v14" />
                    </svg>
                    On hold
                    <span className={`min-w-5 rounded-full px-1.5 text-[11px] font-bold tabular-nums ${onHold.length ? "bg-[#FDECD3] text-[#8A4B00]" : "bg-[#DDE3E3] text-muted"}`}>
                      {loading ? "–" : onHold.length}
                    </span>
                  </span>
                ),
              },
              { value: "mine", label: "My jobs" },
              { value: "overdue", label: "Overdue" },
            ]}
          />
          <Select label="Closer" value={prefs.closer} onChange={(v) => setPref({ closer: v })} options={options(jobs.map((l) => l.closer))} />
          <Select label="Setter" value={prefs.setter} onChange={(v) => setPref({ setter: v })} options={options(jobs.map((l) => l.setter))} />
          <Select label="Carrier" value={prefs.carrier} onChange={(v) => setPref({ carrier: v })} options={options(jobs.map((l) => l.carrier))} />
          <Select
            label="Status"
            value={prefs.status}
            onChange={(v) => setPref({ status: v, ...(isClosed((v || null) as Lead["closerStatus"]) ? { view: "list" as const } : {}) })}
            options={CLOSER_STATUSES.filter((s) => s !== ON_HOLD).map((s) => ({ value: s, label: isClosed(s) ? `${s} (closed)` : s }))}
          />
          {filtersOn && (
            <button
              type="button"
              onClick={() => {
                setPref({ setter: "", closer: "", carrier: "", status: "" });
                setQuery("");
              }}
              className="h-10 rounded-lg px-2.5 text-[13px] font-semibold text-brand-ink hover:bg-[#E9EEEE]"
            >
              Clear filters
            </button>
          )}
          <span className="hidden flex-1 md:block" />
          <Select
            label="Sort"
            value={prefs.sort}
            onChange={(v) => setPref({ sort: (v || "newest") as SortKey })}
            options={[
              { value: "newest", label: "Newest first" },
              { value: "days", label: "Days in status" },
              { value: "updated", label: "Recently updated" },
              { value: "name", label: "Homeowner A–Z" },
            ]}
            noAll
          />
          {prefs.view === "board" ? (
            <>
              <Toggle label="Hide empty statuses" on={prefs.hideEmpty} onChange={(v) => setPref({ hideEmpty: v })} />
              <Segmented
                label="Density"
                value={prefs.density}
                onChange={(v) => setPref({ density: v as CardDensity })}
                options={[
                  { value: "comfortable", label: "Comfortable" },
                  { value: "compact", label: "Compact" },
                ]}
              />
            </>
          ) : (
            <Toggle label="Show closed" on={prefs.showClosed} onChange={(v) => setPref({ showClosed: v })} />
          )}
          <Segmented
            label="View"
            value={prefs.view}
            onChange={(v) => setPref({ view: v as Prefs["view"] })}
            options={[
              { value: "board", label: "Board" },
              { value: "list", label: "List" },
            ]}
          />
        </div>

        {loadError ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center">
            <p className="font-semibold">We couldn&apos;t load the pipeline.</p>
            <p className="text-[13px] text-muted">Check your connection, then try again.</p>
            <button type="button" onClick={retry} className="h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover">
              Try again
            </button>
          </div>
        ) : prefs.saved === "mine" && !viewer.name ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
            <p className="font-semibold">Your account has no name yet.</p>
            <p className="mt-1 text-[13px] text-muted">&quot;My jobs&quot; matches the closer and setter names on each lead to your name.</p>
          </div>
        ) : (
          <>
            {(filtersOn || prefs.saved !== "all") && (
              <p className="-mb-2 text-xs text-muted" aria-live="polite">
                Showing {filtered.length} of {includeClosed ? jobs.length : open.length} jobs
              </p>
            )}
            {holdTab && (
              <div role="note" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F3D9B1] bg-[#FFF6E8] px-4 py-3">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#FDECD3] text-[#B45309]" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                    <path d="M9 5v14M15 5v14" />
                  </svg>
                </span>
                <div className="min-w-[220px] flex-1">
                  <p className="text-[13px] font-semibold text-[#6E3B00]">
                    {onHold.length === 0 ? "No jobs on hold" : onHold.length === 1 ? "1 job on hold" : `${onHold.length} jobs on hold`}
                  </p>
                  <p className="text-xs text-[#8A5A1F]">Drag a job into On Hold to pause it, or out of it to pick it back up. On Hold only shows on this tab.</p>
                </div>
                <button type="button" onClick={() => setPref({ saved: "all" })} className="h-9 rounded-lg border border-[#E8C48F] bg-surface px-3 text-[13px] font-semibold text-[#6E3B00] hover:bg-[#FFFBF5]">
                  Back to all jobs
                </button>
              </div>
            )}
            {prefs.view === "board" ? (
              <Board key={holdTab ? "hold" : "all"} statuses={holdTab ? OPEN_STATUSES : BOARD_STATUSES} leads={filtered} sort={sort} density={prefs.density} loading={loading} hideEmpty={prefs.hideEmpty || filtersOn} />
            ) : (
              <ListTable leads={filtered} loading={loading} />
            )}
          </>
        )}

        <NeedsAttention />
        <p className="text-xs text-muted">{BOARD_STATUSES.length} board statuses · On Hold has its own tab · finished jobs (Paid, Completed, Closed, Denied) are in the list with &quot;Show closed&quot;.</p>
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex h-10 items-center gap-2 rounded-lg border px-3 text-[13px] focus-visible:ring-2 focus-visible:ring-brand ${on ? "border-brand bg-[#EAF5F5] font-semibold text-brand-ink" : "border-line-strong bg-surface"}`}
    >
      <span className={`relative h-4 w-7 rounded-full transition-colors duration-150 ${on ? "bg-brand" : "bg-[#C9D3D4]"}`} aria-hidden="true">
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-[left] duration-150 ${on ? "left-[14px]" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string | null; sub: string; tone?: "success" }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface px-4 py-3.5">
      <p className="text-xs text-muted">{label}</p>
      {value === null ? (
        <div className="mt-2 h-6 w-14 animate-pulse rounded bg-[#EEF2F2]" />
      ) : (
        <p className={`mt-1 text-2xl font-bold tabular-nums ${tone === "success" ? "text-success" : ""}`}>{value}</p>
      )}
      <p className="truncate text-xs text-muted">{sub}</p>
    </div>
  );
}

function Segmented({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: ReactNode }[] }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-[#E9EEEE] p-[3px]">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={`h-9 whitespace-nowrap rounded-md px-3 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand ${
              on ? "bg-surface font-semibold shadow-[0_1px_2px_rgba(0,0,0,.06)]" : "text-[#3E4C4F] hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
  noAll,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  noAll?: boolean;
}): ReactNode {
  return (
    <label
      className={`relative flex h-10 min-w-[150px] flex-1 items-center rounded-lg border bg-surface text-[13px] focus-within:ring-2 focus-within:ring-brand md:flex-none ${
        value && !noAll ? "border-brand text-brand-ink" : "border-line-strong"
      }`}
    >
      <span className="pointer-events-none pl-3 text-muted">{label}:</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pl-1 pr-8 font-medium outline-none"
      >
        {!noAll && <option value="">All</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute right-2.5 text-muted">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </label>
  );
}
