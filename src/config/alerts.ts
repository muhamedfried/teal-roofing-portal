/**
 * Alert timings. Adjustable later from Admin settings.
 */
export type AlertConfig = {
  /** Contingency signed with no claim # yet: the closer follows up this often. */
  claimFollowUpEveryDays: number;
  /** An active job with no status change and no activity posted for this many days (or more) is overdue:
   *  highlighted red where it is, and listed in Needs attention. */
  stuckAfterDays: number;
};

export const ALERTS: AlertConfig = {
  claimFollowUpEveryDays: 2,
  stuckAfterDays: 2,
};
