// The ONE Insurance card on the dashboard (bl_comp_0667) — a native copy of app/carrier/coi-trucks-banner.js.
// The server decides everything (carrier_coi_trucks_banner):
//   A / B — something still owed (agent copy and/or truck VINs): always shown, no ✕.
//   C     — nothing owed: a short "Insurance verified" strip with ✕; hides 2 days after this user first saw it.
// The card carries the web's `lbc-dark` look: dark in BOTH themes, so every colour below is the web's literal.
import * as Clipboard from 'expo-clipboard';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Grad } from '@/components/cp';
import { rpc, useCarrier } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { w } from '@/theme/cp';

import { IdCardSheet } from './id-card-sheet';

const INK = '#FFFFFF';
const INK2 = '#8ea2c3';
const LINK = '#7cc0ff';

const shortDate = (d: string) => {
  try {
    return new Date(String(d) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return String(d ?? '');
  }
};
const plural = (n: number, one: string, many?: string) => n + ' ' + (n === 1 ? one : many || one + 's');

/** openAvail — the quick "post availability" screen; without it "Post →" goes to Fleet, like the web. */
export function CoiBanner({ openAvail }: { openAvail?: () => void }) {
  const { go } = useCarrier();
  const [b, setB] = useState<any>(() => peekRpc('carrier_coi_trucks_banner') ?? null);
  const [gone, setGone] = useState(false);
  const [cards, setCards] = useState(false); // the ID-card sheet (bl_comp_0666)
  const [copied, setCopied] = useState<null | boolean>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    rpcCached('carrier_coi_trucks_banner').then((r) => alive && setB(r), () => {});
    return () => {
      alive = false;
      if (t.current) clearTimeout(t.current);
    };
  }, []);
  const refresh = () => rpc('carrier_coi_trucks_banner').then(setB, () => {});

  if (!b || !b.show || gone) return null;
  const owed = Number(b.owed || 0);
  const anyAuto = b.mode === 'any_auto';
  const covered = Number(b.covered || 0);

  // ---- C: nothing owed ---------------------------------------------------------------------------------------------
  if (owed === 0) {
    const units = b.fmcsa_units == null ? null : Number(b.fmcsa_units); // null = unknown, never guessed
    const gap = b.mode === 'scheduled' && units != null && units > covered ? units - covered : 0;
    const what = anyAuto ? 'every truck covered' : covered ? plural(covered, 'truck') + ' covered' : '';
    return (
      <View accessibilityRole="summary" style={{ borderRadius: 14, paddingVertical: 11, paddingHorizontal: 13, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(52,211,153,0.3)' }}>
        <Grad colors={['#0d3a2a', '#0f2a40']} angle={135} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ flex: 1, fontFamily: w[700], fontSize: 13.5, color: '#c9f5e3' }}>{'✓ Insurance verified' + (what ? ' · ' + what : '')}</Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => (openAvail ? openAvail() : go('fleet'))}>
            <Text style={{ fontFamily: w[800], fontSize: 13, color: LINK }}>Post →</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            hitSlop={10}
            onPress={() => {
              setGone(true);
              rpc('carrier_coi_trucks_banner_dismiss', { p_key: b.key }).catch(() => {});
            }}>
            <Text style={{ fontFamily: w[700], fontSize: 18, lineHeight: 20, color: INK2 }}>✕</Text>
          </Pressable>
        </View>
        {gap > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4, marginTop: 7 }}>
            <Text style={{ fontFamily: w[400], fontSize: 12.5, lineHeight: 18, color: '#ffe1d2' }}>
              {'FMCSA lists ' + units + ' power units; ' + plural(gap, 'truck is', 'trucks are') + ' not on your policy yet.'}
            </Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => go('documents')}>
              <Text style={{ fontFamily: w[800], fontSize: 13, color: LINK }}>Upload updated certificate</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  // ---- A / B: still owed -------------------------------------------------------------------------------------------
  const ac = b.agent_copy && b.agent_copy.pending ? b.agent_copy : null;
  const received = !!(b.agent_copy && !b.agent_copy.pending);
  const pend = !!b.vins_pending;
  const inReview = Number(b.id_cards_in_review || 0);
  const days = ac ? Number(ac.days_left || 0) : 0;
  const total = ac ? Math.max(Number(ac.total_days || 14), 1) : 1;
  const pct = Math.min(100, Math.max(4, Math.round(((total - days) / total) * 100)));
  const openCards = () => setCards(true);

  let n = 0;
  const row = (state: 'owed' | 'done' | 'wait', title: string, text: string, link?: [string, () => void]) => (
    <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: state === 'done' ? 'rgba(52,211,153,0.18)' : 'rgba(59,157,255,0.18)' }}>
        <Text style={{ fontFamily: w[800], fontSize: 11.5, color: state === 'done' ? '#6ee7b7' : LINK }}>{state === 'done' ? '✓' : state === 'wait' ? '…' : String(++n)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 13.5, color: INK }}>{title}</Text>
        {text ? <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: INK2 }}>{text}</Text> : null}
      </View>
      {link ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={link[1]}>
          <Text style={{ fontFamily: w[800], fontSize: 12.5, color: LINK }}>{link[0]}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const todo: ReactNode[] = [];
  if (ac) todo.push(row('owed', 'Your insurance agent emails us a copy', pend ? 'Ask your agent to email the same insurance certificate + your vehicle schedule to hello@loadboot.com' : 'Ask your agent to email the same insurance certificate to hello@loadboot.com'));
  else if (received) todo.push(row('done', 'Insurance copy received from your agent', ''));
  if (pend) {
    if (inReview > 0) todo.push(row('wait', plural(inReview, 'ID card') + ' sent — we are checking them', 'Usually within one business day', ['Add more →', openCards]));
    else todo.push(row('owed', 'Truck VINs', ac ? 'Comes with the schedule — or upload ID cards now' : 'Upload an insurance ID card for each truck, or the vehicle schedule', ['Upload →', openCards]));
  } else {
    todo.push(row('done', anyAuto ? 'Every truck covered (any auto)' : plural(covered, 'truck') + ' covered', 'You can post them now'));
  }

  const btn = (label: string, primary: boolean, on: () => void) => (
    <Pressable
      key={primary ? 'p' : 's'}
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        alignSelf: 'stretch', minHeight: 46, marginTop: primary ? 12 : 8, borderRadius: 13, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
        borderWidth: primary ? 0 : 1, borderColor: 'rgba(255,255,255,0.18)', backgroundColor: primary ? undefined : 'rgba(255,255,255,0.05)',
        boxShadow: primary ? '0px 12px 24px -12px rgba(252,83,5,0.85)' : undefined, transform: [{ scale: pressed ? 0.98 : 1 }],
      })}>
      {primary ? <Grad colors={['#FC5305', '#e04a04']} angle={135} /> : null}
      <Text style={{ fontFamily: w[800], fontSize: 14, color: primary ? '#FFFFFF' : '#dbe7f5', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  const buttons: ReactNode[] = [];
  if (ac && b.agent_msg) {
    const label = copied == null ? 'Copy message for my agent' : copied ? '✓ Copied — paste it into an email to your agent' : 'Could not copy — the message is in your email from us';
    buttons.push(
      btn(label, true, () => {
        Clipboard.setStringAsync(String(b.agent_msg)).then(
          () => setCopied(true),
          () => setCopied(false),
        );
        if (t.current) clearTimeout(t.current);
        t.current = setTimeout(() => setCopied(null), 3500);
      }),
    );
  }
  if (pend && inReview === 0) buttons.push(btn('Upload insurance ID cards', !buttons.length, openCards));

  return (
    <>
      <View accessibilityRole="summary" style={{ borderRadius: 18, padding: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', boxShadow: '0px 18px 40px -22px rgba(2,6,23,0.75)' }}>
        <Grad colors={['#132a49', '#0c182d']} angle={135} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 42, height: 42, borderRadius: 13, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />
            <Text style={{ fontSize: 20 }}>🛡️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 21, color: INK }}>Insurance approved</Text>
            <Text style={{ fontFamily: w[400], fontSize: 12.5, color: INK2 }}>{plural(owed, 'thing') + ' to finish' + (ac ? ' · by ' + shortDate(ac.due) : '')}</Text>
          </View>
          {ac ? (
            <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(249,168,107,0.16)' }}>
              <Text style={{ fontFamily: w[800], fontSize: 11, color: '#f9a86b' }}>{plural(days, 'day')}</Text>
            </View>
          ) : null}
        </View>

        {ac ? (
          <View style={{ marginTop: 12, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ flex: 1, minWidth: 0, fontFamily: w[700], fontSize: 13, color: '#dbe7f5' }}>Insurance copy from your agent</Text>
              <Text style={{ flexShrink: 0, fontFamily: w[700], fontSize: 13, color: '#f9a86b' }}>{'Due ' + shortDate(ac.due)}</Text>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: 8, overflow: 'hidden' }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: '#3B9DFF', width: `${pct}%` }} />
            </View>
            <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: INK2, marginTop: 7 }}>If it has not arrived by then, insurance goes back to review and bookings pause.</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 12, gap: 8 }}>{todo}</View>
        {buttons}
      </View>
      {cards ? <IdCardSheet onClose={() => setCards(false)} onDone={() => refresh()} /> : null}
    </>
  );
}
