// "Notifications when the app is closed" — a one-time dashboard card, Android only (6 Dec 2026).
//
// Why: on the itel A60s (HiOS) a push reaches LoadBoot while it is open or in the background, but NOT once the app
// is swiped away — not even the old payload — until LoadBoot's Auto-start is ON (staging push_outbox 21-26:
// auto-start on → arrived, off → nothing). Xiaomi / Oppo / Vivo / Huawei-type phones behave the same way.
// No API can switch it on; the person has to, so the card takes them to the page and lets them check it:
//   "Open Auto-start" → modules/lb-push openAutoStart(): the maker's own page, else LoadBoot's App info.
//   "Send me a test"  → public.cc_push_test_me (migrations/bl_comm_0630): one push to their own devices in 30 s,
//                       time enough to swipe LoadBoot away and see it arrive closed.
//   "Done"            → the card never shows again on this phone (×: hidden 14 days, like the other prompts).
// Shown only on those makers' phones, only once notifications are allowed, only in a build that has the module.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { CpBtn, Grad, Icon } from '@/components/cp';
import { toast } from '@/components/toast';
import { registerPush } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { useCp, w } from '@/theme/cp';

type LbPush = { openAutoStart?: () => string; openAppDetails?: () => boolean };
const NATIVE = Platform.OS === 'android' ? requireOptionalNativeModule<LbPush>('LbPush') : null;

// Same makers as CANDIDATES in modules/lb-push/.../LbPushModule.kt
const OEMS = ['itel', 'tecno', 'infinix', 'transsion', 'xiaomi', 'redmi', 'poco', 'oppo', 'realme', 'oneplus', 'vivo', 'iqoo', 'huawei', 'honor'];
const C = (Platform.constants || {}) as { Manufacturer?: string; Brand?: string };
const MAKER = `${C.Manufacturer || ''} ${C.Brand || ''}`.toLowerCase();
const ELIGIBLE = !!NATIVE?.openAutoStart && OEMS.some((m) => MAKER.includes(m));

const DONE = 'lb_autostart_done';
const HIDE = 'lb_hide_autostart';
const HIDE_MS = 14 * 864e5;

export function AutoStartCard() {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState<'start' | 'oem' | 'details'>('start');
  const [busy, setBusy] = useState(false);
  const { p, x, dark } = useCp();
  const ic = dark ? '#3b9dff' : x('link', '#0883F7');

  useEffect(() => {
    if (!ELIGIBLE) return;
    let alive = true;
    (async () => {
      try {
        if (await AsyncStorage.getItem(DONE)) return;
        if (Date.now() - Number((await AsyncStorage.getItem(HIDE)) || 0) < HIDE_MS) return;
        const pm = await Notifications.getPermissionsAsync();
        if (alive && pm.granted) setShow(true);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!show) return null;

  const open = () => {
    let r = 'none';
    try {
      r = NATIVE?.openAutoStart?.() || 'none';
    } catch {}
    if (r === 'none') toast('Open your phone Settings → Apps → LoadBoot and allow Auto-start.', 'action', 'Settings');
    setStep(r.startsWith('oem:') ? 'oem' : 'details');
  };

  const test = async () => {
    setBusy(true);
    try {
      await registerPush(); // make sure this phone's token is saved before the test is queued
      const { data, error } = await supabase.rpc('cc_push_test_me', { p_delay_s: 30 });
      if (error) throw new Error(error.message);
      const d = (data || {}) as { ok?: boolean; reason?: string };
      if (d.ok) toast('A test arrives in about 30 seconds. Close LoadBoot now: swipe it away from recent apps.', 'success', 'Test on its way');
      else if (d.reason === 'wait') toast('One test a minute. Try again in a moment.', 'action', 'Please wait');
      else toast('This phone is not set up for notifications yet. Open the app again and allow notifications.');
    } catch (e) {
      toast((e as Error)?.message || 'Could not send the test.');
    }
    setBusy(false);
  };

  const done = () => {
    AsyncStorage.setItem(DONE, String(Date.now())).catch(() => {});
    setShow(false);
  };
  const close = () => {
    AsyncStorage.setItem(HIDE, String(Date.now())).catch(() => {});
    setShow(false);
  };

  const text =
    step === 'oem'
      ? 'Find LoadBoot in the list and turn it ON. Then come back, tap "Send me a test" and swipe LoadBoot away.'
      : step === 'details'
        ? 'Tap Battery → No restrictions, and turn on Auto-start / Auto-launch if you see it. Then send yourself a test.'
        : 'Your phone stops LoadBoot when you swipe it away, so load and payment alerts do not arrive. Turn Auto-start ON for LoadBoot.';

  // .cp-prompt look (dash/prompts.tsx Card), with the buttons on their own row
  return (
    <View style={{ borderWidth: 1, borderColor: dark ? 'rgba(59,157,255,0.25)' : '#cfe0ff', backgroundColor: dark ? 'rgba(8,131,247,0.08)' : undefined, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, overflow: 'hidden', gap: 10 }}>
      {dark ? null : <Grad colors={['#eff6ff', '#ffffff']} angle={135} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 13 }}>
        <Icon name="bell" size={22} color={ic} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 22.3, color: p.ink }}>Notifications when the app is closed</Text>
          <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.sub }}>{text}</Text>
        </View>
        <Text accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ fontSize: 20.8, lineHeight: 20.8, color: x('ink3', '#94a3b8'), paddingHorizontal: 4 }}>
          ×
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <CpBtn size="sm" title={step === 'start' ? 'Open Auto-start' : 'Open again'} onPress={open} />
        <CpBtn size="sm" ghost title="Send me a test" busy={busy} onPress={test} />
        {step !== 'start' ? <CpBtn size="sm" ghost title="Done" icon="check" onPress={done} /> : null}
      </View>
      {step === 'oem' ? (
        <Text accessibilityRole="link" onPress={() => NATIVE?.openAppDetails?.()} style={{ fontFamily: w[500], fontSize: 12.8, color: ic }}>
          Battery settings for LoadBoot →
        </Text>
      ) : null}
    </View>
  );
}
