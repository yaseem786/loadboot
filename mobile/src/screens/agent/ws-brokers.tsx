// The workspace's Brokers tab (vBrokers :1221, brokerForm :1231) and Money tab (vMoney :1239). On a phone the web's
// tables become one card per row with the same columns as labelled fields, in the same order.
import { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { CpBtn } from '@/components/cp';
import { Field, Select, Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { toast } from '@/components/toast';
import { ago, brokerDelete, brokerUpsert, dwDay, money, when, yn, type Feed } from '@/lib/agent-ws';
import { w } from '@/theme/cp';

import { useWx } from './kit';
import type { Target } from './ws';
import { confirmBox, ErrLine, FGrid, Ic, Lbl, OPill, T, Tel, useAsk, WCard } from './ws-kit';
import { Tiles } from './ws-today';

/** a link is acted on once (the web nulls openId / openAction after use), also across tab switches */
const used = new WeakSet<Target>();
const errOf = (e: unknown): string => String((e as any)?.message || e);

/** stars(n) (:88) — five stars, the first n bright */
function Stars({ n }: { n: number }) {
  const { x } = useWx();
  return (
    <View accessibilityLabel={n + ' out of 5'} style={{ flexDirection: 'row', gap: 1 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={{ opacity: i < n ? 1 : 0.25 }}>
          <Glyph name="star" size={12} color={x.gold} sw={1.8} fill={0.9} />
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- vBrokers (:1221)
export function WsBrokers({ feed, load, tgt }: { feed: Feed; load: () => Promise<void>; tgt: Target }) {
  const { p, x } = useWx();
  const [askNode, ask] = useAsk();
  const [form, setForm] = useState<Record<string, any> | null>(null);
  useEffect(() => {
    if (used.has(tgt)) return;
    used.add(tgt);
    if (tgt.action !== 'new-broker') return;
    const tm = setTimeout(() => setForm({}), 0);
    return () => clearTimeout(tm);
  }, [tgt]);
  const rows = ((feed.brokers || []) as any[]).slice().sort((a, b) => Number(b.bookings || 0) - Number(a.bookings || 0) || String(a.broker).localeCompare(String(b.broker)));
  const remove = async (r: any) => {
    if (!(await confirmBox(ask, 'Remove ' + r.broker + '?', 'Only the contact card is removed — bookings stay.', 'Remove', true))) return;
    try {
      await brokerDelete(r.id);
      toast('Removed', 'success');
      await load();
    } catch (e) {
      toast(errOf(e), 'urgent');
    }
  };
  return (
    <>
      <WCard icon="phone" title={'Broker book (' + rows.length + ')'}>
        <T tone={x.ink3}>
          Your relationships are the asset. Log every rep you speak to — especially the ones who work with new authorities. This book is yours; LoadBoot only sees the brokers on
          bookings.
        </T>
        <CpBtn title="Add broker" icon="plus" onPress={() => setForm({})} />
        {rows.length ? (
          <View style={{ gap: 8 }}>
            {rows.map((r) => (
              <View key={r.id} style={{ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: p.line, backgroundColor: x.panel, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontFamily: w[800], fontSize: 14.6, lineHeight: 20, color: p.ink }}>{r.broker}</Text>
                    {r.rating ? <Stars n={Number(r.rating)} /> : null}
                  </View>
                  <CpBtn title="Edit" size="sm" ghost onPress={() => setForm(r)} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={'Remove ' + r.broker}
                    onPress={() => remove(r)}
                    style={({ pressed }) => ({
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: p.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: pressed ? x.field : 'transparent',
                    })}
                  >
                    <Ic name="x" size={15} color={x.ink2} />
                  </Pressable>
                </View>
                <FGrid
                  items={[
                    { k: 'MC', v: r.mc || '—' },
                    { k: 'Rep', v: r.rep || '—' },
                    {
                      k: 'Contact',
                      wide: true,
                      v:
                        r.phone || r.email ? (
                          <View style={{ gap: 4 }}>
                            {r.phone ? <Tel n={r.phone} /> : null}
                            {r.email ? (
                              <Text accessibilityRole="link" onPress={() => Linking.openURL('mailto:' + r.email)} style={{ fontFamily: w[700], fontSize: 13.4, color: p.ink }}>
                                {r.email}
                              </Text>
                            ) : null}
                          </View>
                        ) : (
                          '—'
                        ),
                    },
                    {
                      k: 'Lanes / equipment',
                      wide: true,
                      v:
                        r.lanes || r.equipment ? (
                          <View>
                            {r.lanes ? <T tone={p.ink}>{r.lanes}</T> : null}
                            {r.equipment ? <T tone={x.ink3}>{r.equipment}</T> : null}
                          </View>
                        ) : (
                          '—'
                        ),
                    },
                    { k: 'New MC ok?', v: yn(r.new_authority_ok) },
                    { k: 'Loads · gross', v: Number(r.bookings || 0) ? r.bookings + ' · ' + money(r.gross) : '—' },
                    {
                      k: 'Last',
                      wide: true,
                      v: (
                        <View>
                          <T tone={p.ink}>{r.last_contact_at ? ago(r.last_contact_at) : '—'}</T>
                          {r.last_outcome ? <T tone={x.ink3}>{r.last_outcome}</T> : null}
                        </View>
                      ),
                    },
                  ]}
                />
              </View>
            ))}
          </View>
        ) : (
          <T tone={x.ink3}>No brokers yet. Every booking you log adds its broker here automatically — or add the ones you already know.</T>
        )}
      </WCard>
      {form ? <BrokerForm r={form} load={load} onClose={() => setForm(null)} /> : null}
      {askNode}
    </>
  );
}

// ---------------------------------------------------------------- brokerForm (:1231)
const RATING: [string, string][] = [
  ['', '—'],
  ['1', '1 / 5'],
  ['2', '2 / 5'],
  ['3', '3 / 5'],
  ['4', '4 / 5'],
  ['5', '5 / 5'],
];
const NEW_MC: [string, string][] = [
  ['', 'Unknown'],
  ['true', 'Yes — works with new MCs'],
  ['false', 'No — 90/180-day rule'],
];
const OUTCOME: [string, string][] = [
  ['', '—'],
  ['quoted', 'Quoted'],
  ['booked', 'Booked'],
  ['no capacity', 'No capacity'],
  ['rate too low', 'Rate too low'],
  ['setup pending', 'Carrier setup pending'],
  ['no new MC', 'Will not use new MC'],
  ['other', 'Other'],
];
function BrokerForm({ r, load, onClose }: { r: Record<string, any>; load: () => Promise<void>; onClose: () => void }) {
  const s0 = (v: any) => (v == null ? '' : String(v));
  const [v, setV] = useState({
    broker: s0(r.broker),
    mc: s0(r.mc),
    rep: s0(r.rep),
    phone: s0(r.phone),
    email: s0(r.email),
    lanes: s0(r.lanes),
    eq: s0(r.equipment),
    rating: s0(r.rating),
    na: r.new_authority_ok == null ? '' : String(r.new_authority_ok),
    out: s0(r.last_outcome),
    note: s0(r.note),
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const f = (k: keyof typeof v) => (t: string) => setV((o) => ({ ...o, [k]: t }));
  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      if (!v.broker.trim()) throw new Error('Broker name is required.');
      const res = await brokerUpsert({
        id: r.id,
        broker: v.broker.trim(),
        mc: v.mc,
        rep: v.rep,
        phone: v.phone,
        email: v.email,
        lanes: v.lanes,
        equipment: v.eq,
        rating: v.rating || null,
        new_authority_ok: v.na === '' ? null : v.na,
        last_outcome: v.out || null,
        note: v.note,
      });
      if (res && res.error) throw new Error(res.error);
      onClose();
      toast('Saved', 'success');
      await load();
    } catch (e) {
      setErr(errOf(e));
      setBusy(false);
    }
  };
  return (
    <Sheet title={r.id ? 'Edit broker' : 'Add broker'} onClose={onClose}>
      <Lbl k="Broker *">
        <Field value={v.broker} onChangeText={f('broker')} placeholder="company *" />
      </Lbl>
      <Lbl k="MC">
        <Field value={v.mc} onChangeText={f('mc')} placeholder="MC #" />
      </Lbl>
      <Lbl k="Rep">
        <Field value={v.rep} onChangeText={f('rep')} />
      </Lbl>
      <Lbl k="Phone">
        <Field value={v.phone} onChangeText={f('phone')} keyboardType="phone-pad" />
      </Lbl>
      <Lbl k="Email">
        <Field value={v.email} onChangeText={f('email')} keyboardType="email-address" autoCapitalize="none" />
      </Lbl>
      <Lbl k="Lanes">
        <Field value={v.lanes} onChangeText={f('lanes')} placeholder="e.g. FL→GA, Southeast" />
      </Lbl>
      <Lbl k="Equipment">
        <Field value={v.eq} onChangeText={f('eq')} placeholder="e.g. box truck, hotshot" />
      </Lbl>
      <Lbl k="Rating">
        <Select title="Rating" value={v.rating} options={RATING} onChange={f('rating')} />
      </Lbl>
      <Lbl k="New authority?">
        <Select title="New authority?" value={v.na} options={NEW_MC} onChange={f('na')} />
      </Lbl>
      <Lbl k="Last outcome">
        <Select title="Last outcome" value={v.out} options={OUTCOME} onChange={f('out')} />
      </Lbl>
      <Lbl k="Notes">
        <Field value={v.note} onChangeText={f('note')} multiline style={{ height: undefined, minHeight: 68, textAlignVertical: 'top', paddingTop: 12 }} />
      </Lbl>
      <ErrLine msg={err} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <CpBtn title="Cancel" ghost onPress={onClose} style={{ flex: 1 }} />
        <CpBtn title="Save" disabled={busy} onPress={save} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

// ---------------------------------------------------------------- vMoney (:1239) — read-only, from the feed
const PC: Record<string, string> = { draft: 'gold', approved: 'link', paid: 'ok', void: 'ink3' };
const PL: Record<string, string> = { draft: 'PENDING', approved: 'APPROVED', paid: 'PAID', void: 'VOID' };
export function WsMoney({ feed }: { feed: Feed }) {
  const { p, x } = useWx();
  const c = feed.commission || {};
  const pf = feed.profile || {};
  const rows: any[] = c.rows || [];
  const pct = pf.commission_pct || 0;
  const tone = (s: string) => (x as Record<string, string>)[PC[s] || 'ink2'] || x.ink2;
  return (
    <View style={{ gap: 14 }}>
      <Tiles
        two
        tiles={[
          ['Pending (delivered)', money(c.pending)],
          ['Approved · unpaid', money(c.approved)],
          ['Paid', money(c.paid)],
          ['Your rate', pct + '% of gross'],
        ]}
      />
      <WCard icon="wallet" title="How you get paid">
        <T style={{ lineHeight: 23 }}>
          {'A commission line is created the moment you mark a load Delivered — ' + pct + '% of the gross line-haul on that load, at the rate in force when LoadBoot approved it.'}
        </T>
        <T style={{ lineHeight: 23 }}>
          {'Pending → LoadBoot approves it once the broker is invoiced → Paid, with the real payout' +
            (pf.currency ? ' in ' + pf.currency : '') +
            ', the exchange rate used and the transfer reference. Cancelled or rejected loads never earn.'}
        </T>
        {pf.trial_end ? <T style={{ lineHeight: 23 }}>{'Trial window: ' + dwDay(pf.trial_start) + ' → ' + dwDay(pf.trial_end) + ' (commission only during the trial).'}</T> : null}
      </WCard>
      <WCard icon="doc" title="Commission ledger">
        {rows.length ? (
          <View style={{ gap: 8 }}>
            {rows.map((r, i) => (
              <View key={r.id || i} style={{ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: p.line, backgroundColor: x.panel, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                  <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.4, lineHeight: 20, color: p.ink }}>{r.lane || r.booking_id}</Text>
                  <OPill label={PL[r.status] || String(r.status).toUpperCase()} color={tone(r.status)} />
                </View>
                {r.note ? <T tone={x.ink3}>{r.note}</T> : null}
                <FGrid
                  items={[
                    { k: 'Gross', v: money(r.gross) },
                    { k: '%', v: r.pct + '%' },
                    { k: 'Commission', v: <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{money(r.amount)}</Text> },
                    { k: 'When', v: r.paid_at ? when(r.paid_at) : when(r.created_at) },
                    {
                      k: 'Paid',
                      wide: true,
                      v:
                        r.status === 'paid' ? (
                          <View>
                            <T tone={p.ink}>{r.paid_amount != null ? Number(r.paid_amount).toLocaleString('en-US') + ' ' + (r.paid_currency || '') : '—'}</T>
                            {r.fx_rate ? <T tone={x.ink3}>{'@ ' + r.fx_rate}</T> : null}
                            {r.payout_ref ? <T tone={x.ink3}>{'ref ' + r.payout_ref}</T> : null}
                          </View>
                        ) : (
                          '—'
                        ),
                    },
                  ]}
                />
              </View>
            ))}
          </View>
        ) : (
          <T tone={x.ink3}>Nothing yet — your first delivered load appears here.</T>
        )}
      </WCard>
    </View>
  );
}
