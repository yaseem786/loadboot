// The two cards the web portal can show right after boot (app.js boot() :9603–9624), copied as they are:
//   • SmsOptIn  — app/carrier/sms-optin.js (bl_dial_0390): a carrier who registered before the signup SMS box
//     existed is asked ONCE whether we may text them. Yes / No are both recorded (sms_consent_set_self), so they
//     are never asked again; the × snoozes it for 30 days (`lb_sms_optin_snooze`, this phone).
//   • WhatsNew  — app/shared/whatsnew.js: "What's new in LoadBoot" after an update. Never for drivers, never on a
//     non-production build, at most once per phone (WN_V), and never on the very first run (nothing is new then).
// Both are fixed to the bottom of the screen above the page, like the web's position:fixed cards.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ENV } from '@/lib/env';
import { rpc } from '@/lib/carrier';
import { useCp, w } from '@/theme/cp';

// ---------- SMS opt-in (sms-optin.js) ----------
const SNOOZE_KEY = 'lb_sms_optin_snooze';
const SNOOZE_DAYS = 30;
type SmsState = { error?: string; has_number?: boolean; number?: string; answered?: boolean };

export function SmsOptIn() {
  const insets = useSafeAreaInsets();
  // the card is navy in both themes, but its link / ghost / × / error colours are the --lbc-x-* roles (sms-optin.js CSS)
  const { x, dark } = useCp();
  const [num, setNum] = useState<string | null>(null);
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const t = Number((await AsyncStorage.getItem(SNOOZE_KEY)) || 0);
        if (t && Date.now() < t) return;
      } catch {}
      let st: SmsState | null = null;
      try {
        st = await rpc<SmsState>('sms_consent_self_state');
      } catch {
        return;
      }
      if (!st || st.error || !st.has_number || st.answered) return;
      if (live) setNum(String(st.number || ''));
    })();
    return () => {
      live = false;
    };
  }, []);

  if (num == null) return null;
  const close = () => setNum(null);
  const answer = async (on: boolean) => {
    setBusy(on ? 'yes' : 'no');
    setErr('');
    try {
      const r = await rpc<{ ok?: boolean; error?: string }>('sms_consent_set_self', { p: { consent: on } });
      if (r && r.ok) return close();
      setErr((r && r.error) || 'Could not save that. Try again later.');
    } catch (e) {
      setErr((e as Error)?.message || 'Could not save that. Try again later.');
    }
    setBusy(null);
  };
  const later = () => {
    AsyncStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 864e5)).catch(() => {});
    close();
  };
  const link = (url: string) => () => Linking.openURL(url).catch(() => {});

  return (
    <View pointerEvents="box-none" style={[s.smsWrap, { paddingBottom: 12 + insets.bottom }]}>
      <View accessibilityRole="alert" accessibilityLabel="Text message updates" style={s.sms}>
        <Text style={[s.smsH, dark && { color: '#eaf1fb' }]}>Want load updates by text?</Text>
        <Text style={s.smsP}>
          {'We can text you at '}
          <Text style={{ fontFamily: w[700] }}>{num}</Text>
          {' about your loads and account — dispatch updates, check calls and paperwork requests. This is optional and it is not a condition of using LoadBoot or of any purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. See our '}
          <Text style={{ color: x('link', '#4aa3ff') }} onPress={link('https://loadboot.com/terms.html#s11')}>
            Terms
          </Text>
          {' and '}
          <Text style={{ color: x('link', '#4aa3ff') }} onPress={link('https://loadboot.com/privacy.html#sms')}>
            Privacy Policy
          </Text>
          .
        </Text>
        {/* .lbsms-row: at phone width (≤420px) each button takes the whole row */}
        <View style={{ gap: 9 }}>
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => answer(true)} style={[s.smsB, busy && { opacity: 0.55 }]}>
            <Text style={s.smsBT}>{busy === 'yes' ? 'Saving…' : 'Yes, text me'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => answer(false)} style={[s.smsB, s.smsGhost, busy && { opacity: 0.55 }]}>
            <Text style={[s.smsBT, { color: x('ink2', '#cbd5e1') }]}>{busy === 'no' ? 'Saving…' : 'No, email only'}</Text>
          </Pressable>
        </View>
        {err ? <Text style={[s.smsErr, { color: x('danger', '#fca5a5') }]}>{err}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={10} onPress={later} style={s.smsX}>
          <Text style={{ fontFamily: w[400], fontSize: 19, lineHeight: 19, color: x('ink3', '#94a3b8') }}>×</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ---------- What's new (whatsnew.js) ----------
/** the same five lines app.js :9624 passes; the card shows the first four */
const WHATS_NEW = [
  'Saved loads (★) + filters that remember themselves on the Load Board',
  'Pull down on any page to refresh',
  'Scan paper PODs with your camera — straight to upload',
  'New Help Center with instant answers in Support',
  'Unread badges on Alerts and your app icon',
];
const WN_V = 'v1';

export function WhatsNew({ driver }: { driver: boolean }) {
  const insets = useSafeAreaInsets();
  const [show, setShow] = useState(false);

  useEffect(() => {
    // bl_drv_0344f: never for drivers, never off production (a dev/preview build would nag on each rebuild)
    const build = nativeApplicationVersion ? nativeApplicationVersion + '+' + (nativeBuildVersion || '') : null;
    if (driver || !ENV.isProduction || !build) return;
    const KEY = 'lb_seen_build', SEEN = 'lb_seen_whatsnew_' + WN_V;
    let t: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        if (await AsyncStorage.getItem(SEEN)) return;
        const prev = await AsyncStorage.getItem(KEY);
        await AsyncStorage.setItem(KEY, build);
        await AsyncStorage.setItem(SEEN, '1');
        if (!prev) return; // first-ever run: nothing is "new" to them
        setShow(true);
        t = setTimeout(() => setShow(false), 20000);
      } catch {}
    })();
    return () => clearTimeout(t);
  }, [driver]);

  if (!show) return null;
  return (
    <View pointerEvents="box-none" style={[s.wnWrap, { bottom: 74 + insets.bottom }]}>
      <View accessibilityRole="alert" style={s.wn}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: '#eaf1fb' }}>✨ What’s new in LoadBoot</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => setShow(false)} style={{ marginLeft: 'auto', paddingVertical: 2, paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 18, lineHeight: 18, color: '#8ea2c3' }}>×</Text>
          </Pressable>
        </View>
        {WHATS_NEW.slice(0, 4).map((t) => (
          <View key={t} style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <Text style={[s.wnT, { color: '#0883F7', fontWeight: '800' }]}>•</Text>
            <Text style={[s.wnT, { flex: 1 }]}>{t}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  smsWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 12, paddingHorizontal: 12, zIndex: 2900, elevation: 29 },
  sms: {
    width: '100%', maxWidth: 520, backgroundColor: '#10223B', borderWidth: 1, borderColor: 'rgba(148,163,184,0.22)', borderRadius: 16,
    paddingTop: 16, paddingHorizontal: 16, paddingBottom: 14, boxShadow: '0px 18px 48px rgba(0,0,0,0.45)',
  },
  smsH: { fontFamily: w[800], fontSize: 15, letterSpacing: -0.15, color: '#e7eefb', marginBottom: 6, paddingRight: 22 },
  smsP: { fontFamily: w[400], fontSize: 12.5, lineHeight: 18.75, color: '#e7eefb', opacity: 0.82, marginBottom: 10 },
  smsB: { height: 42, borderRadius: 12, backgroundColor: '#0883F7', alignItems: 'center', justifyContent: 'center' },
  smsGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(148,163,184,0.3)' },
  smsBT: { fontFamily: w[700], fontSize: 13.5, color: '#FFFFFF' },
  smsErr: { fontFamily: w[400], fontSize: 12, marginTop: 9 },
  smsX: { position: 'absolute', top: 8, right: 10 },
  wnWrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 2800, elevation: 28 },
  wn: {
    width: '100%', maxWidth: 480, backgroundColor: '#10223B', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderRadius: 16,
    paddingVertical: 14, paddingHorizontal: 16, boxShadow: '0px 18px 44px -12px rgba(0,0,0,0.65)',
  },
  wnT: { fontSize: 13, lineHeight: 19.5, fontWeight: '500', color: '#eaf1fb' },
});
