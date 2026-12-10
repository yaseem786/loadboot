// Step 3 — auto check-in. One running trip, one background GPS task, the same rules as the
// web trip map (app/carrier/trip-map.js, handleFix):
//
//   inside 800 m of pickup            -> cc_trip_arrive_gps('pickup')
//   more than 950 m out of pickup     -> cc_trip_depart('pickup') + trip goes in_transit
//   inside 800 m of an extra stop     -> cc_trip_arrive_gps('stop_N'); more than 950 m out -> cc_trip_depart('stop_N')
//   (extra stops come in order, between pickup and delivery; the delivery waits until all are behind)
//   inside 800 m of delivery          -> cc_trip_arrive_gps('delivery')
//   more than 950 m out of delivery   -> cc_trip_depart('delivery'), tracking ends
//   every 25 s                        -> cc_pocket_post_location (the broker's live tracker)
//
// The server checks every distance itself; the phone only decides WHEN to ask. "Mark
// delivered" stays a button the driver presses, as on the web.
//
// The fixes come from the background task, which also runs while the app is open, so the
// same code checks the driver in whether the screen is on, off, or the app swiped away.
// What must survive an app restart is kept in a small file on the phone.

import { File, Paths } from 'expo-file-system';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { supabase } from './supabase';
import { deliveryOf, fetchTrips, loadStops, metres, pickupOf, RADIUS_M, roadRoute, stopKey, stopsProgress, type LngLat, type Trip, type XStop } from './trips';

export const TRIP_TASK = 'lb-trip-gps';
/**
 * iPhone only. A driver who swipes the app away ends the GPS task with it (seen 8 Dec 2026: no fix for 12 minutes).
 * Apple relaunches a terminated app for two things only: the significant-change service (expo-location already
 * starts it beside the GPS task) and region monitoring — and both need "Always" location. So each stop is also a
 * monitored 800 m region: crossing one wakes the app, which takes a fix and carries on.
 */
export const TRIP_FENCE = 'lb-trip-fence';

/** Leaving is only believed this far out, so GPS wobble at the edge of the circle cannot record a departure (web: RADIUS_M + 150). */
const LEAVE_M = RADIUS_M + 150;
/** A fix vaguer than this may check a driver in (the server re-checks) but may not record a departure. */
const SHARP_M = 100;
const POST_EVERY_MS = 25_000;
const SYNC_EVERY_MS = 10 * 60_000;

export type Phase = 'to_pickup' | 'at_pickup' | 'to_delivery' | 'at_delivery' | 'delivered' | 'done';

export type Active = {
  id: string;
  pickup: LngLat | null;
  delivery: LngLat | null;
  phase: Phase;
  /** Extra stops between pickup and delivery, in order (absent in a file written before they were handled = none). */
  stops?: XStop[];
  /** How many extra stops are behind the truck. */
  xs?: number;
  /** Checked in at extra stop `xs`, not yet left. */
  atStop?: boolean;
  /** The trip was already 'dispatched' when tracking started here: an arrival may be open from another device. */
  probe: boolean;
  /** Left the receiver before pressing "Mark delivered". */
  left: boolean;
  /** The server said this phone is not the one that reports the truck. */
  noPost: boolean;
  note: string | null;
  bad: boolean;
  log: string[];
};

export type Fix = { lat: number; lng: number; acc: number | null };

// ---------- the small file ----------

const file = () => new File(Paths.document, 'active-trip.json');
let state: Active | null | undefined; // undefined = not read from the phone yet
const listeners = new Set<(a: Active | null) => void>();

export async function getActive(): Promise<Active | null> {
  if (state !== undefined) return state;
  try {
    const f = file();
    state = f.exists ? (JSON.parse(await f.text()) as Active) : null;
  } catch {
    state = null;
  }
  return state;
}

async function save(a: Active | null) {
  state = a;
  try {
    const f = file();
    if (a == null) {
      if (f.exists) f.delete();
    } else {
      if (!f.exists) f.create();
      await f.write(JSON.stringify(a));
    }
  } catch {
    // The phone refused the file: the trip still runs from memory until the app is restarted.
  }
  listeners.forEach((fn) => fn(a));
}

export function subscribe(fn: (a: Active | null) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const clock = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function said(a: Active, note: string, bad = false): Active {
  // The same failure every minute is one line, not sixty.
  const log = a.note === note ? a.log : [`${clock()}  ${note}`, ...a.log].slice(0, 30);
  return { ...a, note, bad, log };
}

// ---------- server calls ----------

async function call(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(/network request failed|failed to fetch/i.test(error.message) ? 'No internet right now — LoadBoot will try again.' : error.message);
  return data;
}

/** Runs the call; an error that means "this is already done" counts as done. */
async function settled(fn: string, args: Record<string, unknown>, alreadyDone: RegExp) {
  try {
    await call(fn, args);
  } catch (e) {
    if (!alreadyDone.test((e as Error).message)) throw e;
  }
}

type StopName = 'pickup' | 'delivery' | `stop_${number}`;
const arrive = (id: string, stop: StopName, f: Fix) =>
  settled('cc_trip_arrive_gps', { p_trip: id, p_stop: stop, p_lat: f.lat, p_lng: f.lng }, /already recorded/i);
const depart = (id: string, stop: StopName, f: Fix) =>
  settled('cc_trip_depart', { p_trip: id, p_stop: stop, p_lat: f.lat, p_lng: f.lng }, /already|no open/i);
/** The extra stop the truck is heading to or standing at; null once all are behind it (or there are none). */
export const nextStop = (a: Active): XStop | null => (a.phase === 'to_delivery' ? (a.stops?.[a.xs ?? 0] ?? null) : null);
const rolling = (id: string) => settled('cc_pocket_advance_trip', { p_trip: id, p_status: 'in_transit' }, /only move forward/i);

// ---------- the rules ----------

let busy = false;
let simOn = false;
let lastPost = 0;
let lastSync = Date.now();
let retryAt = 0;

/** One GPS fix in. Fixes that arrive while the last one is still being handled are dropped. */
export async function onFix(fix: Fix, from: 'gps' | 'sim' = 'gps') {
  if (busy || (simOn && from !== 'sim')) return;
  busy = true;
  try {
    const a = await getActive();
    if (a && a.phase !== 'done') await step(a, fix);
  } catch {
    // Never let a bad fix end the background task.
  } finally {
    busy = false;
  }
}

async function step(a0: Active, fix: Fix) {
  let a = a0;
  const here: LngLat = [fix.lng, fix.lat];
  const dP = a.pickup ? metres(here, a.pickup) : null;
  const dD = a.delivery ? metres(here, a.delivery) : null;
  const sharp = fix.acc == null || fix.acc <= SHARP_M;
  const now = Date.now();

  if (now >= retryAt) {
    try {
      if (a.phase === 'to_pickup' && dP != null && dP <= RADIUS_M) {
        await arrive(a.id, 'pickup', fix);
        a = said({ ...a, phase: 'at_pickup', probe: false }, 'Checked in at pickup');
      } else if (a.phase === 'to_pickup' && a.probe && dP != null && dP > LEAVE_M && sharp) {
        // Started outside the circle on a trip that was already under way: close an arrival
        // another device may have left open. "No open arrival" simply means there was none.
        let open = true;
        try {
          await call('cc_trip_depart', { p_trip: a.id, p_stop: 'pickup', p_lat: fix.lat, p_lng: fix.lng });
        } catch (e) {
          if (!/no open/i.test((e as Error).message)) throw e;
          open = false;
        }
        if (open) {
          await rolling(a.id);
          a = said({ ...a, phase: 'to_delivery', probe: false }, 'Left pickup — on the road');
        } else a = { ...a, probe: false };
      } else if (a.phase === 'at_pickup' && dP != null && dP > LEAVE_M && sharp) {
        await depart(a.id, 'pickup', fix);
        await rolling(a.id);
        a = said({ ...a, phase: 'to_delivery' }, 'Left pickup — on the road');
      } else if (nextStop(a)) {
        const s = nextStop(a)!;
        const n = (a.xs ?? 0) + 1;
        const of = a.stops!.length;
        const dS = metres(here, s.at);
        if (a.atStop && dS > LEAVE_M && sharp) {
          await depart(a.id, stopKey(s) as StopName, fix);
          a = said({ ...a, atStop: false, xs: n }, `Stop ${n}/${of} done — next: ${n < of ? `stop ${n + 1}` : 'final delivery'}`);
        } else if (!a.atStop && dS <= RADIUS_M) {
          await arrive(a.id, stopKey(s) as StopName, fix);
          a = said({ ...a, atStop: true }, `Checked in at stop ${n}/${of}`);
        }
      } else if (a.phase === 'to_delivery' && dD != null && dD <= RADIUS_M) {
        await arrive(a.id, 'delivery', fix);
        a = said({ ...a, phase: 'at_delivery' }, 'Checked in at delivery');
      } else if ((a.phase === 'at_delivery' || a.phase === 'delivered') && !a.left && dD != null && dD > LEAVE_M && sharp) {
        await depart(a.id, 'delivery', fix);
        a =
          a.phase === 'delivered'
            ? said({ ...a, phase: 'done' }, 'Left the receiver — trip complete, tracking is off')
            : said({ ...a, left: true }, 'Left the receiver — tracking is off. Mark the trip delivered.');
        await stopGps();
      }
    } catch (e) {
      const msg = (e as Error).message || 'Could not update the trip.';
      // A refused "rolling" alerts the broker each time it is asked, so that one waits longer.
      retryAt = now + (/HOLD/.test(msg) ? 5 * 60_000 : 60_000);
      a = said(a, msg, true);
    }
  }

  if (!a.noPost && a.phase !== 'done' && !a.left && now - lastPost >= POST_EVERY_MS) {
    lastPost = now;
    try {
      await call('cc_pocket_post_location', { p_trip: a.id, p_lat: fix.lat, p_lng: fix.lng, p_label: null });
    } catch (e) {
      const msg = (e as Error).message;
      // Owner and driver both signed in: only one phone reports the truck (web: OWNER_TOOK_OVER / OWNER_NOT_DRIVING).
      if (/not tracking it|reports the truck/i.test(msg)) a = said({ ...a, noPost: true }, msg, true);
    }
  }

  // Now and then, ask the server where the trip stands: it may have been cancelled or
  // moved on from the web or by dispatch.
  if (now - lastSync >= SYNC_EVERY_MS) {
    lastSync = now;
    try {
      const t = (await fetchTrips()).find((x) => x.id === a.id);
      if (t) a = await follow(a, t);
    } catch {
      // No internet: ask again next time.
    }
  }

  if (a !== a0) await save(a);
}

/** Brings the phone's idea of the trip in line with the server's. */
async function follow(a: Active, t: Trip): Promise<Active> {
  if (t.status === 'cancelled') {
    await stopGps();
    return said({ ...a, phase: 'done' }, 'This trip was cancelled — tracking is off', true);
  }
  const early = a.phase === 'to_pickup' || a.phase === 'at_pickup';
  if (t.status === 'delivered' || t.status === 'invoiced') {
    if (a.phase === 'at_delivery') return { ...a, phase: 'delivered' };
    if (early || a.phase === 'to_delivery') {
      await stopGps();
      return said({ ...a, phase: 'done' }, 'Trip is already delivered — tracking is off');
    }
  }
  if (t.status === 'in_transit' && early) return { ...a, phase: 'to_delivery', probe: false };
  return { ...a, pickup: pickupOf(t) ?? a.pickup, delivery: deliveryOf(t) ?? a.delivery };
}

/** Called by the trip screen with a fresh copy of the trip. */
export async function syncWith(t: Trip) {
  const a = await getActive();
  if (!a || a.id !== t.id || a.phase === 'done') return;
  const b = await follow(a, t);
  if (JSON.stringify(b) !== JSON.stringify(a)) await save(b);
}

// ---------- start / stop ----------

async function fenceOff() {
  if (Platform.OS !== 'ios') return;
  try {
    if (await Location.hasStartedGeofencingAsync(TRIP_FENCE)) await Location.stopGeofencingAsync(TRIP_FENCE);
  } catch {
    // Already stopped.
  }
}

/** Monitors the trip's stops as regions (iPhone). Quiet no-op without "Always" location: the trip still runs while the app is alive. */
async function fenceOn(a: Active) {
  if (Platform.OS !== 'ios') return;
  try {
    const bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted) return;
    const at: [string, LngLat | null][] = [['pickup', a.pickup], ['delivery', a.delivery], ...(a.stops ?? []).map((x): [string, LngLat] => [stopKey(x), x.at])];
    const regions = at.filter((r): r is [string, LngLat] => !!r[1]).map(([identifier, p]) => ({ identifier, latitude: p[1], longitude: p[0], radius: RADIUS_M, notifyOnEnter: true, notifyOnExit: true }));
    if (regions.length) await Location.startGeofencingAsync(TRIP_FENCE, regions);
  } catch {
    // Region monitoring is a second way to wake the app, never a reason to fail the trip.
  }
}

async function stopGps() {
  await fenceOff();
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TRIP_TASK)) await Location.stopLocationUpdatesAsync(TRIP_TASK);
  } catch {
    // Already stopped.
  }
}

export const gpsRunning = () => Location.hasStartedLocationUpdatesAsync(TRIP_TASK).catch(() => false);

/** Starts (or restarts) the background GPS. Must be called while the app is on screen: Android only lets a visible app start it. */
export async function startGps() {
  if (await gpsRunning()) return;
  await Location.startLocationUpdatesAsync(TRIP_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 10_000,
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    activityType: Location.ActivityType.AutomotiveNavigation,
    foregroundService: {
      notificationTitle: 'LoadBoot trip is running',
      notificationBody: 'Checking you in at pickup and delivery, and sharing your location with your dispatcher.',
      notificationColor: '#0883F7',
      killServiceOnDestroy: false,
    },
  });
}

/**
 * "I am on my way": record the driver's consent to share location for this trip, tell
 * dispatch, and start the GPS. `gps: false` is the staging test drive, which feeds its own fixes.
 */
export async function beginTrip(t: Trip, here: Fix | null, opts: { gps: boolean } = { gps: true }) {
  if (t.status !== 'planned' && t.status !== 'dispatched' && t.status !== 'in_transit') throw new Error('This trip is not active.');
  if (!pickupOf(t) || !deliveryOf(t)) throw new Error('This trip has no map pins yet, so check-in cannot run.');
  // extra stops and how far the trip already is through them (another phone or the website may have run some)
  const stops = await loadStops(t.load_id).catch(() => {
    throw new Error('Could not read this load’s stops. Check your internet and press again.');
  });
  const prog = stops.length ? await stopsProgress(t.id, stops).catch(() => ({ xs: 0, atStop: false })) : { xs: 0, atStop: false };

  await call('cc_pocket_set_consent', { p_trip: t.id, p_consent: true });
  if (t.status === 'planned') {
    // Shows on the dispatcher's and broker's timeline; the trip works without it.
    await call('cc_trip_checkin', { p_trip: t.id, p_lat: here?.lat ?? null, p_lng: here?.lng ?? null, p_note: 'Driver is on the way to the pickup', p_source: 'manual_checkin' }).catch(() => {});
  }
  if (opts.gps) await startGps();
  const withFence = opts.gps;
  retryAt = 0;
  lastPost = 0;
  lastSync = Date.now();
  // 'dispatched' does not say the truck checked in: a dispatcher can set it too, and without an arrival on the server
  // the trip can never go in_transit (cc_pocket_advance_trip). So standing inside the circle, ask for the check-in now
  // ("already recorded" counts as done) and open at the pickup; anywhere else the first sharp fix settles it (`probe` in step()).
  let atA = false;
  if (t.status === 'dispatched' && here && metres([here.lng, here.lat], pickupOf(t)!) <= RADIUS_M) atA = await arrive(t.id, 'pickup', here).then(() => true, () => false);
  const phase: Phase = t.status === 'in_transit' ? 'to_delivery' : atA ? 'at_pickup' : 'to_pickup';
  await save(
    said(
      { id: t.id, pickup: pickupOf(t), delivery: deliveryOf(t), phase, stops, xs: prog.xs, atStop: prog.atStop && phase === 'to_delivery', probe: t.status === 'dispatched' && !atA, left: false, noPost: false, note: null, bad: false, log: [] },
      phase === 'to_pickup' ? 'Trip started — on the way to pickup' : phase === 'at_pickup' ? 'Tracking started — at the pickup' : 'Tracking started — on the road',
    ),
  );
  if (withFence) await fenceOn((await getActive())!);
}

/**
 * "Checking you in at the pickup…": the driver's own press inside a stop's circle (web: doArrive / doArriveStop).
 * The same server call the GPS makes there; whichever comes first wins.
 */
export async function arriveNow(here: Fix | null) {
  if (!here) throw new Error('Waiting for GPS — check-in needs your location.');
  for (let i = 0; busy && i < 50; i++) await new Promise((r) => setTimeout(r, 200));
  busy = true;
  try {
    const a = await getActive();
    if (!a) return;
    const s = nextStop(a);
    if (a.phase === 'to_pickup') {
      await arrive(a.id, 'pickup', here);
      await save(said({ ...a, phase: 'at_pickup', probe: false }, 'Checked in at pickup'));
    } else if (s && !a.atStop) {
      await arrive(a.id, stopKey(s) as StopName, here);
      await save(said({ ...a, atStop: true }, `Checked in at stop ${(a.xs ?? 0) + 1}/${a.stops!.length}`));
    } else if (a.phase === 'to_delivery' && !s) {
      await arrive(a.id, 'delivery', here);
      await save(said({ ...a, phase: 'at_delivery' }, 'Checked in at delivery'));
    }
  } finally {
    busy = false;
  }
}

/**
 * "Loaded — leaving pickup": the driver's own press at A (web: doDepartPickup). The same two
 * server calls the GPS makes when the truck drives out of the circle; whichever comes first wins.
 */
export async function leavePickup(here: Fix | null) {
  // let a GPS fix that is being handled finish first, so its result is not written over this one
  for (let i = 0; busy && i < 50; i++) await new Promise((r) => setTimeout(r, 200));
  busy = true;
  try {
    const a = await getActive();
    if (!a || a.phase !== 'at_pickup') return;
    await settled('cc_trip_depart', { p_trip: a.id, p_stop: 'pickup', p_lat: here?.lat ?? null, p_lng: here?.lng ?? null }, /already|no open/i);
    await rolling(a.id);
    await save(said({ ...a, phase: 'to_delivery' }, 'Left pickup — on the road'));
  } finally {
    busy = false;
  }
}

/** "Done here — leaving stop N": the driver's own press at an extra stop (web: doDepartStop). */
export async function leaveStop(here: Fix | null) {
  for (let i = 0; busy && i < 50; i++) await new Promise((r) => setTimeout(r, 200));
  busy = true;
  try {
    const a = await getActive();
    const s = a ? nextStop(a) : null;
    if (!a || !s || !a.atStop) return;
    const n = (a.xs ?? 0) + 1;
    const of = a.stops!.length;
    await settled('cc_trip_depart', { p_trip: a.id, p_stop: stopKey(s), p_lat: here?.lat ?? null, p_lng: here?.lng ?? null }, /already|no open/i);
    await save(said({ ...a, atStop: false, xs: n }, `Stop ${n}/${of} done — next: ${n < of ? `stop ${n + 1}` : 'final delivery'}`));
  } finally {
    busy = false;
  }
}

/** The driver's own press, after the receiver has released the truck. */
export async function markDelivered() {
  const a = await getActive();
  if (!a) return;
  await call('cc_pocket_advance_trip', { p_trip: a.id, p_status: 'delivered' });
  await save(a.left ? said({ ...a, phase: 'done' }, 'Delivered — trip complete') : said({ ...a, phase: 'delivered' }, 'Delivered — tracking stops when you leave the receiver'));
}

/** Stops everything and forgets the trip on this phone (sign-out, or starting another trip). Nothing changes on the server. */
export async function endTrip() {
  stopSim();
  await stopGps();
  await save(null);
}

// ---------- the background task ----------

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TRIP_TASK, async ({ data, error }) => {
  const l = data?.locations?.[data.locations.length - 1];
  if (error || !l) return;
  // Android starts this task again by itself after a phone restart; with no trip to run, switch it off.
  if (!(await getActive())) return stopGps();
  await onFix({ lat: l.coords.latitude, lng: l.coords.longitude, acc: l.coords.accuracy });
});

// iPhone woke the app because the truck crossed a stop's circle (also after the app was swiped away).
TaskManager.defineTask(TRIP_FENCE, async ({ error }) => {
  if (error) return;
  const a = await getActive();
  if (!a || a.phase === 'done') return fenceOff();
  // the GPS task may have died with the app: start it again, then handle one fix now
  if (!(await gpsRunning())) await startGps().catch(() => {});
  const l = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null)) ?? (await Location.getLastKnownPositionAsync().catch(() => null));
  if (l) await onFix({ lat: l.coords.latitude, lng: l.coords.longitude, acc: l.coords.accuracy });
});

// ---------- staging test drive ----------
// Drives the whole trip from a chair: towards A, 80 s at the dock, along the road to B (50 s at
// each extra stop), a stop until "Mark delivered" is pressed, then away from B. Every server call
// is the real one; only the positions are made up. The trip screen offers it on staging builds and
// to training carriers (web: trip-map.js toggleSim, bl_train_0548).

let simRun = 0;
/** Where the test drive's made-up truck is, for the map. */
let simFix: LngLat | null = null;
export const simPosition = () => simFix;
export const simRunning = () => simOn;

/** The dock times of the web simulation (trip-map.js toggleSim): long enough to watch the detention clock run. */
const DOCK_MS = 80_000;
const STOP_DOCK_MS = 50_000;
/** What the test drive says over the map as it goes (the web simulation's flash lines). One listener: the open trip map. */
let simSay: ((msg: string) => void) | null = null;
export function onSimNote(fn: (msg: string) => void) {
  simSay = fn;
  return () => {
    if (simSay === fn) simSay = null;
  };
}

export function stopSim() {
  simOn = false;
  simRun++;
}

const between = (a: LngLat, b: LngLat, n: number): LngLat[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n] as LngLat);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function startSim(road: LngLat[] | null) {
  const a = await getActive();
  if (!a?.pickup || !a.delivery || simOn) return;
  simOn = true;
  const run = ++simRun;
  const P = a.pickup;
  const D = a.delivery;
  // with extra stops the truck drives THROUGH each one (P → S1 → … → D), a road leg at a time
  const thin = (line: LngLat[]) => line.filter((_, i) => i % Math.max(1, Math.ceil(line.length / 40)) === 0);
  let path: LngLat[];
  if (a.stops?.length) {
    const wps = [P, ...a.stops.map((s) => s.at), D];
    path = [];
    for (let i = 0; i < wps.length - 1; i++) {
      const leg = await roadRoute(wps[i], wps[i + 1]);
      path.push(...thin(leg?.line ?? [wps[i], wps[i + 1]]), wps[i + 1]);
    }
  } else path = [...thin(road?.length ? road : [P, D]), D];
  // where on the path each extra stop sits: the truck waits there until its departure is due
  const stopAt = (a.stops ?? []).map((s) => path.findIndex((p) => p[0] === s.at[0] && p[1] === s.at[1]));
  const towards = between([P[0], P[1] + 0.02], P, 8); // from about 2 km north of A
  const away = between(D, [D[0], D[1] + 0.02], 8);
  let ti = 0, pi = 0, wi = 0, dockTill = 0, atB = 0;
  const stoodTill: Record<number, number> = {};
  const say = (msg: string) => simSay?.(msg);
  while (simOn && run === simRun) {
    const s = await getActive();
    if (!s || s.phase === 'done' || s.left) break;
    const xs = s.xs ?? 0;
    let pt: LngLat;
    if (s.phase === 'to_pickup') pt = towards[Math.min(ti++, towards.length - 1)];
    else if (s.phase === 'at_pickup' && !dockTill) {
      dockTill = Date.now() + DOCK_MS;
      say('⏳ Dock time (80s) — watch the detention proof build');
      pt = P;
    } else if (s.phase === 'at_pickup' && Date.now() < dockTill) pt = P;
    else if (s.phase === 'to_delivery' && s.atStop && !stoodTill[xs]) {
      stoodTill[xs] = Date.now() + STOP_DOCK_MS;
      say(`⏳ Extra stop ${xs + 1} dock time (50s) — stop-off + detention proof building`);
      pt = s.stops![xs].at;
    } else if (s.phase === 'to_delivery' && s.atStop && Date.now() < stoodTill[xs]) pt = s.stops![xs].at;
    else if (s.phase === 'to_delivery' && !s.atStop && xs < (s.stops?.length ?? 0) && stopAt[xs] >= 0 && pi >= stopAt[xs]) pt = s.stops![xs].at; // do not drive past a stop that has not answered yet
    else if (s.phase === 'at_pickup' || s.phase === 'to_delivery') pt = path[Math.min(++pi, path.length - 1)];
    else if (s.phase === 'at_delivery') {
      if (++atB === 2) say('🏁 Simulation complete — mark it delivered'); // a tick after the check-in's own message
      pt = D;
    }
    else pt = away[Math.min(wi++, away.length - 1)];
    simFix = pt;
    listeners.forEach((fn) => fn(s));
    await onFix({ lat: pt[1], lng: pt[0], acc: 5 }, 'sim');
    await sleep(1500);
  }
  if (run === simRun) simOn = false;
  simFix = null;
  listeners.forEach((fn) => fn(state ?? null));
}
