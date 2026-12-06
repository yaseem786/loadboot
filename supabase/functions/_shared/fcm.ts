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
let _tok: { token: string; exp: number } | null = null;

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
// OAuth2 JWT-bearer grant; Google's access token lasts an hour, reused for 50 minutes.
async function accessToken(a: Sa): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (_tok && _tok.exp > now) return _tok.token;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(a.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claims}`)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claims}.${b64url(sig)}` }),
  });
  if (!r.ok) throw new Error(`fcm oauth ${r.status}`);
  const j = await r.json() as { access_token: string };
  _tok = { token: j.access_token, exp: now + 50 * 60 };
  return j.access_token;
}

// chat = the phone runs a build with the lb-push module (mobile/modules/lb-push; the app saves it with p256dh 'fcm2').
// Such a phone gets a DATA-ONLY message and draws it itself: chat style, LoadBoot logo on the left. Keys lb_title /
// lb_body on purpose — expo-notifications would draw a data message with `title` / `message` a second time.
// Every other phone keeps the plain `notification` payload, so an older build never loses a push.
export async function sendFcm(token: string, title: string, body: string, url: string, tag: string, chat = false): Promise<{ ok: boolean; dead: boolean; status: number; reason?: string }> {
  const a = sa();
  if (!a) return { ok: false, dead: false, status: 0, reason: "FCM not configured" };
  let at = "";
  try { at = await accessToken(a); } catch (e) { const m = String((e as Error)?.message ?? e); console.warn("[fcm] no access token:", m); return { ok: false, dead: false, status: 0, reason: m }; }
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${at}`, "content-type": "application/json" },
    body: JSON.stringify({ message: chat
      ? { token, data: { lb_style: "chat", lb_title: title.slice(0, 200), lb_body: body.slice(0, 1500), url, tag }, android: { priority: "high", collapse_key: tag.slice(0, 64) } }
      : { token, notification: { title, body }, data: { url, tag }, android: { priority: "high", collapse_key: tag.slice(0, 64), notification: { channel_id: "default" } } } }),
  });
  if (r.ok) return { ok: true, dead: false, status: r.status };
  let reason = ""; try { const j = await r.json() as { error?: { status?: string; details?: { errorCode?: string }[] } }; reason = j.error?.details?.find((d) => d.errorCode)?.errorCode || j.error?.status || ""; } catch { /* no body */ }
  if (r.status === 401) _tok = null;
  console.warn("[fcm] send refused:", r.status, reason); // never the token or the key
  // UNREGISTERED (404): the app was removed or the token replaced — the row is dead.
  return { ok: false, dead: r.status === 404 || reason === "UNREGISTERED", status: r.status, reason };
}
