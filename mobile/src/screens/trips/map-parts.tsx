// The trip-map sheet pieces the web map has (app/carrier/trip-map.js): the 5-step journey tracker,
// the one-time "this trip mostly drives itself" coach banner, and the external navigation row
// (Google Maps / Waze / other apps), the three stat boxes, the green/red flash toast and the warning
// gate before a manual step, and the dock-proof row. Plain views, no map engine — so the browser preview can draw them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, Linking, Modal, Platform, Pressable, Text, Vibration, View } from 'react-native';

import { rpc } from '@/lib/carrier';
import { errMsg, fileProblem, pickFile, takePhoto, uploadTripDocFile, type Picked } from '@/lib/my-loads';
import { askPush, pushState, type PushState } from '@/lib/push';
import { brand, font, useTheme } from '@/theme/tokens';

const STEPS: [string, string][] = [['🚗', 'Start'], ['📍', 'Pickup'], ['🛣️', 'Drive'], ['🏁', 'Deliver'], ['💰', 'Paid']];

/** Start → Pickup → Drive → Deliver → Paid; `at` is the current step (0..4), earlier ones are ticked. */
export function Journey({ at }: { at: number }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={'Trip step ' + (at + 1) + ' of 5: ' + STEPS[Math.min(at, 4)][1]} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {STEPS.map(([ic, label], i) => {
        const done = i < at;
        const cur = i === at;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            {i > 0 ? <View style={{ position: 'absolute', left: '-50%', top: 13, width: '100%', height: 2, backgroundColor: done || cur ? c.ok : c.border }} /> : null}
            <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, backgroundColor: done ? c.ok : cur ? brand.orange : c.surface2, borderColor: done ? c.ok : cur ? brand.orange : c.border2 }}>
              <Text style={{ fontSize: done ? 15 : 12.8, lineHeight: 18, color: '#FFFFFF', fontFamily: font.extrabold }}>{done ? '✓' : ic}</Text>
            </View>
            <Text style={{ marginTop: 4, fontFamily: font.extrabold, fontSize: 9.6, letterSpacing: 0.4, color: done ? c.okText : cur ? c.text : c.text3 }}>{label.toUpperCase()}</Text>
          </View>
        );
      })}
    </View>
  );
}

const COACH = 'lb:trip:coach';
/** Shown once per phone, until "Got it". */
export function Coach() {
  const { c } = useTheme();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(COACH).then((v) => on && setShow(!v), () => {});
    return () => {
      on = false;
    };
  }, []);
  if (!show) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)', backgroundColor: 'rgba(8,131,247,0.10)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 13 }}>
      <Text style={{ fontFamily: font.extrabold, fontSize: 14, color: c.text, marginBottom: 4 }}>💡 This trip mostly drives itself</Text>
      <Text style={{ fontFamily: font.regular, fontSize: 12.6, lineHeight: 19.5, color: c.text2 }}>
        Just drive — LoadBoot checks you in automatically at pickup and delivery, starts your detention clock at the dock, and records departure. Your only taps: “I am on my way” at the start, “Mark delivered” at the end, then upload the POD to get paid.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setShow(false);
          AsyncStorage.setItem(COACH, '1').catch(() => {});
        }}
        style={{ alignSelf: 'flex-start', marginTop: 9, minHeight: 36, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 16, backgroundColor: brand.blue }}>
        <Text style={{ fontFamily: font.extrabold, fontSize: 12.5, color: '#FFFFFF' }}>Got it ✓</Text>
      </Pressable>
    </View>
  );
}

/** Where the outside map app should take the driver: the pin when we have it, else the address text. */
export function NavRow({ to, text }: { to: [number, number] | null; text?: string | null }) {
  const { c } = useTheme();
  const q = to ? to[1] + ',' + to[0] : encodeURIComponent(text || '');
  if (!q) return null;
  const open = (url: string, fallback?: string) => Linking.openURL(url).catch(() => (fallback ? Linking.openURL(fallback).catch(() => {}) : undefined));
  const google = 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + q;
  const btn = (label: string, run: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={run} style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 6, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.border : c.surface2 })}>
      <Text numberOfLines={1} style={{ fontFamily: font.extrabold, fontSize: 12.5, color: c.text }}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {btn('🧭 Google Maps', () => open(google))}
        {btn('🟦 Waze', () => open('https://waze.com/ul?ll=' + q + '&navigate=yes'))}
        {btn('📱 Other apps', () => (Platform.OS === 'ios' ? open('https://maps.apple.com/?daddr=' + q + '&dirflg=d') : open('geo:0,0?q=' + q, google)))}
      </View>
      <Text style={{ marginTop: 7, textAlign: 'center', fontFamily: font.regular, fontSize: 11.5, lineHeight: 16, color: c.text3 }}>Navigate with any app — check-ins and proof stay in LoadBoot automatically.</Text>
    </View>
  );
}

const PROOFS: [string, string][] = [['📷 Dock photo', 'stop_photo'], ['📝 Signed BOL/POD', 'bol_signed'], ['🧾 Lumper receipt', 'lumper_receipt']];
/**
 * Dock proof, shown only while the truck is on site (trip-map.js :462): a photo or a file goes onto the trip
 * (cc_pocket_upload_trip_doc) and into any claim's evidence. `pod` = the delivery side: a signed BOL is filed as the signed POD.
 */
export function ProofRow({ trip, pod, flash }: { trip: string; pod: boolean; flash: (msg: string, bad?: boolean) => void }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const send = async (kind: string, get: () => Promise<Picked | null>) => {
    if (busy) return;
    try {
      const f = await get();
      if (!f) return;
      const bad = fileProblem(f);
      if (bad) return flash(bad, true);
      setBusy(true);
      flash('⏳ Uploading proof…');
      const k = kind === 'bol_signed' && pod ? 'pod_signed' : kind;
      const m = await uploadTripDocFile(f, trip, k);
      await rpc('cc_pocket_upload_trip_doc', { p_trip: trip, p_kind: k, p_path: m.path, p_file_name: m.fileName ?? 'proof', p_content_type: m.contentType ?? null, p_size: m.size ?? null });
      flash('✓ Proof attached — it goes into any claim automatically');
    } catch (e) {
      flash(errMsg(e, 'Upload failed'), true);
    } finally {
      setBusy(false);
    }
  };
  // the web's file input offers the camera or a file; here the driver picks one of the two
  const ask = (label: string, kind: string) =>
    Alert.alert(label.replace(/^[^A-Za-z]+/, ''), 'Take a photo now, or choose a photo / PDF from the phone.', [
      { text: 'Take photo', onPress: () => send(kind, takePhoto) },
      { text: 'Choose file', onPress: () => send(kind, pickFile) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8, opacity: busy ? 0.5 : 1 }}>
        {PROOFS.map(([label, kind]) => (
          <Pressable key={kind} accessibilityRole="button" disabled={busy} onPress={() => ask(label, kind)} style={({ pressed }) => ({ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 6, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.border : c.surface2 })}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: font.extrabold, fontSize: 12.5, color: c.text }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ marginTop: 6, textAlign: 'center', fontFamily: font.regular, fontSize: 11.5, lineHeight: 16, color: c.text3 }}>📎 While you wait: photo the dock, the facility-signed BOL/POD (with IN/OUT times) and any lumper receipt — they attach to this trip and land in any claim automatically.</Text>
    </View>
  );
}

export const money = (n: number | null | undefined) => '$' + Number(n || 0).toLocaleString('en-US');

/** " · PU in 2h 5m" / " · ⚠ PU late 12m" / " · FCFS" — the pickup countdown beside the stage (web: puIn). */
export function puIn(t: { pickup_mode?: string | null; scheduled_pickup: string | null }, now: number = Date.now()) {
  if (t.pickup_mode === 'fcfs') return ' · FCFS';
  if (!t.scheduled_pickup) return '';
  let d = Math.floor((new Date(t.scheduled_pickup).getTime() - now) / 60000);
  if (Number.isNaN(d)) return '';
  const late = d < 0;
  if (late) d = -d;
  const hh = Math.floor(d / 60);
  return (late ? ' · ⚠ PU late ' : ' · PU in ') + (hh ? hh + 'h ' : '') + (d % 60) + 'm';
}

/** Speed · Dist left · Appt time (web: statsRow). */
export function Stats({ speed, dist, appt }: { speed: string; dist: string; appt: string }) {
  const { c } = useTheme();
  const box = (value: string, label: string) => (
    <View key={label} style={{ flex: 1, alignItems: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 }}>
      <Text numberOfLines={1} style={{ fontFamily: font.extrabold, fontSize: 15.7, color: c.text }}>{value}</Text>
      <Text numberOfLines={1} style={{ marginTop: 2, fontFamily: font.extrabold, fontSize: 10.6, letterSpacing: 0.7, color: c.text3 }}>{label.toUpperCase()}</Text>
    </View>
  );
  return <View style={{ flexDirection: 'row', gap: 8 }}>{[box(speed, 'Speed'), box(dist, 'Dist left'), box(appt, 'Appt time')]}</View>;
}

export type Toast = { k: number; msg: string; bad?: boolean };
/** Green (or red) message that drops in over the map for 3.2 s with a short buzz (web: flash). */
export function Flash({ toast, top, onDone }: { toast: Toast | null; top: number; onDone: () => void }) {
  const k = toast?.k;
  useEffect(() => {
    if (k == null) return;
    Vibration.vibrate([0, 120, 60, 120]);
    const t = setTimeout(onDone, 3600);
    return () => clearTimeout(t);
    // onDone only clears the toast; a new toast (new k) restarts the clock
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center', zIndex: 20 }}>
      <View accessibilityLiveRegion="polite" style={{ maxWidth: '88%', backgroundColor: toast.bad ? '#dc2626' : '#16a34a', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 18, elevation: 8, boxShadow: '0px 8px 24px rgba(0,0,0,0.5)' }}>
        <Text style={{ fontFamily: font.extrabold, fontSize: 13.8, lineHeight: 19, color: '#FFFFFF', textAlign: 'center' }}>{toast.msg}</Text>
      </View>
    </View>
  );
}

export type Gate = { title: string; body: string; cta: string };
/** "Are you sure" card before a manual step that can cost detention pay (web: warnGate). */
export function WarnGate({ gate, onYes, onNo }: { gate: Gate | null; onYes: () => void; onNo: () => void }) {
  const { c } = useTheme();
  return (
    <Modal visible={!!gate} transparent animationType="fade" statusBarTranslucent onRequestClose={onNo}>
      <View style={{ flex: 1, backgroundColor: 'rgba(2,8,20,0.74)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <View accessibilityRole="alert" style={{ width: '100%', maxWidth: 340, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border2, borderRadius: 18, padding: 20 }}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 16.3, color: c.danger, marginBottom: 8 }}>{gate?.title}</Text>
          <Text style={{ fontFamily: font.regular, fontSize: 14.4, lineHeight: 22, color: c.text2, marginBottom: 16 }}>{gate?.body}</Text>
          <Pressable accessibilityRole="button" onPress={onYes} style={({ pressed }) => ({ minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 13, backgroundColor: brand.orange, opacity: pressed ? 0.88 : 1 })}>
            <Text style={{ fontFamily: font.extrabold, fontSize: 16, color: '#FFFFFF', textAlign: 'center' }}>{gate?.cta}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onNo} style={{ minHeight: 44, marginTop: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: c.border2 }}>
            <Text style={{ fontFamily: font.bold, fontSize: 14, color: c.text2 }}>Not yet — go back</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const PUSH_HIDE = 'lb:trip:pushask';
/**
 * Asked at the moment it matters: a trip is running and this phone would not show its check-ins.
 * Apple and Android both say to ask in context, with the reason, from a button — not at launch.
 * "Not now" is remembered for 14 days (as the dashboard card); a refused phone gets the way to its Settings.
 */
export function PushAsk() {
  const { c } = useTheme();
  const [st, setSt] = useState<PushState>('none');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const hid = Date.now() - Number((await AsyncStorage.getItem(PUSH_HIDE).catch(() => null)) || 0) < 14 * 864e5;
      const now = await pushState();
      if (alive && !hid && (now === 'ask' || now === 'blocked')) setSt(now);
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (st !== 'ask' && st !== 'blocked') return null;
  const blocked = st === 'blocked';
  const btn = { borderRadius: 10, paddingVertical: 8, paddingHorizontal: 16 } as const;
  return (
    <View style={{ borderWidth: 1, borderColor: 'rgba(8,131,247,0.35)', backgroundColor: 'rgba(8,131,247,0.10)', borderRadius: 14, padding: 12, gap: 6 }}>
      <Text style={{ fontFamily: font.extrabold, fontSize: 14, color: c.text }}>{blocked ? '🔔 Notifications are off for LoadBoot' : '🔔 See each check-in on this phone'}</Text>
      <Text style={{ fontFamily: font.regular, fontSize: 12.6, lineHeight: 19, color: c.text2 }}>
        {blocked
          ? 'You will not see your check-ins, dispatcher messages or payments. Turn notifications on for LoadBoot in the phone Settings.'
          : 'LoadBoot checks you in by itself. Turn on notifications to see each check-in, dispatcher message and payment the moment it happens — even with the app closed.'}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 3 }}>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={async () => {
            if (blocked) return void Linking.openSettings().catch(() => {});
            setBusy(true);
            setSt(await askPush());
            setBusy(false);
          }}
          style={[btn, { backgroundColor: brand.blue, opacity: busy ? 0.6 : 1 }]}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 12.5, color: '#FFFFFF' }}>{blocked ? 'Open Settings' : busy ? '…' : 'Turn on'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            AsyncStorage.setItem(PUSH_HIDE, String(Date.now())).catch(() => {});
            setSt('none');
          }}
          style={[btn, { borderWidth: 1, borderColor: c.border2 }]}>
          <Text style={{ fontFamily: font.bold, fontSize: 12.5, color: c.text }}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}
