// The two locks over the Agent Portal (web boot :10141): agentPortal(user) draws, then checkPortalHold()
// (app/agent/portal-hold.js); when that returns false, checkPhoneGate() (app/shared/ui/dispatcherPhoneVerify.js :126-165).
// Both web overlays are navy whatever the theme, so these keep the web's own fixed colours.
import { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glyph } from '@/components/glyph';
import { joinDial, splitDial } from '@/lib/agent-dial';
import { phoneGateLater, phoneStatus, portalHold, setPhoneGateLater, type HoldProfile, type PhoneStatus, type Wa } from '@/lib/agent-gates';
import { w } from '@/theme/cp';

import { DialSelect, PhoneVerifyBox } from './phone-verify';

const NAVY = 'rgba(10,22,40,0.97)';
const CARD = { maxWidth: 520, width: '100%' as const, backgroundColor: '#10223B', borderWidth: 1.5, borderRadius: 18, boxShadow: '0px 20px 60px rgba(0,0,0,0.45)' };

function Lock({ children }: { children: React.ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={() => {}}>
      <ScrollView
        style={{ flex: 1, backgroundColor: NAVY }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16, paddingTop: 16 + ins.top, paddingBottom: 16 + ins.bottom }}
      >
        {children}
      </ScrollView>
    </Modal>
  );
}

/** checkPortalHold() :26-46 — the lock card. `resigned` swaps the words and the button (bl_disp_0605). */
function HoldCard({ p, wa, onReload }: { p: HoldProfile; wa: Wa; onReload: () => void }) {
  const resigned = p.status === 'resigned';
  const msg = 'Hi LoadBoot, this is ' + (p.full_name || 'a dispatcher') + '. My dispatcher portal is on hold and I would like to regain access.';
  const href = resigned
    ? 'mailto:hello@loadboot.com?subject=' + encodeURIComponent('Rejoin LoadBoot as a dispatcher — ' + (p.full_name || ''))
    : wa.url + (wa.url.indexOf('?') >= 0 ? '&' : '?') + 'text=' + encodeURIComponent(msg);
  const body = { fontFamily: w[400], fontSize: 16, lineHeight: 25.6, color: '#cbd5e1' };
  return (
    <View accessibilityRole="alert" style={[CARD, { borderColor: 'rgba(252,83,5,0.55)', paddingVertical: 26, paddingHorizontal: 22 }]}>
      <View
        style={{
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: 'rgba(252,83,5,0.15)',
          borderRadius: 999,
          paddingVertical: 5,
          paddingHorizontal: 11,
          marginBottom: 12,
        }}
      >
        {resigned ? null : <Glyph name="alert" size={14} color="#FC5305" />}
        <Text style={{ fontFamily: w[800], fontSize: 12, letterSpacing: 0.48, textTransform: 'uppercase', color: '#FC5305' }}>
          {resigned ? 'Account closed · Resigned' : 'Portal access on hold'}
        </Text>
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: w[700], fontSize: 22, lineHeight: 28.6, color: '#fff', marginBottom: 10 }}>
        {resigned ? 'Your dispatcher access is closed' : 'Your dispatcher portal is on hold'}
      </Text>
      <Text style={[body, { marginBottom: 14 }]}>
        {resigned
          ? 'You resigned from your LoadBoot dispatcher role, so your carrier, phone line, mailbox and tools are no longer available.'
          : 'LoadBoot has paused your access to this portal while we review an issue with you.'}
      </Text>
      <View
        style={{
          backgroundColor: 'rgba(255,255,255,0.06)',
          borderLeftWidth: 4,
          borderLeftColor: '#FC5305',
          borderRadius: 10,
          paddingVertical: 12,
          paddingHorizontal: 14,
          marginBottom: 16,
        }}
      >
        <Text style={{ fontFamily: w[800], fontSize: 13, color: '#FC5305', marginBottom: 4 }}>Reason</Text>
        <Text style={[body, { color: '#f1f5f9' }]}>{p.portal_hold_reason || 'Contact LoadBoot for details.'}</Text>
      </View>
      <Text style={[body, { marginBottom: 18 }]}>
        {resigned
          ? 'To rejoin LoadBoot as a dispatcher, email hello@loadboot.com and our team will review your request. Please do not contact your former carrier or its brokers.'
          : 'To regain access, message LoadBoot on WhatsApp. Please do not contact your carrier or brokers about this.'}
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL(href).catch(() => {})}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          minHeight: 50,
          backgroundColor: '#FC5305',
          borderRadius: 12,
          paddingHorizontal: 16,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Glyph name={resigned ? 'mail' : 'chat'} size={20} color="#fff" />
        <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 16, color: '#fff', textAlign: 'center' }}>
          {resigned ? 'Email hello@loadboot.com' : 'Message LoadBoot on WhatsApp'}
        </Text>
      </Pressable>
      {resigned ? null : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 10 }}>
            <Glyph name="phone" size={13} color="#94a3b8" />
            <Glyph name="chat" size={13} color="#94a3b8" />
            <Text style={{ fontFamily: w[400], fontSize: 13, color: '#94a3b8', textAlign: 'center', marginLeft: 2 }}>{'Call or WhatsApp · ' + wa.display}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={onReload} hitSlop={8} style={{ alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: 4 }}>
            <Text style={{ fontFamily: w[400], fontSize: 13, color: '#94a3b8', textDecorationLine: 'underline' }}>Access restored? Reload</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

/** checkPhoneGate() :126-165 — a lock (must_verify) or a banner above the tab bar until the deadline. */
function PhoneGateCard({ st, locked, onDone }: { st: PhoneStatus; locked: boolean; onDone: () => void }) {
  const first = splitDial(st.phone_on_file || '');
  const [cc, setCc] = useState(first.code);
  const [typed, setTyped] = useState(first.rest);
  const [check, setCheck] = useState(0);
  const [days] = useState(() => (st.deadline ? Math.max(0, Math.ceil((new Date(st.deadline).getTime() - Date.now()) / 86400000)) : null));
  const field = { minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(148,163,184,0.45)', marginTop: 4, marginBottom: 8 };
  return (
    <View style={[CARD, { borderColor: 'rgba(37,211,102,0.55)', paddingVertical: 20, paddingHorizontal: 18 }]}>
      <Text accessibilityRole="header" style={{ fontFamily: w[700], fontSize: 19, lineHeight: 24.7, color: '#fff', marginBottom: 8 }}>
        {locked ? 'Verify your WhatsApp number to continue' : 'Please verify your WhatsApp number'}
      </Text>
      <Text style={{ fontFamily: w[400], fontSize: 14, lineHeight: 22.4, color: '#cbd5e1', marginBottom: 10 }}>
        {locked
          ? 'LoadBoot now requires every dispatcher to verify the WhatsApp number on their profile. It takes one minute. Your carriers, line and mailbox are not affected.'
          : 'LoadBoot now requires every dispatcher to verify the WhatsApp number on their profile.' +
            (days != null ? ' You have ' + days + (days === 1 ? ' day' : ' days') + ' left before the portal asks for it at sign-in.' : '')}
      </Text>
      <Text style={{ fontFamily: w[400], fontSize: 14, color: '#94a3b8', marginBottom: 4 }}>{'Number on your profile: ' + (st.phone_on_file || 'none')}</Text>
      {st.needs_plus ? (
        <Text style={{ fontFamily: w[400], fontSize: 13, color: '#fbbf24', marginBottom: 6 }}>
          This number has no country code. Choose your country code below, then check the number.
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <DialSelect
          value={cc}
          onChange={(c) => {
            setCc(c);
            setCheck((n) => n + 1);
          }}
          textColor="#fff"
          style={[field, { width: 140, backgroundColor: '#0c1b30' }]}
        />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          onEndEditing={() => setCheck((n) => n + 1)}
          keyboardType="phone-pad"
          autoComplete="tel"
          accessibilityLabel="Your WhatsApp number with country code"
          style={[field, { flex: 1, minWidth: 0, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.06)', color: '#fff', fontFamily: w[400], fontSize: 16 }]}
        />
      </View>
      <PhoneVerifyBox phone={joinDial(cc, typed) || null} check={check} onVerified={onDone} ink="#e2e8f0" mut="rgba(226,232,240,0.75)" />
      <Text style={{ fontFamily: w[400], fontSize: 12.5, lineHeight: 18.75, color: '#94a3b8' }}>
        A different number than the one on your profile? Verify it here, then tell LoadBoot on WhatsApp so your profile is updated.
      </Text>
      {locked ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setPhoneGateLater();
            onDone();
          }}
          hitSlop={8}
          style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 4 }}
        >
          <Text style={{ fontFamily: w[400], fontSize: 13, color: '#94a3b8', textDecorationLine: 'underline' }}>Later</Text>
        </Pressable>
      )}
    </View>
  );
}

type Gate = { k: 'none' } | { k: 'hold'; p: HoldProfile; wa: Wa } | { k: 'phone'; st: PhoneStatus; locked: boolean };

/** Mounted once by the Agent Portal. `bottom` = the height of the tab bar the banner sits above (web: bottom 84px). */
export function AgentGates({ bottom = 84 }: { bottom?: number }) {
  const [g, setG] = useState<Gate>({ k: 'none' });
  const run = useCallback(async () => {
    const held = await portalHold();
    if (held) return setG({ k: 'hold', ...held });
    let st: PhoneStatus | null = null;
    try {
      st = await phoneStatus(null);
    } catch {
      return setG({ k: 'none' });
    }
    if (!st || !st.enforce || st.verified || !st.existing) return setG({ k: 'none' });
    const locked = !!st.must_verify;
    if (!locked && phoneGateLater()) return setG({ k: 'none' });
    setG({ k: 'phone', st, locked });
  }, []);
  useEffect(() => {
    Promise.resolve()
      .then(run)
      .catch(() => {});
  }, [run]);

  if (g.k === 'hold')
    return (
      <Lock>
        <HoldCard p={g.p} wa={g.wa} onReload={() => run().catch(() => {})} />
      </Lock>
    );
  if (g.k === 'phone') {
    const card = <PhoneGateCard st={g.st} locked={g.locked} onDone={() => setG({ k: 'none' })} />;
    if (g.locked) return <Lock>{card}</Lock>;
    return (
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom, alignItems: 'center', zIndex: 50 }}>
        <ScrollView style={{ maxHeight: 560, width: '100%' }} contentContainerStyle={{ alignItems: 'center' }} keyboardShouldPersistTaps="handled">
          {card}
        </ScrollView>
      </View>
    );
  }
  return null;
}
