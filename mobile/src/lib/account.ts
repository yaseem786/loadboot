// Account — the data side of renderPremiumAccount() in app/carrier/account-view.js: what the page loads, the words it
// derives (role line, verification pill, rating tile), the shared Dispatch-preferences card's fields
// (app/shared/ui/prefs-card.js) and every save the page makes. Server calls and arguments are the web's.
import { rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { supabase } from '@/lib/supabase';

export type Acct = {
  health: any; comp: { requirements: any[] }; prefs: Record<string, any>; pay: any; autopay: any; trust: any; prof: Record<string, any>;
  dp: Record<string, any>; sources: Record<string, Src>; sugs: Sug[]; avatarUrl: string | null; biz: { entity_type?: string | null; business_address?: string | null };
};
export type Src = { role?: string; by_name?: string; at?: string };
export type Sug = { id: number; field: string; tbl?: string; status?: string; old_text?: string; new_text: string; reason?: string; label?: string; source?: string; suggested_by_name?: string };

const safe = <T,>(p: Promise<T>, d: T) => p.then((v) => (v == null ? d : v), () => d);

let lastAvatar: { path: string | null; url: string | null } | null = null;
const ACCT_READS: [string, Record<string, unknown>?][] = [
  ['cc_account_health', { p_org: null }], ['cc_pocket_compliance'], ['cc_pocket_get_preferences'], ['cc_my_payment_profile'], ['pay_autopay_status'],
  ['cc_my_trust_profile'], ['cc_pocket_get_profile'], ['cc_get_dispatch_prefs'], ['cc_pocket_field_sources', {}], ['cc_pocket_field_suggestions', {}],
  ['cc_my_avatar'], ['cc_my_business'],
];
/** the page from the kept answers (lib/rcache) so it opens filled; null when any read has no answer yet */
export function keptAccount(): Acct | null {
  const v = ACCT_READS.map(([n, a]) => peekRpc(n, a));
  if (v.some((x) => x === undefined)) return null;
  const [health, comp, prefs, pay, autopay, trust, prof, dp, s9, g9, a0, biz] = v as any[];
  const path = (a0 && a0.avatar_path) || null;
  return {
    health, comp: comp || { requirements: [] }, prefs: prefs || {}, pay, autopay, trust, prof: prof || {}, dp: dp || {},
    sources: sourcesMap((s9 && s9.rows) || []), sugs: ((g9 && g9.rows) || []) as Sug[], avatarUrl: lastAvatar && lastAvatar.path === path ? lastAvatar.url : null, biz: biz || {},
  };
}

/** the Promise.all at the top of renderPremiumAccount + the dispatch prefs + the prefs card's sources / suggestions + the photo */
export async function loadAccount(): Promise<Acct> {
  const [health, comp, prefs, pay, autopay, trust, prof, dp, s9, g9, a0, biz] = await Promise.all([
    safe(rpcCached('cc_account_health', { p_org: null }), null),
    safe(rpcCached('cc_pocket_compliance'), { requirements: [] }),
    safe(rpcCached('cc_pocket_get_preferences'), {}),
    safe(rpcCached('cc_my_payment_profile'), null),
    safe(rpcCached('pay_autopay_status'), null),
    safe(rpcCached('cc_my_trust_profile'), null),
    safe(rpcCached('cc_pocket_get_profile'), {}),
    safe(rpcCached('cc_get_dispatch_prefs'), {}),
    safe(rpcCached('cc_pocket_field_sources', {}), null),
    safe(rpcCached('cc_pocket_field_suggestions', {}), null),
    safe(rpcCached('cc_my_avatar'), null),
    safe(rpcCached('cc_my_business'), {}),
  ]);
  const avatarUrl = await avatarSigned(a0);
  lastAvatar = { path: (a0 && (a0 as any).avatar_path) || null, url: avatarUrl };
  return { health, comp: comp as any, prefs: prefs as any, pay, autopay, trust, prof: prof as any, dp: (dp as any) || {}, sources: sourcesMap((s9 && (s9 as any).rows) || []), sugs: ((g9 && (g9 as any).rows) || []) as Sug[], avatarUrl, biz: (biz as any) || {} };
}

/** prefsSourcesMap — carrier_field_sources rows → { field: {role, by_name, at} } for tbl = 'prefs' */
function sourcesMap(rows: any[]) {
  const m: Record<string, Src> = {};
  rows.forEach((r) => {
    if (r && (r.tbl === 'prefs' || !r.tbl) && r.field) m[r.field] = { role: r.role || r.set_by_role, by_name: r.by_name, at: r.at || r.set_at };
  });
  return m;
}

export const st = (r: any) => String((r && r.status) || '').toLowerCase();
export const IN_REVIEW = ['pending', 'in_review', 'review', 'submitted'];

/** the hero's role line: derived from the carrier's own answers, never assumed */
export function roleLabel(prof: Record<string, any>) {
  const n = Number(String((prof && prof.truck_count) || '').replace(/[^0-9]/g, ''));
  const drives = (prof && prof.owner_drives) || null;
  if (!isFinite(n) || n < 1) return null;
  if (n === 1) return drives === 'employed' ? 'Fleet owner · 1 truck' : drives ? 'Owner-operator' : 'Carrier · 1 truck';
  if (n < 10) return (drives === 'owner' || drives === 'both' ? 'Driving owner · ' : 'Small fleet · ') + n + ' trucks';
  return 'Fleet · ' + n + ' trucks';
}

export type VTone = 'red' | 'gold' | 'green' | 'blue' | 'gray';
/** the verification pill under the company name (same order of checks as the web) */
export function vpill(ov: Record<string, any>): { tone: VTone; text: string } {
  const stage = String(ov.onboarding_stage || '').toLowerCase();
  const compliant = !!ov.compliance_ok;
  const paused = String(ov.account_status || '') === 'paused';
  if (stage === 'rejected' && !paused) return { tone: 'red', text: 'ACCESS REVOKED — CONTACT SUPPORT' };
  if (paused) return { tone: 'red', text: 'PAUSED' + (ov.pause_reason ? ' — ' + String(ov.pause_reason).toUpperCase().slice(0, 60) : '') };
  if (ov.poa_required) return { tone: 'gold', text: 'ACTION REQUIRED — PLAN OF ACTION' + (ov.poa_required.factor ? ': ' + String(ov.poa_required.factor).toUpperCase().slice(0, 40) : '') };
  if (compliant && ['approved', 'active', 'completed'].includes(stage)) return { tone: 'green', text: 'VERIFIED — BOOKING OPEN' };
  if (compliant) return { tone: 'blue', text: 'DOCS VERIFIED — FINAL APPROVAL PENDING' };
  if (['', 'not_started'].includes(stage)) return { tone: 'gray', text: 'NOT SUBMITTED — START ONBOARDING' };
  return { tone: 'gold', text: 'PENDING VERIFICATION' };
}
/** 'docs_review' is the stage the Command Center sets after submit */
export const stageInReview = (ov: Record<string, any>) => ['submitted', 'docs_review', 'in_review', 'review', 'compliance_check', 'changes_requested'].includes(String(ov.onboarding_stage || '').toLowerCase());

/** The carrier has finished the onboarding steps: submitted for review, approved, or documents verified. */
export const onboardingDone = (ov: Record<string, any>) =>
  !!ov.compliance_ok || stageInReview(ov) || ['approved', 'active', 'completed'].includes(String(ov.onboarding_stage || '').toLowerCase());

// ---------------------------------------------------------------- the shared Dispatch preferences card (prefs-card.js)
const HOME_TIME: Record<string, string> = { daily: 'Home daily', weekly: 'Home weekly', biweekly: 'Every 2 weeks', '2_weeks': 'Every 2 weeks', flexible: 'Flexible', otr: 'OTR — out as long as it pays', local: 'Local — home every night', regional_daily: 'Regional, home daily', weekends: 'Home on weekends' };
const ROUND: Record<string, string> = { any: 'One-way is fine', prefer: 'Round trips preferred', only: 'Round trips only' };
const LOAD: Record<string, string> = { full: 'Full truckload', partial: 'Partials', both: 'Full or partial' };
const HAUL: Record<string, string> = { local: 'Local (≤250 mi)', regional: 'Regional (250–800 mi)', otr: 'OTR (800+ mi)' };
const m2 = (v: any) => (v == null || v === '' ? null : '$' + Number(v).toFixed(2));
const num = (v: any) => (v == null || v === '' ? null : Number(v).toLocaleString('en-US'));
const arr = (v: any, map?: Record<string, string>) => (Array.isArray(v) && v.length ? v.map((x) => (map && map[String(x).toLowerCase()]) || x).join(', ') : null);
const yn = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : null);
export const PREF_FIELDS: [string, string, (p: any) => string | null][] = [
  ['min_rpm', 'Rate floor', (p) => (m2(p.min_rpm) ? m2(p.min_rpm) + '/mi' + (p.min_rpm_basis ? ' (' + p.min_rpm_basis + ' miles)' : '') : p.min_total_rate != null ? m2(p.min_total_rate) + ' minimum' : null)],
  ['target_rpm', 'Target rate', (p) => (m2(p.target_rpm) ? m2(p.target_rpm) + '/mi' : null)],
  ['cost_per_mile', 'Cost per mile', (p) => (m2(p.cost_per_mile) ? m2(p.cost_per_mile) + '/mi' : null)],
  ['preferred_equipment', 'Equipment', (p) => arr(p.preferred_equipment)],
  ['haul_types', 'Haul type', (p) => arr(p.haul_types, HAUL)],
  ['home_base', 'Home base', (p) => p.home_base || null],
  ['operating_radius_miles', 'Operating radius', (p) => (num(p.operating_radius_miles) ? num(p.operating_radius_miles) + ' mi' : null)],
  ['max_deadhead_miles', 'Max deadhead', (p) => (num(p.max_deadhead_miles) ? num(p.max_deadhead_miles) + ' mi' : null)],
  ['preferred_lanes', 'Preferred lanes', (p) => arr(p.preferred_lanes)],
  ['avoid_states', 'Avoid states', (p) => arr(p.avoid_states)],
  ['home_time', 'Home time', (p) => (p.home_time ? HOME_TIME[p.home_time] || p.home_time : null)],
  ['round_trip_pref', 'Round trips', (p) => (p.round_trip_pref ? ROUND[p.round_trip_pref] || p.round_trip_pref : null)],
  ['weekend_ok', 'Weekends', (p) => yn(p.weekend_ok)],
  ['min_notice_hours', 'Notice needed', (p) => (p.min_notice_hours != null && p.min_notice_hours !== '' ? p.min_notice_hours + ' h' : null)],
  ['_trip', 'Trip length', (p) => (p.min_trip_miles != null || p.max_trip_miles != null ? (num(p.min_trip_miles) || '0') + ' – ' + (num(p.max_trip_miles) || '∞') + ' mi' : null)],
  ['max_weight_lbs', 'Max weight', (p) => (num(p.max_weight_lbs) ? num(p.max_weight_lbs) + ' lb' : null)],
  ['load_size', 'Load size', (p) => (p.load_size ? LOAD[p.load_size] || p.load_size : null)],
  ['hazmat', 'Hazmat', (p) => yn(p.hazmat)],
  ['team_drivers', 'Team drivers', (p) => yn(p.team_drivers)],
  ['services', 'Services', (p) => arr(p.services)],
  ['facility_likes', 'Likes', (p) => arr(p.facility_likes)],
  ['facility_dislikes', 'Avoids', (p) => arr(p.facility_dislikes)],
];
export const shortDay = (d?: string | null) => {
  try {
    return d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  } catch {
    return '';
  }
};
/** the carrier's view of who last changed a field; their own answer needs no line */
export function provenance(src?: Src | null) {
  if (!src || !src.role) return null;
  const when = src.at ? ' on ' + shortDay(src.at) : '';
  if (src.role === 'dispatcher') return 'Updated by your dispatcher' + (src.by_name ? ' (' + src.by_name + ')' : '') + when;
  if (src.role === 'staff' || src.role === 'system') return 'Updated by LoadBoot' + when;
  return null;
}
/** nothing set yet → the form is what they came for */
export const prefsAnswered = (dp: Record<string, any>) =>
  ['min_rpm', 'preferred_equipment', 'home_base', 'haul_types', 'preferred_lanes', 'target_rpm'].some((k) => {
    const v = dp[k];
    return v != null && v !== '' && !(Array.isArray(v) && !v.length);
  });

// ---------------------------------------------------------------- the Dispatch preferences form
export const ACX_EQUIP = ['Dry Van', 'Reefer', 'Flatbed', 'Power Only', 'Step Deck', 'Box Truck', 'Hotshot', 'Cargo Van', 'Sprinter Van'];
export const EQUIP_TIP: Record<string, string> = { Hotshot: 'Hotshot = a pickup truck pulling a gooseneck or flatbed trailer. A van is not a hotshot.', 'Sprinter Van': 'High-roof cargo van (Sprinter / ProMaster / Transit)', 'Cargo Van': 'Standard cargo van' };
export const HAULS: [string, string, string][] = [['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']];
export const HOME_TIME_OPTS: [string, string][] = [['', 'Not set'], ['weekly', 'Home weekly'], ['2_weeks', 'Every 2 weeks'], ['biweekly', 'Every 2 weeks (biweekly)'], ['flexible', 'Flexible'], ['daily', 'Home daily'], ['local', 'Local — home every night'], ['regional_daily', 'Regional, home daily'], ['weekends', 'Home on weekends'], ['otr', 'OTR — out as long as it pays']];
export const ROUND_OPTS: [string, string][] = [['', 'Not set'], ['any', 'One-way is fine'], ['prefer', 'Round trips preferred'], ['only', 'Round trips only']];
export const BASIS_OPTS: [string, string][] = [['', 'Not set'], ['loaded', 'Loaded miles only'], ['all', 'All miles (deadhead included)']];
export const DAT_OPTS: [string, string][] = [['', 'Not set'], ['yes', 'Yes'], ['paid', 'Yes — the seat has a cost'], ['no', 'No']];

const s = (v: any) => (v == null ? '' : String(v));
export type DispForm = {
  eq: string[]; haul: string[]; home: string; dead: string; tripmin: string; tripmax: string; lanes: string; avoid: string; hometime: string; roundtrip: string;
  cpm: string; minrpm: string; target: string; weight: string; notice: string; basis: string; dat: string; hazmat: boolean; team: boolean; weekend: boolean | null;
};
export function dispOf(dp: Record<string, any>): DispForm {
  return {
    eq: (dp.preferred_equipment || []).slice(), haul: (dp.haul_types || []).slice(), home: s(dp.home_base), dead: s(dp.max_deadhead_miles), tripmin: s(dp.min_trip_miles), tripmax: s(dp.max_trip_miles),
    lanes: (dp.preferred_lanes || []).join(', '), avoid: (dp.avoid_states || []).join(', '), hometime: s(dp.home_time), roundtrip: s(dp.round_trip_pref), cpm: s(dp.cost_per_mile),
    minrpm: s(dp.min_rpm), target: s(dp.target_rpm), weight: s(dp.max_weight_lbs), notice: s(dp.min_notice_hours), basis: s(dp.min_rpm_basis), dat: s(dp.dat_seat),
    hazmat: !!dp.hazmat, team: !!dp.team_drivers, weekend: dp.weekend_ok === true ? true : dp.weekend_ok === false ? false : null,
  };
}
const t = (v: string) => v.trim() || null;
const list = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
/** "Save preferences": cc_set_dispatch_prefs, then the rate-floor basis + DAT seat (cc_set_dispatch_terms; '' clears back to not set).
 *  The second save failing does not undo the first — it comes back as `termsError`, as the web toasts it. */
export async function saveDisp(f: DispForm): Promise<{ termsError: string | null }> {
  if (!f.eq.length) throw new Error('Equipment type is REQUIRED — brokers match and offer loads by equipment. Select ALL you run.');
  await rpc('cc_set_dispatch_prefs', {
    p: {
      min_rpm: t(f.minrpm), preferred_equipment: f.eq, preferred_lanes: list(f.lanes), home_base: t(f.home), max_deadhead_miles: t(f.dead), target_rpm: t(f.target), max_weight_lbs: t(f.weight),
      min_trip_miles: t(f.tripmin), max_trip_miles: t(f.tripmax), min_notice_hours: t(f.notice), home_time: f.hometime || null, round_trip_pref: f.roundtrip || null, cost_per_mile: t(f.cpm),
      avoid_states: list(f.avoid), haul_types: f.haul, hazmat: f.hazmat, team_drivers: f.team, weekend_ok: f.weekend,
    },
  });
  try {
    const r: any = await rpc('cc_set_dispatch_terms', { p_min_rpm_basis: f.basis, p_dat_seat: f.dat });
    if (r && r.error) throw new Error(r.error);
    return { termsError: null };
  } catch (e) {
    return { termsError: (e as Error).message || 'Could not save the rate basis / DAT seat' };
  }
}

/**
 * One "More details" answer (Account → Dispatch): cc_set_dispatch_prefs writes min rate, equipment, lanes, home base
 * and max deadhead on every call, so the saved ones go back unchanged with the fields that did change. `terms` is the
 * rate-floor basis / DAT seat (cc_set_dispatch_terms takes both; '' clears one back to not set).
 */
export async function saveDetail(change: Record<string, unknown>, terms?: { basis?: string; dat?: string }) {
  const dp = (await rpc<Record<string, any>>('cc_get_dispatch_prefs')) || {};
  if (Object.keys(change).length)
    await rpc('cc_set_dispatch_prefs', {
      p: { min_rpm: dp.min_rpm ?? null, preferred_equipment: dp.preferred_equipment || [], preferred_lanes: dp.preferred_lanes || [], home_base: dp.home_base || null, max_deadhead_miles: dp.max_deadhead_miles ?? null, ...change },
    });
  if (terms) {
    const r: any = await rpc('cc_set_dispatch_terms', { p_min_rpm_basis: terms.basis ?? s(dp.min_rpm_basis), p_dat_seat: terms.dat ?? s(dp.dat_seat) });
    if (r && r.error) throw new Error(r.error);
  }
}

/** the free ABA checksum the payout form runs as you type */
export function abaValid(r: string) {
  r = (r || '').replace(/\D/g, '');
  if (r.length !== 9) return false;
  const d = r.split('').map(Number);
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0;
}
export const normName = (x: string) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** payAutopayStart — the stripe-autopay edge function hands back Stripe's hosted authorisation page */
export async function autopayStart(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('stripe-autopay', { body: {} });
  if (error) throw new Error(error.message || 'Could not start bank authorisation');
  if (!data || !data.url) throw new Error((data && data.error) || 'Stripe did not return a setup link');
  return data.url;
}

async function avatarSigned(a0: unknown): Promise<string | null> {
  const p0 = a0 && (a0 as any).avatar_path;
  if (!p0) return null;
  try {
    const { data } = await supabase.storage.from('documents').createSignedUrl(p0, 3600);
    return (data && data.signedUrl) || null;
  } catch {
    return null;
  }
}
/** the drawer head's photo: cc_my_avatar → a signed URL, or null (initial letter) */
export async function myAvatarUrl(): Promise<string | null> {
  try {
    return await avatarSigned(await rpc('cc_my_avatar'));
  } catch {
    return null;
  }
}

/** Entity type: the stored value (bl_acct_0624) and the words on the picker */
export const ENTITY_TYPES: [string, string][] = [['', 'Choose…'], ['llc', 'LLC'], ['sole_prop', 'Sole proprietor'], ['corporation', 'Corporation']];

/**
 * update_my_carrier_profile writes all of its columns at once, so every value the server already holds is sent back
 * unchanged and only `change` differs (the onboarding wizard's saveProfile clears min_rpm / max_deadhead / avoid_states;
 * this one keeps them).
 */
export function saveProfileKeeping(prof: Record<string, any>, change: { company?: string; contact_name?: string; phone?: string; mc?: string; dot?: string }) {
  const p: Record<string, any> = { ...(prof || {}), ...change };
  const v = (k: string) => (p[k] === undefined || p[k] === '' ? null : p[k]);
  return rpc('update_my_carrier_profile', {
    p_company: v('company'), p_contact_name: v('contact_name'), p_phone: v('phone'), p_mc: v('mc'), p_dot: v('dot'), p_truck_count: v('truck_count'),
    p_home_base: v('home_base'), p_radius_miles: v('radius_miles'), p_equipment_types: v('equipment_types'), p_min_rpm: v('min_rpm'),
    p_max_deadhead: v('max_deadhead'), p_avoid_states: v('avoid_states'), p_weekend_ok: p.weekend_ok === true || p.weekend_ok === false ? p.weekend_ok : null,
    p_hazmat: !!p.hazmat, p_contact_method: v('contact_method'), p_whatsapp: v('whatsapp'), p_factoring_status: v('factoring_status'),
    p_factoring_company: v('factoring_company'), p_owner_drives: null,
  });
}
/** cc_set_my_business (bl_acct_0624): entity type + business address, freely editable */
export function saveBusiness(entityType: string, address: string) {
  return rpc('cc_set_my_business', { p_entity_type: entityType || null, p_address: address.trim() || null });
}
