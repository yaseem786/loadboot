// "Insurance approved → post the trucks on your certificate" — a native copy of
// app/carrier/coi-trucks-banner.js (bl_comp_0504 / bl_comp_0545). The server decides whether it
// shows (carrier_coi_trucks_banner); ✕ hides it here at once and tells the server.
// The web card carries the class `lbc-dark`: it stays a dark tinted banner in BOTH themes, so
// every colour below is the web's own literal, not a theme colour.
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { Grad } from '@/components/cp';
import { rpc, useCarrier } from '@/lib/carrier';
import { useCp, w } from '@/theme/cp';

const INK = '#FFFFFF';
const INK2 = '#b8c7dc';
const OK = '#5ee3a1';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * openAvail — the web passes openAvailFromBar (the quick "post availability" screen). When it is
 * not given, the button goes to Fleet, exactly like the web's fallback.
 */
export function CoiBanner({ openAvail }: { openAvail?: () => void }) {
  const { p } = useCp();
  const { go } = useCarrier();
  const [b, setB] = useState<any>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let alive = true;
    rpc('carrier_coi_trucks_banner').then((r) => alive && setB(r), () => {});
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
    ? 'Your certificate does not list the vehicles it covers. Upload your insurance ID card for each truck or the vehicle schedule from your policy under Documents (or ask your agent to email it to hello@loadboot.com). You can add trucks now; they can be posted as soon as we match the VIN.'
    : anyAuto
      ? 'Your auto liability covers any auto, so every truck in your fleet can be posted. Just add each truck with its VIN under Fleet.'
      : 'Only trucks whose VIN is on your insurance certificate can be posted and dispatched.' + (scheduled && covered ? ' Your policy lists specific vehicles, so these are the trucks we can run for you:' : '');

  const tiles: [big: string | number, small: string, color?: string][] = [];
  if (units != null) tiles.push([units, 'power units on FMCSA']);
  if (anyAuto) tiles.push(['All', 'covered (any auto)', OK]);
  else if (covered) tiles.push([covered, 'covered on your certificate', OK]);
  if (warn) tiles.push([gap, 'not on the certificate yet', '#ffb35c']);

  const vins: any[] = !anyAuto && Array.isArray(b.vins) ? b.vins : [];

  const btn = (label: string, primary: boolean, on: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({ borderRadius: 12, paddingVertical: 11, paddingHorizontal: 16, borderWidth: primary ? 0 : 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: primary ? '#FC5305' : 'rgba(255,255,255,0.08)', opacity: pressed ? 0.9 : 1 })}>
      <Text style={{ fontFamily: w[800], fontSize: 14, color: '#FFFFFF' }}>{label}</Text>
    </Pressable>
  );

  return (
    <View accessibilityRole="summary" style={{ borderRadius: 16, padding: 18, overflow: 'hidden', borderWidth: 1, borderColor: warn ? '#7a5a26' : '#1f6e4f', boxShadow: p.cardShadow }}>
      <Grad colors={warn ? ['#123b5c', '#3a2a14'] : ['#0d3a2a', '#123b5c']} angle={135} />
      <Text style={{ fontFamily: w[700], fontSize: 18, lineHeight: 24, color: INK, paddingRight: 26, marginBottom: 6 }}>{title}</Text>
      <Text style={{ fontFamily: w[400], fontSize: 14, lineHeight: 21, color: '#dbe7f5', marginBottom: 14 }}>{sub}</Text>

      {tiles.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          {tiles.map(([big, small, color]) => (
            <View key={small} style={{ flex: 1, minWidth: 110, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
              <Text style={{ fontFamily: w[700], fontSize: 22, lineHeight: 26.4, color: color || '#FFFFFF' }}>{String(big == null ? '' : big)}</Text>
              <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 18, color: INK2 }}>{small}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {vins.length ? (
        <View style={{ gap: 6, marginBottom: 14 }}>
          {vins.map((v, i) => (
            <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 }}>
              <Text style={{ fontFamily: w[400], fontSize: 13, color: '#cfe0f5' }}>{String(v.descr || 'Truck')}</Text>
              <Text selectable style={{ flexShrink: 1, fontFamily: MONO, fontSize: 13, color: INK }}>
                {String(v.vin == null ? '' : v.vin)}
              </Text>
              <Text style={{ fontFamily: w[800], fontSize: 13, color: OK }}>✓ covered</Text>
            </View>
          ))}
        </View>
      ) : null}

      {warn ? (
        <View style={{ backgroundColor: 'rgba(252,83,5,0.14)', borderWidth: 1, borderColor: 'rgba(252,83,5,0.4)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 14 }}>
          <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19.5, color: '#ffe1d2' }}>
            {'Want us to manage more of your ' + units + ' trucks? Ask your insurance agent to add them to the policy schedule, then upload the updated certificate (certificate holder: LoadBoot LLC). New VINs unlock as soon as we approve it.'}
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {pending
          ? [btn('Upload ID cards or vehicle schedule →', true, () => go('documents')), btn('Add a truck', false, () => go('fleet'))]
          : [
              btn('Post truck availability →', true, () => (openAvail ? openAvail() : go('fleet'))),
              warn || !anyAuto ? btn('Upload updated certificate', false, () => go('documents')) : null,
            ]}
      </View>

      <Text
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        hitSlop={10}
        onPress={() => {
          setGone(true);
          rpc('carrier_coi_trucks_banner_dismiss', { p_key: b.key }).catch(() => {});
        }}
        style={{ position: 'absolute', top: 10, right: 12, fontSize: 20, lineHeight: 20, color: INK2 }}>
        ✕
      </Text>
    </View>
  );
}
