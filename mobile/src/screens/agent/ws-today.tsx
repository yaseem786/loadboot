// The workspace's Today tab (vToday, app/agent/dispatcher-workspace.js :785-808, kpis() :775): the greeting, the six
// numbers, the work queue built from the feed, and the rules of the road (the server's standing rules first).
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { CpBtn, Grad } from '@/components/cp';
import { A, B, ET, money, MOVING, partsIn, queue, trucksAll, type Feed } from '@/lib/agent-ws';
import { TourTarget } from '@/lib/tour-targets';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import { Ic, Note, OPill, T, WCard } from './ws-kit';

/** kpis() — the six tiles, three to a row (two below 350 px) */
export function Kpis({ feed }: { feed: Feed }) {
  const k = feed.kpi || {};
  const c = feed.commission || {};
  return (
    <TourTarget id="dw-kpis">
      <Tiles
        tiles={[
          ['Loads moving', k.active],
          ['Awaiting RC', k.awaiting_rc],
          ['Awaiting approval', k.awaiting_approval],
          ['Gross · 7 days', money(k.gross_7d)],
          ['Avg $/mile', k.avg_rpm != null ? '$' + Number(k.avg_rpm).toFixed(2) : '—'],
          ['Commission pending', money(Number(c.pending || 0) + Number(c.approved || 0))],
        ]}
      />
    </TourTarget>
  );
}
/** .dw-kpis — value over a small upper-case label; 3 across (2 on a narrow phone, or when `two`) */
/** .dw-kpis — tiles of [label, value, good?, hint?]; good true/false tints the border (web: green / orange), hint = the web's tooltip, shown under the label */
export function Tiles({ tiles, two }: { tiles: [string, unknown, (boolean | null)?, string?][]; two?: boolean }) {
  const { x } = useWx();
  const { width } = useWindowDimensions();
  const cols = two || width <= 350 ? 2 : 3;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {tiles.map(([l, v, good, hint]) => (
        <View
          key={l}
          style={{
            width: cols === 3 ? '31.5%' : '48.5%',
            flexGrow: 1,
            paddingTop: 10,
            paddingHorizontal: 10,
            paddingBottom: 9,
            borderRadius: 13,
            borderWidth: 1,
            borderColor: good === true ? 'rgba(74,222,128,.5)' : good === false ? 'rgba(252,83,5,.5)' : x.line,
            backgroundColor: x.panel,
          }}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontFamily: w[800], fontSize: 17, lineHeight: 20.4, color: x.ink }}>
            {v == null ? '—' : String(v)}
          </Text>
          <Text style={{ fontFamily: w[800], fontSize: 9.3, lineHeight: 12, letterSpacing: 0.46, textTransform: 'uppercase', color: x.ink3, marginTop: 3 }}>{l}</Text>
          {hint ? <Text style={{ fontFamily: w[500], fontSize: 11, lineHeight: 14.5, color: x.ink3, marginTop: 4 }}>{hint}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const ROAD = [
  '1. Every rate confirmation goes to LoadBoot first (attach it here). The driver does not move until the booking shows Approved.',
  '2. Below the carrier’s minimum rate? Log it anyway — it is flagged and LoadBoot decides. Never promise the broker before that.',
  '3. Check call every 4 hours while loaded: location + ETA. Log it under the booking.',
  '4. Book under the carrier’s MC only. Never touch freight money. Never re-broker. Never send bank details — the Packet has what brokers need.',
  '5. All carrier and driver communication stays in the WhatsApp group and the Messages thread. Driver calls are for emergencies only — post a summary in the group after.',
  '6. Something went wrong (detention, breakdown, refused freight)? Log an Exception — LoadBoot is alerted instantly.',
];

export function WsToday({ feed, load, go }: { feed: Feed; load: () => Promise<void>; go: (tab: string, id?: string) => boolean }) {
  const { p, x } = useWx();
  const q = queue(feed);
  const pr = feed.profile || {};
  const hourET = partsIn(new Date(), ET).hour;
  const nA = A(feed).length;
  const nT = trucksAll(feed).length;
  const nM = B(feed).filter((b) => MOVING.includes(b.status)).length;
  const r = feed.rules || {};
  return (
    <>
      <WCard
        tour="dw-hello"
        title={'Good ' + (hourET < 12 ? 'morning' : hourET < 18 ? 'afternoon' : 'evening') + ' (ET), ' + String(pr.full_name || 'dispatcher').split(' ')[0]}
        right={pr.status ? <OPill label={String(pr.status).toUpperCase()} color={x.ok} /> : null}
      >
        <Grad colors={['rgba(8,131,247,0.16)', 'rgba(252,83,5,0.08)']} angle={135} />
        <T tone={x.ink3}>{nA + ' carrier' + (nA === 1 ? '' : 's') + ' · ' + nT + ' truck' + (nT === 1 ? '' : 's') + ' · ' + nM + ' load' + (nM === 1 ? '' : 's') + ' moving'}</T>
      </WCard>
      <Kpis feed={feed} />
      <WCard tour="dw-queue" title="Work queue" right={<CpBtn title="Refresh" size="sm" ghost fit icon="refresh" onPress={load} />}>
        {q.length ? (
          <View>
            {q.map((it, i) => (
              <Pressable
                key={i}
                onPress={it.go ? () => go(it.go, it.id || '') : undefined}
                accessibilityRole={it.go ? 'button' : undefined}
                style={({ pressed }) => [
                  { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 13, minHeight: 56 },
                  i < q.length - 1 && { borderBottomWidth: 1, borderBottomColor: p.line },
                  it.hot && { borderLeftWidth: 3, borderLeftColor: '#FC5305', paddingLeft: 10 },
                  pressed && it.go ? { opacity: 0.7 } : null,
                ]}
              >
                <View style={{ paddingTop: 2 }}>
                  <Ic name={it.icon} size={20} color={it.hot ? '#FC5305' : '#0883F7'} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: w[800], fontSize: 14, lineHeight: 19.5, color: x.ink }}>{it.title}</Text>
                  {it.sub ? <T tone={x.ink3}>{it.sub}</T> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <Note tone="ok">
            <T tone={x.ink}>Nothing urgent. Trucks are covered, RCs are in, check calls are current.</T>
          </Note>
        )}
      </WCard>
      <WCard title="Rules of the road">
        {r.text ? (
          // bl_disp_0555 — the standing rules come from the server (the same words as the brief e-mail and the thread)
          <Note tone="warn">
            <T bold tone={x.ink}>
              LoadBoot standing rules — every carrier
            </T>
            {String(r.text)
              .split('\n')
              .map((ln, i) => (
                <T key={i} tone={x.ink2}>
                  {ln}
                </T>
              ))}
            {r.intro_script ? (
              <T tone={x.ink2} style={{ marginTop: 6 }}>
                <Text style={{ fontFamily: w[800], color: x.ink }}>Intro call, in one breath: </Text>
                <Text style={{ fontStyle: 'italic' }}>{'“' + r.intro_script + '”'}</Text>
              </T>
            ) : null}
            <T tone={x.ink2} style={{ marginTop: 4 }}>
              {r.call_rule_mode === 'enforce'
                ? 'The phone refuses a non-urgent carrier call after the intro.'
                : 'The phone asks why before every carrier call; a non-urgent call after the intro is allowed for now but counted.'}
            </T>
          </Note>
        ) : null}
        <View style={{ gap: 6 }}>
          {ROAD.map((l) => (
            <T key={l} tone={x.ink3}>
              {l}
            </T>
          ))}
        </View>
      </WCard>
    </>
  );
}
