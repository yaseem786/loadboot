// Account reinstatement / plan of action — the native copy of loadReinstate() in app/carrier/app.js (:2957).
// Paused account → "reinstate" request; otherwise → the health "plan of action" (opened from Ratings, which leaves the
// dropped factors in keepLocal('poa_ctx') — the web's sessionStorage 'lb:poa:ctx'). Head card (reason, demand + deadline,
// "more info" + deadline), the status tracker when a request is open, "What we need from you", the form (document type,
// what the document must show, file → the same upload checks as Documents, attached list, description, Submit) and the
// issue-wise conversation. Same words, same server calls (cc_pocket_overview, cc_pocket_my_reinstatements,
// cc_pocket_poa_thread, cc_pocket_submit_reinstatement; uploads like Documents).
// Different on purpose: the Settings/Account card look (navy icon tiles, line icons for the web's ⏸ 📋 💬 🎧 emoji).
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Select } from '@/components/cpx';
import { useDocGates } from '@/components/doc-gates';
import { Glyph } from '@/components/glyph';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { rpc, useCarrier } from '@/lib/carrier';
import { docFmt, extOf, saveDocument, uploadDocument, type Picked } from '@/lib/documents';
import { allCached, hydrate, keepLocal, peekLocal, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { ABtn, ACard, AInput, ARs, useAx } from '@/screens/account/kit';
import { FileBox, GuideCard, Msg } from '@/screens/documents';
import { useCp, w } from '@/theme/cp';

const OV: [string] = ['cc_pocket_overview'];
const HIST: [string] = ['cc_pocket_my_reinstatements'];
const TH_POA: [string, Record<string, unknown>] = ['cc_pocket_poa_thread', { p_kind: 'health_poa' }];
const TH_RE: [string, Record<string, unknown>] = ['cc_pocket_poa_thread', { p_kind: 'reinstate' }];
const READS: [string, Record<string, unknown>?][] = [OV, HIST, TH_POA, TH_RE];

type ReqItem = { t: string; d: string; type: string; k?: string };
type Att = { file_name: string; type: string; path: string };
type Ctx = { tier?: string; score?: number; action?: string; violation_id?: string | null; deadline?: string | null; severity?: string | null; metric?: string; factors?: { label?: string; lost?: number }[] } | null;

/** lbTeamOf(txt) — "FROM: SAFETY TEAM" → "Safety team" */
function teamOf(txt?: string | null) {
  const m = /FROM:\s*([A-Z][A-Z &]*TEAM)/i.exec(txt || '');
  if (!m) return null;
  const t = m[1].toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default function Reinstate() {
  const [ready, setReady] = useState(() => allCached(READS));
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const load = async (quiet: boolean) => {
    await hydrate();
    if (quiet && allCached(READS)) setReady(true);
    await warm(READS);
    setReady(true);
    setPulling(false);
    setRound((n) => n + 1);
  };
  useEffect(() => {
    load(true);
  }, []);
  if (!ready)
    return (
      <View style={{ paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <SkelCard lines={3} />
        <SkelCard lines={3} />
        <SkelCard lines={2} tall={110} />
      </View>
    );
  return (
    <FadeIn style={{ flex: 1 }}>
      <Body
        round={round}
        pulling={pulling}
        onPull={() => {
          setPulling(true);
          load(false);
        }}
      />
    </FadeIn>
  );
}

// `round` only re-renders it with the fresh answers (no remount: a half-typed answer survives a quiet refresh)
// The kept answers are read through kept(round): a bare peekRpc() here was memoised by the React Compiler
// (app.json reactCompiler) on everything but `round`, so a quiet refresh left the old answers on screen.
const kept = (_round: number) => ({ ov: peekRpc(OV[0]), hist: peekRpc(HIST[0]), poa: peekLocal<Ctx>('poa_ctx') });
function Body({ round, pulling, onPull }: { round: number; pulling: boolean; onPull: () => void }) {
  const a = useAx();
  const { x, dark } = useCp();
  const { go, ov: ov0 } = useCarrier();
  const gold = x('gold', '#fbbf24');
  const red = x('danger', '#f87171');
  const link = x('link', '#3b9dff');

  const k = kept(round);
  // bl_health_0711: dispute an item / exclude a load are their own forms (web: renderHealthAppeal)
  if (k.poa && ((k.poa.action === 'dispute' && k.poa.violation_id) || k.poa.action === 'exclusion')) return <Appeal ctx={k.poa} carrier={String(((k.ov || ov0 || {}) as Record<string, any>).carrier || '')} />;
  const ov = (k.ov || ov0 || {}) as Record<string, any>;
  const hist = (k.hist || []) as any[];
  const paused = ov.account_status === 'paused';
  const kind = paused ? 'reinstate' : 'health_poa';
  const open = hist.find((r) => (r.status === 'submitted' || r.status === 'in_review') && r.kind === kind);
  const reason = String(ov.pause_reason || '');

  // predefined requirements per pause-reason category
  const REQ: ReqItem[] = (() => {
    if (/insur|coi/i.test(reason)) return [{ t: 'New Certificate of Insurance (COI)', d: 'Active policy showing $1M auto liability + $100k cargo, with LoadBoot LLC, 30 N Gould St, Ste N, Sheridan, WY 82801 listed as certificate holder. Ask your insurance agent — they issue it the same day, free.', type: 'insurance' }];
    if (/fmcsa|authority|oos/i.test(reason)) return [{ t: 'FMCSA authority proof', d: 'Your authority must show ACTIVE again. Upload the FMCSA reinstatement letter or your updated MCS-150 confirmation.', type: 'authority' }];
    if (/safety/i.test(reason)) return [{ t: 'Written explanation + supporting documents', d: 'Explain the incident, what you changed (driver, equipment, process), and attach anything that proves it (inspection report, training record).', type: 'other' }];
    if (/payment|settlement/i.test(reason)) return [{ t: 'Proof the dispute is resolved', d: 'Upload the settlement confirmation, payment receipt, or written agreement that closes the dispute.', type: 'other' }];
    if (/fraud|spoof/i.test(reason)) return [{ t: 'Written explanation + device/ELD evidence', d: 'Explain the GPS anomaly and attach ELD logs or device records covering the trip(s) in question.', type: 'other' }];
    if (/claim/i.test(reason)) return [{ t: 'Plan of action for claims', d: 'What caused the claims, what you fixed, and how you will prevent the next one. Attach any repair/insurance paperwork.', type: 'other' }];
    if (/hold/i.test(reason)) return [];
    return paused ? [{ t: 'Supporting document (if any)', d: 'Attach anything that shows the issue is fixed.', type: 'other' }] : [];
  })();

  // health mode: requirements come from the exact factors that dropped
  const poaCtx: Ctx = paused ? null : (k.poa ?? null);
  if (!paused) {
    const seen: Record<string, 1> = {};
    ((poaCtx && poaCtx.factors) || []).forEach((f) => {
      const t = String(f.label || '').toLowerCase();
      let item: ReqItem;
      if (/on-?time|deliver|late|pickup|trip|dwell|pod/.test(t)) item = { t: 'Delivery performance — explain every late trip', d: 'What caused the late pickup/delivery (breakdown, traffic, planning?), what you changed, and your prevention plan — departure buffers, route check, backup truck.', type: 'other', k: 'perf' };
      else if (/insur|coi/.test(t)) item = { t: 'Updated Certificate of Insurance', d: 'Fresh COI from your agent — the score recovers as soon as it verifies.', type: 'insurance', k: 'coi' };
      else if (/authorit|fmcsa|mcs/.test(t)) item = { t: 'FMCSA authority proof', d: 'Reinstatement letter or updated MCS-150 confirmation.', type: 'authority', k: 'auth' };
      else if (/doc|complian|w-?9|agreement|expir/.test(t)) item = { t: 'Expired / missing document', d: 'Re-upload the document flagged in your health breakdown — that factor heals immediately after approval.', type: 'other', k: 'doc' };
      else if (/claim|damage|cargo/.test(t)) item = { t: 'Claims — plan of action', d: 'Root cause of the claim(s), repair/insurance paperwork, and how you prevent the next one.', type: 'other', k: 'claim' };
      else if (/dispute|payment|invoice|settle/.test(t)) item = { t: 'Payment dispute resolution proof', d: 'Settlement confirmation or written agreement.', type: 'other', k: 'pay' };
      else item = { t: (f.label || 'Factor') + ' — explain and fix', d: 'Describe what dropped this factor and the concrete step you took.', type: 'other', k: 'gen' + t.slice(0, 8) };
      if (!seen[item.k!]) {
        seen[item.k!] = 1;
        REQ.push(item);
      }
    });
  }

  const demand = !paused && ov.poa_required ? ov.poa_required : null;
  const lastKind = hist.find((r) => r.kind === kind);
  const needMore = lastKind && lastKind.status === 'more_info' ? lastKind : null;
  const demandNewer = !!(demand && open && new Date(demand.at).getTime() > new Date(open.created_at).getTime());

  const help = <ABtn kind="ghost" icon="support" title="Need help?" onPress={() => go('support')} />;
  const box = (children: ReactNode) => <View style={{ marginTop: 10, backgroundColor: 'rgba(217,119,6,0.1)', borderWidth: 1, borderColor: 'rgba(217,119,6,0.35)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>{children}</View>;

  const head = (
    <ACard icon={paused ? 'clock' : 'clipboard'} title={paused ? 'Account paused — ' + (ov.pause_scope === 'booking' ? 'booking blocked' : 'all services blocked') : 'Plan of action — account health'} line={paused ? 'rgba(239,68,68,0.45)' : 'rgba(217,119,6,0.4)'} danger={paused}>
      {paused && reason ? <ARs style={{ marginBottom: 4 }}>{'Reason on file: ' + reason}</ARs> : null}
      <ARs>
        {paused
          ? 'Complete the requirements below and submit — our team reviews every request within 24 hours. Approval reinstates your account instantly.'
          : 'Your Account Health needs a plan of action. Under the Carrier Health Policy, explain what caused it, what you changed and how you’ll prevent it. It stays on your record and a person reviews it within 24 hours.'}
      </ARs>
      {!paused && poaCtx && poaCtx.factors && poaCtx.factors.length ? (
        <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {poaCtx.factors.map((f, i) => (
            <View key={i} style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(217,119,6,0.15)' }}>
              <Text style={{ fontFamily: w[800], fontSize: 11, color: gold }}>{(f.label || '') + (f.lost ? ' −' + f.lost : '')}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {demand
        ? box(
            <>
              <Text style={{ fontFamily: w[800], fontSize: 13, lineHeight: 19, color: gold }}>{'What the ' + (teamOf(demand.note) || 'LoadBoot review') + ' demanded (' + new Date(demand.at).toLocaleDateString() + '):'}</Text>
              {needMore ? null : <Deadline note={demand.note} from={demand.at} />}
              <ARs style={{ marginTop: 4 }}>{demand.note || 'Answer for: ' + (demand.factor || '')}</ARs>
            </>,
          )
        : null}
      {needMore
        ? box(
            <>
              <Text style={{ fontFamily: w[800], fontSize: 13, lineHeight: 19, color: gold }}>{'↩ ' + (teamOf(needMore.staff_note) || 'Reviewer') + ' needs MORE information on your last answer' + (needMore.decided_at ? ' (' + new Date(needMore.decided_at).toLocaleString() + ')' : '') + ':'}</Text>
              <Deadline note={needMore.staff_note} from={needMore.decided_at || needMore.created_at} />
              <ARs style={{ marginTop: 4 }}>{needMore.staff_note || ''}</ARs>
              <ARs style={{ marginTop: 4 }}>Submit again below with the missing details — your previous answer stays on record.</ARs>
            </>,
          )
        : null}
      <View style={{ marginTop: 12 }}>{help}</View>
    </ACard>
  );

  const thread = <Thread round={round} hist={hist} help={help} />;

  // a request is already open → the status tracker
  if (open && !demandNewer) {
    const inRev = open.status === 'in_review';
    return (
      <ScrollView refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
        {head}
        <ACard icon="clock" title="Your request is with our team" sub={'Submitted ' + new Date(open.created_at).toLocaleString() + ' · you’ll be notified here and by email.'}>
          <Step label="Submitted" on done />
          <Step label="In review" on done={inRev} />
          <Step label="Decision — approve / decline / more info" on={inRev} done={false} />
          <ARs style={{ marginTop: 4 }}>Whatever the decision — accepted, declined with a note, or a request for more information — it appears RIGHT HERE and as a notification + email.</ARs>
          <View style={{ marginTop: 8, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: 'rgba(8,131,247,0.08)' }}>
            <ARs style={{ marginTop: 0 }}>{'“' + open.message + '”'}</ARs>
          </View>
        </ACard>
        {thread}
      </ScrollView>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
      {head}
      {REQ.length ? (
        <ACard icon="clipboard" title="What we need from you">
          {REQ.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: a.rule }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(8,131,247,0.15)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: w[800], fontSize: 13, color: link }}>{String(i + 1)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 21, color: a.rt }}>{r.t}</Text>
                <ARs>{r.d}</ARs>
              </View>
            </View>
          ))}
        </ACard>
      ) : null}
      <Form paused={paused} kind={kind} req={REQ} reason={reason} demand={demand} needMore={needMore} poaCtx={poaCtx} carrier={String(ov.carrier || '')} onDone={onPull} red={red} />
      {thread}
    </ScrollView>
  );
}

/** the deadline line ("⏳ 5h 12m left to respond") from "DEADLINE: respond within N hour|day" in a staff note */
function Deadline({ note, from }: { note?: string | null; from?: string | null }) {
  const { x } = useCp();
  const m = /DEADLINE:\s*respond within\s*(\d+)\s*(hour|day)/i.exec(note || '');
  const dl = m && from ? new Date(from).getTime() + Number(m[1]) * (m[2].toLowerCase() === 'hour' ? 36e5 : 864e5) : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!dl) return;
    const iv = setInterval(() => setNow(Date.now()), 30e3);
    return () => clearInterval(iv);
  }, [dl]);
  if (!dl) return null;
  const left = dl - now;
  let txt: string;
  let col: string;
  if (left <= 0) {
    txt = '⏰ DEADLINE PASSED — answer immediately to avoid the consequence';
    col = x('danger', '#f87171');
  } else {
    const hh = Math.floor(left / 36e5);
    const mm = Math.floor((left % 36e5) / 6e4);
    txt = '⏳ ' + (hh >= 48 ? Math.floor(hh / 24) + 'd ' + (hh % 24) + 'h' : hh + 'h ' + mm + 'm') + ' left to respond';
    col = left < 3 * 36e5 ? x('danger', '#f87171') : x('gold', '#fbbf24');
  }
  return <Text style={{ marginTop: 3, fontFamily: w[800], fontSize: 12.5, color: col }}>{txt}</Text>;
}

function Step({ label, on, done }: { label: string; on: boolean; done: boolean }) {
  const a = useAx();
  const bg = done ? '#16A34A' : on ? '#0883F7' : 'rgba(148,163,184,0.25)';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        {done ? <Glyph name="check" size={15} color="#FFFFFF" sw={2.8} /> : on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' }} /> : null}
      </View>
      <View>
        <Text style={{ fontFamily: w[700], fontSize: 14.4, color: a.rt }}>{label}</Text>
        {on && !done ? <ARs style={{ marginTop: 0 }}>Current stage</ARs> : null}
      </View>
    </View>
  );
}

function Form(props: { paused: boolean; kind: string; req: ReqItem[]; reason: string; demand: any; needMore: any; poaCtx: Ctx; carrier: string; onDone: () => void; red: string }) {
  const { paused, kind, req, reason, demand, needMore, poaCtx, carrier, onDone } = props;
  const a = useAx();
  const gates = useDocGates(carrier || null);
  // one option per requirement (two can share a document type) + "Other supporting document"
  const opts: [string, string][] = [...req.map((r, i): [string, string] => [i + ':' + r.type, r.t.length > 34 ? r.t.slice(0, 34) + '…' : r.t]), ['x:other', 'Other supporting document']];
  const [sel, setSel] = useState(opts[0][0]);
  const type = sel.split(':')[1];
  const fmt = docFmt(type);
  const [file, setFile] = useState<Picked | null>(null);
  const [att, setAtt] = useState<Att[]>([]);
  const [upMsg, setUpMsg] = useState('');
  const [upBusy, setUpBusy] = useState('');
  const [txt, setTxt] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const attach = async () => {
    if (!file) return setUpMsg('Choose a file first.');
    if (!fmt.exts.includes(extOf(file))) {
      const m = 'This document must be ' + (fmt.exts.length === 1 ? fmt.exts[0].toUpperCase() : fmt.exts.map((e) => e.toUpperCase()).join('/')) + ' — ' + fmt.label + '.';
      setUpMsg(m);
      toast(m, 'urgent', 'Wrong file format');
      setFile(null);
      return;
    }
    setUpBusy('Checking…');
    const g = await gates.check(file, type, true);
    if (g === false) {
      setUpBusy('');
      return setUpMsg('Nothing was submitted — fix it first, then attach the corrected file.');
    }
    // the check may have moved it to the right document type (the web moves its <select> the same way)
    const slot = g.slot;
    if (slot !== type) setSel(opts.find((o) => o[0].endsWith(':' + slot))?.[0] || 'x:' + slot);
    setUpBusy('Uploading…');
    try {
      const m = await uploadDocument(file, slot);
      await saveDocument(slot, m.fileName, m.path, g.verdict);
      const next = [...att, { file_name: m.fileName, type: slot, path: m.path }];
      setAtt(next);
      setFile(null);
      setUpMsg('✓ Attached (' + next.length + ') — also sent to document review. You can add more.');
    } catch (e) {
      setUpMsg((e as Error).message || 'Upload failed.');
    }
    setUpBusy('');
  };

  const submit = async () => {
    const t = txt.trim();
    if (t.length < 20) return setErr('Please write at least a couple of sentences — what caused it, what you fixed, how you’ll prevent it.');
    if (req.length && !att.length && /insur|coi|fmcsa|authority/i.test(reason)) return setErr('This pause requires a document — attach it above before submitting.');
    const wantsDoc = (demand && /REQUIRED DOCUMENTS/i.test(demand.note || '')) || (needMore && /ATTACH THIS TIME/i.test(needMore.staff_note || ''));
    if (wantsDoc && !att.length) {
      const m = 'The reviewer required a document with this answer — attach it above before submitting.';
      setErr(m);
      toast(m, 'urgent', 'Document required');
      return;
    }
    setErr('');
    setBusy(true);
    const fin = !paused && poaCtx && poaCtx.factors && poaCtx.factors.length ? '[Health ' + (poaCtx.tier || '') + ' ' + (poaCtx.score != null ? poaCtx.score + '/1000' : '') + ' — factors: ' + poaCtx.factors.map((f) => f.label).join(', ') + ']\n' + t : t;
    try {
      await rpc('cc_pocket_submit_reinstatement', { p_message: fin, p_attachments: att, p_kind: kind });
      keepLocal('poa_ctx', null);
      toast('Request submitted — review within 24 hours. Track it on this page.', 'success', 'Submitted ✓');
      setBusy(false);
      onDone();
    } catch (e) {
      setErr((e as Error).message || 'Could not submit.');
      setBusy(false);
    }
  };

  return (
    <ACard icon="send" title={paused ? 'Submit your reinstatement request' : 'Submit your plan of action'}>
      <Select title="Document type" value={sel} options={opts} onChange={setSel} />
      <GuideCard t={type} carrier={carrier} />
      <View style={{ marginTop: 10 }}>
        <FileBox file={file} onPick={setFile} exts={fmt.exts} busy={!!upBusy} />
      </View>
      <ARs style={{ marginTop: 6 }}>{'Required format: ' + fmt.label}</ARs>
      <ABtn kind="ghost" title={upBusy || (att.length ? '+ Add another document' : 'Attach')} busy={!!upBusy} disabled={!file} onPress={attach} style={{ marginTop: 8 }} />
      {upMsg ? <ARs style={{ marginTop: 6 }}>{upMsg}</ARs> : null}
      {att.map((f, i) => (
        <View key={f.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 }}>
          <Glyph name="doc" size={15} color={a.sub} />
          <Text style={{ flex: 1, fontFamily: w[600], fontSize: 12.5, color: a.rt }} numberOfLines={1}>{f.file_name + ' (' + f.type + ') ✓'}</Text>
          <ABtn
            kind="ghost"
            title="✕ Remove"
            onPress={() => {
              const next = att.filter((_, j) => j !== i);
              setAtt(next);
              setUpMsg(next.length ? '✓ Attached (' + next.length + ')' : 'Attachment removed — add the correct file above.');
            }}
          />
        </View>
      ))}
      <Text style={{ marginTop: 12, marginBottom: 4, fontFamily: w[700], fontSize: 12.5, color: a.label }}>Describe it (required)</Text>
      <AInput
        multiline
        value={txt}
        onChangeText={setTxt}
        placeholder={paused ? '1) What caused it: …\n2) What I fixed: …\n3) How I’ll prevent it: …' : 'What caused it: …\nWhat I changed: …\nHow I’ll keep it from happening again: …'}
        style={{ minHeight: 120, textAlignVertical: 'top', paddingTop: 10 }}
        accessibilityLabel="Describe it"
      />
      <Msg text={err} />
      <ABtn big block title={busy ? 'Submitting…' : paused ? 'Submit request' : 'Submit plan'} busy={busy} onPress={submit} style={{ marginTop: 12 }} />
    </ACard>
  );
}

const REASONS: [string, string][] = [['detention_proof', 'Shipper or receiver held the truck (proof of times needed)'], ['severe_weather', 'Severe weather'], ['road_closure', 'Road closure'], ['inspection_hold', 'Roadside inspection hold that ended without an out-of-service order']];
const METRICS: [string, string][] = [['on_time_pickup', 'On-time pickup'], ['on_time_delivery', 'On-time delivery'], ['tracking', 'Tracking compliance'], ['fall_off', 'Load fall-off'], ['defect_rate', 'Load defect rate'], ['all', 'Every metric']];
/** Account Health appeal — the native copy of renderHealthAppeal() in app/carrier/app.js: dispute one item
 *  (cc_health_dispute) or ask for a load to be left out of a metric (cc_health_request_exclusion). Same words. */
function Appeal({ ctx, carrier }: { ctx: NonNullable<Ctx>; carrier: string }) {
  const a = useAx();
  const { go } = useCarrier();
  const isEx = ctx.action === 'exclusion';
  const gates = useDocGates(carrier || null);
  const fmt = docFmt('other');
  const [trips, setTrips] = useState<[string, string][] | null>(null);
  const [trip, setTrip] = useState('');
  const [metric, setMetric] = useState(ctx.metric && METRICS.some((m) => m[0] === ctx.metric) ? ctx.metric : 'all');
  const [reason, setReason] = useState('detention_proof');
  const [file, setFile] = useState<Picked | null>(null);
  const [att, setAtt] = useState<Att[]>([]);
  const [upMsg, setUpMsg] = useState('');
  const [upBusy, setUpBusy] = useState('');
  const [txt, setTxt] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isEx) return;
    rpcCached<any[]>('cc_pocket_trips', { p_limit: 60 }).then(
      (r) => {
        const cut = Date.now() - 180 * 864e5;
        const ok = (r || []).filter((t) => /deliver|invoic|cancel/.test(String(t.status || '')) && new Date(t.delivered_at || t.scheduled_pickup || 0).getTime() > cut);
        setTrips(ok.map((t): [string, string] => [t.id, (t.origin || '?') + ' → ' + (t.destination || '?') + ' · ' + (t.delivered_at || t.scheduled_pickup ? new Date(t.delivered_at || t.scheduled_pickup).toLocaleDateString() : '') + ' · ' + String(t.status || '').replace(/_/g, ' ')]));
      },
      () => setTrips([]),
    );
  }, [isEx]);
  const back = () => {
    keepLocal('poa_ctx', null);
    go('health');
  };
  const attach = async () => {
    if (!file) return setUpMsg('Choose a file first.');
    setUpBusy('Checking…');
    const g = await gates.check(file, 'other', true);
    if (g === false) {
      setUpBusy('');
      return setUpMsg('Nothing was attached — fix the file first, then attach it again.');
    }
    setUpBusy('Uploading…');
    try {
      const m = await uploadDocument(file, 'other');
      await saveDocument('other', m.fileName, m.path, g.verdict);
      const next = [...att, { file_name: m.fileName, type: 'other', path: m.path }];
      setAtt(next);
      setFile(null);
      setUpMsg('✓ Attached (' + next.length + ')');
    } catch (e) {
      setUpMsg((e as Error).message || 'Upload failed.');
    }
    setUpBusy('');
  };
  const submit = async () => {
    const t = txt.trim();
    if (isEx && !trip) return setErr('Choose the load.');
    if (t.length < (isEx ? 10 : 20)) return setErr(isEx ? 'Tell us what happened on this load.' : 'Explain in a few sentences why this item is wrong.');
    if (isEx && reason === 'detention_proof' && !att.length) return setErr('Detention needs proof: attach the check-in / check-out times (BOL stamp, ELD or app screenshot).');
    setErr('');
    setBusy(true);
    try {
      const r: any = isEx
        ? await rpc('cc_health_request_exclusion', { p_trip: trip, p_reason: reason, p_note: t, p_attachments: att, p_metric: metric })
        : await rpc('cc_health_dispute', { p_violation: ctx.violation_id, p_message: t, p_attachments: att });
      toast((isEx ? 'Request sent' : 'Dispute sent') + ' — a person decides by ' + new Date(r && r.due_at).toLocaleDateString() + '. You will get the reason by email.', 'success', 'Sent ✓');
      back();
    } catch (e) {
      setErr((e as Error).message || 'Could not send.');
      setBusy(false);
    }
  };
  const f0 = (ctx.factors && ctx.factors[0]) || {};
  const dl = ctx.deadline ? new Date(ctx.deadline) : null;
  const lbl = (t: string) => <Text style={{ marginTop: 12, marginBottom: 4, fontFamily: w[700], fontSize: 12.5, color: a.label }}>{t}</Text>;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110, gap: 14 }}>
      <ACard icon={isEx ? 'route' : 'scale'} title={isEx ? 'Ask to leave a load out of your metrics' : 'Dispute this item'} line="rgba(8,131,247,0.45)">
        {!isEx ? <Text style={{ fontFamily: w[800], fontSize: 14, color: a.rt }}>{f0.label || 'Account Health item'}</Text> : null}
        {!isEx ? <ARs style={{ marginTop: 2 }}>{[ctx.severity === 'critical' ? 'Zero tolerance — booking on hold' : f0.lost ? '−' + f0.lost + ' points' : '', dl ? (ctx.severity === 'critical' ? 'respond by ' : 'dispute by ') + dl.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''].filter(Boolean).join(' · ')}</ARs> : null}
        <ARs style={{ marginTop: 8 }}>
          {isEx
            ? 'Events outside your control do not count: a shipper or receiver who held the truck, severe weather, a closed road, or an inspection that ended without an out-of-service order. Send the proof; a person checks it.'
            : 'A person at LoadBoot reviews every dispute and must give you a specific reason. While your first dispute on a Low or Medium item is open, its points do not count.'}
        </ARs>
      </ACard>
      <ACard>
        {isEx ? (
          <>
            {lbl('Load')}
            <Select title="Load" value={trip} options={[['', trips == null ? 'Loading your loads…' : trips.length ? 'Choose the load' : 'No loads in the last 180 days'], ...(trips || [])]} onChange={setTrip} />
            {lbl('Which metric')}
            <Select title="Which metric" value={metric} options={METRICS} onChange={setMetric} />
            {lbl('Reason')}
            <Select title="Reason" value={reason} options={REASONS} onChange={setReason} />
          </>
        ) : null}
        {lbl(isEx ? 'What happened (required)' : 'Your side (required)')}
        <AInput
          multiline
          value={txt}
          onChangeText={setTxt}
          placeholder={isEx ? 'What happened on this load, and when? (e.g. receiver kept the truck 5 hours; I-80 closed by snow from 2 to 9 PM)' : 'Why is this item wrong? Name the load, the times and what your evidence shows.'}
          style={{ minHeight: 120, textAlignVertical: 'top', paddingTop: 10 }}
          accessibilityLabel={isEx ? 'What happened' : 'Your side'}
        />
        {lbl('Evidence' + (isEx ? '' : ' (recommended)'))}
        <FileBox file={file} onPick={setFile} exts={fmt.exts} busy={!!upBusy} />
        <ABtn kind="ghost" title={upBusy || (att.length ? '+ Add another' : 'Attach')} busy={!!upBusy} disabled={!file} onPress={attach} style={{ marginTop: 8 }} />
        {upMsg ? <ARs style={{ marginTop: 6 }}>{upMsg}</ARs> : null}
        {att.map((f) => (
          <View key={f.path} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 }}>
            <Glyph name="doc" size={15} color={a.sub} />
            <Text style={{ flex: 1, fontFamily: w[600], fontSize: 12.5, color: a.rt }} numberOfLines={1}>{f.file_name + ' ✓'}</Text>
          </View>
        ))}
        <Msg text={err} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <ABtn big title={busy ? 'Sending…' : isEx ? 'Send request' : 'Send dispute'} busy={busy} onPress={submit} />
          <ABtn big kind="ghost" title="Cancel" onPress={back} />
        </View>
      </ACard>
    </ScrollView>
  );
}

const threadOf = (_round: number, args: Record<string, unknown>) => peekRpc('cc_pocket_poa_thread', args);
/** "Requests & conversation — issue-wise": one section per kind, "View details" opens its dated thread */
function Thread({ round, hist, help }: { round: number; hist: any[]; help: ReactNode }) {
  const a = useAx();
  const { x } = useCp();
  const { go } = useCarrier();
  const [openK, setOpenK] = useState<Record<string, boolean>>({});
  const KINDS: [string, string, Record<string, unknown>][] = [
    ['health_poa', 'Account health — plan of action', TH_POA[1]],
    ['reinstate', 'Account reinstatement', TH_RE[1]],
  ];
  const ok = x('ok', '#4ade80');
  const red = x('danger', '#f87171');
  const gold = x('gold', '#fbbf24');
  const link = x('link', '#3b9dff');
  const ink3 = x('ink3', '#94a3b8');
  const pillOf = (st: string): [string, string, string] =>
    st === 'approved' ? ['✓ Approved', 'rgba(22,163,74,0.15)', ok] : st === 'rejected' ? ['✕ Declined', 'rgba(239,68,68,0.15)', red] : st === 'in_review' ? ['⏳ In review', 'rgba(8,131,247,0.15)', link] : st === 'more_info' ? ['↩ More info needed', 'rgba(217,119,6,0.15)', gold] : ['• Submitted', 'rgba(217,119,6,0.15)', gold];

  const secs = KINDS.map(([k, label, args]) => {
    const ev = ((threadOf(round, args) || []) as any[]).filter(Boolean);
    if (!ev.length) return null;
    const latest = hist.find((r) => r.kind === k) || null;
    const pl = latest ? pillOf(latest.status) : null;
    const d0 = ev[0] && ev[0].at ? new Date(ev[0].at).toLocaleDateString() : '';
    const d1 = ev[ev.length - 1] && ev[ev.length - 1].at ? new Date(ev[ev.length - 1].at).toLocaleDateString() : '';
    const isOpen = !!openK[k];
    let lastDay = '';
    return (
      <View key={k} style={{ borderWidth: 1, borderColor: a.line, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 12, marginTop: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpenK((o) => ({ ...o, [k]: !o[k] }))}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ fontFamily: w[700], fontSize: 14, color: a.rt }}>{label}</Text>
            {pl ? (
              <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: pl[1] }}>
                <Text style={{ fontFamily: w[800], fontSize: 10.5, color: pl[2] }}>{pl[0]}</Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
            <ARs style={{ marginTop: 0, fontSize: 11.5 }}>{d0 === d1 ? d0 : d0 + ' → ' + d1}</ARs>
            <Text style={{ fontFamily: w[700], fontSize: 12.8, color: link }}>{isOpen ? '▴ Hide' : '▾ View details'}</Text>
          </View>
        </Pressable>
        {isOpen ? (
          <View style={{ marginTop: 8, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: 'rgba(148,163,184,0.25)', paddingTop: 6 }}>
            {ev.map((e, i) => {
              const day = e.at ? new Date(e.at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
              const sep = day && day !== lastDay;
              if (sep) lastDay = day;
              const you = e.who === 'you';
              const tn: [string, string, string] =
                e.type === 'accepted' ? ['rgba(22,163,74,0.12)', ok, '✓ Accepted']
                : e.type === 'declined' ? ['rgba(239,68,68,0.12)', red, '✕ Declined']
                : e.type === 'more_info' ? ['rgba(217,119,6,0.12)', gold, '↩ More info requested']
                : e.type === 'demand' ? ['rgba(217,119,6,0.12)', gold, 'Demand' + (e.factor ? ' — ' + e.factor : '')]
                : e.type === 'pause' ? ['rgba(239,68,68,0.12)', red, 'Account paused' + (e.factor ? ' (' + e.factor + ')' : '')]
                : you ? ['rgba(8,131,247,0.12)', link, 'Your answer'] : ['rgba(148,163,184,0.12)', ink3, 'Reply'];
              const files: any[] = Array.isArray(e.attachments) ? e.attachments : [];
              return (
                <View key={i}>
                  {sep ? (
                    <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 2 }}>
                      <View style={{ borderRadius: 99, paddingVertical: 2, paddingHorizontal: 9, backgroundColor: 'rgba(148,163,184,0.15)' }}>
                        <Text style={{ fontFamily: w[700], fontSize: 10.5, color: ink3 }}>{day}</Text>
                      </View>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', justifyContent: you ? 'flex-end' : 'flex-start', marginVertical: 5 }}>
                    <View style={{ maxWidth: '88%', backgroundColor: tn[0], borderWidth: 1, borderColor: 'rgba(148,163,184,0.18)', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 11.5, color: tn[1] }}>{(you ? 'YOU' : 'LOADBOOT ' + (teamOf(e.text) || 'REVIEW').toUpperCase()) + ' · ' + tn[2]}</Text>
                        <ARs style={{ marginTop: 0, fontSize: 11 }}>{e.at ? new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</ARs>
                      </View>
                      <ARs style={{ marginTop: 4 }}>{e.text || ''}</ARs>
                      {files.length ? (
                        <Pressable onPress={() => go('documents')}>
                          <ARs style={{ marginTop: 4, color: link }}>{files.map((f) => f.file_name).join(' · ') + ' — view in Documents →'}</ARs>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    );
  }).filter(Boolean);

  return (
    <ACard icon="chat" title="Requests & conversation — issue-wise">
      {secs.length ? secs : <ARs>No conversation yet.</ARs>}
      <View style={{ alignItems: 'center', marginTop: 10 }}>{help}</View>
    </ACard>
  );
}
