// "Notifications when the app is closed" — dashboard / driver Today card, Android only.
//
// Since bl_comm_0632 (handoff of 6 Dec 2026) the card is NOT shown to everyone on a "risky" brand any more. It shows only
// when the server says THIS phone needs it (lib/pushHealth → cc_app_device_checkin → needs_fix):
//   'missed'     a LoadBoot push Google accepted 15+ minutes ago never reached this phone (no delivery receipt), and none
//                has reached it with the app closed since — the phone is stopping LoadBoot in the background;
//   'restricted' Android reports LoadBoot as background-restricted (ActivityManager.isBackgroundRestricted);
//   'bucket'     Android put LoadBoot in its most restricted standby group (45).
// The steps are per maker (oemSteps.ts, from dontkillmyapp.com — not guessed). "Send me a test" queues one push to this
// person's phones in 30 s (public.cc_push_test_me); once a push reaches the phone with LoadBoot CLOSED, the server clears
// needs_fix and the card closes by itself ("It works" toast). × hides it until the next missed push.
// Builds without receipts (LbPush < 3) never get 'missed', so they never see the card.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';

import { CpBtn, Grad, Icon } from '@/components/cp';
import { toast } from '@/components/toast';
import { registerPush } from '@/lib/push';
import { checkin, LB_PUSH, onPushState, phoneHealth, type PushState } from '@/lib/pushHealth';
import { supabase } from '@/lib/supabase';
import { useCp, w } from '@/theme/cp';

import { guideFor, RESTRICTED_STEPS } from './oemSteps';

const NATIVE = LB_PUSH; // null on iPhone and in builds without modules/lb-push

const HIDE = 'lb_autostart_hidden_at'; // × : hidden until a push is missed after this moment
const TEST = 'lb_autostart_test_at'; // a test is waiting to be seen arriving with the app closed

export function AutoStartCard() {
  const [st, setSt] = useState<PushState | null>(null);
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const wasShown = useRef(false);
  const { p, x, dark } = useCp();
  const ic = dark ? '#3b9dff' : x('link', '#0883F7');

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    AsyncStorage.getItem(HIDE).then((v) => setHiddenAt(Number(v) || 0), () => setHiddenAt(0));
    return onPushState(setSt);
  }, []);

  // after "Send me a test": look again every 10 s for 3 minutes, and as soon as the app comes back to the front
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const poll = async () => {
      const t = Number(await AsyncStorage.getItem(TEST)) || 0;
      if (!t || Date.now() - t > 3 * 60e3) return;
      checkin(true);
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') poll();
    });
    timer = setInterval(poll, 10e3);
    return () => {
      sub.remove();
      if (timer) clearInterval(timer);
    };
  }, []);

  const missAt = st?.last_miss_at ? Date.parse(st.last_miss_at) : 0;
  const show =
    Platform.OS === 'android' && !!st?.needs_fix && hiddenAt != null && (!hiddenAt || st.reason !== 'missed' || missAt > hiddenAt);

  // it was showing and the server now says the phone is fine: a push reached it with the app closed
  useEffect(() => {
    if (show) wasShown.current = true;
    else if (wasShown.current && st && !st.needs_fix) {
      wasShown.current = false;
      AsyncStorage.removeItem(TEST).catch(() => {});
      toast('LoadBoot alerts now reach this phone even when the app is closed.', 'success', 'It works');
    }
  }, [show, st]);

  if (!show || !st) return null;

  const h = phoneHealth();
  const g = guideFor(`${h.maker || ''} ${h.brand || ''}`);
  const restricted = st.reason === 'restricted' || st.reason === 'bucket';
  const steps = restricted ? RESTRICTED_STEPS : g.steps;
  const why =
    st.reason === 'missed'
      ? `${st.missed && st.missed > 1 ? `${st.missed} LoadBoot alerts` : 'A LoadBoot alert'} did not reach this phone while the app was closed. Your phone (${g.name}) is stopping LoadBoot in the background.`
      : 'Android has restricted LoadBoot in the background on this phone, so load and payment alerts can arrive late or not at all.';

  const open = () => {
    let ok = false;
    try {
      const how = restricted ? 'app' : g.open;
      if (how === 'autostart') ok = (NATIVE?.openAutoStart?.() || 'none') !== 'none';
      else if (how === 'battery') ok = !!NATIVE?.openBatterySettings?.();
      else ok = !!NATIVE?.openAppDetails?.();
    } catch {}
    if (!ok) toast('Open your phone Settings → Apps → LoadBoot.', 'action', 'Settings');
    setOpened(true);
  };

  const test = async () => {
    setBusy(true);
    try {
      const pm = await Notifications.getPermissionsAsync();
      if (!pm.granted) {
        toast('Allow notifications for LoadBoot first.', 'action', 'Notifications are off');
        return;
      }
      await registerPush(); // make sure this phone's token is saved before the test is queued
      const { data, error } = await supabase.rpc('cc_push_test_me', { p_delay_s: 30 });
      if (error) throw new Error(error.message);
      const d = (data || {}) as { ok?: boolean; reason?: string };
      if (d.ok) {
        await AsyncStorage.setItem(TEST, String(Date.now()));
        toast('A test arrives in about 30 seconds. Close LoadBoot now: swipe it away from recent apps.', 'success', 'Test on its way');
      } else if (d.reason === 'wait') toast('One test a minute. Try again in a moment.', 'action', 'Please wait');
      else toast('This phone is not set up for notifications yet. Open the app again and allow notifications.');
    } catch (e) {
      toast((e as Error)?.message || 'Could not send the test.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    const now = Date.now();
    AsyncStorage.setItem(HIDE, String(now)).catch(() => {});
    setHiddenAt(now);
  };

  const testArrivedOpen = !!st.test?.received_at && !st.test?.closed;

  // .cp-prompt look (dash/prompts.tsx Card), with the buttons on their own row
  return (
    <View style={{ borderWidth: 1, borderColor: dark ? 'rgba(59,157,255,0.25)' : '#cfe0ff', backgroundColor: dark ? 'rgba(8,131,247,0.08)' : undefined, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, overflow: 'hidden', gap: 10 }}>
      {dark ? null : <Grad colors={['#eff6ff', '#ffffff']} angle={135} />}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 13 }}>
        <Icon name="bell" size={22} color={ic} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 22.3, color: p.ink }}>Notifications when the app is closed</Text>
          <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.sub }}>{why}</Text>
          {steps.map((s, i) => (
            <Text key={i} style={{ fontFamily: w[500], fontSize: 12.8, lineHeight: 19.84, color: p.ink }}>
              {i + 1}. {s}
            </Text>
          ))}
          {g.note && !restricted ? <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18, color: p.sub }}>{g.note}</Text> : null}
          {opened ? (
            <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: p.sub }}>
              Then tap “Send me a test” and swipe LoadBoot away. This card closes by itself when the test arrives.
            </Text>
          ) : null}
          {testArrivedOpen ? (
            <Text style={{ fontFamily: w[500], fontSize: 12.8, lineHeight: 19.84, color: p.sub }}>
              The last test arrived while LoadBoot was open. Send another one and close LoadBoot before it arrives.
            </Text>
          ) : null}
        </View>
        <Text accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={{ fontSize: 20.8, lineHeight: 20.8, color: x('ink3', '#94a3b8'), paddingHorizontal: 4 }}>
          ×
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <CpBtn size="sm" title={opened ? 'Open again' : restricted ? 'Open battery settings' : g.open === 'autostart' ? 'Open Auto-start' : 'Open battery settings'} onPress={open} />
        <CpBtn size="sm" ghost title="Send me a test" busy={busy} onPress={test} />
      </View>
      {opened && !restricted && g.open === 'autostart' ? (
        <Text accessibilityRole="link" onPress={() => NATIVE?.openBatterySettings?.() || NATIVE?.openAppDetails?.()} style={{ fontFamily: w[500], fontSize: 12.8, color: ic }}>
          Battery settings for LoadBoot →
        </Text>
      ) : null}
    </View>
  );
}
