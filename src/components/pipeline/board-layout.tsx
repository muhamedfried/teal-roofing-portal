"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

// Shared by the ops pipeline board and the setter's My leads board.

/** Height that makes the board end at the bottom of the screen, so the page doesn't need scrolling to see it. */
export function useFitHeight(ref: RefObject<HTMLElement | null>, min = 460, gap = 20): number | null {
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
export function useCardsThatFit(ref: RefObject<HTMLElement | null>, collapsed: boolean, deps: unknown[]): number {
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
export function TopScrollbar({ target, content }: { target: RefObject<HTMLElement | null>; content: RefObject<HTMLElement | null> }) {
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
