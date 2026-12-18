// GoHighLevel → Teal Roofing portal.
// A GHL workflow ("Form Submitted" → Webhook) posts here:
//   POST https://<project>.supabase.co/functions/v1/ghl-webhook?form=setter&key=<webhook key>
//   POST https://<project>.supabase.co/functions/v1/ghl-webhook?form=closer&key=<webhook key>
// The database matches the person (GHL contact ID → phone → email), fills only empty fields
// or creates a New Lead, and keeps every submission as received.
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    const fd = await req.formData();
    const out: Record<string, unknown> = {};
    for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
    return out;
  }
  const text = await req.text();
  if (!text.trim()) return {};
  const parsed = JSON.parse(text);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Lets you open the link in a browser to see that it's up. Changes nothing.
  if (req.method === "GET") return json({ ok: true, service: "Teal Roofing GHL webhook", use: "POST" });
  if (req.method !== "POST") return json({ ok: false, error: "Use POST" }, 405);

  const key = url.searchParams.get("key") ?? req.headers.get("x-teal-key") ?? "";
  const form = url.searchParams.get("form") === "closer" ? "closer" : "setter";

  let payload: Record<string, unknown> | null;
  try {
    payload = await readBody(req);
  } catch {
    return json({ ok: false, error: "Body must be JSON or a form" }, 400);
  }
  if (!payload) return json({ ok: false, error: "Body must be a JSON object" }, 400);

  const { data, error } = await sb.rpc("ghl_ingest", { p_key: key, p_form: form, p_payload: payload });
  if (error) {
    console.error("ghl_ingest failed", error.message);
    return json({ ok: false, error: "Server error" }, 500);
  }
  if (data?.unauthorized) return json({ ok: false, error: "Wrong or missing key" }, 401);

  // 200 even when a field couldn't be read: the submission is saved and GHL shouldn't resend it.
  return json(data, 200);
});
