import { describe, expect, it } from "vitest";
import { rank, setsPerHour, shiftWeek, timeLeft, weekLabel } from "@/data/kpi";
import { KPI } from "@/config/kpi";

describe("setter leaderboard", () => {
  it("gives points per lead and keeps the database's order (ties already broken)", () => {
    const r = rank([
      { setter: "Noah Freeman", leads: 4 },
      { setter: "Tim Schoenecker", leads: 4 },
      { setter: "Ethan Kernekin", leads: 1 },
    ]);
    expect(r.map((x) => [x.place, x.points])).toEqual([
      [1, 4 * KPI.pointsPerLead],
      [2, 4 * KPI.pointsPerLead],
      [3, KPI.pointsPerLead],
    ]);
  });
  it("labels and moves between weeks", () => {
    expect(weekLabel("2026-12-21")).toBe("Dec 21 – 27");
    expect(weekLabel("2026-12-28")).toBe("Dec 28 – Jan 3");
    expect(shiftWeek("2026-12-28", -1)).toBe("2026-12-21");
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
  });
  it("counts down to the end of the week", () => {
    const end = "2026-12-28T06:00:00Z";
    expect(timeLeft(end, Date.parse("2026-12-25T23:00:00Z"))).toBe("2 days 7 hours left");
    expect(timeLeft(end, Date.parse("2026-12-28T01:00:00Z"))).toBe("5 hours left");
    expect(timeLeft(end, Date.parse("2026-12-28T05:30:00Z"))).toBe("Under an hour left");
    expect(timeLeft(end, Date.parse("2026-12-28T07:00:00Z"))).toBe("Final");
  });
});

describe("setter KPI page", async () => {
  const { periodLabel, setsPerDay, showRate } = await import("@/data/kpi");
  it("works out sets per day from days worked", () => {
    expect(setsPerDay(26, 10)).toBe(2.6);
    expect(setsPerDay(7, 3)).toBe(2.3);
    expect(setsPerDay(0, 0)).toBe(0);
  });
  it("works out show rate from inspections that ran and no-shows", () => {
    expect(showRate(15, 14)).toBe(52);
    expect(showRate(3, 0)).toBe(100);
    expect(showRate(0, 0)).toBeNull();
  });
  it("labels the period", () => {
    expect(periodLabel("today", "2026-12-28")).toBe("Today · Mon, Dec 28");
    expect(periodLabel("week", "2026-12-28")).toBe("This week · Dec 28 – Jan 3");
    expect(periodLabel("month", "2026-12-01")).toBe("This month · December");
  });
});

describe("setsPerHour", () => {
  it("divides leads by days worked × shift hours", () => {
    expect(setsPerHour(26, 10, 6.5)).toBe(0.4);
    expect(setsPerHour(13, 2, 6.5)).toBe(1);
  });
  it("is 0 when no days were worked", () => {
    expect(setsPerHour(0, 0, 6.5)).toBe(0);
  });
});

describe("sample KPI data", () => {
  it("is the same every time for the same day and stays inside the period", async () => {
    const { sampleKpiPage } = await import("@/data/kpi-sample");
    const a = sampleKpiPage("week", "2026-12-29");
    expect(a).toEqual(sampleKpiPage("week", "2026-12-29"));
    expect(a.start).toBe("2026-12-28");
    expect(a.stats.perDay.map((d) => d.day)).toEqual(["2026-12-28", "2026-12-29"]);
    expect(a.stats.leads).toBe(a.stats.perDay.reduce((t, d) => t + d.leads, 0));
    const m = sampleKpiPage("month", "2026-12-29");
    expect(m.start).toBe("2026-12-01");
    expect(m.end).toBe("2027-01-01");
    expect(m.stats.perDay).toHaveLength(29);
    expect(sampleKpiPage("today", "2026-12-29").stats.perDay).toHaveLength(1);
  });
});
