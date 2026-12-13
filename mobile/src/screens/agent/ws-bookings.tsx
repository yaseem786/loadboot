// The workspace's Bookings tab (app/agent/dispatcher-workspace.js vBookings :976 – openLogForm :1128): the filtered
// list, the booking sheet (RC upload, status steps, check calls, exceptions, cancel, notes, the dispatch message, the
// timeline and the trip panel behind an approved load), the edit sheet with its stops editor, and "Log a booking"
// with the RC reader, the broker quick-fill and the $/mile box. Every sheet is a cpx Sheet; every time is ET.
import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Select, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import {
  ago,
  B,
  bookingEvent,
  bookingTimeline,
  bookingUpdate,
  dispatchMessage,
  docUrl,
  DONE,
  dtET,
  estimateMiles,
  fromET,
  logBooking,
  minFor,
  money,
  MOVING,
  num,
  readRateCon,
  takeLogPrefill,
  trucksAll,
  tripAction,
  tripRead,
  when,
  whenDay,
  type Bk,
  type Feed,
  type Truck,
} from '@/lib/agent-ws';
import { liveSend } from '@/lib/agent-live';
import { uploadDocument, type Picked } from '@/lib/documents';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import type { Target } from './ws';
import { ErrLine, EtField, FGrid, FilePick, Ic, Lbl, Note, NoteHead, OPill, StatusPill, T, Tel, useAsk, WCard } from './ws-kit';

type Go = (tab: string, id?: string) => boolean;
const FILTERS: [string, string][] = [
  ['open', 'Open'],
  ['', 'All'],
  ['pending_rc', 'Awaiting RC'],
  ['rc_received', 'Awaiting approval'],
  ['approved', 'Approved'],
  ['dispatched', 'Dispatched'],
  ['picked_up', 'In transit'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled / rejected'],
];
/** a link is acted on once (the web nulls openId / openAction after use), also across tab switches */
const used = new WeakSet<Target>();
const errOf = (e: unknown): string => String((e as any)?.message || e);

// ---------------------------------------------------------------- vBookings (:976)
export function WsBookings({ feed, load, tgt }: { feed: Feed; load: () => Promise<void>; go: Go; tgt: Target }) {
  const { x } = useWx();
  const [filt, setFilt] = useState('open');
  const [open, setOpen] = useState<Bk | null>(null);
  const [edit, setEdit] = useState<Bk | null>(null);
  const [log, setLog] = useState<{ truck: string | null; pre: Record<string, any> | null } | null>(null);
  const bs = B(feed);
  const ts = trucksAll(feed);
  const openLog = (truck: string | null) => {
    if (!ts.length) return toast('No active truck on file yet — ask LoadBoot.', 'urgent');
    setLog({ truck, pre: takeLogPrefill() });
  };
  // a link into the tab: "bookings/<id>" opens that booking, "bookings/new[/<truck>]" opens Log a booking (:989-990)
  useEffect(() => {
    if (used.has(tgt)) return;
    used.add(tgt);
    // as the web: setTimeout(() => showBooking(b), 0) once the tab has painted
    const tm = setTimeout(() => {
      if (tgt.booking) {
        const b = B(feed).find((y) => y.id === tgt.booking);
        if (b) setOpen(b);
      } else if (tgt.action === 'new-booking') {
        if (!trucksAll(feed).length) toast('No active truck on file yet — ask LoadBoot.', 'urgent');
        else setLog({ truck: tgt.truck || null, pre: takeLogPrefill() });
      }
    }, 0);
    return () => clearTimeout(tm);
  }, [tgt, feed]);
  const rows = bs.filter((b) => !filt || (filt === 'open' ? !DONE.includes(b.status) : filt === 'cancelled' ? ['cancelled', 'rejected'].includes(b.status) : b.status === filt));
  return (
    <>
      <WCard icon="route" title="Bookings">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Select title="Filter bookings" value={filt} options={FILTERS} onChange={setFilt} style={{ flex: 1 }} />
          <CpBtn title="Log a booking" icon="plus" onPress={() => openLog(null)} style={{ flex: 1 }} />
        </View>
        {rows.length ? (
          <View style={{ gap: 8 }}>
            {rows.map((b) => (
              <BookingRow key={b.id} b={b} t={ts.find((y) => y.id === b.truck_id)} onPress={() => setOpen(b)} />
            ))}
          </View>
        ) : (
          <T tone={x.ink3} style={{ paddingVertical: 10 }}>
            {filt === 'open' ? 'No open bookings. Log one the moment a broker confirms.' : 'No bookings here yet.'}
          </T>
        )}
      </WCard>
      {open ? (
        <BookingSheet
          b={open}
          feed={feed}
          load={load}
          onClose={() => setOpen(null)}
          onEdit={() => {
            setEdit(open);
            setOpen(null);
          }}
        />
      ) : null}
      {edit ? <EditBooking b={edit} load={load} onClose={() => setEdit(null)} /> : null}
      {log ? <LogForm feed={feed} truckId={log.truck} pre={log.pre} load={load} onClose={() => setLog(null)} /> : null}
    </>
  );
}

// ---------------------------------------------------------------- bookingRow (:993)
function BookingRow({ b, t, onPress }: { b: Bk; t?: Truck; onPress: () => void }) {
  const { p, x } = useWx();
  const rpm = b.miles > 0 ? Number(b.gross) / Number(b.miles) : null;
  const bits = [
    b.broker,
    money(b.gross),
    rpm ? '$' + rpm.toFixed(2) + '/mi' : '',
    b.miles ? num(b.miles) + ' mi' : '',
    b.pickup_at ? 'PU ' + when(b.pickup_at) : '',
    t ? 'Unit ' + (t.unit_no || '?') : '',
    b.source === 'loadboot' ? 'LoadBoot board' : '',
  ].filter(Boolean);
  const many = Array.isArray(b.stops) && b.stops.length > 2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={b.origin + ' to ' + b.destination}
      onPress={onPress}
      style={({ pressed }) => ({ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: p.line, backgroundColor: pressed ? x.field : x.panel, gap: 6 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.6, lineHeight: 20, color: p.ink }}>{b.origin + ' → ' + b.destination}</Text>
        <StatusPill s={b.status} />
      </View>
      <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19, color: x.ink3 }}>
        {bits.join(' · ')}
        {b.below_min ? <Text style={{ fontFamily: w[800], color: x.warn }}>{' · below floor'}</Text> : null}
        {many ? ' · ' + b.stops.length + ' stops' : ''}
      </Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- showBooking (:1012)
const TL: Record<string, string> = {
  created: 'Logged',
  rc: 'RC',
  status: 'Status',
  check_call: 'Check call',
  note: 'Note',
  exception: 'Exception',
  decision: 'LoadBoot',
  eta: 'ETA',
};
function BookingSheet({ b, feed, load, onClose, onEdit }: { b: Bk; feed: Feed; load: () => Promise<void>; onClose: () => void; onEdit: () => void }) {
  const { p, x } = useWx();
  const [askNode, ask] = useAsk();
  const [note, setNote] = useState('');
  const [loc, setLoc] = useState('');
  const [eta, setEta] = useState('');
  const [rcFile, setRcFile] = useState<Picked | null>(null);
  const [rcNo, setRcNo] = useState(b.rc_number || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [tl, setTl] = useState<any[] | string | null>(null);
  const t = trucksAll(feed).find((y) => y.id === b.truck_id);
  const rpm = b.miles > 0 ? Number(b.gross) / Number(b.miles) : null;
  useEffect(() => {
    let live = true;
    bookingTimeline(b.id)
      .then((r) => live && setTl(Array.isArray(r) ? r : []))
      .catch((e) => live && setTl(errOf(e)));
    return () => {
      live = false;
    };
  }, [b.id]);
  const act = async (key: string, fn: () => Promise<any>, msg: string) => {
    setErr('');
    setBusy(key);
    try {
      const r = await fn();
      if (r && r.error) throw new Error(r.error);
      onClose();
      toast(msg, 'success');
      await load();
    } catch (e) {
      setErr(errOf(e));
    }
    setBusy(null);
  };
  const copyMsg = async () => {
    const text = dispatchMessage(b, t);
    try {
      await Clipboard.setStringAsync(text);
      toast('Dispatch message copied — paste it in the WhatsApp group', 'success');
    } catch {
      setShowMsg(text);
    }
  };
  const [showMsg, setShowMsg] = useState<string | null>(null);
  const cancel = async () => {
    if (b.status === 'picked_up') return setErr('The freight is on the truck — only LoadBoot can cancel now. Log an Exception and message LoadBoot.');
    const v = await ask({
      title: 'Cancel this booking?',
      text: 'The broker, the carrier and LoadBoot are told. Cancelling an approved load counts against you in KPIs.',
      danger: true,
      ok: 'Cancel the booking',
      cancel: 'Keep it',
      fields: [
        { key: 'reason', label: 'Reason', type: 'textarea', required: true, placeholder: 'e.g. broker cancelled — no freight ready; truck broke down; rate cut after booking' },
      ],
    });
    if (!v) return;
    act('cancel', () => bookingUpdate(b.id, { status: 'cancelled', note: v.reason }), 'Booking cancelled');
  };
  const openRc = async () => {
    try {
      await Linking.openURL(await docUrl(b.rc_doc_path));
    } catch (e) {
      setErr(errOf(e));
    }
  };
  const stops: any[] = Array.isArray(b.stops) ? b.stops : [];
  const rcBox = ['pending_rc', 'rc_received'].includes(b.status);
  const step: [string, string, string, () => Promise<any>, string] | null =
    b.status === 'approved'
      ? ['dispatched', 'Driver dispatched', 'truck', () => bookingUpdate(b.id, { status: 'dispatched', note }), 'Marked dispatched — truck shows LOADED']
      : b.status === 'dispatched'
        ? ['picked_up', 'Picked up / loaded', 'package', () => bookingUpdate(b.id, { status: 'picked_up', note, location: loc }), 'Picked up']
        : b.status === 'picked_up'
          ? ['delivered', 'Delivered', 'fileCheck', () => bookingUpdate(b.id, { status: 'delivered', note, location: loc }), 'Delivered — truck is EMPTY at ' + b.destination]
          : null;
  const moving = MOVING.includes(b.status);
  const live = !DONE.includes(b.status);
  return (
    <Sheet title={b.origin + ' → ' + b.destination} onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <StatusPill s={b.status} />
        {b.below_min ? <OPill label="Below the carrier’s floor rate" color={x.warn} /> : null}
        {b.source === 'loadboot' ? <OPill label="LoadBoot board" color={x.ink2} /> : null}
      </View>
      {b.decision_note ? (
        <Note tone={b.status === 'rejected' ? 'warn' : 'info'}>
          <T>{'LoadBoot: ' + b.decision_note}</T>
        </Note>
      ) : null}
      {b.carrier_ack ? (
        <Note tone={/PROBLEM/.test(b.carrier_ack) ? 'warn' : 'ok'}>
          <T>{b.carrier_ack}</T>
        </Note>
      ) : null}
      <FGrid
        items={[
          { k: 'Truck', v: t ? 'Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || '') : null },
          { k: 'Broker', v: b.broker + (b.broker_mc ? ' · MC ' + b.broker_mc : '') },
          {
            k: 'Rep',
            wide: true,
            v:
              b.broker_rep || b.broker_phone || b.broker_email ? (
                <View style={{ gap: 4 }}>
                  {b.broker_rep ? (
                    <T tone={p.ink} bold>
                      {b.broker_rep}
                    </T>
                  ) : null}
                  {b.broker_phone ? <Tel n={b.broker_phone} /> : null}
                  {b.broker_email ? <T sel>{b.broker_email}</T> : null}
                </View>
              ) : null,
          },
          { k: 'Gross', v: money(b.gross) },
          { k: '$/mile', v: rpm ? '$' + rpm.toFixed(2) : null },
          { k: 'Miles', v: b.miles },
          { k: 'Deadhead', v: b.deadhead },
          { k: 'Pickup', v: b.pickup_at ? whenDay(b.pickup_at) : null },
          { k: 'Delivery', v: b.delivery_at ? whenDay(b.delivery_at) : null },
          { k: 'Commodity', v: b.commodity },
          { k: 'Weight', v: b.weight_lbs ? num(b.weight_lbs) + ' lb' : null },
          { k: 'Equipment', v: b.equipment },
          { k: 'RC #', v: b.rc_number },
          { k: 'Logged', v: when(b.created_at) },
          b.approved_at ? { k: 'Approved', v: when(b.approved_at) } : null,
          b.trip_status ? { k: 'Trip', v: String(b.trip_status).replace('_', ' ') + (b.pod_count ? ' · POD ×' + b.pod_count : '') } : null,
        ]}
      />
      {stops.length ? (
        <View style={{ gap: 2 }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.4, letterSpacing: 0.6, textTransform: 'uppercase', color: x.ink3 }}>Stops</Text>
          {stops.map((s, i) => (
            <T key={i} tone={p.ink}>
              {i + 1 + '. ' + String(s.kind || '').toUpperCase() + ' · ' + (s.location || '') + (s.at ? ' · ' + whenDay(s.at) : '') + (s.note ? ' — ' + s.note : '')}
            </T>
          ))}
        </View>
      ) : null}
      {b.rc_doc_path ? <CpBtn title={'Open RC · ' + (b.rc_doc_name || 'file')} size="sm" ghost icon="file" fit onPress={openRc} style={{ alignSelf: 'flex-start' }} /> : null}
      {b.notes ? <T tone={x.ink3}>{b.notes}</T> : null}
      {live ? (
        <View style={{ gap: 10 }}>
          <Lbl k="Note">
            <Field value={note} onChangeText={setNote} placeholder="note (optional)" />
          </Lbl>
          <Lbl k="Location">
            <Field value={loc} onChangeText={setLoc} placeholder="location (City, ST)" />
          </Lbl>
          <Lbl k="ETA (ET)">
            <EtField value={eta} onChange={setEta} label="ETA" />
          </Lbl>
        </View>
      ) : null}
      <ErrLine msg={err} />
      {rcBox ? (
        <Note tone="avail">
          <NoteHead icon="doc" color={x.link}>
            {b.rc_doc_path ? 'Replace rate confirmation' : 'Attach the rate confirmation'}
          </NoteHead>
          <View style={{ gap: 10, marginTop: 6 }}>
            <Lbl k="File (PDF / photo)">
              <FilePick file={rcFile} onPick={setRcFile} label="the RC file" />
            </Lbl>
            <Lbl k="RC number">
              <Field value={rcNo} onChangeText={setRcNo} placeholder="RC / load number" />
            </Lbl>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <CpBtn title="Edit booking" ghost icon="pen" onPress={onEdit} style={{ flex: 1 }} />
              <CpBtn
                title="Upload RC"
                busy={busy === 'rc'}
                disabled={!!busy}
                onPress={() =>
                  act(
                    'rc',
                    async () => {
                      if (!rcFile) throw new Error('Choose the RC file first.');
                      const up = await uploadDocument(rcFile, 'rate_confirmation');
                      const r = await bookingUpdate(b.id, { rc_doc_path: up.path, rc_doc_name: up.fileName, rc_number: rcNo || null });
                      if (r && !r.error) liveSend('rc_uploaded', { booking: b.id, lane: b.origin + ' → ' + b.destination });
                      return r;
                    },
                    'RC sent to LoadBoot for approval',
                  )
                }
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </Note>
      ) : null}
      {step ? (
        <CpBtn
          title={step[1]}
          icon={step[2] === 'fileCheck' ? 'check' : step[2] === 'package' ? 'box' : step[2]}
          busy={busy === step[0]}
          disabled={!!busy}
          onPress={() => act(step[0], step[3], step[4])}
        />
      ) : null}
      {moving ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CpBtn
              title="Log check call"
              ghost
              icon="phone"
              fit
              disabled={!!busy}
              onPress={() =>
                act(
                  'cc',
                  async () => {
                    const r = await bookingEvent(b.id, 'check_call', note || 'Check call', loc || null, fromET(eta));
                    if (r && !r.error) liveSend('check_call', { booking: b.id });
                    return r;
                  },
                  'Check call logged',
                )
              }
              style={{ flex: 1 }}
            />
            <CpBtn
              title="Exception"
              icon="alert"
              fill={['#F59E0B', '#D97706']}
              disabled={!!busy}
              onPress={() =>
                act(
                  'exc',
                  async () => {
                    if (!note) throw new Error('Describe the exception in the note.');
                    return bookingEvent(b.id, 'exception', note, loc || null, null);
                  },
                  'Exception logged — LoadBoot alerted',
                )
              }
              style={{ flex: 1 }}
            />
          </View>
          <CpBtn title="Copy dispatch message" ghost icon="copy" onPress={copyMsg} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {live ? (
          <Pressable
            accessibilityRole="button"
            onPress={cancel}
            disabled={!!busy}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 44,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: p.line,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 14.4, color: x.danger }}>
              Cancel booking
            </Text>
          </Pressable>
        ) : null}
        <CpBtn
          title="Add note"
          ghost
          icon="pen"
          disabled={!!busy}
          onPress={() =>
            act(
              'note',
              async () => {
                if (!note.trim()) throw new Error('Write the note first.');
                return bookingEvent(b.id, 'note', note, loc || null, null);
              },
              'Note added',
            )
          }
          style={{ flex: 1 }}
        />
      </View>
      {b.trip_id ? <TripPanel b={b} /> : null}
      <Text accessibilityRole="header" style={{ marginTop: 6, fontFamily: w[800], fontSize: 14.4, color: p.ink }}>
        Timeline
      </Text>
      {tl == null ? (
        <T tone={x.ink3}>Loading timeline…</T>
      ) : typeof tl === 'string' ? (
        <ErrLine msg={tl} />
      ) : tl.length ? (
        <View style={{ gap: 10, borderLeftWidth: 2, borderLeftColor: p.line, paddingLeft: 12 }}>
          {tl.map((r, i) => (
            <View key={r.id || i}>
              <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: x.ink3 }}>
                <Text style={{ fontFamily: w[800], color: p.ink }}>{TL[r.kind] || r.kind}</Text>
                {' · ' + when(r.created_at) + (r.by ? ' · ' + r.by : '')}
              </Text>
              {r.note || r.location || r.eta_at ? (
                <T tone={x.ink2}>{(r.note || '') + (r.location ? ' — ' + r.location : '') + (r.eta_at ? ' — ETA ' + when(r.eta_at) : '')}</T>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <T tone={x.ink3}>No events yet.</T>
      )}
      {showMsg ? (
        <Sheet title="Dispatch message" onClose={() => setShowMsg(null)}>
          <T sel tone={p.ink}>
            {showMsg}
          </T>
        </Sheet>
      ) : null}
      {askNode}
    </Sheet>
  );
}

// ---------------------------------------------------------------- tripPanel (:1088)
const ISSUE: [string, string][] = [
  ['breakdown', 'Breakdown'],
  ['accident', 'Accident'],
  ['weather', 'Weather'],
  ['missed_appointment', 'Missed appointment'],
  ['other', 'Other'],
];
function TripPanel({ b }: { b: Bk }) {
  const { p, x } = useWx();
  const [askNode, ask] = useAsk();
  const [d, setD] = useState<any>(null);
  const [n, setN] = useState(0);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const org = b.carrier_org_id;
  useEffect(() => {
    let live = true;
    tripRead(org, b.trip_id)
      .then((r) => live && setD(r || {}))
      .catch((e) => live && setD({ error: errOf(e) }));
    return () => {
      live = false;
    };
  }, [org, b.trip_id, n]);
  const act = async (action: string, pp: Record<string, unknown>, msg: string) => {
    setErr('');
    setBusy(true);
    const r = await tripAction(org, b.trip_id, action, pp).catch((e) => ({ error: errOf(e) }));
    setBusy(false);
    if (r && r.error) return setErr(r.error);
    toast(msg, 'success');
    setN((k) => k + 1);
  };
  const head = (txt: string, right?: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <NoteHead icon="route" color={x.link}>
          {txt}
        </NoteHead>
      </View>
      {right ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh trip"
          hitSlop={6}
          onPress={() => setN((k) => k + 1)}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? x.field : 'transparent' })}
        >
          <Ic name="refresh" size={16} color={x.ink2} />
        </Pressable>
      ) : null}
    </View>
  );
  if (d == null)
    return (
      <Note tone="avail">
        <T tone={x.ink3}>Loading trip…</T>
      </Note>
    );
  if (d.error)
    return (
      <Note tone="avail">
        {head('Trip')}
        <ErrLine msg={d.error} />
      </Note>
    );
  const t = d.trip || {};
  const stops: any[] = d.stops || [];
  const dwell: any[] = d.dwell || [];
  const pods: any[] = d.pods || [];
  const acc: any[] = d.accessorials || [];
  const exc: any[] = d.exceptions || [];
  const onSite = (stop: string) => dwell.find((y) => y.stop === stop && y.arrived_at && !y.departed_at);
  const left = (stop: string) => dwell.find((y) => y.stop === stop && y.departed_at);
  const report = async () => {
    const v = await ask({
      title: 'Report an issue',
      danger: true,
      ok: 'Report',
      fields: [
        { key: 'kind', label: 'Type', type: 'select', value: 'breakdown', options: ISSUE },
        { key: 'note', label: 'What happened', type: 'textarea', required: true, value: note },
      ],
    });
    if (!v) return;
    act('issue', { kind: v.kind, note: v.note }, 'Issue reported — LoadBoot alerted');
  };
  return (
    <Note tone="avail" style={{ gap: 10 }}>
      {head(
        'Trip · ' +
          String(t.status || '')
            .replace('_', ' ')
            .toUpperCase(),
        true,
      )}
      <FGrid
        items={[
          {
            k: 'Driver',
            v: t.driver_name ? (
              <View style={{ gap: 3 }}>
                <T tone={p.ink} bold>
                  {t.driver_name}
                </T>
                {t.driver_phone ? <Tel n={t.driver_phone} /> : null}
              </View>
            ) : null,
          },
          { k: 'Truck', v: t.truck_no },
          { k: 'Tracking', v: t.tracking_method },
          {
            k: 'Last location',
            v:
              t.last_lat != null ? (
                <Text
                  accessibilityRole="link"
                  onPress={() => Linking.openURL('https://www.google.com/maps?q=' + t.last_lat + ',' + t.last_lng)}
                  style={{ fontFamily: w[700], fontSize: 13.8, lineHeight: 20, color: x.link }}
                >
                  {Number(t.last_lat).toFixed(3) + ', ' + Number(t.last_lng).toFixed(3) + ' · ' + ago(t.last_loc_at)}
                </Text>
              ) : null,
          },
          { k: 'Pickup risk', v: t.pickup_risk },
          {
            k: 'POD',
            wide: true,
            v: pods.length ? pods.length + ' file' + (pods.length > 1 ? 's' : '') + ' · ' + pods[0].status : 'not uploaded — ask the driver for the signed BOL photo',
          },
        ]}
      />
      {stops.length ? (
        <T tone={x.ink3}>{stops.map((s) => (s.kind || '') + ': ' + (s.location || '') + (s.scheduled_at ? ' · ' + when(s.scheduled_at) : '')).join('  →  ')}</T>
      ) : null}
      {['pickup', 'delivery'].map((stop) => {
        const o = onSite(stop);
        const dn = left(stop);
        return (
          <View key={stop} style={{ gap: 8 }}>
            <View style={{ alignSelf: 'flex-start' }}>
              <OPill label={stop.toUpperCase() + (dn ? ' · done' : o ? ' · on site since ' + when(o.arrived_at) : '')} color={dn ? x.ok : x.ink2} />
            </View>
            {!o && !dn ? (
              <CpBtn
                title={'Arrived at ' + stop}
                size="sm"
                disabled={busy}
                onPress={() => act('arrive', { stop, free_minutes: 120 }, 'Arrival logged — detention clock starts after 2 h')}
              />
            ) : null}
            {o ? <CpBtn title={'Departed ' + stop} size="sm" disabled={busy} onPress={() => act('depart', { stop, note }, 'Departure logged')} /> : null}
          </View>
        );
      })}
      <Lbl k="Note">
        <Field value={note} onChangeText={setNote} placeholder="note / where is the truck" />
      </Lbl>
      <CpBtn title="GPS-less check-in" size="sm" ghost icon="pin" disabled={busy} onPress={() => act('checkin', { note: note || 'check-in' }, 'Check-in logged')} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn
          title="Claim detention"
          size="sm"
          ghost
          fit
          disabled={busy}
          onPress={() => act('accessorial', { kind: 'detention', note }, 'Detention claim filed')}
          style={{ flex: 1 }}
        />
        <CpBtn title="Claim TONU" size="sm" ghost fit disabled={busy} onPress={() => act('accessorial', { kind: 'tonu', note }, 'TONU claim filed')} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Claim layover" size="sm" ghost fit disabled={busy} onPress={() => act('accessorial', { kind: 'layover', note }, 'Layover claim filed')} style={{ flex: 1 }} />
        <CpBtn title="Report issue" size="sm" icon="alert" fit fill={['#F59E0B', '#D97706']} disabled={busy} onPress={report} style={{ flex: 1 }} />
      </View>
      {acc.length ? (
        <View style={{ gap: 2 }}>
          <T tone={x.ink3} bold>
            Claims
          </T>
          {acc.map((a, i) => (
            <T key={a.id || i} tone={x.ink3}>
              {a.kind +
                ' · ' +
                money(a.amount) +
                ' · ' +
                a.status +
                (a.broker_status ? ' · broker ' + a.broker_status : '') +
                (a.evidence && a.evidence.calc ? ' — ' + a.evidence.calc : '')}
            </T>
          ))}
        </View>
      ) : null}
      {exc.length ? (
        <View style={{ gap: 2 }}>
          <T tone={x.ink3} bold>
            Issues
          </T>
          {exc.map((e, i) => (
            <T key={e.id || i} tone={x.ink3}>
              {e.kind + ' · ' + e.status + (e.description ? ' — ' + e.description : '') + ' · ' + when(e.created_at)}
            </T>
          ))}
        </View>
      ) : null}
      <ErrLine msg={err} />
      {askNode}
    </Note>
  );
}

// ---------------------------------------------------------------- stopsEditor (:1069)
type StopRow = { k: number; kind: string; loc: string; at: string; note: string };
let stopKey = 0;
const toRows = (initial: any[] | null): StopRow[] =>
  (initial || []).map((s) => ({ k: ++stopKey, kind: s.kind || 'pickup', loc: s.location || '', at: s.at ? dtET(s.at) : '', note: s.note || '' }));
/** the editor's value: rows with a place, or null (a plain A → B load) */
const stopsValue = (rows: StopRow[]) => {
  const v = rows.map((r) => ({ kind: r.kind, location: r.loc.trim(), at: fromET(r.at), note: r.note.trim() || undefined })).filter((s) => s.location);
  return v.length ? v : null;
};
function StopsEditor({
  rows,
  setRows,
  defaults,
}: {
  rows: StopRow[];
  setRows: (f: (r: StopRow[]) => StopRow[]) => void;
  defaults: () => { origin: string; destination: string; pu: string; dl: string };
}) {
  const { p, x } = useWx();
  const set = (k: number, patch: Partial<StopRow>) => setRows((rs) => rs.map((r) => (r.k === k ? { ...r, ...patch } : r)));
  const add = () =>
    setRows((rs) => {
      const out = rs.slice();
      if (!out.length) {
        const d = defaults();
        out.push({ k: ++stopKey, kind: 'pickup', loc: d.origin, at: d.pu, note: '' }, { k: ++stopKey, kind: 'delivery', loc: d.destination, at: d.dl, note: '' });
      }
      out.push({ k: ++stopKey, kind: 'delivery', loc: '', at: '', note: '' });
      return out;
    });
  return (
    <View style={{ gap: 8 }}>
      <T tone={x.ink3}>Only for loads with more than one pickup or delivery. Leave empty for a simple A → B load.</T>
      {rows.map((r, i) => (
        <View key={r.k} style={{ gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: p.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: w[800], fontSize: 12.5, color: x.ink3 }}>{'Stop ' + (i + 1)}</Text>
            <View style={{ flex: 1 }}>
              <Select
                title="Stop type"
                value={r.kind}
                options={[
                  ['pickup', 'Pickup'],
                  ['delivery', 'Delivery'],
                ]}
                onChange={(v) => set(r.k, { kind: v })}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove stop"
              hitSlop={4}
              onPress={() => setRows((rs) => rs.filter((y) => y.k !== r.k))}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? x.field : 'transparent',
              })}
            >
              <Ic name="x" size={15} color={x.ink2} />
            </Pressable>
          </View>
          <Field value={r.loc} onChangeText={(v) => set(r.k, { loc: v })} placeholder="City, ST (or facility)" />
          <EtField value={r.at} onChange={(v) => set(r.k, { at: v })} label={'Stop ' + (i + 1) + ' time'} />
          <Field value={r.note} onChangeText={(v) => set(r.k, { note: v })} placeholder="appt / ref / note" />
        </View>
      ))}
      <CpBtn title="Add stop" size="sm" ghost icon="plus" onPress={add} style={{ alignSelf: 'flex-start' }} />
    </View>
  );
}

// ---------------------------------------------------------------- editBooking (:1052)
function EditBooking({ b, load, onClose }: { b: Bk; load: () => Promise<void>; onClose: () => void }) {
  const s0 = (v: any) => (v == null ? '' : String(v));
  const [v, setV] = useState({
    gross: s0(b.gross),
    miles: s0(b.miles),
    pu: b.pickup_at ? dtET(b.pickup_at) : '',
    dl: b.delivery_at ? dtET(b.delivery_at) : '',
    comm: s0(b.commodity),
    wt: s0(b.weight_lbs),
    rep: s0(b.broker_rep),
    ph: s0(b.broker_phone),
    em: s0(b.broker_email),
    rcno: s0(b.rc_number),
    notes: s0(b.notes),
  });
  const [rows, setRows] = useState<StopRow[]>(() => toRows(Array.isArray(b.stops) && b.stops.length ? b.stops : null));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const { x } = useWx();
  const f = (k: keyof typeof v) => (t: string) => setV((o) => ({ ...o, [k]: t }));
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const pp: Record<string, unknown> = {
        gross: v.gross,
        miles: v.miles || null,
        pickup_at: fromET(v.pu),
        delivery_at: fromET(v.dl),
        commodity: v.comm,
        weight_lbs: v.wt || null,
        broker_rep: v.rep,
        broker_phone: v.ph,
        broker_email: v.em,
        rc_number: v.rcno,
        notes: v.notes,
      };
      const st = stopsValue(rows);
      if (st) pp.stops = st;
      const r = await bookingUpdate(b.id, pp);
      if (r && r.error) throw new Error(r.error);
      onClose();
      toast('Booking updated', 'success');
      await load();
    } catch (e) {
      setErr(errOf(e));
      setBusy(false);
    }
  };
  return (
    <Sheet title={'Edit booking — ' + b.origin + ' → ' + b.destination} onClose={onClose}>
      <T tone={x.ink3}>Broker, origin and destination are fixed (cancel and re-log if those changed). Every edit is on the timeline and LoadBoot sees it.</T>
      <Lbl k="Gross rate $">
        <Field value={v.gross} onChangeText={f('gross')} keyboardType="decimal-pad" />
      </Lbl>
      <Lbl k="Loaded miles">
        <Field value={v.miles} onChangeText={f('miles')} keyboardType="number-pad" />
      </Lbl>
      <Lbl k="Pickup (ET)">
        <EtField value={v.pu} onChange={f('pu')} label="Pickup" />
      </Lbl>
      <Lbl k="Delivery (ET)">
        <EtField value={v.dl} onChange={f('dl')} label="Delivery" />
      </Lbl>
      <Lbl k="Commodity">
        <Field value={v.comm} onChangeText={f('comm')} />
      </Lbl>
      <Lbl k="Weight (lb)">
        <Field value={v.wt} onChangeText={f('wt')} keyboardType="number-pad" />
      </Lbl>
      <Lbl k="Rep">
        <Field value={v.rep} onChangeText={f('rep')} />
      </Lbl>
      <Lbl k="Rep phone">
        <Field value={v.ph} onChangeText={f('ph')} keyboardType="phone-pad" />
      </Lbl>
      <Lbl k="Rep email">
        <Field value={v.em} onChangeText={f('em')} keyboardType="email-address" autoCapitalize="none" />
      </Lbl>
      <Lbl k="RC number">
        <Field value={v.rcno} onChangeText={f('rcno')} />
      </Lbl>
      <Lbl k="Stops (multi-stop loads)">
        <StopsEditor rows={rows} setRows={setRows} defaults={() => ({ origin: b.origin, destination: b.destination, pu: v.pu, dl: v.dl })} />
      </Lbl>
      <Lbl k="Notes">
        <Field value={v.notes} onChangeText={f('notes')} multiline style={{ height: undefined, minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }} />
      </Lbl>
      <ErrLine msg={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Cancel" ghost onPress={onClose} style={{ flex: 1 }} />
        <CpBtn title="Save changes" disabled={busy} onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------- openLogForm (:1128)
const RC_LABEL: [string, string][] = [
  ['broker', 'broker'],
  ['broker_mc', 'MC'],
  ['broker_rep', 'rep'],
  ['broker_phone', 'phone'],
  ['broker_email', 'email'],
  ['origin', 'origin'],
  ['destination', 'destination'],
  ['miles', 'miles'],
  ['gross', 'gross'],
  ['commodity', 'commodity'],
  ['weight_lbs', 'weight'],
  ['equipment', 'equipment'],
  ['rc_number', 'RC #'],
];
type LogV = {
  truck: string;
  broker: string;
  bmc: string;
  rep: string;
  bphone: string;
  bemail: string;
  org: string;
  dst: string;
  pu: string;
  dl: string;
  miles: string;
  dh: string;
  gross: string;
  comm: string;
  wt: string;
  eq: string;
  rcno: string;
  notes: string;
};
type RcRead =
  | { st: 'reading' }
  | { st: 'fail' }
  | { st: 'ok'; conf: string; filled: string[]; named: string; mcOnRc: string; mismatch: boolean; cname: string; cmc: string; stops: number; warnings: string[] };
function LogForm({ feed, truckId, pre, load, onClose }: { feed: Feed; truckId: string | null; pre: Record<string, any> | null; load: () => Promise<void>; onClose: () => void }) {
  const { p, x } = useWx();
  const ts = trucksAll(feed);
  const known: any[] = feed.brokers || [];
  const [v, setV] = useState<LogV>(() => {
    const o: LogV = {
      truck: truckId && ts.some((t) => t.id === truckId) ? truckId : ts[0].id,
      broker: '',
      bmc: '',
      rep: '',
      bphone: '',
      bemail: '',
      org: '',
      dst: '',
      pu: '',
      dl: '',
      miles: '',
      dh: '',
      gross: '',
      comm: '',
      wt: '',
      eq: '',
      rcno: '',
      notes: '',
    };
    // bl_disp_0549: a posted load the carrier is taking off-platform arrives pre-filled (one shot)
    if (pre) {
      const s = (k: keyof LogV, val: any) => {
        if (val != null && val !== '') o[k] = String(val);
      };
      s('broker', pre.broker);
      s('bmc', pre.broker_mc);
      s('rep', pre.broker_rep);
      s('bphone', pre.broker_phone);
      s('bemail', pre.broker_email);
      s('org', pre.origin);
      s('dst', pre.destination);
      s('miles', pre.miles);
      s('dh', pre.deadhead);
      s('gross', pre.rate);
      s('comm', pre.commodity);
      s('wt', pre.weight_lbs);
      s('eq', pre.equipment);
      s('rcno', pre.source_reference);
      s('notes', pre.notes);
      const tm = (wd: any) => {
        const m = /^(\d{1,2}):(\d{2})/.exec(String(wd || ''));
        return m ? m[1].padStart(2, '0') + ':' + m[2] : null;
      };
      if (pre.pickup_date) o.pu = pre.pickup_date + 'T' + (tm(pre.pickup_window) || '08:00');
      if (pre.delivery_date) o.dl = pre.delivery_date + 'T' + (tm(pre.delivery_window) || '17:00');
      if (pre.truck_id && ts.some((t) => t.id === pre.truck_id)) o.truck = pre.truck_id;
    }
    return o;
  });
  const [rows, setRows] = useState<StopRow[]>([]);
  const [rcFile, setRcFile] = useState<Picked | null>(null);
  const [rc, setRc] = useState<RcRead | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // the RC reader answers seconds later: it fills what is empty at that moment
  const vr = useRef(v);
  useEffect(() => {
    vr.current = v;
  });
  const f = (k: keyof LogV) => (t: string) => setV((o) => ({ ...o, [k]: t }));
  const truck = ts.find((t) => t.id === v.truck) || ts[0];
  // brokers already in the book → quick-fill MC, rep, phone, email where empty
  const pickBroker = (name: string) => {
    const k = known.find((y) => String(y.broker).toLowerCase() === name.trim().toLowerCase());
    setV((o) =>
      k
        ? { ...o, broker: name, bmc: o.bmc || k.mc || '', rep: o.rep || k.rep || '', bphone: o.bphone || k.phone || '', bemail: o.bemail || k.email || '' }
        : { ...o, broker: name },
    );
  };
  const typed = v.broker.trim().toLowerCase();
  const sugg = typed ? known.filter((k) => String(k.broker).toLowerCase().includes(typed) && String(k.broker).toLowerCase() !== typed).slice(0, 5) : [];
  // the RC reader (:1157) — fills only empty fields; times without a zone are taken as typed (ET)
  const onRc = async (file: Picked | null) => {
    setRcFile(file);
    if (!file) return setRc(null);
    setRc({ st: 'reading' });
    const r = await readRateCon(file);
    if (!r) return setRc({ st: 'fail' });
    const F = r.fields || {};
    const filled: string[] = [];
    const asET = (val: any) => {
      const s = String(val);
      const mm = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(s);
      if (mm && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) return mm[1] + 'T' + mm[2];
      const d0 = new Date(s);
      return isNaN(+d0) ? '' : dtET(d0.toISOString());
    };
    const KEY: Record<string, keyof LogV> = {
      broker: 'broker',
      broker_mc: 'bmc',
      broker_rep: 'rep',
      broker_phone: 'bphone',
      broker_email: 'bemail',
      origin: 'org',
      destination: 'dst',
      miles: 'miles',
      gross: 'gross',
      commodity: 'comm',
      weight_lbs: 'wt',
      equipment: 'eq',
      rc_number: 'rcno',
    };
    const n = { ...vr.current };
    for (const [fk, label] of RC_LABEL) {
      const val = F[fk];
      const key = KEY[fk];
      if (val != null && val !== '' && !n[key]) {
        n[key] = String(val);
        filled.push(label);
      }
    }
    if (F.pickup_at && !n.pu) {
      const t2 = asET(F.pickup_at);
      if (t2) {
        n.pu = t2;
        filled.push('pickup');
      }
    }
    if (F.delivery_at && !n.dl) {
      const t2 = asET(F.delivery_at);
      if (t2) {
        n.dl = t2;
        filled.push('delivery');
      }
    }
    if (F.notes && !n.notes) {
      n.notes = F.notes;
      filled.push('notes');
    }
    setV(n);
    const tNow = ts.find((t) => t.id === n.truck) || truck;
    const c = tNow && tNow._a.carrier;
    const cname = (c && c.name) || '';
    const cmc = c ? String(c.mc || '') : '';
    const named = F.carrier_named ? String(F.carrier_named) : '';
    const mcOnRc = String(F.carrier_mc || '');
    const mismatch = !!(
      (named && cname && !named.toLowerCase().includes(cname.toLowerCase().split(' ')[0])) ||
      (mcOnRc && cmc && mcOnRc.replace(/\D/g, '') !== cmc.replace(/\D/g, ''))
    );
    setRc({ st: 'ok', conf: String(r.confidence || ''), filled, named, mcOnRc, mismatch, cname, cmc, stops: Number(F.stops || 0), warnings: r.warnings || [] });
  };
  // the $/mile box (calc :1180)
  const m = Number(v.miles);
  const g = Number(v.gross);
  const min = minFor(truck);
  let rpmTone: 'ok' | 'warn' | null = null;
  let rpmText = 'Enter miles + gross to see $/mile.';
  if (m > 0 && g > 0) {
    const r = g / m;
    rpmTone = min != null && r < min ? 'warn' : 'ok';
    rpmText =
      '$' +
      r.toFixed(2) +
      ' per loaded mile' +
      (min != null
        ? r < min
          ? ' — BELOW the floor of $' + min.toFixed(2) + '. You can log it; LoadBoot needs a written reason to approve.'
          : ' — above the $' + min.toFixed(2) + ' floor'
        : '') +
      (Number(v.dh) > 0 ? ' · all-in $' + (g / (m + Number(v.dh))).toFixed(2) + '/mi' : '');
  }
  const estimate = () => {
    const rm = estimateMiles(v.org, v.dst);
    if (rm) setV((o) => ({ ...o, miles: String(rm) }));
    else toast('Could not estimate — use "City, ST" for both.', 'urgent');
  };
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const t = truck;
      if (!v.pu) throw new Error('Pickup time is required — LoadBoot cannot approve a load without it.');
      const wcap = t && t.payload_lbs != null ? Number(t.payload_lbs) : null;
      if (wcap && Number(v.wt) > wcap) throw new Error('Weight ' + num(v.wt) + ' lb is over the truck payload of ' + num(wcap) + ' lb.');
      const up = rcFile ? await uploadDocument(rcFile, 'rate_confirmation') : null;
      const pp: Record<string, unknown> = {
        carrier_org_id: t._a.carrier_org_id,
        truck_id: t.id,
        broker: v.broker.trim(),
        broker_mc: v.bmc,
        broker_rep: v.rep,
        broker_phone: v.bphone,
        broker_email: v.bemail,
        origin: v.org.trim(),
        destination: v.dst.trim(),
        pickup_at: fromET(v.pu),
        delivery_at: fromET(v.dl),
        miles: v.miles || null,
        deadhead: v.dh || null,
        gross: v.gross,
        commodity: v.comm,
        weight_lbs: v.wt || null,
        equipment: v.eq || t.equipment,
        rc_number: v.rcno,
        rc_doc_path: up && up.path,
        rc_doc_name: up && up.fileName,
        notes: v.notes,
        source: 'external',
      };
      const st = stopsValue(rows);
      if (st) pp.stops = st;
      const r = await logBooking(pp);
      if (r && r.availability_warning) toast(r.availability_warning, 'urgent'); // bl_disp_0555
      if (r && r.error) throw new Error(r.error);
      liveSend('booking_created', { booking: r.id });
      onClose();
      toast(r.status === 'rc_received' ? 'Logged — RC sent to LoadBoot for approval' : 'Logged — attach the RC as soon as you have it', 'success');
      if (Array.isArray(r.warnings) && r.warnings.length) toast('⚠ ' + r.warnings.join(' · '), 'urgent');
      await load();
    } catch (e) {
      setErr(errOf(e));
      setBusy(false);
    }
  };
  const tOpts: [string, string][] = ts.map((t) => [t.id, ((t._a.carrier && t._a.carrier.name) || '') + ' · Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || '')]);
  const num1 = { keyboardType: 'number-pad' as const };
  return (
    <Sheet title="Log a booking" onClose={onClose}>
      <T tone={x.ink3}>
        Log it the moment the broker confirms. Attach the RC first — the fields below fill themselves from it (verify every one). LoadBoot approves from the RC; the driver only
        moves after approval. All times are Eastern.
      </T>
      <Lbl k="Truck">
        <Select title="Truck" value={v.truck} options={tOpts} onChange={f('truck')} />
      </Lbl>
      <Lbl k="Rate confirmation (PDF / photo) — attach first, the form fills itself">
        <FilePick file={rcFile} onPick={onRc} label="the rate confirmation" />
      </Lbl>
      {rc ? (
        rc.st === 'reading' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ic name="search" size={14} color={x.ink3} />
            <T tone={x.ink3}>Reading the rate confirmation…</T>
          </View>
        ) : rc.st === 'fail' ? (
          <T tone={x.ink3}>Could not read this file automatically — fill in the fields by hand.</T>
        ) : (
          <Note tone={rc.mismatch ? 'warn' : rc.conf === 'high' ? 'ok' : 'warn'}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ paddingTop: 3 }}>
                <Ic name="check" size={14} color={rc.mismatch || rc.conf !== 'high' ? x.warn : x.ok} />
              </View>
              <T style={{ flex: 1 }}>
                {'Read from the RC (' +
                  rc.conf +
                  ' confidence): ' +
                  (rc.filled.length ? rc.filled.join(', ') : 'nothing new') +
                  '. Check every field against the document before saving. Times are taken as Eastern.'}
              </T>
            </View>
            {rc.named ? <T>{'Carrier named on the RC: ' + rc.named + (rc.mcOnRc ? ' · MC ' + rc.mcOnRc : '')}</T> : null}
            {rc.mismatch ? (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <View style={{ paddingTop: 3 }}>
                  <Ic name="alert" size={14} color={x.warn} />
                </View>
                <T bold style={{ flex: 1 }}>
                  {'This RC does not look like it is made out to ' +
                    rc.cname +
                    (rc.cmc ? ' (MC ' + rc.cmc + ')' : '') +
                    '. A load booked under another MC cannot be approved — get the broker to re-issue it.'}
                </T>
              </View>
            ) : null}
            {rc.stops > 2 ? <T>{'Multi-stop load: ' + rc.stops + ' stops — add them under Stops below.'}</T> : null}
            {rc.warnings.length ? <T>{'Check: ' + rc.warnings.join(' · ')}</T> : null}
          </Note>
        )
      ) : null}
      <Lbl k="Broker *">
        <Field value={v.broker} onChangeText={f('broker')} onBlur={() => pickBroker(v.broker)} placeholder="e.g. TQL" />
        {sugg.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
      <Lbl k="Broker MC">
        <Field value={v.bmc} onChangeText={f('bmc')} placeholder="MC #" />
      </Lbl>
      <Lbl k="Rep">
        <Field value={v.rep} onChangeText={f('rep')} placeholder="rep name" />
      </Lbl>
      <Lbl k="Rep phone">
        <Field value={v.bphone} onChangeText={f('bphone')} placeholder="phone" keyboardType="phone-pad" />
      </Lbl>
      <Lbl k="Rep email">
        <Field value={v.bemail} onChangeText={f('bemail')} placeholder="email" keyboardType="email-address" autoCapitalize="none" />
      </Lbl>
      <Lbl k="Origin *">
        <Field value={v.org} onChangeText={f('org')} placeholder="City, ST" />
      </Lbl>
      <Lbl k="Destination *">
        <Field value={v.dst} onChangeText={f('dst')} placeholder="City, ST" />
      </Lbl>
      <Lbl k="Pickup (ET) *">
        <EtField value={v.pu} onChange={f('pu')} label="Pickup" />
      </Lbl>
      <Lbl k="Delivery (ET)">
        <EtField value={v.dl} onChange={f('dl')} label="Delivery" />
      </Lbl>
      <Lbl k="Loaded miles">
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field value={v.miles} onChangeText={f('miles')} placeholder="loaded miles" {...num1} />
          </View>
          <CpBtn title="Estimate" ghost size="sm" onPress={estimate} style={{ minHeight: 46 }} />
        </View>
      </Lbl>
      <Lbl k="Deadhead miles">
        <Field value={v.dh} onChangeText={f('dh')} placeholder="deadhead miles" {...num1} />
      </Lbl>
      <Lbl k="Gross rate $ *">
        <Field value={v.gross} onChangeText={f('gross')} placeholder="total $" keyboardType="decimal-pad" />
      </Lbl>
      <Lbl k="Commodity">
        <Field value={v.comm} onChangeText={f('comm')} placeholder="commodity" />
      </Lbl>
      <Lbl k="Weight (lb)">
        <Field value={v.wt} onChangeText={f('wt')} placeholder="lbs" {...num1} />
      </Lbl>
      <Lbl k="Equipment as booked">
        <Field value={v.eq} onChangeText={f('eq')} placeholder="equipment as booked (e.g. 26ft box, liftgate)" />
      </Lbl>
      <Lbl k="RC number">
        <Field value={v.rcno} onChangeText={f('rcno')} placeholder="RC / load #" />
      </Lbl>
      <Lbl k="Stops (multi-stop loads only)">
        <StopsEditor rows={rows} setRows={setRows} defaults={() => ({ origin: v.org, destination: v.dst, pu: v.pu, dl: v.dl })} />
      </Lbl>
      <Lbl k="Notes">
        <Field
          value={v.notes}
          onChangeText={f('notes')}
          placeholder="special instructions, appointment info, pallet count…"
          multiline
          style={{ height: undefined, minHeight: 68, textAlignVertical: 'top', paddingTop: 12 }}
        />
      </Lbl>
      {rpmTone ? (
        <Note tone={rpmTone}>
          <T>{rpmText}</T>
        </Note>
      ) : (
        <T tone={x.ink3}>{rpmText}</T>
      )}
      <ErrLine msg={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Cancel" ghost onPress={onClose} style={{ flex: 1 }} />
        <CpBtn title="Save booking" disabled={busy} onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}
