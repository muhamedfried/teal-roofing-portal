"use client";

import { useEffect, useRef, useState } from "react";
import { addressDetails, searchAddresses, type AddressParts, type AddressSuggestion } from "@/lib/address-search";

/**
 * The street box with suggestions. Typing shows matching addresses; picking one fills
 * street, city, state and ZIP (through onPick). The setter can still type anything by hand.
 */
export function AddressAutocomplete({
  id,
  value,
  onChange,
  onPick,
  invalid,
  describedBy,
  link,
}: {
  /** The input's id, for its <label htmlFor>. */
  id: string;
  value: string;
  onChange: (street: string) => void;
  onPick: (parts: AddressParts) => void;
  invalid?: boolean;
  describedBy?: string;
  /** The public setter link's key, when there's no sign-in. */
  link?: string;
}) {
  const listId = `${id}-list`;
  const [items, setItems] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  // Only search after the setter types, not when a pick fills the box.
  const typed = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    if (q.length < 4) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState("loading");
      try {
        const found = await searchAddresses(q, ctrl.signal, link);
        setItems(found);
        setActive(found.length ? 0 : -1);
        setOpen(true);
        setState("idle");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("error");
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [value, link]);

  // Close when focus or a click goes elsewhere.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  async function pick(s: AddressSuggestion) {
    typed.current = false;
    setOpen(false);
    setItems([]);
    onChange(s.label); // show the pick right away while its city, state and ZIP load
    setState("loading");
    try {
      const parts = await addressDetails(s.id, link);
      onPick(parts.street ? parts : { ...parts, street: s.label });
      setState("idle");
    } catch {
      // Couldn't get the parts: keep the street and let the setter type the rest.
      onPick({ street: s.label, city: "", state: "", zip: "" });
      setState("idle");
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || items.length === 0) {
      if (e.key === "ArrowDown" && items.length) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pick(items[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && value.trim().length >= 4;

  return (
    <div ref={boxRef} className="relative">
      <input
        id={id}
        name="street"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        placeholder="Start typing the address"
        value={value}
        onChange={(e) => {
          typed.current = true;
          onChange(e.target.value);
          if (e.target.value.trim().length < 4) {
            setItems([]);
            setOpen(false);
          }
        }}
        onFocus={() => items.length > 0 && setOpen(true)}
        onKeyDown={onKeyDown}
        className={`h-12 w-full rounded-lg border bg-surface px-3.5 pr-10 text-[15px] transition-[border-color,box-shadow] duration-150 placeholder:text-[#A3AFB1] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 ${
          invalid ? "border-danger" : "border-line-strong"
        }`}
      />
      <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-3.5 text-muted">
        {state === "loading" ? (
          <svg width="18" height="18" viewBox="0 0 24 24" className="animate-spin" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M21 12a9 9 0 1 1-6.2-8.6" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" />
            <circle cx="12" cy="10" r="2.5" />
          </svg>
        )}
      </span>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching addresses"
          className="motion-safe:animate-toast-in absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-auto rounded-xl border border-line bg-surface py-1.5 shadow-[0_16px_40px_rgba(15,26,28,.18)]"
        >
          {items.length === 0 ? (
            <li className="px-3 py-2.5 text-[13px] text-muted">No match. Keep typing, or fill the fields by hand.</li>
          ) : (
            items.map((s, i) => (
              <li
                key={s.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
                onPointerEnter={() => setActive(i)}
                className={`mx-1.5 flex cursor-pointer flex-col rounded-lg px-3 py-2.5 ${i === active ? "bg-[#EEF6F6]" : ""}`}
              >
                <span className="text-[14px] font-semibold">{s.label}</span>
                <span className="text-[12px] text-muted">{s.detail || "Address details missing: check the fields below"}</span>
              </li>
            ))
          )}
        </ul>
      )}
      {state === "error" && <p className="mt-1 text-[12px] text-muted">Address suggestions aren&apos;t loading. Type the address in the fields below.</p>}
    </div>
  );
}
