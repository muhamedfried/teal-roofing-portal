import { describe, expect, it } from "vitest";
import { applyMove, checkMove, doneCount, isReady, missingRequirements } from "../src/domain/rules/gating";
import { alertsFor, daysInStage, isOverdueForClaimFollowUp, isStuckInStage, needsNoReplyEscalation } from "../src/domain/rules/alerts";
import type { Job } from "../src/domain/types";

const now = new Date("2026-12-14T16:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();

function job(over: Partial<Job> = {}): Job {
  return {
    id: "TR-1",
    homeowner: { name: "Test", phone: "", lastResponseAt: daysAgo(0) },
    property: { street: "1 Main", city: "Olathe", state: "KS" },
    carrier: "USAA",
    claimNumber: "C-1",
    peril: "Hail",
    leadSource: "Door knock",
    setterId: "s1",
    closerId: "c1",
    stage: "supplementing",
    stageEnteredAt: daysAgo(3),
    history: [],
    completed: [],
    rcvCents: 1_840_000,
    collectedCents: 0,
    updatedAt: daysAgo(0),
    ...over,
  };
}

describe("gating", () => {
  it("counts done and missing requirements", () => {
    const j = job({ completed: ["supplement_sent"] });
    expect(doneCount(j)).toEqual({ done: 1, total: 3 });
    expect(missingRequirements(j).map((r) => r.key)).toEqual(["shingle_color", "rcv_50"]);
    expect(isReady(j)).toBe(false);
  });

  it("cannot be scheduled until shingle color AND 50% RCV are done", () => {
    expect(checkMove(job({ completed: ["supplement_sent", "shingle_color"] }), "schedule_job")).toMatchObject({ ok: false, reason: "locked" });
    expect(checkMove(job({ completed: ["supplement_sent", "rcv_50"] }), "schedule_job")).toMatchObject({ ok: false, reason: "locked" });
    expect(checkMove(job({ completed: ["supplement_sent", "shingle_color", "rcv_50"] }), "schedule_job")).toEqual({ ok: true, direction: "forward" });
  });

  it("never skips a stage, even when ready", () => {
    const j = job({ completed: ["supplement_sent", "shingle_color", "rcv_50"] });
    expect(checkMove(j, "pending_install")).toMatchObject({ ok: false, reason: "skip" });
    expect(checkMove(j, "claim_filed")).toMatchObject({ ok: false, reason: "skip" });
  });

  it("can move back one stage at any time", () => {
    expect(checkMove(job(), "estimate_received")).toEqual({ ok: true, direction: "back" });
  });

  it("materials ordered and scheduling are separate requirements", () => {
    const j = job({ stage: "schedule_job", completed: ["materials_ordered"] });
    expect(isReady(j)).toBe(false);
    expect(missingRequirements(j).map((r) => r.key)).toEqual(["crew_scheduled"]);
  });

  it("a move empties the checklist, resets days in stage and logs history", () => {
    const moved = applyMove(job({ completed: ["supplement_sent", "shingle_color", "rcv_50"] }), "schedule_job", "u1", now);
    expect(moved.stage).toBe("schedule_job");
    expect(moved.completed).toEqual([]);
    expect(daysInStage(moved, now)).toBe(0);
    expect(moved.history.at(-1)).toEqual({ stage: "schedule_job", enteredAt: now.toISOString(), movedBy: "u1" });
  });
});

describe("alerts", () => {
  it("flags claim # follow-up after 2 days with no claim number", () => {
    expect(isOverdueForClaimFollowUp(job({ stage: "contingency_signed", claimNumber: null, stageEnteredAt: daysAgo(1) }), now)).toBe(false);
    expect(isOverdueForClaimFollowUp(job({ stage: "contingency_signed", claimNumber: null, stageEnteredAt: daysAgo(2) }), now)).toBe(true);
    expect(isOverdueForClaimFollowUp(job({ stage: "contingency_signed", claimNumber: "X", stageEnteredAt: daysAgo(9) }), now)).toBe(false);
  });

  it("escalates after 2 days with no customer reply", () => {
    expect(needsNoReplyEscalation(job({ homeowner: { name: "", phone: "", lastResponseAt: daysAgo(1) } }), now)).toBe(false);
    expect(needsNoReplyEscalation(job({ homeowner: { name: "", phone: "", lastResponseAt: daysAgo(2) } }), now)).toBe(true);
  });

  it("flags jobs stuck past their stage limit", () => {
    expect(isStuckInStage(job({ stage: "invoice", stageEnteredAt: daysAgo(14) }), now)).toBe(false);
    expect(isStuckInStage(job({ stage: "invoice", stageEnteredAt: daysAgo(15) }), now)).toBe(true);
  });

  it("uses adjustable timings", () => {
    const j = job({ stage: "contingency_signed", claimNumber: null, stageEnteredAt: daysAgo(2) });
    const relaxed = { claimFollowUpEveryDays: 3, noReplyAfterDays: 2, stuckAfterDays: { contingency_signed: 9, claim_filed: 9, estimate_received: 9, supplementing: 9, schedule_job: 9, pending_install: 9, installed: 9, invoice: 9 } } as const;
    expect(isOverdueForClaimFollowUp(j, now, relaxed)).toBe(false);
  });

  it("lists claim follow-ups first", () => {
    const list = alertsFor(
      [job({ id: "A", stage: "invoice", stageEnteredAt: daysAgo(20) }), job({ id: "B", stage: "contingency_signed", claimNumber: null, stageEnteredAt: daysAgo(3) })],
      now,
    );
    expect(list[0]).toMatchObject({ kind: "claim_follow_up" });
    expect(list[0].job.id).toBe("B");
  });
});

import { collectedPercentOfRcv, isRcvThresholdMet, rcvThresholdCents, supplementTotalCents } from "../src/domain/rules/money";

describe("50% of RCV", () => {
  const rcv = 1_840_000; // $18,400
  it("needs half of RCV, counting every payment type", () => {
    expect(rcvThresholdCents(rcv)).toBe(920_000);
    expect(isRcvThresholdMet({ rcvCents: rcv, payments: [{ amountCents: 600_000 } as never] })).toBe(false);
    expect(isRcvThresholdMet({ rcvCents: rcv, payments: [{ amountCents: 600_000 } as never, { amountCents: 320_000 } as never] })).toBe(true);
  });
  it("shows progress as a whole percent", () => {
    expect(collectedPercentOfRcv({ rcvCents: rcv, payments: [{ amountCents: 600_000 } as never] })).toBe(32);
  });
  it("adds up only what we wrote over the carrier", () => {
    expect(supplementTotalCents([{ carrierQty: 10, ourQty: 12, unitPriceCents: 100 }, { carrierQty: 5, ourQty: 4, unitPriceCents: 999 }])).toBe(200);
  });
});
