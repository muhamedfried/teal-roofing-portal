import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Open inspection times from the GoHighLevel inspection calendar, read through the
 * `ghl-calendar` Edge Function (read only: nothing is booked in GHL from here).
 */
export type OpenCloser = { name: string; days: Record<string, string[]> };

export type Day = { key: string; weekday: string; day: string; month: string; long: string };

const CACHE_MS = 2 * 60_000;
let cache: { at: number; closers: OpenCloser[] } | null = null;

/** `link`: the public setter link's key, when the form is opened from that link (no sign-in). */
export async function loadOpenTimes(sb: SupabaseClient, { fresh = false, link }: { fresh?: boolean; link?: string } = {}): Promise<OpenCloser[]> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.closers;
  const { data, error } = await sb.functions.invoke("ghl-calendar", { body: { days: 21, ...(link ? { link } : {}) } });
  if (error) {
    // The function's own message (e.g. GHL refused) is in the response body.
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? "Couldn't load the calendar.");
  }
  if (!data?.ok) throw new Error(data?.error ?? "Couldn't load the calendar.");
  const closers: OpenCloser[] = (data.closers ?? []).map((c: OpenCloser) => ({ name: c.name || "Any closer", days: c.days ?? {} }));
  cache = { at: Date.now(), closers };
  return closers;
}

/** "2026-12-28T09:30:00-06:00" → "9:30 AM" (the time as written, which is Kansas City time). */
export function slotLabel(iso: string): string {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return iso;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

/** A calendar day from its "YYYY-MM-DD" key, without time-zone surprises. */
export function dayFromKey(key: string): Day {
  const [y, mo, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, 12));
  const fmt = (o: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-US", { timeZone: "UTC", ...o });
  return { key, weekday: fmt({ weekday: "short" }), day: String(d), month: fmt({ month: "short" }), long: fmt({ weekday: "long", month: "long", day: "numeric" }) };
}

/** The days this closer has open times, soonest first (up to `max`). */
export function openDays(closer: OpenCloser | undefined, max = 10): Day[] {
  if (!closer) return [];
  return Object.keys(closer.days)
    .filter((k) => closer.days[k].length > 0)
    .sort()
    .slice(0, max)
    .map(dayFromKey);
}
