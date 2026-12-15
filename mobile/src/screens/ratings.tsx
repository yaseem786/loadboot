// Account Health — the native copy of loadHealth() in app/carrier/app.js (bl_health_0704). One server call,
// cc_my_account_health, builds the page: preview notice (until the published policy is in effect), status banner, the
// 0-1000 rating bar, Action needed (buttons sent by the server), the ladder, then folding panels - policy compliance,
// performance (five metrics, weakest first), compliance & documents - and the rating card, reviews, Trust profile,
// Approved brokers, History and Policy & definitions. Same order, same words as the web. cc_my_rating,
// cc_my_trust_profile and cc_my_approved_partners still feed their own cards. The old 0-100 score, its gauge, the
// tiles, the breakdown, strikes and "How your score works" went with the old engine.
// Different from the web on purpose (owner: premium, aligned): the Settings/Account card look and line icons.
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Grad } from '@/components/cp';
import { Glyph } from '@/components/glyph';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { useCarrier } from '@/lib/carrier';
import { allCached, hydrate, keepLocal, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { ABtn, ACard, APill, ARs, useAx } from '@/screens/account/kit';
import { useCp, w } from '@/theme/cp';

const HEALTH: [string, Record<string, unknown>] = ['cc_my_account_health', { p_org: null }];
const READS: [string, Record<string, unknown>?][] = [HEALTH, ['cc_my_rating'], ['cc_my_trust_profile'], ['cc_my_approved_partners']];

export default function Ratings() {
  const [ready, setReady] = useState(() => allCached(READS));
  const [err, setErr] = useState('');
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);

  const load = async (quiet: boolean) => {
    await hydrate();
    if (quiet && allCached(READS)) setReady(true); // kept answers: draw at once, refresh quietly
    // the page stands on cc_my_account_health (the web shows only an error card + Retry when it fails); the rest is per card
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

const dOf = (s?: string) => (s ? new Date(String(s).length === 10 ? s + 'T12:00:00' : s) : null);
const fmtD = (s?: string) => {
  const d = dOf(s);
  return d ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
};
const daysTo = (s?: string) => {
  const d = dOf(s);
  return d ? Math.ceil((d.getTime() - Date.now()) / 864e5) : null;
};
const stars = (n: number) => {
  const f = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return '★'.repeat(f) + '☆'.repeat(5 - f);
};
// the 0-1000 bar is drawn piecewise (0-100 red 20%, 100-200 amber 20%, 200-1000 green 60%) so the two lines that matter are readable
const pos = (v: number) => (v <= 100 ? (v / 100) * 20 : v <= 200 ? 20 + ((v - 100) / 100) * 20 : 40 + (Math.min(800, v - 200) / 800) * 60);
const CAT: Record<string, string> = { fraud_identity: 'Fraud & identity', cargo_security: 'Cargo security', safety_conduct: 'Safety & threats', load_integrity: 'Load integrity', cargo_claims: 'Cargo claims', professional_conduct: 'Professional conduct', performance: 'Performance targets', documents: 'Paperwork & profile' };
const POLICY_URL = 'https://loadboot.com/carrier-health-policy.html';

function Page({ round, pulling, onPull }: { round: number; pulling: boolean; onPull: () => void }) {
  const a = useAx();
  const { x, dark } = useCp();
  const { go } = useCarrier();
  const ok = x('ok', '#34d399');
  const gold = x('gold', '#fbbf24');
  const danger = x('danger', '#f87171');
  const link = x('link', '#3b9dff');
  const warn = x('warn', '#fb923c');
  const okBg = 'rgba(34,197,94,0.12)';
  const amBg = 'rgba(245,158,11,0.13)';
  const rdBg = 'rgba(239,68,68,0.13)';

  const pick = () => ({
    ah: (peekRpc(HEALTH[0], HEALTH[1]) || {}) as Record<string, any>,
    mr: (peekRpc('cc_my_rating') ?? null) as Record<string, any> | null,
    tp: (peekRpc('cc_my_trust_profile') ?? null) as Record<string, any> | null,
    np: (peekRpc('cc_my_approved_partners') ?? null) as Record<string, any> | null,
  });
  const [d, setD] = useState(pick);
  useEffect(() => setD(pick()), [round]);
  const { ah, mr, tp, np } = d;
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // ---- account health (cc_my_account_health: the server builds every number and every button)
  const BT: Record<string, [string, string, string]> = { healthy: ['Healthy', ok, okBg], at_risk: ['At risk', gold, amBg], critical: ['Critical', danger, rdBg] };
  const band = BT[ah.band] || BT.healthy;
  const LVC: Record<string, [string, string]> = { healthy: [ok, okBg], heads_up: [gold, amBg], warning: [gold, amBg], cure: [gold, amBg] };
  const lvc = LVC[ah.level] || [danger, rdBg];
  const rating = Number(ah.rating || 0);
  const SEV: Record<string, [string, string]> = { critical: ['Critical', danger], high: ['High', warn], medium: ['Medium', gold], low: ['Low', link] };
  const items: any[] = Array.isArray(ah.items) ? ah.items : [];
  const metrics: any[] = Array.isArray(ah.metrics) ? ah.metrics : [];
  const holds: any[] = Array.isArray(ah.holds) ? ah.holds : [];
  const ladder: any[] = Array.isArray(ah.ladder) ? ah.ladder : [];
  const rw: Record<string, any> | null = ah.rewards || null;
  const tc: Record<string, any> = (rw && rw.top_carrier) || {};
  const pr: Record<string, any> = (rw && rw.protected) || {};
  const rwState = (earned: boolean, paused: boolean) =>
    earned ? (paused ? <Pill label="Paused" c={gold} bg={amBg} /> : <Pill label="Earned" c={ok} bg={okBg} />) : <Pill label="In progress" c={link} bg="rgba(96,165,250,0.14)" />;
  const docs: any[] = Array.isArray(ah.documents) ? ah.documents : [];
  const policy: any[] = Array.isArray(ah.policy) ? ah.policy : [];
  const hist: any[] = Array.isArray(ah.history) ? ah.history : [];
  const evs: any[] = Array.isArray(ah.events) ? ah.events : [];
  const m = ah.math || {};
  const fc = ah.forecast;
  const nd = ah.next_deadline;
  const ndDays = nd ? daysTo(nd.date) : null;
  const curIdx = Math.max(0, ladder.findIndex((s) => s.key === (ah.level === 'critical_hold' ? 'suspended' : ah.level)));
  const cats: string[] = [];
  policy.forEach((p) => {
    if (p.category !== 'hold' && !cats.includes(p.category)) cats.push(p.category);
  });
  const ST: Record<string, [string, string, string]> = { green: ['On target', ok, okBg], amber: ['Below target', gold, amBg], red: ['Below the floor', danger, rdBg] };
  const graded = metrics.filter((q) => ST[q.state]);
  const docBad = docs.filter((q) => q.status !== 'valid').length;
  const fm: any = ah.fmcsa || null;
  const fmRows: [string, string][] = fm
    ? ([
        ['Legal name', (fm.legal_name || '—') + (fm.dba_name ? ' (DBA ' + fm.dba_name + ')' : '')],
        ['USDOT · MC', (fm.dot || '—') + ' · ' + (fm.mc ? 'MC ' + String(fm.mc).replace(/^MC/i, '') : '—')],
        ['Authority', String(fm.authority || fm.registration || '—').replace(/_/g, ' ')],
        ['Safety rating', fm.safety_rating && fm.safety_rating !== 'none' ? String(fm.safety_rating) : 'Not rated'],
        fm.out_of_service ? ['Out of service', 'Yes — FMCSA shows an out-of-service order'] : null,
        fm.registered_since ? ['Registered since', fmtD(fm.registered_since)] : null,
        fm.power_units != null || fm.drivers != null ? ['Trucks · drivers', (fm.power_units != null ? fm.power_units : '—') + ' · ' + (fm.drivers != null ? fm.drivers : '—')] : null,
        ['Phone on FMCSA', fm.phone || 'Not on our last check'],
        ['Email on FMCSA', fm.email || 'Not on our last check'],
        ['Address on FMCSA', fm.address || '—'],
      ].filter(Boolean) as [string, string][])
    : [];
  const docSoon = docs.filter((q) => q.status === 'valid' && q.days_left != null && q.days_left <= 30).length;
  const isOpen = (k: string, dflt: boolean) => (open[k] === undefined ? dflt : open[k]);
  const toggle = (k: string, dflt: boolean) => setOpen((o) => ({ ...o, [k]: !(o[k] === undefined ? dflt : o[k]) }));

  const runAction = (q: any, it: any) => {
    // the web keeps this in sessionStorage 'lb:poa:ctx' for the reinstatement page; the native page reads it the same way
    if (q.action === 'dispute' || q.action === 'poa') keepLocal('poa_ctx', { tier: ah.band, score: rating, action: q.action, violation_id: q.violation_id || null, deadline: (it && it.dispute_deadline) || null, severity: (it && it.severity) || null, factors: [{ label: (it && it.title) || 'Account health', lost: Number((it && it.points) || 0) }] });
    go(q.route || 'reinstate');
  };

  // ---- trust profile
  const rated = !!tp && tp.rating != null && tp.rating_state !== 'new';
  const tpRating = Number((tp && tp.rating) || 0);
  const docsOk = !!tp && tp.docs_required > 0 && tp.docs_verified === tp.docs_required;
  const need = (tp && tp.ratings_needed) || 3;

  // 3-rating rule (bl_health_0701): no average until 3 ratings, same as the trust profile brokers see.
  const avg = mr && mr.avg != null && mr.rating_state !== 'new' ? Number(mr.avg) : null;
  const mrNeed = mr ? (mr.ratings_needed != null ? Number(mr.ratings_needed) : Math.max(0, 3 - (mr.count || 0))) : 3;
  const ps: any[] = (np && np.partners) || [];

  const rule = dark ? 'rgba(255,255,255,0.08)' : '#EAF0F7';
  const track = dark ? 'rgba(148,163,184,0.2)' : '#E2E8F0';
  const markInk = dark ? '#E5EDF9' : '#0F172A';
  const markRing = dark ? '#111C31' : '#FFFFFF';

  return (
    <View style={{ flex: 1 }}>
      <ScrollView refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
        {/* 0. preview notice - until the published policy is in effect */}
        {ah.live ? null : (
          <ACard icon="info" title={ah.effective_from ? 'New Account Health policy takes effect on ' + fmtD(ah.effective_from) : 'New Account Health policy — preview'} line="rgba(8,131,247,0.35)">
            <ARs style={{ lineHeight: 19.5 }}>
              {ah.effective_from
                ? 'This is a preview of how LoadBoot will measure your account from that date. Until then nothing on this page counts against you, nothing is limited, and items shown here are for your information only.'
                : 'This is a preview of the new way LoadBoot will measure accounts. Nothing counts against you yet. You will get at least 30 days’ notice, by email and here, before it starts.'}
            </ARs>
            <ABtn kind="ghost" title="Read the Carrier Health Policy →" onPress={() => Linking.openURL(POLICY_URL).catch(() => {})} style={{ marginTop: 10 }} />
          </ACard>
        )}

        {/* 1. status banner */}
        <ACard accent={band[1]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Text style={{ fontFamily: w[800], fontSize: 26, lineHeight: 32, color: band[1] }}>{band[0]}</Text>
            {ah.level && ah.level !== 'healthy' ? <Pill label={'Ladder: ' + String(ah.level === 'critical_hold' ? 'critical hold' : ah.level).replace(/_/g, ' ')} c={lvc[0]} bg={lvc[1]} /> : null}
            {(Array.isArray(ah.badges) ? ah.badges : []).map((b: any, i: number) => (
              <Pill key={i} label={b === 'protected' ? '🛡 LoadBoot Protected' : '★ Top Carrier'} c={ok} bg={okBg} />
            ))}
          </View>
          <Text style={{ marginTop: 6, fontFamily: w[700], fontSize: 15, lineHeight: 21, color: a.rt }}>{ah.band_text || ''}</Text>
          {ah.headline ? <ARs style={{ marginTop: 4 }}>{ah.headline}</ARs> : null}
          {nd ? (
            <View style={{ marginTop: 10, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(245,158,11,0.3)', backgroundColor: 'rgba(245,158,11,0.10)' }}>
              <Text style={{ fontFamily: w[700], fontSize: 13, lineHeight: 19, color: a.rt }}>{'⏰ ' + nd.what + ' — ' + fmtD(nd.date) + (ndDays != null ? (ndDays > 0 ? ' (' + ndDays + ' day' + (ndDays === 1 ? '' : 's') + ' left)' : ' (today)') : '')}</Text>
            </View>
          ) : null}
          {holds.map((q, i) => {
            const verif = q.kind === 'verification' || /verif/i.test(q.key || q.title || '');
            return (
              <View key={i} style={{ marginTop: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', backgroundColor: 'rgba(239,68,68,0.09)' }}>
                <Text style={{ fontFamily: w[800], fontSize: 13, lineHeight: 19, color: a.rt }}>{'⛔ ' + (q.title || 'Hold') + (q.detail ? ' — ' + q.detail : '')}</Text>
                {/* bl_health_0713: a verification hold is an identity check - nothing to upload; we contact the carrier on the OLD details */}
                <ARs style={{ marginTop: 3 }}>{verif ? 'A safety check, not a penalty: no points. We call or email you on the details we had before the change — answer it and the hold lifts, usually within 1 business day. Did not make this change? Contact us now.' : 'A hold costs no points. It lifts as soon as this is fixed.'}</ARs>
                <ABtn title={verif ? 'Contact support' : 'Fix documents'} onPress={() => go(verif ? 'support' : 'documents')} style={{ marginTop: 8 }} />
              </View>
            );
          })}
        </ACard>

        {/* 2. rating hero */}
        <ACard icon="shield" title="Account Health Rating" sub={'Out of 1000 · updated ' + (ah.computed_at ? new Date(ah.computed_at).toLocaleString() : 'now')}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <Text style={{ fontFamily: w[800], fontSize: 19, color: band[1] }}>{band[0]}</Text>
            <Text style={{ fontFamily: w[700], fontSize: 16, color: a.ink }}>{String(rating)}</Text>
          </View>
          <View style={{ marginTop: 14, height: 22, justifyContent: 'center' }}>
            <View style={{ flexDirection: 'row', height: 12, borderRadius: 99, overflow: 'hidden' }}>
              <View style={{ width: '20%', backgroundColor: 'rgba(239,68,68,0.55)' }} />
              <View style={{ width: '20%', backgroundColor: 'rgba(245,158,11,0.55)' }} />
              <View style={{ width: '60%', backgroundColor: 'rgba(34,197,94,0.55)' }} />
            </View>
            <View style={{ position: 'absolute', top: 0, left: `${pos(rating)}%`, marginLeft: -2, width: 4, height: 22, borderRadius: 3, backgroundColor: markInk, borderWidth: 1, borderColor: markRing }} />
          </View>
          <View style={{ height: 16, marginTop: 2 }}>
            <Text style={{ position: 'absolute', left: 0, fontFamily: w[700], fontSize: 11, color: a.sub }}>0</Text>
            <Text style={{ position: 'absolute', left: '20%', marginLeft: -10, fontFamily: w[700], fontSize: 11, color: a.sub }}>100</Text>
            <Text style={{ position: 'absolute', left: '40%', marginLeft: -10, fontFamily: w[700], fontSize: 11, color: a.sub }}>200</Text>
            <Text style={{ position: 'absolute', right: 0, fontFamily: w[700], fontSize: 11, color: a.sub }}>1000</Text>
          </View>
          <ARs style={{ marginTop: 8, lineHeight: 19 }}>
            {'Start ' + (m.start ?? 300) + ' + ' + (m.bonus || 0) + ' for ' + (m.clean_loads || 0) + ' clean load' + (m.clean_loads === 1 ? '' : 's') + ' − ' + (m.deducted || 0) + ' from open items' + (m.critical ? ' · a Critical item sets the rating to 0' : '') + ' = ' + rating + '. 200 and above is Healthy, 100–199 At risk, below 100 Critical.'}
          </ARs>
          {fc && fc.date ? <ARs style={{ marginTop: 4, color: link }}>{'↗ ' + fc.rating + ' on ' + fmtD(fc.date) + ': ' + (fc.reason || 'an item ages out') + '.'}</ARs> : null}
        </ACard>

        {/* 3. action needed - the server sends the buttons */}
        <ACard icon="wrench" title="Action needed" sub={items.length ? items.length + ' open item' + (items.length === 1 ? '' : 's') + ' — most serious first' : 'Nothing open — you are all good'}>
          {items.length ? (
            items.map((it, i) => {
              const sv = SEV[it.severity] || SEV.low;
              const dl = it.dispute_deadline ? daysTo(it.dispute_deadline) : null;
              return (
                <Line key={i} color={sv[1]} rule={rule}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                    <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.4, lineHeight: 20, color: a.rt }}>{it.title || 'Item'}</Text>
                    <Pill label={sv[0] + ' · ' + (it.severity === 'critical' ? 'rating to 0' : it.points_paused ? 'points paused' : '−' + (it.points || 0))} c={sv[1]} bg={dark ? 'rgba(255,255,255,0.06)' : '#F1F5FB'} />
                  </View>
                  <ARs style={{ marginTop: 3 }}>{[fmtD(it.created_at), it.trip_id ? 'Load ' + String(it.trip_id).slice(0, 8) : null, it.status === 'disputed' ? 'Disputed — under review' : null, it.expires_at ? 'ages out ' + fmtD(it.expires_at) : null].filter(Boolean).join(' · ')}</ARs>
                  {it.note ? <ARs style={{ marginTop: 3 }}>{it.note}</ARs> : null}
                  {it.education ? <ARs style={{ marginTop: 3, color: link }}>{'↳ ' + it.education}</ARs> : null}
                  {dl != null && dl > 0 && it.can_dispute ? <ARs style={{ marginTop: 3, fontFamily: w[700] }}>{'You can dispute this for ' + dl + ' more day' + (dl === 1 ? '' : 's') + '.'}</ARs> : null}
                  {(it.actions || []).length ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 }}>
                      {it.actions.map((q: any, j: number) => (
                        <ABtn key={j} kind={q.action === 'dispute' ? 'sec' : 'primary'} title={q.label} onPress={() => runAction(q, it)} />
                      ))}
                    </View>
                  ) : null}
                </Line>
              );
            })
          ) : (
            <ARs>No open items. Keep documents current, show up for every load you book and keep tracking on, and it stays this way.</ARs>
          )}
        </ACard>

        {/* 4. ladder tracker */}
        {ladder.length ? (
          <ACard icon="chart" title="Where you are on the ladder" sub="Every step has a written notice and a way to appeal">
            <View style={{ gap: 6 }}>
              {ladder.map((s, i) => {
                const here = i === curIdx;
                return (
                  <View key={s.key} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: here ? lvc[0] : 'transparent', backgroundColor: here ? lvc[1] : 'transparent' }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: here ? lvc[0] : 'rgba(148,163,184,0.35)' }}>
                      <Text style={{ fontFamily: w[800], fontSize: 11, color: '#fff' }}>{String(i + 1)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: w[800], fontSize: 13.5, lineHeight: 19, color: a.rt }}>{s.label + (here ? '  ← you are here' : '')}</Text>
                      <ARs style={{ marginTop: 0 }}>{s.text}</ARs>
                    </View>
                  </View>
                );
              })}
            </View>
            {ah.level === 'critical_hold' ? <ARs style={{ marginTop: 8, fontFamily: w[700], color: danger }}>A zero-tolerance report puts the account on hold straight away, with 72 hours to respond. A person decides; if the report is not upheld, everything is restored.</ARs> : null}
          </ACard>
        ) : null}

        {/* 8. rewards (Phase 6, bl_health_0715) - same words as the web's rewardsCard */}
        {rw ? (
          <ACard icon="medal" title="Rewards" sub="Keep the account clean and these come to you">
            {rw.live ? null : <ARs style={{ marginBottom: 6 }}>Preview: rewards start on the day the policy takes effect. The progress below is already real.</ARs>}
            <RewardBox rule={rule} title="★ Top Carrier" state={rwState(tc.earned, tc.paused)}>
              <ARs style={{ marginTop: 4 }}>{'Every metric on target, ' + (tc.loads_needed || 10) + ' delivered loads in 90 days, Healthy, nothing open. Checked every time your account updates.'}</ARs>
              <Prog label="Metrics on target" have={tc.targets_met || 0} need={tc.targets_total || 5} ok={ok} amber={gold} ink={a.rt} />
              <Prog label="Delivered loads (last 90 days)" have={tc.loads_90d || 0} need={tc.loads_needed || 10} ok={ok} amber={gold} ink={a.rt} />
              <Check good={!!tc.band_ok} text="Healthy band" ok={ok} amber={gold} ink={a.rt} />
              <Check good={!tc.open_items} text={tc.open_items ? tc.open_items + ' open item' + (tc.open_items === 1 ? '' : 's') : 'No open items'} ok={ok} amber={gold} ink={a.rt} />
              {tc.paused ? <ARs style={{ marginTop: 6, fontFamily: w[700], color: gold }}>Paused while booking limits are on.</ARs> : null}
              <Perks list={tc.perks} ink={a.rt} />
            </RewardBox>
            <RewardBox rule={rule} title="🛡 LoadBoot Protected" state={rwState(pr.earned, false)}>
              <ARs style={{ marginTop: 4 }}>{'Rating ' + (pr.rating_needed || 400) + '+ for ' + (pr.days_window || 90) + ' days (at most ' + (pr.max_days_below || 10) + ' days below), no open High or Critical items, and a verified phone number.'}</ARs>
              <Prog label={'Days at ' + (pr.rating_needed || 400) + '+ (last ' + (pr.days_window || 90) + ' days)'} have={pr.days_at_or_above || 0} need={pr.days_needed || 80} ok={ok} amber={gold} ink={a.rt} />
              <Check good={(pr.rating_now || 0) >= (pr.rating_needed || 400)} text={'Rating now ' + (pr.rating_now ?? '—') + ' (needs ' + (pr.rating_needed || 400) + ')'} ok={ok} amber={gold} ink={a.rt} />
              <Check good={!pr.open_high_items} text={pr.open_high_items ? pr.open_high_items + ' open High/Critical item' + (pr.open_high_items === 1 ? '' : 's') : 'No open High or Critical items'} ok={ok} amber={gold} ink={a.rt} />
              {/* bl_health_0716: Protected needs a verified phone - the number LoadBoot calls */}
              {pr.phone_verified ? (
                <Check good text={'Phone verified' + (pr.phone_on_file ? ' (' + pr.phone_on_file + ') — this is the number we call' : '')} ok={ok} amber={gold} ink={a.rt} />
              ) : (
                <Text style={{ marginTop: 7, fontFamily: w[600], fontSize: 13, color: a.rt }}>
                  <Text style={{ fontFamily: w[800], color: gold }}>{'• '}</Text>
                  {'Phone number not verified yet. '}
                  <Text accessibilityRole="link" onPress={() => go('dashboard')} style={{ fontFamily: w[800], color: link }}>Verify it on the Dashboard →</Text>
                </Text>
              )}
              {pr.call && pr.call.open ? (
                <View style={{ marginTop: 9, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(96,165,250,0.35)', backgroundColor: 'rgba(96,165,250,0.12)' }}>
                  <Text style={{ fontFamily: w[700], fontSize: 13, lineHeight: 19, color: a.rt }}>
                    {'📞 We ' + (pr.call.reached ? 'spoke' : 'tried to call you') + ' on ' + fmtD(pr.call.called_at) + '. Your ' + (pr.call_hours || 72) + '-hour window ends ' + new Date(pr.call.window_ends).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '.'}
                  </Text>
                </View>
              ) : null}
              <Perks list={pr.perks} ink={a.rt} />
              <ARs style={{ marginTop: 6 }}>{'Not covered: ' + (pr.not_covered || []).join('; ') + '.'}</ARs>
            </RewardBox>
          </ACard>
        ) : null}

        {/* 5. policy compliance */}
        <Panel title="Policy compliance" right={<Pill label={items.length ? items.length + ' open' : '✓ 0 open'} c={items.length ? gold : ok} bg={items.length ? amBg : okBg} />} open={isOpen('pc', items.length > 0)} onToggle={() => toggle('pc', items.length > 0)} rule={rule}>
          {cats.map((cat, i) => {
            const n = items.filter((it) => it.category === cat).length;
            return (
              <View key={cat} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: rule }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>{CAT[cat] || cat.replace(/_/g, ' ')}</Text>
                  <ARs style={{ marginTop: 0 }}>{policy.filter((p) => p.category === cat).map((p) => p.title).join(' · ')}</ARs>
                </View>
                {n ? <Pill label={n + ' open'} c={gold} bg={amBg} /> : <Text style={{ fontFamily: w[800], fontSize: 15, color: ok }}>✓</Text>}
              </View>
            );
          })}
        </Panel>

        {/* 6. performance - five metrics, weakest first */}
        <Panel title="Performance" right={<Pill label={(ah.window_loads || 0) + ' of last ' + (ah.window_size || 20) + ' loads'} c={link} bg="rgba(8,131,247,0.12)" />} open={isOpen('pf', graded.some((q) => q.state !== 'green'))} onToggle={() => toggle('pf', graded.some((q) => q.state !== 'green'))} rule={rule}>
          {(ah.window_loads || 0) < (ah.min_loads || 5) ? <ARs style={{ marginBottom: 8, fontFamily: w[700] }}>{'Metrics are graded once you have ' + (ah.min_loads || 5) + ' delivered loads in the last 180 days. Until then they are shown but never count.'}</ARs> : null}
          <View style={{ gap: 10 }}>
            {metrics.map((q) => {
              const s = ST[q.state] || ['Not graded yet', a.sub, 'rgba(148,163,184,0.14)'];
              const unit = q.dir === 'max' ? '≤ ' : '≥ ';
              return (
                <View key={q.key} style={{ borderWidth: 1, borderColor: rule, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 13 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={{ flex: 1, fontFamily: w[800], fontSize: 13.5, lineHeight: 19, color: a.rt }}>{q.label || q.key}</Text>
                    <Pill label={s[0]} c={s[1]} bg={s[2]} />
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <Text style={{ fontFamily: w[800], fontSize: 21, lineHeight: 26, color: s[1] }}>{q.value != null ? q.value + '%' : '—'}</Text>
                    <Text style={{ fontFamily: w[700], fontSize: 12, color: a.sub }}>{'target ' + unit + q.target + '% · floor ' + unit + q.floor + '%'}</Text>
                  </View>
                  {q.denominator ? <ARs style={{ marginTop: 3 }}>{q.numerator + ' of ' + q.denominator + ' graded loads'}</ARs> : null}
                  <ARs style={{ marginTop: 4 }}>{q.explain || ''}</ARs>
                  {q.state === 'red' || q.state === 'amber' ? (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      <ABtn kind="sec" title="View loads" onPress={() => go('trips')} />
                      <ABtn
                        kind="sec"
                        title="Not my fault? Ask to exclude a load"
                        onPress={() => {
                          keepLocal('poa_ctx', { action: 'exclusion', metric: q.key, metric_label: q.label });
                          go('reinstate');
                        }}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
          {graded.length ? <ARs style={{ marginTop: 8 }}>A metric below its floor at the weekly check (Monday) adds a Medium item until it recovers. Ask for a load to be excluded if the cause was outside your control (shipper delay, weather, a closed road).</ARs> : null}
        </Panel>

        {/* 7. compliance & documents */}
        <Panel title="Compliance & documents" right={<Pill label={docBad ? docBad + ' to fix' : docSoon ? docSoon + ' expiring soon' : '✓ all current'} c={docBad ? danger : docSoon ? gold : ok} bg={docBad ? rdBg : docSoon ? amBg : okBg} />} open={isOpen('dc', docBad + docSoon > 0)} onToggle={() => toggle('dc', docBad + docSoon > 0)} rule={rule}>
          {docs.map((q, i) => {
            const bad = q.status !== 'valid';
            const soon = !bad && q.days_left != null && q.days_left <= 30;
            return (
              <View key={q.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: rule }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>{q.name}</Text>
                  <ARs style={{ marginTop: 0 }}>{bad ? (q.status === 'expired' ? 'Expired ' + fmtD(q.expiry) : q.status === 'missing' ? 'Missing' : String(q.status).replace(/_/g, ' ')) : q.expiry ? 'Valid · expires ' + fmtD(q.expiry) + (q.days_left != null ? ' (' + q.days_left + ' days)' : '') : 'Valid'}</ARs>
                </View>
                {bad || soon ? <ABtn title={bad ? 'Upload' : 'Replace early'} onPress={() => go('documents')} /> : <Text style={{ fontFamily: w[800], fontSize: 15, color: ok }}>✓</Text>}
              </View>
            );
          })}
          <ARs style={{ marginTop: 6 }}>Missing or expired documents put a compliance hold on booking. A hold costs no points and lifts as soon as the document is verified.</ARs>
        </Panel>

        {/* 7b. the public FMCSA record LoadBoot reads (bl_health_0713, Phase 7 identity watch) — same rows as the web */}
        {fm ? (
          <Panel title="Your FMCSA record" right={fm.out_of_service ? <Pill label="Out of service" c={danger} bg={rdBg} /> : fm.checked_at ? <Pill label={'Checked ' + fmtD(fm.checked_at)} c={link} bg="rgba(8,131,247,0.12)" /> : undefined} open={isOpen('fm', !!fm.out_of_service)} onToggle={() => toggle('fm', !!fm.out_of_service)} rule={rule}>
            {fmRows.map((r, i) => (
              <View key={r[0]} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: rule }}>
                <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>{r[0]}</Text>
                <ARs style={{ marginTop: 0 }}>{r[1]}</ARs>
              </View>
            ))}
            {fm.note ? <ARs style={{ marginTop: 6, lineHeight: 19 }}>{fm.note}</ARs> : null}
          </Panel>
        ) : null}

        {/* rating summary */}
        {mr ? (
          <ACard icon="star" title={avg == null ? ((mr.count || 0) > 0 ? 'New · not rated yet' : 'No ratings yet') : avg >= 4.7 ? 'Excellent' : avg >= 4.2 ? 'Great' : avg >= 3.5 ? 'Good' : 'Needs work'}>
            {avg != null ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 20, letterSpacing: 2, color: '#F97316' }}>{stars(avg)}</Text>
                <Text style={{ fontFamily: w[800], fontSize: 17, color: a.ink }}>{String(avg)}</Text>
              </View>
            ) : (
              <ARs>{(mr.count || 0) > 0 ? 'Your star average appears after ' + mrNeed + ' more rating' + (mrNeed === 1 ? '' : 's') + ' — one or two ratings never decide it.' : 'Ratings come from brokers and shippers after delivered trips. Your average appears after 3 ratings.'}</ARs>
            )}
            {avg != null ? <Bar label="Average rating" value={String(avg) + ' / 5'} pct={(avg / 5) * 100} color="#F97316" track={track} ink={a.ink} /> : null}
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
          <ACard icon="chat" title={String(mr.count || mr.reviews.length) + ((mr.count || mr.reviews.length) === 1 ? ' review' : ' reviews')} sub="From brokers & shippers on your delivered trips">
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
              {tp.top_carrier ? <Pill label="★ Top Carrier" c={gold} bg={amBg} /> : null}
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
              <Tile v={tp.open_to_book === false ? 'Not now' : 'Yes'} l="Open to book" c={tp.open_to_book === false ? gold : ok} half />
              <Tile v={(tp.docs_verified || 0) + '/' + (tp.docs_required || 0)} l="Docs verified" c={docsOk ? ok : gold} half />
              {tp.on_time_pct != null ? <Tile v={tp.on_time_pct + '%'} l={'On-time (' + String(tp.on_time_basis || 'last 20 loads').replace(' delivered', '') + ')'} c={tp.on_time_pct >= 95 ? ok : gold} half /> : <Tile v={String(tp.deliveries || 0)} l="Deliveries" c={link} half />}
              <Tile v={(tp.tenure_months || 0) + ' mo'} l="Member" c={dark ? '#C4B5FD' : '#7C3AED'} half />
            </View>
            <ARs style={{ marginTop: 10 }}>{tp.verified ? 'You carry a verified badge — brokers can trust and book you faster.' : 'Get verified by completing your documents (see actions above). Brokers see the verified badge on your profile.'}</ARs>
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

        {/* 10. history */}
        <Panel title="History" open={isOpen('hi', false)} onToggle={() => toggle('hi', false)} rule={rule}>
          {hist.length > 1 ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 56, marginBottom: 8 }}>
              {hist.slice(-60).map((p, i) => (
                <View key={i} style={{ flex: 1, minWidth: 2, borderTopLeftRadius: 2, borderTopRightRadius: 2, height: `${Math.max(4, Math.min(100, pos(Number(p.rating))))}%`, backgroundColor: (BT[p.band] || BT.healthy)[1] }} />
              ))}
            </View>
          ) : null}
          {evs.length ? (
            evs.map((e, i) => (
              <View key={i} style={{ paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: rule }}>
                <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>{e.title || 'Item'}</Text>
                <ARs style={{ marginTop: 0 }}>{fmtD(e.at) + ' · ' + ((SEV[e.severity] || [e.severity || ''])[0]) + ' · ' + String(e.status || '').replace(/_/g, ' ') + (e.reason ? ' — ' + e.reason : '')}</ARs>
              </View>
            ))
          ) : (
            <ARs>No items in the last 12 months.</ARs>
          )}
        </Panel>

        {/* 11. policy & definitions */}
        <Panel title="Policy & definitions" right={<Pill label={'v' + (ah.policy_version || 1)} c={link} bg="rgba(8,131,247,0.12)" />} open={isOpen('po', false)} onToggle={() => toggle('po', false)} rule={rule}>
          <ARs style={{ lineHeight: 19.5, marginBottom: 8 }}>
            {'Points by severity: Low −' + ((ah.points || {}).low || 25) + ', Medium −' + ((ah.points || {}).medium || 75) + ', High −' + ((ah.points || {}).high || 150) + ', Critical sets the rating to 0. Items age out after ' + ((ah.age_out_days || {}).low || 90) + ' days (Low), ' + ((ah.age_out_days || {}).medium || 180) + ' days (Medium and High) or ' + ((ah.age_out_days || {}).critical || 365) + ' days (Critical). You can dispute any item within 7 days; a first dispute on a Low or Medium item pauses its points until it is decided.'}
          </ARs>
          {policy
            .filter((p) => p.category !== 'hold')
            .map((p, i) => {
              const sv = SEV[p.severity] || SEV.low;
              return (
                <View key={p.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: rule }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: w[700], fontSize: 14, lineHeight: 20, color: a.rt }}>{p.title}</Text>
                    {p.description ? <ARs style={{ marginTop: 0 }}>{p.description}</ARs> : null}
                    {p.examples ? <ARs style={{ marginTop: 2, fontStyle: 'italic' }}>{'e.g. ' + p.examples}</ARs> : null}
                  </View>
                  <Pill label={sv[0]} c={sv[1]} bg={dark ? 'rgba(255,255,255,0.06)' : '#F1F5FB'} />
                </View>
              );
            })}
          <ABtn kind="ghost" title="Full Carrier Health Policy →" onPress={() => Linking.openURL(POLICY_URL).catch(() => {})} style={{ marginTop: 10 }} />
        </Panel>
      </ScrollView>
    </View>
  );
}

/** a card whose body folds away under its header (panels 5-11; the web's collapsible cards) */
function Panel({ title, right, open, onToggle, rule, children }: { title: string; right?: ReactNode; open: boolean; onToggle: () => void; rule: string; children: ReactNode }) {
  const a = useAx();
  return (
    <ACard>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 16, lineHeight: 22, color: a.rt }}>{title}</Text>
        {right}
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Glyph name="chevron" size={16} color={a.sub} sw={2.2} />
        </View>
      </Pressable>
      {open ? <View style={{ marginTop: 10, borderTopWidth: 0, borderTopColor: rule }}>{children}</View> : null}
    </ACard>
  );
}

/** one reward (Top Carrier / Protected): title + state pill, then its progress */
function RewardBox({ rule, title, state, children }: { rule: string; title: string; state: ReactNode; children: ReactNode }) {
  const a = useAx();
  return (
    <View style={{ marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: rule }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, fontFamily: w[800], fontSize: 15, lineHeight: 21, color: a.rt }}>{title}</Text>
        {state}
      </View>
      {children}
    </View>
  );
}

/** a thin progress bar: "label ... have of need" (green with a tick once met) */
function Prog({ label, have, need, ok, amber, ink }: { label: string; have: number; need: number; ok: string; amber: string; ink: string }) {
  const met = have >= need;
  const pct = need > 0 ? Math.max(0, Math.min(100, (have / need) * 100)) : 0;
  return (
    <View style={{ marginTop: 9 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ flex: 1, fontFamily: w[600], fontSize: 13, color: ink }}>{label}</Text>
        <Text style={{ fontFamily: w[800], fontSize: 13, color: met ? ok : ink }}>{(met ? '✓ ' : '') + have + ' of ' + need}</Text>
      </View>
      <View style={{ height: 7, borderRadius: 99, backgroundColor: 'rgba(148,163,184,0.22)', marginTop: 4, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${pct}%`, borderRadius: 99, backgroundColor: met ? ok : amber }} />
      </View>
    </View>
  );
}

function Check({ good, text, ok, amber, ink }: { good: boolean; text: string; ok: string; amber: string; ink: string }) {
  return (
    <Text style={{ marginTop: 7, fontFamily: w[600], fontSize: 13, color: ink }}>
      <Text style={{ fontFamily: w[800], color: good ? ok : amber }}>{good ? '✓ ' : '• '}</Text>
      {text}
    </Text>
  );
}

function Perks({ list, ink }: { list?: string[]; ink: string }) {
  return (
    <View style={{ marginTop: 10, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(34,197,94,0.25)', backgroundColor: 'rgba(34,197,94,0.08)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 12, color: ink }}>What you get</Text>
      {(list || []).map((t, i) => (
        <Text key={i} style={{ marginTop: 3, fontFamily: w[600], fontSize: 12.5, lineHeight: 18, color: ink }}>{'★ ' + t}</Text>
      ))}
    </View>
  );
}

/** a small coloured pill (the kit's APill has no amber) */
function Pill({ label, c, bg }: { label: string; c: string; bg: string }) {
  return (
    <View style={{ borderRadius: 99, paddingVertical: 3, paddingHorizontal: 10, backgroundColor: bg }}>
      <Text style={{ fontFamily: w[800], fontSize: 11, color: c }}>{label}</Text>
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
