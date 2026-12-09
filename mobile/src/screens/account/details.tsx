// Account → Dispatch, under the match profile: the answers the nine scored sections do not ask (trip distance,
// rates & costs, load limits, round trips, states to avoid, hazmat & team, the dispatcher's DAT seat) as the same
// kind of row + small sheet, and the dispatcher's pending suggestions as Accept / Keep mine cards.
// These replace the old "All answers" card and its long form (owner, 9 Dec 2026). Saves go through saveDetail()
// (cc_set_dispatch_prefs with the five always-written fields sent back) — no new engine.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View, type TextStyle } from 'react-native';

import { Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { toast } from '@/components/toast';
import { PREF_FIELDS, provenance, saveDetail, type Src, type Sug } from '@/lib/account';
import { rpc } from '@/lib/carrier';
import { MxIn, SecIcon } from '@/screens/dash/strength';
import { useAx } from '@/screens/account/kit';
import { useCp, w } from '@/theme/cp';

const fmt = (f: string, dp: Record<string, any>) => PREF_FIELDS.find((x) => x[0] === f)?.[2](dp) || null;
const BASIS: Record<string, string> = { loaded: 'loaded miles', all: 'all miles' };
const DAT: Record<string, string> = { yes: 'Yes', paid: 'Yes — the seat has a cost', no: 'No' };
const str = (v: any) => (v == null ? '' : String(v));

/** the rows, in order: name on the page, the sheet's title and line, which answers the row shows, which saved fields it stands for */
export const DETAILS: { key: string; icon: string; name: string; title: string; sub: string; fields: string[]; show: (dp: Record<string, any>) => string }[] = [
  {
    key: 'distance', icon: 'nav', name: 'Trip distance', title: 'Trip distance', sub: 'How far you run, and how far you will drive empty to reach a pickup.',
    fields: ['haul_types', 'min_trip_miles', 'max_trip_miles', 'max_deadhead_miles'],
    show: (dp) => [fmt('haul_types', dp), fmt('_trip', dp), fmt('max_deadhead_miles', dp) ? fmt('max_deadhead_miles', dp) + ' deadhead' : null].filter(Boolean).join(' · '),
  },
  {
    key: 'rates', icon: 'finance', name: 'Rates & costs', title: 'Rates & costs', sub: 'Only you and your dispatcher see this. A rate floor below your cost per mile loses money.',
    fields: ['target_rpm', 'cost_per_mile', 'min_rpm_basis'],
    show: (dp) => [fmt('target_rpm', dp) ? 'Target ' + fmt('target_rpm', dp) : null, fmt('cost_per_mile', dp) ? 'Cost ' + fmt('cost_per_mile', dp) : null, dp.min_rpm_basis ? 'Floor on ' + (BASIS[dp.min_rpm_basis] || dp.min_rpm_basis) : null].filter(Boolean).join(' · '),
  },
  {
    key: 'limits', icon: 'box', name: 'Load limits', title: 'Load limits', sub: 'The heaviest load you take, and how much warning you need before a pickup.',
    fields: ['max_weight_lbs', 'min_notice_hours'],
    show: (dp) => [fmt('max_weight_lbs', dp), fmt('min_notice_hours', dp) ? fmt('min_notice_hours', dp) + ' notice' : null].filter(Boolean).join(' · '),
  },
  { key: 'round', icon: 'refresh', name: 'Round trips', title: 'Round trips', sub: 'Do you want a load back, or is one-way fine?', fields: ['round_trip_pref'], show: (dp) => fmt('round_trip_pref', dp) || '' },
  { key: 'avoid', icon: 'alert', name: 'States to avoid', title: 'States to avoid', sub: 'We keep loads that pick up or deliver in these states away from you.', fields: ['avoid_states'], show: (dp) => fmt('avoid_states', dp) || '' },
  {
    key: 'ops', icon: 'shield', name: 'Hazmat & team', title: 'Hazmat & team', sub: 'Hazmat needs your endorsement documents approved first. Team means two drivers and longer runs.',
    fields: ['hazmat', 'team_drivers'],
    show: (dp) => (dp.hazmat || dp.team_drivers ? [dp.hazmat ? 'Hazmat' : null, dp.team_drivers ? 'Team drivers' : null].filter(Boolean).join(' · ') : ''),
  },
  { key: 'dat', icon: 'clipboard', name: 'DAT seat', title: 'DAT seat for your dispatcher', sub: 'Can your dispatcher use a DAT seat to find loads for you?', fields: ['dat_seat'], show: (dp) => (dp.dat_seat ? DAT[dp.dat_seat] || dp.dat_seat : '') },
];

/** "Updated by your dispatcher (Ali) on Dec 3" for the first of these fields somebody else changed */
export const whoChanged = (fields: string[], sources: Record<string, Src>) => {
  for (const f of fields) {
    const t = provenance(sources[f]);
    if (t) return t;
  }
  return null;
};

/** One row of the Dispatch list — the scored sections and these details draw the same row. */
export function PrefRow({ icon, name, answer, note, right, onPress, label }: { icon: string; name: string; answer: string; note?: string | null; right: ReactNode; onPress: () => void; label: string }) {
  const a = useAx();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: pressed ? 'rgba(8,131,247,0.45)' : a.line, backgroundColor: a.inBg, paddingVertical: 11, paddingHorizontal: 12 })}>
      <SecIcon name={icon} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={{ fontFamily: w[800], fontSize: 14.5, lineHeight: 20, color: a.ink }}>{name}</Text>
        <Text numberOfLines={2} style={{ fontFamily: w[600], fontSize: 12.3, lineHeight: 17.5, color: a.rs }}>{answer}</Text>
        {note ? <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 11, lineHeight: 15.5, color: a.dark ? '#F9A86B' : '#C2410C' }}>{note}</Text> : null}
      </View>
      {right}
      <Glyph name="chevron" size={14} color={a.rs} sw={2.2} />
    </Pressable>
  );
}
export function DoneTick() {
  const a = useAx();
  return (
    <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: a.dark ? 'rgba(52,211,153,0.16)' : '#E4F7EC' }}>
      <Glyph name="check" size={14} color={a.dark ? '#34D399' : '#15803D'} sw={2.6} />
    </View>
  );
}
/** the small capital heading over a group of rows */
export function GroupHead({ children, right }: { children: string; right?: string }) {
  const a = useAx();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 2 }}>
      <Text style={{ fontFamily: w[800], fontSize: 11, letterSpacing: 1, color: a.dark ? '#7F92B3' : '#5F6B7A' }}>{children.toUpperCase()}</Text>
      {right ? <Text style={{ fontFamily: w[700], fontSize: 11.5, color: a.rs }}>{right}</Text> : null}
    </View>
  );
}

export function MoreDetails({ dp, sources, hazWarn, onSaved }: { dp: Record<string, any>; sources: Record<string, Src>; /** hazmat is on but its documents are still in review */ hazWarn: boolean; onSaved: () => void }) {
  const a = useAx();
  const [open, setOpen] = useState<string | null>(null);
  const set = DETAILS.filter((d) => d.show(dp)).length;
  return (
    <>
      <GroupHead right={set + ' of ' + DETAILS.length + ' set'}>More details</GroupHead>
      {DETAILS.map((d) => {
        const ans = d.show(dp);
        const warn = d.key === 'ops' && hazWarn && dp.hazmat;
        return (
          <PrefRow
            key={d.key}
            icon={d.icon}
            name={d.name}
            answer={ans || 'Not set yet'}
            note={warn ? 'Hazmat documents in review' : whoChanged(d.fields, sources)}
            label={d.name + (ans ? ', ' + ans : ', not set')}
            onPress={() => setOpen(d.key)}
            right={
              ans ? (
                <DoneTick />
              ) : (
                <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 9, backgroundColor: a.dark ? 'rgba(255,255,255,0.07)' : '#F1F5FB' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 11.5, color: a.dark ? '#B9C6DB' : '#51617A' }}>Add</Text>
                </View>
              )
            }
          />
        );
      })}
      {/* iPhone: the sheet as the card's own last child closed the app when it was dismissed (React Native's unmount check
          on the card failed). It now mounts inside this always-present holder, so the card's own children never change. */}
      <View collapsable={false}>{open ? <DetailSheet key={open} k={open} dp={dp} onClose={() => setOpen(null)} onSaved={() => (setOpen(null), onSaved())} /> : null}</View>
    </>
  );
}

function DetailSheet({ k, dp, onClose, onSaved }: { k: string; dp: Record<string, any>; onClose: () => void; onSaved: () => void }) {
  const { x } = useCp();
  const d = DETAILS.find((v) => v.key === k)!;
  const [v, setV] = useState<Record<string, string>>(() => ({
    tripmin: str(dp.min_trip_miles), tripmax: str(dp.max_trip_miles), dead: str(dp.max_deadhead_miles), target: str(dp.target_rpm), cpm: str(dp.cost_per_mile), basis: str(dp.min_rpm_basis),
    weight: str(dp.max_weight_lbs), notice: str(dp.min_notice_hours), round: str(dp.round_trip_pref), avoid: (dp.avoid_states || []).join(', '), dat: str(dp.dat_seat),
    hazmat: dp.hazmat ? 'yes' : 'no', team: dp.team_drivers ? 'yes' : 'no',
  }));
  const [haul, setHaul] = useState<string[]>(() => (dp.haul_types || []).map(String));
  const [btn, setBtn] = useState('Save');
  const [err, setErr] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const put = (key: string, val: string) => setV((c) => ({ ...c, [key]: val }));

  const ink3 = x('ink3', '#8ea2c3');
  const link = x('link', '#7cc0ff');
  const lab = (t: string, top = 0) => <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19, color: x('ink2', '#c7d5ea'), marginBottom: 6, marginTop: top }}>{t}</Text>;
  const hint = (t: string) => <Text style={{ fontFamily: w[400], fontSize: 12.2, lineHeight: 18, color: ink3, marginTop: 6 }}>{t}</Text>;
  const chip = (on: boolean, label: string, onPress: () => void, extra?: string) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ flexDirection: 'row', gap: 6, backgroundColor: on ? 'rgba(8,131,247,0.2)' : x('field', '#0a1322'), borderWidth: 1.5, borderColor: on ? '#0883F7' : x('line', 'rgba(255,255,255,0.14)'), borderRadius: 999, paddingVertical: 9, paddingHorizontal: 16 }}>
      <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 22.3, color: on ? link : x('ink2', '#c7d5ea') }}>{label}</Text>
      {extra ? <Text style={{ fontFamily: w[600], fontSize: 13, lineHeight: 22.3, color: ink3 }}>{extra}</Text> : null}
    </Pressable>
  );
  /** pick one; a second tap on the chosen one clears it back to "not set" */
  const one = (key: string, opts: [string, string][]) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{opts.map(([val, l]) => chip(v[key] === val, l, () => put(key, v[key] === val ? '' : val)))}</View>;
  const yesNo = (key: string, yes: string, no: string) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chip(v[key] === 'yes', yes, () => put(key, 'yes'))}{chip(v[key] === 'no', no, () => put(key, 'no'))}</View>;
  const box = (key: string, ph: string, kb: 'decimal-pad' | 'number-pad' = 'decimal-pad') => <MxIn value={v[key]} onChangeText={(t) => put(key, t)} placeholder={ph} keyboardType={kb} inputMode={kb === 'number-pad' ? 'numeric' : 'decimal'} style={{ flex: 1, minWidth: 0 }} />;
  const two = (l: ReactNode, r: ReactNode) => (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}>{l}</View>
      <View style={{ flex: 1 }}>{r}</View>
    </View>
  );

  let body: ReactNode = null;
  if (k === 'distance')
    body = (
      <>
        {lab('How do you run? Pick all that apply')}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']] as const).map(([val, l, r]) => chip(haul.includes(val), l, () => setHaul((h) => (h.includes(val) ? h.filter((o) => o !== val) : [...h, val])), r))}
        </View>
        {hint('Leave all three off and we show you everything.')}
        {two(<>{lab('Shortest trip (mi)', 14)}{box('tripmin', 'e.g. 150', 'number-pad')}</>, <>{lab('Longest trip (mi)', 14)}{box('tripmax', 'e.g. 1200', 'number-pad')}</>)}
        {lab('Max deadhead — empty miles to a pickup', 14)}
        {box('dead', 'e.g. 100', 'number-pad')}
      </>
    );
  else if (k === 'rates')
    body = (
      <>
        {two(<>{lab('Target rate ($/mi)')}{box('target', 'e.g. 2.75')}</>, <>{lab('Your cost per mile ($/mi)')}{box('cpm', 'e.g. 1.85')}</>)}
        {hint('Cost per mile = fuel, insurance, truck and you.')}
        {lab('Your minimum rate counts on…', 14)}
        {one('basis', [['loaded', 'Loaded miles only'], ['all', 'All miles (deadhead included)']])}
      </>
    );
  else if (k === 'limits') body = two(<>{lab('Max weight (lbs)')}{box('weight', 'e.g. 44000', 'number-pad')}</>, <>{lab('Notice needed (hours)')}{box('notice', 'e.g. 4')}</>);
  else if (k === 'round') body = one('round', [['any', 'One-way is fine'], ['prefer', 'Round trips preferred'], ['only', 'Round trips only']]);
  else if (k === 'avoid')
    body = (
      <>
        <MxIn value={v.avoid} onChangeText={(t) => put('avoid', t)} placeholder="e.g. NY, CA" autoCapitalize="characters" autoCorrect={false} />
        {hint('Two-letter state codes, separated by commas. Leave it empty to avoid none.')}
      </>
    );
  else if (k === 'ops')
    body = (
      <>
        {lab('Do you haul hazmat?')}
        {yesNo('hazmat', 'Yes, hazmat', 'No hazmat')}
        {lab('Team drivers?', 14)}
        {yesNo('team', 'Yes, a team', 'Solo')}
      </>
    );
  else if (k === 'dat') body = one('dat', [['yes', 'Yes'], ['paid', 'Yes — the seat has a cost'], ['no', 'No']]);

  const n = (key: string) => v[key].trim().replace(',', '.') || null;
  const bad = (...keys: string[]) => keys.some((key) => v[key].trim() && isNaN(Number(v[key].trim().replace(',', '.'))));
  const save = async () => {
    setErr('');
    let change: Record<string, unknown> = {};
    let terms: { basis?: string; dat?: string } | undefined;
    if (k === 'distance') {
      if (bad('tripmin', 'tripmax', 'dead')) return setErr('Miles must be numbers.');
      if (n('tripmin') && n('tripmax') && Number(n('tripmin')) > Number(n('tripmax'))) return setErr('The shortest trip is longer than the longest.');
      change = { haul_types: haul, min_trip_miles: n('tripmin'), max_trip_miles: n('tripmax'), max_deadhead_miles: n('dead') };
    } else if (k === 'rates') {
      if (bad('target', 'cpm')) return setErr('Rates must be numbers, for example 2.75.');
      change = { target_rpm: n('target'), cost_per_mile: n('cpm') };
      terms = { basis: v.basis };
    } else if (k === 'limits') {
      if (bad('weight', 'notice')) return setErr('Use numbers only.');
      change = { max_weight_lbs: n('weight'), min_notice_hours: n('notice') };
    } else if (k === 'round') change = { round_trip_pref: v.round || null };
    else if (k === 'avoid') change = { avoid_states: v.avoid.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean) };
    else if (k === 'dat') terms = { dat: v.dat };
    else if (k === 'ops') {
      if (v.hazmat === 'yes' && !dp.hazmat) {
        // the same gate as before: hazmat switches on only once its three documents are approved
        setBtn('Checking…');
        let ready = false;
        let items: any[] = [];
        try {
          const r: any = await rpc('cc_my_hazmat_readiness');
          ready = !!(r && r.ready);
          items = (r && r.items) || [];
        } catch {}
        if (!ready) {
          const missing = items.filter((i) => String(i.status || '').toLowerCase() !== 'valid').map((i) => i.name + ' (' + String(i.status || 'missing').replace('_', ' ') + ')');
          setBtn('Save');
          return setErr('Hazmat is locked until 3 documents are approved: ' + (missing.join(' · ') || 'PHMSA Registration · CDL-H Endorsement · Hazmat COI') + '. Upload them in the Documents tab.');
        }
      }
      change = { hazmat: v.hazmat === 'yes', team_drivers: v.team === 'yes' };
    }
    setBtn('Saving…');
    try {
      await saveDetail(change, terms);
      toast(d.name + ' saved', 'success');
      onSaved();
    } catch (e) {
      setBtn('Retry');
      setErr((e as Error).message || 'Could not save.');
    }
  };

  const flat: TextStyle = { fontFamily: w[700], fontSize: 13.33, padding: 10 };
  const busy = btn === 'Saving…' || btn === 'Checking…';
  return (
    <Sheet title={d.title} onClose={onClose}>
      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <SecIcon name={d.icon} size={44} />
          <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.76, lineHeight: 21.3, color: ink3 }}>{d.sub}</Text>
        </View>
        <View style={{ marginTop: 16, marginBottom: 14 }}>{body}</View>
        {err ? <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19, color: x('warn', '#ff8a50'), marginBottom: 10 }}>{err}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
          <Text accessibilityRole="button" onPress={onClose} style={[flat, { color: ink3 }]}>
            Cancel
          </Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={save} style={({ pressed }) => ({ backgroundColor: '#FC5305', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 26, opacity: pressed ? 0.9 : 1 })}>
            <Text style={{ fontFamily: w[800], fontSize: 15.2, color: '#fff' }}>{btn}</Text>
          </Pressable>
        </View>
      </View>
    </Sheet>
  );
}

/** The dispatcher's pending suggestions, one card each: what it is, old → new, the reason, Accept / Keep mine. */
export function Suggestions({ sugs, onDecided }: { sugs: Sug[]; onDecided: (accepted: boolean) => void }) {
  const pend = sugs.filter((s) => s && s.status === 'pending' && (s.tbl === 'prefs' || !s.tbl));
  if (!pend.length) return null;
  return (
    <>
      <GroupHead right={pend.length + ' waiting'}>From your dispatcher</GroupHead>
      {pend.map((s) => (
        <SugCard key={s.id} s={s} onDecided={onDecided} />
      ))}
    </>
  );
}
function SugCard({ s, onDecided }: { s: Sug; onDecided: (accepted: boolean) => void }) {
  const a = useAx();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const label = s.label || PREF_FIELDS.find((f) => f[0] === s.field)?.[1] || s.field;
  const who = s.source === 'call_ai' ? 'From your call' + (s.suggested_by_name ? ' with ' + s.suggested_by_name : '') : (s.suggested_by_name || 'Your dispatcher') + ' suggests';
  const decide = async (ok: boolean) => {
    setBusy(true);
    try {
      const r: any = await rpc('cc_pocket_field_suggestion_decide', { p_id: s.id, p_accept: ok });
      if (!r || r.error) throw new Error((r && (r.message || r.error)) || 'failed');
      toast(ok ? label + ' is now ' + s.new_text : 'Kept your value', 'success');
      setDone(ok ? 'Accepted ✓' : 'Kept yours');
      onDecided(ok);
    } catch (e) {
      setBusy(false);
      toast((e as Error).message || 'Could not save.', 'urgent');
    }
  };
  const fg = a.dark ? '#FF9A5C' : '#C2410C';
  return (
    <View style={{ marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: a.dark ? 'rgba(252,83,5,0.38)' : '#FFD9BF', backgroundColor: a.dark ? 'rgba(252,83,5,0.09)' : '#FFF7F0', padding: 13 }}>
      <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 0.9, color: fg }}>{who.toUpperCase()}</Text>
      <Text style={{ fontFamily: w[800], fontSize: 15, lineHeight: 21, color: a.ink, marginTop: 4 }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 4 }}>
        {s.old_text && s.old_text !== '—' ? (
          <>
            <Text style={{ fontFamily: w[600], fontSize: 13.2, lineHeight: 19, color: a.rs, textDecorationLine: 'line-through' }}>{s.old_text}</Text>
            <Text style={{ fontFamily: w[800], fontSize: 13.2, color: a.rs }}>→</Text>
          </>
        ) : null}
        <Text style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 19, color: a.ink }}>{s.new_text}</Text>
      </View>
      {s.reason ? <Text style={{ fontFamily: w[400], fontSize: 12.4, lineHeight: 18.4, color: a.rs, marginTop: 4 }}>{'“' + s.reason + '”'}</Text> : null}
      {done ? (
        <Text style={{ fontFamily: w[800], fontSize: 13, color: a.dark ? '#34D399' : '#15803D', marginTop: 10 }}>{done}</Text>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 11 }}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => decide(true)} style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0883F7', opacity: busy ? 0.55 : 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 13.5, color: '#FFFFFF' }}>Accept</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => decide(false)} style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: a.ghostLine, backgroundColor: a.ghostBg, opacity: busy ? 0.55 : 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 13.5, color: a.secInk }}>Keep mine</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
