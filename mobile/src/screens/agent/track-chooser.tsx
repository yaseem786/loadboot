// renderTrackChooser (app/carrier/app.js :1753) — shown on Dashboard when the account has no track yet,
// and notCarrier() (:2548) — shown when agent_feed says this sign-in has no agent code.
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CpBtn, CpCard } from '@/components/cp';
import { GlyphTile } from '@/components/glyph';
import { useAgent } from '@/lib/agent';
import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { useCp, w } from '@/theme/cp';

import { Sub } from './kit';

export function TrackChooser() {
  const { p, dark } = useCp();
  const { restart } = useAgent();
  const [busy, setBusy] = useState('');
  const pick = async (k: string, run: () => Promise<unknown>) => {
    setBusy(k);
    try {
      await run();
    } catch {}
    restart();
  };
  const card = (k: string, icon: string, t: string, s: string, b: string, ghost: boolean, run: () => Promise<unknown>) => (
    <CpCard key={k} style={{ padding: 22, gap: 4 }}>
      <GlyphTile name={icon} dark={dark} size={44} />
      <Text style={{ fontFamily: w[800], fontSize: 18.4, lineHeight: 24, color: p.ink, marginTop: 6, marginBottom: 4 }}>{t}</Text>
      <Sub>{s}</Sub>
      <CpBtn title={b} ghost={ghost} disabled={!!busy} busy={busy === k} onPress={() => pick(k, run)} style={{ marginTop: 14 }} />
    </CpCard>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 110, gap: 14 }}>
      <View style={{ marginTop: 4, marginBottom: 0 }}>
        <Text style={{ fontFamily: w[800], fontSize: 21.6, lineHeight: 28, color: p.ink }}>Welcome — pick your track</Text>
        <Sub>One account, two ways to work with LoadBoot. Choose one now; you can add the other any time from your dashboard.</Sub>
      </View>
      {card(
        'dispatcher',
        'truck',
        'Work as a Dispatcher',
        'Book loads for US carriers under LoadBoot. Commission trial first, then a written package. Own load-board access required.',
        'Start my application →',
        false,
        () => rpc('agent_set_intent', { p_intent: 'dispatcher' }),
      )}
      {card(
        'referral',
        'bolt',
        'Earn 1% as a Referral Partner',
        'Share your personal link. Every carrier, broker or shipper you bring in pays you 1% of every delivered load — for as long as they move freight.',
        'Activate my referral link →',
        true,
        () => rpc('agent_referral_opt_in', {}),
      )}
      {card('both', 'handshake', 'Do both', 'Apply as a dispatcher and activate your 1% referral link on the same account — two ways to earn.', 'Start both →', true, () =>
        rpc('agent_set_intent', { p_intent: 'both' }),
      )}
    </ScrollView>
  );
}

export function NotLinked() {
  const { p } = useCp();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const [out, setOut] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: p.bg, padding: 22, paddingTop: 42 + insets.top }}>
      <CpCard style={{ padding: 22, gap: 6 }}>
        <Text accessibilityRole="header" style={{ fontFamily: w[700], fontSize: 24, lineHeight: 28.32, color: p.ink }}>
          No carrier account
        </Text>
        <Sub>This sign-in isn’t linked to a carrier. Contact your dispatcher if you think this is an error.</Sub>
        <CpBtn
          size="lg"
          title={out ? 'Signing out…' : 'Sign out'}
          disabled={out}
          onPress={() => {
            setOut(true);
            signOut();
          }}
          style={{ marginTop: 12 }}
        />
      </CpCard>
    </View>
  );
}
