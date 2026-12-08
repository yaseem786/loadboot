// Account — the native copy of renderPremiumAccount() (app/carrier/account-view.js): the hero with the photo and the
// verification pill, the metric strip, the sticky section chips, and the ten section cards (Profile, Verification,
// Business, Dispatch preferences, Security, Notifications, Payments, Support, Legal, Danger zone) + the footer.
import * as Notifications from 'expo-notifications';
import { nativeApplicationVersion } from 'expo-application';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, Linking, Pressable, RefreshControl, ScrollView, Text, View, type NativeScrollEvent, type ScrollViewInstance, type NativeSyntheticEvent } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';

import { Grad } from '@/components/cp';
import { Glyph } from '@/components/glyph';
import { FadeIn, Skel, SkelCard } from '@/components/skeleton';
import { hydrate } from '@/lib/rcache';
import { toast } from '@/components/toast';
import { autopayStart, dispOf, ENTITY_TYPES, IN_REVIEW, keptAccount, loadAccount, saveBusiness, saveProfileKeeping, prefsAnswered, roleLabel, saveDisp, shortDay, st, stageInReview, vpill, type Acct, type DispForm } from '@/lib/account';
import { useAuth } from '@/lib/auth';
import { DeepScroll, useDeepLink } from '@/lib/deep';
import { markPrefsDirty, rpc, useCarrier } from '@/lib/carrier';
import { confirmAsk, uploadDocument } from '@/lib/documents';
import { registerPush, ensurePushChannel, PUSH_OK } from '@/lib/push';
import { addressSuggest, type AddrHit } from '@/lib/us-geo';
import { ACard, ABtn, AField, AInput, ALabel, APill, ARow, ARs, AutoPill, Confirm, Grid2, Hint, Toggle, useAx } from '@/screens/account/kit';
import { PayoutSheet } from '@/screens/account/payout';
import { MatchProfile } from '@/screens/account/match';
import { DispatchForm, PrefsCard } from '@/screens/account/prefs';
import { AgreementSheet, printExecutedAgreement } from '@/screens/documents/agreement';
import { printExecutedW9 } from '@/screens/documents/w9';
import { Select } from '@/components/cpx';
import { useCp, w } from '@/theme/cp';

const DEEP_SEC: Record<string, string> = {
  profile: 's-profile', verification: 's-verify', verify: 's-verify', business: 's-biz', biz: 's-biz', dispatch: 's-disp', prefs: 's-disp', preferences: 's-disp',
  security: 's-sec', alerts: 's-notif', payments: 's-pay', pay: 's-pay', bank: 's-pay', support: 's-support',
};
const CHIPS: [string, string][] = [['Profile', 's-profile'], ['Verification', 's-verify'], ['Business', 's-biz'], ['Dispatch', 's-disp'], ['Security', 's-sec'], ['Alerts', 's-notif'], ['Payments', 's-pay'], ['Support', 's-support']];
const NOTIF: [key: string, title: string, sub: string, defOn: boolean][] = [
  ['load_offers', 'Load offers', 'Matching loads on your lanes', true],
  ['weekly_summaries', 'Weekly summary', 'Your earnings digest', true],
  ['sms', 'SMS text alerts', 'Carrier rates may apply', false],
  ['push', '', '', false],
  ['marketing_email', 'Marketing emails', 'Offers, news and tips', true],
  ['product_announcements', 'Product announcements', 'New features & important changes', true],
  ['unsubscribed_all', 'Pause all optional emails', 'Operational alerts (trips, payments, compliance) still reach you', false],
];
type Ask = { title: string; body: string; ok: string } | null;

export default function Account() {
  const { dark } = useCp();
  const { ov: ov0, go } = useCarrier();
  const ov = ov0 as Record<string, any>;
  const { session, signOut } = useAuth();
  const [d, setD] = useState<Acct | null>(() => keptAccount());
  const [round, setRound] = useState(0);
  const [pulling, setPulling] = useState(false);
  const reload = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    let on = true;
    (async () => {
      await hydrate();
      if (on) setD((cur) => cur ?? keptAccount()); // opens filled from the kept answers, then refreshes quietly
      const r = await loadAccount();
      if (!on) return;
      setD(r);
      setPulling(false);
    })();
    return () => {
      on = false;
    };
  }, [round]);

  if (!d)
    return (
      <View style={{ paddingTop: 16, paddingHorizontal: 14, gap: 14 }}>
        <Skel h={250} r={0} />
        <SkelCard lines={3} />
        <SkelCard lines={2} tall={74} />
        <SkelCard lines={3} />
      </View>
    );
  return (
    <FadeIn style={{ flex: 1 }}>
      <Page key={round} d={d} ov={ov} go={go} email={session?.user.email || ''} meta={(session?.user.user_metadata || {}) as Record<string, any>} signOut={signOut} reload={reload} pulling={pulling} setPulling={setPulling} dark={dark} />
    </FadeIn>
  );
}

function Page({ d, ov, go, email, meta, signOut, reload, pulling, setPulling, dark }: { d: Acct; ov: Record<string, any>; go: (id: string) => void; email: string; meta: Record<string, any>; signOut: (scope?: 'global' | 'local') => Promise<void>; reload: () => void; pulling: boolean; setPulling: (v: boolean) => void; dark: boolean }) {
  const a = useAx();
  const { prof, comp, health, trust, pay, autopay } = d;
  // one section saved from the match card: the answers below and the full form take the fresh row, the page stays where it is
  const [dpNew, setDpNew] = useState<Record<string, any> | null>(null);
  const dp = dpNew ?? d.dp;
  const reqs: any[] = (comp && comp.requirements) || [];
  const total = reqs.length;
  const okDocs = reqs.filter((r) => st(r) === 'valid').length;
  const revDocs = reqs.filter((r) => IN_REVIEW.includes(st(r))).length;
  const needDocs = Math.max(0, total - okDocs - revDocs);
  const agrReq = reqs.find((r) => /dispatch service agreement|dispatch_agreement/i.test(r.name || '')) || null;
  const agrStatus = agrReq ? st(agrReq) || 'missing' : 'missing';
  const w9Status = st(reqs.find((r) => /w-?9/i.test(r.name || '')) || {});
  const rated = trust && trust.rating != null && trust.rating_state !== 'new';
  const name: string = (prof && prof.company) || ov.carrier || (comp as any).carrier || 'Your company';
  const contactName: string = (prof && prof.contact_name) || meta.name || '';
  const phoneVal: string = (prof && prof.phone) || meta.phone || ov.phone || '';
  const initials = (name.trim().replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('') || 'C').toUpperCase();
  const compliant = !!ov.compliance_ok;
  const inRev = stageInReview(ov);
  const mc: string = (prof && prof.mc) || ov.mc_number || ov.mc || '';
  const dot: string = (prof && prof.dot) || ov.dot_number || ov.usdot || ov.dot || '';
  const sub = [roleLabel(prof), mc ? 'MC ' + mc : null, dot ? 'DOT ' + dot : null].filter(Boolean).join(' · ');
  const vp = vpill(ov);

  // ---------------------------------------------------------------- scrolling: chips → section, section → chip
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Record<string, number>>({});
  const bodyY = useRef(0);
  const [navH, setNavH] = useState(62);
  const [viewH, setViewH] = useState(700);
  const [onChip, setOnChip] = useState('s-profile');
  const chipRow = useRef<ScrollViewInstance>(null);
  const chipX = useRef<Record<string, number>>({});
  // the chip row slides sideways: edge fades + arrows say so, and it peeks once when the page opens
  const [cx, setCx] = useState(0);
  const [cw, setCw] = useState(0);
  const [vw, setVw] = useState(0);
  const moreR = cw > 0 && cx + vw < cw - 4;
  // the arrow is a first-look hint only: it shows each time the page opens and goes the moment the row is touched
  const [hint, setHint] = useState(true);
  const slideOn = () => (setHint(false), chipRow.current?.scrollTo({ x: Math.max(0, Math.min(cw - vw, cx + vw * 0.7)), animated: true }));
  useEffect(() => {
    const a1 = setTimeout(() => chipRow.current?.scrollTo({ x: 56, animated: true }), 900);
    const a2 = setTimeout(() => chipRow.current?.scrollTo({ x: 0, animated: true }), 1500);
    return () => (clearTimeout(a1), clearTimeout(a2));
  }, []);
  const setY = (id: string, y: number) => {
    ys.current[id] = y;
  };
  const jump = (id: string) => {
    setOnChip(id);
    const y = ys.current[id];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, bodyY.current + y - navH), animated: true });
  };
  // LB_DEEP.account — "#account/payments" scrolls to that section, lights its chip and outlines it for 3.5 s
  const [lit, setLit] = useState<string | null>(null);
  useDeepLink('account', (id) => {
    const sec = DEEP_SEC[id];
    if (!sec) return false;
    const tryAt = (n: number) =>
      setTimeout(() => {
        if (ys.current[sec] == null && n < 4) return tryAt(n + 1); // sections lay out after the first paint
        jump(sec);
        const cxs = chipX.current[sec];
        // the web lights the matching chip: bring it into the row once the page-open peek (back to 0 at 1.5 s) is over
        if (cxs != null) setTimeout(() => chipRow.current?.scrollTo({ x: Math.max(0, cxs - 56), animated: true }), 1300);
        setLit(sec);
        setTimeout(() => setLit(null), 3500);
      }, 400);
    tryAt(0);
    return true;
  });
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const line = e.nativeEvent.contentOffset.y + navH + viewH * 0.4 - bodyY.current;
    let cur = CHIPS[0][1];
    for (const [, id] of CHIPS) if (ys.current[id] != null && ys.current[id] <= line) cur = id;
    if (cur !== onChip) {
      setOnChip(cur);
      const x = chipX.current[cur];
      if (x != null) chipRow.current?.scrollTo({ x: Math.max(0, x - 56), animated: true });
    }
  };

  // ---------------------------------------------------------------- state of the forms
  const [ask, setAsk] = useState<Ask>(null);
  const [avatar, setAvatar] = useState<string | null>(d.avatarUrl);
  const [dname, setDname] = useState(name);
  const [cname, setCname] = useState(contactName);
  const [phone, setPhone] = useState(phoneVal);
  const [profBusy, setProfBusy] = useState(false);
  // business
  const [etype, setEtype] = useState<string>((d.biz && d.biz.entity_type) || '');
  const [cred, setCred] = useState({ entity: name, mc, dot });
  const [credOpen, setCredOpen] = useState(false);
  const [addr, setAddr] = useState<string>((d.biz && d.biz.business_address) || ov.address || '');
  const [hits, setHits] = useState<AddrHit[]>([]);
  const q = useRef(0);
  const [bizMsg, setBizMsg] = useState<{ t: ReactNode; c: string } | null>(null);
  const [bizBusy, setBizBusy] = useState(false);
  const [bizSent, setBizSent] = useState(false);
  // dispatch
  const [form, setForm] = useState<DispForm>(() => dispOf(dp));
  const [formOpen, setFormOpen] = useState(() => !prefsAnswered(dp));
  // "Edit preferences" opens the form BELOW the answers card — off the screen on a phone, so the button looked dead.
  // Open it and bring it into view (also when it is already open).
  const formY = useRef(0);
  const answersY = useRef(0);
  const editPrefs = () => {
    setFormOpen(true);
    setTimeout(() => {
      const y = ys.current['s-disp'];
      if (y != null) scroll.current?.scrollTo({ y: Math.max(0, bodyY.current + y + formY.current - navH - 8), animated: true });
    }, 120);
  };
  const [hazWarn, setHazWarn] = useState(false);
  const [dispBusy, setDispBusy] = useState(false);
  const [dispSaved, setDispSaved] = useState(false);
  // notifications
  const [prefs, setPrefs] = useState<Record<string, any>>(d.prefs || {});
  const [push, setPush] = useState<'off' | 'on' | 'busy' | 'na'>(PUSH_OK ? 'off' : 'na');
  // payments / legal / danger
  const [payOpen, setPayOpen] = useState(false);
  const [apBusy, setApBusy] = useState(false);
  const [agrOpen, setAgrOpen] = useState(false);
  const [agrSent, setAgrSent] = useState(false);
  const [danger, setDanger] = useState<{ t: string; ok: boolean } | null>(null);
  const [asked, setAsked] = useState<Record<string, 'busy' | 'done'>>({});
  const [outBusy, setOutBusy] = useState<'' | 'all' | 'foot'>('');

  useEffect(() => {
    if (!PUSH_OK) return;
    Notifications.getPermissionsAsync().then((pm) => pm.granted && setPush('on'), () => {});
  }, []);
  // hazmat on but not ready → amber switch + the "documents in review" line
  useEffect(() => {
    if (!dp.hazmat) return;
    rpc<any>('cc_my_hazmat_readiness').then((r) => !(r && r.ready) && setHazWarn(true), () => {});
  }, [dp.hazmat]);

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

  // ---------------------------------------------------------------- actions
  const pickPhoto = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (r.canceled || !r.assets || !r.assets[0]) return;
      const x = r.assets[0];
      if (x.mimeType && !/^image\//.test(x.mimeType)) return toast('Please choose an image file', 'warning');
      setAvatar(x.uri);
      const up = await uploadDocument({ uri: x.uri, name: x.fileName || 'photo-' + Date.now() + '.jpg', size: x.fileSize || 0, type: x.mimeType || 'image/jpeg', file: (x as any).file }, 'avatar');
      await rpc('cc_set_my_avatar', { p_path: up.path });
      toast('Photo saved ✓', 'success');
    } catch (e) {
      toast((e as Error).message || 'Could not save the photo', 'urgent');
    }
  };
  const unlockCred = async () => {
    if (!(await confirm('Change a verified detail?', 'MC / USDOT / legal entity were verified against your official documents.\n\nChanging one sends your account back to PENDING and pauses booking until the Command Center re-verifies the new value.\n\nOnly change it if your real authority or entity actually changed.', 'Yes, unlock & change'))) return;
    setCredOpen(true);
    setBizMsg({ t: 'Editing verified details — saving will send your account for re-verification.', c: '#D97706' });
  };
  // Profile → Save changes: contact name and phone save straight away; the display name is the verified legal name,
  // so changing it goes through the same "Change a verified detail?" step and re-verification as the Business card.
  const saveProf = async () => {
    const nm = dname.trim();
    if (!nm) return toast('Display name cannot be empty', 'urgent');
    const renamed = nm !== name.trim();
    if (renamed && !(await confirm('Change a verified detail?', 'Your display name is your legal entity name, verified against your official documents.\n\nChanging it sends your account back to PENDING and pauses booking until the Command Center re-verifies the new name.\n\nOnly change it if your real entity name actually changed.', 'Yes, change & re-verify'))) return;
    setProfBusy(true);
    try {
      await saveProfileKeeping(prof, { company: renamed ? nm : prof.company, contact_name: cname.trim(), phone: phone.trim() });
      if (renamed) {
        await rpc('cc_carrier_request_reverify', { p_requirement: 'mc_authority', p_reason: 'Legal entity name changed (Account → Profile)' });
        setCred((c) => ({ ...c, entity: nm }));
        toast('Saved — sent to the Command Center for re-verification', 'success');
      } else toast('Profile saved ✓', 'success');
    } catch (e) {
      toast((e as Error).message || 'Could not save your profile', 'urgent');
    }
    setProfBusy(false);
  };
  // Business → Save: entity type + address always save (freely editable); a changed MC / USDOT / legal name is saved
  // and the account is sent for re-verification (the web only sent the request and dropped the new values).
  const saveBiz = async () => {
    const changed = cred.entity.trim() !== name.trim() || cred.mc.trim() !== mc || cred.dot.trim() !== dot;
    if (changed && !cred.entity.trim()) return setBizMsg({ t: 'Legal entity cannot be empty.', c: '#E0304A' });
    setBizBusy(true);
    try {
      if (changed) {
        await saveProfileKeeping(prof, { company: cred.entity.trim(), mc: cred.mc.trim(), dot: cred.dot.trim() });
        await rpc('cc_carrier_request_reverify', { p_requirement: 'mc_authority', p_reason: 'Business detail changed (MC/DOT/entity)' });
        await saveBusiness(etype, addr).catch(() => null);
        setBizMsg({ t: ['✉ Saved and sent to the Command Center for re-verification. Your account is now ', <Text key="b" style={{ fontFamily: w[800] }}>pending</Text>, ' and booking is paused until approved.'], c: '#B45309' });
        setCredOpen(false);
        setBizSent(true);
      } else {
        await saveBusiness(etype, addr);
        setBizMsg({ t: '✓ Saved — entity type and business address updated.', c: a.dark ? '#34D399' : '#12A150' });
      }
    } catch (e) {
      setBizMsg({ t: (e as Error).message || 'Could not save.', c: '#E0304A' });
    }
    setBizBusy(false);
  };
  const flipHazmat = async () => {
    if (form.hazmat) return setForm((f) => ({ ...f, hazmat: false }));
    let ready = false;
    let items: any[] = [];
    try {
      const r: any = await rpc('cc_my_hazmat_readiness');
      ready = !!(r && r.ready);
      items = (r && r.items) || [];
    } catch {}
    if (!ready) {
      const missing = items.filter((i) => String(i.status || '').toLowerCase() !== 'valid').map((i) => i.name + ' (' + String(i.status || 'missing').replace('_', ' ') + ')');
      return toast('Hazmat locked — 3 approved documents required first: ' + (missing.join(' · ') || 'PHMSA Registration · CDL-H Endorsement · Hazmat COI') + '. Upload them in the Documents tab.', 'warning');
    }
    setForm((f) => ({ ...f, hazmat: true }));
  };
  const saveDispatch = async () => {
    setDispBusy(true);
    try {
      const r = await saveDisp(form);
      markPrefsDirty();
      if (r.termsError) toast(r.termsError, 'urgent');
      setDispBusy(false);
      setDispSaved(true);
      toast('Dispatch preferences saved', 'success');
      setTimeout(() => setDispSaved(false), 1400);
    } catch (e) {
      setDispBusy(false);
      toast((e as Error).message || 'Could not save', 'urgent');
    }
  };
  const flipPref = async (k: string) => {
    const state = { ...prefs, [k]: !(k === 'sms' || k === 'unsubscribed_all' ? !!prefs[k] : prefs[k] !== false) };
    setPrefs(state);
    try {
      await rpc('cc_pocket_save_preferences', { p: state });
      toast('Preference saved', 'success');
    } catch (e) {
      toast((e as Error).message || 'Could not save', 'urgent');
    }
  };
  const turnOnPush = async () => {
    setPush('busy');
    try {
      await ensurePushChannel();
      const pm = await Notifications.requestPermissionsAsync();
      if (!pm.granted) throw new Error('Allow notifications for LoadBoot in your phone settings, then try again.');
      await registerPush();
      setPush('on');
      toast('Push notifications enabled', 'success');
    } catch (e) {
      setPush('off');
      toast((e as Error).message || 'Could not enable', 'urgent');
    }
  };
  const autopayTap = async () => {
    if (autopay && autopay.enabled) {
      if (!(await confirm('Turn auto-pay off?', 'Your dispatch-fee invoices will stop paying themselves. You will still get each invoice by email and can pay it by bank transfer or card.\n\nYour bank authorisation is withdrawn immediately.', 'Turn it off'))) return;
      setApBusy(true);
      try {
        await rpc('pay_autopay_disable');
        toast('Auto-pay is off — your bank authorisation was withdrawn', 'success');
        setTimeout(reload, 900);
      } catch (e) {
        setApBusy(false);
        toast((e as Error).message || 'Could not turn it off — please contact support', 'urgent');
      }
      return;
    }
    if (!(await confirm('Set up auto-pay?', 'You will authorise your bank on a secure Stripe page — LoadBoot never sees your account number.\n\nAfter that, each dispatch-fee invoice is charged on its due date (30 days after it is issued). You can cancel the authorisation here at any time.', 'Continue to Stripe'))) return;
    setApBusy(true);
    try {
      const url = await autopayStart();
      await WebBrowser.openBrowserAsync(url);
      setApBusy(false);
      reload();
    } catch (e) {
      setApBusy(false);
      toast((e as Error).message || 'Could not open the authorisation page', 'urgent');
    }
  };
  const w9Download = async () => {
    let w9: any = {};
    try {
      w9 = (await rpc('cc_carrier_w9', { p_org: null })) || {};
    } catch {}
    printExecutedW9(w9);
  };
  const agrDownload = async () => {
    let sig: any = {};
    try {
      sig = (await rpc('cc_carrier_agreement_signature', { p_org: null })) || {};
    } catch {}
    printExecutedAgreement({ carrier: name, mc, dot, signer: (sig && sig.signer_name) || contactName || name, date: (sig && sig.signed_date) || '', approved: agrStatus === 'valid' });
  };
  const request = async (action: 'pause' | 'close', question: string, ok: string) => {
    if (!(await confirmAsk(question))) return;
    setAsked((x) => ({ ...x, [action]: 'busy' }));
    try {
      const r: any = await rpc('cc_request_account_action', { p_action: action, p_reason: null });
      setDanger({ t: r && r.already_open ? 'You already have this request open — a person is on it. Nothing further needed.' : ok, ok: true });
      toast(ok, 'success');
      setAsked((x) => ({ ...x, [action]: 'done' }));
    } catch (e) {
      setAsked((x) => {
        const n = { ...x };
        delete n[action];
        return n;
      });
      setDanger({ t: (e as Error).message || 'Could not send that.', ok: false });
    }
  };
  const out = async (k: 'all' | 'foot') => {
    setOutBusy(k);
    await signOut(k === 'all' ? 'global' : 'local').catch(() => {});
  };

  // ---------------------------------------------------------------- the page
  const docRows = reqs.filter((r) => {
    const s = st(r);
    return s !== 'valid' && (r.mandatory || IN_REVIEW.includes(s));
  });
  const ringOff = total ? 100 - (okDocs / total) * 100 : 100;
  const rate = (v: string, l: string) => <Metric key={l} v={v} l={l} />;
  const notifRow = (k: string, title: string, sub: string, defOn: boolean, i: number) => {
    if (k === 'push')
      return (
        <ARow key={k} title="Push on this device" sub="Trips, payments & announcements" right={<ABtn kind="ghost" title={push === 'na' ? 'Not supported' : push === 'on' ? 'On ✓' : push === 'busy' ? 'Enabling…' : 'Turn on'} disabled={push !== 'off'} onPress={turnOnPush} style={push !== 'off' ? { opacity: 1 } : null} />} />
      );
    const on = defOn ? prefs[k] !== false : !!prefs[k];
    return <ARow key={k} first={i === 0} title={title} sub={sub} right={<Toggle label={title} on={on} onPress={() => flipPref(k)} />} />;
  };

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setViewH(e.nativeEvent.layout.height)}>
      <DeepScroll
        ref={scroll}
        stickyHeaderIndices={[1]}
        onScroll={onScroll}
        scrollEventThrottle={64}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), reload())} />}
        contentContainerStyle={{ paddingTop: 16, paddingBottom: 110 }}>
        {/* hero + metric strip */}
        <View style={{ paddingHorizontal: 14 }}>
          <View style={{ overflow: 'hidden', paddingTop: 6, paddingBottom: 62, paddingHorizontal: 20 }}>
            <Grad colors={dark ? ['#0C1730', '#10254D', '#0B2F5E'] : ['#0A1A33', '#0D2444', '#0E3B48']} stops={dark ? [0, 0.48, 1] : [0, 0.46, 1]} angle={160} />
            <Glow size={230} left={172} top={-90} color="#0883F7" alpha={dark ? 0.55 : 0.5} stop={0.62} />
            <Glow size={150} left={-50} top={147} color="#FC5305" alpha={dark ? 0.3 : 0.34} stop={0.6} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 20 }}>
              <Image source={require('@/assets/images/logo-full-dark.png')} style={{ height: 24, width: 110 }} resizeMode="contain" accessibilityLabel="LoadBoot" />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 99, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
                <Dot color="#34D399" ring="rgba(52,211,153,0.25)" />
                <Text style={{ fontFamily: w[700], fontSize: 11.52, color: '#FFFFFF' }}>Online</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={pickPhoto} style={{ width: 78, height: 78 }}>
                <View style={{ width: 78, height: 78, borderRadius: 26, borderWidth: 2, borderColor: dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.22)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                  <Grad colors={['#0883F7', dark ? '#123A5C' : '#0E3B48']} angle={135} />
                  {avatar ? <Image source={{ uri: avatar }} style={{ width: 78, height: 78 }} /> : <Text style={{ fontFamily: w[800], fontSize: 30.4, color: '#FFFFFF' }}>{initials}</Text>}
                </View>
                <View style={{ position: 'absolute', right: -4, bottom: -4, width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: '#0D2444', backgroundColor: '#FC5305', alignItems: 'center', justifyContent: 'center' }}>
                  <Glyph name="camera" size={14} color="#FFFFFF" accent="#FFFFFF" sw={2} fill={0.35} />
                </View>
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[800], fontSize: 21.12, lineHeight: 23.65, letterSpacing: -0.42, color: '#FFFFFF' }}>{name}</Text>
                <Text style={{ marginTop: 3, fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: '#B9C6DB' }}>{sub || 'Carrier'}</Text>
                <VPill tone={vp.tone} text={vp.text} />
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 9, marginTop: -42, marginHorizontal: 16 }}>
            {rate(health && health.score != null ? String(health.score) : '—', 'Health')}
            {rate(rated ? Number(trust.rating).toFixed(1) + '★' : 'New', 'Rating')}
            {rate(okDocs + '/' + total, 'Docs')}
            {rate(ov.week_net != null ? compactMoney(Number(ov.week_net)) : '—', 'Week net')}
          </View>
        </View>

        {/* sticky section chips */}
        <View onLayout={(e) => setNavH(e.nativeEvent.layout.height)} style={{ marginHorizontal: 14, backgroundColor: dark ? 'rgba(7,11,20,0.94)' : 'rgba(238,243,249,0.96)', borderBottomWidth: 1, borderBottomColor: a.line }}>
          <ScrollView
            ref={chipRow}
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(e) => setCx(e.nativeEvent.contentOffset.x)}
            onScrollBeginDrag={() => setHint(false)}
            onTouchStart={() => setHint(false)}
            onContentSizeChange={(wd) => setCw(wd)}
            onLayout={(e) => setVw(e.nativeEvent.layout.width)}
            contentContainerStyle={{ gap: 7, paddingVertical: 12, paddingLeft: 14, paddingRight: 48 }}>
            {CHIPS.map(([l, id]) => {
              const on = onChip === id;
              return (
                <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} onLayout={(e) => (chipX.current[id] = e.nativeEvent.layout.x)} onPress={() => (setHint(false), jump(id))} style={{ borderRadius: 99, paddingVertical: 8, paddingHorizontal: 13, borderWidth: 1, overflow: 'hidden', borderColor: on ? 'transparent' : dark ? 'rgba(255,255,255,0.09)' : '#EAF0F7', backgroundColor: on ? undefined : dark ? '#111C31' : '#FFFFFF', boxShadow: on && dark ? '0px 8px 20px -8px rgba(8,131,247,0.65)' : undefined }}>
                  {on ? <Grad colors={dark ? ['#0883F7', '#0A6FD6'] : ['#0B1B33', '#123A5C']} angle={135} /> : null}
                  <Text style={{ fontFamily: w[700], fontSize: 12, lineHeight: 18.6, color: on ? '#FFFFFF' : dark ? '#B9C6DB' : '#51617A' }}>{l}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {moreR ? <ChipEdge dark={dark} arrow={hint} onPress={slideOn} /> : null}
        </View>

        {/* the section cards */}
        <View onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)} style={{ paddingTop: 6, paddingHorizontal: 28 }}>
          <ACard lit={lit === 's-profile'} onLayout={(y) => setY('s-profile', y)} icon="user" title="Profile" sub="Auto-filled from your sign-up — change anytime." badge={contactName ? <AutoPill icon="check" label="from sign-up" /> : null}>
            <AField label="Display name" value={dname} onChangeText={setDname} />
            <Grid2>
              <AField style={{ flex: 1 }} label="Contact name" value={cname} onChangeText={setCname} />
              <AField style={{ flex: 1 }} label="Phone" extra={phoneVal ? null : <Text style={{ color: '#D97706', fontSize: 10.56, fontFamily: w[800] }}> · recommended</Text>} value={phone} onChangeText={setPhone} placeholder="(555) 000-0000" keyboardType="phone-pad" />
            </Grid2>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 13 }}>
              <ABtn title={profBusy ? 'Saving…' : 'Save changes'} busy={profBusy} onPress={saveProf} />
              <ABtn kind="sec" title="Change photo" onPress={pickPhoto} />
            </View>
          </ACard>

          <ACard lit={lit === 's-verify'} onLayout={(y) => setY('s-verify', y)} icon="shield" title="Verification & documents" sub="Same live status as the Documents tab — one source of truth.">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15, marginBottom: 6, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: dark ? 'rgba(8,131,247,0.2)' : '#E9F3FF', overflow: 'hidden', backgroundColor: dark ? 'rgba(8,131,247,0.08)' : undefined }}>
              {dark ? null : <Grad colors={['#F7FBFF', '#EEF5FF']} angle={135} />}
              <Ring off={ringOff} label={okDocs + '/' + total} dark={dark} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[800], fontSize: 15.68, color: a.ink }}>Compliance packet</Text>
                <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 17.86, color: a.rs }}>{[needDocs ? needDocs + ' still needed' : '', revDocs ? revDocs + ' in review' : ''].filter(Boolean).join(' · ') || 'All required documents verified ✓'}</Text>
              </View>
            </View>
            {docRows.length ? (
              docRows.map((r, i) => <DocRow key={i} r={r} />)
            ) : (
              <Text style={{ marginVertical: 6, fontFamily: w[400], fontSize: 11.52, color: a.rs }}>✓ Everything on file is verified.</Text>
            )}
            <View style={{ marginTop: 12, gap: 8 }}>
              {compliant ? (
                <ABtn big block icon="folder" title="Open documents" onPress={() => go('documents')} style={{ minHeight: 48 }} />
              ) : (
                <>
                  <ABtn big block icon="clipboard" title="Finish onboarding" onPress={() => go('onboarding')} style={{ minHeight: 48 }} />
                  <ABtn big block kind="ghost" icon="folder" title="Open documents" onPress={() => go('documents')} style={{ minHeight: 48 }} />
                </>
              )}
            </View>
            <Hint>
              {'Uploading moves an item to '}
              <Text style={{ fontFamily: w[700] }}>In review</Text>
              {'; the Command Center approves it and every screen updates together.'}
            </Hint>
          </ACard>

          <ACard lit={lit === 's-biz'} onLayout={(y) => setY('s-biz', y)} icon="building" title="Business profile" sub="Legal identity from your approved authority & W-9. Changing a verified detail re-opens review." badge={compliant ? <AutoPill icon="check" label="verified" /> : inRev ? <AutoPill blue icon="clock" label="In review" /> : null}>
            <Grid2>
              <AField style={{ flex: 1 }} label="Legal entity" cred={!credOpen} editable={credOpen} value={cred.entity} onChangeText={(v) => setCred((c) => ({ ...c, entity: v }))} />
              <View style={{ flex: 1 }}>
                <ALabel>Entity type</ALabel>
                <Select title="Entity type" value={etype} options={ENTITY_TYPES} onChange={setEtype} style={{ height: 40, borderColor: a.inLine, backgroundColor: a.inBg }} />
              </View>
            </Grid2>
            <Grid2>
              <AField style={{ flex: 1 }} label="MC number" placeholder="MC-000000" cred={!credOpen} editable={credOpen} value={cred.mc} onChangeText={(v) => setCred((c) => ({ ...c, mc: v }))} />
              <AField style={{ flex: 1 }} label="USDOT" placeholder="0000000" cred={!credOpen} editable={credOpen} value={cred.dot} onChangeText={(v) => setCred((c) => ({ ...c, dot: v }))} keyboardType="number-pad" />
            </Grid2>
            <AField label="Business address" extra={<Text style={{ color: '#94A3B8', fontSize: 10.56 }}> · freely editable</Text>}>
              <AInput
                value={addr}
                placeholder="Street, City, ST ZIP"
                onChangeText={(v) => {
                  setAddr(v);
                  const n = ++q.current;
                  setTimeout(async () => {
                    if (n !== q.current) return;
                    const r = await addressSuggest(v).catch(() => []);
                    if (n === q.current) setHits(r);
                  }, 300);
                }}
                onBlur={() => setTimeout(() => setHits([]), 150)}
              />
              {hits.length ? (
                <View style={{ marginTop: 4, borderWidth: 1, borderColor: a.inLine, borderRadius: 11, overflow: 'hidden', backgroundColor: a.inBg }}>
                  {hits.map((h, i) => (
                    <Pressable key={h.full} accessibilityRole="button" onPress={() => (q.current++, setAddr(h.full), setHits([]))} style={{ paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: a.inLine }}>
                      <Text style={{ fontFamily: w[700], fontSize: 13.6, color: a.inInk }}>
                        {h.street}
                        {h.tail ? <Text style={{ fontFamily: w[400], color: a.rs }}>{' — ' + h.tail}</Text> : null}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </AField>
            {bizMsg ? <Text style={{ marginTop: 8, fontFamily: w[400], fontSize: 12.48, lineHeight: 19.3, color: bizMsg.c }}>{bizMsg.t}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {!compliant && inRev ? (
                <ABtn kind="ghost" icon="clock" title="In review — editing locked" disabled style={{ flex: 1 }} />
              ) : credOpen || bizSent ? null : (
                <ABtn kind="ghost" title="Change verified details" onPress={unlockCred} />
              )}
              <ABtn title={bizSent ? 'Sent for review' : bizBusy ? 'Saving…' : 'Save'} busy={bizBusy} disabled={bizSent} onPress={saveBiz} />
            </View>
          </ACard>

          <ACard lit={lit === 's-disp'} onLayout={(y) => setY('s-disp', y)} icon="truck" title="Dispatch preferences" sub="Drives the load-matching engine — better in, better loads.">
            <MatchProfile
              dp={dp}
              pending={d.sugs.filter((x) => x && x.status === 'pending' && (x.tbl === 'prefs' || !x.tbl)).length}
              onSaved={() => {
                markPrefsDirty();
                rpc<Record<string, any>>('cc_get_dispatch_prefs').then(
                  (v) => v && (setDpNew(v), setForm(dispOf(v))),
                  () => {},
                );
              }}
              onReview={() => {
                const y = ys.current['s-disp'];
                if (y != null) scroll.current?.scrollTo({ y: Math.max(0, bodyY.current + y + answersY.current - navH - 8), animated: true });
              }}
            />
            <View onLayout={(e) => (answersY.current = e.nativeEvent.layout.y)} />
            <PrefsCard title="All answers" dp={dp} sources={d.sources} sugs={d.sugs} sub={(dp.updated_at ? 'Last saved ' + shortDay(dp.updated_at) + ' · ' : '') + 'what dispatch and brokers match on'} onEdit={editPrefs} onDecided={(ok) => ok && setTimeout(reload, 900)} />
            <View onLayout={(e) => (formY.current = e.nativeEvent.layout.y)}>{formOpen ? <DispatchForm f={form} set={(x) => setForm((f) => ({ ...f, ...x }))} hazWarn={hazWarn && form.hazmat} onHazmat={flipHazmat} busy={dispBusy} saved={dispSaved} onSave={saveDispatch} /> : null}</View>
          </ACard>

          <ACard lit={lit === 's-sec'} onLayout={(y) => setY('s-sec', y)} icon="lock" title="Security & sign-in" sub="Protect your account and your money.">
            <ARow first title="Email address" sub={email} right={<ABtn kind="ghost" title="Change" onPress={() => toast('To change your sign-in email, contact support — it protects your payouts', 'info')} />} />
            <ARow title="Password" sub="Keep it strong and private" right={<ABtn kind="ghost" title="Reset" onPress={() => toast('Use “Forgot password” on the sign-in screen to reset securely', 'info')} />} />
            <ARow title="Active sessions" sub="Sign out everywhere" right={<ABtn kind="ghost" title={outBusy === 'all' ? 'Signing out…' : 'Sign out'} disabled={!!outBusy} onPress={() => out('all')} />} />
          </ACard>

          <ACard lit={lit === 's-notif'} onLayout={(y) => setY('s-notif', y)} icon="bell" title="Notifications" sub="Operational alerts always reach you; the rest are optional.">
            {NOTIF.map(([k, t, s, def], i) => notifRow(k, t, s, def, i))}
          </ACard>

          <ACard lit={lit === 's-pay'} onLayout={(y) => setY('s-pay', y)} icon="card" title="Payments & payouts" sub="How settlements reach you. A person verifies bank details before payout.">
            {pay && pay.exists ? (
              <ARow first title="Payout method" sub={[pay.bank_name, (pay.account_type || '') + ' ···' + (pay.account_last4 || '')].filter(Boolean).join(' · ')} right={<APill tone={pay.verified ? 'green' : 'blue'} label={pay.verified ? 'Verified' : 'Pending'} />} />
            ) : (
              <ARow first title="Payout method" sub="Not set — add your bank so settlements reach you" right={<APill tone="red" label="Add" />} />
            )}
            {autopay && autopay.enabled ? (
              <ARow title="Auto-pay dispatch fees" sub={'On — ' + [autopay.bank_name, autopay.bank_last4 ? '···' + autopay.bank_last4 : ''].filter(Boolean).join(' ') + ' is charged on each invoice due date'} right={<APill tone="green" label="On" />} />
            ) : (
              <ARow title="Auto-pay dispatch fees" sub="Off — authorise your bank once and each invoice settles itself on its due date" right={<APill tone="blue" label="Off" />} />
            )}
            <View style={{ marginTop: 9 }}>
              <ABtn kind="sec" block busy={apBusy} title={autopay && autopay.enabled ? (apBusy ? 'Turning off…' : 'Turn auto-pay off') : apBusy ? 'Opening Stripe…' : 'Set up auto-pay'} onPress={autopayTap} />
            </View>
            <View style={{ marginTop: 11, gap: 8 }}>
              <ABtn block title={pay && pay.exists ? 'Update payout details' : 'Add payout details'} onPress={() => setPayOpen(true)} />
              <ABtn kind="sec" block title="Open finance & statements" onPress={() => go('finance')} />
            </View>
          </ACard>

          <ACard lit={lit === 's-support'} onLayout={(y) => setY('s-support', y)} icon="support" title="Support" sub="Real people, fast replies.">
            <ABtn big block icon="chat" title="WhatsApp us" onPress={() => Linking.openURL('https://wa.me/18153651168').catch(() => {})} style={{ marginBottom: 9 }} />
            <View style={{ flexDirection: 'row', gap: 9 }}>
              {([['Email support', 'hello@loadboot.com'], ['Dispatch desk', 'dispatch@loadboot.com']] as [string, string][]).map(([t, mail]) => (
                <Pressable key={mail} accessibilityRole="button" accessibilityLabel={t + ', ' + mail} onPress={() => Linking.openURL('mailto:' + mail).catch(() => {})}
                  style={({ pressed }) => ({ flex: 1, minHeight: 54, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 6, backgroundColor: a.sec, borderWidth: 1, borderColor: a.ghostLine, opacity: pressed ? 0.85 : 1 })}>
                  <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 19, color: a.secInk }}>{t}</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: w[400], fontSize: 10, lineHeight: 15, letterSpacing: -0.2, color: a.rs }}>{mail}</Text>
                </Pressable>
              ))}
            </View>
          </ACard>

          <ACard icon="scale" title="Legal & policies">
            <Pol first title="Privacy Policy" onPress={() => Linking.openURL('https://loadboot.com/privacy.html').catch(() => {})} />
            <Pol title="Terms of Service" onPress={() => Linking.openURL('https://loadboot.com/terms.html').catch(() => {})} />
            <Pol title="W-9 Tax Form">
              {w9Status === 'valid' ? (
                <PillDl tone="green" label="Approved" onDl={w9Download} />
              ) : IN_REVIEW.includes(w9Status) ? (
                <PillDl tone="blue" label="In review" onDl={w9Download} />
              ) : (
                <APill tone="gray" label="Not on file" />
              )}
            </Pol>
            <Pol title="Dispatch Service Agreement">
              {agrStatus === 'valid' ? (
                <PillDl tone="green" label="Approved" onDl={agrDownload} />
              ) : agrSent ? (
                <APill tone="blue" label="In review" />
              ) : ['pending', 'in_review', 'review'].includes(agrStatus) ? (
                <PillDl tone="blue" label="In review" onDl={agrDownload} />
              ) : (
                <ABtn big title="Sign agreement" onPress={() => setAgrOpen(true)} />
              )}
            </Pol>
          </ACard>

          <ACard danger icon="alert" title="Danger zone" sub="Pause new load offers or close your account. A person handles every request — nothing happens automatically.">
            <ARow
              first
              title="Pause activation"
              sub="Stop new offers temporarily — your data stays safe"
              right={<ABtn kind="danger" title={asked.pause === 'done' ? 'Requested ✓' : asked.pause === 'busy' ? 'Sending…' : 'Request pause'} disabled={!!asked.pause} onPress={() => request('pause', 'Pause new load offers?\n\nYou keep your account, documents and history — we simply stop sending you new offers until you tell us to start again. A person handles this; nothing changes automatically.', 'Pause requested — a person will confirm with you shortly.')} />}
            />
            <ARow
              title="Close account"
              sub="Permanently deactivate — we confirm with you first"
              right={<ABtn kind="danger" title={asked.close === 'done' ? 'Requested ✓' : asked.close === 'busy' ? 'Sending…' : 'Request closure'} disabled={!!asked.close} onPress={() => request('close', 'Request to close your account?\n\nBefore anything is closed we check two things with you: that any load in progress is finished or handed over, and that you have been paid everything you are owed. Nothing is deactivated until you confirm.', 'Closure requested — we will confirm with you before anything is deactivated.')} />}
            />
            {danger ? <ARs style={{ marginTop: 10, color: danger.ok ? '#12A150' : '#E0304A' }}>{danger.t}</ARs> : null}
          </ACard>

          {/* footer: a quiet Sign out + the build */}
          <View style={{ marginTop: 34, marginBottom: 10, alignItems: 'center' }}>
            <Pressable accessibilityRole="button" disabled={!!outBusy} onPress={() => out('foot')} style={{ paddingVertical: 12, paddingHorizontal: 26, borderRadius: 12 }}>
              <Text style={{ fontFamily: w[700], fontSize: 14.72, color: dark ? '#8EA2C3' : '#5F6B7A' }}>{outBusy === 'foot' ? 'Signing out…' : 'Sign out'}</Text>
            </Pressable>
            <Text style={{ marginTop: 6, fontFamily: w[600], fontSize: 11.52, color: '#5A6E8F', textAlign: 'center' }}>{'LoadBoot · The Operating System for Trucking' + (nativeApplicationVersion ? ' · ' + nativeApplicationVersion : '')}</Text>
          </View>
        </View>
      </DeepScroll>

      {ask ? <Confirm title={ask.title} body={ask.body} ok={ask.ok} onAnswer={answer} /> : null}
      {payOpen ? (
        <PayoutSheet
          pay={pay}
          company={name}
          onClose={() => setPayOpen(false)}
          onSaved={() => {
            setPayOpen(false);
            toast('Payout details saved — pending verification', 'success');
            reload();
          }}
        />
      ) : null}
      {agrOpen ? <AgreementSheet onClose={() => setAgrOpen(false)} onSigned={() => (setAgrOpen(false), setAgrSent(true))} /> : null}
    </View>
  );
}

/** the chip row's right edge: a soft fade while more chips sit off screen, and — on first look only — a round arrow
 * that fades away once the row is touched */
function ChipEdge({ dark, arrow, onPress }: { dark: boolean; arrow: boolean; onPress: () => void }) {
  const bg = dark ? '7,11,20' : '238,243,249';
  const [op] = useState(() => new Animated.Value(arrow ? 1 : 0));
  useEffect(() => {
    Animated.timing(op, { toValue: arrow ? 1 : 0, duration: 260, useNativeDriver: true }).start();
  }, [arrow, op]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: 70, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 8 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
        <Grad colors={[`rgba(${bg},0)`, `rgba(${bg},0.97)`]} stops={[0, 0.55]} angle={90} />
      </View>
      <Animated.View pointerEvents={arrow ? 'auto' : 'none'} style={{ opacity: op, transform: [{ translateX: op.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More sections"
          onPress={onPress}
          hitSlop={8}
          style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.14)' : '#DCE5F0', backgroundColor: dark ? '#16243F' : '#FFFFFF', boxShadow: dark ? '0px 6px 14px -6px rgba(0,0,0,0.7)' : '0px 6px 14px -6px rgba(2,12,30,0.3)', opacity: pressed ? 0.8 : 1 })}>
          <Glyph name="chevron" size={15} color={dark ? '#EAF1FB' : '#0B1B33'} sw={2.4} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** .mstrip .m */
function Metric({ v, l }: { v: string; l: string }) {
  const { dark } = useCp();
  // four equal tiles: same width, same height, one-line value and one-line label (a long value shrinks, never wraps)
  return (
    <View style={{ flex: 1, flexBasis: 0, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.12)' : '#EAF0F7', backgroundColor: dark ? undefined : '#FFFFFF', overflow: 'hidden', boxShadow: '0px 12px 26px -16px rgba(2,12,30,0.4)' }}>
      {dark ? <Grad colors={['rgba(23,35,62,0.92)', 'rgba(16,26,46,0.92)']} /> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ alignSelf: 'stretch', textAlign: 'center', fontFamily: w[800], fontSize: 17.6, lineHeight: 26, letterSpacing: -0.5, color: dark ? '#EAF1FB' : '#0B1B33' }}>
        {v}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ alignSelf: 'stretch', textAlign: 'center', marginTop: 3, fontFamily: w[700], fontSize: 9.6, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase', color: dark ? '#8EA2C3' : '#5F6B7A' }}>
        {l}
      </Text>
    </View>
  );
}
/** $4,380 · $12.4k · $1.2M — short enough for a quarter-width tile */
function compactMoney(n: number) {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (a >= 1e4) return sign + '$' + (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
  return sign + '$' + Math.round(a).toLocaleString('en-US');
}

function Dot({ color, ring }: { color: string; ring: string }) {
  return (
    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: ring, alignItems: 'center', justifyContent: 'center', margin: -4 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

const VP: Record<string, { bg: [string, string]; line: string; fg: string; dot: string; ring: string }> = {
  green: { bg: ['rgba(18,161,80,0.28)', 'rgba(18,161,80,0.12)'], line: 'rgba(52,211,153,0.4)', fg: '#8EF0B4', dot: '#34D399', ring: 'rgba(52,211,153,0.25)' },
  gold: { bg: ['rgba(217,119,6,0.28)', 'rgba(217,119,6,0.12)'], line: 'rgba(217,119,6,0.4)', fg: '#FCD34D', dot: '#FBBF24', ring: 'rgba(251,191,36,0.25)' },
  red: { bg: ['rgba(239,68,68,0.3)', 'rgba(239,68,68,0.12)'], line: 'rgba(239,68,68,0.45)', fg: '#FCA5A5', dot: '#EF4444', ring: 'rgba(239,68,68,0.25)' },
  blue: { bg: ['rgba(8,131,247,0.28)', 'rgba(8,131,247,0.12)'], line: 'rgba(8,131,247,0.4)', fg: '#9CC5F4', dot: '#0883F7', ring: 'rgba(8,131,247,0.25)' },
  gray: { bg: ['rgba(148,163,184,0.22)', 'rgba(148,163,184,0.08)'], line: 'rgba(148,163,184,0.35)', fg: '#CBD5E1', dot: '#94A3B8', ring: 'rgba(148,163,184,0.2)' },
};
/** .vpill — the verification state under the company name */
function VPill({ tone, text }: { tone: string; text: string }) {
  const c = VP[tone];
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: c.line, overflow: 'hidden', maxWidth: '100%' }}>
      <Grad colors={c.bg} angle={90} />
      <Dot color={c.dot} ring={c.ring} />
      <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 11.2, lineHeight: 17.36, letterSpacing: 0.45, color: c.fg }}>{text}</Text>
    </View>
  );
}

/** the hero's two soft lights (radial-gradient circles) */
function Glow({ size, left, top, color, alpha, stop }: { size: number; left: number; top: number; color: string; alpha: number; stop: number }) {
  const id = 'g' + color.slice(1);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left, top, width: size, height: size, zIndex: -1 }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset={0} stopColor={color} stopOpacity={alpha} />
            <Stop offset={stop} stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** the compliance ring (svg.ring: 36-unit circle, green arc = verified share) */
function Ring({ off, label, dark }: { off: number; label: string; dark: boolean }) {
  return (
    <Svg width={74} height={74} viewBox="0 0 36 36">
      <Circle cx={18} cy={18} r={15.9} fill="none" stroke={dark ? 'rgba(255,255,255,0.1)' : '#E3ECF6'} strokeWidth={3.6} />
      <Circle cx={18} cy={18} r={15.9} fill="none" stroke="#12A150" strokeWidth={3.6} strokeLinecap="round" strokeDasharray="100 100" strokeDashoffset={off * (100 / 99.9)} transform="rotate(-90 18 18)" />
      <SvgText x={18} y={17} textAnchor="middle" fontSize={8} fontWeight="800" fill={dark ? '#EAF1FB' : '#0B1B33'}>
        {label}
      </SvgText>
      <SvgText x={18} y={24} textAnchor="middle" fontSize={3.4} fill="#9AA7BD">
        verified
      </SvgText>
    </Svg>
  );
}

/** .doc — one document still open: tile, name + state line, pill */
function DocRow({ r }: { r: any }) {
  const a = useAx();
  const s = st(r);
  let tile: [string, string, string, string];
  let pill: ['green' | 'blue' | 'gray' | 'red', string];
  let line: string;
  if (IN_REVIEW.includes(s)) {
    tile = [a.dark ? 'rgba(8,131,247,0.16)' : '#E9F3FF', a.dark ? '#3B9DFF' : '#0883F7', 'clock', ''];
    pill = ['blue', 'In review'];
    line = 'Submitted · Command Center reviewing';
  } else if (!r.mandatory) {
    tile = [a.dark ? 'rgba(255,255,255,0.06)' : '#F1F5FB', a.dark ? '#9FB0CA' : '#64748B', 'doc', ''];
    pill = ['gray', 'Optional'];
    line = 'Recommended';
  } else {
    tile = [a.dark ? 'rgba(224,48,74,0.15)' : '#FDEEF0', a.dark ? '#F87171' : '#E0304A', 'alert-circle', ''];
    pill = ['red', 'Action'];
    line = s === 'expired' ? 'Expired — please re-upload' : 'Required — not on file';
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: a.rule }}>
      <View style={{ width: 34, height: 34, borderRadius: 11, borderWidth: 1, borderColor: tile[1] + '33', backgroundColor: tile[0], alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name={tile[2]} size={18} color={tile[1]} sw={1.8} fill={0.22} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[600], fontSize: 14.72, lineHeight: 22.8, color: a.rt }}>{r.name}</Text>
        <ARs>{line}</ARs>
      </View>
      <APill tone={pill[0]} label={pill[1]} />
    </View>
  );
}

/** .pol — a Legal row: a link with ›, or a name with its state on the right */
function Pol({ title, onPress, first, children }: { title: string; onPress?: () => void; first?: boolean; children?: ReactNode }) {
  const a = useAx();
  const inner = (
    <>
      <Text style={{ flex: 1, fontFamily: w[600], fontSize: 14.72, lineHeight: 22.8, color: a.rt }}>{title}</Text>
      {onPress ? <Glyph name="chevron" size={16} color={a.rs} sw={2.2} /> : children}
    </>
  );
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 10, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: a.rule };
  return onPress ? (
    <Pressable accessibilityRole="link" onPress={onPress} style={style}>
      {inner}
    </Pressable>
  ) : (
    <View style={style}>{inner}</View>
  );
}
function PillDl({ tone, label, onDl }: { tone: 'green' | 'blue'; label: string; onDl: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <APill tone={tone} label={label} />
      <ABtn kind="ghost" title="Download" icon="download" onPress={onDl} />
    </View>
  );
}
