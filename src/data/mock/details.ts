import { stageOf } from "@/config/workflow";
import { SHINGLE_LINES } from "@/config/shingles";
import type { EstimateLine, FileFolder, Job, JobDetails, JobFile, Payment } from "@/domain/types";

/**
 * Clearly fake lead-profile details, derived from each job so they stay
 * consistent with the board (stage, RCV, people). Fictional adjusters and
 * 555 phone numbers only.
 */

const ADJUSTERS = ["Rick Daniels", "Paula Greer", "Sam Whitley", "Monica Hale", "Trent Boyd"];
const MORTGAGES = ["Lakeview Loan Servicing", "Rocket Mortgage", "Wells Fargo Home Mortgage", "Mr. Cooper", null];
const ROOF_TYPES = ["Comp shingle", "Comp shingle", "Comp shingle", "Architectural shingle"];
const PITCHES = ["5/12", "6/12", "7/12", "8/12"];

const DAY = 86_400_000;

function num(id: string): number {
  return Number(id.replace(/\D/g, "")) || 0;
}

function file(id: string, name: string, folder: FileFolder, kind: JobFile["kind"], at: string, by: string, status: JobFile["status"] = null): JobFile {
  return { id, name, folder, kind, sizeBytes: 180_000 + (id.length * 37_000) % 2_400_000, uploadedBy: by, uploadedAt: at, status, source: kind === "jpg" ? "camera" : "upload" };
}

export function makeDetails(job: Job, now: Date): JobDetails {
  const n = num(job.id);
  const order = stageOf(job.stage).order;
  const signedAt = job.history[0]?.enteredAt ?? job.stageEnteredAt;
  const daysAfterSigned = (d: number) => new Date(new Date(signedAt).getTime() + d * DAY).toISOString();
  const rcv = job.rcvCents;
  const deductible = 100_000 + (n % 4) * 50_000;
  const depreciation = Math.round(rcv * 0.22);
  const acv = rcv - depreciation - deductible;

  // Payments: none before Supplementing; an ACV check from Supplementing on.
  const payments: Payment[] = [];
  if (order >= 3 && job.collectedCents > 0) {
    payments.push({ id: `${job.id}-p1`, amountCents: job.collectedCents, type: "ACV check", receivedOn: daysAfterSigned(12).slice(0, 10), recordedBy: "c-dm" });
  }

  // Shingle color: picked once the job is past Supplementing, or if the requirement is done.
  const line = SHINGLE_LINES[n % SHINGLE_LINES.length];
  const color = line.colors[n % line.colors.length];
  const picked = order > 3 || job.completed.includes("shingle_color");
  const shingle = picked
    ? { manufacturer: line.manufacturer, productLine: line.productLine, color: color.name, selectedBy: "c-dm", selectedAt: daysAfterSigned(14) }
    : null;

  const estimate: EstimateLine[] =
    order >= 2
      ? [
          { id: "e1", description: "Shingle waste (15% vs 10%)", unit: "SQ", carrierQty: 30 + (n % 6), ourQty: 32 + (n % 6), unitPriceCents: 26_500, status: order > 3 ? "Approved" : "In supplement" },
          { id: "e2", description: "Ice & water barrier", unit: "SF", carrierQty: 0, ourQty: 380 + (n % 5) * 12, unitPriceCents: 210, status: order > 3 ? "Approved" : "In supplement" },
          { id: "e3", description: "Drip edge", unit: "LF", carrierQty: 0, ourQty: 210 + (n % 7) * 6, unitPriceCents: 340, status: "Approved" },
          { id: "e4", description: "Step flashing", unit: "LF", carrierQty: 24, ourQty: 64, unitPriceCents: 1_150, status: order > 3 ? "Approved" : "In supplement" },
          { id: "e5", description: "Headwall flashing", unit: "LF", carrierQty: 0, ourQty: 18, unitPriceCents: 1_280, status: "In supplement" },
          ...(n % 3 === 0 ? [{ id: "e6", description: "Skylight replacement", unit: "EA" as const, carrierQty: 0, ourQty: 1, unitPriceCents: 68_000, status: "Disputed" as const }] : []),
        ]
      : [];

  const files: JobFile[] = [file(`${job.id}-f1`, "Contingency agreement.pdf", "Contracts", "pdf", signedAt, "s-jr", "Signed"), file(`${job.id}-f2`, "Front slope hail hits.jpg", "Photos", "jpg", signedAt, job.setterId ?? ""), file(`${job.id}-f3`, "EagleView report.pdf", "Measurements", "pdf", daysAfterSigned(2), job.closerId ?? "")];
  if (order >= 1) files.push(file(`${job.id}-f4`, `${job.carrier} claim confirmation.pdf`, "Insurance", "pdf", daysAfterSigned(3), job.closerId ?? ""));
  if (order >= 2) files.push(file(`${job.id}-f5`, `${job.carrier} scope.pdf`, "Insurance", "pdf", daysAfterSigned(8), job.closerId ?? ""), file(`${job.id}-f6`, "Xactimate v1.esx", "Estimates", "esx", daysAfterSigned(10), "o-lp"));
  if (order >= 3) files.push(file(`${job.id}-f7`, "Supplement request.pdf", "Estimates", "pdf", daysAfterSigned(11), "o-lp", job.completed.includes("supplement_sent") || order > 3 ? "Sent" : null));
  if (order >= 6) files.push(file(`${job.id}-f8`, "Completion photos.jpg", "Photos", "jpg", daysAfterSigned(30), "o-ns"), file(`${job.id}-f9`, "Final invoice.pdf", "Invoices", "pdf", daysAfterSigned(31), "o-lp", "Sent"));

  const notes = [
    { id: `${job.id}-n1`, text: `Met ${job.homeowner.name.split(" ")[0]} at the door after the storm. Hail hits on the front and back slopes, soft metals dented.`, by: job.setterId ?? "", at: signedAt },
  ];
  if (job.id === "TR-1047") {
    notes.unshift({ id: "TR-1047-n2", text: "Maria wants to see Weathered Wood and Pewter Gray in person. Bringing samples to the color pick.", by: "c-dm", at: new Date(now.getTime() - 5 * DAY).toISOString() });
  }

  return {
    jobId: job.id,
    homeownerEmail: `${job.homeowner.name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
    roof: { type: ROOF_TYPES[n % ROOF_TYPES.length], squares: 26 + (n % 14), pitch: PITCHES[n % PITCHES.length] },
    claim: {
      carrier: job.carrier,
      claimNumber: job.claimNumber,
      dateOfLoss: new Date(new Date(signedAt).getTime() - (6 + (n % 10)) * DAY).toISOString().slice(0, 10),
      peril: job.peril,
      adjusterName: order >= 1 ? ADJUSTERS[n % ADJUSTERS.length] : null,
      adjusterPhone: order >= 1 ? `(816) 555-01${String((n * 3) % 100).padStart(2, "0")}` : null,
      adjusterMeetingAt: order >= 1 && (order > 1 || job.completed.includes("adjuster_meeting")) ? daysAfterSigned(6) : null,
      deductibleCents: deductible,
      mortgageCompany: MORTGAGES[n % MORTGAGES.length],
    },
    rcvCents: rcv,
    acvCents: acv,
    depreciationCents: depreciation,
    payments,
    shingle,
    estimate,
    files,
    notes,
  };
}
