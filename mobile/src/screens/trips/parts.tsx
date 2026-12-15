// My Loads — the panels that open inside a trip card and the sheets its buttons raise.
// A native copy of the matching pieces of loadTrips() in app/carrier/app.js (:5791–6365) and
// showCarrierPod() (:6440). Same server calls, same words. Web → native: alert() → toast,
// openModal() → Sheet, <select> → Select, <input type=file> → the phone's file picker / camera.
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CpBtn, Grad, Icon, money, Pill, RowS, RowT, StatusPill } from '@/components/cp';
import { Field, Row, Select, Sheet } from '@/components/cpx';
import { alertToast, toast } from '@/components/toast';
import { TourTarget } from '@/components/tour';
import { factorAsk } from '@/lib/factor-ask';
import { rpc } from '@/lib/carrier';
import { toggleLiveChat } from '@/lib/live-chat';
import {
  errMsg, fileProblem, forgetNotDriving, hereNow, jr, openPrintable, photosToPdf, pickFile, podBytes, printDispatchSheet, takePhoto, uploadPodFile, uploadTripDocFile,
  type Picked, type Trip,
} from '@/lib/my-loads';
import { useCp, w } from '@/theme/cp';

const BLUE = ['#0883F7'];
const GREEN = ['#16a34a'];

/** the two status colours the web takes from --lb-green / --lb-red */
function useTint() {
  const { dark, x } = useCp();
  return { green: dark ? '#34d399' : '#16a34a', red: dark ? '#f87171' : '#dc2626', x, dark };
}

/** .cp-inlineform / .cp-pod — the soft box an opened tool sits in */
export function Box({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { dark } = useCp();
  return <View style={[{ gap: 8, marginTop: 10, padding: 12, borderRadius: 11, backgroundColor: dark ? 'rgba(255,255,255,0.04)' : '#f8fafc' }, style]}>{children}</View>;
}

// the picture a label used to carry as an emoji → the line icon that replaces it
const EMOJI_ICON: Record<string, string> = {
  '🔍': 'search', '📦': 'box', '📞': 'phone', '✕': 'x', '📁': 'folder', '💰': 'wallet', '🕑': 'history', '🧭': 'nav', '🛰': 'radio', '⭐': 'star', '🚨': 'sos', '✓': 'check',
};
/**
 * One action tile of the trip card: half the card wide, 52 high. Every tile is built the same way —
 * a 30 px icon chip on the left, the label left-aligned beside it — so icons and words line up down
 * the whole grid. Colour carries meaning only: blue = normal, green = dispatch pack, amber = money,
 * red = emergency / cancel; the one solid tile is the stage's main step.
 */
export function Act({ label, icon, onPress, kind = 'ghost', color, line, fill, disabled, full }: {
  label: string; icon?: string; onPress?: () => void; kind?: 'ghost' | 'blue' | 'fill'; color?: string; line?: string; fill?: string; disabled?: boolean; full?: boolean;
}) {
  const { p, dark } = useCp();
  // "📦 Dispatch pack" → icon box + "Dispatch pack"; "Documents & tools ▾" → a chevron on the right
  const lead = /^(\S+)\s+(.+)$/u.exec(label);
  const fromEmoji = lead && EMOJI_ICON[lead[1].replace(/️/g, '')] ? EMOJI_ICON[lead[1].replace(/️/g, '')] : null;
  let text = fromEmoji ? lead![2] : label;
  const chev = /\s[▴▾]$/.test(text) ? (text.endsWith('▴') ? 'chevU' : 'chevD') : null;
  if (chev) text = text.slice(0, -2);
  const name = icon ?? fromEmoji ?? 'chevR';
  const solid = kind === 'blue';
  const danger = !solid && kind === 'ghost' && (!!color || !!line);
  const tint = solid ? '#FFFFFF' : danger ? (dark ? '#f87171' : '#dc2626') : kind === 'fill' ? (fill === '#f97316' ? (dark ? '#fb923c' : '#ea580c') : dark ? '#34d399' : '#16a34a') : dark ? '#60a5fa' : '#0868C9';
  const ink = solid ? '#FFFFFF' : danger ? tint : p.ghostInk;
  return (
    <View style={{ width: full ? '100%' : '50%', padding: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled || !onPress}
        onPress={onPress}
        android_ripple={{ color: dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)' }}
        style={({ pressed }) => [
          { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingVertical: 8, paddingLeft: 8, paddingRight: 8, overflow: 'hidden', opacity: disabled ? 0.55 : pressed ? 0.88 : 1 },
          solid ? { boxShadow: '0px 8px 18px -10px rgba(8,131,247,0.55)' } : { backgroundColor: p.ghost, borderWidth: 1, borderColor: danger ? tint + '59' : p.ghostLine },
        ]}>
        {solid ? <Grad colors={['#0883F7', '#0A6FD6']} angle={135} /> : null}
        <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? 'rgba(255,255,255,0.18)' : tint + '24' }}>
          <Icon name={name} size={16} color={tint} sw={2} />
        </View>
        <Text numberOfLines={2} style={{ flex: 1, fontFamily: w[700], fontSize: 13, lineHeight: 16.5, color: ink }}>{text}</Text>
        {chev ? <Icon name={chev} size={18} color={p.ghostInk} sw={2} /> : null}
      </Pressable>
    </View>
  );
}

/** .cp-trip-actions — two buttons to a row */
export function Grid({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }, style]}>{children}</View>;
}

/** a small coloured pill with its own colours (the claim badges) */
function Tag({ bg, fg, children, heavy }: { bg: string; fg: string; children: ReactNode; heavy?: boolean }) {
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: bg }}>
      <Text style={{ fontFamily: heavy ? w[800] : w[800], fontSize: 11.52, lineHeight: 17.86, color: fg, textTransform: 'capitalize' }}>{children}</Text>
    </View>
  );
}

const Muted = ({ children }: { children: ReactNode }) => {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.ink2 }}>{children}</Text>;
};

// ---------------------------------------------------------------- inline panels

const ISSUES = ['detention', 'layover', 'lumper', 'tonu', 'breakdown', 'accident', 'weather', 'missed_appointment', 'other'];

/** "Report issue" (:5791) */
export function IssuePanel({ t }: { t: Trip }) {
  const { green } = useTint();
  const [kind, setKind] = useState('detention');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (done) return <RowS style={{ color: green }}>✓ Reported to dispatch</RowS>;
  const send = async () => {
    setBusy(true);
    try {
      await rpc('cc_pocket_report_issue', { p_trip: t.id, p_kind: kind, p_note: note.trim() });
      setDone(true);
    } catch (e) {
      setBusy(false);
      alertToast(errMsg(e, 'Could not report.'));
    }
  };
  return (
    <Box>
      <Select title="Issue" value={kind} onChange={setKind} options={ISSUES.map((k) => [k, k === 'tonu' ? 'TONU' : k.replace('_', ' ')])} />
      <Field value={note} onChangeText={setNote} placeholder="Details (optional)" />
      <CpBtn size="sm" title={busy ? 'Sending…' : 'Send'} disabled={busy} onPress={send} style={{ alignSelf: 'stretch' }} />
    </Box>
  );
}

/** "Arrive / depart" (:5909) — real times at each stop; arrivals carry the phone's position */
export function DwellPanel({ t }: { t: Trip }) {
  const [state, setState] = useState<Record<string, 'busy' | 'done'>>({});
  const gpsArrive = async (stop: string) => {
    const here = await hereNow();
    if (here === 'denied') throw new Error('Enable location first — arrival check-ins are GPS-verified proof.');
    if (here === 'none') throw new Error('This device has no GPS — arrivals must be GPS-verified.');
    return rpc<any>('cc_trip_arrive_gps', { p_trip: t.id, p_stop: stop, p_lat: here.lat, p_lng: here.lng, p_free_minutes: 120 });
  };
  const depart = (stop: string) => rpc<any>('cc_trip_depart', { p_trip: t.id, p_stop: stop, p_lat: null, p_lng: null });
  const mk = (label: string, fn: () => Promise<any>) => (
    <CpBtn
      key={label}
      size="sm"
      title={state[label] === 'done' ? '✓' : label}
      disabled={!!state[label]}
      style={{ alignSelf: 'stretch' }}
      onPress={async () => {
        setState((s) => ({ ...s, [label]: 'busy' }));
        try {
          const r = await fn();
          setState((s) => ({ ...s, [label]: 'done' }));
          if (r && r.detention_minutes > 0) toast('Detention recorded: ' + r.detention_minutes + ' min past free time. Dispatch has been notified.', 'warning', 'Detention recorded');
        } catch (e) {
          setState((s) => {
            const n = { ...s };
            delete n[label];
            return n;
          });
          alertToast(errMsg(e, 'Could not record.'));
        }
      }}
    />
  );
  return (
    <>
      <Box>
        {mk('At pickup', () => gpsArrive('pickup'))}
        {mk('Left pickup', () => depart('pickup'))}
        {mk('At delivery', () => gpsArrive('delivery'))}
        {mk('Left delivery', () => depart('delivery'))}
      </Box>
      <RowS>Times are recorded when you tap — this is what protects your detention pay.</RowS>
    </>
  );
}

/** the green "Dispatch pack" rows — shared by the claims panel (:5986) and the Dispatch pack sheet (:6188) */
function PackRows({ pk, stops, big }: { pk: any; stops?: any; big?: boolean }) {
  const { p, x } = useCp();
  const r9 = (k: string, v?: string | null, miss?: string) => (
    <View key={k} style={{ flexDirection: 'row', flexWrap: big ? 'wrap' : 'nowrap', justifyContent: 'space-between', gap: 10, paddingVertical: big ? 6 : 4, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: 'rgba(148,163,184,0.25)' }}>
      <Text style={{ flexShrink: 1, maxWidth: big ? undefined : '46%', fontFamily: w[400], fontSize: big ? 13.76 : 13.12, lineHeight: 20.3, color: p.ink, opacity: 0.75 }}>{k}</Text>
      {v ? (
        <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[700], fontSize: big ? 13.76 : 13.12, color: p.ink }}>{v}</Text>
      ) : (
        <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: big ? 13.76 : 13.12, color: big ? x('gold', '#fbbf24') : '#d97706' }}>{miss || 'pending from broker'}</Text>
      )}
    </View>
  );
  const extra: any[] = stops && stops.count ? stops.stops || [] : [];
  return (
    <>
      {r9('📍 Pickup address', pk.origin_full)}
      {big
        ? null
        : extra.map((sp, i) =>
            r9(
              (sp.kind === 'pickup' ? '📦 Extra PICKUP ' : '📤 Extra DELIVERY ') + (i + 1),
              (stops.full ? sp.address || '' : (sp.city || '') + ', ' + (sp.state || '')) +
                (sp.purpose ? ' — ' + sp.purpose : '') +
                (sp.date ? ' · ' + sp.date : '') +
                (sp.sched === 'Appointment' ? (sp.time ? ' @ ' + sp.time : ' (appointment)') : sp.window ? ' · FCFS ' + sp.window : '') +
                (sp.doc_number ? ' · #' + sp.doc_number : ''),
            ),
          )}
      {r9('📍 Delivery address', pk.destination_full)}
      {r9('📦 Pickup / PU number', pk.pickup_number)}
      {r9('🏁 Delivery number', pk.delivery_number)}
      {r9('📅 Appointment', pk.appointment)}
      {r9('🧾 Rate confirmation', pk.rate_con_executed ? (big ? 'Executed ✓ (open Rate con in Documents & tools to view/acknowledge)' : 'Executed ✓' + (pk.rate_con_ref ? ' · ' + String(pk.rate_con_ref).slice(0, 40) : '')) : null, 'being executed')}
      {pk.reference ? r9('Reference', pk.reference) : null}
    </>
  );
}
function BrokerPacket({ pk, big }: { pk: any; big?: boolean }) {
  const { p, x } = useCp();
  if (!(pk.broker_name && pk.broker_packet && pk.broker_packet.length)) return null;
  return (
    <>
      <Text style={{ fontFamily: w[800], fontSize: big ? 16 : 13.12, color: p.ink, marginBottom: big ? 6 : 4 }}>{'🏢 Broker packet — ' + (pk.broker_name || 'broker') + ' (LoadBoot-verified)'}</Text>
      {pk.broker_packet.map((bp: any, i: number) => (
        <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: big ? 3 : 2.5 }}>
          <Text style={{ fontFamily: w[400], fontSize: big ? 13.12 : 12.48, color: p.ink, opacity: 0.75 }}>{bp.label}</Text>
          <Text style={{ fontFamily: w[700], fontSize: big ? 13.12 : 12.48, color: bp.status === 'verified' ? x('ok', '#4ade80') : x('gold', '#fbbf24') }}>{bp.status === 'verified' ? '✓ verified' : bp.status}</Text>
        </View>
      ))}
    </>
  );
}

const KLBL: Record<string, string> = { detention: 'Detention', layover: 'Layover', tonu: 'TONU', lumper: 'Lumper', driver_assist: 'Driver assist', stop_off: 'Extra stop', other: 'Other' };
const PROOF_KINDS: [string, string][] = [
  ['bol_signed', '📝 Facility-SIGNED BOL (in/out times)'], ['pod_signed', '📝 Facility-SIGNED POD'], ['lumper_receipt', '🧾 Lumper receipt'], ['gate_ticket', '🎫 Gate ticket'], ['stop_photo', '📷 Dock / stop photo'],
];
const HINTS: Record<string, string> = {
  detention: 'Auto-computed from your GPS dwell: minutes past free time × the agreed $/hr.', layover: 'Agreed per-day layover rate × days held.', tonu: 'Flat TONU rate from the rate card agreed at posting.',
  lumper: 'Enter the receipt total and ATTACH the lumper receipt above — reimbursed in full.', driver_assist: 'Flat driver-assist rate from the agreed rate card.', stop_off: 'Flat extra-stop rate from the agreed rate card.',
  other: 'Enter the amount and attach proof above — dispatch verifies.',
};

/** "Pay claims" (:5932) — the claims on this trip, stop proof, and the form for a new claim */
export function ClaimsPanel({ t }: { t: Trip }) {
  const { p, x } = useCp();
  const [d, setD] = useState<{ list: any[]; tr: Record<string, any> } | null>(null);
  const [pack, setPack] = useState<{ pk: any; stops: any } | null>(null);
  const [esc, setEsc] = useState<Record<string, 'busy' | 'done'>>({});
  const [got, setGot] = useState<Record<string, 'busy' | 'done'>>({});
  const [pkind, setPkind] = useState('bol_signed');
  const [pfile, setPfile] = useState<Picked | null>(null);
  const [pmsg, setPmsg] = useState('');
  const [pbusy, setPbusy] = useState(false);
  const [kind, setKind] = useState('detention');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [filing, setFiling] = useState(false);

  const load = useCallback(async () => {
    const list = (await rpc<any[]>('cc_trip_accessorials', { p_trip: t.id }).catch(() => [])) || [];
    const trs = await rpc<any[]>('pay_my_transfers', {}).catch(() => []);
    const tr: Record<string, any> = {};
    (Array.isArray(trs) ? trs : []).forEach((v) => {
      if (v.kind === 'claim') tr[v.ref_id] = v;
    });
    setD({ list, tr });
  }, [t.id]);
  useEffect(() => {
    let on = true;
    queueMicrotask(load);
    (async () => {
      const pk = await rpc<any>('cc_pocket_trip_docs', { p_trip: t.id }).catch(() => null);
      if (!pk) return;
      const stops = t.load_id ? await rpc<any>('cc_load_stops', { p_load: t.load_id }).catch(() => null) : null;
      if (on) setPack({ pk, stops });
    })();
    return () => {
      on = false;
    };
  }, [load, t.id, t.load_id]);

  if (!d) return <Muted>Loading claims…</Muted>;
  const need$ = kind === 'lumper' || kind === 'other';

  const attach = async () => {
    if (!pfile) return setPmsg('Choose a photo/PDF first.');
    setPbusy(true);
    try {
      const m = await uploadTripDocFile(pfile, t.id, pkind);
      await rpc('cc_pocket_upload_trip_doc', { p_trip: t.id, p_kind: pkind, p_path: m.path, p_file_name: m.fileName ?? 'proof', p_content_type: m.contentType ?? null, p_size: m.size ?? null });
      setPfile(null);
      setPmsg('✓ Attached to this trip — it goes into any claim’s evidence automatically.');
      toast('Stop proof saved. Ask the facility to WRITE the in/out times and SIGN — their own paper is the strongest proof.', 'success', 'Proof attached ✓');
    } catch (e) {
      setPmsg(errMsg(e, 'Upload failed.'));
    }
    setPbusy(false);
  };
  const file = async () => {
    setFiling(true);
    try {
      const r0 = await rpc<any>('cc_carrier_request_accessorial', { p_trip: t.id, p_kind: kind, p_note: note.trim() || null, p_amount: amt ? Number(amt) : null });
      toast((r0 && r0.note) || 'Claim filed with your recorded arrive/depart times and GPS attached as proof. Dispatch will review it.', 'success', 'Claim submitted ✓');
      setNote('');
      setAmt('');
      await load();
    } catch (e) {
      toast(errMsg(e, 'Could not file the claim.'), 'urgent', 'Claim failed');
    }
    setFiling(false);
  };

  return (
    <Box>
      {d.list.length ? (
        <View>
          {d.list.map((a) => {
            const tone = a.status === 'approved' ? ['rgba(34,197,94,0.14)', x('ok', '#4ade80')] : a.status === 'rejected' ? ['rgba(239,68,68,0.14)', x('danger', '#f87171')] : ['rgba(245,158,11,0.14)', x('gold', '#fbbf24')];
            const bs = a.broker_status, ss = a.support_status, tr = d.tr[a.id];
            return (
              <Row key={String(a.id)} style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <RowT>{(KLBL[a.kind] || a.kind) + (a.amount != null ? ' · ' + money(a.amount) : '')}</RowT>
                  <RowS>{(a.note || '') + (a.decision_note ? ' — ' + a.decision_note : '')}</RowS>
                  {a.evidence && a.evidence.calc ? <RowS style={{ color: x('link', '#7cc0ff') }}>{'🧮 ' + a.evidence.calc}</RowS> : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 3 }}>
                    {bs === 'approved' ? <Tag bg="rgba(34,197,94,0.14)" fg={x('ok', '#4ade80')}>✓ Broker approved</Tag> : bs === 'disputed' ? <Tag bg="rgba(239,68,68,0.14)" fg={x('danger', '#f87171')}>✕ Broker rejected</Tag> : bs ? <Tag bg="rgba(148,163,184,0.15)" fg={x('ink3', '#94a3b8')}>Broker reviewing</Tag> : null}
                    {ss === 'open' ? <Tag bg="rgba(8,131,247,0.14)" fg={x('link', '#3b9dff')}>🎧 With support</Tag> : null}
                    {ss === 'decided' ? (
                      <Tag bg={a.support_verdict === 'carrier' ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.14)'} fg={a.support_verdict === 'carrier' ? x('ok', '#4ade80') : x('danger', '#f87171')}>
                        {'⚖ ' + (a.support_verdict === 'carrier' ? 'Ruled FOR you' : 'Ruled against you')}
                      </Tag>
                    ) : null}
                    {tr && tr.status === 'sent' ? <Tag bg="rgba(245,158,11,0.16)" fg={x('gold', '#fbbf24')}>{'💸 Payment on the way · by ' + (tr.expected_by ? new Date(tr.expected_by).toLocaleDateString('en-US') : 'soon')}</Tag> : null}
                    {tr && tr.status === 'received' ? <Tag bg="rgba(34,197,94,0.14)" fg={x('ok', '#4ade80')}>✓ Payment received</Tag> : null}
                  </View>
                  {ss === 'decided' && a.support_note ? <RowS style={{ marginTop: 3 }}>{'Verdict: ' + a.support_note}</RowS> : null}
                  {bs === 'disputed' && ss === 'none' ? (
                    <CpBtn
                      size="sm"
                      ghost
                      style={{ marginTop: 5 }}
                      title={esc[a.id] === 'done' ? '🎧 Escalated ✓' : '🎧 Ask support to decide'}
                      disabled={!!esc[a.id]}
                      onPress={async () => {
                        setEsc((s) => ({ ...s, [a.id]: 'busy' }));
                        try {
                          await rpc('cc_claim_escalate', { p_id: a.id });
                          setEsc((s) => ({ ...s, [a.id]: 'done' }));
                          toast('LoadBoot support will investigate your GPS evidence and decide — the verdict binds both sides.', 'success', 'Escalated');
                        } catch (e) {
                          setEsc((s) => ({ ...s, [a.id]: undefined as never }));
                          toast(errMsg(e, 'Failed.'), 'urgent');
                        }
                      }}
                    />
                  ) : null}
                  {tr && tr.status === 'sent' ? (
                    <CpBtn
                      size="sm"
                      fill={GREEN}
                      style={{ marginTop: 5 }}
                      title={got[a.id] === 'done' ? '✓ Confirmed' : '✓ I received this payment'}
                      disabled={!!got[a.id]}
                      onPress={async () => {
                        setGot((s) => ({ ...s, [a.id]: 'busy' }));
                        try {
                          await rpc('pay_confirm_received', { p_id: tr.id });
                          setGot((s) => ({ ...s, [a.id]: 'done' }));
                          toast('Marked received — the broker sees this claim as settled now.', 'success', 'Payment received');
                        } catch (e) {
                          setGot((s) => ({ ...s, [a.id]: undefined as never }));
                          toast(errMsg(e, 'Failed.'), 'urgent');
                        }
                      }}
                    />
                  ) : null}
                </View>
                <Tag bg={tone[0]} fg={tone[1]} heavy>
                  {a.status === 'requested' ? 'in review' : a.status}
                </Tag>
              </Row>
            );
          })}
        </View>
      ) : (
        <RowS>No pay claims on this trip yet.</RowS>
      )}
      <RowS style={{ marginTop: 6, fontFamily: w[700] }}>File a new claim — your Arrive/Depart stamps and GPS go with it automatically:</RowS>
      {pack ? (
        <View style={{ marginVertical: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(34,197,94,0.25)', backgroundColor: 'rgba(34,197,94,0.08)' }}>
          <Text style={{ fontFamily: w[800], fontSize: 14.08, color: p.ink }}>🔓 Dispatch pack — unlocked because this load is YOURS</Text>
          <PackRows pk={pack.pk} stops={pack.stops} />
          {pack.pk.broker_name && pack.pk.broker_packet && pack.pk.broker_packet.length ? (
            <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: 'rgba(148,163,184,0.3)' }}>
              <BrokerPacket pk={pack.pk} />
              <Text style={{ fontFamily: w[400], fontSize: 11.2, color: p.ink, opacity: 0.7, marginTop: 4 }}>{pack.pk.payments_note || ''}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={{ marginVertical: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: 'rgba(8,131,247,0.07)' }}>
        <Text style={{ fontFamily: w[700], fontSize: 13.6, color: p.ink }}>📎 Stop proof — collect it AT the dock</Text>
        <RowS>Get the facility to write IN/OUT times on the BOL and sign it, keep lumper receipts and gate tickets — photo them here. Paper + your GPS = a claim brokers can’t argue with.</RowS>
        <View style={{ gap: 8, marginTop: 6 }}>
          <Select title="Kind of proof" value={pkind} onChange={setPkind} options={PROOF_KINDS} />
          <FileRow file={pfile} onFile={(f) => { setPfile(f); setPmsg(''); }} onError={setPmsg} />
          <CpBtn size="sm" ghost title={pbusy ? 'Uploading…' : 'Attach proof'} disabled={pbusy} onPress={attach} />
        </View>
        {pmsg ? <RowS>{pmsg}</RowS> : null}
      </View>
      <Select title="Kind of claim" value={kind} onChange={setKind} options={['detention', 'layover', 'tonu', 'lumper', 'driver_assist', 'stop_off', 'other'].map((k) => [k, KLBL[k]])} />
      {need$ ? <Field value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="Receipt total $" style={{ maxWidth: 150 }} /> : null}
      <Field value={note} onChangeText={setNote} placeholder="What happened? (e.g. held 3 hours at dock)" />
      <CpBtn size="sm" title={filing ? 'Filing…' : 'File claim'} disabled={filing} onPress={file} style={{ alignSelf: 'stretch' }} />
      <RowS>{HINTS[kind] || ''}</RowS>
      <RowS>Detention is auto-detected when you leave a stop past free time. TONU is auto-filed if a load is cancelled after your truck was committed.</RowS>
    </Box>
  );
}

/** <input type=file> — "Choose file" (a PDF or picture) or the camera, then the chosen name */
function FileRow({ file, onFile, onError }: { file: Picked | null; onFile: (f: Picked | null) => void; onError: (m: string) => void }) {
  const got = (f: Picked | null) => {
    if (!f) return;
    const bad = fileProblem(f);
    if (bad) return onError(bad);
    onFile(f);
  };
  const run = (fn: () => Promise<Picked | null>) => () => fn().then(got, (e) => onError(errMsg(e, 'Could not open the file.')));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <CpBtn size="sm" ghost title="Choose file" onPress={run(pickFile)} />
        <CpBtn size="sm" ghost title="📷 Take photo" onPress={run(takePhoto)} />
      </View>
      <RowS style={{ marginTop: 0 }}>{file ? file.name + ' · ' + podBytes(file.size) : 'No file chosen'}</RowS>
    </View>
  );
}

/** "Reloads" (:5803) — open loads that pick up near this trip's destination */
export function ReloadsPanel({ t }: { t: Trip }) {
  const [near, setNear] = useState<any[] | null>(null);
  const [asked, setAsked] = useState<Record<string, 'busy' | 'done'>>({});
  useEffect(() => {
    let on = true;
    rpc<any[]>('cc_pocket_available_loads', { p_limit: 60, p_offset: 0 })
      .catch(() => [])
      .then((all) => {
        const dst = String(t.destination || '').toLowerCase();
        const dstST = dst.trim().slice(-2);
        const hit = (all || []).filter((l) => {
          const o = String(l.origin || '').toLowerCase();
          return o && (o.includes(dst.split(',')[0]) || (/[a-z]{2}/.test(dstST) && o.trim().slice(-2) === dstST));
        });
        if (on) setNear(hit.slice(0, 5));
      });
    return () => {
      on = false;
    };
  }, [t.destination]);
  if (!near) return <Muted>{'Finding reloads near ' + t.destination + '…'}</Muted>;
  if (!near.length) return <RowS style={{ paddingVertical: 6 }}>{'No reloads near ' + t.destination + ' right now — post your truck there and get alerted.'}</RowS>;
  return (
    <View style={{ marginTop: 6 }}>
      {near.map((l) => (
        <Row key={String(l.id)}>
          <View style={{ flex: 1 }}>
            <RowT>{(l.origin || '—') + ' → ' + (l.destination || '—')}</RowT>
            <RowS>{money(l.rate) + (l.miles ? ' · ' + l.miles + ' mi' : '') + (l.rate && Number(l.miles) > 0 ? ' · $' + (Number(l.rate) / Number(l.miles)).toFixed(2) + '/mi' : '') + (l.pickup_date ? ' · PU ' + l.pickup_date : '')}</RowS>
          </View>
          {asked[l.id] === 'done' ? (
            <Pill label="requested" tone="amber" />
          ) : (
            <CpBtn
              size="sm"
              title={asked[l.id] === 'busy' ? '…' : 'Request'}
              disabled={!!asked[l.id]}
              onPress={async () => {
                setAsked((s) => ({ ...s, [l.id]: 'busy' }));
                try {
                  await factorAsk({ load: l.id });
                  await rpc('cc_request_book_load', { p_load: l.id, p_note: null });
                  setAsked((s) => ({ ...s, [l.id]: 'done' }));
                } catch (e) {
                  setAsked((s) => ({ ...s, [l.id]: undefined as never }));
                  alertToast(errMsg(e, 'Could not request.'));
                }
              }}
            />
          )}
        </Row>
      ))}
    </View>
  );
}

/** "⭐ Rate" (:5825) — the posting party, then one tap per facility */
export function RatePanel({ t }: { t: Trip }) {
  const { green, x } = useTint();
  const [sel, setSel] = useState(0);
  const [cmt, setCmt] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [fac, setFac] = useState<Record<string, number | 'err'>>({});
  const send = async () => {
    if (!sel) return alertToast('Choose 1–5 stars.');
    setBusy(true);
    try {
      await rpc('cc_rate_counterparty', { p_trip: t.id, p_stars: sel, p_comment: cmt.trim() || null });
      setDone(true);
    } catch (e) {
      setBusy(false);
      alertToast(errMsg(e, 'Could not rate.'));
    }
  };
  if (done)
    return (
      <View style={{ marginTop: 6 }}>
        <RowS style={{ color: green }}>✓ Rating submitted — thank you</RowS>
        {([['pickup', '📦 Rate pickup facility'], ['delivery', '📤 Rate delivery facility']] as const).map(([k, label]) => (
          <View key={k} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 }}>
            {typeof fac[k] === 'number' ? (
              <RowS style={{ color: green, marginTop: 0 }}>{'✓ ' + label.replace('Rate ', '') + ' rated ' + fac[k] + '★'}</RowS>
            ) : (
              <>
                <RowS style={{ marginTop: 0 }}>{label + ':'}</RowS>
                {[1, 2, 3, 4, 5].map((n) => (
                  <CpBtn
                    key={n}
                    size="sm"
                    ghost
                    title={fac[k] === 'err' ? '!' : n + '★'}
                    style={{ minHeight: 30, paddingVertical: 2, paddingHorizontal: 8 }}
                    onPress={async () => {
                      try {
                        await rpc('facility_review_submit', { p_trip: t.id, p_kind: k, p_stars: n, p_comment: null });
                        setFac((s) => ({ ...s, [k]: n }));
                      } catch {
                        setFac((s) => ({ ...s, [k]: 'err' }));
                      }
                    }}
                  />
                ))}
              </>
            )}
          </View>
        ))}
      </View>
    );
  return (
    <Box>
      <RowS>Rate the posting party for this trip:</RowS>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Text key={n} accessibilityRole="button" accessibilityLabel={n + ' stars'} onPress={() => setSel(n)} style={{ fontSize: 26, lineHeight: 32, color: n <= sel ? '#F97316' : x('ink3', '#94a3b8') }}>
            {n <= sel ? '★' : '☆'}
          </Text>
        ))}
      </View>
      <Field value={cmt} onChangeText={setCmt} placeholder="Comment (optional)" />
      <CpBtn size="sm" title={busy ? 'Sending…' : 'Submit rating'} disabled={busy} onPress={send} style={{ alignSelf: 'stretch' }} />
    </Box>
  );
}

/** "Proof of delivery" (showCarrierPod :6440) */
export function PodPanel({ t }: { t: Trip }) {
  const { p, dark } = useCp();
  const { green, red } = useTint();
  const [pods, setPods] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const [file, setFile] = useState<Picked | null>(null);
  const [ferr, setFerr] = useState('');
  const [prog, setProg] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);

  const load = useCallback(() => {
    setPods(null);
    setErr('');
    setSent(false);
    rpc<any[]>('cc_pocket_trip_pods', { p_trip: t.id }).then((v) => setPods(v || []), (e) => setErr(errMsg(e, 'Could not load proof of delivery.')));
  }, [t.id]);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);

  const pick = (f: Picked | null) => {
    setFerr('');
    setProg('');
    setFile(null);
    if (!f) return;
    const bad = fileProblem(f);
    if (bad) return setFerr(bad);
    setFile(f);
  };
  const choose = () => pickFile().then(pick, (e) => setFerr(errMsg(e, 'Could not open the file.')));
  // "Scan paper POD with camera": photo after photo until the camera is closed, then one PDF
  const scan = async () => {
    setFerr('');
    const shots: Picked[] = [];
    try {
      for (;;) {
        const ph = await takePhoto();
        if (!ph) break;
        shots.push(ph);
      }
      if (!shots.length) return;
      setProg('Building PDF from ' + shots.length + ' photo' + (shots.length > 1 ? 's' : '') + '…');
      const pdf = await photosToPdf(shots);
      setProg('');
      pick(pdf);
    } catch (e) {
      setProg('');
      setFerr(shots.length ? 'Could not build the PDF — try again or pick a file instead.' : errMsg(e, 'Could not open the camera.'));
    }
  };
  const upload = async () => {
    if (!file) return;
    setFerr('');
    setBusy(true);
    setProg('Uploading…');
    try {
      const m = await uploadPodFile(file, t.id);
      await rpc('cc_pocket_upload_pod', { p_trip: t.id, p_path: m.path, p_file_name: m.fileName ?? 'POD', p_content_type: m.contentType ?? null, p_size: m.size ?? null });
      setFile(null);
      setProg('');
      setSent(true);
    } catch (e) {
      const msg = errMsg(e, 'Upload failed.');
      setFerr(/fetch|network|timeout/i.test(msg) ? 'Network problem — check your connection and retry.' : msg);
      setProg('');
      setRetry(true);
    }
    setBusy(false);
  };

  if (err) return <Box><RowS style={{ color: red }}>{err}</RowS></Box>;
  if (!pods) return <Box><Muted>Loading proof of delivery…</Muted></Box>;
  if (sent)
    return (
      <Box>
        <RowT style={{ color: green }}>✓ POD uploaded</RowT>
        <RowS>Dispatch will review it. The status will appear here.</RowS>
        <CpBtn size="sm" ghost title="Done" onPress={load} style={{ marginTop: 8 }} />
      </Box>
    );
  const hasPending = pods.some((x) => (x.status || 'pending') === 'pending');
  const hasApproved = pods.some((x) => x.status === 'approved');
  const resubmit = pods[0] && pods[0].status === 'rejected';
  return (
    <Box style={{ gap: 0 }}>
      <RowT style={{ marginBottom: 6 }}>Proof of delivery</RowT>
      {pods.length ? (
        pods.map((x, i) => (
          <Row key={i}>
            <View style={{ flex: 1 }}>
              <RowT>{(x.file_name || 'POD') + (i === 0 && pods.length > 1 ? ' · latest' : '')}</RowT>
              <RowS>{'Uploaded ' + new Date(x.created_at).toLocaleDateString('en-US')}</RowS>
              {x.status === 'rejected' && x.review_note ? <RowS style={{ color: red }}>{'✕ Rejected: ' + x.review_note}</RowS> : null}
              {x.status === 'approved' ? <RowS style={{ color: green }}>✓ Approved by dispatch</RowS> : null}
            </View>
            <StatusPill status={x.status || 'pending'} />
          </Row>
        ))
      ) : (
        <Muted>No POD uploaded yet for this trip.</Muted>
      )}
      {hasApproved ? (
        <RowS style={{ color: green, paddingTop: 6 }}>An approved POD is on file — nothing more to do.</RowS>
      ) : (
        <View style={{ marginTop: 6 }}>
          {hasPending ? <RowS style={{ color: '#b45309' }}>A POD is already awaiting review — uploading again adds a new version.</RowS> : null}
          <TourTarget id="trip-pod">
            <Pressable accessibilityRole="button" onPress={choose} style={{ alignItems: 'center', padding: 18, borderRadius: 11, borderWidth: 2, borderStyle: 'dashed', borderColor: dark ? 'rgba(255,255,255,0.18)' : '#cbd5e1', backgroundColor: dark ? '#111c31' : '#FFFFFF' }}>
              <Text style={{ fontFamily: w[700], fontSize: 16, color: dark ? '#b9c6db' : '#334155', marginBottom: 4 }}>⬆ Tap to choose a file</Text>
              <RowS style={{ textAlign: 'center' }}>Accepted: PDF, JPG, PNG, WEBP · Max 10 MB</RowS>
            </Pressable>
          </TourTarget>
          <CpBtn size="sm" ghost title="📷 Scan paper POD with camera" onPress={scan} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          {file ? (
            <View style={{ marginVertical: 10, gap: 6 }}>
              {file.type.startsWith('image/') ? (
                <Image source={{ uri: file.uri }} contentFit="contain" accessibilityLabel="POD preview" style={{ width: '100%', height: 240, borderRadius: 8, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.12)' : '#e2e8f0' }} />
              ) : (
                <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, padding: 14, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: dark ? 'rgba(255,255,255,0.18)' : '#cbd5e1', backgroundColor: dark ? '#111c31' : '#FFFFFF' }}>
                  <Icon name="docs" size={15} color={dark ? '#b9c6db' : '#475569'} />
                  <Text style={{ fontFamily: w[400], fontSize: 14.4, color: dark ? '#b9c6db' : '#475569' }}>PDF ready to upload</Text>
                </View>
              )}
              <RowS style={{ marginTop: 0 }}>{file.name + ' · ' + podBytes(file.size)}</RowS>
              <CpBtn size="sm" ghost title="Remove" onPress={() => setFile(null)} />
            </View>
          ) : null}
          {ferr ? <RowS style={{ color: red }}>{ferr}</RowS> : null}
          {prog ? <RowS style={{ color: p.ink2 }}>{prog}</RowS> : null}
          <Grid style={{ marginTop: 6 }}>
            <Act kind="blue" label={retry ? 'Retry upload' : resubmit ? 'Re-upload POD' : 'Upload POD'} disabled={!file || busy} onPress={upload} />
          </Grid>
        </View>
      )}
    </Box>
  );
}

// ---------------------------------------------------------------- sheets

/** "▶ Start your trip" / "🗺 Continue your trip" (:5862) — which map to drive with */
export function StartSheet({ t, onClose, onInApp }: { t: Trip; onClose: () => void; onInApp: () => void }) {
  const { x, dark } = useCp();
  const toPickup = t.status === 'planned';
  const dest = toPickup ? (t.pickup_lat != null && t.pickup_lng != null ? t.pickup_lat + ',' + t.pickup_lng : t.origin || '') : t.delivery_lat != null && t.delivery_lng != null ? t.delivery_lat + ',' + t.delivery_lng : t.destination || '';
  const destTxt = toPickup ? t.origin || 'pickup' : t.destination || 'delivery';
  const open = (url: string) => Linking.openURL(url).catch(() => alertToast('Could not open the map app.'));
  const big = (bg: string, fg: string, label: string, sub: string, on: () => void) => (
    <Pressable accessibilityRole="button" onPress={on} style={{ borderRadius: 14, padding: 15, marginBottom: 9, backgroundColor: bg }}>
      <Text style={{ fontFamily: w[800], fontSize: 16, color: fg }}>{label}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 12.8, color: fg, opacity: 0.8, marginTop: 2 }}>{sub}</Text>
    </Pressable>
  );
  return (
    <Sheet title={toPickup ? '▶ Start your trip' : '🗺 Continue your trip'} onClose={onClose}>
      <View>
        <RowS style={{ marginBottom: 10 }}>{'Heading to: ' + destTxt + '. Your check-ins (arrive/depart) always happen in the LoadBoot map — they are your proof for on-time and detention pay.'}</RowS>
        {big('#FC5305', '#fff', '🗺 LoadBoot live map', 'In-app navigation with GPS check-in buttons, route and ETA', () => { onClose(); onInApp(); })}
        {big('rgba(8,131,247,0.15)', x('link', '#60A5FA'), '🧭 Google Maps', 'Opens your phone’s Google Maps — destination is pre-filled, just drive', () => open('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(dest)))}
        {big(dark ? 'rgba(255,255,255,0.07)' : 'rgba(16,34,59,0.06)', dark ? '#dbe6f5' : '#10223B', '📱 Other map apps', 'Apple Maps / Waze / HERE — device chooser', () => {
          const coords = dest.includes(',') && !/[a-z]/i.test(dest);
          const q = coords ? dest : encodeURIComponent(dest);
          open(Platform.OS === 'ios' ? 'https://maps.apple.com/?daddr=' + q + '&dirflg=d' : 'geo:' + (coords ? dest + '?q=' + dest : '0,0?q=' + q));
        })}
      </View>
    </Sheet>
  );
}

/** "✕ Cancel load" (:5885) — what it costs first, then a written reason */
export function CancelSheet({ t, onClose, onDone }: { t: Trip; onClose: () => void; onDone: () => void }) {
  const { x } = useCp();
  const [prev, setPrev] = useState<any>(null);
  const [reason, setReason] = useState('');
  const [emsg, setEmsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    rpc<any>('cc_cancel_preview', { p_trip: t.id })
      .catch(() => null)
      .then((v) => on && setPrev(v || { tier: 'standard', penalty: false, hours_to_pickup: null, message: 'The load goes back on the board.' }));
    return () => {
      on = false;
    };
  }, [t.id]);
  if (!prev) return null; // the web opens the popup only once the preview is back
  const tone = !prev.penalty
    ? { c: x('ok', '#4ade80'), bd: x('ok', '#22c55e'), bg: 'rgba(34,197,94,0.1)' }
    : prev.tier === 'very_late'
      ? { c: x('danger', '#fca5a5'), bd: x('danger', '#ef4444'), bg: 'rgba(239,68,68,0.12)' }
      : { c: x('gold', '#fcd34d'), bd: x('gold', '#f59e0b'), bg: 'rgba(245,158,11,0.12)' };
  const go = async () => {
    if (!reason.trim()) return setEmsg('A written reason is required.');
    setBusy(true);
    try {
      const r = await rpc<any>('cc_pocket_cancel_trip', { p_trip: t.id, p_reason: reason.trim() });
      toast((r && r.note) || 'Cancelled.', r && r.penalty ? 'urgent' : 'warning', 'Load cancelled');
      onDone();
    } catch (e) {
      setBusy(false);
      setEmsg(errMsg(e, 'Could not cancel.'));
    }
  };
  return (
    <Sheet title="Cancel this load?" onClose={onClose}>
      <View>
        <View style={{ borderLeftWidth: 4, borderLeftColor: tone.bd, backgroundColor: tone.bg, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 13 }}>
          <Text style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22.32, color: tone.c }}>{(prev.hours_to_pickup != null ? '⏱ ~' + prev.hours_to_pickup + 'h to pickup — ' : '') + prev.message}</Text>
        </View>
        <RowS style={{ marginTop: 10 }}>Verified breakdown / emergency? Use “⚠ Report issue → Emergency” instead — it reschedules with NO penalty.</RowS>
        <Field value={reason} onChangeText={setReason} placeholder="Reason (required — broker & dispatch see this)" style={{ marginTop: 8 }} />
        {emsg ? <RowS style={{ color: x('danger', '#f87171') }}>{emsg}</RowS> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <CpBtn size="sm" ghost title="Keep it" onPress={onClose} />
          <CpBtn title={busy ? 'Cancelling…' : 'Cancel this load'} fill={[tone.bd]} shadow="none" disabled={busy} onPress={go} style={{ flex: 1 }} />
        </View>
      </View>
    </Sheet>
  );
}

const CATS: [string, string][] = [['breakdown', 'Truck breakdown'], ['accident', 'Accident'], ['weather', 'Severe weather'], ['medical', 'Medical emergency'], ['road_closure', 'Road closure'], ['hours_of_service', 'Out of hours (HOS)'], ['mechanical', 'Mechanical failure'], ['theft', 'Theft'], ['other', 'Other (explain)']];

/** <input type="datetime-local"> — the day, then the time, from the phone's own pickers */
function DateTimeField({ value, onChange }: { value: Date | null; onChange: (d: Date | null) => void }) {
  const { p } = useCp();
  const [ios, setIos] = useState(false);
  const open = () => {
    if (Platform.OS !== 'android') return setIos(!ios);
    const base = value ?? new Date();
    DateTimePickerAndroid.open({
      value: base,
      mode: 'date',
      minimumDate: new Date(),
      onValueChange: (_e, day) => {
        DateTimePickerAndroid.open({ value: day, mode: 'time', onValueChange: (_e2, at) => onChange(at) });
      },
    });
  };
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="Requested new delivery time" onPress={open} style={{ height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: p.fieldLine, borderRadius: 11, paddingHorizontal: 12, backgroundColor: p.field }}>
        <Text style={{ fontFamily: w[400], fontSize: 14.72, color: value ? p.fieldInk : p.placeholder }}>{value ? value.toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'mm/dd/yyyy, --:-- --'}</Text>
        {value ? <Text accessibilityRole="button" accessibilityLabel="Clear" onPress={() => onChange(null)} style={{ fontSize: 16, color: p.fieldInk, paddingHorizontal: 6 }}>×</Text> : <Text style={{ fontSize: 14, color: p.fieldInk }}>📅</Text>}
      </Pressable>
      {ios ? <DateTimePicker value={value ?? new Date()} mode="datetime" display="inline" minimumDate={new Date()} onValueChange={(_e, d) => onChange(d)} /> : null}
    </View>
  );
}
const localStamp = (d: Date) => {
  const z = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes());
};

/** "🚨 Report an emergency" (openEmergency :6307) */
export function EmergencySheet({ t, onClose }: { t: Trip; onClose: () => void }) {
  const { red } = useTint();
  const [cat, setCat] = useState('breakdown');
  const [reason, setReason] = useState('');
  const [proof, setProof] = useState('');
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [when, setWhen] = useState<Date | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const snap = () =>
    takePhoto().then(
      (f) => {
        if (!f) return;
        const bad = fileProblem(f);
        if (bad) setMsg(bad);
        else {
          setMsg('');
          setPhoto(f);
        }
      },
      (e) => setMsg(errMsg(e, 'Could not open the camera.')),
    );
  const send = async () => {
    setMsg('');
    if (reason.trim().length < 10) return setMsg('Please give a detailed reason (min 10 characters).');
    if (!photo && !proof.trim()) return setMsg('Attach a photo of the situation, or paste a proof link.');
    setBusy(true);
    try {
      let ref = proof.trim();
      if (photo) ref = (await uploadPodFile(photo, t.id)).path;
      await rpc('cc_trip_emergency_request', { p: { trip: t.id, category: cat, reason: reason.trim(), proof_ref: ref, reschedule_to: when ? localStamp(when) : null } });
      onClose();
      toast('Emergency submitted to dispatch. You will be notified once it is reviewed.', 'success', 'Emergency submitted');
    } catch (e) {
      setBusy(false);
      setMsg(errMsg(e, 'Could not submit.'));
    }
  };
  return (
    <Sheet title="🚨 Report an emergency" onClose={onClose}>
      <View style={{ gap: 0 }}>
        <RowS>Only for genuine, evidenced emergencies. Every request needs a category, a detailed reason and proof, and is reviewed by dispatch.</RowS>
        <RowT style={{ marginTop: 8 }}>Category</RowT>
        <Select title="Category" value={cat} onChange={setCat} options={CATS} />
        <RowT style={{ marginTop: 8 }}>What happened</RowT>
        <Field value={reason} onChangeText={setReason} multiline placeholder="Exactly what happened, where, and what you need (min 10 characters)." style={{ height: 84, paddingVertical: 10, textAlignVertical: 'top' }} />
        <RowT style={{ marginTop: 8 }}>📷 Photo proof (opens camera on phone)</RowT>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <CpBtn size="sm" ghost title={photo ? '📷 Retake photo' : '📷 Take photo'} onPress={snap} />
          <RowS style={{ marginTop: 0, flexShrink: 1 }}>{photo ? photo.name + ' · ' + podBytes(photo.size) : 'No photo taken'}</RowS>
        </View>
        <RowT style={{ marginTop: 8 }}>Proof link (if no photo)</RowT>
        <Field value={proof} onChangeText={setProof} autoCapitalize="none" placeholder="Or paste a proof link — tow receipt or police report, if no photo" />
        <RowT style={{ marginTop: 8 }}>Requested new delivery time (optional)</RowT>
        <DateTimeField value={when} onChange={setWhen} />
        {msg ? <Text style={{ fontFamily: w[400], fontSize: 13.6, color: red, marginTop: 10 }}>{msg}</Text> : null}
        <CpBtn title={busy ? 'Submitting…' : 'Submit emergency'} disabled={busy} onPress={send} style={{ marginTop: 10 }} />
      </View>
    </Sheet>
  );
}

/** "Assign driver / truck" (assignTrip :6341) */
export function AssignSheet({ t, onClose, onDone, onFleet }: { t: Trip; onClose: () => void; onDone: () => void; onFleet: () => void }) {
  const { p, x } = useCp();
  const [d, setD] = useState<{ drivers: any[]; trucks: any[]; map: Record<string, string> } | null>(null);
  const [driver, setDriver] = useState('');
  const [truck, setTruck] = useState('');
  const [me, setMe] = useState(!!t.driven_by_owner);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    Promise.all([rpc<any[]>('cc_pocket_drivers').catch(() => []), rpc<any[]>('cc_pocket_trucks').catch(() => []), rpc<Record<string, string>>('cc_pocket_truck_drivers').catch(() => ({}))]).then(
      ([drivers, trucks, map]) => on && setD({ drivers: drivers || [], trucks: trucks || [], map: map || {} }),
    );
    return () => {
      on = false;
    };
  }, []);
  if (!d) return null;
  if (!d.drivers.length && !d.trucks.length)
    return (
      <Sheet title="Assign driver / truck" onClose={onClose}>
        <View>
          <RowS>Add a driver or truck in the Fleet tab first, then come back to assign one to this trip.</RowS>
          <CpBtn size="sm" title="Go to Fleet" onPress={() => { onClose(); onFleet(); }} style={{ marginTop: 10 }} />
        </View>
      </Sheet>
    );
  // bl_fleet_0710: a driver whose license or DOT medical card has expired is listed but cannot be chosen (the server refuses too)
  const today = new Date().toISOString().slice(0, 10);
  const dBad = (o: any) => (o.license_exp && String(o.license_exp).slice(0, 10) < today ? 'license expired' : o.medical_exp && String(o.medical_exp).slice(0, 10) < today ? 'medical card expired' : '');
  const pickTruck = (v: string) => {
    setTruck(v);
    const dv = d.map[v]; // the truck's own driver is the default (bl_fleet_0592)
    if (dv && !driver && d.drivers.some((o) => String(o.id) === String(dv) && !dBad(o))) setDriver(String(dv));
  };
  const save = async () => {
    setBusy(true);
    try {
      await rpc('cc_pocket_assign_trip', { p_trip: t.id, p_driver: driver || null, p_truck: truck || null });
      await rpc('cc_trip_set_driving', { p_trip: t.id, p_owner_driving: me }).catch(() => {});
      forgetNotDriving(t.id);
      onDone();
    } catch (e) {
      setBusy(false);
      toast(errMsg(e, 'Could not assign.'), 'urgent', 'Not assigned'); // same words as the web (bl_fleet_0710)
    }
  };
  const who = (on: boolean, title: string, sub: string, press: () => void) => (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={press} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: on ? '#0883F7' : x('line', 'rgba(255,255,255,0.12)'), backgroundColor: on ? 'rgba(8,131,247,0.1)' : 'transparent' }}>
      <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: on ? 5 : 1.5, borderColor: on ? '#0883F7' : p.ink3, marginTop: 3 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 14.08, color: p.ink }}>{title}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17.6, color: x('ink3', '#93a4bd'), marginTop: 2 }}>{sub}</Text>
      </View>
    </Pressable>
  );
  return (
    <Sheet title="Assign driver / truck" onClose={onClose}>
      <View style={{ gap: 0 }}>
        <RowS>Who is driving?</RowS>
        <View style={{ gap: 8, marginTop: 4, marginBottom: 10 }}>
          {who(!me, 'A driver from my fleet', 'Their phone reports the truck; the owner portal does not track this load', () => setMe(false))}
          {who(me, 'Me — I’m driving this load myself', 'Your phone reports the truck (owner-operator)', () => setMe(true))}
        </View>
        <RowS>Driver</RowS>
        <Select title="Driver" value={driver} onChange={setDriver} options={[['', 'No change / unassigned'], ...d.drivers.map((o): [string, string, boolean] => (dBad(o) ? [String(o.id), o.name + ' — ' + dBad(o), true] : [String(o.id), o.name, false]))]} />
        <RowS style={{ marginTop: 8 }}>Truck</RowS>
        <Select title="Truck" value={truck} onChange={pickTruck} options={[['', 'No change / unassigned'], ...d.trucks.map((o): [string, string] => [String(o.id), 'Unit ' + o.unit_no + (o.equipment ? ' · ' + o.equipment : '')])]} />
        <CpBtn size="sm" title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} style={{ marginTop: 12, alignSelf: 'stretch' }} />
      </View>
    </Sheet>
  );
}

/** a sheet whose body is one server read: "Loading…", then the body, or the server's own error */
function Loaded<T>({ title, read, onClose, children }: { title: string; read: () => Promise<T>; onClose: () => void; children: (d: T) => ReactNode }) {
  const { red } = useTint();
  const [st, setSt] = useState<{ d?: T; err?: string }>({});
  useEffect(() => {
    let on = true;
    read().then((d) => on && setSt({ d }), (e) => on && setSt({ err: errMsg(e, 'Could not load.') }));
    return () => {
      on = false;
    };
    // one read when the sheet opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Sheet title={title} onClose={onClose}>
      <View>{st.err ? <Text style={{ fontFamily: w[400], fontSize: 13.6, color: red }}>{st.err}</Text> : st.d === undefined ? <Muted>Loading…</Muted> : children(st.d)}</View>
    </Sheet>
  );
}

const PdfBtn = ({ onPress }: { onPress: () => void }) => <CpBtn size="sm" title="⬇ Download PDF" fill={BLUE} onPress={onPress} style={{ marginBottom: 10 }} />;

/** jsonCard() :6056 — any object as rows */
function JsonCard({ obj }: { obj: any }) {
  return (
    <View>
      {Object.entries(obj || {}).map(([k, v]) => (
        <Row key={k}>
          <RowT style={{ textTransform: 'capitalize', minWidth: 140 }}>{k.replace(/_/g, ' ')}</RowT>
          <RowS style={{ flex: 1, textAlign: 'right', marginTop: 0 }}>{jr(v)}</RowS>
        </Row>
      ))}
    </View>
  );
}

/** "Dispatch sheet" (:6061) */
export function DispatchSheetSheet({ t, onClose }: { t: Trip; onClose: () => void }) {
  const { p, dark } = useCp();
  const dsRow = (label: string, val: unknown) => (
    <Row key={label}>
      <RowT style={{ minWidth: 132 }}>{label}</RowT>
      <RowS style={{ flex: 1, textAlign: 'right', marginTop: 0 }}>{val === null || val === undefined || val === '' ? '—' : String(val)}</RowS>
    </Row>
  );
  const sec = (title: string, rows: ReactNode) => (
    <View key={title} style={{ marginTop: 14 }}>
      <Text style={{ fontFamily: w[700], fontSize: 11.2, letterSpacing: 1, textTransform: 'uppercase', color: '#64748b', marginBottom: 4 }}>{title}</Text>
      {rows}
    </View>
  );
  return (
    <Loaded title="Dispatch sheet" read={() => rpc<any>('cc_dispatch_sheet', { p_trip: t.id })} onClose={onClose}>
      {(d0) => {
        const d = d0 || {};
        const pk = d.pickup || {}, dl = d.delivery || {}, dr = d.driver || {}, det = d.detention || {};
        return (
          <>
            <PdfBtn onPress={() => printDispatchSheet(d0)} />
            <View style={{ borderRadius: 14, paddingVertical: 16, paddingHorizontal: 18, overflow: 'hidden' }}>
              <Grad colors={dark ? ['#0b1220', '#12304f'] : p.hero} angle={dark ? 135 : 160} />
              <Text style={{ fontFamily: w[400], fontSize: 11.2, letterSpacing: 1.23, textTransform: 'uppercase', color: p.ink, opacity: 0.7 }}>{(d.issued_by || 'LoadBoot Dispatch') + ' · dispatch sheet'}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginTop: 5 }}>
                <Text style={{ fontFamily: w[800], fontSize: 27.2, color: p.ink }}>{money(d.agreed_rate || 0)}</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontFamily: w[400], fontSize: 13.6, color: p.ink, opacity: 0.9 }}>{d.loaded_miles ? String(d.loaded_miles) + ' mi loaded' : '— mi'}</Text>
                  {d.loaded_rpm ? <Text style={{ fontFamily: w[400], fontSize: 13.6, color: p.ink, opacity: 0.9 }}>{'$' + d.loaded_rpm + '/mi'}</Text> : null}
                </View>
              </View>
              <Text style={{ fontFamily: w[400], fontSize: 12, color: p.ink, opacity: 0.7, marginTop: 4 }}>{'Deadhead: ' + (d.deadhead_note || '—') + '  ·  Load ' + (d.load_number ? String(d.load_number).slice(0, 8) : '—')}</Text>
            </View>
            {sec('Pickup', [dsRow('Address', pk.address), dsRow('Date', pk.date), dsRow('Window', pk.window), dsRow('Appointment', pk.appointment_required ? 'Required' : 'FCFS / window'), dsRow('Reference', pk.reference)])}
            {sec('Delivery', [dsRow('Address', dl.address), dsRow('Date', dl.date), dsRow('Window', dl.window)])}
            {sec('Freight', [dsRow('Commodity', d.commodity), dsRow('Weight', d.weight), dsRow('Equipment', d.equipment)])}
            {sec('Truck & driver', [dsRow('Driver', dr.name), dsRow('Phone', dr.phone), dsRow('Truck #', d.truck_no), dsRow('Trailer #', d.trailer_no)])}
            {sec('Accessorial rates', [dsRow('Detention', (det.rate_per_hr ? '$' + det.rate_per_hr + '/hr' : '—') + (det.free_hours ? ' after ' + det.free_hours + 'h free' : '')), dsRow('How', det.how), dsRow('Layover', d.layover ? '$' + d.layover + '/day' : '—'), dsRow('TONU', d.tonu ? '$' + d.tonu : '—'), dsRow('Lumper', d.lumper_process)])}
            {sec('Documents to collect', (d.documents_to_collect || []).map((v: string, i: number) => <RowS key={i} style={{ paddingVertical: 2, marginTop: 0 }}>{'• ' + v}</RowS>))}
            {sec('Tracking & POD', [<RowS key="a" style={{ marginTop: 0 }}>{d.tracking_instructions || ''}</RowS>, <RowS key="b" style={{ marginTop: 4 }}>{d.pod_instructions || ''}</RowS>])}
            {d.special_instructions ? sec('Special instructions', <RowS style={{ marginTop: 0 }}>{d.special_instructions}</RowS>) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {d.rate_confirmation_attached ? <Pill label="RC attached" tone="green" /> : <Pill label="No RC" tone="gray" />}
              {d.rc_acknowledged ? <Pill label="RC acknowledged" tone="green" /> : null}
            </View>
          </>
        );
      }}
    </Loaded>
  );
}

/** "Rate con" (:6087) */
export function RcSheet({ t, onClose }: { t: Trip; onClose: () => void }) {
  const [ack, setAck] = useState<'' | 'busy' | 'done'>('');
  return (
    <Loaded title="Rate confirmation (immutable)" read={() => rpc<any>('cc_my_rate_confirmation', { p_trip: t.id })} onClose={onClose}>
      {(d0) => (
        <>
          <PdfBtn onPress={() => openPrintable('Rate Confirmation', 'RATE CONFIRMATION', [{ rows: Object.entries(d0.rc || {}).map(([k, v]): [string, unknown] => [k.replace(/_/g, ' '), jr(v)]) }, { note: d0.note || '' }])} />
          <JsonCard obj={d0.rc} />
          <View style={{ marginTop: 10 }}>
            {d0.acknowledged || ack === 'done' ? (
              <Pill label="Acknowledged ✓" tone="green" />
            ) : (
              <CpBtn
                size="sm"
                title="Acknowledge RC"
                disabled={ack === 'busy'}
                onPress={async () => {
                  setAck('busy');
                  try {
                    await rpc('cc_acknowledge_rate_confirmation', { p_trip: t.id });
                    setAck('done');
                  } catch (e) {
                    setAck('');
                    alertToast(errMsg(e, 'Failed'));
                  }
                }}
              />
            )}
          </View>
          <RowS style={{ marginTop: 6 }}>{d0.note || ''}</RowS>
        </>
      )}
    </Loaded>
  );
}

/** "Delivery docs" (:6098) */
export function DeliveryDocsSheet({ t, onClose }: { t: Trip; onClose: () => void }) {
  const { p } = useCp();
  const pairs = (o: any) => Object.entries(o || {}).map(([k, v]): [string, unknown] => [k.replace(/_/g, ' '), jr(v)]);
  return (
    <Loaded title="Delivery document pack" read={() => rpc<any>('cc_delivery_doc_pack', { p_trip: t.id })} onClose={onClose}>
      {(d0) => (
        <>
          <PdfBtn onPress={() => openPrintable('Delivery Documents', 'DELIVERY PACK', [{ h: 'Required', rows: pairs(d0.required) }, { h: 'Conditional', rows: pairs(d0.conditional) }, { note: d0.retention_note || '' }])} />
          <Row>
            <Text style={{ fontFamily: w[700], fontSize: 16, color: p.ink }}>Invoice packet</Text>
            <Pill label={d0.packet_ready ? 'READY' : 'INCOMPLETE'} tone={d0.packet_ready ? 'green' : 'amber'} />
          </Row>
          <Text style={{ fontFamily: w[700], fontSize: 16, color: p.ink, marginTop: 10, marginBottom: 4 }}>Required</Text>
          <JsonCard obj={d0.required} />
          <Text style={{ fontFamily: w[700], fontSize: 16, color: p.ink, marginTop: 10, marginBottom: 4 }}>Conditional</Text>
          <JsonCard obj={d0.conditional} />
          <RowS style={{ marginTop: 8 }}>{d0.retention_note || ''}</RowS>
        </>
      )}
    </Loaded>
  );
}

/** "🕑 History" (:6111) */
export function HistorySheet({ t, onClose }: { t: Trip; onClose: () => void }) {
  return (
    <Loaded title="Trip history" read={() => rpc<any[]>('cc_pocket_trip_timeline', { p_trip: t.id })} onClose={onClose}>
      {(ev) =>
        ev && ev.length ? (
          ev.map((e, i) => (
            <Row key={i}>
              <View style={{ flex: 1 }}>
                <RowT style={{ textTransform: 'capitalize' }}>{e.to_status ? (e.from_status || '?') + ' → ' + e.to_status : e.kind || 'event'}</RowT>
                {e.note ? <RowS>{e.note}</RowS> : null}
              </View>
              <RowS style={{ marginTop: 0 }}>{new Date(e.created_at).toLocaleString('en-US')}</RowS>
            </Row>
          ))
        ) : (
          <Muted>No history yet.</Muted>
        )
      }
    </Loaded>
  );
}

/** "💰 Settlement" (:6122) */
export function SettleSheet({ t, onClose, onFinance }: { t: Trip; onClose: () => void; onFinance: () => void }) {
  const { p } = useCp();
  const g = Number(t.rate || 0), fee = Math.round(g * 0.05 * 100) / 100, net = Math.round((g - fee) * 100) / 100, rpm = t.miles ? g / Number(t.miles) : null;
  const line = (k: string, v: string, o?: { bk?: boolean; bv?: boolean; c?: string }) => (
    <Row>
      <Text style={{ fontFamily: o?.bk ? w[700] : w[400], fontSize: 16, color: p.ink }}>{k}</Text>
      <Text style={{ fontFamily: o?.bv ? w[700] : w[400], fontSize: 16, color: o?.c ?? p.ink }}>{v}</Text>
    </Row>
  );
  return (
    <Sheet title={'Trip settlement — ' + (t.origin || '') + ' → ' + (t.destination || '')} onClose={onClose}>
      <View>
        {line('Gross (linehaul)', money(g), { bv: true })}
        {line('LoadBoot fee (5%)', '-' + money(fee))}
        {line('Net to you', money(net), { bk: true, bv: true, c: '#16a34a' })}
        {t.miles && rpm != null ? line('Miles / RPM', t.miles + ' mi · $' + rpm.toFixed(2) + '/mi') : null}
        <CpBtn
          size="sm"
          title="⬇ Download PDF"
          fill={BLUE}
          style={{ marginTop: 10, alignSelf: 'stretch' }}
          onPress={() =>
            openPrintable('Trip Settlement', 'SETTLEMENT', [
              { rows: [['Lane', (t.origin || '') + ' → ' + (t.destination || '')], ['Status', t.status || ''], ['Gross', money(g)], ['Dispatch fee (5%)', '-' + money(fee)], ['Net to carrier', money(net)], ['Miles', t.miles ? String(t.miles) : '—'], ['RPM', rpm ? '$' + rpm.toFixed(2) + '/mi' : '—']] },
              { note: 'Add fuel/tolls/other expenses in Finance for the full trip P&L.' },
            ])
          }
        />
        <CpBtn size="sm" ghost title="Full P&L in Finance →" onPress={() => { onClose(); onFinance(); }} style={{ marginTop: 6, alignSelf: 'stretch' }} />
      </View>
    </Sheet>
  );
}

/** "📦 Dispatch pack" (:6188) */
export function DpackSheet({ t, onClose }: { t: Trip; onClose: () => void }) {
  const { p } = useCp();
  const [req, setReq] = useState<'' | 'busy' | 'done'>('');
  const [st, setSt] = useState<{ pk?: any; err?: string }>({});
  useEffect(() => {
    let on = true;
    rpc<any>('cc_pocket_trip_docs', { p_trip: t.id }).then((pk) => on && setSt({ pk: pk || {} }), (e) => on && setSt({ err: errMsg(e, 'Could not load.') }));
    return () => {
      on = false;
    };
  }, [t.id]);
  const pk = st.pk;
  return (
    <Sheet title="🔓 Dispatch pack — unlocked for this booking" onClose={onClose}>
      <View>
        {st.err ? (
          <Muted>{st.err}</Muted>
        ) : !pk ? (
          <Muted>Opening your dispatch pack…</Muted>
        ) : (
          <>
            <PackRows pk={pk} big />
            {pk.broker_name && pk.broker_packet && pk.broker_packet.length ? (
              <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(148,163,184,0.3)' }}>
                <BrokerPacket pk={pk} big />
                <Text style={{ fontFamily: w[400], fontSize: 11.84, lineHeight: 18.4, color: p.ink2, marginTop: 6 }}>{(pk.payments_note || '') + ' Original broker files are held & verified by LoadBoot.'}</Text>
                <CpBtn
                  size="sm"
                  title={req === 'done' ? '✓ Requested — check your email' : req === 'busy' ? 'Requesting…' : '📬 Request copies by email'}
                  disabled={!!req}
                  style={{ marginTop: 8, alignSelf: 'stretch' }}
                  onPress={async () => {
                    setReq('busy');
                    try {
                      const r = await rpc<any>('cc_request_packet_copies', { p_trip: t.id });
                      toast((r && r.note) || 'We will send a copy of the broker packet to your email shortly.', 'success', '📬 Request received');
                      setReq('done');
                    } catch (e) {
                      setReq('');
                      toast(errMsg(e, 'Could not request.'), 'urgent', 'Failed');
                    }
                  }}
                />
              </View>
            ) : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

/** "📞 Contact" (:6216) — the number comes from the one contact switch (lb_contact_channel), never typed here */
export function ContactSheet({ onClose, onSupport }: { onClose: () => void; onSupport: () => void }) {
  const [tel, setTel] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    rpc<any>('lb_contact_channel', {}).then((c) => {
      const t = c && ((c.one && c.one.tel) || (c.phone && c.phone.tel));
      if (on && t) setTel(String(t).startsWith('tel:') ? String(t) : 'tel:' + String(t));
    }, () => {});
    return () => {
      on = false;
    };
  }, []);
  return (
    <Sheet title="Contact dispatch" onClose={onClose}>
      <View>
        <RowS style={{ marginBottom: 10 }}>A person answers — dispatch is on call for active loads.</RowS>
        <CpBtn title="📞💬 Call or WhatsApp dispatch" disabled={!tel} onPress={() => tel && Linking.openURL(tel).catch(() => {})} style={{ alignSelf: 'stretch', marginBottom: 8 }} />
        <CpBtn ghost title="💬 Live chat" onPress={() => { onClose(); toggleLiveChat(true); }} style={{ alignSelf: 'stretch' }} />
        <CpBtn ghost title="🎫 Open a support ticket" onPress={() => { onClose(); onSupport(); }} style={{ alignSelf: 'stretch', marginTop: 8 }} />
      </View>
    </Sheet>
  );
}
