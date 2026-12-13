// The two on-open prompts of the dashboard — a native copy of openPrompts() in
// app/carrier/app.js (:2914): "Turn on notifications" and "Share your location".
// Same words, same 14-day "×" memory under the same keys (lb_hide_push / lb_hide_geo;
// localStorage → AsyncStorage). The browser's Notification / geolocation permission becomes the
// phone's own permission (expo-notifications / expo-location).
//
// "Enable" asks the phone's permission and then saves the device token (src/lib/push.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { alertToast } from '@/components/toast';
import { useCarrier } from '@/lib/carrier';
import { ensurePushChannel, registerPush } from '@/lib/push';
import Svg, { Path } from 'react-native-svg';

import { CpBtn, Grad, Icon } from '@/components/cp';
import { useCp, w } from '@/theme/cp';

const HIDE_MS = 14 * 864e5;
const hidden = async (key: string) => {
  try {
    return Date.now() - Number((await AsyncStorage.getItem(key)) || 0) < HIDE_MS;
  } catch {
    return false;
  }
};
const hide = (key: string) => AsyncStorage.setItem(key, String(Date.now())).catch(() => {});

// ic().pin in app.js :653 (not in the shared IC table of components/cp.tsx)
const PIN = 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8';

type Push = 'none' | 'ask' | 'blocked';

export function Prompts() {
  const [push, setPush] = useState<Push>('none');
  const [geo, setGeo] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const { dark, x } = useCp();
  const ic = dark ? '#3b9dff' : x('link', '#0883F7');
  const { ov } = useCarrier();
  const approved = !!ov.compliance_ok || ['approved', 'active', 'completed'].includes(String(ov.onboarding_stage || '').toLowerCase());

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const pm = await Notifications.getPermissionsAsync();
        if (pm.granted) return; // web: isPushEnabled()
        if (await hidden('lb_hide_push')) return;
        // web: Notification.permission === 'denied' — the phone will not show its question again
        if (alive) setPush(pm.status === 'denied' && !pm.canAskAgain ? 'blocked' : 'ask');
      } catch {}
    })();
    // location is for a carrier who can be dispatched: not while onboarding or in review (owner, 13 Dec 2026),
    // and not when the phone has already allowed it
    (async () => {
      try {
        if (!approved || (await hidden('lb_hide_geo'))) return alive && setGeo(false);
        const pm = await Location.getForegroundPermissionsAsync();
        if (alive) setGeo(!pm.granted);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [approved]);

  const enable = async () => {
    setPushBusy(true);
    try {
      await ensurePushChannel();
      const pm = await Notifications.requestPermissionsAsync();
      if (!pm.granted) throw new Error('Notification permission was not granted.');
      registerPush(); // saves this phone's token (cc_save_push_subscription), like the web's enablePush()
      setPush('none');
    } catch (e) {
      alertToast((e as Error)?.message || 'Could not enable.');
    }
    setPushBusy(false);
  };

  const allow = async () => {
    setGeoBusy(true);
    try {
      const pm = await Location.requestForegroundPermissionsAsync();
      if (pm.granted) setGeo(false);
    } catch {}
    setGeoBusy(false);
  };

  if (push === 'none' && !geo) return null;

  // On the web the location card is added at once and the notification card after its check
  // answers, so location sits above notifications.
  return (
    <View style={{ gap: 10 }}>
      {geo ? (
        <Card
          icon={
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={ic} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <Path d={PIN} />
            </Svg>
          }
          title="Share your location"
          text="Let dispatch see your position while a load is active. You stay in control."
          onClose={() => {
            hide('lb_hide_geo');
            setGeo(false);
          }}>
          <CpBtn size="sm" title="Allow" disabled={geoBusy} onPress={allow} />
        </Card>
      ) : null}
      {push === 'blocked' ? (
        <Card
          icon={<Icon name="bell" size={22} color={ic} />}
          title="Notifications are blocked"
          text="Turn them on for LoadBoot in your phone Settings to get load offers and payment alerts."
          onClose={() => {
            hide('lb_hide_push');
            setPush('none');
          }}>
          {/* the phone will not ask again: take the user to the one place it can be turned on */}
          <CpBtn size="sm" title="Open Settings" onPress={() => Linking.openSettings().catch(() => {})} />
        </Card>
      ) : push === 'ask' ? (
        <Card
          icon={<Icon name="bell" size={22} color={ic} />}
          title="Turn on notifications"
          text="Get alerts for new loads, payments and dispatcher messages."
          onClose={() => {
            hide('lb_hide_push');
            setPush('none');
          }}>
          <CpBtn size="sm" title={pushBusy ? '…' : 'Enable'} disabled={pushBusy} onPress={enable} />
        </Card>
      ) : null}
    </View>
  );
}

/** .cp-prompt — icon tile, title + text and × on the first line; the button sits under the text, in line with it */
function Card({ icon, title, text, onClose, children }: { icon: ReactNode; title: string; text: string; onClose: () => void; children?: ReactNode }) {
  const { p, x, dark } = useCp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderColor: dark ? 'rgba(59,157,255,0.25)' : '#cfe0ff', backgroundColor: dark ? 'rgba(8,131,247,0.08)' : undefined, borderRadius: 16, padding: 14, overflow: 'hidden' }}>
      {dark ? null : <Grad colors={['#eff6ff', '#ffffff']} angle={135} />}
      <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.10)' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0, gap: 2, paddingTop: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 20, color: p.ink }}>{title}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.2, color: p.sub }}>{text}</Text>
        {children ? <View style={{ flexDirection: 'row', marginTop: 8 }}>{children}</View> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={8} style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, marginTop: -4, marginRight: -4, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(148,163,184,0.16)' : 'transparent' })}>
        <Icon name="x" size={16} color={x('ink3', '#94a3b8')} sw={2.2} />
      </Pressable>
    </View>
  );
}
