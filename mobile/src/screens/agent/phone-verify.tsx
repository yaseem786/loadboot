// The WhatsApp number check — a native copy of phoneVerifyBox() and its country-code picker in
// app/shared/ui/dispatcherPhoneVerify.js (:28-120) and app/shared/ui/dialCodes.js (dialPicker :52-71).
// Used by the phone gate over the Agent Portal (gates.tsx) and, later, the dispatcher application form.
// The web box takes its text colour from the card it sits in (color: inherit), so the caller passes `ink`.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { CC_LIST } from '@/lib/dial-codes';
import { phoneCall, phoneCode, phoneSend, phoneStatus, type PhoneSend, type PhoneStatus } from '@/lib/agent-gates';
import { useCp, w } from '@/theme/cp';

type InputRef = React.ComponentRef<typeof TextInput>;

const FAIL = 'Could not reach LoadBoot. Check your connection and try again.';

/** The <select aria-label="Country code"> of dialPicker(): first row "Country code" (no code), then '+code  label'. */
export function DialSelect({ value, onChange, style, textColor }: { value: string; onChange: (code: string) => void; style?: object; textColor: string }) {
  const { p } = useCp();
  const [open, setOpen] = useState(false);
  const row = CC_LIST.find((r) => r[1] === value);
  const rows: [string, string][] = [['Country code', ''], ...CC_LIST.map((r): [string, string] => [r[1] + '  ' + r[0], r[1]])];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Country code"
        onPress={() => setOpen(true)}
        style={[{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }, style]}
      >
        <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 16, color: textColor }}>
          {row ? row[1] + '  ' + row[0] : 'Country code'}
        </Text>
      </Pressable>
      {open ? (
        <Sheet title="Country code" onClose={() => setOpen(false)}>
          {rows.map(([label, code]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              onPress={() => {
                onChange(code);
                setOpen(false);
              }}
              style={({ pressed }) => ({
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 4,
                borderRadius: 10,
                backgroundColor: pressed || code === value ? 'rgba(8,131,247,0.12)' : 'transparent',
              })}
            >
              <Text style={{ fontFamily: w[500], fontSize: 15.5, color: p.ink, paddingHorizontal: 10 }}>{label}</Text>
            </Pressable>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}

function Lnk({ label, onPress, off, ink, icon }: { label: string; onPress: () => void; off?: boolean; ink: string; icon?: 'phone' }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      hitSlop={8}
      style={{ alignSelf: 'flex-start', minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      {icon ? <Glyph name={icon} size={14} color={ink} /> : null}
      <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 20, color: ink, opacity: 0.8, textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  );
}

/**
 * phoneVerifyBox(getPhone, { onVerified }). `phone` is the joined number now in the form (null = the one on file).
 * `check` goes up when the web would call box.phoneChanged() (the field's change event, the code select's change).
 */
export function PhoneVerifyBox({
  phone,
  check,
  onVerified,
  onStatus,
  ink,
  mut,
}: {
  phone: string | null;
  check: number;
  onVerified?: () => void;
  /** box.required() / box.isVerified() for a parent form: (st.enforce, st.verified). */
  onStatus?: (required: boolean, verified: boolean) => void;
  ink: string;
  mut: string;
}) {
  const [st, setSt] = useState<PhoneStatus | null>(null);
  const [step, setStep] = useState<'idle' | 'code'>('idle');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [nextAt, setNextAt] = useState(0);
  const [via, setVia] = useState<'whatsapp' | 'call'>('whatsapp');
  const [code, setCode] = useState('');
  const [now, setNow] = useState(0);
  const lastPhone = useRef<string | null | undefined>(undefined);
  const ref = useRef<InputRef>(null);
  const live = useRef({ phone, onVerified, onStatus });
  useEffect(() => {
    live.current = { phone, onVerified, onStatus };
  });
  useEffect(() => {
    live.current.onStatus?.(!!st?.enforce, !!st?.verified);
  }, [st]);

  const refresh = useCallback(async () => {
    const ph = live.current.phone;
    lastPhone.current = ph;
    let s: PhoneStatus | null = null;
    try {
      s = await phoneStatus(ph);
    } catch {
      s = null;
    }
    setSt(s);
    if (s && s.verified) setStep('idle');
    return s;
  }, []);

  // draw(); refresh() on creation
  useEffect(() => {
    refresh();
  }, [refresh]);
  // phoneChanged(): only when the number really changed
  useEffect(() => {
    if (lastPhone.current === undefined || phone === lastPhone.current) return;
    setStep('idle');
    setErr('');
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the web re-reads on the change event, not on every keystroke
  }, [check]);
  // the 1 s cooldown tick
  const wait = Math.max(0, Math.ceil((nextAt - now) / 1000));
  useEffect(() => {
    if (!nextAt || Date.now() >= nextAt) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= nextAt) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [nextAt]);

  async function send(how: 'whatsapp' | 'call') {
    if (busy) return;
    setBusy(true);
    setErr('');
    setVia(how);
    let r: PhoneSend | null = null;
    try {
      r = await (how === 'call' ? phoneCall(live.current.phone) : phoneSend(live.current.phone));
    } catch {
      r = { ok: false, why: FAIL };
    }
    setBusy(false);
    if (r && r.next_send_at) {
      setNow(Date.now());
      setNextAt(new Date(r.next_send_at).getTime());
    }
    if (!r || !r.ok) return setErr((r && r.why) || 'Could not send the code.');
    if (r.already) {
      await refresh();
      live.current.onVerified?.();
      return;
    }
    setSentTo(r.to || '');
    setCode('');
    setStep('code');
    setTimeout(() => ref.current?.focus(), 50);
  }

  async function checkCode(c: string) {
    if (busy) return;
    setBusy(true);
    setErr('');
    let r: PhoneSend | null = null;
    try {
      r = await phoneCode(c);
    } catch {
      r = { ok: false, why: FAIL };
    }
    setBusy(false);
    if (!r || !r.ok) {
      setErr((r && r.why) || 'That code did not work.');
      setCode('');
      ref.current?.focus();
      return;
    }
    await refresh();
    live.current.onVerified?.();
  }

  if (!st || !st.enabled) return null; // feature off: the box does not exist

  const box = { borderWidth: 1, borderColor: 'rgba(148,163,184,0.35)', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, marginTop: 2, marginBottom: 10, gap: 8 };
  const t = { fontFamily: w[400], fontSize: 14.72, lineHeight: 22.8, color: ink };
  const tm = { fontFamily: w[400], fontSize: 13.44, lineHeight: 20.8, color: mut };

  if (st.verified) {
    return (
      <View style={[box, { borderColor: 'rgba(34,197,94,0.55)', backgroundColor: 'rgba(34,197,94,0.08)' }]}>
        <Text style={[t, { fontFamily: w[800] }]}>{'✓ WhatsApp number verified' + (st.verified_phone ? ' · ' + st.verified_phone : '')}</Text>
        <Text style={tm}>If you change the number above, you will be asked to verify the new one.</Text>
      </View>
    );
  }

  return (
    <View style={box}>
      <Text style={[t, { fontFamily: w[800] }]}>{(st.enforce ? 'Required: ' : '') + 'verify this number on WhatsApp'}</Text>
      {step !== 'code' ? (
        <>
          <Text style={tm}>
            {st.verified_phone
              ? 'You verified ' + st.verified_phone + ' before. The number above is different, so it needs its own code.'
              : 'We send a 6-digit code to this number on WhatsApp. It must be YOUR number: choose your country code from the list, then type the number.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy || wait > 0}
            onPress={() => send('whatsapp')}
            style={{
              alignSelf: 'flex-start',
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: '#25D366',
              borderRadius: 10,
              paddingHorizontal: 14,
              opacity: busy || wait ? 0.6 : 1,
            }}
          >
            {busy || wait ? null : <Glyph name="chat" size={16} color="#06301a" />}
            <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 14.72, color: '#06301a', textAlign: 'center' }}>
              {busy ? 'Sending…' : wait ? 'Send again in ' + wait + ' s' : 'Verify on WhatsApp'}
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={t}>
            {via === 'call'
              ? 'We are calling ' + (sentTo || 'your number') + ' now. A voice reads a 6-digit code — enter it here (it lasts 10 minutes).'
              : 'We sent a 6-digit code on WhatsApp to ' + (sentTo || 'your number') + '. Enter it here (it lasts 10 minutes).'}
          </Text>
          <TextInput
            ref={ref}
            value={code}
            onChangeText={(v) => {
              const d = v.replace(/\D/g, '').slice(0, 6);
              setCode(d);
              if (d.length === 6) checkCode(d);
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            placeholder="••••••"
            placeholderTextColor={mut}
            accessibilityLabel="6-digit verification code"
            style={{
              width: '100%',
              maxWidth: 220,
              minHeight: 48,
              paddingVertical: 11,
              paddingHorizontal: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: 'rgba(148,163,184,0.45)',
              color: ink,
              fontFamily: 'monospace',
              fontSize: 20,
              letterSpacing: 6,
              textAlign: 'center',
            }}
          />
          {busy ? <Text style={tm}>Checking…</Text> : null}
          <Lnk
            ink={ink}
            label={wait ? 'No message? You can send a new code in ' + wait + ' s' : 'No message? Send a new code'}
            off={wait > 0 || busy}
            onPress={() => {
              setStep('idle');
              send('whatsapp');
            }}
          />
          {st.call_enabled ? (
            <Lnk
              ink={ink}
              icon="phone"
              label={wait ? 'Call me instead (in ' + wait + ' s)' : 'Call me instead — a voice reads the code'}
              off={wait > 0 || busy}
              onPress={() => {
                setStep('idle');
                send('call');
              }}
            />
          ) : null}
          <Lnk
            ink={ink}
            label="Wrong number? Change it above, then verify again"
            onPress={() => {
              setStep('idle');
              setErr('');
            }}
          />
        </>
      )}
      {err ? <Text style={{ fontFamily: w[600], fontSize: 13.76, color: '#ef4444' }}>{err}</Text> : null}
    </View>
  );
}
