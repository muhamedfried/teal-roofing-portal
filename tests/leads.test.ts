import { describe, expect, it } from "vitest";
import { BOARD_STATUSES, CLOSED_STATUSES, CLOSER_STATUSES, OPEN_STATUSES, SETTER_STATUSES, groupOf } from "@/config/statuses";
import { toLead, toRowPatch, type LeadRow } from "@/data/leads";
import { alertsFor, daysInStatus, daysSinceUpdate, isOverdue, needsClaimFollowUp } from "@/domain/rules/alerts";
import { fromLocalInput, toLocalInput } from "@/lib/format";

const now = new Date("2026-12-14T18:00:00Z");
const row = (over: Partial<LeadRow> = {}): LeadRow => ({
  id: "u1",
  lead_number: "TR-1001",
  name: "Tristen Clark",
  phone: "(816) 896-2792",
  email: null,
  street: "7655 N Everton Ave",
  city: "Kansas City",
  state: "MO",
  zip: "64152",
  setter_status: "Contingency Signed",
  closer_status: "Contingency Signed",
  setter: "Tim Schoenecker",
  closer: "Brandon Hunter",
  lead_source: "Not recorded",
  carrier: null,
  claim_number: null,
  inspection_at: null,
  next_step: null,
  photos_url: null,
  setter_notes: [],
  closer_notes: [
    { id: "n1", text: "old", author_id: null, author_name: "Monday", at: "2026-12-01T00:00:00Z" },
    { id: "n2", text: "new", author_id: "p1", author_name: "Test Closer", at: "2026-12-10T00:00:00Z" },
  ],
  files: null,
  setter_status_changed_at: "2026-11-24T18:15:43Z",
  closer_status_changed_at: "2026-12-09T22:56:15Z",
  created_at: "2026-11-24T18:15:43Z",
  updated_at: "2026-12-14T00:00:00Z",
  ...over,
});

describe("statuses match Monday and the database", () => {
  it("has every Monday group once", () => {
    expect(SETTER_STATUSES).toHaveLength(11);
    expect(CLOSER_STATUSES).toHaveLength(19);
    expect(new Set(CLOSER_STATUSES).size).toBe(19);
    expect(CLOSER_STATUSES.indexOf("Retail Quote")).toBe(CLOSER_STATUSES.indexOf("Adjuster Met Waiting") + 1);
    expect(BOARD_STATUSES).toContain("Retail Quote");
    expect(groupOf("Retail Quote").name).toBe("Retail");
  });
  it("splits closer statuses into board columns and closed ones", () => {
    expect(OPEN_STATUSES.length + CLOSED_STATUSES.length).toBe(CLOSER_STATUSES.length);
    expect(OPEN_STATUSES[0]).toBe("On Hold"); // far left, On hold tab only
    expect(OPEN_STATUSES.at(-1)).toBe("Cancelled"); // far right
    expect(BOARD_STATUSES[0]).toBe("Contingency Signed"); // All jobs: no On Hold column
    expect(BOARD_STATUSES).not.toContain("On Hold");
    expect(OPEN_STATUSES).not.toContain("Paid");
    for (const s of CLOSER_STATUSES) expect(groupOf(s).color).toMatch(/^#/);
  });
});

describe("rows → leads", () => {
  it("maps columns and puts the newest note first", () => {
    const l = toLead(row());
    expect(l.number).toBe("TR-1001");
    expect(l.closerStatus).toBe("Contingency Signed");
    expect(l.closerNotes.map((n) => n.text)).toEqual(["new", "old"]);
    expect(l.files).toEqual([]);
  });
  it("turns screen edits into column updates, blanks into empty", () => {
    expect(toRowPatch({ claimNumber: " 01-010 ", carrier: "", closerStatus: "Claim Filed" })).toEqual({
      claim_number: "01-010",
      carrier: null,
      closer_status: "Claim Filed",
    });
    expect(() => toRowPatch({ name: "  " })).toThrow();
    expect(toRowPatch({ shingleColor: " Charcoal ", dripEdgeColor: "", ventColor: "Black" })).toEqual({ shingle_color: "Charcoal", drip_edge_color: null, vent_color: "Black" });
    expect(toLead(row({ shingle_color: "Weathered Wood" } as Partial<LeadRow>)).shingleColor).toBe("Weathered Wood");
    expect(toLead(row()).ventColor).toBeNull();
  });
});

describe("alerts", () => {
  it("flags a signed contingency with no claim # after 2 days", () => {
    const l = toLead(row());
    expect(daysInStatus(l, now)).toBe(4);
    expect(needsClaimFollowUp(l, now)).toBe(true);
    expect(needsClaimFollowUp(toLead(row({ claim_number: "123" })), now)).toBe(false);
  });
  it("flags leads with no update for 2 days or more, but never closed ones or setter-only leads", () => {
    const stuck = toLead(row({ closer_status: "Supplement", closer_status_changed_at: "2026-11-30T00:00:00Z" }));
    const paid = toLead(row({ closer_status: "Paid", closer_status_changed_at: "2026-11-01T00:00:00Z" }));
    const setterOnly = toLead(row({ setter_status: "No Show", closer_status: null, closer_status_changed_at: null }));
    const held = toLead(row({ closer_status: "On Hold", closer_status_changed_at: "2026-11-01T00:00:00Z" }));
    const cancelled = toLead(row({ closer_status: "Cancelled", closer_status_changed_at: "2026-11-01T00:00:00Z" }));
    expect(alertsFor([stuck, paid, setterOnly, held, cancelled], now).map((a) => a.lead.closerStatus)).toEqual(["Supplement"]);
    const at = (days: number) => toLead(row({ closer_status: "Supplement", closer_status_changed_at: new Date(now.getTime() - days * 86400000).toISOString() }));
    expect(isOverdue(at(1), now)).toBe(false);
    expect(isOverdue(at(2), now)).toBe(true);
  });
  it("posting in the activity resets the overdue clock, like a status change", () => {
    const ago = (days: number) => new Date(now.getTime() - days * 86400000).toISOString();
    const quiet = toLead(row({ closer_status: "Supplement", closer_status_changed_at: ago(10) } as Partial<LeadRow>));
    const posted = toLead(row({ closer_status: "Supplement", closer_status_changed_at: ago(10), last_activity_at: ago(1) } as Partial<LeadRow>));
    const oldPost = toLead(row({ closer_status: "Supplement", closer_status_changed_at: ago(2), last_activity_at: ago(9) } as Partial<LeadRow>));
    expect(isOverdue(quiet, now)).toBe(true);
    expect(daysSinceUpdate(posted, now)).toBe(1);
    expect(daysInStatus(posted, now)).toBe(10);
    expect(isOverdue(posted, now)).toBe(false);
    // An older message never makes the clock older than the last status change.
    expect(daysSinceUpdate(oldPost, now)).toBe(2);
    // The claim # follow-up resets too.
    const signed = toLead(row({ last_activity_at: ago(0) } as Partial<LeadRow>));
    expect(needsClaimFollowUp(signed, now)).toBe(false);
  });
});

describe("inspection time box (Kansas City time)", () => {
  it("round-trips through the datetime box", () => {
    expect(toLocalInput("2026-12-15T17:00:00Z")).toBe("2026-12-15T11:00");
    expect(fromLocalInput("2026-12-15T11:00")).toBe("2026-12-15T17:00:00.000Z");
    expect(fromLocalInput("2026-07-01T11:00")).toBe("2026-07-01T16:00:00.000Z"); // daylight time
    expect(fromLocalInput("")).toBeNull();
  });
});

describe("claim chain on the lead profile (the 8 design steps)", () => {
  it("puts every Monday closer status under one of the 8 steps", async () => {
    const { STAGES, stageIndexOf, nextCloserStatus } = await import("@/config/statuses");
    expect(STAGES).toHaveLength(8);
    expect(stageIndexOf("Adjuster Met Waiting")).toBe(1); // under Claim Filed
    expect(stageIndexOf("Approved/Scope Review")).toBe(2); // under Estimate Received
    expect(stageIndexOf("Deposit Collected")).toBe(3); // under Supplementing
    expect(stageIndexOf("Paid")).toBe(8); // all done
    expect(stageIndexOf(null)).toBe(0);
    for (const s of CLOSER_STATUSES) expect(stageIndexOf(s)).toBeGreaterThanOrEqual(0);
    expect(nextCloserStatus("Claim Filed")).toBe("Adjuster Scheduled");
    expect(nextCloserStatus("Adjuster Met Waiting")).toBe("Approved/Scope Review"); // insurance jobs skip Retail Quote
    expect(nextCloserStatus("Retail Quote")).toBe("Approved/Scope Review");
    expect(stageIndexOf("Retail Quote")).toBe(2); // Estimate Received
    expect(nextCloserStatus("Collecting")).toBe("Paid");
    expect(nextCloserStatus("Paid")).toBeNull();
    expect(nextCloserStatus("On Hold")).toBeNull();
    expect(nextCloserStatus("Cancelled")).toBeNull();
  });
});
