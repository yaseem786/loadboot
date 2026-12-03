// Onboarding — a native copy of loadOnboarding() in app/carrier/app.js (:9003): six steps — Company & authority
// (FMCSA verify, also run silently on Continue) → Operation & equipment → Factoring & payment (factor remit-to, NOA
// letter, payout bank, legal owner) → Dispatch preferences (required) → Documents (./onboarding/docs-step.tsx) →
// Review & submit, with "Back" / "Save & continue" (each step's checks and server saves exactly as on the web) and
// the "Submitted for review" card. The progress figure is lbOnboardingPct (lib/onboarding.ts).
// Web → native: the wizard's in-page answers → a module-level draft kept while the app is open (leaving the tab
// does not lose typed answers, as a browser tab keeps them while it stays open); <datalist> → a suggestion list;
// sessionStorage 'lb:onb:jump' → ONB_JUMP. Differs on purpose (owner's ask): line icons instead of emoji.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, type ScrollViewInstance } from 'react-native';

import { CpBtn, CpCard, Grad, Icon, RowS, RowT } from '@/components/cp';
import { Field, Row as CpRow, Select } from '@/components/cpx';
import { useDocGates } from '@/components/doc-gates';
import { toast } from '@/components/toast';
import { US_CITIES } from '@/data/us-places';
import { rpc, useCarrier } from '@/lib/carrier';
import { fmcsaScreen, fmcsaVerify, pickDoc, saveDocument, uploadDocument, type FmcsaScreen } from '@/lib/documents';
import { DeepScroll } from '@/lib/deep';
import { EQUIP, FACTORS, ONB_JUMP, onboardingPct, prefsOf, profOf, saveBank, savePrefs, saveProfile, STEPS, type Prefs, type Prof } from '@/lib/onboarding';
import { Chip2 } from '@/screens/post-truck';
import { DocsStep } from '@/screens/onboarding/docs-step';
import { Fld, SuggestField } from '@/screens/onboarding/parts';
import { useCp, w } from '@/theme/cp';

type Fm = { res: any; scr: FmcsaScreen } | null;
type Draft = { f: Prof; dpf: Prefs; st: number; fm: Fm };
// kept until the app closes; written only from an effect (React compiler rules)
const DRAFT: { v: Draft | null } = { v: null };

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);
const say = (m: string, tone: string, title: string) => toast(m, tone, title);

export default function Onboarding() {
  const { p, dark } = useCp();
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
        base = { f: profOf(prof), dpf: prefsOf(dp), st: 0, fm: null };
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
            <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(22,163,74,0.12)' }}>
              <Icon name="check" size={32} color="#16a34a" sw={2.4} />
            </View>
            <Text style={{ fontFamily: w[800], fontSize: 18.7, color: p.ink, marginTop: 12, marginBottom: 4 }}>Submitted for review</Text>
            <RowS style={{ textAlign: 'center' }}>Thanks! Our team is reviewing your onboarding. You’ll get a notification when it’s approved.</RowS>
            <CpBtn size="sm" title="Back to dashboard" onPress={() => go('dashboard')} style={{ alignSelf: 'center', marginTop: 14 }} />
          </View>
        </CpCard>
      </ScrollView>
    );

  if (!d) return <View style={{ flex: 1, backgroundColor: p.bg }} />;
  const { f, dpf, st, fm } = d;
  const setF = (patch: Partial<Prof>) => setD((o) => (o ? { ...o, f: { ...o.f, ...patch } } : o));
  const setP = (patch: Partial<Prefs>) => setD((o) => (o ? { ...o, dpf: { ...o.dpf, ...patch } } : o));
  const setSt = (n: number) => {
    setD((o) => (o ? { ...o, st: n } : o));
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const refreshComp = () => rpc<any>('cc_pocket_compliance').then(setComp, () => {});
  const pct = onboardingPct(f, comp).pct;

  const next = async () => {
    setBusy('Saving…');
    try {
      let fmNow = fm;
      if (st === 0) {
        if (!f.company.trim() || !f.contact_name.trim() || (!f.mc.trim() && !f.dot.trim())) throw new Error('Company name, your name, and MC or DOT number are required to continue.');
        if (!fmNow) {
          // the carrier skipped Verify — run the FMCSA screen before allowing continue (unreachable = review flag, not a pass)
          setBusy('Checking FMCSA…');
          try {
            const r = (await fmcsaVerify({ mc: f.mc.trim() || null, dot: f.dot.trim() || null })) || {};
            fmNow = { res: r, scr: fmcsaScreen(r) };
          } catch {
            fmNow = { res: null, scr: fmcsaScreen(null) };
          }
          setD((o) => (o ? { ...o, fm: fmNow } : o));
        }
        if (fmNow && fmNow.scr.block) throw new Error(fmNow.scr.msg || 'FMCSA shows this authority as INACTIVE or out of service — onboarding is blocked until your authority is active again.');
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
        if (bad.length) throw new Error('Required documents still missing: ' + bad.join(' · ') + '. Upload each one (“In review” is enough) before continuing.');
      }
      await saveProfile(f);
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
      await saveProfile(f);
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
  if (st === 0) body = <Step0 f={f} setF={setF} fm={fm} setFm={(v) => setD((o) => (o ? { ...o, fm: v } : o))} />;
  else if (st === 1) body = <Step1 f={f} setF={setF} />;
  else if (st === 2) body = <Step2 f={f} setF={setF} />;
  else if (st === 3) body = <Step3 dpf={dpf} setP={setP} />;
  else if (st === 4) body = <DocsStep hazmat={f.hazmat} carrier={f.company} onComp={refreshComp} />;
  else body = <Review f={f} dpf={dpf} />;

  return (
    <DeepScroll ref={scroll} contentContainerStyle={{ padding: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
      <CpCard>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
          <Text style={{ flex: 1, fontFamily: w[700], fontSize: 16, lineHeight: 20, color: p.ink }}>{'Step ' + (st + 1) + ' of ' + STEPS.length + ' — ' + STEPS[st]}</Text>
          <RowS style={{ marginTop: 0 }}>{pct + '%'}</RowS>
        </View>
        <View style={{ height: 8, borderRadius: 6, overflow: 'hidden', backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#eef2f8', marginBottom: 16 }}>
          <View style={{ width: pct + '%', height: 8, borderRadius: 6, overflow: 'hidden' }}>
            <Grad colors={['#0883F7', '#60a5fa']} angle={90} />
          </View>
        </View>
        <View style={{ minHeight: 180 }}>{body}</View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 18 }}>
          {st > 0 ? <CpBtn size="sm" ghost icon="chevL" title="Back" onPress={() => setSt(st - 1)} disabled={!!busy} /> : <View />}
          {st < STEPS.length - 1 ? (
            <CpBtn size="sm" title={busy || 'Save & continue'} busy={!!busy} onPress={next} />
          ) : (
            <CpBtn size="sm" icon={busy ? undefined : 'send'} title={busy || 'Submit for review'} busy={!!busy} onPress={submit} />
          )}
        </View>
      </CpCard>
    </DeepScroll>
  );
}

// ---------------------------------------------------------------- step 1 — Company & authority

function Step0({ f, setF, fm, setFm }: { f: Prof; setF: (p: Partial<Prof>) => void; fm: Fm; setFm: (v: Fm) => void }) {
  const { p, x } = useCp();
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
      r = r || {};
      const cr = r.carrier || r.result || r;
      const patch: Partial<Prof> = {};
      const nm = cr && (cr.legalName || cr.legal_name || cr.dbaName || cr.name);
      if (nm) patch.company = nm;
      if (cr && cr.phone && !f.phone.trim()) patch.phone = String(cr.phone);
      if (cr && cr.mcNumber) patch.mc = String(cr.mcNumber).replace(/\D/g, '');
      if (cr && cr.dotNumber) patch.dot = String(cr.dotNumber);
      setF(patch);
      const scr = fmcsaScreen(r);
      setFm({ res: r, scr });
      if (scr.block || scr.flag) toast(scr.msg || '', scr.block ? 'urgent' : 'action', scr.title);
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
  const kv = (k: string, v: string, bold?: boolean) => (
    <CpRow style={{ flexWrap: 'nowrap' }}>
      <Text style={{ fontFamily: w[400], fontSize: 14.4, color: p.ink }}>{k}</Text>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: bold ? w[800] : w[400], fontSize: 14.4, color: p.ink }}>{v}</Text>
    </CpRow>
  );
  return (
    <View style={{ gap: 12 }}>
      <Fld label="Company / carrier name">
        <Field value={f.company} onChangeText={(v) => setF({ company: v })} placeholder="Acme Trucking LLC" />
      </Fld>
      <Fld label="Your name">
        <Field value={f.contact_name} onChangeText={(v) => setF({ contact_name: v })} />
      </Fld>
      <Fld label="Phone">
        <Field value={f.phone} onChangeText={(v) => setF({ phone: v })} keyboardType="phone-pad" />
      </Fld>
      <Fld label="MC number">
        <Field value={f.mc} onChangeText={(v) => setF({ mc: v })} placeholder="6, 7 or 8 digits" keyboardType="number-pad" />
      </Fld>
      <Fld label="DOT number">
        <Field value={f.dot} onChangeText={(v) => setF({ dot: v })} placeholder="e.g. 1234567" keyboardType="number-pad" />
      </Fld>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
        <View style={{ marginTop: 3 }}>
          <Icon name="info" size={14} color="#0883F7" sw={2} />
        </View>
        <RowS style={{ flex: 1, marginTop: 0 }}>Your MC can be 6, 7 or 8 digits — FMCSA issues 8-digit dockets to newer authorities and all of them are valid here. Enter it exactly as FMCSA shows it, without the “MC” prefix.</RowS>
      </View>
      <RowS style={{ marginTop: 0 }}>Verify your authority live with FMCSA — instant, nothing to upload for THIS step. (Insurance, W-9 and other documents come later, at the Documents step.)</RowS>
      <CpBtn size="sm" icon={busy ? undefined : 'shield'} title={busy || 'Verify with FMCSA'} busy={!!busy} onPress={verify} />
      {err ? <Text style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 20, color: x('danger', '#f87171') }}>{err}</Text> : null}
      {fm && fm.res ? (
        <CpCard style={{ padding: 14 }}>
          {kv('Legal name', String(g('legal_name') || g('name') || f.company || '—'), true)}
          {kv('Authority', String(g('authority_status') || g('authority') || g('operating_status') || g('allowed_to_operate') || 'checked'), true)}
          {kv('Safety rating', String(g('safety_rating') || 'none'))}
          {ann ? (
            <View style={{ marginTop: 8, borderRadius: 12, padding: 12, backgroundColor: annBg, borderLeftWidth: 4, borderLeftColor: annLine }}>
              <Text style={{ fontFamily: w[800], fontSize: 14.4, color: p.ink }}>{ann.title}</Text>
              <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.annBody, marginTop: 3 }}>{ann.msg}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 5, alignItems: 'flex-start', marginTop: 8 }}>
            <View style={{ marginTop: 3 }}>
              <Icon name="check" size={13} color={x('ok', '#4ade80')} sw={2.2} />
            </View>
            <RowS style={{ flex: 1, marginTop: 0 }}>Live from FMCSA (SAFER/QCMobile). Verified authority strengthens your profile.</RowS>
          </View>
        </CpCard>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- step 2 — Operation & equipment

function Step1({ f, setF }: { f: Prof; setF: (p: Partial<Prof>) => void }) {
  const toggleEq = (e: string) => setF({ equipment_types: f.equipment_types.includes(e) ? f.equipment_types.filter((x) => x !== e) : [...f.equipment_types, e] });
  return (
    <View style={{ gap: 12 }}>
      <Fld label="Home base (city, ST)">
        <SuggestField list={US_CITIES} value={f.home_base} onChangeText={(v) => setF({ home_base: v })} placeholder="Dallas, TX" />
      </Fld>
      <Fld label="Search radius (miles)">
        <Field value={f.radius_miles} onChangeText={(v) => setF({ radius_miles: v })} placeholder="300" keyboardType="number-pad" />
      </Fld>
      <Fld label="Number of trucks">
        <Field value={f.truck_count} onChangeText={(v) => setF({ truck_count: v })} placeholder="1" keyboardType="number-pad" />
      </Fld>
      <Fld label="Equipment types">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {EQUIP.map((e) => (
            <Chip2 key={e} on={f.equipment_types.includes(e)} onPress={() => toggleEq(e)}>
              {e}
            </Chip2>
          ))}
        </View>
      </Fld>
      <Fld label="Who drives?" sub="An owner-operator drives their own truck. With a hired driver you are a fleet owner, and different loads suit you.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 1 }}>
          {([['owner', 'I drive'], ['employed', 'My drivers do'], ['both', 'Both']] as const).map(([v, l]) => (
            <Chip2 key={v} on={f.owner_drives === v} onPress={() => setF({ owner_drives: v })}>
              {l}
            </Chip2>
          ))}
        </View>
      </Fld>
      <Fld label="Haul hazmat">
        <Chip2
          on={f.hazmat}
          style={{ alignItems: 'center' }}
          onPress={() => {
            setF({ hazmat: !f.hazmat });
            if (!f.hazmat) toast('You will need 3 documents at the Documents step: PHMSA Hazmat Registration · Driver CDL Hazmat (H) Endorsement · Hazmat Liability Insurance COI. Hazmat loads unlock after the Command Center approves all three.', 'action', 'Hazmat — 3 documents required');
          }}>
          Haul hazmat
        </Chip2>
      </Fld>
      {/* bl_pref_0533 — unanswered stays unanswered (null); tapping the chosen answer again clears it */}
      <Fld label="Available weekends" sub="Saturday pickups / Sunday deliveries">
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {([[true, 'Yes'], [false, 'No']] as const).map(([v, l]) => (
            <Chip2 key={l} on={f.weekend_ok === v} onPress={() => setF({ weekend_ok: f.weekend_ok === v ? null : v })}>
              {l}
            </Chip2>
          ))}
        </View>
      </Fld>
    </View>
  );
}

// ---------------------------------------------------------------- step 3 — Factoring & payment

function Step2({ f, setF }: { f: Prof; setF: (p: Partial<Prof>) => void }) {
  const { p, x, dark } = useCp();
  const fld = (label: string, key: keyof Prof, ph?: string, kb?: 'number-pad' | 'decimal-pad' | 'email-address' | 'phone-pad') => (
    <Fld key={key} label={label}>
      <Field accessibilityLabel={label} value={String(f[key] ?? '')} onChangeText={(v) => setF({ [key]: v } as Partial<Prof>)} placeholder={ph} keyboardType={kb} autoCapitalize={kb === 'email-address' ? 'none' : undefined} />
    </Fld>
  );
  const fs = f.factoring_status;
  return (
    <View style={{ gap: 12 }}>
      <RowS style={{ marginTop: 0 }}>We don’t manage your factoring — we only need to know where money flows: after delivery we route your invoice/BOL paperwork to the right place, and your dispatch fee is collected the right way.</RowS>
      {fs === 'interested' ? (
        <View style={{ borderRadius: 12, padding: 12, borderLeftWidth: 4, borderLeftColor: p.ann.info[1], backgroundColor: p.ann.info[0] }}>
          <RowT>We’ll connect you ✓</RowT>
          <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.annBody, marginTop: 3 }}>After you submit, our team reaches out with 2–3 recommended factoring partners — you sign with them directly. Until your factoring is live, add your bank below so settlements can reach you.</Text>
        </View>
      ) : null}
      <Fld label="Factoring">
        <Select title="Factoring" value={fs} onChange={(v) => setF({ factoring_status: v })} options={[['', '—'], ['yes', 'I use factoring'], ['no', 'No factoring — pay me direct'], ['interested', 'Recommend me a factoring partner']]} />
      </Fld>
      <Fld label={fs === 'interested' ? 'Pick a recommended factoring partner' : 'Factoring company'}>
        <SuggestField list={fs === 'interested' ? FACTORS : null} value={f.factoring_company} onChangeText={(v) => setF({ factoring_company: v })} placeholder={fs === 'interested' ? 'Tap to see our recommended list' : 'Your factoring company’s name'} />
      </Fld>
      <Fld label="Preferred contact">
        <Select title="Preferred contact" value={f.contact_method} onChange={(v) => setF({ contact_method: v })} options={[['', '—'], ['phone', 'Phone'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'Email']]} />
      </Fld>
      {fld('WhatsApp number', 'whatsapp', undefined, 'phone-pad')}
      <Fld label="Bank account for settlement payouts" sub="Encrypted & tokenized. Factoring carriers: optional but RECOMMENDED — direct-pay / quick-pay brokers and your dispatch fee can settle here while factored loads pay via your factor. No factoring: required. The account title MUST match your legal company name (sole proprietors: the owner’s name on the W-9) — mismatched titles fail verification." />
      <Fld label="Who the IRS has on file" sub="On a W-9 this is Line 1, and for most owner-operators it is a person, not the company. If your LLC is single-member and files on your SSN, put YOUR name here and the LLC goes on Line 2. Getting this one line wrong is the most common reason a W-9 comes back." />
      {fld('Legal owner name — exactly as on your tax records', 'legal_owner_name', 'e.g. Rosa Linda Gonzalez')}
      {fld('Bank name', 'bank_name', 'e.g. Chase')}
      {fld('Account holder / title — must match your LEGAL company name', 'account_title', 'Exactly as on your W-9 / authority')}
      {fld('Account number', 'account_number', undefined, 'number-pad')}
      {fld('Routing number (ABA)', 'routing_number', '9 digits', 'number-pad')}
      {fs === 'yes' ? (
        <View style={{ borderWidth: 1.5, borderColor: 'rgba(139,92,246,0.4)', backgroundColor: 'rgba(139,92,246,0.07)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, gap: 12 }}>
          <View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
              <View style={{ marginTop: 3 }}>
                <Icon name="bank" size={15} color={p.ink} />
              </View>
              <RowT style={{ flex: 1 }}>Your factor’s REMIT-TO — exactly what brokers need to pay them</RowT>
            </View>
            <RowS style={{ lineHeight: 20 }}>Copy these from your factoring company’s NOA / remittance sheet. Once verified, every broker automatically sees THESE details (never your bank) on the pay panel of every load, with the NOA warning. Upload the NOA letter itself at the Documents step (type: Notice of assignment).</RowS>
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

function Step3({ dpf, setP }: { dpf: Prefs; setP: (p: Partial<Prefs>) => void }) {
  const { x } = useCp();
  const fld = (label: string, key: 'min_rpm' | 'preferred_equipment' | 'preferred_lanes' | 'max_deadhead_miles', ph: string, kb?: 'decimal-pad' | 'number-pad') => (
    <Fld label={label}>
      <Field accessibilityLabel={label} value={dpf[key]} onChangeText={(v) => setP({ [key]: v })} placeholder={ph} keyboardType={kb} />
    </Fld>
  );
  const toggle = (k: string) => setP({ haul_types: dpf.haul_types.includes(k) ? dpf.haul_types.filter((h) => h !== k) : [...dpf.haul_types, k] });
  return (
    <View style={{ gap: 12 }}>
      <RowS style={{ marginTop: 0 }}>Required — these drive your best-match loads: the AI Pilot and your dispatcher only push loads that fit your minimum rate, equipment and lanes. You can change them any time in Account.</RowS>
      {fld('Minimum rate ($/mi) *', 'min_rpm', 'e.g. 2.25', 'decimal-pad')}
      {fld('Preferred equipment (comma separated) *', 'preferred_equipment', 'Dry Van, Reefer')}
      {fld('Preferred lanes / regions (comma separated) *', 'preferred_lanes', 'TX, Atlanta, Midwest')}
      {fld('Max deadhead (miles)', 'max_deadhead_miles', 'e.g. 250', 'number-pad')}
      <Fld label="Home base">
        <SuggestField list={US_CITIES} value={dpf.home_base} onChangeText={(v) => setP({ home_base: v })} placeholder="Dallas, TX" />
      </Fld>
      <View>
        <RowS style={{ marginTop: 0, marginBottom: 6, fontFamily: w[700] }}>How do you run? (optional — pick all that apply)</RowS>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']].map(([k, l, b]) => (
            <CpBtn key={k} size="sm" ghost={!dpf.haul_types.includes(k)} title={l + ' · ' + b} onPress={() => toggle(k)} />
          ))}
        </View>
        <RowS style={{ marginTop: 6, color: x('ink3', '#94a3b8') }}>Leave all three off and we show you every length of haul.</RowS>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- step 6 — Review & submit

function Review({ f, dpf }: { f: Prof; dpf: Prefs }) {
  const { p } = useCp();
  const row = (k: string, v: string) => (
    <CpRow key={k} style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
      <RowT style={{ flexShrink: 0, maxWidth: '40%' }}>{k}</RowT>
      <Text style={{ flexShrink: 1, textAlign: 'right', fontFamily: w[400], fontSize: 14.4, lineHeight: 22, color: p.ink }}>{v || '—'}</Text>
    </CpRow>
  );
  const fs = f.factoring_status;
  return (
    <View>
      <RowS style={{ marginTop: 0, marginBottom: 4 }}>Check your details, then submit. Our team reviews and approves your account.</RowS>
      {row('Company', f.company)}
      {row('Contact', [f.contact_name, f.phone].filter(Boolean).join(' · '))}
      {row('MC / DOT', (f.mc || '—') + ' / ' + (f.dot || '—'))}
      {row('Home base', f.home_base)}
      {row('Equipment', f.equipment_types.join(', '))}
      {row('Trucks', f.truck_count)}
      {row('Factoring', [fs === 'yes' ? 'Yes' : fs === 'no' ? 'No — direct pay' : fs === 'interested' ? 'Wants a recommendation' : '', f.factoring_company].filter(Boolean).join(' · '))}
      {row('Payout', fs === 'yes' ? 'Via ' + (f.factoring_company || 'factor') + (f.fr_title ? ' — remit-to ' + f.fr_title : '') + (f.fr_days ? ' · broker pays in ' + f.fr_days + 'd' : '') : f.bank_name ? f.bank_name + ' ····' + f.account_number.slice(-4) : '—')}
      {row('Dispatch prefs', (dpf.min_rpm ? '$' + dpf.min_rpm + '/mi min' : '—') + (dpf.preferred_lanes ? ' · ' + dpf.preferred_lanes : ''))}
    </View>
  );
}

