// The dispatcher workspace's data and pure rules (app/agent/dispatcher-workspace.js :15-135, :526-548, :599-656,
// app/shared/dispatcher-rules.js). Every list comes from dispatcher_workspace_feed (scoped on the server); this
// file only formats and orders what the feed sends. Every time shown is US Eastern with " ET".
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { rpc } from './carrier';
import type { Picked } from './documents';
import { ENV } from './env';
import { supabase } from './supabase';
import { geo, roadMiles } from './us-geo';
import { peekRpc, rpcCached } from './rcache';

export type Feed = Record<string, any> & {
  error?: string;
  now?: string;
  profile?: Record<string, any>;
  kpi?: Record<string, any>;
  commission?: Record<string, any>;
  rules?: Record<string, any>;
  assignments?: Asg[];
  bookings?: Bk[];
};
export type Asg = Record<string, any>;
export type Bk = Record<string, any>;
export type Truck = Record<string, any> & { _a: Asg };

export const peekFeed = () => peekRpc<Feed>('dispatcher_workspace_feed', {});
export const loadFeed = () => rpcCached<Feed>('dispatcher_workspace_feed', {});
export const setAvailability = (truck: string, p: Record<string, unknown>) => rpc<any>('dispatcher_set_availability', { p_truck: truck, p });
export const trialFeedback = (kind: string, mood: string | null, note: string | null) => rpc<any>('disp_trial_feedback', { p_kind: kind, p_mood: mood, p_note: note });
export const demoOrgs = () => rpc<any>('cc_session_demo_state', { p_org: null });

// ---------------------------------------------------------------- formatters (:91-95)
export const money = (v: any) => {
  const n = Number(v || 0);
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
};
export const num = (v: any) => (v == null || v === '' ? '—' : Number(v).toLocaleString('en-US'));
export const yn = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : '—');
export const inches = (v: any) => (v == null ? '—' : v + '"');
export const ftin = (v: any) => {
  if (v == null) return '—';
  const f = Math.floor(v / 12),
    i = v % 12;
  return f + "'" + (i ? ' ' + i + '"' : '');
};

// ---------------------------------------------------------------- time (:98-134)
export const ET = 'America/New_York';
export const PKT = 'Asia/Karachi';
export function partsIn(d: Date, tz: string) {
  const o: Record<string, number> = {};
  new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(d)
    .forEach((p) => {
      if (p.type !== 'literal') o[p.type] = Number(p.value);
    });
  if (o.hour === 24) o.hour = 0;
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}
const p2 = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DDTHH:MM in ET (the value of a date-time field) */
export function dtET(v?: string | null) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(+d)) return '';
  const q = partsIn(d, ET);
  return q.year + '-' + p2(q.month) + '-' + p2(q.day) + 'T' + p2(q.hour) + ':' + p2(q.minute);
}
/** YYYY-MM-DDTHH:MM typed as ET → UTC ISO (two passes for DST); null when empty or malformed */
export function fromET(s?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(s || ''));
  if (!m) return null;
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let t = want;
  for (let i = 0; i < 2; i++) {
    const q = partsIn(new Date(t), ET);
    const seen = Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute);
    t += want - seen;
  }
  return new Date(t).toISOString();
}
export function dateET(d: Date) {
  const q = partsIn(d, ET);
  return q.year + '-' + p2(q.month) + '-' + p2(q.day);
}
const fmt = (v: any, o: Intl.DateTimeFormatOptions) => {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(+d)) return String(v);
  return d.toLocaleString('en-US', { timeZone: ET, ...o }) + ' ET';
};
export const when = (v: any) => fmt(v, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const whenDay = (v: any) => fmt(v, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const clock = (tz: string) => new Date().toLocaleString('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit' });
export function ago(v: any) {
  if (!v) return '';
  const m = Math.round((Date.now() - new Date(v).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 48) return h + ' h ago';
  return Math.round(h / 24) + ' d ago';
}
/** epoch ms of 06:00 ET today */
export function sixAmET() {
  const q = partsIn(new Date(), ET);
  return new Date(fromET(q.year + '-' + p2(q.month) + '-' + p2(q.day) + 'T06:00')!).getTime();
}
/** "Dec 12" in the device's own zone (the one helper the web does not force to ET); a bare date is read at 12:00 */
export function dwDay(s?: string | null) {
  if (!s) return '?';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T12:00:00' : s);
  return isNaN(+d) ? String(s) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ---------------------------------------------------------------- statuses (:125-133)
export const STATUS: Record<string, [string, string]> = {
  pending_rc: ['Awaiting RC', 'gold'],
  rc_received: ['RC in — awaiting LoadBoot approval', 'link'],
  approved: ['Approved — dispatch the driver', 'ok'],
  dispatched: ['Dispatched', 'ok'],
  picked_up: ['Picked up · in transit', 'ok'],
  delivered: ['Delivered', 'pale'],
  invoiced: ['Invoiced', 'pale'],
  paid: ['Paid', 'pale'],
  cancelled: ['Cancelled', 'ink3'],
  rejected: ['Not approved', 'danger'],
};
export const OPEN = ['pending_rc', 'rc_received', 'approved', 'dispatched', 'picked_up'];
export const MOVING = ['approved', 'dispatched', 'picked_up'];
export const DONE = ['delivered', 'invoiced', 'paid', 'cancelled', 'rejected'];

// ---------------------------------------------------------------- accessors (:532-548)
export const A = (f: Feed | null | undefined): Asg[] => (f && f.assignments) || [];
export const B = (f: Feed | null | undefined): Bk[] => (f && f.bookings) || [];
export const trucksAll = (f: Feed | null | undefined): Truck[] => A(f).flatMap((a) => (a.trucks || []).map((t: any) => ({ ...t, _a: a })));
export const activeFor = (f: Feed | null | undefined, truckId: string) => B(f).filter((b) => b.truck_id === truckId && OPEN.includes(b.status));
export const minFor = (t: Truck): number | null =>
  t.effective_min_rpm != null ? Number(t.effective_min_rpm) : t.min_rpm != null ? Number(t.min_rpm) : t._a?.carrier?.min_rpm != null ? Number(t._a.carrier.min_rpm) : null;
export const rulesMode = (f: Feed | null | undefined) => (f && f.rules && f.rules.availability_gate_mode) || 'warn';
export const gated = (a: Asg) => !!(a.availability && a.availability.blocked);
export const GATE_MSG = 'Carrier has not posted availability — nothing to work until they do.';
export const cname = (a: Asg) => (a.carrier && a.carrier.name) || 'Carrier';

// ---------------------------------------------------------------- dispatcher-rules.js
export const BALL_LABEL: Record<string, string> = {
  carrier: 'Waiting on the carrier',
  dispatcher: 'Your move',
  broker: 'Waiting on the broker',
  loadboot: 'Waiting on LoadBoot',
  driver: 'Driver moving',
  done: 'Done',
  closed: 'Closed',
};
const INTRO_WORD: Record<string, string> = {
  connected: 'connected',
  short: 'picked up, ended in seconds',
  voicemail: 'voicemail',
  no_answer: 'no answer',
  busy: 'line busy',
  declined: 'declined',
  bad_number: 'number not reachable',
};
export function introLastText(l: any) {
  if (!l || !l.result) return '';
  const at = l.at ? new Date(l.at).toLocaleString('en-US', { timeZone: ET, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : '';
  return 'last try ' + at + ': ' + (INTRO_WORD[l.result] || l.result) + (l.tries > 1 ? ' · ' + l.tries + ' tries' : '');
}

// ---------------------------------------------------------------- the work queue (:599-656)
export type QItem = { icon: string; title: string; sub: string; go: string; id?: string; hot?: boolean };
export function queue(f: Feed): QItem[] {
  const out: QItem[] = [];
  const now = f.now ? new Date(f.now).getTime() : Date.now();
  const six = sixAmET();
  const pr = f.profile || {};
  if (pr.trial_end) {
    const end = new Date(pr.trial_end + 'T23:59:59').getTime();
    const days = Math.ceil((end - now) / 86400000);
    if (days >= 0)
      out.push({
        icon: 'rocket',
        hot: days <= 2,
        title: 'Trial: ' + days + ' day' + (days === 1 ? '' : 's') + ' left (ends ' + pr.trial_end + ')',
        sub: 'Commission ' + (pr.commission_pct || 0) + '% of gross on every load delivered during the trial. My KPIs shows what LoadBoot reviews.',
        go: 'kpis',
      });
  }
  for (const a of A(f)) {
    const name = cname(a);
    if (a.flagged_at) {
      const fs = a.flag_stats || {};
      out.push({
        icon: 'alert',
        title: name + ' is unreachable — we e-mailed them',
        sub:
          'They did not answer ' +
          (fs.attempts || 'your') +
          ' calls' +
          (fs.days ? ' over ' + fs.days + ' days' : '') +
          '. Keep one attempt a day from your LoadBoot line and log it. Loads and RCs are not held against you while they are unreachable, and these days are paused in your trial.',
        go: 'messages',
        id: a.id,
      });
    }
    const ack = a.ack_state || (a.carrier_ack_at ? 'confirmed' : 'pending');
    if (ack === 'pending')
      out.push({
        icon: 'building',
        title: name + ' has not confirmed you yet',
        sub: 'The owner got the intro e-mail and sees a card in their portal. Introduce yourself in Messages and in the WhatsApp group so they tap it today.',
        go: 'messages',
        id: a.id,
      });
    const lm = a.last_message;
    if (lm && lm.role !== 'dispatcher' && Number(a.unread || 0) > 0)
      out.push({ icon: 'chat', hot: true, title: a.unread + ' unread from ' + (lm.role === 'carrier' ? name : 'LoadBoot'), sub: lm.body || '', go: 'messages', id: a.id });
  }
  for (const t of trucksAll(f)) {
    const lab = cname(t._a) + ' · Unit ' + (t.unit_no || '?') + ' (' + (t.equipment || 'truck') + ')';
    const av = t.availability || {};
    const act = B(f).filter((b) => b.truck_id === t.id && MOVING.includes(b.status));
    if (!act.length && (av.status || 'empty') === 'empty')
      out.push({
        icon: 'search',
        hot: true,
        title: 'Find a load — ' + lab,
        sub:
          (av.empty_location ? 'Empty at ' + av.empty_location + (av.empty_at ? ' from ' + when(av.empty_at) : '') : 'Location not set — update availability') +
          (av.must_be_home_by ? ' · home by ' + whenDay(av.must_be_home_by) : ''),
        go: 'board',
        id: t._a.id,
      });
    if (!av.updated_at)
      out.push({
        icon: 'pin',
        hot: true,
        title: 'Availability not set — ' + lab,
        sub: 'Brokers ask "where is the truck and when is it empty?" — set it before you call anyone.',
        go: 'trucks',
        id: t.id + '/availability',
      });
    else if (new Date(av.updated_at).getTime() < six && now > six + 2 * 3600000 && av.updated_by_role !== 'eld')
      out.push({
        icon: 'pin',
        title: 'Daily availability line is due — ' + lab,
        sub:
          'Last update ' +
          ago(av.updated_at) +
          ' by ' +
          (av.updated_by_role || '?') +
          '. Ask in the group ("Truck where? Empty since? Home by? Hours OK?") and put the answer in Trucks.',
        go: 'trucks',
        id: t.id + '/availability',
      });
    if (av.must_be_home_by) {
      const h = (new Date(av.must_be_home_by).getTime() - now) / 3600000;
      if (h > 0 && h < 48)
        out.push({
          icon: 'home',
          hot: h < 24,
          title: 'Home-time deadline in ' + Math.round(h) + ' h — ' + lab,
          sub: 'Every load from here must land the truck at ' + (av.home_location || 'home') + ' by ' + whenDay(av.must_be_home_by) + '.',
          go: 'trucks',
          id: t.id,
        });
    }
    if (av.hos_drive_left_h != null && Number(av.hos_drive_left_h) < 3 && act.length)
      out.push({
        icon: 'clock',
        hot: true,
        title: 'HOS: only ' + av.hos_drive_left_h + ' h drive left — ' + lab,
        sub: 'Plan the next stop around a reset.' + (av.hos_note ? ' (' + av.hos_note + ')' : ''),
        go: 'trucks',
        id: t.id,
      });
    if (av.status === 'maintenance' || av.status === 'off')
      out.push({ icon: 'alert', title: 'Truck is ' + av.status.toUpperCase() + ' — ' + lab, sub: 'Do not book it. Check with the owner when it is back.', go: 'trucks', id: t.id });
  }
  for (const b of B(f)) {
    const lane = (b.origin || '?') + ' → ' + (b.destination || '?');
    const go = { go: 'bookings', id: b.id };
    if (b.status === 'pending_rc')
      out.push({
        icon: 'doc',
        hot: true,
        title: 'Attach the rate confirmation — ' + lane,
        sub: 'LoadBoot cannot approve, and the driver cannot move, until the RC is on file.',
        ...go,
      });
    if (b.status === 'rc_received')
      out.push({
        icon: 'clock',
        title: 'Waiting for LoadBoot approval — ' + lane + (b.rc_received_at ? ' (' + ago(b.rc_received_at) + ')' : ''),
        sub: b.below_min ? 'Below the carrier’s minimum rate — LoadBoot needs a reason to approve. Expect a question.' : 'Usually minutes. Message LoadBoot if pickup is close.',
        ...go,
      });
    if (b.status === 'approved')
      out.push({
        icon: 'truck',
        hot: true,
        title: 'Approved — dispatch the driver — ' + lane,
        sub: (b.carrier_ack ? b.carrier_ack + '. ' : '') + 'Post pickup details in the group, then mark Dispatched.',
        ...go,
      });
    if (MOVING.includes(b.status) && b.status !== 'picked_up' && b.pickup_at && new Date(b.pickup_at).getTime() < now)
      out.push({
        icon: 'alert',
        hot: true,
        title: 'Pickup time passed — ' + lane,
        sub: 'Pickup was ' + when(b.pickup_at) + '. Mark Picked up, or log an exception and tell the broker.',
        ...go,
      });
    if (b.status === 'dispatched' || b.status === 'picked_up') {
      const last = b.last_event_at || b.updated_at;
      const h = (now - new Date(last).getTime()) / 3600000;
      if (h >= 4)
        out.push({
          icon: 'phone',
          hot: h >= 8,
          title: 'Check call due (' + Math.round(h) + ' h since last update) — ' + lane,
          sub: 'Log location + ETA. Brokers expect an update every 4 hours.',
          ...go,
        });
      if (b.delivery_at && new Date(b.delivery_at).getTime() < now)
        out.push({ icon: 'alert', hot: true, title: 'Delivery time passed — ' + lane, sub: 'Mark delivered with the POD, or log an exception.', ...go });
    }
    if (b.status === 'delivered' && b.trip_id && !Number(b.pod_count))
      out.push({
        icon: 'doc',
        title: 'POD missing — ' + lane,
        sub: 'Delivered but no POD photo on the trip. The carrier cannot invoice without it — ask the driver in the group.',
        ...go,
      });
    if (b.carrier_ack && /PROBLEM/.test(b.carrier_ack) && MOVING.includes(b.status))
      out.push({ icon: 'alert', hot: true, title: 'Carrier flagged a problem — ' + lane, sub: b.carrier_ack, ...go });
  }
  // hot first, otherwise the order above (a stable sort)
  return out
    .map((q, i) => [q, i] as const)
    .sort((x, y) => Number(!!y[0].hot) - Number(!!x[0].hot) || x[1] - y[1])
    .map((x) => x[0]);
}

// ---------------------------------------------------------------- carrier work sheet (app/agent/carrier-fill.js)
export const carrierGaps = (asg: string) => rpc<any>('dispatcher_carrier_gaps', { p_assignment: asg });
export const carrierFill = (asg: string, tbl: string, field: string, value: unknown, truck: string | null) =>
  rpc<any>('dispatcher_carrier_fill', { p_assignment: asg, p_tbl: tbl, p_field: field, p_value: value, p_truck: truck || null });
export const fieldSuggest = (asg: string, tbl: string, field: string, value: unknown, reason: string, truck: string | null) =>
  rpc<any>('dispatcher_field_suggest', { p_assignment: asg, p_tbl: tbl, p_field: field, p_value: value, p_reason: reason, p_truck: truck ?? null });
export const fieldSuggestions = (asg: string) => rpc<any>('dispatcher_field_suggestions', { p_assignment: asg });

// ---------------------------------------------------------------- the carrier's preference tiles (app/shared/ui/prefs-card.js FIELDS)
// label text = the work sheet's catalog labels (carrier-fill.js MAP.prefs) — do not rename
const HOME_TIME: Record<string, string> = {
  daily: 'Home daily',
  weekly: 'Home weekly',
  biweekly: 'Every 2 weeks',
  '2_weeks': 'Every 2 weeks',
  flexible: 'Flexible',
  otr: 'OTR — out as long as it pays',
  local: 'Local — home every night',
  regional_daily: 'Regional, home daily',
  weekends: 'Home on weekends',
};
const ROUND: Record<string, string> = { any: 'One-way is fine', prefer: 'Round trips preferred', only: 'Round trips only' };
const LOAD: Record<string, string> = { full: 'Full truckload', partial: 'Partials', both: 'Full or partial' };
const HAUL: Record<string, string> = { local: 'Local (≤250 mi)', regional: 'Regional (250–800 mi)', otr: 'OTR (800+ mi)' };
const pm = (v: any) => (v == null || v === '' ? null : '$' + Number(v).toFixed(2));
const pn = (v: any) => (v == null || v === '' ? null : Number(v).toLocaleString('en-US'));
const pa = (v: any, map?: Record<string, string>) => (Array.isArray(v) && v.length ? v.map((x) => (map && map[String(x).toLowerCase()]) || x).join(', ') : null);
const pyn = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : null);
export const PREF_FIELDS: [string, string, (p: Record<string, any>) => string | null][] = [
  [
    'min_rpm',
    'Rate floor',
    (p) =>
      pm(p.min_rpm) ? pm(p.min_rpm) + '/mi' + (p.min_rpm_basis ? ' (' + p.min_rpm_basis + ' miles)' : '') : p.min_total_rate != null ? pm(p.min_total_rate) + ' minimum' : null,
  ],
  ['target_rpm', 'Target rate', (p) => (pm(p.target_rpm) ? pm(p.target_rpm) + '/mi' : null)],
  ['cost_per_mile', 'Cost per mile', (p) => (pm(p.cost_per_mile) ? pm(p.cost_per_mile) + '/mi' : null)],
  ['preferred_equipment', 'Equipment', (p) => pa(p.preferred_equipment)],
  ['haul_types', 'Haul type', (p) => pa(p.haul_types, HAUL)],
  ['home_base', 'Home base', (p) => p.home_base || null],
  ['operating_radius_miles', 'Operating radius', (p) => (pn(p.operating_radius_miles) ? pn(p.operating_radius_miles) + ' mi' : null)],
  ['max_deadhead_miles', 'Max deadhead', (p) => (pn(p.max_deadhead_miles) ? pn(p.max_deadhead_miles) + ' mi' : null)],
  ['preferred_lanes', 'Preferred lanes', (p) => pa(p.preferred_lanes)],
  ['avoid_states', 'Avoid states', (p) => pa(p.avoid_states)],
  ['home_time', 'Home time', (p) => (p.home_time ? HOME_TIME[p.home_time] || p.home_time : null)],
  ['round_trip_pref', 'Round trips', (p) => (p.round_trip_pref ? ROUND[p.round_trip_pref] || p.round_trip_pref : null)],
  ['weekend_ok', 'Weekends', (p) => pyn(p.weekend_ok)],
  ['min_notice_hours', 'Notice needed', (p) => (p.min_notice_hours != null && p.min_notice_hours !== '' ? p.min_notice_hours + ' h' : null)],
  ['_trip', 'Trip length', (p) => (p.min_trip_miles != null || p.max_trip_miles != null ? (pn(p.min_trip_miles) || '0') + ' – ' + (pn(p.max_trip_miles) || '∞') + ' mi' : null)],
  ['max_weight_lbs', 'Max weight', (p) => (pn(p.max_weight_lbs) ? pn(p.max_weight_lbs) + ' lb' : null)],
  ['load_size', 'Load size', (p) => (p.load_size ? LOAD[p.load_size] || p.load_size : null)],
  ['hazmat', 'Hazmat', (p) => pyn(p.hazmat)],
  ['team_drivers', 'Team drivers', (p) => pyn(p.team_drivers)],
  ['services', 'Services', (p) => pa(p.services)],
  ['facility_likes', 'Likes', (p) => pa(p.facility_likes)],
  ['facility_dislikes', 'Avoids', (p) => pa(p.facility_dislikes)],
];

// ---------------------------------------------------------------- bookings, brokers, trip (app/shared/api.js :599-709)
export const logBooking = (p: Record<string, unknown>) => rpc<any>('dispatcher_log_booking', { p: p ?? {} });
export const bookingUpdate = (id: string, p: Record<string, unknown>) => rpc<any>('dispatcher_booking_update', { p_id: id, p: p ?? {} });
export const bookingEvent = (booking: string, kind: string, note?: string | null, location?: string | null, eta?: string | null) =>
  rpc<any>('dispatcher_booking_event', { p_booking: booking, p_kind: kind, p_note: note ?? null, p_location: location ?? null, p_eta: eta ?? null });
export const bookingTimeline = (booking: string) => rpc<any>('dispatcher_booking_timeline', { p_booking: booking });
export const brokerUpsert = (p: Record<string, unknown>) => rpc<any>('dispatcher_broker_upsert', { p: p ?? {} });
export const brokerDelete = (id: string) => rpc<any>('dispatcher_broker_delete', { p_id: id });
export const tripRead = (org: string, trip: string) => rpc<any>('dispatcher_trip', { p_org: org, p_trip: trip });
export const tripAction = (org: string, trip: string, action: string, p: Record<string, unknown>) =>
  rpc<any>('dispatcher_trip_action', { p_org: org, p_trip: trip, p_action: action, p: p ?? {} });

/** signedDocumentUrl(path, 600) (shared/storage.js :137) — a 10-minute link to a stored file */
export async function docUrl(path: string) {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 600);
  if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not open the file.');
  return data.signedUrl;
}

/** "Estimate" (:1188): road miles between two "City, ST" places (the web passes the typed text straight in and never gets a number) */
export const estimateMiles = (a: string, b: string) => roadMiles(geo(a), geo(b));

/** the text that goes to the carrier's WhatsApp group (dispatchMessage :1001) */
export function dispatchMessage(b: Bk, t?: Truck | null) {
  const stops: any[] =
    Array.isArray(b.stops) && b.stops.length
      ? b.stops
      : [
          { kind: 'pickup', location: b.origin, at: b.pickup_at },
          { kind: 'delivery', location: b.destination, at: b.delivery_at },
        ];
  const L = [
    'LOAD — ' + b.origin + ' → ' + b.destination + (t ? ' · Unit ' + (t.unit_no || '?') : ''),
    'Broker: ' + b.broker + (b.broker_mc ? ' (MC ' + b.broker_mc + ')' : '') + (b.broker_phone ? ' · ' + b.broker_phone : ''),
    'Rate: ' + money(b.gross) + (b.miles ? ' · ' + num(b.miles) + ' mi' : '') + (b.rc_number ? ' · RC # ' + b.rc_number : ''),
  ];
  stops.forEach((s, i) =>
    L.push(
      i +
        1 +
        '. ' +
        String(s.kind || (i === 0 ? 'pickup' : 'delivery')).toUpperCase() +
        ': ' +
        (s.location || '') +
        (s.at ? ' · ' + whenDay(s.at) : '') +
        (s.note ? ' · ' + s.note : ''),
    ),
  );
  if (b.commodity || b.weight_lbs) L.push('Freight: ' + [b.commodity, b.weight_lbs ? num(b.weight_lbs) + ' lb' : null].filter(Boolean).join(' · '));
  if (b.notes) L.push('Notes: ' + b.notes);
  L.push('Check calls: at pickup (BOL photo), in transit every 4 h, at delivery (POD photo) — in the group.');
  return L.join('\n');
}

/** A posted load the carrier is taking off-platform opens "Log a booking" pre-filled, once (logPrefill, :1137) */
let logPrefill: Record<string, any> | null = null;
export const setLogPrefill = (p: Record<string, any> | null) => {
  logPrefill = p;
};
export const takeLogPrefill = () => {
  const p = logPrefill;
  logPrefill = null;
  return p;
};

/** readRateCon (:68) — the rc-parse edge function reads a rate confirmation. Advisory: null on ANY failure, never blocks. */
export async function readRateCon(f: Picked): Promise<{ fields?: Record<string, any>; confidence?: string; warnings?: string[] } | null> {
  try {
    if (!f || f.size > 8 * 1024 * 1024) return null;
    const mime = f.type || 'application/pdf';
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null;
    let b64 = '';
    if (Platform.OS === 'web' && f.file) {
      const u8 = new Uint8Array(await f.file.arrayBuffer());
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      b64 = btoa(s);
    } else b64 = await new File(f.uri).base64();
    if (!b64) return null;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return null;
    const ctrl = new AbortController();
    const tm = setTimeout(() => ctrl.abort(), 60000);
    try {
      const r = await fetch(ENV.supabaseUrl + '/functions/v1/rc-parse', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ mime, data_b64: b64 }),
      });
      const j: any = await r.json().catch(() => null);
      return j && j.ok ? j : null;
    } finally {
      clearTimeout(tm);
    }
  } catch {
    return null;
  }
}

// bl_disp_0554 — "City, ST" with a US state / DC / PR / Canadian province (cityST :32; app_private.disp_city_st)
const DISP_STATES = new Set(
  'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR AB BC MB NB NL NS NT NU ON PE QC SK YT'.split(
    ' ',
  ),
);
export function cityST(v: unknown) {
  const s = String(v || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[ ,]+(USA|US|United States|Canada|CAN)\.?$/i, '')
    .replace(/[ ,]+\d{5}(-\d{4})?$/, '')
    .replace(/[ ,]+[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/, '');
  const m = s.match(/^(.+?)[ ,]+([A-Za-z]{2})\.?$/);
  if (!m) return null;
  let city = m[1].replace(/^[ ,]+|[ ,]+$/g, '');
  const st = m[2].toUpperCase();
  if (!DISP_STATES.has(st) || !/^\p{L}[\p{L} .'-]{1,39}$/u.test(city)) return null;
  if (city === city.toLowerCase() || city === city.toUpperCase()) city = city.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return city + ', ' + st;
}

// ---------------------------------------------------------------- the Board tab (shared/api.js :680-698)
export const boardRead = (org: string, limit?: number) => rpc<any>('dispatcher_board', { p_org: org, p_limit: limit ?? 20 });
export const loadDetail = (org: string, load: string) => rpc<any>('dispatcher_load_detail', { p_org: org, p_load: load });
export const requestBook = (org: string, load: string, note?: string | null) => rpc<any>('dispatcher_request_book', { p_org: org, p_load: load, p_note: note ?? null });
export const postTruck = (org: string, p: Record<string, unknown>) => rpc<any>('dispatcher_post_truck', { p_org: org, p: p ?? {} });
export const postLoad = (org: string, p: Record<string, unknown>) => rpc<any>('dispatcher_post_load', { p_org: org, p: p ?? {} });
export const updateLoad = (load: string, p: Record<string, unknown>) => rpc<any>('dispatcher_update_load', { p_load: load, p: p ?? {} });
export const withdrawLoad = (load: string, reason?: string | null) => rpc<any>('dispatcher_withdraw_load', { p_load: load, p_reason: reason ?? null });
export const myPosts = (org: string | null, limit?: number) => rpc<any>('dispatcher_my_posts', { p_org: org ?? null, p_limit: limit ?? 100 });
export const brokerScreen = (mc: string) => rpc<any>('dispatcher_broker_screen', { p_mc: mc });
export const updatePosting = (org: string, id: string, action: string) => rpc<any>('dispatcher_update_posting', { p_org: org, p_id: id, p_action: action });
export const postingMatches = (org: string, id: string) => rpc<any>('dispatcher_posting_matches', { p_org: org, p_id: id });

// ---------------------------------------------------------------- dispatcher-post-quality.js (1:1)
const CITY_ST = /^[^,]{2,},\s*[A-Za-z]{2}\b/;
export type Miss = { label: string; level: 'high' | 'low'; why?: string };
/** postMissing(p) — fields the dispatcher left out of a load post; `high` = the carrier cannot judge the load without it */
export function postMissing(p: Record<string, any>): Miss[] {
  const d = (p && p.details) || {};
  const out: Miss[] = [];
  const add = (label: string, level: 'high' | 'low', why?: string) => out.push({ label, level, why });
  if (!CITY_ST.test(String(p.origin || '').trim())) add('Origin as "City, ST"', 'high', 'Origin reads "' + (p.origin || '—') + '" — the carrier cannot place it on a map.');
  if (!CITY_ST.test(String(p.destination || '').trim())) add('Destination as "City, ST"', 'high', 'Destination reads "' + (p.destination || '—') + '".');
  if (!(Number(p.miles) > 0)) add('Loaded miles', 'high', 'No miles → no $/mile, and the carrier’s floor rate was not checked.');
  if (!String(d.broker_mc || '').trim()) add('Broker MC', 'high', 'No MC → the broker was not screened on FMCSA.');
  if (!String(d.broker_phone || '').trim() && !String(d.broker_email || '').trim())
    add('Broker phone / e-mail', 'low', 'For the LoadBoot record and the RC — the carrier sees it only after accepting.');
  if (!String(p.source_reference || d.board_ref || '').trim())
    add('Board load ID', 'low', 'For the LoadBoot record — finds the load again on the board; the carrier sees it only after accepting.');
  if (!String(p.pickup_window || d.pickup_window || '').trim()) add('Pickup window', 'low');
  if (!p.delivery_date && !d.delivery_date) add('Delivery date', 'low');
  if (!String(p.commodity || d.commodity || '').trim()) add('Commodity', 'low');
  if (!p.weight && !d.weight_lbs) add('Weight', 'low');
  if (!String(d.origin_zip || d.origin_full || '').trim() || !String(d.destination_zip || d.destination_full || '').trim()) add('ZIP / address', 'low');
  if (!String(p.notes || d.notes || '').trim()) add('Note to the carrier', 'low');
  return out;
}
/** postSeenLine(p, fmt) — did the carrier see it, in one sentence */
export function postSeenLine(p: Record<string, any>, f: (v: any) => string) {
  const s = (p && p.seen) || {};
  if (s.opened_at) return 'Opened' + (s.opened_by ? ' by ' + s.opened_by : '') + ' · ' + f(s.opened_at) + (s.opens > 1 ? ' · ' + s.opens + ' opens, last ' + f(s.last_opened_at) : '');
  if (s.board_at) return 'On their board since ' + f(s.board_at) + ' — not opened yet';
  if (s.notif_read_at) return 'Notification read ' + f(s.notif_read_at) + ' — not opened yet';
  return 'Not seen by the carrier yet';
}
