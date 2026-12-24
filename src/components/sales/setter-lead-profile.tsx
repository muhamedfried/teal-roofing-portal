"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MY_LEADS_COLUMNS, myLeadsColumnOf } from "@/config/statuses";
import { JOURNEY, journeyOf, type Journey } from "@/domain/rules/journey";
import type { Lead } from "@/domain/types";
import { daysSince } from "@/domain/rules/alerts";
import { fullDate } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";
import { Card } from "@/components/lead/card";
import { NotesActivity } from "@/components/lead/notes-card";

const TZ = "America/Chicago";

/**
 * One lead, as a setter sees it: the lead's status in a line, the homeowner's details, the closer,
 * and the same Notes & activity as ops. Setters can add setter notes; everything else is read-only.
 * No money or invoices here (those are for owners and ops).
 */
export function SetterLeadProfile({ number }: { number: string }) {
  const { api, replaceLead } = useLeads();
  const [lead, setLead] = useState<Lead | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");

  const [moved, setMoved] = useState(false);
  const step = useRef<string | null>(null);

  // Load, then check again every 30 seconds and when the tab comes back into view,
  // so a move by a closer or ops shows here without a refresh.
  useEffect(() => {
    let cancelled = false;
    let movedTimer: ReturnType<typeof setTimeout> | undefined;
    const load = (first: boolean) =>
      api.get(number).then(
        (l) => {
          if (cancelled) return;
          const at = l ? journeyKey(l) : null;
          if (!first && step.current !== null && at !== null && at !== step.current) {
            setMoved(true);
            clearTimeout(movedTimer);
            movedTimer = setTimeout(() => setMoved(false), 8000);
          }
          step.current = at;
          setLead(l);
          setState(l ? "ready" : "missing");
        },
        () => !cancelled && first && setState("error"),
      );
    void load(true);
    const visible = () => document.visibilityState === "visible";
    const timer = setInterval(() => visible() && void load(false), 30_000);
    const onShow = () => visible() && void load(false);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      cancelled = true;
      clearInterval(timer);
      clearTimeout(movedTimer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, [api, number]);

  const apply = (l: Lead) => {
    step.current = journeyKey(l);
    setLead(l);
    replaceLead(l);
  };

  if (state === "missing" || state === "error") {
    return (
      <Shell number={number}>
        <div role={state === "error" ? "alert" : undefined} className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <p className="font-semibold">{state === "missing" ? `No lead with number ${number}.` : "We couldn't load this lead."}</p>
          <p className="text-[13px] text-muted">{state === "missing" ? "The link may be wrong, or it isn't one of your leads." : "Check your connection and try again."}</p>
          {state === "missing" ? (
            <Link href="/sales/leads" className="rounded-lg bg-brand px-4 py-2.5 text-[13px] font-semibold text-white">
              Back to My leads
            </Link>
          ) : (
            <button type="button" onClick={() => window.location.reload()} className="h-10 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white">
              Try again
            </button>
          )}
        </div>
      </Shell>
    );
  }
  if (!lead) return <Skeleton number={number} />;

  const column = MY_LEADS_COLUMNS.find((c) => c.name === myLeadsColumnOf(lead.setterStatus))!;
  const phoneDigits = (lead.phone ?? "").replace(/\D/g, "").slice(-10);
  const address = [lead.street, lead.city, [lead.state, lead.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const inspection = lead.inspectionAt ? inspectionLabel(lead.inspectionAt) : null;

  return (
    <Shell number={number}>
      {/* Header */}
      <section aria-label="Homeowner" className="motion-safe:animate-step-in flex flex-wrap items-start gap-4 rounded-xl border border-line bg-surface px-5 py-5 sm:px-6">
        <div className="flex min-w-[240px] flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold">{lead.name}</h1>
            <span className="flex items-center gap-1.5 rounded-full bg-[#EEF2F2] px-2.5 py-1 text-xs font-semibold">
              <span className="h-2 w-2 rounded-full" style={{ background: column.color }} aria-hidden="true" />
              {column.name}
            </span>
          </div>
          <p className="text-muted">
            {address || "No address on file"} · {lead.number}
          </p>
        </div>
        {phoneDigits && (
          <div className="flex gap-2">
            <a href={`tel:+1${phoneDigits}`} className="flex h-11 items-center gap-1.5 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
              <PhoneIcon /> Call
            </a>
            <a href={`sms:+1${phoneDigits}`} className="flex h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-4 text-[13px] font-semibold text-ink hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              Text
            </a>
          </div>
        )}
      </section>

      <JourneyLine lead={lead} moved={moved} />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Homeowner">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-[13px] sm:grid-cols-2">
              <Field label="Phone">
                {phoneDigits ? (
                  <a href={`tel:+1${phoneDigits}`} className="hover:text-brand-ink hover:underline">
                    {lead.phone}
                  </a>
                ) : (
                  <Missing />
                )}
              </Field>
              <Field label="Email">
                {lead.email ? (
                  <a href={`mailto:${lead.email}`} title={lead.email} className="block truncate hover:text-brand-ink hover:underline">
                    {lead.email}
                  </a>
                ) : (
                  <Missing />
                )}
              </Field>
              <Field label="Address" wide>
                {address ? (
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {address}
                    <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer" className="text-[12px] font-semibold text-brand-ink hover:underline">
                      Open in Maps ↗
                    </a>
                  </span>
                ) : (
                  <Missing />
                )}
              </Field>
            </dl>
          </Card>

          <Card title="Inspection">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-[13px] sm:grid-cols-2">
              <Field label="Inspection">{inspection ?? <Missing text="Not booked" />}</Field>
              <Field label="Closer">{lead.closer ?? <Missing text="Not assigned" />}</Field>
              <Field label="Setter">{lead.setter ?? "—"}</Field>
              <Field label="Lead source">{lead.leadSource ?? "—"}</Field>
              <Field label="Added">{fullDate(lead.createdAt)}</Field>
              {lead.photosUrl && (
                <Field label="Photos">
                  <a href={lead.photosUrl} target="_blank" rel="noreferrer" className="text-brand-ink hover:underline">
                    Open in CompanyCam ↗
                  </a>
                </Field>
              )}
            </dl>
          </Card>

          {(lead.carrier || lead.claimNumber) && (
            <Card title="Insurance">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-[13px] sm:grid-cols-2">
                <Field label="Carrier">{lead.carrier ?? "—"}</Field>
                <Field label="Claim number">{lead.claimNumber ?? "—"}</Field>
              </dl>
            </Card>
          )}
        </div>

        <NotesActivity lead={lead} onChange={apply} canAdd={(kind) => kind === "setter"} readOnlyActivity />
      </div>
    </Shell>
  );
}

/**
 * The lead's whole road in one line: inspection, signing, the claim, all the way to Paid.
 * A hiccup (reschedule, on hold) is a note under the step it's on and the line carries on;
 * a dead end (no damage, not interested, denied…) greys out the rest. Wide screens: across; phones: down.
 */
function JourneyLine({ lead, moved }: { lead: Lead; moved: boolean }) {
  const { now } = useLeads();
  const j = journeyOf(lead.setterStatus, lead.closerStatus);
  const allDone = j.current >= JOURNEY.length;
  const since = daysSince(lead.closerStatus ? (lead.closerStatusChangedAt ?? lead.setterStatusChangedAt) : lead.setterStatusChangedAt, now);
  const aside = moved ? (
    <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white motion-safe:animate-pop">Just moved</span>
  ) : (
    <span className="text-xs text-muted">{allDone ? "Job paid" : j.stopped ? "Stopped" : since === 0 ? "Moved here today" : `${since} day${since === 1 ? "" : "s"} at this step`}</span>
  );
  const noteAt = j.stopped ? j.stopped.at : j.detour ? j.current : null;

  return (
    <Card title="Progress" aside={aside}>
      {/* Wide screens: one line across. */}
      <div className="hidden md:block">
        <ol className="grid" style={{ gridTemplateColumns: `repeat(${JOURNEY.length}, minmax(0, 1fr))` }}>
          {JOURNEY.map((name, i) => {
            const st = stepState(j, i);
            return (
              <li key={name} aria-current={st === "current" || st === "paused" ? "step" : undefined} className={`relative flex flex-col items-center gap-1.5 px-0.5 text-center ${st === "off" ? "opacity-45" : ""}`}>
                {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-[15px] h-[3px] w-full ${connectorClass(j, i)}`} />}
                <Node state={st} index={i} key={`${i}-${st}`} />
                <span className={`text-[11px] leading-tight ${st === "current" || st === "paused" ? "font-bold" : st === "done" ? "font-semibold" : "text-muted"}`}>{name}</span>
                {(st === "current" || st === "paused") && j.sub && <span className="text-[10px] leading-tight text-muted">{j.sub}</span>}
                <span className="sr-only">{stateWord(st)}</span>
              </li>
            );
          })}
        </ol>
        {noteAt !== null && (
          <div className="relative mt-3 h-[44px]">
            <span aria-hidden="true" className={`absolute top-0 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t ${j.stopped ? "border-line-strong bg-[#F1F4F4]" : "border-[#F3D9B1] bg-[#FFF6E8]"}`} style={{ left: `${((noteAt + 0.5) / JOURNEY.length) * 100}%` }} />
            {/* Anchored on the side of its step, so it never sticks out of the card. */}
            <div className="absolute top-[6px]" style={calloutPlace(noteAt)}>
              <Callout j={j} />
            </div>
          </div>
        )}
      </div>

      {/* Phones: the same steps going down. */}
      <ol className="flex flex-col md:hidden">
        {JOURNEY.map((name, i) => {
          const st = stepState(j, i);
          const last = i === JOURNEY.length - 1;
          return (
            <li key={name} aria-current={st === "current" || st === "paused" ? "step" : undefined} className={`flex gap-3 ${st === "off" ? "opacity-45" : ""}`}>
              <div className="flex w-8 flex-none flex-col items-center">
                <Node state={st} index={i} key={`${i}-${st}`} />
                {!last && <span aria-hidden="true" className={`my-0.5 min-h-3 w-[3px] flex-1 rounded-full ${connectorClass(j, i + 1, true)}`} />}
              </div>
              <div className={`flex min-w-0 flex-col gap-1 pt-1.5 ${last ? "" : "pb-5"}`}>
                <span className={`text-[13px] leading-tight ${st === "current" || st === "paused" ? "font-bold" : st === "done" ? "font-semibold" : "text-muted"}`}>
                  {name}
                  <span className="sr-only"> · {stateWord(st)}</span>
                </span>
                {(st === "current" || st === "paused") && j.sub && <span className="text-[12px] text-muted">{j.sub}</span>}
                {noteAt === i && <Callout j={j} wrap />}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function calloutPlace(at: number): React.CSSProperties {
  const pct = ((at + 0.5) / JOURNEY.length) * 100;
  return at < JOURNEY.length / 2 ? { left: `max(0px, calc(${pct}% - 28px))` } : { right: `max(0px, calc(${100 - pct}% - 28px))` };
}

type StepState = "done" | "current" | "paused" | "stopped" | "next" | "off";

function stepState(j: Journey, i: number): StepState {
  if (j.stopped) return i < j.stopped.at ? "done" : i === j.stopped.at ? "stopped" : "off";
  if (i < j.current) return "done";
  if (i === j.current) return j.detour ? "paused" : "current";
  return "next";
}

function stateWord(st: StepState): string {
  return { done: "Done", current: "Current step", paused: "On pause", stopped: "Stopped here", next: "Not yet", off: "Won't happen" }[st];
}

/** The line leading into step i. After a stop it's dashed: those steps won't happen. */
function connectorClass(j: Journey, i: number, down = false): string {
  if (j.stopped) {
    if (i < j.stopped.at) return "bg-brand-art";
    if (i === j.stopped.at) return "bg-[#C9D3D4]";
    return down ? "bg-[repeating-linear-gradient(180deg,#C9D3D4_0_5px,transparent_5px_10px)]" : "bg-[repeating-linear-gradient(90deg,#C9D3D4_0_6px,transparent_6px_11px)]";
  }
  return i <= j.current ? "bg-brand-art" : "bg-[#E6EBEB]";
}

function Node({ state, index }: { state: StepState; index: number }) {
  const base = "relative z-10 flex h-8 w-8 flex-none items-center justify-center rounded-full text-xs font-bold";
  if (state === "done")
    return (
      <span className={`${base} bg-brand text-white`}>
        <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
          <path d="m5 12 5 5 9-10" />
        </svg>
      </span>
    );
  if (state === "current") return <span className={`${base} bg-surface text-brand-ink shadow-[0_0_0_2px_#0B7F80,0_0_0_6px_#D3EEEE] motion-safe:animate-pop`}>{index + 1}</span>;
  if (state === "paused")
    return (
      <span className={`${base} bg-[#FFF6E8] text-[#B45309] shadow-[0_0_0_2px_#D97706,0_0_0_6px_#FCEBD3] motion-safe:animate-pop`}>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </svg>
      </span>
    );
  if (state === "stopped")
    return (
      <span className={`${base} bg-[#5B6B6E] text-white motion-safe:animate-pop`}>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </span>
    );
  return <span className={`${base} bg-[#EEF2F2] text-muted`}>{index + 1}</span>;
}

function Callout({ j, wrap = false }: { j: Journey; wrap?: boolean }) {
  const size = wrap ? "flex-wrap" : "w-max whitespace-nowrap";
  if (j.stopped)
    return (
      <div role="status" className={`flex ${size} items-center gap-x-1.5 rounded-lg border border-line-strong bg-[#F1F4F4] px-3 py-2 text-[12px] text-ink`}>
        <span className="font-semibold">Stopped: {j.stopped.label}</span>
        <span className="text-muted">· the job ends here</span>
      </div>
    );
  return (
    <div role="status" className={`flex ${size} items-center gap-x-1.5 rounded-lg border border-[#F3D9B1] bg-[#FFF6E8] px-3 py-2 text-[12px] text-[#8A5200]`}>
      <span className="font-semibold">{j.detour}</span>
      <span>· the line picks up again from here</span>
    </div>
  );
}

/** Changes whenever the lead moves on its line (or its exact status changes). */
function journeyKey(l: Lead): string {
  return `${l.setterStatus}|${l.closerStatus ?? ""}`;
}

function inspectionLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function Field({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

function Missing({ text = "Not on file" }: { text?: string }) {
  return <span className="font-normal text-muted">{text}</span>;
}

function PhoneIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}

function Shell({ number, children }: { number: string; children: ReactNode }) {
  return (
    <main className="flex min-w-0 flex-col gap-4 px-4 pb-12 pt-5 sm:px-8 sm:pt-6">
      <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
        <ol className="flex items-center gap-1.5">
          <li>
            <Link href="/sales/leads" className="flex items-center gap-1 font-medium text-brand-ink hover:underline">
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
              My leads
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{number}</li>
        </ol>
      </nav>
      {children}
    </main>
  );
}

function Skeleton({ number }: { number: string }) {
  return (
    <Shell number={number}>
      <div aria-busy="true" aria-label="Loading lead" className="flex flex-col gap-4">
        <div className="h-[104px] rounded-xl bg-[#EBEFEF] motion-safe:animate-pulse" />
        <div className="h-[132px] rounded-xl bg-[#EBEFEF] motion-safe:animate-pulse" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="h-[260px] rounded-xl bg-[#EBEFEF] motion-safe:animate-pulse" />
          <div className="h-[260px] rounded-xl bg-[#EBEFEF] motion-safe:animate-pulse" />
        </div>
      </div>
    </Shell>
  );
}
