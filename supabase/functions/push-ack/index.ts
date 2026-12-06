import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// push-ack (bl_comm_0632) — the phone's delivery receipt. A chat-style Android build (mobile/modules/lb-push,
// LbMessagingService) posts here the moment a push arrives — app open or closed — and the app posts again when the
// person taps it. Body: {"k": <32-hex receipt key from the push's lb_rk>, "e": "received" | "opened", "p": {phone state}}.
// verify_jwt=false on purpose: a closed app has no signed-in session. The receipt key is a random 128-bit value that
// only the phone that got the push knows; an unknown key changes nothing. svc_push_ack is service_role only.
// Always answers 204 (or 400 for a malformed body), so it tells a caller nothing about which keys exist.
const MAX = 4096;

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  try {
    const raw = await req.text();
    if (raw.length > MAX) return new Response(null, { status: 413 });
    const b = JSON.parse(raw || "{}") as { k?: unknown; e?: unknown; p?: unknown };
    const k = typeof b.k === "string" ? b.k : "";
    const e = b.e === "opened" ? "opened" : b.e === "received" ? "received" : "";
    if (!/^[0-9a-f]{32}$/.test(k) || !e) return new Response(null, { status: 400 });
    const p = b.p && typeof b.p === "object" && !Array.isArray(b.p) ? b.p : {};
    const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
    const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const r = await fetch(`${URL_}/rest/v1/rpc/svc_push_ack`, {
      method: "POST",
      headers: { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_key: k, p_event: e, p_phone: p }),
    });
    if (!r.ok) console.warn("[push-ack] svc_push_ack", r.status);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 400 });
  }
});
