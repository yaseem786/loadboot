// Step 2.2 — one trip on a native map: pickup (A), delivery (B), their 800 m check-in
// circles, the road route, and where the driver is now. It only shows; checking in is
// step 3. Map engine: MapLibre with OpenStreetMap vector tiles (no API key, no billing).

import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, T } from '@/components/ui';
import {
  boundsOf,
  cachedTrip,
  deliveryOf,
  fetchTrips,
  fmtMiles,
  fmtMins,
  metres,
  pickupOf,
  ring,
  roadRoute,
  stage,
  type LngLat,
  type Route,
  type Trip,
} from '@/lib/trips';
import { brand, font, radius, space, useTheme } from '@/theme/tokens';

const STYLE = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
const USA: [number, number, number, number] = [-124.8, 24.5, -66.9, 49.4];

type Me = { at: LngLat; acc: number | null };

function Pin({ letter, color }: { letter: string; color: string }) {
  return (
    <View style={[styles.pin, { backgroundColor: color }]}>
      <Text style={styles.pinText}>{letter}</Text>
    </View>
  );
}

function RoundBtn({ label, onPress, active }: { label: string; onPress: () => void; active?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.roundBtn, { backgroundColor: active ? c.accentStrong : c.surface, borderColor: active ? c.accentStrong : c.border2 }]}>
      <Text style={{ fontFamily: font.bold, fontSize: 14, color: active ? c.onAccent : c.text }}>{label}</Text>
    </Pressable>
  );
}

export default function TripMap() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);

  const [trip, setTrip] = useState<Trip | null>(() => cachedTrip(id));
  const [missing, setMissing] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [gps, setGps] = useState<'asking' | 'on' | 'denied'>('asking');
  const [follow, setFollow] = useState(false);
  // The first open downloads the map over the phone's data, which can take a while.
  const [mapReady, setMapReady] = useState(false);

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

  const A = useMemo(() => (trip ? pickupOf(trip) : null), [trip]);
  const B = useMemo(() => (trip ? deliveryOf(trip) : null), [trip]);
  const st = trip ? stage(trip) : null;
  const target = st?.target === 'pickup' ? A : st?.target === 'delivery' ? B : null;

  useEffect(() => {
    if (!A || !B) return;
    let alive = true;
    roadRoute(A, B).then((r) => {
      if (alive) setRoute(r);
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
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 }, (l) =>
        setMe({ at: [l.coords.longitude, l.coords.latitude], acc: l.coords.accuracy }),
      );
      if (!alive) sub.remove();
    })().catch(() => alive && setGps('denied'));
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);

  const pad = useMemo(() => ({ top: insets.top + 80, bottom: 230, left: 50, right: 50 }), [insets.top]);

  const showAll = useCallback(() => {
    setFollow(false);
    const pts = [A, B, ...(route?.line ?? [])].filter(Boolean) as LngLat[];
    if (pts.length === 1) camera.current?.easeTo({ center: pts[0], zoom: 12 });
    else if (pts.length) camera.current?.fitBounds(boundsOf(pts), { padding: pad, duration: 600 });
  }, [A, B, route, pad]);

  // Frame the whole trip once the stops (and then the route) are known.
  useEffect(() => {
    const t = setTimeout(showAll, 300);
    return () => clearTimeout(t);
    // showAll changes when the stops or the route arrive — exactly when to re-frame.
  }, [showAll]);

  useEffect(() => {
    if (follow && me) camera.current?.easeTo({ center: me.at, zoom: 15, duration: 500 });
  }, [follow, me]);

  const circles = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: [
        ...(A ? [{ type: 'Feature' as const, properties: { color: brand.blue }, geometry: { type: 'Polygon' as const, coordinates: [ring(A)] } }] : []),
        ...(B ? [{ type: 'Feature' as const, properties: { color: brand.orange }, geometry: { type: 'Polygon' as const, coordinates: [ring(B)] } }] : []),
      ],
    }),
    [A, B],
  );
  const routeLine = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: route ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: route.line } }] : [],
    }),
    [route],
  );
  const meDot = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: me ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: me.at } }] : [],
    }),
    [me],
  );

  const toGo = me && target ? metres(me.at, target) : null;
  const noPins = !!trip && !A && !B;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Map style={StyleSheet.absoluteFill} mapStyle={STYLE[scheme]} logo={false} compass={false} touchPitch={false} onDidFinishLoadingMap={() => setMapReady(true)} onRegionWillChange={(e) => e.nativeEvent.userInteraction && setFollow(false)}>
        <Camera ref={camera} initialViewState={{ bounds: USA }} />

        <GeoJSONSource id="lb-circles" data={circles}>
          <Layer id="lb-circles-fill" type="fill" paint={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.1 }} />
          <Layer id="lb-circles-line" type="line" paint={{ 'line-color': ['get', 'color'], 'line-width': 1.5, 'line-opacity': 0.6 }} />
        </GeoJSONSource>

        <GeoJSONSource id="lb-route" data={routeLine}>
          <Layer id="lb-route-case" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 }} />
          <Layer id="lb-route-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': brand.blue, 'line-width': 5 }} />
        </GeoJSONSource>

        <GeoJSONSource id="lb-me" data={meDot}>
          <Layer id="lb-me-halo" type="circle" paint={{ 'circle-radius': 16, 'circle-color': brand.orange, 'circle-opacity': 0.22 }} />
          <Layer id="lb-me-dot" type="circle" paint={{ 'circle-radius': 7, 'circle-color': brand.orange, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 }} />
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
      </Map>

      {mapReady ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: c.bg }]}>
          <ActivityIndicator size="large" color={c.accent} />
          <T tone="muted">Loading the map…</T>
        </View>
      )}

      <View style={[styles.top, { top: insets.top + space.sm }]}>
        <RoundBtn label="‹ Back" onPress={() => router.back()} />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <RoundBtn label="Whole trip" onPress={showAll} />
          {me ? <RoundBtn label="Me" active={follow} onPress={() => setFollow(true)} /> : null}
        </View>
      </View>

      <View style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border, paddingBottom: insets.bottom + space.lg }]}>
        {missing ? (
          <T tone="danger">This trip could not be opened. Go back and pull the list again.</T>
        ) : !trip || !st ? (
          <T tone="muted">Opening the trip…</T>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
              <Badge label={st.label.toUpperCase()} tone={st.tone} />
              {route ? (
                <T v="small" tone="muted">
                  {fmtMiles(route.km * 1000)} · {fmtMins(route.min)}
                </T>
              ) : null}
            </View>
            <View style={styles.row}>
              <Pin letter="A" color={brand.blue} />
              <T v="bodyBold" style={{ flex: 1 }} numberOfLines={2}>
                {trip.origin || 'Pickup not set'}
              </T>
            </View>
            <View style={styles.row}>
              <Pin letter="B" color={brand.orange} />
              <T v="bodyBold" style={{ flex: 1 }} numberOfLines={2}>
                {trip.destination || 'Delivery not set'}
              </T>
            </View>
            <T v="small" tone={gps === 'denied' || noPins ? 'danger' : 'muted'}>
              {noPins
                ? 'This trip has no map pins yet, so only the map is shown.'
                : gps === 'denied'
                  ? 'Location is off for LoadBoot, so your position is not shown. Allow it in the phone settings.'
                  : !me
                    ? 'Finding your location…'
                    : toGo != null
                      ? `${fmtMiles(toGo)} in a straight line to ${st.target === 'pickup' ? 'pickup (A)' : 'delivery (B)'}${me.acc != null ? ` · GPS ±${Math.round(me.acc)} m` : ''}`
                      : `Your location is on the map${me.acc != null ? ` · GPS ±${Math.round(me.acc)} m` : ''}`}
            </T>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', justifyContent: 'center', gap: space.md, paddingBottom: 200 },
  top: { position: 'absolute', left: space.md, right: space.md, flexDirection: 'row', justifyContent: 'space-between' },
  roundBtn: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center', elevation: 3 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pin: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  pinText: { color: '#FFFFFF', fontFamily: font.extrabold, fontSize: 14 },
});
