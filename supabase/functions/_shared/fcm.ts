// Firebase Cloud Messaging (HTTP v1) for the native Android app. A device is stored in
// app_private.push_subscriptions as endpoint 'fcm:<token>' (mobile/src/lib/push.ts; p256dh 'fcm2' = chat-style build), next to the
// browser (https://…) and iOS-shell ('apns:<token>') rows. Used by push-worker and push-send.
//
// Secret (Supabase → Edge Functions → Secrets):
//   FCM_SERVICE_ACCOUNT — the whole service-account JSON file from Firebase Console → Project settings
//                         → Service accounts → "Generate new private key". Never commit that file.
export const FCM_PREFIX = "fcm:";

type Sa = { project_id: string; client_email: string; private_key: string };
let _sa: Sa | null | undefined;
const _tok = new Map<string, { token: string; exp: number }>();

function sa(): Sa | null {
  if (_sa !== undefined) return _sa;
  try {
    const j = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT") || "");
    _sa = j && j.project_id && j.client_email && j.private_key ? j as Sa : null;
  } catch { _sa = null; }
  return _sa;
}
const b64url = (b: Uint8Array | string) =>
  (typeof b === "string" ? btoa(b) : btoa(String.fromCharCode(...b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function pemToDer(pem: string): ArrayBuffer {
  const raw = atob(pem.replace(/\\n/g, "\n").replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, ""));
  const out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out.buffer;
}
// OAuth2 JWT-bearer grant; Google's access token lasts an hour, reused for 50 minutes (one per scope).
const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
async function accessToken(a: Sa, scope = FCM_SCOPE): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const hit = _tok.get(scope);
  if (hit && hit.exp > now) return hit.token;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(a.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: a.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claims}`)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claims}.${b64url(sig)}` }),
  });
  if (!r.ok) throw new Error(`google oauth ${r.status}`);
  const j = await r.json() as { access_token: string };
  _tok.set(scope, { token: j.access_token, exp: now + 50 * 60 });
  return j.access_token;
}

/** The service account's project + a token for another Google API (fcm-data-pull: cloud-platform scope). */
export async function googleAuth(scope: string): Promise<{ project: string; token: string } | null> {
  const a = sa();
  if (!a) return null;
  return { project: a.project_id, token: await accessToken(a, scope) };
}

// chat = the phone runs a build with the lb-push module (mobile/modules/lb-push; the app saves it with p256dh 'fcm2').
// Such a phone gets a DATA-ONLY message and draws it itself: chat style, LoadBoot logo on the left. Keys lb_title /
// lb_body on purpose — expo-notifications would draw a data message with `title` / `message` a second time.
// Every other phone keeps the plain `notification` payload, so an older build never loses a push.
// receipt (bl_comm_0632): rk = this device's receipt key, ack = the push-ack URL. A chat-style build posts rk back the moment
// the message arrives, app open or closed (modules/lb-push LbMessagingService). label = FCM analytics label, so the FCM
// Data API (fcm-data-pull) splits its daily numbers per kind of notice. ^[a-zA-Z0-9-_.~%]{1,50}$
export type Receipt = { rk?: string; ack?: string; label?: string };
export async function sendFcm(token: string, title: string, body: string, url: string, tag: string, chat = false, rc: Receipt = {}): Promise<{ ok: boolean; dead: boolean; status: number; reason?: string; detail?: string }> {
  const a = sa();
  if (!a) return { ok: false, dead: false, status: 0, reason: "FCM not configured" };
  let at = "";
  try { at = await accessToken(a); } catch (e) { const m = String((e as Error)?.message ?? e); console.warn("[fcm] no access token:", m); return { ok: false, dead: false, status: 0, reason: m }; }
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${at}`, "content-type": "application/json" },
    body: JSON.stringify({ message: {
      ...(chat
        ? { token, data: { lb_style: "chat", lb_title: title.slice(0, 200), lb_body: body.slice(0, 1500), url, tag, ...(rc.rk && rc.ack ? { lb_rk: rc.rk, lb_ack: rc.ack } : {}) }, android: { priority: "high", collapse_key: tag.slice(0, 64) } }
        : { token, notification: { title, body }, data: { url, tag, ...(rc.rk ? { lb_rk: rc.rk } : {}) }, android: { priority: "high", collapse_key: tag.slice(0, 64), notification: { channel_id: "default" } } }),
      ...(rc.label && /^[a-zA-Z0-9\-_.~%]{1,50}$/.test(rc.label) ? { fcm_options: { analytics_label: rc.label } } : {}),
    } }),
  });
  if (r.ok) return { ok: true, dead: false, status: r.status };
  let reason = "", detail = "";
  try {
    const j = await r.json() as { error?: { status?: string; message?: string; details?: { errorCode?: string }[] } };
    reason = j.error?.details?.find((d) => d.errorCode)?.errorCode || j.error?.status || "";
    detail = (j.error?.message || "").slice(0, 100); // Google's sentence, e.g. "The registration token is not a valid FCM registration token"
  } catch { /* no body */ }
  if (r.status === 401) _tok.delete(FCM_SCOPE);
  console.warn("[fcm] send refused:", r.status, reason); // never the token or the key
  // UNREGISTERED (404): the app was removed or the token replaced — the row is dead.
  return { ok: false, dead: r.status === 404 || reason === "UNREGISTERED", status: r.status, reason, detail };
}
