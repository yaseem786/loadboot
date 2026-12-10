// The trip-map sheet pieces the web map has (app/carrier/trip-map.js): the 5-step journey tracker,
// the one-time "this trip mostly drives itself" coach banner, and the external navigation row
// (Google Maps / Waze / other apps), the three stat boxes, the green/red flash toast and the warning
// gate before a manual step, and the dock-proof row. Plain views, no map engine — so the browser preview can draw them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Linking, Modal, Platform, Pressable, Text, Vibration, View } from 'react-native';

import { Glyph } from '@/components/glyph';

import { rpc } from '@/lib/carrier';
import { errMsg, fileProblem, pickFile, takePhoto, uploadTripDocFile, type Picked } from '@/lib/my-loads';
import { askPush, pushState, type PushState } from '@/lib/push';
import { brand, font, useTheme } from '@/theme/tokens';

const STEPS = ['Start', 'Pickup', 'Drive', 'Deliver', 'Paid'];

/** Start → Pickup → Drive → Deliver → Paid as five thin bars; `at` is the current step (0..4), earlier ones are green. */
export function Journey({ at }: { at: number }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={'Trip step ' + (at + 1) + ' of 5: ' + STEPS[Math.min(at, 4)]} style={{ flexDirection: 'row', gap: 5 }}>
      {STEPS.map((label, i) => {
        const done = i < at;
        const cur = i === at;
        return (
          <View key={label} style={{ flex: 1 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: done ? c.ok : cur ? brand.orange : c.border }} />
            <Text numberOfLines={1} style={{ marginTop: 6, fontFamily: cur ? font.extrabold : font.semibold, fontSize: 10.5, letterSpacing: 0.3, color: cur ? c.text : done ? c.okText : c.text3 }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** The lift under every card that floats over the map. */
export const LIFT = '0px 6px 20px rgba(16,34,59,0.16)';
/** a button's words without the emoji the web puts in front ("🚛  I am on my way" → "I am on my way") */
export const plain = (t: string) => t.replace(/^[^A-Za-z0-9]+/, '');

/** The top of the sheet: a small coloured state line, the one big number (time or distance left), and what it means. */
export function Hero({ eyebrow, tone, big, sub, rate, onFold }: { eyebrow: string; tone: 'info' | 'warn' | 'ok'; big: string; sub: string; rate: string | null; onFold: () => void }) {
  const { c } = useTheme();
  const ink = tone === 'ok' ? c.okText : tone === 'warn' ? c.warnText : c.link;
  const dot = tone === 'ok' ? c.ok : tone === 'warn' ? brand.orange : brand.blue;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} />
          <Text numberOfLines={1} style={{ fontFamily: font.extrabold, fontSize: 11, letterSpacing: 0.9, color: ink }}>{eyebrow}</Text>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ marginTop: 2, fontFamily: font.extrabold, fontSize: 30, lineHeight: 36, letterSpacing: -0.8, color: c.text }}>{big}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 13.5, lineHeight: 19, color: c.text2 }}>{sub}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Full map" hitSlop={8} onPress={onFold} style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.border : c.surface2 })}>
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <Glyph name="chevron" size={18} color={c.text} sw={2.2} />
          </View>
        </Pressable>
        {rate ? <Text style={{ fontFamily: font.extrabold, fontSize: 17, letterSpacing: -0.3, color: c.text }}>{rate}</Text> : null}
      </View>
    </View>
  );
}

/** Pickup and delivery as one card: two dots joined by a line, the place and its time. */
export function RouteCard({ from, fromSub, to, toSub, stops }: { from: string; fromSub: string; to: string; toSub: string; stops: number }) {
  const { c } = useTheme();
  const row = (color: string, letter: string, title: string, sub: string, last?: boolean) => (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ alignItems: 'center', width: 24 }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 11.5, color: '#FFFFFF' }}>{letter}</Text>
        </View>
        {last ? null : <View style={{ flex: 1, width: 2, minHeight: 14, marginVertical: 3, borderRadius: 1, backgroundColor: c.border2 }} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : 12 }}>
        <Text numberOfLines={2} style={{ fontFamily: font.bold, fontSize: 15, lineHeight: 21, color: c.text }}>{title}</Text>
        {sub ? <Text numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 12.5, lineHeight: 17, color: c.text3 }}>{sub}</Text> : null}
      </View>
    </View>
  );
  return (
    <View style={{ borderRadius: 18, backgroundColor: c.surface2, paddingVertical: 14, paddingHorizontal: 14 }}>
      {row(brand.blue, 'A', from, fromSub)}
      {stops ? row('#a855f7', String(stops), stops === 1 ? '1 extra stop on the way' : stops + ' extra stops on the way', 'Purple pins on the map') : null}
      {row(brand.orange, 'B', to, toSub, true)}
    </View>
  );
}

/** The one orange button of the sheet. */
export function ActBtn({ title, onPress, loading, disabled }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 56, borderRadius: 18, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.orange, opacity: off ? 0.5 : 1, transform: [{ scale: pressed ? 0.985 : 1 }], boxShadow: '0px 10px 22px -8px rgba(252,83,5,0.65)' })}>
      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text numberOfLines={2} style={{ fontFamily: font.extrabold, fontSize: 16.5, letterSpacing: -0.1, color: '#FFFFFF', textAlign: 'center' }}>{plain(title)}</Text>}
    </Pressable>
  );
}

/** Where a button could only fail (the step runs by itself): a calm line with a live dot instead of a greyed-out button. */
export function AutoRow({ title }: { title: string }) {
  const { c } = useTheme();
  const [beat] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let alive = true;
    const run = () => {
      beat.setValue(0);
      Animated.timing(beat, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: true }).start(({ finished }) => finished && alive && run());
    };
    run();
    return () => {
      alive = false;
      beat.stopAnimation();
    };
  }, [beat]);
  return (
    <View style={{ minHeight: 56, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.tintInfo, borderWidth: 1, borderColor: 'rgba(8,131,247,0.22)' }}>
      <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: brand.blue, opacity: beat.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.5, 0, 0] }), transform: [{ scale: beat.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 2.4, 2.4] }) }] }} />
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: brand.blue }} />
      </View>
      <Text style={{ flex: 1, fontFamily: font.bold, fontSize: 14.5, lineHeight: 20, color: c.text }}>{plain(title)}</Text>
    </View>
  );
}

/** A quiet second button (test drive, turn tracking on, open settings). */
export function SoftBtn({ title, onPress, loading, disabled }: { title: string; onPress: () => void; loading?: boolean; disabled?: boolean }) {
  const { c } = useTheme();
  const off = disabled || loading;
  return (
    <Pressable accessibilityRole="button" disabled={off} onPress={onPress} style={({ pressed }) => ({ minHeight: 48, borderRadius: 16, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.border : c.surface2, opacity: off ? 0.55 : 1 })}>
      {loading ? <ActivityIndicator color={c.text} /> : <Text numberOfLines={1} style={{ fontFamily: font.bold, fontSize: 14.5, color: c.text }}>{plain(title)}</Text>}
    </Pressable>
  );
}

/** Something is wrong and the trip will not record itself: a red-tinted card with its fix. */
export function Notice({ text, cta, onPress, loading }: { text: string; cta?: string; onPress?: () => void; loading?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: 16, padding: 14, gap: 10, backgroundColor: c.tintDanger, borderWidth: 1, borderColor: 'rgba(220,38,38,0.22)' }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Glyph name="alert" size={20} color={c.dangerText} />
        <Text style={{ flex: 1, fontFamily: font.semibold, fontSize: 13.5, lineHeight: 19.5, color: c.dangerText }}>{text}</Text>
      </View>
      {cta && onPress ? (
        <Pressable accessibilityRole="button" disabled={loading} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: c.danger, opacity: loading ? 0.6 : pressed ? 0.88 : 1 })}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ fontFamily: font.extrabold, fontSize: 14, color: '#FFFFFF' }}>{cta}</Text>}
        </Pressable>
      ) : null}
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
    <View style={{ borderRadius: 18, padding: 14, backgroundColor: c.tintInfo, borderWidth: 1, borderColor: 'rgba(8,131,247,0.22)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <Glyph name="shield" size={18} color={c.link} />
        <Text style={{ flex: 1, fontFamily: font.extrabold, fontSize: 14, color: c.text }}>This trip mostly drives itself</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => {
            setShow(false);
            AsyncStorage.setItem(COACH, '1').catch(() => {});
          }}>
          <Text style={{ fontFamily: font.extrabold, fontSize: 13, color: c.link }}>Got it</Text>
        </Pressable>
      </View>
      <Text style={{ fontFamily: font.medium, fontSize: 12.6, lineHeight: 19, color: c.text2 }}>
        Just drive — LoadBoot checks you in automatically at pickup and delivery, starts your detention clock at the dock, and records departure. Your only taps: “I am on my way” at the start, “Mark delivered” at the end, then upload the POD to get paid.
      </Text>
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
    <Pressable key={label} accessibilityRole="button" onPress={run} style={({ pressed }) => ({ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, paddingHorizontal: 6, backgroundColor: pressed ? c.border : c.surface2 })}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ fontFamily: font.bold, fontSize: 13.5, color: c.text }}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <Text style={{ marginBottom: 8, fontFamily: font.extrabold, fontSize: 11, letterSpacing: 0.9, color: c.text3 }}>NAVIGATE WITH</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {btn('Google Maps', () => open(google))}
        {btn('Waze', () => open('https://waze.com/ul?ll=' + q + '&navigate=yes'))}
        {btn('Other apps', () => (Platform.OS === 'ios' ? open('https://maps.apple.com/?daddr=' + q + '&dirflg=d') : open('geo:0,0?q=' + q, google)))}
      </View>
      <Text style={{ marginTop: 8, fontFamily: font.medium, fontSize: 11.5, lineHeight: 16, color: c.text3 }}>Check-ins and proof stay in LoadBoot whichever app you drive with.</Text>
    </View>
  );
}

const PROOFS: [string, string][] = [['Dock photo', 'stop_photo'], ['Signed BOL/POD', 'bol_signed'], ['Lumper receipt', 'lumper_receipt']];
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
      <Text style={{ marginBottom: 8, fontFamily: font.extrabold, fontSize: 11, letterSpacing: 0.9, color: c.text3 }}>ADD PROOF WHILE YOU WAIT</Text>
      <View style={{ flexDirection: 'row', gap: 8, opacity: busy ? 0.5 : 1 }}>
        {PROOFS.map(([label, kind]) => (
          <Pressable key={kind} accessibilityRole="button" disabled={busy} onPress={() => ask(label, kind)} style={({ pressed }) => ({ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, paddingHorizontal: 6, backgroundColor: pressed ? c.border : c.surface2 })}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: font.bold, fontSize: 13, color: c.text }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ marginTop: 8, fontFamily: font.medium, fontSize: 11.5, lineHeight: 16, color: c.text3 }}>Photo the dock, the facility-signed BOL/POD (with IN/OUT times) and any lumper receipt — they attach to this trip and land in any claim automatically.</Text>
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
  const box = (value: string, label: string, first?: boolean) => (
    <View key={label} style={{ flex: 1, alignItems: 'center', paddingVertical: 11, paddingHorizontal: 6, borderLeftWidth: first ? 0 : 1, borderLeftColor: c.border2 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: font.extrabold, fontSize: 16, letterSpacing: -0.2, color: c.text }}>{value}</Text>
      <Text numberOfLines={1} style={{ marginTop: 1, fontFamily: font.semibold, fontSize: 11, color: c.text3 }}>{label}</Text>
    </View>
  );
  return <View style={{ flexDirection: 'row', borderRadius: 18, backgroundColor: c.surface2 }}>{[box(speed, 'Speed', true), box(dist, 'Left'), box(appt, 'Appointment')]}</View>;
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
      <View accessibilityLiveRegion="polite" style={{ maxWidth: '90%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#10223B', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderRadius: 18, paddingVertical: 12, paddingLeft: 14, paddingRight: 18, elevation: 8, boxShadow: '0px 12px 28px rgba(8,16,32,0.45)' }}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: toast.bad ? '#F87171' : '#34D399' }} />
        <Text style={{ flexShrink: 1, fontFamily: font.bold, fontSize: 13.8, lineHeight: 19, color: '#FFFFFF' }}>{plain(toast.msg)}</Text>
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
    <View style={{ borderWidth: 1, borderColor: 'rgba(8,131,247,0.22)', backgroundColor: c.tintInfo, borderRadius: 18, padding: 14, gap: 6 }}>
      <Text style={{ fontFamily: font.extrabold, fontSize: 14, color: c.text }}>{blocked ? 'Notifications are off for LoadBoot' : 'See each check-in on this phone'}</Text>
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
