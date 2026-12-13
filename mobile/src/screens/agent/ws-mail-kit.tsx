// The company mailbox's engine and its small parts — a native copy of app/shared/dmail.js (bl_dmail_0356/0357), keep in step.
// The web module keeps one mutable state object S and repaints by hand; here the same S lives in a small store (MailStore)
// that the screen reads with useSyncExternalStore, so every RPC, rule, toast and timer reads like the web's own code.
//
// TWO RULES (dmail.js :5-11), unchanged on the phone:
//   1. INBOUND HTML IS HOSTILE. It renders in a WebView with JavaScript OFF, a CSP that blocks every remote fetch until the
//      reader asks for images, and <script>/<meta>/<base>/<link>/<iframe>/<object>/<form>/on* stripped first. Links never
//      navigate inside it: http(s)/mailto/tel go to the phone's own browser / mail / phone app, everything else is dropped.
//   2. OUTGOING HTML IS REBUILT from the web's allow-list (cleanHtml) — in the composer that runs inside our own editor page.
import { useState } from 'react';
import { AppState, Linking, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import WebView from 'react-native-webview';

import { toast } from '@/components/toast';
import {
  dmailAct,
  dmailBootstrap,
  dmailDraftDiscard,
  dmailDraftSave,
  dmailList,
  dmailPoll,
  dmailThread,
  mailFileB64,
  type MailAccount,
  type MailAddr,
  type MailCounts,
  type MailFile,
  type MailMsg,
  type MailRow,
} from '@/lib/agent-mail';
import { w } from '@/theme/cp';

import { useWx } from './kit';

// ---------------------------------------------------------------- line icons: the web's own IC set (dmail.js :15-42)
const IC: Record<string, string> = {
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
  star: 'M12 2L15.1 8.3L22 9.3L17 14.1L18.2 21L12 17.8L5.8 21L7 14.1L2 9.3L8.9 8.3Z',
  send: 'M22 2 11 13M22 2 15 22l-4-9-9-4z',
  draft: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  spam: 'M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9zM12 8v4M12 16h.01',
  trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14zM21 21l-4.3-4.3',
  refresh: 'M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6',
  back: 'M19 12H5M12 19l-7-7 7-7',
  reply: 'm9 14-5-5 5-5M4 9h10a6 6 0 0 1 6 6v4',
  replyall: 'm7 14-5-5 5-5M12 14l-5-5 5-5M7 9h8a6 6 0 0 1 6 6v4',
  forward: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0-6 6v4',
  clip: 'm21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  x: 'M18 6 6 18M6 6l12 12',
  mailopen: 'M21.2 8.4A2 2 0 0 1 22 10v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0zM22 10l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 7l-10 6L2 7',
  restore: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  img: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 7a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM21 15l-5-5L5 21',
  bold: 'M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z',
  italic: 'M19 4h-9M14 20H5M15 4 9 20',
  under: 'M6 4v6a6 6 0 0 0 12 0V4M4 21h16',
  ul: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  ol: 'M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
};
/** ic(name, size, fill) */
export function MIc({ name, size = 18, color, fill }: { name: string; size?: number; color: string; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill || 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={IC[name] || ''} />
    </Svg>
  );
}

// ---------------------------------------------------------------- small helpers (dmail.js :146-190)
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const AVC = ['#0883F7', '#FC5305', '#7c3aed', '#059669', '#db2777', '#0891b2', '#ca8a04', '#4f46e5'];
export const avColor = (s?: string | null) => {
  let n = 0;
  for (const c of String(s || '?')) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return AVC[n % AVC.length];
};
export const nameOf = (m: { from_name?: string | null; from_email?: string | null }) => (m.from_name || '').trim() || (m.from_email || '').split('@')[0] || 'Unknown';
export const fmtSize = (n?: number) => (n && n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB');
/** fmtDate (:151) — the phone's own locale and zone, like the web (not the Eastern rule) */
export function fmtDate(iso: string, long?: boolean) {
  const d = new Date(iso),
    now = new Date();
  if (isNaN(+d)) return '';
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (long) return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ', ' + t;
  if (d.toDateString() === now.toDateString()) return t;
  return d.toLocaleDateString([], d.getFullYear() === now.getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: '2-digit' });
}
export function agoShort(iso?: string | null) {
  if (!iso) return 'never';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 50 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' d ago';
}
export function groupOf(iso: string) {
  const d = new Date(iso),
    n = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(n) - day(d)) / 86400000);
  return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : diff < 7 ? 'This week' : diff < 31 ? 'This month' : 'Older';
}
export const escHtml = (s: unknown) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
/** INBOUND: defence in depth before the WebView (:181) */
export const stripHostile = (html?: string | null) =>
  String(html || '')
    .replace(/<(script|iframe|object|embed|form|link|meta|base)\b[\s\S]*?(<\/\1>|\/?>)/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
export const hasRemote = (html: string) => /<img[^>]+src\s*=\s*["']?https?:/i.test(html || '') || /url\(\s*["']?https?:/i.test(html || '');
/** the browser preview shows HTML mail as words only */
export const htmlToText = (html?: string | null) =>
  String(html || '')
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export const FOLDERS: [string, string, string][] = [
  ['inbox', 'Inbox', 'inbox'],
  ['starred', 'Starred', 'star'],
  ['sent', 'Sent', 'send'],
  ['drafts', 'Drafts', 'draft'],
  ['spam', 'Spam', 'spam'],
  ['trash', 'Trash', 'trash'],
];
export const EMPTY: Record<string, [string, string]> = {
  inbox: ['Inbox zero', 'New email lands here within a minute of arriving.'],
  starred: ['No starred email', 'Star the threads you need to come back to.'],
  sent: ['Nothing sent yet', 'Email you send shows up here.'],
  drafts: ['No drafts', 'Anything you start writing is saved here automatically.'],
  spam: ['No spam', 'Good.'],
  trash: ['Trash is empty', 'Deleted email stays here until it is deleted forever.'],
};
/** renderOff (:220) */
export function offText(reason?: string, msg?: string): [string, string] {
  return (
    (
      {
        no_mailbox: ['No mailbox assigned yet', 'LoadBoot will assign you a company email address. It appears here the moment it is assigned — nothing to set up on your side.'],
        paused: ['Mailbox paused', 'LoadBoot staff have paused this mailbox. Message your coordinator if you need it back.'],
        not_active: ['Mailbox not available', 'Your dispatcher account is not active right now.'],
        error: ['Could not load your mailbox', msg || 'Try again in a moment.'],
      } as Record<string, [string, string]>
    )[reason || ''] || ['Mailbox not available', '']
  );
}

// ---------------------------------------------------------------- the composer's data (compose() :394) — outlives its screen,
// so "Undo" after Send and a failed send reopen it exactly as it was (the web only hides its window)
export type ComposeReq = { draft?: MailMsg; reply?: MailMsg; mode?: string };
let draftSeq = 0;
export class Draft {
  /** stable for the composer's whole life (id changes once the first autosave answers) */
  readonly uid = ++draftSeq;
  id: string | null = null;
  to: MailAddr[] = [];
  cc: MailAddr[] = [];
  bcc: MailAddr[] = [];
  subject = '';
  html = '';
  text = '';
  files: MailFile[] = [];
  replyTo: string | null = null;
  forwardOf: string | null = null;
  quoteHtml = '';
  quoteText = '';
  mode = 'new';
  dirty = false;
  closed = false;
  status = '';
  showQ = false;
  /** the editor page is filled from this once, when it opens */
  initHtml = '';
  private saving: Promise<void> | null = null;
  private saveT: ReturnType<typeof setTimeout> | null = null;
  private subs = new Set<() => void>();
  private ver = 0;
  constructor(
    private store: MailStore,
    o: ComposeReq,
  ) {
    const S = store.S;
    const acc = S.acc as MailAccount;
    const d = o.draft || null,
      src = o.reply || null;
    const mode = d ? (d.draft_meta && d.draft_meta.mode) || 'new' : o.mode || 'new';
    this.mode = mode;
    const me = acc.address;
    const uniq = (l: MailAddr[]) => {
      const seen = new Set<string>();
      return l.filter((x) => x.email && x.email !== me && !seen.has(x.email) && !!seen.add(x.email));
    };
    let subject = d ? d.subject || '' : '';
    if (d) {
      this.id = d.id;
      this.to = (d.to || []).slice();
      this.cc = (d.cc || []).slice();
      this.bcc = (d.bcc || []).slice();
      if (d.draft_meta && d.draft_meta.reply_to) {
        if (mode === 'forward') this.forwardOf = d.draft_meta.reply_to;
        else this.replyTo = d.draft_meta.reply_to;
      }
      this.initHtml = d.html || '';
      this.text = d.text || '';
    }
    const quoteFrom = src || (d && S.msgs ? S.msgs.find((x) => x.id === (d.draft_meta || {}).reply_to) : null);
    if (src) {
      const base = (src.subject || '').replace(/^\s*((re|fwd?|fw):\s*)+/i, '');
      if (mode === 'forward') {
        subject = 'Fwd: ' + base;
        this.forwardOf = src.id;
      } else {
        subject = 'Re: ' + base;
        this.replyTo = src.id;
        const mineMsg = src.from_email === me;
        this.to = uniq(mineMsg ? src.to || [] : [{ email: src.from_email || '', name: src.from_name || '' }]);
        if (mode === 'replyall') this.cc = uniq((src.to || []).concat(src.cc || [])).filter((x) => !this.to.some((t) => t.email === x.email));
      }
    }
    if (quoteFrom) {
      const hdr =
        mode === 'forward'
          ? '---------- Forwarded message ----------<br>From: ' +
            escHtml(nameOf(quoteFrom)) +
            ' &lt;' +
            escHtml(quoteFrom.from_email) +
            '&gt;<br>Date: ' +
            escHtml(fmtDate(quoteFrom.date, true)) +
            '<br>Subject: ' +
            escHtml(quoteFrom.subject || '') +
            '<br>To: ' +
            escHtml((quoteFrom.to || []).map((t) => t.email).join(', ')) +
            '<br><br>'
          : 'On ' + escHtml(fmtDate(quoteFrom.date, true)) + ', ' + escHtml(nameOf(quoteFrom)) + ' &lt;' + escHtml(quoteFrom.from_email) + '&gt; wrote:<br>';
      const qt = (quoteFrom.text || '').slice(0, 20000);
      this.quoteText = qt;
      this.quoteHtml =
        '<div style="color:#6b7280">' +
        hdr +
        '</div><blockquote style="border-left:3px solid #d1d5db;margin:6px 0 0;padding-left:12px;color:#6b7280">' +
        escHtml(qt).replace(/\n/g, '<br>') +
        '</blockquote>';
    }
    this.subject = subject;
    this.showQ = mode === 'forward';
  }
  sub = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };
  version = () => this.ver;
  private emit() {
    this.ver++;
    this.subs.forEach((f) => f());
  }
  set(p: Partial<Pick<Draft, 'to' | 'cc' | 'bcc' | 'subject' | 'html' | 'text' | 'files' | 'showQ'>>, touch = true) {
    Object.assign(this, p);
    if (touch) this.touch();
    else this.emit();
  }
  /** the editor page answered with its first, cleaned content — not a change */
  setBodyQuiet(html: string, text: string) {
    this.html = html;
    this.text = text;
  }
  payload() {
    const acc = this.store.S.acc as MailAccount;
    return {
      id: this.id,
      account: acc.id,
      to: this.to,
      cc: this.cc,
      bcc: this.bcc,
      subject: this.subject,
      html: this.html,
      text: this.text || '',
      reply_to: this.replyTo || this.forwardOf || null,
      mode: this.mode,
    };
  }
  isEmpty() {
    return !this.to.length && !this.cc.length && !this.bcc.length && !this.subject.trim() && !(this.text || '').trim() && !this.files.length;
  }
  touch() {
    this.dirty = true;
    if (this.saveT) clearTimeout(this.saveT);
    this.saveT = setTimeout(() => this.save(), 1800);
    this.status = '';
    this.emit();
  }
  async save() {
    if (this.saveT) clearTimeout(this.saveT);
    if (!this.dirty || this.closed || this.isEmpty()) return;
    this.dirty = false;
    if (this.saving) await this.saving;
    this.saving = (async () => {
      try {
        this.status = 'Saving…';
        this.emit();
        const r = await dmailDraftSave(this.payload());
        if (r && r.error) throw new Error(r.error);
        if (r && r.id) this.id = r.id;
        this.status = 'Draft saved';
      } catch {
        this.status = 'Draft not saved';
        this.dirty = true;
      }
      this.emit();
    })();
    await this.saving;
    this.saving = null;
  }
  remove() {
    this.closed = true;
    if (this.saveT) clearTimeout(this.saveT);
  }
}

// ---------------------------------------------------------------- the store (mountDispatcherMail :195-300)
export type MailS = {
  phase: 'boot' | 'off' | 'on';
  off: [string, string];
  acc: MailAccount | null;
  staff: boolean;
  canDel: boolean;
  folder: string;
  q: string;
  rows: MailRow[];
  more: boolean;
  loading: boolean;
  sel: Set<string>;
  counts: MailCounts;
  open: MailRow | null;
  msgs: MailMsg[] | null;
  lastSync: string | null;
  problem: boolean;
  latest: string | null;
  syncing: boolean;
  /** the one open composer (a phone shows one at a time) */
  draft: Draft | null;
  /** a message waiting out its 5 s "Undo" */
  sending: boolean;
  /** bumped every 30 s so "Synced N min ago" and the date groups stay true */
  tick: number;
};
const fail = (e: any) => toast((e && e.message) || 'Something went wrong');
const idsOf = (rows: MailRow[]) => rows.reduce<string[]>((a, r) => a.concat(r.ids && r.ids.length ? r.ids : [r.id]), []);

export class MailStore {
  S: MailS = {
    phase: 'boot',
    off: ['', ''],
    acc: null,
    staff: false,
    canDel: false,
    folder: 'inbox',
    q: '',
    rows: [],
    more: false,
    loading: true,
    sel: new Set(),
    counts: {},
    open: null,
    msgs: null,
    lastSync: null,
    problem: false,
    latest: null,
    syncing: false,
    draft: null,
    sending: false,
    tick: 0,
  };
  private snapV: MailS = { ...this.S };
  private subs = new Set<() => void>();
  private dead = false;
  private booted = false;
  private pollT: ReturnType<typeof setInterval> | null = null;
  private syncT: ReturnType<typeof setInterval> | null = null;
  private tickT: ReturnType<typeof setInterval> | null = null;
  private active = AppState.currentState === 'active' || AppState.currentState == null;
  private appSub: { remove: () => void } | null = null;
  private cancelSend: (() => void) | null = null;
  private onUnread: (n: number) => void = () => {};
  /** opts.onUnread — the tab badge (called on every count, like the web; the listener ignores repeats) */
  setUnread(f: (n: number) => void) {
    this.onUnread = f;
  }

  sub = (f: () => void) => {
    this.subs.add(f);
    return () => {
      this.subs.delete(f);
    };
  };
  snap = () => this.snapV;
  emit() {
    if (this.dead) return;
    this.snapV = { ...this.S, sel: new Set(this.S.sel) };
    this.subs.forEach((f) => f());
  }
  private unread(n: number) {
    try {
      this.onUnread(n);
    } catch {}
  }

  // ---------- life (boot :211, destroy :502) ----------
  start() {
    this.dead = false;
    this.appSub = AppState.addEventListener('change', (st) => {
      this.active = st === 'active';
    });
    this.tickT = setInterval(() => {
      if (!this.active) return;
      this.S.tick++;
      this.emit();
    }, 30000);
    if (!this.booted) {
      this.booted = true;
      this.boot();
    } else this.arm();
  }
  stop() {
    this.dead = true;
    if (this.pollT) clearInterval(this.pollT);
    if (this.syncT) clearInterval(this.syncT);
    if (this.tickT) clearInterval(this.tickT);
    this.pollT = this.syncT = this.tickT = null;
    if (this.appSub) this.appSub.remove();
    this.appSub = null;
    // like the web's destroy(): a message already waiting out its Undo still goes; an open draft is saved
    if (this.S.draft) this.S.draft.save();
  }
  private arm() {
    if (this.dead || !this.S.acc || this.pollT) return;
    this.pollT = setInterval(() => this.poll(), 20000);
    this.syncT = setInterval(() => {
      if (this.active) this.syncNow(true);
    }, 45000);
  }
  private async boot() {
    const S = this.S;
    try {
      const b = await dmailBootstrap(null);
      if (this.dead) return;
      if (!b || !b.enabled || !b.account) return this.renderOff(b && b.reason);
      S.acc = b.account;
      S.staff = !!b.staff_view;
      S.canDel = !!b.can_delete; // only staff can delete — the server enforces it, this only hides the buttons
      S.counts = b.counts || {};
      S.lastSync = b.account.last_sync_at || null;
      S.problem = !!b.account.sync_problem;
      S.phase = 'on';
      this.emit();
      await this.loadList();
      this.syncNow(true);
      this.arm();
    } catch (e: any) {
      this.renderOff('error', e && e.message);
    }
  }
  private renderOff(reason?: string, msg?: string) {
    this.S.phase = 'off';
    this.S.off = offText(reason, msg);
    this.emit();
    this.unread(0);
  }

  // ---------- data (:226-258) ----------
  async loadList(append?: boolean) {
    const S = this.S;
    if (!S.acc) return;
    if (!append) {
      S.loading = true;
      S.sel.clear();
      this.emit();
    }
    try {
      const before = append && S.rows.length ? S.rows[S.rows.length - 1].date : null;
      const r = await dmailList({ account: S.acc.id, folder: S.folder, q: S.q, before, limit: 40 });
      if (this.dead) return;
      if (r && r.error) throw new Error(r.error);
      const rows = (r && r.rows) || [];
      S.rows = append ? S.rows.concat(rows) : rows;
      S.more = rows.length === 40;
      this.setCounts(r && r.counts);
      S.lastSync = (r && r.last_sync_at) || S.lastSync;
    } catch (e) {
      fail(e);
    }
    S.loading = false;
    this.emit();
  }
  private setCounts(c?: MailCounts) {
    if (!c) return false;
    const prev = this.S.counts.inbox || 0;
    this.S.counts = c;
    this.unread(c.inbox || 0);
    return (c.inbox || 0) > prev;
  }
  async poll() {
    const S = this.S;
    if (this.dead || !this.active || !S.acc) return;
    try {
      const p = await dmailPoll(S.acc.id);
      if (!p || p.error) return;
      const grew = this.setCounts(p.counts);
      S.lastSync = p.last_sync_at || null;
      S.problem = !!p.sync_problem;
      if (p.latest && p.latest !== S.latest) {
        const first = S.latest === null;
        S.latest = p.latest;
        if (!first) {
          if (grew) toast('New email', 'info', 'Inbox');
          if (!S.open && !S.sel.size) await this.quietReload();
        }
      }
      this.emit();
    } catch {}
  }
  async quietReload() {
    const S = this.S;
    if (!S.acc) return;
    try {
      const r = await dmailList({ account: S.acc.id, folder: S.folder, q: S.q, limit: Math.max(40, S.rows.length) });
      if (r && r.rows) {
        S.rows = r.rows;
        this.setCounts(r.counts);
        this.emit();
      }
    } catch {}
  }
  async syncNow(quiet?: boolean) {
    const S = this.S;
    if (S.syncing || !S.acc) return;
    S.syncing = true;
    if (!quiet) this.emit();
    try {
      const r = await dmailAct<{ ok?: boolean; added?: number; error?: string }>({ action: 'sync', account: S.acc.id });
      S.problem = !(r && r.ok);
      if (r && r.ok) S.lastSync = new Date().toISOString();
      if (!quiet || (r && r.added)) await this.quietReload();
      if (!quiet && r && !r.ok) toast('Mail server: ' + (r.error || 'not reachable'));
    } catch (e) {
      if (!quiet) fail(e);
    }
    S.syncing = false;
    this.emit();
  }

  // ---------- actions: optimistic, then the mail server; put it back if that fails (:259-267) ----------
  private async act(body: Record<string, unknown>, local?: () => void) {
    try {
      if (local) local();
      this.emit();
      await dmailAct({ account: (this.S.acc as MailAccount).id, ...body });
      this.poll();
    } catch (e) {
      fail(e);
      await this.quietReload();
    }
  }
  selectedRows() {
    return this.S.rows.filter((r) => this.S.sel.has(r.thread));
  }
  moveRows(rows: MailRow[], to: string, verb: string) {
    const ids = idsOf(rows),
      keys = new Set(rows.map((r) => r.thread));
    this.act({ action: 'move', ids, to }, () => {
      this.S.rows = this.S.rows.filter((r) => !keys.has(r.thread));
      this.S.sel.clear();
      this.S.open = null;
      toast(verb, 'success');
    });
  }
  deleteForever(rows: MailRow[]) {
    const ids = idsOf(rows),
      keys = new Set(rows.map((r) => r.thread));
    this.act({ action: 'delete', ids }, () => {
      this.S.rows = this.S.rows.filter((r) => !keys.has(r.thread));
      this.S.sel.clear();
      this.S.open = null;
      toast('Deleted forever', 'success');
    });
  }
  markRows(rows: MailRow[], seen: boolean) {
    const keys = new Set(rows.map((r) => r.thread));
    this.act({ action: 'mark', ids: idsOf(rows), seen }, () => {
      this.S.rows = this.S.rows.map((r) => (keys.has(r.thread) ? { ...r, unread: !seen } : r));
      this.S.sel.clear();
    });
  }
  starRow(r: MailRow) {
    const on = !r.starred;
    this.act({ action: 'mark', ids: [r.id], starred: on }, () => {
      this.S.rows = this.S.rows.map((x) => (x.thread === r.thread ? { ...x, starred: on } : x));
    });
  }
  async discardDrafts(rows: MailRow[]) {
    try {
      for (const r of rows) await dmailDraftDiscard(r.id);
      toast('Draft discarded', 'success');
    } catch (e) {
      fail(e);
    }
    await this.loadList();
  }

  // ---------- navigation ----------
  setFolder(id: string) {
    this.S.folder = id;
    this.S.q = '';
    this.S.open = null;
    this.loadList();
  }
  setQuery(q: string) {
    this.S.q = q;
    this.S.open = null;
    this.loadList();
  }
  toggleSel(thread: string, on?: boolean) {
    const want = on == null ? !this.S.sel.has(thread) : on;
    if (want) this.S.sel.add(thread);
    else this.S.sel.delete(thread);
    this.emit();
  }
  selectAll(on: boolean) {
    this.S.sel = new Set(on ? this.S.rows.map((r) => r.thread) : []);
    this.emit();
  }
  async openRow(r: MailRow) {
    const S = this.S;
    if (!S.acc) return;
    if (r.folder === 'drafts' && (r.total || 1) <= 1) return this.openDraft(r.id, r.thread);
    S.open = r;
    S.msgs = null;
    this.emit();
    try {
      const t = await dmailThread(S.acc.id, r.thread, S.folder === 'trash' || S.folder === 'spam' ? S.folder : null);
      if (S.open !== r) return;
      if (t && t.error) throw new Error(t.error);
      S.msgs = (t && t.messages) || [];
      let cur = r;
      if (!r.ids || !r.ids.length) {
        const msgs = S.msgs;
        cur = { ...r, ids: msgs.map((m) => m.id), id: r.id || (msgs[msgs.length - 1] || ({} as MailMsg)).id, subject: r.subject || (msgs[0] || ({} as MailMsg)).subject };
        S.open = cur;
      }
      this.emit();
      const unseen = S.msgs.filter((m) => !m.seen && m.folder !== 'drafts').map((m) => m.id);
      if (unseen.length)
        this.act({ action: 'mark', ids: unseen, seen: true }, () => {
          S.rows = S.rows.map((x) => (x.thread === cur.thread ? { ...x, unread: false } : x));
          if (S.open && S.open.thread === cur.thread) S.open = { ...S.open, unread: false };
        });
    } catch (e) {
      fail(e);
      S.open = null;
      this.emit();
    }
  }
  private async openDraft(id: string, thread: string) {
    try {
      const t = await dmailThread((this.S.acc as MailAccount).id, thread, null);
      const d = ((t && t.messages) || []).find((m) => m.id === id);
      if (d) this.compose({ draft: d });
    } catch (e) {
      fail(e);
    }
  }
  closeThread() {
    this.S.open = null;
    this.emit();
  }

  // ---------- compose (:394) ----------
  compose(o: ComposeReq) {
    if (!this.S.acc) return;
    if (this.S.draft || this.S.sending) {
      toast('Finish or close a draft first');
      return;
    }
    this.S.draft = new Draft(this, o);
    this.emit();
  }
  private afterClose() {
    if (this.S.folder === 'drafts' && !this.S.open) this.loadList();
    else this.poll();
  }
  async closeDraft(d: Draft) {
    await d.save();
    d.remove();
    if (this.S.draft === d) this.S.draft = null;
    this.emit();
    this.afterClose();
  }
  async discardDraft(d: Draft) {
    const id = d.id;
    d.remove();
    if (this.S.draft === d) this.S.draft = null;
    this.emit();
    if (id) {
      try {
        await dmailDraftDiscard(id);
      } catch {}
    }
    toast('Draft discarded', 'success');
    this.afterClose();
  }
  /** send() after its checks (:452): saved, the composer hidden, 5 s to undo, then the mail server */
  async send(d: Draft) {
    const S = this.S;
    await d.save();
    const acc = S.acc as MailAccount;
    const body: Record<string, unknown> = {
      action: 'send',
      account: acc.id,
      to: d.to,
      cc: d.cc,
      bcc: d.bcc,
      subject: d.subject,
      html: d.html,
      draft_id: d.id,
      reply_to: d.replyTo,
      forward_of: d.forwardOf,
      quote_html: d.quoteHtml || '',
    };
    const files = d.files.slice();
    let cancelled = false;
    S.draft = null;
    S.sending = true;
    this.emit();
    const t = setTimeout(async () => {
      if (cancelled) return;
      this.cancelSend = null;
      try {
        body.attachments = await Promise.all(files.map(async (f) => ({ name: f.name, type: f.type, b64: await mailFileB64(f) })));
        await dmailAct(body);
        d.remove();
        S.sending = false;
        this.emit();
        toast('Message sent', 'success');
        if (S.open) this.openRow(S.open);
        else this.quietReload();
        this.poll();
      } catch (e: any) {
        S.sending = false;
        if (!this.dead) S.draft = d;
        this.emit();
        toast('Not sent — ' + ((e && e.message) || 'try again'));
      }
    }, 5000);
    this.cancelSend = () => {
      cancelled = true;
      clearTimeout(t);
      this.cancelSend = null;
    };
    this.undo = () => {
      if (!this.cancelSend) return;
      this.cancelSend();
      S.sending = false;
      S.draft = d;
      this.emit();
    };
  }
  undo: () => void = () => {};
}

// ---------------------------------------------------------------- inbound HTML: script-less WebView (fillBody :352)
const CSP = (remote: boolean) => "default-src 'none'; style-src 'unsafe-inline'; img-src data: https://loadboot.com" + (remote ? ' https: http:' : '') + '; font-src data:';
const page = (body: string, csp: string, css: string) =>
  '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
  csp +
  '"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
  css +
  '</style></head><body>' +
  body +
  '</body></html>';
const MAIL_CSS =
  'html,body{margin:0}body{padding:16px;font:14px/1.55 Arial,Helvetica,sans-serif;color:#1f2937;overflow-wrap:anywhere;background:#fff}img{max-width:100%;height:auto}table{max-width:100%}blockquote{border-left:3px solid #d1d5db;margin:8px 0;padding-left:12px;color:#6b7280}a{color:#0a6fd6}';
/** a tap on a link leaves the app: http(s)/mailto/tel only, nothing else ever loads in the frame */
const onNav = (e: { url: string }) => {
  const u = String(e.url || '');
  if (u === 'about:blank') return true;
  if (/^(https?:|mailto:|tel:)/i.test(u)) Linking.openURL(u).catch(() => {});
  return false;
};
const LOCKED = {
  javaScriptEnabled: false,
  originWhitelist: ['*'],
  onShouldStartLoadWithRequest: onNav,
  setSupportMultipleWindows: false,
  javaScriptCanOpenWindowsAutomatically: false,
  allowFileAccess: false,
  allowFileAccessFromFileURLs: false,
  allowUniversalAccessFromFileURLs: false,
  domStorageEnabled: false,
  thirdPartyCookiesEnabled: false,
  sharedCookiesEnabled: false,
  incognito: true,
  saveFormDataDisabled: true,
  allowsLinkPreview: false,
  dataDetectorTypes: 'none' as const,
  textZoom: 100,
  mediaPlaybackRequiresUserAction: true,
  allowsInlineMediaPlayback: false,
};
/** a first guess at the mail's height (JS is off, so the page cannot be measured): words + pictures, capped */
const guessH = (html: string, max: number) => {
  const words = htmlToText(html).length;
  const imgs = (html.match(/<img\b/gi) || []).length;
  return Math.round(Math.min(max, Math.max(140, 40 + (words / 42) * 22 + imgs * 160)));
};

export function MailBody({ html, text }: { html?: string | null; text?: string | null }) {
  const { x } = useWx();
  const { height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const [remote, setRemote] = useState(false);
  const [full, setFull] = useState(false);
  const safe = stripHostile(html);
  if (Platform.OS === 'web')
    return (
      <Text selectable style={{ fontFamily: w[400], fontSize: 14.4, lineHeight: 22, color: x.ink }}>
        {htmlToText(safe) || text || '(empty message)'}
      </Text>
    );
  const src = { html: page(safe, CSP(remote), MAIL_CSS), baseUrl: 'about:blank' };
  const h = guessH(safe, height * 0.62);
  const img = hasRemote(safe) && !remote;
  return (
    <View style={{ gap: 10 }}>
      {img ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            paddingVertical: 9,
            paddingHorizontal: 12,
            borderRadius: 12,
            backgroundColor: 'rgba(8,131,247,0.12)',
            borderWidth: 1,
            borderColor: 'rgba(8,131,247,0.35)',
          }}
        >
          <MIc name="img" size={14} color={x.link} />
          <Text style={{ flex: 1, minWidth: 150, fontFamily: w[400], fontSize: 13.2, lineHeight: 18, color: x.ink }}>Images are hidden to protect your privacy.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRemote(true)}
            style={{ minHeight: 36, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 14, backgroundColor: '#0883F7' }}
          >
            <Text style={{ fontFamily: w[800], fontSize: 13, color: '#FFFFFF' }}>Show images</Text>
          </Pressable>
        </View>
      ) : null}
      {/* mail HTML assumes a white page: a light card in both themes, like Gmail */}
      <View style={{ height: h, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: x.line }}>
        <WebView key={remote ? 'r' : 'n'} {...LOCKED} source={src} nestedScrollEnabled style={{ flex: 1, backgroundColor: '#FFFFFF' }} />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => setFull(true)}
        hitSlop={6}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36 }}
      >
        <MIc name="expand" size={14} color={x.link} />
        <Text style={{ fontFamily: w[700], fontSize: 13, color: x.link }}>Open full screen</Text>
      </Pressable>
      {full ? (
        <Modal visible animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={() => setFull(false)}>
          <View style={{ flex: 1, backgroundColor: '#FFFFFF', paddingTop: ins.top, paddingBottom: ins.bottom }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, height: 52, borderBottomWidth: 1, borderBottomColor: '#E3E8EF' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={() => setFull(false)}
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <MIc name="back" size={20} color="#10223B" />
              </Pressable>
              <Text style={{ fontFamily: w[800], fontSize: 15, color: '#10223B' }}>Email content</Text>
            </View>
            <WebView {...LOCKED} source={src} style={{ flex: 1, backgroundColor: '#FFFFFF' }} />
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

/** sigFrame (:184) — the company signature (staff/system brand HTML): shown as-is, script-less, only the LoadBoot logo may load */
export function SigView({ html }: { html: string }) {
  const { x } = useWx();
  if (Platform.OS === 'web')
    return (
      <Text style={{ fontFamily: w[400], fontSize: 13, lineHeight: 19, color: x.ink2 }} numberOfLines={8}>
        {htmlToText(stripHostile(html))}
      </Text>
    );
  const src = {
    html: page(
      stripHostile(html),
      "default-src 'none'; style-src 'unsafe-inline'; img-src https://loadboot.com data:",
      'html,body{margin:0}body{padding:12px 14px;font:13px Arial,sans-serif;color:#1f2937;background:#fff}',
    ),
    baseUrl: 'about:blank',
  };
  return (
    <View style={{ height: 120, borderRadius: 10, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
      <WebView {...LOCKED} source={src} nestedScrollEnabled style={{ flex: 1, backgroundColor: '#FFFFFF' }} />
    </View>
  );
}
