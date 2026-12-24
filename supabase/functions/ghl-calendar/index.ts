// Teal Roofing portal → GoHighLevel, READ ONLY.
// Gives the setter portal's "Add a lead" form the real open inspection times from the
// GHL inspection calendar, per closer. It never books, creates or changes anything in GHL.
//
//   POST /functions/v1/ghl-calendar           (signed-in portal user, or body.link = the public setter link; body { days?: number })
//     → { timezone, calendar, closers: [{ id, name, days: { "2026-12-28": ["2026-12-28T09:00:00-06:00", …] } }] }
//   GET  /functions/v1/ghl-calendar?check=1   (no sign-in; for checking the connection)
//     → { ok, calendar, closers: [names], daysWithOpenings } — names and counts only, no times.
//
// Secrets: GHL_TOKEN (Private Integration token, set by the owner in the dashboard).
import { createClient } from "npm:@supabase/supabase-js@2";

const LOCATION_ID = "xQjj17pU4zNPS2JRLBHK"; // Teal Roofing LLC
const CALENDAR_ID = "VlyVU9ernhHPEHSKqIbq"; // "Copy of Inspection Meeting Calendar" (the one the GHL setter form books)
const TZ = "America/Chicago";
const API = "https://services.leadconnectorhq.com";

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

async function ghl(path: string, version = "2021-04-15") {
  const token = Deno.env.get("GHL_TOKEN");
  if (!token) throw new Error("GHL_TOKEN isn't set in Edge Functions → Secrets.");
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}`, Version: version, Accept: "application/json" } });
  const text = await res.text();
  if (!res.ok) throw new Error(`GoHighLevel answered ${res.status} for ${path.split("?")[0]}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

type Closer = { id: string; name: string; days: Record<string, string[]> };

async function openTimes(days: number): Promise<{ calendar: string; closers: Closer[] }> {
  const { calendar } = await ghl(`/calendars/${CALENDAR_ID}`);
  const members: string[] = (calendar?.teamMembers ?? []).map((m: { userId: string }) => m.userId).filter(Boolean);

  const start = Date.now();
  const end = start + Math.min(Math.max(days, 1), 31) * 86_400_000;
  const slots = async (userId?: string) => {
    const q = new URLSearchParams({ startDate: String(start), endDate: String(end), timezone: TZ });
    if (userId) q.set("userId", userId);
    const data = await ghl(`/calendars/${CALENDAR_ID}/free-slots?${q}`);
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(data ?? {})) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray((v as { slots?: unknown })?.slots)) out[k] = (v as { slots: string[] }).slots;
    }
    return out;
  };

  if (members.length === 0) return { calendar: calendar?.name ?? "", closers: [{ id: "", name: "", days: await slots() }] };

  const closers = await Promise.all(
    members.map(async (id) => {
      const [user, days] = await Promise.all([ghl(`/users/${id}`, "2021-07-28").catch(() => null), slots(id)]);
      const name = user?.name || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "";
      return { id, name, days };
    }),
  );
  return { calendar: calendar?.name ?? "", closers };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);

  try {
    // Connection check: names and counts only.
    if (req.method === "GET") {
      if (url.searchParams.get("check") !== "1") return json({ ok: true, service: "Teal Roofing GHL calendar (read only)", check: "?check=1" });
      const { calendar, closers } = await openTimes(14);
      return json({
        ok: true,
        location: LOCATION_ID,
        calendar,
        closers: closers.map((c) => ({ name: c.name || "(no name)", daysWithOpenings: Object.values(c.days).filter((s) => s.length > 0).length })),
      });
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
    const { calendar, closers } = await openTimes(Number(body?.days) || 14);
    return json({ ok: true, timezone: TZ, calendar, closers });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 502);
  }
});
