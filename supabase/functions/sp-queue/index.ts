import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// sp-queue v1 (bl_sp_0665) — an agent takes over a caller who is talking to Riley.
//
// The Call Support Portal rings an agent when a caller on Riley's line asks for a person (the queue). Nothing on the
// phone moves until the agent presses Answer. Answer calls this function, which:
//   1. proves who is asking (the agent's own Supabase session; verify_jwt = true),
//   2. asks the database whether this call is still waiting for THIS agent (public.sp_queue_take, service role only),
//   3. sends the one Telnyx command it returns: transfer the caller's leg to the agent's browser phone.
// If Telnyx refuses, the database is told (sp_queue_take_failed): the caller is still with Riley and keeps their place.
// The agent's leg carries client_state 'q:<call id>', so telnyx-hook / dialer_hook_event know it is a hand-over leg.
// The Telnyx API key and the caller's number never reach the browser.
//
// NOT YET PROVEN WITH A REAL CALL: `transfer` on a leg that is already bridged to Riley. Try it on staging first.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const TELNYX_KEY = Deno.env.get("TELNYX_API_KEY") || "";
const TX = "https://api.telnyx.com/v2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version, x-region",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${name} ${r.status}`);
  return await r.json();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    const asked = req.headers.get("access-control-request-headers");
    return new Response("ok", { headers: asked ? { ...cors, "Access-Control-Allow-Headers": asked } : cors });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!TELNYX_KEY) return json({ error: "The phone service is not configured yet." }, 503);
  try {
    const auth = req.headers.get("Authorization") || "";
    const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SVC, Authorization: auth } });
    if (!u.ok) return json({ error: "not signed in" }, 401);
    const user = await u.json();
    if (!user?.id) return json({ error: "not signed in" }, 401);

    const body = await req.json().catch(() => ({}));
    const callId = String(body?.call_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(callId)) return json({ error: "bad call" }, 400);

    const take = await rpc("sp_queue_take", { p_call: callId, p_user: user.id });
    const a = take?.action;
    if (!take?.ok || !a?.call_control_id) return json({ error: take?.error || "This call is no longer waiting for you." }, 409);

    const t = await fetch(`${TX}/calls/${encodeURIComponent(a.call_control_id)}/actions/transfer`, {
      method: "POST", headers: { Authorization: `Bearer ${TELNYX_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ to: a.to, from: a.from, timeout_secs: a.timeout_secs ?? 20, client_state: a.client_state, target_leg_client_state: a.target_leg_client_state }),
    });
    if (!t.ok) {
      console.error("sp-queue transfer failed", t.status, (await t.text()).slice(0, 300));
      await rpc("sp_queue_take_failed", { p_call: callId, p_user: user.id }).catch(() => undefined);
      return json({ error: "The phone service could not move the call (" + t.status + "). The caller is still with Riley." }, 502);
    }
    return json({ ok: true });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
