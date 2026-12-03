// seo-pull — read-only search + analytics data for the SEO loop (Claude/Cowork sessions).
// Auth: Supabase gateway key (verify_jwt) + X-SEO-KEY header whose SHA-256 must match
// TOKEN_HASH below. Everything here only READS; nothing writes to Google, Bing or the DB.
//
// v4 (2026-08-28): token rotated. The v4 token is stored IN FULL in project memory
// (seo_measurement.md). If you rotate it again, write the whole thing down there.
//
// v14 (2026-12-03): three sources behind one door, chosen by `source`:
//   gsc  (default) — Search Console searchAnalytics. Old callers unchanged. New optional:
//                    startDate/endDate (explicit window), startRow (page past 1000 rows),
//                    rowLimit up to 25000, searchType, dimensionFilterGroups.
//   ga4            — GA4 Data API runReport ONLY (GA4_PROPERTY_ID + same GOOGLE_SA_KEY,
//                    analytics.readonly scope). Body passes through as `report`.
//   bing           — Bing Webmaster API, GET-only methods on an allowlist. Key lives in the
//                    BING_WMT_KEY secret (the owner sets it; it is never in this file or a chat).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const TOKEN_HASH = "3df71b12792c54a53d15386e3c38076443b4209306738ef0f975052d9f05a53f";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-seo-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const BING_METHODS = new Set([
  "GetQueryStats", "GetPageStats", "GetRankAndTrafficStats", "GetPageQueryStats", "GetQueryPageStats",
  "GetQueryPageDetailStats", "GetCrawlStats", "GetCrawlIssues", "GetLinkCounts", "GetUrlLinks",
  "GetKeywordStats", "GetRelatedKeywords", "GetUserSites",
]);
const BING_PASS = ["query", "page", "url", "q", "country", "language", "startDate", "endDate", "link", "page_index"];

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const b64urlStr = (str: string) => b64url(new TextEncoder().encode(str));
function pemToDer(pem: string): Uint8Array {
  const body = pem.replace(/-----BEGIN [^-]+-----/, "").replace(/-----END [^-]+-----/, "").replace(/\s+/g, "");
  const bin = atob(body); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function getAccessToken(sa: { client_email: string; private_key: string }, scope: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64urlStr(JSON.stringify({ iss: sa.client_email, scope, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const signingInput = `${header}.${claim}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  const jwt = `${signingInput}.${b64url(sig)}`;
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}` });
  const data = await res.json();
  if (!data.access_token) throw new Error("token_error:" + (data.error_description || data.error || "unknown"));
  return data.access_token as string;
}
async function query(token: string, site: string, body: unknown) {
  const res = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
    { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error("gsc_query_" + res.status + ":" + (await res.text()).slice(0, 200));
  return await res.json();
}
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const isYmd = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

async function ga4(sa: any, params: any) {
  const prop = Deno.env.get("GA4_PROPERTY_ID");
  if (!prop) return json({ connected: false, source: "ga4", reason: "no_property_id" });
  const token = await getAccessToken(sa, "https://www.googleapis.com/auth/analytics.readonly");
  const report = params.report && typeof params.report === "object" ? params.report : {};
  const days = Math.min(Math.max(Number(params.days) || 28, 1), 540);
  const body = {
    dateRanges: report.dateRanges || [{ startDate: `${days}daysAgo`, endDate: "yesterday" }],
    dimensions: report.dimensions || [{ name: "sessionDefaultChannelGroup" }],
    metrics: report.metrics || [{ name: "sessions" }, { name: "engagedSessions" }, { name: "keyEvents" }],
    ...(report.dimensionFilter ? { dimensionFilter: report.dimensionFilter } : {}),
    ...(report.metricFilter ? { metricFilter: report.metricFilter } : {}),
    ...(report.orderBys ? { orderBys: report.orderBys } : {}),
    limit: Math.min(Math.max(Number(report.limit) || 1000, 1), 10000),
  };
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`,
    { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) return json({ connected: false, source: "ga4", reason: "ga4_" + res.status, detail: (await res.text()).slice(0, 300) });
  return json({ connected: true, source: "ga4", request: body, ...(await res.json()) });
}

async function bing(params: any) {
  const key = Deno.env.get("BING_WMT_KEY");
  if (!key) return json({ connected: false, source: "bing", reason: "no_key" });
  const method = String(params.method || "GetQueryStats");
  if (!BING_METHODS.has(method)) return json({ connected: false, source: "bing", reason: "method_not_allowed", allowed: [...BING_METHODS] });
  const site = Deno.env.get("BING_SITE_URL") || "https://loadboot.com/";
  const u = new URL(`https://ssl.bing.com/webmaster/api.svc/json/${method}`);
  if (method !== "GetUserSites") u.searchParams.set("siteUrl", site);
  for (const k of BING_PASS) if (params[k] != null) u.searchParams.set(k, String(params[k]));
  u.searchParams.set("apikey", key);
  const res = await fetch(u.toString(), { headers: { Accept: "application/json" } });
  const text = await res.text();
  if (!res.ok) return json({ connected: false, source: "bing", reason: "bing_" + res.status, detail: text.slice(0, 300) });
  let data: any; try { data = JSON.parse(text); } catch { data = text; }
  return json({ connected: true, source: "bing", method, site, data: data?.d ?? data });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const provided = req.headers.get("x-seo-key") || "";
    const hex = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(provided)))).map(b => b.toString(16).padStart(2, "0")).join("");
    if (hex !== TOKEN_HASH) return json({ error: "not authorized" }, 403);

    const params = await req.json().catch(() => ({}));
    const source = String(params.source || "gsc");
    if (source === "bing") return await bing(params);

    const keyRaw = Deno.env.get("GOOGLE_SA_KEY");
    if (!keyRaw) return json({ connected: false, reason: "no_key" });
    const sa = JSON.parse(keyRaw);
    if (source === "ga4") return await ga4(sa, params);
    if (source !== "gsc") return json({ connected: false, reason: "unknown_source" }, 400);

    const days = Math.min(Math.max(Number(params.days) || 28, 1), 480);
    const end = isYmd(params.endDate) ? new Date(params.endDate + "T00:00:00Z") : new Date(Date.now() - 2 * 864e5);
    const start = isYmd(params.startDate) ? new Date(params.startDate + "T00:00:00Z") : new Date(end.getTime() - days * 864e5);
    const range = { startDate: ymd(start), endDate: ymd(end) };
    const token = await getAccessToken(sa, "https://www.googleapis.com/auth/webmasters.readonly");
    const site = Deno.env.get("GSC_SITE_URL") || "sc-domain:loadboot.com";

    if (params.dimensions) {
      // raw passthrough for custom pulls (e.g. ["query","page"]); page past 1000 rows with startRow
      const rowLimit = Math.min(Math.max(Number(params.rowLimit) || 100, 1), 25000);
      const body: Record<string, unknown> = { ...range, dimensions: params.dimensions, rowLimit, startRow: Math.max(Number(params.startRow) || 0, 0) };
      if (params.searchType) body.type = String(params.searchType);
      if (Array.isArray(params.dimensionFilterGroups)) body.dimensionFilterGroups = params.dimensionFilterGroups;
      if (params.dataState) body.dataState = String(params.dataState);
      const r = await query(token, site, body);
      return json({ connected: true, site, range, rows: r.rows || [] });
    }

    const rowLimit = Math.min(Math.max(Number(params.rowLimit) || 100, 1), 1000);
    const [totalsR, queriesR, pagesR, qpR] = await Promise.all([
      query(token, site, { ...range, dimensions: [] }),
      query(token, site, { ...range, dimensions: ["query"], rowLimit }),
      query(token, site, { ...range, dimensions: ["page"], rowLimit: 50 }),
      query(token, site, { ...range, dimensions: ["query", "page"], rowLimit: Math.min(rowLimit * 2, 1000) }),
    ]);
    const norm = (r: any) => ({ keys: r.keys || [], clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 });
    const totRow = (totalsR.rows || [])[0] || {};
    return json({
      connected: true, site, range,
      totals: { clicks: totRow.clicks || 0, impressions: totRow.impressions || 0, ctr: totRow.ctr || 0, position: totRow.position || 0 },
      queries: (queriesR.rows || []).map(norm),
      pages: (pagesR.rows || []).map(norm),
      query_pages: (qpR.rows || []).map(norm),
    });
  } catch (e) {
    return json({ connected: false, reason: "error", detail: String(e instanceof Error ? e.message : e).slice(0, 200) }, 200);
  }
});
