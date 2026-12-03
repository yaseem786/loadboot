// Ratings — the native copy of loadHealth() in app/carrier/app.js (:3252): LoadBoot Status tier, the four tiles, the
// Account health gauge, "Submit plan of action" (at-risk / critical only), strikes and staff adjustments, "What to fix
// today", the Performance breakdown (tap an area to open its metrics), the rating card, reviews, Trust profile, Approved
// brokers and "How your score works". Same order, same words, same server calls (cc_account_health, cc_my_rating,
// cc_pocket_trips(200), cc_my_trust_profile, cc_my_approved_partners, cc_pocket_my_strikes).
// Different from the web on purpose (owner: premium, aligned): the Settings/Account card look (one navy icon tile per
// card), line icons instead of the web's emoji (🥉🥈🥇💎 📋 ⚡ 🛡), four equal metric tiles, the gauge centred above its text.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { Glyph, GlyphTile } from '@/components/glyph';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { useCarrier } from '@/lib/carrier';
import { allCached, hydrate, keepLocal, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { ABtn, ACard, APill, ARs, useAx } from '@/screens/account/kit';
import { tones, useCp, w } from '@/theme/cp';

const HEALTH: [string, Record<string, unknown>] = ['cc_account_health', { p_org: null }];
const TRIPS: [string, Record<string, unknown>] = ['cc_pocket_trips', { p_limit: 200 }];
const READS: [string, Record<string, unknown>?][] = [HEALTH, ['cc_my_rating'], TRIPS, ['cc_my_trust_profile'], ['cc_my_approved_partners'], ['cc_pocket_my_strikes']];

export default function Ratings() {
  const [ready, setReady] = useState(() => allCached(READS));
  const [err, setErr] = useState('');
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);

  const load = async (quiet: boolean) => {
    await hydrate();
    if (quiet && allCached(READS)) setReady(true); // kept answers: draw at once, refresh quietly
    // the page stands on cc_account_health (the web shows only an error card + Retry when it fails); the rest is per card
    const [h] = await Promise.all([rpcCached(HEALTH[0], HEALTH[1]).then(() => '', (e) => (e && e.message) || 'Could not load account health.'), warm(READS)]);
    setErr(peekRpc(HEALTH[0], HEALTH[1]) === undefined ? h : '');
    setReady(true);
    setPulling(false);
    setRound((n) => n + 1);
  };
  useEffect(() => {
    load(true);
  }, []);

  if (!ready)
    return (
      <View style={{ paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <SkelCard lines={2} tall={8} />
        <SkelCard lines={1} tall={60} />
        <SkelCard lines={3} tall={130} />
        <SkelCard lines={3} />
      </View>
    );
  if (err)
    return (
      <View style={{ paddingTop: 3, paddingHorizontal: 14 }}>
        <ACard>
          <ARs>{err}</ARs>
          <ABtn
            title="Retry"
            style={{ marginTop: 8 }}
            onPress={() => {
              setReady(false);
              setErr('');
              load(false);
            }}
          />
        </ACard>
      </View>
    );
  return (
    <FadeIn style={{ flex: 1 }}>
      <Page
        round={round}
        pulling={pulling}
        onPull={() => {
          setPulling(true);
          load(false);
        }}
      />
    </FadeIn>
  );
}

const fixDest = (label: string): [string, string] => {
  const t = (label || '').toLowerCase();
  if (/doc|insur|authorit|complian|coi|w-?9|agreement|bond|expir/.test(t)) return ['documents', 'Fix documents'];
  if (/dispute|invoice|fee|payment|settle|bank|payout/.test(t)) return ['finance', 'Open finance'];
  if (/on-?time|deliver|trip|dwell|late|pod/.test(t)) return ['trips', 'View trips'];
  if (/prefer|match|engage|profile|rate/.test(t)) return ['account', 'Update account'];
  return ['documents', 'Resolve'];
};
const GMETA: Record<string, { ic: string; blurb: string }> = {
  reliability: { ic: 'truck', blurb: 'On-time deliveries (20) and cancellations (15)' },
  communication: { ic: 'bell', blurb: 'Tracking, check-ins and responsiveness' },
  compliance: { ic: 'doc', blurb: 'Documents, authority and insurance' },
  conduct: { ic: 'shield', blurb: 'Warnings issued by LoadBoot staff' },
  financial: { ic: 'wallet', blurb: 'Dispatch fees and platform dues' },
};
const stars = (n: number) => {
  const f = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return '★'.repeat(f) + '☆'.repeat(5 - f);
};
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString() : '');

function Page({ round, pulling, onPull }: { round: number; pulling: boolean; onPull: () => void }) {
  const a = useAx();
  const { x, dark } = useCp();
  const { go } = useCarrier();
  const TONE = tones(x);
  const ok = x('ok', '#34d399');
  const gold = x('gold', '#fbbf24');
  const danger = x('danger', '#f87171');
  const link = x('link', '#3b9dff');
  const warn = x('warn', '#fb923c');

  const pick = () => ({
    ah: (peekRpc(HEALTH[0], HEALTH[1]) || {}) as Record<string, any>,
    mr: (peekRpc('cc_my_rating') ?? null) as Record<string, any> | null,
    trips: (peekRpc(TRIPS[0], TRIPS[1]) || []) as any[],
    tp: (peekRpc('cc_my_trust_profile') ?? null) as Record<string, any> | null,
    np: (peekRpc('cc_my_approved_partners') ?? null) as Record<string, any> | null,
    ms: (peekRpc('cc_pocket_my_strikes') ?? null) as Record<string, any> | null,
  });
  const [d, setD] = useState(pick);
  useEffect(() => setD(pick()), [round]);
  const { ah, mr, trips, tp, np, ms } = d;

  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [actionsY, setActionsY] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // ---- LoadBoot Status tier (real delivered count + trust on-time %)
  const done = (trips || []).filter((t) => t.status === 'delivered' || t.status === 'invoiced').length;
  const ot = tp && tp.on_time_pct != null ? Number(tp.on_time_pct) : null;
  const TIERS: [string, number, string][] = [['Bronze', 0, '#B45309'], ['Silver', 5, x('ink3', '#94a3b8')], ['Gold', 20, x('gold', '#f59e0b')], ['Platinum', 50, x('link', '#7cc0ff')]];
  let ti = 0;
  TIERS.forEach((t, i) => {
    if (done >= t[1] && (i < 2 || ot == null || ot >= (i === 2 ? 90 : 95))) ti = i;
  });
  const cur = TIERS[ti];
  const nxt = TIERS[ti + 1] || null;
  const pct = nxt ? Math.min(100, Math.round((done / nxt[1]) * 100)) : 100;

  // ---- account health
  const score = Number(ah.score || 0);
  const tone = TONE[ah.tier === 'healthy' ? 'success' : ah.tier === 'building' ? 'info' : ah.tier === 'at_risk' ? 'warning' : 'urgent'];
  const ded: any[] = Array.isArray(ah.deductions) ? ah.deductions : [];
  const lost = ded.reduce((s, q) => s + (Number(q.deducted) || 0), 0);
  const grps: any[] = Array.isArray(ah.groups) ? ah.groups : [];
  const tierName = String(ah.tier || 'unknown').replace(/_/g, ' ');

  // ---- trust profile
  const rated = !!tp && tp.rating != null && tp.rating_state !== 'new';
  const tpRating = Number((tp && tp.rating) || 0);
  const docsOk = !!tp && tp.docs_required > 0 && tp.docs_verified === tp.docs_required;
  const need = (tp && tp.ratings_needed) || 3;

  // ---- strikes / adjustments
  const sts: any[] = (ms && ms.strikes) || [];
  const adjs: any[] = (ms && ms.adjustments) || [];
  const dleft = (iso: string) => {
    const dd = Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
    return dd > 0 ? dd + ' days left' : 'expiring';
  };

  const avg = mr && mr.avg != null ? Number(mr.avg) : null;
  const ps: any[] = (np && np.partners) || [];

  const poa = () => {
    // the web keeps this in sessionStorage 'lb:poa:ctx' for the reinstatement page; the native page reads it the same way
    keepLocal('poa_ctx', {
      tier: ah.tier,
      score,
      factors: ded
        .slice()
        .sort((p, q) => (Number(q.deducted) || 0) - (Number(p.deducted) || 0))
        .slice(0, 4)
        .map((q) => ({ label: q.label || q.key || '', lost: Number(q.deducted) || 0 })),
    });
    go('reinstate');
  };

  const rule = dark ? 'rgba(255,255,255,0.08)' : '#EAF0F7';
  const track = dark ? 'rgba(148,163,184,0.2)' : '#E2E8F0';

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroller} refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
        {/* LoadBoot Status */}
        <ACard line={cur[2] + '55'}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', boxShadow: `0px 8px 18px -9px ${cur[2]}` }}>
              <Grad colors={[cur[2], dark ? '#102140' : '#0A1830']} angle={155} />
              <Glyph name="medal" size={23} color="#FFFFFF" accent="#FFFFFF" sw={1.8} fill={0.35} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: a.ink }}>LoadBoot Status: {cur[0]}</Text>
              <ARs>{done + ' delivered' + (ot != null ? ' · ' + ot + '% on-time' : '') + (nxt ? ' — ' + Math.max(0, nxt[1] - done) + ' more to ' + nxt[0] : ' — top tier')}</ARs>
            </View>
          </View>
          {nxt ? (
            <View style={{ height: 6, borderRadius: 99, backgroundColor: track, marginTop: 12, overflow: 'hidden' }}>
              <View style={{ height: 6, borderRadius: 99, width: `${pct}%`, backgroundColor: cur[2] }} />
            </View>
          ) : null}
          <ARs style={{ marginTop: 9 }}>Higher tiers rank you higher in broker matching and direct-offer targeting — built purely from your real delivered record.</ARs>
        </ACard>

        {/* the four tiles */}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 13 }}>
          <Tile v={String(score)} l="Health score" c={tone.c} />
          <Tile v={tierName === 'unknown' ? '—' : tierName} l="Standing" c={a.ink} cap />
          <Tile v={'-' + lost} l="Points lost" c={lost ? gold : ok} />
          <Tile v={String(ded.length)} l="Open issues" c={ded.length ? danger : ok} onPress={() => scroller.current?.scrollTo({ y: Math.max(0, actionsY - 8), animated: true })} />
        </View>

        {/* Account health */}
        <ACard icon="shield" title="Account health" sub="Live — recalculated every time you open this" accent={tone.c}>
          <View style={{ alignItems: 'center', marginTop: 2 }}>
            <Gauge score={score} color={tone.c} track={track} ink={a.sub} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 12 }}>
            <View style={{ borderRadius: 99, paddingVertical: 5, paddingHorizontal: 13, backgroundColor: tone.bg }}>
              <Text style={{ fontFamily: w[800], fontSize: 13, letterSpacing: 0.4, color: tone.c }}>{tierName.toUpperCase()}</Text>
            </View>
          </View>
          <Text style={{ marginTop: 10, textAlign: 'center', fontFamily: w[700], fontSize: 14.5, lineHeight: 21, color: a.rt }}>
            {ah.grace
              ? 'You are in the new-carrier Building period — we watch performance but nothing counts against you yet. Complete your documents to start strong.'
              : ded.length
                ? ded.length + ' item(s) need attention — fixing them raises your score and your load offers.'
                : 'Perfect standing — you get first pick of the best-paying loads. Keep it up!'}
          </Text>
          <ARs style={{ marginTop: 8 }}>{ah.basis || 'Score = 100 minus deductions for compliance gaps, late deliveries, disputes and missing documents.'}</ARs>
        </ACard>

        {/* plan of action (at-risk / critical) */}
        {ah.tier === 'at_risk' || ah.tier === 'critical' ? (
          <ACard icon="clipboard" title="Answer for this drop — submit a plan of action" line="rgba(217,119,6,0.4)">
            <ARs>{'Your score is in the ' + (ah.tier === 'critical' ? 'critical' : 'at-risk') + ' zone. Per LoadBoot policy, tell us what caused it, what you fixed, and how you’ll prevent it — our team reviews it within 24 hours and it is kept on your record.'}</ARs>
            <ABtn big title="Submit plan of action →" onPress={poa} style={{ marginTop: 12 }} />
          </ACard>
        ) : null}

        {/* strikes + staff adjustments */}
        {sts.length || adjs.length ? (
          <ACard icon="bolt" title="What exactly is hitting your score" sub="Every strike and staff adjustment, item by item — with its exact points, expiry and the way out.">
            {sts.map((v, i) => {
              const sv = String(v.severity || 'warning');
              const col = v.resolved ? ok : sv === 'critical' ? danger : sv === 'violation' ? warn : gold;
              return (
                <Line key={'s' + i} color={col} rule={rule}>
                  <Text style={{ fontFamily: w[800], fontSize: 13, lineHeight: 19, color: col }}>{(v.resolved ? '✓ RESOLVED — ' : '') + sv.toUpperCase() + ' · −' + v.points + ' points'}</Text>
                  <ARs style={{ fontSize: 11.5 }}>{day(v.at) + (v.resolved ? '' : ' · auto-expires ' + day(v.expires) + ' (' + dleft(v.expires) + ')')}</ARs>
                  {v.note ? <ARs style={{ marginTop: 3 }}>{v.note}</ARs> : null}
                  {v.resolved ? null : <ARs style={{ marginTop: 3, color: link }}>↳ Way out: fix the cited issue and keep clean — it auto-expires on the date above, or LoadBoot resolves it early once corrected.</ARs>}
                </Line>
              );
            })}
            {adjs.map((q, i) => {
              const col = q.points > 0 ? ok : danger;
              return (
                <Line key={'a' + i} color={col} rule={rule}>
                  <Text style={{ fontFamily: w[800], fontSize: 13, lineHeight: 19, color: col }}>{'STAFF ADJUSTMENT · ' + (q.points > 0 ? '+' : '') + q.points + ' points — ' + (q.factor || 'account')}</Text>
                  <ARs style={{ fontSize: 11.5 }}>{day(q.at) + (q.expires ? ' · expires ' + day(q.expires) : '')}</ARs>
                  {q.reason ? <ARs style={{ marginTop: 3 }}>{q.reason}</ARs> : null}
                  {q.fix ? <ARs style={{ marginTop: 3, color: link }}>{'↳ How to fix: ' + q.fix}</ARs> : null}
                </Line>
              );
            })}
          </ACard>
        ) : null}

        {/* What to fix today */}
        <ACard icon="wrench" title="What to fix today" sub={ded.length ? 'Do these and you get ' + lost + ' points back' : 'Nothing to fix — you are all good'} onLayout={setActionsY}>
          {ded.length ? (
            ded.map((q, i) => {
              const dest = fixDest(q.label);
              return (
                <Line key={i} color={tone.c} rule={rule}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <Text style={{ flex: 1, fontFamily: w[700], fontSize: 14.4, lineHeight: 21, color: a.rt }}>{q.label}</Text>
                    <Text style={{ fontFamily: w[800], fontSize: 15, lineHeight: 21, color: tone.c }}>{'-' + q.deducted}</Text>
                  </View>
                  {q.basis ? <ARs>{q.basis}</ARs> : null}
                  {q.improve ? <ARs style={{ marginTop: 3, color: link }}>{'↳ ' + q.improve}</ARs> : null}
                  <ABtn title={dest[1]} onPress={() => go(dest[0])} style={{ marginTop: 9 }} />
                </Line>
              );
            })
          ) : (
            <ARs>No deductions. Every requirement is met — keep documents current and deliveries on time to stay here.</ARs>
          )}
        </ACard>

        {/* Performance breakdown */}
        {grps.length ? (
          <ACard icon="chart" title="Performance breakdown" sub="Tap any area to see each metric — like it appears to our dispatch team">
            <View style={{ flexDirection: 'row', marginTop: -4, marginBottom: 10 }}>
              <APill tone="blue" label={(ah.window_days || 180) + '-day rolling window'} />
            </View>
            {ah.grace ? (
              <View style={{ marginBottom: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(8,131,247,0.25)', backgroundColor: 'rgba(8,131,247,0.10)' }}>
                <Text style={{ fontFamily: w[600], fontSize: 13, lineHeight: 19, color: dark ? '#93C5FD' : '#1D5FA8' }}>Building period — you are new here. We watch these numbers but nothing counts against you until 5 delivered loads or 30 days. Use this time to learn the targets below.</Text>
              </View>
            ) : null}
            <View style={{ gap: 10 }}>
              {grps.map((gp) => {
                const wt = Number(gp.weight) || 0;
                const earned = Number(gp.earned) || 0;
                const pw = wt ? Math.round((earned / wt) * 100) : 100;
                const gc = pw >= 100 ? ok : pw >= 60 ? gold : danger;
                const gbg = pw >= 100 ? 'rgba(34,197,94,0.12)' : pw >= 60 ? 'rgba(245,158,11,0.12)' : 'rgba(239,68,68,0.12)';
                const meta = GMETA[gp.key] || { ic: 'chart', blurb: '' };
                const items: any[] = Array.isArray(gp.items) ? gp.items : [];
                const isOpen = !!open[gp.key];
                return (
                  <Pressable
                    key={gp.key}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    onPress={() => setOpen((o) => ({ ...o, [gp.key]: !o[gp.key] }))}
                    style={({ pressed }) => ({ borderWidth: 1, borderColor: isOpen ? gc : rule, borderRadius: 16, padding: 14, opacity: pressed ? 0.92 : 1 })}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <GlyphTile name={meta.ic} dark={dark} size={36} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: w[800], fontSize: 14.5, lineHeight: 20, color: a.rt }}>{gp.label || gp.key}</Text>
                        <ARs style={{ marginTop: 0 }}>{meta.blurb}</ARs>
                      </View>
                      <View style={{ transform: [{ rotate: isOpen ? '-90deg' : '90deg' }] }}>
                        <Glyph name="chevron" size={16} color={a.sub} sw={2.2} />
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 12 }}>
                      <Text style={{ fontFamily: w[800], fontSize: 26, lineHeight: 30, color: gc }}>{String(earned)}</Text>
                      <Text style={{ fontFamily: w[700], fontSize: 12.5, color: a.sub }}>{'/ ' + wt + ' pts'}</Text>
                      <View style={{ marginLeft: 'auto', alignSelf: 'center', borderRadius: 99, paddingVertical: 3, paddingHorizontal: 10, backgroundColor: gbg }}>
                        <Text style={{ fontFamily: w[800], fontSize: 11, color: gc }}>{pw >= 100 ? 'Excellent' : pw >= 60 ? 'Attention' : 'At risk'}</Text>
                      </View>
                    </View>
                    <View style={{ height: 7, borderRadius: 99, backgroundColor: track, overflow: 'hidden', marginTop: 9 }}>
                      <View style={{ height: 7, borderRadius: 99, width: `${Math.max(3, Math.min(100, pw))}%`, backgroundColor: gc }} />
                    </View>
                    {isOpen ? (
                      <View style={{ gap: 10, marginTop: 12 }}>
                        {items.map((it, j) => {
                          const dd = Number(it.deducted) || 0;
                          const ic = dd > 0 ? danger : it.state === 'review' ? gold : ok;
                          const [pl, pbg] = dd > 0 ? ['−' + dd + ' pts', 'rgba(239,68,68,0.14)'] : it.state === 'review' ? ['⏳ in review · no penalty', 'rgba(245,158,11,0.14)'] : ['✓ on target', 'rgba(34,197,94,0.14)'];
                          return (
                            <View key={j} style={{ borderWidth: 1, borderColor: rule, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 13, backgroundColor: dark ? 'rgba(255,255,255,0.02)' : '#FAFCFF' }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={{ flex: 1, fontFamily: w[800], fontSize: 13.5, lineHeight: 19, color: a.rt }}>{it.label || ''}</Text>
                                <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 9, backgroundColor: pbg }}>
                                  <Text style={{ fontFamily: w[800], fontSize: 10.5, color: ic }}>{pl}</Text>
                                </View>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                                <Text style={{ fontFamily: w[800], fontSize: 21, lineHeight: 26, color: ic }}>{String(it.value ?? '—')}</Text>
                                <Text style={{ fontFamily: w[700], fontSize: 12, color: a.sub }}>{'target ' + (it.target || '—')}</Text>
                              </View>
                              {it.basis ? <ARs style={{ marginTop: 6 }}>{it.basis}</ARs> : null}
                              {it.improve ? <ARs style={{ marginTop: 5, color: link }}>{'↳ ' + it.improve}</ARs> : null}
                            </View>
                          );
                        })}
                        {Number(gp.expiring_soon) > 0 ? (
                          <View style={{ borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 13, backgroundColor: 'rgba(245,158,11,0.10)' }}>
                            <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 18.5, color: gold }}>{'⚠ ' + gp.expiring_soon + ' document(s) expiring within 30 days — replace them early so no points are lost.'}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ACard>
        ) : null}

        {/* rating summary */}
        {mr ? (
          <ACard icon="star" title={avg == null ? 'No ratings yet' : avg >= 4.7 ? 'Excellent' : avg >= 4.2 ? 'Great' : avg >= 3.5 ? 'Good' : 'Needs work'}>
            {avg != null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 20, letterSpacing: 2, color: '#F97316' }}>{stars(avg)}</Text>
                <Text style={{ fontFamily: w[800], fontSize: 17, color: a.ink }}>{String(avg)}</Text>
              </View>
            ) : (
              <ARs>Ratings come from brokers and shippers after delivered trips.</ARs>
            )}
            {avg != null ? <Bar label="Average rating" value={String(avg) + ' / 5'} pct={(avg / 5) * 100} color="#F97316" track={track} ink={a.ink} /> : null}
            <Bar label="Trips completed" value={String(mr.trips_completed || 0)} pct={Math.min(100, (mr.trips_completed || 0) * 4)} color="#0883F7" track={track} ink={a.ink} />
            {mr.on_time_pct != null ? <Bar label="On-time delivery" value={mr.on_time_pct + '%'} pct={Number(mr.on_time_pct)} color="#16A34A" track={track} ink={a.ink} /> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Tile v={String(mr.count || 0)} l="reviews" c={a.ink} flat />
              <Tile v={String(mr.trips_completed || 0)} l="trips" c={a.ink} flat />
              <Tile v={String(mr.to_rate || 0)} l="to rate" c={a.ink} flat />
            </View>
            {(mr.to_rate || 0) > 0 ? <ABtn big title="Rate your recent trips →" onPress={() => go('trips')} style={{ marginTop: 12 }} /> : null}
          </ACard>
        ) : null}

        {/* reviews */}
        {mr && mr.reviews && mr.reviews.length ? (
          <ACard icon="chat" title={String(mr.count || mr.reviews.length) + ' reviews'} sub="From brokers & shippers on your delivered trips">
            {mr.reviews.map((r: any, i: number) => (
              <View key={i} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: rule }}>
                <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>
                  <Text style={{ fontSize: 13, letterSpacing: 2, color: '#F97316' }}>{stars(r.stars)}</Text>
                  {'  ' + (r.comment || '')}
                </Text>
                <ARs>{'by ' + (r.by || '') + ' · ' + String(r.at || '').slice(0, 10)}</ARs>
              </View>
            ))}
          </ACard>
        ) : null}

        {/* Trust profile */}
        {tp && tp.exists ? (
          <ACard icon="shield" title="Trust profile" sub="What brokers & shippers see about you">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <APill tone={tp.verified ? 'green' : 'gray'} label={tp.verified ? '✓ ' + tp.verified_label : 'Not yet verified'} />
              {rated ? <Text style={{ fontSize: 19, letterSpacing: 3, color: gold }}>{stars(tpRating)}</Text> : null}
              {rated ? (
                <Text style={{ fontFamily: w[800], fontSize: 13.5, color: a.ink }}>{tpRating.toFixed(1) + ' / 5 · ' + (tp.ratings_count || 0) + ' rating' + (tp.ratings_count === 1 ? '' : 's')}</Text>
              ) : (
                <View style={{ borderRadius: 99, paddingVertical: 4, paddingHorizontal: 10, backgroundColor: dark ? 'rgba(99,102,241,0.18)' : '#EEF2FF' }}>
                  <Text style={{ fontFamily: w[800], fontSize: 11, color: dark ? '#A5B4FC' : '#3730A3' }}>New · no rating yet</Text>
                </View>
              )}
            </View>
            {rated ? null : <ARs style={{ marginTop: 6 }}>{'Brokers see "New", not a low score. Your star rating appears once ' + need + ' more delivered load' + (need === 1 ? ' has' : 's have') + ' been rated — until then nothing here counts against you.'}</ARs>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <Tile v={String(tp.trust_score || 0) + '/' + (tp.score_max || 100)} l="Trust score" c={link} half />
              <Tile v={(tp.docs_verified || 0) + '/' + (tp.docs_required || 0)} l="Docs verified" c={docsOk ? ok : gold} half />
              {tp.on_time_pct != null ? <Tile v={tp.on_time_pct + '%'} l="On-time" c={tp.on_time_pct >= 90 ? ok : gold} half /> : <Tile v={String(tp.deliveries || 0)} l="Deliveries" c={link} half />}
              <Tile v={(tp.tenure_months || 0) + ' mo'} l="Member" c={dark ? '#C4B5FD' : '#7C3AED'} half />
            </View>
            <ARs style={{ marginTop: 10 }}>{tp.verified ? 'You carry a verified badge — brokers can trust and book you faster.' : 'Get verified by completing your documents (see actions above). Verified accounts win more, better-paying loads.'}</ARs>
          </ACard>
        ) : null}

        {/* Approved brokers */}
        {np ? (
          <ACard icon="users" title="Approved brokers" sub={ps.length ? ps.length + ' in your network' : 'Your network'}>
            {ps.length ? (
              ps.map((pp, i) => {
                const vc = pp.verified ? ok : x('ink3', '#9fb0ca');
                const st = pp.rating != null && pp.rating_state !== 'new' ? stars(pp.rating) : 'New';
                return (
                  <Line key={i} color={vc} rule={rule}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontFamily: w[700], fontSize: 14.4, lineHeight: 21, color: a.rt }}>{'Broker ' + (pp.ref || '—') + (pp.verified ? ' ✓' : '')}</Text>
                        <ARs>{[pp.deals + ' approved load(s)', pp.trust_score != null ? 'Trust ' + pp.trust_score + '/100' : null, st].filter(Boolean).join(' · ')}</ARs>
                      </View>
                      <APill tone={pp.verified ? 'green' : 'gray'} label={pp.verified ? 'Verified' : 'Unverified'} />
                    </View>
                  </Line>
                );
              })
            ) : (
              <ARs>No approved brokers yet. When a broker approves your booking request they appear here — keep working with trusted partners through LoadBoot. Identities stay private.</ARs>
            )}
          </ACard>
        ) : null}

        {/* How your score works */}
        <ACard icon="info" title="How your score works">
          <ARs style={{ lineHeight: 19.5 }}>
            Your account starts at 100. Points come off for expired or missing compliance documents, late deliveries, open disputes, and incomplete dispatch preferences. A higher score means our AI Pilot and dispatchers surface the best-paying loads to you first — the same way a top-rated seller gets more buyers. Fix the items above to climb back to Healthy.
          </ARs>
        </ACard>
      </ScrollView>
    </View>
  );
}

/** the health ring: score of 100, drawn as an arc */
function Gauge({ score, color, track, ink }: { score: number; color: string; track: string; ink: string }) {
  const size = 140;
  const sw = 15;
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const s = Math.max(0, Math.min(100, score));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={sw} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" strokeDasharray={`${(c * s) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ fontFamily: w[800], fontSize: 40, lineHeight: 44, color }}>{String(score)}</Text>
      <Text style={{ fontFamily: w[600], fontSize: 12, color: ink }}>of 100</Text>
    </View>
  );
}

/** one equal metric tile (value + small capital label); `half` = two per row, `flat` = inside a card */
function Tile({ v, l, c, onPress, cap, half, flat }: { v: string; l: string; c: string; onPress?: () => void; cap?: boolean; half?: boolean; flat?: boolean }) {
  const { dark } = useCp();
  const body = (
    <>
      {dark && !flat ? <Grad colors={['rgba(23,35,62,0.92)', 'rgba(16,26,46,0.92)']} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ alignSelf: 'stretch', textAlign: 'center', fontFamily: w[800], fontSize: 17.6, lineHeight: 26, letterSpacing: -0.3, color: c, textTransform: cap ? 'capitalize' : 'none' }}>
        {v}
      </Text>
      <Text numberOfLines={2} style={{ alignSelf: 'stretch', textAlign: 'center', marginTop: 3, fontFamily: w[700], fontSize: 9.6, lineHeight: 13, letterSpacing: 0.4, textTransform: 'uppercase', color: dark ? '#8EA2C3' : '#5F6B7A' }}>
        {l}
      </Text>
    </>
  );
  const box = {
    flexGrow: 1,
    flexBasis: half ? ('46%' as const) : 0,
    minWidth: 0,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingVertical: 13,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: dark ? 'rgba(255,255,255,0.12)' : '#EAF0F7',
    backgroundColor: flat ? (dark ? 'rgba(255,255,255,0.03)' : '#FAFCFF') : dark ? undefined : '#FFFFFF',
    overflow: 'hidden' as const,
    boxShadow: flat ? undefined : '0px 12px 26px -16px rgba(2,12,30,0.4)',
  };
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={l + ' ' + v} onPress={onPress} style={({ pressed }) => [box, { opacity: pressed ? 0.85 : 1 }]}>
      {body}
    </Pressable>
  ) : (
    <View style={box}>{body}</View>
  );
}

/** a row with a coloured bar down its left edge (the web's border-left:4px rows) */
function Line({ color, rule, children }: { color: string; rule: string; children: ReactNode }) {
  return <View style={{ marginTop: 8, borderWidth: 1, borderColor: rule, borderLeftWidth: 4, borderLeftColor: color, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>{children}</View>;
}

/** _bar() — a long bar with "Label: value" under it */
function Bar({ label, value, pct, color, track, ink }: { label: string; value: string; pct: number; color: string; track: string; ink: string }) {
  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ height: 10, borderRadius: 99, backgroundColor: track, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${Math.max(3, Math.min(100, pct))}%`, borderRadius: 99, backgroundColor: color }} />
      </View>
      <Text style={{ marginTop: 6, fontFamily: w[800], fontSize: 14, color: ink }}>
        {label + ': '}
        <Text style={{ fontFamily: w[700] }}>{value}</Text>
      </Text>
    </View>
  );
}
