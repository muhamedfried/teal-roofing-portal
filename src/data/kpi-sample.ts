import type { KpiPageData, KpiPeriod } from "@/data/kpi";

/**
 * Made-up KPI numbers for trying out the KPI page ("Sample data" switch). Nothing here is saved
 * or read from Supabase. The same day always gives the same numbers, so the page doesn't jump around.
 * Delete this file (and the switch in kpi-home.tsx) once testing is done.
 */
export function sampleKpiPage(period: KpiPeriod, today: string, me: string | null = "Sample Setter"): KpiPageData {
  const start = period === "today" ? today : period === "week" ? mondayOf(today) : today.slice(0, 8) + "01";
  const end = period === "today" ? addDays(start, 1) : period === "week" ? addDays(start, 7) : firstOfNextMonth(start);

  const perDay: { day: string; leads: number }[] = [];
  for (let d = start; d < end && d <= today; d = addDays(d, 1)) {
    const dow = new Date(d + "T12:00:00Z").getUTCDay(); // 0 = Sunday
    // Sundays off; Saturdays light; weekdays 2–8 leads.
    const leads = dow === 0 ? 0 : dow === 6 ? Math.floor(rand(d, 1) * 3) : 2 + Math.floor(rand(d, 2) * 7);
    perDay.push({ day: d, leads });
  }
  const leads = perDay.reduce((t, d) => t + d.leads, 0);
  const daysWorked = perDay.filter((d) => d.leads > 0).length;

  // Inspections a few days after the leads were set: about 2 in 3 run.
  const ran = Math.round(leads * 0.45);
  const noShow = Math.round(leads * 0.2);

  return {
    period,
    start,
    end,
    today,
    endsAt: end + "T06:00:00Z",
    me,
    setter: me,
    canEdit: false,
    prizes: ["", "", ""],
    leaderboard: sampleBoard(me, leads, perDay.length, today + period),
    setters: [],
    stats: {
      leads,
      daysWorked,
      daysSoFar: perDay.length,
      perDay,
      inspections: { ran, noShow, reschedule: Math.round(leads * 0.05), waiting: Math.round(leads * 0.3) },
      showRates: { week: { ran: 11, noShow: 4 }, month: { ran: 38, noShow: 20 } },
    },
  };
}

/** Made-up teammates around the sample setter, most leads first. */
function sampleBoard(me: string | null, myLeads: number, days: number, seed: string): { setter: string; leads: number }[] {
  const others = ["Alex Rivera", "Jordan Lee", "Sam Carter", "Taylor Brooks"].map((setter, i) => ({
    setter,
    leads: Math.round(days * (1 + rand(seed + setter, i + 3) * 6)),
  }));
  const rows = me ? [...others, { setter: me, leads: myLeads }] : others;
  return rows.sort((a, b) => b.leads - a.leads);
}

/** Today in Kansas City, "YYYY-MM-DD". */
export function kansasCityToday(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
}

/** 0 ≤ n < 1, always the same for the same day and salt. */
function rand(day: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function mondayOf(day: string): string {
  const dow = new Date(day + "T12:00:00Z").getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

function firstOfNextMonth(first: string): string {
  const [y, m] = first.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}
