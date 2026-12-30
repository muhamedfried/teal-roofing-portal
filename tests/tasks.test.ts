import { describe, expect, it } from "vitest";
import { dueLabel, fromInputs, sortTasks, taskState, toInputs, type Task } from "@/data/tasks";

// Noon on Tue Dec 29, 2026 in Kansas City (UTC−6).
const NOW = Date.parse("2026-12-29T18:00:00Z");

const task = (over: Partial<Task>): Task => ({
  id: over.id ?? "t",
  leadId: "l",
  title: "Call adjuster",
  description: null,
  dueAt: "2026-12-30T15:00:00Z",
  doneAt: null,
  doneByName: null,
  createdByName: "Test Ops",
  createdAt: "2026-12-28T15:00:00Z",
  ...over,
});

describe("taskState", () => {
  it("is overdue once the due time has passed", () => {
    expect(taskState(task({ dueAt: "2026-12-29T17:59:00Z" }), NOW)).toBe("overdue");
  });
  it("is due today later today (Kansas City day)", () => {
    expect(taskState(task({ dueAt: "2026-12-29T23:30:00Z" }), NOW)).toBe("today");
    // 11:30 PM Kansas City is already the next day in UTC.
    expect(taskState(task({ dueAt: "2026-12-30T05:30:00Z" }), NOW)).toBe("today");
  });
  it("is upcoming from tomorrow on", () => {
    expect(taskState(task({ dueAt: "2026-12-30T15:00:00Z" }), NOW)).toBe("upcoming");
  });
  it("is done once checked off, even if it was overdue", () => {
    expect(taskState(task({ dueAt: "2026-12-01T15:00:00Z", doneAt: "2026-12-29T17:00:00Z" }), NOW)).toBe("done");
  });
});

describe("dueLabel", () => {
  it("says today, tomorrow and yesterday", () => {
    expect(dueLabel("2026-12-29T21:00:00Z", NOW)).toBe("Today, 3:00 PM");
    expect(dueLabel("2026-12-30T15:00:00Z", NOW)).toBe("Tomorrow, 9:00 AM");
    expect(dueLabel("2026-12-28T23:30:00Z", NOW)).toBe("Yesterday, 5:30 PM");
  });
  it("names the weekday this year, and the year otherwise", () => {
    expect(dueLabel("2026-12-03T15:00:00Z", NOW)).toBe("Thu, Dec 3, 9:00 AM");
    expect(dueLabel("2027-01-05T15:00:00Z", NOW)).toBe("Jan 5, 2027, 9:00 AM");
  });
});

describe("date and time inputs", () => {
  it("round-trips", () => {
    const iso = fromInputs("2026-12-30", "09:15")!;
    expect(toInputs(iso)).toEqual({ date: "2026-12-30", time: "09:15" });
  });
  it("rejects empty or bad values", () => {
    expect(fromInputs("", "09:00")).toBeNull();
    expect(fromInputs("2026-12-30", "")).toBeNull();
    expect(fromInputs("12/30/2026", "09:00")).toBeNull();
  });
});

describe("sortTasks", () => {
  it("puts open tasks first by due time, then done ones newest first", () => {
    const sorted = sortTasks([
      task({ id: "done-old", doneAt: "2026-12-20T10:00:00Z" }),
      task({ id: "later", dueAt: "2027-01-02T10:00:00Z" }),
      task({ id: "done-new", doneAt: "2026-12-28T10:00:00Z" }),
      task({ id: "soon", dueAt: "2026-12-29T10:00:00Z" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["soon", "later", "done-new", "done-old"]);
  });
});
