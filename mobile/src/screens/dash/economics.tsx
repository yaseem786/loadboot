// "Know your number" / "Your break-even" — a native copy of app/carrier/economics.js (mountBreakevenCard).
// The weekly figure is volunteered, never required; it stays on the carrier's account.
// Backend: cc_breakeven() / cc_set_cost_and_lanes().
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, View, type TextStyle, type ViewStyle } from 'react-native';

import { rpc } from '@/lib/carrier';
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
  const { x, dark } = useCp();
  // undefined = not answered yet / the first read failed → nothing is drawn (the web empties its host)
  const [data, setData] = useState<any>(() => peekRpc('cc_breakeven', { p_weekly_cost: null, p_rpm: null }));
  const [editing, setEditing] = useState(false);
  const [cost, setCost] = useState('');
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
  const card: ViewStyle = { backgroundColor: x('field', '#111c31'), borderWidth: 1, borderColor: line, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18 };
  const H: TextStyle = { fontFamily: w[800], fontSize: 16.32, lineHeight: 25.3, color: ink };
  const SUB: TextStyle = { fontFamily: w[400], fontSize: 13.76, lineHeight: 22, color: ink3 };

  // ---- invite(): the question ----
  if (editing || !(data && data.ready)) {
    const save = async () => {
      const v = Number(cost);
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
        <Text style={H}>Know your number</Text>
        <Text style={[SUB, { marginTop: 4, marginBottom: 12 }]}>
          Tell us what one week costs you to run — truck, fuel, insurance, wages, all of it — and we will show you the miles that clear it at your floor rate. It stays on your account and is only ever shown to you.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 170, justifyContent: 'center' }}>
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
              style={{ backgroundColor: x('field', '#0b1424'), borderWidth: 1, borderColor: x('line', 'rgba(255,255,255,0.14)'), borderRadius: 11, paddingVertical: 11, paddingLeft: 26, paddingRight: 12, color: ink, fontFamily: w[700], fontSize: 16 }}
            />
            <Text pointerEvents="none" style={{ position: 'absolute', left: 12, fontFamily: w[700], fontSize: 16, color: ink3 }}>
              $
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={save}
            style={({ pressed }) => ({ backgroundColor: '#FC5305', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 20, opacity: pressed ? 0.9 : 1 })}>
            <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 22.8, color: '#fff' }}>{busy ? 'Working…' : 'Show me'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: pay }} onPress={() => setPay((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
          <View style={{ width: 14, height: 14, borderRadius: 3, borderWidth: pay ? 0 : 1, borderColor: ink3, backgroundColor: pay ? '#0883F7' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {pay ? <Text style={{ fontFamily: w[800], fontSize: 10, lineHeight: 13, color: '#fff' }}>✓</Text> : null}
          </View>
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: ink3 }}>That figure includes what I pay myself and my drivers</Text>
        </Pressable>
        {err ? <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20.3, color: x('danger', '#f87171'), marginTop: 8 }}>{err}</Text> : null}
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
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
        <Text style={H}>Your break-even</Text>
        <Text
          accessibilityRole="button"
          onPress={() => {
            setCost('');
            setPay(true);
            setErr('');
            setEditing(true);
          }}
          style={{ fontFamily: w[700], fontSize: 13.12, color: link }}>
          edit ›
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10, marginTop: 12, marginBottom: 2 }}>
        <Text style={{ fontFamily: w[800], fontSize: 36.8, lineHeight: 38, color: ink }}>{num(d.breakeven_miles)}</Text>
        <Text style={{ fontFamily: w[700], fontSize: 14.72, color: ink3 }}>loaded miles a week</Text>
      </View>
      <Text style={[SUB, { marginBottom: 14 }]}>
        {'to cover ' + money(d.weekly_cost) + ' at your ' + perMile(d.rpm) + ' floor, after our ' + d.fee_pct + '% — about '}
        <Text style={{ fontFamily: w[700], color: x('ink2', '#c9d8ee') }}>{num(d.miles_per_day) + ' a day'}</Text>
        {' over ' + d.driving_days + ' driving days.'}
      </Text>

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
            <Text style={{ width: 74, textAlign: 'right', fontFamily: w[800], fontSize: 13.12, color: col }}>{signed(over)}</Text>
            <Text style={{ width: 52, textAlign: 'right', fontFamily: w[400], fontSize: 12.16, color: '#5f7599' }}>{perMile(r.cost_per_mile) + '/mi'}</Text>
          </View>
        );
      })}

      <Text style={[SUB, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: x('line', 'rgba(255,255,255,0.07)') }]}>
        Your cost per mile falls as the miles rise — which is why miles move your margin more than rate does.
      </Text>

      <View style={{ marginTop: 14 }}>
        <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19.8, color: ink3, marginBottom: 7 }}>How should we pair your lanes?</Text>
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
