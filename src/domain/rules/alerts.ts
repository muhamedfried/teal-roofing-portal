import { ALERTS, type AlertConfig } from "@/config/alerts";
import { isActive } from "@/config/statuses";
import type { Lead } from "@/domain/types";

const DAY = 24 * 60 * 60 * 1000;

/** Whole days since an ISO time (floored, never negative). */
export function daysSince(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY));
}

/** Days in the current closer status (or setter status before the handoff). */
export function daysInStatus(lead: Pick<Lead, "closerStatus" | "closerStatusChangedAt" | "setterStatusChangedAt">, now: Date): number {
  return daysSince(lead.closerStatus ? (lead.closerStatusChangedAt ?? lead.setterStatusChangedAt) : lead.setterStatusChangedAt, now);
}

/**
 * Days since the lead was last updated: its status changed, or someone posted in its activity,
 * whichever is newer. This is the overdue clock: posting a message resets it like a status change.
 */
export function daysSinceUpdate(
  lead: Pick<Lead, "closerStatus" | "closerStatusChangedAt" | "setterStatusChangedAt" | "lastActivityAt">,
  now: Date,
): number {
  const status = lead.closerStatus ? (lead.closerStatusChangedAt ?? lead.setterStatusChangedAt) : lead.setterStatusChangedAt;
  const last = lead.lastActivityAt && lead.lastActivityAt > status ? lead.lastActivityAt : status;
  return daysSince(last, now);
}

/** Contingency signed, still no claim #, and no update for the follow-up window. */
export function needsClaimFollowUp(lead: Lead, now: Date, cfg: AlertConfig = ALERTS): boolean {
  return lead.closerStatus === "Contingency Signed" && !lead.claimNumber?.trim() && daysSinceUpdate(lead, now) >= cfg.claimFollowUpEveryDays;
}

/** An active job with no status change and no activity posted for too long. */
export function isStuck(lead: Lead, now: Date, cfg: AlertConfig = ALERTS): boolean {
  return isActive(lead.closerStatus) && daysSinceUpdate(lead, now) >= cfg.stuckAfterDays;
}

export type LeadAlert = { kind: "claim_follow_up" | "stuck"; severity: "high" | "medium"; lead: Lead };

/** Everything for Needs attention, most urgent first. */
export function alertsFor(leads: Lead[], now: Date, cfg: AlertConfig = ALERTS): LeadAlert[] {
  const out: LeadAlert[] = [];
  for (const lead of leads) {
    if (needsClaimFollowUp(lead, now, cfg)) out.push({ kind: "claim_follow_up", severity: "high", lead });
    else if (isStuck(lead, now, cfg)) out.push({ kind: "stuck", severity: "medium", lead });
  }
  const rank = { high: 0, medium: 1 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || daysSinceUpdate(b.lead, now) - daysSinceUpdate(a.lead, now));
}

export function isOverdue(lead: Lead, now: Date, cfg: AlertConfig = ALERTS): boolean {
  return needsClaimFollowUp(lead, now, cfg) || isStuck(lead, now, cfg);
}
