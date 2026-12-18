"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { groupOf, ON_HOLD, type CloserStatus } from "@/config/statuses";
import { daysInStatus } from "@/domain/rules/alerts";
import type { Lead } from "@/domain/types";
import { useLeads } from "@/components/leads/leads-provider";
import { DraggableLeadCard, LeadCard, LeadCardSkeleton, type CardDensity } from "./lead-card";

type Props = {
  /** Columns, left to right. */
  statuses: readonly CloserStatus[];
  leads: Lead[];
  sort: (a: Lead, b: Lead) => number;
  density: CardDensity;
  loading: boolean;
  hideEmpty: boolean;
};

/**
 * Keyboard moving: Left/Right jump a picked-up card to the neighbouring
 * column. Space drops, Escape cancels.
 */
const columnKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (event.code !== "ArrowRight" && event.code !== "ArrowLeft") return undefined;
  const activeRect = context.collisionRect;
  if (!activeRect) return undefined;
  event.preventDefault();
  const centerX = activeRect.left + activeRect.width / 2;
  const columns = [...context.droppableRects.values()].sort((a, b) => a.left - b.left);
  const index = columns.findIndex((r) => centerX >= r.left && centerX <= r.left + r.width);
  const target = columns[index + (event.code === "ArrowRight" ? 1 : -1)];
  if (!target) return currentCoordinates;
  return { x: currentCoordinates.x + (target.left + target.width / 2 - centerX), y: currentCoordinates.y };
};

/** One column per open closer status, like the Monday groups. Any card can go to any column. */
export function Board({ statuses, leads, sort, density, loading, hideEmpty }: Props) {
  const { now, moveLead } = useLeads();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settledId, setSettledId] = useState<string | null>(null);
  const active = activeId ? (leads.find((l) => l.id === activeId) ?? null) : null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboardCoordinates }),
  );

  const byStatus = useMemo(() => {
    const m = new Map<CloserStatus, Lead[]>(statuses.map((s) => [s, []]));
    for (const l of leads) if (l.closerStatus) m.get(l.closerStatus)?.push(l);
    for (const list of m.values()) list.sort(sort);
    return m;
  }, [leads, sort, statuses]);

  // While dragging, every column shows so the card can go anywhere.
  const columns = statuses.filter((s) => s === ON_HOLD || !hideEmpty || loading || active || (byStatus.get(s)?.length ?? 0) > 0);

  const nameOf = (id: string | number) => leads.find((l) => l.id === id)?.name ?? "Lead";
  const announcements: Announcements = {
    onDragStart: ({ active: a }) => `Picked up ${nameOf(a.id)}.`,
    onDragOver: ({ active: a, over }) => (over ? `${nameOf(a.id)} is over ${String(over.id)}.` : `${nameOf(a.id)} is not over a column.`),
    onDragEnd: ({ active: a, over }) => (over ? `${nameOf(a.id)} moved to ${String(over.id)}.` : `${nameOf(a.id)} dropped.`),
    onDragCancel: ({ active: a }) => `Moving ${nameOf(a.id)} was cancelled.`,
  };

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const lead = leads.find((l) => l.id === e.active.id);
    const to = e.over?.id as CloserStatus | undefined;
    if (!lead || !to || to === lead.closerStatus) return;
    moveLead(lead.id, to);
    setSettledId(lead.id);
    setTimeout(() => setSettledId(null), 400);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActiveId(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: "To pick up a lead, press space. Use the left and right arrow keys to move it between statuses, then press space to drop, or escape to cancel." } }}
    >
      <div className="-mx-1 overflow-x-auto px-1 pb-2" role="region" aria-label="Pipeline board" tabIndex={-1}>
        <div className="flex w-max gap-3">
          {columns.map((status) => (
            <Column key={status} status={status} leads={byStatus.get(status) ?? []} dragging={active !== null} now={now} density={density} settledId={settledId} loading={loading} />
          ))}
        </div>
      </div>
      {/* No drop animation: the card may have changed columns, so it "settles" in place instead. */}
      <DragOverlay dropAnimation={null}>{active && <LeadCard lead={active} now={now} density={density} overlay />}</DragOverlay>
    </DndContext>
  );
}

function Column({
  status,
  leads,
  dragging,
  now,
  density,
  settledId,
  loading,
}: {
  status: CloserStatus;
  leads: Lead[];
  dragging: boolean;
  now: Date;
  density: CardDensity;
  settledId: string | null;
  loading: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const group = groupOf(status);
  const oldest = leads.reduce((m, l) => Math.max(m, daysInStatus(l, now)), 0);
  const hold = status === ON_HOLD;
  const tone = isOver
    ? hold
      ? "bg-[#FDECD3] shadow-[inset_0_0_0_2px_#B45309]"
      : "bg-[#DDF0F0] shadow-[inset_0_0_0_2px_#0B7F80]"
    : hold
      ? "bg-[#FFF6E8] shadow-[inset_0_0_0_1px_#F3D9B1]"
      : dragging
        ? "bg-[#EAF5F5]"
        : "bg-[#EBEFEF]";

  return (
    <section
      ref={setNodeRef}
      aria-label={`${status}, ${leads.length} leads`}
      className={`flex min-h-[420px] w-[260px] flex-none flex-col gap-2.5 rounded-xl p-2.5 transition-[background-color,box-shadow] duration-150 ease-out ${tone}`}
    >
      <header className="flex flex-col gap-0.5 px-1 pb-0.5 pt-1">
        <span className="text-[10px] font-semibold uppercase tracking-[.06em]" style={{ color: group.color }}>
          {group.name}
        </span>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: group.color }} aria-hidden="true" />
          <h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold">{status}</h2>
          <span className="rounded-full border border-line bg-surface px-2 text-xs tabular-nums text-muted">{loading ? "–" : leads.length}</span>
        </div>
      </header>

      {loading ? (
        <>
          <LeadCardSkeleton />
          <LeadCardSkeleton />
        </>
      ) : leads.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-muted">
          {hold ? (dragging ? "Drop here to pause this job" : "No jobs on hold. Drag a job here to pause it.") : dragging ? "Drop here" : "Nobody here"}
        </p>
      ) : (
        leads.map((lead) => <DraggableLeadCard key={lead.id} lead={lead} now={now} density={density} settled={settledId === lead.id} />)
      )}
      {!loading && oldest > 0 && leads.length > 0 && <p className="mt-auto px-1 pt-1 text-[11px] text-muted">Oldest here: {oldest} days</p>}
    </section>
  );
}
