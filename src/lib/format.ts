const TZ = "America/Chicago";

/** Integer cents to "$18,400". */
export function money(cents: number, opts: { compact?: boolean } = {}): string {
  const dollars = cents / 100;
  if (opts.compact && Math.abs(dollars) >= 1000) {
    return `$${(dollars / 1000).toFixed(dollars >= 100_000 ? 0 : 1).replace(/\.0$/, "")}K`;
  }
  return dollars.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
}

export function fullDate(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: TZ });
}

export function dayLabel(d: Date): string {
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: TZ });
}

/** "just now", "3h ago", "2d ago". */
export function relative(iso: string, now: Date): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/** "Shingle color" -> "shingle color", but keeps acronyms like RCV intact. */
export function lowerFirst(label: string): string {
  return label.replace(/^([A-Z])(?![A-Z])/, (c) => c.toLowerCase());
}

/** ISO time ↔ the value a datetime-local box uses, in Kansas City time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  // The box has no time zone; read it as Kansas City time.
  const guess = new Date(`${v}:00Z`);
  const offsetMin = (new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "America/Chicago" })).getTime()) / 60000;
  return new Date(guess.getTime() + offsetMin * 60000).toISOString();
}

