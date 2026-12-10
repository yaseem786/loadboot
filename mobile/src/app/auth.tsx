// Carrier sign-in: role chooser → sign in / create account / forgot password.
// A native copy of authScreen() in app/carrier/app.js (:705) — same words, sizes and rules.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { CpBtn, Icon } from '@/components/cp';
import { useAuth } from '@/lib/auth';
import { CC_LIST } from '@/lib/dial-codes';
import { ENV } from '@/lib/env';
import { lastRole, rememberPortal, rememberRole, type Role } from '@/lib/portal';
import { useCp, w } from '@/theme/cp';

type InputRef = React.ComponentRef<typeof TextInput>;

const ROLE_COPY: Record<Role, string> = {
  carrier: 'Sign in to your carrier portal.',
  driver: 'Driver sign-in — use the email and password you set when your carrier invited you.',
  oo: 'Owner-operator — sign in with your carrier login. It already covers the driving side (trips, GPS check-in, POD); never create a separate driver account for yourself.',
};
const ROLE_NAME: Record<Role, string> = { carrier: 'Carrier', driver: 'Driver', oo: 'Owner-operator' };

const sv = { fill: 'none', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function RoleIcon({ role, color }: { role: Role; color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" stroke={color} {...sv}>
      {role === 'carrier' ? (
        <>
          <Path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
          <Circle cx={7} cy={18} r={1.6} />
          <Circle cx={17} cy={18} r={1.6} />
        </>
      ) : role === 'driver' ? (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2} />
          <Circle cx={8.5} cy={11} r={2} />
          <Path d="M5.5 16c.6-1.6 1.7-2.3 3-2.3s2.4.7 3 2.3M14 10h4M14 13h4" />
        </>
      ) : (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Circle cx={12} cy={12} r={2.5} />
          <Path d="M12 3v6.5M4 14l5.8-1.5M20 14l-5.8-1.5" />
        </>
      )}
    </Svg>
  );
}

// "+1 +1 919…" / "+1 1919…" must not become "+11919…" (joinPhone in app.js :717)
function joinPhone(cc: string, typed: string) {
  const raw = typed.trim();
  let d = raw.replace(/\D/g, '');
  const c = cc.replace(/\D/g, '');
  if (!d) return '';
  if (/^\s*(\+|00)/.test(raw)) return '+' + d.replace(/^00/, '');
  if (c === '1' && d.length === 11 && d[0] === '1') d = d.slice(1);
  return '+' + c + d;
}

export default function Auth() {
  const { p, x, dark } = useCp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ signup?: string }>();
  const { signIn, signUp, resetPassword, resendConfirm } = useAuth();

  const [hint, setHint] = useState<Role | null>(null);
  const [role, setRole] = useState<Role>('carrier');
  const [chosen, setChosen] = useState(params.signup === '1');
  const [signup, setSignup] = useState(params.signup === '1');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [eyed, setEyed] = useState(false);
  const [company, setCompany] = useState('');
  const [name, setName] = useState('');
  const [cc, setCc] = useState('+1');
  const [ccOpen, setCcOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [smsOk, setSmsOk] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // the "confirm your email" card: which address, whether it is a brand-new account, and the resend state
  const [conf, setConf] = useState<{ email: string; fresh: boolean; state: 'idle' | 'busy' | 'sent'; wait: number; err?: string } | null>(null);
  const emailRef = useRef<InputRef>(null);

  useEffect(() => {
    lastRole().then((r) => {
      if (!r) return;
      setHint(r);
      if (r !== 'carrier') setRole(r);
    });
  }, []);

  // System back while creating an account returns to sign-in (same as the web's layer guard).
  useEffect(() => {
    if (!signup) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMode(false);
      return true;
    });
    return () => sub.remove();
  }, [signup]);

  function setMode(s: boolean) {
    setSignup(s);
    setMsg(null);
    setConf(null);
  }
  // "Send again" is held for 60 s after each send (Supabase refuses a second one inside a minute)
  const waiting = !!conf && conf.wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setConf((c) => (c && c.wait > 0 ? { ...c, wait: c.wait - 1 } : c)), 1000);
    return () => clearInterval(t);
  }, [waiting]);
  async function sendAgain() {
    if (!conf || conf.state === 'busy' || conf.wait > 0) return;
    const em = conf.email;
    setConf({ ...conf, state: 'busy', err: undefined });
    const err = await resendConfirm(em).catch((e: Error) => e.message || 'failed');
    const slow = !!err && /rate|security purposes|seconds|too many/i.test(err);
    setConf((c) => (c && c.email === em ? { ...c, state: err ? 'idle' : 'sent', wait: err && !slow ? 0 : 60, err: !err ? undefined : slow ? 'We just sent one. Give it a minute to arrive, then you can send another.' : 'We could not send it just now. Check your connection and try again.' } : c));
  }
  function pick(k: Role) {
    setRole(k);
    setChosen(true);
    setHint(k);
    rememberRole(k);
    rememberPortal('carrier'); // a carrier sign-in after a partner one must open the carrier portal
    setMode(false);
    setTimeout(() => emailRef.current?.focus(), 50);
  }

  async function submit() {
    setMsg(null);
    setConf(null);
    const em = email.trim();
    if (!em || !pass) return setMsg({ text: 'Enter your email and password.' });
    if (signup && !name.trim()) return setMsg({ text: 'Enter your name.' });
    if (signup && !company.trim()) return setMsg({ text: 'Enter your company.' });
    if (signup && phone.replace(/\D/g, '').length < 7) return setMsg({ text: 'Enter a valid mobile number.' });
    setBusy(true);
    try {
      if (signup) {
        const r = await signUp(em, pass, {
          company: company.trim(), name: name.trim(), partner_kind: '', phone: joinPhone(cc, phone),
          // only a ticked box is sent; sms_consent_self_sync() files it on first boot
          ...(smsOk ? { sms_consent: true, sms_consent_at: new Date().toISOString(), sms_consent_source: 'carrier_portal_signup_checkbox' } : {}),
        });
        if (r.error) throw new Error(r.error);
        if (r.exists) {
          setMode(false);
          setMsg({ text: 'That email already has a LoadBoot account. Sign in below — or tap “Forgot password?” if you do not remember it.' });
        } else if (r.confirm) {
          setMode(false);
          setConf({ email: em, fresh: true, state: 'idle', wait: 60 });
        }
        return; // with a session the app opens by itself
      }
      // never hang on "Signing in…" — 30 s ceiling, then a plain sentence (bl_ux_0606)
      const err = await Promise.race([signIn(em, pass), new Promise<string>((res) => setTimeout(() => res('__lb_slow__'), 30000))]);
      if (err) throw new Error(err);
    } catch (e) {
      const raw = String((e as Error)?.message || '').trim();
      if (/not confirmed/i.test(raw)) return setConf({ email: em, fresh: false, state: 'idle', wait: 0 });
      const net = !raw || raw === '{}' || raw === '__lb_slow__' || /failed to fetch|networkerror|network request failed|load failed|fetch|timeout|timed out|50[234]|gateway/i.test(raw);
      setMsg({ text: net ? 'We could not reach LoadBoot just now. Your password was not rejected — please wait a minute and try again.' : raw });
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    const em = email.trim();
    if (!em) return setMsg({ text: 'Enter your email above first, then tap Forgot password.' });
    setMsg(null);
    const err = await resetPassword(em).catch((e: Error) => e.message || 'Could not send reset link.');
    setMsg(err ? { text: err } : { ok: true, text: '✓ Reset link sent to ' + em + ' — check your inbox (and spam).' });
  }

  const drvh = role === 'driver';
  const link = { fontFamily: w[700], color: '#0883F7' } as const;
  const ROLES: [Role, string, string, string, string][] = [
    ['carrier', 'Carrier owner', 'Run the company — loads, trips, fleet, documents & finance', 'rgba(252,83,5,0.16)', '#FC5305'],
    ['driver', 'Driver', 'Invited by a carrier — your loads, GPS check-in, POD', 'rgba(8,131,247,0.16)', x('link', '#60a5fa')],
    ['oo', 'I own & drive', 'Owner-operator — same carrier login, no separate driver account needed', 'rgba(34,197,94,0.14)', x('ok', '#4ade80')],
  ];
  const ccRow = CC_LIST.find((r) => r[1] === cc) ?? CC_LIST[0];

  const field = (props: TextInputProps & { innerRef?: React.Ref<InputRef> }) => <Field {...props} />;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: p.authCard }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ minHeight: height, paddingTop: 42 + insets.top, paddingHorizontal: 22, paddingBottom: 28 + insets.bottom }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/launch'))} accessibilityRole="link" style={s.back}>
          <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={x('ink3', '#8ea2c3')} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M19 12H5M11 18l-6-6 6-6" />
          </Svg>
          <Text style={{ fontFamily: w[700], fontSize: 13.12, color: x('ink3', '#8ea2c3') }}>All portals</Text>
        </Pressable>

        <View style={s.brand}>
          <Image
            source={dark ? require('@/assets/images/logo-full-dark.png') : require('@/assets/images/logo-full.png')}
            style={{ height: 34, width: 155.4 }}
            contentFit="contain"
            accessibilityLabel="LoadBoot"
          />
          {chosen ? <Text style={{ fontFamily: w[600], fontSize: 12, lineHeight: 12, color: x('warn', '#FB923C'), marginTop: 7 }}>{ROLE_NAME[role]}</Text> : null}
        </View>

        {!chosen ? (
          <View>
            <Text style={[s.h1, { color: p.ink, marginBottom: 14 }]}>Sign in</Text>
            <Text style={s.sub}>Who are you signing in as?</Text>
            {ROLES.map(([k, l, sub, bg, stroke]) => (
              <Pressable
                key={k}
                onPress={() => pick(k)}
                accessibilityRole="button"
                accessibilityLabel={l}
                style={({ pressed }) => [
                  s.role,
                  width > 400 && { paddingVertical: 15, paddingHorizontal: 16, gap: 14 },
                  { backgroundColor: pressed ? 'rgba(8,131,247,0.10)' : p.role, borderColor: pressed ? '#0883F7' : hint === k ? 'rgba(8,131,247,0.45)' : p.roleLine },
                  pressed && { transform: [{ scale: 0.99 }] },
                ]}>
                <View style={[s.roleIc, width > 400 && { width: 46, height: 46 }, { backgroundColor: bg }]}>
                  <RoleIcon role={k} color={stroke} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[800], fontSize: 16.32, lineHeight: 25.3, letterSpacing: -0.163, color: p.roleInk }}>{l}</Text>
                  <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 18.37, color: p.roleSub, marginTop: 3 }}>{sub}</Text>
                </View>
                {hint === k && width > 400 ? (
                  <Text style={[s.last, { color: x('link', '#7cc0ff') }]}>LAST TIME</Text>
                ) : null}
                <Text style={{ fontFamily: w[800], fontSize: 20.8, lineHeight: 20.8, color: p.roleChev }}>›</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View>
            <Text onPress={() => setChosen(false)} accessibilityRole="button" style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 20.34, color: x('ink3', '#8ea2c3'), paddingBottom: 12, alignSelf: 'flex-start' }}>
              ‹ Change role
            </Text>
            <Text style={[s.h1, { color: p.ink }]}>{signup ? 'Create your account' : 'Welcome back'}</Text>
            <Text style={s.sub}>{signup ? 'Set up your carrier profile — it’s free.' : ROLE_COPY[role]}</Text>

            <Lbl>Email</Lbl>
            {field({ innerRef: emailRef, value: email, onChangeText: setEmail, placeholder: 'you@company.com', keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'username', returnKeyType: 'next' })}
            <Lbl>Password</Lbl>
            <View>
              {field({ value: pass, onChangeText: setPass, placeholder: 'Password', secureTextEntry: !show, autoCapitalize: 'none', autoComplete: 'current-password', textContentType: 'password', returnKeyType: signup ? 'next' : 'go', onSubmitEditing: signup ? undefined : submit, style: { paddingRight: 46 } })}
              <Pressable
                onPress={() => {
                  setShow((v) => !v);
                  setEyed(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Show password"
                hitSlop={8}
                style={s.eye}>
                {eyed ? <Text style={{ fontSize: 18 }}>{show ? '🙈' : '👁'}</Text> : <Icon name="eye" size={15} color={p.ink} />}
              </Pressable>
            </View>

            {signup ? (
              <View>
                <Lbl>Company</Lbl>
                {field({ value: company, onChangeText: setCompany, placeholder: 'Company / carrier name', autoComplete: 'organization' as TextInputProps['autoComplete'] })}
                <Lbl>Your name</Lbl>
                {field({ value: name, onChangeText: setName, placeholder: 'Your full name', autoComplete: 'name', textContentType: 'name' })}
                <Lbl>Mobile number</Lbl>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable onPress={() => setCcOpen(true)} accessibilityRole="button" accessibilityLabel="Country code" style={[s.in, s.cc, { backgroundColor: p.field, borderColor: p.fieldLine }]}>
                    <Text numberOfLines={1} style={{ flex: 1, fontFamily: w[400], fontSize: 16, color: p.fieldInk }}>
                      {ccRow[1] + '  ' + ccRow[0].split(' ')[0]}
                    </Text>
                    <Text style={{ fontSize: 11, color: p.fieldInk }}>▾</Text>
                  </Pressable>
                  <View style={{ flex: 1 }}>{field({ value: phone, onChangeText: setPhone, placeholder: 'Mobile number', keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber' })}</View>
                </View>
                {/* 10DLC: SMS consent is a separate, optional, UNCHECKED box — never a condition of signing up. */}
                <Pressable onPress={() => setSmsOk((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: smsOk }} style={{ flexDirection: 'row', gap: 9, alignItems: 'flex-start', marginTop: 9 }}>
                  <View style={[s.box, { borderColor: smsOk ? '#0883F7' : dark ? '#8EA2C3' : '#767676', backgroundColor: smsOk ? '#0883F7' : 'transparent' }]}>
                    {smsOk ? <Icon name="check" size={12} color="#FFFFFF" sw={3.2} /> : null}
                  </View>
                  <Text style={{ flex: 1, fontFamily: w[400], fontSize: 11.5, lineHeight: 16.68, color: p.ink, opacity: 0.8 }}>
                    Optional — tick to agree to receive text messages from LoadBoot at the mobile number above about your loads and account (dispatch updates, check calls, paperwork requests). Consent is not a condition of creating an account or of purchasing anything. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. See our{' '}
                    <Text style={{ color: '#0883F7' }} onPress={() => Linking.openURL('https://loadboot.com/terms.html#s11')}>
                      Terms
                    </Text>{' '}
                    and{' '}
                    <Text style={{ color: '#0883F7' }} onPress={() => Linking.openURL('https://loadboot.com/privacy.html#sms')}>
                      Privacy Policy
                    </Text>
                    .
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {conf ? (
              <View accessibilityRole="alert" style={[s.conf, { backgroundColor: dark ? 'rgba(8,131,247,0.10)' : '#F2F8FF', borderColor: dark ? 'rgba(59,157,255,0.38)' : '#BFDDFD' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={[s.confIc, { backgroundColor: dark ? 'rgba(8,131,247,0.22)' : '#DCEBFE' }]}>
                    <Icon name="mail" size={20} color={dark ? '#7CC0FF' : '#0A6FD6'} sw={2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: dark ? '#7CC0FF' : '#0A6FD6' }}>{conf.fresh ? 'ACCOUNT CREATED' : 'ONE STEP LEFT'}</Text>
                    <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>Confirm your email to sign in</Text>
                  </View>
                </View>
                <Text style={{ fontFamily: w[400], fontSize: 13.76, lineHeight: 21.3, color: p.ink, opacity: 0.85, marginTop: 10 }}>
                  We sent a confirmation link to <Text style={{ fontFamily: w[700] }}>{conf.email}</Text>. Open that email and tap the link, then sign in here.
                </Text>
                {['Check your inbox — and the Spam or Junk folder.', 'The email comes from LoadBoot. It can take a minute or two.', 'Open the link on this phone and it brings you straight back.'].map((t) => (
                  <View key={t} style={{ flexDirection: 'row', gap: 8, marginTop: 7 }}>
                    <View style={{ marginTop: 3 }}>
                      <Icon name="check" size={13} color={dark ? '#4ADE80' : '#16A34A'} sw={2.8} />
                    </View>
                    <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.12, lineHeight: 19.6, color: p.ink, opacity: 0.8 }}>{t}</Text>
                  </View>
                ))}
                {conf.state === 'sent' ? (
                  <Text style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 19.6, color: dark ? '#4ADE80' : '#16A34A', marginTop: 12 }}>{'✓ Sent again to ' + conf.email}</Text>
                ) : conf.err ? (
                  <Text style={{ fontFamily: w[600], fontSize: 13.12, lineHeight: 19.6, color: dark ? '#FBBF24' : '#B45309', marginTop: 12 }}>{conf.err}</Text>
                ) : null}
                <CpBtn
                  icon="send"
                  title={conf.state === 'busy' ? 'Sending…' : conf.wait > 0 ? 'Send again in ' + conf.wait + ' s' : 'Send confirmation link again'}
                  disabled={conf.state === 'busy' || conf.wait > 0}
                  onPress={sendAgain}
                  style={{ alignSelf: 'stretch', marginTop: 12 }}
                />
                <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 18.2, color: p.ink, opacity: 0.6, marginTop: 9, textAlign: 'center' }}>
                  Wrong address?{' '}
                  <Text style={link} onPress={() => setMode(true)}>
                    Create the account again
                  </Text>{' '}
                  with the right one.
                </Text>
              </View>
            ) : (
              <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21.08, minHeight: 13.6, marginTop: 10, color: msg?.ok ? '#16A34A' : '#DC2626' }}>{msg?.text ?? ''}</Text>
            )}
            <CpBtn size="lg" title={busy ? (signup ? 'Creating…' : 'Signing in…') : signup ? 'Create account' : 'Sign in'} onPress={submit} disabled={busy} style={{ marginTop: 18 }} />

            <Text style={s.toggle}>
              {signup ? (
                <>
                  Already have an account?{' '}
                  <Text style={link} onPress={() => setMode(false)}>
                    Sign in
                  </Text>
                </>
              ) : drvh ? (
                'New driver? Your carrier invites you from their Fleet page — the invite email sets up your login. Not a driver? Pick your role above.'
              ) : (
                <>
                  New carrier?{' '}
                  <Text style={link} onPress={() => setMode(true)}>
                    Create an account
                  </Text>
                </>
              )}
            </Text>
            <Text style={s.toggle}>
              <Text style={link} onPress={forgot}>
                Forgot password?
              </Text>
            </Text>
            <View style={[s.staff, { borderTopColor: p.line }]}>
              <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20.34, color: '#64748B', textAlign: 'center' }}>
                Staff member?{' '}
                <Text style={link} onPress={() => Linking.openURL('https://loadboot.com/app/command-center/')}>
                  Open the Command Center →
                </Text>
              </Text>
            </View>
            {ENV.isProduction ? null : <Text style={{ fontFamily: w[700], fontSize: 11, color: '#B45309', textAlign: 'center', marginTop: 14 }}>STAGING — TEST DATA</Text>}
          </View>
        )}
      </ScrollView>

      {/* the country list — the web uses the phone's own <select> picker */}
      <Modal visible={ccOpen} transparent animationType="fade" onRequestClose={() => setCcOpen(false)}>
        <View style={s.scrim}>
          <Pressable accessibilityLabel="Close" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => setCcOpen(false)} />
          <View style={[s.sheet, { backgroundColor: p.authCard, maxHeight: height * 0.7 }]}>
            <FlatList
              data={CC_LIST}
              keyExtractor={(r) => r[0]}
              initialNumToRender={16}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setCc(item[1]);
                    setCcOpen(false);
                  }}
                  style={({ pressed }) => ({ paddingVertical: 13, paddingHorizontal: 18, backgroundColor: pressed || item[1] === cc ? 'rgba(8,131,247,0.12)' : 'transparent' })}>
                  <Text style={{ fontFamily: w[500], fontSize: 15.5, color: p.ink }}>{item[1] + '  ' + item[0]}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

export function Lbl({ children }: { children: ReactNode }) {
  const { p } = useCp();
  return <Text style={{ fontFamily: w[600], fontSize: 13.12, lineHeight: 20.34, color: p.label, marginTop: 12, marginBottom: 5 }}>{children}</Text>;
}

/** .cp-in on the sign-in card */
export function Field({ innerRef, style, ...rest }: TextInputProps & { innerRef?: React.Ref<InputRef> }) {
  const { p, dark } = useCp();
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      ref={innerRef}
      placeholderTextColor={p.placeholder}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={[
        s.in,
        { fontFamily: w[400], fontSize: 16, color: p.fieldInk, backgroundColor: p.field, borderColor: focus ? (dark ? '#3B9DFF' : '#0883F7') : p.fieldLine },
        focus && { boxShadow: `0px 0px 0px 3px rgba(8,131,247,${dark ? 0.2 : 0.14})` },
        style,
      ]}
      {...rest}
    />
  );
}

const s = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: -4, marginBottom: 12, paddingVertical: 4, minHeight: 28.34 },
  brand: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginBottom: 18 },
  h1: { fontFamily: w[700], fontSize: 24, lineHeight: 28.32, letterSpacing: -0.48, marginBottom: 2 },
  sub: { fontFamily: w[400], fontSize: 14.72, lineHeight: 22.82, color: '#64748B', marginBottom: 10 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 12, marginTop: 10 },
  roleIc: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  last: { fontFamily: w[800], fontSize: 9.92, letterSpacing: 0.6, backgroundColor: 'rgba(8,131,247,0.15)', paddingVertical: 3, paddingHorizontal: 7, borderRadius: 999, overflow: 'hidden' },
  in: { height: 50, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 0 },
  cc: { width: 112, height: 52, flexDirection: 'row', alignItems: 'center', gap: 4 },
  eye: { position: 'absolute', right: 10, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 6, opacity: 0.6 },
  box: { width: 16, height: 16, borderWidth: 1, borderRadius: 3, marginTop: 2, alignItems: 'center', justifyContent: 'center' },
  conf: { borderWidth: 1, borderRadius: 16, padding: 16, marginTop: 14 },
  confIc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  toggle: { fontFamily: w[400], fontSize: 13.76, lineHeight: 21.33, color: '#64748B', marginTop: 14 },
  staff: { marginTop: 20, paddingTop: 16, borderTopWidth: 1 },
  scrim: { flex: 1, backgroundColor: 'rgba(2,6,23,0.55)', justifyContent: 'center', padding: 24 },
  sheet: { borderRadius: 16, overflow: 'hidden', paddingVertical: 6 },
});
