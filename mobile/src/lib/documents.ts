// Documents — everything behind loadDocuments() in app/carrier/app.js (:8184–8459) that is not drawing:
// the document kinds and their file rules, the "what it must show" guides, the certificate-holder text,
// who can open each kind (shared/ui/docTrust.js), the file-name hint and the AI pre-check, the storage
// upload, the `documents` row, the compliance tone of a requirement, and the FMCSA check.
// Used by the Documents page, the NOA banner on the dashboard and the Finance receipt upload.
// Web → native: <input type=file> → expo-document-picker / expo-image-picker; FileReader → expo-file-system;
// confirm() → Alert (window.confirm in the browser preview).
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

import { rpc } from '@/lib/carrier';
import { ENV } from '@/lib/env';
import { supabase } from '@/lib/supabase';

export type Picked = { uri: string; name: string; size: number; type: string; /** browser preview only: the picked File */ file?: Blob };
export type Verdict = Record<string, any> | null;
export type Doc = { id: string; type: string; file_name: string; file_path: string; status: string; created_at: string; review_note?: string | null; reviewed_at?: string | null };

// ---------------------------------------------------------------- kinds and file rules (:8184)

export const DOC_TYPES: [string, string][] = [['insurance', 'Insurance / COI'], ['authority', 'Operating authority'], ['w9', 'W-9'], ['noa', '🏦 Factoring NOA (Notice of assignment)'], ['agreement', 'Signed agreement'], ['hazmat_reg', 'PHMSA Hazmat Registration'], ['hazmat_h', 'CDL Hazmat (H) Endorsement'], ['hazmat_coi', 'Hazmat Insurance COI'], ['rate_con', 'Rate confirmation'], ['bol', 'Bill of lading'], ['pod', 'Proof of delivery'], ['bank_check', 'Bank verification (voided check / letter)'], ['other', 'Other']];
/** the list without the web's one emoji (owner's ask: no coloured emoji in the native app) */
export const DOC_CHOICES: [string, string][] = DOC_TYPES.map(([v, l]) => [v, l.replace(/^[^A-Za-z]+/, '')]);

// agent/IRS-issued documents MUST be the original PDF — screenshots get rejected by brokers and factoring
const IMG = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];
const DOC_FMT: Record<string, { exts: string[]; label: string }> = {
  insurance: { exts: ['pdf'], label: 'PDF only — the certificate your agent emails you (screenshots are rejected)' },
  w9: { exts: ['pdf'], label: 'PDF only — the signed IRS form (not a photo of the screen)' },
  agreement: { exts: ['pdf'], label: 'PDF only — the signed agreement document' },
  noa: { exts: ['pdf'], label: 'PDF only — factoring company letter' },
  rate_con: { exts: ['pdf'], label: 'PDF only' },
  authority: { exts: IMG, label: 'PDF preferred, or a CLEAR photo of the authority letter' },
  bol: { exts: IMG, label: 'PDF or clear photo' },
  pod: { exts: IMG, label: 'PDF or clear photo' },
  hazmat_reg: { exts: IMG, label: 'PDF preferred — your PHMSA registration certificate (a CLEAR photo of the printed certificate is accepted)' },
  hazmat_h: { exts: IMG, label: 'CLEAR photo of the CDL showing the H endorsement (PDF scan also accepted)' },
  hazmat_coi: { exts: ['pdf'], label: 'PDF only — the hazmat-level COI your insurance agent emails you (screenshots are rejected)' },
  bank_check: { exts: IMG, label: 'Voided check or bank letter — PDF or a CLEAR photo' },
  mcs150: { exts: IMG, label: 'MCS-150 filing copy — PDF or clear photo' },
  safety: { exts: IMG, label: 'FMCSA safety rating letter — PDF or clear photo' },
  other: { exts: IMG, label: 'PDF or clear photo' },
};
export const docFmt = (t: string) => DOC_FMT[t] || DOC_FMT.other;
export const extOf = (f: { name: string } | null) => (f && f.name.includes('.') ? (f.name.split('.').pop() || '').toLowerCase() : '');
export const slotName = (t: string) => String((DOC_TYPES.find((d) => d[0] === t) || [null, ({ mcs150: 'MCS-150', boc3: 'BOC-3' } as Record<string, string>)[t] || t])[1]).replace(/^[^A-Za-z]+/, '');
export const article = (s: string) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
/** loadList()'s label(t) — the kind's name as the list shows it */
export const docLabel = (t: string) => (DOC_CHOICES.find((d) => d[0] === t) || [t, ({ insurance_id_card: 'Insurance ID card / vehicle schedule' } as Record<string, string>)[t] || t])[1];

// ---------------------------------------------------------------- the certificate holder (:8270)

export const LB_COI_HOLDER = 'LoadBoot LLC, 30 N Gould St, Ste N, Sheridan, WY 82801, United States';
export const LB_COI_HOLDER_BLOCK = 'LoadBoot LLC\n30 N Gould St, Ste N\nSheridan, WY 82801\nUnited States';

export type Guide = { title: string; items: string[]; script?: (nm: string | null) => string };
/** LB_DOC_GUIDE (:8217): what the document must show, by slot. Titles lose their leading emoji (drawn as a line icon). */
export const DOC_GUIDE: Record<string, Guide & { icon: string }> = {
  insurance: {
    icon: 'clipboard',
    title: 'Your COI must show all 4 — most rejections happen here:',
    items: [
      '① CERTIFICATE HOLDER = ' + LB_COI_HOLDER + ' (No. 1 rejection reason — your agent adds it free. Holder only; we do not need to be an additional insured, so no endorsement and no extra cost)',
      '② Commercial AUTO liability $1,000,000 (general liability alone never counts)',
      '③ MOTOR TRUCK CARGO listed (typically $100,000)',
      '④ Every truck you will run, scheduled with its VIN — we can only dispatch a truck the policy actually covers',
    ],
    script: (nm) => 'Hi — please issue a fresh Certificate of Insurance (ACORD 25) for ' + (nm || 'my company') + ' with:\n\n(1) CERTIFICATE HOLDER — it must read exactly:\n' + LB_COI_HOLDER_BLOCK + '\nCertificate holder only — not additional insured.\n(2) $1,000,000 commercial auto liability.\n(3) Motor truck cargo coverage listed.\n(4) All trucks scheduled with their VINs.\n\nNothing else on the policy changes. Please email it back as a PDF. Thank you!',
  },
  authority: {
    icon: 'clipboard',
    title: 'Upload the FMCSA document itself:',
    items: [
      'The MC certificate / operating-authority letter FMCSA issued to YOU — the one addressed to your company at its registered address (not a UCR receipt or BOC-3)',
      'Your legal name and MC/DOT numbers must be clearly readable',
      'A SAFER Company Snapshot printout is a stopgap, not the document. Anyone can print one for any USDOT, so it shows the authority exists but not that it is yours — we may accept it to keep you moving and then ask for the certificate anyway. Send the certificate first if you have it; it is in your FMCSA/Motus account under registration documents',
    ],
  },
  agreement: {
    icon: 'refresh',
    title: 'You do not need to upload this one',
    items: ['Tap Sign on the Dispatch Service Agreement in the checklist above — it signs electronically in about a minute and is countersigned instantly.', 'Only upload a file here if you have a signed copy from us that you need to put back on record.'],
  },
  w9: {
    icon: 'refresh',
    title: 'Quicker to fill in than to upload',
    items: [
      'Tap Start W-9 in the checklist above. It asks who the IRS treats as the taxpayer and fills Line 1, Line 2 and the tax box in for you — the part that gets most W-9s rejected — then you e-sign it. About two minutes.',
      'If you would rather upload one your accountant prepared that is fine, but check these two first, because they are what send W-9s back:',
      '① It must be SIGNED AND DATED. The certification is made under penalties of perjury, so an unsigned W-9 is not a valid one however correct the rest of it is.',
      '② Only ONE taxpayer number. Filling in both the SSN box and the EIN box is ambiguous — use the number the income is reported under, which is your SSN if your own name is on Line 1.',
      'Line 1 must match the tax box either way. Single-member LLC on your SSN → YOUR legal name on Line 1, the LLC on Line 2. LLC with its own EIN → LLC name on Line 1 and tick Limited liability company.',
    ],
  },
  noa: {
    icon: 'clipboard',
    title: 'NOA letter check:',
    items: [
      'The official Notice of Assignment issued by your factoring company (PDF)',
      'It must name your company and show the factor’s remit-to details',
      'Remit-to needs the FULL account and routing numbers. Most NOA letters print only the last four digits — ask your factor for the complete ACH details, we cannot set up payment without them',
      'It must be from the SAME factor you named on your Payment page. If you have switched factors, update the remit-to first and send the old factor’s release letter — a broker who pays the wrong factor can be made to pay the invoice twice, so we cannot release freight while the two disagree',
    ],
  },
};

// ---------------------------------------------------------------- who can open it (shared/ui/docTrust.js)

export const DOC_TRUST_ALWAYS = 'Stored privately under your own account and only ever opened through a short-lived link. Never sold, never used for advertising.';
export const PRIVACY_DOCS_URL = 'https://loadboot.com/privacy.html#documents';
const TRUST: Record<string, { who: string; strong?: boolean }> = {
  insurance: { who: 'You, the LoadBoot staff who review it, and your assigned dispatcher — because a broker packet needs it.' },
  authority: { who: 'You, the LoadBoot staff who review it, and your assigned dispatcher — because a broker packet needs it.' },
  mcs150: { who: 'You and the LoadBoot staff who review it. Used to show brokers your filing is current.' },
  safety: { who: 'You and the LoadBoot staff who review it. Used to show brokers your safety standing.' },
  w9: { who: 'You, LoadBoot review staff and your dispatcher. Your EIN/SSN is stored encrypted and shown masked everywhere — including to us.', strong: true },
  noa: { who: 'You, LoadBoot staff, your dispatcher, and the broker on loads you run — that is the whole point of an NOA.' },
  agreement: { who: 'You and LoadBoot staff. You can download your copy any time.' },
  bank_check: { who: 'You and LoadBoot finance only. Your dispatcher can never open this — the database rule that grants dispatcher access does not list it.', strong: true },
  hazmat_reg: { who: 'You, LoadBoot review staff and your dispatcher. Only asked for because you told us you haul hazmat.' },
  hazmat_h: { who: 'You, LoadBoot review staff and your dispatcher. The photo is used to confirm the H endorsement and nothing else.' },
  hazmat_coi: { who: 'You, LoadBoot review staff and your dispatcher. Only asked for because you told us you haul hazmat.' },
  rate_con: { who: 'You, LoadBoot staff, and both sides of that one load. Not visible on any other load.' },
  bol: { who: 'You, LoadBoot staff, and both sides of that one load. Not visible on any other load.' },
  pod: { who: 'You, LoadBoot staff, and both sides of that one load. This is the proof that gets you paid.' },
  payment_receipt: { who: 'You and LoadBoot finance only.' },
  other: { who: 'You and the LoadBoot staff who review it.' },
};
export const docTrust = (k: string) => TRUST[k] || { who: 'You and the LoadBoot staff who review it.' };

// ---------------------------------------------------------------- the file-name hint (:8380)

const NAME_KINDS: [string, RegExp][] = [
  ['mcs150', /\bmcs ?150\b/], ['boc3', /\bboc ?3\b/], ['w9', /\bw ?9\b/],
  ['noa', /\bnoa\b|notice of assignment|factoring/],
  ['bank_check', /\bvoid(ed)?\b|bank (letter|verif\w*|statement)|direct deposit|\bcheque\b|\bcheck\b/],
  ['insurance', /\bcoi\b|\binsurance\b|\bacord( ?25)?\b|certificate of (liability )?insurance|\bliability\b/],
  ['authority', /\bauthority\b|\bmc ?\d{4,8}\b|\bmc (cert\w*|letter)\b|operating authority|\bfmcsa\b/],
];
export const SAME_SLOT: Record<string, string[]> = { hazmat_coi: ['insurance'], agreement: [], other: [] };
export function nameSlot(name: string) {
  const n = ' ' + String(name || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').replace(/[_\-.()[\]+]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const hits = NAME_KINDS.filter(([, re]) => re.test(n)).map(([k]) => k);
  return hits.length === 1 ? hits[0] : null;
}

// ---------------------------------------------------------------- server calls

/** carrierListDocuments (shared/api.js :1223) — newest first */
export async function listDocuments(): Promise<Doc[]> {
  const { data, error } = await supabase.from('documents').select('id,type,file_name,file_path,status,created_at,review_note,reviewed_at').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message || 'Could not load documents.');
  return (data as Doc[]) || [];
}

const b64Of = async (f: Picked) => {
  if (Platform.OS === 'web' && f.file) {
    const u8 = new Uint8Array(await f.file.arrayBuffer());
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  return new File(f.uri).base64();
};
export const bytesOf = async (f: Picked) => (Platform.OS === 'web' && f.file ? f.file.arrayBuffer() : new File(f.uri).arrayBuffer());

/** lbAiPrecheck (:8307). Full check for insurance / authority / w9 / noa; "what is this file?" for the other checked slots;
 *  null for slots never looked at. A check that could not run is RECORDED as 'unchecked' (bl_doc_0539). */
export async function aiPrecheck(f: Picked, t: string, legalName: string | null, powerUnits?: number | null): Promise<Verdict> {
  // bl_comp_0666: insurance_id_card gets the full read (VINs, policy no., insurer) — the ID-card sheet calls this
  const full = ['insurance', 'insurance_id_card', 'authority', 'w9', 'noa'].includes(t);
  if (!full && ['other', 'rate_con', 'bol', 'pod', 'agreement'].includes(t)) return null;
  const t0 = Date.now();
  const failed = (st: string): Verdict => (full ? { verdict: 'unchecked', ai_failed: true, ai_status: st, ai_ms: Date.now() - t0, doc_label: String(t).toUpperCase(), issues: [], fields: {}, summary: 'The instant AI check could not run (' + st + ') — our compliance team will review this document manually.' } : null);
  try {
    if (!f) return failed('no_file');
    if (f.size > 8 * 1024 * 1024) return failed('too_large');
    const mime = f.type || 'application/pdf';
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) return failed('unsupported_type');
    const b64 = await b64Of(f);
    if (!b64) return failed('empty_file');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return failed('no_session');
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), full ? 50000 : 30000);
    let r: Response;
    try {
      r = await fetch(ENV.supabaseUrl + '/functions/v1/doc-precheck', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ doc_type: full ? t : 'other', slot: t, detect_only: !full, mime, data_b64: b64, context: { legal_name: legalName, ...(powerUnits != null ? { power_units: powerUnits } : {}) } }),
      });
    } catch {
      return failed(ctrl.signal.aborted ? 'timeout' : 'network');
    } finally {
      clearTimeout(tm);
    }
    if (!r.ok) return failed('http_' + r.status);
    const j: any = await r.json().catch(() => null);
    if (j && j.verdict && typeof j.verdict === 'object') {
      if (j.ok && j.ai) return j.verdict;
      return full ? Object.assign(failed(j.verdict.ai_status || 'ai_down') as object, { fields: j.verdict.fields || {}, issues: j.verdict.issues || [] }, j.verdict.ai_error ? { ai_error: String(j.verdict.ai_error).slice(0, 400) } : {}) : null;
    }
    return failed('bad_response');
  } catch {
    return failed('client_error');
  }
}

// uploadDocument (shared/storage.js :25) — bucket `documents`, path {uid}/{kind}/{ms}-{rand}-{name}
const safeName = (n: string) => (n || 'file').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80);
const rand = () => Math.random().toString(36).slice(2, 10);
const UPLOADS_FROZEN_MSG = 'Uploads are paused while an account-deletion request is open for this account. Cancel the request from your account settings to upload again, or contact support.';
export async function uploadDocument(file: Picked, kind: string) {
  if (!file) throw new Error('No file selected.');
  if (file.size > 25 * 1024 * 1024) throw new Error('File is larger than 25 MB.');
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error('Please sign in again.');
  const path = `${user.id}/${kind || 'other'}/${Date.now()}-${rand()}-${safeName(file.name)}`;
  const body = await bytesOf(file);
  const { error } = await supabase.storage.from('documents').upload(path, body, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) {
    const raw = error.message || '';
    if (/row-level security|violates|Unauthorized|403/i.test(raw)) {
      try {
        if ((await rpc('my_uploads_frozen')) === true) throw new Error(UPLOADS_FROZEN_MSG);
      } catch (e) {
        if ((e as Error).message === UPLOADS_FROZEN_MSG) throw e;
      }
    }
    throw new Error(raw || 'Upload failed.');
  }
  return { path, fileName: file.name };
}

/** uploadOrgLogo (shared/storage.js :116) — the company logo, bucket `org-logos`, JPG/PNG/WEBP/GIF up to 5 MB */
const LOGO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
export async function uploadOrgLogo(file: Picked) {
  if (!file) throw new Error('No image selected.');
  if (!LOGO_EXT[file.type]) throw new Error('Please choose a JPG, PNG, WEBP or GIF image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Image is larger than 5 MB.');
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error('Please sign in again.');
  const path = `${user.id}/logo/${Date.now()}-${rand()}.${LOGO_EXT[file.type]}`;
  const { error } = await supabase.storage.from('org-logos').upload(path, await bytesOf(file), { contentType: file.type, upsert: true });
  if (error) throw new Error(error.message || 'Upload failed.');
  return { path };
}

/** carrierUploadDocument (shared/api.js :1212) — the `documents` row; a refused duplicate takes its file back out of storage */
export async function saveDocument(type: string, fileName: string, filePath: string, aiVerdict?: Verdict) {
  const { error } = await supabase.from('documents').insert({ type, file_name: fileName, file_path: filePath, ...(aiVerdict && typeof aiVerdict === 'object' && !Array.isArray(aiVerdict) ? { ai_verdict: { ...aiVerdict, overridden: aiVerdict.verdict === 'reject' } } : {}) });
  if (error) {
    if (/^Duplicate file/i.test(error.message || '')) {
      try {
        await supabase.storage.from('documents').remove([filePath]);
      } catch {}
    }
    throw new Error(error.message || 'Could not save the document.');
  }
}

/** "Change" on an uploaded file: once the NEW file is saved, the old pending one is retired (bl_doc_0656). A refusal or a
 *  server without the function changes nothing - the new file is in either way. */
export async function replaceDocument(oldId: string) {
  try {
    await supabase.rpc('carrier_replace_document', { p_old: oldId });
  } catch {}
}

// ---------------------------------------------------------------- picking a file

const MIME: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const sizeOf = (uri: string, given?: number | null) => {
  if (given) return given;
  try {
    return new File(uri).size ?? 0;
  } catch {
    return 0;
  }
};
/** <input type=file accept=".pdf,…"> — exts limit what the phone offers */
export async function pickDoc(exts: string[]): Promise<Picked | null> {
  const types = [...new Set(exts.map((e) => MIME[e]).filter(Boolean))];
  const r = await DocumentPicker.getDocumentAsync({ type: types.length ? types : '*/*', copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const a = r.assets[0];
  const ext = (a.name.split('.').pop() || '').toLowerCase();
  return { uri: a.uri, name: a.name, size: sizeOf(a.uri, a.size), type: a.mimeType || MIME[ext] || '', file: (a as any).file };
}
/** the phone's camera — what an Android file box offers next to "Files" when photos are allowed */
export async function snapDoc(): Promise<Picked | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Allow the camera for LoadBoot in your phone settings, then try again.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const a = r.assets[0];
  const name = a.fileName || 'photo-' + Date.now() + '.jpg';
  return { uri: a.uri, name, size: sizeOf(a.uri, a.fileSize), type: a.mimeType || 'image/jpeg', file: (a as any).file };
}
export const kb = (n: number) => Math.max(1, Math.round(n / 1024));

/** confirm() — a yes/no question; the browser preview uses the browser's own box */
export function confirmAsk(msg: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(typeof window !== 'undefined' && window.confirm(msg));
  return new Promise((res) =>
    Alert.alert('', msg, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: 'OK', onPress: () => res(true) }], { cancelable: true, onDismiss: () => res(false) }),
  );
}

// ---------------------------------------------------------------- requirements (:8599–8627)

export type Req = { name: string; doc_type?: string | null; requirement_key?: string | null; mandatory?: boolean; status?: string | null; expiry_date?: string | null; note?: string | null };
export type ReqTone = { t: 'urgent' | 'action' | 'warning' | 'success' | 'info'; why: string };
/** A6 — urgent = required + missing/expired/rejected; action = required + under review; warning = expiring ≤ 30 days; success = valid */
export function reqTone(r: Req): ReqTone {
  const st = (r.status || '').toLowerCase();
  const days = r.expiry_date ? Math.floor((new Date(r.expiry_date).getTime() - Date.now()) / 86400000) : null;
  if (st === 'valid' && days !== null && days <= 30) return { t: 'warning', why: days < 0 ? 'expired ' + -days + 'd ago' : 'expires in ' + days + 'd' };
  if (st === 'valid') return { t: 'success', why: r.expiry_date ? 'valid until ' + r.expiry_date : 'on file' };
  if (r.mandatory && (st === 'missing' || st === 'expired' || st === 'rejected')) return { t: 'urgent', why: st === 'missing' ? 'required — not on file' : 'required — ' + st };
  if (r.mandatory) return { t: 'action', why: 'under review' };
  if (st === 'missing' || !st) return { t: 'info', why: 'optional' };
  return { t: 'warning', why: st };
}
export const TONE_ORDER: Record<string, number> = { urgent: 0, action: 1, warning: 2, success: 3, info: 4 };
/** bl_ob_0532b — what an OPTIONAL requirement means */
export function optionalHelp(r: Req) {
  const k = String(r.requirement_key || r.doc_type || '').toLowerCase();
  const n = String(r.name || '').toLowerCase();
  if (k === 'mcs150' || /mcs-?150/.test(n)) return 'Optional — your latest MCS-150 (biennial update). Not required to get loads.';
  return 'Optional — not required to get loads.';
}
/** a requirement's slot from its name (requirements often carry no doc_type) */
export function reqDocType(name: string) {
  const n = (name || '').toLowerCase();
  if (n.includes('insurance') || n.includes('liability') || n.includes('coi')) return 'insurance';
  if (n.includes('mcs-150') || n.includes('mcs150')) return 'mcs150';
  if (n.includes('authority') || n.includes('mc/dot')) return 'authority';
  if (n.includes('w-9') || n.includes('w9')) return 'w9';
  if (n.includes('assignment') || n.includes('noa')) return 'noa';
  if (n.includes('agreement')) return 'agreement';
  return 'other';
}

// ---------------------------------------------------------------- FMCSA (shared/api.js :1485, app.js :8956)

/** fmcsaVerify — edge function fmcsa-verify; 25 s, above the server's own worst case */
export async function fmcsaVerify(o: { carrierOrg?: string | null; mc?: string | null; dot?: string | null }) {
  // FMCSA (QCMobile, L&I and SAFER) answers 403 to servers outside the US. Supabase runs a function in the region nearest the caller, so a lookup made from Pakistan or Europe came back 'authority unknown' (10 Dec 2026). Pin it to a US region.
  const inv = supabase.functions.invoke('fmcsa-verify', { headers: { 'x-region': 'us-east-1' }, body: { carrier_org: o.carrierOrg ?? null, dot: o.dot ?? null, mc: o.mc ?? null } });
  const tm = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('FMCSA is taking too long. Please try again, or upload your authority letter (PDF) instead.')), 25000));
  const { data, error } = (await Promise.race([inv, tm])) as { data: any; error: any };
  if (error) throw new Error((error && error.message) || 'FMCSA verification failed');
  if (data && data.error) throw new Error(data.error);
  return data;
}

export type FmcsaScreen = { block: boolean; code: string; flag: boolean; title?: string; msg?: string };
/** lbFmcsaScreen — what the carrier is told about an FMCSA answer */
export function fmcsaScreen(res: any): FmcsaScreen {
  const cr = (res && (res.carrier || res.result)) || null;
  if (!cr) return { block: false, code: 'unreadable', flag: true, title: 'FMCSA did not answer', msg: 'We could not reach FMCSA to check this authority. You can continue — but your account goes to our compliance team for a manual check before you can book.' };
  if (cr.brokerOnly === true)
    return {
      block: true,
      code: 'broker_only',
      flag: true,
      title: 'This is a broker authority, not a carrier authority',
      msg: 'FMCSA Licensing & Insurance shows ' + (cr.legalName || 'this entity') + ' holding ACTIVE broker authority and no motor carrier authority' + (cr.mcNumber ? ' (docket ' + cr.mcNumber + ')' : '') + '. Nothing is wrong with your registration — but LoadBoot dispatches carriers, and a broker cannot be onboarded as one. If you also hold motor carrier authority under a different USDOT, enter that number instead. If you want to post freight to our carriers, that is a broker account, not this one.',
    };
  if (cr.outOfService === true) return { block: true, code: 'out_of_service', flag: true, title: 'Out of service', msg: 'FMCSA shows this USDOT under an out-of-service order' + (cr.oosDate ? ' dated ' + cr.oosDate : '') + '. We cannot onboard while that stands — resolve it with FMCSA first.' };
  if (cr.allowedToOperate === 'N') return { block: true, code: 'not_allowed', flag: true, title: 'Not allowed to operate', msg: 'FMCSA lists this USDOT as not allowed to operate. Onboarding is blocked until that clears.' };
  // inactive USDOT — same rule and words as the web lbFmcsaScreen (10 Dec 2026)
  if (cr.registrationStatus === 'inactive' && cr.allowedToOperate !== 'Y')
    return {
      block: true,
      code: 'usdot_inactive',
      flag: true,
      title: 'USDOT number is inactive',
      msg: 'FMCSA shows USDOT ' + (cr.dotNumber || 'this number') + (cr.legalName ? ' (' + cr.legalName + ')' : '') + ' as INACTIVE. An inactive USDOT cannot run interstate freight, so onboarding is blocked. If you have just reactivated it with an MCS-150 update, FMCSA can take a few days to show it — try again then, or enter the USDOT you operate under now.',
    };
  if (cr.authority === 'inactive' && cr.authorityVerified === true) return { block: true, code: 'authority_inactive', flag: true, title: 'Operating authority is not active', msg: 'FMCSA Licensing & Insurance shows no active motor carrier authority on this USDOT. Onboarding is blocked until FMCSA shows it active again.' };
  if (cr.brokerAuthority === true && cr.carrierAuthority === true) return { block: false, code: 'dual_authority', flag: true, title: 'Carrier and broker authority', msg: 'You hold both motor carrier and broker authority. That is fine — you are onboarding as a carrier, and loads we dispatch to you must be run on your own authority, not re-brokered.' };
  if (cr.authorityVerified !== true || cr.authority === 'unknown') return { block: false, code: 'authority_unverified', flag: true, title: 'Authority could not be confirmed', msg: 'FMCSA has not published authority records for this number yet — normal for a docket granted in the last few weeks. You can continue; our compliance team confirms it from your authority letter before you book.' };
  if (cr.brokerHint === 'no_power_units') return { block: false, code: 'no_power_units', flag: true, title: 'No trucks on file with FMCSA', msg: 'Your MCS-150 reports no power units. Continue, but compliance will ask about it — we can only dispatch equipment that exists on the federal record.' };
  return { block: false, code: 'ok', flag: false };
}

/** a short printed date + time, as the tracker writes it (fdate in :8752) */
export const fdate = (x?: string | null) =>
  x ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + new Date(x).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : null;
