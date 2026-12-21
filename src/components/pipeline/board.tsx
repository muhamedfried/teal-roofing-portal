"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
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
  const [expanded, setExpanded] = useState<ReadonlySet<CloserStatus>>(() => new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const height = useFitHeight(rowRef);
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
      <div className="flex flex-col gap-1.5">
        <TopScrollbar target={scrollRef} content={rowRef} />
        {/* The scrollbar is drawn on top (TopScrollbar); this one is hidden but still scrolls with a trackpad, Shift+wheel or touch. */}
        <div ref={scrollRef} className="board-no-scrollbar -mx-1 overflow-x-auto px-1 pb-2" role="region" aria-label="Pipeline board" tabIndex={-1}>
          <div ref={rowRef} className="flex w-max items-start gap-3">
            {columns.map((status) => (
              <Column
                key={status}
                status={status}
                leads={byStatus.get(status) ?? []}
                dragging={active !== null}
                now={now}
                density={density}
                settledId={settledId}
                loading={loading}
                height={height}
                expanded={expanded.has(status)}
                onToggle={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(status)) next.add(status);
                    return next;
                  })
                }
              />
            ))}
          </div>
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
  height,
  expanded,
  onToggle,
}: {
  status: CloserStatus;
  leads: Lead[];
  dragging: boolean;
  now: Date;
  density: CardDensity;
  settledId: string | null;
  loading: boolean;
  /** Fits the column to the screen; null until measured. */
  height: number | null;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const sectionRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const collapsed = !expanded && height !== null;
  const fit = useCardsThatFit(listRef, collapsed, [leads, density, loading]);
  const hidden = collapsed && !loading ? Math.max(0, leads.length - fit) : 0;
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
      ref={(el) => {
        setNodeRef(el);
        sectionRef.current = el;
      }}
      aria-label={`${status}, ${leads.length} leads`}
      style={height === null ? undefined : collapsed ? { height } : { minHeight: height }}
      className={`flex w-[260px] flex-none flex-col gap-2.5 rounded-xl p-2.5 transition-[background-color,box-shadow] duration-150 ease-out ${height === null ? "min-h-[420px]" : ""} ${tone}`}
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

      {/* Collapsed: only the cards that fully fit show; the rest wait behind "Show more". */}
      <div ref={listRef} className={`relative flex flex-col gap-2.5 ${collapsed ? "min-h-0 flex-1 overflow-hidden" : ""}`}>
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
          leads.map((lead, i) => (
            <div key={lead.id} className={i >= leads.length - hidden ? "invisible" : undefined} aria-hidden={i >= leads.length - hidden || undefined}>
              <DraggableLeadCard lead={lead} now={now} density={density} settled={settledId === lead.id} />
            </div>
          ))
        )}
      </div>
      {(hidden > 0 || (expanded && !loading && leads.length > 0) || (!loading && oldest > 0 && leads.length > 0)) && (
        <footer className="mt-auto flex flex-col gap-1.5">
          {(hidden > 0 || expanded) && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => {
                onToggle();
                if (expanded) requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ block: "nearest" }));
              }}
              className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-[13px] font-semibold text-brand-ink hover:bg-[#F3F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {expanded ? "Show less" : `Show ${hidden} more`}
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={expanded ? "rotate-180" : undefined}>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
          )}
          {!loading && oldest > 0 && leads.length > 0 && <p className="px-1 text-[11px] text-muted">Oldest here: {oldest} days</p>}
        </footer>
      )}
    </section>
  );
}

/** Height that makes the board end at the bottom of the screen, so the page doesn't need scrolling to see it. */
function useFitHeight(ref: RefObject<HTMLElement | null>, min = 460, gap = 20): number | null {
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const next = Math.max(min, Math.round(window.innerHeight - top - gap));
      setHeight((prev) => (prev !== null && Math.abs(prev - next) < 2 ? prev : next));
    };
    update();
    // Things above the board (filters, the "Showing x of y" line) can change its top.
    const ro = new ResizeObserver(update);
    ro.observe(document.body);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref, min, gap]);
  return height;
}

/** How many cards in the list fully fit in its height. Infinity when not collapsed. */
function useCardsThatFit(ref: RefObject<HTMLElement | null>, collapsed: boolean, deps: unknown[]): number {
  const [fit, setFit] = useState(Infinity);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !collapsed) {
      setFit(Infinity);
      return;
    }
    const measure = () => {
      const limit = el.clientHeight + 0.5;
      let n = 0;
      for (const child of Array.from(el.children) as HTMLElement[]) {
        if (child.offsetTop + child.offsetHeight > limit) break;
        n++;
      }
      setFit(n);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, collapsed, ...deps]);
  return fit;
}

/** A horizontal scrollbar above the board, kept in step with the board's own (hidden) one. Styled so it always shows, also where scrollbars normally hide until used. */
function TopScrollbar({ target, content }: { target: RefObject<HTMLElement | null>; content: RefObject<HTMLElement | null> }) {
  const barRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [needed, setNeeded] = useState(false);

  // A passive effect: the board below this bar gets its ref after this component's layout effects run.
  useEffect(() => {
    const el = target.current;
    const bar = barRef.current;
    if (!el || !bar) return;
    const size = () => {
      setWidth(el.scrollWidth);
      setNeeded(el.scrollWidth > el.clientWidth + 1);
    };
    const fromBoard = () => {
      if (bar.scrollLeft !== el.scrollLeft) bar.scrollLeft = el.scrollLeft;
    };
    const fromBar = () => {
      if (el.scrollLeft !== bar.scrollLeft) el.scrollLeft = bar.scrollLeft;
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    if (content.current) ro.observe(content.current);
    el.addEventListener("scroll", fromBoard, { passive: true });
    bar.addEventListener("scroll", fromBar, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", fromBoard);
      bar.removeEventListener("scroll", fromBar);
    };
  }, [target, content]);

  return (
    <div ref={barRef} aria-hidden="true" className={`board-top-scrollbar -mx-1 overflow-x-auto overflow-y-hidden ${needed ? "" : "hidden"}`}>
      <div style={{ width, height: 1 }} />
    </div>
  );
}
