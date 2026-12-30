import { daysInStatus } from "@/domain/rules/alerts";
import type { Lead } from "@/domain/types";

export type SortKey = "newest" | "days" | "updated" | "name";

/** Where the Pipeline keeps its settings (sort, filters, view) in this browser. */
export const PREFS_KEY = "tr.pipeline.prefs.v3";

/** The order cards sit in a Pipeline column. "Newest first": the job that most recently entered the column is on top. */
export function pipelineSort(sortKey: SortKey, now: Date): (a: Lead, b: Lead) => number {
  const enteredAt = (l: Lead) => l.closerStatusChangedAt ?? l.createdAt;
  return (a, b) =>
    sortKey === "name"
      ? a.name.localeCompare(b.name)
      : sortKey === "updated"
        ? b.updatedAt.localeCompare(a.updatedAt)
        : sortKey === "days"
          ? daysInStatus(b, now) - daysInStatus(a, now)
          : enteredAt(b).localeCompare(enteredAt(a));
}

/** The sort picked on the Pipeline in this browser ("newest" if none). */
export function savedSortKey(): SortKey {
  try {
    const s = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}")?.sort;
    return s === "days" || s === "updated" || s === "name" ? s : "newest";
  } catch {
    return "newest";
  }
}

/**
 * The leads just above and below this one in its Pipeline column, in the board's order.
 * The column is the closer status; a lead that isn't signed yet goes by its setter status.
 */
export function columnNeighbors(
  leads: Lead[],
  lead: Lead,
  sortKey: SortKey,
  now: Date,
): { prev: Lead | null; next: Lead | null; position: number; total: number; column: string } {
  const column = lead.closerStatus ?? lead.setterStatus;
  const same = leads.filter((l) => (lead.closerStatus ? l.closerStatus === lead.closerStatus : !l.closerStatus && l.setterStatus === lead.setterStatus));
  if (!same.some((l) => l.id === lead.id)) same.push(lead);
  same.sort(pipelineSort(sortKey, now));
  const i = same.findIndex((l) => l.id === lead.id);
  return { prev: same[i - 1] ?? null, next: same[i + 1] ?? null, position: i + 1, total: same.length, column };
}
