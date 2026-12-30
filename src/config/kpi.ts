/** Setter KPI board scoring. Change the points here; the board updates everywhere. */
export const KPI = {
  pointsPerLead: 10,
  /** Hours in a setter's shift. "Sets per hour" = leads ÷ (days worked × this). */
  shiftHours: 6.5,
  /** How often an open board checks for new leads. */
  refreshMs: 60_000,
} as const;

/** 1st, 2nd, 3rd. */
export const MEDALS = [
  { color: "#C99A06", soft: "#FDF5DC", label: "1st" },
  { color: "#7D8B99", soft: "#EEF2F5", label: "2nd" },
  { color: "#B4683A", soft: "#FAEEE6", label: "3rd" },
] as const;
