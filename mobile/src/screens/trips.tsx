import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Badge, Button, Card, Screen, T } from '@/components/ui';
import { fetchTrips, isLive, stage, type Trip } from '@/lib/trips';
import { space, useTheme } from '@/theme/tokens';

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;

function TripCard({ t }: { t: Trip }) {
  const st = stage(t);
  const pickup = when(t.scheduled_pickup);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/trip-map', params: { id: t.id } })}>
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
          <Badge label={st.label.toUpperCase()} tone={st.tone} />
          <T v="small" tone="link">
            Open map ›
          </T>
        </View>
        <T v="bodyBold">{t.origin || 'Pickup not set'}</T>
        <T v="small" tone="faint">
          to
        </T>
        <T v="bodyBold">{t.destination || 'Delivery not set'}</T>
        {pickup ? (
          <T v="small" tone="muted">
            Pickup {pickup}
          </T>
        ) : null}
      </Card>
    </Pressable>
  );
}

export default function Trips() {
  const { c } = useTheme();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    fetchTrips()
      .then(setTrips)
      .catch((e: Error) => setError(e.message));
  }, []);
  // The tab is drawn afresh every time it is opened, so a trip the dispatcher just assigned shows up.
  useEffect(() => {
    fetchTrips()
      .then(setTrips)
      .catch((e: Error) => setError(e.message));
  }, []);

  const live = trips?.filter(isLive) ?? [];
  const past = trips?.filter((t) => !isLive(t)).slice(0, 10) ?? [];

  return (
    <Screen edges={[]}>
      {error ? (
        <Card style={{ gap: space.md }}>
          <T tone="danger">Could not load your trips. {error}</T>
          <Button title="Try again" kind="secondary" onPress={load} />
        </Card>
      ) : trips == null ? (
        <ActivityIndicator size="large" color={c.accent} style={{ marginTop: space.xxl }} />
      ) : trips.length === 0 ? (
        <Card>
          <T tone="muted">No trips yet. When your dispatcher assigns you a load, it shows here with its map.</T>
        </Card>
      ) : (
        <>
          <T v="label" tone="faint">
            ACTIVE
          </T>
          {live.length ? live.map((t) => <TripCard key={t.id} t={t} />) : <T tone="muted">No active trip right now.</T>}
          {past.length ? (
            <>
              <T v="label" tone="faint" style={{ marginTop: space.md }}>
                EARLIER
              </T>
              {past.map((t) => (
                <TripCard key={t.id} t={t} />
              ))}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}
