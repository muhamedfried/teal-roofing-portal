"use client";

import { useId, useMemo, useState } from "react";
import type { Lead } from "@/domain/types";
import { fullDate, relative } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";
import { initials } from "@/components/pipeline/lead-card";
import { Card } from "./card";

type Kind = "closer" | "setter";

/** Notes & activity, as in the design, with the setter's and the closer's notes as two tabs. */
export function NotesActivity({ lead, onChange }: { lead: Lead; onChange: (l: Lead) => void }) {
  const { api, notify, now, leads } = useLeads();
  const [kind, setKind] = useState<Kind>(lead.closerStatus ? "closer" : "setter");
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const fieldId = useId();
  const notes = kind === "setter" ? lead.setterNotes : lead.closerNotes;

  // @mentions suggest the setters and closers already in the table.
  const team = useMemo(() => [...new Set(leads.flatMap((l) => [l.setter, l.closer]).filter((n): n is string => Boolean(n)))].sort(), [leads]);
  const mention = /(^|\s)@(\w*)$/.exec(text);
  const suggestions = mention ? team.filter((n) => n.toLowerCase().startsWith(mention[2].toLowerCase())).slice(0, 5) : [];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    try {
      onChange(await api.addNote(lead.id, kind, text.trim()));
      setText("");
    } catch {
      notify({ tone: "error", title: "Note didn't save", body: "Your text is still in the box. Try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Notes & activity">
      <div role="tablist" aria-label="Whose notes" className="flex rounded-lg bg-[#E9EEEE] p-[3px]">
        {(["closer", "setter"] as const).map((k) => {
          const on = k === kind;
          const count = k === "setter" ? lead.setterNotes.length : lead.closerNotes.length;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setKind(k)}
              className={`h-9 flex-1 rounded-md px-3 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand ${on ? "bg-surface font-semibold shadow-[0_1px_2px_rgba(0,0,0,.06)]" : "text-[#3E4C4F] hover:text-ink"}`}
            >
              {k === "closer" ? "Closer notes" : "Setter notes"} <span className="tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={save} className="relative flex flex-col gap-2">
        <label htmlFor={fieldId} className="sr-only">
          Add a {kind} note
        </label>
        <textarea
          id={fieldId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save(e);
          }}
          placeholder={`Add a ${kind} note · type @ to mention someone`}
          rows={3}
          className="resize-y rounded-lg border border-line-strong px-3 py-2.5 text-[13px] focus-visible:ring-2 focus-visible:ring-brand"
        />
        {suggestions.length > 0 && (
          <ul role="listbox" aria-label="Mention someone" className="absolute left-2 top-[76px] z-10 w-56 overflow-hidden rounded-lg border border-line bg-surface shadow-[0_8px_24px_rgba(15,26,28,.12)]">
            {suggestions.map((name) => (
              <li key={name} role="option" aria-selected="false">
                <button type="button" onClick={() => setText((t) => t.replace(/@(\w*)$/, `@${name.split(" ")[0]} `))} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-canvas">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E4EAEA] text-[10px] font-bold">{initials(name)}</span>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">Ctrl+Enter to save</span>
          <button type="submit" disabled={saving || !text.trim()} className="h-9 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>

      {notes.length === 0 ? (
        <p className="border-t border-[#EEF2F2] py-4 text-center text-[13px] text-muted">No {kind} notes yet.</p>
      ) : (
        <ol className="flex flex-col">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-2.5 border-t border-[#EEF2F2] py-2.5">
              <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#DDF0F0] text-[10px] font-bold text-[#065E5F]">
                {n.authorName === "Monday" ? "M" : initials(n.authorName)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-[13px]">{n.text}</p>
                <p className="mt-0.5 text-[11px] text-muted" title={fullDate(n.at)}>
                  {relative(n.at, now)} · {n.authorName === "Monday" ? "Monday import" : n.authorName} · note
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
