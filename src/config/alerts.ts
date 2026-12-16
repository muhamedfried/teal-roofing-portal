/**
 * Alert timings. Adjustable later from Admin settings.
 */
export type AlertConfig = {
  /** Contingency signed with no claim # yet: the closer follows up this often. */
  claimFollowUpEveryDays: number;
  /** A lead sitting in the same closer status this long shows in Needs attention. */
  stuckAfterDays: number;
};

export const ALERTS: AlertConfig = {
  claimFollowUpEveryDays: 2,
  stuckAfterDays: 10,
};
