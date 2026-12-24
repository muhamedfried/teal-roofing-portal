"use client";

import { useSearchParams } from "next/navigation";
import { useId, useMemo, useState } from "react";
import type { Lead } from "@/domain/types";
import { fullDate, relative } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";
import { initials } from "@/components/pipeline/lead-card";
import { ActivityFeed } from "./activity-feed";
import { Card } from "./card";

type Kind = "closer" | "setter";
type Tab = "activity" | Kind;

/** Notes & activity, as in the design: the job's activity and messages, then the closer's and the setter's notes. */
export function NotesActivity({
  lead,
  onChange,
  canAdd = () => true,
  readOnlyActivity = false,
}: {
  lead: Lead;
  onChange: (l: Lead) => void;
  /** Which notes this viewer may add to (setters: only setter notes). */
  canAdd?: (kind: Kind) => boolean;
  /** Activity without the message box (setters). */
  readOnlyActivity?: boolean;
}) {
  // Opening a job from the bell (?activity=…) always lands on the Activity tab.
  const highlight = useSearchParams().get("activity");
  const [picked, setPicked] = useState<{ tab: Tab; for: string | null }>({ tab: "activity", for: highlight });
  const tab: Tab = picked.for === highlight ? picked.tab : "activity";

  return (
    <Card title="Notes & activity">
      <div role="tablist" aria-label="Notes and activity" className="flex rounded-lg bg-[#E9EEEE] p-[3px]">
        {(["activity", "closer", "setter"] as const).map((k) => {
          const on = k === tab;
          const count = k === "setter" ? lead.setterNotes.length : k === "closer" ? lead.closerNotes.length : null;
          return (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPicked({ tab: k, for: highlight })}
              className={`h-9 flex-1 whitespace-nowrap rounded-md px-2 text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand ${on ? "bg-surface font-semibold shadow-[0_1px_2px_rgba(0,0,0,.06)]" : "text-[#3E4C4F] hover:text-ink"}`}
            >
              {k === "activity" ? "Activity" : k === "closer" ? "Closer notes" : "Setter notes"}
              {count !== null && <span className="tabular-nums opacity-70"> {count}</span>}
            </button>
          );
        })}
      </div>
      {tab === "activity" ? (
        <ActivityFeed lead={lead} highlight={highlight} readOnly={readOnlyActivity} />
      ) : (
        <NotesList key={tab} lead={lead} kind={tab} onChange={onChange} writable={canAdd(tab)} />
      )}
    </Card>
  );
}

/** One person's notes: a box to add one, then the list. */
function NotesList({ lead, kind, onChange, writable }: { lead: Lead; kind: Kind; onChange: (l: Lead) => void; writable: boolean }) {
  const { api, notify, now, leads } = useLeads();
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
    <>
      {writable && (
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
      )}

      {notes.length === 0 ? (
        <p className={`py-4 text-center text-[13px] text-muted ${writable ? "border-t border-[#EEF2F2]" : ""}`}>No {kind} notes yet.</p>
      ) : (
        <ol className="flex flex-col">
          {notes.map((n) => (
            <li key={n.id} className={`flex gap-2.5 py-2.5 ${writable ? "border-t" : "border-t first:border-t-0"} border-[#EEF2F2]`}>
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
    </>
  );
}
