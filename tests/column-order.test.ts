import { describe, expect, it } from "vitest";
import { columnNeighbors } from "@/components/pipeline/column-order";
import type { Lead } from "@/domain/types";

const now = new Date("2026-12-30T16:00:00Z");
const lead = (id: string, status: Lead["closerStatus"], entered: string, setter: Lead["setterStatus"] = "Contingency Signed") =>
  ({ id, number: `TR-${id}`, name: `Lead ${id}`, closerStatus: status, setterStatus: setter, closerStatusChangedAt: status ? entered : null, setterStatusChangedAt: entered, createdAt: entered, updatedAt: entered }) as Lead;

describe("columnNeighbors", () => {
  const a = lead("1", "Claim Filed", "2026-12-29T10:00:00Z"); // newest → top
  const b = lead("2", "Claim Filed", "2026-12-20T10:00:00Z");
  const c = lead("3", "Claim Filed", "2026-12-10T10:00:00Z"); // oldest → bottom
  const other = lead("4", "Supplement", "2026-12-25T10:00:00Z");
  const all = [c, other, a, b];

  it("follows the board's newest-first order within the same column", () => {
    const mid = columnNeighbors(all, b, "newest", now);
    expect(mid.prev?.id).toBe("1");
    expect(mid.next?.id).toBe("3");
    expect([mid.position, mid.total, mid.column]).toEqual([2, 3, "Claim Filed"]);
  });
  it("has nothing before the first or after the last", () => {
    expect(columnNeighbors(all, a, "newest", now).prev).toBeNull();
    expect(columnNeighbors(all, c, "newest", now).next).toBeNull();
    expect(columnNeighbors(all, other, "newest", now)).toMatchObject({ prev: null, next: null, total: 1 });
  });
  it("uses the sort picked on the Pipeline", () => {
    expect(columnNeighbors(all, a, "name", now).next?.id).toBe("2");
  });
  it("groups unsigned leads by setter status", () => {
    const s1 = lead("5", null, "2026-12-28T10:00:00Z", "Inspection Scheduled");
    const s2 = lead("6", null, "2026-12-27T10:00:00Z", "Inspection Scheduled");
    const r = columnNeighbors([s1, s2, a], s1, "newest", now);
    expect([r.total, r.next?.id, r.column]).toEqual([2, "6", "Inspection Scheduled"]);
  });
});
