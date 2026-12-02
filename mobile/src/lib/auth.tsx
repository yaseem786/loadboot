import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

type AuthState = {
  /** true until the stored session has been read from the phone */
  loading: boolean;
  session: Session | null;
  /** signed in with a password, but the account has an authenticator app and its code is still owed */
  needsMfa: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  verifyMfa: (code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [needsMfa, setNeedsMfa] = useState(false);

  useEffect(() => {
    let alive = true;
    const apply = async (s: Session | null) => {
      const owed = s ? await mfaOwed() : false;
      if (!alive) return;
      setSession(s);
      setNeedsMfa(owed);
      setLoading(false);
    };
    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session))
      .catch((e) => {
        console.warn('[auth] could not read the stored session', e);
        apply(null);
      });
    // Never leave the app on a blank screen: if the phone's storage does not answer,
    // show the sign-in screen and say so in the log.
    const giveUp = setTimeout(() => {
      if (!alive) return;
      setLoading((still) => {
        if (still) console.warn('[auth] stored session did not load in 8s — showing sign-in');
        return false;
      });
    }, 8000);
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
    needsMfa,
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({
        email: clean(email).toLowerCase(),
        password: clean(password),
      });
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
    async signOut() {
      await supabase.auth.signOut({ scope: 'local' });
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
