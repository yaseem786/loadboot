import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Anthropic from "npm:@anthropic-ai/sdk";

// thread-translate v1 (bl_ui_0650, 11 Dec 2026): "🌐 Translate" under a dispatcher-thread message.
// POST { message_id, lang } with the user's own JWT →
//   { ok: true, text, src, cached } | { ok: false, error }
// The read check, the language check and the daily cap live in Postgres (thread_translate_source, called with the
// caller's JWT); a translation is kept per (message, language) by thread_translate_store (service role), so each
// message is sent to Claude at most once per language. Secret: ANTHROPIC_API_KEY (same as load-mail / brain).

const MODEL = "claude-haiku-5-5";
const LANGS: Record<string, string> = {
  "en": "English",
  "pa": "Punjabi, written in Gurmukhi script",
  "ur-Latn": "Roman Urdu (Urdu written in English letters, the way Pakistanis text on WhatsApp)",
  "ur": "Urdu, written in Urdu (Nastaliq/Arabic) script",
  "hi": "Hindi, written in Devanagari script",
  "es": "Spanish",
  "ru": "Russian",
  "uk": "Ukrainian",
  "uz": "Uzbek, written in Latin script",
};
const SCHEMA = {
  type: "object",
  properties: {
    src_lang: { type: "string", description: "The language the message is written in, as an English name (e.g. \"English\", \"Punjabi\", \"Roman Urdu\")." },
    same: { type: "boolean", description: "true if the message is already written in the target language." },
    text: { type: "string", description: "The translation." },
  },
  required: ["src_lang", "same", "text"],
  additionalProperties: false,
};

function corsFor(req: Request) {
  const reqHdr = req.headers.get("access-control-request-headers");
  return { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": reqHdr || "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
}
async function rpc(name: string, args: unknown, auth: string, apikey: string) {
  const res = await fetch((Deno.env.get("SUPABASE_URL") || "") + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { "Content-Type": "application/json", "apikey": apikey, "Authorization": auth }, body: JSON.stringify(args),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body && (body.message || body.error)) || ("rpc " + name + " failed: " + res.status));
  return body;
}

function prompt(text: string, lang: string) {
  return `You translate chat messages between a US trucking carrier (truck owners and drivers) and their freight dispatcher.
Translate the message below into ${LANGS[lang]}.
- Keep the meaning and the tone; plain, everyday words a truck driver uses.
- Keep as they are: numbers, money, dates, times, addresses, city/state names, load/PO/MC/DOT numbers, phone numbers, links, emojis.
- Trucking words that drivers normally say in English (load, pickup, delivery, BOL, POD, rate con, lumper, detention, reefer, dry van, ETA) may stay in English.
- If the message is already in ${LANGS[lang]}, set "same" to true and return it unchanged.
- Return only the translation in "text": no notes, no quotes.

<message>
${text}
</message>`;
}

Deno.serve(async (req: Request) => {
  const cors = corsFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const out = (obj: unknown) => new Response(JSON.stringify(obj), { status: 200, headers: { "Content-Type": "application/json", ...cors } });
  if (req.method !== "POST") return out({ ok: false, error: "POST only" });
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return out({ ok: false, error: "sign in again" });
  const apikey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  const body = await req.json().catch(() => ({}));
  const id = String(body.message_id || "");
  const lang = String(body.lang || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return out({ ok: false, error: "message_id required" });
  if (!LANGS[lang]) return out({ ok: false, error: "unknown language" });

  let src: any;
  try { src = await rpc("thread_translate_source", { p_message: id, p_lang: lang }, auth, apikey); }
  catch (e) { return out({ ok: false, error: String((e as Error).message || e) }); }
  if (!src || src.error) return out({ ok: false, error: (src && src.error) || "not found" });
  if (src.cached) return out({ ok: true, text: src.cached.text, src: src.cached.src, cached: true });

  const key = Deno.env.get("ANTHROPIC_API_KEY") || "";
  if (!key) return out({ ok: false, error: "Translation is not set up yet." });
  const client = new Anthropic({ apiKey: key, timeout: 30_000, maxRetries: 1 });
  let res: any;
  try {
    res = await client.messages.create({
      model: MODEL, max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content: prompt(String(src.body), lang) }],
    } as any);
  } catch (e) {
    console.error("thread-translate: claude failed", (e as Error).message);
    return out({ ok: false, error: "Could not translate right now. Try again." });
  }
  if (res.stop_reason === "refusal") return out({ ok: false, error: "This message cannot be translated." });
  if (res.stop_reason === "max_tokens") return out({ ok: false, error: "This message is too long to translate." });
  const raw = (res.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  let j: any = null;
  try { j = JSON.parse(raw); } catch { /* below */ }
  const text = j && typeof j.text === "string" ? j.text.trim() : "";
  if (!text) return out({ ok: false, error: "Could not translate right now. Try again." });
  const from = j.same ? LANGS[lang].split(",")[0].split(" (")[0] : String(j.src_lang || "").slice(0, 40);

  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { await rpc("thread_translate_store", { p_message: id, p_lang: lang, p_text: text, p_src: from, p_model: res.model || MODEL, p_user: src.user }, "Bearer " + svc, svc); }
  catch (e) { console.error("thread-translate: store failed", (e as Error).message); }
  const u = res.usage || {};
  console.log(JSON.stringify({ fn: "thread-translate", lang, in: u.input_tokens, out: u.output_tokens, model: res.model }));
  return out({ ok: true, text, src: from, same: !!j.same, cached: false });
});
