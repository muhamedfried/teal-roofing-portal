/**
 * Address suggestions for the setter's "Add a lead" form, from Google Places (the same search as
 * Google Maps), through the `address-search` Edge Function. The Google key stays on the server.
 *
 * Typing shows suggestions; picking one looks up its parts (street, city, state, ZIP). Each typing
 * session gets a token, so Google counts the suggestions and the pick as one free session.
 */
import { createClient } from "@/lib/supabase/client";

export type AddressParts = { street: string; city: string; state: string; zip: string };
export type AddressSuggestion = { id: string; label: string; detail: string };

export const US_STATES: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

/** "Missouri" → "MO"; "mo" → "MO"; anything else as typed. */
export function stateCode(s: string | undefined | null): string {
  const t = (s ?? "").trim();
  if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
  return US_STATES[t] ?? t;
}

type Component = { longText?: string; shortText?: string; types?: string[] };

/** Google's address parts → our street / city / state / ZIP. */
export function fromGoogle(components: Component[]): AddressParts {
  const get = (type: string, short = false) => {
    const c = components.find((x) => x.types?.includes(type));
    return (short ? (c?.shortText ?? c?.longText) : (c?.longText ?? c?.shortText)) ?? "";
  };
  const unit = get("subpremise");
  const street = [get("street_number"), get("route", true)].filter(Boolean).join(" ") + (unit ? ` #${unit}` : "");
  const city = get("locality") || get("sublocality") || get("postal_town") || get("administrative_area_level_3") || get("neighborhood");
  return { street: street.trim(), city, state: stateCode(get("administrative_area_level_1", true)), zip: get("postal_code").slice(0, 5) };
}

let session: string | null = null;
const newSession = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random());

async function call<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const { data, error } = await createClient().functions.invoke("address-search", { body, signal });
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (error || !data?.ok) throw new Error(data?.error ?? "Address search failed");
  return data as T;
}

/** Suggestions for what's been typed so far. Empty for fewer than 4 characters. */
/** `link`: the public setter link's key, when the form is opened from that link (no sign-in). */
export async function searchAddresses(query: string, signal?: AbortSignal, link?: string): Promise<AddressSuggestion[]> {
  const q = query.trim();
  if (q.length < 4) return [];
  session ??= newSession();
  const data = await call<{ suggestions: { placeId: string; main: string; secondary: string }[] }>({ action: "suggest", input: q, session, ...(link ? { link } : {}) }, signal);
  return data.suggestions.slice(0, 6).map((s) => ({ id: s.placeId, label: s.main, detail: s.secondary.replace(/, USA$/, "") }));
}

/** The street, city, state and ZIP of a picked suggestion. Ends the typing session. */
export async function addressDetails(id: string, link?: string): Promise<AddressParts> {
  const token = session;
  session = null;
  const data = await call<{ components: Component[] }>({ action: "details", placeId: id, session: token, ...(link ? { link } : {}) });
  return fromGoogle(data.components);
}
