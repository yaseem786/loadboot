// Dispatcher workspace — My KPIs (vKpis :1562) and Packet (vPacket :1594) of app/agent/dispatcher-workspace.js.
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Select } from '@/components/cpx';
import { Skel } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { A, docUrl, dwDay, money, when, type Feed } from '@/lib/agent-ws';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import { Note, T, WCard } from './ws-kit';
import { Tiles } from './ws-today';

const KPIS = 'dispatcher_my_kpis';

// ---------------------------------------------------------------- My KPIs
export function WsKpis({ feed }: { feed: Feed }) {
  const { x } = useWx();
  const p = feed.profile || {};
  const trialDays = p.trial_start && p.trial_end ? Math.max(1, Math.ceil((+new Date(p.trial_end) - +new Date(p.trial_start)) / 86400000) + 1) : null;
  const [days, setDays] = useState<number>(trialDays && p.status === 'trial' ? trialDays : 30);
  const opts = (
    [
      [7, 'Last 7 days'],
      trialDays ? [trialDays, 'Trial window (' + dwDay(p.trial_start) + ' → ' + dwDay(p.trial_end) + ')'] : null,
      [30, 'Last 30 days'],
      [90, 'Last 90 days'],
    ].filter(Boolean) as [number, string][]
  ).map(([v, l]) => [String(v), l] as [string, string]);
  const [got, setGot] = useState<{ days: number; k?: any; err?: string } | null>(null);
  useEffect(() => {
    let on = true;
    rpcCached<any>(KPIS, { p_days: days })
      .then((k) => on && setGot({ days, k }))
      .catch((e) => on && setGot({ days, err: String((e as any)?.message || e) }));
    return () => {
      on = false;
    };
  }, [days]);
  const cached = peekRpc<any>(KPIS, { p_days: days });
  const cur = got && got.days === days ? got : cached ? { days, k: cached } : null;
  const k = cur && cur.k;
  const bad = cur ? cur.err || (k && k.error) : null;
  const n = (v: any) => (v != null ? Number(v) : null);
  const pct = (v: any) => (v != null ? v + '%' : null);
  return (
    <WCard icon="chart" title="My KPIs" right={<Select value={String(days)} options={opts} onChange={(v) => setDays(Number(v))} title="Period" style={{ minWidth: 150 }} />}>
      {!cur ? (
        <View style={{ gap: 8 }}>
          <Skel h={64} />
          <Skel h={64} />
          <Skel h={64} />
        </View>
      ) : bad ? (
        <Note tone="red">
          <T tone={x.danger}>{String(bad)}</T>
        </Note>
      ) : (
        <>
          <Tiles
            two
            tiles={[
              ['Bookings', k.bookings],
              ['Delivered', k.delivered],
              ['Cancelled / rejected', k.cancelled, k.cancelled != null ? n(k.cancelled) === 0 : null],
              ['Loads / week / truck', k.loads_per_week_per_truck, k.loads_per_week_per_truck != null ? n(k.loads_per_week_per_truck)! >= 3 : null, 'target ≥ 3'],
              ['Gross booked', money(k.gross)],
              ['Gross / truck / week', money(k.gross_per_truck_week)],
              ['Avg $/mile', k.avg_rpm != null ? '$' + Number(k.avg_rpm).toFixed(2) : null],
              ['Deadhead', pct(k.deadhead_pct), k.deadhead_pct != null ? n(k.deadhead_pct)! <= 15 : null, 'deadhead miles as a share of all miles — lower is better'],
              ['On-time delivery', pct(k.on_time_pct), k.on_time_pct != null ? n(k.on_time_pct)! >= 95 : null, 'delivered within 30 min of the appointment'],
              [
                'Check calls / load',
                k.check_calls_per_load,
                k.check_calls_per_load != null ? n(k.check_calls_per_load)! >= 2 : null,
                'logged check calls per dispatched load — target ≥ 2',
              ],
              ['RC attached', pct(k.rc_attach_rate), k.rc_attach_rate != null ? n(k.rc_attach_rate)! >= 100 : null, 'bookings with a rate confirmation on file — target 100%'],
              ['RC turnaround', k.rc_turnaround_h != null ? k.rc_turnaround_h + ' h' : null, null, 'hours from logging a booking to attaching its RC'],
              ['Below-floor bookings', pct(k.below_min_share), null, 'share of bookings under the carrier’s floor rate'],
              ['Brokers used', k.brokers_used],
              ['Trucks', k.trucks],
            ]}
          />
          <T tone={x.ink3} style={{ lineHeight: 21 }}>
            These are the numbers LoadBoot looks at when the trial ends and when pay is reviewed. They are computed from what you log — so log everything.
          </T>
          <T tone={x.ink3} style={{ lineHeight: 21 }}>
            Good trial: ≥ 3 loads/week per truck, avg $/mile above the floor, 100% RC attached, ≥ 2 check calls per load, deadhead under 15%, 0 cancellations caused by dispatch.
          </T>
        </>
      )}
    </WCard>
  );
}

// ---------------------------------------------------------------- Packet (the four broker-setup documents — never bank details)
const LABEL: Record<string, string> = {
  authority: 'Operating authority (MC certificate)',
  insurance: 'Certificate of insurance (COI)',
  w9: 'W-9',
  noa: 'Notice of assignment (factoring)',
};
const ORDER = ['authority', 'insurance', 'w9', 'noa'];

export function WsPacket({ feed }: { feed: Feed }) {
  const { x } = useWx();
  const as = A(feed);
  if (!as.length)
    return (
      <WCard title="Carrier packet">
        <T tone={x.ink3}>No carrier assigned yet.</T>
      </WCard>
    );
  return (
    <View style={{ gap: 12 }}>
      {as.map((a) => (
        <PacketCard key={a.id} a={a} />
      ))}
    </View>
  );
}

function PacketCard({ a }: { a: Record<string, any> }) {
  const { p, x } = useWx();
  const [denied, setDenied] = useState<Record<string, boolean>>({});
  const c = a.carrier || {};
  const docs = (a.documents || []).slice().sort((m: any, n: any) => ORDER.indexOf(m.type) - ORDER.indexOf(n.type));
  const have = new Set(docs.map((d: any) => d.type));
  const missing = ORDER.filter((k) => !have.has(k) && (k !== 'noa' || c.factoring_company));
  const summary = [
    c.name,
    c.mc ? 'MC ' + c.mc : null,
    c.dot ? 'USDOT ' + c.dot : null,
    c.contact_name,
    c.phone,
    c.email,
    c.home_base,
    c.factoring_company ? 'Factoring: ' + c.factoring_company + ' (NOA on file — pay the factor)' : 'Direct pay — payment details come from LoadBoot, not from dispatch',
  ]
    .filter(Boolean)
    .join('\n');
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(summary);
      toast('Carrier details copied', 'success');
    } catch {}
  };
  const open = async (d: any) => {
    try {
      const u = await docUrl(d.file_path);
      if (!u) throw new Error('no link');
      await Linking.openURL(u);
    } catch {
      setDenied((s) => ({ ...s, [d.id || d.file_path]: true }));
    }
  };
  return (
    <WCard icon="clipboard" title={(c.name || 'Carrier') + ' — broker setup packet'}>
      <CpBtn title="Copy carrier details" icon="copy" size="sm" ghost onPress={copy} />
      <Text selectable style={{ fontFamily: w[500], fontSize: 13.5, lineHeight: 20, color: x.ink3 }}>
        {summary}
      </Text>
      <T tone={x.ink3}>
        Approved documents on file. Open → download → attach to the broker’s carrier-setup email. Never edit them. Bank letters, voided checks and insurance changes are never yours
        to send — those requests go to LoadBoot.
      </T>
      {docs.length ? (
        <View>
          {docs.map((d: any) => {
            const key = d.id || d.file_path;
            return (
              <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: p.line }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: w[800], fontSize: 14, lineHeight: 19, color: x.ink }}>{LABEL[d.type] || d.type}</Text>
                  <T tone={x.ink3}>{(d.file_name || '') + ' · ' + when(d.created_at)}</T>
                </View>
                <CpBtn title={denied[key] ? 'No access — ask LoadBoot' : 'Open'} size="sm" fit onPress={() => open(d)} />
              </View>
            );
          })}
        </View>
      ) : (
        <T tone={x.ink3}>No approved documents yet — ask LoadBoot to send you the packet.</T>
      )}
      {missing.length ? (
        <Note tone="warn">
          <T tone={x.warn}>{'Missing from the packet: ' + missing.map((k) => LABEL[k]).join(', ') + ' — tell LoadBoot before a broker asks.'}</T>
        </Note>
      ) : null}
    </WCard>
  );
}
