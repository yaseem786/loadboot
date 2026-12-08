// "Know your number" / "Your break-even" — a native copy of app/carrier/economics.js (mountBreakevenCard).
// The weekly figure is volunteered, never required; it stays on the carrier's account.
// Backend: cc_breakeven() / cc_set_cost_and_lanes().
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextStyle, type ViewStyle } from 'react-native';

import { Grad, Icon } from '@/components/cp';
import { markPrefsDirty, rpc } from '@/lib/carrier';
import { peekRpc, rpcCached } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

const money = (n: unknown) => '$' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-US');
// Per-mile rates keep their cents: money() rounds to whole dollars, which showed a $1.50 floor as $2.00.
const perMile = (n: unknown) => '$' + Math.abs(Number(n) || 0).toFixed(2);
const signed = (n: unknown) => (Number(n) >= 0 ? '+' : '−') + money(n);
const num = (n: unknown) => Number(n).toLocaleString('en-US');

const RT: [value: string, label: string, sub: string][] = [
  ['only', 'Round trip only', 'Never send me out without a load back'],
  ['prefer', 'Prefer round trips', 'Pair it where you can, one-way is OK sometimes'],
  ['any', 'One-way is fine', 'Send me the best rate, I will find my own reload'],
];

/** `reloadKey`: change it (e.g. on pull-to-refresh) to ask the server again, like the web's loadDashboard() does */
export function BreakevenCard({ reloadKey }: { reloadKey?: unknown }) {
  const { p, x, dark } = useCp();
  // undefined = not answered yet / the first read failed → nothing is drawn (the web empties its host)
  const [data, setData] = useState<any>(() => peekRpc('cc_breakeven', { p_weekly_cost: null, p_rpm: null }));
  const [editing, setEditing] = useState(false);
  const [cost, setCost] = useState('');
  const [rate, setRate] = useState('');
  const [pay, setPay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const inp = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    let alive = true;
    rpcCached<any>('cc_breakeven', { p_weekly_cost: null, p_rpm: null }).then(
      (v) => {
        if (!alive) return;
        setData(v ?? null);
        setEditing(false);
      },
      () => alive && setData(undefined),
    );
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  if (data === undefined) return null;

  const ink = x('ink', '#eaf1fb');
  const ink3 = x('ink3', '#8ea2c3');
  const line = x('line', 'rgba(255,255,255,0.09)');
  const card: ViewStyle = { backgroundColor: x('field', '#111c31'), borderWidth: 1, borderColor: line, borderRadius: 18, padding: 16, overflow: 'hidden', boxShadow: p.cardShadow };
  const orange = dark ? '#FF8A4C' : '#E04A04';
  /** icon badge + small caps eyebrow + title — the same head as the Account status card */
  const head = (eyebrow: string, title: string, right?: ReactNode) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(252,83,5,0.15)' }}>
        <Icon name="chart" size={21} color={orange} sw={2.1} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: orange }}>{eyebrow}</Text>
        <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: ink }}>{title}</Text>
      </View>
      {right}
    </View>
  );
  const tint = <Grad colors={['rgba(252,83,5,0.09)', 'rgba(0,0,0,0)']} angle={135} />;
  const SUB: TextStyle = { fontFamily: w[400], fontSize: 13.76, lineHeight: 22, color: ink3 };

  // ---- the second question: the cost is saved, but there is no rate floor to divide it by ----
  // (cc_breakeven answers ready:false, need:'min_rpm'. Without this the card went back to the first question
  // after "Show me", as if nothing had been saved.)
  if (!editing && data && !data.ready && data.need === 'min_rpm') {
    const saveRate = async () => {
      const v = Number(rate.replace(',', '.').replace(/[^0-9.]/g, ''));
      if (!v || v <= 0 || v > 25) {
        setErr('Enter the lowest rate per mile you take, for example 2.25.');
        inp.current?.focus();
        return;
      }
      setBusy(true);
      setErr('');
      try {
        // cc_set_dispatch_prefs overwrites these six fields, so the saved ones go back with the new floor
        const dp = (await rpc<any>('cc_get_dispatch_prefs')) || {};
        await rpc('cc_set_dispatch_prefs', {
          p: {
            min_rpm: v, preferred_equipment: dp.preferred_equipment || [], preferred_lanes: dp.preferred_lanes || [],
            home_base: dp.home_base || null, max_deadhead_miles: dp.max_deadhead_miles || null, notes: dp.notes || null,
          },
        });
        markPrefsDirty();
        setData((await rpc<any>('cc_breakeven', { p_weekly_cost: null, p_rpm: null })) ?? null);
        setRate('');
      } catch (e) {
        setErr((e as Error)?.message || 'Could not save that.');
      }
      setBusy(false);
    };
    return (
      <View style={card}>
        {tint}
        {head('KNOW YOUR NUMBER', 'One more number: your rate floor')}
        <Text style={[SUB, { marginTop: 10, marginBottom: 14 }]}>
          {'Saved: ' + money(data.weekly_cost) + ' a week. Now the lowest rate per mile you take a load for — your break-even is that cost divided by this rate.'}
        </Text>
        <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19, color: x('ink2', '#c9d8ee'), marginBottom: 6 }}>Lowest rate per mile</Text>
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <TextInput
              ref={inp}
              value={rate}
              onChangeText={setRate}
              keyboardType="decimal-pad"
              inputMode="decimal"
              returnKeyType="done"
              onSubmitEditing={saveRate}
              placeholder="2.25"
              placeholderTextColor={ink3}
              accessibilityLabel="The lowest rate per mile you take, in dollars"
              style={{ height: 48, backgroundColor: dark ? '#0b1424' : '#FFFFFF', borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.14)'), borderRadius: 12, paddingVertical: 0, paddingLeft: 28, paddingRight: 12, color: ink, fontFamily: w[700], fontSize: 17 }}
            />
            <Text pointerEvents="none" style={{ position: 'absolute', left: 13, fontFamily: w[700], fontSize: 17, color: ink3 }}>
              $
            </Text>
            <Text pointerEvents="none" style={{ position: 'absolute', right: 12, fontFamily: w[400], fontSize: 12.5, color: ink3 }}>
              / mile
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={saveRate}
            style={({ pressed }) => ({ height: 48, minWidth: 112, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FC5305', borderRadius: 12, paddingHorizontal: 18, opacity: pressed ? 0.9 : 1, boxShadow: '0px 8px 18px -10px rgba(252,83,5,0.8)' })}>
            <Text style={{ fontFamily: w[800], fontSize: 14.72, color: '#fff' }}>{busy ? 'Working…' : 'Show me'}</Text>
          </Pressable>
        </View>
        {err ? <Text style={{ fontFamily: w[600], fontSize: 13.12, lineHeight: 20.3, color: x('danger', '#f87171'), marginTop: 8 }}>{err}</Text> : null}
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            setCost('');
            setErr('');
            setEditing(true);
          }}
          style={{ alignSelf: 'flex-start', marginTop: 12 }}>
          <Text style={{ fontFamily: w[700], fontSize: 12.8, color: x('link', '#7cc0ff') }}>Change the weekly cost</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12, paddingTop: 11, borderTopWidth: 1, borderTopColor: line }}>
          <Icon name="lock" size={13} color={ink3} sw={2} />
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.16, lineHeight: 17.5, color: ink3 }}>This is also the floor we use when we match loads to you. Change it any time in Account.</Text>
        </View>
      </View>
    );
  }

  // ---- invite(): the question ----
  if (editing || !(data && data.ready)) {
    const save = async () => {
      const v = Number(cost.replace(/[^0-9.]/g, '')); // "3,900" is how the placeholder shows it
      if (!v || v <= 0) {
        setErr('Enter what one week costs you to run.');
        inp.current?.focus();
        return;
      }
      setBusy(true);
      setErr('');
      try {
        const r = await rpc<any>('cc_set_cost_and_lanes', { p_weekly_cost: v, p_includes_pay: pay, p_round_trip: null });
        setData(r ?? null);
        setEditing(false);
        setCost('');
        setPay(true);
      } catch (e) {
        setErr((e as Error)?.message || 'Could not save that.');
      }
      setBusy(false);
    };
    return (
      <View style={card}>
        {tint}
        {head('KNOW YOUR NUMBER', 'What does one week cost you?')}
        <Text style={[SUB, { marginTop: 10 }]}>Truck, fuel, insurance, wages — all of it. One figure, and we show you:</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 14 }}>
          {(
            [
              ['trips', 'Break-even', 'miles a week'],
              ['finance', 'Cost', 'per mile'],
              ['clock', 'Miles', 'per day'],
            ] as [string, string, string][]
          ).map(([ic, a1, a2]) => (
            <View key={a1} style={{ flex: 1, borderWidth: 1, borderColor: line, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
              <Icon name={ic} size={15} color={orange} sw={2} />
              <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 17.5, color: ink, marginTop: 5 }}>{a1}</Text>
              <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 16, color: ink3 }}>{a2}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19, color: x('ink2', '#c9d8ee'), marginBottom: 6 }}>Weekly cost to run</Text>
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <TextInput
              ref={inp}
              value={cost}
              onChangeText={setCost}
              keyboardType="numeric"
              inputMode="numeric"
              returnKeyType="done"
              onSubmitEditing={save}
              placeholder="3,900"
              placeholderTextColor={ink3}
              accessibilityLabel="What one week costs you to run, in dollars"
              style={{ height: 48, backgroundColor: dark ? '#0b1424' : '#FFFFFF', borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.14)'), borderRadius: 12, paddingVertical: 0, paddingLeft: 28, paddingRight: 12, color: ink, fontFamily: w[700], fontSize: 17 }}
            />
            <Text pointerEvents="none" style={{ position: 'absolute', left: 13, fontFamily: w[700], fontSize: 17, color: ink3 }}>
              $
            </Text>
            <Text pointerEvents="none" style={{ position: 'absolute', right: 12, fontFamily: w[400], fontSize: 12.5, color: ink3 }}>
              / week
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={save}
            style={({ pressed }) => ({ height: 48, minWidth: 112, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FC5305', borderRadius: 12, paddingHorizontal: 18, opacity: pressed ? 0.9 : 1, boxShadow: '0px 8px 18px -10px rgba(252,83,5,0.8)' })}>
            <Text style={{ fontFamily: w[800], fontSize: 14.72, color: '#fff' }}>{busy ? 'Working…' : 'Show me'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: pay }} onPress={() => setPay((v) => !v)} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 12 }}>
          <View style={{ width: 18, height: 18, borderRadius: 5, borderWidth: pay ? 0 : 1.5, borderColor: ink3, backgroundColor: pay ? '#0883F7' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {pay ? <Icon name="check" size={12} color="#FFFFFF" sw={3.2} /> : null}
          </View>
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.12, lineHeight: 19, color: x('ink2', '#c9d8ee') }}>That figure includes what I pay myself and my drivers</Text>
        </Pressable>
        {err ? <Text style={{ fontFamily: w[600], fontSize: 13.12, lineHeight: 20.3, color: x('danger', '#f87171'), marginTop: 8 }}>{err}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12, paddingTop: 11, borderTopWidth: 1, borderTopColor: line }}>
          <Icon name="lock" size={13} color={ink3} sw={2} />
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.16, lineHeight: 17.5, color: ink3 }}>Private — it stays on your account and is only ever shown to you.</Text>
        </View>
      </View>
    );
  }

  // ---- answer(): the number ----
  const d = data;
  const rows: any[] = d.scenarios || [];
  const best = rows.reduce((m, r) => Math.max(m, Math.abs(Number(r.over_cost) || 0)), 1);
  const link = x('link', '#7cc0ff');

  const pick = async (v: string) => {
    const prev = d.round_trip_pref;
    setData((cur: any) => (cur ? { ...cur, round_trip_pref: v } : cur));
    try {
      await rpc('cc_set_cost_and_lanes', { p_weekly_cost: null, p_includes_pay: null, p_round_trip: v });
    } catch {
      setData((cur: any) => (cur ? { ...cur, round_trip_pref: prev } : cur));
    }
  };

  return (
    <View style={card}>
      {tint}
      {head('YOUR BREAK-EVEN', 'Miles that cover your week',
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit your weekly cost"
          hitSlop={8}
          onPress={() => {
            setCost('');
            setPay(true);
            setErr('');
            setEditing(true);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: line, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 }}>
          <Icon name="pen" size={13} color={link} sw={2} />
          <Text style={{ fontFamily: w[700], fontSize: 12.8, color: link }}>Edit</Text>
        </Pressable>,
      )}

      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 9, marginTop: 14 }}>
        <Text style={{ fontFamily: w[800], fontSize: 40, lineHeight: 42, letterSpacing: -0.8, color: ink }}>{num(d.breakeven_miles)}</Text>
        <Text style={{ flex: 1, fontFamily: w[700], fontSize: 14.4, color: ink3 }}>loaded miles a week</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {(
          [
            ['Weekly cost', money(d.weekly_cost)],
            ['Your floor', perMile(d.rpm) + '/mi'],
            ['Per day', num(d.miles_per_day) + ' mi'],
          ] as [string, string][]
        ).map(([l, v]) => (
          <View key={l} style={{ flex: 1, borderWidth: 1, borderColor: line, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: ink }}>{v}</Text>
            <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 16, color: ink3 }}>{l}</Text>
          </View>
        ))}
      </View>
      <Text style={[SUB, { fontSize: 12.48, lineHeight: 18.6, marginTop: 8, marginBottom: 14 }]}>{'After our ' + d.fee_pct + '% fee, over ' + d.driving_days + ' driving days.'}</Text>

      <Text style={{ fontFamily: w[800], fontSize: 12.8, lineHeight: 19, color: ink, marginBottom: 2 }}>What each week leaves you</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 }}>
        <Text style={{ width: 52, textAlign: 'right', fontFamily: w[700], fontSize: 10.2, letterSpacing: 0.5, color: ink3 }}>MILES</Text>
        <Text style={{ flex: 1, fontFamily: w[700], fontSize: 10.2, letterSpacing: 0.5, color: ink3 }}>AFTER COSTS</Text>
        <Text style={{ width: 52, textAlign: 'right', fontFamily: w[700], fontSize: 10.2, letterSpacing: 0.5, color: ink3 }}>COST/MI</Text>
      </View>

      {rows.map((r, i) => {
        const over = Number(r.over_cost) || 0;
        const pct = Math.max(4, Math.round((Math.abs(over) / best) * 100));
        const col = over >= 0 ? x('ok', '#34d399') : x('danger', '#f87171');
        const soft = over >= 0 ? 'rgba(52,211,153,0.16)' : 'rgba(248,113,113,0.16)';
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 5 }}>
            <Text style={{ width: 52, textAlign: 'right', fontFamily: w[700], fontSize: 12.8, color: ink3 }}>{num(r.miles)}</Text>
            <View style={{ flex: 1, height: 8, backgroundColor: soft, borderRadius: 99, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: '100%', backgroundColor: col, borderRadius: 99 }} />
            </View>
            <Text style={{ width: 62, textAlign: 'right', fontFamily: w[800], fontSize: 13.12, color: col }}>{signed(over)}</Text>
            <Text style={{ width: 52, textAlign: 'right', fontFamily: w[400], fontSize: 12.16, color: ink3 }}>{perMile(r.cost_per_mile)}</Text>
          </View>
        );
      })}

      <View style={{ flexDirection: 'row', gap: 9, marginTop: 12, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: 'rgba(8,131,247,0.09)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.22)' }}>
        <View style={{ marginTop: 2 }}>
          <Icon name="info" size={15} color={link} sw={2} />
        </View>
        <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.8, lineHeight: 19.2, color: x('ink2', '#c9d8ee') }}>Your cost per mile falls as the miles rise — which is why miles move your margin more than rate does.</Text>
      </View>

      <View style={{ marginTop: 14 }}>
        <Text style={{ fontFamily: w[800], fontSize: 12.8, lineHeight: 19.8, color: ink, marginBottom: 8 }}>How should we pair your lanes?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {RT.map(([v, label, sub]) => {
            const on = d.round_trip_pref === v;
            return (
              <Pressable
                key={v}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityHint={sub}
                hitSlop={6}
                onPress={() => pick(v)}
                style={({ pressed }) => ({
                  minHeight: 40, justifyContent: 'center', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 15, borderWidth: 1.5,
                  backgroundColor: on ? '#0883F7' : pressed ? 'rgba(8,131,247,0.14)' : dark ? 'rgba(255,255,255,0.05)' : '#FFFFFF',
                  borderColor: on ? '#0883F7' : dark ? 'rgba(255,255,255,0.18)' : '#CBD5E1',
                  boxShadow: on ? '0px 8px 18px -10px rgba(8,131,247,0.9)' : undefined,
                })}>
                <Text style={{ fontFamily: w[700], fontSize: 13, lineHeight: 19.8, color: on ? '#FFFFFF' : dark ? '#C7D3E6' : '#334155' }}>{(on ? '✓ ' : '') + label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
