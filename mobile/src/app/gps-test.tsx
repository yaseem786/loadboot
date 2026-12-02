// Step 2.1 test screen (staging builds only): start tracking, swipe the app away, walk,
// come back, read the result. Not a driver-facing screen.

import { router } from 'expo-router';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { Badge, Button, Card, Screen, T } from '@/components/ui';
import { clearLog, isTracking, mark, readReport, startTracking, stopTracking, type GpsReport } from '@/lib/gps-task';
import { space } from '@/theme/tokens';

const clock = (ms: number | null) => (ms ? new Date(ms).toLocaleTimeString() : '—');

export default function GpsTest() {
  const [on, setOn] = useState(false);
  const [perm, setPerm] = useState('checking…');
  const [report, setReport] = useState<GpsReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [fg, bg] = await Promise.all([Location.getForegroundPermissionsAsync(), Location.getBackgroundPermissionsAsync()]);
    setPerm(bg.granted ? 'Allowed all the time' : fg.granted ? 'Only while using the app' : 'Not allowed');
    setOn(await isTracking());
    setReport(await readReport());
  }, []);

  useEffect(() => {
    mark('OPEN').then(refresh);
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const start = async () => {
    setBusy(true);
    setNote(null);
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (!fg.granted) return setNote('Location permission was not given.');
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (!bg.granted) return setNote('Choose "Allow all the time" in settings, then press Start again.');
      await startTracking();
    } catch (e) {
      setNote(String((e as Error)?.message ?? e));
    } finally {
      await refresh();
      setBusy(false);
    }
  };

  const last = report?.fixes.slice(-25).reverse() ?? [];

  return (
    <Screen edges={['top', 'bottom']}>
      <T v="title">GPS test</T>

      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Badge label={on ? 'Tracking ON' : 'Tracking OFF'} tone={on ? 'ok' : 'gray'} />
          <Badge label={perm} tone={perm === 'Allowed all the time' ? 'ok' : 'warn'} />
        </View>
        {note ? <T tone="danger">{note}</T> : null}
        {on ? (
          <Button title="Stop tracking" kind="danger" loading={busy} onPress={async () => { setBusy(true); await stopTracking(); await refresh(); setBusy(false); }} />
        ) : (
          <Button title="Start tracking" kind="action" loading={busy} onPress={start} />
        )}
        <Button title="Open phone settings for this app" kind="secondary" onPress={() => Linking.openSettings()} />
      </Card>

      <Card style={{ gap: space.md }}>
        <T v="small" tone="faint">RESULT</T>
        <Row label="Started at" value={clock(report?.startedAt ?? null)} />
        <Row label="Last fix at" value={clock(report?.lastAt ?? null)} />
        <Row label="Fixes in total" value={String(report?.total ?? 0)} />
        <Row label="Fixes while the app was not on screen" value={String(report?.whileClosed ?? 0)} />
        <Row label="Longest gap between two fixes" value={`${report?.longestGapSec ?? 0} sec`} />
        <Row label="Longest delivery delay" value={`${report?.maxDelaySec ?? 0} sec`} />
        <Row label="App starts that delivered fixes" value={String(report?.engines ?? 0)} />
        <Button title="Clear result" kind="ghost" onPress={() => { clearLog(); refresh(); }} />
      </Card>

      <Card style={{ gap: space.sm }}>
        <T v="small" tone="faint">LAST 25 FIXES</T>
        {last.length === 0 ? <T tone="muted">Nothing yet.</T> : null}
        {last.map((f, i) => (
          <T key={i} v="small" tone={f.closed ? 'link' : 'muted'}>
            {`${clock(f.at)}  ${f.closed ? 'CLOSED' : 'open  '}  ${f.lat}, ${f.lng}  ±${f.acc}m`}
          </T>
        ))}
      </Card>

      <Button title="Back" kind="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
      <T tone="muted" style={{ flex: 1 }}>{label}</T>
      <T>{value}</T>
    </View>
  );
}
