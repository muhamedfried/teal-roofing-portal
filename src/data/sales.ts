import type { SupabaseClient } from "@supabase/supabase-js";

/** What the setter's "Add a lead" form sends. */
export type NewSetterLead = {
  firstName: string;
  lastName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  notes: string;
  /** Kansas City wall-clock time, "2026-12-29T09:30". */
  inspection: string;
  closer: string;
};

/** A day ("2026-12-29") and a time as shown ("9:30 AM") → "2026-12-29T09:30". */
export function inspectionLocal(dayKey: string, time: string): string {
  const m = /^(\d{1,2}):(\d{2})\s*([AP]M)$/i.exec(time.trim());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || !m) throw new Error("Pick the inspection day and time.");
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return `${dayKey}T${String(h).padStart(2, "0")}:${m[2]}`;
}

/**
 * Saves the lead (status Inspection Scheduled). The database sets the setter from the
 * login and checks every field again, including that the phone isn't on another lead.
 */
export async function createSetterLead(sb: SupabaseClient, lead: NewSetterLead): Promise<{ id: string; leadNumber: string }> {
  const { data, error } = await sb.rpc("create_setter_lead", {
    p_first: lead.firstName,
    p_last: lead.lastName,
    p_phone: lead.phone,
    p_street: lead.street,
    p_city: lead.city,
    p_state: lead.state,
    p_zip: lead.zip,
    p_notes: lead.notes,
    p_inspection: lead.inspection,
    p_closer: lead.closer,
  });
  if (error) throw new Error(error.message || "Couldn't save the lead. Try again.");
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; lead_number: string } | undefined;
  if (!row) throw new Error("Couldn't save the lead. Try again.");
  return { id: row.id, leadNumber: row.lead_number };
}

/** Save a lead from the public setter link (no sign-in). The setter is the name picked on the link. */
export async function createLinkLead(sb: SupabaseClient, link: string, setter: string, lead: NewSetterLead): Promise<{ id: string; leadNumber: string }> {
  const { data, error } = await sb.rpc("create_link_lead", {
    p_link: link,
    p_setter: setter,
    p_first: lead.firstName,
    p_last: lead.lastName,
    p_phone: lead.phone,
    p_street: lead.street,
    p_city: lead.city,
    p_state: lead.state,
    p_zip: lead.zip,
    p_notes: lead.notes,
    p_inspection: lead.inspection,
    p_closer: lead.closer,
  });
  if (error) throw new Error(error.message || "Couldn't save the lead. Try again.");
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; lead_number: string } | undefined;
  if (!row) throw new Error("Couldn't save the lead. Try again.");
  return { id: row.id, leadNumber: row.lead_number };
}

/** The setter names for the public link's "Your name" list, or null if the link key is wrong. */
export async function setterLinkNames(sb: SupabaseClient, link: string): Promise<string[] | null> {
  const { data, error } = await sb.rpc("setter_link_names", { p_link: link });
  if (error) return null;
  return (data as string[] | null) ?? [];
}

/** One lead on the setter's "My leads" board: only what a setter needs. */
export type SetterLead = {
  id: string;
  number: string;
  name: string;
  phone: string | null;
  address: string;
  /** Street and city only, for the short line on a card. */
  place: string;
  status: string;
  /** Where the job is once signed (the closer's status); null before that. */
  closerStatus: string | null;
  /** The newest setter note, if any. */
  note: string | null;
  inspectionAt: string | null;
  createdAt: string;
};

type SetterLeadRow = {
  id: string;
  lead_number: string;
  name: string;
  phone: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  setter_status: string;
  closer_status?: string | null;
  setter_notes: { text?: string; at?: string }[] | null;
  inspection_at: string | null;
  created_at: string;
};

export function toSetterLead(r: SetterLeadRow): SetterLead {
  const notes = (r.setter_notes ?? []).filter((n) => n?.text?.trim());
  const newest = notes.reduce<{ text?: string; at?: string } | null>((a, n) => (!a || (n.at ?? "") >= (a.at ?? "") ? n : a), null);
  const cityLine = [r.city, [r.state, r.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return {
    id: r.id,
    number: r.lead_number,
    name: r.name,
    phone: r.phone,
    address: [r.street, cityLine].filter(Boolean).join(", "),
    place: [r.street, r.city].filter(Boolean).join(", "),
    status: r.setter_status,
    closerStatus: r.closer_status ?? null,
    note: newest?.text?.trim() ?? null,
    inspectionAt: r.inspection_at,
    createdAt: r.created_at,
  };
}

/** The signed-in setter's leads, newest first. The database only returns their own (owners see all). */
export async function listMyLeads(sb: SupabaseClient): Promise<SetterLead[]> {
  const { data, error } = await sb
    .from("leads")
    .select("id, lead_number, name, phone, street, city, state, zip, setter_status, closer_status, setter_notes, inspection_at, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as SetterLeadRow[]).map(toSetterLead);
}
