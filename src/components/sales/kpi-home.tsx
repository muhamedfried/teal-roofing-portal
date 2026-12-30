"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { KPI, MEDALS } from "@/config/kpi";
import { loadKpiPage, periodLabel, saveKpiPrizes, setsPerDay, setsPerHour, showRate, timeLeft, type KpiPageData, type KpiPeriod } from "@/data/kpi";
import { kansasCityToday, sampleKpiPage } from "@/data/kpi-sample";
import { createClient } from "@/lib/supabase/client";
import { initials } from "@/components/pipeline/lead-card";

const PERIODS: { value: KpiPeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

/** Last result per period/setter, so switching tabs or pages shows numbers at once while fresh ones load. */
const memory = new Map<string, KpiPageData>();

/** Remembers the "Sample data" switch for this browser tab. */
const SAMPLE_KEY = "teal:kpi-sample";

/**
 * The setter portal's home page: the leaderboard (who set how many leads, with the prizes) on the left;
 * four cards (sets per hour, sets per day, show rate this week and this month) and, for a week or
 * month, leads per day. Opens on Today.
 * Owners see the whole team and can pick one setter. "Sample data" fills the page with made-up
 * numbers for testing; nothing is saved.
 */
export function KpiHome() {
  const [period, setPeriod] = useState<KpiPeriod>("today");
  const [setter, setSetter] = useState<string | null>(null);
  const key = `${period}|${setter ?? ""}`;
  const [data, setData] = useState<KpiPageData | null>(() => memory.get("today|") ?? null);
  const [error, setError] = useState<string | null>(null);
  const [sample, setSample] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setSample(sessionStorage.getItem(SAMPLE_KEY) === "1");
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const toggleSample = () => {
    setSample((on) => {
      try {
        sessionStorage.setItem(SAMPLE_KEY, on ? "0" : "1");
      } catch {}
      return !on;
    });
  };

  const load = useCallback(() => {
    loadKpiPage(createClient(), period, setter).then(
      (d) => {
        memory.set(key, d);
        setData(d);
        setError(null);
        setNow(Date.now());
      },
      (e) => setError(e instanceof Error ? e.message : "Couldn't load your numbers."),
    );
  }, [period, setter, key]);

  useEffect(() => {
    const cached = memory.get(key);
    const first = setTimeout(() => {
      if (cached) setData(cached);
      load();
    }, 0);
    const timer = setInterval(() => document.visibilityState === "visible" && load(), KPI.refreshMs);
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [load, key]);

  // Only show numbers that belong to the tab and person picked (not a previous tab's while loading).
  const real = data && data.period === period && (data.me !== null || (data.setter ?? null) === setter) ? data : null;
  const owner = !!real && real.me === null;
  // Sample data keeps the real prizes and can't be edited.
  const shown = sample ? { ...sampleKpiPage(period, real?.today ?? kansasCityToday(), real?.me ?? "Sample Setter"), prizes: real?.prizes ?? ["", "", ""] } : real;
  const title = !shown ? "Your KPIs" : shown.me ? `Hi, ${shown.me.split(" ")[0]}` : setter ? setter : "Team KPIs";

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1">
          <h1 className="text-[26px] font-bold tracking-tight">{title}</h1>
          <p className="flex items-center gap-2 text-[14px] text-muted">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            {shown ? periodLabel(shown.period, shown.start) : "Loading"} · updates by itself
          </p>
        </div>
        {owner && (
          <label className="flex flex-col gap-1 text-[12px] font-semibold text-muted">
            Show
            <select
              value={setter ?? ""}
              onChange={(e) => setSetter(e.target.value || null)}
              className="h-10 min-w-[190px] rounded-lg border border-line-strong bg-surface px-3 text-[14px] font-medium text-ink focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15"
            >
              <option value="">Whole team</option>
              {(data?.setters ?? []).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          aria-pressed={sample}
          onClick={toggleSample}
          className={`flex h-11 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand ${
            sample ? "border-[#D97706] bg-[#FEF3C7] text-[#92400E]" : "border-line bg-surface text-muted hover:text-ink"
          }`}
        >
          <span aria-hidden="true" className={`relative h-4 w-7 rounded-full transition-colors ${sample ? "bg-[#D97706]" : "bg-line-strong"}`}>
            <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${sample ? "left-3.5" : "left-0.5"}`} />
          </span>
          Sample data
        </button>
        <div role="tablist" aria-label="Period" className="flex gap-1 rounded-xl border border-line bg-surface p-1 shadow-[0_1px_2px_rgba(15,26,28,.04)]">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              role="tab"
              type="button"
              aria-selected={period === p.value}
              onClick={() => setPeriod(p.value)}
              className={`h-9 rounded-lg px-3.5 text-[13px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-brand ${
                period === p.value ? "bg-brand text-white" : "text-muted hover:bg-canvas hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>

      {error && !sample && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-4 py-2.5 text-[13px] text-danger-ink">
          {error}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      {sample && (
        <p role="status" className="rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-4 py-2.5 text-[13px] text-[#92400E]">
          <strong>Sample data.</strong> These numbers are made up for testing and aren&apos;t saved anywhere. Turn off &ldquo;Sample data&rdquo; to see the real ones.
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Leaderboard data={shown} now={now} onSaved={load} />

        <div className="flex min-w-0 flex-col gap-5 max-lg:order-first">
          <StatCards data={shown} />
          {shown && shown.period !== "today" && <PerDayChart data={shown} />}
          {shown?.me && (
            <Link
              href="/sales/add"
              className="flex h-12 items-center justify-center gap-2 self-start rounded-xl bg-brand px-5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(11,127,128,.25)] hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Add a lead
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Stat cards ───────────────────────────────────────────────────────────────

function StatCards({ data }: { data: KpiPageData | null }) {
  if (!data) {
    return (
      <div className="@container">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 @[780px]:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[148px] rounded-2xl border border-line bg-surface motion-safe:animate-pulse" />
          ))}
        </div>
      </div>
    );
  }
  const s = data.stats;
  const when = data.period === "today" ? "today" : data.period === "week" ? "this week" : "this month";
  const worked = s.daysWorked;
  const perHour = setsPerHour(s.leads, worked);
  const perDay = setsPerDay(s.leads, worked);
  // Older data (before show rates were added) falls back to the open period's inspections.
  const rates = s.showRates ?? { week: s.inspections, month: s.inspections };
  const weekRate = showRate(rates.week.ran, rates.week.noShow);
  const monthRate = showRate(rates.month.ran, rates.month.noShow);
  const hours = worked * KPI.shiftHours;

  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 @[780px]:grid-cols-4">
        <Stat
          label="Sets per hour"
          value={worked ? perHour.toFixed(1) : "–"}
          accent="#0B7F80"
          note={worked ? `${s.leads} lead${s.leads === 1 ? "" : "s"} in ${fmtHours(hours)} ${when}` : `No leads ${when} yet`}
          icon={
            <>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </>
          }
        />
        <Stat
          label="Sets per day"
          value={worked ? perDay.toFixed(1) : "–"}
          accent="#7C3AED"
          note={worked ? `${s.leads} lead${s.leads === 1 ? "" : "s"} over ${worked} day${worked === 1 ? "" : "s"} worked` : `No leads ${when} yet`}
          icon={
            <>
              <rect x="3" y="4" width="18" height="17" rx="2" />
              <path d="M3 9h18M8 2v4M16 2v4" />
            </>
          }
        />
        <Stat label="Show rate · week" value={weekRate === null ? "–" : `${weekRate}%`} accent="#16A34A" note={rateNote(rates.week, "this week")} ring={weekRate} />
        <Stat label="Show rate · month" value={monthRate === null ? "–" : `${monthRate}%`} accent="#0E7490" note={rateNote(rates.month, "this month")} ring={monthRate} />
      </div>
    </div>
  );
}

function rateNote(r: { ran: number; noShow: number }, when: string): string {
  const total = r.ran + r.noShow;
  return total ? `${r.ran} of ${total} inspections ran` : `No inspections ${when} yet`;
}

/** 6.5 → "6.5 hrs", 13 → "13 hrs". */
function fmtHours(h: number): string {
  return `${Number.isInteger(h) ? h : h.toFixed(1)} hr${h === 1 ? "" : "s"}`;
}

function Stat({ label, value, note, accent, icon, ring }: { label: string; value: string; note: string; accent: string; icon?: React.ReactNode; ring?: number | null }) {
  return (
    <section aria-label={label} className="motion-safe:animate-step-in relative flex flex-col gap-2 overflow-hidden rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,26,28,.04)]">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ background: accent }} />
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-semibold text-muted">{label}</span>
        {icon && (
          <span aria-hidden="true" className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${accent} 12%, white)`, color: accent }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              {icon}
            </svg>
          </span>
        )}
        {ring !== undefined && <Ring pct={ring} color={accent} />}
      </div>
      <span className="text-[30px] font-bold leading-none tracking-tight tabular-nums sm:text-[38px]">{value}</span>
      <span className="text-[12px] text-muted">{note}</span>
    </section>
  );
}

function Ring({ pct, color }: { pct: number | null; color: string }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  return (
    <svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34" className="ml-auto -rotate-90">
      <circle cx="17" cy="17" r={r} fill="none" stroke="#EEF2F2" strokeWidth="4" />
      {pct !== null && <circle cx="17" cy="17" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} />}
    </svg>
  );
}

// ── Leads per day ────────────────────────────────────────────────────────────

function PerDayChart({ data }: { data: KpiPageData }) {
  const week = data.period === "week";
  // The whole week (days still to come stay empty); for a month, the days so far.
  const days = week
    ? Array.from({ length: 7 }, (_, i) => {
        const key = addDays(data.start, i);
        return { day: key, leads: data.stats.perDay.find((d) => d.day === key)?.leads ?? null };
      })
    : data.stats.perDay.map((d) => ({ day: d.day, leads: d.leads as number | null }));
  const max = Math.max(1, ...days.map((d) => d.leads ?? 0));

  return (
    <section aria-label="Leads per day" className="motion-safe:animate-step-in flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(15,26,28,.04)]">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[15px] font-semibold">Leads per day</h2>
        <span className="text-[12px] text-muted">{data.me ? "Yours" : data.setter ?? "Whole team"}</span>
      </div>
      <ol className="flex h-[170px] items-end gap-1.5 sm:gap-2" aria-label="Leads each day">
        {days.map((d) => {
          const isToday = d.day === data.today;
          const future = d.leads === null;
          const h = future ? 0 : Math.round(((d.leads ?? 0) / max) * 120);
          const [, , dd] = d.day.split("-").map(Number);
          return (
            <li key={d.day} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5" aria-label={`${dayName(d.day)}: ${future ? "still to come" : `${d.leads} lead${d.leads === 1 ? "" : "s"}`}`}>
              {!future && (d.leads ?? 0) > 0 && <span className={`text-[11px] font-semibold tabular-nums text-ink ${week ? "" : "max-sm:hidden"}`}>{d.leads}</span>}
              <span
                className={`w-full max-w-[44px] rounded-t-md ${future ? "border border-dashed border-line-strong bg-transparent" : isToday ? "bg-brand" : "bg-brand-art/70"}`}
                style={{ height: future ? 18 : Math.max(h, (d.leads ?? 0) > 0 ? 6 : 3) }}
              />
              {/* A month is too many labels for a phone: there, only every 5th day and today. */}
              <span className={`text-[11px] ${isToday ? "font-bold text-brand-ink" : "text-muted"} ${!week && !isToday && dd !== 1 && dd % 5 !== 0 ? "max-sm:invisible" : ""}`}>
                {week ? dayName(d.day).slice(0, 3) : dd}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ── Leaderboard (left) ───────────────────────────────────────────────────────

function Leaderboard({ data, now, onSaved }: { data: KpiPageData | null; now: number; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const week = data?.period === "week";
  const rows = data?.leaderboard ?? [];
  const max = rows[0]?.leads ?? 0;
  const isMe = (n: string) => !!data?.me && n.toLowerCase() === data.me.toLowerCase();

  return (
    <section aria-label="Leaderboard" className="motion-safe:animate-step-in flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(15,26,28,.04)] lg:sticky lg:top-6">
      <div className="flex items-center gap-2 px-1">
        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FDF5DC] text-[#C99A06]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" />
            <path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
          </svg>
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-[15px] font-semibold">Leaderboard</h2>
          <span className="text-[11px] text-muted">{data ? (week ? `Leads this week · ${timeLeft(data.endsAt, now)}` : data.period === "today" ? "Leads today" : "Leads this month") : "…"}</span>
        </div>
      </div>

      {week && data && (data.prizes.some(Boolean) || data.canEdit) && !editing && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-canvas px-3 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-[.06em] text-muted">This week&apos;s prizes</span>
          {MEDALS.map((m, i) => (
            <span key={m.label} className="flex items-center gap-2 text-[12px]">
              <span className="w-7 flex-none rounded-full px-1.5 text-center text-[10px] font-bold" style={{ background: m.soft, color: m.color }}>
                {m.label}
              </span>
              <span className={`truncate ${data.prizes[i] ? "font-medium" : "text-muted"}`}>{data.prizes[i] || "Not set yet"}</span>
            </span>
          ))}
          {data.canEdit && (
            <button type="button" onClick={() => setEditing(true)} className="mt-0.5 self-start text-[12px] font-semibold text-brand-ink hover:underline focus-visible:ring-2 focus-visible:ring-brand">
              Edit prizes
            </button>
          )}
        </div>
      )}
      {editing && data && (
        <PrizeEditor
          prizes={data.prizes}
          onDone={(saved) => {
            setEditing(false);
            if (saved) onSaved();
          }}
        />
      )}

      {!data ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-11 rounded-xl bg-canvas motion-safe:animate-pulse" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="px-2 py-6 text-center text-[13px] text-muted">No leads yet. The first one takes the lead.</p>
      ) : (
        <ol className="flex flex-col">
          {rows.map((r, i) => {
            const medal = i < 3 ? MEDALS[i] : null;
            const me = isMe(r.setter);
            return (
              <li key={r.setter} style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }} className={`motion-safe:animate-step-in flex items-center gap-2.5 rounded-xl px-2 py-2 ${me ? "bg-[#E3F1F1]" : ""}`}>
                <span
                  className="flex h-6 w-6 flex-none items-center justify-center rounded-full text-[11px] font-bold tabular-nums"
                  style={medal ? { background: medal.soft, color: medal.color } : { color: "#5B6B6E" }}
                >
                  {i + 1}
                </span>
                <span aria-hidden="true" className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-[#EEF2F2] text-[11px] font-bold text-[#3E4C4F]">
                  {initials(r.setter)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                    {r.setter}
                    {me && <span className="rounded-full bg-brand px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white">You</span>}
                  </span>
                  <span aria-hidden="true" className="h-1 w-full overflow-hidden rounded-full bg-[#EEF2F2]">
                    <span className="block h-full rounded-full" style={{ width: `${max ? Math.max(6, (r.leads / max) * 100) : 0}%`, background: medal?.color ?? "#14A3A3" }} />
                  </span>
                </span>
                <span className="flex-none text-right text-[14px] font-bold tabular-nums">
                  {r.leads}
                  <span className="ml-0.5 text-[11px] font-normal text-muted">{r.leads === 1 ? " lead" : " leads"}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="px-1 text-[11px] text-muted">Ties go to whoever got there first.</p>
    </section>
  );
}

function PrizeEditor({ prizes, onDone }: { prizes: string[]; onDone: (saved: boolean) => void }) {
  const [draft, setDraft] = useState([0, 1, 2].map((i) => prizes[i] ?? ""));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setErr(null);
        try {
          await saveKpiPrizes(createClient(), draft);
          onDone(true);
        } catch (x) {
          setErr(x instanceof Error ? x.message : "Couldn't save the prizes.");
        } finally {
          setSaving(false);
        }
      }}
      className="flex flex-col gap-2 rounded-xl bg-canvas p-3"
    >
      <span className="text-[12px] font-semibold">Weekly prizes · carry over until you change them</span>
      {MEDALS.map((m, i) => (
        <label key={m.label} className="flex items-center gap-2 text-[12px] font-semibold" style={{ color: m.color }}>
          <span className="w-7">{m.label}</span>
          <input
            value={draft[i]}
            maxLength={80}
            placeholder={["$100 gift card", "$50 gift card", "Lunch on us"][i]}
            onChange={(e) => setDraft((d) => d.map((v, j) => (j === i ? e.target.value : v)))}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-2.5 text-[13px] font-normal text-ink placeholder:text-[#A3AFB1] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20"
          />
        </label>
      ))}
      {err && (
        <p role="alert" className="text-[12px] text-danger-ink">
          {err}
        </p>
      )}
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={() => onDone(false)} className="h-8 rounded-lg px-3 text-[12px] font-semibold text-muted hover:bg-surface">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="h-8 rounded-lg bg-brand px-3 text-[12px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function dayName(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}
