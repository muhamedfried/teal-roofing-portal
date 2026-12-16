import type { SupabaseClient } from "@supabase/supabase-js";
import type { JobsRepository, JobUpdate } from "@/data/repositories/jobs";
import { STAGES, stageOf } from "@/config/workflow";
import type {
  ActivityEvent,
  Appointment,
  AppointmentType,
  EstimateLine,
  FileFolder,
  Job,
  JobDetails,
  JobFile,
  Payment,
  PaymentType,
  Peril,
  Person,
  StageHistoryEntry,
  StageKey,
} from "@/domain/types";
import { createClient } from "@/lib/supabase/client";

/**
 * Jobs from Supabase. Everything that changes a job goes through the
 * database functions (move_job_stage, set_job_requirement, …), which check
 * the role and the stage rules again on the server. Row Level Security
 * decides what each role can read: money comes back empty for non-owners.
 *
 * URLs use the job number (TR-1001); the database uses uuids. This keeps a
 * map between the two.
 */

const BUCKET = "job-files";
const SIGNED_URL_SECONDS = 60 * 60;

/* ---------- enum mapping (database ↔ screen) ---------- */

const PERIL: Record<string, Peril> = { hail: "Hail", wind: "Wind", other: "Other" };
const PAYMENT_TO_UI: Record<string, PaymentType> = {
  acv_check: "ACV check",
  deductible: "Deductible",
  supplement: "Supplement",
  depreciation: "Depreciation",
  final: "Final",
  other: "Other",
};
const PAYMENT_TO_DB = Object.fromEntries(Object.entries(PAYMENT_TO_UI).map(([k, v]) => [v, k])) as Record<PaymentType, string>;
const FOLDER_TO_UI: Record<string, FileFolder> = {
  contracts: "Contracts",
  insurance: "Insurance",
  estimates: "Estimates",
  photos: "Photos",
  measurements: "Measurements",
  invoices: "Invoices",
};
const ESTIMATE_STATUS: Record<string, EstimateLine["status"]> = { in_supplement: "In supplement", approved: "Approved", disputed: "Disputed" };
const APPOINTMENT: Record<string, AppointmentType> = { inspection: "Inspection", adjuster: "Adjuster", color_pick: "Color pick", delivery: "Delivery", install: "Install" };

function kindOf(name: string): JobFile["kind"] {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (ext === "jpg" || ext === "jpeg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "heic") return "heic";
  if (ext === "esx") return "esx";
  return "other";
}

/* ---------- row shapes ---------- */

export type PipelineRow = {
  id: string;
  job_number: string;
  stage: StageKey;
  stage_entered_at: string;
  status: string;
  peril: string | null;
  lead_source: string | null;
  setter_id: string | null;
  closer_id: string | null;
  homeowner_name: string;
  homeowner_phone: string | null;
  last_response_at: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  carrier: string | null;
  claim_number: string | null;
  next_step: string | null;
  completed: string[] | null;
  collected_pct: number | null;
  rcv_cents: number | null;
  updated_at: string;
  created_at: string;
};

export type MoveEvent = { job_id: string; type: string; data: { to?: StageKey } | null; actor_id: string | null; at: string };

/** Database errors aren't Error objects; screens expect one with a readable message. */
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/**
 * Stage history from the move log. Jobs imported from Monday have no log
 * before the import, so the history starts with "contingency signed" on the
 * day the item was created, then the stage it was imported in.
 */
function buildHistory(r: PipelineRow, moves: MoveEvent[]): StageHistoryEntry[] {
  const out: StageHistoryEntry[] = [{ stage: "contingency_signed", enteredAt: r.created_at, movedBy: r.setter_id ?? "" }];
  let baseline: StageKey = r.stage;
  const first = moves[0];
  if (first?.data?.to) {
    const order = stageOf(first.data.to).order + (first.type === "stage_moved" ? -1 : 1);
    baseline = STAGES[order]?.key ?? "contingency_signed";
  }
  if (baseline !== "contingency_signed") out.push({ stage: baseline, enteredAt: moves.length ? r.created_at : r.stage_entered_at, movedBy: "" });
  for (const m of moves) if (m.data?.to) out.push({ stage: m.data.to, enteredAt: m.at, movedBy: m.actor_id ?? "" });
  return out;
}

export function toJob(r: PipelineRow, moves: MoveEvent[]): Job {
  const rcv = r.rcv_cents ?? 0;
  const pct = r.collected_pct ?? 0;
  return {
    id: r.job_number,
    homeowner: { name: r.homeowner_name, phone: r.homeowner_phone ?? "", lastResponseAt: r.last_response_at },
    property: { street: r.street ?? "Address needed", city: r.city ?? "", state: r.state ?? "", zip: r.zip },
    carrier: r.carrier,
    claimNumber: r.claim_number,
    peril: r.peril ? (PERIL[r.peril] ?? null) : null,
    leadSource: r.lead_source ?? "Not recorded",
    setterId: r.setter_id,
    closerId: r.closer_id,
    stage: r.stage,
    stageEnteredAt: r.stage_entered_at,
    history: buildHistory(r, moves),
    completed: r.completed ?? [],
    rcvCents: rcv,
    collectedCents: Math.round((rcv * pct) / 100),
    collectedPct: pct,
    nextStep: r.next_step,
    updatedAt: r.updated_at,
  };
}

export function createSupabaseJobsRepository(sb: SupabaseClient = createClient()): JobsRepository {
  const uuidOf = new Map<string, string>(); // TR-1001 → uuid

  async function resolve(jobNumber: string): Promise<string> {
    const known = uuidOf.get(jobNumber);
    if (known) return known;
    const row = check(await sb.from("jobs").select("id").eq("job_number", jobNumber).maybeSingle<{ id: string }>());
    if (!row) throw new Error("Job not found");
    uuidOf.set(jobNumber, row.id);
    return row.id;
  }

  async function fetchJobs(onlyUuid?: string): Promise<Job[]> {
    const rows = check(await (onlyUuid ? sb.rpc("pipeline_jobs").eq("id", onlyUuid) : sb.rpc("pipeline_jobs"))) as PipelineRow[];
    let movesQuery = sb.from("job_events").select("job_id,type,data,actor_id,at").in("type", ["stage_moved", "stage_moved_back"]).order("at");
    if (onlyUuid) movesQuery = movesQuery.eq("job_id", onlyUuid);
    const moves = check(await movesQuery) as MoveEvent[];
    const byJob = new Map<string, MoveEvent[]>();
    for (const m of moves) byJob.set(m.job_id, [...(byJob.get(m.job_id) ?? []), m]);
    return rows.map((r) => {
      uuidOf.set(r.job_number, r.id);
      return toJob(r, byJob.get(r.id) ?? []);
    });
  }

  async function fetchJob(jobNumber: string): Promise<Job> {
    const [job] = await fetchJobs(await resolve(jobNumber));
    if (!job) throw new Error("This job is no longer active");
    return job;
  }

  async function details(jobNumber: string): Promise<JobDetails> {
    const id = await resolve(jobNumber);
    const [job, claim, fin, payments, shingle, lines, files, notes] = await Promise.all([
      sb.from("jobs").select("peril, photos_url, contact:contacts(email), property:properties(roof_type,squares,pitch)").eq("id", id).single(),
      sb.from("insurance_claims").select("*").eq("job_id", id).maybeSingle(),
      sb.from("job_financials").select("*").eq("job_id", id).maybeSingle(),
      sb.from("payments").select("*").eq("job_id", id).order("received_on"),
      sb.from("shingle_selections").select("*").eq("job_id", id).maybeSingle(),
      sb.from("estimate_lines").select("*, estimate_line_prices(unit_price_cents)").eq("job_id", id).order("sort"),
      sb.from("job_files").select("*").eq("job_id", id).order("uploaded_at", { ascending: false }),
      sb.from("notes").select("id, body, author_id, created_at").eq("job_id", id).order("created_at", { ascending: false }),
    ]);

    const j = check(job) as unknown as {
      peril: string | null;
      photos_url: string | null;
      contact: { email: string | null } | null;
      property: { roof_type: string | null; squares: number | null; pitch: string | null } | null;
    };
    const c = check(claim) as Record<string, string | null> | null;
    const f = check(fin) as Record<string, number | null> | null; // owners only; empty for everyone else
    const fileRows = check(files) as {
      id: string;
      folder: string;
      name: string;
      storage_path: string;
      size_bytes: number | null;
      status: string | null;
      source: JobFile["source"];
      uploaded_by: string | null;
      uploaded_at: string;
    }[];

    const signed = fileRows.length
      ? ((await sb.storage.from(BUCKET).createSignedUrls(fileRows.map((x) => x.storage_path), SIGNED_URL_SECONDS)).data ?? [])
      : [];
    const urlFor = new Map(signed.filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));

    return {
      jobId: jobNumber,
      homeownerEmail: j.contact?.email ?? null,
      photosUrl: j.photos_url,
      roof: { type: j.property?.roof_type ?? null, squares: j.property?.squares ?? null, pitch: j.property?.pitch ?? null },
      claim: {
        carrier: c?.carrier ?? null,
        claimNumber: c?.claim_number ?? null,
        dateOfLoss: c?.date_of_loss ?? null,
        peril: j.peril ? (PERIL[j.peril] ?? null) : null,
        adjusterName: c?.adjuster_name ?? null,
        adjusterPhone: c?.adjuster_phone ?? null,
        adjusterMeetingAt: c?.adjuster_meeting_at ?? null,
        deductibleCents: f?.deductible_cents ?? null,
        mortgageCompany: c?.mortgage_company ?? null,
      },
      rcvCents: f?.rcv_cents ?? 0,
      acvCents: f?.acv_cents ?? null,
      depreciationCents: f?.depreciation_cents ?? null,
      payments: (check(payments) as { id: string; amount_cents: number; type: string; received_on: string; recorded_by: string | null; memo: string | null }[]).map(
        (p): Payment => ({ id: p.id, amountCents: p.amount_cents, type: PAYMENT_TO_UI[p.type] ?? "Other", receivedOn: p.received_on, recordedBy: p.recorded_by ?? "", memo: p.memo }),
      ),
      shingle: (() => {
        const s = check(shingle) as { manufacturer: string; product_line: string; color: string; selected_by: string | null; selected_at: string } | null;
        return s ? { manufacturer: s.manufacturer, productLine: s.product_line, color: s.color, selectedBy: s.selected_by ?? "", selectedAt: s.selected_at } : null;
      })(),
      estimate: (
        check(lines) as { id: string; description: string; unit: string; carrier_qty: number; our_qty: number; status: string; estimate_line_prices: { unit_price_cents: number } | null }[]
      ).map((l) => ({
        id: l.id,
        description: l.description,
        unit: l.unit.toUpperCase() as EstimateLine["unit"],
        carrierQty: Number(l.carrier_qty),
        ourQty: Number(l.our_qty),
        unitPriceCents: l.estimate_line_prices?.unit_price_cents ?? 0,
        status: ESTIMATE_STATUS[l.status] ?? "In supplement",
      })),
      files: fileRows.map((x) => ({
        id: x.id,
        name: x.name,
        folder: FOLDER_TO_UI[x.folder] ?? "Insurance",
        kind: kindOf(x.name),
        sizeBytes: x.size_bytes ?? 0,
        uploadedBy: x.uploaded_by ?? "",
        uploadedAt: x.uploaded_at,
        status: (x.status as JobFile["status"]) ?? null,
        source: x.source,
        url: urlFor.get(x.storage_path) ?? undefined,
        storagePath: x.storage_path,
      })),
      notes: (check(notes) as { id: string; body: string; author_id: string | null; created_at: string }[]).map((n) => ({ id: n.id, text: n.body, by: n.author_id ?? "", at: n.created_at })),
    };
  }

  async function update(jobNumber: string): Promise<JobUpdate> {
    const [job, d] = await Promise.all([fetchJob(jobNumber), details(jobNumber)]);
    return { job, details: d };
  }

  return {
    list: () => fetchJobs(),

    async people() {
      const rows = check(await sb.rpc("team_directory")) as { id: string; name: string; initials: string; role: string }[];
      const seen = new Map<string, Person>();
      for (const r of rows) if (!seen.has(r.id)) seen.set(r.id, { id: r.id, name: r.name, initials: r.initials, role: r.role });
      return [...seen.values()];
    },

    async appointmentsOn(day) {
      const start = new Date(day);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() + 86_400_000);
      const rows = check(
        await sb
          .from("appointments")
          .select("id, type, starts_at, assignee_id, job:jobs(job_number)")
          .not("job_id", "is", null)
          .gte("starts_at", start.toISOString())
          .lt("starts_at", end.toISOString())
          .order("starts_at"),
      ) as unknown as { id: string; type: string; starts_at: string; assignee_id: string | null; job: { job_number: string } | null }[];
      return rows
        .filter((r) => r.job)
        .map((r): Appointment => ({ id: r.id, jobId: r.job!.job_number, type: APPOINTMENT[r.type] ?? "Inspection", at: r.starts_at, assigneeId: r.assignee_id ?? "" }));
    },

    async moveStage(jobNumber, to) {
      check(await sb.rpc("move_job_stage", { p_job: await resolve(jobNumber), p_to: to }));
      return fetchJob(jobNumber);
    },

    /** Undo = move back to where it was. The old stage's checklist is kept, so it comes back ticked. */
    async restore(job) {
      check(await sb.rpc("move_job_stage", { p_job: await resolve(job.id), p_to: job.stage, p_reason: "Undo" }));
      return fetchJob(job.id);
    },

    async activity(jobNumber) {
      const rows = check(
        await sb.from("job_events").select("id, type, text, actor_id, at").eq("job_id", await resolve(jobNumber)).order("at", { ascending: false }).limit(200),
      ) as { id: number; type: string; text: string; actor_id: string | null; at: string }[];
      return rows.map((e): ActivityEvent => ({ id: `ev${e.id}`, jobId: jobNumber, type: e.type, text: e.text, by: e.actor_id ?? "", at: e.at }));
    },

    details,

    async setRequirement(jobNumber, key, done) {
      check(await sb.rpc("set_job_requirement", { p_job: await resolve(jobNumber), p_key: key, p_done: done }));
      return update(jobNumber);
    },

    async saveClaimNumber(jobNumber, claimNumber) {
      check(await sb.rpc("save_claim_number", { p_job: await resolve(jobNumber), p_claim_number: claimNumber }));
      return update(jobNumber);
    },

    async selectShingle(jobNumber, sel) {
      check(await sb.rpc("select_shingle", { p_job: await resolve(jobNumber), p_manufacturer: sel.manufacturer, p_product_line: sel.productLine, p_color: sel.color }));
      return update(jobNumber);
    },

    async recordPayment(jobNumber, p) {
      if (!Number.isInteger(p.amountCents) || p.amountCents <= 0) throw new Error("Amount must be positive");
      check(
        await sb.rpc("record_payment", { p_job: await resolve(jobNumber), p_amount_cents: p.amountCents, p_type: PAYMENT_TO_DB[p.type], p_received_on: p.receivedOn }),
      );
      return update(jobNumber);
    },

    async addNote(jobNumber, text, by) {
      check(await sb.from("notes").insert({ job_id: await resolve(jobNumber), body: text, author_id: by }));
      return details(jobNumber);
    },

    async addFile(jobNumber, file, by, blob) {
      if (!blob) throw new Error("No file to upload");
      const id = await resolve(jobNumber);
      const safe = file.name.replace(/[^\w.\- ]+/g, "_");
      const path = `${id}/${crypto.randomUUID()}-${safe}`;
      check(await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || undefined, upsert: false }));
      const folder = Object.entries(FOLDER_TO_UI).find(([, v]) => v === file.folder)?.[0] ?? "insurance";
      const { error } = await sb.from("job_files").insert({
        job_id: id,
        folder,
        name: file.name,
        storage_path: path,
        mime_type: blob.type || null,
        size_bytes: file.sizeBytes,
        status: file.status ?? null,
        source: file.source,
        uploaded_by: by,
      });
      if (error) {
        await sb.storage.from(BUCKET).remove([path]); // don't leave an orphaned file behind
        throw new Error(error.message);
      }
      return details(jobNumber);
    },

    async deleteFile(jobNumber, fileId) {
      const row = check(await sb.from("job_files").select("storage_path").eq("id", fileId).maybeSingle<{ storage_path: string }>());
      if (!row) throw new Error("That file is already gone");
      check(await sb.from("job_files").delete().eq("id", fileId));
      await sb.storage.from(BUCKET).remove([row.storage_path]);
      return details(jobNumber);
    },
  };
}
