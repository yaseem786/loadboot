// The dispatcher's phone (bl_dial_0351) — the native copy of app/shared/dialer.js: the server calls, the formatting, and
// one state store + every action of createDialer(). The UI (screens/agent/dialer*.tsx) only draws this state; the
// voice engine is the web's Telnyx SDK in a hidden WebView (lib/agent-dialer-engine.ts). Nothing here decides access:
// the server does (dialer_* RPCs + the telnyx-token edge function); the Telnyx API key never reaches the app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { stagingBlockNumber } from '@/lib/agent-staging-guard';
import { createAudioPlayer, requestRecordingPermissionsAsync, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { toast as appToast } from '@/components/toast';
import { introLastText } from '@/lib/agent-ws';
import { rpc } from '@/lib/carrier';
import { ENV } from '@/lib/env';
import { askPush, pushState, PUSH_OK } from '@/lib/push';
import { supabase } from '@/lib/supabase';

import { engineCall, engineSend, onEngine, type CallInfo, type EngineEvent } from './agent-dialer-engine';

export { introLastText };
export const IS_WEB = Platform.OS === 'web';
export const toast = (m: string) => appToast(m);

// ---------------------------------------------------------------- server calls (app/shared/api.js :661-664, :1707-1842)
async function fnError(error: any, fallback: string) {
  let msg = (error && error.message) || fallback;
  try {
    const j = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null;
    if (j && j.error) msg = j.error;
  } catch {}
  return new Error(msg);
}
async function fn<T = any>(name: string, body: unknown, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body: body ?? {} });
  if (error) throw await fnError(error, fallback);
  return data as T;
}
/** POST an edge function and get its bytes (the web's Blob paths: telnyx-recording, telnyx-wa-media) */
export async function fnBytes(name: string, body: unknown, fallback: string): Promise<{ buf: ArrayBuffer; type: string }> {
  const { data: s } = await supabase.auth.getSession();
  const r = await fetch(ENV.supabaseUrl + '/functions/v1/' + name, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + ((s.session && s.session.access_token) || '') },
    body: JSON.stringify(body),
  });
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || ct.includes('application/json')) {
    let m = fallback;
    try {
      m = (await r.json()).error || m;
    } catch {}
    throw new Error(m);
  }
  return { buf: await r.arrayBuffer(), type: ct.split(';')[0] };
}
/** bytes → a playable / shareable uri (a cache file on a phone, a blob: URL in the browser preview) */
export function bytesUri(buf: ArrayBuffer, name: string, type: string): string {
  if (IS_WEB) return URL.createObjectURL(new Blob([buf], { type }));
  const f = new File(Paths.cache, name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120) || 'file');
  f.create({ overwrite: true });
  f.write(new Uint8Array(buf));
  return f.uri;
}

export const dialerBootstrap = () => rpc<any>('dialer_bootstrap', {});
export const dialerHeartbeat = () => rpc<any>('dialer_heartbeat', {});
export const dialerForwardSet = (number: string) => rpc<any>('dialer_forward_set', { p_number: number ?? '' });
export const dialerWaAlertSet = (number: string, on = true) => rpc<any>('dialer_wa_alert_set', { p_number: number ?? '', p_on: on });
export const dialerLookup = (number: string) => rpc<any>('dialer_lookup', { p_number: number });
export const dialerCallStart = (p: Record<string, unknown>) => rpc<any>('dialer_call_start', { p: p ?? {} });
export const dialerCallUpdate = (id: string, p: Record<string, unknown>) => rpc<any>('dialer_call_update', { p_id: id, p: p ?? {} });
export const dialerCallTag = (id: string, p: Record<string, unknown>) => rpc<any>('dialer_call_tag', { p_id: id, p: p ?? {} });
export const dialerCallbackSet = (id: string, status: string) => rpc<any>('dialer_callback_set', { p_id: id, p_status: status });
export const dialerHistory = (limit: number, before: string | null, q: string | null) =>
  rpc<any>('dialer_history', { p_limit: limit ?? 50, p_before: before ?? null, p_q: q ?? null });
export const dialerToken = () => fn<any>('telnyx-token', {}, 'Could not reach the phone service');
export async function dialerClaimWaiting() {
  const { data, error } = await supabase.functions.invoke('telnyx-token', { body: { claim: true } });
  if (error) return { claimed: false };
  return (data as any) || { claimed: false };
}
export const dialerRecordingBytes = (callId: string) => fnBytes('telnyx-recording', { call_id: callId }, 'Recording not available');
export const dialerSmsThreads = () => rpc<any>('dialer_sms_threads', {});
export const dialerSmsThread = (number: string, before?: string | null) => rpc<any>('dialer_sms_thread', { p_number: number, p_before: before ?? null });
export const dialerSmsSend = (to: string, body: string, o?: { thread_id?: string | null; reply_to?: string | null }) =>
  stagingBlockNumber(to)
    ? Promise.reject(new Error(stagingBlockNumber(to) as string))
    : fn<any>('telnyx-sms', { to, body, thread_id: (o && o.thread_id) || null, reply_to: (o && o.reply_to) || null }, 'Could not send that text');
export const dialerSmsClaim = (id: string) => rpc<any>('dialer_sms_claim', { p_id: id });
export const dialerSmsConsentState = (number: string) => rpc<any>('dialer_sms_consent_state', { p: { number } });
export const dialerSmsConsentRecord = (p: Record<string, unknown>) => rpc<any>('dialer_sms_consent_record', { p: p ?? {} });
export const dispatcherCallFieldsRequest = (callId: string) => rpc<any>('dispatcher_call_fields_request', { p_call: callId });
export const dispatcherCallFields = (callId: string) => rpc<any>('dispatcher_call_fields', { p_call: callId });
export const dispatcherCallFieldApply = (candidateId: string, action: string, value: string | null) =>
  rpc<any>('dispatcher_call_field_apply', { p_candidate: candidateId, p_action: action, p_value: value ?? null });

// ---------------------------------------------------------------- formatting (dialer.js :64-92)
export const ET = 'America/New_York';
const LIVE = ['new', 'trying', 'requesting', 'recovering', 'ringing', 'answering', 'early', 'active', 'held'];
export const OUTCOMES: [string, string][] = [
  ['booked', 'Booked'],
  ['quoted', 'Quoted'],
  ['load gone', 'Load gone'],
  ['rate too low', 'Rate too low'],
  ['no new MC', 'No new MC'],
  ['setup pending', 'Setup pending'],
  ['voicemail left', 'Left voicemail'],
  ['check call', 'Check call / driver update'],
  ['no answer', 'No answer'],
  ['wrong number', 'Wrong number'],
  ['other', 'Other'],
];
export const CALLBACKS: [string, string][] = [
  ['', 'No'],
  ['15', '15 min'],
  ['60', '1 hour'],
  ['180', '3 hours'],
  ['1440', 'Tomorrow'],
];
export const STAT: Record<string, string> = {
  missed: 'Missed',
  voicemail: 'Voicemail',
  forwarded: 'Went to Riley',
  busy: 'Busy',
  no_answer: 'No answer',
  canceled: 'Canceled',
  failed: 'Failed',
};
export const SMS_TPL = [
  'Hi, this is LoadBoot dispatch following up on our call.',
  'Please send the rate confirmation when you can. Thank you!',
  'Can you share the pickup number and address?',
  'Driver is on the way — I will send an ETA shortly.',
  'Delivered. Please confirm and send the signed POD. Thank you!',
];
export const digits = (s: unknown) => String(s || '').replace(/[^0-9]/g, '');
export function pretty(n: unknown) {
  const d = digits(n);
  const k = d.length === 11 && d[0] === '1' ? d.slice(1) : d;
  if (k.length === 10) return '(' + k.slice(0, 3) + ') ' + k.slice(3, 6) + '-' + k.slice(6);
  return String(n || '');
}
export function prettyTyping(v: string) {
  const plus = String(v).trim()[0] === '+';
  let d = digits(v);
  if (plus && d[0] !== '1') return '+' + d;
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  if (d.length > 10) return (plus ? '+' : '') + d;
  if (d.length <= 3) return d;
  if (d.length <= 6) return '(' + d.slice(0, 3) + ') ' + d.slice(3);
  return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
}
export const mmss = (s: unknown) => {
  const n = Math.max(0, Math.round(Number(s || 0)));
  const m = Math.floor(n / 60);
  return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : String(m)) + ':' + String(n % 60).padStart(2, '0');
};
export const talk = (s: unknown) => {
  const n = Number(s || 0);
  if (n < 60) return n + 's';
  const m = Math.round(n / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
};
export const ago = (v: unknown) => {
  if (!v) return '';
  const m = Math.round((Date.now() - new Date(String(v)).getTime()) / 60000);
  if (m < 1) return 'now';
  if (m < 60) return m + 'm';
  const x = Math.round(m / 60);
  if (x < 24) return x + 'h';
  return new Date(String(v)).toLocaleDateString('en-US', { timeZone: ET, month: 'short', day: 'numeric' });
};
export const whenET = (v: unknown) => new Date(String(v)).toLocaleString('en-US', { timeZone: ET, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
export const initial = (name: unknown, num: unknown) => {
  const s = String(name || '').trim();
  return s ? s[0].toUpperCase() : digits(num).slice(-2) || '#';
};
export const nowMs = () => Date.now();
export const DTMF: Record<string, number[]> = {
  1: [697, 1209],
  2: [697, 1336],
  3: [697, 1477],
  4: [770, 1209],
  5: [770, 1336],
  6: [770, 1477],
  7: [852, 1209],
  8: [852, 1336],
  9: [852, 1477],
  '*': [941, 1209],
  0: [941, 1336],
  '#': [941, 1477],
};

// ---- the branded text, exactly as the server sends it (app_private.sms_compose), and its segment count (dialer.js :896-912)
const GSM = /^[ -~\n\r@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¤¡ÄÖÑÜ§¿äöñüà€]*$/;
export function smsFinal(draft: string, thread: any) {
  const c = (thread && thread.compose) || { prefix: 'LoadBoot: ', suffix: ' Reply STOP to opt out.', first: false };
  const d = (draft || '').trim();
  const pre = /^\s*loadboot\b/i.test(d) ? '' : c.prefix || 'LoadBoot: ';
  const sfx = c.suffix || '';
  const has = c.first ? sfx && d.includes(sfx.trim()) : /reply\s+stop/i.test(d);
  return { pre, body: d, suf: has ? '' : sfx, first: !!c.first };
}
export function smsSegments(text: string) {
  const gsm = GSM.test(text);
  const len = gsm ? text.replace(/[\^{}\\[\]~|€]/g, 'xx').length : text.length;
  const one = gsm ? 160 : 70,
    many = gsm ? 153 : 67;
  const n = len <= one ? 1 : Math.ceil(len / many);
  return { n, len, gsm, cap: n === 1 ? one : many * n };
}

// ---------------------------------------------------------------- state
export type Ctx = { contact_name?: string; broker_contact_id?: string; booking_id?: string; load_id?: string; source?: string; reason?: string; reason_note?: string };
export type Call = {
  id: string | null;
  dir: 'in' | 'out';
  state: string;
  number: string;
  name: string;
  row: any;
  since: number | null;
  note: string;
  muted: boolean;
  held: boolean;
  pad: boolean;
  ctx?: Ctx;
  match?: any;
  byMe?: boolean;
  ids?: CallInfo['ids'];
};
export type Conn = 'idle' | 'connecting' | 'ready' | 'offline' | 'error' | 'elsewhere' | 'terms';
export type DState = {
  boot: any;
  open: boolean;
  tab: string;
  conn: Conn;
  connMsg: string;
  number: string;
  look: any;
  call: Call | null;
  wrap: any;
  terms: any;
  termsTick: boolean;
  termsBusy: boolean;
  history: any[] | null;
  histQ: string;
  micId: string;
  mics: { deviceId: string; label: string }[];
  micsOk: boolean | null;
  showSettings: boolean;
  showGuide: boolean;
  guideAuto: boolean;
  guideSeen: boolean;
  pushOn: boolean | null;
  ask: any;
  cf: any;
  playing: { id: string; paused: boolean } | null;
  sms: any;
  smsTo: string | null;
  smsName: string;
  smsThread: any;
  smsDraft: string;
  smsBusy: boolean;
  smsConsent: any;
  smsConsentBusy: boolean;
  smsConsentMethod: string;
  smsEvidence: string;
  smsReply: any;
  smsErr: string | null;
  chan: 'sms' | 'wa';
  wa: any;
  waId: string | null;
  waThread: any;
  waDraft: string;
  waBusy: boolean;
  waTpl: string | null;
  waVars: string[];
  waReply: any;
  waPend: any;
};
export const S: DState = {
  boot: null,
  open: false,
  tab: 'keypad',
  conn: 'idle',
  connMsg: '',
  number: '',
  look: null,
  call: null,
  wrap: null,
  terms: null,
  termsTick: false,
  termsBusy: false,
  history: null,
  histQ: '',
  micId: '',
  mics: [],
  micsOk: null,
  showSettings: false,
  showGuide: false,
  guideAuto: false,
  guideSeen: true,
  pushOn: null,
  ask: null,
  cf: null,
  playing: null,
  sms: null,
  smsTo: null,
  smsName: '',
  smsThread: null,
  smsDraft: '',
  smsBusy: false,
  smsConsent: null,
  smsConsentBusy: false,
  smsConsentMethod: 'verbal',
  smsEvidence: '',
  smsReply: null,
  smsErr: null,
  chan: 'sms',
  wa: null,
  waId: null,
  waThread: null,
  waDraft: '',
  waBusy: false,
  waTpl: null,
  waVars: [],
  waReply: null,
  waPend: null,
};
const fresh = { ...S };
let snap: DState = { ...S };
const listeners = new Set<() => void>();
/** paint(): the web rebuilt the dock; here the UI gets a new snapshot (a new top-level object every time) */
export function emit() {
  // bl_dial_0461 — first time the phone opens with a line and no call: show the guide once (per device)
  const b = S.boot;
  if (b && b.line && S.open && S.conn !== 'terms' && !S.call && !S.wrap && !S.cf && !S.guideAuto) {
    S.guideAuto = true;
    if (!S.guideSeen) S.showGuide = true;
  }
  snap = { ...S };
  listeners.forEach((f) => f());
}
export const dialerSubscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export const dialerSnapshot = () => snap;

// ---------------------------------------------------------------- data
let waLoad: (quiet: boolean) => void = () => {};
/** the WhatsApp module hands in its inbox loader (refresh() reloads it, as the web's waPanel.load(true)) */
export const setWaLoader = (f: (quiet: boolean) => void) => {
  waLoad = f;
};
export async function refresh() {
  try {
    const b = await dialerBootstrap();
    if (b && !b.error) S.boot = b;
  } catch {}
  try {
    const t = await dialerSmsThreads();
    if (t && !t.error) S.sms = t;
  } catch {}
  waLoad(true);
  emit();
}
let histBusy = false;
export async function loadHistory() {
  if (histBusy) return;
  histBusy = true;
  try {
    const r = await dialerHistory(80, null, S.histQ || null);
    S.history = Array.isArray(r) ? r : r && Array.isArray(r.calls) ? r.calls : [];
  } catch {
    S.history = S.history || [];
  } finally {
    histBusy = false;
  }
  emit();
}

// ---------------------------------------------------------------- the line (dialer.js connect :287-325)
let hbTimer: ReturnType<typeof setInterval> | null = null,
  retry = 0,
  retryTimer: ReturnType<typeof setTimeout> | null = null,
  logged = false,
  mounted = false;
const MIC_MSG = 'Microphone blocked — allow it for LoadBoot in your phone settings, then try again.';

export async function connect(force?: boolean) {
  if (!mounted || IS_WEB || !S.boot || !S.boot.enabled || !S.boot.line) return;
  if (logged && !force) return;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  // bl_dial_0362: the line does not connect until the current Phone Terms are accepted (the server refuses the token too)
  if (!S.terms || !S.terms.accepted) {
    await loadTerms();
    if (S.terms && S.terms.required && !S.terms.accepted) {
      teardown();
      S.conn = 'terms';
      S.open = true;
      emit();
      return;
    }
  }
  S.conn = 'connecting';
  S.connMsg = '';
  emit();
  try {
    // the WebView asks the OS for nothing: the app holds RECORD_AUDIO / the iPhone microphone grant first
    const pm = await requestRecordingPermissionsAsync();
    if (!pm.granted) {
      S.conn = 'error';
      S.connMsg = MIC_MSG;
      emit();
      return;
    }
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true, shouldPlayInBackground: true });
    } catch {}
    const t = await dialerToken();
    if (!t || !t.token) throw new Error((t && t.error) || 'Could not get a phone token.');
    logged = true;
    engineSend({ c: 'login', token: t.token });
  } catch (e: any) {
    if (/terms not accepted/i.test(String((e && e.message) || e))) {
      S.terms = null;
      await loadTerms();
      if (S.terms && !S.terms.accepted) {
        S.conn = 'terms';
        S.open = true;
        emit();
        return;
      }
    }
    S.conn = 'error';
    S.connMsg = String((e && e.message) || e);
    emit();
    scheduleRetry();
  }
}
async function loadTerms() {
  try {
    const { data } = await supabase.rpc('dialer_terms_status');
    if (data && (data as any).ok) S.terms = data;
  } catch {}
}
export async function acceptTerms() {
  if (!S.terms || !S.termsTick || S.termsBusy) return;
  S.termsBusy = true;
  emit();
  try {
    const dev = ('LoadBoot native · ' + Platform.OS + ' ' + String(Platform.Version)).slice(0, 300);
    const { data, error } = await supabase.rpc('dialer_terms_accept', { p_version: S.terms.version, p_device: dev });
    const d = data as any;
    if (error || !d || d.error) {
      toast((d && d.error) || 'Could not save your acceptance — try again.');
      if (d && d.version) {
        S.terms = null;
        await loadTerms();
      }
    } else {
      S.terms.accepted = true;
      S.terms.accepted_at = d.accepted_at;
      S.conn = 'idle';
      S.termsBusy = false;
      emit();
      connect(true);
      return;
    }
  } catch {
    toast('Could not save your acceptance — try again.');
  }
  S.termsBusy = false;
  emit();
}
function teardown() {
  if (logged) engineSend({ c: 'logout' });
  logged = false;
}
function scheduleRetry() {
  if (retryTimer || (S.call && LIVE.includes(S.call.state)) || !mounted) return;
  const wait = Math.min(30000, 2000 * Math.pow(2, retry++));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connect(true);
  }, wait);
}
function heartbeat() {
  if (hbTimer) clearInterval(hbTimer);
  const beat = () => {
    if (S.conn === 'ready') dialerHeartbeat().catch(() => {});
  };
  beat();
  hbTimer = setInterval(beat, 60000);
}

// ---------------------------------------------------------------- engine events (dialer.js onNotification :358-385)
function report(state: string, extra?: Record<string, unknown>) {
  const c = S.call;
  if (!c || !c.row || !c.row.id) return;
  dialerCallUpdate(c.row.id, Object.assign({ state }, c.ids || {}, extra || {})).catch(() => {});
}
const ring = (on: boolean) => engineSend({ c: 'ring', on });
function wakeOn() {
  if (!IS_WEB) activateKeepAwakeAsync('lbd-call').catch(() => {});
}
function wakeOff() {
  if (!IS_WEB)
    try {
      deactivateKeepAwake('lbd-call');
    } catch {}
}
/** the app is in the background when a call rings: a local notification, the web's Notification('Incoming call — LoadBoot') */
function notifyIncoming(num: string) {
  if (IS_WEB || AppState.currentState === 'active') return;
  Notifications.scheduleNotificationAsync({ content: { title: 'Incoming call — LoadBoot', body: pretty(num) || 'Unknown caller' }, trigger: null }).catch(() => {});
}
async function onCallInfo(ci: CallInfo) {
  const st = ci.state;
  // ---- a new inbound call
  if (!S.call && ci.direction === 'inbound' && st === 'ringing') {
    const num = ci.remote || '';
    S.call = { id: ci.id, dir: 'in', state: 'ringing', number: num, name: '', row: null, since: null, note: '', muted: false, held: false, pad: false, ids: ci.ids };
    S.open = true;
    ring(true);
    notifyIncoming(num);
    emit();
    try {
      const b = await dialerBootstrap();
      if (b && !b.error) {
        S.boot = b;
        const row = (b.calls || []).find((x: any) => x.direction === 'inbound' && ['ringing', 'active'].includes(x.status));
        if (row && S.call && S.call.id === ci.id) {
          S.call.row = row;
          S.call.name = row.contact_name || '';
          if (!S.call.number) S.call.number = row.number;
        }
      }
    } catch {}
    if (S.call && !S.call.name && S.call.number) {
      try {
        const l = await dialerLookup(S.call.number);
        if (S.call && l && l.match) S.call.name = l.match.contact_name || '';
      } catch {}
    }
    emit();
    return;
  }
  if (S.call && !S.call.id && S.call.dir === 'out' && ci.direction !== 'inbound') S.call.id = ci.id; // events can fire before newCall() returns
  if (!S.call || S.call.id !== ci.id) {
    if (S.call && ci.direction === 'inbound' && st === 'ringing') engineSend({ c: 'hangup', id: ci.id }); // busy: the second call is declined → voicemail
    return;
  }
  const c = S.call;
  c.state = st;
  c.ids = ci.ids;
  if (st === 'early' || (st === 'ringing' && c.dir === 'out')) report('ringing');
  if (st === 'active') {
    ring(false);
    if (!c.since) {
      c.since = Date.now();
      report('active');
      wakeOn();
    }
    c.held = false;
  }
  if (st === 'held') c.held = true;
  if (st === 'hangup' || st === 'destroy' || st === 'purge') {
    finish(ci);
    return;
  }
  emit();
}
function finish(ci: CallInfo | null) {
  const c = S.call;
  if (!c) return;
  ring(false);
  wakeOff();
  report('hangup', { cause: ci && ci.cause, sip_code: ci && ci.sipCode, by_me: !!c.byMe });
  const answered = !!c.since;
  const dur = answered ? Math.round((Date.now() - (c.since || 0)) / 1000) : 0;
  S.call = null;
  if (c.row && c.row.id && (answered || c.dir === 'out')) {
    S.wrap = {
      org: c.row && c.row.carrier_org_id,
      id: c.row.id,
      number: c.number,
      name: c.name,
      dur,
      answered,
      dir: c.dir,
      outcome: answered ? '' : c.dir === 'out' ? 'no answer' : '',
      note: c.note || '',
      known: !!(c.row.broker_contact_id || (c.ctx && c.ctx.broker_contact_id) || (c.match && ['carrier', 'driver'].includes(c.match.kind))),
      broker: '',
      rep: '',
      save: false,
      cb: '',
    };
    S.open = true;
  }
  emit();
  refresh();
  if (S.conn !== 'ready') scheduleRetry();
}
function endLocal() {
  ring(false);
  wakeOff();
  if (S.call) {
    report('hangup', { cause: 'client_error' });
    S.call = null;
  }
  emit();
}
function onEvent(e: EngineEvent) {
  if (e.t === 'ready') {
    retry = 0;
    S.conn = 'ready';
    S.connMsg = '';
    heartbeat();
    emit();
    // came here from an "Incoming call" push? a caller may still be ringing for us — take the call now (bl_dial_0351c)
    if (!S.call)
      dialerClaimWaiting()
        .then((r: any) => {
          if (r && r.claimed) {
            S.open = true;
            emit();
          }
        })
        .catch(() => {});
  } else if (e.t === 'error') {
    S.connMsg = e.msg || 'Phone service error';
    if (S.conn !== 'ready') S.conn = 'error';
    emit();
    if (e.load) {
      logged = false;
      scheduleRetry();
    }
  } else if (e.t === 'close') {
    S.conn = 'offline';
    emit();
    scheduleRetry();
  } else if (e.t === 'gone') {
    logged = false;
    if (S.call) endLocal();
    S.conn = 'offline';
    emit();
    scheduleRetry();
  } else if (e.t === 'mediaError') {
    S.connMsg = MIC_MSG;
    endLocal();
  } else if (e.t === 'answerErr') toast('Could not answer: ' + e.msg);
  else if (e.t === 'call') onCallInfo(e.call);
  else if (e.t === 'devices') {
    S.micsOk = e.ok && e.mics.length > 0;
    S.mics = e.mics;
    if (!S.micsOk) console.log('[dialer] this WebView lists no microphones (enumerateDevices) — the Microphone choice is hidden');
    emit();
  }
}

// ---------------------------------------------------------------- actions (dialer.js dial :430-469 and the rest)
export async function dial(number: string, ctx?: Ctx) {
  const blocked = stagingBlockNumber(number); // staging: test numbers only
  if (blocked) {
    toast(blocked);
    return;
  }
  ctx = ctx || {};
  if (IS_WEB) {
    toast('Calls work in the LoadBoot app on your phone.');
    return;
  }
  if (S.call) {
    toast('Finish the current call first.');
    S.open = true;
    emit();
    return;
  }
  if (!S.boot || !S.boot.enabled) {
    toast('The phone is not available on your account yet.');
    return;
  }
  if (S.conn !== 'ready') {
    S.open = true;
    emit();
    toast(S.conn === 'elsewhere' ? 'The phone is active in another tab.' : 'Phone is still connecting — try again in a moment.');
    if (S.conn !== 'connecting' && S.conn !== 'elsewhere') connect(true);
    return;
  }
  // bl_disp_0555 — a call to one of MY carriers needs a reason: one intro call, then urgent only (the server decides)
  if (!ctx.reason) {
    let l = S.look && S.look.e164 && digits(S.look.e164) === digits(number) ? S.look : null;
    if (!l) {
      try {
        l = await dialerLookup(number);
      } catch {
        l = null;
      }
    }
    const cc = l && l.carrier_call;
    if (cc && !cc.callback_ok) {
      S.ask = { number, ctx, cc, reason: cc.intro_done ? '' : 'intro', note: '' };
      S.open = true;
      S.showSettings = false;
      emit();
      return;
    }
  }
  engineSend({ c: 'tone', f: [], ms: 1 }); // wakes the page's audio context, as the web's audioCtx() on a click
  S.open = true;
  S.wrap = null;
  S.call = { id: null, dir: 'out', state: 'new', number, name: ctx.contact_name || '', row: null, since: null, note: '', muted: false, held: false, pad: false, ctx };
  emit();
  let r: any;
  try {
    r = await dialerCallStart(Object.assign({ to: number, source: ctx.source || 'keypad' }, ctx));
  } catch (e: any) {
    r = { error: String((e && e.message) || e) };
  }
  if (!r || r.error) {
    S.call = null;
    S.connMsg = '';
    if (r && r.code === 'reason_required' && r.carrier_call)
      S.ask = { number, ctx: Object.assign({}, ctx, { reason: '', reason_note: '' }), cc: r.carrier_call, reason: '', note: '' };
    emit();
    toast((r && r.error) || 'Could not start the call.');
    return;
  }
  if (!S.call) return;
  const call = S.call;
  call.row = { id: r.id, broker_contact_id: r.match && r.match.broker_contact_id };
  call.number = r.to;
  call.name = r.contact_name || call.name;
  call.match = r.match || {};
  try {
    const o: Record<string, unknown> = {
      destinationNumber: r.to,
      callerNumber: r.from,
      callerName: 'LoadBoot',
      clientState: r.client_state,
      audio: true,
      video: false,
      remoteElement: 'lbd-remote',
    };
    if (S.micId) o.micId = S.micId;
    if (stagingBlockNumber(r.to)) throw new Error(stagingBlockNumber(r.to) as string);
    const id = await engineCall(o);
    if (S.call !== call) {
      engineSend({ c: 'hangup', id }); // hung up while the call was being placed
      return;
    }
    call.id = id;
    S.number = '';
    S.look = null;
  } catch (e: any) {
    if (S.call === call) {
      report('hangup', { cause: 'newCall_failed' });
      S.call = null;
      toast('Could not place the call: ' + ((e && e.message) || e));
    }
  }
  emit();
}
export function answer() {
  const c = S.call;
  if (!c || !c.id) return;
  ring(false);
  engineSend({ c: 'answer', id: c.id, micId: S.micId || undefined });
}
export function hangup() {
  const c = S.call;
  if (!c) return;
  c.byMe = true;
  ring(false);
  if (c.id) engineSend({ c: 'hangup', id: c.id });
  else {
    S.call = null;
    emit();
  }
}
/** the WebView plays the call through the phone's normal call audio; a web page cannot pick the output (setSinkId) */
export function toggleSpeaker() {
  toast('The LoadBoot phone cannot switch to the loudspeaker in the app yet. Use the phone’s volume keys, or a headset.');
}
export function toggleMute() {
  const c = S.call;
  if (!c || !c.id) return;
  engineSend({ c: 'mute', id: c.id, on: !c.muted });
  c.muted = !c.muted;
  emit();
}
export function toggleHold() {
  const c = S.call;
  if (!c || !c.id) return;
  engineSend({ c: 'hold', id: c.id, on: !c.held });
  c.held = !c.held;
  emit();
}
export function togglePad() {
  if (!S.call) return;
  S.call.pad = !S.call.pad;
  emit();
}
export function setNote(v: string) {
  if (S.call) S.call.note = v;
}
export function press(k: string) {
  engineSend({ c: 'tone', f: DTMF[k] || [941, 1336], ms: 110 });
  if (S.call && S.call.id && S.call.state === 'active') {
    engineSend({ c: 'dtmf', id: S.call.id, d: String(k) });
    return;
  }
  setNumber(S.number + k);
}
let lookSeq = 0;
export function setNumber(v: string) {
  S.number = String(v)
    .replace(/[^0-9+*#]/g, '')
    .slice(0, 18);
  const seq = ++lookSeq;
  if (digits(S.number).length < 10) {
    S.look = null;
    emit();
    return;
  }
  emit();
  dialerLookup(S.number)
    .then((l) => {
      if (seq === lookSeq) {
        S.look = l;
        emit();
      }
    })
    .catch(() => {});
}
/** the Call button: ≥10 digits, not blocked, line ready (paintCallBtn) */
export const canCall = (s: DState) => digits(s.number).length >= 10 && !(s.look && s.look.blocked) && s.conn === 'ready';

export function patch(p: Partial<DState>) {
  Object.assign(S, p);
  emit();
}
export function patchWrap(p: Record<string, unknown>) {
  if (S.wrap) Object.assign(S.wrap, p);
  emit();
}
export function tagRow(c: any) {
  S.wrap = {
    org: c.carrier_org_id,
    id: c.id,
    number: c.number,
    name: c.contact_name,
    dur: c.duration_sec,
    answered: true,
    dir: c.direction,
    outcome: '',
    note: c.note || '',
    known: !!c.broker_contact_id || ['carrier', 'driver'].includes(c.contact_kind),
    broker: '',
    rep: '',
    save: false,
    cb: '',
  };
  emit();
}
export async function saveWrap(skip: boolean) {
  const w = S.wrap;
  if (!w) return;
  S.wrap = null;
  emit();
  if (skip && !w.note && !w.outcome) return;
  const p: Record<string, unknown> = { outcome: w.outcome || null, note: w.note || '' };
  if (w.save && w.broker.trim()) {
    p.save_broker = true;
    p.broker = w.broker.trim();
    p.rep = w.rep.trim();
  }
  if (w.cb) p.callback_at = new Date(Date.now() + Number(w.cb) * 60000).toISOString();
  try {
    const r = await dialerCallTag(w.id, p);
    if (r && r.error) toast(r.error);
    else toast('Call saved');
  } catch {
    toast('Could not save the call note.');
  }
  refresh();
  if (w.org && !skip && (w.note || '').trim()) cfOpen(w.id, true); // bl_fill_0535 — carrier call with a note → "From this call"
}
/** "Why this call?" → Call */
export function askGo() {
  const a = S.ask;
  if (!a) return;
  if (!a.reason) {
    toast('Pick a reason for this call.');
    return;
  }
  const ctx = Object.assign({}, a.ctx || {}, { reason: a.reason, reason_note: (a.note || '').trim() });
  S.ask = null;
  dial(a.number, ctx);
}

// ---------------------------------------------------------------- bl_fill_0535 — "From this call" (dialer.js :519-600)
let cfTimer: ReturnType<typeof setTimeout> | null = null;
export async function cfOpen(callId: string, requestFirst: boolean) {
  if (cfTimer) clearTimeout(cfTimer);
  S.cf = { id: callId, data: null, busy: false, err: '', edit: {}, chk: {} };
  S.open = true;
  S.showSettings = false;
  emit();
  if (requestFirst) await cfRequest();
  cfLoad();
}
export function cfClose() {
  if (cfTimer) clearTimeout(cfTimer);
  S.cf = null;
  S.tab = 'recent';
  S.history = null;
  emit();
}
export async function cfRequest() {
  const c = S.cf;
  if (!c) return;
  c.busy = true;
  c.err = '';
  emit();
  try {
    const r = await dispatcherCallFieldsRequest(c.id);
    if (!r || r.error) throw new Error((r && r.error) || 'could not start');
  } catch (e: any) {
    c.err = (e && e.message) || String(e);
  }
  c.busy = false;
  emit();
}
export async function cfLoad() {
  const c = S.cf;
  if (!c) return;
  try {
    const d = await dispatcherCallFields(c.id);
    if (S.cf !== c) return;
    if (!d || d.error) c.err = (d && d.error) || 'could not load';
    else {
      c.data = d;
      if (!c.busy) c.err = '';
    }
  } catch (e: any) {
    c.err = (e && e.message) || String(e);
  }
  emit();
  const j = c.data && c.data.job;
  if (cfTimer) clearTimeout(cfTimer);
  if (j && (j.status === 'queued' || j.status === 'running'))
    cfTimer = setTimeout(() => {
      if (S.cf === c) cfLoad();
    }, 3000);
}
export async function cfApply(k: any, action: string, value?: string | null) {
  const c = S.cf;
  if (!c) return;
  try {
    const r = await dispatcherCallFieldApply(k.id, action, value == null ? null : String(value));
    if (!r || r.error) throw new Error((r && (r.message || r.error)) || 'failed');
    k.status = r.status;
    if (r.status === 'saved' && r.value != null) {
      k.value = r.value;
      k.value_text = Array.isArray(r.value) ? r.value.join(', ') : String(r.value);
    }
    toast(r.status === 'saved' ? k.label + ' saved' : r.status === 'suggested' ? k.label + ' — suggested; the carrier confirms it' : 'Skipped');
  } catch (e: any) {
    toast((e && e.message) || 'Could not save.');
  }
  delete c.edit[k.id];
  delete c.chk[k.id];
  emit();
}

// ---------------------------------------------------------------- recordings: one at a time (dialer.js :1027-1045)
let player: AudioPlayer | null = null;
let playUri = '';
let playSub: { remove: () => void } | null = null;
export const isPlaying = (s: DState, id: string) => !!(s.playing && s.playing.id === id && !s.playing.paused);
function stopPlaying() {
  try {
    if (playSub) playSub.remove();
    if (player) player.remove();
    if (IS_WEB && playUri) URL.revokeObjectURL(playUri);
  } catch {}
  player = null;
  playSub = null;
  playUri = '';
  S.playing = null;
}
export async function playRecording(callId: string) {
  if (S.playing && S.playing.id === callId && player) {
    if (S.playing.paused) player.play();
    else player.pause();
    S.playing.paused = !S.playing.paused;
    emit();
    return;
  }
  stopPlaying();
  emit();
  try {
    const { buf } = await dialerRecordingBytes(callId);
    stopPlaying(); // another row may have been tapped while this one was loading
    playUri = bytesUri(buf, 'rec-' + callId + '.mp3', 'audio/mpeg');
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
    } catch {}
    const p = createAudioPlayer({ uri: playUri });
    player = p;
    playSub = p.addListener('playbackStatusUpdate', (st: any) => {
      if (st && st.didJustFinish && player === p) {
        stopPlaying();
        emit();
      }
    });
    S.playing = { id: callId, paused: false };
    p.play();
  } catch {
    toast('Recording is not ready yet — try again in a minute.');
  }
  emit();
}

// ---------------------------------------------------------------- texts (dialer.js :745-956)
let smsTimer: ReturnType<typeof setInterval> | null = null;
export function closeThread() {
  if (smsTimer) {
    clearInterval(smsTimer);
    smsTimer = null;
  }
  S.smsTo = null;
  S.smsThread = null;
  S.smsErr = null;
  S.smsReply = null;
}
export async function loadThread(quiet: boolean) {
  if (!S.smsTo) return;
  try {
    const t = await dialerSmsThread(S.smsTo);
    if (!t || !S.smsTo) return;
    if (t.error) {
      S.smsErr = t.error;
      S.smsThread = null;
      if (!quiet) emit();
      return;
    }
    S.smsErr = null;
    const sig = (x: any) => (x && x.messages ? x.messages.map((m: any) => m.id + m.status).join() : '');
    const changed = sig(t) !== sig(S.smsThread);
    S.smsThread = t;
    if (!quiet || changed) emit();
    if (quiet && changed)
      dialerSmsThreads()
        .then((r) => {
          if (r && !r.error) {
            S.sms = r;
            emit();
          }
        })
        .catch(() => {});
  } catch {}
}
export function openThread(number: string, name: string) {
  closeThread();
  S.tab = 'texts';
  S.chan = 'sms';
  S.open = true;
  S.showSettings = false;
  S.smsTo = number;
  S.smsName = name || '';
  S.smsThread = null;
  S.smsDraft = '';
  // bl_dial_0390 — before a composer is shown at all, find out whether this number ever agreed to texts
  S.smsConsent = null;
  S.smsConsentMethod = 'verbal';
  S.smsEvidence = '';
  dialerSmsConsentState(number)
    .then((r) => {
      if (S.smsTo === number) {
        S.smsConsent = r || null;
        emit();
      }
    })
    .catch(() => {});
  emit();
  loadThread(false);
  smsTimer = setInterval(() => {
    if (S.open && S.tab === 'texts' && S.smsTo && AppState.currentState === 'active') loadThread(true);
  }, 8000);
}
export async function claimSms(id: string) {
  let r: any;
  try {
    r = await dialerSmsClaim(id);
  } catch (e: any) {
    r = { error: e && e.message };
  }
  if (!r || r.error) {
    toast((r && r.error) || 'Could not take that conversation.');
    return;
  }
  try {
    const t = await dialerSmsThreads();
    if (t && !t.error) S.sms = t;
  } catch {}
  if (S.smsTo) loadThread(false);
  else emit();
}
export async function saveConsent() {
  if (S.smsConsentBusy || !S.smsTo) return;
  const ev = (S.smsEvidence || '').trim();
  if (!ev) {
    toast(S.smsConsentMethod === 'verbal' ? 'Say which call they agreed on.' : 'Quote what their greeting or site actually says.');
    return;
  }
  S.smsConsentBusy = true;
  emit();
  try {
    const r = await dialerSmsConsentRecord({ number: S.smsTo, method: S.smsConsentMethod, evidence: ev, contact_name: S.smsName || null });
    if (r && r.ok) {
      S.smsEvidence = '';
      S.smsConsent = await dialerSmsConsentState(S.smsTo).catch(() => null);
    } else toast((r && r.error) || 'Could not record that.');
  } catch (e: any) {
    toast((e && e.message) || 'Could not record that.');
  }
  S.smsConsentBusy = false;
  emit();
}
export async function sendText() {
  const body = (S.smsDraft || '').trim();
  if (!body || S.smsBusy || !S.smsTo) return;
  const t = S.smsThread;
  S.smsBusy = true;
  emit();
  try {
    const r = await dialerSmsSend(S.smsTo, body, { thread_id: t && t.thread ? t.thread.id : null, reply_to: S.smsReply ? S.smsReply.id : null });
    if (r && r.ok) {
      S.smsDraft = '';
      S.smsReply = null;
    } else {
      toast((r && r.error) || 'Could not send that text.');
      if (r && r.needs_consent) S.smsConsent = await dialerSmsConsentState(S.smsTo).catch(() => S.smsConsent);
    }
  } catch (e: any) {
    toast((e && e.message) || 'Could not send that text.');
  }
  S.smsBusy = false;
  await loadThread(false);
}
export async function copyText(t: string) {
  try {
    await Clipboard.setStringAsync(t);
    toast('Copied');
  } catch {
    toast('Could not copy');
  }
}

// ---------------------------------------------------------------- callbacks, settings (dialer.js :1010-1110)
export async function callbackDone(id: string) {
  await dialerCallbackSet(id, 'done').catch(() => {});
  refresh();
}
export function callbackCall(b: any) {
  dialerCallbackSet(b.id, 'done').catch(() => {});
  dial(b.number, { source: 'callback', contact_name: b.contact_name || '' });
}
export function waAlert(s: DState) {
  return s.boot && s.boot.line && s.boot.line.wa_alert;
}
export function waAlertLine(s: DState) {
  const w = waAlert(s);
  if (!w) return 'Incoming and missed calls are sent to your WhatsApp, even when you are signed out.';
  if (w.mode === 'off') return 'WhatsApp call alerts are switched off for everyone right now.';
  if (w.off) return 'OFF — you get no WhatsApp message for calls.';
  if (!w.number) return 'No WhatsApp number yet — add yours below (with the country code).';
  return (
    'ON — ' +
    w.number +
    (w.mode === 'always' ? ' gets a message for every incoming call' : ' gets a message when a call rings while you are not in LoadBoot') +
    ', and one for every missed call (with Riley’s summary when she answered).'
  );
}
export async function saveWaAlert(v: string, on: boolean) {
  try {
    const r = await dialerWaAlertSet(v, on);
    if (r && r.ok) {
      if (S.boot && S.boot.line) S.boot.line.wa_alert = r.wa_alert;
      const w = r.wa_alert || {};
      toast(!on ? 'WhatsApp call alerts are off.' : w.number ? 'Call alerts go to ' + w.number + ' on WhatsApp.' : 'Saved — but there is no usable number yet.');
      emit();
    } else toast((r && r.error) || 'Could not save that number.');
  } catch (err: any) {
    toast((err && err.message) || 'Could not save that number.');
  }
}
export async function saveForward(v: string) {
  try {
    const r = await dialerForwardSet(v);
    if (r && r.ok) {
      if (S.boot && S.boot.line) S.boot.line.forward_number = r.forward_number;
      toast(r.forward_number ? 'Unanswered calls will ring ' + r.forward_number + '.' : 'Mobile forwarding is off.');
      emit();
    } else toast((r && r.error) || 'Could not save that number.');
  } catch (err: any) {
    toast((err && err.message) || 'Could not save that number.');
  }
}
export function setMic(id: string) {
  S.micId = id;
  AsyncStorage.setItem('lbd_mic', id).catch(() => {});
  emit();
}
/** settings opened: list the microphones (if the WebView has them) and read this phone's push state */
export function openSettings() {
  S.showSettings = !S.showSettings;
  S.showGuide = false;
  emit();
  if (!S.showSettings) return;
  engineSend({ c: 'devices' });
  readPush();
}
function readPush() {
  pushState()
    .then((v) => {
      S.pushOn = v === 'on';
      emit();
    })
    .catch(() => {
      S.pushOn = false;
      emit();
    });
}
export const pushSupported = () => PUSH_OK;
let noPush = false;
export const pushNagOff = () => noPush;
/** "Turn on call alerts": the app's own push registration (lib/push.ts) — the web's enablePush('Dispatcher phone') */
export async function enableAlerts(fromNote: boolean) {
  const st = await askPush().catch(() => 'none' as const);
  if (st === 'on') {
    S.pushOn = true;
    toast(fromNote ? 'Call alerts are on.' : 'Call alerts are on for this device.');
  } else {
    if (fromNote) noPush = true;
    toast('Could not turn on alerts.');
  }
  emit();
}
export async function copyMyNumber() {
  const n = S.boot && S.boot.line && S.boot.line.number;
  if (!n) return;
  try {
    await Clipboard.setStringAsync(n);
    toast('Number copied — give this to brokers and load boards.');
  } catch {}
}
export async function markGuideSeen() {
  S.guideSeen = true;
  AsyncStorage.setItem('lbd_guide_seen_v1', '1').catch(() => {});
}
export function reconnect() {
  S.showSettings = false;
  emit();
  retry = 0;
  connect(true);
}

// ---------------------------------------------------------------- lifecycle (dialer.js boot :1163-1170)
let offEngine: (() => void) | null = null,
  refreshTimer: ReturnType<typeof setInterval> | null = null,
  appSub: { remove: () => void } | null = null,
  authSub: { unsubscribe: () => void } | null = null;
/** DialerDock mounts → the phone starts (idempotent). Unmount (workspace gone / sign-out) → everything stops. */
export function dialerStart() {
  if (mounted) return;
  mounted = true;
  offEngine = onEngine(onEvent);
  Promise.all([AsyncStorage.getItem('lbd_mic'), AsyncStorage.getItem('lbd_guide_seen_v1')])
    .then(([m, g]) => {
      S.micId = m || '';
      S.guideSeen = g === '1';
    })
    .catch(() => {})
    .then(async () => {
      await refresh();
      if (S.boot && S.boot.enabled && S.boot.line) {
        connect(false);
        readPush();
      }
    });
  refreshTimer = setInterval(() => {
    if (!S.call && AppState.currentState === 'active') refresh();
  }, 45000);
  appSub = AppState.addEventListener('change', (st) => {
    if (st !== 'active') return;
    if (S.call && S.call.since) wakeOn();
    if (!S.call) {
      refresh();
      if (S.boot && S.boot.enabled && S.boot.line && S.conn !== 'ready' && S.conn !== 'connecting' && S.conn !== 'elsewhere') {
        retry = 0;
        connect(true);
      }
    }
  });
  const { data } = supabase.auth.onAuthStateChange((ev) => {
    if (ev === 'SIGNED_OUT') {
      teardown();
      S.boot = null;
      emit();
    }
  });
  authSub = data.subscription;
}
export function dialerStop() {
  if (!mounted) return;
  mounted = false;
  if (S.call && S.call.id) engineSend({ c: 'hangup', id: S.call.id });
  teardown();
  ring(false);
  wakeOff();
  stopPlaying();
  closeThread();
  [hbTimer, refreshTimer].forEach((t) => t && clearInterval(t));
  if (retryTimer) clearTimeout(retryTimer);
  if (cfTimer) clearTimeout(cfTimer);
  hbTimer = refreshTimer = null;
  retryTimer = cfTimer = null;
  if (offEngine) offEngine();
  if (appSub) appSub.remove();
  if (authSub) authSub.unsubscribe();
  offEngine = appSub = authSub = null;
  Object.assign(S, fresh, { history: null, mics: [] });
  emit();
}

// ---------------------------------------------------------------- the lead's surface (window.LBDialer)
/** window.LBDialer.call(number, ctx) — every tel: tap in the workspace comes here when dialerAvailable() */
export function dialerCall(number: string, ctx?: { contact_name?: string; broker_contact_id?: string; booking_id?: string; load_id?: string; source?: string }) {
  const c: Ctx = { source: 'click', contact_name: '', broker_contact_id: '', booking_id: '', load_id: '', ...(ctx || {}) };
  dial(number, c);
}
/** the LoadBoot phone is on for this dispatcher and a line is assigned (the web intercepts tel: only then) */
export function dialerAvailable(): boolean {
  return mounted && !IS_WEB && !!(S.boot && S.boot.enabled && S.boot.line);
}
export function dialerOpen() {
  S.open = true;
  emit();
}
/** window.__lbBusy — a call, wrap-up or "From this call" is open (OTA updates and sign-out should wait) */
export function dialerBusy(): boolean {
  return !!(S.call || S.wrap || S.cf);
}
/** a live call is up (the web blocked leaving the page; the app warns before sign-out) */
export function dialerLiveCall(): boolean {
  return !!(S.call && LIVE.includes(S.call.state));
}
