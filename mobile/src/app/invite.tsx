// Driver invite — the native copy of app/carrier/driver-invite.html + driver-invite.js (0.9).
// Opened by "Join now" on the unlinked-driver notice and by the link `loadboot://invite?t=<token>&c=<code>`.
// Same steps as the web: ask driver-join what state the link is in (peek), then create the driver login (fast path with
// the emailed `c` code: no confirmation email; otherwise a normal sign-up whose confirmation link comes back here) or
// sign in, and join with cc_accept_driver_invite. A signed-in person joins straight away. Like the web page it is
// always dark. The web's "install the app" steps after joining are not shown: this IS the app (the web's in-app branch).
import { Image } from 'expo-image';
import { createURL, useLinkingURL } from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Grad } from '@/components/cp';
import { sessionFromLink, useAuth } from '@/lib/auth';
import { reloadCarrier, rpc } from '@/lib/carrier';
import { ENV } from '@/lib/env';
import { rememberRole } from '@/lib/portal';
import { supabase } from '@/lib/supabase';
import { w } from '@/theme/cp';

type Peek = { ok?: boolean; status?: string; carrier?: string | null; email_hint?: string | null; newer_pending?: boolean; newer_email_hint?: string | null };
type Joined = { carrier?: string; email?: string };
// 'form' = name/email/password; 'signin' = only email/password (an old link that can still join); 'closed' = no form
type View_ = { title: string; sub: string; form: 'form' | 'signin' | 'closed' | 'hidden'; signinLabel?: string };

const PLATFORM = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
const SUB =
  'Your phone becomes your truck’s tracker. You’ll see only your assigned loads — check in/out with GPS, upload the POD, and report detention or lumper in one tap. No paperwork, about a minute.';
const used = new Set<string>();

async function edge(body: Record<string, unknown>) {
  const r = await fetch(ENV.supabaseUrl + '/functions/v1/driver-join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + ENV.supabaseKey },
    body: JSON.stringify(body),
  });
  return { ok: r.ok, j: (await r.json().catch(() => ({}))) as Record<string, any> };
}

export default function Invite() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ t?: string; c?: string }>();
  const token = String(params.t || '');
  const code = String(params.c || '');
  const url = useLinkingURL();
  const { session } = useAuth();

  const [v, setV] = useState<View_>({ title: 'Join your carrier on LoadBoot', sub: SUB, form: 'hidden' });
  const [hint, setHint] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsgS] = useState<{ t: string; ok?: boolean }>({ t: '' });
  const [busy, setBusy] = useState<'' | 'up' | 'in'>('');
  const [resend, setResend] = useState<{ email: string; wait: boolean } | null>(null);
  const [joined, setJoined] = useState<Joined | null>(null);
  const [checked, setChecked] = useState(false);
  const joining = useRef<Promise<void> | null>(null);
  const pwRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const msgOf = (t: string, ok?: boolean) => setMsgS({ t, ok });

  // One join at a time: signing in while the link is still being checked must not fire a second accept.
  function finish() {
    if (!joining.current) joining.current = doFinish().finally(() => (joining.current = null));
    return joining.current;
  }
  async function doFinish() {
    msgOf('Joining your carrier…', true);
    rememberRole('driver');
    try {
      const r = await rpc<Joined>('cc_accept_driver_invite', { p_token: token, p_platform: PLATFORM });
      setJoined({ ...r, email: r?.email || (await supabase.auth.getUser()).data.user?.email || '' });
      msgOf('', true);
    } catch (e) {
      const m = (e as Error)?.message || '';
      if (/already owns a carrier account/i.test(m)) msgOf('This email already owns a carrier account on LoadBoot. Ask your carrier to invite a different email for driving.');
      else if (/expired/i.test(m)) msgOf('This invite expired — ask the carrier to resend it (one tap on their Fleet page).');
      else if (/accepted/i.test(m)) {
        msgOf('This invite was already used. Opening the app…', true);
        setTimeout(openApp, 900);
      } else msgOf(m || 'Could not join — ask the carrier to resend the invite.');
    }
  }
  function openApp() {
    reloadCarrier();
    router.replace('/');
  }

  function signInOnly(title: string, sub: string, label: string) {
    setV({ title, sub, form: 'signin', signinLabel: label });
  }

  // init(): what state is this link in? (bl_fleet_0595) — a failed check falls back to the normal form
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!token) {
        setV((o) => ({ ...o, form: 'closed' }));
        msgOf('This invite link is missing its code. Ask the carrier to resend it.');
        return;
      }
      let st: Peek | null = null;
      try {
        const r = await edge({ action: 'peek', token });
        st = r.ok ? (r.j as Peek) : null;
      } catch {}
      if (!alive) return;
      if (st && st.status === 'not_found') {
        setV({ title: 'This invite link isn’t valid', sub: 'Open the newest invite email from your carrier, or ask them to send a new one.', form: 'closed' });
      } else if (st && !st.ok) {
        const who = st.carrier || 'Your carrier';
        if (st.status === 'accepted') signInOnly('This invite was already used', 'If you joined with it, sign in with that login.', 'Sign in');
        else {
          const title = st.status === 'expired' ? 'This invite expired' : 'This invite link was replaced';
          if (st.newer_pending)
            signInOnly(
              title,
              who + ' sent a newer invite to ' + (st.newer_email_hint || 'another email') + '. Open that newest email and tap its button. Already made a LoadBoot login with that email? Sign in below and you join right away.',
              'Sign in & join',
            );
          else setV({ title, sub: 'Ask ' + who + ' to send you a new invite from their Fleet page. This link can’t create an account any more.', form: 'closed' });
        }
      } else {
        setV({ title: st?.carrier ? 'Join ' + st.carrier + ' on LoadBoot' : 'Join your carrier on LoadBoot', sub: SUB, form: 'form' });
        if (st?.email_hint) setHint('This invite was sent to ' + st.email_hint + '. Use that email.');
      }
      // a confirmation link that came back here carries the new session; then (or already signed in) join
      if (url && /invite/.test(url) && !used.has(url)) {
        used.add(url);
        const e = await sessionFromLink(url);
        if (e) msgOf(e);
      }
      if (!alive) return;
      setChecked(true);
    })();
    return () => {
      alive = false;
    };
    // the link is read once, when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // getUser() → finish(): a signed-in person (Join now, or the confirmation link) joins without typing anything
  const uid = session?.user.id;
  useEffect(() => {
    if (checked && uid && token && !joined) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, uid, token]);

  async function signUp() {
    const em = email.trim().toLowerCase();
    if (!em || pw.length < 8) return msgOf('Enter your email and a password of at least 8 characters.');
    setBusy('up');
    msgOf('Creating your driver account…', true);
    try {
      // Fast path — arrived from the invite email with this very address: no confirmation step.
      if (code) {
        const { j } = await edge({ token, code, email: em, password: pw, name: name.trim(), platform: PLATFORM });
        if (j && j.ok) {
          const { error } = await supabase.auth.signInWithPassword({ email: em, password: pw });
          if (error) throw error;
          setBusy('');
          await finish();
          return;
        }
        if (j && j.error === 'exists') return existsMsg(em);
        if (j && j.error === 'email_mismatch') msgOf('This invite was emailed to a different address, so we’ll confirm ' + em + ' first…', true);
        // any other answer (code expired, invite reissued) → normal signup below
      }
      const { data, error } = await supabase.auth.signUp({
        email: em,
        password: pw,
        options: { data: { role: 'driver', invite_token: token, name: name.trim() }, emailRedirectTo: here() },
      });
      if (error) throw error;
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return existsMsg(em);
      setBusy('');
      if (data?.session) await finish();
      else pendingConfirm(em);
    } catch (e) {
      setBusy('');
      const m = (e as Error)?.message || 'Sign up failed.';
      if (/already registered|already exists/i.test(m)) existsMsg(em);
      else msgOf(m);
    }
  }
  function here() {
    return createURL('invite', { queryParams: code ? { t: token, c: code } : { t: token } });
  }
  function existsMsg(em: string) {
    setBusy('');
    msgOf(em + ' already has a LoadBoot login. Enter that password and tap “I already have an account — sign in” — it joins this carrier with your existing account.');
    setPw('');
    pwRef.current?.focus();
  }
  function pendingConfirm(em: string) {
    msgOf('We emailed a confirmation link to ' + em + '. Tap it on this phone — it brings you straight back here and joins you automatically. Not there in a minute? Check spam, or tap Resend below.', true);
    setResend({ email: em, wait: false });
  }
  async function doResend() {
    if (!resend) return;
    setResend({ ...resend, wait: true });
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: resend.email, options: { emailRedirectTo: here() } });
      if (error) throw error;
      msgOf('Sent again to ' + resend.email + '. Tap the link in that email on this phone.', true);
    } catch (e) {
      msgOf((e as Error)?.message || 'Could not resend — try again in a minute.');
    }
    setTimeout(() => setResend((r) => (r ? { ...r, wait: false } : r)), 30000);
  }

  async function signIn() {
    const em = email.trim();
    if (!em || !pw) return msgOf('Enter your email and password to sign in.');
    setBusy('in');
    msgOf('Signing in…', true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: em, password: pw });
      if (error) throw error;
      setBusy('');
      await finish();
    } catch (e) {
      setBusy('');
      const m = (e as Error)?.message || 'Sign in failed.';
      if (/not confirmed/i.test(m)) {
        msgOf('This email isn’t confirmed yet. Tap the confirmation link we emailed you (it brings you back here), or resend it below.');
        setResend({ email: em.toLowerCase(), wait: false });
      } else if (/invalid login/i.test(m)) msgOf('Wrong email or password. New here? Use “Create driver account & join” above instead.');
      else msgOf(m);
    }
  }

  const carrier = joined?.carrier || 'your carrier';
  const title = joined ? 'You’re in — driving for ' + carrier : v.title;
  const sub = joined ? 'Your login is linked to ' + carrier + '’s verified LoadBoot account. Nothing else to fill in.' : v.sub;
  const showForm = !joined && (v.form === 'form' || v.form === 'signin');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#070d1a' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* body: radial-gradient(1100px 520px at 50% -10%, #13213f, #0b1220 62%, #070d1a) — on a phone-wide screen the
          ellipse is so wide that only its vertical fall-off shows: #13213f at -78 px, #0b1220 at 244 px, #070d1a from 442 px */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -78, height: 520 }}>
        <Grad colors={['#13213f', '#0b1220', '#070d1a']} stops={[0, 0.62, 1]} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20, paddingTop: 20 + insets.top, paddingBottom: 20 + insets.bottom }}>
        <View style={s.card}>
          <View style={s.brand}>
            <Image source={require('@/assets/images/logo-full-dark.png')} style={{ height: 34, width: 155.4 }} contentFit="contain" accessibilityLabel="LoadBoot" />
            <Text style={{ fontFamily: w[600], fontSize: 12, lineHeight: 12, color: '#FB923C', marginTop: 7 }}>Driver</Text>
          </View>
          <Text style={s.h1}>{title}</Text>
          <Text style={s.sub}>{sub}</Text>

          {showForm ? (
            <View style={{ opacity: checked ? 1 : 0 }}>
              {hint && v.form === 'form' ? <Text style={[s.hint, { marginTop: 0 }]}>{hint}</Text> : null}
              {v.form === 'form' ? (
                <>
                  {/* the web's 18 px under the text and 12 px over the first label collapse into 18 */}
                  <Text style={[s.label, { marginTop: hint ? 12 : 0 }]}>YOUR NAME</Text>
                  <In value={name} onChangeText={setName} placeholder="Full name" autoComplete="name" textContentType="name" />
                </>
              ) : null}
              <Text style={[s.label, v.form === 'signin' && { marginTop: 0 }]}>EMAIL</Text>
              <In value={email} onChangeText={setEmail} placeholder="you@email.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
              <Text style={s.label}>PASSWORD</Text>
              <In
                innerRef={pwRef}
                value={pw}
                onChangeText={setPw}
                placeholder={v.form === 'signin' ? 'Your password' : '8+ characters'}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={v.form === 'signin' ? 'current-password' : 'new-password'}
                textContentType={v.form === 'signin' ? 'password' : 'newPassword'}
              />
              {v.form === 'form' ? <Btn title="Create driver account & join" onPress={signUp} disabled={!!busy} /> : null}
              <Btn title={v.form === 'signin' ? v.signinLabel || 'Sign in' : 'I already have an account — sign in'} ghost={v.form === 'form'} onPress={signIn} disabled={!!busy} />
              {resend ? <Btn title="Resend confirmation email" ghost onPress={doResend} disabled={resend.wait} /> : null}
            </View>
          ) : null}

          <Text style={[s.msg, { color: msg.ok ? '#4ade80' : '#f87171' }]}>{msg.t}</Text>

          {joined ? (
            <View style={s.steps}>
              <View style={[s.step, { opacity: 0.6 }]}>
                <Text style={s.stepB}>1 · Password set ✓</Text>
                <Text style={s.stepS}>{'Sign in any time with ' + (joined.email || 'your email') + '.'}</Text>
              </View>
              <Btn title="Open LoadBoot →" onPress={openApp} />
            </View>
          ) : null}

          <Text style={s.feat}>✓ Only your assigned loads   ✓ GPS check-in/out   ✓ POD upload   ✓ No paperwork</Text>
        </View>
        {ENV.isProduction ? null : <Text style={{ fontFamily: w[700], fontSize: 11, color: '#B45309', textAlign: 'center', marginTop: 10 }}>STAGING — TEST DATA</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** the page's input (always dark) */
function In({ innerRef, ...rest }: TextInputProps & { innerRef?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      ref={innerRef}
      placeholderTextColor="rgba(255,255,255,0.45)"
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={[s.in, { borderColor: focus ? '#0883F7' : 'rgba(255,255,255,0.16)' }]}
      {...rest}
    />
  );
}

/** .btn (blue, 135° gradient) and .btn.ghost */
function Btn({ title, onPress, ghost, disabled }: { title: ReactNode; onPress: () => void; ghost?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.btn, ghost ? s.ghost : null, { opacity: disabled ? 0.6 : pressed ? 0.9 : 1 }]}>
      {ghost ? null : <Grad colors={['#0883F7', '#0967d2']} angle={135} />}
      <Text style={{ fontFamily: w[800], fontSize: 16, color: '#FFFFFF', textAlign: 'center' }}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { width: '100%', maxWidth: 420, alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 20, paddingVertical: 26, paddingHorizontal: 24, boxShadow: '0px 30px 70px -30px rgba(2,12,30,0.7)' },
  brand: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginBottom: 16 },
  h1: { fontFamily: w[700], fontSize: 21.6, lineHeight: 25, color: '#e5edf8', marginBottom: 4 },
  sub: { fontFamily: w[400], fontSize: 14.4, lineHeight: 21.6, color: '#93a4bd', marginBottom: 18 },
  label: { fontFamily: w[700], fontSize: 11.52, lineHeight: 17, letterSpacing: 0.69, color: '#7cc0ff', marginTop: 12, marginBottom: 5 },
  // the web's <input> does not inherit Manrope: it draws in the system font
  in: { fontSize: 16, color: '#FFFFFF', backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, height: 44 },
  btn: { marginTop: 16, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', marginTop: 10 },
  msg: { fontFamily: w[400], fontSize: 13.76, lineHeight: 20.64, minHeight: 16.5, marginTop: 12 },
  feat: { fontFamily: w[400], fontSize: 12.8, lineHeight: 21.76, color: '#93a4bd', marginTop: 16 },
  hint: { fontFamily: w[400], fontSize: 12.48, lineHeight: 18.72, color: '#93a4bd', marginTop: 10 },
  steps: { gap: 8, marginTop: 14 },
  step: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 13, backgroundColor: 'rgba(255,255,255,0.03)' },
  stepB: { fontFamily: w[700], fontSize: 14.72, color: '#e5edf8' },
  stepS: { fontFamily: w[400], fontSize: 12.8, lineHeight: 19.2, color: '#93a4bd', marginTop: 2 },
});
