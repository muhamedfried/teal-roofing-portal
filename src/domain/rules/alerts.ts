import { ALERTS, type AlertConfig } from "@/config/alerts";
import { isClosed } from "@/config/statuses";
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

/** Contingency signed, still no claim #, and the follow-up window has passed. */
export function needsClaimFollowUp(lead: Lead, now: Date, cfg: AlertConfig = ALERTS): boolean {
  return lead.closerStatus === "Contingency Signed" && !lead.claimNumber?.trim() && daysInStatus(lead, now) >= cfg.claimFollowUpEveryDays;
}

export function isStuck(lead: Lead, now: Date, cfg: AlertConfig = ALERTS): boolean {
  return lead.closerStatus !== null && !isClosed(lead.closerStatus) && daysInStatus(lead, now) > cfg.stuckAfterDays;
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
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || daysInStatus(b.lead, now) - daysInStatus(a.lead, now));
}

export function isOverdue(lead: Lead, now: Date, cfg: AlertConfig = ALERTS): boolean {
  return needsClaimFollowUp(lead, now, cfg) || isStuck(lead, now, cfg);
}
