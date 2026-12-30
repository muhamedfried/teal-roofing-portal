"use client";

import type { ReactNode } from "react";
import { ALERTS } from "@/config/alerts";
import { isClosed, STAGES, stageIndexOf } from "@/config/statuses";
import { daysInStatus, daysSince, daysSinceUpdate, isStuck, needsClaimFollowUp } from "@/domain/rules/alerts";
import type { Lead } from "@/domain/types";
import { useLeads } from "@/components/leads/leads-provider";
import { Card } from "./card";

export { Card };

/** A card section that isn't built yet: shows what will go here. */
export function Placeholder({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-dashed border-line-strong bg-[#F8FAFA] px-4 py-3.5">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B6B6E" strokeWidth="2" strokeLinecap="round" className="mt-0.5 flex-none">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <div>
        <p className="text-[13px] font-semibold">{title}</p>
        <p className="text-xs text-muted">{children}</p>
      </div>
    </div>
  );
}

/* ---------- Claim status chain ---------- */

export function ClaimChain({ lead }: { lead: Lead }) {
  const { now } = useLeads();
  const current = stageIndexOf(lead.closerStatus);
  const dayN = Math.max(1, daysSince(lead.createdAt, now) + 1);
  const lost = lead.closerStatus === "Denied" || lead.closerStatus === "Cancelled";
  const held = lead.closerStatus === "On Hold";

  return (
    <Card
      title="Claim status"
      aside={
        <span className={`text-xs ${lost ? "font-semibold text-danger-ink" : held ? "font-semibold text-[#B45309]" : "text-muted"}`}>
          {lost ? lead.closerStatus : held ? `On hold · day ${dayN} on this job` : isClosed(lead.closerStatus) ? `${lead.closerStatus} · job finished` : `Day ${dayN} on this job`}
        </span>
      }
    >
      <div className="relative -mx-1 overflow-x-auto px-1 pb-1">
        <ol className="grid min-w-[880px] grid-cols-8">
          {STAGES.map((s, i) => {
            const state = i < current ? "done" : i === current && lead.closerStatus ? "current" : "next";
            // The current step shows the exact Monday status (e.g. "Adjuster Met Waiting" under Claim Filed).
            const sub = state === "done" ? "Done" : state === "current" ? (lead.closerStatus === s.name ? "In progress" : lead.closerStatus) : "";
            return (
              <li key={s.name} title={state === "done" ? "Completed" : state === "current" ? `In progress · ${lead.closerStatus}` : "Not started"} className="flex flex-col gap-1.5" aria-current={state === "current" ? "step" : undefined}>
                <div className="flex items-center">
                  <span
                    className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-xs font-bold ${
                      state === "done" ? "bg-brand text-white" : state === "current" ? "bg-surface text-brand-ink shadow-[0_0_0_2px_#0B7F80,0_0_0_6px_#D3EEEE]" : "bg-[#EEF2F2] text-muted"
                    }`}
                  >
                    {state === "done" ? (
                      <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </span>
                  {i < 7 && <span className={`mx-1.5 h-[3px] flex-1 rounded-full ${i < current ? "bg-brand-art" : "bg-[#E6EBEB]"}`} aria-hidden="true" />}
                </div>
                <span className={`pr-2 text-xs ${state === "current" ? "font-bold" : state === "done" ? "font-semibold" : "text-muted"}`}>{s.name}</span>
                <span className={`text-[11px] ${state === "current" && lost ? "font-semibold text-danger-ink" : "text-muted"}`}>
                  <span className="sr-only">{state === "done" ? "Done" : state === "current" ? "Current" : "Upcoming"}. </span>
                  {sub}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}

/* ---------- Insurance claim ---------- */

export function InsuranceCard({ lead, onEdit }: { lead: Lead; onEdit: () => void }) {
  const notYet = (text = "Not tracked yet") => <span className="font-normal text-muted">{text}</span>;
  const rows: [string, ReactNode][] = [
    ["Carrier", lead.carrier ?? notYet("Not on file")],
    ["Claim #", lead.claimNumber ?? <span className="text-[#8A5200]">Not filed yet</span>],
    ["Date of loss", notYet()],
    ["Peril", notYet()],
    ["Adjuster", notYet("Not assigned yet")],
    ["Adjuster meeting", notYet("Not scheduled")],
    ["Mortgage co.", notYet("None on file")],
  ];
  return (
    <Card
      title="Insurance claim"
      aside={
        <button type="button" onClick={onEdit} className="rounded px-1.5 py-1 text-xs font-semibold text-brand-ink hover:bg-[#F0F8F8]">
          Edit
        </button>
      }
    >
      <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-3 gap-y-2 text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/* ---------- Financials (owners only) ---------- */

export function FinancialsCard() {
  const { viewer } = useLeads();
  if (viewer.role !== "owner") {
    return (
      <section aria-label="Financials" className="flex items-center gap-3 rounded-xl border border-dashed border-line-strong bg-[#F8FAFA] px-5 py-4">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B6B6E" strokeWidth="2" strokeLinecap="round">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        <div>
          <p className="text-[13px] font-semibold">Financials</p>
          <p className="text-xs text-muted">RCV, payments and depreciation are visible to owners only.</p>
        </div>
      </section>
    );
  }
  return (
    <Card title="Financials" aside={<span className="text-xs text-muted">Owners only</span>}>
      <Placeholder title="Coming soon">RCV, ACV, recoverable depreciation, deductible, 50% of RCV and payments will show here.</Placeholder>
    </Card>
  );
}

/* ---------- Carrier scope vs our Xactimate ---------- */

export function EstimateCard() {
  return (
    <Card title="Carrier scope vs. our Xactimate">
      <Placeholder title="Coming soon">Each line item from the carrier scope next to our Xactimate, with what&apos;s in supplement, approved or disputed.</Placeholder>
    </Card>
  );
}

/* ---------- Alerts & follow-ups ---------- */

export function AlertsCard({ lead }: { lead: Lead }) {
  const { now } = useLeads();
  const claimDue = needsClaimFollowUp(lead, now);
  const stuck = isStuck(lead, now);
  const days = daysInStatus(lead, now);
  const idle = daysSinceUpdate(lead, now);
  const status = lead.closerStatus ?? lead.setterStatus;

  return (
    <Card title="Alerts & follow-ups">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13px]">
        <dt className="text-muted">Last customer reply</dt>
        <dd className="text-right font-medium text-muted">Not tracked yet</dd>
        <dt className="text-muted">No-reply alert</dt>
        <dd className="text-right font-medium text-muted">Starts once texts are connected</dd>
        <dt className="text-muted">Claim # follow-up</dt>
        <dd className={`text-right font-medium ${claimDue ? "text-[#B42318]" : lead.claimNumber ? "text-success" : ""}`}>
          {lead.claimNumber ? "Done · claim filed" : claimDue ? "Overdue · closer to follow up" : `Every ${ALERTS.claimFollowUpEveryDays} days until filed`}
        </dd>
      </dl>
      <p className={`rounded-lg px-3 py-2.5 text-xs ${claimDue || stuck ? "bg-[#FFF4E0] text-[#6E4100]" : "bg-success-soft text-success"}`}>
        {stuck
          ? `No update in ${idle} days. At ${ALERTS.stuckAfterDays} days or more it shows in Needs attention. Change the status or post in the activity to reset it.`
          : claimDue
            ? "Contingency signed and no claim number yet. Post a follow-up in the activity to reset it."
            : idle === 0
              ? days === 0
                ? `Moved to ${status} today.`
                : `Updated today. ${days} day${days === 1 ? "" : "s"} in ${status}. Nothing is overdue.`
              : `Last update ${idle} day${idle === 1 ? "" : "s"} ago. Nothing is overdue.`}
      </p>
      <p className="text-xs text-muted">Alert timings are adjustable by an admin.</p>
    </Card>
  );
}
