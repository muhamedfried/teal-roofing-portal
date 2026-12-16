import { describe, expect, it } from "vitest";
import { makeSeed } from "../src/data/mock/seed";
import { STAGES } from "../src/config/workflow";
import { isReady } from "../src/domain/rules/gating";
import { alertsFor } from "../src/domain/rules/alerts";

const now = new Date("2026-12-14T16:00:00Z");

describe("demo data", () => {
  const { jobs, appointments } = makeSeed(now);
  it("has 40 jobs with unique ids across all 8 stages", () => {
    expect(jobs).toHaveLength(40);
    expect(new Set(jobs.map((j) => j.id)).size).toBe(40);
    for (const s of STAGES) expect(jobs.some((j) => j.stage === s.key)).toBe(true);
  });
  it("has ready and locked jobs in every stage", () => {
    for (const s of STAGES) {
      const inStage = jobs.filter((j) => j.stage === s.key);
      expect(inStage.some(isReady)).toBe(true);
      expect(inStage.some((j) => !isReady(j))).toBe(true);
    }
  });
  it("stage history ends where the job is now", () => {
    for (const j of jobs) {
      expect(j.history.at(-1)?.stage).toBe(j.stage);
      expect(j.history.at(-1)?.enteredAt).toBe(j.stageEnteredAt);
    }
  });
  it("payments agree with the 50% of RCV checklist item", () => {
    for (const j of jobs) {
      const met = j.collectedCents >= Math.ceil(j.rcvCents / 2);
      if (j.completed.includes("rcv_50") || ["schedule_job", "pending_install", "installed", "invoice"].includes(j.stage)) expect(met).toBe(true);
      if (j.stage === "supplementing" && !j.completed.includes("rcv_50")) expect(met).toBe(false);
    }
  });
  it("includes the showcase job and every alert type", () => {
    const maria = jobs.find((j) => j.id === "TR-1047");
    expect(maria?.homeowner.name).toBe("Maria Gonzalez");
    expect(maria?.stage).toBe("supplementing");
    const kinds = new Set(alertsFor(jobs, now).map((a) => a.kind));
    expect(kinds).toEqual(new Set(["claim_follow_up", "no_reply", "stuck"]));
    expect(appointments.length).toBeGreaterThan(0);
  });
});
