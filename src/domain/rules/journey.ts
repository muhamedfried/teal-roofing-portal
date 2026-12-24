import { stageIndexOf, STAGES, type CloserStatus, type SetterStatus } from "@/config/statuses";

/**
 * A lead's whole road in one line, from the inspection to getting paid.
 * Used on the setter portal's lead page. The line never breaks: a hiccup (reschedule, on hold)
 * is a note under the step it's on, and a dead end (no damage, denied…) greys out what's left.
 */
export const JOURNEY = ["Inspection Scheduled", "Inspection Ran", ...STAGES.map((s) => s.name), "Paid"] as const;

const SIGNED = 2; // index of "Contingency Signed"

export type Journey = {
  /** Steps before this are done; this one is in progress. JOURNEY.length when everything is done. */
  current: number;
  /** Short note for the current step (e.g. "Waiting on the result"). */
  sub?: string;
  /** A hiccup at the current step, shown under it. The line carries on. */
  detour?: string;
  /** A dead end: this step and everything after it won't happen. */
  stopped?: { at: number; label: string };
};

export function journeyOf(setter: SetterStatus, closer: CloserStatus | null): Journey {
  if (closer) {
    if (closer === "Paid" || closer === "Completed" || closer === "Closed") return { current: JOURNEY.length };
    const stage = SIGNED + stageIndexOf(closer);
    if (closer === "Denied") return { current: stage + 1, stopped: { at: stage + 1, label: "Claim denied" } };
    if (closer === "Cancelled") return { current: SIGNED + 1, stopped: { at: SIGNED + 1, label: "Job cancelled" } };
    if (closer === "On Hold") return { current: stage, detour: "On hold" };
    const name = JOURNEY[stage];
    return { current: stage, sub: closer === name ? undefined : closer };
  }
  switch (setter) {
    case "Contingency Signed":
      return { current: SIGNED };
    case "Needs Reschedule":
      return { current: 0, detour: "Needs reschedule" };
    case "No Show":
      return { current: 0, detour: "No show · needs a new time" };
    case "No Answer":
      return { current: 0, detour: "No answer" };
    case "Inspection Ran":
      return { current: 1, sub: "Waiting on the result" };
    case "No Damage Found":
      return { current: SIGNED, stopped: { at: SIGNED, label: "No damage found" } };
    case "Not Interested":
      return { current: SIGNED, stopped: { at: SIGNED, label: "Not interested" } };
    case "Dead Lead":
      return { current: 1, stopped: { at: 1, label: "Dead lead" } };
    default:
      return { current: 0 }; // New Leads, Inspection Set, Inspection Scheduled
  }
}
