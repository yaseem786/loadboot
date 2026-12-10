// Onboarding v2 (owner's ask, 10 Dec 2026) — the six steps of loadOnboarding() in app/carrier/app.js, redrawn as a
// premium wizard and built on one rule: ASK ONCE. Company & authority (MC/DOT first; FMCSA fills the company, phone,
// home base and truck count) → Operation & equipment → Factoring & payment → Dispatch preferences → Documents
// (./onboarding/docs-step.tsx) → Review & submit. Every check and server save is the old one; what is new:
//   · an answer is written to every place that needs it (lib/onboarding.ts: syncMatching, saveProfile with the rate
//     floor) so the dashboard's match card, Post your truck and Account do not ask for it again;
//   · a later step starts from the earlier answers (carryForward: WhatsApp = phone, account title = company, dispatch
//     equipment = your equipment; home base is asked once, on step 2);
//   · Review shows the first truck and driver the submit needs, and opens those forms already filled.
// Web twin: loadOnboarding() draws the same wizard (.ob2-* rules). The draft is kept while the app is open.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, type ScrollViewInstance } from 'react-native';

import { CpBtn, CpCard, Icon, RowS, RowT } from '@/components/cp';
import { Field, FormSec } from '@/components/cpx';
import { useDocGates } from '@/components/doc-gates';
import { toast } from '@/components/toast';
import { US_CITIES } from '@/data/us-places';
import { rpc, useCarrier } from '@/lib/carrier';
import { fmcsaScreen, fmcsaVerify, pickDoc, saveDocument, uploadDocument, type FmcsaScreen } from '@/lib/documents';
import { DeepScroll } from '@/lib/deep';
import { onFleetSaved, openDriverForm, openTruckForm } from '@/lib/fleet-forms';
import { carryForward, DEADHEAD, driverPrefill, EQUIP, FACTORS, fmcsaPatch, ONB_JUMP, onboardingPct, prefsOf, profOf, RADII, REGIONS, RPM_QUICK, saveBank, savePrefs, saveProfile, STEPS, syncMatching, truckPrefill, type Prefs, type Prof } from '@/lib/onboarding';
import { Chip2 } from '@/screens/post-truck';
import { DocsStep } from '@/screens/onboarding/docs-step';
import { Choice, Counter, Lbl, ReviewCard, StepHero } from '@/screens/onboarding/kit';
import { SuggestField } from '@/screens/onboarding/parts';
import { useCp, w } from '@/theme/cp';

type Fm = { res: any; scr: FmcsaScreen } | null;
/** auto: field → where we filled it from ("From FMCSA", "From step 1") — dropped the moment the carrier edits it */
type Draft = { f: Prof; dpf: Prefs; st: number; fm: Fm; auto: Record<string, string> };
// kept until the app closes; written only from an effect (React compiler rules)
const DRAFT: { v: Draft | null } = { v: null };

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);
const say = (m: string, tone: string, title: string) => toast(m, tone, title);
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const tagAll = (keys: string[], from: string) => Object.fromEntries(keys.map((k) => [k, from]));

export default function Onboarding() {
  const { p } = useCp();
  const { go } = useCarrier();
  const [d, setD] = useState<Draft | null>(null);
  const [comp, setComp] = useState<any>(null);
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    let on = true;
    (async () => {
      const jump = ONB_JUMP.v;
      let base = DRAFT.v;
      if (!base) {
        const [prof, dp] = await Promise.all([rpc<any>('cc_pocket_get_profile').catch(() => ({})), rpc<any>('cc_get_dispatch_prefs').catch(() => null)]);
        base = { f: profOf(prof), dpf: prefsOf(dp), st: 0, fm: null, auto: {} };
      }
      if (jump != null) base = { ...base, st: Math.max(0, Math.min(5, jump)) };
      if (on) setD(base);
    })();
    rpc<any>('cc_pocket_compliance').then((c) => on && setComp(c), () => {});
    return () => {
      on = false;
    };
  }, []);
  useEffect(() => {
    ONB_JUMP.v = null;
    if (d) DRAFT.v = d;
  }, [d]);

  if (done)
    return (
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <CpCard>
          <View style={{ alignItems: 'center', paddingVertical: 26, paddingHorizontal: 10 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(22,163,74,0.12)' }}>
              <Icon name="check" size={36} color="#16a34a" sw={2.4} />
            </View>
            <Text style={{ fontFamily: w[800], fontSize: 20.8, color: p.ink, marginTop: 14, marginBottom: 4 }}>Submitted for review</Text>
            <RowS style={{ textAlign: 'center' }}>Thanks! Our team is reviewing your onboarding. You’ll get a notification when it’s approved.</RowS>
            <CpBtn title="Back to dashboard" onPress={() => go('dashboard')} style={{ alignSelf: 'stretch', marginTop: 18 }} />
          </View>
        </CpCard>
      </ScrollView>
    );

  if (!d) return <View style={{ flex: 1, backgroundColor: p.bg }} />;
  const { f, dpf, st, fm, auto } = d;
  const untag = (o: Draft, patch: object) => Object.fromEntries(Object.entries(o.auto).filter(([k]) => !(k in patch)));
  const setF = (patch: Partial<Prof>) => setD((o) => (o ? { ...o, f: { ...o.f, ...patch }, auto: untag(o, patch) } : o));
  const setP = (patch: Partial<Prefs>) => setD((o) => (o ? { ...o, dpf: { ...o.dpf, ...patch }, auto: untag(o, patch) } : o));
  const setSt = (n: number) => {
    setD((o) => (o ? { ...o, st: n } : o));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  /** an FMCSA answer: keep it, and fill what it knows */
  const takeFmcsa = (r: any, base: Prof): Fm => {
    const scr = fmcsaScreen(r);
    const { patch, keys } = r ? fmcsaPatch(r, base) : { patch: {}, keys: [] as string[] };
    const v = { res: r, scr };
    setD((o) => (o ? { ...o, fm: v, f: { ...o.f, ...patch }, auto: { ...o.auto, ...tagAll(keys, 'From FMCSA') } } : o));
    return v;
  };
  const refreshComp = () => rpc<any>('cc_pocket_compliance').then(setComp, () => {});
  const pct = onboardingPct(f, comp).pct;

  const next = async () => {
    setBusy('Saving…');
    try {
      let fmNow = fm;
      let fNow = f, pNow = dpf;
      if (st === 0) {
        if (!f.mc.trim() && !f.dot.trim()) throw new Error('Enter your MC or DOT number to continue.');
        if (!fmNow) {
          // the carrier skipped Verify — run the FMCSA screen before allowing continue (unreachable = review flag, not a pass)
          setBusy('Checking FMCSA…');
          let r: any = null;
          try {
            r = (await fmcsaVerify({ mc: f.mc.trim() || null, dot: f.dot.trim() || null })) || {};
          } catch {}
          fmNow = takeFmcsa(r, f);
          if (r) fNow = { ...f, ...fmcsaPatch(r, f).patch };
        }
        if (fmNow && fmNow.scr.block) throw new Error(fmNow.scr.msg || 'FMCSA shows this authority as INACTIVE or out of service — onboarding is blocked until your authority is active again.');
        if (!fNow.company.trim() || !fNow.contact_name.trim()) throw new Error('Company name and your name are required to continue.');
      }
      if (st === 1) {
        const miss: string[] = [];
        if (!f.home_base.trim()) miss.push('home base (city, ST)');
        if (!f.equipment_types.length) miss.push('at least one equipment type');
        if (!f.truck_count.trim() || Number(f.truck_count) < 1) miss.push('number of trucks');
        if (miss.length) throw new Error('Required before continuing: ' + miss.join(' · ') + '. These drive your load matching.');
      }
      if (st === 2) await saveBank(f, say);
      if (st === 3) await savePrefs(dpf, f);
      if (st === 4) {
        let c: any = null;
        try {
          c = await rpc('cc_pocket_compliance');
        } catch {}
        const bad = ((c && c.requirements) || []).filter((r: any) => r.mandatory && ['missing', 'expired', 'rejected'].includes(String(r.status || 'missing').toLowerCase())).map((r: any) => r.name);
        if (c) setComp(c);
        if (bad.length) throw new Error('Required documents still missing: ' + bad.join(' · ') + '. Upload each one (“In review” is enough) before continuing.');
      }
      // what this step's answers give the next one (never over something already typed)
      const cf = carryForward(fNow, pNow);
      fNow = { ...fNow, ...cf.f };
      pNow = { ...pNow, ...cf.dpf };
      await saveProfile(fNow, pNow);
      if (st === 1) await syncMatching(fNow);
      setD((o) => (o ? { ...o, f: { ...o.f, ...cf.f }, dpf: { ...o.dpf, ...cf.dpf }, auto: { ...o.auto, ...tagAll(cf.keys, 'From your earlier answers') } } : o));
      setBusy('');
      setSt(st + 1);
    } catch (e) {
      setBusy('');
      toast(errOf(e, 'Could not save.'), 'urgent', 'Cannot continue yet');
    }
  };
  const submit = async () => {
    setBusy('Submitting…');
    try {
      await saveProfile(f, dpf);
      await rpc('cc_pocket_submit_onboarding');
      setBusy('');
      setDone(true);
      setTimeout(() => (DRAFT.v = null), 0);
      toast('Onboarding submitted — our team is reviewing it now. You’ll get a notification on approval.', 'success', 'Submitted ✓');
    } catch (e) {
      setBusy('');
      toast(errOf(e, 'Could not submit.'), 'urgent', 'Submit failed');
    }
  };

  let body;
  if (st === 0) body = <Step0 f={f} setF={setF} fm={fm} auto={auto} takeFmcsa={takeFmcsa} />;
  else if (st === 1) body = <Step1 f={f} setF={setF} auto={auto} />;
  else if (st === 2) body = <Step2 f={f} setF={setF} auto={auto} />;
  else if (st === 3) body = <Step3 f={f} dpf={dpf} setP={setP} auto={auto} edit={setSt} />;
  else if (st === 4) body = <DocsStep hazmat={f.hazmat} carrier={f.company} onComp={refreshComp} />;
  else body = <Review f={f} dpf={dpf} comp={comp} edit={setSt} />;

  return (
    <DeepScroll ref={scroll} contentContainerStyle={{ padding: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
      <StepHero st={st} pct={pct} onJump={setSt} />
      {st === 4 ? <CpCard>{body}</CpCard> : <View>{body}</View>}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        {st > 0 ? <CpBtn ghost icon="chevL" title="Back" onPress={() => setSt(st - 1)} disabled={!!busy} /> : null}
        {st < STEPS.length - 1 ? (
          <CpBtn title={busy || (st === 0 && !fm ? 'Verify & continue' : 'Save & continue')} busy={!!busy} onPress={next} style={{ flex: 1 }} />
        ) : (
          <CpBtn icon={busy ? undefined : 'send'} title={busy || 'Submit for review'} busy={!!busy} onPress={submit} style={{ flex: 1 }} />
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 }}>
        <Icon name="lock" size={12} color="#94a3b8" sw={2} />
        <Text style={{ fontFamily: w[500], fontSize: 11.84, color: '#94a3b8' }}>Saved as you go — you can leave and come back any time.</Text>
      </View>
    </DeepScroll>
  );
}

type StepP = { f: Prof; setF: (p: Partial<Prof>) => void; auto: Record<string, string> };

// ---------------------------------------------------------------- step 1 — Company & authority

function Step0({ f, setF, fm, auto, takeFmcsa }: StepP & { fm: Fm; takeFmcsa: (r: any, base: Prof) => Fm }) {
  const { p, x, dark } = useCp();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const verify = async () => {
    const mc = f.mc.trim(), dot = f.dot.trim();
    if (!mc && !dot) return setErr('Enter your MC or DOT number first.');
    setErr('');
    setBusy('Verifying with FMCSA…');
    try {
      let r: any;
      try {
        r = await fmcsaVerify({ mc: mc || null, dot: dot || null });
      } catch (e1) {
        if (!/not responding|taking too long|Could not reach/i.test(errOf(e1, ''))) throw e1;
        setBusy('FMCSA slow — retrying…');
        await new Promise((res) => setTimeout(res, 1500));
        r = await fmcsaVerify({ mc: mc || null, dot: dot || null });
      }
      const v = takeFmcsa(r || {}, f)!;
      if (v.scr.block || v.scr.flag) toast(v.scr.msg || '', v.scr.block ? 'urgent' : 'action', v.scr.title);
    } catch (e) {
      setErr(errOf(e, 'FMCSA verification failed — you can still continue and upload your authority letter.'));
    }
    setBusy('');
  };
  const g = (k: string) => {
    if (!fm || !fm.res) return null;
    const cc = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    for (const src of [fm.res, fm.res.result, fm.res.carrier]) {
      if (src && src[k] != null) return src[k];
      if (src && src[cc] != null) return src[cc];
    }
    return null;
  };
  const ann = fm && (fm.scr.block || fm.scr.flag) ? fm.scr : null;
  const [annBg, annLine] = ann ? p.ann[ann.block ? 'emergency' : 'warning'] : ['', ''];
  const ok = !!(fm && fm.res && !ann);
  const filled = Object.keys(auto).filter((k) => auto[k] === 'From FMCSA').map((k) => ({ company: 'company name', phone: 'phone', home_base: 'home base', truck_count: 'number of trucks' })[k]).filter(Boolean);
  const fact = (k: string, v: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderTopWidth: 1, borderTopColor: p.line }}>
      <Text style={{ fontFamily: w[500], fontSize: 13.12, color: x('ink3', '#94a3b8') }}>{k}</Text>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[800], fontSize: 13.44, color: p.ink }}>{v}</Text>
    </View>
  );
  return (
    <View>
      <FormSec icon="shield" title="Your authority" sub="One number is enough — we check it live with FMCSA. Nothing to upload here.">
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Lbl label="MC number">
              <Field accessibilityLabel="MC number" value={f.mc} onChangeText={(v) => setF({ mc: v })} placeholder="6–8 digits" keyboardType="number-pad" />
            </Lbl>
          </View>
          <View style={{ flex: 1 }}>
            <Lbl label="USDOT number">
              <Field accessibilityLabel="USDOT number" value={f.dot} onChangeText={(v) => setF({ dot: v })} placeholder="e.g. 1234567" keyboardType="number-pad" />
            </Lbl>
          </View>
        </View>
        <RowS style={{ marginTop: 0 }}>MC can be 6, 7 or 8 digits — enter it exactly as FMCSA shows it, without the “MC” prefix.</RowS>
        <CpBtn ghost={!!fm} icon={busy ? undefined : fm ? 'refresh' : 'shield'} title={busy || (fm ? 'Check again' : 'Verify with FMCSA')} busy={!!busy} onPress={verify} style={{ alignSelf: 'stretch' }} />
        {err ? <Text style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 20, color: x('danger', '#f87171') }}>{err}</Text> : null}
        {fm && fm.res ? (
          <View style={{ borderRadius: 14, padding: 12, borderWidth: 1, borderColor: ok ? 'rgba(16,185,129,0.40)' : p.line, backgroundColor: ok ? 'rgba(16,185,129,0.08)' : dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? '#10b981' : annLine || '#94a3b8' }}>
                <Icon name={ok ? 'check' : 'alert'} size={14} color="#FFFFFF" sw={2.6} />
              </View>
              <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{ok ? 'Verified with FMCSA' : 'FMCSA answered — please read'}</Text>
            </View>
            {fact('Legal name', String(g('legal_name') || g('name') || f.company || '—'))}
            {fact('Authority', String(g('authority_status') || g('authority') || g('operating_status') || g('allowed_to_operate') || 'checked'))}
            {fact('Safety rating', String(g('safety_rating') || 'none'))}
            {ann ? (
              <View style={{ marginTop: 8, borderRadius: 12, padding: 12, backgroundColor: annBg, borderLeftWidth: 4, borderLeftColor: annLine }}>
                <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{ann.title}</Text>
                <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.annBody, marginTop: 3 }}>{ann.msg}</Text>
              </View>
            ) : null}
            {filled.length ? <RowS style={{ marginTop: 8 }}>{'Filled in for you: ' + filled.join(' · ') + '. Change anything that is not right.'}</RowS> : null}
          </View>
        ) : null}
      </FormSec>
      <FormSec icon="building" title="Company & contact" sub="Who we are dispatching for, and who we call.">
        <Lbl label="Company / carrier name" auto={auto.company}>
          <Field accessibilityLabel="Company / carrier name" value={f.company} onChangeText={(v) => setF({ company: v })} placeholder="Filled from FMCSA when you verify" />
        </Lbl>
        <Lbl label="Your name">
          <Field accessibilityLabel="Your name" value={f.contact_name} onChangeText={(v) => setF({ contact_name: v })} placeholder="First and last name" autoComplete="name" />
        </Lbl>
        <Lbl label="Phone" auto={auto.phone} sub="Your dispatcher calls this number about loads.">
          <Field accessibilityLabel="Phone" value={f.phone} onChangeText={(v) => setF({ phone: v })} keyboardType="phone-pad" autoComplete="tel" placeholder="(555) 123-4567" />
        </Lbl>
      </FormSec>
    </View>
  );
}

// ---------------------------------------------------------------- step 2 — Operation & equipment

function Step1({ f, setF, auto }: StepP) {
  const [custom, setCustom] = useState(!!f.radius_miles && !RADII.includes(f.radius_miles));
  const toggleEq = (e: string) => setF({ equipment_types: f.equipment_types.includes(e) ? f.equipment_types.filter((x) => x !== e) : [...f.equipment_types, e] });
  return (
    <View>
      <FormSec icon="pin" title="Home base & reach" sub="Where your truck starts, and how far you run from there.">
        <Lbl label="Home base (city, ST)" auto={auto.home_base}>
          <SuggestField list={US_CITIES} accessibilityLabel="Home base (city, ST)" value={f.home_base} onChangeText={(v) => setF({ home_base: v })} placeholder="Dallas, TX" />
        </Lbl>
        <Lbl label="How far from home will you run?" sub="We search loads inside this radius first.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {RADII.map((r) => (
              <Chip2 key={r} on={!custom && f.radius_miles === r} onPress={() => (setCustom(false), setF({ radius_miles: r }))}>
                {r + ' mi'}
              </Chip2>
            ))}
            <Chip2 on={custom} onPress={() => setCustom(true)}>
              Other
            </Chip2>
          </View>
          {custom ? <Field accessibilityLabel="Search radius (miles)" value={f.radius_miles} onChangeText={(v) => setF({ radius_miles: v.replace(/\D/g, '') })} placeholder="Miles, e.g. 300" keyboardType="number-pad" /> : null}
        </Lbl>
      </FormSec>
      <FormSec icon="truck" title="Your trucks" sub="Brokers match and offer loads by equipment.">
        <Lbl label="Number of trucks" auto={auto.truck_count}>
          <Counter value={f.truck_count} onChange={(v) => setF({ truck_count: v })} />
        </Lbl>
        <Lbl label="Equipment types" sub="Pick every type you run.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {EQUIP.map((e) => (
              <Chip2 key={e} on={f.equipment_types.includes(e)} onPress={() => toggleEq(e)}>
                {e}
              </Chip2>
            ))}
          </View>
        </Lbl>
      </FormSec>
      <FormSec icon="user" title="Who drives?" sub="It decides which loads suit you, and whose licence we need.">
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          <Choice on={f.owner_drives === 'owner'} icon="user" title="I drive" sub="Owner-operator — you drive your own truck" onPress={() => setF({ owner_drives: 'owner' })} />
          <Choice on={f.owner_drives === 'employed'} icon="users" title="My drivers do" sub="Fleet owner — hired drivers run the trucks" onPress={() => setF({ owner_drives: 'employed' })} />
          <Choice on={f.owner_drives === 'both'} icon="handshake" title="Both" sub="You drive, and you have drivers too" onPress={() => setF({ owner_drives: 'both' })} />
        </View>
      </FormSec>
      <FormSec icon="clock" title="Schedule & special freight">
        {/* bl_pref_0533 — unanswered stays unanswered (null); tapping the chosen answer again clears it */}
        <Lbl label="Available weekends?" sub="Saturday pickups / Sunday deliveries">
          <View style={{ flexDirection: 'row', gap: 7 }}>
            {([[true, 'Yes'], [false, 'No']] as const).map(([v, l]) => (
              <Chip2 key={l} on={f.weekend_ok === v} style={{ minWidth: 76, alignItems: 'center' }} onPress={() => setF({ weekend_ok: f.weekend_ok === v ? null : v })}>
                {l}
              </Chip2>
            ))}
          </View>
        </Lbl>
        <Lbl label="Do you haul hazmat?" sub="Yes adds 3 documents: PHMSA registration, CDL (H) endorsement, hazmat COI.">
          <View style={{ flexDirection: 'row', gap: 7 }}>
            {([[true, 'Yes'], [false, 'No']] as const).map(([v, l]) => (
              <Chip2
                key={l}
                on={f.hazmat === v}
                style={{ minWidth: 76, alignItems: 'center' }}
                onPress={() => {
                  setF({ hazmat: v });
                  if (v && !f.hazmat) toast('You will need 3 documents at the Documents step: PHMSA Hazmat Registration · Driver CDL Hazmat (H) Endorsement · Hazmat Liability Insurance COI. Hazmat loads unlock after the Command Center approves all three.', 'action', 'Hazmat — 3 documents required');
                }}>
                {l}
              </Chip2>
            ))}
          </View>
        </Lbl>
      </FormSec>
    </View>
  );
}

// ---------------------------------------------------------------- step 3 — Factoring & payment

function Step2({ f, setF, auto }: StepP) {
  const { p, x, dark } = useCp();
  const fld = (label: string, key: keyof Prof, ph?: string, kb?: 'number-pad' | 'decimal-pad' | 'email-address' | 'phone-pad', sub?: string) => (
    <Lbl key={key} label={label} auto={auto[key]} sub={sub}>
      <Field accessibilityLabel={label} value={String(f[key] ?? '')} onChangeText={(v) => setF({ [key]: v } as Partial<Prof>)} placeholder={ph} keyboardType={kb} autoCapitalize={kb === 'email-address' ? 'none' : undefined} />
    </Lbl>
  );
  const fs = f.factoring_status;
  return (
    <View>
      <FormSec icon="wallet" title="How do you get paid?" sub="We don’t manage your factoring — we only need to know where money flows, so your paperwork and your dispatch fee go the right way.">
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          <Choice on={fs === 'yes'} icon="bank" title="I use factoring" sub="Brokers pay my factoring company" onPress={() => setF({ factoring_status: 'yes' })} />
          <Choice on={fs === 'no'} icon="wallet" title="No factoring — pay me direct" sub="Brokers pay my own bank account" onPress={() => setF({ factoring_status: 'no' })} />
          <Choice on={fs === 'interested'} icon="star" title="Recommend me a factoring partner" sub="We send you 2–3 trusted options" onPress={() => setF({ factoring_status: 'interested' })} />
        </View>
        {fs === 'interested' ? (
          <View style={{ borderRadius: 12, padding: 12, borderLeftWidth: 4, borderLeftColor: p.ann.info[1], backgroundColor: p.ann.info[0] }}>
            <RowT>We’ll connect you ✓</RowT>
            <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.annBody, marginTop: 3 }}>After you submit, our team reaches out with 2–3 recommended factoring partners — you sign with them directly. Until your factoring is live, add your bank below so settlements can reach you.</Text>
          </View>
        ) : null}
        {fs === 'yes' || fs === 'interested' ? (
          <Lbl label={fs === 'interested' ? 'Pick a recommended factoring partner' : 'Factoring company'}>
            <SuggestField list={fs === 'interested' ? FACTORS : null} accessibilityLabel="Factoring company" value={f.factoring_company} onChangeText={(v) => setF({ factoring_company: v })} placeholder={fs === 'interested' ? 'Tap to see our recommended list' : 'Your factoring company’s name'} />
          </Lbl>
        ) : null}
      </FormSec>
      {fs === 'yes' ? (
        <View style={{ marginTop: 12, borderWidth: 1.5, borderColor: 'rgba(139,92,246,0.4)', backgroundColor: 'rgba(139,92,246,0.07)', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 14, gap: 12 }}>
          <View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
              <View style={{ marginTop: 3 }}>
                <Icon name="bank" size={15} color={p.ink} />
              </View>
              <RowT style={{ flex: 1 }}>Your factor’s REMIT-TO — exactly what brokers need to pay them</RowT>
            </View>
            <RowS style={{ lineHeight: 20 }}>Copy these from your factoring company’s NOA / remittance sheet. Once verified, every broker automatically sees THESE details (never your bank) on the pay panel of every load, with the NOA warning.</RowS>
          </View>
          {fld('Remit-to payee name *', 'fr_title', 'exactly as the factor wrote it')}
          {fld('Factor’s bank *', 'fr_bank')}
          {fld('Factor account #', 'fr_account', undefined, 'number-pad')}
          {fld('Factor routing (ACH)', 'fr_routing', undefined, 'number-pad')}
          {fld('Factor remittance email', 'fr_email', 'payments@factor.com', 'email-address')}
          {fld('Advance % they pay you', 'fr_advance', 'e.g. 95', 'decimal-pad')}
          {fld('Factor fee %', 'fr_fee', 'e.g. 3', 'decimal-pad')}
          {fld('Days the broker gets to pay the factor', 'fr_days', '30', 'number-pad')}
          <NoaUpload f={f} setF={setF} />
          <View style={{ backgroundColor: 'rgba(34,197,94,0.08)', borderWidth: 1, borderColor: 'rgba(34,197,94,0.3)', borderRadius: 11, paddingVertical: 10, paddingHorizontal: 13 }}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Icon name="shield" size={15} color={x('ok', '#4ade80')} sw={2} />
              <Text style={{ flex: 1, fontFamily: w[800], fontSize: 14.4, color: x('ok', '#4ade80') }}>Don’t worry — nothing gets locked</Text>
            </View>
            <RowS style={{ marginTop: 3, lineHeight: 20.6, color: dark ? p.ink2 : p.ink2 }}>Add your own bank below too (recommended): direct-pay / quick-pay brokers and fee settlements use it. Later you can switch ANY broker between factor and direct per-broker (Finance → Factoring), and if you ever leave your factor, one release letter flips everything back. You stay in control.</RowS>
          </View>
        </View>
      ) : null}
      <FormSec icon="bank" title={fs === 'yes' ? 'Your own bank (recommended)' : 'Payout bank account'} sub={fs === 'yes' ? 'Optional with factoring — direct-pay and quick-pay brokers settle here.' : 'Encrypted & tokenized. Settlements are paid to this account.'}>
        {fld('Bank name', 'bank_name', 'e.g. Chase')}
        {fld('Account holder / title', 'account_title', 'Exactly as on your W-9 / authority', undefined, 'Must match your LEGAL company name (sole proprietors: the owner’s name on the W-9) — a different title fails verification.')}
        {fld('Account number', 'account_number', undefined, 'number-pad')}
        {fld('Routing number (ABA)', 'routing_number', '9 digits', 'number-pad')}
      </FormSec>
      <FormSec icon="idcard" title="Name on your tax records" sub="This is Line 1 of your W-9. We ask once here and fill your W-9 with it.">
        {fld('Legal owner name', 'legal_owner_name', 'e.g. Rosa Linda Gonzalez', undefined, 'For most owner-operators it is a person, not the company. Single-member LLC filing on your SSN: put YOUR name; the LLC goes on Line 2.')}
      </FormSec>
      <FormSec icon="phone" title="How should we reach you?" sub="Load offers and updates come this way.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {([['phone', 'Phone call'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'Email']] as const).map(([v, l]) => (
            <Chip2 key={v} on={f.contact_method === v} onPress={() => setF({ contact_method: f.contact_method === v ? '' : v })}>
              {l}
            </Chip2>
          ))}
        </View>
        {fld('WhatsApp number', 'whatsapp', undefined, 'phone-pad')}
      </FormSec>
    </View>
  );
}

/** the factor's NOA letter (PDF), sent through the same gates as every other upload */
function NoaUpload({ f, setF }: { f: Prof; setF: (p: Partial<Prof>) => void }) {
  const { p, x } = useCp();
  const gates = useDocGates(f.company || null);
  const [busy, setBusy] = useState('');
  const [line, setLine] = useState<{ t: string; c: string }>(f.noa_uploaded ? { t: '✓ NOA letter attached', c: x('ok', '#4ade80') } : { t: '', c: '' });
  const pick = async () => {
    let file;
    try {
      file = await pickDoc(['pdf']);
    } catch (e) {
      return toast(errOf(e, 'Could not open the file.'), 'urgent');
    }
    if (!file) return setLine({ t: 'Choose the factor’s NOA PDF first.', c: x('danger', '#f87171') });
    setBusy('Checking…');
    const g = await gates.check(file, 'noa', false);
    if (g === false) {
      setBusy('');
      return setLine({ t: 'Nothing submitted — attach the corrected NOA when ready.', c: x('ink3', '#94a3b8') });
    }
    setBusy('Uploading…');
    try {
      const m = await uploadDocument(file, 'noa');
      await saveDocument('noa', m.fileName, m.path, g.verdict);
      setF({ noa_uploaded: true, noa_path: m.path });
      setLine({ t: '✓ NOA letter attached — LoadBoot verifies it against your remit-to', c: x('ok', '#4ade80') });
    } catch (e) {
      setLine({ t: errOf(e, 'Upload failed.'), c: x('danger', '#f87171') });
    }
    setBusy('');
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
        <View style={{ marginTop: 3 }}>
          <Icon name="docs" size={15} color={p.ink} />
        </View>
        <RowT style={{ flex: 1 }}>The NOA letter itself (PDF from your factoring company)</RowT>
      </View>
      <RowS style={{ marginTop: 3, marginBottom: 6 }}>Your factor emails you this letter when you sign with them — attach it here (or later under Documents).</RowS>
      <CpBtn size="sm" ghost icon={f.noa_uploaded ? 'check' : busy ? undefined : 'upload'} title={f.noa_uploaded ? 'Uploaded' : busy || 'Upload NOA'} busy={!!busy} disabled={!!f.noa_uploaded} onPress={pick} />
      {line.t ? <RowS style={{ color: line.c, marginTop: 6 }}>{line.t}</RowS> : null}
      {gates.ui}
    </View>
  );
}

// ---------------------------------------------------------------- step 4 — Dispatch preferences

function Step3({ f, dpf, setP, auto, edit }: { f: Prof; dpf: Prefs; setP: (p: Partial<Prefs>) => void; auto: Record<string, string>; edit: (n: number) => void }) {
  const { p, x, dark } = useCp();
  const [lane, setLane] = useState('');
  const eq = list(dpf.preferred_equipment), lanes = list(dpf.preferred_lanes);
  const flip = (key: 'preferred_equipment' | 'preferred_lanes', cur: string[], v: string) => setP({ [key]: (cur.includes(v) ? cur.filter((c) => c !== v) : [...cur, v]).join(', ') });
  const addLane = () => {
    const v = lane.trim();
    if (v && !lanes.includes(v)) setP({ preferred_lanes: [...lanes, v].join(', ') });
    setLane('');
  };
  const toggle = (k: string) => setP({ haul_types: dpf.haul_types.includes(k) ? dpf.haul_types.filter((h) => h !== k) : [...dpf.haul_types, k] });
  const eqAll = EQUIP.concat(eq.filter((e) => !EQUIP.includes(e)));
  return (
    <View>
      <FormSec icon="tag" title="Your rate floor *" sub="We never offer you a load that pays less per mile than this.">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontFamily: w[800], fontSize: 22, color: p.ink }}>$</Text>
          <Field accessibilityLabel="Minimum rate, dollars per mile" value={dpf.min_rpm} onChangeText={(v) => setP({ min_rpm: v.replace(/[^0-9.]/g, '') })} placeholder="2.25" keyboardType="decimal-pad" style={{ flex: 1 }} />
          <Text style={{ fontFamily: w[700], fontSize: 14.4, color: x('ink3', '#94a3b8') }}>per mile</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {RPM_QUICK.map((r) => (
            <Chip2 key={r} on={Number(dpf.min_rpm) === Number(r)} onPress={() => setP({ min_rpm: r })}>
              {'$' + r}
            </Chip2>
          ))}
        </View>
      </FormSec>
      <FormSec icon="truck" title="Equipment to dispatch *" sub="Loads are only offered for the types switched on here.">
        <Lbl label="Preferred equipment" auto={auto.preferred_equipment}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {eqAll.map((e) => (
              <Chip2 key={e} on={eq.includes(e)} onPress={() => flip('preferred_equipment', eq, e)}>
                {e}
              </Chip2>
            ))}
          </View>
        </Lbl>
      </FormSec>
      <FormSec icon="nav" title="Where you like to run *" sub="Pick regions, or add your own city, state or lane.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {REGIONS.concat(lanes.filter((l) => !REGIONS.includes(l))).map((r) => (
            <Chip2 key={r} on={lanes.includes(r)} onPress={() => flip('preferred_lanes', lanes, r)}>
              {r}
            </Chip2>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Field accessibilityLabel="Add a city, state or lane" value={lane} onChangeText={setLane} onSubmitEditing={addLane} placeholder="Add your own: TX, Atlanta, Dallas → Chicago" style={{ flex: 1 }} returnKeyType="done" />
          <CpBtn size="sm" ghost icon="plus" title="Add" onPress={addLane} disabled={!lane.trim()} />
        </View>
        <Lbl label="Max deadhead" sub="Empty miles you accept to reach a pickup.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {DEADHEAD.map((r) => (
              <Chip2 key={r} on={dpf.max_deadhead_miles === r} onPress={() => setP({ max_deadhead_miles: dpf.max_deadhead_miles === r ? '' : r })}>
                {r + ' mi'}
              </Chip2>
            ))}
          </View>
        </Lbl>
        <Lbl label="How do you run?" sub="Optional — leave all off and we show every length of haul.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {[['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']].map(([k, l, b]) => (
              <Chip2 key={k} on={dpf.haul_types.includes(k)} sub={b} onPress={() => toggle(k)}>
                {l}
              </Chip2>
            ))}
          </View>
        </Lbl>
      </FormSec>
      <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: p.line, padding: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
        <Icon name="pin" size={16} color="#10b981" sw={2} />
        <Text style={{ flex: 1, fontFamily: w[500], fontSize: 13.12, lineHeight: 19, color: p.ink2 }}>
          {'Home base '}
          <Text style={{ fontFamily: w[800], color: p.ink }}>{f.home_base || '—'}</Text>
          {f.radius_miles ? ' · ' + f.radius_miles + ' mi' : ''}
          {' — already saved from step 2.'}
        </Text>
        <Text accessibilityRole="button" onPress={() => edit(1)} style={{ fontFamily: w[800], fontSize: 13.12, color: x('link', '#0883F7'), paddingVertical: 8 }}>
          Edit
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- step 6 — Review & submit

function Review({ f, dpf, comp, edit }: { f: Prof; dpf: Prefs; comp: any; edit: (n: number) => void }) {
  const { p, x } = useCp();
  const [fleet, setFleet] = useState<{ trucks: any[]; drivers: any[] } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => onFleetSaved(() => setRound((n) => n + 1)), []);
  useEffect(() => {
    let on = true;
    Promise.all([rpc<any[]>('cc_pocket_trucks').catch(() => []), rpc<any[]>('cc_pocket_drivers').catch(() => [])]).then(([t, dr]) => on && setFleet({ trucks: t || [], drivers: dr || [] }));
    return () => {
      on = false;
    };
  }, [round]);
  const today = new Date().toISOString().slice(0, 10);
  const live = (r: any) => String(r.status || 'active') !== 'inactive';
  const truck = fleet ? fleet.trucks.find(live) : null;
  const driver = fleet ? fleet.drivers.find((r) => live(r) && String(r.license_exp || '') > today && String(r.medical_exp || '') > today) : null;
  const fs = f.factoring_status;
  const mand = ((comp && comp.requirements) || []).filter((r: any) => r.mandatory);
  const sent = mand.filter((r: any) => !['missing', 'expired', 'rejected'].includes(String(r.status || 'missing').toLowerCase())).length;
  const need = (ok: boolean, title: string, sub: string, cta: string, go: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: p.line }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? '#10b981' : 'rgba(252,83,5,0.14)' }}>
        <Icon name={ok ? 'check' : 'alert'} size={13} color={ok ? '#FFFFFF' : '#FC5305'} sw={2.6} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[700], fontSize: 13.76, color: p.ink }}>{title}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#94a3b8') }}>{sub}</Text>
      </View>
      {ok ? null : <CpBtn size="sm" title={cta} onPress={go} />}
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <ReviewCard icon="truck" title="Ready to dispatch">
        <RowS style={{ marginTop: 0, marginBottom: 6 }}>A truck and a legal driver must be on file before we can offer you loads. The forms open already filled from your answers.</RowS>
        {need(!!truck, truck ? 'Truck ' + (truck.unit_no || '') + ' on file' : 'Add your first truck', truck ? [truck.equipment, truck.vin].filter(Boolean).join(' · ') : 'Unit number, VIN and payload — equipment and home base are filled in.', 'Add truck', () => openTruckForm(truckPrefill(f, dpf)))}
        {need(!!driver, driver ? 'Driver ' + (driver.name || '') + ' on file' : 'Add your first driver', driver ? 'Licence and medical card are current' : f.owner_drives === 'employed' ? 'Name, licence expiry and medical card expiry.' : 'Your name and phone are filled in — add licence and medical card expiry.', 'Add driver', () => openDriverForm(driverPrefill(f)))}
        {mand.length ? need(sent === mand.length, 'Required documents', sent + ' of ' + mand.length + ' sent', 'Open', () => edit(4)) : null}
      </ReviewCard>
      <ReviewCard icon="building" title="Company & authority" onEdit={() => edit(0)} rows={[['Company', f.company], ['Contact', [f.contact_name, f.phone].filter(Boolean).join(' · ')], ['MC / DOT', (f.mc || '—') + ' / ' + (f.dot || '—')]]} />
      <ReviewCard icon="pin" title="Operation & equipment" onEdit={() => edit(1)} rows={[['Home base', f.home_base + (f.home_base && f.radius_miles ? ' · ' + f.radius_miles + ' mi' : '')], ['Equipment', f.equipment_types.join(', ')], ['Trucks', f.truck_count], ['Who drives', ({ owner: 'I drive', employed: 'My drivers', both: 'Both' } as Record<string, string>)[f.owner_drives] || 'Not answered']]} />
      <ReviewCard icon="wallet" title="Factoring & payment" onEdit={() => edit(2)} rows={[['Factoring', [fs === 'yes' ? 'Yes' : fs === 'no' ? 'No — direct pay' : fs === 'interested' ? 'Wants a recommendation' : '', f.factoring_company].filter(Boolean).join(' · ')], ['Payout', fs === 'yes' ? 'Via ' + (f.factoring_company || 'factor') + (f.fr_title ? ' — remit-to ' + f.fr_title : '') + (f.fr_days ? ' · broker pays in ' + f.fr_days + 'd' : '') : f.bank_name ? f.bank_name + ' ····' + f.account_number.slice(-4) : 'Not entered in this visit']]} />
      <ReviewCard icon="nav" title="Dispatch preferences" onEdit={() => edit(3)} rows={[['Rate floor', dpf.min_rpm ? '$' + dpf.min_rpm + ' / mile' : ''], ['Lanes', dpf.preferred_lanes], ['Equipment', dpf.preferred_equipment]]} />
    </View>
  );
}
