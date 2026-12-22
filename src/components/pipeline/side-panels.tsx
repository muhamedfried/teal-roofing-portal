"use client";

import Link from "next/link";
import { useState } from "react";
import { ALERTS } from "@/config/alerts";
import { alertsFor, daysInStatus, type LeadAlert } from "@/domain/rules/alerts";
import { useLeads } from "@/components/leads/leads-provider";

const SHOW = 5;

export function NeedsAttention() {
  const { leads, now, loading } = useLeads();
  const [all, setAll] = useState(false);
  const alerts = loading ? [] : alertsFor(leads, now);
  const shown = all ? alerts : alerts.slice(0, SHOW);

  const describe = (a: LeadAlert) => {
    const l = a.lead;
    const days = daysInStatus(l, now);
    return a.kind === "claim_follow_up"
      ? {
          title: `Claim # follow-up · ${l.name}`,
          body: `Contingency signed ${days} days ago and no claim number yet. ${l.closer ?? "The closer"} follows up every ${ALERTS.claimFollowUpEveryDays} days.`,
        }
      : {
          title: `${days} days in ${l.closerStatus} · ${l.name}`,
          body: `Nothing has moved in ${ALERTS.stuckAfterDays} days or more.${l.nextStep ? ` Next step: ${l.nextStep}.` : ""}`,
        };
  };

  return (
    <section id="needs-attention" aria-labelledby="na-title" className="flex scroll-mt-6 flex-col rounded-xl border border-line bg-surface px-5 py-4">
      <div className="flex items-baseline justify-between pb-1">
        <h2 id="na-title" className="text-[15px] font-semibold">Needs attention</h2>
        <span className="text-xs text-muted">{loading ? "Checking…" : alerts.length === 1 ? "1 alert" : `${alerts.length} alerts`}</span>
      </div>
      {!loading && alerts.length === 0 && <p className="py-6 text-center text-[13px] text-muted">Nothing overdue. Nice work.</p>}
      <ul>
        {shown.map((a) => {
          const d = describe(a);
          return (
            <li key={`${a.kind}-${a.lead.id}`} className="flex items-center gap-3 border-t border-[#EEF2F2] py-2.5 first:border-t-0">
              <span className={`h-2 w-2 flex-none rounded-full ${a.severity === "high" ? "bg-danger" : "bg-[#D97706]"}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold">{d.title}</p>
                <p className="text-xs text-muted">{d.body}</p>
              </div>
              <Link href={`/ops/leads/${a.lead.number}`} className="flex h-9 flex-none items-center rounded-lg border border-line-strong px-3 text-[13px] font-semibold text-ink hover:bg-canvas">
                Open
              </Link>
            </li>
          );
        })}
      </ul>
      {alerts.length > SHOW && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 self-start rounded px-1 py-1 text-[13px] font-semibold text-brand-ink hover:underline">
          {all ? "Show fewer" : `Show all ${alerts.length}`}
        </button>
      )}
    </section>
  );
}
