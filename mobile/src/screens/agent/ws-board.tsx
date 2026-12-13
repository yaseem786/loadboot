// The workspace's Board tab (app/agent/dispatcher-workspace.js vBoard :1289 – postLoadForm :1407): the loads this
// dispatcher posted for the carrier, the LoadBoot board ranked for the carrier's truck, booking requests, truck
// postings, and the two forms "Post the truck" and "Post a load". Words, rules and RPC bodies are the web's.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Select, Sheet } from '@/components/cpx';
import { Skel } from '@/components/skeleton';
import { toast } from '@/components/toast';
import {
  A,
  ago,
  BALL_LABEL,
  boardRead,
  brokerScreen,
  cityST,
  dateET,
  dwDay,
  estimateMiles,
  GATE_MSG,
  gated,
  loadDetail,
  minFor,
  money,
  myPosts,
  num,
  postingMatches,
  postLoad,
  postMissing,
  postSeenLine,
  postTruck,
  requestBook,
  setLogPrefill,
  updateLoad,
  updatePosting,
  when,
  whenDay,
  withdrawLoad,
  type Asg,
  type Feed,
} from '@/lib/agent-ws';
import { liveSend } from '@/lib/agent-live';
import { fmcsaVerify } from '@/lib/documents';
import { w } from '@/theme/cp';

import { Check, useWx } from './kit';
import type { Target } from './ws';
import { confirmBox, DateField, ErrLine, FGrid, Ic, Lbl, Note, OPill, T, useAsk, WCard, type Fv, type NoteTone } from './ws-kit';
import { AvailChip } from './ws-trucks';

type Go = (tab: string, id?: string) => boolean;
type Ask = ReturnType<typeof useAsk>[1];
const errOf = (e: unknown): string => String((e as any)?.message || e);
const used = new WeakSet<Target>();
/** boardCache[assignment.id] — the board read once per carrier; Refresh forces a new read (:1375) */
const boardCache = new Map<string, any>();
const cn = (a: Asg | null | undefined) => (a && a.carrier && a.carrier.name) || '';
const nameOf = (a: Asg | null | undefined) => (a && a.carrier && a.carrier.name) || 'the carrier';
const fv = (k: string, v: unknown): Fv => ({ k, v: v == null || v === '' ? '—' : String(v) });

/** one notice line with a line icon in place of the web's emoji (👁 ➜ ⚠ 🔔 ⏳ ✓ 🚩 ◐ ● ⏸ 🔒) */
function IconLine({ icon, color, children, bold }: { icon: string; color: string; children: ReactNode; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      <View style={{ paddingTop: 2 }}>
        <Ic name={icon} size={14} color={color} />
      </View>
      <Text style={{ flex: 1, fontFamily: bold ? w[800] : w[400], fontSize: 13, lineHeight: 19, color }}>{children}</Text>
    </View>
  );
}

function Card({ children }: { children: ReactNode }) {
  const { p, x } = useWx();
  return <View style={{ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: p.line, backgroundColor: x.panel, gap: 6 }}>{children}</View>;
}

function Lane({ text, right }: { text: string; right?: ReactNode }) {
  const { p } = useWx();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.6, lineHeight: 20, color: p.ink }}>{text}</Text>
      {right}
    </View>
  );
}

function H({ children }: { children: ReactNode }) {
  const { p } = useWx();
  return (
    <Text accessibilityRole="header" style={{ fontFamily: w[800], fontSize: 14.4, lineHeight: 20, color: p.ink, marginTop: 8 }}>
      {children}
    </Text>
  );
}

/** a row of buttons that wraps; every button the same height */
function Btns({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>{children}</View>;
}

// ---------------------------------------------------------------- vBoard (:1289)
export function WsBoard({ feed, go, tgt, setFocusOrg }: { feed: Feed; go: Go; tgt: Target; setFocusOrg: (org: string | null) => void }) {
  const { x } = useWx();
  const as = A(feed);
  const [curId, setCurId] = useState<string | null>(() => {
    const fresh = !used.has(tgt);
    const a = (fresh && tgt.board && as.find((y) => y.id === tgt.board)) || as[0];
    return a ? a.id : null;
  });
  const [fMin, setFMin] = useState('');
  const [fDh, setFDh] = useState('');
  const [fEq, setFEq] = useState('');
  const [n, setN] = useState(0); // board reads
  const [pn, setPn] = useState(0); // posts reads
  const force = useRef(false);
  const [bd, setBd] = useState<{ id: string; d: any } | null>(null);
  const [posts, setPosts] = useState<{ id: string; rows: any[] } | null>(null);
  const [truckForm, setTruckForm] = useState(false);
  const [loadForm, setLoadForm] = useState<{ ex: Record<string, any> | null } | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [matches, setMatches] = useState<{ title: string; rows: any[] } | null>(null);
  const [askNode, ask] = useAsk();
  const cur = as.find((y) => y.id === curId) || as[0] || null;
  const id = cur ? cur.id : '';
  const org = cur ? cur.carrier_org_id : '';

  // a link: "board/<assignment>" opens that carrier's board, "board/post" opens Post a load (:1291, :1555)
  useEffect(() => {
    if (used.has(tgt)) return;
    used.add(tgt);
    const tm = setTimeout(() => {
      if (tgt.board && A(feed).some((y) => y.id === tgt.board)) setCurId(tgt.board);
      if (tgt.action === 'post-load' && A(feed).length) setLoadForm({ ex: null });
    }, 0);
    return () => clearTimeout(tm);
  }, [tgt, feed]);
  useEffect(() => {
    setFocusOrg(org || null);
  }, [org, setFocusOrg]);

  // paint(force) (:1372) — the board for this carrier, from the cache unless Refresh was pressed
  useEffect(() => {
    if (!id) return;
    let on = true;
    const c = force.current ? null : boardCache.get(id);
    force.current = false;
    const tm = setTimeout(() => {
      if (c) return setBd({ id, d: c });
      setBd(null);
      boardRead(org, 20)
        .then((d) => d)
        .catch((e) => ({ error: errOf(e) }))
        .then((d) => {
          boardCache.set(id, d || {});
          if (on) setBd({ id, d: d || {} });
        });
    }, 0);
    return () => {
      on = false;
      clearTimeout(tm);
    };
  }, [id, org, n]);
  // paintPosts (:1312) — every paint, and after a post / withdraw
  useEffect(() => {
    if (!id) return;
    let on = true;
    myPosts(org, 30)
      .catch(() => [])
      .then((r) => on && setPosts({ id, rows: Array.isArray(r) ? r : [] }));
    return () => {
      on = false;
    };
  }, [id, org, n, pn]);
  const refresh = () => {
    force.current = true;
    setN((v) => v + 1);
  };

  if (!cur)
    return (
      <WCard title="Load board">
        <T tone={x.ink3}>No carrier assigned yet.</T>
      </WCard>
    );

  // Request to book (:1350) — from a row, the details sheet or the matches sheet
  const req = async (loadId: string, lane: string) => {
    const v = await ask({
      title: 'Request to book',
      text: lane + ' — the broker gets a 30-minute booking request under ' + nameOf(cur) + '’s MC.',
      ok: 'Send request',
      fields: [{ key: 'note', label: 'Note to the broker (optional)', type: 'textarea', placeholder: 'e.g. can pick up today 14:00, liftgate on board' }],
    });
    if (!v) return;
    const r = await requestBook(org, loadId, v.note).catch((e) => ({ error: errOf(e) }));
    if (r && r.error) return toast(r.error, 'urgent');
    if (r && r.availability_warning) toast(r.availability_warning, 'urgent');
    toast('Request sent — the broker has ' + ((r && r.expires_in_minutes) || 30) + ' minutes to respond.', 'success');
    refresh();
  };
  const openMatches = async (p0: any) => {
    const m0 = await postingMatches(org, p0.id).catch((e) => ({ error: errOf(e) }));
    if (m0 && (m0 as any).error) return toast((m0 as any).error, 'urgent');
    setMatches({ title: 'Matches — ' + p0.origin, rows: Array.isArray(m0) ? m0 : [] });
  };
  const posting = async (p0: any, action: 'pause' | 'resume' | 'delete') => {
    if (action === 'delete' && !(await confirmBox(ask, 'Delete this posting?', 'Brokers stop seeing the truck immediately.', 'Delete', true))) return;
    await updatePosting(org, p0.id, action).catch(() => null);
    refresh();
  };
  const isGated = gated(cur);
  const d = bd && bd.id === id ? bd.d : null;
  const carrierOpts = as.map((a) => [a.id, (a.carrier && a.carrier.name) || 'Carrier'] as [string, string]);

  return (
    <View style={{ gap: 12 }}>
      <PostsCard cur={cur} rows={posts && posts.id === id ? posts.rows : null} ask={ask} onPost={(ex) => setLoadForm({ ex })} onChanged={() => setPn((v) => v + 1)} go={go} />
      <WCard icon="search" title={'LoadBoot board — ' + cn(cur)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {as.length > 1 ? <Select value={cur.id} options={carrierOpts} onChange={(v) => setCurId(v)} title="Carrier" style={{ flex: 1 }} /> : <View style={{ flex: 1 }} />}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh board"
            onPress={refresh}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: x.line,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? x.field : 'transparent',
            })}
          >
            <Ic name="refresh" size={16} color={x.ink2} />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <CpBtn
            title="Post the truck"
            icon="plus"
            ghost
            disabled={isGated}
            onPress={() => ((cur.trucks || []).length ? setTruckForm(true) : toast('No active truck on file for this carrier.', 'urgent'))}
            style={{ flex: 1 }}
          />
          <CpBtn
            title={as.length > 1 ? 'Post a load' : 'Post a load for ' + nameOf(cur)}
            icon="plus"
            disabled={isGated}
            onPress={() => setLoadForm({ ex: null })}
            style={{ flex: 1 }}
          />
        </View>
        {isGated ? <T tone={x.ink3}>{GATE_MSG}</T> : null}
        <AvailChip a={cur} />
        <T tone={x.ink3}>
          Loads posted on LoadBoot by brokers and shippers, ranked for this carrier’s truck. Requesting a load sends the broker a 30-minute booking request under the carrier’s MC;
          when the broker accepts, the booking appears under Bookings automatically. Found a load on DAT, Truckstop or a broker call? “Post a load” puts it on the carrier’s
          LoadBoot board, tagged with your name — they tap “I’ll take it” and the booking opens for the RC.
        </T>
        <T tone={x.ink3}>Filter:</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field value={fMin} onChangeText={setFMin} placeholder="min $/mi" keyboardType="decimal-pad" accessibilityLabel="Minimum rate per mile" style={{ flex: 1 }} />
          <Field value={fDh} onChangeText={setFDh} placeholder="max DH mi" keyboardType="number-pad" accessibilityLabel="Maximum deadhead" style={{ flex: 1 }} />
        </View>
        <Field value={fEq} onChangeText={setFEq} placeholder="equipment / text" accessibilityLabel="Filter text" autoCapitalize="none" />
        {!d ? (
          <View style={{ gap: 8 }}>
            <Skel h={18} w="70%" />
            <Skel h={92} />
            <Skel h={92} />
          </View>
        ) : d.error ? (
          <Note tone="red">
            <T tone={x.danger}>{String(d.error)}</T>
          </Note>
        ) : (
          <Rows d={d} fMin={fMin} fDh={fDh} fEq={fEq} req={req} onDetail={setDetail} onMatches={openMatches} onPosting={posting} />
        )}
      </WCard>
      {detail ? (
        <DetailSheet org={org} loadId={detail} onClose={() => setDetail(null)} req={req}>
          {askNode}
        </DetailSheet>
      ) : null}
      {matches ? (
        <Sheet title={matches.title} onClose={() => setMatches(null)}>
          {matches.rows.length ? (
            matches.rows.map((mm, i) => (
              <Card key={mm.load_id || i}>
                <Lane text={mm.origin + ' → ' + mm.destination} />
                <T tone={x.ink3}>
                  {money(mm.rate) +
                    (mm.miles ? ' · ' + mm.miles + ' mi' : '') +
                    ' · ' +
                    (mm.equipment || '') +
                    (mm.pickup_date ? ' · PU ' + mm.pickup_date : '') +
                    ' · ' +
                    (mm.basis || '') +
                    (mm.still_available ? '' : ' · GONE')}
                </T>
                {mm.still_available ? <CpBtn title="Request to book" size="sm" fit onPress={() => req(mm.load_id, mm.origin + ' → ' + mm.destination)} /> : null}
              </Card>
            ))
          ) : (
            <T tone={x.ink3}>No matches yet — the matcher runs as brokers post.</T>
          )}
          {askNode}
        </Sheet>
      ) : null}
      {!detail && !matches ? askNode : null}
      {truckForm ? <PostTruckSheet a={cur} onClose={() => setTruckForm(false)} onDone={refresh} /> : null}
      {loadForm ? <PostLoadSheet feed={feed} a={cur} existing={loadForm.ex} onClose={() => setLoadForm(null)} onDone={() => setPn((v) => v + 1)} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- Loads you posted (paintPosts :1313)
const POST_PILL: Record<string, [string, string]> = {
  available: ['OPEN', 'gold'],
  carrier_accepted: ['ACCEPTED', 'ok'],
  booked: ['BOOKED', 'ok'],
  declined: ['DECLINED', 'danger'],
  expired: ['EXPIRED', 'ink3'],
  withdrawn: ['WITHDRAWN', 'ink3'],
  in_transit: ['MOVING', 'ok'],
  delivered: ['DELIVERED', 'ok'],
};
function leftTxt(iso: string | null | undefined) {
  if (!iso) return '';
  const s = Math.floor((new Date(iso).getTime() - Date.now()) / 1000);
  if (s <= 0) return 'expired';
  const m0 = Math.floor(s / 60);
  return m0 >= 60 ? Math.floor(m0 / 60) + 'h ' + (m0 % 60) + 'm left' : m0 + 'm left';
}

function PostsCard({
  cur,
  rows,
  ask,
  onPost,
  onChanged,
  go,
}: {
  cur: Asg;
  rows: any[] | null;
  ask: Ask;
  onPost: (ex: Record<string, any> | null) => void;
  onChanged: () => void;
  go: Go;
}) {
  const { x } = useWx();
  if (!rows)
    return (
      <WCard icon="package" title={'Loads you posted for ' + nameOf(cur)}>
        <Skel h={70} />
      </WCard>
    );
  const openN = rows.filter((p0) => p0.status === 'available' && !p0.expired).length;
  const withdraw = async (p0: any) => {
    const v = await ask({
      title: 'Withdraw this post?',
      text: p0.origin + ' → ' + p0.destination + ' comes off the carrier’s board. If they already opened it, they are told.',
      ok: 'Withdraw',
      danger: true,
      fields: [{ key: 'reason', label: 'Reason (the carrier sees it)', type: 'textarea', placeholder: 'e.g. broker covered it elsewhere' }],
    });
    if (!v) return;
    const r = await withdrawLoad(p0.id, v.reason).catch((e) => ({ error: errOf(e) }));
    if (r && r.error) return toast(r.error, 'urgent');
    toast('Withdrawn' + (r && r.carrier_notified ? ' — carrier notified' : ''), 'success');
    onChanged();
  };
  const logBk = (p0: any) => {
    const dd = p0.details || {};
    setLogPrefill({
      ...p0,
      truck_id: dd.truck_id,
      broker_mc: dd.broker_mc,
      broker_rep: dd.broker_rep,
      broker_phone: dd.broker_phone,
      broker_email: dd.broker_email,
      weight_lbs: dd.weight_lbs,
    });
    go('bookings', 'new');
  };
  return (
    <WCard icon="package" title={'Loads you posted for ' + nameOf(cur) + (openN ? ' · ' + openN + ' open' : '')}>
      <CpBtn title="Post a load" icon="plus" size="sm" onPress={() => onPost(null)} />
      {rows.length ? (
        rows
          .slice(0, 12)
          .map((p0) => (
            <PostRow
              key={p0.id}
              p0={p0}
              onEdit={() => onPost(p0)}
              onWithdraw={() => withdraw(p0)}
              onLog={() => logBk(p0)}
              go={go}
              onAgain={() => onPost({ ...p0, id: null, _repost: true })}
            />
          ))
      ) : (
        <T tone={x.ink3}>
          Nothing posted yet. Found a load on DAT, Truckstop, 123Loadboard, Direct Freight or a broker call? Post it here — it lands on the carrier’s LoadBoot board as “Posted by
          your dispatcher”, they tap “I’ll take it”, and the booking opens for the RC.
        </T>
      )}
    </WCard>
  );
}

function PostRow({ p0, onEdit, onWithdraw, onLog, onAgain, go }: { p0: any; onEdit: () => void; onWithdraw: () => void; onLog: () => void; onAgain: () => void; go: Go }) {
  const { x } = useWx();
  const st = p0.expired && p0.status === 'available' ? 'expired' : p0.status;
  const pm = POST_PILL[st];
  const pillColor = pm ? (x as any)[pm[1]] : x.ink2;
  const dec = p0.decision || {};
  const wd = p0.withdrawn || {};
  const sn = p0.seen || {};
  const ms = postMissing(p0);
  const hi = ms.filter((m) => m.level === 'high');
  const lo = ms.filter((m) => m.level !== 'high');
  const meta = [
    money(p0.rate),
    p0.rpm != null ? '$' + Number(p0.rpm).toFixed(2) + '/mi' : null,
    p0.miles ? num(p0.miles) + ' mi' : null,
    p0.equipment,
    'PU ' + dwDay(p0.pickup_date),
    p0.broker,
    'found on ' + (p0.board_label || p0.board || '—'),
    st === 'available' ? leftTxt(p0.expires_at) : null,
    'posted ' + ago(p0.created_at),
  ].filter(Boolean);
  const box = (tone: NoteTone, icon: string, color: string, text: string) => (
    <Note tone={tone}>
      <IconLine icon={icon} color={color}>
        {text}
      </IconLine>
    </Note>
  );
  return (
    <Card>
      <Lane
        text={p0.origin + ' → ' + p0.destination}
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {p0.below_min ? <OPill label="BELOW FLOOR" color={x.gold} /> : null}
            <OPill label={pm ? pm[0] : String(st).toUpperCase()} color={pillColor} />
          </View>
        }
      />
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: x.ink3 }}>{meta.join(' · ')}</Text>
      {p0.below_min && p0.below_min_reason ? <T tone={x.ink3}>{'Below floor: ' + p0.below_min_reason}</T> : null}
      {box(
        sn.opened_at ? 'ok' : 'info',
        'eye',
        sn.opened_at ? x.ok : x.link,
        postSeenLine(p0, (v) => ago(v)),
      )}
      {p0.stage && p0.stage.ball !== 'closed'
        ? box(
            p0.stage.ball === 'dispatcher' ? 'warn' : 'info',
            'route',
            p0.stage.ball === 'dispatcher' ? x.warn : x.link,
            (BALL_LABEL[p0.stage.ball] || p0.stage.ball) + ' · ' + p0.stage.label + (p0.stage.dispatcher_next ? ' — ' + p0.stage.dispatcher_next : ''),
          )
        : null}
      {ms.length ? (
        hi.length ? (
          box('warn', 'alert', x.warn, 'Missing: ' + hi.map((m) => m.label).join(', ') + (lo.length ? ' · also: ' : '') + lo.map((m) => m.label).join(', '))
        ) : (
          <T tone={x.ink3}>{'Could add: ' + lo.map((m) => m.label).join(', ')}</T>
        )
      ) : null}
      {Array.isArray(p0.staff_alerts) && p0.staff_alerts.length ? (
        <Note tone="warn">
          {p0.staff_alerts.slice(-2).map((a9: any, i: number) => (
            <IconLine key={i} icon="bell" color={x.warn}>
              {'LoadBoot (' + (a9.by || 'staff') + ', ' + ago(a9.at) + '): ' + a9.message}
            </IconLine>
          ))}
        </Note>
      ) : null}
      {st === 'declined' && dec.reason ? (
        <Note tone="warn">
          <T tone={x.warn}>{'Carrier declined: ' + dec.reason}</T>
        </Note>
      ) : null}
      {st === 'carrier_accepted' ? (
        <Note tone="ok">
          <T tone={x.ok}>Carrier said “I’ll take it” — get the rate confirmation from the broker and attach it to the booking.</T>
        </Note>
      ) : null}
      {st === 'withdrawn' && wd.reason ? <T tone={x.ink3}>{'Withdrawn: ' + wd.reason}</T> : null}
      <Btns>
        {st === 'available' ? <CpBtn title="Edit" icon="pen" size="sm" fit onPress={onEdit} /> : null}
        {st === 'available' ? <CpBtn title="Withdraw" size="sm" ghost fit onPress={onWithdraw} /> : null}
        {st === 'available' ? <CpBtn title="Log booking" size="sm" ghost fit onPress={onLog} /> : null}
        {p0.booking && p0.booking.id ? (
          <CpBtn title={p0.booking.status === 'pending_rc' ? 'Attach the RC' : 'Open booking'} icon="file" size="sm" fit onPress={() => go('bookings', p0.booking.id)} />
        ) : null}
        {st === 'expired' || st === 'declined' || st === 'withdrawn' ? <CpBtn title="Post again" size="sm" ghost fit onPress={onAgain} /> : null}
      </Btns>
      {st === 'available' ? <T tone={x.ink3}>Log booking: the carrier took it off-platform (phone/WhatsApp) — log the booking with the RC.</T> : null}
    </Card>
  );
}

// ---------------------------------------------------------------- the board lists (paintRows :1346)
function Rows({
  d,
  fMin,
  fDh,
  fEq,
  req,
  onDetail,
  onMatches,
  onPosting,
}: {
  d: any;
  fMin: string;
  fDh: string;
  fEq: string;
  req: (id: string, lane: string) => void;
  onDetail: (id: string) => void;
  onMatches: (p0: any) => void;
  onPosting: (p0: any, action: 'pause' | 'resume' | 'delete') => void;
}) {
  const { x } = useWx();
  const best: any[] = (d.best && d.best.loads) || [];
  const avail: any[] = Array.isArray(d.available) ? d.available : [];
  const reqs: any[] = Array.isArray(d.requests) ? d.requests : [];
  const posts: any[] = Array.isArray(d.postings) ? d.postings : [];
  const bestIds = new Set(best.map((y) => y.load));
  const pass = (y: any) => {
    const r = Number(y.loaded_rpm || y.rpm || (y.rate && y.miles ? y.rate / y.miles : 0));
    if (fMin && r && r < Number(fMin)) return false;
    if (fDh && y.deadhead_miles != null && Number(y.deadhead_miles) > Number(fDh)) return false;
    if (fEq && !JSON.stringify(y).toLowerCase().includes(fEq.toLowerCase())) return false;
    return true;
  };
  const bestF = best.filter(pass);
  const availF = avail.filter((y) => !bestIds.has(y.id)).filter(pass);
  const REQ_TONE: Record<string, string> = { pending: x.gold, approved: x.ok, declined: x.danger, expired: x.ink3, cancelled: x.ink3 };
  const as0 = d.best && d.best.assumptions;
  return (
    <View style={{ gap: 8 }}>
      {as0 ? (
        <T tone={x.ink3}>
          {'Ranking assumes target $' +
            as0.target_rpm +
            '/mi, max deadhead ' +
            as0.max_deadhead +
            ' mi · location basis: ' +
            (d.best.last_location_basis || '—') +
            (d.best.skipped_ineligible ? ' · ' + d.best.skipped_ineligible + ' loads hidden (not eligible for this truck)' : '')}
        </T>
      ) : null}
      <H>{'Best fit for this truck (' + bestF.length + (bestF.length !== best.length ? ' of ' + best.length : '') + ')'}</H>
      {bestF.length ? (
        bestF.map((y, i) => <LoadRow key={y.load || i} y={y} scored req={req} onDetail={onDetail} />)
      ) : (
        <T tone={x.ink3}>{best.length ? 'Nothing passes your filter.' : 'Nothing scores for this truck right now.'}</T>
      )}
      <H>{'All available (' + availF.length + ')'}</H>
      {availF.length ? availF.map((y, i) => <LoadRow key={y.id || i} y={y} req={req} onDetail={onDetail} />) : <T tone={x.ink3}>No other loads on the board.</T>}
      <H>{'Booking requests (' + reqs.length + ')'}</H>
      {reqs.length ? (
        reqs.map((r, i) => (
          <Card key={r.id || i}>
            <Lane text={r.origin + ' → ' + r.destination} right={<OPill label={String(r.status).toUpperCase()} color={REQ_TONE[r.status] || x.ink3} />} />
            <T tone={x.ink3}>{money(r.rate) + ' · sent ' + when(r.created_at) + (r.decided_at ? ' · decided ' + when(r.decided_at) : '') + (r.note ? ' · ' + r.note : '')}</T>
          </Card>
        ))
      ) : (
        <T tone={x.ink3}>No requests yet.</T>
      )}
      <H>{'Truck postings (' + posts.length + ')'}</H>
      {posts.length ? (
        posts.map((p0, i) => <PostingRow key={p0.id || i} p0={p0} onMatches={() => onMatches(p0)} onPosting={(a9) => onPosting(p0, a9)} />)
      ) : (
        <T tone={x.ink3}>No active posting. Post the truck so brokers can find it and the matcher can alert you.</T>
      )}
    </View>
  );
}

function LoadRow({ y, scored, req, onDetail }: { y: any; scored?: boolean; req: (id: string, lane: string) => void; onDetail: (id: string) => void }) {
  const { p, x } = useWx();
  const lane = String(y.lane || y.origin + ' → ' + y.destination);
  const rpm = y.loaded_rpm || y.rpm;
  const meta = [
    y.equipment,
    y.rate != null ? money(y.rate) : 'rate on request',
    y.miles ? num(y.miles) + ' mi' : null,
    rpm ? '$' + Number(rpm).toFixed(2) + '/mi' : null,
    y.deadhead_miles != null ? 'DH ~' + y.deadhead_miles + ' mi' : null,
    y.all_in_rpm ? 'all-in $' + y.all_in_rpm : null,
    y.pickup_date ? 'PU ' + y.pickup_date : null,
    y.broker,
    y.commodity,
    y.weight,
  ].filter(Boolean);
  const pill = scored ? (
    <OPill label={'FIT ' + y.score + '/100'} color={y.score >= 70 ? x.ok : y.score >= 45 ? x.gold : x.ink3} />
  ) : y.direct_to_you ? (
    <OPill label="DIRECT OFFER" color={x.link} />
  ) : null;
  return (
    <Card>
      <Lane text={lane.replace(/[\s,]+$/, '')} right={pill} />
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: x.ink3 }}>{meta.join(' · ')}</Text>
      {scored && Array.isArray(y.factors) ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {y.factors.map((f0: any, i: number) => (
            <View key={i} style={{ paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, borderWidth: 1, borderColor: p.line, backgroundColor: x.field }}>
              <Text style={{ fontFamily: w[700], fontSize: 11.5, lineHeight: 15, color: x.ink2 }}>{f0.factor + ' ' + f0.points + '/' + f0.max}</Text>
              {f0.detail ? <Text style={{ fontFamily: w[400], fontSize: 10.5, lineHeight: 13, color: x.ink3 }}>{f0.detail}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      {y.requirements ? <T tone={x.ink3}>{'Req: ' + y.requirements}</T> : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <CpBtn title="Details" size="sm" ghost onPress={() => onDetail(y.load || y.id)} style={{ flex: 1 }} />
        <CpBtn title="Request to book" size="sm" onPress={() => req(y.load || y.id, y.lane || y.origin + ' → ' + y.destination)} style={{ flex: 1 }} />
      </View>
      {y.direct_offer_expired ? <T tone={x.ink3}>direct offer expired</T> : null}
    </Card>
  );
}

function PostingRow({ p0, onMatches, onPosting }: { p0: any; onMatches: () => void; onPosting: (a: 'pause' | 'resume' | 'delete') => void }) {
  const { p, x } = useWx();
  const bh = p0.post_kind === 'backhaul';
  const title =
    (bh ? 'BACKHAUL · ' : '') +
    (p0.unit_no ? 'Unit ' + p0.unit_no + ' · ' : '') +
    (bh ? 'delivers ' : '') +
    p0.origin +
    (p0.origin_zip ? ' ' + p0.origin_zip : '') +
    (p0.dest_pref ? ' → ' + p0.dest_pref : ' → anywhere');
  const fresh =
    p0.status === 'paused'
      ? { icon: 'pause', c: x.ink3, t: 'Carrier marked this truck NOT AVAILABLE — do not source for it.' }
      : p0.is_fresh
        ? {
            icon: 'check',
            c: x.ok,
            t:
              'Confirmed by carrier ' +
              (p0.hours_since_confirm != null ? p0.hours_since_confirm + 'h ago' : 'today') +
              ' · expires in ' +
              (p0.hours_left != null ? p0.hours_left + 'h' : '24h') +
              ' — work this truck',
          }
        : p0.status === 'expired'
          ? { icon: 'alert', c: x.danger, t: 'Expired — carrier has not confirmed in 24h. Do not source until they repost.' }
          : { icon: 'clock', c: x.gold, t: 'Not confirmed in 24h — ask the carrier to confirm before you work it.' };
  return (
    <Card>
      <Lane text={title} right={<OPill label={String(p0.status).toUpperCase() + ' · ' + (p0.matches || 0) + ' matches'} color={p0.status === 'active' ? x.ok : x.gold} />} />
      <T tone={x.ink3}>
        {(p0.equipment || []).join('/') +
          ' · ' +
          p0.from +
          ' → ' +
          p0.to +
          ' · ' +
          p0.radius +
          ' mi' +
          (p0.min_rpm ? ' · min $' + p0.min_rpm + '/mi' : '') +
          (p0.notes ? ' · ' + p0.notes : '')}
      </T>
      <IconLine icon={fresh.icon} color={fresh.c} bold>
        {fresh.t}
      </IconLine>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <CpBtn title="Matches" size="sm" ghost onPress={onMatches} style={{ flex: 1 }} />
        <CpBtn title={p0.status === 'active' ? 'Pause' : 'Resume'} size="sm" ghost onPress={() => onPosting(p0.status === 'active' ? 'pause' : 'resume')} style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete posting"
          onPress={() => onPosting('delete')}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: p.line,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? x.field : 'transparent',
          })}
        >
          <Ic name="x" size={15} color={x.ink2} />
        </Pressable>
      </View>
    </Card>
  );
}

// ---------------------------------------------------------------- Load details (:1351)
function DetailSheet({ org, loadId, onClose, req, children }: { org: string; loadId: string; onClose: () => void; req: (id: string, lane: string) => void; children?: ReactNode }) {
  const { x } = useWx();
  const [d2, setD2] = useState<any>(null);
  useEffect(() => {
    let on = true;
    loadDetail(org, loadId)
      .catch((e) => ({ error: errOf(e) }))
      .then((r) => on && setD2(r || { error: 'Could not load.' }));
    return () => {
      on = false;
    };
  }, [org, loadId]);
  const t = (d2 && d2.terms) || {};
  const dx = t.details || {};
  const lane = d2 ? (d2.origin || '') + ' → ' + (d2.destination || '') : '';
  return (
    <Sheet title="Load details" onClose={onClose}>
      {!d2 ? (
        <View style={{ gap: 8 }}>
          <Skel h={20} w="60%" />
          <Skel h={120} />
        </View>
      ) : d2.error ? (
        <Note tone="red">
          <T tone={x.danger}>{String(d2.error || 'Could not load.')}</T>
        </Note>
      ) : (
        <>
          <Lane text={lane} />
          <FGrid
            items={[
              fv('Rate', money(d2.rate) + (d2.rpm != null ? ' · $' + Number(d2.rpm).toFixed(2) + '/mi' : '')),
              fv('Miles', d2.miles),
              fv('Equipment', d2.equipment),
              fv('Commodity', d2.commodity),
              fv('Weight', d2.weight),
              fv('Pickup', [d2.pickup_date, t.pickup_window].filter(Boolean).join(' · ')),
              fv('Delivery', [d2.delivery_date, t.delivery_window].filter(Boolean).join(' · ')),
              fv('Scheduling', t.scheduling),
              fv('Reference', t.reference),
              fv('Posted by', d2.posted_by),
              fv('Load size', dx.load_size),
              fv('Pallets', dx.pallets),
              fv('Tarps', dx.tarps),
              fv('Pickup loading', dx.load_method_pickup),
              fv('Delivery unloading', dx.load_method_delivery),
              fv('Pickup hours', dx.dock_hours_pickup),
              fv('Delivery hours', dx.dock_hours_delivery),
              dx.driver_assist_required ? fv('Driver assist', 'REQUIRED') : null,
              dx.team_required ? fv('Drivers', 'TEAM required') : null,
            ]}
          />
          {t.instructions ? <T tone={x.ink3}>{t.instructions}</T> : null}
          <Note tone="info">
            <T tone={x.link}>Exact addresses, pickup numbers and the executed RC are released the moment the broker accepts the request.</T>
          </Note>
          <CpBtn title="Request to book" onPress={() => req(loadId, lane)} />
        </>
      )}
      {children}
    </Sheet>
  );
}

/** the truck form's first values (:1381) — kept out of render because it reads the clock */
function truckDefaults(a: Asg, t0: any) {
  const av = t0.availability || {};
  const m0 = minFor({ ...t0, _a: a });
  const mn = (_t: unknown) => (m0 != null ? String(m0) : '');
  const home = (t: any) => [t.domicile_city, t.domicile_state].filter(Boolean).join(', ');
  return {
    truck: t0.id || '',
    origin: av.empty_location || home(t0),
    dest: '',
    from: av.empty_at ? dateET(new Date(av.empty_at)) : dateET(new Date()),
    to: av.must_be_home_by ? dateET(new Date(av.must_be_home_by)) : dateET(new Date(Date.now() + 5 * 86400000)),
    radius: String(t0.max_radius_miles || 300),
    minr: mn(t0),
    notes: [t0.liftgate ? 'liftgate' : null, t0.dock_high ? 'dock-high' : null, av.must_be_home_by ? 'home by ' + whenDay(av.must_be_home_by) : null].filter(Boolean).join(', '),
  };
}

// ---------------------------------------------------------------- Post the truck on LoadBoot (postForm :1380)
function PostTruckSheet({ a, onClose, onDone }: { a: Asg; onClose: () => void; onDone: () => void }) {
  const { x } = useWx();
  const ts: any[] = a.trucks || [];
  const t0 = ts[0] || {};
  const mn = (t: any) => {
    const m = minFor({ ...t, _a: a });
    return m != null ? String(m) : '';
  };
  const home = (t: any) => [t.domicile_city, t.domicile_state].filter(Boolean).join(', ');
  const [v, setV] = useState(() => truckDefaults(a, t0));

  const [e, setE] = useState('');
  const [busy, setBusy] = useState(false);
  const f = (k: keyof typeof v) => (s: string) => setV((o) => ({ ...o, [k]: s }));
  // changing the truck resets origin, radius and min rate (:1399)
  const pickTruck = (id: string) => {
    const t = ts.find((y) => y.id === id) || t0;
    const av2 = t.availability || {};
    setV((o) => ({ ...o, truck: id, origin: av2.empty_location || home(t), radius: String(t.max_radius_miles || 300), minr: mn(t) }));
  };
  const save = async () => {
    setBusy(true);
    setE('');
    try {
      if (!v.origin.trim()) throw new Error('Where is the truck available?');
      if (v.to < v.from) throw new Error('"To" is before "From".');
      const r = await postTruck(a.carrier_org_id, {
        truck_id: v.truck,
        origin: v.origin,
        dest_pref: v.dest,
        available_from: v.from,
        available_to: v.to,
        radius_miles: v.radius || null,
        min_rpm: v.minr || null,
        notes: v.notes,
      });
      if (r && r.error) throw new Error(r.error);
      onClose();
      toast(r && r.availability_warning ? 'Truck posted — ' + r.availability_warning : 'Truck posted', r && r.availability_warning ? 'urgent' : 'success');
      onDone();
    } catch (x9) {
      setE(errOf(x9));
      setBusy(false);
    }
  };
  if (!ts.length) return null;
  return (
    <Sheet title="Post the truck on LoadBoot" onClose={onClose}>
      <T tone={x.ink3}>
        Brokers searching LoadBoot see this truck; the matcher alerts you when a fitting load is posted. Auto-request is always OFF for dispatcher postings — you confirm every
        load. Dates are Eastern.
      </T>
      <Lbl k="Truck">
        <Select value={v.truck} options={ts.map((t) => [t.id, 'Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || '')])} onChange={pickTruck} title="Truck" />
      </Lbl>
      <Lbl k="Available at (City, ST) *">
        <Field value={v.origin} onChangeText={f('origin')} placeholder="City, ST" />
      </Lbl>
      <Lbl k="Destination preference">
        <Field value={v.dest} onChangeText={f('dest')} placeholder="e.g. GA / Southeast / anywhere" />
      </Lbl>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Lbl k="From *">
            <DateField value={v.from} onChange={f('from')} label="From" />
          </Lbl>
        </View>
        <View style={{ flex: 1 }}>
          <Lbl k="To *">
            <DateField value={v.to} onChange={f('to')} label="To" />
          </Lbl>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Lbl k="Radius (mi)">
            <Field value={v.radius} onChangeText={f('radius')} keyboardType="number-pad" />
          </Lbl>
        </View>
        <View style={{ flex: 1 }}>
          <Lbl k="Min $/mile">
            <Field value={v.minr} onChangeText={f('minr')} keyboardType="decimal-pad" />
          </Lbl>
        </View>
      </View>
      <Lbl k="Notes for brokers">
        <Field
          value={v.notes}
          onChangeText={f('notes')}
          placeholder="e.g. liftgate + dock-high, no residential, home by Thursday"
          multiline
          style={{ height: undefined, minHeight: 70, textAlignVertical: 'top', paddingTop: 12 }}
        />
      </Lbl>
      <ErrLine msg={e} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Cancel" ghost onPress={onClose} style={{ flex: 1 }} />
        <CpBtn title="Post truck" busy={busy} disabled={busy} onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Post a load (postLoadForm :1407)
const BOARDS: [string, string][] = [
  ['', 'Where did you find it? *'],
  ['dat', 'DAT'],
  ['truckstop', 'Truckstop'],
  ['123loadboard', '123Loadboard'],
  ['direct_freight', 'Direct Freight'],
  ['broker_direct', 'Broker direct (call / e-mail)'],
  ['other', 'Other'],
];
const REQ = ['liftgate', 'pallet jack', 'team', 'TWIC', 'tarps', 'straps', 'chains', 'dock-high', 'residential', 'driver assist', 'lumper', 'hazmat endorsement'];
const LUMP: [string, string][] = [
  ['', '—'],
  ['Reimbursed with receipt', 'Reimbursed with receipt'],
  ['Paid by broker', 'Paid by broker'],
  ['Paid by carrier', 'Paid by carrier'],
  ['No lumper', 'No lumper'],
];
const TERMS: [string, string][] = [
  ['', '—'],
  ['quick pay', 'Quick pay'],
  ['net 15', 'Net 15'],
  ['net 30', 'Net 30'],
  ['net 45', 'Net 45'],
  ['net 60', 'Net 60'],
];
const EXP: [string, string][] = [
  ['0.5', '30 minutes'],
  ['1', '1 hour'],
  ['2', '2 hours (default)'],
  ['4', '4 hours'],
  ['8', '8 hours'],
  ['24', '24 hours'],
];
/** a <select>'s value: the given one when it is an option, else the first option (as the browser does) */
const sel = (opts: [string, string][], v: unknown) => {
  const s = String(v == null ? '' : v);
  return opts.some(([o]) => o === s) ? s : opts.length ? opts[0][0] : '';
};
const str = (v: unknown) => (v == null || v === '' ? '' : String(v));

type Scr = { busy?: string; tone?: NoteTone; head?: string; detail?: string; book?: string; none?: boolean; old?: string } | null;

function Sec({ title, children }: { title: string; children: ReactNode }) {
  const { x } = useWx();
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11.2, letterSpacing: 1.3, textTransform: 'uppercase', color: x.link }}>{title}</Text>
      {children}
    </View>
  );
}

function Pair({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>;
}
function Half({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}

/** a toggle chip with a tick (.dw-pick button / the requirements chips) — 44 px tap row */
function Toggle({ label, on, onPress, accent }: { label: string; on: boolean; onPress: () => void; accent?: boolean }) {
  const { p, x } = useWx();
  const c = accent ? '#FC5305' : '#0883F7';
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: on ? c : p.line,
        backgroundColor: on ? (accent ? 'rgba(252,83,5,.18)' : 'rgba(8,131,247,.14)') : 'transparent',
      }}
    >
      {on ? <Ic name="check" size={13} color={c} /> : null}
      <Text style={{ fontFamily: w[700], fontSize: 13, color: x.ink }}>{label}</Text>
    </Pressable>
  );
}

function PostLoadSheet({ feed, a, existing, onClose, onDone }: { feed: Feed; a: Asg; existing: Record<string, any> | null; onClose: () => void; onDone: () => void }) {
  const { p, x } = useWx();
  const ts: any[] = a.trucks || [];
  const ex = existing || {};
  const exd = ex.details || {};
  const exa = ex.accessorials || exd.accessorials || {};
  const isEdit = !!ex.id;
  const allA = A(feed);
  const multi = !isEdit && allA.length > 1;
  const known: any[] = feed.brokers || [];
  const t0 = ts.find((t) => t.id === (exd.truck_id || '')) || ts[0] || null;
  const truckOpts: [string, string][] = [['', 'Any truck'] as [string, string]].concat(
    ts.map((t) => [t.id, 'Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || '')] as [string, string]),
  );
  const eqList = Array.from(new Set((multi ? allA.flatMap((y) => y.trucks || []) : ts).map((t: any) => String(t.equipment || '').trim()).filter(Boolean)));
  const eqOpts: [string, string][] = eqList.length ? eqList.map((e0) => [e0, e0] as [string, string]) : [['', 'No truck on file']];
  const expOpts: [string, string][] = isEdit ? [['', 'keep current expiry'] as [string, string]].concat(EXP) : EXP;
  const [picked, setPicked] = useState<string[]>([a.carrier_org_id]);
  const [v, setV] = useState(() => ({
    board: sel(BOARDS, ex.board || exd.board || ''),
    bref: str(ex.source_reference || exd.board_ref),
    blink: str(exd.source_link),
    broker: str(ex.broker || exd.broker),
    bmc: str(exd.broker_mc),
    rep: str(exd.broker_rep),
    bphone: str(exd.broker_phone),
    bemail: str(exd.broker_email),
    origin: str(ex.origin || exd.origin),
    ozip: str(exd.origin_zip),
    dest: str(ex.destination || exd.destination),
    dzip: str(exd.destination_zip),
    pud: str(ex.pickup_date),
    puw: str(ex.pickup_window || exd.pickup_window),
    dld: str(ex.delivery_date),
    dlw: str(ex.delivery_window || exd.delivery_window),
    miles: str(ex.miles),
    dh: str(ex.deadhead),
    truck: sel(truckOpts, exd.truck_id || (t0 && t0.id) || ''),
    eq: sel(eqOpts, ex.equipment || exd.equipment || (t0 && t0.equipment) || eqList[0] || ''),
    comm: str(ex.commodity || exd.commodity),
    wt: str(exd.weight_lbs || (ex.weight ? String(ex.weight).replace(/\D/g, '') : '')),
    dl: str(exd.dims && exd.dims.l),
    dw: str(exd.dims && exd.dims.w),
    dhh: str(exd.dims && exd.dims.h),
    pieces: str(exd.pieces),
    ltype: sel(
      [
        ['full', 'Full'],
        ['partial', 'Partial'],
      ],
      exd.load_type || exd.load_size || 'full',
    ),
    haz: !!(ex.hazmat || exd.hazmat),
    temp: str(exd.temperature),
    reqs: Array.isArray(exd.requirements) ? (exd.requirements as string[]) : ex.requirements ? String(ex.requirements).split(/\s*,\s*/) : [],
    rate: str(ex.rate),
    reason: str(ex.below_min_reason || exd.below_min_reason),
    det: str(exa.detention_per_hr),
    detFree: str(exa.detention_free_hours),
    tonu: str(exa.tonu),
    lay: str(exa.layover_per_day),
    lump: sel(LUMP, exa.lumper_policy || ''),
    terms: sel(TERMS, exa.payment_terms || ''),
    qp: str(exa.quick_pay),
    fact: !!exa.factoring_ok,
    notes: str(ex.notes || exd.notes),
    exp: isEdit ? '' : sel(EXP, exd.expiry_hours || '2'),
  }));
  const vr = useRef(v);
  useEffect(() => {
    vr.current = v;
  });
  const sr0: Record<string, any> | null = exd.broker_screen && typeof exd.broker_screen === 'object' ? exd.broker_screen : null;
  const screenRes = useRef<Record<string, any> | null>(sr0);
  const conf = useRef<string>(ex.confidence || 'medium');
  const [scr, setScr] = useState<Scr>(() => {
    const sr = sr0;
    return sr && exd.broker_mc
      ? {
          tone: sr.authority === 'flagged' ? 'warn' : sr.authority === 'active' ? 'ok' : 'info',
          old: 'Broker screen from the original post: ' + (sr.authority || 'unknown') + (sr.legal_name ? ' · ' + sr.legal_name : '') + ' — re-check by leaving the MC field.',
        }
      : null;
  });
  const [serverBelow, setServerBelow] = useState(false);
  const [e, setE] = useState('');
  const [busy, setBusy] = useState(false);
  const f = (k: keyof typeof v) => (s: string) => setV((o) => ({ ...o, [k]: s }));

  // broker screen (screen :1434) — LoadBoot's own record + FMCSA live, in parallel
  const screen = async (mcIn?: string) => {
    const mc = String(mcIn ?? vr.current.bmc).replace(/\D/g, '');
    if (!mc) return setScr(null);
    setScr({ busy: 'Screening MC ' + mc + ' on FMCSA…' });
    const [lb, live] = await Promise.all([brokerScreen(mc).catch(() => null), fmcsaVerify({ mc }).catch(() => null)]);
    const auth = live && (live.authority || live.status) ? String(live.authority || live.status).toLowerCase() : 'unknown';
    const active = /^(active|authorized|yes|true)$/.test(auth) || (live && live.authorityVerified === true && !/not_authorized|out_of_service|inactive/.test(auth));
    const flagged = /not_authorized|out_of_service|inactive|revoked/.test(auth) || (live && live.outOfService === true);
    const since = live && (live.registeredSince || live.registrationDate);
    let age: string | null = null;
    if (since) {
      const y = (Date.now() - new Date(since).getTime()) / 31557600000;
      if (isFinite(y) && y >= 0) age = y < 1 ? Math.round(y * 12) + ' months' : Math.round(y * 10) / 10 + ' years';
    }
    const scr0 = lb && lb.screening;
    const onlb = lb && lb.on_loadboot;
    const bc = lb && lb.contact;
    const sr = {
      mc,
      authority: flagged ? 'flagged' : active ? 'active' : 'unknown',
      authority_raw: auth,
      legal_name: (live && (live.legalName || live.dbaName)) || (scr0 && scr0.legal_name) || null,
      dot: (live && live.dotNumber) || null,
      registered_since: since || null,
      authority_age: age,
      broker_authority: live && live.authorityTypes ? !!live.authorityTypes.broker : scr0 ? scr0.broker_authority : null,
      out_of_service: !!(live && live.outOfService),
      source: (live && live.source) || (scr0 ? 'loadboot-screening' : null),
      loadboot_tier: (onlb && onlb.tier) || null,
      loadboot_screening: (scr0 && scr0.outcome) || null,
      checked_at: new Date().toISOString(),
    };
    screenRes.current = sr;
    conf.current = flagged ? 'low' : active ? 'high' : 'medium';
    setScr({
      tone: flagged ? 'warn' : active ? 'ok' : 'info',
      head: flagged
        ? 'Broker authority NOT active — ' + auth.replace(/_/g, ' ') + '. You can still post it; the carrier sees this flag.'
        : active
          ? 'Broker authority active' + (sr.broker_authority === false ? ' (carrier authority only — check this is really a broker)' : '')
          : 'Could not confirm the authority live (' + auth.replace(/_/g, ' ') + ') — call the broker and check the MC on FMCSA yourself.',
      detail: [
        sr.legal_name ? sr.legal_name : null,
        sr.dot ? 'USDOT ' + sr.dot : null,
        age ? 'authority age ' + age : null,
        sr.broker_authority === true ? 'broker authority on file' : null,
        onlb ? 'on LoadBoot: ' + (onlb.name || '') + (onlb.tier ? ' (' + onlb.tier + ')' : '') : 'not a LoadBoot brokerage',
        scr0 ? 'LoadBoot screening: ' + scr0.outcome + (scr0.checked_at ? ' ' + ago(scr0.checked_at) : '') : null,
      ]
        .filter(Boolean)
        .join(' · '),
      book: bc
        ? 'Your book: ' +
          bc.broker +
          (bc.rep ? ' · ' + bc.rep : '') +
          (bc.last_outcome ? ' · last ' + bc.last_outcome : '') +
          (bc.last_contact_at ? ' ' + ago(bc.last_contact_at) : '')
        : undefined,
      none: live == null && !scr0,
    });
    if (bc) setV((o) => ({ ...o, rep: o.rep || bc.rep || '', bphone: o.bphone || bc.phone || '', bemail: o.bemail || bc.email || '' }));
  };
  // a broker already in the book fills empty MC / rep / phone / email (the web's change event :1428)
  const pickBroker = (name: string) => {
    const k = known.find((y) => String(y.broker).toLowerCase() === name.trim().toLowerCase());
    const cur0 = vr.current;
    setV((o) =>
      k
        ? { ...o, broker: name, bmc: o.bmc || k.mc || '', rep: o.rep || k.rep || '', bphone: o.bphone || k.phone || '', bemail: o.bemail || k.email || '' }
        : { ...o, broker: name },
    );
    if (k && !cur0.bmc && k.mc) screen(k.mc);
  };
  const typed = v.broker.trim().toLowerCase();
  const sugg = typed ? known.filter((k) => String(k.broker).toLowerCase().includes(typed) && String(k.broker).toLowerCase() !== typed).slice(0, 5) : [];

  // miles / deadhead (:1487-1492) — Estimate, auto deadhead from the truck's empty spot, auto miles on leaving origin / destination
  const truckOf = (id: string) => ts.find((y) => y.id === id) || null;
  const fromOf = (t: any) => {
    const av = t && t.availability;
    return (av && av.empty_location) || (t && [t.domicile_city, t.domicile_state].filter(Boolean).join(', '));
  };
  const autoDh = (o: typeof v) => {
    if (o.dh) return o;
    const from = fromOf(truckOf(o.truck) || t0);
    if (!from || !o.origin) return o;
    const rm = estimateMiles(from, o.origin);
    return rm ? { ...o, dh: String(rm) } : o;
  };
  const autoMiles = (o: typeof v) => {
    if (o.miles || !o.origin || !o.dest) return o;
    const rm = estimateMiles(o.origin, o.dest);
    return rm ? { ...o, miles: String(rm) } : o;
  };
  const estimate = () => {
    const rm = estimateMiles(v.origin, v.dest);
    if (rm) setV((o) => ({ ...o, miles: String(rm) }));
    else toast('Could not estimate — use "City, ST" for both.', 'urgent');
  };
  const pickTruck = (id: string) => {
    const t = truckOf(id);
    setV((o) => autoDh({ ...o, truck: id, eq: t && t.equipment ? sel(eqOpts, t.equipment) : o.eq }));
  };

  // the $/mile line (calc :1484)
  const minFor9 = () => {
    const t = truckOf(v.truck);
    return minFor((t ? { ...t, _a: a } : { _a: a }) as any);
  };
  const m = Number(v.miles);
  const g = Number(v.rate);
  const d0 = Number(v.dh) || 0;
  const min = minFor9();
  let rpmTone: NoteTone | null = null;
  let rpmText = 'Enter miles + rate to see $/mile.';
  let below = false;
  if (m > 0 && g > 0) {
    const r = g / m;
    below = min != null && r < min;
    rpmTone = below ? 'warn' : 'ok';
    rpmText =
      '$' +
      r.toFixed(2) +
      ' per loaded mile' +
      (d0 > 0 ? ' · $' + (g / (m + d0)).toFixed(2) + '/mi all-in with ' + d0 + ' mi deadhead' : '') +
      (min != null ? (below ? ' — BELOW the floor of $' + min.toFixed(2) + '/mi: a written reason is required.' : ' — above the $' + min.toFixed(2) + ' floor') : '');
  }
  const showReason = below || serverBelow;

  // the carriers to post for (multi :1412)
  const allOn = allA.every((y) => picked.includes(y.carrier_org_id));
  const flip = (org: string) => setPicked((s) => (s.includes(org) ? s.filter((o) => o !== org) : s.concat(org)));
  const flipAll = () => setPicked(allOn ? [] : allA.map((y) => y.carrier_org_id));

  const submit = async () => {
    setBusy(true);
    setE('');
    let left = picked;
    try {
      const c = vr.current;
      if (!c.board) throw new Error('Pick the board you found this load on.');
      if (!c.origin.trim() || !c.dest.trim()) throw new Error('Origin and destination are required.');
      const o9 = cityST(c.origin);
      const d9 = cityST(c.dest);
      if (!o9) throw new Error('Origin must be City, ST — e.g. Dallas, TX.');
      if (!d9) throw new Error('Destination must be City, ST — e.g. Houston, TX.');
      setV((o) => ({ ...o, origin: o9, dest: d9 }));
      if (!(Number(c.miles) >= 1 && Number(c.miles) <= 4000)) throw new Error('Loaded miles are required (1–4,000) — tap Estimate if you do not have them.');
      if (!c.broker.trim()) throw new Error('Broker company is required — the carrier has to know who pays.');
      if (!c.pud) throw new Error('Pickup date is required.');
      if (!(Number(c.rate) > 0)) throw new Error('Rate is required.');
      if (!c.eq) throw new Error('Equipment is required — add a truck to the carrier first.');
      const acc: Record<string, unknown> = {
        detention_per_hr: c.det || null,
        detention_free_hours: c.detFree || null,
        tonu: c.tonu || null,
        layover_per_day: c.lay || null,
        lumper_policy: c.lump || null,
        payment_terms: c.terms || null,
        quick_pay: c.qp || null,
        factoring_ok: !!c.fact,
      };
      Object.keys(acc).forEach((k) => {
        if (acc[k] == null || acc[k] === '') delete acc[k];
      });
      const pp: Record<string, unknown> = {
        board: c.board,
        board_ref: c.bref.trim() || null,
        source_reference: c.bref.trim() || null,
        source_link: c.blink.trim() || null,
        broker: c.broker.trim(),
        broker_mc: c.bmc.trim() || null,
        broker_rep: c.rep.trim() || null,
        broker_phone: c.bphone.trim() || null,
        broker_email: c.bemail.trim() || null,
        origin: o9.trim(),
        origin_zip: c.ozip.trim() || null,
        destination: d9.trim(),
        destination_zip: c.dzip.trim() || null,
        pickup_date: c.pud,
        pickup_window: c.puw.trim() || null,
        delivery_date: c.dld || null,
        delivery_window: c.dlw.trim() || null,
        miles: c.miles || null,
        deadhead: c.dh || null,
        truck_id: c.truck || null,
        equipment: c.eq,
        commodity: c.comm.trim() || null,
        weight_lbs: c.wt || null,
        dims: c.dl || c.dw || c.dhh ? { l: c.dl || null, w: c.dw || null, h: c.dhh || null } : null,
        pieces: c.pieces.trim() || null,
        load_type: c.ltype,
        hazmat: !!c.haz,
        temperature: c.temp.trim() || null,
        requirements: REQ.filter((r0) => c.reqs.includes(r0)).concat(c.reqs.filter((r0) => !REQ.includes(r0))),
        rate: c.rate,
        accessorials: acc,
        notes: c.notes.trim() || null,
        confidence: conf.current,
        broker_screen: screenRes.current || {},
        below_min_reason: c.reason.trim() || null,
      };
      if (c.exp) pp.expiry_hours = c.exp;
      if (isEdit) {
        const r = await updateLoad(ex.id, pp);
        if (r && r.error) {
          if (r.below_min) setServerBelow(true);
          throw new Error(r.error);
        }
        onClose();
        toast('Post updated — the carrier sees the new version', 'success');
        liveSend('status_change', { load: r.id });
        onDone();
        return;
      }
      const targets = allA.filter((y) => left.includes(y.carrier_org_id));
      if (!targets.length) targets.push(a);
      if (multi && !allA.some((y) => left.includes(y.carrier_org_id))) throw new Error('Pick at least one carrier.');
      const done: Asg[] = [];
      const bad: [Asg, any][] = [];
      let flagged = false;
      for (const y of targets) {
        // one post per carrier; the truck belongs to the carrier the form opened on
        const r = await postLoad(y.carrier_org_id, y.carrier_org_id === a.carrier_org_id ? pp : { ...pp, truck_id: null }).catch((er) => ({ error: errOf(er) }));
        if (r && r.availability_warning) toast(r.availability_warning, 'urgent');
        if (r && r.error) {
          bad.push([y, r]);
          continue;
        }
        done.push(y);
        left = left.filter((o) => o !== y.carrier_org_id);
        if (r && r.below_min) flagged = true;
        liveSend('status_change', { load: r.id });
      }
      if (done.length) onDone();
      if (bad.length) {
        if (multi) setPicked(left);
        if (bad.some(([, r]) => r.below_min)) setServerBelow(true);
        throw new Error(
          multi
            ? (done.length ? 'Posted for ' + done.map(nameOf).join(', ') + '. ' : '') + 'Not posted — ' + bad.map(([y, r]) => nameOf(y) + ': ' + r.error).join(' · ')
            : bad[0][1].error,
        );
      }
      onClose();
      toast(
        done.length > 1
          ? 'Posted — ' + done.length + ' separate posts, one on each carrier’s board' + (flagged ? ' (some flagged below floor)' : '')
          : 'Posted — it is on ' + nameOf(done[0]) + '’s board now' + (flagged ? ' (flagged below floor)' : ''),
        'success',
      );
    } catch (x9) {
      setE(errOf(x9));
      setBusy(false);
    }
  };

  const lock = (text: string) => (
    <IconLine icon="lock" color={x.ink3}>
      {text}
    </IconLine>
  );
  const ml = { multiline: true, style: { height: undefined, minHeight: 70, textAlignVertical: 'top' as const, paddingTop: 12 } };
  return (
    <Sheet title={isEdit ? 'Edit the posted load' : multi ? 'Post a load' : 'Post a load for ' + nameOf(a)} onClose={onClose}>
      {multi ? (
        <Sec title="Post for">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {allA.length > 2 ? <Toggle label={'All ' + allA.length + ' carriers'} on={allOn} onPress={flipAll} /> : null}
            {allA.map((y) => (
              <Toggle key={y.id} label={nameOf(y)} on={picked.includes(y.carrier_org_id)} onPress={() => flip(y.carrier_org_id)} />
            ))}
          </View>
          <T tone={x.ink3}>
            Pick one or more carriers. Each one gets its own separate post on its own board — no carrier sees another’s. A carrier whose fleet cannot haul the equipment, or whose
            floor is above the rate without a reason, is skipped and named.
          </T>
        </Sec>
      ) : null}
      <Note tone="info">
        <T tone={x.link}>
          {'One page — the truck is empty, so no wizard. The load appears on ' +
            nameOf(a) +
            '’s LoadBoot board as “Posted by your dispatcher”, only to them. They tap “I’ll take it” or Decline; on yes, a booking opens under Bookings for the rate confirmation and LoadBoot approves from the RC as always. Dates are Eastern.'}
        </T>
      </Note>
      <Sec title="Source">
        <Lbl k="Board *">
          <Select value={v.board} options={BOARDS} onChange={f('board')} title="Board" />
        </Lbl>
        <Lbl k="Board load ID / reference">
          <Field value={v.bref} onChangeText={f('bref')} placeholder="board load ID / reference" />
        </Lbl>
        <Lbl k="Link">
          <Field value={v.blink} onChangeText={f('blink')} placeholder="link to the posting (optional)" keyboardType="url" autoCapitalize="none" />
        </Lbl>
        {lock('For the LoadBoot record — the carrier sees the board load ID and link only after they accept.')}
      </Sec>
      <Sec title="Broker">
        <Lbl k="Company *">
          <Field value={v.broker} onChangeText={f('broker')} onBlur={() => pickBroker(vr.current.broker)} placeholder="company *" />
          {sugg.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {sugg.map((k) => (
                <Pressable
                  key={k.id || k.broker}
                  accessibilityRole="button"
                  onPress={() => pickBroker(k.broker)}
                  style={({ pressed }) => ({
                    minHeight: 36,
                    justifyContent: 'center',
                    paddingHorizontal: 12,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: p.line,
                    backgroundColor: pressed ? x.field : x.panel,
                  })}
                >
                  <Text style={{ fontFamily: w[700], fontSize: 12.8, color: p.ink }}>{k.broker}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </Lbl>
        <Lbl k="MC # (screened on blur)">
          <Field value={v.bmc} onChangeText={f('bmc')} onBlur={() => screen()} placeholder="MC #" keyboardType="number-pad" />
        </Lbl>
        <Lbl k="Rep">
          <Field value={v.rep} onChangeText={f('rep')} placeholder="rep name" />
        </Lbl>
        <Pair>
          <Half>
            <Lbl k="Phone">
              <Field value={v.bphone} onChangeText={f('bphone')} placeholder="phone" keyboardType="phone-pad" />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="Email">
              <Field value={v.bemail} onChangeText={f('bemail')} placeholder="email" keyboardType="email-address" autoCapitalize="none" />
            </Lbl>
          </Half>
        </Pair>
        {lock('The carrier sees the company and MC now; rep, phone and email only after they accept.')}
        {scr ? (
          scr.busy ? (
            <IconLine icon="search" color={x.ink3}>
              {scr.busy}
            </IconLine>
          ) : scr.old ? (
            <Note tone={scr.tone || 'info'}>
              <T>{scr.old}</T>
            </Note>
          ) : (
            <Note tone={scr.tone || 'info'}>
              <IconLine icon={scr.tone === 'warn' ? 'alert' : scr.tone === 'ok' ? 'check' : 'info'} color={scr.tone === 'warn' ? x.warn : scr.tone === 'ok' ? x.ok : x.link} bold>
                {scr.head}
              </IconLine>
              {scr.detail ? <T tone={x.ink3}>{scr.detail}</T> : null}
              {scr.book ? <T tone={x.ink3}>{scr.book}</T> : null}
              {scr.none ? (
                <T tone={x.ink3}>FMCSA live read unavailable right now (insurance on file is not read here — the RC and the broker’s bond are checked by LoadBoot at approval).</T>
              ) : null}
            </Note>
          )
        ) : null}
      </Sec>
      <Sec title="Lane">
        <Lbl k="Origin *">
          <Field value={v.origin} onChangeText={f('origin')} onBlur={() => setV((o) => autoMiles(autoDh(o)))} placeholder="City, ST *" />
        </Lbl>
        <Lbl k="Origin ZIP / address">
          <Field value={v.ozip} onChangeText={f('ozip')} placeholder="ZIP / full address" />
        </Lbl>
        <Lbl k="Destination *">
          <Field value={v.dest} onChangeText={f('dest')} onBlur={() => setV((o) => autoMiles(o))} placeholder="City, ST *" />
        </Lbl>
        <Lbl k="Destination ZIP / address">
          <Field value={v.dzip} onChangeText={f('dzip')} placeholder="ZIP / full address" />
        </Lbl>
        <Pair>
          <Half>
            <Lbl k="Pickup date *">
              <DateField value={v.pud} onChange={f('pud')} label="Pickup date" />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="Pickup window">
              <Field value={v.puw} onChangeText={f('puw')} placeholder="e.g. 08:00-14:00 or FCFS" />
            </Lbl>
          </Half>
        </Pair>
        <Pair>
          <Half>
            <Lbl k="Delivery date">
              <DateField value={v.dld} onChange={f('dld')} label="Delivery date" />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="Delivery window">
              <Field value={v.dlw} onChangeText={f('dlw')} placeholder="e.g. by 10:00" />
            </Lbl>
          </Half>
        </Pair>
        <Lbl k="Loaded miles">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field value={v.miles} onChangeText={f('miles')} placeholder="loaded miles" keyboardType="number-pad" />
            </View>
            <CpBtn title="Estimate" ghost size="sm" onPress={estimate} style={{ minHeight: 46 }} />
          </View>
        </Lbl>
        <Lbl k="Deadhead from the truck (auto)">
          <Field value={v.dh} onChangeText={f('dh')} placeholder="deadhead miles" keyboardType="number-pad" />
        </Lbl>
      </Sec>
      <Sec title="Freight">
        <Lbl k={multi ? 'Truck (' + nameOf(a) + ')' : 'Truck'}>
          <Select value={v.truck} options={truckOpts} onChange={pickTruck} title="Truck" />
        </Lbl>
        <Lbl k="Equipment * (must be in the fleet)">
          <Select value={v.eq} options={eqOpts} onChange={f('eq')} title="Equipment" />
        </Lbl>
        <Lbl k="Commodity">
          <Field value={v.comm} onChangeText={f('comm')} placeholder="commodity" />
        </Lbl>
        <Pair>
          <Half>
            <Lbl k="Weight (lbs)">
              <Field value={v.wt} onChangeText={f('wt')} placeholder="lbs" keyboardType="number-pad" />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="Pieces / pallets">
              <Field value={v.pieces} onChangeText={f('pieces')} placeholder="e.g. 4 pallets / 12 pieces" />
            </Lbl>
          </Half>
        </Pair>
        <Lbl k="Dims L × W × H (in)">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field value={v.dl} onChangeText={f('dl')} placeholder="L in" keyboardType="number-pad" style={{ flex: 1 }} />
            <Field value={v.dw} onChangeText={f('dw')} placeholder="W in" keyboardType="number-pad" style={{ flex: 1 }} />
            <Field value={v.dhh} onChangeText={f('dhh')} placeholder="H in" keyboardType="number-pad" style={{ flex: 1 }} />
          </View>
        </Lbl>
        <Pair>
          <Half>
            <Lbl k="Load type">
              <Select
                value={v.ltype}
                options={[
                  ['full', 'Full'],
                  ['partial', 'Partial'],
                ]}
                onChange={f('ltype')}
                title="Load type"
              />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="Reefer temp">
              <Field value={v.temp} onChangeText={f('temp')} placeholder="°F (reefer only)" />
            </Lbl>
          </Half>
        </Pair>
        <Check label="Hazmat" on={v.haz} onChange={(on) => setV((o) => ({ ...o, haz: on }))} />
        <Lbl k="Special requirements">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {REQ.map((r0) => (
              <Toggle
                key={r0}
                accent
                label={r0}
                on={v.reqs.includes(r0)}
                onPress={() => setV((o) => ({ ...o, reqs: o.reqs.includes(r0) ? o.reqs.filter((y) => y !== r0) : o.reqs.concat(r0) }))}
              />
            ))}
          </View>
        </Lbl>
      </Sec>
      <Sec title="Money">
        <Lbl k="Rate — gross line-haul $ *">
          <Field value={v.rate} onChangeText={f('rate')} placeholder="gross line-haul $ *" keyboardType="decimal-pad" />
        </Lbl>
        {rpmTone ? (
          <Note tone={rpmTone}>
            <T tone={rpmTone === 'warn' ? x.warn : x.ok}>{rpmText}</T>
          </Note>
        ) : (
          <T tone={x.ink3}>{rpmText}</T>
        )}
        {showReason ? (
          <Lbl k="Below the carrier’s floor — written reason *">
            <Field value={v.reason} onChangeText={f('reason')} placeholder="Why post it anyway? (stored with the load — the carrier and LoadBoot see it)" {...ml} />
          </Lbl>
        ) : null}
        <Pair>
          <Half>
            <Lbl k="Detention $/hr">
              <Field value={v.det} onChangeText={f('det')} placeholder="$/hr" keyboardType="decimal-pad" />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="after (free hours)">
              <Field value={v.detFree} onChangeText={f('detFree')} placeholder="free hrs" keyboardType="decimal-pad" />
            </Lbl>
          </Half>
        </Pair>
        <Pair>
          <Half>
            <Lbl k="TONU $">
              <Field value={v.tonu} onChangeText={f('tonu')} placeholder="$" keyboardType="decimal-pad" />
            </Lbl>
          </Half>
          <Half>
            <Lbl k="Layover $/day">
              <Field value={v.lay} onChangeText={f('lay')} placeholder="$/day" keyboardType="decimal-pad" />
            </Lbl>
          </Half>
        </Pair>
        <Lbl k="Lumper">
          <Select value={v.lump} options={LUMP} onChange={f('lump')} title="Lumper" />
        </Lbl>
        <Lbl k="Payment terms">
          <Select value={v.terms} options={TERMS} onChange={f('terms')} title="Payment terms" />
        </Lbl>
        <Lbl k="Quick pay">
          <Field value={v.qp} onChangeText={f('qp')} placeholder="quick-pay terms, e.g. 3% / 2 days" />
        </Lbl>
        <Check label="Factoring OK" on={v.fact} onChange={(on) => setV((o) => ({ ...o, fact: on }))} />
      </Sec>
      <Sec title="Notes to the carrier">
        <Lbl k="Notes">
          <Field value={v.notes} onChangeText={f('notes')} placeholder="What the carrier should know — dock hours, why it fits, anything the broker said" {...ml} />
        </Lbl>
        <Lbl k="Expires in">
          <Select value={v.exp} options={expOpts} onChange={f('exp')} title="Expires in" />
        </Lbl>
      </Sec>
      <ErrLine msg={e} />
      <View style={{ gap: 8 }}>
        <CpBtn title={isEdit ? 'Save changes' : multi ? 'Post to each selected carrier' : 'Post to the carrier’s board'} busy={busy} disabled={busy} onPress={submit} />
        <CpBtn title="Cancel" ghost onPress={onClose} />
      </View>
    </Sheet>
  );
}
