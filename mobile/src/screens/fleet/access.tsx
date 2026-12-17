// Driver Access, owner side — a native copy of app/carrier/driver-access.js (bl_drv_0344): the four
// counters, one card per driver (invited · joined · online · paused), "Invite & set permissions",
// "Manage access", the driver's own documents (approve / reject), resend / copy / WhatsApp / revoke,
// "Invite all … by email". ("Require the app on Android" was taken off this page at the owner's ask, 7 Dec 2026; the setting itself is untouched on the server.) Same words, same server calls; the server
// enforces everything (driver_gate) — this file only shapes the choices.
// Not copied: the #fleet/driver/<id> deep links (the native app has no Fleet deep links yet).
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, Linking, Platform, Pressable, Share, Text, View } from 'react-native';

import { CpBtn, Grad, Icon, RowS, RowT } from '@/components/cp';
import { Empty } from '@/screens/fleet/empty';
import { Field, Sheet } from '@/components/cpx';
import { toast } from '@/components/toast';
import { useAuth } from '@/lib/auth';
import { rpc } from '@/lib/carrier';
import { onFleetSaved, openDriverForm } from '@/lib/fleet-forms';
import { supabase } from '@/lib/supabase';
import { useCp, w } from '@/theme/cp';

type Row = Record<string, any>;
type Cat = { catalog: Row[]; presets: Row[] };

/** the web's confirm(): a yes / no question before something that cannot be taken back */
export function ask(msg: string, yes: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    // browser preview only
    if ((globalThis as any).confirm?.(msg)) onYes();
    return;
  }
  Alert.alert('', msg, [{ text: 'Cancel', style: 'cancel' }, { text: yes, onPress: onYes }]);
}

const errOf = (e: unknown, fb: string) => String((e && (e as Error).message) || fb);

let _cat: Cat | null = null; // static, cached while the app runs
async function catalog(): Promise<Cat> {
  if (!_cat) _cat = await rpc<Cat>('cc_driver_permission_catalog');
  return _cat;
}

const STATUS: Record<string, { label: string; cls: PillTone }> = {
  not_invited: { label: 'Not invited', cls: 'bad' },
  invited: { label: 'Invited · pending', cls: 'warn' },
  expired: { label: 'Invite expired', cls: 'dim' },
  revoked: { label: 'Invite revoked', cls: 'dim' },
  joined: { label: 'Joined', cls: 'ok' },
  suspended: { label: 'Paused', cls: 'bad' },
};
const PRESET_NAME: Record<string, string> = { driver: 'Driver only', book: 'Driver + book loads', lead: 'Lead driver', full: 'Full trust' };

export const ago = (iso?: string | null) => {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const hr = Math.round(m / 60);
  if (hr < 24) return hr + ' h ago';
  return Math.round(hr / 24) + ' d ago';
};
const daysLeft = (iso?: string | null) => Math.max(0, Math.ceil((new Date(iso || 0).getTime() - Date.now()) / 864e5));
const initials = (n?: string) => String(n || '?').trim().split(/\s+/).map((x) => x.charAt(0)).join('').slice(0, 2).toUpperCase();
const waLink = (phone: string, text: string) => 'https://wa.me/' + String(phone || '').replace(/[^0-9]/g, '') + '?text=' + encodeURIComponent(text);
const inviteText = (carrier: string, link: string) => 'Hi — ' + carrier + ' added you as a driver on LoadBoot. Open this on your phone to set your password and join: ' + link + ' (you only see your own loads; link valid 14 days)';
const copy = async (text: string) => {
  try {
    await Clipboard.setStringAsync(text);
    toast('Invite link copied.', 'success', 'Copied');
  } catch {}
};

// What the driver will actually see for a given permission set — mirrors driverNav() in driver-mode.js.
function whatTheySee(perms: Set<string>): [string, boolean][] {
  const has = (k: string) => perms.has(k);
  return [
    ['My loads · GPS check-in · POD · issues · SOS', true],
    ['Load board', has('loads.view_board')],
    ['Load rates & pay', has('loads.see_rates')],
    ['Book / request loads', has('loads.request_book')],
    ['Post truck available · go online', has('avail.post_truck') || has('avail.toggle_online')],
    ['Fleet & maintenance', has('fleet.view') || has('fleet.maintenance')],
    ['Carrier document status', has('docs.view_status')],
    ['Upload own CDL / medical', has('docs.upload_own')],
    ['Earnings · expenses · settlements', has('finance.view_earnings') || has('finance.add_expenses') || has('finance.view_settlements')],
    ['Other drivers', has('team.view_drivers')],
    ['Payments, agreements, team settings — never', false],
  ];
}

// ---------------------------------------------------------------- small pieces

type PillTone = 'ok' | 'warn' | 'bad' | 'blue' | 'dim';
/** .da-pill */
export function DaPill({ tone, dot, children }: { tone: PillTone; dot?: boolean; children: ReactNode }) {
  const { x } = useCp();
  const t: Record<PillTone, [string, string]> = {
    ok: ['rgba(34,197,94,0.14)', x('ok', '#86efac')],
    warn: ['rgba(245,158,11,0.14)', x('gold', '#fcd34d')],
    bad: ['rgba(239,68,68,0.14)', x('danger', '#fca5a5')],
    blue: ['rgba(8,131,247,0.15)', x('link', '#7cc0ff')],
    dim: ['rgba(148,163,184,0.14)', x('ink3', '#93a4bd')],
  };
  const [bg, fg] = t[tone];
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999, backgroundColor: bg }}>
      {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fg }} /> : null}
      <Text style={{ fontFamily: w[800], fontSize: 11.2, lineHeight: 17.4, letterSpacing: 0.22, color: fg }}>{children}</Text>
    </View>
  );
}

/** .cp-btn.cp-btn-sm.da-danger */
function Danger({ title, onPress }: { title: string; onPress: () => void }) {
  const { x } = useCp();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 13, backgroundColor: 'rgba(239,68,68,0.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)', opacity: pressed ? 0.9 : 1 })}>
      <Text style={{ fontFamily: w[700], fontSize: 13.44, color: x('danger', '#fca5a5') }}>{title}</Text>
    </Pressable>
  );
}
const ORANGE = ['#FC5305'];
type ActSpec = { key: string; icon: string; title: string; kind: 'primary' | 'ghost' | 'danger' | 'wa' | 'orange'; badge?: number };
/** one button of a driver card's action bar — every kind is the same height and shares the row equally */
function Act({ a, onPress }: { a: ActSpec; onPress: () => void }) {
  const { p, x } = useCp();
  const solid = a.kind === 'primary' || a.kind === 'wa' || a.kind === 'orange';
  const fill = a.kind === 'wa' ? ['#16A34A', '#22C55E'] : a.kind === 'orange' ? ['#FC5305', '#FF7A33'] : ['#0883F7', '#0A6FD6'];
  const ink = solid ? '#FFFFFF' : a.kind === 'danger' ? x('danger', '#f87171') : p.ghostInk;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={(a.title === 'Access' ? 'Manage access' : a.title === 'Docs' ? 'Documents' : a.title) + (a.badge ? ', ' + a.badge + ' to review' : '')} onPress={onPress}
      style={({ pressed }) => [
        { flex: 1, minHeight: 46, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 8, overflow: 'hidden', opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        solid ? null : a.kind === 'danger' ? { backgroundColor: 'rgba(239,68,68,0.09)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)' } : { backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine },
      ]}>
      {solid ? <Grad colors={fill} angle={135} /> : null}
      <Icon name={a.icon} size={15} color={ink} sw={2.1} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ flexShrink: 1, fontFamily: w[700], fontSize: 13.5, color: ink }}>{a.title}</Text>
      {a.badge ? (
        <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F59E0B' }}>
          <Text style={{ fontFamily: w[800], fontSize: 11, color: '#1F1300' }}>{String(a.badge)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
const Ghost = ({ title, onPress }: { title: string; onPress: () => void }) => <CpBtn size="sm" ghost title={title} onPress={onPress} />;
const ErrLine = ({ children }: { children: string }) => {
  const { x } = useCp();
  return <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19.34, minHeight: 19.34, color: x('danger', '#f87171') }}>{children}</Text>;
};

/** .da-sw — the permission switch (blue + locked for the always-on ones) */
function Switch({ on, lock, off, onPress, label }: { on: boolean; lock?: boolean; off?: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on, disabled: !!(lock || off) }} disabled={lock || off} onPress={onPress} hitSlop={10}
      style={{ width: 42, height: 24, borderRadius: 999, backgroundColor: lock ? '#0883F7' : on ? '#22c55e' : '#334155', opacity: off ? 0.35 : lock ? 0.9 : 1 }}>
      <View style={{ position: 'absolute', top: 3, left: on || lock ? 21 : 3, width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF' }} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- permission editor (invite + manage)

function PermEditor({ cat, state, preset, onChange }: { cat: Cat; state: Set<string>; preset: string | null; onChange: (s: Set<string>, preset: string | null) => void }) {
  const { p, x } = useCp();
  const groups = useMemo(() => {
    const g: { grp: string; label: string; why?: string; items: Row[] }[] = [];
    cat.catalog.forEach((c) => {
      let it = g.find((q) => q.grp === c.grp);
      if (!it) {
        it = { grp: c.grp, label: c.grp_label, why: c.grp_why, items: [] };
        g.push(it);
      }
      it.items.push(c);
      if (c.grp_why && !it.why) it.why = c.grp_why;
    });
    return g;
  }, [cat]);
  const optional = cat.catalog.filter((c) => c.kind === 'optional' && c.available);
  const core = cat.catalog.filter((c) => c.kind === 'core');
  const line = 'rgba(148,163,184,0.18)';
  const ink3 = x('ink3', '#93a4bd');
  const eyebrow = (t: string) => <Text style={{ fontFamily: w[800], fontSize: 10.88, letterSpacing: 0.87, textTransform: 'uppercase', color: x('link', '#0883F7'), marginBottom: 8 }}>{t}</Text>;
  const head = (label: string, small: string) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
      <Text style={{ flexShrink: 1, fontFamily: w[800], fontSize: 13.76, color: p.ink }}>{label}</Text>
      <Text style={{ fontFamily: w[700], fontSize: 11.2, color: x('ink3', '#5f708a') }}>{small}</Text>
    </View>
  );
  const tag = (t: string, lock: boolean) => (
    <View style={{ borderRadius: 6, paddingVertical: 2, paddingHorizontal: 6, backgroundColor: lock ? 'rgba(8,131,247,0.15)' : 'rgba(148,163,184,0.14)' }}>
      <Text style={{ fontFamily: w[800], fontSize: 9.6, letterSpacing: 0.58, textTransform: 'uppercase', color: lock ? x('link', '#7cc0ff') : ink3 }}>{t}</Text>
    </View>
  );
  return (
    <View style={{ gap: 16 }}>
      <View>
        {eyebrow('Start from a preset')}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4, marginBottom: 8 }}>
          {cat.presets.map((ps) => {
            const on = preset === ps.key;
            return (
              <View key={ps.key} style={{ width: '50%', padding: 4 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(new Set<string>(ps.perms || []), ps.key)}
                  style={{ flex: 1, borderWidth: on ? 2 : 1, borderColor: on ? '#0883F7' : 'rgba(148,163,184,0.22)', borderRadius: 12, paddingVertical: on ? 8 : 9, paddingHorizontal: on ? 9 : 10, backgroundColor: x('panel', 'rgba(255,255,255,0.04)') }}>
                  <Text style={{ fontFamily: w[700], fontSize: 13.44, color: p.ink }}>{ps.label}</Text>
                  <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 17.86, color: ink3, marginTop: 2 }}>{ps.description || ''}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        {groups.map((g) => {
          const n = g.items.filter((i) => i.kind === 'core' || state.has(i.key)).length;
          return (
            <View key={g.grp} style={{ borderTopWidth: 1, borderTopColor: line, paddingTop: 10, paddingBottom: 4 }}>
              {head(g.label, n + ' / ' + g.items.length + ' on')}
              {g.why ? <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 18.85, color: ink3, marginBottom: 6 }}>{g.why}</Text> : null}
              {g.items.map((i, k) => {
                const lock = i.kind === 'core';
                const isOn = lock || state.has(i.key);
                return (
                  <View key={i.key} style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 7 }, k ? { borderTopWidth: 1, borderTopColor: line, borderStyle: 'dashed' } : null]}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <Text style={{ flexShrink: 1, fontFamily: w[700], fontSize: 13.44, lineHeight: 20.8, color: p.ink }}>{i.label}</Text>
                        {lock ? tag('always on', true) : !i.available ? tag('coming soon', false) : null}
                      </View>
                      {i.description ? <Text style={{ fontFamily: w[400], fontSize: 11.84, lineHeight: 18.35, color: ink3 }}>{i.description}</Text> : null}
                    </View>
                    <Switch label={i.label} on={isOn} lock={lock} off={!i.available}
                      onPress={() => {
                        const s = new Set(state);
                        if (s.has(i.key)) s.delete(i.key);
                        else s.add(i.key);
                        onChange(s, null);
                      }} />
                  </View>
                );
              })}
            </View>
          );
        })}
        <View style={{ borderTopWidth: 1, borderTopColor: line, paddingTop: 10, paddingBottom: 4 }}>
          {head('Owner only', 'locked')}
          <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 18.85, color: ink3, marginBottom: 6 }}>
            Never available to a driver — payment profile, factoring, bank details, invoices, agreements, W-9, compliance uploads, inviting drivers, permissions, ELD, cost model, closing the account.
          </Text>
        </View>
      </View>
      <View style={{ backgroundColor: 'rgba(0,0,0,0.18)', borderRadius: 12, padding: 12 }}>
        {eyebrow('What they will see')}
        <DaPill tone="blue">{core.length + state.size + ' of ' + (core.length + optional.length) + ' permissions on'}</DaPill>
        <View style={{ marginTop: 8 }}>
          {whatTheySee(state).map(([label, yes]) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: line, borderStyle: 'dashed' }}>
              <Text style={{ fontFamily: w[800], fontSize: 12.8, color: yes ? x('ok', '#22c55e') : x('ink3', '#5f708a') }}>{yes ? '✓' : '✕'}</Text>
              <Text style={{ flex: 1, fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: yes ? p.ink : x('ink3', '#5f708a') }}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- the popups

type Ctx = { carrier: string; meEmail: string; refresh: () => void };

/** inviteModal(d, ctx) → on success the "Invite ready" result */
function InviteSheet({ d, ctx, onClose, onReady }: { d: Row; ctx: Ctx; onClose: () => void; onReady: (r: Row, phone: string) => void }) {
  const [cat, setCat] = useState<Cat | null>(null);
  const [state, setState] = useState<Set<string>>(new Set());
  const [preset, setPreset] = useState<string | null>('driver');
  const [email, setEmail] = useState<string>(d.email || '');
  const [phone, setPhone] = useState<string>(d.phone || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    catalog().then(
      (c) => {
        if (!on) return;
        setState(new Set<string>((c.presets.find((q) => q.key === 'driver') || {}).perms || []));
        setCat(c);
      },
      (e) => {
        if (!on) return;
        toast(errOf(e, 'Could not load the permission list.'));
        onClose();
      },
    );
    return () => {
      on = false;
    };
    // one read when the sheet opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!cat) return null;
  const send = async () => {
    setErr('');
    const em = email.trim();
    if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return setErr('That email does not look right.');
    if (em && ctx.meEmail && em.toLowerCase() === ctx.meEmail)
      return setErr('That is your own login email. An owner login can’t also be a driver login — if you drive yourself, your owner account already has the driver tools. Use the driver’s own email.');
    setBusy(true);
    try {
      const r = await rpc<Row>('cc_carrier_invite_driver', { p_fleet_driver: d.id, p_email: em || null, p_phone: phone.trim() || null, p_perms: Array.from(state), p_preset: preset || 'custom', p_via: em ? ['email'] : ['link'] });
      onReady(r || {}, phone.trim());
      toast(r?.emailed ? 'Invite emailed to ' + r.email : 'Invite link ready — share it with ' + (d.name || 'the driver'), 'success', 'Invite sent');
      ctx.refresh();
    } catch (e) {
      setBusy(false);
      setErr(errOf(e, 'Could not create the invite.'));
    }
  };
  return (
    <Sheet title={'Invite ' + (d.name || 'driver') + ' to the LoadBoot app'} onClose={onClose}>
      <View>
        <RowS style={{ marginTop: 0, marginBottom: 10 }}>{'Choose what ' + (d.name || 'they') + ' can do. You can change this any time from Manage access — changes reach their phone in seconds.'}</RowS>
        <PermEditor cat={cat} state={state} preset={preset} onChange={(s, ps) => { setState(s); setPreset(ps); }} />
        <View style={{ gap: 8, marginTop: 12 }}>
          <Field value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="Driver email (the invite is emailed here)" />
          <Field value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Phone (for WhatsApp / link sharing)" />
        </View>
        <RowS style={{ marginTop: 6 }}>They get a link → pick a password → land in the app already joined to your account. No paperwork. Android drivers install the Play Store app; iPhone drivers add LoadBoot to their Home Screen.</RowS>
        <ErrLine>{err}</ErrLine>
        <CpBtn title={busy ? 'Sending…' : 'Send invite'} disabled={busy} fill={ORANGE} shadow="none" onPress={send} style={{ marginTop: 10, minWidth: 156 }} />
      </View>
    </Sheet>
  );
}

/** resultModal(d, r, ctx, phone) */
function ReadySheet({ d, r, phone, ctx, onClose }: { d: Row; r: Row; phone: string; ctx: Ctx; onClose: () => void }) {
  const { p, x } = useCp();
  const link: string = r.link || '';
  const n = (r.perms || []).length;
  const who = d.name || 'the driver';
  return (
    <Sheet title={'Invite ready for ' + (d.name || 'driver')} onClose={onClose}>
      <View>
        {r.emailed ? <RowS style={{ marginTop: 0, fontFamily: w[700], color: x('ok', '#4ade80') }}>{'✓ Emailed to ' + r.email}</RowS> : <RowS style={{ marginTop: 0, color: x('gold', '#fbbf24') }}>No email on file — share the link below yourself.</RowS>}
        <RowS style={{ marginTop: 12, marginBottom: 12 }}>{'Preset: ' + (r.preset || 'custom') + ' · ' + n + ' optional permission' + (n === 1 ? '' : 's') + ' on top of the always-on trip tools. Expires in 14 days.'}</RowS>
        <Field value={link} editable={false} selectTextOnFocus />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          <CpBtn size="sm" title="Copy link" onPress={() => copy(link)} />
          {phone ? <Ghost title="Send on WhatsApp" onPress={() => Linking.openURL(waLink(phone, inviteText(ctx.carrier, link))).catch(() => {})} /> : null}
          <Ghost title="Share…" onPress={() => Share.share({ title: 'Join ' + ctx.carrier + ' on LoadBoot', message: inviteText(ctx.carrier, link) }).catch(() => {})} />
        </View>
        <View style={{ gap: 4, marginTop: 12, borderWidth: 1, borderColor: 'rgba(148,163,184,0.18)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
          <Text style={{ fontFamily: w[700], fontSize: 12.8, lineHeight: 19.84, color: p.ink }}>{'What ' + who + ' does next (about a minute)'}</Text>
          {['1 · Opens the link on their phone and sets a password', '2 · Android: installs the LoadBoot app from Google Play (required) · iPhone: adds LoadBoot to the Home Screen', '3 · Allows Location + Notifications — you get a “joined” alert and the card here turns green'].map((t) => (
            <Text key={t} style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.84, color: x('ink3', '#93a4bd') }}>{t}</Text>
          ))}
        </View>
      </View>
    </Sheet>
  );
}

/** manageModal(d, ctx) — joined / paused */
function ManageSheet({ d, ctx, onClose }: { d: Row; ctx: Ctx; onClose: () => void }) {
  const [cat, setCat] = useState<Cat | null>(null);
  const [state, setState] = useState<Set<string>>(new Set<string>(d.perms || []));
  const [preset, setPreset] = useState<string | null>(d.preset || null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    catalog().then((c) => on && setCat(c), (e) => { if (on) { toast(errOf(e, 'Could not load the permission list.')); onClose(); } });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!cat) return null;
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await rpc<Row>('cc_driver_grants_set', { p_user: d.user_id, p_perms: Array.from(state), p_preset: preset || 'custom' });
      const a = ((r && r.added) || []).length;
      const rm = ((r && r.removed) || []).length;
      toast(a + rm ? a + ' turned on · ' + rm + ' turned off — live on ' + (d.name || 'the driver') + '’s phone.' : 'No changes.', 'success', 'Access updated');
      onClose();
      ctx.refresh();
    } catch (e) {
      setBusy(false);
      setErr(errOf(e, 'Could not save.'));
    }
  };
  const status = (st: string, label: string) =>
    ask(label + ' ' + (d.name || 'this driver') + '?' + (st === 'removed' ? ' Their app access ends now; the driver record stays for history.' : ''), label, async () => {
      try {
        await rpc('cc_driver_set_status', { p_user: d.user_id, p_status: st });
        toast((d.name || 'Driver') + ' ' + (st === 'active' ? 'resumed' : st === 'suspended' ? 'paused — their app now shows “Access paused”' : 'removed from the app'), st === 'active' ? 'success' : 'warning', 'Driver access');
        onClose();
        ctx.refresh();
      } catch (e) {
        setErr(errOf(e, 'Could not update.'));
      }
    });
  const s = STATUS[d.app_status] || STATUS.not_invited;
  return (
    <Sheet title={'Manage access — ' + (d.name || 'driver')} onClose={onClose}>
      <View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginBottom: 10 }}>
          <DaPill tone={s.cls} dot>{d.app_status === 'joined' && d.online ? 'Joined · online' : s.label}</DaPill>
          <RowS style={{ marginTop: 0, flexShrink: 1 }}>{' · last seen ' + ago(d.last_seen_at) + (d.app_platform ? ' · ' + d.app_platform : '') + (d.location_on ? ' · location sharing on' : ' · location off')}</RowS>
        </View>
        <PermEditor cat={cat} state={state} preset={preset} onChange={(st, ps) => { setState(st); setPreset(ps); }} />
        <ErrLine>{err}</ErrLine>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
          <CpBtn title={busy ? 'Saving…' : 'Save access'} disabled={busy} onPress={save} />
          {d.app_status === 'suspended' ? <Ghost title="Resume" onPress={() => status('active', 'Resume')} /> : <Ghost title="Pause access" onPress={() => status('suspended', 'Pause')} />}
          <Danger title="Remove from app" onPress={() => status('removed', 'Remove')} />
        </View>
      </View>
    </Sheet>
  );
}

/** docsModal(d, ctx) — the driver's own CDL / medical uploads */
function DocsSheet({ d, ctx, onClose }: { d: Row; ctx: Ctx; onClose: () => void }) {
  const { p, dark } = useCp();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState('');
  const [reject, setReject] = useState<Row | null>(null);
  const [note, setNote] = useState('');
  const load = useCallback(() => {
    rpc<Row[]>('cc_driver_docs_for_owner', { p_fleet_driver: d.id }).then((v) => setRows(v || []), (e) => setErr(errOf(e, 'Could not load.')));
  }, [d.id]);
  useEffect(() => {
    queueMicrotask(load);
  }, [load]);
  const open = async (r: Row) => {
    try {
      const { data, error } = await supabase.storage.from('documents').createSignedUrl(r.path, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not create a link.');
      await Linking.openURL(data.signedUrl);
    } catch (e) {
      toast(errOf(e, 'Could not open.'), 'urgent');
    }
  };
  const review = async (r: Row, st: 'approved' | 'rejected', why: string | null) => {
    try {
      await rpc('cc_driver_doc_review', { p_doc: r.id, p_status: st, p_note: why });
      toast(st === 'approved' ? 'Approved.' : 'Rejected — driver notified.', st === 'approved' ? 'success' : 'warning');
      load();
      ctx.refresh();
    } catch (e) {
      toast(errOf(e, 'Failed'), 'urgent');
    }
  };
  return (
    <Sheet title={(d.name || 'Driver') + ' — documents'} onClose={onClose}>
      <View>
        <RowS style={{ marginTop: 0, marginBottom: 8 }}>Uploaded by the driver from their phone. Approving a CDL or medical card with an expiry date updates the expiry reminders automatically.</RowS>
        {err ? <RowS>{err}</RowS> : !rows ? <RowS style={{ textAlign: 'center' }}>Loading…</RowS> : !rows.length ? <RowS style={{ textAlign: 'center', paddingVertical: 14 }}>Nothing uploaded yet.</RowS> : null}
        {(rows || []).map((r) => (
          <View key={r.id} style={{ borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.07)' : '#eef2f8', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 10, gap: 10 }}>
            <View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <RowT>{r.kind === 'cdl' ? 'CDL' : r.kind === 'medical' ? 'Medical card' : 'Document'}</RowT>
                <DaPill tone={r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'warn'} dot>{String(r.status || '')}</DaPill>
              </View>
              <RowS>{[r.file_name || String(r.path || '').split('/').pop(), r.expires_on ? ' · expires ' + r.expires_on : '', ' · ' + ago(r.created_at), r.note ? ' · “' + r.note + '”' : ''].join('')}</RowS>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Ghost title="Open" onPress={() => open(r)} />
              {r.status === 'pending' ? <CpBtn size="sm" title="Approve" onPress={() => review(r, 'approved', null)} /> : null}
              {r.status === 'pending' ? <Danger title="Reject" onPress={() => { setNote(''); setReject(r); }} /> : null}
            </View>
          </View>
        ))}
      </View>
      {reject ? (
        // the web asks with prompt('Why is it rejected? (the driver sees this)')
        <Sheet title="Reject this document" onClose={() => setReject(null)}>
          <View style={{ gap: 10 }}>
            <Text style={{ fontFamily: w[400], fontSize: 13.6, lineHeight: 21, color: p.ink }}>Why is it rejected? (the driver sees this)</Text>
            <Field value={note} onChangeText={setNote} placeholder="Reason" autoFocus />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Danger title="Reject" onPress={() => { const r = reject; setReject(null); review(r, 'rejected', note.trim() || null); }} />
              <Ghost title="Cancel" onPress={() => setReject(null)} />
            </View>
          </View>
        </Sheet>
      ) : null}
    </Sheet>
  );
}

// ---------------------------------------------------------------- the drivers block (mountDriverAccess)

type Popup = { k: 'invite' | 'manage' | 'docs'; d: Row } | { k: 'ready'; d: Row; r: Row; phone: string } | null;

export function DriverAccess({ drivers, carrier, orgId }: { drivers: Row[]; carrier: string; orgId?: string | null }) {
  const { p, x, dark } = useCp();
  const { session } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState('');
  const [popup, setPopup] = useState<Popup>(null);
  const [selfOverride, setSelfOverride] = useState<string[]>([]);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const load = useCallback(async () => {
    try {
      const r = await rpc<Row[]>('cc_driver_access_list');
      if (!alive.current) return;
      setFailed('');
      setRows(r || []);
    } catch (e) {
      if (alive.current) setFailed(errOf(e, 'Could not load driver access.'));
    }
  }, []);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 250);
  }, [load]);
  useEffect(() => {
    queueMicrotask(load);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [load]);
  useEffect(() => onFleetSaved(refresh), [refresh]);

  // Realtime: the owner's card flips the moment a driver joins / comes online / uploads a document.
  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null;
    let off = false;
    (async () => {
      let org = orgId;
      if (!org) org = await rpc<string>('cc_my_carrier_org').catch(() => null);
      if (!org || off) return;
      try {
        ch = supabase
          .channel('drv-access-' + org)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'driver_access_events', filter: 'org_id=eq.' + org }, (payload: any) => {
            const ev = payload && payload.new;
            if (!ev) return;
            const q = ev.payload || {};
            if (ev.kind === 'driver.joined') toast((q.name || 'A driver') + ' joined the app' + (q.platform ? ' on ' + q.platform : '') + '. Assign a truck to start tracking.', 'success', 'Driver joined');
            else if (ev.kind === 'driver.online') toast((q.name || 'Driver') + ' is online.', 'action', 'Live');
            else if (ev.kind === 'doc.uploaded') toast((q.name || 'Driver') + ' uploaded a ' + (q.kind === 'cdl' ? 'CDL' : q.kind === 'medical' ? 'medical card' : 'document') + ' — review it.', 'action', 'Document');
            refresh();
          })
          .subscribe();
      } catch {}
    })();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => {
      off = true;
      sub.remove();
      try {
        if (ch) supabase.removeChannel(ch);
      } catch {}
    };
  }, [orgId, refresh]);

  // Owner-operator detection: a fleet driver whose email or phone matches the OWNER's login is the owner.
  const digits = (v: unknown) => String(v || '').replace(/\D/g, '').slice(-10);
  const meEmail = String(session?.user?.email || '').toLowerCase();
  const mePhone = digits((session?.user?.user_metadata as Row | undefined)?.phone);
  const sameEmail = (d: Row) => !!(d.email && meEmail && String(d.email).toLowerCase() === meEmail);
  const isSelf = (d: Row) => !selfOverride.includes(d.id) && (sameEmail(d) || (!!mePhone && mePhone.length === 10 && digits(d.phone) === mePhone));
  const ctx: Ctx = { carrier: carrier || 'Your carrier', meEmail, refresh };

  if (failed) return <RowS style={{ textAlign: 'center', paddingVertical: 14 }}>{failed}</RowS>;
  if (!rows) return <RowS style={{ textAlign: 'center', paddingVertical: 14 }}>Loading…</RowS>;

  const act = async (fn: () => Promise<unknown>, ok: () => void) => {
    try {
      await fn();
      ok();
      load();
    } catch (e) {
      toast(errOf(e, 'Failed'), 'urgent');
    }
  };
  const openEdit = (d: Row) => openDriverForm(drivers.find((q) => q.id === d.id) || d);

  // one action bar per driver: at most two buttons a row, all the same height — Edit lives in the card's corner
  const inviteLink = (d: Row) => ((d.invite || {}).token ? 'https://loadboot.com/app/carrier/driver-invite.html?t=' + d.invite.token : '');
  const actions = (d: Row): ActSpec[] => {
    const st = d.app_status;
    if (st === 'joined')
      return [
        { key: 'manage', icon: 'shield', title: 'Access', kind: 'primary' },
        { key: 'docs', icon: 'file', title: 'Docs', kind: 'ghost', badge: d.docs_pending || 0 },
      ];
    if (st === 'suspended')
      return [
        { key: 'resume', icon: 'refresh', title: 'Resume', kind: 'primary' },
        { key: 'manage', icon: 'shield', title: 'Access', kind: 'ghost' },
      ];
    if (st === 'invited') {
      const link = inviteLink(d);
      const out: ActSpec[] = [{ key: 'resend', icon: 'send', title: 'Resend', kind: 'primary' }];
      if (link && ((d.invite || {}).phone || d.phone)) out.push({ key: 'wa', icon: 'phone', title: 'WhatsApp', kind: 'wa' });
      if (link) out.push({ key: 'copy', icon: 'copy', title: 'Copy link', kind: 'ghost' });
      out.push({ key: 'revoke', icon: 'lock', title: 'Revoke', kind: 'danger' });
      return out;
    }
    return [{ key: 'invite', icon: 'mail', title: st === 'expired' ? 'Send a fresh invite' : 'Invite & set permissions', kind: 'orange' }];
  };
  const run = async (key: string, d: Row) => {
    const inv: Row = d.invite || {};
    if (key === 'manage') return setPopup({ k: 'manage', d });
    if (key === 'docs') return setPopup({ k: 'docs', d });
    if (key === 'invite') return setPopup({ k: 'invite', d });
    if (key === 'resume') return act(() => rpc('cc_driver_set_status', { p_user: d.user_id, p_status: 'active' }), () => toast((d.name || 'Driver') + ' resumed.', 'success'));
    if (key === 'copy') return copy(inviteLink(d));
    if (key === 'wa') return Linking.openURL(waLink(inv.phone || d.phone, inviteText(ctx.carrier, inviteLink(d)))).catch(() => {});
    if (key === 'revoke') return ask('Revoke this invite? The link stops working immediately.', 'Revoke', () => act(() => rpc('cc_driver_invite_revoke', { p_invite: inv.id }), () => toast('Invite revoked.', 'warning')));
    if (key === 'resend') {
      try {
        const r = await rpc<Row>('cc_driver_invite_resend', { p_invite: inv.id });
        toast(r?.emailed ? 'Invite re-sent to ' + (inv.email || 'the driver') : 'Invite renewed — share the link.', 'success', 'Resent');
        load();
      } catch (e) {
        toast(errOf(e, 'Failed'), 'urgent');
      }
    }
  };

  const card = (d: Row) => {
    const st: string = d.app_status;
    const joined = st === 'joined';
    const meta = [d.phone, d.license_no ? 'Lic ' + d.license_no + (d.license_state ? ' (' + d.license_state + ')' : '') : null, d.last_unit ? 'Unit ' + d.last_unit : null].filter(Boolean).join(' · ') || 'No phone or license on file';
    const inv: Row = d.invite || {};
    const self = isSelf(d) && ['not_invited', 'expired', 'revoked'].includes(st);
    const need = st === 'not_invited' && !self;
    const ink3 = x('ink3', '#93a4bd');
    const okc = x('ok', '#4ade80'), red = x('danger', '#f87171');
    // [icon, text, colour, full width]
    const facts: [string, string, string?, boolean?][] = self
      ? [['user', 'You drive this unit yourself — sign in on your phone with your owner login for GPS check-in and POD.', undefined, true]]
      : joined
        ? ([
            ['clock', 'Seen ' + ago(d.last_seen_at)],
            ['gps', d.location_on ? 'Location on' : 'Location off', d.location_on ? okc : red],
            d.app_platform ? ['phone', d.app_platform === 'android' ? 'Android' + (d.installed_app ? ' · app' : ' · browser') : d.app_platform === 'ios' ? 'iPhone' + (d.installed_app ? ' · Home Screen' : ' · Safari') : String(d.app_platform)] : null,
            d.current_trip ? ['trips', 'On ' + (d.current_trip.origin || '?') + ' → ' + (d.current_trip.destination || '?'), x('link', '#7cc0ff'), true] : null,
          ].filter(Boolean) as [string, string, string?, boolean?][])
        : st === 'invited'
          ? [
              ['send', 'Sent ' + ago(inv.last_sent_at) + (inv.email ? ' by email' : ' as a link') + (inv.resend_count ? ' · resent ' + inv.resend_count + '×' : '')],
              ['clock', 'Expires in ' + daysLeft(inv.expires_at) + ' days'],
            ]
          : st === 'expired'
            ? [['clock', 'The invite link expired — send a fresh one.', undefined, true]]
            : st === 'suspended'
              ? [['lock', 'Access paused by you · their app shows “Access paused”', undefined, true]]
              : [['alert', 'Not on the app: no GPS check-in, no live tracking — POD and detention proof stay manual.', red, true]];
    const chips: ReactNode[] = [];
    if (joined || st === 'suspended') {
      const n = (d.perms || []).length;
      chips.push(<DaPill key="p" tone="blue">{d.preset ? PRESET_NAME[d.preset] || 'Custom' : 'Custom'}</DaPill>);
      chips.push(<DaPill key="n" tone="dim">{11 + n + ' permissions'}</DaPill>);
      if (d.docs_pending) chips.push(<DaPill key="d" tone="warn" dot>{d.docs_pending + ' doc' + (d.docs_pending > 1 ? 's' : '') + ' to review'}</DaPill>);
    } else if (st === 'invited' && inv.preset) chips.push(<DaPill key="p" tone="blue">{(PRESET_NAME[inv.preset] || 'Custom') + ' on join'}</DaPill>);
    if (d.license_exp && new Date(d.license_exp) < new Date()) chips.push(<DaPill key="l" tone="bad" dot>License expired</DaPill>);
    const s = STATUS[st] || STATUS.not_invited;
    const acts = self ? [] : actions(d);
    const actRows: ActSpec[][] = acts.length === 3 ? [acts] : acts.reduce<ActSpec[][]>((a, v, i) => (i % 2 ? a[a.length - 1].push(v) : a.push([v]), a), []);
    const ava: [string, string] = joined ? (d.online ? ['#0883F7', '#1d4ed8'] : ['#0EA5A4', '#0F766E']) : st === 'invited' ? ['#F59E0B', '#D97706'] : self ? ['#0883F7', '#0A6FD6'] : ['#64748B', '#334155'];
    const tint = need ? 'rgba(239,68,68,0.09)' : joined ? 'rgba(8,131,247,0.08)' : st === 'invited' ? 'rgba(245,158,11,0.09)' : 'rgba(148,163,184,0.07)';
    return (
      <View key={d.id} style={{ marginTop: 12, borderWidth: 1, borderColor: need ? 'rgba(239,68,68,0.35)' : p.line, borderRadius: 18, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF', overflow: 'hidden', boxShadow: dark ? undefined : '0px 10px 24px -18px rgba(15,23,42,0.35)' }}>
        <View style={{ padding: 14, gap: 11, overflow: 'hidden' }}>
          <Grad colors={[tint, 'rgba(0,0,0,0)']} angle={160} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View>
              <View style={{ width: 48, height: 48, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                <Grad colors={ava} angle={135} />
                <Text style={{ fontFamily: w[800], fontSize: 16, color: '#FFFFFF' }}>{initials(d.name)}</Text>
              </View>
              {joined && d.online ? <View style={{ position: 'absolute', right: -3, bottom: -3, width: 14, height: 14, borderRadius: 7, backgroundColor: '#22c55e', borderWidth: 2.5, borderColor: dark ? '#111c31' : '#FFFFFF' }} /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: w[800], fontSize: 16, lineHeight: 22, color: p.ink }}>{d.name || 'Driver'}</Text>
              <Text numberOfLines={2} style={{ fontFamily: w[400], fontSize: 12.5, lineHeight: 18, color: ink3 }}>{meta}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={'Edit ' + (d.name || 'driver')} hitSlop={6} onPress={() => openEdit(d)}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: p.ghost, borderWidth: 1, borderColor: p.ghostLine, opacity: pressed ? 0.7 : 1 })}>
              <Icon name="pen" size={16} color={p.ghostInk} sw={2} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <DaPill tone={self ? 'blue' : s.cls} dot>{self ? 'This is you' : joined && d.online ? 'Joined · online' : s.label}</DaPill>
            {chips}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 7, borderRadius: 13, paddingVertical: 10, paddingHorizontal: 11, backgroundColor: need ? 'rgba(239,68,68,0.08)' : dark ? 'rgba(255,255,255,0.045)' : '#F5F8FC' }}>
            {facts.map(([ic, t, c, full]) => (
              <View key={t} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7, width: full ? '100%' : '50%', paddingRight: 6 }}>
                <View style={{ height: 18, justifyContent: 'center' }}><Icon name={ic} size={14} color={c || ink3} sw={2} /></View>
                <Text style={{ flex: 1, fontFamily: c ? w[600] : w[400], fontSize: 12.5, lineHeight: 18, color: c || p.ink, opacity: c ? 1 : 0.8 }}>{t}</Text>
              </View>
            ))}
          </View>
        </View>
        {actRows.length ? (
          <View style={{ padding: 12, gap: 8, borderTopWidth: 1, borderTopColor: p.line, backgroundColor: dark ? 'rgba(0,0,0,0.14)' : '#FAFCFE' }}>
            {need || st === 'expired' || st === 'revoked' ? (
              <Text style={{ fontFamily: w[400], fontSize: 12, lineHeight: 17, color: ink3 }}>You choose exactly what this driver can see and do.</Text>
            ) : null}
            {actRows.map((r, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                {r.map((a) => <Act key={a.key} a={a} onPress={() => run(a.key, d)} />)}
              </View>
            ))}
          </View>
        ) : null}
        {self ? (
          <View style={{ margin: 12, marginTop: 0, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(8,131,247,0.38)', padding: 14, overflow: 'hidden' }}>
            <Grad colors={[dark ? 'rgba(8,131,247,0.20)' : 'rgba(8,131,247,0.13)', 'rgba(8,131,247,0.03)']} angle={135} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: '0px 8px 18px -8px rgba(8,131,247,0.8)' }}>
                <Grad colors={['#0883F7', '#0A6FD6']} angle={135} />
                <Icon name="idcard" size={22} color="#FFFFFF" sw={2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: x('link', '#7cc0ff') }}>THIS LOOKS LIKE YOU</Text>
                <Text style={{ fontFamily: w[800], fontSize: 15.5, lineHeight: 21, color: p.ink }}>No invite needed</Text>
              </View>
            </View>
            <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 19.8, color: p.ink, opacity: 0.85, marginTop: 10 }}>
              {'This driver has the same ' + (sameEmail(d) ? 'email' : 'phone number') + ' as your owner login. Your own login already has the driver tools — GPS check-in, POD and trips.'}
            </Text>
            <View style={{ marginTop: 10, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.75)', borderWidth: 1, borderColor: p.line }}>
              <Text style={{ fontFamily: w[800], fontSize: 12.48, lineHeight: 18, color: p.ink, marginBottom: 4 }}>Why we did not send an invite</Text>
              <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 18.6, color: p.ink, opacity: 0.8 }}>
                {sameEmail(d)
                  ? 'An invite to this email would land in your own inbox — the driver would never get it. This stops you inviting yourself by mistake.'
                  : 'An invite to this number would come to your own phone — the driver would never get it. This stops you inviting yourself by mistake.'}
              </Text>
            </View>
            {(
              [
                ['check', 'You drive this truck yourself', 'Nothing to do — you are ready.'],
                ['users', 'Someone else drives it', 'Tap below and enter the driver’s own ' + (sameEmail(d) ? 'email' : 'phone number') + ', not yours.'],
              ] as [string, string, string][]
            ).map(([ic, t, sub]) => (
              <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, borderRadius: 13, borderWidth: 1, borderColor: ic === 'check' ? 'rgba(34,197,94,0.35)' : p.line, paddingVertical: 9, paddingHorizontal: 10, backgroundColor: dark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.7)' }}>
                <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: ic === 'check' ? 'rgba(34,197,94,0.16)' : 'rgba(8,131,247,0.16)' }}>
                  <Icon name={ic} size={15} color={ic === 'check' ? x('ok', '#4ade80') : x('link', '#7cc0ff')} sw={2.3} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: w[700], fontSize: 13.12, lineHeight: 18.5, color: p.ink }}>{t}</Text>
                  <Text style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17.5, color: ink3 }}>{sub}</Text>
                </View>
              </View>
            ))}
            <CpBtn
              icon="users"
              fit
              title="Driver is someone else"
              // the invite form opens empty where it matched, so the owner's own address is not sent again by habit
              onPress={() => { setSelfOverride((v) => [...v, d.id]); setPopup({ k: 'invite', d: sameEmail(d) ? { ...d, email: '' } : { ...d, phone: '' } }); }}
              style={{ alignSelf: 'stretch', marginTop: 12 }}
            />
          </View>
        ) : null}
      </View>
    );
  };

  const count = (s: string) => rows.filter((d) => d.app_status === s).length;
  const joined = count('joined');
  const pending = count('invited');
  const none = rows.length - joined - pending - count('suspended');
  const uninvited = rows.filter((d) => ['not_invited', 'expired', 'revoked'].includes(d.app_status) && d.email);
  const bulk = () =>
    ask('Send the default “Driver only” invite to ' + uninvited.length + ' drivers by email?', 'Send', async () => {
      let ok = 0;
      for (const d of uninvited) {
        try {
          await rpc('cc_carrier_invite_driver', { p_fleet_driver: d.id, p_email: d.email, p_phone: d.phone || null, p_perms: null, p_preset: 'driver', p_via: ['email'] });
          ok++;
        } catch {}
      }
      toast(ok + ' of ' + uninvited.length + ' invites sent.', ok ? 'success' : 'urgent', 'Bulk invite');
      load();
    });
  const kpi = (n: number, label: string, icon: string, color?: string, soft?: string) => (
    <View style={{ width: '50%', padding: 4 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 58, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF', borderWidth: 1, borderColor: p.line, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 10 }}>
        <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: n && soft ? soft : dark ? 'rgba(255,255,255,0.07)' : '#F1F5F9' }}>
          <Icon name={icon} size={17} color={n && color ? color : x('ink3', '#93a4bd')} sw={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 19, lineHeight: 22, color: n && color ? color : p.ink, fontVariant: ['tabular-nums'] }}>{String(n)}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 11.52, lineHeight: 15, color: x('ink3', '#93a4bd') }}>{label}</Text>
        </View>
      </View>
    </View>
  );
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4, marginBottom: 8 }}>
        {kpi(rows.length, 'Drivers', 'users')}
        {kpi(joined, 'On the app', 'check', x('ok', '#4ade80'), 'rgba(34,197,94,0.15)')}
        {kpi(pending, 'Invite pending', 'mail', x('gold', '#fbbf24'), 'rgba(245,158,11,0.16)')}
        {kpi(none, 'Not on app', 'phone', x('danger', '#f87171'), 'rgba(239,68,68,0.14)')}
      </View>
      {uninvited.length > 1 ? <CpBtn size="sm" title={'Invite all ' + uninvited.length + ' by email'} fill={ORANGE} shadow="none" onPress={bulk} style={{ marginBottom: 10 }} /> : null}
      {rows.length ? rows.map(card) : <Empty icon="users" title="No drivers yet" sub="Add your first driver, then invite them — their phone tracks the truck and proves each delivery." />}

      {popup?.k === 'invite' ? <InviteSheet d={popup.d} ctx={ctx} onClose={() => setPopup(null)} onReady={(r, phone) => setPopup({ k: 'ready', d: popup.d, r, phone })} /> : null}
      {popup?.k === 'ready' ? <ReadySheet d={popup.d} r={popup.r} phone={popup.phone} ctx={ctx} onClose={() => setPopup(null)} /> : null}
      {popup?.k === 'manage' ? <ManageSheet d={popup.d} ctx={ctx} onClose={() => setPopup(null)} /> : null}
      {popup?.k === 'docs' ? <DocsSheet d={popup.d} ctx={ctx} onClose={() => setPopup(null)} /> : null}
    </View>
  );
}
