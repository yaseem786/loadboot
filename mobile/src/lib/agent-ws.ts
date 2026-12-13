// The dispatcher workspace's data and pure rules (app/agent/dispatcher-workspace.js :15-135, :526-548, :599-656,
// app/shared/dispatcher-rules.js). Every list comes from dispatcher_workspace_feed (scoped on the server); this
// file only formats and orders what the feed sends. Every time shown is US Eastern with " ET".
import { rpc } from './carrier';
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
