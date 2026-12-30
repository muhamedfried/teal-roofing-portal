"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CLOSER_STATUSES, groupOf } from "@/config/statuses";
import { daysSinceUpdate, isOverdue } from "@/domain/rules/alerts";
import { LeadTaskLines } from "@/components/tasks/pipeline-tasks";
import type { Lead } from "@/domain/types";
import { fullDate, relative } from "@/lib/format";
import { useLeads } from "@/components/leads/leads-provider";

type Col = "name" | "address" | "status" | "next" | "setter" | "closer" | "carrier" | "days" | "updated";

export function ListTable({ leads, loading }: { leads: Lead[]; loading: boolean }) {
  const { now } = useLeads();
  const [sort, setSort] = useState<{ col: Col; dir: 1 | -1 }>({ col: "status", dir: 1 });

  const rows = useMemo(() => {
    const val = (l: Lead): string | number => {
      switch (sort.col) {
        case "name": return l.name;
        case "address": return `${l.city ?? ""} ${l.street ?? ""}`;
        case "status": return (l.closerStatus ? CLOSER_STATUSES.indexOf(l.closerStatus) : 99) * 1000 - daysSinceUpdate(l, now);
        case "next": return l.nextStep ?? "";
        case "setter": return l.setter ?? "";
        case "closer": return l.closer ?? "";
        case "carrier": return l.carrier ?? "";
        case "days": return daysSinceUpdate(l, now);
        case "updated": return l.updatedAt;
      }
    };
    return [...leads].sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [leads, sort, now]);

  const cols: { key: Col; label: string; width: string; align?: "right" }[] = [
    { key: "name", label: "Homeowner", width: "16%" },
    { key: "address", label: "Address", width: "18%" },
    { key: "status", label: "Status", width: "13%" },
    { key: "next", label: "Next step", width: "14%" },
    { key: "carrier", label: "Carrier", width: "10%" },
    { key: "closer", label: "Closer", width: "10%" },
    { key: "setter", label: "Setter", width: "10%" },
    { key: "days", label: "Idle", width: "5%", align: "right" },
    { key: "updated", label: "Updated", width: "4%", align: "right" },
  ];

  const toggle = (col: Col) => setSort((s) => (s.col === col ? { col, dir: (s.dir * -1) as 1 | -1 } : { col, dir: 1 }));
  const cell = "border-b border-[#EEF2F2] px-3.5 py-2.5";

  return (
    <div className="max-h-[70vh] overflow-auto rounded-xl border border-line bg-surface">
      <table className="w-full min-w-[1000px] border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            {cols.map((c) => (
              <th
                key={c.key}
                scope="col"
                style={{ width: c.width }}
                aria-sort={sort.col === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                className={`sticky top-0 z-10 border-b border-line bg-[#F8FAFA] p-0 text-xs font-semibold text-muted ${c.align === "right" ? "text-right" : "text-left"}`}
              >
                <button
                  type="button"
                  onClick={() => toggle(c.key)}
                  className={`flex min-h-10 w-full items-center gap-1 whitespace-nowrap px-3.5 hover:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand ${c.align === "right" ? "justify-end" : ""}`}
                >
                  {c.label}
                  <span aria-hidden="true" className={sort.col === c.key ? "text-ink" : "text-transparent"}>
                    {sort.dir === 1 ? "↑" : "↓"}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: 6 }, (_, i) => (
              <tr key={i} aria-hidden="true">
                {cols.map((c) => (
                  <td key={c.key} className="border-b border-[#EEF2F2] px-3.5 py-3">
                    <div className="h-3 w-3/4 animate-pulse rounded bg-[#EEF2F2]" />
                  </td>
                ))}
              </tr>
            ))}
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={cols.length} className="px-3.5 py-10 text-center text-muted">
                No leads match these filters.
              </td>
            </tr>
          )}
          {!loading &&
            rows.map((l) => {
              const days = daysSinceUpdate(l, now);
              const overdue = isOverdue(l, now);
              return (
                <tr key={l.id} className={overdue ? "bg-[#FFF6F4] hover:bg-[#FDEDEA]" : "hover:bg-[#F8FAFA]"}>
                  <th scope="row" className={`${cell} text-left font-semibold ${overdue ? "shadow-[inset_3px_0_0_#B42318]" : ""}`}>
                    <Link href={`/ops/leads/${l.number}`} className="text-ink hover:text-brand-ink hover:underline">
                      {l.name}
                    </Link>
                    <span className="ml-1.5 text-xs font-normal tabular-nums text-muted">{l.number}</span>
                  </th>
                  <td className={`${cell} text-[#3E4C4F]`}>{[l.street, l.city].filter(Boolean).join(", ") || <span className="text-[#8A5200]">Address needed</span>}</td>
                  <td className={cell}>
                    {l.closerStatus ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <span className="h-2 w-2 rounded-full" style={{ background: groupOf(l.closerStatus).color }} aria-hidden="true" />
                        {l.closerStatus}
                      </span>
                    ) : (
                      <span className="text-muted">{l.setterStatus}</span>
                    )}
                  </td>
                  <td className={`${cell} text-[#3E4C4F]`}>{l.nextStep ?? "—"}</td>
                  <td className={`${cell} text-[#3E4C4F]`}>{l.carrier ?? "—"}</td>
                  <td className={`${cell} text-[#3E4C4F]`}>
                    <div className="flex min-w-[150px] flex-col gap-1.5">
                      <span>{l.closer ?? "—"}</span>
                      <LeadTaskLines leadId={l.id} now={now.getTime()} />
                    </div>
                  </td>
                  <td className={`${cell} text-[#3E4C4F]`}>{l.setter ?? "—"}</td>
                  <td className={`whitespace-nowrap ${cell} text-right tabular-nums ${overdue ? "font-semibold text-[#B42318]" : ""}`}>
                    {days}d{overdue && <span className="block text-[11px]">overdue</span>}
                  </td>
                  <td className={`${cell} whitespace-nowrap text-right text-muted`} title={fullDate(l.updatedAt)}>
                    {relative(l.updatedAt, now)}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}
