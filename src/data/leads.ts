import type { SupabaseClient } from "@supabase/supabase-js";
import type { CloserStatus, SetterStatus } from "@/config/statuses";
import { EDITABLE_FIELDS, FILE_FOLDERS, type FileFolder, type Lead, type LeadEdit, type LeadFile, type Note } from "@/domain/types";

/**
 * Everything the app reads or writes lives in one table: `leads`.
 * Notes and files are lists on the row and change only through the
 * database functions add_lead_note / add_lead_file / remove_lead_file.
 * Row Level Security decides who sees which rows.
 */

export const BUCKET = "job-files";
const SIGNED_URL_SECONDS = 60 * 60;

/* ---------- row shape (snake_case, as stored) ---------- */

type NoteRow = { id: string; text: string; author_id: string | null; author_name: string | null; at: string };
type FileRow = { id: string; kind?: string | null; name: string; path?: string | null; url?: string | null; size?: number | null; type?: string | null; folder?: string | null; author_name: string | null; at: string };

export type LeadRow = {
  id: string;
  lead_number: string;
  name: string;
  phone: string | null;
  email: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  setter_status: SetterStatus;
  closer_status: CloserStatus | null;
  setter: string | null;
  closer: string | null;
  lead_source: string | null;
  carrier: string | null;
  claim_number: string | null;
  inspection_at: string | null;
  next_step: string | null;
  photos_url: string | null;
  shingle_color?: string | null;
  drip_edge_color?: string | null;
  vent_color?: string | null;
  setter_notes: NoteRow[] | null;
  closer_notes: NoteRow[] | null;
  files: FileRow[] | null;
  setter_status_changed_at: string;
  closer_status_changed_at: string | null;
  last_activity_at?: string | null;
  created_at: string;
  updated_at: string;
};

const COLUMN: Record<(typeof EDITABLE_FIELDS)[number], keyof LeadRow> = {
  name: "name",
  phone: "phone",
  email: "email",
  street: "street",
  city: "city",
  state: "state",
  zip: "zip",
  setterStatus: "setter_status",
  closerStatus: "closer_status",
  setter: "setter",
  closer: "closer",
  leadSource: "lead_source",
  carrier: "carrier",
  claimNumber: "claim_number",
  inspectionAt: "inspection_at",
  nextStep: "next_step",
  photosUrl: "photos_url",
  shingleColor: "shingle_color",
  dripEdgeColor: "drip_edge_color",
  ventColor: "vent_color",
};

const toNote = (n: NoteRow): Note => ({ id: n.id, text: n.text, authorId: n.author_id, authorName: n.author_name || "Someone", at: n.at });
const toFile = (f: FileRow): LeadFile => {
  const link = f.kind === "link" && f.url ? f.url : undefined;
  return {
    id: f.id,
    name: f.name,
    folder: FILE_FOLDERS.includes(f.folder as FileFolder) ? (f.folder as FileFolder) : "Insurance",
    path: link ? null : (f.path ?? null),
    ...(link ? { link, url: link } : {}),
    size: f.size ?? 0,
    type: f.type ?? null,
    authorName: f.author_name || "Someone",
    at: f.at,
  };
};
const newestFirst = <T extends { at: string }>(list: T[]) => [...list].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

export function toLead(r: LeadRow): Lead {
  return {
    id: r.id,
    number: r.lead_number,
    name: r.name,
    phone: r.phone,
    email: r.email,
    street: r.street,
    city: r.city,
    state: r.state,
    zip: r.zip,
    setterStatus: r.setter_status,
    closerStatus: r.closer_status,
    setter: r.setter,
    closer: r.closer,
    leadSource: r.lead_source,
    carrier: r.carrier,
    claimNumber: r.claim_number,
    inspectionAt: r.inspection_at,
    nextStep: r.next_step,
    photosUrl: r.photos_url,
    shingleColor: r.shingle_color ?? null,
    dripEdgeColor: r.drip_edge_color ?? null,
    ventColor: r.vent_color ?? null,
    setterNotes: newestFirst((r.setter_notes ?? []).map(toNote)),
    closerNotes: newestFirst((r.closer_notes ?? []).map(toNote)),
    files: newestFirst((r.files ?? []).map(toFile)),
    setterStatusChangedAt: r.setter_status_changed_at,
    closerStatusChangedAt: r.closer_status_changed_at,
    lastActivityAt: r.last_activity_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Screen field names → column names. Empty text is saved as "nothing". */
export function toRowPatch(edit: LeadEdit): Partial<LeadRow> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(edit)) {
    const col = COLUMN[k as keyof typeof COLUMN];
    if (!col) continue;
    out[col] = typeof v === "string" && v.trim() === "" ? null : typeof v === "string" ? v.trim() : v;
  }
  if (out.name === null) throw new Error("A lead needs a name");
  return out as Partial<LeadRow>;
}

/** Database errors aren't Error objects; screens expect one with a readable message. */
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export function leadsApi(sb: SupabaseClient) {
  async function signFiles(lead: Lead): Promise<Lead> {
    const paths = lead.files.flatMap((f) => (f.path ? [f.path] : []));
    if (paths.length === 0) return lead;
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    const urlFor = new Map((data ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
    return { ...lead, files: lead.files.map((f) => (f.path ? { ...f, url: urlFor.get(f.path) ?? undefined } : f)) };
  }

  async function byId(id: string): Promise<Lead> {
    return toLead(check(await sb.from("leads").select("*").eq("id", id).single()) as LeadRow);
  }

  return {
    async list(): Promise<Lead[]> {
      const rows = check(await sb.from("leads").select("*").order("updated_at", { ascending: false })) as LeadRow[];
      return rows.map(toLead);
    },

    /** One lead by its TR number, with links to open its files. */
    async get(number: string): Promise<Lead | null> {
      const row = check(await sb.from("leads").select("*").eq("lead_number", number).maybeSingle<LeadRow>());
      return row ? signFiles(toLead(row)) : null;
    },

    async update(id: string, edit: LeadEdit): Promise<Lead> {
      check(await sb.from("leads").update(toRowPatch(edit)).eq("id", id));
      return signFiles(await byId(id));
    },

    async addNote(id: string, kind: "setter" | "closer", text: string): Promise<Lead> {
      check(await sb.rpc("add_lead_note", { p_lead: id, p_kind: kind, p_text: text }));
      return signFiles(await byId(id));
    },

    async addFile(id: string, file: File, folder: FileFolder): Promise<Lead> {
      const safe = file.name.replace(/[^\w.\- ]+/g, "_");
      const path = `${id}/${crypto.randomUUID()}-${safe}`;
      check(await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false }));
      const { error } = await sb.rpc("add_lead_file", { p_lead: id, p_name: file.name, p_path: path, p_size: file.size, p_type: file.type || null, p_folder: folder });
      if (error) {
        await sb.storage.from(BUCKET).remove([path]); // don't leave an orphaned file behind
        throw new Error(error.message);
      }
      return signFiles(await byId(id));
    },

    /** A link (e.g. a CompanyCam document) shown with the job's files. */
    async addLink(id: string, name: string, url: string, folder: FileFolder): Promise<Lead> {
      check(await sb.rpc("add_lead_link", { p_lead: id, p_name: name, p_url: url, p_folder: folder }));
      return signFiles(await byId(id));
    },

    async removeFile(id: string, fileId: string): Promise<Lead> {
      const path = check(await sb.rpc("remove_lead_file", { p_lead: id, p_file: fileId })) as string | null;
      if (path) await sb.storage.from(BUCKET).remove([path]);
      return signFiles(await byId(id));
    },
  };
}

export type LeadsApi = ReturnType<typeof leadsApi>;
