import type { CloserStatus, SetterStatus } from "@/config/statuses";

/**
 * One lead = one row in the `leads` table: the homeowner, the setter side
 * and the closer side. Dates are ISO strings in UTC.
 */

export type Note = {
  id: string;
  text: string;
  authorId: string | null;
  /** Saved with the note, so it reads right even if the person leaves. "Monday" for imported notes. */
  authorName: string;
  at: string;
};

export type FileFolder = "Contracts" | "Insurance" | "Estimates" | "Photos" | "Measurements" | "Invoices";
export const FILE_FOLDERS: FileFolder[] = ["Contracts", "Insurance", "Estimates", "Photos", "Measurements", "Invoices"];

export type LeadFile = {
  id: string;
  name: string;
  folder: FileFolder;
  /** Where it lives in the job-files storage bucket. Null for a link. */
  path: string | null;
  /** For a link (e.g. a CompanyCam document): the address it opens. */
  link?: string;
  size: number;
  type: string | null;
  authorName: string;
  at: string;
  /** Short-lived link to open it. Only filled on the lead profile. */
  url?: string;
};

export type Lead = {
  id: string; // uuid
  number: string; // TR-1001, used in links
  name: string;
  phone: string | null;
  email: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  setterStatus: SetterStatus;
  /** Empty until the contingency is signed. */
  closerStatus: CloserStatus | null;
  setter: string | null;
  closer: string | null;
  leadSource: string | null;
  carrier: string | null;
  claimNumber: string | null;
  inspectionAt: string | null;
  nextStep: string | null;
  /** CompanyCam project or gallery link. */
  photosUrl: string | null;
  /** Colors picked at Deposit Collected (optional, typed in). */
  shingleColor: string | null;
  dripEdgeColor: string | null;
  ventColor: string | null;
  setterNotes: Note[];
  closerNotes: Note[];
  files: LeadFile[];
  setterStatusChangedAt: string;
  closerStatusChangedAt: string | null;
  /** When someone last posted a message or reply in the lead's activity. Resets the overdue clock. */
  lastActivityAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Fields anyone who can edit a lead may change directly. */
export const EDITABLE_FIELDS = [
  "name",
  "phone",
  "email",
  "street",
  "city",
  "state",
  "zip",
  "setterStatus",
  "closerStatus",
  "setter",
  "closer",
  "leadSource",
  "carrier",
  "claimNumber",
  "inspectionAt",
  "nextStep",
  "photosUrl",
  "shingleColor",
  "dripEdgeColor",
  "ventColor",
] as const;
export type LeadEdit = Partial<Pick<Lead, (typeof EDITABLE_FIELDS)[number]>>;
