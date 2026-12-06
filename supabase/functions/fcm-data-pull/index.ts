import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { googleAuth } from "../_shared/fcm.ts";

// fcm-data-pull (bl_comm_0632) — once a day, Google's own delivery numbers for the Android apps into
// app_private.fcm_delivery_stats (Command Center → Push health). FCM Data API v1beta1:
//   GET https://fcmdata.googleapis.com/v1beta1/projects/{project}/androidApps/{appId}/deliveryData   (scope cloud-platform)
// Per Google's docs: 7 days of history, delayed by up to 5 days, small volumes rounded or left out ("privacy threshold"),
// split per analytics label (push-worker sets one per kind of notice). Fields kept as Google sends them:
// messageOutcomePercents {delivered, pending, collapsed, droppedTooManyPendingMessages, droppedAppForceStopped,
// droppedDeviceInactive, droppedTtlExpired}, deliveryPerformancePercents {deliveredNoDelay, delayedDeviceOffline,
// delayedDeviceDoze, delayedMessageThrottled, delayedUserStopped}, messageInsightPercents {priorityLowered}, ...
// App ids come from app_private.fcm_apps. Auth: header x-push-secret (same secret as push-worker), checked in the DB.
// Uses the FCM_SERVICE_ACCOUNT secret; if that account lacks access to this API, Google answers 403 and the reason
// is returned (nothing is written).
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  try {
    const secret = req.headers.get("x-push-secret") || "";
    if (!secret) return json({ error: "forbidden" }, 403);
    const URL_ = Deno.env.get("SUPABASE_URL") ?? ""; const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const rpc = (fn: string, body: unknown) => fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const ar = await rpc("svc_fcm_apps", { p_secret: secret });
    if (!ar.ok) return json({ error: "forbidden" }, 403);
    const apps = (await ar.json()) as string[];
    const g = await googleAuth("https://www.googleapis.com/auth/cloud-platform");
    if (!g) return json({ ok: false, reason: "FCM_SERVICE_ACCOUNT not set" });
    const rows: unknown[] = []; const errors: Record<string, string> = {};
    for (const app of apps) {
      let page = "";
      for (let i = 0; i < 10; i++) {
        const u = `https://fcmdata.googleapis.com/v1beta1/projects/${g.project}/androidApps/${encodeURIComponent(app)}/deliveryData?pageSize=10000${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`;
        const r = await fetch(u, { headers: { authorization: `Bearer ${g.token}` } });
        if (!r.ok) {
          let m = ""; try { const j = await r.json() as { error?: { status?: string; message?: string } }; m = `${j.error?.status || ""} ${j.error?.message || ""}`.trim(); } catch { /* */ }
          errors[app] = `${r.status} ${m}`.slice(0, 300); break;
        }
        const j = await r.json() as { androidDeliveryData?: unknown[]; nextPageToken?: string };
        rows.push(...(j.androidDeliveryData || []));
        if (!j.nextPageToken) break;
        page = j.nextPageToken;
      }
    }
    const sr = await rpc("svc_fcm_stats_save", { p_secret: secret, p_rows: rows, p_errors: errors });
    const saved = sr.ok ? await sr.json() : { error: sr.status };
    return json({ ok: true, apps: apps.length, rows: rows.length, saved, errors });
  } catch (e) { return json({ error: String((e as Error)?.message ?? e) }, 500); }
});
