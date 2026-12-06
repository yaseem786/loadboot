// Today — what a DRIVER login sees instead of the owner Dashboard. A native copy of
// renderToday() in app/carrier/driver-mode.js (:130): same server call, same cards in the same
// order, same words. The web's "install the app" banner (:154) is for a phone browser only —
// this IS the installed app (the web's `pi.twa`), so that banner never shows here.
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CardHead, CpBtn, CpCard, Grad, RowS, RowT } from '@/components/cp';
import { tourRefFor } from '@/components/tour';
import { AutoStartCard } from '@/screens/dash/autostart';
import { useCarrier } from '@/lib/carrier';
import { hydrate, peekRpc, rpcCached } from '@/lib/rcache';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { useCp, w } from '@/theme/cp';

/** the fields of cc_my_driver_context() this page reads (DriverCtx in lib/carrier.tsx does not list them all yet) */
type TodayCtx = {
  carrier?: string;
  perms?: string[];
  fleet_driver?: { name?: string } | null;
  carrier_verified?: boolean;
  carrier_status?: string;
  docs_pending?: number;
  catalog?: { catalog?: { kind?: string; key: string; label: string }[] } | null;
};
type TodayTrip = { id: string; status?: string | null; origin?: string | null; destination?: string | null; scheduled_pickup?: string | null; scheduled_delivery?: string | null; rate?: number | string | null };

// driver-mode.js :127–128
const fmtWhen = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};
const STATUS_LABEL: Record<string, string> = { planned: 'Planned', dispatched: 'Dispatched', at_pickup: 'At pickup', loaded: 'Loaded', in_transit: 'In transit', en_route: 'En route', at_delivery: 'At delivery', delivered: 'Delivered' };
const DONE = ['delivered', 'cancelled', 'completed', 'invoiced', 'paid'];

// ic('pin') in app/carrier/app.js :653 — not in the IC table of components/cp.tsx yet
const PIN = 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8';

let cache: TodayTrip[] | null = null; // the last answer, so coming back to the tab draws at once

// pocketTrips(20); a failed call draws the page with no trips, like the web (:134)
const fetchTrips = () => rpcCached<TodayTrip[]>('cc_pocket_trips', { p_limit: 20 }).then((r) => r || [], () => [] as TodayTrip[]);

export default function Today() {
  const { refreshUnread } = useCarrier();
  const [trips, setTrips] = useState<TodayTrip[] | null>(() => cache ?? peekRpc<TodayTrip[]>('cc_pocket_trips', { p_limit: 20 }) ?? null);
  const [pulling, setPulling] = useState(false);

  const load = useCallback(async () => {
    const t = await fetchTrips();
    cache = t;
    setTrips(t);
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      await hydrate();
      const kept = peekRpc<TodayTrip[]>('cc_pocket_trips', { p_limit: 20 });
      if (kept && alive) setTrips((cur) => cur ?? kept);
      const t = await fetchTrips();
      cache = t;
      if (alive) setTrips(t);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 24 }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor="#0883F7"
          colors={['#0883F7']}
          onRefresh={async () => {
            setPulling(true);
            await load();
            refreshUnread();
            setPulling(false);
          }}
        />
      }>
      {trips ? (
        <FadeIn>
          <Body trips={trips} />
        </FadeIn>
      ) : (
        <View style={{ gap: 14 }}>
          <SkelCard lines={0} />
          <SkelCard lines={2} tall={70} />
          <SkelCard lines={2} tall={50} />
          <SkelCard lines={2} />
        </View>
      )}
    </ScrollView>
  );
}

function Body({ trips }: { trips: TodayTrip[] }) {
  const { p, x } = useCp();
  const { drv, go } = useCarrier();
  const ctx = (drv || {}) as TodayCtx;
  const perms = new Set(ctx.perms || []);
  const carrier = ctx.carrier || 'your carrier';

  const active = trips.filter((t) => !DONE.includes(String(t.status)));
  const cur = active[0] || null;
  const next = active.slice(1, 3);
  // Same meaning as the owner's portal: onboarding decided + org active (server-computed). Falls back to status only if the flag is absent.
  const carrierOk = typeof ctx.carrier_verified === 'boolean' ? ctx.carrier_verified : String(ctx.carrier_status || '').toLowerCase() === 'active';
  const can = ((ctx.catalog && ctx.catalog.catalog) || []).filter((c) => c.kind === 'optional' && perms.has(c.key)).map((c) => c.label);
  const docs = Number(ctx.docs_pending) || 0;

  return (
    <>
      {/* .dm-hero */}
      <View ref={tourRefFor('today')} collapsable={false} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 2, marginBottom: 12 }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 20, lineHeight: 31, color: p.ink }}>{'Hi ' + ((ctx.fleet_driver && ctx.fleet_driver.name) || '').split(' ')[0]}</Text>
          <RowS>{'Driving for ' + carrier}</RowS>
        </View>
        <DaPill tone={carrierOk ? 'ok' : 'warn'} dot label={carrierOk ? 'Verified carrier' : 'Carrier setup pending'} />
      </View>

      <View style={{ gap: 14 }}>
        <AutoStartCard />
        {!carrierOk ? (
          <CpCard style={{ borderLeftWidth: 4, borderLeftColor: '#f59e0b' }}>
            <RowT>Your carrier is finishing setup</RowT>
            <RowS>Loads appear here once LoadBoot approves the account. Nothing for you to upload — the owner handles it.</RowS>
          </CpCard>
        ) : null}

        {cur ? (
          <TripCard t={cur} primary seeRates={perms.has('loads.see_rates')} />
        ) : (
          <CpCard>
            <CardHead title="No load assigned right now" sub="your carrier assigns loads to your truck" />
            <RowS>{perms.has('loads.view_board') ? 'You can browse the load board and request loads for your truck.' : 'When dispatch assigns you a load it shows here with an alert.'}</RowS>
            {perms.has('loads.view_board') ? <CpBtn size="sm" title="Open load board" onPress={() => go('loads')} style={{ marginTop: 8 }} /> : null}
          </CpCard>
        )}

        {next.map((t) => (
          <TripCard key={t.id} t={t} seeRates={perms.has('loads.see_rates')} />
        ))}

        <LocCard />

        {docs ? (
          <CpCard style={{ borderLeftWidth: 4, borderLeftColor: '#0883F7' }}>
            <RowT>{docs + ' document' + (docs > 1 ? 's' : '') + ' waiting for your carrier’s review'}</RowT>
            <RowS>You will get an alert when it is approved.</RowS>
          </CpCard>
        ) : null}

        <CpCard>
          <CardHead title="What you can do here" sub={11 + can.length + ' permissions from ' + carrier} />
          <RowS>Always: your loads, GPS check-in, live location on active loads, POD upload, detention / lumper / breakdown reports, SOS, alerts, support chat.</RowS>
          {can.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {can.map((l) => (
                <DaPill key={l} tone="blue" label={l} />
              ))}
            </View>
          ) : (
            <RowS style={{ marginTop: 6, color: x('ink3', '#94a3b8') }}>Need the load board, fleet or earnings? Ask the owner — changes reach this phone in seconds.</RowS>
          )}
        </CpCard>
      </View>
    </>
  );
}

/** tripCard(t, primary) :140 — the whole card opens My loads */
function TripCard({ t, primary, seeRates }: { t: TodayTrip; primary?: boolean; seeRates: boolean }) {
  const { p, x } = useCp();
  const { go } = useCarrier();
  // web: location.hash = '#trips/<id>' → My loads, scrolled to this load. The native My loads has no "scroll to" yet.
  const open = () => go('trips');
  const line = [
    t.scheduled_pickup ? 'Pickup ' + fmtWhen(t.scheduled_pickup) : null,
    t.scheduled_delivery ? 'Deliver ' + fmtWhen(t.scheduled_delivery) : null,
    t.rate != null ? '$' + Number(t.rate).toLocaleString() : seeRates ? null : 'Rate hidden by carrier',
  ]
    .filter(Boolean)
    .join(' · ');
  const lane = { fontFamily: w[700], fontSize: 16.32, lineHeight: 25.3, color: p.ink } as const;
  return (
    <CpCard onPress={open} style={{ borderLeftWidth: 4, borderLeftColor: primary ? '#0883F7' : 'rgba(148,163,184,0.3)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 10.88, lineHeight: 16.86, letterSpacing: 0.65, textTransform: 'uppercase', color: x('link', '#7cc0ff'), marginTop: 2 }}>
        {primary ? STATUS_LABEL[t.status || ''] || t.status || 'Load' : 'Next · ' + fmtWhen(t.scheduled_pickup)}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8, marginVertical: 4 }}>
        <Text style={[lane, { flexShrink: 1 }]}>{t.origin || '—'}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 16.32, lineHeight: 25.3, color: x('ink3', '#5f708a') }}>→</Text>
        <Text style={[lane, { flexShrink: 1 }]}>{t.destination || '—'}</Text>
      </View>
      <RowS>{line}</RowS>
      {primary ? (
        // .cp-trip-actions: two columns at phone width, the one button sits in the first and its words wrap
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <Pressable
            accessibilityRole="button"
            onPress={open}
            style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: pressed ? 0.9 : 1, boxShadow: '0px 8px 18px -10px rgba(8,131,247,0.55)' })}>
            <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />
            <Text style={{ fontFamily: w[700], fontSize: 14.4, color: '#FFFFFF', textAlign: 'center' }}>Open load — check in, POD, report issue</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
        </View>
      ) : null}
    </CpCard>
  );
}

/** locCard :146 — navigator.permissions / geolocation → expo-location foreground permission */
function LocCard() {
  const { p, x } = useCp();
  const [state, setState] = useState<'granted' | 'denied' | 'prompt' | null>(null);

  useEffect(() => {
    let alive = true;
    Location.getForegroundPermissionsAsync().then(
      (pm) => alive && setState(pm.granted ? 'granted' : pm.status === Location.PermissionStatus.DENIED ? 'denied' : 'prompt'),
      () => alive && setState('prompt'),
    );
    return () => {
      alive = false;
    };
  }, []);

  const allow = () => {
    Location.requestForegroundPermissionsAsync().then(
      (pm) => setState(pm.granted ? 'granted' : 'denied'),
      () => {},
    );
  };

  return (
    <CpCard>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={p.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <Path d={PIN} />
        </Svg>
        <RowT> Location sharing</RowT>
      </View>
      <RowS style={state ? { color: state === 'granted' ? x('ok', '#4ade80') : state === 'denied' ? x('danger', '#f87171') : x('gold', '#fbbf24') } : null}>
        {state === null ? 'Checking…' : state === 'granted' ? '✓ Allowed on this phone' : state === 'denied' ? 'Blocked — turn it on in phone Settings → Apps → LoadBoot → Location' : 'Not allowed yet'}
      </RowS>
      <RowS style={{ marginTop: 4 }}>Shared only while a load is active. Dispatch sees the truck; your carrier gets detention proof.</RowS>
      {state === 'granted' ? null : <CpBtn size="sm" title="Allow location" onPress={allow} style={{ marginTop: 8 }} />}
    </CpCard>
  );
}

/** .da-pill ok / warn / blue (carrier.css :875) */
function DaPill({ tone, label, dot }: { tone: 'ok' | 'warn' | 'blue'; label: string; dot?: boolean }) {
  const { x } = useCp();
  const [bg, fg] = tone === 'ok' ? ['rgba(34,197,94,0.14)', x('ok', '#86efac')] : tone === 'warn' ? ['rgba(245,158,11,0.14)', x('gold', '#fcd34d')] : ['rgba(8,131,247,0.15)', x('link', '#7cc0ff')];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, backgroundColor: bg }}>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: fg }} /> : null}
      <Text style={{ fontFamily: w[800], fontSize: 11.2, lineHeight: 17.36, letterSpacing: 0.224, color: fg }}>{label}</Text>
    </View>
  );
}
