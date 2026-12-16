import type { JobsRepository, JobUpdate } from "@/data/repositories/jobs";
import { applyMove, checkMove, requirementsFor } from "@/domain/rules/gating";
import { isRcvThresholdMet } from "@/domain/rules/money";
import { stageOf } from "@/config/workflow";
import type { ActivityEvent, Job, JobDetails } from "@/domain/types";
import { makeSeed, PEOPLE } from "./seed";
import { makeDetails } from "./details";

const FAKE_DELAY_MS = 250;
const wait = () => new Promise((r) => setTimeout(r, FAKE_DELAY_MS));

/** In-memory jobs, kept for the browser session. */
export function createMockJobsRepository(now = new Date()): JobsRepository {
  const seed = makeSeed(now);
  let jobs = seed.jobs;
  const appointments = seed.appointments;
  const details = new Map<string, JobDetails>();
  let events: ActivityEvent[] = [];
  let seq = 0;

  const log = (jobId: string, type: ActivityEvent["type"], text: string, by: string) => {
    events = [{ id: `e${++seq}`, jobId, type, text, by, at: new Date().toISOString() }, ...events];
  };
  const findJob = (id: string) => {
    const j = jobs.find((x) => x.id === id);
    if (!j) throw new Error("Job not found");
    return j;
  };
  const detailsOf = (id: string) => {
    let d = details.get(id);
    if (!d) {
      d = makeDetails(findJob(id), now);
      details.set(id, d);
    }
    return d;
  };
  const saveJob = (job: Job) => {
    jobs = jobs.map((j) => (j.id === job.id ? job : j));
    return job;
  };
  const setDone = (job: Job, key: string, done: boolean): Job => {
    if (!requirementsFor(job).some((r) => r.key === key)) return job; // not in this stage
    const completed = done ? [...new Set([...job.completed, key])] : job.completed.filter((k) => k !== key);
    return { ...job, completed, updatedAt: new Date().toISOString() };
  };
  const out = (job: Job, d: JobDetails): JobUpdate => structuredClone({ job, details: d });

  return {
    async list() {
      await wait();
      return structuredClone(jobs);
    },
    async people() {
      return PEOPLE;
    },
    async appointmentsOn(day) {
      await wait();
      const d = day.toDateString();
      return appointments.filter((a) => new Date(a.at).toDateString() === d).sort((a, b) => a.at.localeCompare(b.at));
    },
    async moveStage(jobId, to, by) {
      await wait();
      const job = findJob(jobId);
      const check = checkMove(job, to);
      if (!check.ok) throw new Error(`Move not allowed: ${check.reason}`);
      let moved = applyMove(job, to, by, new Date());
      // Payment-based items complete themselves when already satisfied (e.g. moved back into Supplementing).
      if (to === "supplementing") {
        const d = detailsOf(jobId);
        if (isRcvThresholdMet(d)) moved = setDone(moved, "rcv_50", true);
        if (d.shingle) moved = setDone(moved, "shingle_color", true);
      }
      saveJob(moved);
      log(jobId, check.direction === "back" ? "stage_moved_back" : "stage_moved", `Moved to ${stageOf(to).name}`, by);
      return structuredClone(moved);
    },
    async restore(job, by) {
      await wait();
      saveJob(structuredClone(job));
      log(job.id, "stage_moved_back", `Move undone · back in ${stageOf(job.stage).name}`, by);
      return structuredClone(job);
    },
    async activity(jobId) {
      return structuredClone(events.filter((e) => e.jobId === jobId));
    },

    async details(jobId) {
      await wait();
      return structuredClone(detailsOf(jobId));
    },
    async setRequirement(jobId, key, done, by) {
      await wait();
      const job = saveJob(setDone(findJob(jobId), key, done));
      const label = requirementsFor(job).find((r) => r.key === key)?.label ?? key;
      log(jobId, "requirement_checked", `${done ? "Checked" : "Unchecked"} "${label}"`, by);
      return out(job, detailsOf(jobId));
    },
    async saveClaimNumber(jobId, claimNumber, by) {
      await wait();
      const d = detailsOf(jobId);
      d.claim = { ...d.claim, claimNumber };
      const job = saveJob(setDone({ ...findJob(jobId), claimNumber }, "claim_number", true));
      log(jobId, "requirement_checked", `Claim # ${claimNumber} entered`, by);
      return out(job, d);
    },
    async selectShingle(jobId, selection, by) {
      await wait();
      const d = detailsOf(jobId);
      d.shingle = { ...selection, selectedBy: by, selectedAt: new Date().toISOString() };
      const job = saveJob(setDone(findJob(jobId), "shingle_color", true));
      log(jobId, "requirement_checked", `Shingle color selected: ${selection.manufacturer} ${selection.productLine}, ${selection.color}`, by);
      return out(job, d);
    },
    async recordPayment(jobId, payment, by) {
      await wait();
      if (!Number.isInteger(payment.amountCents) || payment.amountCents <= 0) throw new Error("Amount must be positive");
      const d = detailsOf(jobId);
      d.payments = [...d.payments, { ...payment, id: `${jobId}-p${d.payments.length + 1}-${Date.now()}`, recordedBy: by }];
      let job = { ...findJob(jobId), collectedCents: d.payments.reduce((s, p) => s + p.amountCents, 0) };
      if (isRcvThresholdMet(d)) job = setDone(job, "rcv_50", true);
      saveJob(job);
      log(jobId, "requirement_checked", `${payment.type} recorded`, by);
      return out(job, d);
    },
    async addNote(jobId, text, by) {
      await wait();
      const d = detailsOf(jobId);
      d.notes = [{ id: `${jobId}-n${Date.now()}`, text, by, at: new Date().toISOString() }, ...d.notes];
      log(jobId, "note_added", "Added a note", by);
      return structuredClone(d);
    },
    async addFile(jobId, file, by) {
      await wait();
      const d = detailsOf(jobId);
      d.files = [{ ...file, id: `${jobId}-f${Date.now()}-${d.files.length}`, uploadedAt: new Date().toISOString(), uploadedBy: by }, ...d.files];
      log(jobId, "file_uploaded", `Uploaded ${file.name} to ${file.folder}`, by);
      return structuredClone(d);
    },
    async deleteFile(jobId, fileId, by) {
      await wait();
      const d = detailsOf(jobId);
      const f = d.files.find((x) => x.id === fileId);
      d.files = d.files.filter((x) => x.id !== fileId);
      if (f) log(jobId, "file_uploaded", `Deleted ${f.name}`, by);
      return structuredClone(d);
    },
  };
}

// One shared copy per browser tab; resets on a full page reload in Phase 1.
let singleton: JobsRepository | null = null;
export function mockJobsRepository(): JobsRepository {
  singleton ??= createMockJobsRepository();
  return singleton;
}
