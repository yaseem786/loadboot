import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// sp-riley v1 (bl_sp_0665) — Riley's door to the Call Support Portal queue.
//
// Riley (the Retell voice agent) gets ONE custom function, `request_human`, pointed at this URL. She calls it the
// moment a caller says they want a person. The database answers with where the caller stands and a sentence for her:
//   state 'ringing_agent'  an agent is free and is being connected
//   state 'waiting'        every agent is busy: the caller is in line, Riley keeps helping
//   state 'waiting_long'   still busy after the wait limit: offer a call back
//   state 'closed'         outside duty hours: Riley says the hours (the `hours` field) and takes a call back
//   state 'callback'/'off' no live hand-over possible: take a call back
// Calling it again for the same caller is safe and reports where they stand now.
//
// SECURITY — same rule as retell-inbound-hook: fail closed. The raw body must carry a valid X-Retell-Signature
// (checked inside the database by public.retell_hook_verify, so the Retell key never reaches this runtime), or the
// URL must carry the inbound token (?t=…, public.retell_inbound_token_ok). Neither → 401 and the queue is not touched.
// Only the caller's number is read from the body; nothing about the caller is logged or returned.
// verify_jwt = false (Retell cannot send a Supabase JWT).

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

// deno-lint-ignore no-explicit-any
async function rpc(fn: string, body: unknown, ms = 8000): Promise<{ ok: boolean; status: number; body: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SVC, Authorization: `Bearer ${SVC}` },
      body: JSON.stringify(body), signal: ctrl.signal,
    });
    const t = await r.text();
    try { return { ok: r.ok, status: r.status, body: JSON.parse(t) }; } catch { return { ok: false, status: r.status, body: null }; }
  } catch { return { ok: false, status: 0, body: null }; } finally { clearTimeout(timer); }
}

const FALLBACK = { ok: false, state: "callback", say: "No agent can be connected right now. Take the caller's name and reason, and tell them an agent will call them back on this number." };

Deno.serve(async (req: Request) => {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!SUPABASE_URL || !SVC) return json({ error: "not configured" }, 503);

  const raw = await req.text();
  const sig = req.headers.get("x-retell-signature") || "";
  const token = (() => { try { return new URL(req.url).searchParams.get("t") || ""; } catch { return ""; } })();

  const v = await rpc("retell_hook_verify", { p_raw: raw, p_sig: sig });
  if (!v.ok || v.body === null || typeof v.body?.verified !== "boolean") return json({ error: "verification unavailable" }, 503);
  let proven = v.body.verified === true;
  if (!proven && token) {
    const t = await rpc("retell_inbound_token_ok", { p_token: token });
    if (!t.ok || t.body === null || typeof t.body?.token_ok !== "boolean") return json({ error: "verification unavailable" }, 503);
    proven = t.body.token_ok === true;
  }
  if (!proven) return json({ error: "unauthorized" }, 401);

  // deno-lint-ignore no-explicit-any
  let p: any = null;
  try { p = JSON.parse(raw); } catch { return json({ error: "bad json" }, 400); }
  // Retell custom function body: { name, args, call: { from_number, to_number, call_id, … } }
  const from = String(p?.call?.from_number || p?.args?.from_number || "");
  const out = await rpc("sp_human_request", { p: { from_number: from } });
  if (!out.ok || out.body === null) return json(FALLBACK, 200);      // Riley must always get a sentence to say
  return json(out.body, 200);
});
