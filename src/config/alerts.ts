/**
 * Alert timings. Adjustable later from Admin settings.
 */
export type AlertConfig = {
  /** Contingency signed with no claim # yet: the closer follows up this often. */
  claimFollowUpEveryDays: number;
  /** A lead that has sat in the same closer status this many days (or more) is overdue and shows in Needs attention. */
  stuckAfterDays: number;
};

export const ALERTS: AlertConfig = {
  claimFollowUpEveryDays: 2,
  stuckAfterDays: 3,
};
