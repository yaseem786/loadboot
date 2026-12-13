// The "nothing here is real" strip for demo / training accounts — a native copy of
// app/shared/training-banner.js (bl_train_0548) and of the call that shows it in the carrier
// portal (app/carrier/app.js :2820–2826). On the web it is the first child of .cp-main, sticky
// above the header; here it is the first thing in the shell, above <TopBar />.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { w } from '@/theme/cp';

export type DemoState = { is_demo?: boolean; training?: boolean; label?: string | null };

// the web's window.__LB_TRAINING (set when the signed-in carrier is a training account)
let training = false;
export const isTraining = () => training;

/** sessionDemoState() — cc_session_demo_state({ p_org: null }), asked once per signed-in user; null until known / on error */
export function useDemoState(): DemoState | null {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [got, setGot] = useState<{ uid?: string; st: DemoState | null }>({ st: null });
  useEffect(() => {
    let alive = true;
    training = false;
    if (!uid) return;
    rpc<DemoState>('cc_session_demo_state', { p_org: null })
      .then((v) => {
        if (!alive) return;
        training = !!(v && v.is_demo && v.training);
        setGot({ uid, st: v || null });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [uid]);
  return got.uid === uid ? got.st : null;
}

/** the title / sub the carrier portal passes to setTrainingBanner (app.js :2823) */
export function bannerText(st: DemoState) {
  return st.training
    ? { title: 'TRAINING ACCOUNT — nothing here is real', sub: 'Practice carrier' + (st.label ? ' · ' + st.label : '') + ' — emails, SMS, calls and payments are switched off' }
    : { title: 'DEMO ACCOUNT — nothing here is real', sub: 'Demonstration data only' };
}

/**
 * .lb-train-banner. `state` is useDemoState()'s value; renders nothing unless state.is_demo.
 * It takes the status-bar inset itself, so the bar below it must not add it a second time.
 */
export function TrainingBanner({ state, text }: { state: DemoState | null; /** optional own words (the dispatcher workspace names the practice carrier) */ text?: { title: string; sub: string } }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (!state || !state.is_demo) return null;
  const { title, sub } = text || bannerText(state);
  const phone = width <= 560; // @media (max-width:560px): smaller type, tighter padding, no sub line
  const fs = phone ? 11.2 : 11.84;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.bar, { paddingTop: 5 + insets.top, paddingHorizontal: phone ? 12 : 16, minHeight: 30 + insets.top }]}>
      <View style={s.ring}>
        <View style={s.dot} />
      </View>
      <Text style={{ fontFamily: w[800], fontSize: fs, lineHeight: fs * 1.3, letterSpacing: fs * 0.08, textTransform: 'uppercase', textAlign: 'center', color: '#FC5305', flexShrink: 1 }}>
        {title || 'TRAINING ACCOUNT — nothing here is real'}
      </Text>
      {!phone && sub ? (
        <Text style={{ fontFamily: w[700], fontSize: fs, lineHeight: fs * 1.3, letterSpacing: fs * 0.01, textAlign: 'center', color: '#DBE6F5', flexShrink: 1 }}>{sub}</Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 10, paddingBottom: 5, backgroundColor: '#10223B', borderBottomWidth: 2, borderBottomColor: '#FC5305' },
  // the dot's box-shadow ring (0 0 0 3px) takes no layout space on the web
  ring: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FC5305', boxShadow: '0px 0px 0px 3px rgba(252,83,5,0.25)' },
});
