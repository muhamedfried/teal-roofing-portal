import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { toJob, type PipelineRow } from "@/data/supabase/jobs-repository";

const row = (over: Partial<PipelineRow> = {}): PipelineRow => ({
  id: "u1",
  job_number: "TR-1011",
  stage: "claim_filed",
  stage_entered_at: "2026-12-04T18:46:24Z",
  status: "active",
  peril: "hail",
  lead_source: null,
  setter_id: "s1",
  closer_id: null,
  homeowner_name: "Mary Anderson",
  homeowner_phone: null,
  last_response_at: null,
  street: null,
  city: "Kansas City",
  state: "MO",
  zip: "64114",
  carrier: null,
  claim_number: null,
  next_step: null,
  completed: null,
  collected_pct: 40,
  rcv_cents: null,
  updated_at: "2026-12-14T00:00:00Z",
  created_at: "2026-11-23T23:09:11Z",
  ...over,
});

describe("Supabase rows → board jobs", () => {
  it("fills gaps from Monday imports without inventing data", () => {
    const j = toJob(row(), []);
    expect(j.id).toBe("TR-1011");
    expect(j.peril).toBe("Hail");
    expect(j.property.street).toBe("Address needed");
    expect(j.leadSource).toBe("Not recorded");
    expect(j.carrier).toBeNull();
    expect(j.homeowner.lastResponseAt).toBeNull();
    expect(j.rcvCents).toBe(0); // hidden from non-owners
    expect(j.collectedPct).toBe(40);
    expect(j.completed).toEqual([]);
  });

  it("starts an imported job's history at signing, then the stage it was imported in", () => {
    const j = toJob(row(), []);
    expect(j.history.map((h) => h.stage)).toEqual(["contingency_signed", "claim_filed"]);
    expect(j.history[0].enteredAt).toBe("2026-11-23T23:09:11Z");
    expect(j.history[1].enteredAt).toBe("2026-12-04T18:46:24Z");
  });

  it("adds logged moves after the imported stage", () => {
    const j = toJob(row({ stage: "estimate_received" }), [
      { job_id: "u1", type: "stage_moved", data: { to: "estimate_received" }, actor_id: "p1", at: "2026-12-15T10:00:00Z" },
    ]);
    expect(j.history.map((h) => h.stage)).toEqual(["contingency_signed", "claim_filed", "estimate_received"]);
    expect(j.history[2].movedBy).toBe("p1");
  });

  it("works out the starting stage when the first logged move was backward", () => {
    const j = toJob(row({ stage: "claim_filed" }), [
      { job_id: "u1", type: "stage_moved_back", data: { to: "claim_filed" }, actor_id: "p1", at: "2026-12-15T10:00:00Z" },
    ]);
    expect(j.history.map((h) => h.stage)).toEqual(["contingency_signed", "estimate_received", "claim_filed"]);
  });
});
