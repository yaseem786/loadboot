import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import webpush from "npm:web-push@3.6.7";
import { FCM_PREFIX, sendFcm } from "../_shared/fcm.ts";

// push-worker (bl_inv_0414) — drains app_private.push_outbox and delivers each row to every device the
// user registered (app_private.push_subscriptions): Web Push (VAPID) for browsers / Android / installed
// PWAs, APNs for the iOS App Store shell (endpoint 'apns:<token>'), Firebase for the native Android app
// (endpoint 'fcm:<token>', secret FCM_SERVICE_ACCOUNT — _shared/fcm.ts). Works while the app is CLOSED — the
// phone's OS shows the notification; tapping it opens the exact item (row.url).
// Called instantly by pg_net (app_private.push_kick) after each enqueue and swept every minute by cron
// 'push-outbox-sweep'. verify_jwt=false: the caller must send header x-push-secret, which the database
// checks inside svc_push_claim / svc_push_done (secret lives in app_private.push_worker_config only).
// Uses the same project secrets as push-send: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT,
// APNS_TEAM_ID, APNS_KEY_ID, APNS_P8, APNS_BUNDLE_ID, APNS_ENV.
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const APNS_PREFIX = "apns:";
let ACK_URL = ""; // push-ack edge function: where a chat-style Android build posts its receipt (bl_comm_0632)
let _apnsJwt: { token: string; iat: number } | null = null;
function b64url(bytes: Uint8Array | string): string {
  const s = typeof bytes === "string" ? btoa(bytes) : btoa(String.fromCharCode(...bytes));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function pemToPkcs8(pem: string): ArrayBuffer {
  const b64 = pem.replace(/\\n/g, "\n").replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
  const raw = atob(b64); const out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out.buffer;
}
async function apnsJwt(teamId: string, keyId: string, p8: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (_apnsJwt && now - _apnsJwt.iat < 50 * 60) return _apnsJwt.token;
  const key = await crypto.subtle.importKey("pkcs8", pemToPkcs8(p8), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: now }));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(`${header}.${claims}`)));
  const token = `${header}.${claims}.${b64url(sig)}`; _apnsJwt = { token, iat: now }; return token;
}
async function sendApns(tok: string, title: string, body: string, url: string, tag: string): Promise<{ ok: boolean; dead: boolean; status?: number; reason?: string }> {
  const teamId = Deno.env.get("APNS_TEAM_ID"), keyId = Deno.env.get("APNS_KEY_ID"), p8 = Deno.env.get("APNS_P8");
  if (!teamId || !keyId || !p8) return { ok: false, dead: false, reason: "apns not configured" };
  // APNS_ENV names the server tried first. A device token only works on the server its build was signed for (Xcode /
  // development profile = sandbox; ad hoc, TestFlight and App Store = production), and Apple answers 400 BadDeviceToken
  // on the other one - so that answer gets one try on the other server before the token is called dead.
  const SB = "https://api.sandbox.push.apple.com", PROD = "https://api.push.apple.com";
  const hosts = (Deno.env.get("APNS_ENV") || "production") === "sandbox" ? [SB, PROD] : [PROD, SB];
  let status = 0, reason = "";
  for (let i = 0; i < hosts.length; i++) {
    const r = await fetch(`${hosts[i]}/3/device/${tok}`, {
      method: "POST",
      headers: { authorization: `bearer ${await apnsJwt(teamId, keyId, p8)}`, "apns-topic": Deno.env.get("APNS_BUNDLE_ID") || "com.loadboot.app", "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": tag.slice(0, 64), "content-type": "application/json" },
      body: JSON.stringify({ aps: { alert: { title, body }, sound: "default", "thread-id": "investor" }, url }),
    });
    if (r.ok) { if (i) console.log("[apns] delivered by the other server:", hosts[i] === SB ? "sandbox" : "production"); return { ok: true, dead: false }; }
    status = r.status; reason = ""; try { reason = ((await r.json()) as { reason?: string }).reason || ""; } catch { /* */ }
    if (status === 403 && reason === "ExpiredProviderToken") _apnsJwt = null;
    if (!(status === 400 && reason === "BadDeviceToken")) break;
  }
  // Apple's own word (BadDeviceToken on both servers = a dead token, DeviceTokenNotForTopic = wrong APNS_BUNDLE_ID) goes on the receipt.
  return { ok: false, status, reason: "apns " + (reason || status), dead: status === 410 || (status === 400 && ["BadDeviceToken", "DeviceTokenNotForTopic", "Unregistered"].includes(reason)) };
}
// A VAPID key as web-push wants it: URL-safe base64, no padding, no quotes or white space around it.
const vapidKey = (v?: string | null): string => (v ?? "").trim().replace(/^["']+|["']+$/g, "").replace(/\s+/g, "").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
type Row = { id: number; title: string; body: string | null; url: string | null; tag: string | null; label?: string; subs: { endpoint: string; p256dh: string; auth: string; rk?: string }[] };
// bl_comm_0632: each device's answer goes back to svc_push_done as subs[{rk, ok, status, reason}] -> app_private.push_deliveries.

Deno.serve(async (req: Request) => {
  try {
    const secret = req.headers.get("x-push-secret") || "";
    if (!secret) return json({ error: "forbidden" }, 403);
    const URL_ = Deno.env.get("SUPABASE_URL") ?? ""; const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    ACK_URL = `${URL_}/functions/v1/push-ack`;
    const rpc = (fn: string, body: unknown) => fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const cr = await rpc("svc_push_claim", { p_secret: secret });
    if (!cr.ok) return json({ error: "claim failed", status: cr.status }, cr.status === 403 || cr.status === 401 ? 403 : 502);
    const rows: Row[] = await cr.json();
    if (!rows.length) return json({ ok: true, rows: 0 });
    // 10 Dec 2026: the VAPID secrets are cleaned before use (a pasted key with "=" padding, quotes, a line break or the
    // +/ alphabet made web-push throw "Vapid public key must be a URL safe Base 64", and because that happened before
    // the loop the whole run answered 500 and NO device was reached, native phones included; every push_outbox row
    // since October died that way). If the keys are still not usable, only the web-push devices are skipped, with the reason.
    const pub = vapidKey(Deno.env.get("VAPID_PUBLIC_KEY")), priv = vapidKey(Deno.env.get("VAPID_PRIVATE_KEY"));
    let webReady = false, webWhy = "web push not configured";
    if (pub && priv) {
      try { webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:support@loadboot.com", pub, priv); webReady = true; }
      catch (e) { webWhy = "web push keys not valid: " + String((e as Error)?.message ?? e); console.error("[push-worker]", webWhy); }
    }
    const results = await Promise.all(rows.map(async (r) => {
      const url = r.url || "/app/investor/"; const tag = r.tag || `lb-${r.id}`;
      const payload = JSON.stringify({ title: r.title, body: r.body || "", url, tag, icon: "/icon-192.png" });
      let sent = 0, failed = 0; const dead: string[] = [];
      const subs: { rk: string; ok: boolean; status?: number; reason?: string }[] = [];
      const note = (s: { rk?: string }, ok: boolean, status?: number, reason?: string) => { if (s.rk) subs.push({ rk: s.rk, ok, status, reason: reason ? String(reason).slice(0, 120) : undefined }); };
      await Promise.all((r.subs || []).map(async (s) => {
        try {
          if (s.endpoint.startsWith(APNS_PREFIX)) { const a = await sendApns(s.endpoint.slice(APNS_PREFIX.length), r.title, r.body || "", url, tag); note(s, a.ok, a.status, a.ok ? undefined : (a.reason || "apns refused")); if (a.ok) sent++; else { failed++; if (a.dead) dead.push(s.endpoint); } return; }
          if (s.endpoint.startsWith(FCM_PREFIX)) { const f = await sendFcm(s.endpoint.slice(FCM_PREFIX.length), r.title, r.body || "", url, tag, s.p256dh === "fcm2", { rk: s.rk, ack: ACK_URL, label: r.label }); note(s, f.ok, f.status, f.detail ? `${f.reason}: ${f.detail}` : f.reason); if (f.ok) sent++; else { failed++; if (f.dead) dead.push(s.endpoint); } return; }
          if (!webReady) { failed++; note(s, false, 0, webWhy); return; }
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high", topic: tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) });
          sent++; note(s, true);
        } catch (e) { failed++; const st = (e as { statusCode?: number })?.statusCode; note(s, false, st, "web push " + (st || "error")); if (st === 404 || st === 410) dead.push(s.endpoint); }
      }));
      return { id: r.id, targeted: (r.subs || []).length, sent, failed, dead, subs };
    }));
    await rpc("svc_push_done", { p_secret: secret, p_results: results });
    return json({ ok: true, rows: rows.length, results: results.map(({ id, targeted, sent, failed }) => ({ id, targeted, sent, failed })) });
  } catch (e) { return json({ error: String((e as Error)?.message ?? e) }, 500); }
});
