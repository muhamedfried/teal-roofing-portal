"use client";

import { useCallback, useEffect, useState } from "react";
import { KPI, MEDALS } from "@/config/kpi";
import { loadKpiBoard, rank, saveKpiPrizes, shiftWeek, timeLeft, weekLabel, type KpiBoardData, type Ranked } from "@/data/kpi";
import { createClient } from "@/lib/supabase/client";
import { initials } from "@/components/pipeline/lead-card";

const LINK_NAME_KEY = "teal:link-setter";

/**
 * The setters' weekly leaderboard: points for every lead added, top 3 win the prizes the owner sets.
 * Names and points only. `link`: opened from the public setter link (no sign-in).
 * `me`: the signed-in setter's name; on the link, the name this device picked on the form.
 */
export function KpiBoard({ link, me: signedInName }: { link?: string; me?: string }) {
  const [board, setBoard] = useState<KpiBoardData | null>(null);
  const [week, setWeek] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [me, setMe] = useState(signedInName ?? "");
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    loadKpiBoard(createClient(), { week, link }).then(
      (b) => {
        setBoard(b);
        setError(null);
        setNow(Date.now());
      },
      (e) => {
        const msg = e instanceof Error ? e.message : "";
        setError(link && /not allowed/i.test(msg) ? "This link doesn't work anymore. Ask the office for the new one." : msg || "Couldn't load the board.");
      },
    );
  }, [week, link]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => document.visibilityState === "visible" && load(), KPI.refreshMs);
    const onShow = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load]);

  // On the link, "you" is the name this device picked on the Add a lead form.
  useEffect(() => {
    if (!link) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(LINK_NAME_KEY);
    } catch {
      // Storage blocked: no "You" tag.
    }
    if (!saved) return;
    const name = saved;
    const t = setTimeout(() => setMe(name), 0);
    return () => clearTimeout(t);
  }, [link]);

  const isThisWeek = !!board && board.week === board.thisWeek;
  const ranked = board ? rank(board.rows) : [];
  const top = [0, 1, 2].map((i) => ranked[i] ?? null);
  const rest = ranked.slice(3);
  const leader = ranked[0]?.points ?? 0;
  const isMe = (name: string) => !!me && name.toLowerCase() === me.toLowerCase();
  const myRow = ranked.find((r) => isMe(r.setter));
  const ahead = myRow && myRow.place > 1 ? ranked[myRow.place - 2] : null;
  // Leads needed to pass the person just above (a tie goes to whoever got there first, so one more than the gap).
  const toPass = myRow && ahead ? ahead.leads - myRow.leads + 1 : 0;

  return (
    <div className="mx-auto flex w-full max-w-[980px] flex-col gap-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1">
          <h1 className="text-[26px] font-bold tracking-tight">Leaderboard</h1>
          <p className="text-[14px] text-muted">
            {KPI.pointsPerLead} points for every lead you add. Top 3 each week win. Ties go to whoever got there first.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-[0_1px_2px_rgba(15,26,28,.04)]">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => board && setWeek(shiftWeek(board.week, -1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Chevron left />
          </button>
          <div className="min-w-[150px] px-2 text-center" aria-live="polite">
            <div className="text-[13px] font-semibold">{board ? `Week of ${weekLabel(board.week)}` : "This week"}</div>
            <div className={`text-[11px] ${isThisWeek ? "font-semibold text-brand-ink" : "text-muted"}`}>{board ? (isThisWeek ? timeLeft(board.endsAt, now) : "Final") : "…"}</div>
          </div>
          <button
            type="button"
            aria-label="Next week"
            disabled={!board || isThisWeek}
            onClick={() => board && setWeek(shiftWeek(board.week, 1) === board.thisWeek ? undefined : shiftWeek(board.week, 1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent"
          >
            <Chevron />
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-4 py-2.5 text-[13px] text-danger-ink">
          {error}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      {myRow && isThisWeek && (
        <p className="motion-safe:animate-step-in self-start rounded-full bg-[#E3F1F1] px-3.5 py-1.5 text-[13px] font-semibold text-brand-ink">
          You&apos;re #{myRow.place} with {myRow.points} points
          {ahead ? ` · ${toPass} more lead${toPass === 1 ? "" : "s"} to pass ${ahead.setter.split(" ")[0]}` : " · in the lead"}
        </p>
      )}

      {/* Podium: 2nd, 1st, 3rd on wide screens; 1st, 2nd, 3rd stacked on phones. */}
      <section aria-label="Top 3" className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
        {[1, 0, 2].map((i) => (
          <Podium key={i} index={i} row={board ? top[i] : undefined} prize={board?.prizes[i] ?? ""} me={top[i] ? isMe(top[i]!.setter) : false} final={!!board && !isThisWeek} />
        ))}
      </section>

      {board?.canEdit && (
        <PrizeEditor
          open={editing}
          prizes={board.prizes}
          onOpen={() => setEditing(true)}
          onDone={(saved) => {
            setEditing(false);
            if (saved) load();
          }}
        />
      )}

      <section aria-label="Everyone else" className="rounded-2xl border border-line bg-surface p-2 shadow-[0_1px_2px_rgba(15,26,28,.04)]">
        {!board ? (
          <div className="flex flex-col gap-2 p-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-canvas motion-safe:animate-pulse" />
            ))}
          </div>
        ) : ranked.length === 0 ? (
          <p className="px-4 py-8 text-center text-[14px] text-muted">{isThisWeek ? "No leads yet this week. The first one takes the lead." : "No leads that week."}</p>
        ) : rest.length === 0 ? (
          <p className="px-4 py-5 text-center text-[13px] text-muted">Nobody else has scored {isThisWeek ? "yet this week" : "that week"}.</p>
        ) : (
          <ol className="flex flex-col">
            {rest.map((r, i) => (
              <Row key={r.setter} row={r} leader={leader} me={isMe(r.setter)} delay={i * 30} />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function Podium({ index, row, prize, me, final }: { index: number; row: Ranked | null | undefined; prize: string; me: boolean; final: boolean }) {
  const medal = MEDALS[index];
  const tall = index === 0;
  return (
    <article
      aria-label={`${medal.label} place${row ? `: ${row.setter}, ${row.points} points` : ""}`}
      className={`motion-safe:animate-step-in relative flex flex-col items-center gap-2 overflow-hidden rounded-2xl border bg-surface px-4 pb-5 text-center shadow-[0_1px_2px_rgba(15,26,28,.04)] ${
        tall ? "pt-7 sm:min-h-[272px]" : "pt-5 sm:min-h-[236px]"
      } ${index === 0 ? "max-sm:order-first" : ""} ${me ? "border-brand ring-2 ring-brand/20" : "border-line"}`}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5" style={{ background: medal.color }} />
      <span className="absolute left-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: medal.soft, color: medal.color }}>
        {medal.label}
      </span>
      {row === undefined ? (
        <>
          <span className="mt-2 h-16 w-16 rounded-full bg-canvas motion-safe:animate-pulse" />
          <span className="h-4 w-28 rounded bg-canvas motion-safe:animate-pulse" />
          <span className="h-7 w-16 rounded bg-canvas motion-safe:animate-pulse" />
        </>
      ) : row === null ? (
        <>
          <span className="mt-2 flex h-16 w-16 items-center justify-center rounded-full border-2 border-dashed text-[20px] font-bold" style={{ borderColor: medal.color, color: medal.color }} aria-hidden="true">
            ?
          </span>
          <span className="text-[15px] font-semibold text-muted">{final ? "Nobody" : "Up for grabs"}</span>
          <span className="text-[12px] text-muted">{final ? "No one placed here" : "Add a lead to take this spot"}</span>
        </>
      ) : (
        <>
          <span className="relative mt-2">
            <span className={`flex items-center justify-center rounded-full font-bold ${tall ? "h-[72px] w-[72px] text-[22px]" : "h-16 w-16 text-[19px]"}`} style={{ background: medal.soft, color: medal.color, boxShadow: `0 0 0 3px ${medal.color}` }}>
              {initials(row.setter)}
            </span>
            {index === 0 && (
              <span className="absolute -top-4 left-1/2 -translate-x-1/2" style={{ color: medal.color }} aria-hidden="true">
                <Crown />
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-[16px] font-bold">
            {row.setter}
            {me && <YouTag />}
          </span>
          <span className="flex items-baseline gap-1">
            <span className={`font-bold tabular-nums tracking-tight ${tall ? "text-[34px]" : "text-[28px]"}`}>{row.points}</span>
            <span className="text-[13px] text-muted">pts</span>
          </span>
          <span className="-mt-1 text-[12px] text-muted">
            {row.leads} lead{row.leads === 1 ? "" : "s"}
          </span>
        </>
      )}
      <span className="mt-auto flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold" style={{ background: medal.soft, color: medal.color }}>
        <Gift />
        <span className="truncate">{prize || "Prize coming soon"}</span>
      </span>
    </article>
  );
}

function Row({ row, leader, me, delay }: { row: Ranked; leader: number; me: boolean; delay: number }) {
  const pct = leader ? Math.max(4, Math.round((row.points / leader) * 100)) : 0;
  return (
    <li style={{ animationDelay: `${delay}ms` }} className={`motion-safe:animate-step-in flex items-center gap-3 rounded-xl px-3 py-2.5 ${me ? "bg-[#E3F1F1]" : "hover:bg-canvas"}`}>
      <span className="w-6 flex-none text-center text-[13px] font-bold tabular-nums text-muted">{row.place}</span>
      <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#EEF2F2] text-[12px] font-bold text-[#3E4C4F]">
        {initials(row.setter)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
          {row.setter}
          {me && <YouTag />}
        </span>
        <span aria-hidden="true" className="h-1.5 w-full max-w-[420px] overflow-hidden rounded-full bg-[#EEF2F2]">
          <span className="block h-full rounded-full bg-brand-art" style={{ width: `${pct}%` }} />
        </span>
      </span>
      <span className="flex flex-none flex-col items-end">
        <span className="text-[15px] font-bold tabular-nums">{row.points} pts</span>
        <span className="text-[11px] text-muted">
          {row.leads} lead{row.leads === 1 ? "" : "s"}
        </span>
      </span>
    </li>
  );
}

function PrizeEditor({ open, prizes, onOpen, onDone }: { open: boolean; prizes: string[]; onOpen: () => void; onDone: (saved: boolean) => void }) {
  const [draft, setDraft] = useState(prizes);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setDraft(prizes);
          setErr(null);
          onOpen();
        }}
        className="-mt-2 flex items-center gap-1.5 self-center rounded-lg px-3 py-2 text-[13px] font-semibold text-brand-ink hover:bg-surface focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Gift /> Edit prizes
      </button>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setErr(null);
        try {
          await saveKpiPrizes(createClient(), draft);
          onDone(true);
        } catch (x) {
          setErr(x instanceof Error ? x.message : "Couldn't save the prizes.");
        } finally {
          setSaving(false);
        }
      }}
      className="motion-safe:animate-step-in flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[15px] font-bold">Weekly prizes</h2>
        <p className="text-[12px] text-muted">They carry over every week until you change them. Only owners see this.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {MEDALS.map((m, i) => (
          <label key={m.label} className="flex flex-col gap-1.5 text-[13px] font-semibold text-[#3E4C4F]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} aria-hidden="true" />
              {m.label} place
            </span>
            <input
              value={draft[i] ?? ""}
              maxLength={80}
              placeholder={["$100 gift card", "$50 gift card", "Lunch on us"][i]}
              onChange={(e) => setDraft((d) => d.map((v, j) => (j === i ? e.target.value : v)))}
              className="h-11 rounded-lg border border-line-strong bg-surface px-3 text-[14px] font-normal text-ink placeholder:text-[#A3AFB1] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15"
            />
          </label>
        ))}
      </div>
      {err && (
        <p role="alert" className="text-[12px] text-danger-ink">
          {err}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => onDone(false)} className="h-10 rounded-lg px-4 text-[13px] font-semibold text-muted hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand">
          Cancel
        </button>
        <button type="submit" disabled={saving} className="h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
          {saving ? "Saving…" : "Save prizes"}
        </button>
      </div>
    </form>
  );
}

function YouTag() {
  return <span className="rounded-full bg-brand px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-white">You</span>;
}

function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={left ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

function Gift() {
  return (
    <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </svg>
  );
}

function Crown() {
  return (
    <svg width="26" height="20" viewBox="0 0 26 20" fill="currentColor">
      <path d="M2 6l5.5 4.5L13 2l5.5 8.5L24 6l-2.5 12h-17z" />
    </svg>
  );
}
