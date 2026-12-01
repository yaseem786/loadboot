import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// dispatcher-phone-otp v2 (bl_disp_0610) — sends ONE WhatsApp one-time code to the signed-in person's own number,
// from LoadBoot's single WhatsApp number, with the AUTHENTICATION template `dispatcher_phone_code`.
// verify_jwt = true. Body: { phone } (optional; falls back to the number on the dispatcher profile).
//
// Every rule (switch on, template approved, number format, one live code, 60 s gap, 3/hour, 6/day, wrong-code lock)
// is in Postgres: public.svc_dispatcher_phone_start, executable by service_role ONLY. It returns the code to THIS
// function and to nobody else — the code is never sent to the browser, never written to an outbox, a WhatsApp
// thread or a log; the database keeps only its hash. The caller is identified from his own JWT, so a person can
// only ever ask for a code for himself.
// The person then types the code into the app, which calls public.dispatcher_phone_code as himself.
//
// Telnyx: POST https://api.telnyx.com/v2/messages/whatsapp (same endpoint as telnyx-whatsapp / wa-auto-worker).
// An authentication template with a copy-code button takes the code twice: once in the body and once as the
// button parameter (Meta's shape: sub_type "url", index 0). Telnyx documents the body parameter but shows no
// copy-code button example, so if Telnyx refuses the request WITH the button component, the same request goes once
// more with the body alone. A refused request sent nothing, so nothing is doubled.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const TELNYX_KEY = Deno.env.get("TELNYX_API_KEY") || "";
const TX = "https://api.telnyx.com/v2";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function svc(fn: string, body: unknown): Promise<any> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const t = await r.text();
  let j: any = null; try { j = t ? JSON.parse(t) : null; } catch { /* not json */ }
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return j;
}

function txError(j: any, status: number): string {
  const e = j?.errors?.[0];
  return `Telnyx ${status}${e ? `: ${e.code || ""} ${e.title || ""} ${e.detail || ""}` : ""}`.trim().slice(0, 480);
}

async function send(from: string, to: string, template: string, language: string, code: string, withButton: boolean) {
  const components: unknown[] = [{ type: "body", parameters: [{ type: "text", text: code }] }];
  if (withButton) components.push({ type: "button", sub_type: "url", index: 0, parameters: [{ type: "text", text: code }] });
  const r = await fetch(`${TX}/messages/whatsapp`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TELNYX_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to,
      whatsapp_message: { type: "template", template: { name: template, language: { policy: "deterministic", code: language }, components } },
    }),
  });
  const raw = await r.text();
  let j: any = {}; try { j = raw ? JSON.parse(raw) : {}; } catch { /* not json */ }
  return { ok: r.ok, status: r.status, id: j?.data?.id ? String(j.data.id) : null, err: r.ok ? null : txError(j, r.status) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    // Echo whatever headers the browser asks for: supabase-js sends more than the fixed list (the first real send,
    // 1 Dec 2026, died at the preflight - OPTIONS 200, then no POST at all).
    const asked = req.headers.get("access-control-request-headers");
    return new Response("ok", { headers: asked ? { ...cors, "Access-Control-Allow-Headers": asked } : cors });
  }
  if (req.method !== "POST") return json({ ok: false, why: "POST only" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth) return json({ ok: false, why: "Sign in first." }, 401);
    if (!TELNYX_KEY || !SVC) return json({ ok: false, why: "WhatsApp verification is not switched on yet. Please try again later." });

    // who is asking — from his own token, never from the body
    const ur = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
    const user: any = ur.ok ? await ur.json().catch(() => null) : null;
    if (!user?.id) return json({ ok: false, why: "Sign in first." }, 401);

    const b: any = await req.json().catch(() => ({}));
    const phone = typeof b?.phone === "string" ? b.phone.slice(0, 40) : null;

    const st = await svc("svc_dispatcher_phone_start", { p_user: user.id, p_phone: phone });
    if (!st?.ok) return json({ ok: false, why: String(st?.why || "Could not start verification."), next_send_at: st?.next_send_at ?? null });
    if (st.already) return json({ ok: true, already: true, to: st.to });

    let r = await send(st.from, st.to, st.template, st.language, st.code, true);
    let note: string | null = null;
    if (!r.ok && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 403 && r.status !== 429) {
      note = `with button: ${r.err}`;
      r = await send(st.from, st.to, st.template, st.language, st.code, false);
    }
    await svc("svc_dispatcher_phone_sent", {
      p_id: st.id, p_ok: r.ok, p_telnyx_id: r.id,
      p_error: r.ok ? note : [note, r.err].filter(Boolean).join(" | "),
    }).catch(() => {});
    if (!r.ok) return json({ ok: false, why: "We could not send the WhatsApp message to that number. Check the number (with country code) and that it has WhatsApp, then try again." });

    return json({ ok: true, to: st.to_masked, expires_at: st.expires_at, next_send_at: st.next_send_at, sends_left_hour: st.sends_left_hour });
  } catch (_e) {
    return json({ ok: false, why: "Something went wrong on our side. Please try again in a minute." }, 500);
  }
});
