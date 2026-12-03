// Load Board pieces that open from a load card or the "Load overview" sheet — native copies of
// openBrokerPacketPreview() (:4172), lbStopsModal9() (:2450) and the dispatcher-posted-load helpers
// (lbDispSeen / lbDispName / lbDispCountdown / lbDispBadge / lbDispActions :496–545, the detail block :5598)
// in app/carrier/app.js. Same server calls, same words.
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { CpBtn, Grad, Icon, RowS } from '@/components/cp';
import { Chip, Field, KV, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { dispPost, type Load } from '@/lib/loadboard';
import { useCp, w } from '@/theme/cp';

/** "🏢 Broker packet — what YOU get" */
export function BrokerPacketSheet({ onClose }: { onClose: () => void }) {
  const { p, x } = useCp();
  const items: [string, string][] = [
    ['📍', 'Exact facility street addresses (pickup & delivery)'],
    ['📦', 'Pickup / release number + delivery number + appointment confirmation'],
    ['🧾', 'Executed rate confirmation — signed by the broker + LoadBoot'],
    ['📜', 'Broker’s MC authority — LoadBoot-verified ✓'],
    ['💰', '$75,000 BMC-84 surety bond — on file ✓'],
    ['📄', 'Broker W-9 + signed broker agreement ✓'],
    ['💳', 'Documented settlement through LoadBoot — you never chase an invoice'],
  ];
  return (
    <Sheet title="🏢 Broker packet — what YOU get" onClose={onClose}>
      <View style={{ alignItems: 'center', paddingTop: 6, paddingHorizontal: 4, paddingBottom: 2 }}>
        <View style={{ width: 74, height: 74, borderRadius: 22, marginTop: 6, marginBottom: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: '0px 16px 34px -16px rgba(2,12,30,0.55)' }}>
          <Grad colors={p.hero} angle={135} />
          <Text style={{ fontSize: 32, lineHeight: 40 }}>🔒</Text>
        </View>
        <Text style={{ fontFamily: w[800], fontSize: 17.28, lineHeight: 25, color: p.ink, textAlign: 'center' }}>Locked — unlocks the moment your request is accepted / you book</Text>
        <RowS style={{ marginTop: 6, marginBottom: 14, textAlign: 'center' }}>On the board the broker stays anonymous — but every broker here is already LoadBoot-verified. The second you book, the full packet lands in your Dispatch pack:</RowS>
        <View style={{ alignSelf: 'stretch', backgroundColor: 'rgba(8,131,247,0.07)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.25)', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 }}>
          <Text style={{ fontFamily: w[800], fontSize: 11.84, letterSpacing: 0.95, marginBottom: 8, opacity: 0.75, color: p.ink }}>WHAT YOU GET ONCE YOUR REQUEST IS ACCEPTED</Text>
          {items.map(([i, t]) => (
            <View key={t} style={{ flexDirection: 'row', gap: 9, paddingVertical: 5 }}>
              <Text style={{ fontSize: 13.76, lineHeight: 21 }}>{i}</Text>
              <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.76, lineHeight: 21, color: p.ink }}>{t}</Text>
            </View>
          ))}
        </View>
        <RowS style={{ marginTop: 12, fontSize: 12.48, color: x('ink3', '#94a3b8'), textAlign: 'center' }}>Find it after booking: My Loads → open the trip → 🔓 Dispatch pack.</RowS>
      </View>
    </Sheet>
  );
}

/** "🟣 Route — N stops total" */
export function StopsSheet({ l, onClose }: { l: Load; onClose: () => void }) {
  const { p, x } = useCp();
  const st: any[] = (l.details && l.details.stops) || [];
  const row = (key: string, ic: string, t: string, s: string | null, hot: boolean) => (
    <View key={key} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: x('line', 'rgba(255,255,255,0.07)') }}>
      <Text style={{ fontSize: 18.4, lineHeight: 24 }}>{ic}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 14.4, lineHeight: 22, color: hot ? x('violet', '#c4b5fd') : p.ink }}>{t}</Text>
        {s ? <RowS style={{ marginTop: 1 }}>{s}</RowS> : null}
      </View>
    </View>
  );
  return (
    <Sheet title={'🟣 Route — ' + (st.length + 2) + ' stops total'} onClose={onClose}>
      <RowS style={{ marginTop: 0, marginBottom: 8 }}>Run order as the broker posted it. Exact street addresses + GPS pins unlock the moment you BOOK — they print on your rate confirmation and light up the Trip Map.</RowS>
      {row('a', '🔵', '1 · PICKUP — ' + (l.origin || ''), l.pickup_date ? 'Pickup: ' + l.pickup_date : null, false)}
      {st.map((s, i) =>
        row('s' + i, String(s.kind || '') === 'pickup' ? '🟣' : '🟪', i + 2 + ' · EXTRA ' + String(s.kind || 'stop').toUpperCase() + ' — ' + (s.city || '?') + (s.state ? ', ' + s.state : ''), (s.purpose ? s.purpose + ' · ' : '') + 'address unlocks on booking', true),
      )}
      {row('b', '🟢', st.length + 2 + ' · DELIVERY — ' + (l.destination || ''), l.delivery_date ? 'DEL ' + l.delivery_date : null, false)}
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10, backgroundColor: 'rgba(139,92,246,0.1)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.3)', borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12 }}>
        <Icon name="finance" size={15} color={p.ink2} />
        <RowS style={{ flex: 1, marginTop: 0 }}>Every extra stop carries stop-off pay on the rate card, and each stop gets its own GPS check-in — detention protection applies at EVERY stop, not just pickup and delivery.</RowS>
      </View>
    </Sheet>
  );
}

// ---------- a load the carrier's own dispatcher posted (bl_disp_0549 / 0551 / 0552) ----------
const seen = new Set<string>();
/** 'board' once per session when the card shows, 'detail' every time it is opened; failures never surface */
export function dispSeen(id: unknown, kind: 'board' | 'detail') {
  if (!id) return;
  const k = id + ':' + kind;
  if (kind === 'board' && seen.has(k)) return;
  seen.add(k);
  rpc('carrier_dispatcher_post_seen', { p_load: id, p_kind: kind }).catch(() => {});
}
export const dispName = (dp: any) => {
  const n = String((dp && dp.dispatcher_name) || '').trim();
  return n ? n.split(/\s+/)[0] : 'your dispatcher';
};

export function DispCountdown({ iso }: { iso?: string | null }) {
  const { x } = useCp();
  const exp = iso ? new Date(iso).getTime() : NaN;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (isNaN(exp)) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [exp]);
  if (isNaN(exp)) return <Text>no expiry</Text>;
  const s = Math.floor((exp - now) / 1000);
  if (s <= 0) return <Text style={{ color: x('danger', '#f87171') }}>expired</Text>;
  const mm = Math.floor(s / 60);
  return <Text style={{ fontVariant: ['tabular-nums'], color: s < 600 ? x('danger', '#f87171') : '#FC5305' }}>{(mm >= 60 ? Math.floor(mm / 60) + 'h ' : '') + (mm % 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'}</Text>;
}

export function DispBadge({ dp }: { dp: any }) {
  const { x } = useCp();
  return <Chip heavy bg="#10223B" fg={x('warn', '#FC5305')} line="#FC5305">{'📋 Posted by your dispatcher ' + dispName(dp)}</Chip>;
}

/** "✅ I'll take it" / "Decline" (a reason is required) → carrier_dispatcher_load_decide */
export function DispActions({ l, onDone }: { l: Load; onDone?: (what: 'accepted' | 'declined') => void }) {
  const { x } = useCp();
  const id = l.id || l.load_id;
  const [st, setSt] = useState<'' | 'busy' | 'accepted' | 'declined'>('');
  const [ask, setAsk] = useState(false);
  const [why, setWhy] = useState('');
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  if (st === 'accepted') return <RowS style={{ marginTop: 0, color: x('ok', '#4ade80'), fontFamily: w[700] }}>✅ You took it — your dispatcher is getting the rate con; you’ll be notified when LoadBoot approves it.</RowS>;
  if (st === 'declined') return <RowS style={{ marginTop: 0, color: x('ink3', '#94a3b8'), fontFamily: w[700] }}>✕ Declined</RowS>;
  const take = async () => {
    setSt('busy');
    try {
      await rpc('carrier_dispatcher_load_decide', { p_load: id, p_action: 'accept', p_reason: null, p_truck: null });
      toast('Your dispatcher is getting the rate con — you’ll be notified when LoadBoot approves it.', 'success', '✓ You took it');
      setSt('accepted');
      onDone?.('accepted');
    } catch (e) {
      setSt('');
      toast((e as Error)?.message || 'Could not take this load.', 'urgent', 'Not taken');
    }
  };
  const send = async () => {
    const r = why.trim();
    if (!r) return setErr('Tell your dispatcher why — it goes to them so the next load fits better.');
    setSending(true);
    try {
      await rpc('carrier_dispatcher_load_decide', { p_load: id, p_action: 'decline', p_reason: r, p_truck: null });
      setAsk(false);
      toast('Declined — your dispatcher has your reason.', 'info', 'Declined');
      setSt('declined');
      onDone?.('declined');
    } catch (e) {
      setSending(false);
      setErr((e as Error)?.message || 'Could not decline.');
    }
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <CpBtn size="sm" fill={['#FC5305']} disabled={st === 'busy'} title={st === 'busy' ? 'Taking it…' : '✅ I’ll take it'} onPress={take} />
      <CpBtn size="sm" ghost title="Decline" onPress={() => { setErr(''); setAsk(true); }} />
      {ask ? (
        <Sheet title="Decline this load" onClose={() => setAsk(false)}>
          <RowS style={{ marginTop: 0, marginBottom: 8 }}>{'Your dispatcher ' + dispName(dispPost(l)) + ' posted ' + (l.origin || '') + ' → ' + (l.destination || '') + ' for you. A reason is required — it helps them pick the next one.'}</RowS>
          <Field value={why} onChangeText={setWhy} multiline numberOfLines={3} placeholder="e.g. rate too low for the deadhead / truck is already committed / wrong lane" style={{ minHeight: 84, textAlignVertical: 'top' }} />
          <Text style={{ minHeight: 16, fontFamily: w[700], fontSize: 12.8, color: x('danger', '#f87171'), marginTop: 4 }}>{err}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <CpBtn title="Send to my dispatcher" disabled={sending} onPress={send} style={{ flex: 1 }} />
            <CpBtn ghost title="Cancel" onPress={() => setAsk(false)} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

/** the orange block at the top of "Load overview" for a dispatcher-posted load (:5598) */
export function DispBlock({ d, onDone }: { d: any; onDone?: () => void }) {
  const { x } = useCp();
  const dp = dispPost(d);
  const loadId = d.load_id || d.id;
  useEffect(() => {
    if (dp) dispSeen(loadId, 'detail');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadId]);
  if (!dp) return null;
  const dx = (d.terms && d.terms.details) || {}, acc = (d.terms && d.terms.accessorials) || {}, bs = dx.broker_screen || {};
  const st = String(d.load_status || 'available');
  const bsLine = bs.authority
    ? (bs.authority === 'active' ? '✓ Authority active' : bs.authority === 'flagged' ? '🚩 Authority NOT active (' + String(bs.authority_raw || '').replace(/_/g, ' ') + ')' : '◐ Authority not confirmed live') +
      (bs.legal_name ? ' · ' + bs.legal_name : '') + (bs.authority_age ? ' · ' + bs.authority_age + ' old' : '') + (bs.broker_authority === true ? ' · broker authority on file' : '')
    : 'Not screened — ask your dispatcher';
  const kv = (k: string, v: unknown) => (v == null || v === '' ? null : <KV k={k} v={String(v)} />);
  return (
    <View style={{ marginBottom: 12, borderWidth: 1, borderColor: 'rgba(252,83,5,0.45)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: 'rgba(252,83,5,0.06)' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <DispBadge dp={dp} />
        <RowS style={{ marginTop: 0, fontFamily: w[800] }}>
          ⏳ expires in <DispCountdown iso={dp.expires_at} />
        </RowS>
      </View>
      <RowS style={{ marginTop: 8, marginBottom: 2 }}>{'🔎 Found on ' + (dp.board_label || 'a load board') + (d.source_reference ? ' · ref ' + d.source_reference : '')}</RowS>
      {dp.note ? <RowS style={{ fontStyle: 'italic', marginTop: 4, marginBottom: 6 }}>{'💬 “' + dp.note + '” — ' + dispName(dp)}</RowS> : null}
      {kv('Broker', [d.broker, dx.broker_mc ? 'MC ' + dx.broker_mc : null].filter(Boolean).join(' · '))}
      {kv('Broker rep', [dx.broker_rep, dx.broker_phone, dx.broker_email].filter(Boolean).join(' · '))}
      {d.contact_locked ? <RowS style={{ marginTop: 4, marginBottom: 2, color: x('ink3', '#94a3b8') }}>🔒 Broker contact and the board load ID open after you accept — your dispatcher handles the broker until then.</RowS> : null}
      <KV k="Broker screen" v={bsLine} vStyle={{ fontFamily: w[800], color: bs.authority === 'active' ? x('ok', '#4ade80') : bs.authority === 'flagged' ? x('danger', '#f87171') : x('gold', '#fbbf24') }} />
      {kv('Load type', dx.load_type || dx.load_size)}
      {kv('Pieces / pallets', dx.pieces)}
      {kv('Dims (in)', dx.dims && (dx.dims.l || dx.dims.w || dx.dims.h) ? [dx.dims.l, dx.dims.w, dx.dims.h].map((v: unknown) => v || '?').join(' × ') : null)}
      {kv('Reefer temp', dx.temperature)}
      {dx.hazmat ? kv('Hazmat', '☢ YES') : null}
      {kv('Requirements', Array.isArray(dx.requirements) && dx.requirements.length ? dx.requirements.join(', ') : null)}
      {kv('Deadhead (from your truck)', d.deadhead ? d.deadhead + ' mi' : null)}
      {kv('Payment terms', [acc.payment_terms, acc.quick_pay ? 'quick pay ' + acc.quick_pay : null, acc.factoring_ok ? 'factoring OK' : null].filter(Boolean).join(' · '))}
      {kv('Accessorials offered', [acc.detention_per_hr ? 'detention $' + acc.detention_per_hr + '/hr after ' + (acc.detention_free_hours || '2') + 'h' : null, acc.tonu ? 'TONU $' + acc.tonu : null, acc.layover_per_day ? 'layover $' + acc.layover_per_day + '/day' : null, acc.lumper_policy ? 'lumper: ' + acc.lumper_policy : null].filter(Boolean).join(' · '))}
      {dx.below_min ? (
        <View style={{ marginTop: 6, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.12)' }}>
          <RowS style={{ marginTop: 0, color: x('gold', '#fbbf24'), fontFamily: w[700] }}>{'⚠ Below your minimum rate. ' + dispName(dp) + ' says: ' + (dx.below_min_reason || '—')}</RowS>
        </View>
      ) : null}
      <View style={{ marginTop: 10 }}>
        {st === 'available' ? (
          <DispActions l={{ id: d.load_id, origin: d.origin, destination: d.destination, dispatcher_post: dp }} onDone={onDone} />
        ) : (
          <RowS style={{ marginTop: 0, fontFamily: w[700], color: st === 'carrier_accepted' || st === 'booked' ? x('ok', '#4ade80') : x('ink3', '#94a3b8') }}>
            {st === 'carrier_accepted' ? '✅ You took it — your dispatcher is getting the rate con; you’ll be notified when LoadBoot approves it.' : st === 'booked' ? '✅ Approved by LoadBoot — see My Loads.' : st === 'declined' ? '✕ You declined this one.' : st === 'expired' ? '⏰ This post expired.' : st === 'withdrawn' ? '↩ Your dispatcher withdrew this post.' : st}
          </RowS>
        )}
      </View>
    </View>
  );
}

