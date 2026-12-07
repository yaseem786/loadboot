// Settings — the native copy of loadSettings() in app/carrier/app.js (:3510): Appearance, Profit engine, Notifications,
// Availability, Customize (bottom-bar shortcuts), Security (2FA, sign out everywhere, download my data, devices),
// Invite & earn, Account, Delete account. Same order, same words, same server calls.
// Different from the web on purpose: the Account page's card look (one navy icon tile per card, `screens/account/kit`)
// instead of plain cards with emoji; wide controls (theme switch, cost-per-mile box, shortcut chips) sit under their text
// instead of squeezing it into a thin column; push shows only where the app can do it (Android), like the web's
// pushSupported(); the referral link is copied/shared through the phone; "Download my data" hands the JSON to the phone's
// share sheet. Opened from the drawer (☰ → Settings) — the top bar has no account menu in the native app.
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Icon } from '@/components/cp';
import { Sheet } from '@/components/cpx';
import { Glyph } from '@/components/glyph';
import { FadeIn, SkelCard } from '@/components/skeleton';
import { toast } from '@/components/toast';
import { useAuth } from '@/lib/auth';
import { rpc, useCarrier } from '@/lib/carrier';
import { deviceKey } from '@/lib/device';
import { saveText } from '@/lib/finance';
import { ensurePushChannel, PUSH_OK, registerPush } from '@/lib/push';
import { allCached, hydrate, keepLocal, peekLocal, peekRpc, rpcCached, warm } from '@/lib/rcache';
import { supabase } from '@/lib/supabase';
import { ABtn, ACard, AInput, APill, ARow, ARs, Confirm, useAx } from '@/screens/account/kit';
import { setThemeMode, useTheme, type ThemeMode } from '@/theme/tokens';
import { w } from '@/theme/cp';

const READS: [string, Record<string, unknown>?][] = [['cc_get_dispatch_prefs'], ['my_devices'], ['cc_my_referral'], ['my_account_deletion_status']];
type Factor = { id: string; status: string };
type Ask = { title: string; body: string; ok: string } | null;

/** the verified TOTP factor (mfaListFactors in shared/session.js), kept like the RPC answers */
async function verifiedFactor(): Promise<Factor | null> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const f = ((data && data.totp) || []).find((x) => x.status === 'verified') || null;
  keepLocal('mfa', f ? { id: f.id, status: f.status } : null);
  return f ? { id: f.id, status: f.status } : null;
}

export default function Settings() {
  const [ready, setReady] = useState(() => allCached(READS));
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);

  useEffect(() => {
    let on = true;
    (async () => {
      await hydrate();
      if (on && allCached(READS)) setReady(true); // kept answers: draw at once, refresh quietly
      await Promise.all([warm(READS), verifiedFactor().catch(() => null)]);
      if (!on) return;
      setReady(true);
      setPulling(false);
      setRound((n) => n + 1);
    })();
    return () => {
      on = false;
    };
  }, []);

  if (!ready)
    return (
      <View style={{ paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <SkelCard lines={2} tall={44} />
        <SkelCard lines={2} tall={44} />
        <SkelCard lines={2} />
        <SkelCard lines={3} tall={90} />
      </View>
    );
  return (
    <FadeIn style={{ flex: 1 }}>
      <Page
        round={round}
        pulling={pulling}
        onPull={async () => {
          setPulling(true);
          await Promise.all([Promise.all(READS.map(([n, a]) => rpcCached(n, a).catch(() => undefined))), verifiedFactor().catch(() => null)]);
          setPulling(false);
          setRound((n) => n + 1);
        }}
      />
    </FadeIn>
  );
}

function Page({ round, pulling, onPull }: { round: number; pulling: boolean; onPull: () => void }) {
  const a = useAx();
  const { mode } = useTheme();
  const { nav, tabbar, tabMax, setTabs, online, toggleOnline, go } = useCarrier();
  const { signOut } = useAuth();

  // ---- server answers (kept ones first; `round` re-reads them after a refresh)
  const [dp, setDp] = useState<Record<string, any>>(() => peekRpc('cc_get_dispatch_prefs') || {});
  const [devs, setDevs] = useState<any[]>(() => peekRpc('my_devices') || []);
  const [ref, setRef] = useState<Record<string, any> | null>(() => peekRpc('cc_my_referral') ?? null);
  const [del, setDel] = useState<Record<string, any> | null>(() => peekRpc('my_account_deletion_status') ?? null);
  const [mfa, setMfa] = useState<Factor | null>(() => peekLocal<Factor | null>('mfa') ?? null);
  const [myKey, setMyKey] = useState<string | null>(null);
  useEffect(() => {
    setDp(peekRpc('cc_get_dispatch_prefs') || {});
    setDevs(peekRpc('my_devices') || []);
    setRef(peekRpc('cc_my_referral') ?? null);
    setDel(peekRpc('my_account_deletion_status') ?? null);
    setMfa(peekLocal<Factor | null>('mfa') ?? null);
  }, [round]);
  useEffect(() => {
    deviceKey().then(setMyKey, () => {});
  }, []);

  // ---- the yes/no dialog (the web's confirm())
  const [ask, setAsk] = useState<Ask>(null);
  const pending = useRef<((v: boolean) => void) | null>(null);
  const confirm = (title: string, body: string, ok: string) =>
    new Promise<boolean>((res) => {
      pending.current = res;
      setAsk({ title, body, ok });
    });
  const answer = (yes: boolean) => {
    const r = pending.current;
    pending.current = null;
    setAsk(null);
    if (r) r(yes);
  };

  // ---- Profit engine: cost per mile (setDispatchPrefs with the kept prefs, cost_per_mile added)
  const [cpm, setCpm] = useState(() => (dp.cost_per_mile != null ? String(dp.cost_per_mile) : ''));
  const [cpmState, setCpmState] = useState<'' | 'busy' | 'saved'>('');
  useEffect(() => {
    setCpm(dp.cost_per_mile != null ? String(dp.cost_per_mile) : '');
  }, [dp.cost_per_mile]);
  const saveCpm = async () => {
    setCpmState('busy');
    try {
      await rpc('cc_set_dispatch_prefs', {
        p: {
          min_rpm: dp.min_rpm || null, preferred_equipment: dp.preferred_equipment || [], preferred_lanes: dp.preferred_lanes || [], home_base: dp.home_base || null,
          max_deadhead_miles: dp.max_deadhead_miles || null, notes: dp.notes || null, cost_per_mile: cpm.trim() || null,
        },
      });
      setDp((x) => ({ ...x, cost_per_mile: cpm.trim() || null }));
      rpcCached('cc_get_dispatch_prefs').catch(() => {});
      setCpmState('saved');
    } catch (e) {
      setCpmState('');
      toast((e as Error).message || 'Could not save.', 'urgent');
    }
  };

  // ---- push (Android + iPhone, like the web's pushSupported())
  const pushOk = PUSH_OK;
  const [push, setPush] = useState<'checking' | 'on' | 'off' | 'busy'>('checking');
  useEffect(() => {
    if (!pushOk) return;
    Notifications.getPermissionsAsync().then((pm) => setPush(pm.granted ? 'on' : 'off'), () => setPush('off'));
  }, [pushOk]);
  const turnOnPush = async () => {
    setPush('busy');
    try {
      await ensurePushChannel();
      const pm = await Notifications.requestPermissionsAsync();
      if (!pm.granted) throw new Error('Allow notifications for LoadBoot in your phone settings, then try again.');
      await registerPush();
      setPush('on');
    } catch (e) {
      setPush('off');
      toast((e as Error).message || 'Could not enable notifications.', 'urgent');
    }
  };

  // ---- Customize: the bottom-bar shortcuts
  const [hint, setHint] = useState<string | null>(null);
  const flipTab = (id: string) => {
    const sel = tabbar.slice();
    const i = sel.indexOf(id);
    if (i >= 0) {
      if (sel.length <= 1) return setHint('Keep at least 1 shortcut.');
      sel.splice(i, 1);
    } else {
      if (sel.length >= tabMax) return setHint('Max ' + tabMax + ' — unselect one first.');
      sel.push(id);
    }
    setTabs(sel);
    setHint(sel.length + '/' + tabMax + ' selected — saved ✓');
  };

  // ---- Security
  const [secErr, setSecErr] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string; uri: string } | null>(null);
  // the set-up sheet can be closed and reopened without making a new key: the key the carrier already put in their
  // authenticator app must still be the one we check (a new enrolment = a new key = every code "wrong")
  const [mfaOpen, setMfaOpen] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);
  const [noApp, setNoApp] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [outBusy, setOutBusy] = useState(false);
  const [dlBusy, setDlBusy] = useState(false);

  const redrawMfa = () => verifiedFactor().then(setMfa, () => {});
  const startMfa = async () => {
    if (enroll) return setMfaOpen(true); // same key as before — nothing to ask the server
    setMfaBusy(true);
    setSecErr('');
    try {
      // mfaEnrollTotp(): drop a stale unverified factor first (closing the set-up without a code leaves one behind)
      try {
        const { data: lf } = await supabase.auth.mfa.listFactors();
        for (const f of (lf && lf.all) || []) if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
      } catch {}
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator app' });
      if (error) throw new Error(/already exists/i.test(error.message || '') ? 'Two-factor is already set up on this account. Turn it off first to set it up again.' : error.message || 'Could not start 2FA setup.');
      setCode('');
      setCodeErr('');
      setShowQr(false);
      setKeyCopied(false);
      setNoApp(false);
      setEnroll({ id: data.id, qr: (data.totp && data.totp.qr_code) || '', secret: (data.totp && data.totp.secret) || '', uri: (data.totp && data.totp.uri) || '' });
      setMfaOpen(true);
    } catch (e) {
      setSecErr((e as Error).message || 'Could not start 2FA setup.');
    }
    setMfaBusy(false);
  };
  const activate = async () => {
    if (!enroll) return;
    setVerifying(true);
    setCodeErr('');
    try {
      const ch = await supabase.auth.mfa.challenge({ factorId: enroll.id });
      if (ch.error) throw ch.error;
      const v = await supabase.auth.mfa.verify({ factorId: enroll.id, challengeId: ch.data.id, code: code.replace(/\D/g, '') });
      if (v.error) throw v.error;
      setEnroll(null);
      setMfaOpen(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      toast('Two-factor authentication is ON — you’ll be asked for a code at sign-in.', 'success');
      await redrawMfa();
    } catch (e) {
      const m = String((e as Error).message || '');
      setCodeErr(
        /invalid totp|invalid.*code|verification/i.test(m)
          ? 'That code did not match. Use the newest code for “LoadBoot” in your authenticator app, and check your phone’s date & time is set to automatic.'
          : /not found|expired/i.test(m)
            ? 'This set-up expired. Close this, tap Enable again and add the new key to your authenticator app.'
            : m || 'Wrong code — try again.',
      );
    }
    setVerifying(false);
  };
  const mfaOff = async () => {
    if (!mfa) return;
    if (!(await confirm('Turn off two-factor?', 'Turn OFF two-factor authentication? Your account becomes password-only.', 'Turn off'))) return;
    setMfaBusy(true);
    setSecErr('');
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: mfa.id });
      if (error) throw error;
      await redrawMfa();
    } catch (e) {
      setSecErr((e as Error).message || 'Could not turn off 2FA — sign out and back in, then retry.');
    }
    setMfaBusy(false);
  };
  const outEverywhere = async () => {
    if (!(await confirm('Sign out everywhere?', 'Sign out of LoadBoot on ALL devices, including this one?', 'Sign out everywhere'))) return;
    setOutBusy(true);
    await signOut('global').catch(() => {});
  };
  const download = async () => {
    setDlBusy(true);
    setSecErr('');
    try {
      const grab = async (f: () => Promise<unknown>) => {
        try {
          return await f();
        } catch {
          return null;
        }
      };
      const data = {
        exported_at: new Date().toISOString(),
        profile: await grab(() => rpc('cc_pocket_get_profile')),
        overview: await grab(() => rpc('cc_pocket_overview')),
        dispatch_preferences: await grab(() => rpc('cc_get_dispatch_prefs')),
        notification_preferences: await grab(() => rpc('cc_pocket_get_preferences')),
        trips: await grab(() => rpc('cc_pocket_trips', { p_limit: 500 })),
        invoices: await grab(() => rpc('cc_pocket_invoices', { p_limit: 500 })),
        documents: await grab(async () => {
          const { data: d, error } = await supabase.from('documents').select('id,type,file_name,file_path,status,created_at,review_note,reviewed_at').order('created_at', { ascending: false }).limit(100);
          if (error) throw error;
          return d || [];
        }),
        emergency_contacts: await grab(() => rpc('cc_emergency_contacts', {})),
        rating: await grab(() => rpc('cc_my_rating')),
      };
      await saveText('loadboot-my-data.json', JSON.stringify(data, null, 2), 'application/json');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setSecErr((e as Error).message || 'Export failed.');
    }
    setDlBusy(false);
  };

  // ---- Invite & earn
  const [copied, setCopied] = useState(false);
  const money2 = (v: unknown) => '$' + Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

  // ---- Delete account
  const [delOpen, setDelOpen] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const reloadDel = () => rpcCached('my_account_deletion_status').then(setDel, () => {});
  const requestDelete = async () => {
    setDelBusy(true);
    try {
      await rpc('request_account_deletion', { p_reason: null });
      setDelOpen(false);
      toast('Request received — check your email', 'success');
      await reloadDel();
    } catch (e) {
      toast((e as Error).message || 'Failed.', 'urgent');
    }
    setDelBusy(false);
  };
  const cancelDelete = async () => {
    setDelBusy(true);
    try {
      await rpc('cancel_account_deletion');
      toast('Deletion request cancelled', 'success');
      await reloadDel();
    } catch (e) {
      toast((e as Error).message || 'Failed.', 'urgent');
    }
    setDelBusy(false);
  };

  // ---------------------------------------------------------------- the page
  const delOpenReq = del && del.status === 'requested';
  const fmtSeen = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const redBtn = (title: string, onPress: () => void, busy?: boolean, flex?: boolean) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={({ pressed }) => [{ minHeight: 44, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#B91C1C', opacity: busy ? 0.6 : pressed ? 0.88 : 1 }, flex ? { flex: 1 } : { alignSelf: 'flex-start' }]}>
      <Text style={{ fontFamily: w[700], fontSize: 13.44, color: '#FFFFFF', textAlign: 'center' }}>{title}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} />} contentContainerStyle={{ paddingTop: 3, paddingHorizontal: 14, paddingBottom: 110 }}>
        <ACard icon="moon" title="Appearance">
          <ARow first title="Theme" sub="Light or Dark. System follows your device. Saved on this device." />
          <Segmented value={mode} onChange={setThemeMode} options={[['off', 'Light', 'sun'], ['on', 'Dark', 'moon'], ['system', 'System', 'phone']]} />
        </ACard>

        <ACard icon="wallet" title="Profit engine">
          <ARow first title="My all-in cost per mile" sub="Fuel + truck + insurance + fees per mile. Every load card then shows your estimated profit." />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 2 }}>
            <AInput
              value={cpm}
              onChangeText={(t) => {
                setCpm(t);
                if (cpmState === 'saved') setCpmState('');
              }}
              keyboardType="decimal-pad"
              placeholder="e.g. 1.85"
              accessibilityLabel="My all-in cost per mile"
              style={{ flex: 1, height: 42 }}
            />
            <ABtn big title={cpmState === 'busy' ? 'Saving…' : cpmState === 'saved' ? 'Saved ✓' : 'Save'} busy={cpmState === 'busy'} onPress={saveCpm} />
          </View>
        </ACard>

        {pushOk ? (
          <ACard icon="bell" title="Notifications">
            <ARow
              first
              title="Push notifications"
              sub="Trips, payments and announcements on this device"
              right={
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <APill tone={push === 'on' ? 'green' : 'gray'} label={push === 'checking' ? 'checking…' : push === 'on' ? 'on' : 'off'} />
                  <ABtn title={push === 'on' ? 'On ✓' : push === 'busy' ? 'Enabling…' : 'Turn on'} disabled={push === 'on' || push === 'checking'} busy={push === 'busy'} onPress={turnOnPush} style={push === 'on' ? { opacity: 1 } : null} />
                </View>
              }
            />
          </ACard>
        ) : null}

        <ACard icon="truck" title="Availability">
          <ARow
            first
            title="Available for loads"
            sub="Offline = dispatch pauses new load matches for you"
            right={
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: online !== false }}
                accessibilityLabel="Available for loads"
                disabled={online === null}
                onPress={toggleOnline}
                style={({ pressed }) => [
                  { minHeight: 40, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, transform: [{ scale: pressed ? 0.96 : 1 }] },
                  online === false ? { borderColor: 'rgba(220,38,38,0.55)', backgroundColor: 'transparent' } : { borderColor: 'transparent', backgroundColor: '#FC5305', boxShadow: '0px 6px 18px -6px rgba(252,83,5,0.55)' },
                ]}>
                <Text style={{ fontFamily: w[800], fontSize: 12.48, letterSpacing: 0.25, color: online === false ? (a.dark ? '#F87171' : '#DC2626') : '#FFFFFF' }}>{online === null ? '…' : online ? 'Online' : 'Offline'}</Text>
              </Pressable>
            }
          />
        </ACard>

        <ACard icon="grid" title="Customize">
          <ARow first title="Bottom tab bar — your shortcuts" sub={hint || tabbar.length + '/' + tabMax + ' selected — tap to change, applies instantly.'} />
          <ShortcutPicker nav={nav} picked={tabbar} fab={tabMax === 4} onFlip={flipTab} />
        </ACard>

        <ACard icon="lock" title="Security">
          {mfa ? (
            <ARow first title="Two-factor authentication" right={<ABtn kind="ghost" title="Turn off" busy={mfaBusy} onPress={mfaOff} />}>
              <View style={{ marginTop: 4, flexDirection: 'row' }}>
                <APill tone="green" label="ON" />
              </View>
            </ARow>
          ) : (
            <ARow first title="Two-factor authentication" sub="Authenticator app" right={<ABtn title="Enable" busy={mfaBusy} onPress={startMfa} />} />
          )}
          <ARow title="Sign out on every device" sub="Revokes all sessions" right={<ABtn kind="ghost" title={outBusy ? 'Signing out…' : 'Sign out everywhere'} disabled={outBusy} onPress={outEverywhere} />} />
          <ARow title="Download my data" sub="JSON copy of your account" right={<ABtn kind="ghost" title={dlBusy ? 'Preparing…' : 'Download'} disabled={dlBusy} onPress={download} />} />
          {devs.length ? (
            <>
              <Text style={{ marginTop: 12, marginBottom: 2, fontFamily: w[800], fontSize: 10.88, letterSpacing: 0.65, textTransform: 'uppercase', color: a.dark ? '#94A3B8' : '#5F6B7A' }}>Devices signed in (last 10)</Text>
              {devs.slice(0, 10).map((d, i) => {
                const mine = !!myKey && d.device_key === myKey;
                return <ARow key={d.device_key || i} first={i === 0} title={(d.label || 'Device') + (mine ? ' — this device' : '')} sub={'last active ' + fmtSeen(d.last_seen)} right={mine ? <APill tone="green" label="current" /> : null} />;
              })}
            </>
          ) : null}
          {secErr ? <ARs style={{ marginTop: 8, color: a.dark ? '#F87171' : '#B91C1C' }}>{secErr}</ARs> : null}
        </ACard>

        {ref && ref.code ? (
          <ACard icon="gift" title="Invite & earn" sub="Refer carriers, brokers or agents — you earn a share of the dispatch fee on every load they run.">
            <ARow first title="Your code" right={<Text style={{ fontFamily: w[800], fontSize: 14.4, color: a.ink }}>{ref.code}</Text>} />
            <ARow title="Unique link" sub={ref.link} />
            <ARow title="Referrals" right={<Text style={{ fontFamily: w[600], fontSize: 14.4, color: a.ink }}>{String(ref.referrals || 0)}</Text>} />
            <ARow title="Accrued (15-day hold)" right={<Text style={{ fontFamily: w[600], fontSize: 14.4, color: a.ink }}>{money2(ref.accrued)}</Text>} />
            <ARow title="Payable" right={<Text style={{ fontFamily: w[800], fontSize: 14.4, color: a.dark ? '#34D399' : '#12A150' }}>{money2(ref.payable)}</Text>} />
            <ARow title="Paid out" right={<Text style={{ fontFamily: w[600], fontSize: 14.4, color: a.ink }}>{money2(ref.paid)}</Text>} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <ABtn
                big
                title={copied ? 'Copied ✓' : 'Copy my link'}
                onPress={async () => {
                  try {
                    await Clipboard.setStringAsync(String(ref.link || ''));
                    setCopied(true);
                  } catch {
                    toast(String(ref.link || ''), 'info');
                  }
                }}
              />
              <ABtn big kind="sec" icon="share" title="Share my link" onPress={() => Share.share({ title: 'Join me on LoadBoot', message: 'Verified loads, real dispatch, 5% only when you book. Sign up with my link: ' + ref.link, url: ref.link }).catch(() => {})} />
            </View>
          </ACard>
        ) : null}

        <ACard icon="user" title="Account">
          <ARow first title="Profile, preferences & compliance" right={<ABtn kind="ghost" title="Open" onPress={() => go('account')} />} />
          <ARow title="Documents" right={<ABtn kind="ghost" title="Open" onPress={() => go('documents')} />} />
          <ARow title="Sign out" right={<ABtn kind="ghost" title="Sign out" onPress={() => signOut().catch(() => {})} />} />
        </ACard>

        <ACard danger icon="trash" title="Delete account">
          {delOpenReq ? (
            <View>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,158,11,0.4)', backgroundColor: 'rgba(245,158,11,0.12)' }}>
                <Glyph name="clock" size={17} color={a.dark ? '#FCD9A2' : '#92400E'} sw={2} />
                <Text style={{ flex: 1, fontFamily: w[600], fontSize: 13.6, lineHeight: 20.4, color: a.dark ? '#FCD9A2' : '#92400E' }}>Deletion requested — we complete it within 30 days. You can still cancel.</Text>
              </View>
              <ABtn kind="ghost" big title="Cancel my deletion request" busy={delBusy} onPress={cancelDelete} style={{ marginTop: 10 }} />
            </View>
          ) : (
            <View>
              <ARs style={{ lineHeight: 19.5 }}>
                Permanently deletes your profile, contact details, uploaded documents, banking details and location history. Delivered load paperwork and settlement records are kept where US law requires (3 years for load documents, 7 for tax records), with your personal details removed from them.
              </ARs>
              <Text accessibilityRole="link" onPress={() => Linking.openURL('https://loadboot.com/delete-account.html').catch(() => {})} style={{ marginTop: 12, fontFamily: w[600], fontSize: 13.76, color: a.dark ? '#0883F7' : '#0868C9' }}>
                Read the full policy →
              </Text>
              <View style={{ marginTop: 12 }}>{redBtn('Delete my account', () => setDelOpen(true))}</View>
            </View>
          )}
        </ACard>
      </ScrollView>

      {enroll && mfaOpen ? (
        <Sheet title="Set up two-factor" onClose={() => setMfaOpen(false)}>
          <MfaStep n={1} title="Add LoadBoot to your authenticator app" sub="Google Authenticator, Microsoft Authenticator, Authy — any of them works." />
          {enroll.uri ? (
            <ABtn big block icon="shield" title="Open my authenticator app"
              onPress={() => Linking.openURL(enroll.uri).then(() => setNoApp(false), () => setNoApp(true))} />
          ) : null}
          {noApp ? <ARs style={{ color: a.dark ? '#FBBF24' : '#B45309' }}>No authenticator app answered on this phone. Install one, or copy the key below and add it by hand (“Enter a setup key”).</ARs> : null}
          <View style={{ borderRadius: 14, borderWidth: 1, borderColor: a.dark ? 'rgba(255,255,255,0.10)' : '#DCE5F0', backgroundColor: a.dark ? 'rgba(255,255,255,0.04)' : '#F6F9FC', padding: 12, gap: 8 }}>
            <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1, color: a.sub }}>SETUP KEY · TIME-BASED</Text>
            <Text selectable style={{ fontFamily: w[800], fontSize: 15, lineHeight: 23, letterSpacing: 1.2, color: a.ink }}>{(enroll.secret.match(/.{1,4}/g) || []).join(' ')}</Text>
            <ABtn block kind={keyCopied ? 'sec' : 'ghost'} icon={keyCopied ? 'check' : undefined} title={keyCopied ? 'Copied — paste it in the app' : 'Copy the key'}
              onPress={() =>
                Clipboard.setStringAsync(enroll.secret).then(
                  () => {
                    // said on the button itself: a toast would sit behind this sheet
                    Haptics.selectionAsync().catch(() => {});
                    setKeyCopied(true);
                    setTimeout(() => setKeyCopied(false), 4000);
                  },
                  () => {},
                )
              }
            />
          </View>
          {enroll.qr ? (
            showQr ? (
              <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, alignItems: 'center' }}>{qrView(enroll.qr)}</View>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setShowQr(true)} style={{ alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 10 }}>
                <Text style={{ fontFamily: w[700], fontSize: 13, color: a.dark ? '#7CC0FF' : '#0A6FD6' }}>Setting up on another device? Show QR code</Text>
              </Pressable>
            )
          ) : null}
          <MfaStep n={2} title="Type the 6-digit code the app shows" sub="The code changes every 30 seconds — use the newest one." />
          <AInput value={code} onChangeText={(t) => { setCodeErr(''); setCode(t.replace(/\D/g, '').slice(0, 6)); }} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="000000" style={{ height: 52, textAlign: 'center', fontFamily: w[800], fontSize: 22, letterSpacing: 8 }} />
          {codeErr ? <ARs style={{ color: a.dark ? '#F87171' : '#B91C1C' }}>{codeErr}</ARs> : null}
          <ABtn big block title={verifying ? 'Checking…' : 'Turn on two-factor'} busy={verifying} disabled={code.length !== 6} onPress={activate} />
        </Sheet>
      ) : null}

      {delOpen ? (
        <Sheet title="Delete your account?" onClose={() => setDelOpen(false)}>
          <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 22.4, color: a.sub }}>This asks LoadBoot to delete your account and personal data. A person completes it within 30 days, and you can cancel any time before then from this screen.</Text>
          <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 22.4, color: a.dark ? '#94A3B8' : '#5F6B7A' }}>Delivered load paperwork and settlement records stay for the period US law requires; everything else goes.</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
            <ABtn kind="ghost" big title="Keep my account" onPress={() => setDelOpen(false)} style={{ flex: 1 }} />
            {redBtn(delBusy ? 'Sending…' : 'Yes, delete my account', requestDelete, delBusy, true)}
          </View>
        </Sheet>
      ) : null}

      {ask ? <Confirm title={ask.title} body={ask.body} ok={ask.ok} onAnswer={answer} /> : null}
    </View>
  );
}

/** a numbered step heading in the two-factor set-up sheet */
function MfaStep({ n, title, sub }: { n: number; title: string; sub: string }) {
  const a = useAx();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0883F7' }}>
        <Text style={{ fontFamily: w[800], fontSize: 13, color: '#FFFFFF' }}>{String(n)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 14.6, lineHeight: 21, color: a.ink }}>{title}</Text>
        <Text style={{ fontFamily: w[400], fontSize: 12.6, lineHeight: 18.5, color: a.sub }}>{sub}</Text>
      </View>
    </View>
  );
}

/** Supabase sends the QR as `data:image/svg+xml;utf-8,<svg…>` (sometimes URI-encoded) — drawn as SVG */
function qrView(qr: string) {
  let xml = qr.startsWith('data:') ? qr.slice(qr.indexOf(',') + 1) : qr;
  if (!xml.trim().startsWith('<')) {
    try {
      xml = decodeURIComponent(xml);
    } catch {}
  }
  return <SvgXml xml={xml} width={200} height={200} />;
}

/** Light / Dark / System — one track, a thumb that slides to the choice (the web's .cpx-seg, drawn as a phone switch) */
function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string, string][] }) {
  const a = useAx();
  const [wd, setWd] = useState(0);
  const i = Math.max(0, options.findIndex((o) => o[0] === value));
  const x = useRef(new Animated.Value(i)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: i, duration: 240, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [i, x]);
  const seg = wd ? (wd - 8) / options.length : 0;
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setWd(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', marginTop: 4, padding: 4, borderRadius: 14, backgroundColor: a.dark ? 'rgba(255,255,255,0.06)' : '#EEF2F7', borderWidth: 1, borderColor: a.dark ? 'rgba(255,255,255,0.08)' : '#E3E8EF' }}>
      {seg ? (
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', top: 4, bottom: 4, left: 4, width: seg, borderRadius: 11, backgroundColor: a.dark ? '#EAF1FB' : '#0F172A', boxShadow: a.dark ? '0px 6px 16px -8px rgba(0,0,0,0.7)' : '0px 6px 16px -8px rgba(15,23,42,0.55)', transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, seg] }) }] }}
        />
      ) : null}
      {options.map(([v, l, ic]) => {
        const on = v === value;
        const ink = on ? (a.dark ? '#0A1322' : '#FFFFFF') : a.dark ? '#B9C6DB' : '#4B5A6E';
        return (
          <Pressable
            key={v}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(v);
            }}
            style={{ flex: 1, minHeight: 42, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
            <Glyph name={ic} size={16} color={ink} sw={1.9} fill={on ? 0.3 : 0.15} />
            <Text style={{ fontFamily: w[800], fontSize: 13.6, color: ink }}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Customize: a live copy of the bottom bar on top (what the carrier will see), then every tab as an equal tile in a
 *  3-column grid — picked tiles fill navy (blue in dark) and carry their place in the bar (1–4). */
function ShortcutPicker({ nav, picked, fab, onFlip }: { nav: [string, string, string][]; picked: string[]; fab: boolean; onFlip: (id: string) => void }) {
  const a = useAx();
  const [wd, setWd] = useState(0);
  const gap = 8;
  const tileW = wd ? Math.floor((wd - gap * 2) / 3) : 0;
  const onBg = a.dark ? '#0883F7' : '#0F172A';
  const items = picked.map((id) => nav.find((n) => n[0] === id)).filter(Boolean) as [string, string, string][];
  const bar: ([string, string, string] | 'fab')[] = items.slice();
  if (fab) bar.splice(Math.ceil(bar.length / 2), 0, 'fab');
  return (
    <View onLayout={(e) => setWd(e.nativeEvent.layout.width)} style={{ marginTop: 6 }}>
      {/* the bar as it will look */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: a.dark ? 'rgba(255,255,255,0.08)' : '#E3E8EF', backgroundColor: a.dark ? 'rgba(255,255,255,0.04)' : '#F7F9FC' }}>
        {bar.map((it, k) =>
          it === 'fab' ? (
            <View key="fab" style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0883F7', boxShadow: '0px 6px 14px -6px rgba(8,131,247,0.7)' }}>
                <Icon name="plus" size={18} color="#FFFFFF" sw={2.2} />
              </View>
              <Text style={{ fontFamily: w[700], fontSize: 9.6, color: a.dark ? '#93A7C7' : '#475569' }}>Post</Text>
            </View>
          ) : (
            <View key={it[0] + k} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <Icon name={it[2]} size={19} color={k === 0 ? '#0883F7' : a.dark ? '#93A7C7' : '#64748B'} sw={k === 0 ? 2.2 : 1.8} />
              <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 9.6, color: k === 0 ? '#0883F7' : a.dark ? '#93A7C7' : '#64748B' }}>{it[1]}</Text>
            </View>
          ),
        )}
      </View>

      {/* every tab, one size */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, marginTop: 12 }}>
        {tileW
          ? nav.map(([id, label, icon]) => {
              const at = picked.indexOf(id);
              const on = at >= 0;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={label}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    onFlip(id);
                  }}
                  style={({ pressed }) => [
                    { width: tileW, height: 78, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 3, borderWidth: 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
                    on
                      ? { backgroundColor: onBg, borderColor: onBg, boxShadow: a.dark ? '0px 8px 18px -10px rgba(8,131,247,0.75)' : '0px 8px 18px -10px rgba(15,23,42,0.7)' }
                      : { backgroundColor: a.dark ? 'rgba(255,255,255,0.04)' : '#FFFFFF', borderColor: a.dark ? 'rgba(255,255,255,0.12)' : '#E3E8EF' },
                  ]}>
                  <Icon name={icon} size={22} color={on ? '#FFFFFF' : a.dark ? '#93A7C7' : '#5F6B7A'} sw={on ? 2.1 : 1.8} />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: w[800], fontSize: label.length > 10 ? 11.52 : 12.48, color: on ? '#FFFFFF' : a.ink }}>
                    {label}
                  </Text>
                  {on ? (
                    <View style={{ position: 'absolute', top: 7, right: 7, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: a.dark ? '#FFFFFF' : '#0883F7' }}>
                      <Text style={{ fontFamily: w[800], fontSize: 10.5, lineHeight: 13, color: a.dark ? '#0883F7' : '#FFFFFF' }}>{at + 1}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })
          : null}
      </View>
    </View>
  );
}
