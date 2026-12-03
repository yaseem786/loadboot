// The live chat's engine — a native copy of app/shared/ui/liveChatCore.js (v6, bl_lc_0475) as the
// carrier portal mounts it (app/shared/ui/chatWidget.js: origin 'carrier', the signed-in session as
// the token) plus app/shared/ui/visitor-key.js. Same RPCs with the same arguments, same polling
// cadence, same storage keys (AsyncStorage instead of localStorage), same wording.
// The web keeps its state in module variables and writes straight into the DOM; here the same
// variables live in this module and the transcript is a list of items the panel draws
// (components/live-chat.tsx). Line numbers in the comments are liveChatCore.js.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { uuid } from 'expo';
import * as Haptics from 'expo-haptics';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { ENV } from './env';
import { supabase } from './supabase';

/** chatWidget.js :16 — the carrier portal's origin (the server accepts website / carrier / partner / agent only) */
export const LC_ORIGIN = 'carrier';
/** the web sends location.pathname as p_page; the carrier portal's is /app/carrier/ */
export const LC_PAGE = '/app/carrier/';

// ---------- storage (localStorage → AsyncStorage, same key names) ----------
const KEYS = ['lb_lc_key', 'lb_lc_conv', 'lb_lc_last', 'lb_lc_opener'] as const;
type Key = (typeof KEYS)[number];
const mem: Partial<Record<Key, string>> = {};
function lsGet(k: Key) {
  return mem[k] ?? null;
}
function lsSet(k: Key, v: string) {
  mem[k] = v;
  AsyncStorage.setItem(k, v).catch(() => {});
}
async function loadStorage() {
  try {
    const rows = await AsyncStorage.multiGet([...KEYS]);
    for (const [k, v] of rows) if (v != null) mem[k as Key] = v;
  } catch {
    // storage unavailable: the chat still works for this run of the app
  }
}

// ---------- visitor key (visitor-key.js) ----------
function validKey(v: unknown): v is string {
  return typeof v === 'string' && v.length >= 16 && v.length <= 64 && v.indexOf('novkey') !== 0;
}
/** 'v' + 48 hex characters from a secure random source; throws when there is none (never the clock) */
function newKey() {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) {
    const bytes = new Uint8Array(24);
    c.getRandomValues(bytes);
    return 'v' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // React Native has no crypto.getRandomValues; Expo's native UUID v4 generator is the secure source here.
  const hex = (uuid.v4() + uuid.v4()).replace(/-/g, '');
  if (hex.length < 48) throw new Error('no secure random source');
  return 'v' + hex.slice(0, 48);
}
function getKey() {
  const previous = lsGet('lb_lc_key');
  if (validKey(previous)) return previous;
  const key = newKey();
  delete mem.lb_lc_conv; // a rotated invalid key cannot resume the previous conversation
  AsyncStorage.removeItem('lb_lc_conv').catch(() => {});
  lsSet('lb_lc_key', key);
  return key;
}

// ---------- what the panel draws ----------
export type Seg = { t: string; b?: boolean; i?: boolean; href?: string };
export type LcHistRow = { id: string; preview?: string | null; unread?: boolean | number | null; last_msg_at?: string | null; status?: string | null };
export type LcItem =
  | { id: number; k: 'day'; text: string }
  | { id: number; k: 'sys'; text: string }
  | {
      id: number;
      k: 'msg';
      sender: 'visitor' | 'bot' | 'staff';
      segs: Seg[];
      group: string;
      /** the "name · role" line above the first bubble of a group */
      who: { dot: string; name: string; tail: string } | null;
      av: { grad: [string, string]; letter: string; staff: boolean } | null;
    }
  | { id: number; k: 'chips'; list: [label: string, send: string][] }
  | { id: number; k: 'contact'; wantName: boolean; wantEmail: boolean; past: boolean }
  | { id: number; k: 'call'; past: boolean }
  | { id: number; k: 'rating'; canEmail: boolean; past: boolean }
  | { id: number; k: 'hist'; list: LcHistRow[] }
  | { id: number; k: 'fdone'; text: string };

export type LcHeader = { title: string; badge: string; sub: string; letter: string; grad: [string, string]; human: boolean; off: boolean };
export type LcState = {
  /** false until the visitor key is ready (the web builds the launcher only then) */
  ready: boolean;
  /** mount() :711 — set when no secure key could be made; the launcher is not shown */
  fatal: string | null;
  open: boolean;
  unread: number;
  items: LcItem[];
  header: LcHeader;
  typing: boolean;
  /** the grey line under the thinking dots, once the wait passes 8 s */
  tlabel: string | null;
  staffTyping: boolean;
  stypeLabel: string;
  /** the yellow "Connection lost" strip */
  net: string | null;
  closedBar: boolean;
  placeholder: string;
  draft: string;
  teaser: Seg[] | null;
};

// SPECIALISTS :136 — the desks the assistant answers from
const SPECIALISTS: Record<string, { name: string; role: string; grad: [string, string]; dot: string }> = {
  general: { name: 'LoadBoot', role: 'Support', grad: ['#1a8ff9', '#0a5fc0'], dot: '#0883F7' },
  billing: { name: 'Sara', role: 'Billing & payments', grad: ['#a78bfa', '#6d28d9'], dot: '#7c3aed' },
  onboarding: { name: 'Omar', role: 'Onboarding & verification', grad: ['#34d399', '#047857'], dot: '#059669' },
  tech: { name: 'Ali', role: 'Technical support', grad: ['#38bdf8', '#0369a1'], dot: '#0ea5e9' },
  sales: { name: 'Maya', role: 'Plans & pricing', grad: ['#fb923c', '#c2410c'], dot: '#FC5305' },
  dispatch: { name: 'Daniel', role: 'Dispatch & loads', grad: ['#fbbf24', '#b45309'], dot: '#d97706' },
};
/** .lbc-hav.human / .lbc-av.staff */
export const HUMAN_GRAD: [string, string] = ['#ff7a33', '#e34a02'];

// ---------- module state (the `var`s at :131–154) ----------
let open = false, convId: string | null = null, vKey: string | null = null, lastId = 0, pollT: ReturnType<typeof setInterval> | null = null, unread = 0, started = false;
let mode = 'bot', botPaused = false, staffName: string | null = null, online = false, awaiting = false, awaitingSince = 0;
let specKey = 'general';
let status = 'open', csat: number | null = null, hasEmail = false, lastSent = { text: '', at: 0 }, lastTyped = 0, typingSent = 0;
let netDown = false, signedIn = false, hello: Hello | null = null, lastDay = '', ratedShown = false;
let items: LcItem[] = [];
let seq = 0;
let teased = false; // sessionStorage 'lb_lc_teased' — once per run of the app
let teaserT: ReturnType<typeof setTimeout> | null = null;
let mountP: Promise<void> | null = null;
let mountedFor: string | null = null;
const busy = new Map<number, boolean>();

type Hello = {
  ok?: boolean; first?: string | null; role?: string | null; total?: number | null; verified?: number | null;
  next?: { status?: string; name?: string; note?: string | null } | null;
  trucks?: number | null; payment_status?: string | null; online?: boolean; staff_name?: string | null;
};
type PollMsg = { id: number; sender: 'visitor' | 'bot' | 'staff'; body: string; at?: string; staff_name?: string | null };
type PollRes = {
  error?: string; mode?: string; bot_paused?: boolean; staff_name?: string | null; online?: boolean; has_email?: boolean;
  csat?: number | null; status?: string; staff_typing?: boolean; messages?: PollMsg[];
};

function spec() {
  return SPECIALISTS[specKey] || SPECIALISTS.general;
}
function headerNow(): LcHeader {
  // setHeader :422
  if (botPaused && staffName) {
    return { title: staffName, badge: 'Team', sub: 'Real person · replies right here', letter: staffName.slice(0, 1).toUpperCase(), grad: HUMAN_GRAD, human: true, off: false };
  }
  const sp = spec();
  return {
    title: sp.name,
    badge: specKey === 'general' ? 'Assistant' : sp.role.split(' ')[0],
    sub: (specKey === 'general' ? 'Instant answers, 24/7' : sp.role) + ' · ' + (online ? (staffName || 'team') + ' online' : 'person one tap away'),
    letter: sp.name.slice(0, 1),
    grad: sp.grad,
    human: false,
    off: !online,
  };
}

let S: LcState = {
  ready: false, fatal: null, open: false, unread: 0, items: [],
  // the markup at :724–726 before the first setHeader()
  header: { title: 'LoadBoot', badge: 'Assistant', sub: 'Instant answers, 24/7 · person one tap away', letter: 'L', grad: SPECIALISTS.general.grad, human: false, off: true },
  typing: false, tlabel: null, staffTyping: false, stypeLabel: 'LoadBoot Team is typing…',
  net: null, closedBar: false, placeholder: 'Type your message…', draft: '', teaser: null,
};
const subs = new Set<() => void>();
function set(patch: Partial<LcState>) {
  S = { ...S, ...patch };
  subs.forEach((f) => f());
}
function subscribe(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
/** the chat's live state; re-renders on every change */
export function useLiveChat() {
  return useSyncExternalStore(subscribe, () => S, () => S);
}
function setItems(next: LcItem[]) {
  items = next;
  set({ items });
}
function push(it: LcItem) {
  setItems([...items, it]);
}
function setHeader() {
  set({ header: headerNow() });
}
function setSpec(k: string, announce: boolean) {
  // :146
  if (!SPECIALISTS[k] || k === specKey) return;
  const prev = specKey;
  specKey = k;
  setHeader();
  if (announce && prev !== 'general') sysLine(spec().name + ' · ' + spec().role + ' is with you now');
}

// ---------- text (linkify :159) ----------
const LINKS = /(https:\/\/\S+)|(\+1 \(\d{3}\) \d{3}-\d{4})|(\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b)/g;
/** The AI may use <b>/<i>/<br>; everything else is plain text. Links, phones and emails become tappable. */
export function richSegs(s: string): Seg[] {
  const out: Seg[] = [];
  let b = false, i = false;
  for (const part of String(s).split(/(<\/?[bi]>|<br\s*\/?>)/)) {
    if (!part) continue;
    if (part === '<b>') b = true;
    else if (part === '</b>') b = false;
    else if (part === '<i>') i = true;
    else if (part === '</i>') i = false;
    else if (/^<br\s*\/?>$/.test(part)) out.push({ t: '\n' });
    else {
      let at = 0;
      LINKS.lastIndex = 0;
      for (let m = LINKS.exec(part); m; m = LINKS.exec(part)) {
        if (m.index > at) out.push({ t: part.slice(at, m.index), b, i });
        const hit = m[0];
        if (m[1]) {
          let label = hit.replace('https://loadboot.com/', '').replace('.html', '').replace(/[-_]/g, ' ') || 'loadboot.com';
          if (hit.indexOf('https://loadboot.com') !== 0) label = hit;
          out.push({ t: label + ' →', b, i, href: hit });
        } else if (m[2]) out.push({ t: hit, b, i, href: 'tel:' + hit.replace(/[^0-9+]/g, '') });
        else out.push({ t: hit, b, i, href: 'mailto:' + hit });
        at = m.index + hit.length;
      }
      if (at < part.length) out.push({ t: part.slice(at), b, i });
    }
  }
  return out;
}

// ---------- server (api :171) ----------
async function getToken() {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}
async function api<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const token = await getToken();
  signedIn = !!token;
  const r = await fetch(ENV.supabaseUrl + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ENV.supabaseKey, Authorization: 'Bearer ' + (token || ENV.supabaseKey) },
    body: JSON.stringify(args),
  });
  let j = await r.json();
  if (!r.ok && j && !j.error) j = { error: j.message || 'request failed' };
  return j as T;
}

function netState(down: boolean) {
  // :185
  if (down === netDown) return;
  netDown = down;
  set({ net: down ? 'Connection lost — reconnecting… your messages are kept.' : null });
}

// Dynamic cards (contact / call-back / chips / rating) belong to the NEWEST message only (:193).
// A card whose field is focused or filled is kept, faded. The web test counts every <select> and the
// rating card's checkbox as "filled", so the call-back card — and the rating card when it has the
// "Email me a copy" box — are always kept faded rather than removed; the same happens here.
function isBusy(it: LcItem) {
  if (it.k === 'call') return true;
  if (it.k === 'rating') return it.canEmail || !!busy.get(it.id);
  return !!busy.get(it.id);
}
function dropStaleCards() {
  const next: LcItem[] = [];
  for (const it of items) {
    if (it.k === 'chips' || it.k === 'hist') continue;
    if (it.k === 'contact' || it.k === 'call' || it.k === 'rating') {
      if (isBusy(it)) next.push(it.past ? it : { ...it, past: true });
      else busy.delete(it.id);
      continue;
    }
    next.push(it);
  }
  setItems(next);
}
/** a card reports whether one of its fields is focused or holds text */
export function lcCardBusy(id: number, on: boolean) {
  busy.set(id, on);
}

function dayLabel(at?: string | null) {
  // :206
  if (!at) return '';
  const d = new Date(at);
  if (isNaN(d.getTime())) return '';
  const t = new Date();
  const y = new Date();
  y.setDate(t.getDate() - 1);
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, t)) return 'Today';
  if (same(d, y)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
/** the right-hand label of a "Previous chats" row (:574) */
export function lcHistLabel(c: LcHistRow) {
  return (c.unread ? '● ' : '') + dayLabel(c.last_msg_at) + (c.status === 'closed' ? ' · closed' : '');
}

function sysLine(text: string) {
  push({ id: ++seq, k: 'sys', text });
}

function addMsg(sender: 'visitor' | 'bot' | 'staff', raw: unknown, meta: { at?: string; staff_name?: string | null } = {}) {
  // :222
  let body = String(raw);
  if (body.indexOf('[[note]]') === 0) return; // internal staff notes never render
  if (body.indexOf('[[sys]]') === 0) {
    dropStaleCards();
    sysLine(body.slice(7).trim());
    return;
  }
  dropStaleCards();
  const dl = dayLabel(meta.at);
  if (dl && dl !== lastDay) {
    lastDay = dl;
    push({ id: ++seq, k: 'day', text: dl });
  }
  const me = sender === 'visitor';
  let chipDef: string | null = null, formDef: string | null = null;
  const cm = body.match(/\[\[chips:([\s\S]*?)\]\]/);
  if (cm) {
    chipDef = cm[1];
    body = body.replace(cm[0], '');
  }
  const fm = body.match(/\[\[form(?::([a-z, ]*))?\]\]/);
  if (fm) {
    formDef = fm[1] || 'name,email';
    body = body.replace(fm[0], '');
  }
  let callForm = false;
  if (body.indexOf('[[callform]]') >= 0) {
    callForm = true;
    body = body.replace('[[callform]]', '');
  }
  const am = body.match(/\[\[as:([a-z]+)\]\]\s*/);
  if (am) {
    body = body.replace(am[0], '');
    if (sender === 'bot') setSpec(am[1], true);
  }
  body = body.replace(/^\s+|\s+$/g, '');
  if (!body) {
    if (chipDef && !me)
      chips(
        chipDef.split('|').map((c): [string, string] => {
          const i = c.indexOf('=');
          return [i > 0 ? c.slice(0, i).trim() : c.trim(), i > 0 ? c.slice(i + 1).trim() : c.trim()];
        }),
      );
    return;
  }
  const sp = spec();
  const staff = meta.staff_name || staffName || '';
  const group = sender + ':' + (sender === 'bot' ? specKey : staff);
  const prev = items[items.length - 1];
  const sameGroup = !!prev && prev.k === 'msg' && prev.group === group;
  const who =
    me || sameGroup
      ? null
      : sender === 'bot'
        ? { dot: sp.dot, name: sp.name, tail: '· ' + sp.role }
        : { dot: '#FC5305', name: meta.staff_name || staffName || 'LoadBoot Team', tail: '· real person' };
  const av = me
    ? null
    : sender === 'bot'
      ? { grad: sp.grad, letter: sp.name.slice(0, 1), staff: false }
      : { grad: HUMAN_GRAD, letter: (meta.staff_name || staffName || 'LB').slice(0, 1).toUpperCase(), staff: true };
  push({ id: ++seq, k: 'msg', sender, segs: richSegs(body), group, who, av });
  if (formDef && !me) contactCard(formDef);
  if (callForm && !me) callCard();
  if (chipDef && !me) {
    const list: [string, string][] = [];
    chipDef.split('|').forEach((c) => {
      const i = c.indexOf('=');
      const label = i > 0 ? c.slice(0, i) : c;
      const send = i > 0 ? c.slice(i + 1) : c;
      if (!label.trim()) return;
      list.push([label.trim(), send.trim()]);
    });
    setItems([...items.filter((it) => it.k !== 'chips'), { id: ++seq, k: 'chips', list }]);
  }
}

function contactCard(formDef: string) {
  // :278 — replaces any contact / rating card already on screen (.lbc-form-dyn)
  setItems([
    ...items.filter((it) => it.k !== 'contact' && it.k !== 'rating'),
    { id: ++seq, k: 'contact', wantName: formDef.indexOf('name') >= 0, wantEmail: formDef.indexOf('email') >= 0, past: false },
  ]);
}
function callCard() {
  // :322
  setItems([...items.filter((it) => it.k !== 'call'), { id: ++seq, k: 'call', past: false }]);
}
// Rating card: shown once when a conversation is closed and not yet rated (:364).
function ratingCard() {
  if (ratedShown || !convId) return;
  ratedShown = true;
  push({ id: ++seq, k: 'rating', canEmail: hasEmail || signedIn, past: false });
}
function removeItem(id: number) {
  busy.delete(id);
  setItems(items.filter((it) => it.id !== id));
}

/** contact card "×" / "Not now" (:291) */
export function lcContactDismiss(id: number) {
  busy.delete(id);
  setItems(items.map((it) => (it.id === id ? { id: ++seq, k: 'fdone', text: 'No problem — back to your questions. 👍' } : it)));
}
/** contact card "✓ Save" (:304); resolves to the message to show, or null when saved */
export async function lcIdentify(id: number, wantEmail: boolean, name: string, email: string): Promise<string | null> {
  const nv = name.trim(), ev = email.trim();
  if (!nv && !ev) return wantEmail ? 'Please enter your email' : 'Please enter your name';
  if (ev && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev)) return "That email doesn't look right";
  try {
    const r = await api<{ error?: string }>('lc_identify', { p_id: convId, p_visitor_key: vKey, p_name: nv || null, p_email: ev || null });
    if (r && r.error) return r.error;
    removeItem(id);
    setTimeout(poll, 300);
    return null;
  } catch {
    return 'Connection hiccup — try again';
  }
}
/** call-back card "📞 Call me" (:347); `when` is null for "right now" */
export async function lcRequestCall(id: number, phone: string, role: string, later: boolean, when: Date | null): Promise<string | null> {
  const pv = phone.replace(/[^0-9+]/g, '');
  if (pv.length < 10) return 'Please enter a valid US phone number';
  let whenIso: string | null = null;
  if (later) {
    if (!when) return 'Pick a date & time, or choose right now';
    whenIso = when.toISOString();
  }
  try {
    const r = await api<{ error?: string }>('lc_chat_request_call', { p_id: convId, p_visitor_key: vKey, p_phone: pv, p_role: role, p_name: null, p_email: null, p_when: whenIso });
    if (r && r.error) return r.error;
    removeItem(id);
    setTimeout(poll, 400);
    return null;
  } catch {
    return 'Connection hiccup — try again';
  }
}
/** rating card "Send rating" (:391) */
export async function lcRate(id: number, score: number, comment: string, emailCopy: boolean): Promise<string | null> {
  if (!score) return 'Tap a star first';
  try {
    const r = await api<{ error?: string; transcript?: boolean }>('lc_rate', { p_id: convId, p_visitor_key: vKey, p_score: score, p_comment: comment.trim() || null, p_email_transcript: !!emailCopy, p_close: false });
    if (r && r.error) return r.error;
    csat = score;
    removeItem(id);
    sysLine(score >= 4 ? 'Thanks for the rating! 🙏' : 'Thanks — a person will look at this chat.');
    if (emailCopy) sysLine(r && r.transcript ? 'Transcript sent to your email.' : 'No email on file for the transcript.');
    return null;
  } catch {
    return 'Connection hiccup — try again';
  }
}
/** rating card "Skip" (:388) */
export function lcRatingSkip(id: number) {
  removeItem(id);
}

// Thinking indicator: stays until a reply lands. After 8 s the label explains the wait; after 75 s
// it stops (the server-side watchdog has handed the chat to a person by then). (:408)
function typing(on: boolean) {
  awaiting = !!on;
  awaitingSince = on ? Date.now() : 0;
  set({ typing: on, tlabel: null, stypeLabel: (staffName || 'LoadBoot Team') + ' is typing…' });
}
function tickTyping() {
  if (!awaiting) return;
  const s = (Date.now() - awaitingSince) / 1000;
  if (s > 75) {
    typing(false);
    return;
  }
  if (s > 8) set({ tlabel: s > 30 ? "Taking longer than usual — if I can't answer, a person is alerted automatically." : 'Still thinking — checking our knowledge base…' });
}

function closedBar(show: boolean) {
  // :436
  set({ closedBar: show, placeholder: show ? 'Type to reopen this conversation…' : 'Type your message…' });
}

// ---------- welcome (:442) ----------
function welcome() {
  if (started) return;
  started = true;
  if (signedIn && hello && hello.ok) {
    const first = hello.first ? ', ' + hello.first : '';
    let msg: string;
    if (hello.role === 'carrier' && hello.total) {
      msg = 'Hi' + first + ' 👋 ' + hello.verified + ' of ' + hello.total + ' verification items are done';
      if (hello.next) {
        const nx = hello.next;
        msg +=
          ' — ' +
          (nx.status === 'rejected' ? '<b>' + nx.name + '</b> was sent back' + (nx.note ? ': ' + nx.note : '') : nx.status === 'pending' ? '<b>' + nx.name + '</b> is with our team for review' : 'next up is <b>' + nx.name + '</b>') +
          '.';
      } else msg += " — you're fully verified. 🎉";
      if (!hello.trucks) msg += ' No truck under Fleet yet.';
      if (hello.payment_status && hello.payment_status !== 'valid') msg += ' Payment setup still open.';
      msg += '\n\nWhat do you need?';
    } else {
      msg = 'Hi' + first + ' 👋 I know your account, so ask me anything about it — or say <b>talk to a person</b>.';
    }
    addMsg('bot', msg);
    chips([
      ['📄 My verification', 'Where do I stand on verification?'],
      ['🚚 Post / find loads', 'How do I post my truck and find loads?'],
      ['💵 Payments', 'When and how do I get paid?'],
      ["🐞 Something's not working", 'Something in the portal is not working for me'],
      ['🙋 Talk to a person', 'I want to talk to a real person'],
    ]);
    return;
  }
  // no session, or lc_hello did not answer: the general greeting
  addMsg('bot', "Hi! 👋 I'm the LoadBoot assistant — instant answers 24/7, and a real person is one tap away. Which one are you?");
  chips([
    ['🚀 Get set up in 5 min', 'Start my 5-minute setup'],
    ["🚚 I'm a carrier", "I'm a carrier"],
    ["🏢 I'm a broker", "I'm a broker"],
    ["📦 I'm a shipper", "I'm a shipper"],
    ['🧑‍✈️ Dispatcher', "I'm a dispatcher"],
    ['📣 Referral partner', "I'm interested in the referral program"],
    ['💰 Just show pricing', 'What does LoadBoot cost?'],
    ['🙋 Talk to a person', 'I want to talk to a real person'],
  ]);
}
function chips(list: [string, string][]) {
  push({ id: ++seq, k: 'chips', list });
}
/** a quick-reply chip was tapped (:269, :483) */
export function lcChip(id: number, send: string) {
  setItems(items.filter((it) => it.id !== id));
  sendText(send.trim());
}

// ---------- send / poll (:490) ----------
export async function sendText(input: string) {
  const text = (input || '').trim();
  if (!text) return;
  if (text === lastSent.text && Date.now() - lastSent.at < 15000) {
    sysLine('Already sent — hang on, the reply is coming.');
    return;
  }
  lastSent = { text, at: Date.now() };
  addMsg('visitor', text, { at: new Date().toISOString() });
  set({ draft: '' });
  if (status === 'closed') {
    closedBar(false);
    status = 'open';
    ratedShown = false;
  }
  if (!botPaused) typing(true);
  try {
    let r: { id?: string; error?: string; human?: boolean } | null;
    if (!convId) {
      r = await api('lc_start', { p_visitor_key: vKey, p_origin: LC_ORIGIN, p_page: LC_PAGE + (hello && hello.ok ? '|hello' : ''), p_name: null, p_email: null, p_body: text });
      if (r && r.id) {
        convId = r.id;
        lsSet('lb_lc_conv', convId);
      }
    } else {
      r = await api('lc_send', { p_id: convId, p_visitor_key: vKey, p_body: text });
    }
    netState(false);
    if (r && r.error) {
      typing(false);
      addMsg('bot', r.error);
      return;
    }
    if (r && r.human) typing(false);
    setTimeout(poll, 500);
  } catch {
    typing(false);
    netState(true);
    addMsg('bot', 'Connection hiccup — your message did not go through. Please try again, or email hello@loadboot.com.');
  }
}

let polling = false;
async function poll(force?: boolean) {
  if (!convId || (polling && force !== true)) return;
  polling = true;
  try {
    const wantTyping = open && Date.now() - lastTyped < 3000 && Date.now() - typingSent > 2500;
    if (wantTyping) typingSent = Date.now();
    const r = await api<PollRes | null>('lc_poll', { p_id: convId, p_visitor_key: vKey, p_after: lastId, p_typing: wantTyping });
    netState(false);
    if (!r || r.error) {
      if (r && r.error === 'not found') {
        convId = null;
        lsSet('lb_lc_conv', '');
      }
      return;
    }
    applyState(r);
    const msgs = r.messages || [];
    let news = false;
    msgs.forEach((m) => {
      if (m.id <= lastId) return;
      lastId = m.id;
      lsSet('lb_lc_last', String(lastId));
      if (m.sender !== 'visitor') {
        addMsg(m.sender, m.body, { at: m.at, staff_name: m.staff_name });
        news = true;
      }
    });
    if (news) typing(false);
    if (!open && news) {
      unread += 1;
      set({ unread });
    }
    if (news && (AppState.currentState !== 'active' || !open)) ping();
    if (status === 'closed' && csat == null && !ratedShown) {
      closedBar(true);
      if (lastId > 0) ratingCard();
    }
  } catch {
    netState(true);
  } finally {
    polling = false;
  }
}
function applyState(r: PollRes) {
  // :538
  if (r.mode) mode = r.mode;
  botPaused = !!r.bot_paused;
  staffName = r.staff_name || staffName;
  online = !!r.online;
  hasEmail = !!r.has_email;
  if (r.csat != null) csat = r.csat;
  const wasClosed = status === 'closed';
  status = r.status || 'open';
  if (status === 'closed' && !wasClosed) typing(false);
  if (status === 'open') closedBar(false);
  set({ staffTyping: !!r.staff_typing });
  if (botPaused) typing(false);
  setHeader();
  schedulePoll();
}

async function restore() {
  // :552
  if (!convId) return;
  try {
    const r = await api<PollRes | null>('lc_poll', { p_id: convId, p_visitor_key: vKey, p_after: 0 });
    if (!r || r.error || !(r.messages || []).length) {
      convId = null;
      return;
    }
    started = true;
    r.messages!.forEach((m) => {
      addMsg(m.sender, m.body, { at: m.at, staff_name: m.staff_name });
      lastId = m.id;
    });
    applyState(r);
    if (status === 'closed') {
      closedBar(true);
      if (csat == null) ratingCard();
    }
  } catch {
    // the next poll tries again
  }
}

/** ⋯ → "🗂 Previous chats" (:564) */
export async function lcShowHistory() {
  try {
    const list = await api<LcHistRow[]>('lc_history', { p_visitor_key: vKey });
    if (!Array.isArray(list)) return;
    dropStaleCards();
    push({ id: ++seq, k: 'hist', list });
  } catch {
    // nothing is shown, as on the web
  }
}
/** the heading of the "Previous chats" box */
export const lcHistTitle = (list: LcHistRow[]) => (list.length ? 'Your previous chats' : 'No previous chats yet');

function clearBody() {
  // :585
  busy.clear();
  items = [];
  lastDay = '';
  ratedShown = false;
  csat = null;
  status = 'open';
  botPaused = false;
  specKey = 'general';
  set({ items });
  typing(false);
  closedBar(false);
  setHeader();
}
/** a row of the "Previous chats" box (:589) */
export function lcOpenConversation(id: string) {
  clearBody();
  convId = id;
  lsSet('lb_lc_conv', id);
  lastId = 0;
  started = true;
  restore();
}
/** "＋ Start a new chat" (:593) */
export function lcNewChat() {
  clearBody();
  convId = null;
  lastId = 0;
  started = false;
  lsSet('lb_lc_conv', '');
  staffName = null;
  setHeader();
  welcome();
}
/** ⋯ → "✓ End chat" (:597) */
export async function lcEndChat() {
  if (!convId) return;
  try {
    const r = await api<{ error?: string } | null>('lc_rate', { p_id: convId, p_visitor_key: vKey, p_score: null, p_comment: null, p_email_transcript: false, p_close: true });
    if (r && !r.error) {
      status = 'closed';
      closedBar(true);
      setTimeout(() => poll(true), 300);
      ratingCard();
    }
  } catch {
    // nothing is shown, as on the web
  }
}
/** ⋯ → "📧 Email me this chat" (:604) */
export async function lcEmailTranscript() {
  if (!convId) return;
  try {
    const r = await api<{ transcript?: boolean } | null>('lc_rate', { p_id: convId, p_visitor_key: vKey, p_score: null, p_comment: null, p_email_transcript: true, p_close: false });
    sysLine(r && r.transcript ? 'Transcript sent to your email.' : 'I need an email first — leave it below.');
    if (!(r && r.transcript)) contactCard('name,email');
  } catch {
    // nothing is shown, as on the web
  }
}
/** ⋯ → "🙋 Talk to a person" (:786) */
export function lcTalkToPerson() {
  sendText('I want to talk to a real person');
}

// Polling cadence: 2 s while a human is on the line or we are waiting for an answer,
// 4 s open and idle, 20 s minimised. Coming back to the app polls immediately. (:616)
function schedulePoll() {
  if (pollT) clearInterval(pollT);
  const ms = !open ? 20000 : botPaused || awaiting || mode === 'human' ? 2000 : 4000;
  pollT = setInterval(() => {
    poll();
    tickTyping();
  }, ms);
}

// ping() :631 is a short beep on the web; the phone gives a short buzz instead.
function ping() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

// ---------- teaser (:639) ----------
// Portals tease only once a session exists. Inside the carrier portal it only promises what the chat can do there.
const OPENERS = [
  "<b>👋 Stuck on something?</b><br>I can see your verification, trucks and payment setup — ask me what's left.",
  '<b>🙋 Need a person?</b><br>Say "talk to a person" — a real LoadBoot teammate joins right here.',
];
function teaser() {
  if (teased) return;
  setTimeout(() => {
    if (open || teased) return;
    getToken()
      .then((tok) => {
        if (!tok || open || teased) return;
        teased = true;
        const oi = (parseInt(lsGet('lb_lc_opener') || '0', 10) || 0) % OPENERS.length;
        lsSet('lb_lc_opener', String(oi + 1));
        set({ teaser: richSegs(OPENERS[oi]) });
        teaserT = setTimeout(() => set({ teaser: null }), 25000);
      })
      .catch(() => {});
  }, 5000);
}
/** the teaser was tapped: it goes away, and unless the tap was on ✕ the chat opens (:672) */
export function lcTeaserTap(onX: boolean) {
  if (teaserT) clearTimeout(teaserT);
  set({ teaser: null });
  if (!onX) toggleLiveChat(true);
}

/** the composer's text; typing also feeds the "visitor is typing" flag sent with the next poll (:795) */
export function lcSetDraft(text: string) {
  lastTyped = Date.now();
  set({ draft: text });
}

/** open / close the panel — the launcher's tap; pass true or false to force it (togglePanel :683) */
export async function toggleLiveChat(force?: boolean) {
  open = force != null ? force : !open;
  set({ open });
  if (open) {
    unread = 0;
    set({ unread });
    if (mountP) await mountP;
    if (!started && !convId) {
      if (!hello) {
        try {
          const h = await api<Hello | null>('lc_hello', { p_visitor_key: vKey });
          if (h && h.ok) {
            hello = h;
            online = !!h.online;
            staffName = h.staff_name || staffName;
            setHeader();
          }
        } catch {
          // the general greeting is shown instead
        }
      }
      welcome();
    }
    poll(true);
  }
  schedulePoll();
}

/**
 * Start the chat engine (mount :704). Call it once the person is signed in; `userId` is their auth id.
 * Safe to call again: the same person changes nothing, a different person starts from a clean panel
 * (the web gets that from the page reload that follows sign-out).
 */
export function mountLiveChat(userId: string | null) {
  if (mountP) {
    if (userId !== mountedFor) {
      mountedFor = userId;
      mountP = mountP.then(async () => {
        if (!vKey) return;
        clearBody();
        hello = null;
        started = false;
        staffName = null;
        online = false;
        lastId = 0;
        unread = 0;
        set({ unread });
        setHeader();
        convId = lsGet('lb_lc_conv') || null;
        await restore();
      });
    }
    return;
  }
  mountedFor = userId;
  mountP = (async () => {
    await loadStorage();
    try {
      vKey = getKey();
    } catch {
      set({ fatal: 'Chat could not start securely. Refresh this page or email hello@loadboot.com.' });
      return;
    }
    convId = lsGet('lb_lc_conv') || null;
    lastId = 0;
    set({ ready: true });
    // document.visibilitychange → the app coming back to the front (:796)
    AppState.addEventListener('change', (st) => {
      if (st === 'active') poll(true);
    });
    teaser();
    schedulePoll();
    await restore();
  })();
}
