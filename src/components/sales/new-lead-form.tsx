"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createLinkLead, createSetterLead, inspectionLocal } from "@/data/sales";
import type { AddressParts } from "@/lib/address-search";
import { createClient } from "@/lib/supabase/client";
import { stateCode } from "@/lib/address-search";
import { formatUsPhone, isValidUsPhone } from "@/lib/us-phone";
import { AddressAutocomplete } from "./address-autocomplete";
import { loadOpenTimes, openDays, slotLabel, type OpenCloser } from "@/data/calendar";

type Fields = { firstName: string; lastName: string; phone: string; street: string; city: string; state: string; zip: string; notes: string };
type Errors = Partial<Record<keyof Fields, string>>;
type Booking = { closer: string; dayLong: string; time: string; leadNumber: string } | null;
type Step = "details" | "schedule" | "done";

const EMPTY: Fields = { firstName: "", lastName: "", phone: "", street: "", city: "", state: "MO", zip: "", notes: "" };

/** Checks the form; the first problem of each field. */
export function validateLead(f: Fields): Errors {
  const e: Errors = {};
  if (!f.firstName.trim()) e.firstName = "Add the first name.";
  if (!f.lastName.trim()) e.lastName = "Add the last name.";
  if (!f.phone.trim()) e.phone = "Add a phone number.";
  else if (!isValidUsPhone(f.phone)) e.phone = "Use a full US number, like (816) 555-0142.";
  if (!f.street.trim()) e.street = "Add the street address.";
  if (!f.city.trim()) e.city = "Add the city.";
  if (!/^[A-Z]{2}$/.test(stateCode(f.state))) e.state = "Use the 2-letter state, like MO.";
  if (!/^\d{5}$/.test(f.zip.trim())) e.zip = "Use the 5-digit ZIP.";
  return e;
}

const ORDER: (keyof Fields)[] = ["firstName", "lastName", "phone", "street", "city", "state", "zip"];
const STEPS: { key: Step; label: string }[] = [
  { key: "details", label: "Homeowner" },
  { key: "schedule", label: "Inspection" },
  { key: "done", label: "Done" },
];

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The setter's "Add a lead" flow (front end only for now: nothing is saved).
 * 1 Homeowner details → 2 pick the closer, day and time → 3 done.
 */
const OTHER = "__other";
const REMEMBER_KEY = "teal:link-setter";

/**
 * Signed in: `setterName` is the setter (from the login).
 * Public setter link: `link` has the link key and the setter list; the setter picks their name.
 */
export function NewLeadForm({ setterName, link }: { setterName?: string; link?: { key: string; setters: string[] } }) {
  const [setter, setSetter] = useState(setterName ?? "");
  const [setterChoice, setSetterChoice] = useState("");
  const [setterErr, setSetterErr] = useState<string | null>(null);
  // On the public link, bring back the name picked last time on this device.
  useEffect(() => {
    if (!link) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(REMEMBER_KEY);
    } catch {
      // Storage blocked: they pick their name each time.
    }
    if (!saved) return;
    const name = saved;
    const t = setTimeout(() => {
      setSetter(name);
      setSetterChoice(link.setters.includes(name) ? name : OTHER);
    }, 0);
    return () => clearTimeout(t);
  }, [link]);
  const [f, setF] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<Step>("details");
  // City, state and ZIP stay folded away until an address is picked, typed by hand, or needs fixing.
  const [showAddress, setShowAddress] = useState(false);
  const [picked, setPicked] = useState(false);
  // Real open times from the GoHighLevel inspection calendar. Loaded while the setter fills in step 1.
  const [cal, setCal] = useState<{ status: "loading" | "ready" | "error"; closers: OpenCloser[]; error?: string }>({ status: "loading", closers: [] });
  const [closerPick, setCloser] = useState<string | null>(null);
  const [dayPick, setDayKey] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const closerOpen = cal.closers.find((c) => c.name === closerPick) ?? cal.closers[0];
  const closer = closerOpen?.name ?? "";
  const days = useMemo(() => openDays(closerOpen), [closerOpen]);
  const dayKey = days.some((d) => d.key === dayPick) ? dayPick! : (days[0]?.key ?? "");

  const loadCalendar = useCallback((fresh = false) => {
    setCal((c) => ({ ...c, status: "loading" }));
    loadOpenTimes(createClient(), { fresh, link: link?.key }).then(
      (closers) => setCal({ status: "ready", closers }),
      (e) => setCal({ status: "error", closers: [], error: e instanceof Error ? e.message : "Couldn't load the calendar." }),
    );
  }, [link?.key]);
  useEffect(() => {
    const t = setTimeout(() => loadCalendar(), 0);
    return () => clearTimeout(t);
  }, [loadCalendar]);
  const [booking, setBooking] = useState<Booking>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const scheduleRef = useRef<HTMLElement>(null);

  const set = (k: keyof Fields) => (v: string) => {
    setF((prev) => ({ ...prev, [k]: v }));
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: undefined }));
    if (k === "street") setPicked(false);
  };

  function fillAddress(p: AddressParts) {
    setF((prev) => ({ ...prev, street: p.street, city: p.city || prev.city, state: p.state || prev.state, zip: p.zip || prev.zip }));
    setErrors((prev) => ({ ...prev, street: undefined, city: p.city ? undefined : prev.city, state: undefined, zip: p.zip ? undefined : prev.zip }));
    setPicked(true);
    // A pick missing its city or ZIP opens the fields so the setter can finish it.
    setShowAddress(!p.city || !p.zip);
  }

  function goTo(next: Step, focus?: () => void) {
    setStep(next);
    requestAnimationFrame(() => {
      topRef.current?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
      focus?.();
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validateLead(f);
    setErrors(found);
    const needName = !!link && setter.trim().length < 2;
    setSetterErr(needName ? (setterChoice === OTHER ? "Type your first and last name." : "Pick your name.") : null);
    if (needName) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(setterChoice === OTHER ? '[name="setterOther"]' : '[name="setter"]')?.focus());
      return;
    }
    const first = ORDER.find((k) => found[k]);
    if (first) {
      if (found.city || found.state || found.zip) setShowAddress(true);
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus());
      return;
    }
    setF((prev) => ({ ...prev, phone: formatUsPhone(prev.phone), state: stateCode(prev.state), firstName: prev.firstName.trim(), lastName: prev.lastName.trim() }));
    goTo("schedule", () => scheduleRef.current?.focus({ preventScroll: true }));
  }

  async function book() {
    const chosen = days.find((d) => d.key === dayKey);
    if (!time || !chosen || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const lead = {
        firstName: f.firstName,
        lastName: f.lastName,
        phone: f.phone,
        street: f.street,
        city: f.city,
        state: stateCode(f.state),
        zip: f.zip,
        notes: f.notes,
        inspection: inspectionLocal(chosen.key, time),
        closer,
      };
      const saved = link ? await createLinkLead(createClient(), link.key, setter.trim(), lead) : await createSetterLead(createClient(), lead);
      if (link) {
        try {
          localStorage.setItem(REMEMBER_KEY, setter.trim());
        } catch {
          // Not remembered; fine.
        }
      }
      setBooking({ closer, dayLong: chosen.long, time, leadNumber: saved.leadNumber });
      goTo("done");
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save the lead. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function startOver() {
    loadCalendar(true); // the last booking may have taken a time
    setF(EMPTY);
    setErrors({});
    setTime(null);
    setBooking(null);
    setSaveError(null);
    setPicked(false);
    setShowAddress(false);
    goTo("details", () => formRef.current?.querySelector<HTMLElement>('[name="firstName"]')?.focus());
  }

  const slots = (closerOpen?.days[dayKey] ?? []).map((iso) => ({ time: slotLabel(iso), open: true }));
  const morning = slots.filter((s) => s.time.endsWith("AM"));
  const afternoon = slots.filter((s) => s.time.endsWith("PM"));
  const day = days.find((d) => d.key === dayKey);
  const name = `${f.firstName} ${f.lastName}`.trim();
  const cityLine = [f.city, [f.state, f.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const address = [f.street, cityLine].filter(Boolean).join(", ");
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div ref={topRef} className="mx-auto flex w-full max-w-[640px] scroll-mt-6 flex-col gap-6">
      <header className="flex flex-col items-center gap-1.5 text-center">
        <h1 className="text-[28px] font-bold tracking-tight">Add a lead</h1>
        <p className="text-[15px] text-muted">
          {step === "details" ? "Who did you talk to?" : step === "schedule" ? `When can we inspect ${f.firstName}'s roof?` : "All set."}
        </p>
      </header>

      <Stepper index={stepIndex} />

      {step === "details" && (
        <form ref={formRef} onSubmit={submit} noValidate className="motion-safe:animate-step-in flex flex-col gap-4">
          {link && (
            <Card>
              <SectionTitle icon={<IconUser />}>You</SectionTitle>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="f-setter" className="text-[13px] font-semibold text-[#3E4C4F]">
                  Your name <Req />
                </label>
                <div className="relative">
                  <select
                    id="f-setter"
                    name="setter"
                    value={setterChoice}
                    aria-invalid={setterErr && setterChoice !== OTHER ? true : undefined}
                    aria-describedby={setterErr ? "f-setter-err" : undefined}
                    onChange={(e) => {
                      const v = e.target.value;
                      setSetterChoice(v);
                      setSetter(v === OTHER ? "" : v);
                      setSetterErr(null);
                      if (v === OTHER) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[name="setterOther"]')?.focus());
                    }}
                    className={`h-12 w-full appearance-none rounded-lg border bg-surface px-3.5 pr-10 text-[15px] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 ${
                      setterErr && setterChoice !== OTHER ? "border-danger" : "border-line-strong"
                    } ${setterChoice ? "" : "text-[#A3AFB1]"}`}
                  >
                    <option value="" disabled>
                      Pick your name
                    </option>
                    {link.setters.map((n) => (
                      <option key={n} value={n} className="text-ink">
                        {n}
                      </option>
                    ))}
                    <option value={OTHER} className="text-ink">
                      Someone else…
                    </option>
                  </select>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute right-3.5 top-4 text-muted">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
                {setterChoice === OTHER && (
                  <input
                    name="setterOther"
                    aria-label="Your first and last name"
                    aria-invalid={setterErr ? true : undefined}
                    aria-describedby={setterErr ? "f-setter-err" : undefined}
                    autoComplete="name"
                    autoCapitalize="words"
                    placeholder="Your first and last name"
                    value={setter}
                    onChange={(e) => {
                      setSetter(e.target.value);
                      setSetterErr(null);
                    }}
                    className={`mt-1 h-12 w-full rounded-lg border bg-surface px-3.5 text-[15px] placeholder:text-[#A3AFB1] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 ${setterErr ? "border-danger" : "border-line-strong"}`}
                  />
                )}
                {setterErr ? (
                  <p id="f-setter-err" role="alert" className="text-[12px] text-danger-ink">
                    {setterErr}
                  </p>
                ) : (
                  <p className="text-[12px] text-muted">This device remembers your name for next time.</p>
                )}
              </div>
            </Card>
          )}
          <Card>
            <SectionTitle icon={<IconUser />}>Homeowner</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" name="firstName" required error={errors.firstName}>
                {(p) => <input {...p} autoComplete="off" autoCapitalize="words" placeholder="James" value={f.firstName} onChange={(e) => set("firstName")(e.target.value)} />}
              </Field>
              <Field label="Last name" name="lastName" required error={errors.lastName}>
                {(p) => <input {...p} autoComplete="off" autoCapitalize="words" placeholder="Carter" value={f.lastName} onChange={(e) => set("lastName")(e.target.value)} />}
              </Field>
            </div>
            <Field label="Phone" name="phone" required error={errors.phone} ok={isValidUsPhone(f.phone)}>
              {(p) => (
                <input
                  {...p}
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="(816) 555-0142"
                  value={f.phone}
                  onChange={(e) => set("phone")(formatUsPhone(e.target.value))}
                />
              )}
            </Field>
          </Card>

          <Card>
            <SectionTitle icon={<IconPin />}>Address</SectionTitle>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="f-street" className="text-[13px] font-semibold text-[#3E4C4F]">
                Street <Req />
              </label>
              <AddressAutocomplete
                id="f-street"
                value={f.street}
                onChange={set("street")}
                onPick={fillAddress}
                link={link?.key}
                invalid={!!errors.street}
                describedBy={errors.street ? "street-err" : undefined}
              />
              {errors.street && (
                <p id="street-err" className="text-[12px] text-danger-ink">
                  {errors.street}
                </p>
              )}
            </div>

            {picked && !showAddress ? (
              <div className="motion-safe:animate-step-in flex items-center gap-3 rounded-lg bg-[#EEF6F6] px-3.5 py-2.5">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-brand text-white">
                  <IconCheck size={15} />
                </span>
                <span className="min-w-0 flex-1 text-[14px]">
                  <b className="font-semibold">{f.street}</b>
                  <span className="text-muted"> · {cityLine}</span>
                </span>
                <button type="button" onClick={() => setShowAddress(true)} className="h-9 rounded-md px-2.5 text-[13px] font-semibold text-brand-ink hover:bg-white focus-visible:ring-2 focus-visible:ring-brand">
                  Edit
                </button>
              </div>
            ) : showAddress ? (
              <div className="motion-safe:animate-step-in grid gap-4 sm:grid-cols-[2fr_.8fr_1fr]">
                <Field label="City" name="city" required error={errors.city}>
                  {(p) => <input {...p} value={f.city} onChange={(e) => set("city")(e.target.value)} />}
                </Field>
                <Field label="State" name="state" required error={errors.state}>
                  {(p) => <input {...p} maxLength={2} autoCapitalize="characters" value={f.state} onChange={(e) => set("state")(e.target.value.toUpperCase())} />}
                </Field>
                <Field label="ZIP" name="zip" required error={errors.zip}>
                  {(p) => <input {...p} inputMode="numeric" maxLength={5} value={f.zip} onChange={(e) => set("zip")(e.target.value.replace(/\D/g, ""))} />}
                </Field>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAddress(true)}
                className="-mt-1 self-start rounded-md px-1 py-1 text-[13px] font-semibold text-brand-ink hover:underline focus-visible:ring-2 focus-visible:ring-brand"
              >
                Can&apos;t find it? Type city, state and ZIP yourself
              </button>
            )}
          </Card>

          <Card>
            <SectionTitle icon={<IconNote />} hint="Optional">
              Setter notes
            </SectionTitle>
            <label htmlFor="f-notes" className="sr-only">
              Setter notes
            </label>
            <textarea
              id="f-notes"
              name="notes"
              rows={3}
              placeholder="Damage you saw, who to ask for, best time to reach them…"
              value={f.notes}
              onChange={(e) => set("notes")(e.target.value)}
              className="w-full resize-y rounded-lg border border-line-strong bg-surface px-3.5 py-3 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </Card>

          <div className="flex flex-col items-center gap-2.5 pt-1">
            <button
              type="submit"
              className="group flex h-12 w-full max-w-[360px] items-center justify-center gap-2 rounded-xl bg-brand text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(11,127,128,.28)] transition-[background-color,transform] duration-150 hover:bg-brand-hover active:scale-[.98] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Next: pick a time
              <span className="transition-transform duration-150 group-hover:translate-x-0.5">
                <IconArrow />
              </span>
            </button>
            {!link && (
              <span className="text-[13px] text-muted">
                Setter: <b className="font-semibold text-ink">{setter}</b>, added automatically
              </span>
            )}
          </div>
        </form>
      )}

      {step === "schedule" && (
        <div className="motion-safe:animate-step-in flex flex-col gap-4">
          <section aria-label="Lead" className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#EEF6F6] text-[14px] font-bold text-brand-ink">
              {(f.firstName[0] ?? "") + (f.lastName[0] ?? "")}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[15px] font-semibold">{name}</span>
              <span className="truncate text-[13px] text-muted">
                {f.phone} · {address}
              </span>
            </div>
            <button type="button" onClick={() => goTo("details")} className="h-10 flex-none rounded-lg px-3 text-[13px] font-semibold text-brand-ink hover:bg-[#F0F8F8] focus-visible:ring-2 focus-visible:ring-brand">
              Edit
            </button>
          </section>

          <section ref={scheduleRef} tabIndex={-1} aria-label="Pick the inspection" aria-busy={cal.status === "loading" || undefined} className="flex flex-col gap-6 rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(15,26,28,.04)] outline-none sm:p-6">
            {cal.status === "loading" && cal.closers.length === 0 ? (
              <div className="flex flex-col gap-4" aria-label="Loading open times">
                <p className="text-[13px] text-muted">Loading open times from the GoHighLevel calendar…</p>
                <div className="h-14 rounded-xl bg-canvas motion-safe:animate-pulse" />
                <div className="flex gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-[76px] w-[62px] rounded-xl bg-canvas motion-safe:animate-pulse" />
                  ))}
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-12 rounded-xl bg-canvas motion-safe:animate-pulse" />
                  ))}
                </div>
              </div>
            ) : cal.status === "error" ? (
              <div role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
                <p className="text-[15px] font-semibold">Couldn&apos;t load the calendar</p>
                <p className="max-w-[420px] text-[13px] text-muted">{cal.error}</p>
                <button type="button" onClick={() => loadCalendar(true)} className="h-10 rounded-lg border border-line-strong px-4 text-[13px] font-semibold hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand">
                  Try again
                </button>
              </div>
            ) : days.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <p className="text-[15px] font-semibold">No open times in the next three weeks</p>
                <p className="max-w-[420px] text-[13px] text-muted">The GoHighLevel inspection calendar has nothing free{closer ? ` for ${closer}` : ""}. Check the calendar&apos;s availability in GoHighLevel.</p>
              </div>
            ) : (
            <>
            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-2.5 text-[13px] font-semibold text-[#3E4C4F]">Closer</legend>
              <div className="grid gap-2 rounded-xl bg-canvas p-1" style={{ gridTemplateColumns: `repeat(${Math.max(cal.closers.length, 1)}, minmax(0, 1fr))` }}>
                {cal.closers.map(({ name: c }) => (
                  <label
                    key={c}
                    className={`relative flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg text-[14px] font-semibold transition-[background-color,box-shadow,color] duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                      closer === c ? "bg-surface text-ink shadow-[0_1px_4px_rgba(15,26,28,.12)]" : "text-muted hover:text-ink"
                    }`}
                  >
                    <input
                      type="radio"
                      name="closer"
                      value={c}
                      checked={closer === c}
                      onChange={() => {
                        setCloser(c);
                        setTime(null);
                      }}
                      className="sr-only"
                    />
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${closer === c ? "bg-brand text-white" : "bg-line text-[#3E4C4F]"}`}>
                      {c
                        .split(" ")
                        .map((w) => w[0])
                        .join("")}
                    </span>
                    {c}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="flex min-w-0 flex-col gap-2.5">
              <legend className="mb-2.5 text-[13px] font-semibold text-[#3E4C4F]">Day</legend>
              <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
                {days.map((d) => {
                  const on = dayKey === d.key;
                  return (
                    <label
                      key={d.key}
                      className={`relative flex w-[62px] flex-none snap-start cursor-pointer flex-col items-center rounded-xl border py-2.5 transition-[background-color,border-color,box-shadow] duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                        on ? "border-brand bg-brand text-white shadow-[0_4px_12px_rgba(11,127,128,.3)]" : "border-line-strong bg-surface hover:border-brand"
                      }`}
                    >
                      <input
                        type="radio"
                        name="day"
                        value={d.key}
                        checked={on}
                        onChange={() => {
                          setDayKey(d.key);
                          setTime(null);
                        }}
                        className="sr-only"
                        aria-label={d.long}
                      />
                      <span className={`text-[11px] font-semibold uppercase ${on ? "text-white/80" : "text-muted"}`}>{d.weekday}</span>
                      <span className="text-[19px] font-bold leading-tight">{d.day}</span>
                      <span className={`text-[11px] ${on ? "text-white/80" : "text-muted"}`}>{d.month}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset key={`${closer}|${dayKey}`} className="motion-safe:animate-step-in flex flex-col gap-3">
              <legend className="mb-2.5 text-[13px] font-semibold text-[#3E4C4F]">Time · {day?.long}</legend>
              {[
                { label: "Morning", list: morning },
                { label: "Afternoon", list: afternoon },
              ].map((g) => (
                <div key={g.label} className="flex flex-col gap-2">
                  <span className="text-[12px] font-semibold uppercase tracking-[.05em] text-muted">{g.label}</span>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2">
                    {g.list.map((s) => {
                      const on = time === s.time;
                      return (
                        <label
                          key={s.time}
                          className={`relative flex h-12 items-center justify-center rounded-xl border text-[14px] font-semibold transition-[background-color,border-color,color] duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                            !s.open
                              ? "cursor-not-allowed border-transparent bg-canvas text-[#9AA7A9] line-through"
                              : on
                                ? "cursor-pointer border-brand bg-brand text-white"
                                : "cursor-pointer border-line-strong bg-surface hover:border-brand hover:text-brand-ink"
                          }`}
                        >
                          <input
                            type="radio"
                            name="time"
                            value={s.time}
                            disabled={!s.open}
                            checked={on}
                            onChange={() => setTime(s.time)}
                            className="sr-only"
                            aria-label={s.open ? s.time : `${s.time}, booked`}
                          />
                          {s.time}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </fieldset>
            <p className="-mt-2 text-[12px] text-muted">Open times from the GoHighLevel inspection calendar. Booking here saves the lead in the portal; it isn&apos;t booked in GoHighLevel yet.</p>
            </>
            )}
          </section>

          <div className="flex flex-col items-center gap-2 pt-1">
            {saveError && (
              <p role="alert" className="motion-safe:animate-toast-in w-full max-w-[460px] rounded-lg border border-danger/30 bg-danger-soft px-4 py-2.5 text-center text-[13px] text-danger-ink">
                {saveError}
              </p>
            )}
            <button
              type="button"
              disabled={!time || saving}
              aria-busy={saving || undefined}
              onClick={book}
              className="flex h-12 w-full max-w-[360px] items-center justify-center gap-2 rounded-xl bg-brand text-[15px] font-semibold text-white shadow-[0_6px_16px_rgba(11,127,128,.28)] transition-[background-color,transform,opacity] duration-150 hover:bg-brand-hover active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              {saving ? "Saving…" : time && day ? `Book ${day.weekday} ${day.day} · ${time} with ${closer.split(" ")[0]}` : "Pick a time to book"}
            </button>
          </div>
        </div>
      )}

      {step === "done" && (
        <section aria-labelledby="done-title" className="motion-safe:animate-step-in flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
          <span className="motion-safe:animate-pop flex h-16 w-16 items-center justify-center rounded-full bg-brand text-white shadow-[0_8px_24px_rgba(11,127,128,.35)]">
            <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12 5 5 9-10" strokeDasharray="24" className="motion-safe:animate-draw" />
            </svg>
          </span>
          <div className="flex flex-col gap-1">
            <h2 id="done-title" className="text-[22px] font-bold">
              {name} is saved
            </h2>
            <p className="text-[14px] text-muted">{booking && `Saved as ${booking.leadNumber} · Inspection ${booking.dayLong} at ${booking.time} with ${booking.closer}`}</p>
          </div>
          <dl className="grid w-full max-w-[460px] grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-xl bg-canvas px-5 py-4 text-left text-[14px]">
            <dt className="text-muted">Status</dt>
            <dd>Inspection Scheduled</dd>
            <dt className="text-muted">Phone</dt>
            <dd>{f.phone}</dd>
            <dt className="text-muted">Address</dt>
            <dd>{address}</dd>
            <dt className="text-muted">Setter</dt>
            <dd>{setter}</dd>
            {f.notes.trim() && (
              <>
                <dt className="text-muted">Notes</dt>
                <dd className="whitespace-pre-line">{f.notes.trim()}</dd>
              </>
            )}
          </dl>
          <button
            type="button"
            onClick={startOver}
            className="flex h-12 w-full max-w-[300px] items-center justify-center gap-2 rounded-xl bg-brand text-[15px] font-semibold text-white hover:bg-brand-hover active:scale-[.98] focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <IconPlus /> Add another lead
          </button>
          {!link && (
            <Link href="/sales/leads" className="h-10 rounded-lg px-3 text-[13px] font-semibold leading-10 text-brand-ink hover:underline focus-visible:ring-2 focus-visible:ring-brand">
              See my leads
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

function Stepper({ index }: { index: number }) {
  return (
    <ol aria-label="Steps" className="relative mx-auto grid w-full max-w-[420px] grid-cols-3">
      <span aria-hidden="true" className="absolute left-[16.66%] right-[16.66%] top-4 h-[3px] rounded-full bg-line" />
      <span
        aria-hidden="true"
        className="absolute left-[16.66%] top-4 h-[3px] rounded-full bg-brand transition-[width] duration-500 ease-out"
        style={{ width: `${(index / (STEPS.length - 1)) * 66.66}%` }}
      />
      {STEPS.map((s, i) => {
        const done = i < index;
        const current = i === index;
        return (
          <li key={s.key} aria-current={current ? "step" : undefined} className="relative flex flex-col items-center gap-1.5">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-bold transition-[background-color,color,box-shadow] duration-300 ${
                done ? "bg-brand text-white" : current ? "bg-brand text-white shadow-[0_0_0_5px_rgba(11,127,128,.18)]" : "border-2 border-line-strong bg-canvas text-muted"
              }`}
            >
              {done ? <IconCheck size={15} /> : i + 1}
            </span>
            <span className={`text-[12px] font-semibold ${current || done ? "text-ink" : "text-muted"}`}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(15,26,28,.04)] sm:p-6">{children}</section>;
}

function SectionTitle({ icon, hint, children }: { icon: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[15px] font-bold">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF6F6] text-brand-ink">{icon}</span>
      {children}
      {hint && <span className="text-[12px] font-medium text-muted">{hint}</span>}
    </h2>
  );
}

function Req() {
  return (
    <span className="text-danger-ink" aria-hidden="true">
      *
    </span>
  );
}

type InputProps = { id: string; name: string; className: string; "aria-invalid"?: boolean; "aria-describedby"?: string; required?: boolean };

function Field({
  label,
  name,
  required,
  error,
  ok,
  children,
}: {
  label: string;
  name: string;
  required?: boolean;
  error?: string;
  /** Shows a green check inside the box. */
  ok?: boolean;
  children: (p: InputProps) => React.ReactNode;
}) {
  const id = `f-${name}`;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-[#3E4C4F]">
        {label} {required && <Req />}
      </label>
      <div className="relative">
        {children({
          id,
          name,
          required,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? `${id}-err` : undefined,
          className: `h-12 w-full rounded-lg border bg-surface px-3.5 text-[15px] transition-[border-color,box-shadow] duration-150 placeholder:text-[#A3AFB1] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 ${
            ok ? "pr-10" : ""
          } ${error ? "border-danger" : "border-line-strong"}`,
        })}
        {ok && !error && (
          <span className="motion-safe:animate-pop pointer-events-none absolute right-3 top-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-success text-white" aria-hidden="true">
            <IconCheck size={12} />
          </span>
        )}
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="text-[12px] text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}

const ip = { "aria-hidden": true, fill: "none", stroke: "currentColor", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24" };
function IconCheck({ size = 16 }: { size?: number }) {
  return (
    <svg {...ip} width={size} height={size} strokeWidth={3}>
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}
function IconUser() {
  return (
    <svg {...ip} width={17} height={17} strokeWidth={2}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </svg>
  );
}
function IconPin() {
  return (
    <svg {...ip} width={17} height={17} strokeWidth={2}>
      <path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}
function IconNote() {
  return (
    <svg {...ip} width={17} height={17} strokeWidth={2}>
      <path d="M4 4h16v12l-4 4H4z" />
      <path d="M8 9h8M8 13h5" />
    </svg>
  );
}
function IconArrow() {
  return (
    <svg {...ip} width={18} height={18} strokeWidth={2.2}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
function IconPlus() {
  return (
    <svg {...ip} width={18} height={18} strokeWidth={2.4}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
