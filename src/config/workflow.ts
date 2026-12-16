import type { Stage, StageKey } from "@/domain/types";

/**
 * The 8 operations stages and what each needs before a job can move on.
 * Configuration, not code: Admin settings will edit this later.
 */
export const STAGES: Stage[] = [
  {
    key: "contingency_signed",
    name: "Contingency Signed",
    order: 0,
    side: "closer",
    color: "#64748B",
    requirements: [{ key: "claim_number", label: "Claim # entered", type: "checkbox", help: "Claim filed with the carrier and the number entered" }],
  },
  {
    key: "claim_filed",
    name: "Claim Filed",
    order: 1,
    side: "closer",
    color: "#3B82F6",
    requirements: [
      { key: "adjuster_meeting", label: "Adjuster meeting done", type: "date" },
      { key: "carrier_scope", label: "Carrier scope uploaded", type: "document" },
    ],
  },
  {
    key: "estimate_received",
    name: "Estimate Received",
    order: 2,
    side: "operations",
    color: "#8B5CF6",
    requirements: [{ key: "xactimate", label: "Xactimate uploaded", type: "document", help: "Written over the carrier scope" }],
  },
  {
    key: "supplementing",
    name: "Supplementing",
    order: 3,
    side: "operations",
    color: "#D97706",
    requirements: [
      { key: "supplement_sent", label: "Supplement sent", type: "checkbox" },
      { key: "shingle_color", label: "Shingle color", type: "shingleColor" },
      { key: "rcv_50", label: "50% of RCV collected", type: "payment" },
    ],
  },
  {
    key: "schedule_job",
    name: "Schedule Job",
    order: 4,
    side: "operations",
    color: "#0E9C9C",
    requirements: [
      { key: "materials_ordered", label: "Materials ordered", type: "checkbox" },
      { key: "crew_scheduled", label: "Crew and install date", type: "date" },
    ],
  },
  {
    key: "pending_install",
    name: "Pending Install",
    order: 5,
    side: "operations",
    color: "#EA580C",
    requirements: [
      { key: "roof_installed", label: "Roof installed", type: "checkbox" },
      { key: "completion_photos", label: "Completion photos", type: "document" },
    ],
  },
  {
    key: "installed",
    name: "Installed",
    order: 6,
    side: "operations",
    color: "#16A34A",
    requirements: [{ key: "final_invoice", label: "Final invoice sent", type: "document" }],
  },
  {
    key: "invoice",
    name: "Invoice",
    order: 7,
    side: "operations",
    color: "#0F1A1C",
    requirements: [{ key: "depreciation", label: "Depreciation collected", type: "payment" }],
  },
];

const BY_KEY = new Map(STAGES.map((s) => [s.key, s]));

export function stageOf(key: StageKey): Stage {
  const s = BY_KEY.get(key);
  if (!s) throw new Error(`Unknown stage ${key}`);
  return s;
}

export function stageAt(order: number): Stage | undefined {
  return STAGES[order];
}
