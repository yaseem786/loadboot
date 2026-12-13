// Onboarding step 5 — Documents: docStep() in app/carrier/app.js (:9098). The checklist (required first; Upload /
// Upload the corrected one / Change / Update / Start W-9 / Sign; the rejection reason; the COI holder box on an open
// COI row), the hazmat warning, the manual upload (type, guide, who can open it, file) and the list of uploads.
// Every upload runs the same gates as the Documents page (components/doc-gates.tsx).
import { use, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { CpBtn, Pill, RowS, RowT, StatusPill } from '@/components/cp';
import { Row as CpRow, Select } from '@/components/cpx';
import { Muted } from '@/components/cpk';
import { useDocGates } from '@/components/doc-gates';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { DeepTarget, docDeep } from '@/lib/deep';
import { confirmAsk, docFmt, extOf, listDocuments, optionalHelp, pickDoc, saveDocument, replaceDocument, uploadDocument, type Doc, type Picked, type Req } from '@/lib/documents';
import { onbDocTypes } from '@/lib/onboarding';
import { BadCtx, BadMark } from '@/screens/onboarding/kit';
import { FileBox, GuideCard, Msg, TrustBadge } from '@/screens/documents';
import { AgreementSheet } from '@/screens/documents/agreement';
import { W9Wizard } from '@/screens/documents/w9';
import { useCp, w } from '@/theme/cp';

import { CoiHolderSheet } from './parts';

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);
const ALL_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'doc', 'docx'];

function dtOf(r: Req) {
  let dt = r.doc_type || (/w-?9/i.test(r.name || '') ? 'w9' : /agreement/i.test(r.name || '') ? 'agreement' : '');
  if (/agreement/i.test(dt)) dt = 'agreement';
  if (/^w-?9$/i.test(dt)) dt = 'w9';
  return dt;
}

export function DocsStep({ hazmat, carrier, onComp }: { hazmat: boolean; carrier: string; onComp: () => void }) {
  const { x, dark } = useCp();
  const gates = useDocGates(carrier || null);
  const types = onbDocTypes(hazmat);
  const [t, setT] = useState('insurance');
  const [file, setFile] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  // which button started the upload, and how far it is: that button says so, so nobody uploads the same file twice
  const [at, setAt] = useState<{ k: string; up: boolean }>({ k: '', up: false });
  const busyWord = at.up ? 'Uploading — please wait' : 'Checking your file…';
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: '' });
  const [reqs, setReqs] = useState<Req[] | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState<'w9' | 'agreement' | null>(null);
  const [coi, setCoi] = useState<{ r: Req; bad: boolean } | null>(null); // the certificate-holder popup, opened by Upload on an open COI row

  useEffect(() => {
    let on = true;
    rpc<any>('cc_pocket_compliance').then(
      (c) => on && setReqs(((c && c.requirements) || []).slice().sort((a: Req, b: Req) => (b.mandatory ? 1 : 0) - (a.mandatory ? 1 : 0))),
      () => {},
    );
    listDocuments().then((d) => on && setDocs((d || []).filter((x) => String(x.status || '') !== 'superseded')), () => {});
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
    setMsg({ t: '' });
    if (!f) return setMsg({ t: 'Choose a file.' });
    const rule = docFmt(slot);
    if (!rule.exts.includes(extOf(f))) {
      const m = 'This document must be ' + (rule.exts.length === 1 ? rule.exts[0].toUpperCase() : rule.exts.map((e) => e.toUpperCase()).join('/')) + ' — ' + rule.label + '.';
      setMsg({ t: m });
      setFile(null);
      return toast(m, 'urgent', 'Wrong file format');
    }
    setAt({ k, up: false });
    setBusy(true);
    const g = await gates.check(f, slot, true);
    if (g === false) {
      setBusy(false);
      setFile(null);
      return setMsg({ t: 'Nothing submitted — fix it first, then upload the corrected file.', ok: true });
    }
    setT(g.slot);
    setAt({ k, up: true });
    try {
      const m = await uploadDocument(f, g.slot);
      await saveDocument(g.slot, m.fileName, m.path, g.verdict);
      if (oldId) await replaceDocument(oldId); // Change = this file instead of that one, not next to it
      setFile(null);
      setMsg({ t: '✓ Uploaded.', ok: true });
      toast('Document uploaded — sent for review. The checklist above now shows “In review”.', 'success', 'Uploaded ✓');
      refresh();
    } catch (e) {
      const um = errOf(e, 'Upload failed.');
      setMsg({ t: um });
      toast(um, 'urgent', 'Upload failed');
    }
    setBusy(false);
  };
  /** a checklist row's button: the type is set and the file picker opens; the file goes straight up (autoUp) */
  const pickAndUp = async (slot: string, k?: string, oldId?: string) => {
    setT(slot);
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
  const goUp0 = (r: Req, bad: boolean) => {
    const dt = dtOf(r);
    if (dt === 'w9') return setOpen('w9');
    if (dt === 'agreement') return setOpen('agreement');
    const slot = dt && types.some((o) => o[0] === dt) ? dt : 'other';
    if (bad) {
      // a rejected document is a fix, not a re-upload: show what it must contain first
      setT(slot);
      return toast('Read the checklist below first — it lists exactly what this document has to show. Pick your file when you have the corrected one.', 'action', 'Before you re-upload');
    }
    pickAndUp(slot, 'row:' + r.name);
  };

  const okc = x('ok', '#34d399'), link = x('link', '#3b9dff'), danger = x('danger', '#f87171'), ink3 = x('ink3', '#94a3b8');
  const badKeys = use(BadCtx).keys;
  const hazLeft = (reqs || []).filter((r) => /hazmat|phmsa/i.test(r.name || '') && ['missing', 'expired', 'rejected'].includes(String(r.status || 'missing').toLowerCase()));

  return (
    <View style={{ gap: 10 }}>
      {reqs ? (
        <DeepTarget tab="onboarding" ids={['checklist']} radius={8}>
          <RowT>Documents checklist</RowT>
          <RowS style={{ marginTop: 0, marginBottom: 6 }}>Required ones first. Optional items are marked “Optional” and never hold up your approval.</RowS>
          {reqs.map((r, i) => {
            const st = String(r.status || 'missing').toLowerCase();
            const okd = st === 'valid';
            const rev = ['pending', 'in_review', 'review', 'submitted'].includes(st);
            const bad = st === 'rejected' || st === 'expired';
            const col = okd ? okc : rev ? link : r.mandatory ? danger : ink3;
            const dt = dtOf(r);
            const word = dt === 'w9' ? 'Redo W-9' : dt === 'agreement' ? 'Re-sign' : '';
            const sub = okd
              ? 'Approved ✓' + (r.mandatory ? '' : ' · Optional')
              : rev
                ? 'Submitted · in review'
                : bad
                  ? (st === 'expired' ? '✕ Expired — send a current one' : '✕ Rejected — fix it and re-upload') + (r.mandatory ? '' : ' (optional)')
                  : r.mandatory
                    ? 'Required — not on file'
                    : optionalHelp(r);
            const bk = 'doc:' + (r.doc_type || dt);
            const need = !okd && !rev && badKeys.includes(bk); // still missing after a refused Continue
            const mine = busy && at.k === 'row:' + r.name; // this row's file is on its way
            const replace = async () => {
              if (!(await confirmAsk('Replace “' + r.name + '”?\n\n' + (r.mandatory ? 'This is a required document. The new file goes back to In review and new bookings pause until it is approved — loads you have already booked are not affected.' : 'The new file goes back to In review. Your booking stays open.') + '\n\nContinue?'))) return;
              goUp(r, false);
            };
            return (
              <DeepTarget key={r.name + i} tab="onboarding" {...docDeep(r.doc_type || dt)} onOpen={() => goUp(r, bad)} radius={8}>
                <View style={{ borderLeftWidth: 3, borderLeftColor: col, paddingLeft: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: dark ? 'rgba(255,255,255,0.07)' : '#f1f5f9', ...(need ? { paddingRight: 10, borderRadius: 10, backgroundColor: 'rgba(220,38,38,0.07)' } : null) }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <RowT style={{ fontSize: 14.08 }}>{r.name}</RowT>
                      <RowS>{sub}</RowS>
                      {need ? <BadMark k={bk} text="Complete this to continue" /> : null}
                      {/* the early warning stays on the row as one line: it opens the same popup before he phones his agent */}
                      {isCoiReq(r) && !okd && !rev ? (
                        <Text accessibilityRole="button" onPress={() => setCoi({ r, bad })} style={{ alignSelf: 'flex-start', marginTop: 5, paddingVertical: 4, fontFamily: w[800], fontSize: 12.8, color: link }}>
                          What to ask your agent →
                        </Text>
                      ) : null}
                    </View>
                    {okd ? <Pill label="Approved" tone="green" /> : rev ? <Pill label="Uploaded ✓ In review" tone="blue" /> : null}
                  </View>
                  {bad && r.note ? (
                    <View style={{ marginTop: 6, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: 'rgba(239,68,68,0.09)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.28)' }}>
                      <Text style={{ fontFamily: w[800], fontSize: 10.9, letterSpacing: 0.76, textTransform: 'uppercase', color: danger, marginBottom: 3 }}>{'Why it was ' + (st === 'expired' ? 'expired' : 'rejected') + ((r as any).reviewed_at ? ' · ' + new Date((r as any).reviewed_at).toLocaleDateString() : '')}</Text>
                      <RowS style={{ marginTop: 0, color: dark ? '#fca5a5' : '#b91c1c' }}>{r.note}</RowS>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', marginTop: 8 }}>
                    {okd ? (
                      <CpBtn size="sm" ghost icon={mine ? undefined : 'refresh'} title={mine ? busyWord : word || 'Update'} busy={mine} onPress={replace} disabled={busy} />
                    ) : rev ? (
                      <CpBtn size="sm" ghost icon={mine ? undefined : 'pen'} title={mine ? busyWord : word || 'Change'} busy={mine} onPress={() => goUp(r, false)} disabled={busy} />
                    ) : (
                      <CpBtn
                        size="sm"
                        icon={mine ? undefined : dt === 'w9' ? 'file' : dt === 'agreement' ? 'pen' : bad ? 'refresh' : 'upload'}
                        fill={bad ? ['#dc2626', '#f87171'] : undefined}
                        title={mine ? busyWord : bad ? word || 'Upload the corrected one' : dt === 'w9' ? 'Start W-9' : dt === 'agreement' ? 'Sign' : 'Upload'}
                        busy={mine}
                        onPress={() => goUp(r, bad)}
                        disabled={busy}
                      />
                    )}
                  </View>
                  {mine ? <RowS style={{ marginTop: 6 }}>Your file is on its way — no need to pick it again. This takes a few seconds.</RowS> : null}
                </View>
              </DeepTarget>
            );
          })}
        </DeepTarget>
      ) : null}
      <RowS style={{ marginTop: 0 }}>W-9 and the Dispatch Agreement are the only two you complete right here (tap Start W-9 / Sign — no file needed for these two). Every other document — insurance, authority, certificates — is a file upload from the checklist above, and agent-issued ones must be original PDFs.</RowS>
      {hazmat && hazLeft.length ? (
        <View style={{ borderRadius: 12, padding: 12, borderLeftWidth: 4, borderLeftColor: '#D97706', backgroundColor: dark ? 'rgba(217,119,6,0.12)' : '#FFFBEB' }}>
          <RowT>{'Hazmat — ' + hazLeft.length + ' document(s) still needed'}</RowT>
          <RowS>{hazLeft.map((r) => r.name).join(' · ') + ' — mandatory before hazmat loads can be booked.'}</RowS>
        </View>
      ) : null}
      <RowS style={{ marginTop: 0 }}>Manual upload — pick the document type, then the file (up to 25 MB). Agent-issued documents must be the original PDF; photos are OK where noted.</RowS>
      <Select title="Document type" value={t} options={types} onChange={(v) => (setT(v), setFile(null))} />
      <GuideCard t={t} carrier={carrier} />
      <TrustBadge t={t} />
      <DeepTarget tab="onboarding" ids={['upload']} radius={12} style={{ gap: 10 }}>
        <FileBox file={file} onPick={setFile} exts={ALL_EXTS} busy={busy} />
        <CpBtn title={busy ? busyWord : 'Upload'} icon={busy ? undefined : 'upload'} busy={busy} disabled={busy} onPress={() => upload(file, t)} style={{ alignSelf: 'stretch' }} />
      </DeepTarget>
      <Msg text={msg.t} ok={msg.ok} />
      <View style={{ marginTop: 4 }}>
        {docs === null ? null : docs.length ? (
          docs.map((d) => (
            <CpRow key={d.id}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <RowT>{d.file_name}</RowT>
                <RowS>{(d.type || 'document') + ' · uploaded'}</RowS>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <StatusPill status={d.status || 'pending'} />
                {String(d.status || 'pending').toLowerCase() === 'pending' ? <CpBtn size="sm" ghost title={busy && at.k === 'doc:' + d.id ? busyWord : 'Change'} busy={busy && at.k === 'doc:' + d.id} onPress={() => pickAndUp(d.type || 'other', 'doc:' + d.id, d.id)} disabled={busy} /> : null}
              </View>
            </CpRow>
          ))
        ) : (
          <Muted>No documents yet.</Muted>
        )}
      </View>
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
