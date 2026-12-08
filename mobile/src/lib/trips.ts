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

/** Road route between two points; null when no server answers (the map still shows the stops). */
export async function roadRoute(a: LngLat, b: LngLat): Promise<Route | null> {
  const url = `https://router.project-osrm.org/route/v1/driving/${a[0]},${a[1]};${b[0]},${b[1]}?overview=full&geometries=geojson`;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? ENV.supabaseKey;
  const j =
    (await getJson(`${ENV.supabaseUrl}/functions/v1/geo?u=${encodeURIComponent(url)}`, { apikey: ENV.supabaseKey, Authorization: `Bearer ${token}` })) ??
    (await getJson(url));
  const rt = j?.routes?.[0];
  if (!rt?.geometry?.coordinates?.length) return null;
  return { line: rt.geometry.coordinates as LngLat[], km: rt.distance / 1000, min: Math.round(rt.duration / 60) };
}
