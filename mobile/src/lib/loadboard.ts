// The Load Board's rules, copied from app/carrier/app.js: what counts as expired, alternate
// equipment, trailer length, freight dimensions, syndication notices, the "can I make it"
// arithmetic (lbFeas :549) and the board's sort (:4910). No screen code here.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { geo, geocodePlace, isStateFallback, type Pt } from './us-geo';
import * as Location from 'expo-location';

export type Load = Record<string, any>;
export type Pos = { latitude: number; longitude: number };

// window.__lbPos / window.__lbDh on the web: the last known position and the road miles to each pickup
export const live: { pos: Pos | null; dh: Record<string, number> } = { pos: null, dh: {} };

export const setLivePos = (pos: Pos | null) => {
  live.pos = pos;
};

/** the phone's position, or null when location is off / refused. `ask` shows the permission prompt. */
export async function readPos(ask: boolean): Promise<Pos | null> {
  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && ask) perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 300000 }).catch(() => null);
    const fix = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return fix ? { latitude: fix.coords.latitude, longitude: fix.coords.longitude } : null;
  } catch {
    return null;
  }
}

// havMi :466
export function havMi(a: number, b: number, c: number, d: number) {
  const R = 3959, t = Math.PI / 180, dLat = (c - a) * t, dLng = (d - b) * t;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** enrichDh9 :4837 — road miles from the truck to every pickup pin (one OSRM table call; straight line × 1.2 if that fails) */
export async function fillDeadhead(rows: Load[], onlyNew?: boolean): Promise<boolean> {
  const p = live.pos;
  if (!p || !rows.length) return false;
  const pts = rows.filter((r) => r.pickup_lat != null && r.pickup_lng != null && !(onlyNew && live.dh[r.id] != null)).slice(0, 45);
  if (!pts.length) return false;
  let ds: (number | null)[] | null = null;
  try {
    const coords = p.longitude + ',' + p.latitude + ';' + pts.map((r) => r.pickup_lng + ',' + r.pickup_lat).join(';');
    const j = await (await fetch('https://router.project-osrm.org/table/v1/driving/' + coords + '?sources=0&annotations=distance')).json();
    ds = j && j.distances && j.distances[0];
  } catch {
    ds = null;
  }
  pts.forEach((r, i) => {
    const road = ds && ds[i + 1] != null ? Math.round((ds[i + 1] as number) / 1609.34) : null;
    live.dh[r.id] = road ?? Math.round(havMi(p.latitude, p.longitude, Number(r.pickup_lat), Number(r.pickup_lng)) * 1.2);
  });
  return true;
}

export const stOf = (x: unknown) => {
  const m = String(x || '').match(/,\s*([A-Za-z]{2})(?:\s|$)/);
  return m ? m[1].toUpperCase() : null;
};
export const expired = (l: Load) => {
  if (!l || !l.pickup_date) return false;
  const d = new Date(String(l.pickup_date) + 'T23:59:59');
  return !isNaN(d.getTime()) && d.getTime() < Date.now();
};
export const sourceNotice = (l: Load) => {
  const n = l && l.details && l.details.source_notice;
  return n && typeof n === 'object' ? n : null;
};
export const sourceBlocked = (l: Load) => {
  const n = sourceNotice(l);
  return !!(n && n.bookable === false);
};
export const sourceProvider = (l: Load) => {
  const n = sourceNotice(l);
  return n && n.provider ? String(n.provider) : 'a partner network';
};
export const altEq = (l: Load): string[] => {
  const a = l && l.details && l.details.alt_equipment;
  const p = String((l && l.equipment) || '').trim().toLowerCase();
  return Array.isArray(a) ? a.map((x: unknown) => String(x || '').trim()).filter((x: string) => x && x.toLowerCase() !== p) : [];
};
export const ageMin = (l: Load) => {
  const t = Date.parse((l && l.posted_at) || '');
  return isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 60000)) : null;
};
export const ageTxt = (m: number | null) => (m == null ? '' : m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 48 * 60 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago');
export const trailerFt = (l: Load) => {
  const n = Number(l && l.details && l.details.trailer_length_ft);
  return isFinite(n) && n > 0 ? n : null;
};
const ftIn = (ft: unknown) => {
  const n = Number(ft);
  if (!isFinite(n) || n <= 0) return '';
  let f = Math.floor(n), i = Math.round((n - f) * 12);
  if (i === 12) {
    f += 1;
    i = 0;
  }
  return i ? f + "'" + i + '"' : f + "'";
};
export const dimsTxt = (l: Load) => {
  const d = l && l.details && l.details.dims_ft;
  return d && typeof d === 'object' ? ([['L', d.l], ['W', d.w], ['H', d.h]] as [string, unknown][]).filter(([, v]) => Number(v) > 0).map(([k, v]) => k + ' ' + ftIn(v)).join(' × ') : '';
};
export const dispPost = (l: Load) => {
  const d = l && (l.dispatcher_post || (l.details && l.details.dispatcher_post));
  return d && typeof d === 'object' ? d : null;
};
const isFcfs = (l: Load) => !!(l.accessorials && (l.accessorials.fcfs === 'true' || l.accessorials.fcfs === true));

export type Feas = { have: boolean; team?: boolean; dh?: number; puEtaH?: number; puHoursTo?: number | null; puOk?: boolean; delEtaH?: number | null; delHoursTo?: number | null; delOk?: boolean; teamDelOk?: boolean };

/** lbFeas :549 — hours to reach pickup and to deliver (solo with HOS breaks, or team nonstop) against the posted windows */
export function feas(l: Load, dp: Record<string, any> | null): Feas {
  const pos = live.pos;
  const id = l.load_id || l.id;
  let dh: number | null = live.dh[id] != null ? Number(live.dh[id]) : null;
  if (dh == null && pos && l.pickup_lat != null && l.pickup_lng != null) dh = havMi(pos.latitude, pos.longitude, Number(l.pickup_lat), Number(l.pickup_lng)) * 1.2;
  if (dh == null) return { have: false };
  const team = !!((dp && dp.team_drivers) || (l.details && l.details.team_required));
  const hos = (mi: number) => {
    const d = mi / 52;
    return team ? d : d + Math.floor(d / 11) * 10;
  };
  const dl = (dateStr: unknown, timeStr: unknown, wnd: unknown, endOfWindow: boolean) => {
    if (!dateStr) return null;
    let tm: string | null = null;
    if (timeStr && /^\d{1,2}:\d{2}/.test(String(timeStr))) tm = String(timeStr).match(/^(\d{1,2}:\d{2})/)![1];
    else if (wnd) {
      const mm = String(wnd).match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
      if (mm) tm = endOfWindow ? mm[2] : mm[1];
    }
    const d = new Date(String(dateStr) + 'T' + (tm || (endOfWindow ? '23:59' : '17:00')));
    return isNaN(d.getTime()) ? null : d;
  };
  const puDeadline = dl(l.pickup_date, l.pickup_time, l.pickup_window, isFcfs(l));
  const puHoursTo = puDeadline ? (puDeadline.getTime() - Date.now()) / 3600000 : null;
  const puEtaH = hos(dh);
  const transitMi = Number(l.miles) > 0 ? Number(l.miles) : l.pickup_lat != null && l.delivery_lat != null ? havMi(l.pickup_lat, l.pickup_lng, l.delivery_lat, l.delivery_lng) * 1.2 : null;
  const DWELL = 2; // hours to load at pickup
  const delDeadline = dl(l.delivery_date, l.delivery_time, l.delivery_window, true);
  const delHoursTo = delDeadline ? (delDeadline.getTime() - Date.now()) / 3600000 : null;
  const delEtaH = transitMi != null ? puEtaH + DWELL + hos(transitMi) : null;
  const teamDelEtaH = transitMi != null ? dh / 52 + DWELL + transitMi / 52 : null;
  return {
    have: true, team, dh, puEtaH, puHoursTo, delEtaH, delHoursTo,
    puOk: puHoursTo == null ? true : puEtaH <= puHoursTo,
    delOk: delEtaH == null || delHoursTo == null ? true : delEtaH <= delHoursTo,
    teamDelOk: teamDelEtaH == null || delHoursTo == null ? true : teamDelEtaH <= delHoursTo,
  };
}

export const rnd = (x: number | null | undefined) => (x == null ? '?' : x < 10 ? Math.round(x * 10) / 10 : Math.round(x));

export type FeasChip = { tone: 'ok' | 'tight' | 'late'; txt: string };
/** the "~Nh to pickup" and "~Nh to deliver" chips (lbFeasChips :579, minus the deadhead chip the caller draws) */
export function feasChips(l: Load, dp: Record<string, any> | null): FeasChip[] {
  const f = feas(l, dp);
  const out: FeasChip[] = [];
  if (!f.have) return out;
  if (f.puEtaH != null && f.puHoursTo != null && f.puHoursTo > -24) {
    if (f.puEtaH + 1 <= f.puHoursTo) out.push({ tone: 'ok', txt: '⏱ ~' + rnd(f.puEtaH) + 'h to pickup — you’ll make it' });
    else if (f.puEtaH <= f.puHoursTo) out.push({ tone: 'tight', txt: '⏱ ~' + rnd(f.puEtaH) + 'h to pickup — tight, roll now' });
    else out.push({ tone: 'late', txt: '⚠ ~' + rnd(f.puEtaH) + 'h to pickup, only ' + rnd(Math.max(f.puHoursTo, 0)) + 'h left — you’d be LATE' });
  }
  if (f.delEtaH != null && f.delHoursTo != null) {
    if (f.delEtaH + 2 <= f.delHoursTo) out.push({ tone: 'ok', txt: '🏁 ~' + rnd(f.delEtaH) + 'h to deliver — on time' });
    else if (f.delEtaH <= f.delHoursTo) out.push({ tone: 'tight', txt: '🏁 ~' + rnd(f.delEtaH) + 'h to deliver — tight' });
    else out.push({ tone: 'late', txt: '⚠ can’t deliver in time (~' + rnd(f.delEtaH) + 'h needed, ' + rnd(Math.max(f.delHoursTo, 0)) + 'h left)' });
  }
  return out;
}

export type Filters = { o: string; d: string; e: string; r: string; m: string; s: string; tl: string; or: string; dr: string };
export const NO_FILTERS: Filters = { o: '', d: '', e: '', r: '', m: '', s: '', tl: '', or: '', dr: '' };

// "within N mi of <place>" (:4861). The typed place resolves offline (the usGeo city table) first, then
// Photon; a load's pickup uses its board pin or else its origin city, the drop its delivery pin or else
// its destination city. Straight-line miles. Unknown locations are hidden while a radius is on, and the
// hint line says how many.
type PlacePt = Pt | null | 'wait';
const placeMemo: Record<string, PlacePt> = {};
let placeTimer: ReturnType<typeof setTimeout> | null = null;
function placePt(raw: unknown, redraw: () => void): PlacePt {
  const t = String(raw || '').trim(), k = t.toLowerCase().replace(/\s+/g, ' ');
  if (!k) return null;
  if (k in placeMemo) return placeMemo[k];
  const c = t.replace(/\s+\d{5}(-\d{4})?$/, '').trim(); // "Dallas, TX 75201" -> "Dallas, TX"
  const g = !isStateFallback(c) && geo(c);
  if (g) return (placeMemo[k] = g);
  placeMemo[k] = 'wait';
  geocodePlace(t).then((pt) => {
    placeMemo[k] = pt ? [pt.lat, pt.lng] : null;
    if (placeTimer) clearTimeout(placeTimer);
    placeTimer = setTimeout(redraw, 120);
  });
  return 'wait';
}
const pinPt = (la: unknown, ln: unknown): Pt | null => (la != null && ln != null && isFinite(Number(la)) && isFinite(Number(ln)) ? [Number(la), Number(ln)] : null);

/** applyFilters :4988 — the rows that pass, and the "📍 Pickup within 50 mi of …" hint line ('' when no radius is on) */
export function applyFilters(list: Load[], f: Filters, favOnly: boolean, favs: Set<string>, redraw: () => void) {
  const ctr = (txt: string, rad: string) => {
    const r = Number(rad) || 0, t = txt.trim();
    return r && t ? { t, r, c: placePt(t, redraw) } : null;
  };
  const oC = ctr(f.o, f.or), dC = ctr(f.d, f.dr);
  const oR = oC && Array.isArray(oC.c) ? oC : null, dR = dC && Array.isArray(dC.c) ? dC : null; // 'wait' / not found -> text match
  const miss = new Set<string>(), wait = new Set<string>();
  const inRad = (C: { c: PlacePt; r: number }, pt: PlacePt, id: string) => {
    if (pt === 'wait') return wait.add(id), false;
    if (!pt) return miss.add(id), false;
    const c = C.c as Pt;
    return havMi(c[0], c[1], pt[0], pt[1]) <= C.r;
  };
  const has = (hay: unknown, needle: string) => !needle.trim() || String(hay || '').toLowerCase().includes(needle.trim().toLowerCase());
  const rows = (list || []).filter((l) => {
    const okO = oR ? inRad(oR, pinPt(l.pickup_lat, l.pickup_lng) || placePt(l.origin, redraw), String(l.id)) : has(l.origin, f.o);
    const okD = dR ? inRad(dR, pinPt(l.delivery_lat, l.delivery_lng) || placePt(l.destination, redraw), String(l.id)) : has(l.destination, f.d);
    const eqQ = f.e.trim().toLowerCase();
    const okE = !eqQ || [l.equipment].concat(altEq(l)).some((e) => String(e || '').toLowerCase().includes(eqQ));
    const okL = !f.tl || !trailerFt(l) || trailerFt(l)! <= Number(f.tl);
    const okR = !f.r || (l.rate && Number(l.miles) > 0 && Number(l.rate) / Number(l.miles) >= Number(f.r));
    const okM = !f.m || Number(l.rate || 0) >= Number(f.m);
    const sz = String((l.details || {}).load_size || '').toLowerCase();
    const okS = !f.s || (f.s === 'partial' ? /partial|ltl/.test(sz) : !!sz && !/partial|ltl/.test(sz));
    const okF = !favOnly || favs.has(String(l.id));
    return okF && okO && okD && okE && okL && okR && okM && okS;
  });
  const bits = ([[oC, 'Pickup'], [dC, 'Drop']] as const)
    .filter(([c]) => c)
    .map(([c, n]) => (c!.c === 'wait' ? 'Finding “' + c!.t + '”…' : !c!.c ? '“' + c!.t + '” not found — matching the text instead' : n + ' within ' + c!.r + ' mi of ' + c!.t));
  if (wait.size) bits.push('locating ' + wait.size + ' load' + (wait.size === 1 ? '' : 's') + '…');
  if (miss.size) bits.push(miss.size + ' load' + (miss.size === 1 ? '' : 's') + ' with no known location hidden');
  return { rows, hint: bits.length ? '📍 ' + bits.join(' · ') + ' (straight-line)' : '' };
}

/** sortRows :4910 — the dispatcher's own posts lead, then direct requests, then the chosen order; unknowns sink */
export function sortRows(list: Load[], k: string) {
  const num = (v: unknown) => (v == null || v === '' || !isFinite(Number(v)) ? null : Number(v));
  const dh = (l: Load) => num(live.dh[l.id] != null ? live.dh[l.id] : l.deadhead);
  const rpm = (l: Load) => (num(l.rpm) != null ? num(l.rpm) : num(l.rate) && num(l.miles) ? Number(l.rate) / Number(l.miles) : null);
  const key: ((l: Load) => number | null) | null =
    k === 'newest' ? (l) => { const t = Date.parse(l.posted_at || ''); return isFinite(t) ? t : null; }
    : k === 'rate' ? (l) => num(l.rate)
    : k === 'rpm' ? rpm
    : k === 'deadhead' ? dh
    : k === 'pickup' ? (l) => (l.pickup_date ? Date.parse(l.pickup_date) : null)
    : null;
  const asc = k === 'deadhead' || k === 'pickup';
  return list
    .map((l, i) => ({ l, i }))
    .sort((x, y) => {
      const p = (dispPost(y.l) ? 1 : 0) - (dispPost(x.l) ? 1 : 0);
      if (p) return p;
      const d = (y.l.direct_to_you ? 1 : 0) - (x.l.direct_to_you ? 1 : 0);
      if (d || !key) return d || x.i - y.i;
      const a = key(x.l), b = key(y.l);
      if (a == null || b == null) return Number(a == null) - Number(b == null) || x.i - y.i;
      return (asc ? a - b : b - a) || x.i - y.i;
    })
    .map((z) => z.l);
}

export type Combo = { a: Load; b: Load; dh: number | null; rate: number; mi: number; rpm: number };
/** lbTripBuilder9 :4928 — pairs where leg 2 starts in the state where leg 1 delivers, best total pay first */
export function tripCombos(list: Load[]): Combo[] {
  const L = (list || []).filter((l) => l && l.rate && l.origin && l.destination && !expired(l));
  const combos: Combo[] = [];
  for (const A of L) {
    for (const B of L) {
      if (A.id === B.id) continue;
      const stA = stOf(A.destination), stB = stOf(B.origin);
      if (!stA || !stB || stA !== stB) continue;
      let dh: number | null = null;
      if (A.delivery_lat != null && A.delivery_lng != null && B.pickup_lat != null && B.pickup_lng != null) {
        dh = Math.round(havMi(Number(A.delivery_lat), Number(A.delivery_lng), Number(B.pickup_lat), Number(B.pickup_lng)) * 1.2);
        if (dh > 200) continue;
      }
      if (A.delivery_date && B.pickup_date && String(B.pickup_date) < String(A.delivery_date)) continue;
      const rate = Number(A.rate || 0) + Number(B.rate || 0);
      const mi = Number(A.miles || 0) + Number(B.miles || 0) + (dh == null ? 60 : dh);
      combos.push({ a: A, b: B, dh, rate, mi, rpm: mi > 0 ? rate / mi : 0 });
    }
  }
  return combos.sort((x, y) => y.rate - x.rate).slice(0, 6);
}

// Saved loads, filters and sort keep the web's storage names (lb_fav_loads, lb_lb_filters, lb_lb_sort).
export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
export const writeJson = (key: string, v: unknown) => AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});
