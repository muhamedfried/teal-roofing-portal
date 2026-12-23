"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SETTER_STATUSES, type SetterStatus } from "@/config/statuses";
import type { Lead, LeadEdit } from "@/domain/types";
import { fromLocalInput, toLocalInput } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";

type FieldKey =
  | "name"
  | "phone"
  | "email"
  | "street"
  | "city"
  | "state"
  | "zip"
  | "setter"
  | "closer"
  | "leadSource"
  | "carrier"
  | "claimNumber"
  | "inspectionAt"
  | "nextStep"
  | "photosUrl"
  | "shingleColor"
  | "dripEdgeColor"
  | "ventColor";

type Field = { key: FieldKey; label: string; type?: "tel" | "email" | "url" | "datetime-local"; list?: "staff" | "carriers" | "sources"; wide?: boolean };

const SECTIONS: { title: string; fields: Field[] }[] = [
  {
    title: "Homeowner",
    fields: [
      { key: "name", label: "Name" },
      { key: "phone", label: "Phone", type: "tel" },
      { key: "email", label: "Email", type: "email" },
    ],
  },
  {
    title: "Address",
    fields: [
      { key: "street", label: "Street", wide: true },
      { key: "city", label: "City" },
      { key: "state", label: "State" },
      { key: "zip", label: "ZIP" },
    ],
  },
  {
    title: "Team",
    fields: [
      { key: "setter", label: "Setter", list: "staff" },
      { key: "closer", label: "Closer", list: "staff" },
      { key: "leadSource", label: "Lead source", list: "sources" },
    ],
  },
  {
    title: "Insurance & next step",
    fields: [
      { key: "carrier", label: "Carrier", list: "carriers" },
      { key: "claimNumber", label: "Claim #" },
      { key: "inspectionAt", label: "Inspection", type: "datetime-local" },
      { key: "nextStep", label: "Next step", wide: true },
      { key: "photosUrl", label: "CompanyCam link", type: "url", wide: true },
    ],
  },
  {
    title: "Colors",
    fields: [
      { key: "shingleColor", label: "Shingle color" },
      { key: "dripEdgeColor", label: "Drip edge color" },
      { key: "ventColor", label: "Vent color" },
    ],
  },
];

const valueOf = (lead: Lead, f: Field) => (f.type === "datetime-local" ? toLocalInput(lead.inspectionAt) : ((lead[f.key] as string | null) ?? ""));

/** Edit everything on the lead in one place. Opened from the Edit buttons on the profile. */
export function EditDetailsDialog({ lead, onClose, onSave }: { lead: Lead; onClose: () => void; onSave: (edit: LeadEdit) => Promise<boolean> }) {
  const { leads } = useLeads();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Record<FieldKey, string>>(() => {
    const d = {} as Record<FieldKey, string>;
    for (const s of SECTIONS) for (const f of s.fields) d[f.key] = valueOf(lead, f);
    return d;
  });
  const [setterStatus, setSetterStatus] = useState<SetterStatus>(lead.setterStatus);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  // Suggestions come from what's already in the table.
  const lists = useMemo(() => {
    const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => Boolean(x?.trim())))].sort();
    return {
      staff: uniq(leads.flatMap((l) => [l.setter, l.closer])),
      carriers: uniq(leads.map((l) => l.carrier)),
      sources: uniq(leads.map((l) => l.leadSource)),
    };
  }, [leads]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    const edit: LeadEdit = {};
    for (const s of SECTIONS)
      for (const f of s.fields) {
        if (draft[f.key] === valueOf(lead, f)) continue;
        if (f.key === "inspectionAt") edit.inspectionAt = fromLocalInput(draft.inspectionAt);
        else (edit as Record<string, string>)[f.key] = draft[f.key];
      }
    if (setterStatus !== lead.setterStatus) edit.setterStatus = setterStatus;
    if (Object.keys(edit).length === 0) return onClose();
    setSaving(true);
    const ok = await onSave(edit);
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="edit-title"
      onClose={onClose}
      className="m-auto max-h-[90dvh] w-[min(720px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-line p-0 shadow-[0_20px_50px_rgba(15,26,28,.25)] backdrop:bg-ink/40"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-6">
        <h3 id="edit-title" className="text-lg font-bold">
          Edit {lead.name}
        </h3>
        {SECTIONS.map((s) => (
          <fieldset key={s.title} className="flex flex-col gap-2 border-t border-[#EEF2F2] pt-3 first-of-type:border-t-0 first-of-type:pt-0">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-[.05em] text-muted">{s.title}</legend>
            <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-3">
              {s.title === "Team" && (
                <label className="flex flex-col gap-1 text-xs text-muted sm:col-span-3">
                  Setter status
                  <select value={setterStatus} onChange={(e) => setSetterStatus(e.target.value as SetterStatus)} className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink focus-visible:ring-2 focus-visible:ring-brand">
                    {SETTER_STATUSES.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              {s.fields.map((f) => (
                <label key={f.key} className={`flex min-w-0 flex-col gap-1 text-xs text-muted ${f.wide ? "sm:col-span-3" : ""}`}>
                  {f.label}
                  <input
                    type={f.type ?? "text"}
                    value={draft[f.key]}
                    list={f.list ? `dl-${f.list}` : undefined}
                    required={f.key === "name"}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                    className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink focus-visible:ring-2 focus-visible:ring-brand"
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="flex justify-end gap-2 border-t border-[#EEF2F2] pt-3">
          <button type="button" onClick={() => dialogRef.current?.close()} className="h-11 rounded-lg px-4 text-[13px] font-semibold hover:bg-canvas">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="h-11 rounded-lg bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
      {(["staff", "carriers", "sources"] as const).map((k) => (
        <datalist key={k} id={`dl-${k}`}>
          {lists[k].map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      ))}
    </dialog>
  );
}
