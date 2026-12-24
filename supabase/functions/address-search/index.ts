// Address suggestions for the setter portal's "Add a lead" form, from Google Places (New).
// The Google key stays here on the server (secret GOOGLE_MAPS_KEY); the website never sees it.
//
//   POST { action: "suggest", input, session }  → { ok, suggestions: [{ placeId, main, secondary }] }
//   POST { action: "details", placeId, session } → { ok, components: [{ longText, shortText, types }] }
//   GET  ?check=1 → looks up the company's own address, to check the key works (no customer data).
//
// Signed-in portal users, or holders of the public setter link. `session` is a token per typing session: Google bills the
// suggestions as one free session when it ends with a details lookup.
import { createClient } from "npm:@supabase/supabase-js@2";

const KC = { latitude: 39.0997, longitude: -94.5786 };
const API = "https://places.googleapis.com/v1";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

function key() {
  const k = Deno.env.get("GOOGLE_MAPS_KEY");
  if (!k) throw new Error("GOOGLE_MAPS_KEY isn't set in Edge Functions → Secrets.");
  return k;
}

async function google(path: string, init: RequestInit & { fields: string }) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key(), "X-Goog-FieldMask": init.fields },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Google answered ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

type Prediction = { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } }; text?: { text: string } };

async function suggest(input: string, session: string) {
  const data = await google("/places:autocomplete", {
    method: "POST",
    fields: "suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat",
    body: JSON.stringify({
      input,
      sessionToken: session || undefined,
      includedRegionCodes: ["us"],
      includedPrimaryTypes: ["street_address", "premise", "subpremise", "route"],
      locationBias: { circle: { center: KC, radius: 50000 } },
      languageCode: "en",
    }),
  });
  return ((data.suggestions ?? []) as { placePrediction?: Prediction }[])
    .map((s) => s.placePrediction)
    .filter((p): p is Prediction => Boolean(p?.placeId))
    .map((p) => ({ placeId: p.placeId, main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "", secondary: p.structuredFormat?.secondaryText?.text ?? "" }));
}

async function details(placeId: string, session: string) {
  const q = new URLSearchParams({ languageCode: "en" });
  if (session) q.set("sessionToken", session);
  const data = await google(`/places/${encodeURIComponent(placeId)}?${q}`, { method: "GET", fields: "addressComponents,formattedAddress" });
  return { components: data.addressComponents ?? [], formatted: data.formattedAddress ?? "" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      if (url.searchParams.get("check") !== "1") return json({ ok: true, service: "Teal Roofing address search", check: "?check=1" });
      const found = await suggest("6706 NW Lawson Ln, Parkville", crypto.randomUUID());
      return json({ ok: true, suggestions: found.length, first: found[0] ? `${found[0].main}, ${found[0].secondary}` : null });
    }
    if (req.method !== "POST") return json({ ok: false, error: "Use POST" }, 405);

    // Allowed: a signed-in portal user, or anyone holding the current public setter link.
    const body = await req.json().catch(() => ({}));
    const link = typeof body?.link === "string" ? body.link.slice(0, 100) : "";
    if (link) {
      const { data: valid } = await sb.rpc("setter_link_valid", { p_link: link });
      if (valid !== true) return json({ ok: false, error: "This link doesn't work anymore." }, 403);
    } else {
      const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      const { data: auth } = jwt ? await sb.auth.getUser(jwt) : { data: { user: null } };
      if (!auth?.user) return json({ ok: false, error: "Sign in first." }, 401);
      const { data: profile } = await sb.from("profiles").select("role, active").eq("id", auth.user.id).maybeSingle();
      if (!profile?.active || !profile.role) return json({ ok: false, error: "Not allowed." }, 403);
    }
    const session = typeof body?.session === "string" ? body.session.slice(0, 64) : "";
    if (body?.action === "details") {
      if (typeof body.placeId !== "string" || !body.placeId) return json({ ok: false, error: "No address picked." }, 400);
      return json({ ok: true, ...(await details(body.placeId, session)) });
    }
    const input = typeof body?.input === "string" ? body.input.trim().slice(0, 200) : "";
    if (input.length < 3) return json({ ok: true, suggestions: [] });
    return json({ ok: true, suggestions: await suggest(input, session) });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
});
