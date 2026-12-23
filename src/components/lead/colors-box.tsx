"use client";

import { useState } from "react";
import type { CloserStatus } from "@/config/statuses";
import type { Lead, LeadEdit } from "@/domain/types";

/** Where the color boxes show: picked at Deposit Collected, still handy while materials are ordered and the install is set. */
export const COLOR_STEPS: readonly CloserStatus[] = ["Deposit Collected", "Materials Ordered", "Install Scheduled"];

const FIELDS = [
  { key: "shingleColor", label: "Shingle color", placeholder: "e.g. Charcoal" },
  { key: "dripEdgeColor", label: "Drip edge color", placeholder: "e.g. White" },
  { key: "ventColor", label: "Vent color", placeholder: "e.g. Black" },
] as const;

type Key = (typeof FIELDS)[number]["key"];
export const colorsKey = (lead: Lead) => [lead.id, lead.shingleColor, lead.dripEdgeColor, lead.ventColor].join("|");
const fromLead = (lead: Lead): Record<Key, string> => ({
  shingleColor: lead.shingleColor ?? "",
  dripEdgeColor: lead.dripEdgeColor ?? "",
  ventColor: lead.ventColor ?? "",
});

/**
 * Shingle, drip edge and vent colors. None is required; type what the homeowner picked.
 * Render it with key={colorsKey(lead)} so it starts over when the saved colors change.
 */
export function ColorsBox({ lead, onSave }: { lead: Lead; onSave: (edit: LeadEdit) => Promise<boolean> }) {
  const [draft, setDraft] = useState(() => fromLead(lead));
  const [saving, setSaving] = useState(false);
  const saved = fromLead(lead);
  const changed = FIELDS.filter((f) => draft[f.key].trim() !== saved[f.key].trim());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (changed.length === 0) return;
    setSaving(true);
    const edit: LeadEdit = {};
    for (const f of changed) edit[f.key] = draft[f.key];
    await onSave(edit);
    setSaving(false);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-lg border border-line bg-[#FAFCFC] px-4 py-3.5" aria-labelledby="colors-title">
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 id="colors-title" className="text-[13px] font-semibold">
          Colors
        </h3>
        <p className="text-xs text-muted">Optional. Type the colors the homeowner picked.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-xs font-semibold text-[#3E4C4F]">
            {f.label}
            <input
              value={draft[f.key]}
              maxLength={100}
              placeholder={f.placeholder}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
              className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-[14px] font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
        ))}
      </div>
      {changed.length > 0 && (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDraft(saved)} className="h-9 rounded-lg px-3.5 text-[13px] font-semibold hover:bg-canvas">
            Undo
          </button>
          <button type="submit" disabled={saving} className="h-9 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
            {saving ? "Saving…" : "Save colors"}
          </button>
        </div>
      )}
    </form>
  );
}
