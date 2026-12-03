// "Verify your phone number" dashboard card — a native copy of phoneVerifyCard() in
// app/carrier/phone-verify.js (bl_onb_0490, bl_onb_0598). Steps: start → confirm (or change number)
// → code (we call, a voice reads 6 digits) → prefs → done. All rules live in Postgres
// (carrier_phone_status / _call / _code); this file only draws the steps.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, Text, View, type TextStyle } from 'react-native';

import { CpBtn, Grad, RowS, RowT } from '@/components/cp';
import { Field } from '@/components/cpx';
import { rpc } from '@/lib/carrier';
import { rpcFast } from '@/lib/rcache';
import { useCp, w } from '@/theme/cp';

const fmt = (ph: unknown) => {
  const d = String(ph || '').replace(/\D/g, '').slice(-10);
  return d.length === 10 ? '+1 (' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : String(ph || '');
};
const mask = (ph: unknown) => {
  const d = String(ph || '').replace(/\D/g, '').slice(-10);
  return d.length === 10 ? '+1 (' + d.slice(0, 3) + ') ***-' + d.slice(6) : String(ph || '');
};

// The green "Phone verified" banner has an ✕ and leaves by itself 2 days after verified_at.
// The ✕ is remembered per verification (key carries verified_at), so a later re-verify shows it again.
const DONE_MS = 2 * 24 * 3600 * 1000;
const doneKey = (st: any) => 'lb.phoneVerified.hide.' + ((st && st.verified_at) || '');
const doneFresh = (st: any) => {
  const t = st && st.verified_at ? new Date(st.verified_at).getTime() : Date.now();
  return Date.now() - t < DONE_MS;
};
const secsLeft = (st: any) => (st && st.next_call_at ? Math.max(0, Math.ceil((new Date(st.next_call_at).getTime() - Date.now()) / 1000)) : 0);

const SITE = 'https://loadboot.com'; // the web links are relative: /terms.html#s11, /privacy.html#sms
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

type Step = 'start' | 'confirm' | 'change' | 'code' | 'prefs' | 'done';

export function PhoneVerifyCard() {
  const { p, x } = useCp();
  const [st, setSt] = useState<any>(null);
  const [show, setShow] = useState(false);
  const [step, setStep] = useState<Step>('start');
  const [target, setTarget] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [num, setNum] = useState('');
  const [code, setCode] = useState('');
  const [sms, setSms] = useState(false);
  const [wa, setWa] = useState(false);
  const [, setTick] = useState(0);
  const lock = useRef(false);

  // load() :30
  useEffect(() => {
    let alive = true;
    (async () => {
      let s: any = null;
      try {
        s = await rpcFast('carrier_phone_status', {});
      } catch {
        s = null;
      }
      if (!alive || !s || !s.applies) return;
      let next: Step = 'start';
      if (s.verified) {
        if (!doneFresh(s)) return;
        const hidden = await AsyncStorage.getItem(doneKey(s)).then((v) => v === '1', () => false);
        if (!alive || hidden) return;
        next = s.prefs_saved_at ? 'done' : 'prefs';
      }
      if (s.pending && next === 'start') {
        next = 'code';
        setTarget(s.pending.to);
      }
      setSt(s);
      setStep(next);
      setShow(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // the "Call again in 0:SS" countdown ticks once a second while the code step is on screen
  useEffect(() => {
    if (!show || step !== 'code') return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [show, step]);

  if (!show) return null;

  const to = (s: Step) => {
    setStep(s);
    setErr('');
    setNum('');
    setCode('');
  };

  // call() :41 — the web redraws the step first, which empties the field
  const call = async (n: string | null) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr('');
    setNum('');
    setCode('');
    try {
      const r = await rpc<any>('carrier_phone_call', { p_phone: n || null });
      if (r && r.already) setStep(st && st.prefs_saved_at ? 'done' : 'prefs');
      else if (r && r.ok) {
        setStep('code');
        setTarget(r.to);
        setSt((v: any) => ({ ...v, next_call_at: r.next_call_at }));
      } else {
        setErr((r && r.why) || 'The call could not be placed. Try again in a minute.');
        if (r && r.next_call_at) setSt((v: any) => ({ ...v, next_call_at: r.next_call_at }));
      }
    } catch {
      setErr('The call could not be placed. Try again in a minute.');
    }
    lock.current = false;
    setBusy(false);
  };

  // check() :52
  const check = async (c: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr('');
    setCode('');
    try {
      const r = await rpc<any>('carrier_phone_code', { p_code: c });
      if (r && r.ok) {
        setStep('prefs');
        setSt((v: any) => ({ ...v, phone: r.phone, verified: true, verified_at: r.verified_at || new Date().toISOString() }));
      } else setErr((r && r.why) || 'That code doesn’t match.');
    } catch {
      setErr('Could not check the code. Try again.');
    }
    lock.current = false;
    setBusy(false);
  };

  // savePrefs() :63 — both boxes start unticked and both are optional
  const savePrefs = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr('');
    const a = sms;
    const b = wa;
    setSms(false);
    setWa(false);
    try {
      const r = await rpc<any>('carrier_contact_prefs_set', { p_sms: !!a, p_whatsapp: !!b });
      if (r && r.ok) {
        setStep('done');
        setSt((v: any) => ({ ...v, prefs_saved_at: new Date().toISOString() }));
      } else setErr((r && r.error) || 'Could not save your choices. Try again.');
    } catch {
      setErr('Could not save your choices. Try again.');
    }
    lock.current = false;
    setBusy(false);
  };

  const dismiss = () => {
    AsyncStorage.setItem(doneKey(st), '1').catch(() => {});
    setShow(false);
  };

  const phone = st && st.phone;
  const why = st && st.required_for_dispatcher ? 'Needed before your dedicated dispatcher is assigned. Takes 1 minute.' : 'Confirms we can reach you about loads. Takes 1 minute.';
  const warn = x('warn', '#fb923c');
  const ok = x('ok', '#34d399');
  const green = step === 'done' || step === 'prefs';

  const title: TextStyle = { fontSize: 17.28, lineHeight: 26.78 };
  const numStyle: TextStyle = { fontFamily: MONO, fontWeight: '700', fontSize: 16.8, lineHeight: 26, color: p.ink, fontVariant: ['tabular-nums'] };
  const linkStyle: TextStyle = { fontFamily: w[700], fontSize: 16, lineHeight: 24.8, color: warn, textAlign: 'left', alignSelf: 'flex-start' };
  const inputStyle: TextStyle = { width: '100%', maxWidth: 320, height: 44, paddingHorizontal: 12, borderRadius: 10, borderColor: 'rgba(148,163,184,0.35)', backgroundColor: x('panel', 'rgba(15,23,42,0.35)'), color: p.ink, fontFamily: MONO, fontSize: 16.8 };

  const errEl = err ? (
    <Text accessibilityRole="alert" style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 21.3, color: x('danger', '#f87171') }}>
      {err}
    </Text>
  ) : null;
  const link = (label: string, onPress: () => void) => (
    <Text accessibilityRole="button" onPress={onPress} style={linkStyle}>
      {label}
    </Text>
  );
  const a = (path: string, t: string) => (
    <Text accessibilityRole="link" onPress={() => Linking.openURL(SITE + path).catch(() => {})} style={{ color: '#0883F7' }}>
      {t}
    </Text>
  );
  const box = (on: boolean, set: (v: boolean) => void, kids: ReactNode) => (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set(!on)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <View style={{ marginTop: 3, width: 18, height: 18, borderRadius: 3, borderWidth: on ? 0 : 1, borderColor: p.fieldLine, backgroundColor: on ? '#0883F7' : p.field, alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Text style={{ fontFamily: w[800], fontSize: 12, lineHeight: 16, color: '#FFFFFF' }}>✓</Text> : null}
      </View>
      <RowS style={{ marginTop: 0, flex: 1 }}>{kids}</RowS>
    </Pressable>
  );

  let body: ReactNode;
  if (step === 'start') {
    body = (
      <>
        <RowT style={title}>Verify your phone number</RowT>
        <RowS>{why}</RowS>
        {phone ? <Text style={numStyle}>{mask(phone)}</Text> : <RowS>No US phone number on your account yet.</RowS>}
        <CpBtn title="Verify now" onPress={() => to(phone ? 'confirm' : 'change')} />
      </>
    );
  } else if (step === 'confirm') {
    body = (
      <>
        <RowT style={title}>{'We’ll call this number'}</RowT>
        <Text style={numStyle}>{fmt(phone)}</Text>
        <RowS>A LoadBoot call from +1 (815) 365-1168 will read you a 6-digit code. Keep this screen open.</RowS>
        {errEl}
        <CpBtn title={busy ? 'Calling…' : 'Call me now'} onPress={() => call(null)} />
        {link('This isn’t my number? Change it', () => to('change'))}
      </>
    );
  } else if (step === 'change') {
    body = (
      <>
        <RowT style={title}>New phone number</RowT>
        <Field autoFocus value={num} onChangeText={setNum} keyboardType="phone-pad" inputMode="tel" autoComplete="tel" textContentType="telephoneNumber" placeholder="(704) 555-0142" accessibilityLabel="New US phone number" style={inputStyle} />
        <RowS>We verify the new number the same way. Your current number stays on file until this one is verified.</RowS>
        {errEl}
        <CpBtn title={busy ? 'Calling…' : 'Save and call this number'} onPress={() => call(num)} />
        {phone ? link('Cancel', () => to('confirm')) : null}
      </>
    );
  } else if (step === 'code') {
    const s = secsLeft(st);
    body = (
      <>
        <View style={{ alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: 'rgba(251,146,60,0.14)' }}>
          <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19.84, color: warn }}>{'📞 Calling ' + mask(target)}</Text>
        </View>
        <RowT style={title}>Type the code you hear</RowT>
        <Field autoFocus value={code} onChangeText={setCode} onSubmitEditing={() => check(code)} keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={7} placeholder="6-digit code" accessibilityLabel="6-digit code" style={[inputStyle, { letterSpacing: 5.04 }]} />
        {errEl}
        <CpBtn title={busy ? 'Checking…' : 'Verify'} onPress={() => check(code)} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', marginTop: 2 }}>
          <RowS style={{ marginTop: 0 }}>{'Code works for 10 minutes. No call? '}</RowS>
          <Text
            accessibilityRole="button"
            accessibilityState={{ disabled: s > 0 || busy }}
            onPress={() => {
              if (s > 0 || busy) return;
              if (secsLeft(st) === 0) call(target);
            }}
            style={{ fontFamily: w[700], fontSize: 12.48, lineHeight: 19.34, color: warn, opacity: s > 0 ? 0.6 : 1 }}>
            {s > 0 ? 'Call again in 0:' + String(s).padStart(2, '0') : 'Call again'}
          </Text>
        </View>
      </>
    );
  } else if (step === 'prefs') {
    body = (
      <>
        <RowT style={[title, { color: ok }]}>✓ Phone verified</RowT>
        <RowS>{'How can we reach you at ' + fmt(st && st.phone) + '? Both are optional.'}</RowS>
        {box(sms, setSms, (
          <>
            {'Text me about my loads and account: dispatch updates, check calls and paperwork requests. This is not a condition of using LoadBoot or of any purchase. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. See our '}
            {a('/terms.html#s11', 'Terms')}
            {' and '}
            {a('/privacy.html#sms', 'Privacy Policy')}
            {'.'}
          </>
        ))}
        {box(wa, setWa, 'Message me on WhatsApp at this number.')}
        {errEl}
        <CpBtn title={busy ? 'Saving…' : 'Save my choices'} onPress={savePrefs} />
        {link('Skip for now', () => to('done'))}
      </>
    );
  } else {
    body = (
      <>
        <Text accessibilityRole="button" accessibilityLabel="Dismiss" onPress={dismiss} style={{ position: 'absolute', top: 10, right: 12, zIndex: 1, fontFamily: w[400], fontSize: 19.2, lineHeight: 19.2, color: x('ink3', '#94a3b8'), paddingVertical: 4, paddingHorizontal: 6 }}>
          ✕
        </Text>
        <RowT style={[title, { color: ok, paddingRight: 28 }]}>✓ Phone verified</RowT>
        <RowS>{'Your dispatcher will use ' + fmt(st && st.phone) + ' to reach you. Next: add your trucks and post availability.'}</RowS>
      </>
    );
  }

  return (
    <View style={{ borderRadius: 18, borderWidth: 1, borderColor: green ? 'rgba(52,211,153,0.45)' : 'rgba(245,158,11,0.45)', padding: 18, gap: 10, overflow: 'hidden' }}>
      <Grad colors={[green ? 'rgba(52,211,153,0.08)' : 'rgba(245,158,11,0.08)', 'transparent']} angle={135} />
      {body}
    </View>
  );
}

export default PhoneVerifyCard;
