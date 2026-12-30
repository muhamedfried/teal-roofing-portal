import type { SupabaseClient } from "@supabase/supabase-js";
import { KPI } from "@/config/kpi";

export type KpiRow = { setter: string; leads: number };
export type KpiBoardData = {
  /** Monday of the week shown, "YYYY-MM-DD". */
  week: string;
  /** Monday of the current week. */
  thisWeek: string;
  endsAt: string;
  rows: KpiRow[];
  prizes: string[]; // [1st, 2nd, 3rd]
  canEdit: boolean;
};
export type Ranked = KpiRow & { place: number; points: number };

/** The board for a week (this week when `week` is left out). `link`: the public setter link's key. */
export async function loadKpiBoard(sb: SupabaseClient, { week, link }: { week?: string; link?: string } = {}): Promise<KpiBoardData> {
  const { data, error } = await sb.rpc("kpi_board", { p_week: week ?? null, p_link: link ?? null });
  if (error) throw new Error(error.message || "Couldn't load the board.");
  const d = data as { week: string; thisWeek: string; endsAt: string; rows: KpiRow[]; prizes: { place: number; prize: string }[]; canEdit: boolean };
  const prizes = [1, 2, 3].map((p) => d.prizes.find((x) => x.place === p)?.prize ?? "");
  return { week: d.week, thisWeek: d.thisWeek, endsAt: d.endsAt, rows: d.rows ?? [], prizes, canEdit: !!d.canEdit };
}

export async function saveKpiPrizes(sb: SupabaseClient, prizes: string[]): Promise<void> {
  const { error } = await sb.rpc("set_kpi_prizes", { p_first: prizes[0] ?? "", p_second: prizes[1] ?? "", p_third: prizes[2] ?? "" });
  if (error) throw new Error(error.message || "Couldn't save the prizes.");
}

/** Rows come most-leads-first with ties already broken (first to get there wins). */
export function rank(rows: KpiRow[]): Ranked[] {
  return rows.map((r, i) => ({ ...r, place: i + 1, points: r.leads * KPI.pointsPerLead }));
}

/** "YYYY-MM-DD" ± weeks. */
export function shiftWeek(week: string, by: number): string {
  const [y, m, d] = week.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + by * 7));
  return t.toISOString().slice(0, 10);
}

/** "Dec 21 – 27" or "Dec 28 – Jan 3". */
export function weekLabel(week: string): string {
  const [y, m, d] = week.split("-").map(Number);
  const a = new Date(Date.UTC(y, m - 1, d));
  const b = new Date(Date.UTC(y, m - 1, d + 6));
  const mon = (x: Date) => x.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  return a.getUTCMonth() === b.getUTCMonth() ? `${mon(a)} ${a.getUTCDate()} – ${b.getUTCDate()}` : `${mon(a)} ${a.getUTCDate()} – ${mon(b)} ${b.getUTCDate()}`;
}

/** "2 days 5 hours left", "5 hours left", "Under an hour left". */
export function timeLeft(endsAt: string, now: number): string {
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return "Final";
  const h = Math.floor(ms / 3_600_000);
  const days = Math.floor(h / 24);
  const hours = h % 24;
  if (days > 0) return `${days} day${days === 1 ? "" : "s"}${hours ? ` ${hours} hour${hours === 1 ? "" : "s"}` : ""} left`;
  if (h > 0) return `${h} hour${h === 1 ? "" : "s"} left`;
  return "Under an hour left";
}

// ── KPI page (setter portal home) ──────────────────────────────────────────

export type KpiPeriod = "today" | "week" | "month";
export type KpiPageData = {
  period: KpiPeriod;
  /** First day, "YYYY-MM-DD". */
  start: string;
  /** Day after the last day (exclusive). */
  end: string;
  today: string;
  endsAt: string;
  /** The signed-in setter's name (null for owners). */
  me: string | null;
  /** Whose numbers these are; null = whole team. */
  setter: string | null;
  canEdit: boolean;
  prizes: string[];
  leaderboard: KpiRow[];
  setters: string[];
  stats: {
    leads: number;
    daysWorked: number;
    daysSoFar: number;
    perDay: { day: string; leads: number }[];
    inspections: { ran: number; noShow: number; reschedule: number; waiting: number };
    /** This week's and this month's inspections, whichever period is open. */
    showRates: { week: { ran: number; noShow: number }; month: { ran: number; noShow: number } };
  };
};

export async function loadKpiPage(sb: SupabaseClient, period: KpiPeriod, setter?: string | null): Promise<KpiPageData> {
  const { data, error } = await sb.rpc("kpi_page", { p_period: period, p_setter: setter ?? null });
  if (error) throw new Error(error.message || "Couldn't load your numbers.");
  return data as KpiPageData;
}

/** Leads ÷ days worked (days with at least one lead), one decimal. 0 when no days worked. */
export function setsPerDay(leads: number, daysWorked: number): number {
  return daysWorked > 0 ? Math.round((leads / daysWorked) * 10) / 10 : 0;
}

/** Leads ÷ (days worked × hours in a shift), one decimal. 0 when no days worked. */
export function setsPerHour(leads: number, daysWorked: number, shiftHours: number = KPI.shiftHours): number {
  const hours = daysWorked * shiftHours;
  return hours > 0 ? Math.round((leads / hours) * 10) / 10 : 0;
}

/** Inspections that ran ÷ (ran + no-shows), as a whole percent; null when there's nothing to count yet. */
export function showRate(ran: number, noShow: number): number | null {
  const total = ran + noShow;
  return total > 0 ? Math.round((ran / total) * 100) : null;
}

/** "Today · Mon, Dec 28", "This week · Dec 28 – Jan 3", "This month · December". */
export function periodLabel(period: KpiPeriod, start: string): string {
  const [y, m, d] = start.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (period === "today") return `Today · ${date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })}`;
  if (period === "week") return `This week · ${weekLabel(start)}`;
  return `This month · ${date.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}`;
}
