// My Profile — the native copy of renderMyProfile() in app/carrier/profile-view.js: the carrier's own profile as brokers
// see it (photo, name + status badge, DOT · MC · city, "This is how brokers see you", the four FMCSA numbers, Equipment,
// Lanes, "Your truck, as we have it on file", the compact Dispatch preferences card, Compliance chips) and the full live
// FMCSA record in seven tabs. Same order, same words, same reads (cc_pocket_get_profile, cc_pocket_overview,
// cc_get_dispatch_prefs, cc_pocket_compliance, cc_my_payment_profile, cc_my_avatar; FMCSA's public datasets).
// Tapping the photo saves it as the avatar AND the company logo, like the web.
// Different from the web on purpose: the Account card look (navy icon tiles, line icons instead of 👁️ 📂 📍 🗺️ 🛣️ 📦
// 🛡️ 🚦 🧰), the FMCSA tables as phone rows, the 5 BASIC tiles wrap; the truck card follows the app theme (the web
// draws it with dark-theme colours even in light, which leaves its text white on white).
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Grad, Icon } from '@/components/cp';
import { Glyph, GlyphTile } from '@/components/glyph';
import { FadeIn, Skel, SkelCard } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { myAvatarUrl } from '@/lib/account';
import { rpc, useCarrier } from '@/lib/carrier';
import { uploadDocument, uploadOrgLogo } from '@/lib/documents';
import { agg, BCATS, CARGO, complianceChips, covTxt, effTxt, eqDetail, fd, fmcsaCached, initials, j, LVL, peekFmcsa, PTABS, statusBadge, vinYear, type Fmcsa } from '@/lib/profile';
import { allCached, hydrate, peekRpc, warm } from '@/lib/rcache';
import { ACard, ARs, useAx } from '@/screens/account/kit';
import { PrefsCard } from '@/screens/account/prefs';
import { useCp, w } from '@/theme/cp';

const READS: [string, Record<string, unknown>?][] = [['cc_pocket_get_profile'], ['cc_pocket_overview'], ['cc_get_dispatch_prefs'], ['cc_pocket_compliance'], ['cc_my_payment_profile']];
const dotOf = () => {
  const prof = (peekRpc('cc_pocket_get_profile') || {}) as Record<string, any>;
  const ov = (peekRpc('cc_pocket_overview') || {}) as Record<string, any>;
  return String(prof.dot || ov.dot || '').replace(/\D/g, '');
};

export default function Profile() {
  const [ready, setReady] = useState(() => allCached(READS));
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  // undefined = still asking FMCSA, null = no record / not reachable
  const [D, setD] = useState<Fmcsa | null | undefined>(() => peekFmcsa(dotOf()));

  const load = async (quiet: boolean) => {
    await hydrate();
    if (quiet && allCached(READS)) {
      setReady(true);
      setD(peekFmcsa(dotOf()));
    }
    await warm(READS);
    setReady(true);
    setRound((n) => n + 1);
    setPulling(false);
    const dot = dotOf();
    if (!dot) return setD(null);
    try {
      const got = await fmcsaCached(dot);
      setD((old) => got || old || null); // a failed refresh keeps the kept record
    } catch {
      setD((old) => old || null);
    }
  };
  useEffect(() => {
    load(true);
  }, []);

  if (!ready)
    return (
      <View style={{ paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <SkelCard lines={3} tall={70} />
        <SkelCard lines={3} tall={120} />
        <SkelCard lines={2} tall={160} />
      </View>
    );
  return (
    <FadeIn style={{ flex: 1 }}>
      <Page
        round={round}
        D={D}
        pulling={pulling}
        onPull={() => {
          setPulling(true);
          load(false);
        }}
      />
    </FadeIn>
  );
}

function Page({ round, D, pulling, onPull }: { round: number; D: Fmcsa | null | undefined; pulling: boolean; onPull: () => void }) {
  const a = useAx();
  const { x } = useCp();
  const { go } = useCarrier();

  const pick = () => ({
    prof: (peekRpc('cc_pocket_get_profile') || {}) as Record<string, any>,
    ov: (peekRpc('cc_pocket_overview') || {}) as Record<string, any>,
    dp: (peekRpc('cc_get_dispatch_prefs') || {}) as Record<string, any>,
    comp: (peekRpc('cc_pocket_compliance') ?? null) as Record<string, any> | null,
    pay: (peekRpc('cc_my_payment_profile') ?? null) as Record<string, any> | null,
  });
  const [d, setDd] = useState(pick);
  useEffect(() => setDd(pick()), [round]);
  const { prof, ov, dp, comp, pay } = d;

  const name = prof.company || ov.carrier || 'Your Carrier';
  const dot = String(prof.dot || ov.dot || '').replace(/\D/g, '');
  const mc = prof.mc || '';
  const equip: string[] = prof.equipment_types && prof.equipment_types.length ? prof.equipment_types : dp.preferred_equipment || [];
  const lanes: string[] = dp.preferred_lanes || [];
  const badge = statusBadge(ov);
  const chips = complianceChips(comp, prof, pay);
  const c = (D && D.c) || {};
  const A = D ? agg(D) : null;
  const eq = eqDetail(dp && dp.equipment_detail);

  // ---- photo: avatar + company logo (wireAvatar)
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    myAvatarUrl().then((u) => live && u && setPhoto(u));
    return () => {
      live = false;
    };
  }, []);
  const pickPhoto = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      const im = r.assets[0];
      if (im.mimeType && !/^image\//.test(im.mimeType)) return;
      setPhoto(im.uri);
      const f = { uri: im.uri, name: im.fileName || 'photo-' + Date.now() + '.jpg', size: im.fileSize || 0, type: im.mimeType || 'image/jpeg', file: (im as any).file };
      let ok = false;
      try {
        const up = await uploadDocument(f, 'avatar');
        await rpc('cc_set_my_avatar', { p_path: up.path });
        ok = true;
      } catch {}
      try {
        const lg = await uploadOrgLogo(f);
        await rpc('cc_set_org_logo', { p_path: lg.path });
      } catch {}
      if (ok) toast('Photo saved ✓', 'success');
    } catch {}
  };

  const badgeC = { red: x('danger', '#f87171'), gold: x('gold', '#fbbf24'), ok: x('ok', '#34d399'), gray: a.dark ? '#CBD5E1' : '#64748B' }[badge.tone];
  const badgeBg = { red: 'rgba(239,68,68,0.16)', gold: 'rgba(217,119,6,0.16)', ok: 'rgba(52,211,153,0.14)', gray: 'rgba(148,163,184,0.16)' }[badge.tone];

  return (
    <ScrollView refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
      <ACard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={pickPhoto} style={{ width: 56, height: 56 }}>
            <View style={{ width: 56, height: 56, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              <Grad colors={['#0B6FE0', '#0883F7']} angle={135} />
              {photo ? <Image source={{ uri: photo }} style={{ width: 56, height: 56 }} /> : <Text style={{ fontFamily: w[800], fontSize: 19.2, color: '#FFFFFF' }}>{initials(name)}</Text>}
            </View>
            <View style={{ position: 'absolute', right: -6, bottom: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FC5305', borderWidth: 2.5, borderColor: a.dark ? '#131F36' : '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
              <Glyph name="camera" size={13} color="#FFFFFF" sw={2} fill={0.3} />
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 21, lineHeight: 26, letterSpacing: -0.3, color: a.ink }}>{name}</Text>
            <View style={{ alignSelf: 'flex-start', marginTop: 4, borderRadius: 99, paddingVertical: 3, paddingHorizontal: 10, backgroundColor: badgeBg }}>
              <Text style={{ fontFamily: w[800], fontSize: 11.2, color: badgeC }}>{badge.label}</Text>
            </View>
            <Text style={{ marginTop: 4, fontFamily: w[500], fontSize: 13.6, lineHeight: 19, color: a.sub }}>
              {(dot ? 'DOT ' + dot : 'DOT not set') + (mc ? ' · MC ' + mc : '') + (c.phy_city ? ' · ' + c.phy_city + ', ' + c.phy_state : '')}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 14, marginBottom: 6, borderRadius: 14, borderWidth: 1, borderColor: a.line, backgroundColor: 'rgba(59,157,255,0.08)', paddingVertical: 14, paddingHorizontal: 14 }}>
          <GlyphTile name="eye" dark={a.dark} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: w[800], fontSize: 14.4, color: a.ink }}>This is how brokers see you</Text>
            <Text style={{ marginTop: 2, fontFamily: w[500], fontSize: 13, lineHeight: 19, color: a.sub }}>Your phone &amp; email stay hidden from brokers — LoadBoot dispatch handles all contact. Only your verified profile &amp; documents are visible.</Text>
          </View>
        </View>

        {D === undefined && dot ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {[0, 1, 2, 3].map((i) => (
              <Skel key={i} h={68} r={14} style={{ flex: 1 }} />
            ))}
          </View>
        ) : D && A ? (
          <Big
            items={[
              [String(j(c.power_units)), 'TRUCKS'],
              [String(j(c.total_drivers)), 'DRIVERS'],
              [A.drvRate.toFixed(1) + '%', 'DRIVER OOS'],
              [String((D.crash || []).length), 'CRASHES 24mo'],
            ]}
          />
        ) : null}

        <SecH>Equipment</SecH>
        <Chips items={equip} empty="Not set yet — add equipment in onboarding" />
        <SecH>Lanes</SecH>
        <Chips items={lanes} empty="Not set yet — add lanes in dispatch preferences" />

        {eq ? <TruckCard eq={eq} /> : null}

        <View style={{ marginVertical: 12 }}>
          <PrefsCard compact dp={dp || {}} sources={{}} sugs={[]} sub="What your dispatcher and brokers match on" onEdit={() => go('account')} onDecided={() => {}} />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 10 }}>
          <Text style={{ fontFamily: w[800], fontSize: 15.2, color: a.ink }}>Compliance</Text>
          <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 8, backgroundColor: 'rgba(52,211,153,0.14)' }}>
            <Text style={{ fontFamily: w[800], fontSize: 9.9, color: x('ok', '#34d399') }}>on file</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chips.map(([ok, label]) => (ok === 'pending' ? <Chip key={label} tone="gold" label={'⏳ ' + label} /> : <Chip key={label} tone={ok ? 'ok' : 'bad'} label={(ok ? '✓ ' : '✗ ') + label} />))}
        </View>
      </ACard>

      {D ? (
        <ACard icon="folder" title="Full FMCSA profile">
          <FmcsaTabs D={D} />
        </ACard>
      ) : D === undefined && dot ? (
        <View style={{ marginTop: 13 }}>
          <SkelCard lines={4} tall={180} />
        </View>
      ) : (
        <ACard>
          <ARs>{dot ? 'Could not load FMCSA data for DOT ' + dot + ' right now.' : 'Add your USDOT number in onboarding to show your full FMCSA profile here.'}</ARs>
        </ACard>
      )}
    </ScrollView>
  );
}

// ------------------------------------------------------------------ pieces
function SecH({ children, top = 16 }: { children: ReactNode; top?: number }) {
  const a = useAx();
  return <Text style={{ marginTop: top, marginBottom: 10, fontFamily: w[800], fontSize: 15.2, color: a.ink }}>{children}</Text>;
}

function Chip({ label, tone, dim }: { label: string; tone?: 'ok' | 'bad' | 'gold'; dim?: boolean }) {
  const { x, dark } = useCp();
  const C = {
    blue: [dark ? '#9FD0FF' : x('link', '#0883F7'), 'rgba(59,157,255,0.1)', 'rgba(59,157,255,0.25)'],
    ok: [x('ok', '#34d399'), 'rgba(52,211,153,0.13)', 'rgba(52,211,153,0.3)'],
    bad: [x('danger', '#f87171'), 'rgba(248,113,113,0.13)', 'rgba(248,113,113,0.3)'],
    gold: [x('gold', '#fbbf24'), 'rgba(217,119,6,0.16)', 'rgba(217,119,6,0.16)'],
  }[tone || 'blue'];
  return (
    <View style={{ maxWidth: '100%', borderRadius: 99, borderWidth: 1, borderColor: C[2], backgroundColor: C[1], paddingVertical: 6, paddingHorizontal: 12, opacity: dim ? 0.55 : 1 }}>
      <Text style={{ fontFamily: w[700], fontSize: 12.8, color: C[0] }}>{label}</Text>
    </View>
  );
}
function Chips({ items, empty }: { items: string[]; empty: string }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{items.length ? items.map((e, i) => <Chip key={e + i} label={e} />) : <Chip dim label={empty} />}</View>;
}

/** .big — equal metric tiles; more than four wrap three to a row */
function Big({ items }: { items: [string, string][] }) {
  const a = useAx();
  const { x } = useCp();
  const per = items.length > 4 ? 3 : items.length;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, marginBottom: 4 }}>
      {items.map(([v, k]) => (
        <View key={k} style={{ flexBasis: `${100 / per - 4}%`, flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: a.line, backgroundColor: a.dark ? 'rgba(255,255,255,0.03)' : '#F7FAFD', paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center' }}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: w[800], fontSize: 21, color: x('link', '#3b9dff') }}>
            {v}
          </Text>
          <Text style={{ marginTop: 2, fontFamily: w[800], fontSize: 9.4, letterSpacing: 0.4, textAlign: 'center', color: a.rs }}>{k}</Text>
        </View>
      ))}
    </View>
  );
}

function Field({ k, v, last }: { k: string; v: unknown; last?: boolean }) {
  const a = useAx();
  return (
    <View style={{ paddingVertical: 7, borderBottomWidth: last ? 0 : 1, borderBottomColor: a.rule }}>
      <Text style={{ fontFamily: w[800], fontSize: 10.2, letterSpacing: 0.6, textTransform: 'uppercase', color: a.rs }}>{k}</Text>
      <Text style={{ marginTop: 1, fontFamily: w[600], fontSize: 14.7, color: a.ink }}>{v == null || v === '' ? '—' : String(v)}</Text>
    </View>
  );
}
function Box({ icon, title, children, top = 0 }: { icon?: string; title: string; children: ReactNode; top?: number }) {
  const a = useAx();
  return (
    <View style={{ marginTop: top, borderRadius: 14, borderWidth: 1, borderColor: a.line, backgroundColor: a.dark ? 'rgba(255,255,255,0.02)' : '#F7FAFD', padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        {icon ? <Glyph name={icon} size={17} color={a.ink} accent="#4DA8FF" sw={1.8} fill={0.5} /> : null}
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.7, color: a.ink }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}
function Pill2({ ok, label }: { ok: boolean; label: string }) {
  const { x } = useCp();
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 99, paddingVertical: 2, paddingHorizontal: 8, backgroundColor: ok ? 'rgba(52,211,153,0.13)' : 'rgba(248,113,113,0.13)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 10.9, color: ok ? x('ok', '#34d399') : x('danger', '#f87171') }}>{label}</Text>
    </View>
  );
}
/** a table as phone rows: headers over flex columns */
function Table({ head, flex, rows }: { head: string[]; flex: number[]; rows: ReactNode[][] }) {
  const a = useAx();
  const cell = (n: ReactNode, i: number, hd?: boolean) => (
    <View key={i} style={{ flex: flex[i], paddingHorizontal: 3 }}>
      {typeof n === 'string' || typeof n === 'number' ? (
        <Text style={hd ? { fontFamily: w[800], fontSize: 9.9, letterSpacing: 0.4, textTransform: 'uppercase', color: a.rs } : { fontFamily: w[500], fontSize: 12.5, color: a.dark ? '#C3D1E6' : '#334155' }}>{n}</Text>
      ) : (
        n
      )}
    </View>
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: a.line }}>{head.map((h, i) => cell(h, i, true))}</View>
      {rows.map((r, ri) => (
        <View key={ri} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: a.rule }}>
          {r.map((n, i) => cell(n, i))}
        </View>
      ))}
    </View>
  );
}
function Empty({ children }: { children: string }) {
  const a = useAx();
  return <Text style={{ textAlign: 'center', paddingVertical: 30, fontFamily: w[600], fontSize: 13.6, color: a.rs }}>{children}</Text>;
}

/** equipmentDetailCard(dp.equipment_detail, { audience: 'carrier' }) */
function TruckCard({ eq }: { eq: NonNullable<ReturnType<typeof eqDetail>> }) {
  const a = useAx();
  const { x } = useCp();
  const warn = a.dark ? { bg: 'rgba(245,158,11,0.12)', line: 'rgba(245,158,11,0.35)', head: '#FCD9A2', key: '#FCD9A2', dot: '#FBBF24' } : { bg: '#FFFBEB', line: '#FDE68A', head: '#92400E', key: '#78350F', dot: '#B45309' };
  const lab = (t: string) => <Text style={{ fontFamily: w[800], fontSize: 10.6, letterSpacing: 0.85, textTransform: 'uppercase', color: a.dark ? '#8EA2C3' : '#94A3B8' }}>{t}</Text>;
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <GlyphTile name="truck" dark={a.dark} size={32} />
        <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 16, color: a.ink }}>Your truck, as we have it on file</Text>
        {eq.open.length ? (
          <View style={{ borderRadius: 99, borderWidth: 1, paddingVertical: 2, paddingHorizontal: 9, borderColor: a.dark ? 'rgba(251,191,36,0.35)' : '#FDE68A', backgroundColor: a.dark ? 'rgba(217,119,6,0.16)' : '#FEF3C7' }}>
            <Text style={{ fontFamily: w[800], fontSize: 12.2, color: a.dark ? '#FBBF24' : '#92400E' }}>{eq.open.length + ' open question' + (eq.open.length === 1 ? '' : 's')}</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ marginTop: 6, marginBottom: 10, fontFamily: w[500], fontSize: 13.1, lineHeight: 19, color: a.sub }}>This is what we quote brokers from. If anything here is wrong, tell your dispatcher and we will fix it the same day.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, columnGap: 18 }}>
        {eq.facts.map((f) => (
          <View key={f.label} style={{ flexBasis: '45%', flexGrow: 1 }}>
            {lab(f.label)}
            {f.yes === undefined ? (
              <Text style={{ marginTop: 2, fontFamily: w[700], fontSize: 14.7, color: a.ink }}>{f.text}</Text>
            ) : (
              <View style={{ marginTop: 3, alignSelf: 'flex-start', borderRadius: 99, borderWidth: 1, paddingVertical: 2, paddingHorizontal: 9, borderColor: f.yes ? 'rgba(52,211,153,0.35)' : a.line, backgroundColor: f.yes ? 'rgba(22,163,74,0.16)' : a.dark ? 'rgba(148,163,184,0.12)' : '#F1F5F9' }}>
                <Text style={{ fontFamily: w[800], fontSize: 12.2, color: f.yes ? x('ok', '#16a34a') : a.dark ? '#CBD5E1' : '#334155' }}>{f.yes ? 'Yes' : 'No'}</Text>
              </View>
            )}
          </View>
        ))}
      </View>
      {eq.blocks.map((b) => (
        <View key={b.label} style={{ marginTop: 12, borderLeftWidth: 3, borderLeftColor: '#0883F7', backgroundColor: a.dark ? 'rgba(255,255,255,0.04)' : '#F8FAFC', borderTopRightRadius: 10, borderBottomRightRadius: 10, paddingVertical: 9, paddingHorizontal: 13 }}>
          {lab(b.label)}
          <Text style={{ marginTop: 3, fontFamily: w[500], fontSize: 14, lineHeight: 21.7, color: a.ink }}>{b.text}</Text>
        </View>
      ))}
      {eq.open.length ? (
        <View style={{ marginTop: 14, borderRadius: 12, borderWidth: 1, borderColor: warn.line, backgroundColor: warn.bg, paddingVertical: 11, paddingHorizontal: 14 }}>
          <Text style={{ fontFamily: w[800], fontSize: 13.8, color: warn.head }}>We still need these from you</Text>
          <View style={{ marginTop: 7, gap: 6 }}>
            {eq.open.map((q) => (
              <View key={q} style={{ flexDirection: 'row', gap: 9 }}>
                <Text style={{ fontFamily: w[800], color: warn.dot }}>•</Text>
                <Text style={{ flex: 1, fontFamily: w[700], fontSize: 13.8, lineHeight: 20, color: warn.key }}>{q}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ the seven FMCSA tabs (fpanel)
function FmcsaTabs({ D }: { D: Fmcsa }) {
  const a = useAx();
  const { p, x, dark } = useCp();
  const [cur, setCur] = useState(0);
  const link = x('link', '#3b9dff');
  // the strip slides: where tabs sit off screen the edge fades out and a round arrow shows (the Finance tabs' pattern)
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<number[]>([]);
  const [m, setM] = useState({ x: 0, w: 0, cw: 0 });
  const more = { l: m.x > 4, r: m.cw > 0 && m.x + m.w < m.cw - 4 };
  const slide = (dir: 1 | -1) => strip.current?.scrollTo({ x: Math.max(0, Math.min(m.cw - m.w, m.x + dir * m.w * 0.7)), animated: true });
  const pick = (i: number) => {
    setCur(i);
    strip.current?.scrollTo({ x: Math.max(0, (xs.current[i] ?? 0) - 60), animated: true });
  };
  const bg = a.card[1];
  const edge = (side: 'l' | 'r') => (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 1, [side === 'l' ? 'left' : 'right']: -17, width: 64, justifyContent: 'center', alignItems: side === 'l' ? 'flex-start' : 'flex-end', paddingHorizontal: 8 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
        <Grad colors={['transparent', bg, bg]} stops={[0, 0.55, 1]} angle={side === 'l' ? 270 : 90} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={side === 'l' ? 'Earlier tabs' : 'More tabs'}
        hitSlop={8}
        onPress={() => slide(side === 'l' ? -1 : 1)}
        style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine, opacity: pressed ? 0.8 : 1, boxShadow: dark ? undefined : '0px 2px 8px rgba(15,23,42,0.12)' })}>
        <Icon name={side === 'l' ? 'chevL' : 'chevR'} size={16} color={p.ghostInk} sw={2.2} />
      </Pressable>
    </View>
  );
  return (
    <View>
      <View style={{ marginTop: 4, marginBottom: 14 }}>
        <ScrollView
          ref={strip}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onLayout={(e) => {
            const w2 = e.nativeEvent.layout.width;
            setM((o) => (o.w === w2 ? o : { ...o, w: w2 }));
          }}
          onContentSizeChange={(cw) => setM((o) => (o.cw === cw ? o : { ...o, cw }))}
          onScroll={(e) => {
            const x2 = e.nativeEvent.contentOffset.x;
            setM((o) => (Math.abs(o.x - x2) < 2 ? o : { ...o, x: x2 }));
          }}
          style={{ marginHorizontal: -17, borderBottomWidth: 1, borderBottomColor: a.line }}
          contentContainerStyle={{ paddingHorizontal: 13, gap: 2 }}>
          {PTABS.map((t, i) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: i === cur }} onLayout={(e) => (xs.current[i] = e.nativeEvent.layout.x)} onPress={() => pick(i)} style={{ paddingVertical: 11, paddingHorizontal: 13, borderBottomWidth: 2, borderBottomColor: i === cur ? link : 'transparent' }}>
              <Text style={{ fontFamily: w[700], fontSize: 13.4, color: i === cur ? link : a.rs }}>{t}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {more.l ? edge('l') : null}
        {more.r ? edge('r') : null}
      </View>
      <Panel D={D} cur={cur} />
    </View>
  );
}

function Panel({ D, cur }: { D: Fmcsa; cur: number }) {
  const a = useAx();
  const c = D.c;
  const A = agg(D);
  if (cur === 0) {
    const cargo = Object.keys(CARGO)
      .filter((k) => String(c[k] || '').toUpperCase() === 'X')
      .map((k) => CARGO[k]);
    return (
      <View style={{ gap: 12 }}>
        <Box icon="pin" title="Address">
          <Field k="Physical Address" v={(c.phy_street || '') + ', ' + (c.phy_city || '') + ', ' + (c.phy_state || '') + ' ' + (c.phy_zip || '')} />
          <Field last k="Mailing Address" v={(c.carrier_mailing_street || '') + ', ' + (c.carrier_mailing_city || '') + ', ' + (c.carrier_mailing_state || '')} />
        </Box>
        <Box icon="globe" title="Operation">
          <Field k="Inspections recorded in" v={A.states + ' states'} />
          <Field k="Operating status" v={String(c.status_code).toUpperCase() === 'A' ? 'ACTIVE' : 'INACTIVE'} />
          <Field last k="Entity" v={c.classdef} />
        </Box>
        <Box icon="chart" title="Mileage (MCS-150)">
          <Field k="Annual Mileage" v={(c.mcs150_mileage ? Number(c.mcs150_mileage).toLocaleString() : '—') + ' mi'} />
          <Field last k="Reported Year" v={c.mcs150_mileage_year} />
        </Box>
        <Box icon="grid" title="Cargo">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>{cargo.length ? cargo.map((k) => <Chip key={k} label={k} />) : <Chip dim label="Not reported to FMCSA" />}</View>
        </Box>
      </View>
    );
  }
  if (cur === 1) {
    const seen: Record<string, 1> = {};
    const rows: ReactNode[][] = [];
    (D.units || []).forEach((u) => {
      if (u.vin && !seen[u.vin]) {
        seen[u.vin] = 1;
        rows.push([u.unit_type_desc || '', String(vinYear(u.vin)), u.unit_make || '', u.vin]);
      }
    });
    return (
      <View>
        <SecH top={0}>Equipment Summary</SecH>
        <Big items={[[String(j(c.owntract)), 'TRUCKS OWNED'], [String(j(c.trmtruck) + j(c.trptruck)), 'TRUCKS LEASED'], [String(j(c.owntrail)), 'TRAILERS'], [String(j(c.total_drivers)), 'DRIVERS']]} />
        <SecH>Drivers</SecH>
        <Big items={[[String(j(c.total_cdl)), 'CDL'], [String(j(c.total_drivers) - j(c.total_cdl)), 'NON-CDL'], [String(j(c.driver_inter_total)), 'INTERSTATE'], [String(j(c.total_intrastate_drivers)), 'INTRASTATE']]} />
        {rows.length ? (
          <>
            <SecH>Equipment seen in inspections</SecH>
            <Table head={['Type', 'Year', 'Make', 'VIN']} flex={[2.2, 1.1, 2, 3.4]} rows={rows} />
          </>
        ) : null}
      </View>
    );
  }
  if (cur === 2) {
    if (!D.ins.length) return <Empty>No active insurance on FMCSA record.</Empty>;
    return (
      <View style={{ gap: 10 }}>
        <SecH top={0}>{'Insurance policies (' + D.ins.length + ')'}</SecH>
        {D.ins.map((p, i) => (
          <Box key={i} title={'Policy ' + (i + 1) + ' · ' + (p.name_company || '—')}>
            <Field k="Coverage" v={covTxt(p.max_cov_amount)} />
            <Field k="Policy #" v={p.policy_no} />
            <Field k="Effective" v={effTxt(p.effective_date)} />
            <Field last k="Type" v={p.mod_col_3} />
          </Box>
        ))}
      </View>
    );
  }
  if (cur === 3)
    return (
      <View style={{ gap: 12 }}>
        <Box icon="shield" title="Safety">
          <Field k="Safety Rating" v={c.safety_rating || 'Not Rated'} />
          <Field last k="Crash Rate" v={c.recordable_crash_rate || '0.000'} />
        </Box>
        <Box icon="alert" title="Out of Service">
          <Field k="Driver OOS Rate" v={A.drvRate.toFixed(1) + '%'} />
          <Field last k="Vehicle OOS Rate" v={A.vehRate.toFixed(1) + '%'} />
        </Box>
        <SecH top={4}>Violations by BASIC</SecH>
        <Big items={BCATS.map((b) => [String(A.byCat[b].total), b.toUpperCase()] as [string, string])} />
      </View>
    );
  if (cur === 4) {
    if (!D.insp.length) return <Empty>No inspections on record.</Empty>;
    return (
      <View>
        <SecH top={0}>{'Recent Inspections (' + D.insp.length + ')'}</SecH>
        <Table
          head={['Date', 'Level', 'State', 'Violations', 'Status']}
          flex={[2.5, 1.4, 1.1, 2.1, 1.6]}
          rows={D.insp.slice(0, 20).map((r) => [fd(r.insp_date) || '—', (LVL[String(r.insp_level_id)] || 'L' + r.insp_level_id).replace(/ -.*/, ''), r.report_state || '—', String(r.viol_total || '0'), j(r.oos_total) > 0 ? <Pill2 ok={false} label="OOS" /> : <Pill2 ok label="Clean" />])}
        />
      </View>
    );
  }
  if (cur === 5)
    return (
      <View>
        <SecH top={0}>Violation Summary</SecH>
        <Big items={[[String(D.insp.length), 'INSPECTIONS'], [String(A.totalViol), 'VIOLATIONS'], [String(A.vehI), 'VEHICLE INSP']]} />
        <SecH>By BASIC Category</SecH>
        <Table head={['Category', 'Total', 'OOS']} flex={[3, 1, 1]} rows={BCATS.map((b) => [b, String(A.byCat[b].total), A.byCat[b].oos > 0 ? <Pill2 ok={false} label={String(A.byCat[b].oos)} /> : '0'])} />
      </View>
    );
  if (!D.crash.length)
    return (
      <View style={{ borderRadius: 12, padding: 14, backgroundColor: 'rgba(52,211,153,0.1)' }}>
        <Text style={{ fontFamily: w[600], fontSize: 14, color: a.ink }}>✅ No reportable crashes in the last 24 months.</Text>
      </View>
    );
  return (
    <View>
      <SecH top={0}>{'Crashes (' + D.crash.length + ')'}</SecH>
      <Table
        head={['Date', 'State', 'Fatal', 'Injuries', 'Tow']}
        flex={[2.4, 1.2, 1.1, 1.5, 1]}
        rows={D.crash.slice(0, 30).map((r) => [fd(r.report_date) || '—', r.report_state || '—', String(r.fatalities || '0'), String(r.injuries || '0'), String(r.tow_away || '').toUpperCase() === 'Y' ? 'Yes' : 'No'])}
      />
    </View>
  );
}
