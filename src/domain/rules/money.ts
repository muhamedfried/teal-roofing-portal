import type { JobDetails, Payment } from "@/domain/types";

/**
 * Dec 14 decision: every payment received counts toward 50% of RCV,
 * deductible and ACV checks included.
 */
export const RCV_THRESHOLD = 0.5;

export function collectedCents(payments: Pick<Payment, "amountCents">[]): number {
  return payments.reduce((s, p) => s + p.amountCents, 0);
}

/** The amount that must be collected before a job can be scheduled. */
export function rcvThresholdCents(rcvCents: number): number {
  return Math.ceil(rcvCents * RCV_THRESHOLD);
}

export function isRcvThresholdMet(d: Pick<JobDetails, "rcvCents" | "payments">): boolean {
  return d.rcvCents > 0 && collectedCents(d.payments) >= rcvThresholdCents(d.rcvCents);
}

/** Share of RCV collected, 0–100, whole numbers (for people who can't see dollars). */
export function collectedPercentOfRcv(d: Pick<JobDetails, "rcvCents" | "payments">): number {
  if (d.rcvCents <= 0) return 0;
  return Math.min(100, Math.floor((collectedCents(d.payments) / d.rcvCents) * 100));
}

export function supplementTotalCents(lines: { carrierQty: number; ourQty: number; unitPriceCents: number }[]): number {
  return lines.reduce((s, l) => s + Math.max(0, l.ourQty - l.carrierQty) * l.unitPriceCents, 0);
}
