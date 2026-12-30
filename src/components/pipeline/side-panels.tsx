"use client";

import Link from "next/link";
import { useState } from "react";
import { ALERTS } from "@/config/alerts";
import { alertsFor, daysInStatus, daysSinceUpdate, type LeadAlert } from "@/domain/rules/alerts";
import { useLeads } from "@/components/leads/leads-provider";
import { dueLabel, taskState } from "@/data/tasks";
import { useNow } from "@/components/tasks/task-item";
import { usePipelineTasks } from "@/components/tasks/pipeline-tasks";

const SHOW = 5;

type Item = { key: string; high: boolean; title: string; body: string; href: string };

export function NeedsAttention() {
  const { leads, now, loading } = useLeads();
  const [all, setAll] = useState(false);
  // Overdue tasks come first (owners and ops only; others get no tasks back).
  const tasks = usePipelineTasks();
  const tick = useNow();
  const taskItems: Item[] = (tasks.list ?? [])
    .filter((t) => t.lead && taskState(t, tick) === "overdue")
    .map((t) => ({
      key: `task-${t.id}`,
      high: true,
      title: `Task overdue · ${t.lead!.name}`,
      body: `${t.title} — was due ${dueLabel(t.dueAt, tick).replace(/^(Today|Yesterday)/, (w) => w.toLowerCase())}.`,
      href: `/ops/leads/${t.lead!.number}`,
    }));
  const alerts = loading ? [] : alertsFor(leads, now);

  const describe = (a: LeadAlert) => {
    const l = a.lead;
    const days = daysInStatus(l, now);
    const idle = daysSinceUpdate(l, now);
    const quiet = idle === days ? "" : ` Last update ${idle} days ago.`;
    return a.kind === "claim_follow_up"
      ? {
          title: `Claim # follow-up · ${l.name}`,
          body: `Contingency signed ${days} days ago and no claim number yet.${quiet} ${l.closer ?? "The closer"} follows up every ${ALERTS.claimFollowUpEveryDays} days.`,
        }
      : {
          title: `No update in ${idle} days · ${l.name}`,
          body: `In ${l.closerStatus} for ${days} days. Change the status or post in the activity to clear this.${l.nextStep ? ` Next step: ${l.nextStep}.` : ""}`,
        };
  };

  const items: Item[] = [
    ...taskItems,
    ...alerts.map((a) => ({ key: `${a.kind}-${a.lead.id}`, high: a.severity === "high", ...describe(a), href: `/ops/leads/${a.lead.number}` })),
  ];
  const shown = all ? items : items.slice(0, SHOW);
  const checking = loading && items.length === 0;

  return (
    <section id="needs-attention" aria-labelledby="na-title" className="flex scroll-mt-6 flex-col rounded-xl border border-line bg-surface px-5 py-4">
      <div className="flex items-baseline justify-between pb-1">
        <h2 id="na-title" className="text-[15px] font-semibold">Needs attention</h2>
        <span className="text-xs text-muted">{checking ? "Checking…" : items.length === 1 ? "1 alert" : `${items.length} alerts`}</span>
      </div>
      {!checking && items.length === 0 && <p className="py-6 text-center text-[13px] text-muted">Nothing overdue. Nice work.</p>}
      <ul>
        {shown.map((d) => {
          return (
            <li key={d.key} className="flex items-center gap-3 border-t border-[#EEF2F2] py-2.5 first:border-t-0">
              <span className={`h-2 w-2 flex-none rounded-full ${d.high ? "bg-danger" : "bg-[#D97706]"}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold">{d.title}</p>
                <p className="text-xs text-muted">{d.body}</p>
              </div>
              <Link href={d.href} className="flex h-9 flex-none items-center rounded-lg border border-line-strong px-3 text-[13px] font-semibold text-ink hover:bg-canvas">
                Open
              </Link>
            </li>
          );
        })}
      </ul>
      {items.length > SHOW && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 self-start rounded px-1 py-1 text-[13px] font-semibold text-brand-ink hover:underline">
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}
