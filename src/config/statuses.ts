/**
 * Statuses, named exactly like the Monday groups. The database has the same
 * lists (enums `setter_status` and `closer_status`); add a value there first,
 * then here.
 */

export const SETTER_STATUSES = [
  "New Leads",
  "No Answer",
  "Inspection Set",
  "Inspection Scheduled",
  "Needs Reschedule",
  "No Show",
  "Inspection Ran",
  "No Damage Found",
  "Not Interested",
  "Dead Lead",
  "Contingency Signed",
] as const;
export type SetterStatus = (typeof SETTER_STATUSES)[number];

export const CLOSER_STATUSES = [
  "On Hold",
  "Contingency Signed",
  "Claim Filed",
  "Adjuster Scheduled",
  "Adjuster Met Waiting",
  "Retail Quote",
  "Approved/Scope Review",
  "Supplement",
  "Deposit Collected",
  "Materials Ordered",
  "Install Scheduled",
  "Installed",
  "Release Depreciation",
  "Collecting",
  "Paid",
  "Completed",
  "Closed",
  "Denied",
  "Cancelled",
] as const;
export type CloserStatus = (typeof CLOSER_STATUSES)[number];

/** Paused jobs: a column only in the board's "On hold" tab. */
export const ON_HOLD: CloserStatus = "On Hold";

/** Finished or dead jobs. They leave the board and show in the list with "Show closed". */
export const CLOSED_STATUSES: readonly CloserStatus[] = ["Paid", "Completed", "Closed", "Denied"];

/**
 * Columns on the pipeline board, left to right: On Hold (On hold tab only),
 * the working statuses, then Cancelled on the far right.
 */
export const OPEN_STATUSES: readonly CloserStatus[] = CLOSER_STATUSES.filter((s) => !CLOSED_STATUSES.includes(s));
/** Board columns in the "All jobs" view (no On Hold). */
export const BOARD_STATUSES: readonly CloserStatus[] = OPEN_STATUSES.filter((s) => s !== ON_HOLD);

export function isClosed(s: CloserStatus | null): boolean {
  return s !== null && CLOSED_STATUSES.includes(s);
}

/** Being worked right now: signed, not on hold, not cancelled, not finished. */
export function isActive(s: CloserStatus | null): boolean {
  return s !== null && s !== ON_HOLD && s !== "Cancelled" && !isClosed(s);
}

/** Groups give the board its colour bands. */
const GROUP_OF: Record<CloserStatus, { name: string; color: string }> = (() => {
  const g = (name: string, color: string, list: CloserStatus[]) => list.map((s) => [s, { name, color }] as const);
  return Object.fromEntries([
    ...g("Paused", "#B45309", ["On Hold"]),
    ...g("Signed", "#0B7F80", ["Contingency Signed"]),
    ...g("Insurance", "#2563EB", ["Claim Filed", "Adjuster Scheduled", "Adjuster Met Waiting", "Approved/Scope Review"]),
    ...g("Retail", "#DB2777", ["Retail Quote"]),
    ...g("Supplement", "#7C3AED", ["Supplement", "Deposit Collected"]),
    ...g("Install", "#D97706", ["Materials Ordered", "Install Scheduled", "Installed", "Release Depreciation"]),
    ...g("Money", "#16A34A", ["Collecting", "Paid", "Completed"]),
    ...g("Closed", "#8E9B9D", ["Closed"]),
    ...g("Lost", "#C2410C", ["Denied", "Cancelled"]),
  ]) as Record<CloserStatus, { name: string; color: string }>;
})();

export function groupOf(s: CloserStatus): { name: string; color: string } {
  return GROUP_OF[s];
}

export const SETTER_STATUS_COLOR: Record<SetterStatus, string> = {
  "New Leads": "#2563EB",
  "No Answer": "#8E9B9D",
  "Inspection Set": "#0B7F80",
  "Inspection Scheduled": "#0B7F80",
  "Needs Reschedule": "#D97706",
  "No Show": "#C2410C",
  "Inspection Ran": "#7C3AED",
  "No Damage Found": "#8E9B9D",
  "Not Interested": "#8E9B9D",
  "Dead Lead": "#5B6B6E",
  "Contingency Signed": "#16A34A",
};

/**
 * The setter's "My leads" board groups the statuses into a few columns.
 * Display only: the statuses in the database stay as they are.
 * A lead at "Inspection Ran" stays under Inspection Scheduled until it has an outcome.
 * A signed job that later gets Cancelled or Denied moves to the Cancelled column.
 */
export const MY_LEADS_COLUMNS = [
  { name: "Inspection Scheduled", color: "#0B7F80", statuses: ["New Leads", "Inspection Set", "Inspection Scheduled", "Inspection Ran"], closerStatuses: [] },
  { name: "Needs Reschedule", color: "#D97706", statuses: ["Needs Reschedule", "No Show", "No Answer"], closerStatuses: [] },
  { name: "Contingency Signed", color: "#16A34A", statuses: ["Contingency Signed"], closerStatuses: [] },
  { name: "No Damage", color: "#64748B", statuses: ["No Damage Found"], closerStatuses: [] },
  { name: "Not Interested", color: "#8E9B9D", statuses: ["Not Interested", "Dead Lead"], closerStatuses: [] },
  { name: "Cancelled", color: "#C2410C", statuses: [], closerStatuses: ["Cancelled", "Denied"] },
] as const satisfies readonly { name: string; color: string; statuses: readonly SetterStatus[]; closerStatuses: readonly CloserStatus[] }[];

export type MyLeadsColumn = (typeof MY_LEADS_COLUMNS)[number]["name"];

/** Which My leads column a lead shows under: Cancelled when its job was cancelled or denied, otherwise by its setter status. */
export function myLeadsColumnOf(status: string, closerStatus?: string | null): MyLeadsColumn {
  if (closerStatus) {
    const byJob = MY_LEADS_COLUMNS.find((c) => (c.closerStatuses as readonly string[]).includes(closerStatus));
    if (byJob) return byJob.name;
  }
  return (MY_LEADS_COLUMNS.find((c) => (c.statuses as readonly string[]).includes(status)) ?? MY_LEADS_COLUMNS[0]).name;
}

/**
 * The 8 steps of the claim chain on the lead profile (the original design).
 * Each Monday closer status sits under one of them.
 */
export const STAGES = [
  { name: "Contingency Signed", color: "#64748B" },
  { name: "Claim Filed", color: "#3B82F6" },
  { name: "Estimate Received", color: "#8B5CF6" },
  { name: "Supplementing", color: "#D97706" },
  { name: "Schedule Job", color: "#0E9C9C" },
  { name: "Pending Install", color: "#EA580C" },
  { name: "Installed", color: "#16A34A" },
  { name: "Invoice", color: "#0F1A1C" },
] as const;

const STAGE_OF: Record<CloserStatus, number> = {
  "On Hold": 0, // paused: the chain shows where it would pick up
  "Contingency Signed": 0,
  "Claim Filed": 1,
  "Adjuster Scheduled": 1,
  "Adjuster Met Waiting": 1,
  "Retail Quote": 2, // same step as Approved/Scope Review
  "Approved/Scope Review": 2,
  Supplement: 3,
  "Deposit Collected": 3,
  "Materials Ordered": 4,
  "Install Scheduled": 5,
  Installed: 6,
  "Release Depreciation": 6,
  Collecting: 7,
  Paid: 8, // past the last step: everything done
  Completed: 8,
  Closed: 8,
  Denied: 1,
  Cancelled: 0,
};

/** Index into STAGES (8 = all done). Leads without a closer status are at 0. */
export function stageIndexOf(s: CloserStatus | null): number {
  return s ? STAGE_OF[s] : 0;
}

/** Retail jobs only: dragged there by hand, and the insurance flow steps over it. */
export const RETAIL_QUOTE: CloserStatus = "Retail Quote";

/**
 * The next closer status in the normal flow (for the "Move to" button). None for paused, cancelled or finished jobs.
 * Adjuster Met Waiting moves on to Approved/Scope Review; Retail Quote also moves on to Approved/Scope Review.
 */
export function nextCloserStatus(s: CloserStatus | null): CloserStatus | null {
  if (!s) return "Contingency Signed";
  if (!isActive(s)) return null;
  const flow: readonly CloserStatus[] = BOARD_STATUSES.filter((x) => x !== "Cancelled" && (x !== RETAIL_QUOTE || s === RETAIL_QUOTE));
  const i = flow.indexOf(s);
  return flow[i + 1] ?? "Paid";
}
