// Step 2.1 — background GPS swipe-kill test.
//
// One question to answer on the itel A60s: after the driver swipes the app away, does
// expo-location keep delivering fixes? Every fix is appended to a small log file on the
// phone (nothing is sent to the server), and the GPS test screen reads it back.
//
// Log lines are tab-separated:
//   FIX   <iso time>  <runtime id>  <lat>  <lng>  <accuracy m>
//   OPEN  <iso time>  <runtime id>          (the test screen was opened)
//   START / STOP <iso time> <runtime id>    (tracking switched on / off)

import { File, Paths } from 'expo-file-system';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export const GPS_TASK = 'lb-gps-test';

// A new id every time the JavaScript engine starts. If fixes arrive under an id that
// never opened a screen, Android restarted us in the background — exactly what we want.
const RUNTIME = Math.random().toString(36).slice(2, 8);

const logFile = () => new File(Paths.document, 'gps-test.log');

async function append(line: string) {
  const f = logFile();
  if (!f.exists) f.create();
  await f.write(line + '\n', { append: true });
}

export const mark = (kind: 'OPEN' | 'START' | 'STOP') => append([kind, new Date().toISOString(), RUNTIME].join('\t'));

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(GPS_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const lines = data.locations.map((l) =>
    ['FIX', new Date(l.timestamp).toISOString(), RUNTIME, l.coords.latitude.toFixed(5), l.coords.longitude.toFixed(5), Math.round(l.coords.accuracy ?? -1)].join('\t'),
  );
  await append(lines.join('\n'));
});

export async function startTracking() {
  await Location.startLocationUpdatesAsync(GPS_TASK, {
    accuracy: Location.Accuracy.High,
    timeInterval: 10_000, // one fix about every 10 seconds, moving or not
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    activityType: Location.ActivityType.AutomotiveNavigation,
    foregroundService: {
      notificationTitle: 'LoadBoot trip is running',
      notificationBody: 'Your location is being shared with your dispatcher.',
      notificationColor: '#0883F7',
      killServiceOnDestroy: false,
    },
  });
  await mark('START');
}

export async function stopTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(GPS_TASK)) await Location.stopLocationUpdatesAsync(GPS_TASK);
  await mark('STOP');
}

export const isTracking = () => Location.hasStartedLocationUpdatesAsync(GPS_TASK).catch(() => false);

export function clearLog() {
  const f = logFile();
  if (f.exists) f.delete();
}

export type GpsFix = { at: number; closed: boolean; lat: string; lng: string; acc: string };
export type GpsReport = {
  fixes: GpsFix[];
  total: number;
  whileClosed: number; // fixes recorded with no screen open (app swiped away)
  longestGapSec: number;
  startedAt: number | null;
  lastAt: number | null;
};

export async function readReport(): Promise<GpsReport> {
  const f = logFile();
  const text = f.exists ? await f.text() : '';
  const opened = new Set<string>(); // runtimes that have shown a screen, in file order
  const fixes: GpsFix[] = [];
  let startedAt: number | null = null;
  for (const line of text.split('\n')) {
    const [kind, iso, rt, lat, lng, acc] = line.split('\t');
    if (kind === 'OPEN' || kind === 'START') opened.add(rt);
    if (kind === 'START' && startedAt === null) startedAt = Date.parse(iso);
    if (kind === 'FIX') fixes.push({ at: Date.parse(iso), closed: !opened.has(rt), lat, lng, acc });
  }
  let longest = 0;
  for (let i = 1; i < fixes.length; i++) longest = Math.max(longest, fixes[i].at - fixes[i - 1].at);
  return {
    fixes,
    total: fixes.length,
    whileClosed: fixes.filter((x) => x.closed).length,
    longestGapSec: Math.round(longest / 1000),
    startedAt,
    lastAt: fixes.length ? fixes[fixes.length - 1].at : null,
  };
}
