import { STAGES, stageOf } from "@/config/workflow";
import type { Job, StageKey, StageRequirement } from "@/domain/types";

/** Requirements of the job's current stage. */
export function requirementsFor(job: Pick<Job, "stage">): StageRequirement[] {
  return stageOf(job.stage).requirements;
}

export function missingRequirements(job: Pick<Job, "stage" | "completed">): StageRequirement[] {
  return requirementsFor(job).filter((r) => !job.completed.includes(r.key));
}

export function doneCount(job: Pick<Job, "stage" | "completed">): { done: number; total: number } {
  const reqs = requirementsFor(job);
  return { done: reqs.filter((r) => job.completed.includes(r.key)).length, total: reqs.length };
}

/** Every requirement of the current stage is complete. */
export function isReady(job: Pick<Job, "stage" | "completed">): boolean {
  return missingRequirements(job).length === 0;
}

export function nextStage(stage: StageKey): StageKey | null {
  const i = stageOf(stage).order;
  return STAGES[i + 1]?.key ?? null;
}

export function previousStage(stage: StageKey): StageKey | null {
  const i = stageOf(stage).order;
  return i > 0 ? STAGES[i - 1].key : null;
}

export type MoveCheck =
  | { ok: true; direction: "forward" | "back" }
  | { ok: false; reason: "same" | "skip" | "locked" | "last"; missing?: StageRequirement[] };

/**
 * The one movement rule, used by drag and drop, the status dropdown and the
 * Move button alike:
 * - forward exactly one stage, only when every requirement is done;
 * - back exactly one stage at any time (e.g. claim denied);
 * - never skip.
 */
export function checkMove(job: Pick<Job, "stage" | "completed">, to: StageKey): MoveCheck {
  if (to === job.stage) return { ok: false, reason: "same" };
  const from = stageOf(job.stage).order;
  const target = stageOf(to).order;
  if (target === from - 1) return { ok: true, direction: "back" };
  if (target !== from + 1) return { ok: false, reason: "skip" };
  const missing = missingRequirements(job);
  if (missing.length) return { ok: false, reason: "locked", missing };
  return { ok: true, direction: "forward" };
}

/** Apply a move: new stage, empty checklist, days-in-stage reset, history entry. */
export function applyMove<T extends Job>(job: T, to: StageKey, by: string, now: Date): T {
  const at = now.toISOString();
  return {
    ...job,
    stage: to,
    completed: [],
    stageEnteredAt: at,
    updatedAt: at,
    history: [...job.history, { stage: to, enteredAt: at, movedBy: by }],
  };
}
