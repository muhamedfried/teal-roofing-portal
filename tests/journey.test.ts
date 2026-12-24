import { describe, expect, it } from "vitest";
import { JOURNEY, journeyOf } from "@/domain/rules/journey";

describe("the lead's line from inspection to paid", () => {
  it("has 11 steps, inspection first and paid last", () => {
    expect(JOURNEY).toHaveLength(11);
    expect(JOURNEY[0]).toBe("Inspection Scheduled");
    expect(JOURNEY[2]).toBe("Contingency Signed");
    expect(JOURNEY[10]).toBe("Paid");
  });
  it("keeps the line going on a reschedule, with a note under the step", () => {
    expect(journeyOf("No Show", null)).toEqual({ current: 0, detour: "No show · needs a new time" });
    expect(journeyOf("Needs Reschedule", null)).toMatchObject({ current: 0, detour: "Needs reschedule" });
  });
  it("stops the line at signing when there's no damage or no interest", () => {
    expect(journeyOf("No Damage Found", null)).toMatchObject({ stopped: { at: 2, label: "No damage found" } });
    expect(journeyOf("Not Interested", null)).toMatchObject({ stopped: { at: 2 } });
  });
  it("follows the closer once signed", () => {
    expect(journeyOf("Contingency Signed", "Adjuster Met Waiting")).toEqual({ current: 3, sub: "Adjuster Met Waiting" });
    expect(journeyOf("Contingency Signed", "Installed")).toEqual({ current: 8 });
    expect(journeyOf("Contingency Signed", "Collecting")).toEqual({ current: 9, sub: "Collecting" });
    expect(journeyOf("Contingency Signed", "Paid")).toEqual({ current: 11 });
    expect(journeyOf("Contingency Signed", "On Hold")).toMatchObject({ detour: "On hold" });
    expect(journeyOf("Contingency Signed", "Denied")).toMatchObject({ stopped: { at: 4, label: "Claim denied" } });
  });
});
