import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { unregisterPush } from './push';
import { supabase } from './supabase';
import { endTrip } from './trip-task';

/** who is signed in, as the rest of LoadBoot knows them (public.profiles, own row only) */
export type Me = { name: string; company: string };

type AuthState = {
  /** true until the stored session has been read from the phone */
  loading: boolean;
  session: Session | null;
  me: Me;
  /** signed in with a password, but the account has an authenticator app and its code is still owed */
  needsMfa: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** create a carrier account (web: signUp() in app/shared/session.js); result says what happened */
  signUp: (email: string, password: string, meta: Record<string, unknown>) => Promise<{ error?: string; exists?: boolean; confirm?: boolean }>;
  /** email a reset link; the link opens the web portal's "Set a new password" page */
  resetPassword: (email: string) => Promise<string | null>;
  verifyMfa: (code: string) => Promise<string | null>;
  /** 'local' (default) = this phone only; 'global' = every device (Account → Active sessions → Sign out everywhere) */
  signOut: (scope?: 'global' | 'local') => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// Same clean-up as app/shared/session.js: phone keyboards add trailing spaces, invisible
// direction marks and Urdu/Arabic digits.
const clean = (v: string) =>
  String(v || '')
    .replace(/[​-‏‪-‮﻿ ]/g, '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim();

async function mfaOwed() {
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  } catch (e) {
    console.warn('[auth] could not read the sign-in level', e);
    return false;
  }
}

// The company and contact name live on the person's own profile row; accounts made by
// the web sign-up form also carry them as sign-in metadata, which is the fallback.
async function readMe(s: Session): Promise<Me> {
  const meta = (s.user.user_metadata ?? {}) as { name?: string; company?: string };
  const me: Me = { name: meta.name || '', company: meta.company || '' };
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('company, contact_name')
      .eq('id', s.user.id)
      .maybeSingle();
    if (error) console.warn('[auth] could not read the profile', error.message);
    if (data?.company) me.company = data.company;
    if (data?.contact_name) me.name = data.contact_name;
  } catch (e) {
    console.warn('[auth] could not read the profile', e);
  }
  return me;
}

const NOBODY: Me = { name: '', company: '' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [needsMfa, setNeedsMfa] = useState(false);
  const [me, setMe] = useState<Me>(NOBODY);

  useEffect(() => {
    let alive = true;
    const apply = async (s: Session | null) => {
      const owed = s ? await mfaOwed() : false;
      if (!alive) return;
      setSession(s);
      setNeedsMfa(owed);
      setLoading(false);
      // The name and company need the network; they fill in when they arrive and never
      // hold the person on the loading screen.
      if (!s) return setMe(NOBODY);
      const who = await readMe(s);
      if (alive) setMe(who);
    };
    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session))
      .catch((e) => {
        console.warn('[auth] could not read the stored session', e);
        apply(null);
      });
    // Never leave the app stuck: if the stored session still has not loaded, show the
    // sign-in screen and say so in the log. The wait is long on purpose — after an hour
    // in the background the token must be renewed over the network first, and on a slow
    // connection a short wait flashed the sign-in screen at a person who was signed in.
    const giveUp = setTimeout(() => {
      if (!alive) return;
      setLoading((still) => {
        if (still) console.warn('[auth] stored session did not load in 30s — showing sign-in');
        return false;
      });
    }, 30000);
    // The callback must not await Supabase calls directly (it holds the auth lock).
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setTimeout(() => apply(s), 0);
    });
    return () => {
      alive = false;
      clearTimeout(giveUp);
      sub.subscription.unsubscribe();
    };
  }, []);

  const value: AuthState = {
    loading,
    session,
    me,
    needsMfa,
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({
        email: clean(email).toLowerCase(),
        password: clean(password),
      });
      return error ? error.message : null;
    },
    async signUp(email, password, meta) {
      const { data, error } = await supabase.auth.signUp({ email: clean(email).toLowerCase(), password: clean(password), options: { data: meta } });
      if (error) return { error: error.message };
      // Supabase answers "ok" with no identities when the address is already registered — and sends no email.
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return { exists: true };
      if (!data?.session) return { confirm: true };
      return {};
    },
    async resetPassword(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(clean(email).toLowerCase(), { redirectTo: 'https://loadboot.com/app/carrier/' });
      return error ? error.message : null;
    },
    async verifyMfa(code) {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) return error.message;
      const factor = data.totp.find((f) => f.status === 'verified');
      if (!factor) return 'No authenticator app is set up on this account.';
      const res = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: clean(code) });
      if (res.error) return res.error.message;
      setNeedsMfa(false);
      return null;
    },
    async signOut(scope = 'local') {
      // The running trip belongs to this account: stop its GPS before the session goes.
      await endTrip().catch(() => {});
      // …and this phone stops getting the account's notifications (needs the session, so first).
      await unregisterPush();
      await supabase.auth.signOut({ scope });
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
