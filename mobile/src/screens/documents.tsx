// Documents — a native copy of loadDocuments() in app/carrier/app.js (:8457–8827):
//   • the factoring NOA reminder (factoring on, no NOA letter on file)
//   • "Scan to PDF" — camera pages → one PDF (the phone's share page stands in for the browser download); the PDF can go
//     straight into a requirement row or onto a trip (BOL / POD) — added 6 Dec 2026 on both web and native (owner's ask)
//   • "What LoadBoot needs from you" — every compliance requirement (cc_pocket_compliance), most urgent first, with the
//     Uploaded → In review → Approved/Rejected tracker, the rejection reason, and its action: Upload / Resubmit /
//     Change (asks first) / Sign + Download (Dispatch Service Agreement) / Start your W-9 + Download / FMCSA verify
//     for the operating authority. Locked while in review.
//   • "Upload an extra document" — kind, required format, the "what it must show" guide, who can open it, the file
//   • "My uploads — review status" (folded on a phone, as on the web below 560 px)
// Every upload runs the web's checks first (components/doc-gates.tsx): file-name hint, AI pre-check, wrong slot,
// already approved, reject gate. The W-9 wizard and the agreement are in ./documents/.
// Not copied: the web's "File shared to LoadBoot" card (the browser's Web Share Target inbox). The phone app needs
// its own share-to-app entry for that, which is native configuration and a new build — listed as open in the checklist.
// Differs from the web on purpose (owner's ask, 3 Dec 2026): line icons on buttons and titles instead of coloured emoji.
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, Text, View } from 'react-native';

import { CardHead, CpBtn, CpCard, Icon, RowS, RowT, StatusPill } from '@/components/cp';
import { Field, Row as CpRow, Select, Sheet } from '@/components/cpx';
import { Muted } from '@/components/cpk';
import { useDocGates } from '@/components/doc-gates';
import { toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { DeepScroll, DeepTarget, docDeep, openDeepLink, useDeepLink } from '@/lib/deep';

import { IdCardSheet } from './dash/id-card-sheet';
import { hydrate, keepLocal, peekLocal } from '@/lib/rcache';
import { FadeIn, Skel, SkelCard } from '@/components/skeleton';
import {
  confirmAsk, DOC_CHOICES, DOC_GUIDE, DOC_TRUST_ALWAYS, docFmt, docLabel, docTrust, extOf, fdate, fmcsaScreen, fmcsaVerify, kb, listDocuments, optionalHelp, pickDoc,
  PRIVACY_DOCS_URL, reqDocType, reqTone, saveDocument, snapDoc, TONE_ORDER, uploadDocument, type Doc, type Picked, type Req,
} from '@/lib/documents';
import { photosToPdf, uploadPodFile, uploadTripDocFile } from '@/lib/my-loads';
import { AgreementSheet, printExecutedAgreement } from '@/screens/documents/agreement';
import { printExecutedW9, W9Wizard } from '@/screens/documents/w9';
import { tones, useCp, w } from '@/theme/cp';

type Data = { reqs: Req[]; att: number; ok: boolean; docs: Doc[]; pp: Record<string, any> | null; carrier: string };
type Open = { k: 'upload'; r: Req; file?: Picked } | { k: 'fmcsa'; r: Req } | { k: 'w9' } | { k: 'agreement' } | null;
/** the PDF Scan to PDF built, waiting for a destination */
type Scan = { f: Picked; n: number };

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);

// ---------------------------------------------------------------- small pieces

/** .cp-err (red) / .cp-err.ok (green) */
export function Msg({ text, ok }: { text: string; ok?: boolean }) {
  const { x } = useCp();
  if (!text) return null;
  return <Text style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 20, color: ok ? x('ok', '#4ade80') : x('danger', '#f87171'), marginTop: 6 }}>{text}</Text>;
}

/** <input type=file> — the phone's file list, and the camera where photos are allowed */
/** "PDF", "PDF or photo", "PDF, photo or Word" — short enough for one line on a phone */
const fmtLine = (exts: string[]) => {
  const has = (l: string[]) => exts.some((e) => l.includes(e));
  const out = [has(['pdf']) && 'PDF', has(['jpg', 'jpeg', 'png', 'webp', 'heic']) && 'photo', has(['doc', 'docx']) && 'Word'].filter(Boolean) as string[];
  return out.length < 2 ? out.join('') : out.slice(0, -1).join(', ') + ' or ' + out[out.length - 1];
};

export function FileBox({ file, onPick, exts, busy }: { file: Picked | null; onPick: (f: Picked | null) => void; exts: string[]; busy?: boolean }) {
  const { p, dark } = useCp();
  const photos = exts.some((e) => ['jpg', 'jpeg', 'png', 'webp'].includes(e));
  const run = async (how: 'file' | 'camera') => {
    try {
      const f = how === 'file' ? await pickDoc(exts) : await snapDoc();
      if (f) onPick(f);
    } catch (e) {
      toast(errOf(e, 'Could not open the file.'), 'urgent');
    }
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose file"
        disabled={busy}
        onPress={() => run('file')}
        style={({ pressed }) => ({ flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderStyle: 'dashed', borderColor: dark ? 'rgba(255,255,255,0.22)' : '#C9D4E3', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: p.field, opacity: pressed ? 0.85 : 1 })}>
        <Icon name={file ? 'file' : 'upload'} size={18} color={file ? '#0883F7' : p.ink2} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 13.6, color: p.fieldInk }}>
            {file ? file.name : 'Choose file'}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 11.5, color: p.ink2 }}>
            {file ? kb(file.size) + ' KB · tap to change' : fmtLine(exts)}
          </Text>
        </View>
      </Pressable>
      {photos ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" disabled={busy} onPress={() => run('camera')} style={({ pressed }) => ({ width: 50, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 11, borderColor: p.ghostLine, backgroundColor: p.ghost, opacity: pressed ? 0.85 : 1 })}>
          <Icon name="camera" size={19} color={p.ghostInk} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** lbDocGuideCard(t) — what the document must show; the COI one carries the ready-made message for the agent */
export function GuideCard({ t, carrier }: { t: string; carrier: string }) {
  const { p } = useCp();
  const [copied, setCopied] = useState(false);
  const g = DOC_GUIDE[t];
  if (!g) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: p.line, borderLeftWidth: 4, borderLeftColor: '#0883F7', borderRadius: 14, padding: 14, backgroundColor: 'rgba(8,131,247,0.05)' }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
        <View style={{ marginTop: 3 }}>
          <Icon name={g.icon} size={15} color="#0883F7" sw={2} />
        </View>
        <RowT style={{ flex: 1, fontSize: 14.72 }}>{g.title}</RowT>
      </View>
      {g.items.map((it) => (
        <RowS key={it} style={{ marginTop: 3 }}>
          {it}
        </RowS>
      ))}
      {g.script ? (
        <CpBtn
          size="sm"
          ghost
          icon={copied ? 'check' : 'copy'}
          title={copied ? 'Copied — paste it in a text or email to your insurance agent' : 'Copy ready-made message for your insurance agent'}
          onPress={async () => {
            await Clipboard.setStringAsync(g.script!(carrier || null));
            setCopied(true);
            setTimeout(() => setCopied(false), 3000);
          }}
          style={{ marginTop: 8 }}
        />
      ) : null}
    </View>
  );
}

/** docTrustBadge(key) — who can open this kind of document */
export function TrustBadge({ t }: { t: string }) {
  const { dark } = useCp();
  const s = docTrust(t);
  const accent = s.strong ? '#15803d' : '#0883F7';
  const ink = dark ? '#B9C6DB' : '#334155';
  return (
    <View style={{ paddingVertical: 10, paddingHorizontal: 12, borderLeftWidth: 3, borderLeftColor: accent, backgroundColor: s.strong ? 'rgba(21,128,61,0.06)' : 'rgba(8,131,247,0.05)', borderTopRightRadius: 10, borderBottomRightRadius: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
        <View style={{ marginTop: 1 }}>
          <Icon name={s.strong ? 'lock' : 'eye'} size={14} color={accent} sw={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[700], fontSize: 12.48, letterSpacing: 0.75, textTransform: 'uppercase', color: accent }}>Who can open this</Text>
          <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: ink, marginTop: 2 }}>{s.who}</Text>
        </View>
      </View>
      <View style={{ marginTop: 7, paddingTop: 7, borderTopWidth: 1, borderTopColor: 'rgba(100,116,139,0.16)', opacity: 0.85 }}>
        <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 19.7, color: ink }}>
          {DOC_TRUST_ALWAYS + ' '}
          <Text accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_DOCS_URL)} style={{ fontFamily: w[700], color: accent }}>
            See the full list →
          </Text>
        </Text>
      </View>
    </View>
  );
}

/** the picked file "on the spot": a photo, or a file line (uploadFor's prev2) */
function Preview({ f }: { f: Picked }) {
  const { p } = useCp();
  return (
    <View style={{ gap: 6 }}>
      {/^image\//.test(f.type) ? (
        <Image source={{ uri: f.uri }} contentFit="contain" style={{ width: '100%', height: 220, borderRadius: 12, borderWidth: 1, borderColor: p.line }} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: p.line, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
          <Icon name="docs" size={22} color="#0883F7" />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={2} style={{ fontFamily: w[800], fontSize: 13, color: p.ink }}>
              {f.name}
            </Text>
            <RowS style={{ marginTop: 0 }}>{(f.type || 'file') + ' · ' + kb(f.size) + ' KB'}</RowS>
          </View>
        </View>
      )}
      <RowS style={{ marginTop: 0 }}>Check the preview — this exact file goes to review.</RowS>
    </View>
  );
}

// ---------------------------------------------------------------- one requirement (reqRow)

/** the row still shows "Start your W-9" / "Sign": not approved and not waiting in review (ReqRow's inReview) */
function startable(r: Req, d: Doc | null) {
  const stateIdx = r.status === 'valid' ? 3 : r.status === 'rejected' ? 2 : r.status === 'pending' || d ? 2 : 0;
  const rejected = r.status === 'rejected' || !!(d && d.status === 'rejected');
  return r.status !== 'valid' && !(stateIdx >= 2 && !rejected);
}

function ReqRow({ r, doc, onUpload, onChange, onSign, onAgrDl, onW9, onW9Dl }: { r: Req; doc: Doc | null; onUpload: () => void; onChange: () => void; onSign: () => void; onAgrDl: () => void; onW9: () => void; onW9Dl: () => void }) {
  const { x, dark } = useCp();
  const k = reqTone(r);
  const tone = tones(x)[k.t];
  const d = doc;
  // the tracker: Uploaded → In review → Approved (or Rejected with the reason)
  const stateIdx = r.status === 'valid' ? 3 : r.status === 'rejected' ? 2 : r.status === 'pending' || d ? 2 : 0;
  const rejected = r.status === 'rejected' || !!(d && d.status === 'rejected');
  const steps: [string, string | null][] = [
    ['Uploaded', d ? fdate(d.created_at) : null],
    ['In review', stateIdx >= 2 && !rejected && r.status !== 'valid' ? 'dispatch team — usually a few hours' : rejected ? fdate(d && d.reviewed_at) : null],
    [rejected ? 'Rejected' : 'Approved', r.status === 'valid' ? fdate(d && d.reviewed_at) || '✓' : null],
  ];
  const why = (rejected && ((d && d.review_note) || r.note)) || '';
  const inReview = stateIdx >= 2 && !rejected && r.status !== 'valid';
  const actionable = r.status !== 'valid' && !inReview;
  const isAgr = r.doc_type === 'dispatch_agreement' || /dispatch service agreement/i.test(r.name || '');
  const isW9 = r.doc_type === 'w9' || r.requirement_key === 'w9' || /\bw-?9\b/i.test(r.name || '');
  const pillBg = rejected ? 'rgba(220,38,38,0.1)' : tone.bg;
  const pillFg = rejected ? (dark ? '#f87171' : '#b91c1c') : tone.c;
  const pillTxt = rejected ? 'Rejected' : r.status === 'valid' ? 'Approved ✓' : stateIdx >= 2 ? 'In review' : tone.label;
  let btn: ReactNode = null;
  if (isAgr) btn = r.status === 'valid' ? <CpBtn size="sm" ghost icon="download" title="Download" onPress={onAgrDl} /> : inReview ? null : <CpBtn size="sm" icon="pen" title="Sign" onPress={onSign} />;
  else if (isW9) btn = r.status === 'valid' ? <CpBtn size="sm" ghost icon="download" title="Download" onPress={onW9Dl} /> : inReview ? null : <CpBtn size="sm" icon="file" title="Start your W-9" onPress={onW9} />;
  else if (actionable) btn = <CpBtn size="sm" icon={rejected ? 'refresh' : 'upload'} title={rejected ? 'Resubmit' : 'Upload'} onPress={onUpload} />;
  else if (r.status === 'valid') btn = <CpBtn size="sm" ghost icon="pen" title="Change" onPress={onChange} />;
  const off = x('ink', '#e2e8f0');
  return (
    <View style={{ borderLeftWidth: 4, borderLeftColor: rejected ? '#dc2626' : tone.c, borderRadius: 8, paddingLeft: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: dark ? 'rgba(255,255,255,0.07)' : '#f1f5f9' }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <RowT>{r.name}</RowT>
          <RowS>{r.mandatory ? 'Required' + (d ? ' · ' + (d.file_name || '') : ' · ' + k.why) : d ? 'Optional · ' + (d.file_name || '') : optionalHelp(r)}</RowS>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 8 }}>
          <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: pillBg }}>
            <Text style={{ fontFamily: w[800], fontSize: 11.52, lineHeight: 17.86, letterSpacing: 0.115, color: pillFg }}>{pillTxt}</Text>
          </View>
        </View>
      </View>
      {btn ? <View style={{ flexDirection: 'row', marginTop: 8 }}>{btn}</View> : null}
      {stateIdx > 0 ? (
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 9, marginBottom: 2 }}>
          {steps.map(([lbl, sub], si) => {
            const on = si < stateIdx;
            const last = si === 2;
            const col = last && rejected && on ? '#dc2626' : on ? (last && r.status === 'valid' ? '#16a34a' : '#0883F7') : off;
            return (
              <View key={si} style={{ flex: 1, alignItems: 'center' }}>
                <View style={{ alignSelf: 'stretch', height: 5, borderRadius: 99, backgroundColor: col, opacity: on ? 1 : 0.18 }} />
                <Text style={{ fontFamily: on ? w[800] : w[500], fontSize: 10, lineHeight: 15, marginTop: 4, color: on ? col : x('ink3', '#94a3b8'), textAlign: 'center' }}>{lbl}</Text>
                {sub ? <Text style={{ fontFamily: w[400], fontSize: 9, lineHeight: 13, color: x('ink3', '#94a3b8'), textAlign: 'center' }}>{sub}</Text> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {why ? (
        <View style={{ marginTop: 6, borderRadius: 9, paddingVertical: 8, paddingHorizontal: 11, backgroundColor: 'rgba(220,38,38,0.08)' }}>
          <Text style={{ fontFamily: w[700], fontSize: 12, lineHeight: 19.2, color: dark ? '#fca5a5' : '#b91c1c' }}>{'✕ Reason: ' + why}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- uploadFor — "Submit — <requirement>"

function UploadSheet({ r, carrier, preset, onClose, onDone }: { r: Req; carrier: string; /** the PDF from Scan to PDF, already chosen */ preset?: Picked; onClose: () => void; onDone: (slot: string) => void }) {
  const gates = useDocGates(carrier || null);
  const [t, setT] = useState(r.doc_type || reqDocType(r.name));
  const [file, setFile] = useState<Picked | null>(preset ?? null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: '' });
  const submit = async () => {
    if (!file) return setMsg({ t: 'Choose a file first.' });
    setMsg({ t: '' });
    setBusy('Checking your file…');
    try {
      const g = await gates.check(file, t, true);
      if (g === false) {
        setBusy('');
        return setMsg({ t: 'Nothing was submitted — fix it first, then come back and submit the corrected file.', ok: true });
      }
      setT(g.slot);
      setBusy('Uploading — please wait');
      const meta = await uploadDocument(file, g.slot);
      await saveDocument(g.slot, meta.fileName, meta.path, g.verdict);
      setMsg({ t: '✓ Submitted — status is now IN REVIEW. You cannot change it until the review decision.', ok: true });
      setTimeout(() => {
        onClose();
        onDone(g.slot);
      }, 900);
    } catch (e) {
      setBusy('');
      setMsg({ t: errOf(e, 'Upload failed.') });
    }
  };
  return (
    <Sheet title={'Submit — ' + r.name} onClose={onClose}>
      <RowS style={{ marginTop: 0 }}>PDF or photo, up to 25 MB. Choose the file, check the preview, then submit. While in review it is locked — you can change it again only after a decision.</RowS>
      <Select title="Document type" value={t} options={DOC_CHOICES} onChange={setT} />
      <GuideCard t={t} carrier={carrier} />
      <FileBox file={file} onPick={setFile} exts={['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'doc', 'docx']} busy={!!busy} />
      {file ? <Preview f={file} /> : null}
      <Msg text={msg.t} ok={msg.ok} />
      <CpBtn title={busy || 'Submit for review'} icon={busy ? undefined : 'send'} disabled={!file || !!busy} busy={!!busy} onPress={submit} style={{ alignSelf: 'stretch' }} />
      {gates.ui}
    </Sheet>
  );
}

// ---------------------------------------------------------------- verifyAuthority — "Operating authority — verify with FMCSA"

function FmcsaSheet({ onClose, onUpload }: { onClose: () => void; onUpload: () => void }) {
  const { p } = useCp();
  const [mc, setMc] = useState('');
  const [dot, setDot] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: '' });
  const [res, setRes] = useState<{ auth: string; safety: string; oos: string; scr: ReturnType<typeof fmcsaScreen> } | null>(null);
  const verify = async () => {
    const m = mc.trim(), d0 = dot.trim();
    if (!m && !d0) return setMsg({ t: 'Enter your MC or DOT number.' });
    setBusy(true);
    setMsg({ t: '' });
    try {
      // carrierOrg is sent so the result is saved to carrier_safety and reaches the dispatcher (fixed on the web 23 Aug)
      const org = await rpc<string>('cc_my_carrier_org').catch(() => null);
      const d = await fmcsaVerify({ carrierOrg: org || null, mc: m || null, dot: d0 || null });
      const g = (key: string) => {
        const cc = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
        for (const src of [d, d && d.result, d && d.carrier]) {
          if (src && src[key] != null) return src[key];
          if (src && src[cc] != null) return src[cc];
        }
        return null;
      };
      const scr = fmcsaScreen(d);
      const verified = g('authority_verified') === true;
      setRes({ auth: verified ? String(g('authority') || 'checked') : 'could not be confirmed', safety: String(g('safety_rating') || 'none'), oos: String(g('out_of_service') != null ? g('out_of_service') : 'No'), scr });
      if (scr && scr.block) setMsg({ t: scr.title + ' — this cannot be accepted as your authority record.' });
      else if (!verified) setMsg({ t: 'FMCSA has not published authority records for this number yet. Nothing was recorded — upload your authority letter (PDF) instead, or try again later.' });
      else if (d && d.saved === false) setMsg({ t: 'FMCSA confirmed your authority, but we could not save it to your file. Please try again.' });
      else {
        setMsg({ t: '✓ FMCSA verified — sent to your dispatcher for approval.', ok: true });
        return; // stays "Verifying…"-free but the button is not offered again, as on the web
      }
      setBusy(false);
    } catch (e) {
      setBusy(false);
      setMsg({ t: errOf(e, 'FMCSA verification failed — try again or upload the authority letter instead.') });
    }
  };
  const done = msg.ok;
  const ann = res && res.scr && (res.scr.block || res.scr.flag) ? res.scr : null;
  const [annBg, annLine] = ann ? p.ann[ann.block ? 'emergency' : 'warning'] : ['', ''];
  return (
    <Sheet title="Operating authority — verify with FMCSA" onClose={onClose}>
      <RowS style={{ marginTop: 0 }}>Enter EITHER your MC or your USDOT — one is enough. We verify it live from FMCSA; nothing to upload for this verification step.</RowS>
      <Field value={mc} onChangeText={setMc} placeholder="MC number — 6, 7 or 8 digits" keyboardType="number-pad" />
      <Field value={dot} onChangeText={setDot} placeholder="USDOT number (e.g. 3456789)" keyboardType="number-pad" />
      <CpBtn title={busy && !done ? 'Verifying with FMCSA…' : 'Verify with FMCSA'} icon="shield" fill={['#0e7490', '#06b6d4']} shadow="0px 8px 18px -10px rgba(6,182,212,0.55)" disabled={busy || done} busy={busy && !done} onPress={verify} style={{ alignSelf: 'stretch' }} />
      <Msg text={msg.t} ok={msg.ok} />
      {res ? (
        <CpCard style={{ padding: 14 }}>
          <CpRow>
            <Text style={{ fontFamily: w[400], fontSize: 14.4, color: p.ink }}>Authority</Text>
            <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{res.auth}</Text>
          </CpRow>
          <CpRow>
            <Text style={{ fontFamily: w[400], fontSize: 14.4, color: p.ink }}>Safety rating</Text>
            <Text style={{ fontFamily: w[400], fontSize: 14.4, color: p.ink }}>{res.safety}</Text>
          </CpRow>
          <CpRow>
            <Text style={{ fontFamily: w[400], fontSize: 14.4, color: p.ink }}>Out of service</Text>
            <Text style={{ fontFamily: w[400], fontSize: 14.4, color: p.ink }}>{res.oos}</Text>
          </CpRow>
          {ann ? (
            <View style={{ marginTop: 8, borderRadius: 12, padding: 12, backgroundColor: annBg, borderLeftWidth: 4, borderLeftColor: annLine }}>
              <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{ann.title}</Text>
              <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.annBody, marginTop: 3 }}>{ann.msg}</Text>
            </View>
          ) : null}
          <RowS style={{ marginTop: 8 }}>Live from FMCSA (SAFER/QCMobile) via MC/DOT — nothing to upload for this verification.</RowS>
        </CpCard>
      ) : null}
      <CpBtn size="sm" ghost icon="upload" title="Or upload authority letter (PDF) instead" onPress={onUpload} style={{ marginTop: 4 }} />
    </Sheet>
  );
}

// ---------------------------------------------------------------- the page

export default function Documents() {
  const { p } = useCp();
  const { ov } = useCarrier();
  const [data, setData] = useState<Data | null>(() => peekLocal<Data>('documents') ?? null);
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  // bl_comp_0666: #documents/id-cards (bell / email) opens the insurance ID-card sheet straight away
  const [idCards, setIdCards] = useState(false);
  useDeepLink('documents', (id) => {
    if (id !== 'id-cards') return false;
    setIdCards(true);
    return true;
  });

  useEffect(() => {
    let on = true;
    hydrate().then(() => on && setData((cur) => cur ?? peekLocal<Data>('documents') ?? null));
    (async () => {
      let c: any;
      try {
        c = await rpc('cc_pocket_compliance');
      } catch {
        c = { requirements: [] };
      }
      const reqs: Req[] = ((c && c.requirements) || []).slice();
      let docs: Doc[] = [];
      try {
        docs = await listDocuments();
      } catch {}
      let pp: any = null;
      try {
        pp = await rpc('cc_my_payment_profile');
      } catch {}
      // the web counts "needs attention" before it adds the NOA card below
      const att = reqs.filter((r) => reqTone(r).t === 'urgent').length;
      // factoring active → the NOA becomes a first-class requirement (tracker + Upload / Resubmit)
      if (pp && pp.factoring_noa && !reqs.some((r) => r.doc_type === 'noa' || /assignment/i.test(r.name || ''))) {
        const nd = docs.find((d) => d.type === 'noa');
        reqs.push({ name: 'Factoring NOA (Notice of Assignment) — ' + (pp.factoring_company || 'your factor'), doc_type: 'noa', mandatory: true, status: nd ? (nd.status === 'approved' ? 'valid' : nd.status === 'rejected' ? 'rejected' : 'pending') : 'missing' });
      }
      if (on) {
        const d: Data = { reqs, att, ok: !!(c && c.mandatory_ok), docs, pp, carrier: (c && c.carrier) || '' };
        keepLocal('documents', d);
        setData(d);
        setPulling(false);
      }
    })();
    return () => {
      on = false;
    };
  }, [round]);

  const refresh = <RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), reload())} />;
  if (!data)
    return (
      <View style={{ flex: 1, backgroundColor: p.bg, padding: 14, gap: 14 }}>
        <SkelCard lines={1} tall={44} />
        <SkelCard lines={5} />
        <SkelCard lines={2} />
      </View>
    );

  const latest = (t: string) => data.docs.find((d) => d.type === t) || null; // the list is newest-first
  const needAttention = data.att;
  const sorted = data.reqs.slice().sort((a, b) => TONE_ORDER[reqTone(a).t] - TONE_ORDER[reqTone(b).t]);
  const agrCarrier = data.carrier;
  const changeDoc = async (r: Req, file?: Picked) => {
    const critical = r.mandatory && /authorit|insur|coi|mc\/dot|mcs-?150/i.test(r.name || '');
    const impact = critical
      ? 'This is a REQUIRED document. Changing it sends your account back to PENDING and pauses booking until the Command Center re-approves the new file.'
      : r.mandatory
        ? 'This document will go back to In review. Keep it current to avoid a booking pause.'
        : 'This optional document will go back to In review — your booking stays open.';
    if (!(await confirmAsk('Change “' + r.name + '”?\n\n' + impact + '\n\nContinue?'))) return;
    // a scanned PDF goes to the upload sheet, even for the authority (the web does the same)
    if (file) return setOpen({ k: 'upload', r, file });
    setOpen(r.doc_type === 'authority' || /authorit|mc\/dot/i.test(r.name || '') ? { k: 'fmcsa', r } : { k: 'upload', r });
  };
  const agrDl = async (r: Req) => {
    let sig: any = {};
    try {
      sig = (await rpc('cc_carrier_agreement_signature', { p_org: null })) || {};
    } catch {}
    printExecutedAgreement({ carrier: agrCarrier, signer: (sig && sig.signer_name) || '', date: (sig && sig.signed_date) || '', approved: r.status === 'valid' });
  };
  const w9Dl = async (r: Req) => {
    let w9: any = {};
    try {
      w9 = (await rpc('cc_carrier_w9', { p_org: null })) || {};
    } catch {}
    printExecutedW9(Object.assign({}, w9, { approved: r.status === 'valid' }));
  };

  return (
    <DeepScroll contentContainerStyle={{ padding: 14, paddingBottom: 28, gap: 14 }} keyboardShouldPersistTaps="handled" refreshControl={refresh}>
      <FadeIn style={{ gap: 14 }}>
      {data.pp && data.pp.factoring_noa && !latest('noa') ? (
        <View style={{ borderRadius: 18, padding: 18, borderWidth: 1.5, borderColor: 'rgba(139,92,246,0.5)', backgroundColor: 'rgba(139,92,246,0.08)' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="bank" size={15} color={p.ink} />
            <Text style={{ flex: 1, fontFamily: w[800], fontSize: 16, lineHeight: 24.8, color: p.ink }}>Upload your factor’s NOA letter</Text>
          </View>
          <RowS style={{ marginTop: 4, lineHeight: 20.6 }}>
            {'You activated factoring with ' + (data.pp.factoring_company || 'your factor') + ' but the Notice of Assignment letter is not on file yet. Get the PDF from your factoring company, then upload it below with type “Factoring NOA” — LoadBoot verifies it against your remit-to details and brokers see “verified” on every pay panel.'}
          </RowS>
        </View>
      ) : null}

      <ScanCard
        scan={scan}
        setScan={setScan}
        reqs={data.reqs}
        latest={latest}
        onDoc={(r, f) => setOpen({ k: 'upload', r, file: f })}
        onReplace={(r, f) => changeDoc(r, f)}
      />

      {idCards ? <IdCardSheet onClose={() => setIdCards(false)} onDone={reload} /> : null}
      <DeepTarget tab="documents" ids={['checklist']}>
      <CpCard tour="docs-list">
        <CardHead title="What LoadBoot needs from you" sub={data.ok && !needAttention ? 'All required documents are in ✓' : needAttention ? needAttention + ' required item' + (needAttention > 1 ? 's' : '') + ' need' + (needAttention > 1 ? '' : 's') + ' attention' : 'Some documents still needed'} />
        {sorted.length ? (
          <View style={{ gap: 6 }}>
            {sorted.map((r, i) => (
              <DeepTarget
                key={r.name + i}
                tab="documents"
                {...docDeep(r.doc_type || reqDocType(r.name) || r.requirement_key || 'other')}
                radius={10}
                // #documents/w9 · /agreement press "Start your W-9" / "Sign" — only while that button is on the row (the web's docbtn-*)
                onOpen={() => {
                  if (startable(r, latest(r.doc_type || reqDocType(r.name)))) setOpen(docDeep(r.doc_type || reqDocType(r.name) || '').open.includes('w9') ? { k: 'w9' } : { k: 'agreement' });
                }}>
              <ReqRow
                r={r}
                doc={latest(r.doc_type || reqDocType(r.name))}
                onUpload={() => setOpen({ k: 'upload', r })}
                onChange={() => changeDoc(r)}
                onSign={() => setOpen({ k: 'agreement' })}
                onAgrDl={() => agrDl(r)}
                onW9={() => setOpen({ k: 'w9' })}
                onW9Dl={() => w9Dl(r)}
              />
              </DeepTarget>
            ))}
          </View>
        ) : (
          <Muted>No requirements listed.</Muted>
        )}
      </CpCard>
      </DeepTarget>

      <DeepTarget tab="documents" ids={['upload']}>
        <ExtraUpload key={'x' + round} docs={data.docs} carrier={ov.carrier || data.carrier} reload={reload} />
      </DeepTarget>

      <MyUploads key={'u' + round} />
      </FadeIn>

      {open && open.k === 'upload' ? (
        <UploadSheet
          r={open.r}
          carrier={ov.carrier || data.carrier}
          preset={open.file}
          onClose={() => setOpen(null)}
          onDone={(slot) => {
            reload();
            if (!open.file) return;
            // from Scan to PDF: the scan is used up; land on the row it went to (never on a Sign / Start button)
            setScan(null);
            if (!['w9', 'agreement', 'dispatch_agreement'].includes(slot)) openDeepLink('documents', slot);
          }}
        />
      ) : null}
      {open && open.k === 'fmcsa' ? <FmcsaSheet onClose={() => setOpen(null)} onUpload={() => setOpen({ k: 'upload', r: open.r })} /> : null}
      {open && open.k === 'w9' ? <W9Wizard carrier={agrCarrier} onClose={() => setOpen(null)} onDone={reload} /> : null}
      {open && open.k === 'agreement' ? <AgreementSheet onClose={() => setOpen(null)} onSigned={reload} /> : null}
    </DeepScroll>
  );
}

// ---------------------------------------------------------------- Scan to PDF

/** which rows a scanned PDF can go into: everything that takes an upload (the W-9 and the agreement are signed in the app) */
function scanRows(reqs: Req[], latest: (t: string) => Doc | null) {
  const signedHere = (r: Req) => r.doc_type === 'dispatch_agreement' || /dispatch service agreement/i.test(r.name || '') || r.doc_type === 'w9' || r.requirement_key === 'w9' || /\bw-?9\b/i.test(r.name || '');
  const st = (r: Req) => {
    const d = latest(r.doc_type || reqDocType(r.name));
    const si = r.status === 'valid' ? 3 : r.status === 'rejected' ? 2 : r.status === 'pending' || d ? 2 : 0;
    const rej = r.status === 'rejected' || !!(d && d.status === 'rejected');
    return { valid: r.status === 'valid', inReview: si >= 2 && !rej && r.status !== 'valid', rej };
  };
  const rows = reqs.filter((r) => !signedHere(r));
  return {
    st,
    need: rows.filter((r) => !st(r).valid && !st(r).inReview).sort((x, y) => (y.mandatory ? 1 : 0) - (x.mandatory ? 1 : 0)),
    onFile: rows.filter((r) => st(r).valid),
    locked: rows.filter((r) => st(r).inReview),
  };
}

function SecT({ children }: { children: string }) {
  const { x } = useCp();
  return <Text style={{ fontFamily: w[800], fontSize: 11, lineHeight: 16, letterSpacing: 0.55, textTransform: 'uppercase', color: x('ink3', '#64748b'), marginTop: 14, marginBottom: 2 }}>{children}</Text>;
}

/** one choice in the "Where does this PDF go?" / trip lists */
function PickRow({ title, sub, chip, onPress }: { title: string; sub?: string; chip?: [string, string, string] | null; onPress: () => void }) {
  const { p, dark } = useCp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: dark ? 'rgba(255,255,255,0.07)' : '#f1f5f9', opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1 }}>
        <RowT>{title}</RowT>
        {sub ? <RowS>{sub}</RowS> : null}
      </View>
      {chip ? (
        <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: chip[1] }}>
          <Text style={{ fontFamily: w[800], fontSize: 11, lineHeight: 16, color: chip[2] }}>{chip[0]}</Text>
        </View>
      ) : null}
      <Text style={{ fontFamily: w[800], fontSize: 18, color: p.ink, opacity: 0.45 }}>›</Text>
    </Pressable>
  );
}

const TRIP_KINDS: [string, string][] = [
  ['bol_signed', 'Facility-SIGNED BOL (in/out times)'],
  ['pod_signed', 'Facility-SIGNED POD'],
  ['lumper_receipt', 'Lumper receipt'],
  ['gate_ticket', 'Gate ticket'],
  ['stop_photo', 'Dock / stop photo'],
];
const isAct = (t: Record<string, any>) => ['planned', 'dispatched', 'in_transit'].includes(t.status);
const dayOf = (x?: string | null) => (x ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const routeOf = (t: Record<string, any>) => (t.origin || '—') + ' → ' + (t.destination || '—');
const whenOf = (t: Record<string, any>) =>
  isAct(t)
    ? ({ planned: 'Planned', dispatched: 'Dispatched', in_transit: 'In transit' } as Record<string, string>)[t.status] + (t.scheduled_pickup ? ' · pickup ' + dayOf(t.scheduled_pickup) : '')
    : 'Delivered' + (t.delivered_at ? ' ' + dayOf(t.delivered_at) : '');

/**
 * "Attach to a trip (BOL / POD)" — the trip's own two doors (app/carrier/app.js): "Proof of delivery" (cc_pocket_upload_pod,
 * delivered / invoiced only; dispatch reviews it) and "Attach proof" (cc_pocket_upload_trip_doc: signed BOL / POD, lumper
 * receipt…). Trips: active, and delivered in the last 30 days.
 */
function TripSheet({ f, onClose, onDone }: { f: Picked; onClose: () => void; onDone: (msg: string) => void }) {
  const [trips, setTrips] = useState<Record<string, any>[] | null>(null);
  const [err, setErr] = useState('');
  const [t, setT] = useState<Record<string, any> | null>(null);
  const [podDone, setPodDone] = useState(false);
  const [kind, setKind] = useState('bol_signed');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    rpc<Record<string, any>[]>('cc_pocket_trips', { p_limit: 50 }).then(
      (all) => {
        const since = Date.now() - 30 * 86400000;
        const done = (x: Record<string, any>) => ['delivered', 'invoiced'].includes(x.status) && (!x.delivered_at || new Date(x.delivered_at).getTime() >= since);
        setTrips((all || []).filter((x) => isAct(x) || done(x)).sort((a, b) => (isAct(b) ? 1 : 0) - (isAct(a) ? 1 : 0)));
      },
      (e) => setErr(errOf(e, 'Could not load your trips.')),
    );
  }, []);
  const pick = async (x: Record<string, any>) => {
    setMsg('');
    let approved = false;
    if (!isAct(x)) {
      try {
        approved = ((await rpc<any[]>('cc_pocket_trip_pods', { p_trip: x.id })) || []).some((d) => d.status === 'approved');
      } catch {}
    }
    setPodDone(approved);
    setKind(!isAct(x) && !approved ? 'pod' : 'bol_signed');
    setT(x);
  };
  const kinds: [string, string][] = (t && !isAct(t) && !podDone ? ([['pod', 'Proof of delivery (POD)']] as [string, string][]) : []).concat(TRIP_KINDS);
  const attach = async () => {
    if (!t) return;
    setBusy(true);
    setMsg('');
    try {
      if (kind === 'pod') {
        const m = await uploadPodFile(f, t.id);
        await rpc('cc_pocket_upload_pod', { p_trip: t.id, p_path: m.path, p_file_name: m.fileName ?? 'POD', p_content_type: m.contentType ?? null, p_size: m.size ?? null });
      } else {
        const m = await uploadTripDocFile(f, t.id, kind);
        await rpc('cc_pocket_upload_trip_doc', { p_trip: t.id, p_kind: kind, p_path: m.path, p_file_name: m.fileName ?? 'proof', p_content_type: m.contentType ?? null, p_size: m.size ?? null });
      }
      toast(kind === 'pod' ? 'Dispatch will review it — the status shows on the trip under Proof of delivery.' : 'Saved on the trip — it goes into any claim’s evidence automatically.', 'success', 'Attached to the trip ✓');
      onDone('✓ Attached to the trip ' + routeOf(t) + '.');
    } catch (e) {
      setMsg(errOf(e, 'Upload failed.'));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Attach to a trip (BOL / POD)" onClose={onClose}>
      {!t ? (
        err ? (
          <Msg text={err} />
        ) : !trips ? (
          <Muted>Loading your trips…</Muted>
        ) : !trips.length ? (
          <Muted>No active or recently delivered trips. A trip shows here from booking until 30 days after delivery.</Muted>
        ) : (
          <View>
            <RowS style={{ marginTop: 0, marginBottom: 4 }}>Which load is this paper for?</RowS>
            {trips.map((x) => (
              <PickRow key={x.id} title={routeOf(x)} sub={whenOf(x)} onPress={() => pick(x)} />
            ))}
          </View>
        )
      ) : (
        <View style={{ gap: 6 }}>
          <CpBtn size="sm" ghost title="‹ All trips" onPress={() => setT(null)} disabled={busy} fit style={{ alignSelf: 'flex-start' }} />
          <RowT style={{ marginTop: 6 }}>{routeOf(t)}</RowT>
          <RowS>{whenOf(t)}</RowS>
          {podDone ? <Msg text="An approved POD is already on file for this trip." ok /> : null}
          <RowS style={{ fontFamily: w[800], marginTop: 6 }}>What is this paper?</RowS>
          <Select title="What is this paper?" value={kind} options={kinds} onChange={setKind} />
          {kind === 'pod' ? <RowS style={{ marginTop: 0 }}>Dispatch reviews it — the status shows on the trip under Proof of delivery.</RowS> : null}
          <Msg text={msg} />
          <CpBtn title={busy ? 'Attaching…' : 'Attach to this trip'} icon={busy ? undefined : 'upload'} busy={busy} disabled={busy} onPress={attach} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </Sheet>
  );
}

function ScanCard({ scan, setScan, reqs, latest, onDoc, onReplace }: { scan: Scan | null; setScan: (s: Scan | null) => void; reqs: Req[]; latest: (t: string) => Doc | null; onDoc: (r: Req, f: Picked) => void; onReplace: (r: Req, f: Picked) => void }) {
  const { p } = useCp();
  const [pages, setPages] = useState<Picked[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [where, setWhere] = useState<'docs' | 'trip' | null>(null);
  const add = async () => {
    try {
      const f = await snapDoc();
      if (f) {
        setPages((a) => [...a, f]);
        setStatus('');
      }
    } catch (e) {
      toast(errOf(e, 'Could not open the camera.'), 'urgent');
    }
  };
  const make = async () => {
    if (!pages.length) return toast('Add at least one page first.', 'action');
    setBusy(true);
    try {
      const pdf = await photosToPdf(pages);
      const name = 'loadboot-scan-' + new Date().toISOString().slice(0, 10) + '.pdf';
      setScan({ f: { ...pdf, name }, n: pages.length });
      setPages([]);
      setStatus('');
    } catch (e) {
      toast(errOf(e, 'Could not build PDF.'), 'urgent');
    }
    setBusy(false);
  };
  const save = async () => {
    if (!scan) return;
    try {
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(scan.f.uri, { mimeType: 'application/pdf', dialogTitle: scan.f.name, UTI: 'com.adobe.pdf' });
    } catch (e) {
      toast(errOf(e, 'Could not open the share page.'), 'urgent');
    }
  };
  const rows = scanRows(reqs, latest);
  const go = (fn: () => void) => () => {
    setWhere(null);
    fn();
  };
  return (
    <CpCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="scan" size={16} color={p.ink} sw={2} />
        <RowT>Scan to PDF</RowT>
      </View>
      <RowS>Photograph BOL / receipts / permits page by page — get one clean PDF to upload anywhere. Works offline.</RowS>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <CpBtn size="sm" icon="camera" title="Add page" onPress={add} disabled={busy} style={{ flex: 1 }} fit />
        <CpBtn size="sm" ghost icon="file" title={busy ? 'Building…' : 'Make PDF'} onPress={make} disabled={busy} style={{ flex: 1 }} fit />
      </View>
      {pages.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {pages.map((f, i) => (
            <View key={f.uri + i}>
              <Image source={{ uri: f.uri }} contentFit="cover" style={{ width: 74, height: 98, borderRadius: 8, borderWidth: 1, borderColor: p.line }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Remove page" onPress={() => setPages((a) => a.filter((_, j) => j !== i))} style={{ position: 'absolute', top: -8, right: -8, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine }}>
                <Text style={{ fontFamily: w[700], fontSize: 11, color: p.ghostInk }}>✕</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {pages.length || status ? <RowS style={{ marginTop: 6 }}>{pages.length ? pages.length + ' page(s) ready' : status}</RowS> : null}
      {scan ? (
        <View style={{ marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(34,197,94,0.35)', backgroundColor: 'rgba(34,197,94,0.07)', padding: 12, gap: 8 }}>
          <View>
            <RowT>✓ PDF ready</RowT>
            <RowS>{scan.n + ' page' + (scan.n > 1 ? 's' : '') + ' · ' + scan.f.name + ' · ' + Math.max(1, Math.round(scan.f.size / 1024)) + ' KB'}</RowS>
          </View>
          <CpBtn icon="file" title="Attach to my documents" onPress={() => setWhere('docs')} style={{ alignSelf: 'stretch' }} />
          <CpBtn icon="truck" title="Attach to a trip (BOL / POD)" onPress={() => setWhere('trip')} style={{ alignSelf: 'stretch' }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CpBtn size="sm" ghost icon="download" title="Save PDF" onPress={save} style={{ flex: 1 }} />
            <CpBtn size="sm" ghost title="Discard" onPress={() => setScan(null)} fit />
          </View>
        </View>
      ) : null}
      {scan && where === 'docs' ? (
        <Sheet title="Where does this PDF go?" onClose={() => setWhere(null)}>
          <RowS style={{ marginTop: 0 }}>Pick the document this scan is. The next screen shows the PDF before anything is sent.</RowS>
          {rows.need.length ? <SecT>Needed now</SecT> : null}
          {rows.need.map((r, i) => (
            <PickRow
              key={'n' + r.name + i}
              title={r.name}
              sub={(r.mandatory ? 'Required' : 'Optional') + ' · ' + (rows.st(r).rej ? 'rejected — send a new one' : r.status || 'missing')}
              chip={i === 0 ? ['Suggested', 'rgba(8,131,247,0.14)', '#0883F7'] : null}
              onPress={go(() => onDoc(r, scan.f))}
            />
          ))}
          {rows.onFile.length ? <SecT>Replace one on file</SecT> : null}
          {rows.onFile.map((r, i) => (
            <PickRow key={'v' + r.name + i} title={r.name} sub="On file — this replaces it" chip={['Approved ✓', 'rgba(34,197,94,0.14)', '#16a34a']} onPress={go(() => onReplace(r, scan.f))} />
          ))}
          {rows.locked.length ? <RowS style={{ marginTop: 10 }}>{'In review, locked until a decision: ' + rows.locked.map((r) => r.name).join(', ') + '.'}</RowS> : null}
          <SecT>Something else</SecT>
          <PickRow title="Another document" sub="NOA, cargo insurance, rate confirmation… — you pick the type" onPress={go(() => onDoc({ name: 'Another document', doc_type: 'other' } as Req, scan.f))} />
        </Sheet>
      ) : null}
      {scan && where === 'trip' ? (
        <TripSheet
          f={scan.f}
          onClose={() => setWhere(null)}
          onDone={(m) => {
            setWhere(null);
            setScan(null);
            setStatus(m);
          }}
        />
      ) : null}
    </CpCard>
  );
}

// ---------------------------------------------------------------- Upload an extra document

function ExtraUpload({ docs, carrier, reload }: { docs: Doc[]; carrier: string; reload: () => void }) {
  const { x } = useCp();
  const gates = useDocGates(carrier || null);
  const [t, setT] = useState('insurance');
  const [file, setFile] = useState<Picked | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: '' });
  const rule = docFmt(t);
  const up = async () => {
    setMsg({ t: '' });
    if (!file) return setMsg({ t: 'Choose a file first.' });
    // DUPLICATE GUARD: the same kind already pending review → stop the re-upload spiral
    const dup = docs.find((d) => d.type === t && d.status === 'pending');
    if (dup && !(await confirmAsk('A ' + docLabel(t) + ' is ALREADY uploaded and in review (' + (dup.file_name || '') + ') — you do NOT need to send it again.\n\nUpload another copy anyway?')))
      return setMsg({ t: '✓ Already in review — no need to re-upload. LoadBoot verifies it, usually within a few hours.', ok: true });
    if (!rule.exts.includes(extOf(file)))
      return setMsg({ t: 'This document must be ' + (rule.exts.length === 1 ? rule.exts[0].toUpperCase() : rule.exts.map((e) => e.toUpperCase()).join('/')) + ' — ' + rule.label + '. Tip: use Scan to PDF above to turn photos into a proper PDF.' });
    setBusy('Checking your file…');
    try {
      const g = await gates.check(file, t, true);
      if (g === false) {
        setBusy('');
        return setMsg({ t: 'Nothing was submitted — fix it with your agent, then upload the corrected file here.', ok: true });
      }
      setT(g.slot);
      setBusy('Uploading — please wait');
      const meta = await uploadDocument(file, g.slot);
      await saveDocument(g.slot, meta.fileName, meta.path, g.verdict);
      setFile(null);
      setMsg({ t: '✓ Uploaded — in review. You will NOT be asked again; track it right here.', ok: true });
      toast('✓ Document received — status is IN REVIEW. No need to upload it again.', 'success', 'Uploaded');
      // a factoring NOA without a factoring profile cannot route broker payments
      if (g.slot === 'noa') {
        try {
          const pp = await rpc<any>('cc_my_payment_profile');
          if (!(pp && pp.factoring_noa)) toast('You uploaded a factoring NOA but factoring is NOT set up yet — go to Finance → Factoring and add your factor’s remit-to details, otherwise brokers still see your own bank.', 'action', 'One more step');
        } catch {}
      }
      setBusy('');
      reload();
    } catch (e) {
      setBusy('');
      setMsg({ t: errOf(e, 'Upload failed.') });
    }
  };
  return (
    <CpCard>
      <CardHead title="Upload an extra document" sub="Anything not listed above — permits, lease agreements, references" />
      <RowS style={{ marginTop: 0, marginBottom: 6 }}>PDF or photo, up to 25 MB. Stored privately; only you and LoadBoot staff can see it.</RowS>
      <View style={{ gap: 10 }}>
        <Select title="Document type" value={t} options={DOC_CHOICES} onChange={(v) => (setT(v), setFile(null))} />
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <View style={{ marginTop: 2 }}>
            <Icon name="pin" size={14} color={x('warn', '#b45309')} sw={2} />
          </View>
          <Text style={{ flex: 1, fontFamily: w[700], fontSize: 12.48, lineHeight: 19.34, color: x('gold', '#b45309') }}>{'Required format: ' + rule.label}</Text>
        </View>
        <GuideCard t={t} carrier={carrier} />
        <TrustBadge t={t} />
        <FileBox file={file} onPick={setFile} exts={rule.exts} busy={!!busy} />
        <Msg text={msg.t} ok={msg.ok} />
        <CpBtn title={busy || 'Upload document'} icon={busy ? undefined : 'upload'} disabled={!!busy} busy={!!busy} onPress={up} style={{ alignSelf: 'stretch' }} />
      </View>
      {gates.ui}
    </CpCard>
  );
}

// ---------------------------------------------------------------- My uploads — review status

function MyUploads() {
  const { p } = useCp();
  const [show, setShow] = useState(false); // <details open> only above 560 px — always folded on a phone
  const [docs, setDocs] = useState<Doc[] | null | 'err'>(null);
  const loaded = useRef(false);
  useEffect(() => {
    if (!show || loaded.current) return;
    loaded.current = true;
    listDocuments().then(
      (d) => setDocs((d || []).filter((x) => String(x.status || '') !== 'superseded')),
      () => setDocs('err'),
    );
  }, [show]);
  return (
    <CpCard>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: show }} onPress={() => setShow(!show)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <CardHead title="My uploads — review status" sub="Every file you sent, incl. plan-of-action attachments · tap to open" />
        </View>
        <View style={{ marginBottom: 12, transform: [{ rotate: show ? '180deg' : '0deg' }] }}>
          <Text style={{ fontFamily: w[700], fontSize: 13, color: p.ink2 }}>▾</Text>
        </View>
      </Pressable>
      {show ? (
        docs === null ? (
          <View style={{ gap: 9 }}>
            <Skel h={11} w="92%" r={5} />
            <Skel h={11} w="70%" r={5} />
          </View>
        ) : docs === 'err' ? (
          <Muted>Could not load.</Muted>
        ) : docs.length ? (
          <View>
            {docs.map((d) => (
              <CpRow key={d.id}>
                <View style={{ flex: 1 }}>
                  <RowT>{docLabel(d.type)}</RowT>
                  <RowS>{d.file_name + (d.created_at ? ' · submitted ' + new Date(d.created_at).toLocaleDateString('en-US') : '') + ((d.status || 'pending') === 'pending' ? ' · awaiting review' : '')}</RowS>
                </View>
                <StatusPill status={d.status || 'pending'} />
              </CpRow>
            ))}
          </View>
        ) : (
          <Muted>No documents uploaded yet.</Muted>
        )
      ) : null}
    </CpCard>
  );
}
