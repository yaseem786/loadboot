// Onboarding step 5 — Documents: docStep() in app/carrier/app.js (:9098). The checklist (required first; Upload /
// Upload the corrected one / Change / Update / Start W-9 / Sign; the rejection reason; the COI holder box on an open
// COI row) and the hazmat warning. Only the document cards (owner, 13 Dec 2026): each card carries the file that was
// sent for it, and a rejected card shows what the document must contain; no manual upload box, no "Files you sent".
// Every upload runs the same gates as the Documents page (components/doc-gates.tsx).
import { use, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { CpBtn, Icon, Pill, RowS, RowT } from '@/components/cp';
import { useDocGates } from '@/components/doc-gates';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { DeepTarget, docDeep } from '@/lib/deep';
import { confirmAsk, docFmt, extOf, listDocuments, optionalHelp, pickDoc, saveDocument, replaceDocument, uploadDocument, type Doc, type Picked, type Req } from '@/lib/documents';
import { noaReq, onbDocTypes } from '@/lib/onboarding';
import { BadCtx, BadMark } from '@/screens/onboarding/kit';
import { GuideCard } from '@/screens/documents';
import { AgreementSheet } from '@/screens/documents/agreement';
import { W9Wizard } from '@/screens/documents/w9';
import { useCp, w } from '@/theme/cp';

import { CoiHolderSheet } from './parts';

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);
/** icon-tile colours per card state: [light bg, light ink], [dark bg, dark ink] - the web's .ob2-doc-ic */
const TILE: Record<string, [[string, string], [string, string]]> = {
  ok: [['#dcfce7', '#15803d'], ['rgba(52,211,153,0.16)', '#34d399']],
  rev: [['#dbeafe', '#1d4ed8'], ['rgba(59,157,255,0.18)', '#7cc0ff']],
  need: [['#fee2e2', '#b91c1c'], ['rgba(248,113,113,0.16)', '#f87171']],
  opt: [['#eef2f7', '#64748b'], ['rgba(255,255,255,0.08)', '#a9b8cf']],
};
/** a block's head: icon tile, title, one quiet line, and an optional chip on the right (the web's .ob2-docs-h) */
function Head({ icon, title, sub, right }: { icon: string; title: string; sub: string; right?: ReactNode }) {
  const { dark } = useCp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginHorizontal: 2 }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.10)' }}>
        <Icon name={icon} size={17} color={dark ? '#7cc0ff' : '#0883F7'} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <RowT style={{ fontSize: 14.7 }}>{title}</RowT>
        <RowS style={{ marginTop: 2, ...(dark ? { color: '#a9b8cf' } : null) }}>{sub}</RowS>
      </View>
      {right}
    </View>
  );
}

const ALL_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'doc', 'docx'];

function dtOf(r: Req) {
  let dt = r.doc_type || (/w-?9/i.test(r.name || '') ? 'w9' : /agreement/i.test(r.name || '') ? 'agreement' : '');
  if (/agreement/i.test(dt)) dt = 'agreement';
  if (/^w-?9$/i.test(dt)) dt = 'w9';
  return dt;
}

export function DocsStep({ hazmat, carrier, noa, onComp, onNoa }: { hazmat: boolean; carrier: string; noa?: boolean; onComp: () => void; onNoa?: (on: boolean) => void }) {
  const { x, dark } = useCp();
  const gates = useDocGates(carrier || null);
  const types = onbDocTypes(hazmat);
  const [busy, setBusy] = useState(false);
  // which button started the upload, and how far it is: that button says so, so nobody uploads the same file twice
  const [at, setAt] = useState<{ k: string; up: boolean }>({ k: '', up: false });
  const busyWord = at.up ? 'Uploading — please wait' : 'Checking your file…';
  const [reqs0, setReqs] = useState<Req[] | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [round, setRound] = useState(0);
  const [guide, setGuide] = useState(''); // the rejected card whose "what it must show" list is open
  const [open, setOpen] = useState<'w9' | 'agreement' | null>(null);
  const [coi, setCoi] = useState<{ r: Req; bad: boolean } | null>(null); // the certificate-holder popup, opened by Upload on an open COI row

  useEffect(() => {
    let on = true;
    rpc<any>('cc_pocket_compliance').then(
      (c) => on && setReqs(((c && c.requirements) || []).slice().sort((a: Req, b: Req) => (b.mandatory ? 1 : 0) - (a.mandatory ? 1 : 0))),
      () => {},
    );
    listDocuments().then((d) => {
      if (!on) return;
      const live = (d || []).filter((x) => String(x.status || '') !== 'superseded').sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
      setDocs(live);
      if (noa && onNoa) onNoa(live.some((x) => x.type === 'noa' && ['pending', 'approved'].includes(String(x.status || ''))));
    }, () => {});
    return () => {
      on = false;
    };
  }, [round]);
  const refresh = () => {
    setRound((n) => n + 1);
    onComp();
  };

  /** the web's Upload button: format rule, the gates, then storage + the documents row */
  const upload = async (f: Picked | null, slot: string, k = 'manual', oldId?: string) => {
    if (!f) return;
    const rule = docFmt(slot);
    if (!rule.exts.includes(extOf(f))) {
      const m = 'This document must be ' + (rule.exts.length === 1 ? rule.exts[0].toUpperCase() : rule.exts.map((e) => e.toUpperCase()).join('/')) + ' — ' + rule.label + '.';
      return toast(m, 'urgent', 'Wrong file format');
    }
    setAt({ k, up: false });
    setBusy(true);
    const g = await gates.check(f, slot, true);
    if (g === false) {
      return setBusy(false); // nothing submitted: the check has already said what to fix
    }
    setAt({ k, up: true });
    try {
      const m = await uploadDocument(f, g.slot);
      await saveDocument(g.slot, m.fileName, m.path, g.verdict);
      if (oldId) await replaceDocument(oldId); // Change = this file instead of that one, not next to it
      toast('Document uploaded — sent for review. Its card now shows “In review”.', 'success', 'Uploaded ✓');
      refresh();
    } catch (e) {
      toast(errOf(e, 'Upload failed.'), 'urgent', 'Upload failed');
    }
    setBusy(false);
  };
  /** a checklist row's button: the type is set and the file picker opens; the file goes straight up (autoUp) */
  const pickAndUp = async (slot: string, k?: string, oldId?: string) => {
    try {
      const f = await pickDoc(ALL_EXTS);
      if (f) await upload(f, slot, k, oldId);
    } catch (e) {
      toast(errOf(e, 'Could not open the file.'), 'urgent');
    }
  };
  const isCoiReq = (r: Req) => r.doc_type === 'insurance' || r.doc_type === 'hazmat_coi' || /certificate of insurance/i.test(r.name || '');
  const isOpenReq = (r: Req) => !['valid', 'pending', 'in_review', 'review', 'submitted'].includes(String(r.status || 'missing').toLowerCase());
  /** an open COI row: the certificate-holder popup first, then the same upload as every other row */
  const goUp = (r: Req, bad: boolean) => (isCoiReq(r) && isOpenReq(r) ? setCoi({ r, bad }) : goUp0(r, bad));
  const goUp0 = (r: Req, _bad: boolean) => {
    const dt = dtOf(r);
    if (dt === 'w9') return setOpen('w9');
    if (dt === 'agreement') return setOpen('agreement');
    const slot = dt && types.some((o) => o[0] === dt) ? dt : 'other';
    // a rejected document is a fix, not a re-upload: what it must contain is on its own card, above this button
    pickAndUp(slot, 'row:' + r.name);
  };

  const link = x('link', '#3b9dff'), danger = x('danger', '#f87171');
  const badKeys = use(BadCtx).keys;
  // factoring chosen: the NOA letter is a required row here (bl_pay_0669) — the server's checklist does not carry it
  let reqs = reqs0;
  if (reqs0 && noa && docs && !reqs0.some((r) => r.doc_type === 'noa')) {
    const nr = noaReq(docs);
    const at = reqs0.findIndex((r) => !r.mandatory);
    reqs = at < 0 ? [...reqs0, nr] : [...reqs0.slice(0, at), nr, ...reqs0.slice(at)];
  }
  const needRows = (reqs || []).filter((r) => r.mandatory);
  const needN = needRows.length;
  const doneN = needRows.filter((r) => ['valid', 'pending', 'in_review', 'review', 'submitted'].includes(String(r.status || '').toLowerCase())).length;
  const card = { borderRadius: 16, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 13, borderColor: dark ? 'rgba(255,255,255,0.10)' : '#e2e8f2', backgroundColor: dark ? 'rgba(255,255,255,0.04)' : '#FFFFFF' } as const;
  const hazLeft = (reqs || []).filter((r) => /hazmat|phmsa/i.test(r.name || '') && ['missing', 'expired', 'rejected'].includes(String(r.status || 'missing').toLowerCase()));

  return (
    <View style={{ gap: 22, marginHorizontal: -8 }}>
      {reqs ? (
        <DeepTarget tab="onboarding" ids={['checklist']} radius={8} style={{ gap: 10 }}>
          <Head icon="clipboard" title="Documents checklist" sub="Required ones first. Optional ones never hold up your approval."
            right={needN ? <View style={{ borderRadius: 99, paddingVertical: 5, paddingHorizontal: 11, backgroundColor: doneN === needN ? (dark ? 'rgba(52,211,153,0.16)' : '#dcfce7') : dark ? 'rgba(251,146,60,0.16)' : '#fff7ed' }}><Text style={{ fontFamily: w[800], fontSize: 12.5, color: doneN === needN ? (dark ? '#34d399' : '#15803d') : dark ? '#fdba74' : '#c2410c' }}>{doneN + ' of ' + needN}</Text></View> : null} />
          {needN ? (
            <View accessibilityRole="progressbar" accessibilityLabel="Required documents sent" accessibilityValue={{ min: 0, max: needN, now: doneN }} style={{ height: 6, borderRadius: 99, overflow: 'hidden', marginBottom: 4, marginHorizontal: 2, backgroundColor: dark ? 'rgba(255,255,255,0.10)' : '#e8edf5' }}>
              <View style={{ height: 6, borderRadius: 99, width: `${Math.round((100 * doneN) / needN)}%`, backgroundColor: '#0883F7' }} />
            </View>
          ) : null}
          {reqs.map((r, i) => {
            const st = String(r.status || 'missing').toLowerCase();
            const okd = st === 'valid';
            const rev = ['pending', 'in_review', 'review', 'submitted'].includes(st);
            const bad = st === 'rejected' || st === 'expired';
            const tone = okd ? 'ok' : rev ? 'rev' : bad || r.mandatory ? 'need' : 'opt';
            const [tileBg, tileFg] = TILE[tone][dark ? 1 : 0];
            const dt = dtOf(r);
            const word = dt === 'w9' ? 'Redo W-9' : dt === 'agreement' ? 'Re-sign' : '';
            const tag: [string, string] = okd ? ['green', 'Approved'] : rev ? ['blue', 'In review'] : bad ? ['red', st === 'expired' ? 'Expired' : 'Rejected'] : r.mandatory ? ['red', 'Required'] : ['gray', 'Optional'];
            const sub = okd
              ? 'On file — nothing to do'
              : rev
                ? 'Sent — we are reviewing it'
                : bad
                  ? st === 'expired' ? 'Expired — send a current one' : 'Rejected — fix it and re-upload'
                  : r.mandatory
                    ? 'Not on file yet'
                    : optionalHelp(r).replace(/^Optional — /, '').replace(/^./, (c) => c.toUpperCase());
            const bk = 'doc:' + (r.doc_type || dt);
            const need = !okd && !rev && badKeys.includes(bk); // still missing after a refused Continue
            const mine = busy && at.k === 'row:' + r.name; // this row's file is on its way
            const replace = async () => {
              if (!(await confirmAsk('Replace “' + r.name + '”?\n\n' + (r.mandatory ? 'This is a required document. The new file goes back to In review and new bookings pause until it is approved — loads you have already booked are not affected.' : 'The new file goes back to In review. Your booking stays open.') + '\n\nContinue?'))) return;
              goUp(r, false);
            };
            const askAgent = isCoiReq(r) && !okd && !rev;
            // the file he sent sits on its own card: the newest one of this type that was not replaced
            const sentDoc = st === 'missing' ? null : (docs || []).find((d) => !!d.type && d.type === (r.doc_type || dt)) || null;
            let sentOn = '';
            try {
              if (sentDoc) sentOn = new Date(sentDoc.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
            } catch {}
            const strip = (ic: string, name: string, when: string) => (
              <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.10)' : '#e8edf5', backgroundColor: dark ? 'rgba(255,255,255,0.05)' : '#f6f8fc' }}>
                <Icon name={ic} size={15} color={dark ? '#a9b8cf' : '#64748b'} />
                <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontFamily: w[700], fontSize: 13.1, color: dark ? '#e8eefb' : '#0f172a' }}>{name}</Text>
                {when ? <Text style={{ fontFamily: w[400], fontSize: 12.5, color: dark ? '#a9b8cf' : '#64748b' }}>{when}</Text> : null}
              </View>
            );
            const fileStrip = sentDoc ? strip('docs', sentDoc.file_name, sentOn) : null;
            return (
              <DeepTarget key={r.name + i} tab="onboarding" {...docDeep(r.doc_type || dt)} onOpen={() => goUp(r, bad)} radius={16}>
                <View style={[card, { gap: 12 }, need ? { borderColor: dark ? 'rgba(248,113,113,0.75)' : 'rgba(220,38,38,0.7)', borderWidth: 2 } : null]}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11 }}>
                    <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tileBg }}>
                      <Icon name={okd ? 'check' : rev ? 'clock' : bad ? 'alert' : 'docs'} size={17} color={tileFg} sw={2} />
                    </View>
                    {/* the tag sits beside the title, so the line under it has the card's full width */}
                    <View style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                        <RowT style={{ flex: 1, minWidth: 0, fontSize: 14.7, lineHeight: 19 }}>{r.name}</RowT>
                        <Pill label={tag[1]} tone={tag[0]} style={{ marginTop: 1 }} />
                      </View>
                      <RowS style={{ marginTop: 3, ...(dark ? { color: '#a9b8cf' } : null) }}>{sub}</RowS>
                      {need ? <BadMark k={bk} text="Complete this to continue" /> : null}
                    </View>
                  </View>
                  {bad && r.note ? (
                    <View style={{ borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: 'rgba(239,68,68,0.09)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.28)' }}>
                      <Text style={{ fontFamily: w[800], fontSize: 10.9, letterSpacing: 0.76, textTransform: 'uppercase', color: danger, marginBottom: 3 }}>{'Why it was ' + (st === 'expired' ? 'expired' : 'rejected') + ((r as any).reviewed_at ? ' · ' + new Date((r as any).reviewed_at).toLocaleDateString() : '')}</Text>
                      <RowS style={{ marginTop: 0, color: dark ? '#fca5a5' : '#b91c1c' }}>{r.note}</RowS>
                    </View>
                  ) : null}
                  {/* sent / approved: the file and its button share one line, so the card has no empty band (owner, 13 Dec 2026) */}
                  {okd || rev ? (
                    <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
                      {fileStrip || strip('check', dt === 'w9' ? 'Filled in here' : dt === 'agreement' ? 'Signed here' : 'File received', '')}
                      <CpBtn size="sm" ghost icon={mine ? undefined : okd ? 'refresh' : 'pen'} title={mine ? busyWord : word || (okd ? 'Update' : 'Change')} busy={mine} onPress={okd ? replace : () => goUp(r, false)} disabled={busy} />
                    </View>
                  ) : fileStrip ? (
                    <View style={{ flexDirection: 'row' }}>{fileStrip}</View>
                  ) : null}
                  {bad && dt && dt !== 'w9' && dt !== 'agreement' ? (
                    <>
                      <Text accessibilityRole="button" accessibilityState={{ expanded: guide === r.name }} onPress={() => setGuide(guide === r.name ? '' : r.name)} style={{ alignSelf: 'flex-start', paddingVertical: 4, fontFamily: w[800], fontSize: 12.8, color: link }}>
                        {'What this document must show ' + (guide === r.name ? '▴' : '▾')}
                      </Text>
                      {guide === r.name ? <GuideCard t={dt} carrier={carrier} /> : null}
                    </>
                  ) : null}
                  {/* the early warning stays on the card as one line: it opens the same popup before he phones his agent */}
                  {askAgent ? (
                    <Text accessibilityRole="button" onPress={() => setCoi({ r, bad })} style={{ alignSelf: 'flex-start', paddingVertical: 4, fontFamily: w[800], fontSize: 12.8, color: link }}>
                      What to ask your agent →
                    </Text>
                  ) : null}
                  {okd || rev ? null : (
                    <CpBtn
                      icon={mine ? undefined : dt === 'w9' ? 'file' : dt === 'agreement' ? 'pen' : bad ? 'refresh' : 'upload'}
                      fill={bad ? ['#dc2626', '#f87171'] : undefined}
                      title={mine ? busyWord : bad ? word || 'Upload the corrected one' : dt === 'w9' ? 'Start W-9' : dt === 'agreement' ? 'Sign' : 'Upload'}
                      busy={mine}
                      onPress={() => goUp(r, bad)}
                      disabled={busy}
                      style={{ alignSelf: 'stretch' }}
                    />
                  )}
                  {mine ? <RowS style={{ marginTop: -4 }}>Your file is on its way — no need to pick it again. This takes a few seconds.</RowS> : null}
                </View>
              </DeepTarget>
            );
          })}
        </DeepTarget>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: -8, marginHorizontal: 2, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: dark ? 'rgba(59,157,255,0.12)' : '#eff6ff' }}>
        <View style={{ marginTop: 2 }}><Icon name="pen" size={15} color={dark ? '#bcdcff' : '#1e40af'} /></View>
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.1, lineHeight: 19.6, color: dark ? '#bcdcff' : '#1e40af' }}>W-9 and the Dispatch Agreement are filled in right here — no file needed. Everything else is a file upload; agent-issued documents must be the original PDF.</Text>
      </View>
      {hazmat && hazLeft.length ? (
        <View style={{ borderRadius: 12, padding: 12, borderLeftWidth: 4, borderLeftColor: '#D97706', backgroundColor: dark ? 'rgba(217,119,6,0.12)' : '#FFFBEB' }}>
          <RowT>{'Hazmat — ' + hazLeft.length + ' document(s) still needed'}</RowT>
          <RowS>{hazLeft.map((r) => r.name).join(' · ') + ' — mandatory before hazmat loads can be booked.'}</RowS>
        </View>
      ) : null}
      {gates.ui}
      {open === 'w9' ? <W9Wizard carrier={carrier} onClose={() => setOpen(null)} onDone={refresh} /> : null}
      {open === 'agreement' ? <AgreementSheet onClose={() => setOpen(null)} onSigned={refresh} /> : null}
      {coi ? (
        <CoiHolderSheet carrier={carrier} bad={coi.bad} onClose={() => setCoi(null)}
          onGo={() => {
            const c = coi;
            setCoi(null);
            setTimeout(() => goUp0(c.r, c.bad), 350); // the sheet is gone before the file picker opens
          }} />
      ) : null}
    </View>
  );
}
