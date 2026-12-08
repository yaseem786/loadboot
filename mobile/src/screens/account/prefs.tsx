// Account → Dispatch preferences: the shared read card on top (app/shared/ui/prefs-card.js — tiles, "Updated by your
// dispatcher", pending suggestions with Accept / Keep mine) and the form "Edit" opens (account-view.js :200-239).
import { useEffect, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Pressable, Text, View } from 'react-native';

import { Grad } from '@/components/cp';
import { Glyph } from '@/components/glyph';
import { toast } from '@/components/toast';
import { DispForm, HAULS, ACX_EQUIP, EQUIP_TIP, HOME_TIME_OPTS, ROUND_OPTS, BASIS_OPTS, DAT_OPTS, PREF_FIELDS, provenance, type Src, type Sug } from '@/lib/account';
import { rpc } from '@/lib/carrier';
import { w } from '@/theme/cp';

import { ABtn, AField, ARow, ARs, ASelect, Grid2, Hint, SubHead, Toggle, useAx } from './kit';

/** prefsCard(dp, { viewer: 'carrier', sources, suggestions, sub, onEdit, onDecide })
 *  Folded by default: a header, a progress line and the first few answers. A tap on the header slides it open like a
 *  drawer (all answers in two columns + the Edit button) and folds it back. It opens by itself when the dispatcher
 *  has a suggestion waiting, because that needs an answer. */
export function PrefsCard({ dp, sources, sugs, sub, onEdit, onDecided, compact, title = 'Dispatch preferences' }: { /** the card's own heading — Account already has a section heading above it */ title?: string; dp: Record<string, any>; sources: Record<string, Src>; sugs: Sug[]; sub: string; onEdit: () => void; onDecided: (accepted: boolean) => void; /** My Profile: only the answered tiles */ compact?: boolean }) {
  const pend = sugs.filter((x) => x && x.status === 'pending' && (x.tbl === 'prefs' || !x.tbl));
  const [tap, setTap] = useState<boolean | null>(null);
  const open = tap ?? pend.length > 0;
  const [spin] = useState(() => new Animated.Value(open ? 1 : 0));
  useEffect(() => {
    Animated.timing(spin, { toValue: open ? 1 : 0, duration: 260, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [open, spin]);
  const toggle = () => {
    // the height change itself is eased by the system (no-op on the web)
    LayoutAnimation.configureNext({ duration: 280, create: { type: 'easeInEaseOut', property: 'opacity' }, update: { type: 'easeInEaseOut' }, delete: { type: 'easeInEaseOut', property: 'opacity' } });
    setTap(!open);
  };
  const every = PREF_FIELDS.map(([field, label, fmt]) => ({ field, label, value: fmt(dp), src: sources[field] || null, sug: pend.filter((x) => x.field === field) }));
  const set = every.filter((t) => t.value != null);
  const answered = set.length;
  const tiles = compact ? set : every;
  const orphan = pend.filter((x) => !PREF_FIELDS.some((f) => f[0] === x.field));
  const pct = every.length ? answered / every.length : 0;
  const wide = (t: (typeof every)[number]) => t.sug.length > 0 || String(t.value ?? '').length > 16;
  // Rows with no holes: short answers sit two to a row, a long one takes the row, and a short one left without a
  // partner takes its row too — so every row ends on the same right edge.
  const rows: (typeof every)[] = [];
  let lone: (typeof every)[number] | null = null;
  for (const t of tiles) {
    if (wide(t)) {
      if (lone) rows.push([lone]);
      lone = null;
      rows.push([t]);
    } else if (lone) {
      rows.push([lone, t]);
      lone = null;
    } else lone = t;
  }
  if (lone) rows.push([lone]);
  return (
    <View style={{ marginTop: 6, marginBottom: 12, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', overflow: 'hidden', backgroundColor: '#0D1930' /* under the gradient: its SVG can stay at the folded height when the card opens (seen on iPhone) — white answers on a white page */, boxShadow: '0px 18px 40px -30px rgba(15,30,54,0.8)' }}>
      <Grad colors={['#10223B', '#0A1020']} angle={135} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={'Dispatch preferences, ' + answered + ' of ' + every.length + ' set' + (open ? ', collapse' : ', expand')} onPress={toggle} style={({ pressed }) => ({ padding: 14, gap: 12, opacity: pressed ? 0.92 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: '0px 8px 18px -8px rgba(8,131,247,0.8)' }}>
            <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />
            <Glyph name="clipboard" size={20} color="#FFFFFF" accent="#CFE6FF" sw={1.9} fill={0.35} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 21, letterSpacing: -0.32, color: '#FFFFFF' }}>{title}</Text>
            <Text numberOfLines={2} style={{ fontFamily: w[600], fontSize: 12.2, lineHeight: 17.5, color: '#7F92B3' }}>{sub}</Text>
          </View>
          <Animated.View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.09)', transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '-90deg'] }) }] }}>
            <Glyph name="chevron" size={15} color="#C3D1E6" sw={2.4} />
          </Animated.View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(pct * 100)}%`, height: 6, borderRadius: 3, backgroundColor: pct === 1 ? '#34D399' : '#3B9DFF' }} />
          </View>
          <Text style={{ fontFamily: w[800], fontSize: 12, color: '#C3D1E6', fontVariant: ['tabular-nums'] }}>{answered + ' of ' + every.length + ' set'}</Text>
        </View>
        {open ? null : pend.length ? (
          <Text style={{ fontFamily: w[700], fontSize: 12.5, lineHeight: 18, color: '#F9A86B' }}>{pend.length + ' suggestion' + (pend.length > 1 ? 's' : '') + ' from your dispatcher — tap to review'}</Text>
        ) : answered ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {set.slice(0, 3).map((t) => (
              <View key={t.field} style={{ maxWidth: '100%', borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', backgroundColor: 'rgba(255,255,255,0.06)', paddingVertical: 4, paddingHorizontal: 10 }}>
                <Text numberOfLines={1} style={{ fontFamily: w[600], fontSize: 12, lineHeight: 17, color: '#C3D1E6' }}>
                  {t.label + '  '}
                  <Text style={{ fontFamily: w[800], color: '#FFFFFF' }}>{String(t.value)}</Text>
                </Text>
              </View>
            ))}
            {answered > 3 ? (
              <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: 'rgba(59,157,255,0.16)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 17, color: '#7CC0FF' }}>{'+' + (answered - 3) + ' more'}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={{ fontFamily: w[600], fontSize: 12.8, lineHeight: 18.5, color: '#7F92B3' }}>Nothing set yet — tell us how you run so loads match you.</Text>
        )}
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' }}>
          <View style={{ paddingTop: 12, paddingHorizontal: 4, gap: 8 }}>
            {rows.map((r) => (
              <View key={r[0].field} style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
                {r.map((t) => (
                  <View key={t.field} style={{ flex: 1, minHeight: 60, justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderStyle: t.value == null ? 'dashed' : 'solid', borderColor: t.value == null ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.12)', backgroundColor: t.value == null ? 'transparent' : 'rgba(255,255,255,0.055)', paddingVertical: 9, paddingHorizontal: 12 }}>
                    <View style={{ opacity: t.value == null ? 0.6 : 1 }}>
                      <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 10, lineHeight: 14.5, letterSpacing: 0.7, textTransform: 'uppercase', color: '#7F92B3' }}>{t.label}</Text>
                      <Text style={{ marginTop: 2, fontFamily: w[700], fontSize: 13.76, lineHeight: 19.95, color: '#FFFFFF' }}>{t.value == null ? 'Not set' : t.value}</Text>
                      {t.value != null && provenance(t.src) ? <Text style={{ marginTop: 3, fontFamily: w[700], fontSize: 10.88, lineHeight: 15.8, color: '#F9A86B' }}>{provenance(t.src)}</Text> : null}
                    </View>
                    {t.sug.map((x) => (
                      <SugBox key={x.id} x={x} onDecided={onDecided} />
                    ))}
                  </View>
                ))}
              </View>
            ))}
          </View>
          {orphan.length ? <View style={{ paddingHorizontal: 4, gap: 6 }}>{orphan.map((x) => <SugBox key={x.id} x={x} onDecided={onDecided} />)}</View> : null}
          <Pressable accessibilityRole="button" onPress={onEdit} style={({ pressed }) => ({ marginTop: 10, marginHorizontal: 4, minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', opacity: pressed ? 0.88 : 1 })}>
            <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />
            <Text style={{ fontFamily: w[800], fontSize: 14, color: '#FFFFFF' }}>{answered ? 'Edit preferences' : 'Set preferences'}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** suggestionBlock — "Your dispatcher suggests: old → new — “reason”" with Accept / Keep mine */
function SugBox({ x, onDecided }: { x: Sug; onDecided: (accepted: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const who = x.source === 'call_ai' ? 'From your call' + (x.suggested_by_name ? ' with ' + x.suggested_by_name : '') : 'Your dispatcher suggests';
  const decide = async (ok: boolean) => {
    setBusy(true);
    try {
      const r: any = await rpc('cc_pocket_field_suggestion_decide', { p_id: x.id, p_accept: ok });
      if (!r || r.error) throw new Error((r && (r.message || r.error)) || 'failed');
      toast(ok ? (x.label || x.field) + ' is now ' + x.new_text : 'Kept your value', 'success');
      setDone(ok ? 'Accepted ✓' : 'Kept yours');
      onDecided(ok);
    } catch (e) {
      setBusy(false);
      toast((e as Error).message || 'Could not save.', 'urgent');
    }
  };
  const t = { fontFamily: w[400], fontSize: 12.16, lineHeight: 17.6, color: '#C3D1E6' } as const;
  return (
    <View style={{ marginTop: 6, paddingVertical: 7, paddingHorizontal: 9, borderRadius: 9, borderWidth: 1, borderColor: 'rgba(78,166,249,0.45)', backgroundColor: 'rgba(8,131,247,0.14)' }}>
      {done ? (
        <Text style={[t, { fontFamily: w[800], color: '#FFFFFF' }]}>{done}</Text>
      ) : (
        <>
          <Text style={t}>
            <Text style={{ fontFamily: w[800], color: '#FFFFFF' }}>{who}: </Text>
            {x.old_text && x.old_text !== '—' ? x.old_text + ' → ' : ''}
            <Text style={{ fontFamily: w[800], color: '#FFFFFF' }}>{x.new_text}</Text>
            {x.reason ? <Text style={{ opacity: 0.85 }}>{' — “' + x.reason + '”'}</Text> : null}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' }}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => decide(true)} style={{ borderRadius: 10, paddingVertical: 5, paddingHorizontal: 10, backgroundColor: '#0883F7', opacity: busy ? 0.55 : 1 }}>
              <Text style={{ fontFamily: w[800], fontSize: 11.84, color: '#FFFFFF' }}>Accept</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => decide(false)} style={{ borderRadius: 10, paddingVertical: 5, paddingHorizontal: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', opacity: busy ? 0.55 : 1 }}>
              <Text style={{ fontFamily: w[800], fontSize: 11.84, color: '#C3D1E6' }}>Keep mine</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

/** .acx-eqp — the pill check-boxes for equipment and haul type */
function EqChip({ on, onPress, label, extra, hint }: { on: boolean; onPress: () => void; label: string; extra?: string; hint?: string }) {
  const a = useAx();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 999, borderWidth: 1.5, paddingVertical: 9, paddingHorizontal: 15, borderColor: on ? '#0883F7' : '#334155', backgroundColor: on ? 'rgba(8,131,247,0.16)' : 'transparent', boxShadow: on ? '0px 4px 14px -6px rgba(8,131,247,0.5)' : undefined, opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ fontFamily: w[800], fontSize: 13.12, lineHeight: 20.3, color: a.ink }}>{label}</Text>
      {extra ? <Text style={{ fontFamily: w[600], fontSize: 13.12, lineHeight: 20.3, color: a.ink, opacity: 0.65 }}>{extra}</Text> : null}
      {on ? <Glyph name="check" size={14} color={a.dark ? '#3B9DFF' : '#0868C9'} sw={2.8} /> : null}
    </Pressable>
  );
}

const WK_HINT = (v: boolean | null) => (v === null ? 'Not answered yet — until you pick one we will not assume either way.' : v ? 'Brokers will see you as available at weekends.' : 'We will keep Saturday and Sunday pickups away from you.');

export function DispatchForm({ f, set, hazWarn, onHazmat, busy, saved, onSave }: { f: DispForm; set: (patch: Partial<DispForm>) => void; hazWarn: boolean; onHazmat: () => void; busy: boolean; saved: boolean; onSave: () => void }) {
  const a = useAx();
  const flip = (k: 'eq' | 'haul', v: string) => set({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] } as Partial<DispForm>);
  const num = { keyboardType: 'decimal-pad' as const };
  return (
    <View>
      <SubHead icon="truck">Equipment — select all you run</SubHead>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ACX_EQUIP.map((o) => (
          <EqChip key={o} label={o} on={f.eq.includes(o)} hint={EQUIP_TIP[o]} onPress={() => flip('eq', o)} />
        ))}
      </View>
      <ARs style={{ marginTop: 6 }}>Tick only what you physically run — brokers and your dispatcher book from this list. “Hotshot” means a pickup pulling a gooseneck / flatbed trailer; a Sprinter is “Sprinter Van”.</ARs>

      <SubHead icon="pin">Lanes & distance</SubHead>
      <AField label="How do you run? (pick all that apply)">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
          {HAULS.map(([v, l, r]) => (
            <EqChip key={v} label={l} extra={r} on={f.haul.includes(v)} onPress={() => flip('haul', v)} />
          ))}
        </View>
        <ARs style={{ marginTop: 6 }}>Tick only the ranges you actually want. Leave all three unticked and we show you everything; ticking all three means the same thing — so tick fewer, not more.</ARs>
      </AField>
      <Grid2>
        <AField style={{ flex: 1 }} label="Home base" value={f.home} onChangeText={(v) => set({ home: v })} />
        <AField style={{ flex: 1 }} label="Max deadhead (mi)" value={f.dead} onChangeText={(v) => set({ dead: v })} {...num} />
      </Grid2>
      <Grid2>
        <AField style={{ flex: 1 }} label="Shortest trip (mi)" value={f.tripmin} onChangeText={(v) => set({ tripmin: v })} {...num} />
        <AField style={{ flex: 1 }} label="Longest trip (mi)" value={f.tripmax} onChangeText={(v) => set({ tripmax: v })} {...num} />
      </Grid2>
      <AField label="Preferred lanes" placeholder="e.g. GA → FL, Southeast" value={f.lanes} onChangeText={(v) => set({ lanes: v })} />
      <AField label="Avoid states" placeholder="e.g. NY, CA" value={f.avoid} onChangeText={(v) => set({ avoid: v })} autoCapitalize="characters" />
      <Grid2>
        <ASelect label="Home time" value={f.hometime} options={HOME_TIME_OPTS} onChange={(v) => set({ hometime: v })} />
        <ASelect label="Round trips" value={f.roundtrip} options={ROUND_OPTS} onChange={(v) => set({ roundtrip: v })} />
      </Grid2>

      <SubHead icon="wallet">Money & load limits</SubHead>
      <AField label="Your cost per mile ($/mi) — fuel, insurance, truck, you" placeholder="e.g. 1.85" value={f.cpm} onChangeText={(v) => set({ cpm: v })} {...num} />
      <ARs>Only you and your dispatcher see this. A rate floor below it loses money.</ARs>
      <Grid2>
        <AField style={{ flex: 1 }} label="Min rate ($/mi)" value={f.minrpm} onChangeText={(v) => set({ minrpm: v })} {...num} />
        <AField style={{ flex: 1 }} label="Target rate ($/mi)" value={f.target} onChangeText={(v) => set({ target: v })} {...num} />
      </Grid2>
      <Grid2>
        <AField style={{ flex: 1 }} label="Max weight capacity (lbs)" placeholder="e.g. 12000" value={f.weight} onChangeText={(v) => set({ weight: v })} keyboardType="number-pad" />
        <AField style={{ flex: 1 }} label="Min notice (hrs)" value={f.notice} onChangeText={(v) => set({ notice: v })} {...num} />
      </Grid2>
      <Grid2>
        <ASelect label="Your min rate counts…" value={f.basis} options={BASIS_OPTS} onChange={(v) => set({ basis: v })} />
        <ASelect label="Can your dispatcher use a DAT seat for you?" value={f.dat} options={DAT_OPTS} onChange={(v) => set({ dat: v })} />
      </Grid2>

      <SubHead icon="sliders">Operations</SubHead>
      <ARow first title="Haul hazmat" sub={hazWarn ? 'Documents in review — hazmat loads unlock after Command Center approval' : 'Requires endorsement on file'} subStyle={hazWarn ? { color: '#D97706' } : null} right={<Toggle label="Haul hazmat" on={f.hazmat} warn={hazWarn} onPress={onHazmat} />} />
      <ARow title="Team drivers" sub="Two drivers, longer runs" right={<Toggle label="Team drivers" on={f.team} onPress={() => set({ team: !f.team })} />} />
      <ARow title="Available weekends" sub="Should we offer you Saturday and Sunday pickups?">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 }}>
          {([[true, 'Yes, weekends are fine'], [false, 'Keep my weekends free']] as [boolean, string][]).map(([v, l]) => {
            const on = f.weekend === v;
            return (
              <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ weekend: v })} style={{ borderRadius: 999, paddingVertical: 8, paddingHorizontal: 15, borderWidth: 1, borderColor: on ? '#0883F7' : 'rgba(148,163,184,0.4)', backgroundColor: on ? '#0883F7' : 'transparent' }}>
                <Text style={{ fontFamily: w[700], fontSize: 12.8, color: on ? '#FFFFFF' : a.dark ? '#93A4BD' : '#5F6B7A' }}>{l}</Text>
              </Pressable>
            );
          })}
        </View>
        <ARs style={[{ marginTop: 7 }, f.weekend === null && { color: '#EAB308' }]}>{WK_HINT(f.weekend)}</ARs>
      </ARow>
      <Hint style={{ borderRadius: 11, paddingVertical: 9 }}>More detail = sharper, better-paying matches. Blank fields never hurt your account — they just mean broader matching.</Hint>
      <View style={{ marginTop: 12 }}>
        <ABtn title={saved ? 'Saved ✓' : busy ? 'Saving…' : 'Save preferences'} busy={busy} disabled={saved} onPress={onSave} />
      </View>
    </View>
  );
}
