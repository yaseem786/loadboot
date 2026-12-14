// "Insurance approved → post the trucks on your certificate" — a native copy of
// app/carrier/coi-trucks-banner.js (bl_comp_0504 / bl_comp_0545). The server decides whether it
// shows (carrier_coi_trucks_banner); ✕ hides it here at once and tells the server.
// The web card carries the class `lbc-dark`: it stays a dark tinted banner in BOTH themes, so
// every colour below is the web's own literal, not a theme colour.
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import Svg, { Path } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { rpc, useCarrier } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { w } from '@/theme/cp';

import { IdCardSheet } from './id-card-sheet';

const INK = '#FFFFFF';
const INK2 = '#b8c7dc';
const OK = '#5ee3a1';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * openAvail — the web passes openAvailFromBar (the quick "post availability" screen). When it is
 * not given, the button goes to Fleet, exactly like the web's fallback.
 */
export function CoiBanner({ openAvail }: { openAvail?: () => void }) {
  const { go } = useCarrier();
  const [b, setB] = useState<any>(() => peekRpc('carrier_coi_trucks_banner') ?? null);
  const [gone, setGone] = useState(false);
  const [cards, setCards] = useState(false);   // bl_comp_0666: the ID-card sheet

  useEffect(() => {
    let alive = true;
    rpcCached('carrier_coi_trucks_banner').then((r) => alive && setB(r), () => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!b || !b.show || gone) return null;

  const units = b.fmcsa_units == null ? null : Number(b.fmcsa_units); // null = unknown, never guessed
  const covered = Number(b.covered || 0);
  const anyAuto = b.mode === 'any_auto';
  const scheduled = b.mode === 'scheduled';
  const gap = scheduled && units != null && units > covered ? units - covered : 0;
  const warn = gap > 0;

  // approved COI, no VINs on file — trucks can be added, NOT posted yet. Never say "post now".
  const pending = !!b.vins_pending;
  const title = pending
    ? '✅ Insurance approved — send us your vehicle list'
    : anyAuto
      ? '✅ Insurance approved — you can post truck availability now'
      : scheduled && units != null && covered >= units && covered > 0
        ? '✅ Insurance approved — all ' + covered + ' of your trucks are covered'
        : '✅ Insurance approved — you can post truck availability now';
  const sub = pending
    ? 'Your certificate does not list the vehicles it covers. Upload your insurance ID card for each truck or the vehicle schedule from your policy (or ask your agent to email it to hello@loadboot.com). You can add trucks now; they can be posted as soon as we match the VIN.'
    : anyAuto
      ? 'Your auto liability covers any auto, so every truck in your fleet can be posted. Just add each truck with its VIN under Fleet.'
      : 'Only trucks whose VIN is on your insurance certificate can be posted and dispatched.' + (scheduled && covered ? ' Your policy lists specific vehicles, so these are the trucks we can run for you:' : '');

  const tiles: [big: string | number, small: string, color?: string][] = [];
  if (units != null) tiles.push([units, 'power units on FMCSA']);
  if (anyAuto) tiles.push(['All', 'covered (any auto)', OK]);
  else if (covered) tiles.push([covered, 'covered on your certificate', OK]);
  if (warn) tiles.push([gap, 'not on the certificate yet', '#ffb35c']);

  const vins: any[] = !anyAuto && Array.isArray(b.vins) ? b.vins : [];

  // ---- look: native-only polish asked for by the owner on 3 Dec 2026; wording and rules are the web's ----
  const accent = warn ? '#FDBA74' : OK;
  const btn = (label: string, primary: boolean, on: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        alignSelf: 'stretch', minHeight: 48, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
        borderWidth: primary ? 0 : 1, borderColor: 'rgba(255,255,255,0.24)', backgroundColor: primary ? undefined : 'rgba(255,255,255,0.07)',
        boxShadow: primary ? '0px 12px 24px -12px rgba(252,83,5,0.85)' : undefined, transform: [{ scale: pressed ? 0.98 : 1 }],
      })}>
      {primary ? <Grad colors={['#FF7A2F', '#FC5305']} angle={135} /> : null}
      <Text style={{ fontFamily: w[800], fontSize: 14.5, color: '#FFFFFF', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  const tick = (size: number, color: string, sw = 2.6) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M20 6L9 17l-5-5" />
    </Svg>
  );

  return (
    <>
    <View accessibilityRole="summary" style={{ borderRadius: 20, padding: 18, overflow: 'hidden', borderWidth: 1, borderColor: warn ? 'rgba(253,186,116,0.35)' : 'rgba(52,211,153,0.4)', boxShadow: '0px 18px 40px -22px rgba(2,6,23,0.75)' }}>
      <Grad colors={warn ? ['#0E2A44', '#16233B', '#2B2117'] : ['#0B3326', '#0F2F45', '#10233F']} angle={140} />

      {/* header: shield badge · label · title · close */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
        <View style={{ width: 46, height: 46, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 22px -10px rgba(16,185,129,0.9)' }}>
          <Grad colors={['#10B981', '#34D399']} angle={135} />
          <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M12 3l7.5 2.8v5.4c0 4.6-3.1 8.3-7.5 9.8-4.4-1.5-7.5-5.2-7.5-9.8V5.8L12 3z" />
            <Path d="M8.6 12.2l2.4 2.4 4.6-4.9" />
          </Svg>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: OK }}>INSURANCE APPROVED</Text>
          <Text style={{ fontFamily: w[700], fontSize: 17, lineHeight: 23, color: INK, marginTop: 2 }}>{title.replace(/^✅ Insurance approved — /, '').replace(/^./, (c) => c.toUpperCase())}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          hitSlop={10}
          onPress={() => {
            setGone(true);
            rpc('carrier_coi_trucks_banner_dismiss', { p_key: b.key }).catch(() => {});
          }}
          style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)' })}>
          <Text style={{ fontFamily: w[700], fontSize: 17, lineHeight: 19, color: INK2 }}>×</Text>
        </Pressable>
      </View>
      <Text style={{ fontFamily: w[400], fontSize: 13.5, lineHeight: 20.5, color: '#C9D8EA', marginBottom: 14 }}>{sub}</Text>

      {tiles.length ? (
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
          {tiles.map(([big, small, color]) => (
            <View key={small} style={{ flex: 1, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6 }}>
              <Text style={{ fontFamily: w[800], fontSize: 24, lineHeight: 28, color: color || '#FFFFFF' }}>{String(big == null ? '' : big)}</Text>
              <Text style={{ fontFamily: w[400], fontSize: 11, lineHeight: 15, color: INK2, textAlign: 'center', marginTop: 2 }}>{small}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {vins.length ? (
        <View style={{ gap: 8, marginBottom: 14 }}>
          {vins.map((v, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(2,6,23,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(52,211,153,0.16)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.45)' }}>{tick(15, OK)}</View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={{ fontFamily: w[700], fontSize: 13, lineHeight: 18, color: INK }}>{String(v.descr || 'Truck')}</Text>
                <Text selectable style={{ fontFamily: MONO, fontSize: 12, letterSpacing: 0.4, color: '#9FB6D3', marginTop: 2 }}>{String(v.vin == null ? '' : v.vin)}</Text>
              </View>
              <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 9, backgroundColor: 'rgba(52,211,153,0.14)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 0.3, color: OK }}>covered</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {warn ? (
        <View style={{ flexDirection: 'row', gap: 10, backgroundColor: 'rgba(252,83,5,0.12)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.35)', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 12, marginBottom: 14 }}>
          <Text style={{ fontFamily: w[800], fontSize: 14, lineHeight: 19.5, color: accent }}>ⓘ</Text>
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: '#FFE1D2' }}>
            {'Want us to manage more of your ' + units + ' trucks? Ask your insurance agent to add them to the policy schedule, then upload the updated certificate (certificate holder: LoadBoot LLC). New VINs unlock as soon as we approve it.'}
          </Text>
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        {pending
          ? [btn('Upload ID cards or vehicle schedule →', true, () => setCards(true)), btn('Add a truck', false, () => go('fleet'))]
          : [
              btn('Post truck availability →', true, () => (openAvail ? openAvail() : go('fleet'))),
              warn || !anyAuto ? btn('Upload updated certificate', false, () => go('documents')) : null,
            ]}
      </View>
    </View>
    {cards ? <IdCardSheet onClose={() => setCards(false)} /> : null}
    </>
  );
}
