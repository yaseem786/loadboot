// One trip on a native map: pickup (A), delivery (B), their 800 m check-in circles, the
// road route, and where the driver is now. "I am on my way" starts the trip: from then on
// lib/trip-task.ts checks the driver in and out by GPS, with the app open or closed.
// Map engine: MapLibre with OpenStreetMap vector tiles (no API key, no billing).

import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Easing, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isTraining } from '@/components/training-banner';
import { Glyph } from '@/components/glyph';
import { T } from '@/components/ui';
import { ENV } from '@/lib/env';
import { askTrip, type TripIntent } from '@/lib/trip-intent';
import { arriveNow, beginTrip, endTrip, getActive, gpsRunning, leavePickup, leaveStop, markDelivered, nextStop, onSimNote, simPosition, simRunning, startGps, startSim, stopSim, subscribe, syncWith, type Active, type Phase } from '@/lib/trip-task';
import {
  boundsOf,
  cachedTrip,
  deliveryOf,
  fetchTrips,
  isLive,
  loadStops,
  fmtMiles,
  fmtMins,
  metres,
  pickupOf,
  pinTrip,
  RADIUS_M,
  ring,
  roadRoute,
  stage,
  type LngLat,
  type Route,
  type Trip,
  type XStop,
} from '@/lib/trips';
import { NavBox, useTurnNav, useVoice } from '@/screens/trips/nav';
import { ActBtn, AutoRow, Coach, Flash, Hero, Journey, LIFT, NavRow, Notice, ProofRow, PushAsk, RouteCard, SoftBtn, Stats, WarnGate, money, puIn, type Gate, type Toast } from '@/screens/trips/map-parts';
import { brand, font, radius, space, useTheme } from '@/theme/tokens';

const STYLE = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
// Satellite, as the web map's third look (trip-map.js TILES.sat): Esri World Imagery, no key.
const SAT = {
  version: 8 as const,
  sources: { sat: { type: 'raster' as const, tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' } },
  layers: [{ id: 'sat', type: 'raster' as const, source: 'sat' }],
};
// day → dark → satellite → day; the button shows what the next tap gives (trip-map.js MODE_ICON / MODE_NEXT)
type Look = 'day' | 'dark' | 'sat';
const LOOK_NEXT: Record<Look, Look> = { day: 'dark', dark: 'sat', sat: 'day' };
const LOOK_ICON: Record<Look, string> = { day: 'moon', dark: 'globe', sat: 'sun' };
const LOOK_KEY = 'lb:mapstyle';
const USA: [number, number, number, number] = [-124.8, 24.5, -66.9, 49.4];

const PURPLE = '#a855f7'; // the web map's colour for an extra stop (trip-map.js :277)

type Me = { at: LngLat; acc: number | null; speed: number | null; /** degrees from north the truck is moving; null when the phone does not know */ head: number | null };

/** "11:17 AM" today, "Thu 11:17 AM" on another day — a leg can be longer than a day */
const arriveAt = (at: number, now: number) => {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date(now).toDateString() ? time : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`;
};

/** " · Thu 11:17 AM" for a stop's planned time; "" when there is none */
const when = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? ` · ${d.toLocaleDateString([], { weekday: 'short' })} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
};

/** degrees from north, going from a to b */
const bearing = (a: LngLat, b: LngLat) => {
  const r = Math.PI / 180, dl = (b[0] - a[0]) * r;
  const y = Math.sin(dl) * Math.cos(b[1] * r), x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos(dl);
  return (Math.atan2(y, x) / r + 360) % 360;
};

// The green message the web map drops in when the trip moves on (trip-map.js doArrive / doDepart… / Mark delivered).
const MOVED: Partial<Record<Phase, string>> = {
  at_pickup: '✓ Checked in at pickup — broker notified',
  to_delivery: '🚛 On the road — departure recorded, detention stamped',
  at_delivery: '✓ Checked in at delivery — almost done',
  delivered: '🏁 Delivered ✓ — tracking stays ON until you leave the receiver (800 m) so your dock time is GPS-proven for detention.',
  done: '✓ Left the receiver — dock time recorded. Tracking ended.',
};
const GATE_LEAVE: Gate = {
  title: '⚠ Only if you’re actually rolling out',
  body: 'Tap this only once you’re LOADED and driving out of the facility. Your detention is measured until you leave — tapping while the dock still has you can cost your detention pay. It also records automatically the moment you drive 800 m out, so you can just drive.',
  cta: '🚛 Yes, I’m loaded & leaving',
};
const GATE_DELIVERED: Gate = {
  title: '⚠ Has the receiver released you?',
  body: 'Mark delivered ONLY after the facility has finished unloading and released you. Your dock time (detention) is measured until then — marking early can lose your detention proof. Tracking keeps running until you drive out of the receiver.',
  cta: '✓ Yes, unloaded & released',
};

// The badge beside the rate, for each part of a running trip.
const PHASE: Record<Phase, { badge: string; tone: 'info' | 'warn' | 'ok' }> = {
  to_pickup: { badge: 'GOING TO PICKUP', tone: 'info' },
  at_pickup: { badge: 'AT PICKUP', tone: 'warn' },
  to_delivery: { badge: 'ON THE ROAD', tone: 'warn' },
  at_delivery: { badge: 'AT DELIVERY', tone: 'warn' },
  delivered: { badge: 'DELIVERED', tone: 'ok' },
  done: { badge: 'TRIP COMPLETE', tone: 'ok' },
};

function Pin({ letter, color }: { letter: string; color: string }) {
  // web: a 30px circle with a 4px halo of its own colour and a drop shadow (trip-map.js :233)
  return (
    <View style={[styles.pin, { backgroundColor: color, boxShadow: `0px 0px 0px 4px ${color}47, 0px 4px 10px rgba(0,0,0,0.35)` }]}>
      <Text style={styles.pinText}>{letter}</Text>
    </View>
  );
}

const PULSE = 90 / 46; // the ring grows 22px past the 46px disc on every side
/** The truck itself (trip-map.js truckIcon): a 46px orange disc with the truck, turned to the way it is moving, and
 *  an orange ring that spreads out of it every 2 s (the web's lbpulse). */
function Truck({ head }: { head: number | null }) {
  const [beat] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // each beat starts the next one (Animated.loop ran once and stopped in the browser preview)
    let alive = true;
    const run = () => {
      beat.setValue(0);
      Animated.timing(beat, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => finished && alive && run());
    };
    run();
    return () => {
      alive = false;
      beat.stopAnimation();
    };
  }, [beat]);
  return (
    <View pointerEvents="none" style={styles.truckBox}>
      <Animated.View
        style={[styles.pulse, { opacity: beat.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.45, 0, 0] }), transform: [{ scale: beat.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, PULSE, PULSE] }) }] }]}
      />
      <View style={[styles.truck, head != null ? { transform: [{ rotate: `${Math.round(head)}deg` }] } : null]}>
        <Text style={{ fontSize: 23 }}>🚛</Text>
      </View>
    </View>
  );
}

// The dots that run along the trip's road from A to B (trip-map.js .lb-flow: 2px dots 16px apart on a 2.5px line,
// one 18px step every 1.1 s). The map has no dash offset, so the same dash is drawn 9 times a step, each a little
// further on. Lengths are in line widths (0.8 = 2px, 6.4 = 16px); a pattern has to open with a dash, so it opens with one of no length.
const FLOW_FRAMES = Array.from({ length: 9 }, (_, k) => [0, 0.8 * k, 0.8, 6.4 - 0.8 * k]);
/** `source` is handed in by the GeoJSONSource this sits in. */
function Flow({ color, source }: { color: string; source?: string }) {
  const [k, setK] = useState(0);
  useEffect(() => {
    // not while the app is in the background: a running trip keeps this screen alive there
    const t = setInterval(() => AppState.currentState === 'active' && setK((n) => (n + 1) % FLOW_FRAMES.length), 1100 / FLOW_FRAMES.length);
    return () => clearInterval(t);
  }, []);
  const paint = { 'line-color': color, 'line-width': 2.5, 'line-opacity': 0.9, 'line-dasharray': FLOW_FRAMES[k], 'line-dasharray-transition': { duration: 0, delay: 0 } };
  return <Layer id="lb-route-flow" type="line" source={source} layout={{ 'line-join': 'round' }} paint={paint as never} />;
}

/** The point of another road that lies furthest from the road in use: where its "+N min" label sits. */
function apart(line: LngLat[], main: LngLat[]): LngLat {
  const some = (l: LngLat[], n: number) => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0);
  const m = some(main, 120);
  let best = line[Math.floor(line.length / 2)], far = -1;
  for (const p of some(line, 60)) {
    let d = Infinity;
    for (const q of m) d = Math.min(d, metres(p, q));
    if (d > far) {
      far = d;
      best = p;
    }
  }
  return best;
}

export default function TripMap() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const camera = useRef<CameraRef>(null);

  const [trip, setTrip] = useState<Trip | null>(() => cachedTrip(id));
  const [missing, setMissing] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const [noRoad, setNoRoad] = useState(false); // the road route could not be fetched: draw A→B straight, as the web map does
  useKeepAwake(); // the screen stays on while the trip map is open (web: wake lock)
  const [me, setMe] = useState<Me | null>(null);
  const [gps, setGps] = useState<'asking' | 'on' | 'denied'>('asking');
  // null = not chosen: the camera stays on the truck while it is on the road (web: follow starts on)
  const [follow, setFollow] = useState<boolean | null>(null);
  // the map's look: the app's own light/dark until the driver picks one (kept on the phone, web: lb:mapstyle)
  const [look, setLook] = useState<Look | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(LOOK_KEY).then((v) => (v === 'day' || v === 'dark' || v === 'sat') && setLook(v), () => {});
  }, []);
  // "immersive": on the road the buttons fade and the sheet folds by itself; a tap on the map brings them back (web: autoImmerse / setChrome)
  const [chrome, setChrome] = useState(true);
  const chromeRef = useRef(true);
  const drivingRef = useRef(false);
  const lastReveal = useRef(0);
  const simWas = useRef<LngLat | null>(null);
  const [simHead, setSimHead] = useState<number | null>(null);
  // The first open downloads the map over the phone's data, which can take a while.
  const [mapReady, setMapReady] = useState(false);
  // The trip this phone is running (lib/trip-task.ts) — maybe this one, maybe another.
  const [active, setActive] = useState<Active | null>(null);
  const [activeRead, setActiveRead] = useState(false); // the phone's running trip has been read (it starts as "none" before that)
  const [running, setRunning] = useState(true);
  const [busy, setBusy] = useState(false);
  // iPhone only: false = location is "While Using", so swiping the app away ends tracking (null = not checked / not an iPhone)
  const [always, setAlways] = useState<boolean | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    Location.getBackgroundPermissionsAsync().then((p) => setAlways(p.granted), () => {});
  }, []);
  const [err, setErr] = useState<string | null>(null);
  const [simAt, setSimAt] = useState<LngLat | null>(null);
  // "⛶ Full map" folds the sheet down to one line; "🗂 Trip details" opens it again (trip-map.js :384)
  const [collapsed, setCollapsed] = useState(false);
  const immerse = useCallback((speed: number) => {
    if (!drivingRef.current || speed <= 2 || !chromeRef.current) return;
    if (!lastReveal.current) lastReveal.current = Date.now();
    else if (Date.now() - lastReveal.current > 12000) {
      setChrome(false);
      setCollapsed(true); // full map while driving
    }
  }, []);
  const reveal = () => {
    lastReveal.current = Date.now();
    setChrome(true);
  };
  const [toast, setToast] = useState<Toast | null>(null);
  const flash = useCallback((msg: string, bad?: boolean) => setToast({ k: Date.now(), msg, bad }), []);
  // the test drive says what it is doing ("⏳ Dock time (80s) …") while this map is open
  useEffect(() => onSimNote(flash), [flash]);
  // a training carrier is never at the pickup: its trip map offers the test drive on the live server too (bl_train_0548)
  const [sheetH, setSheetH] = useState(0);
  const [canSim] = useState(() => !ENV.isProduction || isTraining());
  // the warning card before a manual step, and what "yes" runs
  const [gate, setGate] = useState<{ g: Gate; run: () => Promise<void> } | null>(null);
  // the pickup countdown is read off the clock: draw it again every half minute
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  // docs / POD / emergency live on the trip's card in My Loads: close the map and open them there (app.js :5860)
  const leave = (k: TripIntent['k']) => {
    askTrip(String(id), k);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  useEffect(() => {
    const see = (a: Active | null) => {
      setActive(a);
      setActiveRead(true);
      const at = simPosition();
      setSimAt(at);
      if (at && simRunning()) {
        const was = simWas.current;
        if (was && (was[0] !== at[0] || was[1] !== at[1])) setSimHead(bearing(was, at));
        simWas.current = at;
        immerse(16); // the test drive moves at the web simulation's 16 m/s
      }
      gpsRunning().then(setRunning);
    };
    getActive().then(see);
    return subscribe(see);
  }, [immerse]);

  // The load's extra stops between A and B (purple pins). null = the server has not answered yet: no start
  // button until it has, or a slow network would start a trip without its stops.
  // the answer is kept with the load it belongs to, so another load starts from "not answered" by itself
  const [stopsAns, setStopsAns] = useState<{ load: string; stops: XStop[] } | null>(null);
  const loadId = trip?.load_id ?? null;
  const xStops = stopsAns && stopsAns.load === loadId ? stopsAns.stops : null;
  useEffect(() => {
    if (!loadId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ask = () =>
      loadStops(loadId).then(
        (stops) => alive && setStopsAns({ load: loadId, stops }),
        () => {
          if (alive) timer = setTimeout(ask, 5000);
        },
      );
    ask();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [loadId]);

  const mine = active && active.id === id ? active : null;
  const phase = mine?.phase ?? null;
  // the extra stop this running trip is heading to or standing at (null: none left, or not on the road yet)
  const xStop = mine ? nextStop(mine) : null;
  const xN = (mine?.xs ?? 0) + 1;
  const xOf = mine?.stops?.length ?? 0;
  const atStop = !!xStop && !!mine?.atStop;
  // a stop was checked in or left (by GPS or by the button): the web map's two green messages
  const wasStop = useRef<{ id: string; xs: number; at: boolean } | null>(null);
  const curXs = mine?.xs ?? 0;
  const curAt = !!mine?.atStop;
  useEffect(() => {
    const before = wasStop.current;
    wasStop.current = mine ? { id: mine.id, xs: curXs, at: curAt } : null;
    if (!mine || !before || before.id !== mine.id || !xOf) return;
    if (curXs > before.xs) flash(`🚛 Stop ${curXs}/${xOf} done — dock time + stop-off fee recorded. Next: ${curXs < xOf ? `stop ${curXs + 1}` : 'final delivery'}`);
    else if (curAt && !before.at) flash(`✓ Checked in at stop ${curXs + 1}/${xOf} — its own detention clock is running`);
  }, [mine, curXs, curAt, xOf, flash]);
  // The trip moved on (by GPS or by a button): say so over the map, as the web does.
  const was = useRef<{ id: string; phase: Phase } | null>(null);
  useEffect(() => {
    const before = was.current;
    was.current = phase ? { id: String(id), phase } : null;
    if (phase && before && before.id === String(id) && before.phase !== phase && MOVED[phase]) flash(MOVED[phase]!);
  }, [id, phase, flash]);
  // Checked in at a stop: the folded sheet opens again and the buttons come back, so "Loaded — leaving pickup" / "Mark delivered" is in sight.
  const standing = phase === 'at_pickup' || phase === 'at_delivery' || (!!mine?.atStop && phase === 'to_delivery');
  useEffect(() => {
    if (!standing) return;
    const t = setTimeout(() => {
      lastReveal.current = Date.now();
      setChrome(true);
      setCollapsed(false);
    }, 0);
    return () => clearTimeout(t);
  }, [standing]);
  // A step the server refused (trip-task keeps the reason in its note): show it in red.
  const refused = mine?.bad ? mine.note : null;
  useEffect(() => {
    if (!refused) return;
    const t = setTimeout(() => flash(refused, true), 0);
    return () => clearTimeout(t);
  }, [refused, flash]);
  // A check-in changes the trip on the server: read it again so this screen and the list agree.
  useEffect(() => {
    if (!phase) return;
    fetchTrips()
      .then(() => {
        const t = cachedTrip(id);
        if (t) {
          setTrip(t);
          syncWith(t);
        }
      })
      .catch(() => {});
  }, [id, phase]);

  // Opened straight from a link or after a restart: the list was never loaded.
  useEffect(() => {
    if (trip) return;
    fetchTrips()
      .then(() => {
        const t = cachedTrip(id);
        if (t) setTrip(t);
        else setMissing(true);
      })
      .catch(() => setMissing(true));
  }, [id, trip]);

  // A trip that came without pins: find its two places once, as the web map does on open (trip-map.js :240).
  // the id of the trip whose lookup has ended without both pins; until then a pin-less trip reads "finding…"
  const [pinFailed, setPinFailed] = useState<string | null>(null);
  const pinTried = useRef<string | null>(null);
  useEffect(() => {
    if (!trip || (pickupOf(trip) && deliveryOf(trip)) || pinTried.current === trip.id) return;
    const tid = trip.id;
    pinTried.current = tid;
    pinTrip(trip)
      .catch(() => null)
      .then((t) => {
        if (pinTried.current !== tid) return;
        if (t) setTrip(t);
        if (!t || !pickupOf(t) || !deliveryOf(t)) setPinFailed(tid);
      });
  }, [trip]);
  const A = useMemo(() => (trip ? pickupOf(trip) : null), [trip]);
  const B = useMemo(() => (trip ? deliveryOf(trip) : null), [trip]);
  const st = trip ? stage(trip) : null;
  const heading: 'pickup' | 'delivery' | null = phase ? (phase === 'to_pickup' || phase === 'at_pickup' ? 'pickup' : phase === 'done' ? null : 'delivery') : (st?.target ?? null);
  const target = xStop ? xStop.at : heading === 'pickup' ? A : heading === 'delivery' ? B : null;

  useEffect(() => {
    if (!A || !B) return;
    let alive = true;
    roadRoute(A, B).then((r) => {
      if (!alive) return;
      setRoute(r);
      setNoRoad(!r);
    });
    return () => {
      alive = false;
    };
  }, [A, B]);

  // The driver's own position, only while this screen is open.
  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    let alive = true;
    (async () => {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!alive) return;
      if (!p.granted) return setGps('denied');
      setGps('on');
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 }, (l) => {
        const speed = l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed : null;
        // a standing phone reports a heading that spins: keep the truck as it was unless it is moving
        setMe((m) => ({ at: [l.coords.longitude, l.coords.latitude], acc: l.coords.accuracy, speed, head: l.coords.heading != null && l.coords.heading >= 0 && (speed ?? 0) > 1 ? l.coords.heading : (m?.head ?? null) }));
        if (!simRunning()) immerse(speed ?? 0);
      });
      if (!alive) sub.remove();
    })().catch(() => alive && setGps('denied'));
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [immerse]);

  // the sheet covers the lower 56% of the screen at most: the trip is framed in what is left above it
  const sheetMax = Math.round(win.height * 0.56);
  const pad = useMemo(() => ({ top: insets.top + 110, bottom: sheetMax + 24, left: 70, right: 100 }), [insets.top, sheetMax]);

  const frame = useCallback(() => {
    const pts = [A, B, ...(xStops ?? []).map((x) => x.at), ...(route?.line ?? [])].filter(Boolean) as LngLat[];
    if (pts.length === 1) camera.current?.easeTo({ center: pts[0], zoom: 12 });
    else if (pts.length) camera.current?.fitBounds(boundsOf(pts), { padding: pad, duration: 600 });
  }, [A, B, xStops, route, pad]);

  const showAll = () => {
    setFollow(false);
    frame();
  };
  // Frame the whole trip once the stops (and then the route) are known.
  useEffect(() => {
    const t = setTimeout(frame, 300);
    return () => clearTimeout(t);
    // frame changes when the stops or the route arrive — exactly when to re-frame.
  }, [frame]);

  const circles = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: [
        ...(A ? [{ type: 'Feature' as const, properties: { color: brand.blue }, geometry: { type: 'Polygon' as const, coordinates: [ring(A)] } }] : []),
        ...(B ? [{ type: 'Feature' as const, properties: { color: brand.orange }, geometry: { type: 'Polygon' as const, coordinates: [ring(B)] } }] : []),
        ...(xStops ?? []).map((x) => ({ type: 'Feature' as const, properties: { color: PURPLE }, geometry: { type: 'Polygon' as const, coordinates: [ring(x.at)] } })),
      ],
    }),
    [A, B, xStops],
  );
  const routeLine = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: route || (noRoad && A && B) ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route ? route.line : [A!, B!] } }] : [],
    }),
    [route, noRoad, A, B],
  );
  // On a staging test drive the dot is the made-up truck, not the phone.
  const sim = simRunning();
  const dot = sim && simAt ? simAt : me?.at;

  const toGo = dot && target ? metres(dot, target) : null;
  const spd = sim ? 16 : (me?.speed ?? 0);
  // Turn-by-turn: only while this phone runs the trip and the truck is on the road (not standing at a stop).
  const driving = !!mine && (phase === 'to_pickup' || phase === 'to_delivery') && !atStop;
  useEffect(() => {
    drivingRef.current = driving;
    chromeRef.current = chrome;
  }, [driving, chrome]);
  // The camera rides with the truck, closer when slow and wider when fast (trip-map.js handleFix); standing still it keeps the zoom.
  const following = follow ?? driving;
  const rode = useRef(false);
  useEffect(() => {
    if (!following || !dot) {
      rode.current = false;
      return;
    }
    const zoom = spd > 22 ? 13 : spd > 13 ? 14 : spd > 6 ? 15 : 16;
    camera.current?.easeTo({ center: dot, duration: 500, ...(spd > 2 || !rode.current ? { zoom } : null) });
    rode.current = true;
    // the speed is read with the fix it came with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [following, dot]);
  const mapLook: Look = look ?? (scheme === 'dark' ? 'dark' : 'day');
  const nextLook = () => {
    const n = LOOK_NEXT[mapLook];
    setLook(n);
    AsyncStorage.setItem(LOOK_KEY, n).catch(() => {});
    // the button shows the NEXT look, so say which one the map is on now
    flash(n === 'sat' ? '🛰️ Satellite map — tap ☀️ for the street map with place names' : n === 'dark' ? '🌙 Dark map' : '☀️ Day map');
  };
  const [voice, flipVoice] = useVoice(flash);
  const nav = useTurnNav(driving, `${phase}:x${curXs}`, dot ?? null, target, voice, flash);
  const [navH, setNavH] = useState(0);
  const navLines = {
    type: 'FeatureCollection' as const,
    features: nav.route
      ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: nav.route.line } }]
      : driving && dot && target // no road yet: a dashed line straight to the stop (web: feeder)
        ? [{ type: 'Feature' as const, properties: { feeder: 1 }, geometry: { type: 'LineString' as const, coordinates: [dot, target] } }]
        : [],
  };
  const navAlts = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: nav.alts.map((a) => ({ type: 'Feature' as const, properties: { i: a.i }, geometry: { type: 'LineString' as const, coordinates: a.rt.line } })),
    }),
    [nav.alts],
  );
  // "+3 min" on each other road, where it runs furthest from the road in use (web: the grey line's tooltip)
  const navRoute = nav.route;
  const altTags = useMemo(() => (navRoute ? nav.alts.map((a) => ({ i: a.i, at: apart(a.rt.line, navRoute.line), extra: a.rt.min - navRoute.min })) : []), [nav.alts, navRoute]);
  const noPins = !!trip && (!A || !B);
  const finding = noPins && pinFailed !== trip?.id;
  const delivered9 = phase === 'delivered' || phase === 'done' || trip?.status === 'delivered' || trip?.status === 'invoiced';

  const guard = async (job: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await job();
    } catch (e) {
      const msg = (e as Error)?.message || 'Could not update the trip.';
      setErr(msg);
      flash(msg, true);
    } finally {
      setRunning(await gpsRunning());
      setBusy(false);
    }
  };

  const begin = (testDrive: boolean) =>
    guard(async () => {
      if (!trip) return;
      if (!testDrive) {
        const p = await Location.requestForegroundPermissionsAsync();
        if (!p.granted) throw new Error('LoadBoot needs your location to check you in. Allow it in the phone settings, then press again.');
        // "Approximate" (Android) / Precise off (iPhone) gives fixes kilometres wide: the 800 m check-in would never fire.
        if (p.ios?.accuracy === 'reduced' || p.android?.accuracy === 'coarse')
          throw new Error('LoadBoot needs your precise location to check you in. Turn on "Precise location" for LoadBoot in the phone settings, then press again.');
        // iPhone: with "While Using" a swiped-away app stops tracking for good. "Always" lets the phone wake LoadBoot
        // again when the truck moves or reaches a stop. Refusing it does not block the trip.
        if (Platform.OS === 'ios') {
          const bg = await Location.requestBackgroundPermissionsAsync().catch(() => null);
          setAlways(!!bg?.granted);
        }
      }
      if (active && active.id !== trip.id) await endTrip();
      await beginTrip(trip, me ? { lat: me.at[1], lng: me.at[0], acc: me.acc } : null, { gps: !testDrive });
      if (testDrive) simGo();
    });
  const simGo = () => {
    startSim(route?.line ?? null);
    flash('🧪 Test drive started — sit back and watch the whole trip');
  };

  // the web map's Google Maps button: hand the drive to Google, say why to come back (trip-map.js gmapBtn)
  const gmaps = () => {
    const q = target ? target[1] + ',' + target[0] : encodeURIComponent((xStop ? xStop.address : heading === 'pickup' ? trip?.origin : trip?.destination) || '');
    if (!q) return flash('Stops not pinned yet — wait a moment.');
    Linking.openURL('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + q).catch(() => {});
    flash('Google Maps opened for navigation. Switch back to LoadBoot at each stop so your check-in and detention time are recorded.');
  };

  const start = (testDrive: boolean) => {
    if (active && active.id !== id && active.phase !== 'done')
      Alert.alert('Another trip is running', 'This phone is tracking a different trip. Stop that one and start this trip?', [
        { text: 'No', style: 'cancel' },
        { text: 'Yes, start this trip', onPress: () => begin(testDrive) },
      ]);
    else begin(testDrive);
  };

  // A trip that is already under way opens at its step and tracks from there, with no button to press
  // (web: getStep — the map watches the GPS from the moment it opens). Once per trip; if it cannot start
  // (location refused, another trip running on this phone) the "Start tracking this trip" button stays.
  const autoTried = useRef<string | null>(null);
  const under = trip?.status === 'dispatched' || trip?.status === 'in_transit';
  const canAuto = !!trip && under && activeRead && !busy && (!active || active.phase === 'done') && !!A && !!B && xStops != null && gps === 'on';
  useEffect(() => {
    if (!canAuto || !trip || autoTried.current === trip.id) return;
    const tid = trip.id;
    const t = setTimeout(() => {
      autoTried.current = tid;
      begin(false);
    }, 0);
    return () => clearTimeout(t);
    // begin is a new function on every draw; the conditions above are what matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAuto, trip?.id]);

  // inside the 800 m circle the check-in also has a button (web: doArrive / doArriveStop)
  const near = toGo != null && toGo <= RADIUS_M;
  const checkIn = () => guard(() => arriveNow(dot ? { lat: dot[1], lng: dot[0], acc: sim ? null : (me?.acc ?? null) } : null));
  // both manual steps go through the web's warning card first (trip-map.js warnGate)
  const leaving = () => setGate({ g: GATE_LEAVE, run: () => leavePickup(dot ? { lat: dot[1], lng: dot[0], acc: sim ? null : (me?.acc ?? null) } : null) });
  const doneHere = () => guard(() => leaveStop(dot ? { lat: dot[1], lng: dot[0], acc: sim ? null : (me?.acc ?? null) } : null));
  const delivered = () => setGate({ g: GATE_DELIVERED, run: markDelivered });

  // Speed · Dist left · Appt time (trip-map.js paint). Miles and mph, as the rest of this screen.
  const apptAt = heading === 'delivery' ? trip?.scheduled_delivery : trip?.scheduled_pickup;
  const stats = {
    speed: !sim && me?.speed != null ? `${Math.round(me.speed * 2.23694)} mph` : '—',
    dist: toGo != null ? fmtMiles(toGo) : '—',
    // heading to an extra stop: its own appointment time, or FCFS when it has a window (trip-map.js paint)
    appt: xStop && xStop.sched === 'Appointment' ? xStop.time || 'appt' : xStop && xStop.window ? 'FCFS' : trip?.pickup_mode === 'fcfs' ? 'FCFS' : apptAt && !Number.isNaN(new Date(apptAt).getTime()) ? new Date(apptAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—',
  };
  const left = toGo != null ? fmtMiles(toGo) : '';
  // the top of the sheet: a state line, one big number, and what it means
  const eyebrow = xStop ? (atStop ? 'CHECKED IN' : `TO STOP ${xN}/${xOf}`) : phase === 'at_pickup' || phase === 'at_delivery' ? 'CHECKED IN' : phase ? PHASE[phase].badge : (st?.label ?? '').toUpperCase();
  const tone0 = xStop ? 'warn' : phase ? PHASE[phase].tone : st?.tone;
  const heroTone: 'info' | 'warn' | 'ok' = tone0 === 'ok' ? 'ok' : tone0 === 'warn' ? 'warn' : 'info';
  const hero: { big: string; sub: string } = !trip
    ? { big: '', sub: '' }
    : delivered9
      ? { big: 'Delivered', sub: 'Upload the POD to get paid' }
      : !isLive(trip)
        ? { big: route ? fmtMins(route.min) : (st?.label ?? ''), sub: route ? fmtMiles(route.km * 1000) : '' }
        : atStop
          ? { big: `At stop ${xN} of ${xOf}`, sub: 'Detention clock running' }
          : phase === 'at_pickup'
            ? { big: 'At pickup', sub: 'Detention clock running' }
            : phase === 'at_delivery'
              ? { big: 'At delivery', sub: 'Unload, then mark delivered' }
              : driving && nav.view
                ? { big: fmtMins(nav.view.min), sub: `${fmtMiles(nav.view.left)} · arrive ${arriveAt(now + nav.view.min * 60000, now)}` }
                : { big: left || (route ? fmtMiles(route.km * 1000) : '—'), sub: xStop ? `to stop ${xN} of ${xOf}` : heading === 'pickup' ? `to pickup${puIn(trip, now)}` : 'to delivery' };
  const auto = `📍  Auto check-in at 800 m`;
  // the server refuses a departure inside 800 m (or without a position): there the leave buttons could only fail
  const inside = toGo == null || toGo <= RADIUS_M;
  const act: { title: string; stat: string; off?: boolean; run?: () => void } | null = !mine || !phase
    ? null
    : atStop && xStop
      ? { title: inside ? `🚛  Just drive out — leaving stop ${xN} records itself` : `🚛  Done here — leaving stop ${xN}`, off: inside, run: doneHere, stat: `${xStop.kind === 'pickup' ? '📦 Load the freight: ' : '📤 Drop the freight: '}${xStop.purpose || 'as per rate con'} — GPS-stamped, broker notified. Drive out of the zone and departure records itself.` }
      : xStop
        ? near
          ? { title: `📍  Checking you in at stop ${xN}…`, run: checkIn, stat: 'Inside the stop zone — auto check-in is running.' }
          : { title: `${auto} — stop ${xN}${left ? ` · ${left}` : ''}`, off: true, stat: `${xStop.kind === 'pickup' ? '📦 EXTRA PICKUP' : '📤 EXTRA DELIVERY'} ${xN}${xStop.purpose ? ` — ${xStop.purpose}` : ''}${xStop.address ? ` · ${xStop.address}` : ''}. Entering the purple circle checks you in automatically — its own detention clock and stop-off fee are tracked.` }
        : phase === 'to_pickup'
          ? near
            ? { title: '📍  Checking you in at the pickup…', run: checkIn, stat: 'You are inside the pickup zone — auto check-in is running.' }
            : { title: `${auto}${left ? ` — ${left} to go` : ''}`, off: true, stat: 'Just drive. The moment you enter the blue circle at A, LoadBoot checks you in and updates the broker — no tap needed.' }
          : phase === 'at_pickup'
            ? inside
              ? { title: '🚛  Just drive out — leaving records itself', off: true, stat: 'Checked in at A ✓ (broker notified). Load up — when you drive out of the 800 m zone, your departure records itself. No tap needed.' }
              : { title: '🚛  Loaded — leaving pickup', run: leaving, stat: 'Checked in at A ✓ (broker notified). When you drive out of the zone we record departure automatically — or tap when loaded.' }
            : phase === 'to_delivery'
              ? near
                ? { title: '📍  Checking you in at the delivery…', run: checkIn, stat: 'Inside the delivery zone — auto check-in is running.' }
                : { title: `${auto}${left ? ` — ${left} to go` : ''}`, off: true, stat: 'Drive to B. Entering the orange circle checks you in automatically.' }
              : phase === 'at_delivery'
                ? { title: '✓  Mark delivered', run: delivered, stat: 'Checked in at B ✓ Unload, mark delivered, then upload the POD to get paid faster.' }
                : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Map style={StyleSheet.absoluteFill} mapStyle={mapLook === 'sat' ? SAT : STYLE[mapLook === 'dark' ? 'dark' : 'light']} onPress={reveal} logo={false} compass={false} touchPitch={false} onDidFinishLoadingMap={() => setMapReady(true)} onRegionWillChange={(e) => e.nativeEvent.userInteraction && setFollow(false)}>
        <Camera ref={camera} initialViewState={{ bounds: USA }} />

        <GeoJSONSource id="lb-circles" data={circles}>
          <Layer id="lb-circles-fill" type="fill" paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.1 }} />
          <Layer id="lb-circles-line" type="line" paint={{ 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-opacity': 0.6 }} />
        </GeoJSONSource>

        <GeoJSONSource id="lb-route" data={routeLine}>
          {/* the web map's route (trip-map.js :353): a wide soft orange glow under an orange line */}
          <Layer id="lb-route-case" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': brand.orange, 'line-width': 11, 'line-opacity': 0.16 }} />
          <Layer id="lb-route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': brand.orange, 'line-width': 4.5, 'line-opacity': 0.95 }} />
          {/* dots running from A to B along it: navy on the day map, white on dark and satellite (web: _flow) */}
          <Flow color={mapLook === 'day' ? '#10223B' : '#FFFFFF'} />
        </GeoJSONSource>

        {/* the other roads to the stop, grey dots: tap one to take it (web: altLines) */}
        <GeoJSONSource
          id="lb-nav-alts"
          data={navAlts}
          onPress={(e) => {
            const i = e.nativeEvent.features?.[0]?.properties?.i;
            if (typeof i === 'number') nav.pick(i);
          }}>
          <Layer id="lb-nav-alts-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#7d8aa0', 'line-width': 5, 'line-opacity': 0.55, 'line-dasharray': [0.2, 2] }} />
        </GeoJSONSource>
        {/* the road from the truck to the next stop, blue (web: nav.line); dashed and straight until it is known */}
        <GeoJSONSource id="lb-nav" data={navLines}>
          <Layer id="lb-nav-line" type="line" filter={['!', ['has', 'feeder']]} layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': brand.blue, 'line-width': 5.5, 'line-opacity': 0.92 }} />
          <Layer id="lb-nav-feeder" type="line" filter={['has', 'feeder']} paint={{ 'line-color': brand.blue, 'line-width': 3, 'line-opacity': 0.85, 'line-dasharray': [2.7, 2.7] }} />
        </GeoJSONSource>

        {A ? (
          <Marker id="lb-a" lngLat={A}>
            <Pin letter="A" color={brand.blue} />
          </Marker>
        ) : null}
        {B ? (
          <Marker id="lb-b" lngLat={B}>
            <Pin letter="B" color={brand.orange} />
          </Marker>
        ) : null}
        {/* the whole trip's drive time and length, in a bubble over B (trip-map.js bubble / etaBub) */}
        {B && route ? (
          <Marker id="lb-eta" lngLat={B} anchor="bottom" offset={[0, -24]}>
            <View pointerEvents="none" style={styles.bubble}>
              <Text style={{ fontFamily: font.extrabold, fontSize: 13, color: '#FFFFFF' }}>{`${fmtMins(route.min)} · ${fmtMiles(route.km * 1000)}`}</Text>
            </View>
          </Marker>
        ) : null}
        {dot ? (
          <Marker id="lb-truck" lngLat={dot}>
            <Truck head={sim ? simHead : (me?.head ?? null)} />
          </Marker>
        ) : null}
        {altTags.map((a) => (
          <Marker key={a.i} id={`lb-alt-${a.i}`} lngLat={a.at} onPress={() => nav.pick(a.i)}>
            <View style={styles.altTag}>
              <Text style={{ fontFamily: font.extrabold, fontSize: 12, color: '#FFFFFF' }}>{`${a.extra >= 0 ? '+' : ''}${a.extra} min`}</Text>
            </View>
          </Marker>
        ))}
        {(xStops ?? []).map((x, i) => (
          <Marker key={x.seq} id={`lb-s${x.seq}`} lngLat={x.at}>
            <Pin letter={`S${i + 1}`} color={PURPLE} />
          </Marker>
        ))}
      </Map>

      {mapReady ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: c.bg }]}>
          <ActivityIndicator size="large" color={c.accent} />
          <T tone="muted">Loading the map…</T>
        </View>
      )}

      {/* the same buttons as the web map: a row of round ones on top, the hazard and a three-button pill at the side */}
      {chrome ? (
      <View style={[styles.top, { top: insets.top + space.sm }]}>
        {trip && isLive(trip) && !delivered9 && heading ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Navigate in Google Maps" onPress={gmaps} style={[styles.tb, { backgroundColor: c.surface }]}>
            <Glyph name="nav" size={20} color={c.text} sw={1.8} />
          </Pressable>
        ) : null}
        {trip && canSim && (sim || (mine && phase !== 'done' && !mine.left)) ? (
          <Pressable accessibilityRole="button" accessibilityLabel={sim ? 'Stop test drive' : 'Start test drive'} disabled={busy && !sim} onPress={() => (sim ? (stopSim(), flash('Simulation stopped')) : simGo())} style={[styles.tb, { backgroundColor: c.surface }]}>
            <Glyph name={sim ? 'stop' : 'flask'} size={21} color={c.text} sw={1.8} />
          </Pressable>
        ) : null}
        {trip ? (
          <Pressable accessibilityRole="button" accessibilityLabel={voice ? 'Turn voice directions off' : 'Turn voice directions on'} onPress={flipVoice} style={[styles.tb, { backgroundColor: c.surface }]}>
            <Glyph name={voice ? 'volume' : 'mute'} size={21} color={c.text} sw={1.8} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Change the map look" onPress={nextLook} style={[styles.tb, { backgroundColor: c.surface }]}>
          <Glyph name={LOOK_ICON[mapLook]} size={21} color={c.text} sw={1.8} />
        </Pressable>
        {trip ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Trip documents" onPress={() => leave('docs')} style={[styles.tb, { backgroundColor: c.surface }]}>
            <Glyph name="doc" size={21} color={c.text} sw={1.8} />
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Close the trip map" onPress={() => router.back()} style={[styles.tb, { backgroundColor: c.surface }]}>
          <Glyph name="x" size={20} color={c.text} sw={2.2} />
        </Pressable>
      </View>
      ) : null}

      {chrome ? (
        <View style={[styles.side, { top: insets.top + space.sm + 52 + (driving && nav.view ? navH + 8 : 0) }]}>
          {trip ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Report an emergency" onPress={() => leave('emergency')} style={[styles.haz, { backgroundColor: c.surface }]}>
              <Glyph name="alert" size={24} color="#D97706" sw={1.9} />
            </Pressable>
          ) : null}
          <View style={[styles.stack, { backgroundColor: c.surface }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Change the map look" onPress={nextLook} style={styles.stackBtn}>
              <Glyph name="globe" size={22} color={c.text} sw={1.8} />
            </Pressable>
            <View style={[styles.sep, { backgroundColor: c.border }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Show the whole trip" onPress={showAll} style={styles.stackBtn}>
              <Glyph name="route" size={22} color={c.text} sw={1.9} />
            </Pressable>
            {me ? <View style={[styles.sep, { backgroundColor: c.border }]} /> : null}
            {me ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Center on my truck" onPress={() => setFollow(true)} style={styles.stackBtn}>
                <Glyph name="nav" size={21} color={following ? brand.blue : c.text} sw={1.8} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      {trip && st && chrome && sheetH ? (
        <Pressable accessibilityRole="button" onPress={() => { reveal(); setCollapsed(!collapsed); }} style={[styles.fsPill, { bottom: sheetH + 12, backgroundColor: c.surface }]}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 13.5, color: c.text }}>{collapsed ? 'Trip details' : 'Full map'}</Text>
        </Pressable>
      ) : null}
      {/* the driver moved the map away from the truck: one tap back (web: recPill, above the Full map pill) */}
      {driving && !following && dot && sheetH ? (
        <Pressable accessibilityRole="button" onPress={() => setFollow(true)} style={[styles.rec, { bottom: sheetH + 12 + (trip && st && chrome ? 56 : 0) }]}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 14.4, color: '#FFFFFF' }}>Re-center</Text>
        </Pressable>
      ) : null}

      {/* the sheet leaves the map in sight: at most 56% of the screen, the rest scrolls */}
      <View onLayout={(e) => setSheetH(Math.round(e.nativeEvent.layout.height))} style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + space.lg, maxHeight: sheetMax }]}>
        <View style={[styles.grab, { backgroundColor: c.border2 }]} />
        <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
        {missing ? (
          <T tone="danger">This trip could not be opened. Go back and pull the list again.</T>
        ) : !trip || !st ? (
          <T tone="muted">Opening the trip…</T>
        ) : collapsed ? (
          // folded: the time left in large type, the distance and arrival under it, Details and a red Exit (trip-map.js miniRow)
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Open trip details" onPress={() => { reveal(); setCollapsed(false); }} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: font.extrabold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: c.text }}>
                  {hero.big}
                </Text>
                <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 13, color: c.text2 }}>
                  {hero.sub || 'Tap for trip details'}
                </Text>
              </View>
              <View style={[styles.mini, { backgroundColor: c.surface2 }]}>
                <Text style={{ fontFamily: font.extrabold, fontSize: 13.6, color: c.text }}>Details</Text>
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Close the trip map" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={[styles.mini, { backgroundColor: '#dc2626', paddingHorizontal: 20 }]}>
              <Text style={{ fontFamily: font.extrabold, fontSize: 14.7, color: '#FFFFFF' }}>Exit</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Hero eyebrow={eyebrow} tone={heroTone} big={hero.big} sub={hero.sub} rate={trip.rate != null ? money(trip.rate) : null} onFold={() => { reveal(); setCollapsed(true); }} />
            <Journey at={delivered9 ? 4 : phase ? (phase === 'to_pickup' || phase === 'at_pickup' ? 1 : phase === 'to_delivery' ? 2 : 3) : trip.status === 'in_transit' ? 2 : trip.status === 'dispatched' ? 1 : 0} />

            {mine && phase ? (
              <>
                {act ? act.off ? <AutoRow title={act.title} /> : <ActBtn title={act.title} loading={busy} onPress={act.run ?? (() => {})} /> : null}
                {act ? <Text style={[styles.note, { color: c.text2 }]}>{act.stat}</Text> : null}
                {mine.note ? <Text style={[styles.note, { color: mine.bad ? c.dangerText : c.text3 }]}>{mine.log[0] ?? mine.note}</Text> : null}
                {phase !== 'done' && always === false ? (
                  <Notice text="Location is set to “While Using”. If you swipe LoadBoot away, check-in stops. Set Location to “Always” for LoadBoot so the phone can wake it again." cta="Open Settings" onPress={() => Linking.openSettings().catch(() => {})} />
                ) : null}
                {phase !== 'done' && !mine.left && !running && !sim ? <Notice text="Tracking is off on this phone, so check-in cannot happen." cta="Turn tracking back on" loading={busy} onPress={() => guard(startGps)} /> : null}
                {sim ? (
                  <SoftBtn title="Stop test drive" onPress={() => { stopSim(); flash('Simulation stopped'); }} />
                ) : canSim && phase !== 'done' && !mine.left ? (
                  <SoftBtn title="Start test drive" disabled={busy} onPress={simGo} />
                ) : null}
              </>
            ) : isLive(trip) && !noPins && xStops == null ? (
              <Text style={[styles.note, { color: c.text3 }]}>Checking this load…</Text>
            ) : isLive(trip) && !noPins ? (
              <>
                <ActBtn title={trip.status !== 'planned' ? 'Start tracking this trip' : me ? 'I am on my way' : 'Waiting for GPS…'} loading={busy} disabled={trip.status === 'planned' && !me} onPress={() => start(false)} />
                <Text style={[styles.note, { color: c.text2 }]}>
                  {trip.status === 'planned' && !me ? 'The trip cannot start without location — enable GPS to begin. ' : ''}
                  Starting shares your location with your dispatcher and the broker until you leave the delivery, even with the app closed. Check-in at A and B{xStops?.length ? ' and at each extra stop (purple)' : ''} then happens by itself.
                </Text>
                {canSim ? <SoftBtn title={ENV.isProduction ? 'Start test drive' : 'Test drive (staging only)'} disabled={busy} onPress={() => start(true)} /> : null}
                {canSim && ENV.isProduction ? <Text style={[styles.note, { color: c.text3 }]}>Training account — the simulator drives the whole trip for you: auto check-in, dock time, departure, delivery.</Text> : null}
              </>
            ) : null}
            {delivered9 ? (
              <>
                <ActBtn title="Upload POD" onPress={() => leave('pod')} />
                <Text style={[styles.note, { color: c.text2 }]}>Trip complete. Upload the signed BOL/POD to get paid.</Text>
              </>
            ) : null}
            {err ? <Text style={[styles.note, { color: c.dangerText }]}>{err}</Text> : null}

            <RouteCard from={trip.origin || 'Pickup not set'} fromSub={`Pickup${trip.pickup_mode === 'fcfs' ? ' · FCFS' : when(trip.scheduled_pickup)}`} to={trip.destination || 'Delivery not set'} toSub={`Delivery${when(trip.scheduled_delivery)}`} stops={xStops?.length ?? 0} />
            {isLive(trip) ? <Stats speed={stats.speed} dist={stats.dist} appt={stats.appt} /> : null}
            <Text style={[styles.note, { fontSize: 12, color: finding ? c.text3 : gps === 'denied' || (noPins && !delivered9) ? c.dangerText : c.text3 }]}>
              {finding
                ? 'Finding the pickup and delivery on the map…'
                : noPins && !delivered9
                ? 'The stops of this trip could not be placed on the map, so check-in cannot run here. Ask your dispatcher to set the pickup and delivery address on the load.'
                : gps === 'denied'
                  ? 'Location is off for LoadBoot, so your position is not shown. Allow it in the phone settings.'
                  : !me
                    ? 'Finding your location…'
                    : toGo != null
                      ? `${fmtMiles(toGo)} in a straight line to ${xStop ? `stop ${xN} (S${xN})` : heading === 'pickup' ? 'pickup (A)' : 'delivery (B)'}${sim ? ' · test drive' : me.acc != null ? ` · GPS ±${Math.round(me.acc)} m` : ''}`
                      : `Your location is on the map${me.acc != null ? ` · GPS ±${Math.round(me.acc)} m` : ''}`}
            </Text>
            {mine && (phase === 'at_pickup' || phase === 'at_delivery' || atStop) ? <ProofRow trip={trip.id} pod={phase === 'at_delivery' || phase === 'to_delivery'} flash={flash} /> : null}
            {isLive(trip) && !delivered9 && heading ? <NavRow to={target} text={xStop ? xStop.address : heading === 'pickup' ? trip.origin : trip.destination} /> : null}
            {isLive(trip) ? <Coach /> : null}
            {mine && phase && phase !== 'done' ? <PushAsk /> : null}
          </>
        )}
        </ScrollView>
      </View>

      {driving && nav.view ? <NavBox view={nav.view} speed={sim ? null : (me?.speed ?? null)} top={chrome ? insets.top + space.sm + 52 : insets.top + 10} onLayout={(e) => setNavH(e.nativeEvent.layout.height)} /> : null}
      <Flash toast={toast} top={insets.top + 64} onDone={() => setToast(null)} />
      <WarnGate
        gate={gate?.g ?? null}
        onNo={() => setGate(null)}
        onYes={() => {
          const run = gate?.run;
          setGate(null);
          if (run) guard(run);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', justifyContent: 'center', gap: space.md, paddingBottom: 200 },
  top: { position: 'absolute', left: space.md, right: space.md, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, elevation: 16, boxShadow: '0px -10px 30px rgba(16,34,59,0.18)' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 14 },
  note: { fontFamily: font.medium, fontSize: 13, lineHeight: 19 },
  side: { position: 'absolute', right: space.md, gap: space.sm, alignItems: 'center' },
  tb: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', elevation: 4, boxShadow: LIFT },
  stack: { width: 48, borderRadius: 24, overflow: 'hidden', elevation: 4, boxShadow: LIFT },
  stackBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  sep: { height: 1, marginHorizontal: 12 },
  fsPill: { position: 'absolute', left: space.md, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', elevation: 4, boxShadow: LIFT },
  haz: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', elevation: 4, boxShadow: LIFT },
  rec: { position: 'absolute', left: space.md, minHeight: 46, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: brand.blue, alignItems: 'center', justifyContent: 'center', elevation: 6 },
  truckBox: { width: 90, height: 90, alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: brand.orange },
  altTag: { backgroundColor: '#3b4658', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', paddingVertical: 4, paddingHorizontal: 9, borderRadius: 10, boxShadow: '0px 3px 10px rgba(0,0,0,0.4)' },
  truck: { width: 46, height: 46, borderRadius: 23, backgroundColor: brand.orange, alignItems: 'center', justifyContent: 'center', elevation: 6, boxShadow: '0px 6px 16px rgba(0,0,0,0.6)' },
  mini: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  bubble: { backgroundColor: '#10223B', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', paddingVertical: 7, paddingHorizontal: 12, borderRadius: 12, boxShadow: '0px 4px 14px rgba(0,0,0,0.45)' },
  pin: { width: 30, height: 30, borderRadius: 15, margin: 5, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  pinText: { color: '#FFFFFF', fontFamily: font.extrabold, fontSize: 14 },
});
