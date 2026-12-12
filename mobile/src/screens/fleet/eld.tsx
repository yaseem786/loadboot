// "ELD & telematics" — a native copy of app/carrier/eld-connect.js: read-only status
// (carrier_eld_status), the vendors' published connect steps, a LIVE token test (edge function
// eld-test) before anything is saved, the poller's failures in the provider's own words, and the
// webhook for other devices. Same words and server calls. The steps are folded shut, as the web
// does on a phone.
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { CpBtn, CpCard, Grad, Icon, RowS } from '@/components/cp';
import { Field } from '@/components/cpx';
import { toast } from '@/components/toast';
import { rpc } from '@/lib/carrier';
import { ENV } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { ago as agoShort, ask } from '@/screens/fleet/access';
import { useCp, w } from '@/theme/cp';

type Row = Record<string, any>;

// eld-connect.js keeps hours up to 48 before switching to days
const ago = (v?: string | null) => {
  if (!v) return '';
  const m = Math.round((Date.now() - new Date(v).getTime()) / 60000);
  if (m < 60) return agoShort(v);
  const hh = Math.round(m / 60);
  if (hh < 48) return hh + ' h ago';
  return Math.round(hh / 24) + ' d ago';
};

// Vendor-published steps — keep in sync with app/carrier/eld-connect.js (STEPS).
const STEPS: Record<string, { label: string; who: string; steps: string[]; format: (t: string) => string | null; placeholder: string }> = {
  samsara: {
    label: 'Samsara',
    who: 'Needs a Samsara Full Admin or Standard Admin login for the ENTIRE organization (a tag-level admin or a driver login cannot create tokens).',
    steps: [
      'Sign in at cloud.samsara.com on a computer.',
      'Click the Settings (gear) icon at the bottom of the left menu, then click API Tokens.',
      'Click + Add an API Token.',
      'Name it "LoadBoot". Tag access: Entire organization. Scopes: set Read on Vehicles, Drivers, and Hours of Service (read-only is enough — LoadBoot never writes to your Samsara).',
      'Click Save, then copy the token right away — Samsara hides it after the page refreshes. It starts with samsara_api_.',
      'Paste it below and click Test & connect.',
    ],
    format: (t) => (/^samsara_api_/.test(t) ? null : 'Samsara tokens start with samsara_api_ — what you pasted does not. It may be a different key (Enterprise, a phone app, an ELD serial). We will still ask Samsara, but expect a rejection.'),
    placeholder: 'samsara_api_…',
  },
  motive: {
    label: 'Motive (formerly KeepTruckin)',
    who: 'Needs a Motive Fleet Admin login. A driver login cannot create keys.',
    steps: [
      'Sign in to the Motive Fleet Dashboard (web) as a Fleet Admin.',
      'Click Admin at the bottom of the left menu.',
      'In the Admin menu click Developers.',
      'Click Create API Key. If your account says "Request API Key" and asks you to email Motive API Support, follow that step; Motive issues the key. If Motive will not issue one, skip this: an ELD connection is optional.',
      'Name it "LoadBoot" and click Save. Leave Test Mode UNCHECKED — with Test Mode on, LoadBoot cannot read your live trucks.',
      'Copy the key, paste it below and click Test & connect.',
    ],
    format: (t) => (/\s/.test(t) ? 'The key has spaces in it — copy only the key.' : null),
    placeholder: 'Paste the Motive API key',
  },
  generic: {
    label: 'Other ELD / webhook',
    who: 'For any device or telematics platform that can POST a position to a URL (Garmin, Geotab add-ins, custom).',
    steps: [
      'Click Show webhook below to get your private ingest URL and token.',
      'In your telematics platform, add a webhook/HTTP push for vehicle location and paste the URL. Send JSON {"p_token":"…","p_lat":<lat>,"p_lng":<lng>} with the apikey header shown.',
      'Positions are routed to your active LoadBoot trip automatically. Rotate the token any time if it leaks.',
    ],
    format: () => null,
    placeholder: '',
  },
};

async function liveTest(provider: string, token: string): Promise<Row> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Sign in again and retry.');
  const ctrl = new AbortController();
  const tm = setTimeout(() => ctrl.abort(), 45000);
  let r: Response;
  try {
    r = await fetch(ENV.supabaseUrl + '/functions/v1/eld-test', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + data.session.access_token },
      body: JSON.stringify({ provider, api_token: token }),
    });
  } finally {
    clearTimeout(tm);
  }
  const j = await r.json().catch(() => null);
  if (!j) throw new Error('The test service did not answer (HTTP ' + r.status + '). Try again in a minute.');
  return j;
}

const WA_NUMBER = '18153651168';
const wa = (msg: string) => Linking.openURL('https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(msg)).catch(() => {});

type Tone = 'red' | 'green' | 'amber';
type State = 'off' | 'live' | 'wait' | 'fail';
/** the small status capsule: a dot and one word */
function Pill({ state }: { state: State }) {
  const { x } = useCp();
  const [c, bg, t] = {
    live: [x('ok', '#22c55e'), 'rgba(34,197,94,0.14)', 'Live'],
    wait: [x('gold', '#f59e0b'), 'rgba(245,158,11,0.14)', 'Waiting'],
    fail: [x('danger', '#ef4444'), 'rgba(239,68,68,0.14)', 'Failing'],
    off: [x('ink3', '#94a3b8'), 'rgba(148,163,184,0.16)', 'Off'],
  }[state];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10, backgroundColor: bg }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c }} />
      <Text style={{ fontFamily: w[800], fontSize: 11.5, color: c }}>{t}</Text>
    </View>
  );
}
/** the coloured status boxes (statusLine / the test result) */
function Note({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { x } = useCp();
  const t = { red: ['rgba(239,68,68,0.12)', 'rgba(239,68,68,0.4)', x('danger', '#fca5a5')], green: ['rgba(34,197,94,0.12)', 'rgba(34,197,94,0.35)', x('ok', '#86efac')], amber: ['rgba(245,158,11,0.12)', 'rgba(245,158,11,0.35)', x('gold', '#fcd9a2')] }[tone];
  return (
    <View style={{ backgroundColor: t[0], borderWidth: 1, borderColor: t[1], borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12 }}>
      <Text style={{ fontFamily: w[400], fontSize: 16, lineHeight: 24, color: t[2] }}>{children}</Text>
    </View>
  );
}
/** one status of a connection: icon, a title line, a quiet sentence, and (only when stuck) an action underneath */
function Status({ tone, ic, title, body, children }: { tone: Tone; ic: string; title: string; body: string; children?: ReactNode }) {
  const { p, x, dark } = useCp();
  // the dark theme has no colour roles of its own, so it gets the web's dark values
  const t = {
    red: ['rgba(239,68,68,0.08)', 'rgba(239,68,68,0.36)', dark ? '#f87171' : x('danger', '#dc2626'), 'rgba(239,68,68,0.16)'],
    green: ['rgba(34,197,94,0.09)', 'rgba(34,197,94,0.32)', dark ? '#34d399' : x('ok', '#15803d'), 'rgba(34,197,94,0.18)'],
    amber: ['rgba(245,158,11,0.09)', 'rgba(245,158,11,0.32)', dark ? '#fbbf24' : x('gold', '#b45309'), 'rgba(245,158,11,0.18)'],
  }[tone];
  return (
    <View style={{ backgroundColor: t[0], borderWidth: 1, borderColor: t[1], borderRadius: 14, padding: 12, gap: 11 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t[3] }}>
          <Icon name={ic} size={16} color={t[2]} sw={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: w[800], fontSize: 13.76, lineHeight: 19.5, color: p.ink }}>{title}</Text>
          <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.5, marginTop: 2, color: dark ? '#a9b8cf' : x('ink2', '#5b6b82') }}>{body}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}
const B = ({ children }: { children: ReactNode }) => <Text style={{ fontFamily: w[700] }}>{children}</Text>;
const WaBtn = ({ title, msg, wide, ic }: { title: string; msg: string; wide?: boolean; ic?: string }) => (
  <Pressable accessibilityRole="link" onPress={() => wa(msg)} style={({ pressed }) => ({ alignSelf: wide ? 'stretch' : 'flex-start', flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: wide ? 46 : 44, justifyContent: 'center', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 13, backgroundColor: '#25D366', opacity: pressed ? 0.9 : 1 })}>
    {ic ? <Icon name={ic} size={16} color="#0b1526" sw={2.2} /> : null}
    <Text style={{ fontFamily: w[800], fontSize: 13.44, color: '#0b1526' }}>{title}</Text>
  </Pressable>
);

export function EldCard() {
  const { p, x, dark } = useCp();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [prov, setProv] = useState('samsara');
  const [tok, setTok] = useState('');
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReactNode>(null);

  const paint = useCallback(async () => {
    let r: Row[] = [];
    try {
      const v = await rpc<Row[]>('carrier_eld_status', {});
      if (Array.isArray(v)) r = v;
    } catch {}
    setRows(r);
  }, []);
  useEffect(() => {
    queueMicrotask(paint);
  }, [paint]);

  // one word for the whole card: is anything feeding us right now?
  const act0 = (rows || []).filter((r) => r.status === 'active' && (r.has_api_token || r.provider === 'generic'));
  const stateOf = (r: Row): State => (r.last_error ? 'fail' : r.last_ok_at || r.last_ping_at ? 'live' : 'wait');
  const overall: State = !act0.length ? 'off' : act0.some((r) => stateOf(r) === 'fail') ? 'fail' : act0.some((r) => stateOf(r) === 'live') ? 'live' : 'wait';
  const head = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: dark ? 'rgba(59,157,255,0.16)' : 'rgba(8,131,247,0.10)' }}>
        <Icon name="gps" size={21} color={dark ? '#5fb0ff' : '#0883F7'} sw={2.1} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: dark ? '#5fb0ff' : '#0883F7' }}>ELD &amp; TELEMATICS</Text>
        <Text style={{ fontFamily: w[800], fontSize: 16.5, lineHeight: 23, color: p.ink }}>{overall === 'off' ? 'Connect your ELD' : overall === 'live' ? 'Your ELD is feeding LoadBoot' : overall === 'fail' ? 'Your ELD needs attention' : 'Waiting for the first data'}</Text>
      </View>
      {rows ? <Pill state={overall} /> : null}
    </View>
  );
  if (!rows)
    return (
      <CpCard>
        {head}
        <RowS style={{ textAlign: 'center', paddingVertical: 14 }}>Loading…</RowS>
      </CpCard>
    );

  const S = STEPS[prov];
  const active = rows.filter((r) => r.status === 'active' && (r.has_api_token || r.provider === 'generic'));
  const mine = rows.find((r) => r.provider === prov);
  const ink2 = x('ink2', '#cbd5e1');

  const statusLine = (r: Row) => {
    if (!r || r.status !== 'active') return <RowS>Not connected.</RowS>;
    const org = r.org_name ? r.org_name + ' · ' : '';
    if (r.last_error) return <Status tone="red" ic="alert" title="Connection failing" body={r.last_error + (r.last_error_at ? ' (' + ago(r.last_error_at) + ')' : '') + '. Reconnect with a fresh token below.'} />;
    if (r.last_ok_at) return <Status tone="green" ic="check" title="Connected" body={org + 'Last successful sync ' + ago(r.last_ok_at) + '. LoadBoot polls every 5 minutes.'} />;
    if (r.has_api_token) return <Status tone="amber" ic="clock" title="Token saved" body={org + 'Waiting for the first 5-minute poll' + (r.updated_at ? ' (saved ' + ago(r.updated_at) + ')' : '') + '.'} />;
    // a webhook that has never been called is not a connection; say so, and offer the way out
    if (r.last_ping_at) return <Status tone="green" ic="check" title="Webhook receiving" body={'Last position ' + ago(r.last_ping_at) + '.'} />;
    return (
      <Status tone="amber" ic="alert" title="Nothing received yet" body="The webhook address exists, but your telematics platform has never sent us a position, so nothing is tracking.">
        <WaBtn wide ic="phone" title="Finish setup on WhatsApp" msg="Hi LoadBoot — I set up the ELD webhook in LoadBoot but no positions are arriving. Can you help me finish it?" />
        <Text style={{ fontFamily: w[400], fontSize: 11.5, lineHeight: 16, marginTop: -4, textAlign: 'center', color: dark ? '#93a4bd' : x('ink3', '#64748b') }}>About 10 minutes — we do it with you.</Text>
      </Status>
    );
  };

  const connect = async () => {
    const t0 = tok.trim();
    if (!t0) return toast('Paste the token from your ' + S.label + ' dashboard first.', 'urgent', 'Token');
    const fmt = S.format(t0);
    setResult(<RowS style={{ textAlign: 'center' }}>{(fmt ? fmt + ' ' : '') + 'Asking ' + S.label + '…'}</RowS>);
    setBusy(true);
    try {
      const t = await liveTest(prov, t0);
      if (!t.ok) {
        setResult(
          <Note tone="red">
            <B>Not connected. </B>{(t.error || 'Rejected.') + (t.hint ? '\n' + t.hint : '')}
          </Note>,
        );
        setBusy(false);
        return;
      }
      const saved = await rpc<Row>('carrier_eld_setup', { p_provider: prov, p_rotate: false, p_api_token: t0, p_org_name: t.org || null });
      if (saved && saved.error) throw new Error(saved.error);
      const bits: string[] = [];
      if (t.org) bits.push(t.org);
      if (t.vehicles != null) bits.push(t.vehicles + ' vehicle' + (t.vehicles === 1 ? '' : 's'));
      if (t.hos_drivers != null) bits.push(t.hos_drivers + ' driver clock' + (t.hos_drivers === 1 ? '' : 's'));
      if (t.region === 'EU') bits.push('EU region');
      setResult(
        <Note tone="green">
          <B>{'Connected to ' + S.label + '. '}</B>{bits.join(' · ') + ((t.warnings || []).length ? '\n' + (t.warnings as string[]).map((q) => '• ' + q).join('\n') : '')}
        </Note>,
      );
      toast('LoadBoot will pull positions and drive-time every 5 minutes.', 'success', 'ELD connected');
      setTok('');
      setBusy(false);
      setTimeout(paint, 1500);
    } catch (e) {
      setResult(<Text style={{ fontFamily: w[400], fontSize: 13.6, color: x('danger', '#f87171') }}>{(e as Error)?.message || 'Could not connect.'}</Text>);
      setBusy(false);
    }
  };

  const webhook = () => {
    const g = rows.find((r) => r.provider === 'generic' && r.status === 'active');
    if (!g || !g.token)
      return (
        <CpBtn size="sm" title="Show webhook" onPress={async () => {
          try {
            await rpc('carrier_eld_setup', { p_provider: 'generic', p_rotate: false, p_api_token: null, p_org_name: null });
            paint();
          } catch (e) {
            toast((e as Error)?.message || 'Failed', 'urgent', 'Webhook');
          }
        }} />
      );
    const url = ENV.supabaseUrl + '/rest/v1/rpc/eld_ingest';
    return (
      <View>
        <View style={{ backgroundColor: 'rgba(8,131,247,0.08)', borderWidth: 1, borderColor: 'rgba(8,131,247,0.3)', borderRadius: 11, paddingVertical: 10, paddingHorizontal: 13 }}>
          <Text selectable style={{ fontFamily: 'monospace', fontSize: 11.52, lineHeight: 20.7, color: p.ink }}>{'POST ' + url + '\nbody: {"p_token":"' + g.token + '","p_lat":<lat>,"p_lng":<lng>}\nheader: apikey: ' + ENV.supabaseKey}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          <CpBtn size="sm" ghost title="Copy token" onPress={async () => { try { await Clipboard.setStringAsync(String(g.token)); toast('Ingest token copied.', 'success', 'Copied'); } catch {} }} />
          <CpBtn size="sm" ghost title="Rotate token" onPress={() => ask('Rotate the token? The old one stops working immediately.', 'Rotate', async () => { await rpc('carrier_eld_setup', { p_provider: 'generic', p_rotate: true, p_api_token: null, p_org_name: null }).catch(() => {}); paint(); })} />
          <CpBtn size="sm" ghost title="Disconnect" onPress={async () => { await rpc('carrier_eld_disconnect', { p_provider: 'generic' }).catch(() => {}); paint(); }} />
        </View>
      </View>
    );
  };

  const fine = { fontFamily: w[400], fontSize: 12.16, lineHeight: 18.24, color: p.ink2 };
  return (
    <CpCard>
      {head}
      {/* what connecting buys you — and what it does NOT (shown until something is connected) */}
      {active.length ? null : (
        <View style={{ gap: 10, marginBottom: 12 }}>
          {(
            [
              ['gps', 'Your trips track themselves', 'Positions flow in every 5 minutes with the app closed, so nobody has to text "where are you?" and your proof-of-delivery record builds itself.'],
              ['clock', 'Your dispatcher plans from real hours', 'Remaining drive time comes straight from your ELD, so you stop being offered a 600-mile run on 3 hours of clock.'],
            ] as [string, string, string][]
          ).map(([ic, t, d]) => (
            <View key={t} style={{ flexDirection: 'row', gap: 11, borderWidth: 1, borderColor: x('line', 'rgba(148,163,184,0.2)'), borderRadius: 14, padding: 12, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC' }}>
              <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(34,197,94,0.14)' }}>
                <Icon name={ic} size={17} color={x('ok', '#16a34a')} sw={2.1} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: w[800], fontSize: 13.76, lineHeight: 20, color: p.ink }}>{t}</Text>
                <Text style={{ fontFamily: w[400], fontSize: 12.8, lineHeight: 19.5, color: ink2 }}>{d}</Text>
              </View>
            </View>
          ))}
          <Text style={{ fontFamily: w[400], fontSize: 12.48, lineHeight: 19, color: x('ink3', '#94a3b8') }}>
            <Text style={{ fontFamily: w[700], color: x('gold', '#d97706') }}>It does not replace posting your availability.</Text> Your ELD knows where the truck is. It cannot know where you want to go next, when you want to be home, or that you are done for the week — so the daily post still decides whether your dispatcher sources for you.
          </Text>
        </View>
      )}

      {active.length ? (
        <View style={{ gap: 10, marginBottom: 12 }}>
          {active.map((r) => {
            const st = stateOf(r);
            const name = STEPS[r.provider] ? STEPS[r.provider].label.replace(/ \(.*\)$/, '') : r.provider;
            const last = r.last_ok_at || r.last_ping_at;
            return (
              <View key={r.provider} style={{ borderWidth: 1, borderColor: st === 'fail' ? 'rgba(239,68,68,0.45)' : x('line', 'rgba(148,163,184,0.2)'), borderRadius: 16, padding: 13, gap: 11, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0B1F3A' }}>
                    <Text style={{ fontFamily: w[800], fontSize: 17, color: '#FFFFFF' }}>{name.slice(0, 1)}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: w[800], fontSize: 14.72, lineHeight: 20, color: p.ink }}>{name}</Text>
                    <Text numberOfLines={1} style={{ fontFamily: w[400], fontSize: 12.16, lineHeight: 17, color: x('ink3', '#94a3b8') }}>{r.org_name || (r.provider === 'generic' ? 'Your own webhook' : 'Read-only connection')}</Text>
                  </View>
                  <Pill state={st} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(
                    [
                      ['Last data', last ? ago(last) : 'None yet'],
                      ['Updates', r.provider === 'generic' ? 'On push' : '5 min'],
                      ['Feeds', r.provider === 'generic' ? 'GPS' : 'GPS + hrs'],
                    ] as [string, string][]
                  ).map(([l, v]) => (
                    <View key={l} style={{ flex: 1, alignItems: 'center', borderWidth: 1, borderColor: x('line', 'rgba(148,163,184,0.2)'), borderRadius: 12, paddingVertical: 9, paddingHorizontal: 6, backgroundColor: dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' }}>
                      <Text numberOfLines={1} style={{ fontFamily: w[700], fontSize: 9.9, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase', color: x('ink3', '#94a3b8') }}>{l}</Text>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: w[800], fontSize: 13.44, lineHeight: 19.5, marginTop: 2, color: p.ink }}>{v}</Text>
                    </View>
                  ))}
                </View>
                {st === 'live' ? null : statusLine(r)}
                {r.provider !== 'generic' ? (
                  <CpBtn size="sm" ghost title="Disconnect" style={{ alignSelf: 'flex-start' }}
                    onPress={() => ask('Disconnect ' + STEPS[r.provider].label + '? LoadBoot stops polling and forgets the token.', 'Disconnect', async () => { await rpc('carrier_eld_disconnect', { p_provider: r.provider }).catch(() => {}); toast('Disconnected.', 'action', STEPS[r.provider].label); paint(); })} />
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ borderTopWidth: 1, borderTopColor: x('line', 'rgba(255,255,255,0.08)'), paddingTop: 10 }}>
        <Text style={{ fontFamily: w[800], fontSize: 13.6, lineHeight: 21, color: p.ink, marginBottom: 8 }}>{active.length ? 'Add or replace a connection' : 'Which ELD do you use?'}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          {(
            [
              ['samsara', 'Samsara'],
              ['motive', 'Motive'],
              ['generic', 'Other'],
            ] as [string, string][]
          ).map(([k, label]) => {
            const on = prov === k;
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityLabel={STEPS[k].label} accessibilityState={{ selected: on }} onPress={() => { setProv(k); setResult(null); setTok(''); }}
                style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 6, borderWidth: 1.5, borderColor: on ? '#0883F7' : x('line', 'rgba(148,163,184,0.25)'), backgroundColor: on ? 'rgba(8,131,247,0.10)' : pressed ? 'rgba(8,131,247,0.06)' : dark ? 'rgba(255,255,255,0.03)' : '#FFFFFF' })}>
                <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#0883F7' : '#0B1F3A' }}>
                  {on ? <Icon name="check" size={16} color="#FFFFFF" sw={3} /> : <Text style={{ fontFamily: w[800], fontSize: 15, color: '#FFFFFF' }}>{label.slice(0, 1)}</Text>}
                </View>
                <Text numberOfLines={1} style={{ fontFamily: on ? w[800] : w[700], fontSize: 12.8, color: on ? '#0883F7' : p.ink }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ marginBottom: 10 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: x('line', 'rgba(148,163,184,0.25)') }}>
            <Text style={{ fontFamily: w[700], fontSize: 13.6, color: x('ink2', '#c9d4e5') }}>{open ? '▾' : '▸'}</Text>
            <Text style={{ flex: 1, fontFamily: w[700], fontSize: 13.6, lineHeight: 21, color: x('ink2', '#c9d4e5') }}>
              {prov === 'generic' ? 'How to set up the webhook (' + S.steps.length + ' steps)' : 'How to get your ' + S.label.replace(/ \(.*\)$/, '') + ' token (' + S.steps.length + ' steps)'}
            </Text>
          </Pressable>
          {open ? (
            <View>
              <View style={{ flexDirection: 'row', gap: 5, marginTop: 8, marginBottom: 6 }}>
                <View style={{ marginTop: 3 }}>
                  <Icon name="shield" size={13} color={p.ink2} />
                </View>
                <RowS style={{ flex: 1, marginTop: 0 }}>{S.who}</RowS>
              </View>
              {S.steps.map((st, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8,131,247,0.14)' }}>
                    <Text style={{ fontFamily: w[800], fontSize: 11.5, color: dark ? '#5fb0ff' : '#0883F7' }}>{i + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, fontFamily: w[400], fontSize: 13.44, lineHeight: 21, color: x('ink2', '#c9d4e5') }}>{st}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {prov === 'generic' ? (
          webhook()
        ) : (
          <View>
            <Text style={{ fontFamily: w[700], fontSize: 11.2, lineHeight: 15, color: x('ink3', '#94a3b8'), marginBottom: 4 }}>{'Your ' + S.label.replace(/ \(.*\)$/, '') + (prov === 'motive' ? ' API key' : ' API token')}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Field value={tok} onChangeText={setTok} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} spellCheck={false} placeholder={S.placeholder} style={{ flex: 1, height: 48 }} />
              <CpBtn size="sm" ghost title={show ? 'Hide' : 'Show'} onPress={() => setShow(!show)} />
            </View>
            <CpBtn title={busy ? 'Asking ' + S.label.replace(/ \(.*\)$/, '') + '…' : 'Test & connect'} disabled={busy} onPress={connect} style={{ alignSelf: 'stretch', marginTop: 10 }} />
            {mine && mine.status === 'active' && mine.has_api_token ? <Text style={[fine, { marginTop: 8 }]}>Pasting a new token replaces the saved one after it passes the test.</Text> : null}
            {result ? <View style={{ marginTop: 8 }}>{result}</View> : null}
            <Text style={[fine, { marginTop: 12 }]}>Read-only. LoadBoot never changes anything in your ELD, never shares the token, and you can disconnect any time. Renting a truck? The ELD inside a rental belongs to the rental company — use your own account, or skip this and keep your dispatcher updated in the group.</Text>
          </View>
        )}
        <View style={{ borderWidth: 1, borderColor: 'rgba(37,211,102,0.38)', borderRadius: 16, padding: 14, marginTop: 12, overflow: 'hidden' }}>
          <Grad colors={['rgba(37,211,102,0.16)', 'rgba(37,211,102,0.03)']} angle={135} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#25D366', boxShadow: '0px 8px 18px -8px rgba(37,211,102,0.9)' }}>
              <Icon name="phone" size={20} color="#FFFFFF" sw={2.1} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: w[800], fontSize: 10.5, letterSpacing: 1.1, color: x('ok', '#16a34a') }}>FREE SETUP HELP</Text>
              <Text style={{ fontFamily: w[800], fontSize: 16, lineHeight: 22, color: p.ink }}>We connect it with you</Text>
            </View>
          </View>
          <Text style={{ fontFamily: w[400], fontSize: 13.12, lineHeight: 20, color: p.ink2, marginTop: 10 }}>Not sure how to get the token? Send one message and we walk you through it on your screen.</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginBottom: 12 }}>
            {(
              [
                ['clock', 'About 10 min'],
                ['check', 'No tech skills'],
                ['zap', 'Usually 1 call'],
              ] as [string, string][]
            ).map(([ic, t]) => (
              <View key={t} style={{ flex: 1, alignItems: 'center', gap: 4, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 4, backgroundColor: 'rgba(37,211,102,0.10)' }}>
                <Icon name={ic} size={15} color={x('ok', '#16a34a')} sw={2.2} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: w[700], fontSize: 11.52, lineHeight: 16, color: p.ink }}>{t}</Text>
              </View>
            ))}
          </View>
          <WaBtn wide title="WhatsApp us — we will guide you" msg="Hi LoadBoot — I want to connect my ELD to LoadBoot but I do not know how to get the API token. Can you guide me step by step?" />
          <Text style={[fine, { marginTop: 9 }]}>Mon–Fri we usually reply within a few minutes; outside those hours, the next morning. Call or WhatsApp +1 (815) 365-1168 — one number for both.</Text>
        </View>
      </View>
    </CpCard>
  );
}
