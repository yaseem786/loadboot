import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// thread-guard-scan v1 (bl_disp_0647, 10 Dec 2026) — the conduct guard for PHOTOS, PDFs and VOICE NOTES in the
// dispatcher thread. Postgres holds a guarded dispatcher's message with attachments (guard_hold = 'pending') and kicks
// this function through pg_net with header x-guard-secret. verify_jwt = false: the secret is checked inside
// public.svc_thread_guard_claim / _done (it lives only in app_private.thread_guard_config); both are service_role only.
//
//   photos / PDFs -> Gemini: every visible word + a verdict against the conduct rule (business paperwork is fine)
//   voice notes   -> Telnyx speech-to-text (deepgram nova-3, whisper fallback), then the transcript through Gemini
// The extracted text is ALSO run through contact_guard_reason in Postgres - the same rules as typed text.
// Anything that cannot be read is reported p_ok=false: Postgres releases it and files an 'unscanned' row for staff.
// Body: { id }  ->  { ok, result }

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const TELNYX_KEY = Deno.env.get("TELNYX_API_KEY") || "";
// same chain as doc-precheck v7 (models seen answering on 6 Dec 2026)
const MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"];
const THINK_OFF = /^gemini-(2\.5-|3\.1-flash-lite)/;

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const rpc = async (fn: string, body: unknown) => {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: SERVICE, Authorization: `Bearer ${SERVICE}` }, body: JSON.stringify(body),
  });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return { error: `${fn} ${r.status}: ${t.slice(0, 200)}` }; }
};

const RULE = `You check messages a freight DISPATCHER sends to a trucking CARRIER inside the LoadBoot app.
LoadBoot's conduct rule: the dispatcher must NOT (a) share or ask for a personal phone number, personal WhatsApp,
personal email, social-media handle, a QR code to a chat app, or any other way to talk outside LoadBoot, or suggest
dealing or being paid outside LoadBoot (Zelle, Cash App, "pay me directly"...); (b) ask or volunteer personal /
protected matters (religion, nationality, ethnicity, age, marriage...).
ALLOWED and normal: freight paperwork - rate confirmations, bills of lading, PODs, invoices, lumper receipts, load
details, maps, truck/trailer photos - INCLUDING the broker's, shipper's or receiver's phone numbers and emails printed
on them. LoadBoot's own numbers (+1 815-365-1168 and any "LoadBoot" line) are always allowed.`;

function b64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function gemini(parts: unknown[], deadline: number): Promise<{ ok: boolean; out?: any; err?: string }> {
  if (!GEMINI_KEY) return { ok: false, err: "no GEMINI_API_KEY" };
  let last = "";
  for (const m of MODELS) {
    const left = deadline - Date.now();
    if (left < 4000) return { ok: false, err: "deadline " + last };
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), Math.min(20_000, left));
    try {
      const gc = { temperature: 0, maxOutputTokens: 2048, responseMimeType: "application/json", ...(THINK_OFF.test(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${GEMINI_KEY}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts }], generationConfig: gc }), signal: ctrl.signal,
      });
      if (!r.ok) { last = `${m}:${r.status}`; if (r.status === 401 || r.status === 403) break; continue; }
      const d = await r.json();
      const txt = (d?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || "").join("");
      try { return { ok: true, out: JSON.parse(txt) }; } catch { last = `${m}:unparseable`; }
    } catch (e) { last = `${m}:${ctrl.signal.aborted ? "abort" : String(e).replace(/key=[^&\s)"']+/g, "key=***").slice(0, 80)}`; }
    finally { clearTimeout(tm); }
  }
  return { ok: false, err: last || "no model answered" };
}

const ASK_JSON = `Answer ONLY with JSON: {"text": "<every word, number, email, handle and link you can read or hear, verbatim; empty string if none>", "verdict": "ok" | "contact" | "personal", "reason": "<one short sentence, empty when ok>"}`;

async function scanFile(path: string, kind: string, mime: string, deadline: number): Promise<{ ok: boolean; text: string; verdict?: string; reason?: string; err?: string }> {
  const dl = await fetch(`${SUPABASE_URL}/storage/v1/object/thread-media/${path.split("/").map(encodeURIComponent).join("/")}`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  });
  if (!dl.ok) return { ok: false, text: "", err: `download ${dl.status}` };
  const buf = await dl.arrayBuffer();

  if (kind === "audio") {
    if (!TELNYX_KEY) return { ok: false, text: "", err: "no TELNYX_API_KEY" };
    const ext = mime.includes("ogg") ? "ogg" : mime.includes("webm") ? "webm" : mime.includes("wav") ? "wav" : mime.includes("mpeg") ? "mp3" : "m4a";
    let transcript = ""; let terr = "";
    for (const a of [{ model: "deepgram/nova-3", language: "multi" }, { model: "openai/whisper-large-v3-turbo" }] as Array<{ model: string; language?: string }>) {
      const f = new FormData();
      f.append("model", a.model); f.append("file", new File([buf], "voice." + ext, { type: mime || "audio/mp4" }));
      if (a.language) f.append("language", a.language);
      const r = await fetch("https://api.telnyx.com/v2/ai/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${TELNYX_KEY}` }, body: f });
      const t = await r.text();
      if (r.ok) { try { transcript = String(JSON.parse(t)?.text || ""); terr = ""; break; } catch { terr = "bad json"; } }
      else terr += `${a.model}:${r.status} `;
    }
    if (terr && !transcript) return { ok: false, text: "", err: "transcription " + terr.trim() };
    if (!transcript.trim()) return { ok: true, text: "", verdict: "ok" };
    // the typed-text rules run in Postgres on the transcript whatever happens here; the AI adds the spoken-word cases
    const g = await gemini([{ text: `${RULE}\n\nThis is the transcript of a VOICE NOTE the dispatcher sent:\n"""${transcript.slice(0, 6000)}"""\n\n${ASK_JSON}` }], deadline);
    return { ok: true, text: transcript, verdict: g.ok ? String(g.out?.verdict || "ok") : "ok", reason: g.ok ? String(g.out?.reason || "") : "" };
  }

  // photos and PDFs (kind image / file)
  const m = mime || (kind === "image" ? "image/jpeg" : "application/pdf");
  if (!/^image\/|^application\/pdf$/.test(m)) return { ok: false, text: "", err: "unsupported type " + m };
  const g = await gemini([{ text: `${RULE}\n\nThe dispatcher sent this ${kind === "image" ? "PHOTO" : "DOCUMENT"}.\n${ASK_JSON}` }, { inline_data: { mime_type: m, data: b64(buf) } }], deadline);
  if (!g.ok) return { ok: false, text: "", err: "ai " + g.err };
  return { ok: true, text: String(g.out?.text || ""), verdict: String(g.out?.verdict || "ok"), reason: String(g.out?.reason || "") };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const secret = req.headers.get("x-guard-secret") || "";
  if (!secret) return json({ error: "forbidden" }, 403);
  const { id } = await req.json().catch(() => ({ id: null }));
  if (!id) return json({ error: "id required" }, 400);

  const c = await rpc("svc_thread_guard_claim", { p_secret: secret, p_id: id });
  if (c?.error) return json({ error: c.error }, c.error === "forbidden" ? 403 : 400);
  if (c?.skip) return json({ ok: true, skip: true });

  const deadline = Date.now() + 100_000;
  const texts: string[] = []; const errs: string[] = [];
  let verdict = "ok"; let reason = "";
  for (const a of (Array.isArray(c.attachments) ? c.attachments : [])) {
    try {
      const r = await scanFile(String(a.path || ""), String(a.kind || "file"), String(a.mime || ""), deadline);
      if (r.text) texts.push(r.text);
      if (!r.ok) errs.push(`${a.kind}: ${r.err}`);
      if (r.verdict === "contact" || r.verdict === "personal") { if (verdict === "ok") { verdict = r.verdict; reason = r.reason || ""; } }
    } catch (e) { errs.push(`${a.kind}: ${String((e as Error)?.message || e).slice(0, 120)}`); }
  }
  // the caption is checked too: it was already checked as typed text by a1_contact_guard, but text + photo together can say more
  const all = [c.body || "", ...texts].filter((x) => x && x.trim()).join("\n");
  const done = await rpc("svc_thread_guard_done", {
    p_secret: secret, p_id: id, p_text: all || null, p_ai_verdict: verdict, p_ai_reason: reason,
    p_ok: errs.length === 0, p_note: errs.length ? errs.join("; ").slice(0, 280) : null,
  });
  return json({ ok: !done?.error, result: done?.result ?? done?.error, errors: errs });
});
