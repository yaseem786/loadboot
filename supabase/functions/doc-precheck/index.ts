// doc-precheck v9 — instant ADVISORY AI pre-check for the carrier portal's document upload.
// Same strict checklists as lc-doc-check, but authenticated with the carrier's own session JWT
// (no visitor key, no storage write — the portal's normal upload flow handles storage).
// Verdict is ADVISORY ONLY: the UI may warn/redirect the carrier, staff verification stays final.
//
// v5 (audit F31, 2026-09-05): source is now in the repo (supabase/functions/doc-precheck/index.ts — prod v3 and
//     staging v4 were byte-identical and lived only in the dashboard). Adds server-side PDF FORENSICS, the EZHAUL
//     recipe: count %%EOF markers and /Prev xref chains (incremental updates = saved again after it was produced),
//     compare /ModDate with /CreationDate, and name the /Producer. Results go to verdict.fields.pdf_forensics and,
//     for insurance/authority/NOA PDFs, add a WARNING issue when the file shows post-issue edits. Never flips a
//     verdict to reject on forensics alone — a re-saved PDF is suspicious, not proof. The carrier portal now stores
//     the whole verdict on the documents row (bl_cmp_0325), so the reviewer sees this too.
// v6 (bl_doc_0539, 11 Oct 2026 — item O.1): prod showed 4 real verdicts on ~28 eligible uploads since the client began
//     saving them (30 Sep). Proven cause: gemini-2.5-flash with default thinking took 11–35 s per call (every request boots
//     a fresh worker, so WORKING_MODEL never sticks), the portal aborts at 45 s and then saved NOTHING (three uploads on
//     10 Oct landed exactly 45 s after their POST booted); and when thinking ate the 1,400-token budget the JSON came back
//     truncated and was reported as ai:true + verdict "queued", which CC painted green. Now: thinking off on 2.5 models,
//     JSON response mode, 20 s per model and a 38 s total budget (answers before the portal gives up), and every
//     non-answer is an explicit failure: ai:false, verdict "unchecked", ai_status timeout|error|unparseable|no_key.
//     O.2 (same day): the AI also names what the file IS (detected_type + detected_confidence); when that differs from
//     the slot it was uploaded to, verdict.wrong_slot=true (T Strick / O&O Murray, 9–10 Oct: an MC certificate in the
//     COI slot, a COI in the authority and bank-check slots). Slots without a checklist (bank_check, mcs150, hazmat…)
//     get a cheap detect-only call (b.detect_only) that returns verdict "detected" — never a pass/reject.
// v3: the holder is quoted as the finished four-line block an agent can retype verbatim.
// v2: every certificate-holder instruction now carries LoadBoot's FULL legal name and address.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// v9 (bl_comp_0666, 14 Dec 2026): new slot "insurance_id_card" — the carrier's insurance ID cards / vehicle schedule,
//     uploaded from the ID-card popup so CC can add the VINs to coverage. Its checklist reads every VIN, the policy
//     number, insurer and dates. Every verdict's fields now also carry policy_number, effective_date and vins[] (the
//     COI too), so CC can match a card's policy against the approved certificate. VINs are cleaned here (17 chars,
//     no I/O/Q); the database checks them again before anything is saved.

// v8 (7 Dec 2026): CORS now allows x-client-info + x-lb-app. CC "Run AI check" calls through sb.functions.invoke, which
// sends both; the old list (authorization, apikey, content-type) made the browser drop the POST after the preflight, so
// every staff re-run failed with "Failed to send a request to the Edge Function" and never reached Gemini.
// v7 (6 Dec 2026): tested with the staging key that day — gemini-2.5-flash, -2.5-flash-lite, -2.0-flash and -2.0-flash-lite
//     all answer 404 "no longer available", and gemini-flash-latest answered 503 "high demand" or hung 20 s. That is
//     the whole outage (prod: 1 AI answer in 66 uploads since 2 Nov). Answered 200 that day: gemini-3.1-flash-lite
//     (0.7 s, takes thinkingBudget 0), gemini-3.5-flash-lite and gemini-flash-lite-latest (both 400 on thinkingBudget,
//     so they get no thinkingConfig). gemini-flash-latest stays last as a slow fallback.
const MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"];
// thinkingBudget 0 only where a model was seen to accept it; the others reject the field with a 400.
const THINK_OFF = /^gemini-(2\.5-|3\.1-flash-lite)/;
let WORKING_MODEL: string | null = null;
// What a file can be. The slot names match documents.type / compliance_requirements.doc_type.
const KINDS: Record<string, string> = {
  insurance: "ACORD 25 certificate of insurance (COI)", authority: "FMCSA operating authority (MC certificate / authority grant letter)",
  w9: "IRS Form W-9", noa: "factoring Notice of Assignment letter", bank_check: "voided check or bank account verification letter",
  mcs150: "MCS-150 biennial update form", boc3: "BOC-3 process-agent filing", hazmat_reg: "PHMSA hazmat registration certificate",
  hazmat_h: "driver's licence / CDL", agreement: "signed contract or agreement", rate_con: "rate confirmation", bol: "bill of lading",
  pod: "proof of delivery", insurance_id_card: "auto insurance ID card(s) or a policy vehicle schedule listing VINs", other: "anything else",
};
const KIND_LIST = Object.entries(KINDS).map(([k, v]) => `"${k}" = ${v}`).join("; ");
// a slot that legitimately holds another kind of file
const SAME_SLOT: Record<string, string[]> = { hazmat_coi: ["insurance"], insurance: [], insurance_id_card: ["insurance"], dispatch_agreement: ["agreement"], safety: ["authority", "mcs150", "other"] };
function slotCheck(v: any, slot: string) {
  const dt = String(v?.detected_type || "").toLowerCase().trim();
  v.detected_type = KINDS[dt] ? dt : (dt ? "other" : null);
  const conf = String(v?.detected_confidence || "").toLowerCase();
  v.detected_confidence = ["high", "medium", "low"].includes(conf) ? conf : null;
  v.slot = slot;
  v.wrong_slot = !!(v.detected_type && v.detected_type !== "other" && v.detected_type !== slot && slot !== "other"
    && !(SAME_SLOT[slot] || []).includes(v.detected_type) && v.detected_confidence !== "low");
}
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-lb-app", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// The one place the certificate holder is defined. Everything quotes this.
const HOLDER_NAME = "LoadBoot LLC";
const HOLDER_ADDRESS = "30 N Gould St, Ste N, Sheridan, WY 82801, United States";
// Exactly how the holder box must read, line for line. Agents type what they are
// given, so we give them the finished block and never a summary of it.
const HOLDER_LINES = "LoadBoot LLC\n30 N Gould St, Ste N\nSheridan, WY 82801\nUnited States";
const HOLDER_BLOCK = HOLDER_LINES;
const HOLDER_FIX = `Ask your insurance agent to issue a fresh certificate whose CERTIFICATE HOLDER box reads exactly:\n${HOLDER_LINES}\n\nCertificate holder only; we do not need to be added as an additional insured, so there should be no endorsement and no extra cost. Nothing else on the policy changes. It is free and usually takes the agent a few minutes.`;

const CHECKS: Record<string, string> = {
  insurance: `This should be a Certificate of Insurance (ACORD 25) for a US FOR-HIRE TRUCKING company being onboarded by LoadBoot (a dispatch platform). Verify EVERY item and extract the exact values you read as evidence:\n1) It IS an ACORD 25 COI (not a quote, binder, dec page, policy schedule, invoice or other doc).\n2) COMMERCIAL AUTO LIABILITY of at least $1,000,000 in the AUTOMOBILE LIABILITY section (combined single limit). GENERAL LIABILITY or umbrella NEVER counts as auto liability — GL-only certificates are a REJECT.\n3) MOTOR TRUCK CARGO coverage explicitly listed (cargo/inland-marine line), typically $100,000. No cargo line anywhere = REJECT.\n4) CERTIFICATE HOLDER box: it must name "${HOLDER_NAME}" at ${HOLDER_ADDRESS}. Judge the REJECT on the company NAME only — if the holder box names any other company, or is empty, that is a REJECT. If the name is right but the address is missing, abbreviated or slightly different, that is a WARNING, not a reject. Whenever you raise either, the fix must quote the full holder block, line for line:\n${HOLDER_BLOCK}\nExtract exactly who is listed.\n5) SCHEDULED VEHICLES: the certificate (or attached schedule) should list the trucks that will be dispatched, ideally with VINs. FMCSA shows this carrier operates {UNITS} power unit(s). If fewer vehicles are listed than {UNITS}, or none at all, flag it (warning if coverage says "any auto"/"all owned autos", REJECT if specific-vehicle coverage lists the wrong or too few trucks). Extract the vehicles/VINs you can read, and say plainly whether the policy is ANY AUTO or SCHEDULED AUTOS — the carrier can only be dispatched on vehicles the policy actually covers.\n6) Policy dates: expired = REJECT; expiring within 14 days of {TODAY} = warning. Extract EFF and EXP dates.\n7) Insured legal name vs expected "{NAME}": different entity = REJECT (ignore case/punctuation/LLC vs INC — but a misspelled company name IS a reject, e.g. an extra or missing letter).\n8) Producer/agent contact present; document legible.`,
  insurance_id_card: `These should be AUTO INSURANCE ID CARDS (one per vehicle, e.g. from the insurer's app) or a VEHICLE SCHEDULE page from the commercial auto policy, for "{NAME}", a US trucking company. LoadBoot uses them ONLY to learn which trucks (VINs) the policy covers. Check:\n1) It IS an insurance ID card or a policy vehicle schedule (a COI that lists VINs is acceptable too). A registration card, title, bill of sale, cab card or plain photo of a truck is NOT — that is a REJECT.\n2) Read EVERY VIN printed (17 characters each). Put them all in fields.vins. Never guess a character you cannot read: leave that VIN out and add a WARNING naming the truck.\n3) Policy number and insurer company name. Missing on the card = WARNING.\n4) Named insured vs expected "{NAME}": a different company = REJECT (ignore case/punctuation/LLC vs INC).\n5) Dates: expired before {TODAY} = REJECT. Extract EFF and EXP dates.\n6) FMCSA shows {UNITS} power unit(s). Fewer VINs than that is only a WARNING (say how many were read).\n7) Legible; a photo with a VIN cut off or blurred = WARNING for that VIN.`,
  w9: `This should be an IRS Form W-9 for "{NAME}" (or its owner). Check deeply: 1) it IS a W-9 (current revision); 2) Line 1 name filled AND consistent with the expected carrier/owner — a completely unrelated name = reject; 3) exactly ONE federal tax classification box checked (none or multiple = reject); 4) full address present (street + city/state/ZIP); 5) a TIN (SSN or EIN) is entered with the right digit pattern — do NOT transcribe it, note present/absent and whether it is SSN-format or EIN-format; 6) SIGNED and DATED — unsigned or undated = REJECT; 7) legible, no fields cut off.\nNote on a common trap: if Line 1 shows the LLC name but the classification ticked is "Individual/sole proprietor", that is a MISMATCH and a reject — a single-member LLC filing on the owner's SSN puts the OWNER'S legal name on Line 1 and the LLC on Line 2. Say which of the two corrections applies.`,
  authority: `This should be an FMCSA operating authority document (MC certificate / authority letter) for "{NAME}". Check deeply: 1) it IS an FMCSA authority document (not a UCR receipt, BOC-3, or insurance filing); 2) legal name matches expected "{NAME}" — different entity = REJECT; 3) MC/DOT numbers visible and matching expected MC {MC} / DOT {DOT} — mismatched numbers = REJECT; 4) authority TYPE and STATUS language present (common/contract, active/granted) — revoked or inactive language = REJECT; 5) legible and complete. Extract the names, numbers and status you read.`,
  noa: `This should be a factoring Notice of Assignment (NOA) letter for "{NAME}". Check: 1) it IS an NOA from a factoring company (names the factor, assigns accounts receivable, gives remit-to details); 2) the carrier name matches expected "{NAME}"; 3) the factor's remit-to details are present and legible — a bank name with only the last four digits of an account is NOT complete remit-to detail, flag that the full account and routing numbers are still needed; 4) it is signed/issued by the factor. Extract the factoring company name and remit-to you read.`,
  other: `Identify what this document is, who issued it, whether it is legible, complete, unexpired, and whether it plausibly belongs to "{NAME}". It was uploaded during trucking-carrier onboarding — flag anything inconsistent.`,
};

// v7: every model attempt is recorded (model, HTTP status or "abort"/"net", ms) and returned as `tried`, so a failure
//     says WHY for each model instead of only the last one's error (6 Dec 2026: prod had 1 AI answer in 66 uploads
//     since 2 Nov and the logs only ever showed the fifth model's message).
type Attempt = { m: string; s: number | string; ms: number };
const fmtTried = (t: Attempt[]) => t.map((a) => `${a.m}:${a.s}:${a.ms}ms`).join(" ");
async function callGemini(key: string, payload: any, deadline: number): Promise<{ ok: boolean; status: number; data?: any; text?: string; timeout?: boolean; tried: Attempt[] }> {
  const tryModels = WORKING_MODEL ? [WORKING_MODEL, ...MODELS.filter((m) => m !== WORKING_MODEL)] : MODELS;
  let last = { ok: false, status: 0, text: "" } as any;
  const tried: Attempt[] = [];
  for (const m of tryModels) {
    const left = deadline - Date.now();
    if (left < 6000) return { ...last, ok: false, timeout: true, text: last.text || "deadline", tried };
    const ta = Date.now();
    // v6: 2.5 models think by default — slow, and the thinking tokens count against maxOutputTokens. v7: models that refuse
    // thinkingBudget think by default, so the budgets are 2048 (detect) / 8192 (full) to leave room for the JSON.
    const gc = { ...payload.generationConfig, ...(THINK_OFF.test(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) };
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), Math.min(20_000, left));
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, generationConfig: gc }), signal: ctrl.signal,
      });
      tried.push({ m, s: r.status, ms: Date.now() - ta });
      if (r.ok) { WORKING_MODEL = m; return { ok: true, status: 200, data: await r.json(), tried }; }
      last = { ok: false, status: r.status, text: (await r.text()).replace(/key=[^&\s)"']+/g, "key=***").slice(0, 300) };
      // v7: only a key problem (401/403) stops the chain; a 400 from one model (e.g. a config it does not take) tries the next
      if (r.status === 401 || r.status === 403) return { ...last, tried };
      if (WORKING_MODEL === m) WORKING_MODEL = null;
    } catch (e) {
      // a fetch error names the URL, and the URL carries the key — scrub it before it can reach a verdict
      last = { ok: false, status: 0, text: String(e).replace(/key=[^&\s)"']+/g, "key=***").slice(0, 200), timeout: ctrl.signal.aborted };
      tried.push({ m, s: ctrl.signal.aborted ? "abort" : "net", ms: Date.now() - ta });
    } finally { clearTimeout(tm); }
  }
  return { ...last, tried };
}

// ---- v5: PDF forensics (the EZHAUL recipe, server-side) ---------------------------------------------------------
// Works on the raw bytes as latin1 text. Cheap, deterministic, no AI. Signals, not verdicts.
const EDITOR_PRODUCERS = /acrobat pro|acrobat dc|pdfescape|sejda|ilovepdf|smallpdf|foxit|nitro|pdf-xchange|pdfelement|wondershare|soda pdf|pdfsam|libreoffice|openoffice|canva|photoshop|illustrator|gimp|preview|quartz pdfcontext|word|pages/i;
function pdfDate(s: string | null): { iso: string | null; t: number | null } {
  if (!s) return { iso: null, t: null };
  const m = s.match(/D:?(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/);
  if (!m) return { iso: null, t: null };
  const iso = `${m[1]}-${m[2]}-${m[3]}` + (m[4] ? `T${m[4]}:${m[5] || "00"}:${m[6] || "00"}Z` : "");
  const t = Date.parse(iso.length === 10 ? iso + "T00:00:00Z" : iso);
  return { iso, t: isFinite(t) ? t : null };
}
function pdfForensics(b64: string): Record<string, unknown> | null {
  try {
    const bin = atob(b64);
    if (!bin.startsWith("%PDF")) return null;
    const count = (needle: string) => { let n = 0, i = -1; while ((i = bin.indexOf(needle, i + 1)) !== -1) n++; return n; };
    const eof = count("%%EOF");
    const prev = count("/Prev ");
    const tail = bin.slice(-4096);
    const head = bin.slice(0, 200_000) + bin.slice(-200_000);   // info dict is usually near one end
    const pick = (re: RegExp) => { const m = head.match(re); return m ? m[1] : null; };
    const creation = pdfDate(pick(/\/CreationDate\s*\(([^)]{4,40})\)/));
    const mod = pdfDate(pick(/\/ModDate\s*\(([^)]{4,40})\)/));
    const producer = (pick(/\/Producer\s*\(([^)]{1,120})\)/) || "").replace(/\\\(|\\\)/g, "").trim() || null;
    const creator = (pick(/\/Creator\s*\(([^)]{1,120})\)/) || "").replace(/\\\(|\\\)/g, "").trim() || null;
    const signed = /\/Type\s*\/Sig\b/.test(bin) || /\/ByteRange/.test(bin);
    const daysBetween = creation.t != null && mod.t != null ? Math.round((mod.t - creation.t) / 86_400_000) : null;
    const editorHint = EDITOR_PRODUCERS.test(producer || "") ? producer : EDITOR_PRODUCERS.test(creator || "") ? creator : null;
    return {
      eof_count: eof,
      prev_xref_count: prev,
      incremental_updates: Math.max(0, eof - 1),
      creation_date: creation.iso, mod_date: mod.iso, mod_after_creation_days: daysBetween,
      producer, creator, editor_hint: editorHint,
      has_signature_object: signed,
      linearized: /\/Linearized\s/.test(bin.slice(0, 2048)),
      trailer_ok: /%%EOF\s*$/.test(tail),
      bytes: bin.length,
    };
  } catch (_) { return null; }
}
// Turns forensics into advisory issues. Only for documents an insurer / FMCSA / a factor ISSUES; a W-9 is filled
// in by the carrier, so edits there are normal.
function forensicIssues(f: Record<string, unknown> | null, docType: string): Array<{ severity: string; problem: string; fix: string }> {
  if (!f || !["insurance", "insurance_id_card", "authority", "noa"].includes(docType)) return [];
  const out: Array<{ severity: string; problem: string; fix: string }> = [];
  const inc = Number(f.incremental_updates || 0);
  const days = f.mod_after_creation_days as number | null;
  if (inc >= 1) out.push({ severity: "warning",
    problem: `The PDF was saved again ${inc} time${inc > 1 ? "s" : ""} after it was first produced (incremental update${inc > 1 ? "s" : ""} inside the file).`,
    fix: "Not proof of tampering, but the original is what the issuer emailed. If in doubt, ask the agent/issuer to send the certificate directly, or compare the printed values with the insurer's records." });
  if (days != null && days >= 2) out.push({ severity: "warning",
    problem: `The file's modification date is ${days} day${days > 1 ? "s" : ""} after its creation date (${f.creation_date} → ${f.mod_date}).`,
    fix: "An issued certificate is normally created and last modified on the same day. Confirm the effective/expiry dates and limits with the issuer." });
  if (f.editor_hint) out.push({ severity: "warning",
    problem: `The file reports it was produced or edited with "${f.editor_hint}", not an insurer/FMCSA system.`,
    fix: "Ask for the issuer's original PDF. Certificates come from agency management systems (e.g. Applied, Vertafore, Zywave, Hawksoft), not general PDF editors." });
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const t0 = Date.now();
  try {
    const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") || "";
    const URL_ = Deno.env.get("SUPABASE_URL")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    // ---- auth: must be a real signed-in user (their own JWT) ----
    const authz = req.headers.get("authorization") || "";
    const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, Authorization: authz } });
    if (!u.ok) return json({ error: "not_authorized" }, 401);

    const b = await req.json().catch(() => ({}));
    const docType = ["insurance", "insurance_id_card", "w9", "authority", "noa", "other"].includes(b.doc_type) ? b.doc_type : "other";
    const mime = String(b.mime || "");
    const dataB64 = String(b.data_b64 || "");
    const ctx = b.context || {};
    const slot = /^[a-z0-9_]{1,24}$/.test(String(b.slot || "")) ? String(b.slot) : docType;
    const detectOnly = b.detect_only === true;
    if (!dataB64) return json({ error: "bad_request" }, 400);
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) return json({ error: "unsupported_type", detail: "PDF, JPG or PNG only" }, 400);
    if (dataB64.length > 11_000_000) return json({ error: "too_large", detail: "Max 8 MB" }, 400);

    // v5: forensics first — cheap, and independent of whether the AI is up
    const forensics = mime === "application/pdf" ? pdfForensics(dataB64) : null;

    let verdict: any = null;
    let aiDown = false;
    let aiStatus = "ok";
    let aiError = "";
    let tried = "";
    const deadline = t0 + 38_000;
    if (GEMINI_KEY && detectOnly) {
      // O.2: a slot without a checklist — only "what is this file?", fast and cheap.
      const prompt = `A trucking carrier uploaded this file to the "${slot}" document slot. Identify what the document actually is. Kinds: ${KIND_LIST}.\nRespond with ONLY minified JSON: {"detected_type":string,"detected_confidence":"high"|"medium"|"low","doc_label":string}. "doc_label" = a short plain name for what you see (e.g. "MC authority certificate").`;
      const g = await callGemini(GEMINI_KEY, { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: dataB64 } }] }], generationConfig: { temperature: 0, maxOutputTokens: 2048, responseMimeType: "application/json" } }, t0 + 25_000);
      let d: any = null;
      if (g.ok) { try { d = JSON.parse(String(g.data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ?? "").replace(/```json|```/g, "").trim()); } catch { /* */ } }
      if (!d || typeof d !== "object") {
        const st = g.ok ? "unparseable" : (g.timeout ? "timeout" : "error");
        console.log("doc-precheck ai_failed", JSON.stringify({ docType, slot, detectOnly: true, aiStatus: st, tried: fmtTried(g.tried), ms: Date.now() - t0 }));
        return json({ ok: true, ai: false, doc_type: docType, verdict: { verdict: "unchecked", ai_failed: true, ai_status: st, ai_error: fmtTried(g.tried).slice(0, 300), detect_only: true, slot, issues: [], fields: {} } });
      }
      const v: any = { verdict: "detected", detect_only: true, doc_label: String(d.doc_label || "").slice(0, 80), detected_type: d.detected_type, detected_confidence: d.detected_confidence, issues: [], fields: {}, summary: "" };
      slotCheck(v, slot);
      v.ai_ms = Date.now() - t0;
      v.ai_model = WORKING_MODEL;
      return json({ ok: true, ai: true, doc_type: docType, verdict: v });
    }
    if (GEMINI_KEY) {
      const today = new Date().toISOString().slice(0, 10);
      const checklist = CHECKS[docType].replace(/\{TODAY\}/g, today).replace(/\{NAME\}/g, String(ctx.legal_name || "(not provided)")).replace(/\{MC\}/g, String(ctx.mc || "?")).replace(/\{DOT\}/g, String(ctx.dot || "?")).replace(/\{UNITS\}/g, String(ctx.power_units || "an unknown number of"));
      const prompt = `You are a STRICT broker-compliance document analyst for a US trucking platform. Real money is lost on bad paperwork, so you NEVER give the benefit of the doubt: if a required item is missing, ambiguous, partially cut off, or not clearly readable, that item FAILS — the verdict cannot be "pass". Only what is printed on the document counts; never assume coverage "probably exists".\n${checklist}\nFIRST say what the file actually is — "detected_type" is one of: ${KIND_LIST}. If it is NOT the expected document, set is_expected_type=false, verdict=reject, and say plainly in "summary" what it is instead.\nRespond with ONLY minified JSON, no markdown: {"is_expected_type":bool,"detected_type":string,"detected_confidence":"high"|"medium"|"low","verdict":"pass"|"warning"|"reject","doc_label":string,"issues":[{"severity":"reject"|"warning","problem":string,"fix":string}],"fields":{"insured_name":string|null,"expiry_date":string|null,"auto_liability":string|null,"cargo_limit":string|null,"certificate_holder":string|null,"vehicles_listed":string|null,"coverage_basis":string|null,"insurer":string|null,"policy_number":string|null,"effective_date":string|null,"vins":[string]},"summary":string}.\nRules: verdict=reject if ANY reject-severity issue exists. verdict=warning for near-expiry, incomplete vehicle schedules with any-auto coverage, or anything you could not fully verify. verdict=pass ONLY when EVERY required item is explicitly verified with values extracted into "fields". Set "coverage_basis" to "any auto" or "scheduled autos" for insurance documents. "vins" = every 17-character VIN printed anywhere on the document ([] when none); "policy_number" = the AUTO LIABILITY policy number. Every "fix" must tell the user exactly how to get a corrected original (which line their insurance agent must change, what to ask for) — and where a certificate holder is involved it must quote it in full, line for line:\n${HOLDER_BLOCK}\n"summary" = 2 friendly but honest sentences for the carrier — no sugarcoating.`;
      const g = await callGemini(GEMINI_KEY, { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: dataB64 } }] }], generationConfig: { temperature: 0, maxOutputTokens: 8192, responseMimeType: "application/json" } }, deadline);
      if (g.ok) {
        let raw = g.data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ?? "";
        raw = raw.replace(/```json|```/g, "").trim();
        try { verdict = JSON.parse(raw); } catch { /* fallthrough */ }
        if (!verdict || typeof verdict !== "object" || !["pass", "warning", "reject"].includes(verdict.verdict)) {
          verdict = null; aiDown = true; aiStatus = "unparseable";
          aiError = "finish=" + String(g.data?.candidates?.[0]?.finishReason || "?") + " len=" + raw.length;
        }
        if (verdict) {
          // v9: clean VINs once, here. 17 chars, no I/O/Q; anything else is dropped (the DB re-checks before saving).
          const f = verdict.fields = verdict.fields || {};
          const vs = Array.isArray(f.vins) ? f.vins : [];
          f.vins = [...new Set(vs.map((x: unknown) => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, ""))
            .filter((x: string) => /^[A-HJ-NPR-Z0-9]{17}$/.test(x)))];
        }
        if (verdict && verdict.verdict === "pass" && docType === "insurance") {
          const f = verdict.fields || {};
          const holder = String(f.certificate_holder || "").toLowerCase();
          if (!holder.includes("loadboot")) {
            verdict.verdict = "reject";
            (verdict.issues = verdict.issues || []).push({ severity: "reject", problem: "Certificate holder is not LoadBoot (reads: " + (f.certificate_holder || "empty") + ")", fix: HOLDER_FIX });
            verdict.summary = "Coverage looks present, but the certificate holder must be " + HOLDER_NAME + " at " + HOLDER_ADDRESS + " — one quick call to your agent fixes this.";
          } else if (!/gould|sheridan|82801/i.test(String(f.certificate_holder || ""))) {
            // Right company, no address. Not worth refusing a good certificate over,
            // but the carrier should know before a broker queries it.
            verdict.verdict = "warning";
            (verdict.issues = verdict.issues || []).push({ severity: "warning", problem: "Certificate holder names LoadBoot but without our registered address", fix: "Next time your certificate is reissued, ask for the holder box to read in full:\n" + HOLDER_BLOCK });
          }
        }
      } else { aiDown = true; aiStatus = g.timeout ? "timeout" : "error"; aiError = (g.status ? "http " + g.status + " " : "") + String(g.text || "").replace(/\s+/g, " ").slice(0, 120); }
      tried = fmtTried(g.tried);
    } else { aiDown = true; aiStatus = "no_key"; }
    if (!verdict) {
      // v6: never a soft "queued" — the reviewer must see that NO check ran.
      verdict = { verdict: "unchecked", ai_failed: true, doc_label: docType.toUpperCase(), issues: [], fields: {},
        summary: "The instant AI check could not run (" + aiStatus + ") — our compliance team will review this document manually." };
    }
    if (!aiDown) slotCheck(verdict, slot);
    verdict.ai_status = aiStatus;
    if (aiError) verdict.ai_error = (tried ? "[" + tried + "] " : "") + aiError;
    verdict.ai_ms = Date.now() - t0;
    if (!aiDown) verdict.ai_model = WORKING_MODEL;
    if (aiDown) console.log("doc-precheck ai_failed", JSON.stringify({ docType, aiStatus, aiError, tried, ms: verdict.ai_ms }));

    // v5: attach forensics. Advisory: a pass with edit signals becomes a warning; a reject stays a reject; a
    // "unchecked" (AI down) verdict keeps its label but carries the signals for the reviewer.
    if (forensics) {
      verdict.fields = verdict.fields || {};
      verdict.fields.pdf_forensics = forensics;
      const fi = forensicIssues(forensics, docType);
      if (fi.length) {
        verdict.issues = [...(verdict.issues || []), ...fi];
        if (verdict.verdict === "pass") {
          verdict.verdict = "warning";
          verdict.summary = (verdict.summary ? verdict.summary + " " : "") + "One more thing: the PDF shows signs of being re-saved after it was issued — our team may ask for the issuer's original.";
        }
      }
    }
    return json({ ok: true, ai: !aiDown, doc_type: docType, verdict, holder: { name: HOLDER_NAME, address: HOLDER_ADDRESS, block: HOLDER_LINES } });
  } catch (e) {
    return json({ error: "server_error", detail: String(e instanceof Error ? e.message : e).slice(0, 200) }, 500);
  }
});
