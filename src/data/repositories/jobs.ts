import type { ActivityEvent, Appointment, Job, JobDetails, JobFile, Payment, Person, ShingleSelection, StageKey } from "@/domain/types";

/** A change that touches both the board card and the lead profile. */
export type JobUpdate = { job: Job; details: JobDetails };

/**
 * How screens read and change jobs. The app uses the Supabase version
 * (src/data/supabase); the in-memory mock has the same shape and backs the
 * tests. Components never import either directly.
 */
export interface JobsRepository {
  list(): Promise<Job[]>;
  people(): Promise<Person[]>;
  appointmentsOn(day: Date): Promise<Appointment[]>;
  /** Moves a job one stage. Rejects if the move breaks the rules. */
  moveStage(jobId: string, to: StageKey, by: string): Promise<Job>;
  /** Puts a job back exactly as it was (used by Undo). */
  restore(job: Job, by: string): Promise<Job>;
  activity(jobId: string): Promise<ActivityEvent[]>;

  details(jobId: string): Promise<JobDetails>;
  /** Ticks or unticks a plain checklist item in the job's current stage. */
  setRequirement(jobId: string, key: string, done: boolean, by: string): Promise<JobUpdate>;
  saveClaimNumber(jobId: string, claimNumber: string, by: string): Promise<JobUpdate>;
  selectShingle(jobId: string, selection: Omit<ShingleSelection, "selectedBy" | "selectedAt">, by: string): Promise<JobUpdate>;
  recordPayment(jobId: string, payment: Omit<Payment, "id" | "recordedBy">, by: string): Promise<JobUpdate>;
  addNote(jobId: string, text: string, by: string): Promise<JobDetails>;
  /** `blob` is the file itself; the repository stores it and records it on the job. */
  addFile(jobId: string, file: Omit<JobFile, "id" | "uploadedAt" | "uploadedBy">, by: string, blob?: Blob): Promise<JobDetails>;
  deleteFile(jobId: string, fileId: string, by: string): Promise<JobDetails>;
}
