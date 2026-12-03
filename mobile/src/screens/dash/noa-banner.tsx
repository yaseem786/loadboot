// "One step left on factoring — upload your NOA letter" — a native copy of the dashboard card in
// app/carrier/app.js (:4089-4124) and of everything it calls:
//   myPaymentProfile()        → rpc cc_my_payment_profile                     (shared/api.js :300)
//   carrierListDocuments()    → select on table `documents`                   (shared/api.js :1223)
//   lbCheckUpload(file,'noa') → file-name hint, AI pre-check (edge function doc-precheck),
//                               wrong-slot question, "already approved" question, reject gate
//                                                                              (app.js :8377-8452)
//   uploadDocument(file,'noa')→ bucket `documents`, path {uid}/noa/{ms}-{rand}-{name}
//                                                                              (shared/storage.js :25)
//   carrierUploadDocument()   → insert into table `documents`                 (shared/api.js :1212)
// Web → native: <input type=file accept=".pdf"> → expo-document-picker; FileReader → expo-file-system;
// confirm() → Alert; lbToast() → toast(); openModal() → Sheet.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { toast } from '@/components/toast';

import { CpBtn, Icon, RowS } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { rpc, useCarrier } from '@/lib/carrier';
import { ENV } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { useCp, w } from '@/theme/cp';

type Picked = { uri: string; name: string; size: number; type: string };
type Verdict = Record<string, any> | null;
type Gate =
  | { k: 'slot'; text: string; keep: string; done: (how: 'keep' | 'cancel') => void }
  | { k: 'reject'; v: Record<string, any>; done: (ok: boolean) => void };

// ---- DOC_TYPES / lbSlotName / lbArticle (app.js :8184, :8343) ----
const DOC_TYPES: [string, string][] = [['insurance', 'Insurance / COI'], ['authority', 'Operating authority'], ['w9', 'W-9'], ['noa', '🏦 Factoring NOA (Notice of assignment)'], ['agreement', 'Signed agreement'], ['hazmat_reg', 'PHMSA Hazmat Registration'], ['hazmat_h', 'CDL Hazmat (H) Endorsement'], ['hazmat_coi', 'Hazmat Insurance COI'], ['rate_con', 'Rate confirmation'], ['bol', 'Bill of lading'], ['pod', 'Proof of delivery'], ['bank_check', 'Bank verification (voided check / letter)'], ['other', 'Other']];
const slotName = (t: string) => String((DOC_TYPES.find((d) => d[0] === t) || [null, ({ mcs150: 'MCS-150', boc3: 'BOC-3' } as Record<string, string>)[t] || t])[1]).replace(/^[^A-Za-z]+/, '');
const article = (s: string) => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;

// ---- lbNameSlot (app.js :8380): what the file NAME says it is; only an unambiguous name counts ----
const NAME_KINDS: [string, RegExp][] = [
  ['mcs150', /\bmcs ?150\b/], ['boc3', /\bboc ?3\b/], ['w9', /\bw ?9\b/],
  ['noa', /\bnoa\b|notice of assignment|factoring/],
  ['bank_check', /\bvoid(ed)?\b|bank (letter|verif\w*|statement)|direct deposit|\bcheque\b|\bcheck\b/],
  ['insurance', /\bcoi\b|\binsurance\b|\bacord( ?25)?\b|certificate of (liability )?insurance|\bliability\b/],
  ['authority', /\bauthority\b|\bmc ?\d{4,8}\b|\bmc (cert\w*|letter)\b|operating authority|\bfmcsa\b/],
];
const SAME_SLOT: Record<string, string[]> = { hazmat_coi: ['insurance'], agreement: [], other: [] };
function nameSlot(name: string) {
  const n = ' ' + String(name || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').replace(/[_\-.()[\]+]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const hits = NAME_KINDS.filter(([, re]) => re.test(n)).map(([k]) => k);
  return hits.length === 1 ? hits[0] : null;
}

// ---- carrierListDocuments (shared/api.js :1223) ----
export async function listDocuments(): Promise<any[]> {
  const { data, error } = await supabase.from('documents').select('id,type,file_name,file_path,status,created_at,review_note,reviewed_at').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message || 'Could not load documents.');
  return data || [];
}

// ---- lbAiPrecheck(file, 'noa') (app.js :8307) — 'noa' is a fully checked slot ----
async function aiPrecheck(f: Picked, t: string, legalName: string | null): Promise<Verdict> {
  const t0 = Date.now();
  const failed = (st: string): Record<string, any> => ({ verdict: 'unchecked', ai_failed: true, ai_status: st, ai_ms: Date.now() - t0, doc_label: String(t).toUpperCase(), issues: [], fields: {}, summary: 'The instant AI check could not run (' + st + ') — our compliance team will review this document manually.' });
  try {
    if (!f) return failed('no_file');
    if (f.size > 8 * 1024 * 1024) return failed('too_large');
    const mime = f.type || 'application/pdf';
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) return failed('unsupported_type');
    const b64 = await new File(f.uri).base64();
    if (!b64) return failed('empty_file');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return failed('no_session');
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 50000);
    let r: Response;
    try {
      r = await fetch(ENV.supabaseUrl + '/functions/v1/doc-precheck', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ doc_type: t, slot: t, detect_only: false, mime, data_b64: b64, context: { legal_name: legalName } }),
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
      return Object.assign(failed(j.verdict.ai_status || 'ai_down'), { fields: j.verdict.fields || {}, issues: j.verdict.issues || [] });
    }
    return failed('bad_response');
  } catch {
    return failed('client_error');
  }
}

// ---- uploadDocument (shared/storage.js :25) ----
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
  const body = await new File(file.uri).arrayBuffer();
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

// ---- carrierUploadDocument (shared/api.js :1212) ----
async function saveDocument(type: string, fileName: string, filePath: string, aiVerdict: Verdict) {
  const { error } = await supabase.from('documents').insert({ type, file_name: fileName, file_path: filePath, ...(aiVerdict && typeof aiVerdict === 'object' && !Array.isArray(aiVerdict) ? { ai_verdict: { ...aiVerdict, overridden: aiVerdict.verdict === 'reject' } } : {}) });
  if (error) {
    // the duplicate guard refused the row — remove the just-uploaded copy so no orphan file stays in storage
    if (/^Duplicate file/i.test(error.message || '')) {
      try {
        await supabase.storage.from('documents').remove([filePath]);
      } catch {}
    }
    throw new Error(error.message || 'Could not save the document.');
  }
}

export function NoaBanner() {
  const { p, x, dark } = useCp();
  const { go, ov } = useCarrier();
  const [pp, setPp] = useState<any>(null); // the payment profile, only once the card should show
  const [file, setFile] = useState<Picked | null>(null);
  const [label, setLabel] = useState('Upload NOA');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [done, setDone] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    (async () => {
      try {
        const prof = await rpc<any>('cc_my_payment_profile');
        if (!(prof && prof.factoring_noa)) return;
        let docs: any[] = [];
        try {
          docs = await listDocuments();
        } catch {}
        if ((docs || []).some((d) => d.type === 'noa')) return;
        if (alive.current) setPp(prof);
      } catch {}
    })();
    return () => {
      alive.current = false;
    };
  }, []);

  if (!pp) return null;

  if (done)
    return (
      <View style={{ borderRadius: 18, padding: 18, borderWidth: 1.5, borderColor: 'rgba(34,197,94,0.45)', backgroundColor: 'rgba(34,197,94,0.08)' }}>
        <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: x('ok', '#4ade80') }}>✓ NOA letter uploaded — in review</Text>
        <RowS style={{ marginTop: 3 }}>LoadBoot verifies it against your remit-to details (usually a few hours). Track it in Documents — this card disappears on your next visit.</RowS>
      </View>
    );

  // lbSlotGate(v, 'noa', file, canMove = false) — a fixed slot: only "it is correct" or cancel
  const slotGate = (v: Verdict, slot: string): Promise<{ type: string; verdict: Verdict } | null> =>
    new Promise((resolve) => {
      if (!v || !v.wrong_slot || !v.detected_type || v.detected_type === slot) return resolve({ type: slot, verdict: v });
      const to = v.detected_type;
      setGate({
        k: 'slot',
        text: 'This looks like your ' + slotName(to) + (v.doc_label ? ' (' + v.doc_label + ')' : '') + ', not ' + article(slotName(slot)) + '.',
        keep: 'No — it is ' + article(slotName(slot)),
        done: (how) => {
          setGate(null);
          resolve(how === 'cancel' ? null : { type: slot, verdict: Object.assign({}, v, { carrier_kept_slot: true }) });
        },
      });
    });

  // lbPrecheckGate(v): reject → the sheet listing problems + fixes; TRUE = upload anyway, FALSE = fix first
  const precheckGate = (v: Verdict): Promise<boolean> =>
    new Promise((resolve) => {
      if (!v || v.verdict !== 'reject') {
        if (v && v.verdict === 'warning' && v.summary) toast(v.summary, 'action', '⚠ Heads up — check this');
        if (v && v.verdict === 'unchecked') toast('Instant check unavailable right now — your document still goes to our team for review.', 'info', 'Uploading');
        return resolve(true);
      }
      setGate({
        k: 'reject',
        v,
        done: (ok) => {
          setGate(null);
          resolve(ok);
        },
      });
    });

  // lbCheckUpload(file, 'noa') — returns the verdict to store (may be null), or false when nothing should be submitted
  const checkUpload = async (f: Picked, slot: string): Promise<Verdict | false> => {
    let nameKept: string | null = null;
    const nm = nameSlot(f.name);
    if (nm && nm !== slot && !(SAME_SLOT[slot] || []).includes(nm)) {
      const g0 = await slotGate({ wrong_slot: true, detected_type: nm, doc_label: 'the file is named “' + f.name + '”' }, slot);
      if (!g0) return false;
      nameKept = nm; // a fixed slot is never moved, so the answer was "it is correct"
    }
    const pv = await aiPrecheck(f, slot, ov.carrier || null);
    // the carrier already answered the file-name question for this same kind — do not ask twice
    const g = nameKept && pv && pv.detected_type === nameKept ? { type: slot, verdict: Object.assign({}, pv, { carrier_kept_slot: true }) as Verdict } : await slotGate(pv, slot);
    if (!g) return false;
    let v = g.verdict;
    if (nameKept) v = Object.assign({ verdict: 'detected', issues: [], fields: {} }, v || {}, { name_hint: nameKept, name_kept: true });
    // replacing an APPROVED document is never silent
    try {
      const ap = ((await listDocuments()) || []).find((d) => d.type === slot && d.status === 'approved');
      if (ap) {
        const yes = await new Promise<boolean>((res) =>
          Alert.alert(
            '',
            'Your ' + slotName(slot) + ' is already APPROVED (' + (ap.file_name || 'on file') + ').\n\nA new upload does NOT replace it straight away — the approved one stays active until our team approves the new one.\n\nUpload this as a replacement?',
            [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: 'OK', onPress: () => res(true) }],
            { cancelable: true, onDismiss: () => res(false) },
          ),
        );
        if (!yes) return false;
      }
    } catch {}
    if (!(await precheckGate(v))) return false;
    return v;
  };

  const choose = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, multiple: false });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      const a = r.assets[0];
      setFile({ uri: a.uri, name: a.name, size: a.size ?? new File(a.uri).size ?? 0, type: a.mimeType || '' });
    } catch (e) {
      setStatus((e as Error)?.message || 'Upload failed.');
    }
  };

  const upload = async () => {
    if (!file) return setStatus('Choose the NOA PDF first.');
    setBusy(true);
    setLabel('Checking…');
    const pv = await checkUpload(file, 'noa');
    if (pv === false) {
      setBusy(false);
      setLabel('Upload NOA');
      setStatus('Nothing was submitted — fix it with your factor first.');
      return;
    }
    setLabel('Uploading…');
    try {
      const m = await uploadDocument(file, 'noa');
      await saveDocument('noa', m.fileName, m.path, pv);
      if (alive.current) setDone(true);
    } catch (e) {
      setBusy(false);
      setLabel('Upload NOA');
      setStatus((e as Error)?.message || 'Upload failed.');
    }
  };

  return (
    <View style={{ borderRadius: 18, padding: 18, borderWidth: 1.5, borderColor: 'rgba(139,92,246,0.5)', backgroundColor: 'rgba(139,92,246,0.08)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 4 }}>
        <View style={{ marginTop: 5 }}>
          <Icon name="bank" size={15} color={p.ink} />
        </View>
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink }}>One step left on factoring — upload your NOA letter</Text>
      </View>
      <RowS style={{ marginTop: 4, marginBottom: 8, lineHeight: 19.97 }}>
        {'You activated factoring with ' + (pp.factoring_company || 'your factor') + ' but the Notice of Assignment letter (PDF from your factor) is not on file. Upload it right here — LoadBoot verifies it and brokers see “verified” on every pay panel.'}
      </RowS>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {/* <input type="file" accept=".pdf"> — the browser's own "Choose File / No file chosen" */}
        <Pressable accessibilityRole="button" onPress={choose} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '100%' }}>
          <View style={{ marginRight: 10, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.16)' : '#d7e0ec', backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#eef2f7' }}>
            <Text style={{ fontFamily: w[700], fontSize: 13.44, color: dark ? '#eaf1fb' : '#0b1220' }}>Choose File</Text>
          </View>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: w[400], fontSize: 13.6, color: dark ? '#9fb2cc' : '#475569' }}>
            {file ? file.name : 'No file chosen'}
          </Text>
        </Pressable>
        <CpBtn size="sm" title={label} disabled={busy} onPress={upload} />
        <CpBtn size="sm" ghost title="Open Documents" onPress={() => go('documents')} />
        {status ? <Text style={{ fontFamily: w[700], fontSize: 12.8, color: x('danger', '#f87171') }}>{status}</Text> : null}
      </View>

      {gate && gate.k === 'slot' ? (
        <Sheet title="🤖 Wrong slot?" onClose={() => gate.done('cancel')}>
          <RowS style={{ marginTop: 0, marginBottom: 10, lineHeight: 19.97 }}>{gate.text}</RowS>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            <CpBtn size="sm" ghost title={gate.keep} onPress={() => gate.done('keep')} />
            <CpBtn size="sm" ghost title="Cancel" onPress={() => gate.done('cancel')} />
          </View>
        </Sheet>
      ) : null}

      {gate && gate.k === 'reject' ? (
        // closing the sheet with × / back counts as "fix first" (nothing submitted)
        <Sheet title="🤖 Instant check found a problem" onClose={() => gate.done(false)}>
          <RowS style={{ marginTop: 0, marginBottom: 10, lineHeight: 19.97 }}>{gate.v.summary || 'This document will very likely be rejected in review.'}</RowS>
          <View>
            {((gate.v.issues as any[]) || []).slice(0, 5).map((i, n) => (
              <View key={n} style={{ borderLeftWidth: 3, borderLeftColor: i.severity === 'reject' ? x('danger', '#ef4444') : x('gold', '#f59e0b'), paddingVertical: 7, paddingHorizontal: 11, marginVertical: 6, backgroundColor: 'rgba(239,68,68,0.06)', borderTopRightRadius: 9, borderBottomRightRadius: 9 }}>
                <Text style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 21, color: p.ink }}>{i.problem || ''}</Text>
                {i.fix ? <RowS style={{ color: '#16a34a', fontFamily: w[700] }}>{'✔ Fix: ' + i.fix}</RowS> : null}
              </View>
            ))}
          </View>
          <RowS style={{ marginVertical: 10, color: x('ink3', '#94a3b8') }}>Fixing it first saves you a rejection and a re-upload — or send it anyway and our team reviews it manually.</RowS>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            <CpBtn title="✋ I'll fix it first (recommended)" onPress={() => gate.done(false)} style={{ flex: 1, minWidth: 190 }} />
            <CpBtn size="sm" ghost title="Upload anyway" onPress={() => gate.done(true)} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}
