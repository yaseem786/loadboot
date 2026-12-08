// The driver's trips and the geometry the trip map draws. Read-only: this step shows
// the trip, it does not check anyone in (that is step 3).
//
// Same sources as the web trip map (app/carrier/trip-map.js): trips from cc_pocket_trips,
// the road route from OSRM through the `geo` edge function (public server as fallback).

import { ENV } from './env';
import { supabase } from './supabase';

export type Trip = {
  id: string;
  load_id: string | null;
  origin: string | null;
  destination: string | null;
  status: string;
  /** null for a driver who may not see rates */
  rate?: number | null;
  /** 'fcfs' = first come, first served: no appointment time */
  pickup_mode?: string | null;
  scheduled_pickup: string | null;
  scheduled_delivery: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
};

export type LngLat = [number, number];
export type Route = { line: LngLat[]; km: number; min: number };

/** The server checks a driver in inside this radius (web: RADIUS_M). */
export const RADIUS_M = 800;

let cache: Trip[] = [];
export const cachedTrip = (id: string) => cache.find((t) => t.id === id) ?? null;

export async function fetchTrips(): Promise<Trip[]> {
  const { data, error } = await supabase.rpc('cc_pocket_trips', { p_limit: 50 });
  if (error) throw new Error(error.message);
  cache = (data ?? []) as Trip[];
  return cache;
}

export const isLive = (t: Trip) => t.status === 'planned' || t.status === 'dispatched' || t.status === 'in_transit';

/** Which stop the driver is heading to now, from the server status (web: getStep). */
export function stage(t: Trip): { label: string; tone: 'info' | 'warn' | 'ok' | 'gray' | 'danger'; target: 'pickup' | 'delivery' | null } {
  switch (t.status) {
    case 'planned':
      return { label: 'Go to pickup', tone: 'info', target: 'pickup' };
    case 'dispatched':
      return { label: 'At pickup', tone: 'warn', target: 'pickup' };
    case 'in_transit':
      return { label: 'On the road', tone: 'warn', target: 'delivery' };
    case 'delivered':
    case 'invoiced':
      return { label: 'Delivered', tone: 'ok', target: null };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'danger', target: null };
    default:
      return { label: t.status, tone: 'gray', target: null };
  }
}

export const pickupOf = (t: Trip): LngLat | null => (t.pickup_lat != null && t.pickup_lng != null ? [t.pickup_lng, t.pickup_lat] : null);
export const deliveryOf = (t: Trip): LngLat | null => (t.delivery_lat != null && t.delivery_lng != null ? [t.delivery_lng, t.delivery_lat] : null);

const rad = (x: number) => (x * Math.PI) / 180;

/** Metres between two points. */
export function metres(a: LngLat, b: LngLat) {
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(h)));
}

export const fmtMiles = (m: number) => (m < 1609 ? `${Math.round(m / 0.3048 / 10) * 10} ft` : `${(m / 1609.34).toFixed(m < 160934 ? 1 : 0)} mi`);
export const fmtMins = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);

/** A circle of `r` metres around a point, as a polygon ring the map can fill. */
export function ring(c: LngLat, r = RADIUS_M, n = 64): LngLat[] {
  const out: LngLat[] = [];
  const dLat = r / 111320;
  const dLng = r / (111320 * Math.cos(rad(c[1])));
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    out.push([c[0] + dLng * Math.cos(a), c[1] + dLat * Math.sin(a)]);
  }
  return out;
}

/** [west, south, east, north] around the given points. */
export function boundsOf(pts: LngLat[]): [number, number, number, number] {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of pts) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

async function getJson(url: string, headers?: Record<string, string>) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { headers, signal: ctl.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** OSRM's answer for a drive from a to b (through the `geo` edge function, the public server as fallback); null when no server answers */
export async function osrm(a: LngLat, b: LngLat, extra = ''): Promise<any> {
  const url = `https://router.project-osrm.org/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson${extra}`;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? ENV.supabaseKey;
  return (
    (await getJson(`${ENV.supabaseUrl}/functions/v1/geo?u=${encodeURIComponent(url)}`, { apikey: ENV.supabaseKey, Authorization: `Bearer ${token}` })) ??
    (await getJson(url))
  );
}

/** Road route between two points; null when no server answers (the map still shows the stops). */
export async function roadRoute(a: LngLat, b: LngLat): Promise<Route | null> {
  const rt = (await osrm(a, b))?.routes?.[0];
  if (!rt?.geometry?.coordinates?.length) return null;
  return { line: rt.geometry.coordinates as LngLat[], km: rt.distance / 1000, min: Math.round(rt.duration / 60) };
}

// ---- pins for a trip that has none (trip-map.js geocode + :240-249) ----
const US_STATE: Record<string, string> = { al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut', de: 'delaware', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming' };
type PhotonProps = { name?: string; city?: string; state?: string; state_code?: string; type?: string; osm_key?: string; osm_value?: string };
type PhotonHit = { geometry?: { coordinates?: [number, number] }; properties?: PhotonProps };

/** The web map's pick among Photon's answers: a city/town of that name in that state, never a county or other admin area. */
export function pickPlace(q: string, hits: PhotonHit[]): LngLat | null {
  const parts = String(q).split(',').map((s) => s.trim().toLowerCase());
  const city = parts[0] || '';
  const st = (parts[1] || '').replace(/[^a-z]/g, '');
  const stName = US_STATE[st] || st;
  const low = (v?: string) => String(v || '').toLowerCase();
  const okState = (p: PhotonProps) => !stName || [low(p.state), low(p.state_code)].some((v) => v && (v === stName || v === st));
  const isAdmin = (p: PhotonProps) => /county|state|administrative|region/.test(`${p.type || ''} ${p.osm_value || ''}`);
  const isTown = (p: PhotonProps) => p.osm_key === 'place' && /city|town|village|hamlet|suburb/.test(String(p.osm_value || ''));
  const cand = hits.filter((f) => f?.geometry?.coordinates && f.properties && !isAdmin(f.properties) && okState(f.properties));
  const f = cand.find((x) => isTown(x.properties!) && low(x.properties!.name) === city) || cand.find((x) => low(x.properties!.city || x.properties!.name) === city) || cand[0];
  return f ? [f.geometry!.coordinates![0], f.geometry!.coordinates![1]] : null;
}

async function geocodeStop(q: string | null): Promise<LngLat | null> {
  if (!q) return null;
  const url = 'https://photon.komoot.io/api/?limit=8&q=' + encodeURIComponent(q);
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? ENV.supabaseKey;
  const j = (await getJson(`${ENV.supabaseUrl}/functions/v1/geo?u=${encodeURIComponent(url)}`, { apikey: ENV.supabaseKey, Authorization: `Bearer ${token}` })) ?? (await getJson(url));
  return pickPlace(q, (j?.features ?? []) as PhotonHit[]);
}

/**
 * A trip that came without pins: look its two places up, and keep them only if the server takes them
 * (cc_trip_set_stop_coords refuses a pair that disagrees with the load's own miles — a wrong pin is worse
 * than none: the server would then demand a GPS check-in at a place the driver will never reach).
 * Returns the trip as the server now has it, or null when it still has a pin missing.
 */
export async function pinTrip(t: Trip): Promise<Trip | null> {
  const P = pickupOf(t) ?? (await geocodeStop(t.origin));
  const D = deliveryOf(t) ?? (await geocodeStop(t.destination));
  if (!P && !D) return null;
  const { data, error } = await supabase.rpc('cc_trip_set_stop_coords', { p_trip: t.id, p_plat: P?.[1] ?? null, p_plng: P?.[0] ?? null, p_dlat: D?.[1] ?? null, p_dlng: D?.[0] ?? null });
  if (error || (data as { ok?: boolean } | null)?.ok === false) return null;
  await fetchTrips();
  const now = cachedTrip(t.id);
  return now && (pickupOf(now) || deliveryOf(now)) ? now : null;
}

// ---- extra stops between pickup and delivery (trip-map.js "MULTI-STOP") ----
export type XStop = { seq: number; at: LngLat; address: string; kind: string; purpose: string; sched: string; time: string; window: string };
/** The server's name for an extra stop: its own `seq` (app_private.load_stop_coords reads it that way). */
export const stopKey = (s: XStop) => `stop_${s.seq}`;

/** The load's extra stops that have a pin, in order. Throws when the server cannot be asked; [] = none (or not ours to see in full). */
export async function loadStops(loadId: string | null): Promise<XStop[]> {
  if (!loadId) return [];
  const { data, error } = await supabase.rpc('cc_load_stops', { p_load: loadId });
  if (error) throw new Error(error.message);
  const r = data as { count?: number; full?: boolean; stops?: Record<string, unknown>[] } | null;
  if (!r?.count || !r.full) return [];
  const txt = (v: unknown) => (v == null ? '' : String(v));
  return (r.stops ?? [])
    .filter((s) => s.lat && s.lng && /^[1-9]$/.test(txt(s.seq)))
    .map((s) => ({ seq: parseInt(txt(s.seq), 10), at: [Number(s.lng), Number(s.lat)] as LngLat, address: txt(s.address), kind: txt(s.kind) || 'delivery', purpose: txt(s.purpose), sched: txt(s.sched), time: txt(s.time), window: txt(s.window) }))
    .sort((a, b) => a.seq - b.seq);
}

/** How far the trip is through its extra stops: `xs` stops are behind it, and `atStop` = checked in at stop xs, not yet left. */
export async function stopsProgress(tripId: string, stops: XStop[]): Promise<{ xs: number; atStop: boolean }> {
  const { data, error } = await supabase.rpc('cc_trip_stops_progress', { p_trip: tripId });
  if (error) throw new Error(error.message);
  const rows = ((Array.isArray(data) ? data : []) as { stop?: string; arrived_at?: string | null; departed_at?: string | null }[]).map((d) => ({ i: stops.findIndex((x) => stopKey(x) === d.stop), open: !!d.arrived_at && !d.departed_at, left: !!d.departed_at }));
  const xs = rows.reduce((m, r) => (r.left && r.i >= 0 ? Math.max(m, r.i + 1) : m), 0);
  const atStop = rows.some((r) => r.open && r.i === xs);
  return { xs, atStop };
}
