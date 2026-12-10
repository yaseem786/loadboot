// mailbox.js — Command Center Mailbox, Gmail edition (bl_mail_0335 → bl_mail_0488 → bl_mail_0489 → bl_mail_0577).
//
// bl_mail_0577 — WORK QUEUE (owner design, 30 Oct 2026, "Amazon jaisa"). Every conversation from a person has an owner,
// a status (open → waiting → done) and a reply deadline from its urgency, counted in business hours (server-side,
// app_private.mail_settings). The rail gets a Work queue: Needs reply (soonest deadline first), Assigned to me, Late,
// Waiting on them, Done. Rows show who sent it (role), the deadline (amber at 75 %, red when late) and a follow-up flag;
// the toolbar can assign and mark done; an open conversation tells you when a colleague is already reading it.
// The role chips above the list filter by sender role and show unread counts (cc_mail_role_counts).
//
// bl_mail_0489 — FOUR MAILBOXES. hello@, dispatch@, billing@ and loads@ each get their own colour,
// icon, banner, folder counts, From identity and signature. "All inboxes" shows everything this
// person may open. WHICH mailboxes that is, is decided by the server (app_private.mail_boxes +
// mail.box.* permissions, returned in cc_mail_stats.mailboxes): billing@ is owner/operations_admin
// only, dispatch@ adds dispatcher. This screen never lists a mailbox the server did not hand it.
//
// Owner ask, 28 Sep 2026: "same to same Gmail" — composer, inbox, reading view, mobile, deep links.
// So this screen copies Gmail's anatomy on purpose: left rail (Compose + folders + labels), a search
// pill, Primary/Updates tabs, 40px rows with hover actions, a reading view that replaces the list,
// Reply/Forward pills, a floating "New Message" window bottom-right, and on phones the Gmail app's
// layout (avatar rows, Compose FAB, full-screen composer, back button walks the screens).
//
// THREE RULES THIS FILE EXISTS TO ENFORCE (unchanged since bl_mail_0335):
//
//   1. NOTHING SENDS BY ACCIDENT. Compose / Reply save DRAFTS (cc_mail_compose_save,
//      cc_mail_draft_save). Putting mail on the wire is cc_mail_send, which the server gates on
//      comm.manage, and which this screen only calls after an explicit confirm. Owner decision,
//      7 Sep 2026: every carrier/broker-facing message is sent by a human who chose to send it.
//
//   2. INBOUND HTML IS HOSTILE. It is written by whoever emailed us. It is NEVER put in this
//      document. It renders inside a sandboxed iframe with no scripts, no same-origin, and remote
//      images blocked until the reader asks for them. See bodyFrame(). Only HTML WE wrote
//      (drafts, sent mail) is shown inline, and even that goes through sanitizeNodes() first.
//
//   3. UNSUBSCRIBES ARE LAW (CLAUDE.md §6.5). A new message uses the mail.compose keys, which honour
//      opt-outs; cc_mail_send raises the gate's own reason sentence and the composer shows it
//      verbatim. There is no "send anyway".
//
// DEEP LINKS — every screen state lives in the hash, so Back, refresh and shared links all work:
//   #/mailbox                              Needs reply (work queue, bl_mail_0579); Primary is ?folder=inbox
//   #/mailbox?folder=updates|starred|snoozed|sent|drafts|all|trash
//   #/mailbox?label=dispatch@loadboot.com  one mailbox; combines with folder= and q=
//   #/mailbox?label=billing@loadboot.com&folder=sent   that mailbox's Sent
//   #/mailbox?q=rate+con                   search
//   #/mailbox?thread=<thread_key>          open a conversation (a deep link never marks it read)
//   #/mailbox?compose=new&to=a@b.com&subject=Hi&from=dispatch@loadboot.com   open the composer
//   #/mailbox?draft=<thread_key>           reopen a saved "new message" draft in the composer
//
// Permission model (client-side hiding only; the RPCs re-check everything):
//   comm.view   → read, star, mark read/unread
//   comm.send   → compose/reply drafts, archive, snooze
//   comm.manage → send, trash, move between Primary and Updates  (stats.can_send mirrors it)
//   mail.box.dispatch / mail.box.billing → open those two mailboxes at all (server-enforced, bl_mail_0489)
//
// CLAUDE.md §8 says CC popups are openDrawer(). Snooze, the phone folder list and every confirm use
// it. The floating composer and the undo snackbar are the deliberate exceptions: they ARE Gmail.

import { el, mount } from '../../shared/ui/dom.js';
import { fmtDateTime, askConfirm, openDrawer } from '../../shared/ui/components.js';
import {
  mailList, mailThread, mailDraftSave, mailDraftDiscard, mailSend, mailResend, mailStats, mailSetFolder,
  mailThreadAction, mailComposeSave, mailDraftAttach, mailAttachUpload, mailAttachRemove, mailAttachUrl, mailAttachType, MAIL_ATTACH_MAX,
  mailWorkCounts, mailRoleCounts, mailOwners, mailAssign, mailSetStatus, mailViewing, mailSenderCard,
  mailAttachments, staffUploadDocument, dmailAct, ccDmailOverview, ccDmailAccountSave, globalSearch,
} from '../../shared/api.js';
import { uploadDocumentForCarrier } from '../../shared/storage.js';
import { humanizeError, toast } from '../../shared/errors.js';
import { can } from '../../shared/permissions.js';
import { decodeMessage, decodeSubject, previewOf } from '../../shared/mime.js';

const PAGE = 50;
const MOBILE = () => window.matchMedia('(max-width: 780px)').matches;

// The four mailboxes (bl_mail_0489). The server registry (app_private.mail_boxes, handed over in
// cc_mail_stats.mailboxes) is the source of truth AND decides which ones this person may open. This
// list only names/colours an address before stats arrive; it never adds a mailbox to the screen.
const BOX_DEFAULTS = [
  { mailbox: 'hello@loadboot.com',    label: 'Hello',    from_name: 'LoadBoot',          color: '#0b57d0', icon: 'chat',   known: true },
  { mailbox: 'dispatch@loadboot.com', label: 'Dispatch', from_name: 'LoadBoot Dispatch', color: '#e8590c', icon: 'truck',  known: true },
  { mailbox: 'billing@loadboot.com',  label: 'Billing',  from_name: 'LoadBoot Billing',  color: '#188038', icon: 'dollar', known: true },
  { mailbox: 'loads@loadboot.com',    label: 'Loads',    from_name: 'LoadBoot Loads',    color: '#9334e6', icon: 'boxes',  known: true },
  // bl_mail_0590: owner-only inbox for yaseen@ (alias of hello@). Listed here so replies leave FROM yaseen@;
  // the server still decides who may see it (mail.box.billing).
  { mailbox: 'yaseen@loadboot.com',   label: 'Yaseen',   from_name: 'LoadBoot Operations', color: '#5f6368', icon: 'label', known: true },
];
const BOX_ADDRS = BOX_DEFAULTS.map(b => b.mailbox);
// Which address a REPLY leaves from: the mailbox the mail came to (cc_mail_send takes the catalog key
// prefix from the registry; delivery-worker picks the identity by key). Anything else → hello@.
const replyFromFor = (mailbox) => { const a = String(mailbox || '').toLowerCase(); return BOX_ADDRS.includes(a) ? a : 'hello@loadboot.com'; };
const safeColor = (c) => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : '#5f6368';
const formatCount = (n) => Number(n || 0).toLocaleString('en-US');

// The stats RPC counts conversations in Primary, regardless of the current list view.
function inboxCounts(folders = {}) {
  const unread = Number(folders.inbox_unread || 0);
  return { unread, read: Math.max(0, Number(folders.inbox || 0) - unread) };
}

const FOLDERS = [
  { id: 'inbox',   label: 'Inbox',   ic: 'inbox', count: 'inbox_unread', bold: true },
  { id: 'starred', label: 'Starred', ic: 'star' },
  { id: 'snoozed', label: 'Snoozed', ic: 'clock' },
  { id: 'sent',    label: 'Sent',    ic: 'send' },
  { id: 'drafts',  label: 'Drafts',  ic: 'file', count: 'drafts', bold: true },
];
const MORE_FOLDERS = [
  { id: 'updates', label: 'Updates', ic: 'info', count: 'system_unread', bold: true },
  { id: 'all',     label: 'All Mail', ic: 'mails' },
  { id: 'trash',   label: 'Trash',   ic: 'trash' },
];
// bl_mail_0577 work queue — server views of cc_mail_list (p_view), counts from cc_mail_work_counts
const WORK_VIEWS = [
  { id: 'needs_reply', label: 'Needs reply',     ic: 'reply', count: 'needs_reply', work: true, bold: true },
  { id: 'mine',        label: 'Assigned to me',  ic: 'check', count: 'mine',        work: true },
  { id: 'late',        label: 'Late',            ic: 'clock', count: 'late',        work: true, bold: true, alarm: true },
  { id: 'waiting',     label: 'Waiting on them', ic: 'send',  count: 'waiting',     work: true },
  { id: 'done',        label: 'Done',            ic: 'archive', work: true },
];
const WORK_IDS = WORK_VIEWS.map(f => f.id);
// Owner 2 Nov 2026: lists read newest first (date + time). The deadline-ordered queue is one click away ("Due soonest first").
const DUE_SORT_VIEWS = ['needs_reply', 'mine', 'late'];
const SORT_KEY = 'lb.mail.sort';
const readSort = () => { try { return localStorage.getItem(SORT_KEY) === 'due' ? 'due' : 'newest'; } catch (_) { return 'newest'; } };
const ts = (v) => { const n = v ? new Date(v).getTime() : NaN; return isNaN(n) ? null : n; };
function sortThreads(list, mode) {
  if (mode === 'due') return list.sort((a, b) => (ts(a.reply_due_at) ?? Infinity) - (ts(b.reply_due_at) ?? Infinity) || (ts(b.last_at) ?? 0) - (ts(a.last_at) ?? 0));
  return list.sort((a, b) => (ts(b.last_at) ?? 0) - (ts(a.last_at) ?? 0));
}
const FOLDER_IDS = FOLDERS.concat(MORE_FOLDERS).map(f => f.id).concat(WORK_IDS);
const DEFAULT_FOLDER = 'needs_reply';   // bl_mail_0579: the Mailbox opens on the work queue, soonest deadline first
const serverFolder = (f) => f === 'updates' ? 'system' : WORK_IDS.includes(f) ? 'all' : f;
const ROLES = [
  { id: 'carrier', label: 'Carrier' }, { id: 'broker', label: 'Broker' }, { id: 'shipper', label: 'Shipper' },
  { id: 'dispatcher', label: 'Dispatcher' }, { id: 'vendor', label: 'Vendor' }, { id: 'unknown', label: 'Unknown' },
];
const ROLE_IDS = ROLES.map(r => r.id).concat(['internal', 'system']);
function dueText(ts) {
  const ms = new Date(ts).getTime() - Date.now();
  const abs = Math.abs(ms), m = Math.round(abs / 60000), h = Math.round(abs / 3600000), d = Math.round(abs / 86400000);
  const span = m < 60 ? m + 'm' : h < 48 ? h + 'h' : d + 'd';
  return ms >= 0 ? 'due in ' + span : 'late ' + span;
}

const EMPTY_TEXT = {
  inbox: 'Your Primary tab is empty.',
  updates: 'Nothing in Updates. Bounces, receipts and auto-replies are filed here automatically.',
  starred: 'No starred messages. Stars let you give messages a special status to make them easier to find. To star a message, click on the star outline beside any message or conversation.',
  snoozed: 'Nothing snoozed. Snooze a conversation to have it come back to your inbox when you need it.',
  sent: 'No sent messages! Send one now?',
  drafts: 'You don’t have any saved drafts. Saving a draft allows you to keep a message you aren’t ready to send yet.',
  all: 'No conversations.',
  trash: 'No conversations in Trash. Nothing here is ever deleted for good — Trash only hides.',
  needs_reply: 'Nobody is waiting on us. Every conversation from a person has been answered.',
  mine: 'Nothing assigned to you needs a reply.',
  late: 'Nothing is late. Every conversation is inside its reply time.',
  waiting: 'Not waiting on anyone. After a reply is sent, the conversation stays here until they write back. Look for the follow-up badge when a check-in is due.',
  done: 'Nothing marked done yet. Archive or Mark done closes a conversation.',
};

// ── icons: code-defined, trusted markup only (never built from data) ─────────
const IC = {
  plug: '<path d="M9 2v6M15 2v6"/><path d="M6 8h12v3a6 6 0 0 1-12 0V8z"/><path d="M12 17v5"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  star: '<path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.49l-5.87 3.09 1.12-6.54L2.5 9.41l6.56-.95z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4Z"/>',
  clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  mails: '<rect x="6" y="4" width="16" height="13" rx="2"/><path d="m22 7-7.1 3.78a1.9 1.9 0 0 1-1.8 0L6 7"/><path d="M2 8v11a2 2 0 0 0 2 2h14"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  unarchive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="m9 15 3-3 3 3M12 12v6"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  more: '<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  reply: '<path d="M9 17 4 12l5-5"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
  forward: '<path d="m15 17 5-5-5-5"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/>',
  unread: '<path d="M22 10.5V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11"/><path d="m2 7 8.97 5.7a1.94 1.94 0 0 0 2.06 0L17 10"/><circle cx="20" cy="5" r="2.5"/>',
  read: '<path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z"/><path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  min: '<path d="M5 12h14"/>',
  max: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  unmax: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
  italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
  underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4M4 20h16"/>',
  ul: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  ol: '<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7l3 2.7"/>',
  clear: '<path d="M4 7V4h16v3M5 20h6M13 4 8 20M15 15l5 5M20 15l-5 5"/>',
  quote: '<path d="M6 17h3l2-4V7H5v6h3zM14 17h3l2-4V7h-6v6h3z"/>',
  font: '<path d="M4 20 10 4h1l6 16M6.5 14h8"/><path d="M17 20h4"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  label: '<path d="M3 5a2 2 0 0 1 2-2h9l7 9-7 9H5a2 2 0 0 1-2-2z"/>',
  moveUpd: '<path d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86z"/><path d="M12 8v4M12 16h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  caret: '<path d="M7 10l5 5 5-5z" fill="currentColor" stroke="none"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  // mailboxes (bl_mail_0489)
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  truck: '<path d="M1 4h14v12H1z"/><path d="M15 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/>',
  dollar: '<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  boxes: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
};
function ic(name, size = 20, extra = '') {
  return el('span', {
    class: 'gm-i ' + extra, 'aria-hidden': 'true',
    html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || '') + '</svg>',
  });
}
function ib(name, title, onClick, opts = {}) {
  return el('button', {
    type: 'button', class: 'gm-ib' + (opts.cls ? ' ' + opts.cls : ''), title, 'aria-label': title,
    disabled: opts.disabled || null, onClick: (e) => { e.stopPropagation(); onClick && onClick(e); },
  }, ic(name, opts.size || 20));
}

// ── small helpers ────────────────────────────────────────────────────────────
const AV_COLORS = ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#c5221f', '#12b5cb', '#e52592', '#5f6368', '#f29900', '#1e8e3e', '#a142f4'];
function avatar(nameOrEmail, size = 40) {
  const s = String(nameOrEmail || '?').trim();
  let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  const letter = (s.replace(/^["'<]+/, '')[0] || '?').toUpperCase();
  return el('span', { class: 'gm-av', style: 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.45) + 'px;background:' + AV_COLORS[Math.abs(h) % AV_COLORS.length] }, letter);
}
function listDate(ts) {
  if (!ts) return '';
  const d = new Date(ts), now = new Date();
  const tm = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });   // owner 2 Nov 2026: every row shows date AND time
  if (d.toDateString() === now.toDateString()) return 'Today, ' + tm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday, ' + tm;
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + tm;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', ' + tm;
}
function relAgo(ts) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) { const m = Math.floor(s / 60); return m + (m === 1 ? ' minute ago' : ' minutes ago'); }
  if (s < 86400) { const h = Math.floor(s / 3600); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
  const d = Math.floor(s / 86400); return d + (d === 1 ? ' day ago' : ' days ago');
}
function longDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const base = d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (Date.now() - d.getTime() < 7 * 86400000) ? base + ' (' + relAgo(ts) + ')' : base;
}
const titleCase = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
// The server's own sentence for the errors WE raise (validation, the unsubscribe gate). Everything
// else still goes through humanizeError so no SQL text ever reaches the screen.
function mailErr(e) {
  if (e && (e.code === '22023' || e.code === 'P0001') && e.message && e.message.length < 400) return e.message;
  return humanizeError(e);
}

// ── HTML we write: whitelist sanitizer (drafts, sent mail, composer) ──────────
// Parsed in an inert DOMParser document (no scripts run, no images load), then rebuilt node by node
// in THIS document from a short whitelist. Anything else is unwrapped to its text.
const KEEP = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'BR', 'P', 'DIV', 'UL', 'OL', 'LI', 'A', 'BLOCKQUOTE', 'SPAN',
  'H1', 'H2', 'H3', 'H4', 'HR', 'PRE', 'CODE', 'SUB', 'SUP', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH']);
// bl_mail_0585: formatting that survives a paste — only these CSS properties, only plain values (no url(), no expression).
const KEEP_CSS = ['color', 'background-color', 'font-weight', 'font-style', 'font-size', 'text-decoration', 'text-align',
  'border', 'border-left', 'border-top', 'border-collapse', 'border-radius', 'padding', 'padding-left', 'padding-top', 'margin-left',
  'vertical-align', 'width', 'line-height', 'letter-spacing', 'text-transform', 'display'];
function cleanStyle(v) {
  return String(v || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; })
    .filter(([k, val]) => KEEP_CSS.includes(k) && val && !/url\(|expression|javascript:|[<>]/i.test(val) && val.length < 80)
    .map(([k, val]) => k + ':' + val).join(';');
}
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'HEAD', 'TITLE', 'META', 'LINK', 'SVG', 'MATH', 'NOSCRIPT', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'IMG', 'VIDEO', 'AUDIO']);
function cleanNode(n) {
  if (n.nodeType === 3) return [document.createTextNode(n.nodeValue)];
  if (n.nodeType !== 1) return [];
  const tag = n.tagName.toUpperCase();
  if (DROP.has(tag)) return [];
  const kids = [];
  n.childNodes.forEach(c => kids.push(...cleanNode(c)));
  if (!KEEP.has(tag)) return kids;
  const out = document.createElement(tag.toLowerCase());
  if (tag === 'A') {
    const href = String(n.getAttribute('href') || '').trim();
    if (/^(https?:|mailto:)/i.test(href)) { out.setAttribute('href', href); out.setAttribute('target', '_blank'); out.setAttribute('rel', 'noopener noreferrer'); }
  }
  const st = cleanStyle(n.getAttribute('style'));
  if (st) out.setAttribute('style', st);
  if ((tag === 'TD' || tag === 'TH') && /^\d{1,2}$/.test(n.getAttribute('colspan') || '')) out.setAttribute('colspan', n.getAttribute('colspan'));
  kids.forEach(k => out.appendChild(k));
  return [out];
}
function sanitizeNodes(html) {
  const doc = new DOMParser().parseFromString('<!doctype html><body>' + String(html || '') + '</body>', 'text/html');
  const out = [];
  doc.body.childNodes.forEach(c => out.push(...cleanNode(c)));
  return out;
}
function sanitizeHtml(html) {
  const box = document.createElement('div');
  sanitizeNodes(html).forEach(n => box.appendChild(n));
  return box.innerHTML;
}
function htmlToText(html) {
  const doc = new DOMParser().parseFromString('<!doctype html><body>' + String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr)>/gi, '\n') + '</body>', 'text/html');
  doc.querySelectorAll('style,script').forEach(n => n.remove());
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textToHtml = (s) => escHtml(s).split(/\n{2,}/).map(p => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('');

// ── module state: one live mailbox; a hashchange just re-applies the route ────
let CTRL = null;

export function renderMailbox(host, query) {
  const q = query instanceof URLSearchParams ? query
    : new URLSearchParams(typeof query === 'string' && query ? 'thread=' + encodeURIComponent(query) : '');
  if (CTRL && CTRL.host === host && CTRL.root.isConnected) { CTRL.apply(q, {}); return; }
  if (CTRL) CTRL.destroy();
  injectStyleOnce();
  if (!can('comm.view')) {
    mount(host, el('div', { class: 'lb-state lb-error', role: 'alert' },
      el('p', null, 'You do not have access to the shared mailbox (comm.view required).')));
    return;
  }
  CTRL = createMailbox(host);
  CTRL.apply(q, {});
}

function createMailbox(host) {
  const S = {
    folder: DEFAULT_FOLDER, label: '', q: '', thread: null, sort: readSort(),
    threads: [], total: 0, cursors: [null], nextBefore: null, listLoaded: false, listKey: '',
    sel: new Set(), stats: null, canSend: false, canDraft: can('comm.send'),
    railCollapsed: window.innerWidth < 1280, moreOpen: false,
    msgs: null, openKey: null, expanded: new Set(), showImages: new Set(),
    pushedThread: false, pushedCompose: false, reply: null,
    role: '', work: null, roleCounts: null, owners: null, viewing: null,
  };
  let composer = null;
  let openingDraft = null;
  let loadSeq = 0, threadSeq = 0, statsSeq = 0;

  // ── skeleton ──
  const railHost = el('aside', { class: 'gm-rail' });
  const searchIn = el('input', { class: 'gm-search-in', type: 'search', placeholder: 'Search mail', 'aria-label': 'Search mail', enterkeyhint: 'search' });
  const searchClear = ib('x', 'Clear search', () => { searchIn.value = ''; nav({ q: '', thread: null }); }, { cls: 'gm-search-x' });
  const searchPill = el('form', { class: 'gm-search', role: 'search', onSubmit: (e) => { e.preventDefault(); searchIn.blur(); nav({ q: searchIn.value.trim(), thread: null, folder: searchIn.value.trim() ? 'all' : S.folder }); } }, [
    ib('menu', 'Main menu', () => MOBILE() ? openFolderSheet() : toggleRail(), { cls: 'gm-search-menu' }),
    el('button', { type: 'submit', class: 'gm-ib gm-search-go', title: 'Search', 'aria-label': 'Search' }, ic('search')),
    searchIn, searchClear,
  ]);
  const topHost = el('div', { class: 'gm-top' }, [
    ib('menu', 'Main menu', () => toggleRail(), { cls: 'gm-railbtn' }),
    searchPill,
    (can('carriers.approve') || can('dispatch.manage')) ? ib('plug', 'Mail server connections', () => openMailServers(), { cls: 'gm-msbtn' }) : null,
  ]);
  const mainHost = el('section', { class: 'gm-main' });
  const progress = el('div', { class: 'gm-progress', hidden: true });
  const fab = el('button', { type: 'button', class: 'gm-fab', onClick: () => openCompose({}) }, [ic('pencil', 22), el('span', null, 'Compose')]);
  const root = el('div', { class: 'gm' + (S.railCollapsed ? ' rail-collapsed' : '') }, [topHost, railHost, el('div', { class: 'gm-mainwrap' }, [progress, mainHost]), S.canDraft ? fab : null]);
  mount(host, root);

  // Desktop: the app owns the viewport below the CC top bar and scrolls inside its panes, like Gmail.
  const fit = () => {
    if (!root.isConnected) return;
    if (MOBILE()) { root.style.height = ''; return; }
    const top = root.getBoundingClientRect().top + window.scrollY;
    const h = Math.max(420, window.innerHeight - top) + 'px';
    if (root.style.height !== h) root.style.height = h;
  };
  requestAnimationFrame(fit);
  window.addEventListener('resize', fit);

  let lastY = 0;
  const onScroll = () => { const y = window.scrollY; fab.classList.toggle('shrunk', y > lastY && y > 80); lastY = y; };
  window.addEventListener('scroll', onScroll, { passive: true });

  const onKey = (e) => keyboard(e);
  document.addEventListener('keydown', onKey);

  // Refresh counts while the mailbox is visible. Keep the current selection and
  // scrollable pages stable, and refresh both the counts and list on return.
  const fitTick = setInterval(fit, 1000);   // something above the mailbox (a banner, the splash) can change height after load
  const ping = setInterval(() => { if (root.isConnected && S.thread && document.visibilityState === 'visible') pingViewing(S.thread); }, 30000);
  async function pingViewing(key) {
    let r; try { r = await mailViewing(key); } catch (_) { return; }
    const other = r && r.other ? String(r.other) : null;
    if (key === S.thread && other !== S.viewing) { S.viewing = other; if (S.msgs) paintThread(); }
  }
  const refreshVisible = () => {
    if (!root.isConnected) { destroy(); return; }
    if (document.visibilityState !== 'visible') return;
    if (!S.thread && !S.sel.size && S.cursors.length === 1) loadList({ silent: true });
    loadStats();
  };
  const poll = setInterval(refreshVisible, 20000);
  document.addEventListener('visibilitychange', refreshVisible);

  function destroy() {
    clearInterval(poll); clearInterval(ping); clearInterval(fitTick);
    window.removeEventListener('resize', fit);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', refreshVisible);
    if (composer) { composer.destroyQuiet(); composer = null; }
    document.documentElement.classList.remove('gm-lock');
  }

  // ── routing ──
  function current() {
    return { folder: S.folder, label: S.label, q: S.q, thread: S.thread, role: S.role,
      compose: composer && composer.routeCompose ? composer.routeCompose : null,
      draft: composer && composer.routeDraft ? composer.routeDraft : null };
  }
  function hashFor(p) {
    const q = new URLSearchParams();
    if (p.folder && p.folder !== DEFAULT_FOLDER) q.set('folder', p.folder);
    if (p.label) q.set('label', p.label);
    if (p.role) q.set('role', p.role);
    if (p.q) q.set('q', p.q);
    if (p.thread) q.set('thread', p.thread);
    if (p.compose) q.set('compose', p.compose);
    if (p.draft) q.set('draft', p.draft);
    const s = q.toString();
    return '#/mailbox' + (s ? '?' + s : '');
  }
  function nav(patch, opts = {}) {
    const next = Object.assign(current(), patch);
    const h = hashFor(next);
    if (h !== location.hash) {
      try { history[opts.replace ? 'replaceState' : 'pushState'](null, '', h); } catch (_) { location.hash = h; return; }
    }
    apply(new URLSearchParams(h.split('?')[1] || ''), opts);
  }
  function hrefFor(patch) { return hashFor(Object.assign({ folder: S.folder, label: S.label, q: S.q, role: S.role }, patch)); }

  function apply(q, opts = {}) {
    const folder = FOLDER_IDS.includes(q.get('folder')) ? q.get('folder') : DEFAULT_FOLDER;
    const label = (q.get('label') || '').trim().toLowerCase();
    const search = q.get('q') || '';
    const thread = q.get('thread') || null;
    const role = ROLE_IDS.includes(q.get('role')) ? q.get('role') : '';
    const listKey = [folder, label, search, role].join('|');

    const mailboxChanged = label !== S.label;
    if (mailboxChanged) S.roleCounts = null;
    S.folder = folder; S.label = label; S.q = search; S.role = role;
    if (document.activeElement !== searchIn) searchIn.value = search;
    searchPill.classList.toggle('has-q', !!search);
    paintRail();

    if (listKey !== S.listKey || !S.listLoaded) {
      S.listKey = listKey; S.cursors = [null]; S.sel.clear(); S.threads = []; S.listLoaded = false;
      loadList({});
    }
    if (!S.stats || mailboxChanged) loadStats();

    // leaving a conversation with an unsaved reply → keep it as a draft, like Gmail
    if (S.thread && S.thread !== thread) flushReply();
    if (thread) {
      if (thread !== S.openKey || !S.msgs) openThread(thread, !!opts.markRead);
      else paintMain();
    } else {
      S.thread = null; S.openKey = null; S.msgs = null; S.reply = null; S.pushedThread = false; S.viewing = null;
      paintMain();
    }
    root.classList.toggle('in-thread', !!thread);

    // composer follows the URL (so Back closes it on a phone)
    const wantCompose = q.get('compose'), wantDraft = q.get('draft');
    if ((wantCompose || wantDraft) && !composer) {
      if (wantDraft) openDraftComposer(wantDraft, { fromRoute: true });
      else openComposer({ to: q.get('to') || '', subject: q.get('subject') || '', from: q.get('from') || '', body: q.get('body') || '' }, { fromRoute: true });
    } else if (!wantCompose && !wantDraft && composer && composer.routed) {
      composer.close({ save: true, fromRoute: true });
    }
  }

  // ── data ──
  async function loadStats() {
    const seq = ++statsSeq;
    const label = S.label;
    let s;
    try { s = await mailStats(); } catch (_) { return; }
    if (seq !== statsSeq || !root.isConnected) return;
    S.stats = s || {};
    try {
      const [w, rc] = await Promise.all([mailWorkCounts(), mailRoleCounts(label || null)]);
      if (seq !== statsSeq || !root.isConnected) return;
      S.work = w || {}; S.roleCounts = (rc && rc.roles) || {};
    } catch (_) { /* older server: no work queue counts */ }
    if (seq !== statsSeq || !root.isConnected) return;
    if (!S.owners) {
      try { S.owners = await mailOwners(); } catch (_) { S.owners = []; }
      if (seq !== statsSeq || !root.isConnected) return;
    }
    S.canSend = !!(s && s.can_send);
    if (s && typeof s.can_draft === 'boolean') S.canDraft = s.can_draft;
    paintRail();
    if (composer && composer.refreshFrom) composer.refreshFrom();
    if (!S.thread) paintListView({ preserveScroll: true });
  }

  async function loadList(opts = {}) {
    const seq = ++loadSeq;
    if (!opts.silent) { progress.hidden = false; if (!S.threads.length && !S.thread) paintMain(); }
    let res;
    try {
      res = await mailList({ limit: PAGE, mailbox: S.label || null, search: S.q || null,
        before: S.cursors[S.cursors.length - 1], folder: serverFolder(S.folder),
        role: S.role || null, view: WORK_IDS.includes(S.folder) ? S.folder : null });
    } catch (e) {
      if (seq !== loadSeq) return;
      progress.hidden = true;
      if (!opts.silent) { S.listError = mailErr(e); S.listLoaded = true; if (!S.thread) paintMain(); }
      return;
    }
    if (seq !== loadSeq) return;
    progress.hidden = true;
    S.listError = null;
    S.threads = res?.threads || [];
    if (DUE_SORT_VIEWS.includes(S.folder)) sortThreads(S.threads, S.sort);
    S.total = Number(res?.total ?? S.threads.length);
    S.nextBefore = res?.next_before || null;
    S.listLoaded = true;
    for (const k of [...S.sel]) if (!S.threads.some(t => t.thread_key === k)) S.sel.delete(k);
    if (!S.thread) paintListView({ preserveScroll: !!opts.silent });
  }

  function reloadAll() { S.listLoaded = false; S.stats = null; cardCache.clear(); loadList({}); loadStats(); }

  // ── rail ──
  function toggleRail() {
    S.railCollapsed = !S.railCollapsed;
    root.classList.toggle('rail-collapsed', S.railCollapsed);
  }
  // ── mailboxes (bl_mail_0489) ──
  // Only what the server returned: a mailbox this person may not open is never listed.
  function boxList() { return Array.isArray(S.stats?.mailboxes) ? S.stats.mailboxes : []; }
  function boxMeta(addr) {
    const a = String(addr || '').toLowerCase() || 'hello@loadboot.com';
    return boxList().find(b => b.mailbox === a) || BOX_DEFAULTS.find(b => b.mailbox === a)
      || { mailbox: a, label: titleCase(a.split('@')[0]), from_name: 'LoadBoot', color: '#5f6368', icon: 'label', known: false };
  }
  // Mailboxes this person may write FROM (registry rows only). Before stats arrive: hello@ only.
  function sendBoxes() {
    const b = boxList().filter(x => x.known !== false && x.can_compose !== false);
    return b.length ? b : (S.stats ? [] : BOX_DEFAULTS.slice(0, 1));
  }
  function curBox() { return S.label ? boxMeta(S.label) : null; }
  function scopeFolders() {
    if (!S.label) return (S.stats && S.stats.folders) || {};
    const b = boxList().find(x => x.mailbox === S.label);
    return (b && b.folders) || {};
  }
  function boxIcon(b, size = 18) { return el('span', { class: 'gm-boxic', style: '--bx:' + safeColor(b.color) }, ic(b.icon || 'label', size)); }
  function boxTag(addr) { const b = boxMeta(addr); return el('span', { class: 'gm-boxtag', style: '--bx:' + safeColor(b.color), title: b.mailbox }, b.label); }
  function sigHtml(addr) { const b = boxMeta(addr); return b && b.signature_html ? String(b.signature_html) : ''; }
  function inboxRoute(addr) { return { label: addr, folder: 'inbox', q: '', role: '', thread: null }; }
  function goBox(addr, onPick) { onPick && onPick(); nav(inboxRoute(addr)); }

  function folderCount(f) {
    const c = !f.count ? 0 : f.work ? Number((S.work || {})[f.count] || 0) : Number(scopeFolders()[f.count] || 0);
    return c > 0 ? c.toLocaleString('en-US') : '';
  }
  function navItem(f, onPick) {
    const count = folderCount(f);
    const active = S.folder === f.id || (f.id === 'inbox' && S.folder === 'updates');
    const a = el('a', {
      class: 'gm-nav' + (active ? ' active' : '') + (f.bold && count ? ' bold' : '') + (f.alarm && count ? ' gm-alarm' : ''),
      href: hrefFor({ folder: f.id, q: '', thread: null }), title: f.label,
      onClick: (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault(); onPick && onPick();
        nav({ folder: f.id, q: '', thread: null });
      },
    }, [ic(f.id === 'starred' && active ? 'star' : f.ic, 20, f.id === 'starred' && active ? 'filled' : ''),
      el('span', { class: 'gm-nav-t' }, f.label), el('span', { class: 'gm-nav-c' }, count)]);
    return a;
  }
  function mailboxItems(onPick) {
    const boxes = boxList();
    if (boxes.length < 2) return [];   // one mailbox: nothing to switch between
    const item = (b) => {
      const addr = b ? b.mailbox : '';
      const f = b ? (b.folders || {}) : ((S.stats && S.stats.folders) || {});
      const n = Number(f.inbox_unread || 0);
      return el('a', {
        class: 'gm-nav gm-boxnav' + (S.label === addr ? ' active' : '') + (n ? ' bold' : ''),
        style: b ? '--bx:' + safeColor(b.color) : null,
        href: hrefFor(inboxRoute(addr)),
        title: (b ? b.mailbox : 'All inboxes') + (S.stats ? ' · ' + formatCount(n) + ' unread in Primary' : ''),
        onClick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); goBox(addr, onPick); },
      }, [b ? boxIcon(b, 16) : el('span', { class: 'gm-boxic all' }, ic('layers', 16)),
        el('span', { class: 'gm-nav-t' }, b ? b.label : 'All inboxes'),
        el('span', { class: 'gm-nav-c' }, n ? n.toLocaleString('en-US') : '')]);
    };
    return [item(null), ...boxes.map(item)];
  }
  function railBody(onPick) {
    const more = !!onPick || S.moreOpen || MORE_FOLDERS.some(f => f.id === S.folder);
    const boxes = mailboxItems(onPick);
    const cur = curBox();
    return [
      S.canDraft ? el('button', { type: 'button', class: 'gm-compose', onClick: () => { onPick && onPick(); openCompose(cur && cur.known !== false ? { from: cur.mailbox } : {}); } },
        [ic('pencil', 22), el('span', null, 'Compose')]) : null,
      el('div', { class: 'gm-labels-h' }, [el('span', null, 'Work queue')]),
      el('nav', { class: 'gm-navs gm-worknavs' }, WORK_VIEWS.map(f => navItem(f, onPick))),
      boxes.length ? el('div', { class: 'gm-labels-h' }, [el('span', null, 'Mailboxes')]) : null,
      boxes.length ? el('nav', { class: 'gm-navs gm-boxnavs' }, boxes) : null,
      boxes.length ? el('div', { class: 'gm-labels-h gm-folders-h' }, [el('span', null, cur ? cur.label + ' folders' : 'Folders')]) : null,
      el('nav', { class: 'gm-navs' }, [
        ...FOLDERS.map(f => navItem(f, onPick)),
        onPick ? null : el('button', { type: 'button', class: 'gm-nav gm-more', onClick: () => { S.moreOpen = !more; paintRail(); } },
          [ic(more ? 'up' : 'down'), el('span', { class: 'gm-nav-t' }, more ? 'Less' : 'More')]),
        ...(more ? MORE_FOLDERS.map(f => navItem(f, onPick)) : []),
      ]),
    ];
  }
  function paintRail() { mount(railHost, railBody(null)); }

  // Phones: the folder list opens as the CC bottom sheet (openDrawer), per CLAUDE.md §8.
  let sheet = null;
  function openFolderSheet() {
    if (sheet) { try { sheet.close(); } catch (_) {} }
    const body = el('div', { class: 'gm-sheet' });
    const pick = () => { try { sheet && sheet.close(); } catch (_) {} };
    mount(body, railBody(pick));
    sheet = openDrawer('LoadBoot Mail', body, { size: 'sm', subtitle: 'Folders & mailboxes' });
  }

  // ── main panel ──
  function paintMain() {
    if (S.thread) paintThread(); else paintListView();
  }

  function folderTitle() {
    const box = curBox();
    if (S.q) return 'Search results' + (box ? ' in ' + box.label : '');
    const f = FOLDERS.concat(MORE_FOLDERS, WORK_VIEWS).find(x => x.id === S.folder);
    const name = f ? f.label : 'Inbox';
    if (box) return box.label + ' · ' + name;
    return S.folder === 'inbox' ? 'Primary' : name;
  }

  // ── list view ──
  const tabsHost = el('div', { class: 'gm-tabs', role: 'tablist' });
  function paintTabs() {
    if (!(S.folder === 'inbox' || S.folder === 'updates') || S.q) { mount(tabsHost, null); tabsHost.hidden = true; return; }
    tabsHost.hidden = false;
    const upd = Number(scopeFolders().system_unread || 0);
    const inb = Number(scopeFolders().inbox_unread || 0);
    const tab = (id, label, icName, badge, badgeCls) => el('a', {
      class: 'gm-tab' + (S.folder === id ? ' active' : ''), role: 'tab', 'aria-selected': S.folder === id ? 'true' : 'false',
      href: hrefFor({ folder: id, thread: null }),
      onClick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); nav({ folder: id, thread: null }, { replace: true }); },
    }, [ic(icName), el('span', { class: 'gm-tab-t' }, label), badge ? el('span', { class: 'gm-badge ' + badgeCls }, badge + ' new') : null]);
    mount(tabsHost, [
      tab('inbox', 'Primary', 'inbox', S.folder !== 'inbox' && inb ? inb : 0, 'blue'),
      tab('updates', 'Updates', 'info', S.folder !== 'updates' && upd ? upd : 0, 'orange'),
    ]);
  }

  function selectedThreads() { return S.threads.filter(t => S.sel.has(t.thread_key)); }

  function listToolbar() {
    const sel = selectedThreads();
    const all = S.threads.length && sel.length === S.threads.length;
    const cb = el('input', { type: 'checkbox', class: 'gm-cb', 'aria-label': 'Select all',
      onClick: (e) => { e.stopPropagation(); if (all || sel.length) S.sel.clear(); else S.threads.forEach(t => S.sel.add(t.thread_key)); paintListView(); } });
    cb.checked = !!all; cb.indeterminate = !all && sel.length > 0;
    const selMenu = dropBtn('caret', 'Select', [
      ['All', () => S.threads.forEach(t => S.sel.add(t.thread_key))],
      ['None', () => S.sel.clear()],
      ['Read', () => { S.sel.clear(); S.threads.filter(t => !Number(t.unread)).forEach(t => S.sel.add(t.thread_key)); }],
      ['Unread', () => { S.sel.clear(); S.threads.filter(t => Number(t.unread)).forEach(t => S.sel.add(t.thread_key)); }],
      ['Starred', () => { S.sel.clear(); S.threads.filter(t => t.starred).forEach(t => S.sel.add(t.thread_key)); }],
      ['Unstarred', () => { S.sel.clear(); S.threads.filter(t => !t.starred).forEach(t => S.sel.add(t.thread_key)); }],
    ], () => paintListView(), 'gm-selcaret');

    const left = [el('span', { class: 'gm-cbwrap' }, [cb, selMenu])];
    if (sel.length) {
      left.push(ib('x', 'Clear selection', () => { S.sel.clear(); paintListView(); }, { cls: 'gm-m-only' }));
      left.push(el('span', { class: 'gm-selcount gm-m-only' }, String(sel.length)));
      left.push(...threadActions(sel.map(t => t.thread_key), {
        anyUnread: sel.some(t => Number(t.unread)), anyStarred: sel.some(t => t.starred), rows: sel,
      }));
    } else {
      left.push(ib('refresh', 'Refresh', () => { reloadAll(); }));
      left.push(dropBtn('more', 'More', [
        ['Mark all as read', async () => {
          const keys = S.threads.filter(t => Number(t.unread)).map(t => t.thread_key);
          if (!keys.length) { toast('Everything on this page is already read.'); return; }
          await act(keys, 'read');
        }],
      ]));
    }
    const start = S.total ? ((S.cursors.length - 1) * PAGE + 1) : 0;
    const end = (S.cursors.length - 1) * PAGE + S.threads.length;
    const right = el('div', { class: 'gm-pager' }, [
      el('span', { class: 'gm-range' }, S.listLoaded && !S.listError ? [
        el('b', { class: 'gm-range-scope' }, folderTitle()),
        ' · ' + (S.total ? formatCount(start) + '–' + formatCount(end) + ' of ' + formatCount(S.total) : '0') + ' conversations',
      ] : null),
      ib('left', 'Newer', () => { if (S.cursors.length > 1) { S.cursors.pop(); S.sel.clear(); loadList({}); } }, { disabled: S.cursors.length <= 1 }),
      ib('right', 'Older', () => { if (S.nextBefore) { S.cursors.push(S.nextBefore); S.sel.clear(); loadList({}); } }, { disabled: !S.nextBefore }),
    ]);
    return el('div', { class: 'gm-tb' + (sel.length ? ' has-sel' : '') }, [el('div', { class: 'gm-tb-l' }, left), right]);
  }

  // Gmail's toolbar buttons for a set of conversations (list selection OR the open thread).
  function threadActions(keys, o) {
    const out = [];
    const f = S.folder;
    const inTrash = f === 'trash' || (o.rows && o.rows.every(t => t.trashed));
    const archived = o.rows ? o.rows.every(t => t.archived) : false;
    if (S.canDraft && !inTrash && f !== 'drafts') {
      out.push(archived
        ? ib('unarchive', 'Move to Inbox', () => act(keys, 'unarchive'))
        : ib('archive', 'Archive', () => act(keys, 'archive')));
    }
    if (S.canSend && !inTrash && (f === 'inbox' || f === 'updates')) {
      out.push(f === 'updates'
        ? ib('inbox', 'Move to Primary', () => moveFolder(keys, 'inbox'))
        : ib('moveUpd', 'Move to Updates (not a person waiting)', () => moveFolder(keys, 'system')));
    }
    if (S.canSend) {
      out.push(inTrash
        ? ib('unarchive', 'Restore from Trash', () => act(keys, 'untrash'))
        : ib('trash', 'Delete (move to Trash)', () => act(keys, 'trash')));
    }
    out.push(el('span', { class: 'gm-tb-sep' }));
    out.push(o.anyUnread
      ? ib('read', 'Mark as read', () => act(keys, 'read'))
      : ib('unread', 'Mark as unread', () => act(keys, 'unread')));
    if (S.canDraft && !inTrash) {
      out.push(f === 'snoozed'
        ? ib('clock', 'Unsnooze', () => act(keys, 'unsnooze'))
        : ib('clock', 'Snooze', () => openSnooze(keys)));
    }
    if (S.canDraft && !inTrash) {
      const allDone = o.rows ? o.rows.every(t => t.work_status === 'done') : false;
      out.push(allDone
        ? ib('inbox', 'Reopen (needs a reply)', () => setWork(keys, 'open'))
        : ib('check', 'Mark done — no reply needed', () => setWork(keys, 'done')));
      const owners = S.owners || [];
      if (owners.length) out.push(dropBtn('caret', 'Assign to…', owners.map(p => [(p.me ? 'Me (' + p.name + ')' : p.name), () => assignTo(keys, p.id, p.name)]), null, 'gm-assign'));
    }
    out.push(dropBtn('more', 'More', [
      [o.anyStarred ? 'Remove star' : 'Add star', () => act(keys, o.anyStarred ? 'unstar' : 'star')],
      o.anyUnread ? ['Mark as unread', null] : ['Mark as read', () => act(keys, 'read')],
    ].filter(x => x[1])));
    return out;
  }

  // Absolute-positioned dropdown inside the toolbar (a menu, not a dialog).
  function dropBtn(icName, title, items, after, cls) {
    const wrap = el('span', { class: 'gm-drop' + (cls ? ' ' + cls : '') });
    const btn = ib(icName, title, () => {
      const open = wrap.querySelector('.gm-menu');
      document.querySelectorAll('.gm-menu').forEach(m => m.remove());
      if (open) return;
      const menu = el('div', { class: 'gm-menu', role: 'menu' }, items.map(([label, fn]) =>
        el('button', { type: 'button', role: 'menuitem', class: 'gm-menu-i', onClick: async (e) => {
          e.stopPropagation(); menu.remove(); await fn(); if (after) after();
        } }, label)));
      wrap.appendChild(menu);
      const off = (ev) => { if (!wrap.contains(ev.target)) { menu.remove(); document.removeEventListener('click', off, true); } };
      setTimeout(() => document.addEventListener('click', off, true), 0);
    }, { size: icName === 'caret' ? 18 : 20 });
    wrap.appendChild(btn);
    return wrap;
  }

  function paintListView(opts = {}) {
    const scrollTop = opts.preserveScroll ? mainHost.querySelector('.gm-list')?.scrollTop : null;
    const boxesLeft = opts.preserveScroll ? mainHost.querySelector('.gm-boxbar')?.scrollLeft : null;
    fab.hidden = !!composer;
    const body = el('div', { class: 'gm-list', role: 'grid', 'aria-label': folderTitle() });
    if (!S.listLoaded) {
      body.setAttribute('aria-busy', 'true');
      mount(body, Array.from({ length: 9 }, () => el('div', { class: 'gm-sk', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i')])));
    } else if (S.listError) {
      mount(body, stateBox('info', 'Could not load this list', S.listError, el('button', { type: 'button', class: 'gm-statebtn', onClick: () => reloadAll() }, [ic('refresh', 16), 'Try again']), 'err'));
    } else if (S.label && S.stats && !boxList().some(b => b.mailbox === S.label)) {
      mount(body, el('div', { class: 'gm-empty' }, ['You do not have access to ' + S.label + '. ',
        el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => goBox('') }, 'Go to All inboxes')]));
    } else if (!S.threads.length && S.role && !S.q) {
      mount(body, el('div', { class: 'gm-empty' }, ['No conversations match this sender filter. ',
        el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => nav({ role: '', thread: null }) }, 'Show everyone')]));
    } else if (!S.threads.length) {
      const fdef = FOLDERS.concat(MORE_FOLDERS, WORK_VIEWS).find(x => x.id === S.folder);
      mount(body, S.q ? stateBox('search', 'No results', 'No messages matched your search.')
        : stateBox(WORK_IDS.includes(S.folder) ? 'check' : (fdef ? fdef.ic : 'inbox'), WORK_IDS.includes(S.folder) && S.folder !== 'done' ? 'All clear' : 'Nothing here',
            S.label ? 'Nothing in ' + folderTitle() + '.' : (EMPTY_TEXT[S.folder] || 'No conversations.')));
    } else {
      mount(body, S.threads.map(t => listRow(t)));
    }
    paintTabs();
    mount(mainHost, [
      listToolbar(),
      boxBar(),
      roleBar(),
      tabsHost,
      el('div', { class: 'gm-mhead' }, [
        el('span', null, folderTitle()),
        S.q ? el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => { searchIn.value = ''; nav({ q: '', folder: 'inbox' }); } }, 'Clear search') : null,
      ]),
      body,
    ]);
    if (scrollTop != null) body.scrollTop = scrollTop;
    if (boxesLeft != null) {
      const bar = mainHost.querySelector('.gm-boxbar');
      if (bar) bar.scrollLeft = boxesLeft;
    }
  }

  // One shape for the list's empty / error states: icon, a short title, one sentence, an optional button.
  function stateBox(icName, title, text, action, cls) {
    return el('div', { class: 'gm-state' + (cls ? ' ' + cls : ''), role: cls === 'err' ? 'alert' : null }, [
      el('span', { class: 'gm-state-ic' }, ic(icName, 26)), el('b', null, title), el('p', null, text), action || null]);
  }

  // bl_mail_0577: who sent it — one chip per sender role with its unread count; a click filters the list.
  function roleBar() {
    if (S.q || ['sent', 'drafts', 'trash'].includes(S.folder)) return null;
    const rc = S.roleCounts || {};
    const chip = (r) => {
      const id = r ? r.id : '';
      const n = r ? Number(rc[r.id] || 0) : 0;
      return el('a', {
        class: 'gm-rolep' + (S.role === id ? ' active' : '') + (r ? ' r-' + r.id : ''),
        href: hrefFor({ role: id, thread: null }),
        onClick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); nav({ role: id, thread: null }); },
      }, [el('span', null, r ? r.label : 'Everyone'), n ? el('span', { class: 'gm-rolep-n' }, n > 99 ? '99+' : String(n)) : null]);
    };
    const sortBtn = DUE_SORT_VIEWS.includes(S.folder) ? el('button', {
      type: 'button', class: 'gm-rolep gm-sortp', title: 'Change the order of this list',
      onClick: () => {
        S.sort = S.sort === 'due' ? 'newest' : 'due';
        try { localStorage.setItem(SORT_KEY, S.sort); } catch (_) {}
        sortThreads(S.threads, S.sort);
        if (!S.thread) paintListView();
      },
    }, S.sort === 'due' ? '⇅ Due soonest first' : '⇅ Newest first') : null;
    return el('div', { class: 'gm-rolebar', role: 'tablist', 'aria-label': 'Who sent it' }, [chip(null), ...ROLES.map(chip), sortBtn]);
  }

  // Mailbox switcher above the list (every width; on phones it is THE switcher) + the open mailbox's banner.
  function boxBar() {
    const boxes = boxList();
    if (!boxes.length) return null;
    const pill = (b) => {
      const addr = b ? b.mailbox : '';
      const active = S.label === addr;
      const counts = inboxCounts(b ? b.folders : S.stats?.folders);
      return el('a', {
        class: 'gm-bxp' + (active ? ' active' : ''), style: b ? '--bx:' + safeColor(b.color) : null,
        role: 'tab', 'aria-selected': active ? 'true' : 'false',
        title: (b ? b.mailbox : 'All inboxes') + ' · Primary inbox conversations',
        href: hrefFor(inboxRoute(addr)),
        onClick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); goBox(addr); },
      }, [ic(b ? (b.icon || 'label') : 'layers', 16), el('span', null, b ? b.label : 'All inboxes'),
        S.stats ? el('span', { class: 'gm-bxp-n' }, formatCount(counts.unread) + ' unread') : null,
        S.stats ? el('span', { class: 'gm-bxp-read' }, formatCount(counts.read) + ' read') : null]);
    };
    const cur = S.label ? boxList().find(b => b.mailbox === S.label) : null;
    let banner = null;
    if (cur) {
      const f = cur.folders || {};
      const counts = inboxCounts(f);
      const kpi = (n, label) => el('span', { class: 'gm-boxban-kpi' }, [el('b', null, Number(n || 0).toLocaleString('en-US')), ' ' + label]);
      banner = el('div', { class: 'gm-boxban', style: '--bx:' + safeColor(cur.color) }, [
        boxIcon(cur, 22),
        el('div', { class: 'gm-boxban-t' }, [
          el('div', { class: 'gm-boxban-h' }, [el('b', null, cur.label), el('span', { class: 'gm-boxban-a' }, cur.mailbox)]),
          cur.purpose ? el('div', { class: 'gm-boxban-p' }, cur.purpose) : null,
          !cur.last_in_at ? el('div', { class: 'gm-boxban-p gm-boxban-warn' },
            'No mail has reached ' + cur.mailbox + ' yet. It will appear here once that address forwards to in.loadboot.com. Sent mail and drafts already work.') : null,
        ]),
        S.stats ? el('div', { class: 'gm-boxban-k', 'aria-label': 'Mailbox totals' }, [kpi(counts.unread, 'unread'), kpi(counts.read, 'read'), kpi(f.drafts, 'drafts')]) : null,
        S.canDraft && cur.known !== false ? el('button', { type: 'button', class: 'gm-boxban-cmp', onClick: () => openCompose({ from: cur.mailbox }) },
          [ic('pencil', 16), el('span', null, 'Write from ' + cur.label)]) : null,
      ]);
    }
    return el('div', { class: 'gm-boxbar-wrap' }, [
      el('div', { class: 'gm-boxbar', role: 'tablist', 'aria-label': 'Mailboxes' },
        boxes.length === 1 ? [pill(S.label ? boxes[0] : null)] : [pill(null), ...boxes.map(pill)]),
      banner,
    ]);
  }

  function senderLabel(t) {
    const who = t.peer_name || String(t.peer_email || '').split('@')[0] || 'Unknown sender';
    if (S.folder === 'sent' || (t.direction === 'out' && !t.has_in)) return 'To: ' + (t.peer_name || t.peer_email || '');
    return who;
  }

  function listRow(t) {
    const key = t.thread_key;
    const unread = Number(t.unread || 0) > 0;
    const selected = S.sel.has(key);
    const subject = decodeSubject(t.subject) || '(no subject)';
    const snippet = t.preview ? previewOf({ body_text: t.preview }, 140) : '';
    const toggleSel = () => { if (S.sel.has(key)) S.sel.delete(key); else S.sel.add(key); paintListView(); };

    const cb = el('input', { type: 'checkbox', class: 'gm-cb', 'aria-label': 'Select conversation', onClick: (e) => { e.stopPropagation(); toggleSel(); } });
    cb.checked = selected;
    const star = el('button', { type: 'button', class: 'gm-star' + (t.starred ? ' on' : ''), title: t.starred ? 'Starred' : 'Not starred', 'aria-pressed': t.starred ? 'true' : 'false',
      onClick: (e) => { e.stopPropagation(); act([key], t.starred ? 'unstar' : 'star', { quiet: true }); } }, ic('star', 20, t.starred ? 'filled' : ''));
    const av = el('button', { type: 'button', class: 'gm-avbtn', 'aria-label': 'Select', onClick: (e) => { e.stopPropagation(); toggleSel(); } },
      selected ? el('span', { class: 'gm-av gm-av-sel' }, ic('check', 22)) : avatar(t.peer_name || t.peer_email));

    const count = Number(t.msg_count || 0);
    const showBox = !S.label && t.mailbox && boxList().length > 1;
    const fromCell = el('div', { class: 'gm-from' }, [
      el('span', { class: 'gm-from-t' }, senderLabel(t)),
      count > 1 ? el('span', { class: 'gm-count' }, String(count)) : null,
      t.has_draft ? el('span', { class: 'gm-draft' }, 'Draft') : null,
      t.has_failed ? el('span', { class: 'gm-draft', title: 'A message in this conversation was not delivered — open it to see why' }, 'Not delivered') : null,   // bl_mail_0640
    ]);
    // 10 Dec 2026 redesign: the chips no longer sit in front of the subject (which made every subject start at a
    // different place and get cut). They have their own cell, most urgent first; it is cut on the right when narrow.
    const chips = [];
    const role = String(t.sender_role || '');
    if (t.reply_due_at) chips.push(el('span', { class: 'gm-wk due l' + Number(t.sla_level || 0), title: 'Reply by ' + fmtDateTime(t.reply_due_at) + (t.urgency ? ' · ' + t.urgency : '') + (t.urgency_reason ? ' — ' + t.urgency_reason : '') }, (t.urgency === 'urgent' ? 'URGENT · ' : '') + dueText(t.reply_due_at)));
    if (t.viewing) chips.push(el('span', { class: 'gm-wk view', title: t.viewing + ' has this open' }, t.viewing.split('@')[0] + ' is reading'));
    if (t.follow_up) chips.push(el('span', { class: 'gm-wk fu', title: 'No reply yet. Consider following up.' }, 'follow up'));
    if (t.has_in && role && !['internal', 'system', 'unknown'].includes(role)) chips.push(el('span', { class: 'gm-wk r-' + role, title: 'Sender: ' + role + (t.org_name ? ' · ' + t.org_name : '') }, t.org_name ? role + ' · ' + t.org_name : role));
    if (t.work_status === 'waiting' && S.folder !== 'waiting') chips.push(el('span', { class: 'gm-wk wait' }, 'waiting on them'));
    if (t.owner_name && t.owner_id && !(S.owners || []).some(o => o.me && o.id === t.owner_id)) chips.push(el('span', { class: 'gm-wk own', title: 'Owner' }, '@' + String(t.owner_name).split('@')[0]));
    if (showBox) chips.push(boxTag(t.mailbox));
    if (t.folder === 'system' && S.folder !== 'updates' && t.mail_class) chips.push(el('span', { class: 'gm-chip amber' }, String(t.mail_class).replace(/_/g, ' ')));
    if (t.snoozed_until && S.folder === 'snoozed') chips.push(el('span', { class: 'gm-chip blue' }, 'until ' + listDate(t.snoozed_until)));
    const mid = el('div', { class: 'gm-mid' }, [
      el('span', { class: 'gm-subj' }, subject),
      snippet ? el('span', { class: 'gm-snip' }, snippet) : null,
    ]);
    const tagsCell = el('div', { class: 'gm-tags' }, chips);
    const hover = el('div', { class: 'gm-hover' }, [
      S.canDraft && S.folder !== 'trash' ? (t.archived ? ib('unarchive', 'Move to Inbox', () => act([key], 'unarchive')) : ib('archive', 'Archive', () => act([key], 'archive'))) : null,
      S.canSend ? (S.folder === 'trash' ? ib('unarchive', 'Restore', () => act([key], 'untrash')) : ib('trash', 'Delete', () => act([key], 'trash'))) : null,
      unread ? ib('read', 'Mark as read', () => act([key], 'read')) : ib('unread', 'Mark as unread', () => act([key], 'unread')),
      S.canDraft && S.folder !== 'trash' ? ib('clock', 'Snooze', () => openSnooze([key])) : null,
    ].filter(Boolean));

    const row = el('div', {
      class: 'gm-row' + (unread ? ' unread' : '') + (selected ? ' sel' : ''), role: 'row', tabindex: '0', 'data-key': key,
      onClick: (e) => {
        if (e.metaKey || e.ctrlKey) { window.open(hrefFor({ thread: key }), '_blank'); return; }
        if (S.sel.size && MOBILE()) { toggleSel(); return; }
        openRow(t);
      },
      onKeydown: (e) => { if (e.key === 'Enter') openRow(t); },
    }, [
      el('div', { class: 'gm-c-cb' }, cb),
      el('div', { class: 'gm-c-star' }, star),
      el('div', { class: 'gm-c-av' }, av),
      fromCell, mid, tagsCell,
      el('div', { class: 'gm-date', title: fmtDateTime(t.last_at) }, listDate(t.last_at)),
      hover,
    ]);
    // long-press selects on a phone, like the Gmail app
    let lp = null;
    row.addEventListener('touchstart', () => { lp = setTimeout(() => { lp = 'fired'; toggleSel(); }, 480); }, { passive: true });
    row.addEventListener('touchend', (e) => { if (lp === 'fired') e.preventDefault(); clearTimeout(lp); lp = null; });
    row.addEventListener('touchmove', () => { clearTimeout(lp); lp = null; }, { passive: true });
    return row;
  }

  function openRow(t) {
    // A "new message" draft with no conversation behind it opens in the composer, as in Gmail.
    if (t.has_draft && !t.has_in && !t.has_sent) { openDraftComposer(t.thread_key, {}); return; }
    S.pushedThread = true;
    nav({ thread: t.thread_key }, { markRead: true });
  }

  // ── actions ──
  const UNDO = { archive: 'unarchive', unarchive: 'archive', trash: 'untrash', untrash: 'trash', snooze: 'unsnooze', star: 'unstar', unstar: 'star', read: 'unread', unread: 'read' };
  const DONE = {
    archive: 'archived', unarchive: 'moved to Inbox', trash: 'moved to Trash', untrash: 'restored', snooze: 'snoozed',
    unsnooze: 'unsnoozed', star: 'starred', unstar: 'unstarred', read: 'marked as read', unread: 'marked as unread',
  };
  function leavesView(action) {
    const f = S.folder;
    return (action === 'archive' && (f === 'inbox' || f === 'updates'))
      || (action === 'trash' && f !== 'trash' && f !== 'drafts')
      || (action === 'untrash' && f === 'trash')
      || (action === 'snooze' && f !== 'snoozed')
      || (action === 'unsnooze' && f === 'snoozed')
      || (action === 'unstar' && f === 'starred');
  }
  async function act(keys, action, opts = {}) {
    try { await mailThreadAction(keys, action, opts.until); }
    catch (e) { toast(mailErr(e), 'error'); return false; }
    const gone = leavesView(action);
    for (const t of S.threads) if (keys.includes(t.thread_key)) {
      if (action === 'star') t.starred = true;
      if (action === 'unstar') t.starred = false;
      if (action === 'read') t.unread = 0;
      if (action === 'unread') t.unread = Math.max(1, Number(t.unread || 0));
      if (action === 'archive') t.archived = true;
      if (action === 'unarchive') t.archived = false;
      if (action === 'trash') t.trashed = true;
      if (action === 'untrash') t.trashed = false;
    }
    if (S.msgs && keys.includes(S.openKey)) {
      S.msgs.forEach(m => {
        if (action === 'star' || action === 'unstar') m.starred = action === 'star';
        if (action === 'archive' || action === 'unarchive') m.archived = action === 'archive';
        if (action === 'trash' || action === 'untrash') m.trashed = action === 'trash';
      });
    }
    let nextKey = null;
    if (gone) {
      if (S.thread && keys.includes(S.thread)) {
        const i = S.threads.findIndex(t => t.thread_key === S.thread);
        const nxt = S.threads.slice(i + 1).find(t => !keys.includes(t.thread_key));
        nextKey = nxt ? nxt.thread_key : null;
      }
      S.threads = S.threads.filter(t => !keys.includes(t.thread_key));
      S.total = Math.max(0, S.total - keys.length);
    }
    keys.forEach(k => S.sel.delete(k));
    if (!opts.quiet || gone) {
      const what = keys.length === 1 ? 'Conversation' : keys.length + ' conversations';
      snack(what + ' ' + DONE[action] + '.', UNDO[action] ? async () => {
        try { await mailThreadAction(keys, UNDO[action]); } catch (e) { toast(mailErr(e), 'error'); return; }
        reloadAll();
      } : null);
    }
    loadStats();
    if (S.thread && keys.includes(S.thread) && gone) {
      if (nextKey && !MOBILE()) nav({ thread: nextKey }, { replace: true, markRead: true });
      else backToList();
    } else if (S.thread && action === 'unread' && keys.includes(S.thread)) {
      backToList();
    } else {
      paintMain();
    }
    return true;
  }

  async function moveFolder(keys, folder) {
    try { for (const k of keys) await mailSetFolder(k, folder); }
    catch (e) { toast(mailErr(e), 'error'); return; }
    snack((keys.length === 1 ? 'Conversation' : keys.length + ' conversations') + ' moved to ' + (folder === 'system' ? 'Updates' : 'Primary') + '.',
      async () => { try { for (const k of keys) await mailSetFolder(k, folder === 'system' ? 'inbox' : 'system'); } catch (e) { toast(mailErr(e), 'error'); } reloadAll(); });
    S.threads = S.threads.filter(t => !keys.includes(t.thread_key));
    keys.forEach(k => S.sel.delete(k));
    loadStats();
    if (S.thread && keys.includes(S.thread)) backToList(); else paintMain();
  }

  async function setWork(keys, status) {
    try { await mailSetStatus(keys, status); }
    catch (e) { toast(mailErr(e), 'error'); return; }
    snack((keys.length === 1 ? 'Conversation' : keys.length + ' conversations') + (status === 'done' ? ' marked done.' : ' reopened.'));
    S.sel.clear();
    if (status === 'done' && S.thread && keys.includes(S.thread)) { backToList(); }
    S.listLoaded = false; loadList({ silent: true }); loadStats();
  }
  async function assignTo(keys, owner, name) {
    try { await mailAssign(keys, owner); }
    catch (e) { toast(mailErr(e), 'error'); return; }
    snack((keys.length === 1 ? 'Conversation' : keys.length + ' conversations') + ' assigned to ' + name + '.');
    loadList({ silent: true }); loadStats();
  }

  function backToList() {
    flushReply();
    if (S.pushedThread && history.length > 1) { S.pushedThread = false; history.back(); }
    else nav({ thread: null }, { replace: true });
  }

  // Gmail snackbar: bottom-left, one at a time, with Undo.
  let snackEl = null, snackT = null;
  function snack(text, undo) {
    if (snackEl) snackEl.remove();
    clearTimeout(snackT);
    snackEl = el('div', { class: 'gm-snack', role: 'status' }, [
      el('span', null, text),
      undo ? el('button', { type: 'button', class: 'gm-snack-undo', onClick: () => { snackEl.remove(); undo(); } }, 'Undo') : null,
      el('button', { type: 'button', class: 'gm-snack-x', 'aria-label': 'Close', onClick: () => snackEl.remove() }, ic('x', 18)),
    ]);
    document.body.appendChild(snackEl);
    snackT = setTimeout(() => { if (snackEl) snackEl.remove(); }, 7000);
  }

  // Snooze: Gmail's list of times, in the CC dialog (a bottom sheet on phones).
  function openSnooze(keys) {
    const at = (d, h) => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x; };
    const now = new Date();
    const addDays = (n) => { const x = new Date(now); x.setDate(x.getDate() + n); return x; };
    const opts = [];
    if (now.getHours() < 17) opts.push(['Later today', at(now, 18)]);
    opts.push(['Tomorrow', at(addDays(1), 8)]);
    const dow = now.getDay();
    if (dow >= 1 && dow <= 3) opts.push(['Later this week', at(addDays(2), 8)]);
    if (dow >= 1 && dow <= 5) opts.push(['This weekend', at(addDays(6 - dow), 8)]);
    opts.push(['Next week', at(addDays(((8 - dow) % 7) || 7), 8)]);
    const fmt = (d) => d.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    let dlg;
    const pick = async (d) => { try { dlg.close(); } catch (_) {} await act(keys, 'snooze', { until: d.toISOString() }); };
    const custom = el('input', { type: 'datetime-local', class: 'cc-input', style: 'max-width:240px' });
    const body = el('div', { class: 'gm-snooze' }, [
      ...opts.map(([label, d]) => el('button', { type: 'button', class: 'gm-snooze-i', onClick: () => pick(d) },
        [el('span', null, label), el('span', { class: 'gm-snooze-t' }, fmt(d))])),
      el('div', { class: 'gm-snooze-custom' }, [
        el('span', null, 'Pick date & time'), custom,
        el('button', { type: 'button', class: 'lb-btn lb-btn-primary lb-btn-sm', onClick: () => {
          const d = custom.value ? new Date(custom.value) : null;
          if (!d || isNaN(d) || d <= new Date()) { toast('Pick a time in the future.'); return; }
          pick(d);
        } }, 'Save'),
      ]),
    ]);
    dlg = openDrawer('Snooze until…', body, { size: 'sm', subtitle: 'It comes back to the Inbox by itself' });
  }

  // ── thread view ──
  async function openThread(key, markRead) {
    const seq = ++threadSeq;
    S.thread = key; S.openKey = key; S.msgs = null; S.reply = null; S.expanded = new Set(); S.showImages = new Set();
    loadCard(key);
    root.classList.add('in-thread');
    progress.hidden = false;
    paintThread();
    let msgs;
    try { msgs = await mailThread(key, !!markRead); }
    catch (e) {
      if (seq !== threadSeq) return;
      progress.hidden = true;
      mount(mainHost, [threadToolbar([]), el('div', { class: 'gm-empty' }, [mailErr(e), ' ', el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => openThread(key, markRead) }, 'Try again')])]);
      return;
    }
    if (seq !== threadSeq) return;
    progress.hidden = true;
    S.msgs = Array.isArray(msgs) ? msgs : [];
    S.viewing = null; pingViewing(key);
    if (markRead) {
      const t = S.threads.find(x => x.thread_key === key);
      if (t) t.unread = 0;
      loadStats();
    }
    // Gmail: the newest message and anything unread are open; older read ones are folded.
    const shown = S.msgs.filter(m => m.status !== 'draft');
    shown.forEach((m, i) => { if (i === shown.length - 1 || (m.direction === 'in' && !m.read_at) || shown.length <= 2 || m.status === 'failed') S.expanded.add(m.id); });   // a message that was not delivered opens too, so Send again is never hidden in a folded card
    const draft = S.msgs.find(m => m.status === 'draft' && m.mail_class !== 'compose');
    if (draft) S.reply = { mode: 'reply', html: draft.body_html || '', draftId: draft.id, savedAt: draft.created_at, dirty: false,
      atts: (Array.isArray(draft.attachments) ? draft.attachments : []).filter(a => a && a.path).map(a => Object.assign({}, a)), gone: [] };
    paintThread();
    window.scrollTo(0, 0);
  }

  // bl_mail_0582 Phase 3 #1: the sender's LoadBoot record beside the conversation (cc_mail_sender_card).
  // Fetched in parallel with the thread and painted into its own <aside>, so a late answer never repaints the
  // reply editor. Cached per thread for the session; Refresh / reloadAll clear it.
  const cardCache = new Map();
  let sideEl = null;
  async function loadCard(key, force) {
    if (!force && cardCache.has(key)) return;
    cardCache.set(key, null);
    let c;
    try { c = await mailSenderCard(key); c = c || { none: true }; }
    catch (e) { c = { error: mailErr(e) }; }
    cardCache.set(key, c);
    if (S.thread === key && sideEl && sideEl.isConnected) mount(sideEl, cardBody(key));
  }
  const ORG_HREF = { carrier: '#/carrier?id=', broker: '#/broker?id=', shipper: '#/shipper?id=' };
  const REQ_TXT = { missing: 'missing', pending: 'in review', rejected: 'rejected', expired: 'expired' };
  function spSec(title, kids) { return el('section', { class: 'gm-sp-sec' }, [el('h4', null, title), ...kids]); }
  function spLine(k, v, cls) { return el('div', { class: 'gm-sp-ln' + (cls ? ' ' + cls : '') }, [el('span', { class: 'gm-sp-k' }, k), el('span', { class: 'gm-sp-v' }, v)]); }
  const unknownTxt = () => el('span', { class: 'gm-sp-unk' }, 'unknown');
  function touch(x, label) {
    if (!x || !x.at) return spLine(label, 'none on record');
    const dir = x.direction === 'in' || x.direction === 'inbound' ? 'from them' : 'from us';
    const extra = x.status && label === 'Call' ? ' · ' + x.status + (x.duration_sec ? ' ' + Math.round(x.duration_sec / 60) + ' min' : '') : '';
    return spLine(label, relAgo(x.at) + ' · ' + dir + extra);
  }
  // bl_mail_0584 — Mail server connections. A staff inbox connected over IMAP (dmail_accounts, password in Supabase Vault
  // through the existing cc_dmail_account_save) lets "Attach to carrier" fetch files straight from the mail server. Staff
  // inboxes live here, not in Dispatcher email (that list hides hello@ / billing@ / loads@). dispatch@ is shown read-only:
  // it holds the dispatcher aliases, so it is managed there. Never assignable from here.
  function openMailServers() {
    const body = el('div', { class: 'gm-ms' }, 'Loading…');
    openDrawer('Mail server connections', body, { size: 'md' });
    const PILLS = { active: ['Connected', 'g'], unverified: ['Needs a connection test', 'a'], error: ['Connection problem', 'r'], paused: ['Paused', 'm'] };
    let editing = null;
    async function paint() {
      let d;
      try { d = await ccDmailOverview(); if (d && d.error) throw new Error(d.error); } catch (e) { mount(body, el('div', { class: 'gm-ms-note' }, humanizeError(e))); return; }
      const acc = d.accounts || [];
      mount(body, [
        el('p', { class: 'gm-ms-note' }, 'A connected inbox lets “Attach to carrier” take files straight from the mail server. The password is encrypted in Supabase Vault and is never shown again. These inboxes stay staff-only.'),
        ...BOX_DEFAULTS.map((b) => row(b, acc.find((a) => String(a.address).toLowerCase() === b.mailbox))),
      ]);
    }
    async function test(a, b) {
      b.disabled = true; b.textContent = 'Testing…';
      try { const r = await dmailAct({ action: 'verify', account: a.id }); toast(r && r.ok ? a.address + ' connected' + (r.added ? ' · ' + r.added + ' email(s) pulled' : '') : 'Connection failed: ' + ((r && r.error) || 'unknown'), r && r.ok ? 'success' : 'error'); }
      catch (e) { toast(humanizeError(e), 'error'); }
      paint();
    }
    function row(b, a) {
      const P = a ? (PILLS[a.status] || PILLS.unverified) : ['Not connected', 'm'];
      const head = el('div', { class: 'gm-ms-head' }, [el('span', { class: 'gm-ms-dot', style: 'background:' + b.color }), el('b', null, b.label), el('span', { class: 'gm-ms-addr' }, b.mailbox), el('span', { class: 'gm-ms-pill ' + P[1] }, P[0])]);
      const lines = [head];
      if (a && a.last_error && a.status !== 'active') lines.push(el('div', { class: 'gm-ms-err' }, a.last_error));
      if (a && a.last_sync_at) lines.push(el('div', { class: 'gm-ms-sub' }, 'Last sync ' + fmtDateTime(a.last_sync_at)));
      if (b.mailbox === 'dispatch@loadboot.com') {
        lines.push(el('div', { class: 'gm-ms-sub' }, 'Holds the dispatcher aliases, so it is managed in Dispatcher email.'));
        return el('div', { class: 'gm-ms-row' }, lines);
      }
      if (editing === b.mailbox) {
        const pw = el('input', { type: 'password', class: 'gm-ms-in', placeholder: 'Mailbox password (Namecheap Private Email)', autocomplete: 'new-password' });
        const save = el('button', { type: 'button', class: 'gm-ms-btn pri', onClick: async () => {
          if (!pw.value) { toast('Enter the mailbox password', 'error'); return; }
          save.disabled = true; save.textContent = 'Saving…';
          try {
            const r = await ccDmailAccountSave(a ? { id: a.id, address: b.mailbox, password: pw.value } : { address: b.mailbox, display_name: b.from_name, password: pw.value });
            pw.value = '';
            if (!r || r.error) throw new Error((r && r.error) || 'save failed');
            editing = null; toast('Password stored in the vault — testing the connection…', 'info');
            const v = await dmailAct({ action: 'verify', account: r.id || (a && a.id) });
            toast(v && v.ok ? b.mailbox + ' connected' : 'Connection failed: ' + ((v && v.error) || 'unknown'), v && v.ok ? 'success' : 'error');
          } catch (e) { toast(humanizeError(e), 'error'); }
          paint();
        } }, 'Save & connect');
        lines.push(el('div', { class: 'gm-ms-form' }, [pw, save, el('button', { type: 'button', class: 'gm-ms-btn', onClick: () => { editing = null; paint(); } }, 'Cancel')]));
      } else {
        const btns = [el('button', { type: 'button', class: 'gm-ms-btn' + (a ? '' : ' pri'), onClick: () => { editing = b.mailbox; paint(); } }, a ? 'Change password' : 'Connect')];
        if (a) { const t = el('button', { type: 'button', class: 'gm-ms-btn', onClick: () => test(a, t) }, 'Test connection'); btns.push(t); }
        lines.push(el('div', { class: 'gm-ms-form' }, btns));
      }
      return el('div', { class: 'gm-ms-row' }, lines);
    }
    paint();
  }

  // bl_mail_0583 — Phase 3 #2: put an emailed file onto the carrier's document slot. The relay cuts body_text at
  // 20,000 chars, so the bytes come from the mail server through the dmail "attachment" action (IMAP-connected
  // mailboxes only — today dispatch@). Anything else: save it from webmail and pick it here. Same audited path as
  // staffUpload.js (uploadDocumentForCarrier + cc_staff_upload_document, source 'email'); approval stays a human step.
  const attCache = new Map();
  // bl_mail_0595: files on each incoming email, read from the IMAP copy. Only types a browser shows safely can open in a
  // tab; anything else (HTML above all) only downloads, so an emailed file can never run inside the Command Center.
  const threadAtt = new Map();
  const OPEN_OK = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'];
  function threadFiles(thread) {
    if (!threadAtt.has(thread)) threadAtt.set(thread, mailAttachments(thread).then((r) => { const it = (r && r.items) || []; if (!it.length) threadAtt.delete(thread); return it; }).catch(() => { threadAtt.delete(thread); return []; }));
    return threadAtt.get(thread);
  }
  async function fetchMailFile(a) {
    const blob = await dmailAct({ action: 'attachment', account: a.account, id: a.dmail_id, idx: a.idx });
    if (!(blob instanceof Blob)) throw new Error('The mail server did not return the file — try again.');
    return blob;
  }
  // bl_mail_0605 — files WE attached to a composed message (mail_messages.attachments rows that carry a storage path).
  const attSize = (n) => !n ? '' : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';
  function sentFilesRow(m) {
    const list = (Array.isArray(m.attachments) ? m.attachments : []).filter(a => a && a.path);
    if (!list.length) return null;
    return el('div', { class: 'gm-att-row gm-att-sent' }, list.map(a => el('button', { type: 'button', class: 'gm-att-chip', title: 'Open ' + (a.filename || 'file'),
      onClick: async () => { try { window.open(await mailAttachUrl(a.path), '_blank', 'noopener'); } catch (e) { toast(mailErr(e), 'error'); } } },
      [ic('clip', 16), el('span', { class: 'gm-att-name' }, a.filename || 'file'), el('span', { class: 'gm-att-size' }, attSize(a.size))])));
  }
  function mailFilesRow(m) {
    if (!can('documents.review') || m.direction === 'out' || m.source === 'imap') return null;
    const host = el('div', { class: 'gm-files' });
    threadFiles(S.thread).then((items) => {
      const mine = items.filter((a) => a.mail_id === m.id);
      if (!mine.length) return;
      mount(host, mine.map((a) => {
        const type = String(a.type || '').toLowerCase();
        const open = el('button', { type: 'button', class: 'gm-file-btn', onClick: async () => {
          const w = window.open('', '_blank'); if (w) w.opener = null;
          open.disabled = true;
          try {
            const url = URL.createObjectURL(new Blob([await fetchMailFile(a)], { type }));
            if (w) w.location.href = url; else toast('Your browser blocked the new tab — use Download.', 'error');
            setTimeout(() => URL.revokeObjectURL(url), 120000);
          } catch (e) { if (w) w.close(); toast(humanizeError(e), 'error'); }
          open.disabled = false;
        } }, 'Open');
        const dl = el('button', { type: 'button', class: 'gm-file-btn', onClick: async () => {
          dl.disabled = true;
          try {
            const url = URL.createObjectURL(await fetchMailFile(a));
            const link = el('a', { href: url, download: a.name || 'attachment' }); document.body.appendChild(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } catch (e) { toast(humanizeError(e), 'error'); }
          dl.disabled = false;
        } }, 'Download');
        return el('div', { class: 'gm-file' }, [ic('file', 18), el('span', { class: 'gm-file-n', title: a.name || '' }, a.name || 'attachment'), el('span', { class: 'gm-file-s' }, sizeTxt(a.size)), OPEN_OK.includes(type) ? open : null, dl]);
      }));
    });
    return host;
  }
  // bl_mail_0595: a sender whose address is not on file (a personal mailbox, say) can still have the file put on the right
  // carrier: staff search for the carrier here; the same attach rows and audited upload path are used.
  const pickedCarrier = new Map();
  function carrierPicker(key) {
    const q = el('input', { class: 'gm-sp-sel', type: 'search', placeholder: 'Carrier name, MC or DOT' });
    const out = el('div');
    const find = async () => {
      const t = q.value.trim(); if (t.length < 2) { mount(out, el('div', { class: 'gm-sp-note' }, 'Type at least 2 characters.')); return; }
      mount(out, el('div', { class: 'gm-sp-note' }, 'Searching…'));
      let rows = []; try { rows = ((await globalSearch(t, 12)) || []).filter((r) => r.kind === 'carrier'); } catch (e) { mount(out, el('div', { class: 'gm-sp-note' }, humanizeError(e))); return; }
      mount(out, rows.length ? rows.map((r) => el('button', { type: 'button', class: 'gm-linkbtn gm-sp-pick', onClick: () => { pickedCarrier.set(key, { id: r.id, name: r.label }); if (sideEl && sideEl.isConnected) mount(sideEl, cardBody(key)); } }, r.label + (r.sublabel ? ' · ' + r.sublabel : ''))) : el('div', { class: 'gm-sp-note' }, 'No carrier found.'));
    };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
    return [el('div', { class: 'gm-sp-note' }, 'Check that this person speaks for the carrier before attaching. The file still needs approving.'),
      el('div', { class: 'gm-sp-attr' }, [q, el('button', { type: 'button', class: 'gm-sp-btn', onClick: find }, 'Find')]), out];
  }
  const DOC_TYPES = [['', '— what is it? —'], ['insurance', 'Insurance (COI)'], ['authority', 'MC authority'], ['w9', 'W-9'],
    ['bank_check', 'Bank verification'], ['noa', 'Factoring NOA'], ['mcs150', 'MCS-150'], ['other', 'Other']];
  function guessType(name) {
    const n = String(name || '').toLowerCase();
    if (/\bcoi\b|insur|acord|certificate/.test(n)) return 'insurance';
    if (/w[-_ ]?9/.test(n)) return 'w9';
    if (/authority|\bmc[-_ ]?\d|\bmc\b|operating/.test(n)) return 'authority';
    if (/\bnoa\b|factor|assignment/.test(n)) return 'noa';
    if (/mcs[-_ ]?150/.test(n)) return 'mcs150';
    if (/void|cheque|check|bank/.test(n)) return 'bank_check';
    return '';
  }
  async function loadAtt(key, org, force) {
    const ck = key + '|' + org;
    if (!force && attCache.has(ck)) return;
    attCache.set(ck, null);
    let r; try { r = await mailAttachments(key, org); } catch (e) { r = { error: mailErr(e) }; }
    attCache.set(ck, r || { items: [] });
    if (S.thread === key && sideEl && sideEl.isConnected) mount(sideEl, cardBody(key));
  }
  function sizeTxt(b) { b = Number(b) || 0; return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  async function putOnFile(carrier, file, type, note) {
    const up = await uploadDocumentForCarrier(file, type, carrier.user_id);
    return staffUploadDocument({ carrier: carrier.user_id, type, path: up.path, fileName: up.fileName, source: 'email', sourceNote: note });
  }
  function attachRow(carrier, label, sub, getFile, note) {
    const sel = el('select', { class: 'gm-sp-sel' }, DOC_TYPES.map(([v, l]) => el('option', { value: v }, l)));
    sel.value = guessType(label);
    const out = el('div', { class: 'gm-sp-mut' });
    const btn = el('button', { type: 'button', class: 'gm-sp-btn', onClick: async () => {
      if (!sel.value) { out.textContent = 'Choose what the document is first.'; return; }
      btn.disabled = true; btn.textContent = 'Attaching…'; out.textContent = '';
      try {
        const file = await getFile(); if (!file) throw new Error('Choose the file first.');
        const r = await putOnFile(carrier, file, sel.value, note());
        mount(out, ['On ' + (carrier.name || 'their') + ' file · in review. ', el('a', { href: '#/documents?open=' + encodeURIComponent((r && r.id) || '') }, 'Review now')]);
        btn.textContent = 'Attached'; toast('Attached to ' + (carrier.name || 'carrier') + ' — still needs approving', 'success');
      } catch (e) { out.textContent = humanizeError(e); btn.disabled = false; btn.textContent = 'Attach'; }
    } }, 'Attach');
    return el('div', { class: 'gm-sp-att' }, [el('div', { class: 'gm-sp-attn' }, [label, sub ? el('span', { class: 'gm-sp-mut' }, ' · ' + sub) : null]),
      el('div', { class: 'gm-sp-attr' }, [sel, btn]), out]);
  }
  function attachSection(key, o) {
    const ck = key + '|' + o.id;
    const r = attCache.get(ck);
    if (r === undefined) { loadAtt(key, o.id); return [el('div', { class: 'gm-sp-note' }, 'Checking attachments…')]; }
    if (r === null) return [el('div', { class: 'gm-sp-note' }, 'Checking attachments…')];
    if (r.error) return [el('div', { class: 'gm-sp-note' }, [r.error, ' ', el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => loadAtt(key, o.id, true) }, 'Try again')])];
    const carrier = r.carrier;
    if (!carrier || !carrier.user_id) return [el('div', { class: 'gm-sp-note' }, 'This carrier has no owner account, so a file cannot be put on its record yet.')];
    const rows = (r.items || []).map(a => attachRow(carrier, a.name || 'attachment', sizeTxt(a.size),
      async () => {
        const blob = await dmailAct({ action: 'attachment', account: a.account, id: a.dmail_id, idx: a.idx });
        if (!(blob instanceof Blob)) throw new Error('The mail server did not return the file — try again.');
        return new File([blob], a.name || 'attachment', { type: a.type || blob.type || 'application/octet-stream' });
      },
      () => 'Emailed by ' + (a.from || 'sender') + ' on ' + fmtDateTime(a.at) + ' — "' + (decodeSubject(a.subject) || '(no subject)') + '" (CC Mailbox)'));
    const pick = el('input', { type: 'file', class: 'gm-sp-file', accept: '.pdf,.jpg,.jpeg,.png,.webp,.heic' });
    const manual = attachRow(carrier, 'Upload a file instead', 'saved from webmail', async () => pick.files && pick.files[0],
      () => 'Emailed by ' + (cardCache.get(key)?.email || 'sender') + ' — saved from webmail and attached in CC Mailbox');
    manual.insertBefore(pick, manual.children[1]);
    pick.addEventListener('change', () => { const f = pick.files && pick.files[0]; const s = manual.querySelector('select'); if (f && s && !s.value) s.value = guessType(f.name); });
    return [
      rows.length ? null : el('div', { class: 'gm-sp-note' }, 'No file here can be fetched from the mail server — this inbox is not connected over IMAP yet (plug icon at the top → Mail server connections). Until then, save it from webmail and pick it below.'),
      ...rows, manual,
    ];
  }
  function cardBody(key) {
    const c = cardCache.get(key);
    if (!c) return el('div', { class: 'gm-sp-load' }, 'Loading sender…');
    if (c.error) return el('div', { class: 'gm-sp-load' }, [c.error, ' ', el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => loadCard(key, true) }, 'Try again')]);
    if (c.none) return el('div', { class: 'gm-sp-load' }, 'No outside sender on this conversation.');
    const o = c.org || null;
    const who = (c.contact && c.contact.name) || c.peer_name || c.email;
    const role = String(c.role || 'unknown');
    const head = el('div', { class: 'gm-sp-head' }, [
      avatar(who, 40),
      el('div', { class: 'gm-sp-who' }, [
        el('div', { class: 'gm-sp-name' }, who),
        el('div', { class: 'gm-sp-mail' }, c.email),
        c.contact && c.contact.phone ? el('div', { class: 'gm-sp-mail' }, c.contact.phone) : null,
        el('div', null, [el('span', { class: 'gm-wk r-' + role }, role), o && o.is_demo ? el('span', { class: 'gm-wk' }, 'demo account') : null]),
      ]),
    ]);
    const secs = [head];
    if (!c.matched || !o) {
      secs.push(el('div', { class: 'gm-sp-note' }, 'This address is not matched to a LoadBoot carrier, broker or shipper.'));
      if (can('documents.review')) {
        const pc = pickedCarrier.get(key);
        secs.push(spSec('Attach to carrier', pc
          ? [el('div', { class: 'gm-sp-ln' }, [el('span', { class: 'gm-sp-k' }, pc.name), el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => { pickedCarrier.delete(key); mount(sideEl, cardBody(key)); } }, 'Change')]), ...attachSection(key, pc)]
          : carrierPicker(key)));
      }
    } else {
      const href = ORG_HREF[o.kind] && can(o.kind === 'carrier' ? 'carriers.view' : 'comm.view') ? ORG_HREF[o.kind] + encodeURIComponent(o.id) : null;
      secs.push(spSec(titleCase(o.kind || 'organization'), [
        el('div', { class: 'gm-sp-org' }, href ? el('a', { href }, o.name || '(no name)') : (o.name || '(no name)')),
        spLine('Status', o.status || unknownTxt()),
        spLine('MC', o.mc || 'not on file'),
        spLine('DOT', o.dot || 'not on file'),
        o.kind === 'carrier' && c.onboarding_stage ? spLine('Onboarding', String(c.onboarding_stage).replace(/_/g, ' ')) : null,
      ]));
      if (o.kind === 'carrier') {
        const req = Array.isArray(c.requirements) ? c.requirements : [];
        const gaps = req.filter(r => r.status !== 'valid');
        secs.push(spSec('Documents', gaps.length
          ? gaps.map(r => el('div', { class: 'gm-sp-ln gm-sp-gap' }, [el('span', { class: 'gm-sp-k' }, r.label), el('span', { class: 'gm-sp-v s-' + r.status }, REQ_TXT[r.status] || r.status)]))
          : [el('div', { class: 'gm-sp-ok' }, 'All ' + req.length + ' required documents valid')]));
        if (can('documents.review')) secs.push(spSec('Attach to carrier', attachSection(key, o)));
        const d = c.dispatcher;
        secs.push(spSec('Dispatcher', [d ? spLine(d.name || 'Assigned', d.status === 'paused' ? 'paused' : 'active') : el('div', { class: 'gm-sp-note' }, 'No active dispatcher')]));
      }
      const loads = Array.isArray(c.open_loads) ? c.open_loads : [];
      secs.push(spSec('Open loads' + (c.open_loads_count ? ' (' + c.open_loads_count + ')' : ''), loads.length
        ? loads.map(l => el('div', { class: 'gm-sp-load-r' }, [
            el('div', null, (l.origin || '?') + ' → ' + (l.destination || '?')),
            el('div', { class: 'gm-sp-mut' }, String(l.status || '').replace(/_/g, ' ') + (l.pickup_date ? ' · pickup ' + listDate(l.pickup_date + 'T12:00:00') : '')),
          ]))
        : [el('div', { class: 'gm-sp-note' }, 'None open')]));
      secs.push(spSec('Last contact', c.comms_known
        ? [touch(c.last_whatsapp, 'WhatsApp'), touch(c.last_sms, 'SMS'), touch(c.last_call, 'Call')]
        : [el('div', { class: 'gm-sp-note' }, 'WhatsApp, SMS and calls are only linked to carriers — unknown for this ' + (o.kind || 'sender') + '.')]));
    }
    const mails = Array.isArray(c.emails) ? c.emails : [];
    secs.push(spSec('Recent emails', mails.length ? mails.map(m => {
      const here = m.thread_key === key;
      return el(here ? 'div' : 'a', Object.assign({ class: 'gm-sp-mailr' + (here ? ' here' : '') },
        here ? {} : { href: hrefFor({ thread: m.thread_key }), onClick: (e) => { e.preventDefault(); flushReply(); nav({ thread: m.thread_key }, { markRead: true }); } }), [
        el('span', { class: 'gm-sp-dir', title: m.direction === 'in' ? 'Received' : 'Sent' }, m.direction === 'in' ? '↙' : '↗'),
        el('span', { class: 'gm-sp-subj' }, decodeSubject(m.subject) || '(no subject)'),
        el('span', { class: 'gm-sp-mut' }, here ? 'this one' : listDate(m.created_at)),
      ]);
    }) : [el('div', { class: 'gm-sp-note' }, 'None')]));
    return secs;
  }

  // bl_mail_0577: owner, deadline and "someone else is on this" above the conversation
  function workBanner(t) {
    const bits = [];
    if (S.viewing) bits.push(el('div', { class: 'gm-wban warn' }, S.viewing + ' has this conversation open right now — check with them before you reply, so the sender does not get two answers.'));
    if (t && (t.reply_due_at || t.work_status)) {
      const line = [];
      if (t.work_status === 'open' && t.reply_due_at) line.push(el('span', { class: 'gm-wk due l' + Number(t.sla_level || 0) }, dueText(t.reply_due_at)), ' Reply by ' + fmtDateTime(t.reply_due_at));
      else if (t.work_status === 'waiting') line.push(el('span', { class: 'gm-wk wait' }, 'waiting on them'), ' A sent message is on file. A new incoming reply brings this back to Needs reply.');
      else if (t.work_status === 'done') line.push(el('span', { class: 'gm-wk' }, 'done'));
      if (t.urgency && t.work_status === 'open') line.push(' · ' + t.urgency + (t.urgency_reason ? ' — ' + t.urgency_reason : ''));
      if (t.owner_name) line.push(' · Owner: ' + t.owner_name);
      bits.push(el('div', { class: 'gm-wban' }, line));
    }
    return bits.length ? el('div', { class: 'gm-wbans' }, bits) : null;
  }

  function threadToolbar(msgs) {
    const key = S.thread;
    const row = S.threads.find(t => t.thread_key === key);
    const st = {
      thread_key: key,
      starred: row ? !!row.starred : !!(msgs[0] && msgs[0].starred),
      archived: row ? !!row.archived : !!(msgs[0] && msgs[0].archived),
      trashed: row ? !!row.trashed : !!(msgs[0] && msgs[0].trashed),
      work_status: row ? row.work_status : null,
    };
    const anyUnread = msgs.some(m => m.direction === 'in' && !m.read_at);
    const idx = S.threads.findIndex(t => t.thread_key === key);
    const go = (i) => { const t = S.threads[i]; if (t) { flushReply(); nav({ thread: t.thread_key }, { replace: true, markRead: true }); } };
    return el('div', { class: 'gm-tb gm-tb-thread' }, [
      el('div', { class: 'gm-tb-l' }, [
        ib('back', 'Back to ' + folderTitle(), () => backToList()),
        ...(msgs.length ? threadActions([key], { anyUnread, anyStarred: st.starred, rows: [st] }) : []),
      ]),
      el('div', { class: 'gm-pager' }, [
        idx >= 0 && S.total ? el('span', { class: 'gm-range' }, ((S.cursors.length - 1) * PAGE + idx + 1).toLocaleString('en-US') + ' of ' + S.total.toLocaleString('en-US')) : null,
        ib('left', 'Newer', () => go(idx - 1), { disabled: idx <= 0 }),
        ib('right', 'Older', () => go(idx + 1), { disabled: idx < 0 || idx >= S.threads.length - 1 }),
      ]),
    ]);
  }

  function paintThread() {
    fab.hidden = true;
    const msgs = S.msgs || [];
    if (!S.msgs) { mount(mainHost, [threadToolbar([]), el('div', { class: 'gm-empty' }, 'Loading…')]); return; }
    if (!msgs.length) { mount(mainHost, [threadToolbar([]), el('div', { class: 'gm-empty' }, 'This conversation is empty or no longer exists.')]); return; }

    const head = msgs[0];
    const shown = msgs.filter(m => m.status !== 'draft' || m.mail_class === 'compose');
    const wrow = S.threads.find(t => t.thread_key === S.thread);
    const lastIn = [...msgs].reverse().find(m => m.direction === 'in') || null;
    const subject = decodeSubject(head.subject) || '(no subject)';
    const row = S.threads.find(t => t.thread_key === S.thread);
    const starred = row ? !!row.starred : !!head.starred;
    const folderChip = head.trashed ? 'Trash' : (lastIn && lastIn.folder === 'system') ? 'Updates' : (lastIn && !head.archived) ? 'Inbox' : null;

    const subj = el('div', { class: 'gm-th-head' }, [
      el('h2', { class: 'gm-th-subj' }, [
        el('span', null, subject + ' '),
        folderChip ? el('span', { class: 'gm-chip gm-chip-x' }, folderChip) : null,
        head.mailbox ? boxTag(head.mailbox) : null,
      ]),
      el('div', { class: 'gm-th-tools' }, [
        el('button', { type: 'button', class: 'gm-star gm-star-lg' + (starred ? ' on' : ''), title: starred ? 'Starred' : 'Not starred',
          onClick: () => act([S.thread], starred ? 'unstar' : 'star', { quiet: true }) }, ic('star', 22, starred ? 'filled' : '')),
        lastIn && lastIn.peer_email ? el('a', { class: 'gm-ib', title: 'Open in your mail app', 'aria-label': 'Open in your mail app',
          href: 'mailto:' + encodeURIComponent(lastIn.peer_email) + '?subject=' + encodeURIComponent('Re: ' + subject) }, ic('ext')) : null,
      ]),
    ]);

    const cards = [];
    let folded = [];
    const flushFolded = () => {
      if (folded.length >= 2) {
        const n = folded.length; const ids = folded.map(m => m.id);
        cards.push(el('button', { type: 'button', class: 'gm-folded', onClick: () => { ids.forEach(id => S.expanded.add(id)); paintThread(); } },
          el('span', { class: 'gm-folded-n' }, String(n))));
      } else folded.forEach(m => cards.push(messageCard(m, false)));
      folded = [];
    };
    shown.forEach((m, i) => {
      const open = S.expanded.has(m.id);
      if (!open && i > 0 && i < shown.length - 1) { folded.push(m); return; }
      flushFolded();
      cards.push(messageCard(m, open));
    });
    flushFolded();

    sideEl = el('aside', { class: 'gm-sp', 'aria-label': 'Sender record' }, cardBody(S.thread));
    mount(mainHost, [
      threadToolbar(msgs),
      el('div', { class: 'gm-th-wrap' }, [
        el('div', { class: 'gm-th-scroll' }, [
          subj,
          workBanner(wrow),
          el('div', { class: 'gm-msgs' }, cards),
          replyArea(lastIn, head, subject),
        ]),
        sideEl,
      ]),
    ]);
  }

  function messageCard(m, open) {
    const isOut = m.direction === 'out';
    const d = decodeMessage(m);
    const name = isOut ? 'LoadBoot' : (m.peer_name || String(m.peer_email || '').split('@')[0] || 'Sender');
    const email = isOut ? (m.status === 'draft' || m.mail_class === 'compose' ? m.mailbox : replyFromFor(m.mailbox)) : m.peer_email;
    const when = m.status === 'sent' && m.sent_at ? m.sent_at : m.created_at;
    const snippet = previewOf(m, 120);
    const toggle = () => { if (S.expanded.has(m.id)) S.expanded.delete(m.id); else S.expanded.add(m.id); paintThread(); };

    if (!open) {
      return el('div', { class: 'gm-msg gm-msg-c', onClick: toggle }, [
        avatar(isOut ? 'LoadBoot' : (m.peer_name || m.peer_email)),
        el('div', { class: 'gm-msg-c-body' }, [
          el('div', { class: 'gm-msg-c-top' }, [el('span', { class: 'gm-msg-name' }, name),
            el('span', { class: 'gm-msg-date gm-msg-date-l' }, longDate(when)), el('span', { class: 'gm-msg-date gm-msg-date-s' }, listDate(when))]),
          el('div', { class: 'gm-msg-snip' }, m.status === 'draft' ? 'Draft' : (m.source === 'imap' ? '↗ Sent from webmail · ' : '') + snippet),
        ]),
      ]);
    }

    const toLine = isOut ? 'to ' + (m.peer_email || '') : 'to ' + (m.mailbox || 'me');
    const bodyHost = el('div', { class: 'gm-msg-body' });
    if (isOut && d.html) {
      mount(bodyHost, el('div', { class: 'gm-own' }, sanitizeNodes(d.html)));
    } else if (d.html) {
      mount(bodyHost, bodyFrame(m.id, d.html, d.text));
    } else {
      mount(bodyHost, el('div', { class: 'gm-plain' }, d.text || '(empty message)'));
    }
    // bl_mail_0643: a message that was not delivered can be queued again as it is (same gates as a first send).
    const resend = isOut && m.status === 'failed' && S.canSend ? el('button', { type: 'button', class: 'gm-resend', title: 'Send this same message again', onClick: async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      const ok = await askConfirm('Send this message again?', {
        body: 'This emails ' + (m.peer_email || 'the recipient') + ' the same message once more. Last attempt: ' + (m.send_error || 'not delivered') + '.',
        subtitle: 'Outbound email', confirmLabel: 'Send again',
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        const res = await mailResend(m.id);
        snack(res && res.ok === false ? ((res.reason && (res.reason[0].toUpperCase() + res.reason.slice(1))) || 'Not sent again') + '.' : 'Sent again.');
        loadStats(); openThread(S.thread, false);
      } catch (err) { toast(mailErr(err), 'error'); btn.disabled = false; }
    } }, 'Send again') : null;
    const status = m.status === 'draft' ? el('span', { class: 'gm-draft' }, 'Draft') : m.status === 'failed' ? el('span', null, [el('span', { class: 'gm-draft' }, 'Failed: ' + (m.send_error || 'not delivered')), resend]) : null;
    return el('div', { class: 'gm-msg' }, [
      avatar(isOut ? 'LoadBoot' : (m.peer_name || m.peer_email)),
      el('div', { class: 'gm-msg-main' }, [
        el('div', { class: 'gm-msg-h', onClick: (e) => { if (!e.target.closest('button,a')) toggle(); } }, [
          el('div', { class: 'gm-msg-who' }, [
            el('span', { class: 'gm-msg-name' }, name), ' ',
            email ? el('span', { class: 'gm-msg-email' }, '<' + email + '>') : null, ' ', status,
            el('div', { class: 'gm-msg-to' }, toLine),
          ]),
          el('div', { class: 'gm-msg-right' }, [
            el('span', { class: 'gm-msg-date gm-msg-date-l', title: fmtDateTime(when) }, longDate(when)),
            el('span', { class: 'gm-msg-date gm-msg-date-s', title: fmtDateTime(when) }, listDate(when)),
            S.canDraft && m.status !== 'draft' ? ib('reply', 'Reply', () => startReply('reply')) : null,
            S.canDraft && m.status !== 'draft' ? ib('forward', 'Forward', () => startForward(m)) : null,
            m.status === 'draft' && m.mail_class === 'compose' ? el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => openDraftComposer(S.thread, {}) }, 'Edit draft') : null,
          ]),
        ]),
        d.attachments && d.attachments.length
          ? el('div', { class: 'gm-attach' }, [ic('file', 18), ' ' + d.attachments.map(a => a.filename).join(', ') + ' — attachments are not stored yet; open the message in your mail app to get them.'])
          : null,
        sentFilesRow(m),
        mailFilesRow(m),
        bodyHost,
      ]),
    ]);
  }

  /**
   * SECURITY BOUNDARY — inbound HTML.
   *
   * `html` is attacker-controlled: anyone who can email loads@ can put markup here. It is never
   * parsed by this document. The iframe has:
   *   • sandbox WITHOUT allow-scripts      → no JS runs, ever
   *   • sandbox WITHOUT allow-same-origin  → opaque origin: no access to our cookies, storage,
   *                                          Supabase session, or parent DOM
   *   • a CSP meta that blocks every remote fetch, so a tracking pixel cannot phone home and tell
   *     a sender that staff opened their mail. "Display images below" re-renders with img-src https:
   *     — a deliberate, per-message choice (Gmail's own banner).
   *   • allow-popups + <base target="_blank"> so a link the reader clicks still opens, in a new tab
   *   • referrerpolicy=no-referrer so we never leak CC URLs outward
   *
   * The frame cannot self-size (that would need same-origin), so its height is estimated from the
   * content with a Show more toggle.
   */
  function bodyFrame(id, html, text) {
    const showRemote = S.showImages.has(id);
    let expanded = false, showingText = false;
    const hasRemote = /<img[^>]+src\s*=\s*["']?\s*https?:/i.test(html) || /url\(\s*["']?https?:/i.test(html);
    const frame = el('iframe', {
      class: 'gm-frame', sandbox: 'allow-popups allow-popups-to-escape-sandbox',
      referrerpolicy: 'no-referrer', loading: 'lazy', title: 'Message body (isolated)',
    });
    // Estimate the height from the text and the width the frame will get (it cannot measure itself).
    const plainLen = htmlToText(html).length;
    const blocks = (html.match(/<(br|p|div|tr|li|h\d|table)\b/gi) || []).length;
    const cpl = Math.max(28, Math.round((MOBILE() ? window.innerWidth - 36 : Math.min(window.innerWidth - 760, 1100)) / 7.4));
    const est = Math.min(1600, Math.max(140, Math.ceil(plainLen / cpl) * 21 + blocks * 14 + 60));
    const capped = Math.min(est, 560);
    const csp = showRemote
      ? "default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; font-src data:;"
      : "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;";
    frame.setAttribute('srcdoc',
      '<!doctype html><html><head><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="' + csp + '">'
      + '<base target="_blank">'
      + '<style>html,body{margin:0;padding:0 2px;font:14px/1.5 Arial,Helvetica,sans-serif;'
      + 'color:#222;background:#fff;word-break:break-word}img{max-width:100%;height:auto}'
      + 'table{max-width:100%!important}a{color:#1a73e8}</style></head><body>' + html + '</body></html>');
    const setH = () => { frame.style.height = (expanded ? est : capped) + 'px'; };
    setH();
    const plain = el('div', { class: 'gm-plain', hidden: true }, text || htmlToText(html));
    const tools = el('div', { class: 'gm-frame-tools' }, [
      est > capped ? (() => { const b = el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => { expanded = !expanded; b.textContent = expanded ? 'Show less' : 'Show more'; setH(); } }, 'Show more'); return b; })() : null,
      (() => { const b = el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => {
        showingText = !showingText; frame.hidden = showingText; plain.hidden = !showingText;
        b.textContent = showingText ? 'View formatted' : 'View plain text';
      } }, 'View plain text'); return b; })(),
    ].filter(Boolean));
    return el('div', null, [
      hasRemote && !showRemote ? el('div', { class: 'gm-imgbar' }, [
        ic('image', 18), el('span', null, 'Images in this message are hidden. '),
        el('button', { type: 'button', class: 'gm-linkbtn', onClick: () => { S.showImages.add(id); paintThread(); } }, 'Display images below'),
      ]) : null,
      frame, plain, tools,
    ]);
  }

  // ── reply (inline, Gmail style) ──
  function startReply(mode) {
    if (!S.canDraft) return;
    const lastIn = [...(S.msgs || [])].reverse().find(m => m.direction === 'in');
    const head = (S.msgs || [])[0];
    if (!lastIn) {
      // A conversation we started: "Reply" is another new message to the same person, same subject.
      const out = [...(S.msgs || [])].reverse().find(m => m.direction === 'out');
      if (!out) return;
      openCompose({ to: out.peer_email, subject: 'Re: ' + (decodeSubject(head.subject) || '').replace(/^(re|fwd?)\s*:\s*/i, ''), from: out.mailbox });
      return;
    }
    const sig = sigHtml(replyFromFor(lastIn.mailbox));
    if (!S.reply) S.reply = { mode, html: sig ? '<p><br></p>' + sig : '', draftId: null, dirty: false, atts: [], gone: [] };
    paintThread();
    setTimeout(() => { const b = mainHost.querySelector('.gm-reply .gm-editor'); if (b) { b.focus(); b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, 30);
  }
  function startForward(m) {
    const d = decodeMessage(m);
    const who = m.direction === 'out' ? (m.mailbox || 'LoadBoot') : ((m.peer_name ? m.peer_name + ' ' : '') + '<' + (m.peer_email || '') + '>');
    const subject = decodeSubject(m.subject) || '';
    const bodyText = d.text || htmlToText(d.html || '');
    const header = '---------- Forwarded message ---------\nFrom: ' + who + '\nDate: ' + longDate(m.created_at).replace(/ \(.*\)$/, '')
      + '\nSubject: ' + subject + '\nTo: ' + (m.direction === 'out' ? m.peer_email : m.mailbox) + '\n\n';
    openCompose({ to: '', subject: 'Fwd: ' + subject.replace(/^fwd?\s*:\s*/i, ''), bodyHtml: '<p><br></p>' + textToHtml(header + bodyText),
      from: replyFromFor(m.mailbox), note: d.attachments && d.attachments.length ? 'Attachments are not forwarded (not stored yet).' : '' });
  }

  function replyArea(lastIn, head, subject) {
    if (!S.canDraft) {
      return el('div', { class: 'gm-reply-note' }, 'You can read this conversation but not reply (comm.send required).');
    }
    if (!S.reply) {
      return el('div', { class: 'gm-reply-btns' }, [
        el('button', { type: 'button', class: 'gm-pill', onClick: () => startReply('reply') }, [ic('reply', 20), 'Reply']),
        el('button', { type: 'button', class: 'gm-pill', onClick: () => { const last = [...S.msgs].reverse().find(m => m.status !== 'draft'); if (last) startForward(last); } }, [ic('forward', 20), 'Forward']),
      ]);
    }
    const R = S.reply;
    const editor = makeEditor(R.html, () => { R.dirty = true; R.html = editor.getHtml(); });
    const status = el('span', { class: 'gm-reply-status' }, R.draftId ? (R.dirty ? '' : 'Draft saved') : '');
    const err = el('div', { class: 'gm-cmp-err', hidden: true });
    const showErr = (msg) => { err.textContent = msg; err.hidden = !msg; };
    const from = replyFromFor(lastIn && lastIn.mailbox);

    // bl_mail_0606 — attachments on a reply. The state lives on S.reply because this box is rebuilt on every repaint.
    if (!R.atts) R.atts = [];
    if (!R.gone) R.gone = [];
    if (R.hadAtts == null) R.hadAtts = R.atts.length > 0;
    const markDirty = () => { R.dirty = true; status.textContent = ''; };
    const attRow = el('div', { class: 'gm-att-row', hidden: true });
    const removeAtt = (a) => {
      R.atts = R.atts.filter(x => x !== a);
      if (a.uploading) a.cancelled = true; else if (a.path) { R.gone.push(a.path); markDirty(); }
      R.paintAtt();
    };
    R.paintAtt = () => {
      attRow.hidden = !R.atts.length;
      mount(attRow, R.atts.map(a => {
        const bar = a.uploading ? el('span', { class: 'gm-att-bar' }, el('i')) : null;
        if (bar) bar.firstChild.style.width = Math.round((a.pct || 0) * 100) + '%';
        return el('span', { class: 'gm-att-chip' + (a.uploading ? ' up' : ''), title: a.filename }, [
          ic('clip', 16), el('span', { class: 'gm-att-name' }, a.filename),
          el('span', { class: 'gm-att-size' }, a.uploading ? Math.round((a.pct || 0) * 100) + '%' : attSize(a.size)), bar,
          el('button', { type: 'button', class: 'gm-to-x', 'aria-label': 'Remove ' + a.filename, onClick: (e) => { e.preventDefault(); removeAtt(a); } }, '\u00d7'),
        ]);
      }));
    };
    const addFiles = async (files) => {
      showErr('');
      for (const file of Array.from(files || [])) {
        if (S.reply !== R) break;
        if (R.atts.length >= 10) { showErr('At most 10 attachments per email.'); break; }
        if (!mailAttachType(file)) { showErr('"' + file.name + '" was not attached — only PDF, JPG, PNG, DOCX and XLSX files.'); continue; }
        if (file.size > MAIL_ATTACH_MAX) { showErr('"' + file.name + '" is over 10 MB.'); continue; }
        if (R.atts.reduce((n, x) => n + (x.size || 0), 0) + file.size > 25 * 1024 * 1024) { showErr('Attachments are over 25 MB in total.'); break; }
        const a = { filename: file.name, size: file.size, uploading: true, pct: 0 };
        R.atts.push(a); R.paintAtt();
        try {
          const done = await mailAttachUpload(file, (pct) => { a.pct = pct; R.paintAtt(); });
          if (a.cancelled || S.reply !== R) { mailAttachRemove(done.path); continue; }
          Object.assign(a, done, { uploading: false }); R.dirty = true;
        } catch (e) { R.atts = R.atts.filter(x => x !== a); showErr(mailErr(e)); }
        R.paintAtt();
      }
    };
    const fileIn = el('input', { type: 'file', multiple: true, hidden: true, accept: '.pdf,.jpg,.jpeg,.png,.docx,.xlsx' });
    fileIn.addEventListener('change', () => { const f = Array.from(fileIn.files || []); fileIn.value = ''; addFiles(f); });
    const attachBtn = ib('clip', 'Attach files (PDF, JPG, PNG, DOCX, XLSX — 10 MB each)', () => fileIn.click());
    R.paintAtt();

    const save = async (quiet) => {
      const html = sanitizeHtml(editor.getHtml());
      if (!htmlToText(html)) { if (!quiet) showErr('Write something first.'); return null; }
      try {
        const id = await mailDraftSave(S.thread, html);
        const atts = R.atts.filter(a => a.path && !a.uploading).map(a => ({ path: a.path, filename: a.filename, size: a.size, content_type: a.content_type }));
        if (atts.length || R.hadAtts) { await mailDraftAttach(id, atts); R.hadAtts = atts.length > 0; }
        if (R.gone.length) mailAttachRemove(R.gone.splice(0));
        R.draftId = id; R.dirty = false; R.html = html; R.savedAt = new Date().toISOString();
        status.textContent = 'Draft saved'; showErr('');
        const t = S.threads.find(x => x.thread_key === S.thread); if (t) t.has_draft = true;
        loadStats();
        return id;
      } catch (e) { showErr(mailErr(e)); return null; }
    };
    const sendBtn = el('button', { type: 'button', class: 'gm-send', onClick: async () => {
      if (R.atts.some(a => a.uploading)) { showErr('Wait for the attachment to finish uploading.'); return; }
      if (!S.canSend) {
        const id = await save(false);
        if (id) snack('Draft saved. Sending needs comm.manage — an owner can open it and press Send.');
        return;
      }
      sendBtn.disabled = true;
      const id = (R.dirty || !R.draftId) ? await save(false) : R.draftId;
      if (!id) { sendBtn.disabled = false; return; }
      const ok = await askConfirm('Send this reply for real?', {
        body: 'This emails ' + ((lastIn && lastIn.peer_email) || 'the sender') + ' from ' + from + ' now' + (R.atts.length ? ' with ' + R.atts.length + ' attachment' + (R.atts.length > 1 ? 's' : '') + ' (' + R.atts.map(a => a.filename).join(', ') + ')' : '') + '. Drafts are safe; sending cannot be undone.',
        subtitle: 'Outbound email', confirmLabel: 'Send it',
      });
      if (!ok) { sendBtn.disabled = false; return; }
      try {
        const res = await mailSend(id);
        S.reply = null;
        snack(res && res.ok === false ? 'Already sent — nothing sent twice.' : 'Message sent.');
        loadStats(); openThread(S.thread, false);
      } catch (e) { showErr(mailErr(e)); sendBtn.disabled = false; }
    } }, S.canSend ? 'Send' : 'Save draft');
    R.flush = async () => { if (R.dirty && htmlToText(editor.getHtml())) { const id = await save(true); if (id) snack('Draft saved.'); } };

    return el('div', { class: 'gm-reply' }, [
      avatar('LoadBoot'),
      el('div', { class: 'gm-reply-card' }, [
        el('div', { class: 'gm-reply-to' }, [ic(R.mode === 'forward' ? 'forward' : 'reply', 18), el('span', null, (lastIn && lastIn.peer_email) || ''),
          el('span', { class: 'gm-reply-from', style: '--bx:' + safeColor(boxMeta(from).color) }, [el('i', { class: 'gm-dot' }), 'from ' + boxMeta(from).from_name + ' <' + from + '>'])]),
        editor.node,
        attRow, fileIn,
        err,
        el('div', { class: 'gm-cmp-bottom' }, [
          sendBtn,
          editor.formatToggle,
          attachBtn,
          status,
          el('span', { class: 'gm-flex' }),
          ib('trash', 'Discard draft', async () => {
            if (R.draftId) {
              try { await mailDraftDiscard(S.thread); } catch (e) { showErr(mailErr(e)); return; }
              const t = S.threads.find(x => x.thread_key === S.thread); if (t) t.has_draft = false;
              loadStats(); snack('Draft discarded.');
            }
            mailAttachRemove(R.atts.map(a => a.path).concat(R.gone));
            S.reply = null;
            S.msgs = S.msgs.filter(m => m.id !== R.draftId);
            paintThread();
          }),
        ]),
        editor.toolbar,
      ]),
    ]);
  }
  function flushReply() { if (S.reply && S.reply.flush) { const f = S.reply.flush; S.reply.flush = null; f(); } }

  // ── rich-text editor (composer + reply) ──
  function makeEditor(initialHtml, onInput) {
    const node = el('div', { class: 'gm-editor', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Message Body', spellcheck: 'true' });
    sanitizeNodes(initialHtml || '').forEach(n => node.appendChild(n));
    node.addEventListener('input', () => onInput && onInput());
    // bl_mail_0585: paste keeps its formatting (bold, lists, links, tables, colours) the way Gmail does — but only
    // through sanitizeNodes, so scripts, event handlers and foreign styles never enter our outbound HTML. Ctrl+Shift+V
    // (or a plain-text clipboard) still pastes plain text.
    let plainNext = false;
    node.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'v' || e.key === 'V')) plainNext = true; });
    node.addEventListener('paste', (e) => {
      const cd = e.clipboardData; if (!cd) return;
      const h = cd.getData('text/html'); const t = cd.getData('text/plain');
      e.preventDefault();
      if (h && !plainNext) {
        const box = document.createElement('div');
        sanitizeNodes(h.replace(/<!--StartFragment-->|<!--EndFragment-->/g, '')).forEach(n => box.appendChild(n));
        document.execCommand('insertHTML', false, box.innerHTML);
      } else if (t != null) document.execCommand('insertText', false, t);
      plainNext = false; onInput && onInput();
    });
    const cmd = (c, v) => (e) => { e.preventDefault(); node.focus(); document.execCommand(c, false, v); onInput && onInput(); };
    const tbtn = (name, title, c, v) => el('button', { type: 'button', class: 'gm-ib gm-fmt', title, 'aria-label': title, onMousedown: cmd(c, v) }, ic(name, 18));
    const toolbar = el('div', { class: 'gm-fmtbar', hidden: true }, [
      tbtn('undo', 'Undo (Ctrl-Z)', 'undo'), tbtn('redo', 'Redo (Ctrl-Y)', 'redo'), el('span', { class: 'gm-tb-sep' }),
      tbtn('bold', 'Bold (Ctrl-B)', 'bold'), tbtn('italic', 'Italic (Ctrl-I)', 'italic'), tbtn('underline', 'Underline (Ctrl-U)', 'underline'),
      el('span', { class: 'gm-tb-sep' }),
      tbtn('ol', 'Numbered list', 'insertOrderedList'), tbtn('ul', 'Bulleted list', 'insertUnorderedList'), tbtn('quote', 'Quote', 'formatBlock', 'blockquote'),
      el('button', { type: 'button', class: 'gm-ib gm-fmt', title: 'Insert link', 'aria-label': 'Insert link', onMousedown: (e) => {
        e.preventDefault();
        const url = window.prompt('Link address (https://…)', 'https://');
        if (!url || !/^(https?:|mailto:)/i.test(url.trim())) return;
        node.focus(); document.execCommand('createLink', false, url.trim()); onInput && onInput();
      } }, ic('link', 18)),
      tbtn('clear', 'Remove formatting', 'removeFormat'),
    ]);
    const formatToggle = el('button', { type: 'button', class: 'gm-ib gm-aa', title: 'Formatting options', 'aria-label': 'Formatting options',
      onClick: () => { toolbar.hidden = !toolbar.hidden; formatToggle.classList.toggle('on', !toolbar.hidden); } }, ic('font', 20));
    return { node, toolbar, formatToggle, getHtml: () => node.innerHTML };
  }

  // ── composer: the floating "New Message" window ──
  function openCompose(init) {
    // Every new composer gets a history entry, so Back (or a phone's back gesture) closes it.
    S.pushedCompose = !composer;
    nav({ compose: 'new' });
    if (composer) composer.fill(init);
  }
  function openComposer(init, opts = {}) {
    if (composer) { composer.focus(); return composer; }
    composer = createComposer(init, opts);
    return composer;
  }
  async function openDraftComposer(threadKey, opts = {}) {
    if (!opts.fromRoute) {
      if (composer) { const c = composer; await c.close({ save: true, keepRoute: true }); if (composer) return; }
      S.pushedCompose = true; nav({ compose: null, draft: threadKey });
      return;
    }
    if (openingDraft === threadKey) return;
    openingDraft = threadKey;
    let msgs;
    try { msgs = await mailThread(threadKey, false); } catch (e) { openingDraft = null; toast(mailErr(e), 'error'); return; }
    openingDraft = null;
    const d = (msgs || []).find(m => m.status === 'draft' && m.mail_class === 'compose');
    if (!d) { toast('That draft was already sent or discarded.'); reloadAll(); nav({ draft: null }, { replace: true }); return; }
    if (composer) composer.destroyQuiet();
    composer = createComposer({ to: d.peer_email, subject: decodeSubject(d.subject), from: d.mailbox, bodyHtml: d.body_html || '', draftId: d.id, threadKey, attachments: d.attachments }, { routeDraft: threadKey });
  }

  function createComposer(init, opts = {}) {
    const C = { draftId: init.draftId || null, threadKey: init.threadKey || null, dirty: false, sending: false,
      routed: true, routeCompose: opts.routeDraft ? null : 'new', routeDraft: opts.routeDraft || null };
    // From = the mailboxes this person may write from (server list). Default: the requested From,
    // else the mailbox being viewed, else the first one (hello@).
    const fromSel = el('select', { class: 'gm-fld-in gm-from-sel', 'aria-label': 'From' });
    const wantFrom = String(init.from || S.label || '').toLowerCase();
    const fillFrom = (want) => {
      const list = sendBoxes();
      mount(fromSel, list.map(b => el('option', { value: b.mailbox }, (b.from_name || 'LoadBoot') + ' <' + b.mailbox + '>')));
      const keep = list.find(b => b.mailbox === want) || list[0];
      if (keep) fromSel.value = keep.mailbox;
    };
    fillFrom(wantFrom);
    const toIn = el('input', { class: 'gm-fld-in', type: 'email', autocomplete: 'email', 'aria-label': 'To recipients', value: init.to || '' });
    // Gmail-style recipient chip: Enter / Tab / comma / leaving the field turns a valid address into a chip.
    // One recipient only (cc_mail_compose_save takes a single address); toIn.value stays the source of truth.
    const EMAIL_RE = /^[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[a-z]{2,}$/i;
    const toChip = el('span', { class: 'gm-to-chip' });
    const toBox = el('span', { class: 'gm-to-box' }, [toChip, toIn]);
    const paintTo = () => {
      const v = toIn.value.trim().replace(/[,;]+$/, '');
      if (v !== toIn.value) toIn.value = v;
      if (!v || !EMAIL_RE.test(v)) { toChip.hidden = true; toIn.hidden = false; toIn.classList.toggle('bad', !!v); return; }
      toChip.replaceChildren(
        el('span', { class: 'gm-to-av', 'aria-hidden': 'true' }, v[0].toUpperCase()),
        el('span', { class: 'gm-to-addr', title: 'Click to edit' }, v),
        el('button', { type: 'button', class: 'gm-to-x', 'aria-label': 'Remove ' + v, onClick: (e) => { e.preventDefault(); e.stopPropagation(); toIn.value = ''; C.dirty = true; paintTo(); toIn.focus(); } }, '\u00d7'));
      toIn.classList.remove('bad'); toChip.hidden = false; toIn.hidden = true;
    };
    toChip.addEventListener('click', (e) => { if (e.target.closest('.gm-to-x')) return; toChip.hidden = true; toIn.hidden = false; toIn.focus(); toIn.select(); });
    toIn.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === 'Tab' && !e.shiftKey)) && toIn.value.trim()) {
        if (EMAIL_RE.test(toIn.value.trim().replace(/[,;]+$/, ''))) { if (e.key !== 'Tab') e.preventDefault(); paintTo(); if (e.key !== 'Tab') subjIn.focus(); }
        else if (e.key === 'Enter') { e.preventDefault(); toIn.classList.add('bad'); }
      }
    });
    toIn.addEventListener('blur', paintTo);
    paintTo();
    const subjIn = el('input', { class: 'gm-fld-in', type: 'text', placeholder: 'Subject', 'aria-label': 'Subject', value: init.subject || '' });
    const titleEl = el('span', { class: 'gm-cmp-title' }, init.subject || 'New Message');
    const markDirty = () => { C.dirty = true; titleEl.textContent = subjIn.value.trim() || 'New Message'; };
    [fromSel, toIn, subjIn].forEach(n => n.addEventListener('input', markDirty));
    const editor = makeEditor(init.bodyHtml || (init.body ? textToHtml(init.body) : ''), markDirty);
    // Signature of the From mailbox. Swapped when From changes, as long as nobody has edited it.
    let sigNode = null, sigPrinted = '';
    const placeSig = () => {
      const html = sigHtml(fromSel.value);
      if (sigNode && sigNode.isConnected && sigNode.innerHTML === sigPrinted) {
        if (!html) { sigNode.remove(); sigNode = null; return; }
        mount(sigNode, sanitizeNodes(html)); sigPrinted = sigNode.innerHTML; return;
      }
      if (sigNode || !html || C.draftId || htmlToText(editor.getHtml())) return;
      editor.node.appendChild(el('p', null, el('br')));
      sigNode = el('div', { class: 'gm-sig' }, sanitizeNodes(html));
      editor.node.appendChild(sigNode); sigPrinted = sigNode.innerHTML;
    };
    const paintFrom = () => {
      const b = boxMeta(fromSel.value);
      win.style.setProperty('--bx', safeColor(b.color));
      fromTag.textContent = b.label;
      placeSig();
    };
    const onlySig = () => {
      const all = htmlToText(editor.getHtml()).trim();
      const sg = sigNode && sigNode.isConnected ? htmlToText(sigNode.innerHTML).trim() : '';
      return !all || (!!sg && all === sg);
    };
    const fromTag = el('span', { class: 'gm-cmp-box' });
    fromSel.addEventListener('change', () => paintFrom());
    const err = el('div', { class: 'gm-cmp-err', hidden: !init.note, role: 'alert' }, init.note || '');
    const showErr = (m) => { err.textContent = m || ''; err.hidden = !m; err.classList.toggle('info', false); };
    const saved = el('span', { class: 'gm-reply-status' }, C.draftId ? 'Draft saved' : '');

    // bl_mail_0605 — attachments: upload to the private bucket first (progress on the chip), the draft keeps the list.
    const A = { items: (Array.isArray(init.attachments) ? init.attachments : []).filter(a => a && a.path).map(a => Object.assign({}, a)), gone: [] };
    const attRow = el('div', { class: 'gm-att-row', hidden: true });
    const attBusy = () => A.items.some(a => a.uploading);
    const paintAtt = () => {
      attRow.hidden = !A.items.length;
      mount(attRow, A.items.map(a => {
        const bar = a.uploading ? el('span', { class: 'gm-att-bar' }, el('i')) : null;
        if (bar) bar.firstChild.style.width = Math.round((a.pct || 0) * 100) + '%';
        return el('span', { class: 'gm-att-chip' + (a.uploading ? ' up' : ''), title: a.filename }, [
          ic('clip', 16), el('span', { class: 'gm-att-name' }, a.filename),
          el('span', { class: 'gm-att-size' }, a.uploading ? Math.round((a.pct || 0) * 100) + '%' : attSize(a.size)), bar,
          el('button', { type: 'button', class: 'gm-to-x', 'aria-label': 'Remove ' + a.filename, onClick: (e) => { e.preventDefault(); removeAtt(a); } }, '\u00d7'),
        ]);
      }));
    };
    const removeAtt = (a) => {
      A.items = A.items.filter(x => x !== a);
      if (a.uploading) a.cancelled = true; else if (a.path) { A.gone.push(a.path); markDirty(); }
      paintAtt();
    };
    const addFiles = async (files) => {
      showErr('');
      for (const file of Array.from(files || [])) {
        if (A.items.length >= 10) { showErr('At most 10 attachments per email.'); break; }
        if (!mailAttachType(file)) { showErr('"' + file.name + '" was not attached — only PDF, JPG, PNG, DOCX and XLSX files.'); continue; }
        if (file.size > MAIL_ATTACH_MAX) { showErr('"' + file.name + '" is over 10 MB.'); continue; }
        if (A.items.reduce((n, x) => n + (x.size || 0), 0) + file.size > 25 * 1024 * 1024) { showErr('Attachments are over 25 MB in total.'); break; }
        const a = { filename: file.name, size: file.size, uploading: true, pct: 0 };
        A.items.push(a); paintAtt();
        try {
          const done = await mailAttachUpload(file, (pct) => { a.pct = pct; paintAtt(); });
          if (a.cancelled) { mailAttachRemove(done.path); continue; }
          Object.assign(a, done, { uploading: false }); markDirty();
        } catch (e) { A.items = A.items.filter(x => x !== a); showErr(mailErr(e)); }
        paintAtt();
      }
    };
    const fileIn = el('input', { type: 'file', multiple: true, hidden: true, accept: '.pdf,.jpg,.jpeg,.png,.docx,.xlsx' });
    fileIn.addEventListener('change', () => { const f = Array.from(fileIn.files || []); fileIn.value = ''; addFiles(f); });
    const attachBtn = ib('clip', 'Attach files (PDF, JPG, PNG, DOCX, XLSX — 10 MB each)', () => fileIn.click());
    paintAtt();

    const save = async (quiet) => {
      const html = sanitizeHtml(editor.getHtml());
      const atts = A.items.filter(a => a.path && !a.uploading).map(a => ({ path: a.path, filename: a.filename, size: a.size, content_type: a.content_type }));
      if (!htmlToText(html) && !toIn.value.trim() && !subjIn.value.trim() && !atts.length) return 'empty';
      try {
        const r = await mailComposeSave({ from: fromSel.value, to: toIn.value.trim(), subject: subjIn.value.trim(), bodyHtml: html, draftId: C.draftId, attachments: atts });
        C.draftId = r && r.id; C.threadKey = r && r.thread_key; C.dirty = false;
        if (A.gone.length) { mailAttachRemove(A.gone.splice(0)); }
        saved.textContent = 'Draft saved'; showErr('');
        loadStats();
        if (S.folder === 'drafts') loadList({ silent: true });
        return C.draftId;
      } catch (e) { showErr(mailErr(e)); if (!quiet) toIn.focus(); return null; }
    };

    const send = async () => {
      if (C.sending) return;
      if (!toIn.value.trim()) { showErr('Please specify at least one recipient.'); toIn.focus(); return; }
      if (attBusy()) { showErr('Wait for the attachment to finish uploading.'); return; }
      if (!S.canSend) {
        const id = await save(false);
        if (id && id !== 'empty') { snack('Draft saved. Sending needs comm.manage — an owner can open it from Drafts and press Send.'); close({ save: false }); }
        return;
      }
      C.sending = true; sendBtn.disabled = true;
      const id = (C.dirty || !C.draftId) ? await save(false) : C.draftId;
      if (!id || id === 'empty') { C.sending = false; sendBtn.disabled = false; if (id === 'empty') showErr('Write the message first.'); return; }
      const ok = await askConfirm('Send this email for real?', {
        body: 'This emails ' + toIn.value.trim() + ' from ' + fromSel.value + ' now' + (A.items.length ? ' with ' + A.items.length + ' attachment' + (A.items.length > 1 ? 's' : '') + ' (' + A.items.map(a => a.filename).join(', ') + ')' : '') + '. Drafts are safe; sending cannot be undone.',
        subtitle: 'Outbound email', confirmLabel: 'Send it',
      });
      if (!ok) { C.sending = false; sendBtn.disabled = false; return; }
      try {
        const res = await mailSend(id);
        const key = C.threadKey;
        close({ save: false });
        snack(res && res.ok === false ? 'Already sent — nothing sent twice.' : 'Message sent.', null);
        loadStats(); if (['sent', 'all', 'drafts'].includes(S.folder)) loadList({ silent: true });
        void key;
      } catch (e) { showErr(mailErr(e)); C.sending = false; sendBtn.disabled = false; }
    };

    const sendBtn = el('button', { type: 'button', class: 'gm-send', title: S.canSend ? 'Send (Ctrl-Enter)' : 'Save draft (sending needs comm.manage)', onClick: send }, S.canSend ? 'Send' : 'Save draft');
    const sendMenu = el('span', { class: 'gm-drop gm-send-drop' });
    const sendCaret = el('button', { type: 'button', class: 'gm-send-caret', title: 'More send options', 'aria-label': 'More send options', onClick: (e) => {
      e.stopPropagation();
      const open = sendMenu.querySelector('.gm-menu'); if (open) { open.remove(); return; }
      const menu = el('div', { class: 'gm-menu gm-menu-up', role: 'menu' }, [
        el('button', { type: 'button', class: 'gm-menu-i', onClick: async () => { menu.remove(); const id = await save(false); if (id && id !== 'empty') snack('Draft saved.'); } }, 'Save draft'),
      ]);
      sendMenu.appendChild(menu);
      setTimeout(() => document.addEventListener('click', function off(ev) { if (!sendMenu.contains(ev.target)) { menu.remove(); document.removeEventListener('click', off, true); } }, true), 0);
    } }, ic('caret', 18));
    sendMenu.appendChild(sendCaret);

    const discard = async () => {
      if (C.draftId && C.threadKey) {
        try { await mailDraftDiscard(C.threadKey); } catch (e) { showErr(mailErr(e)); return; }
        loadStats(); if (S.folder === 'drafts') loadList({ silent: true });
      }
      mailAttachRemove(A.items.map(a => a.path).concat(A.gone));
      close({ save: false });
      snack('Draft discarded.');
    };

    const minBtn = ib('min', 'Minimize', () => { win.classList.toggle('min'); win.classList.remove('max'); scrim.hidden = true; });
    const maxBtn = ib('max', 'Full screen', () => { const m = !win.classList.contains('max'); win.classList.toggle('max', m); win.classList.remove('min'); scrim.hidden = !m; });
    const closeBtn = ib('x', 'Save & close', () => close({ save: true }));

    const win = el('div', { class: 'gm-cmp', role: 'dialog', 'aria-label': 'New Message' }, [
      el('div', { class: 'gm-cmp-head', onClick: (e) => { if (!e.target.closest('button') && win.classList.contains('min')) win.classList.remove('min'); } }, [
        ib('back', 'Save & close', () => close({ save: true }), { cls: 'gm-m-only' }),
        titleEl, fromTag, el('span', { class: 'gm-flex' }), minBtn, maxBtn, closeBtn,
        el('button', { type: 'button', class: 'gm-ib gm-m-only gm-m-send', title: 'Send', 'aria-label': 'Send', onClick: send }, ic('send', 22)),
      ]),
      el('div', { class: 'gm-cmp-body' }, [
        el('label', { class: 'gm-fld' }, [el('span', { class: 'gm-fld-l' }, 'From'), fromSel]),
        el('label', { class: 'gm-fld' }, [el('span', { class: 'gm-fld-l' }, 'To'), toBox]),
        el('label', { class: 'gm-fld' }, [el('span', { class: 'gm-fld-l gm-m-only' }, 'Subject'), subjIn]),
        err,
        editor.node,
        attRow, fileIn,
        editor.toolbar,
        el('div', { class: 'gm-cmp-bottom' }, [
          el('span', { class: 'gm-send-grp' }, [sendBtn, sendMenu]),
          editor.formatToggle,
          attachBtn,
          saved,
          el('span', { class: 'gm-flex' }),
          ib('trash', 'Discard draft', discard),
        ]),
      ]),
    ]);
    const scrim = el('div', { class: 'gm-cmp-scrim', hidden: true, onClick: () => { win.classList.remove('max'); scrim.hidden = true; } });
    editor.node.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); } });
    win.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('cc-drawer-root')) { e.stopPropagation(); close({ save: true }); } });
    paintFrom();
    document.body.appendChild(scrim);
    document.body.appendChild(win);
    if (MOBILE()) document.documentElement.classList.add('gm-lock');
    if (fab) fab.hidden = true;
    setTimeout(() => { (toIn.value ? (subjIn.value ? editor.node : subjIn) : toIn).focus(); }, 40);

    let closing = false;
    async function close(o = {}) {
      if (closing) return;
      if (o.save && C.dirty) {
        closing = true;
        const r = await save(true);
        closing = false;
        if (r === null) {
          // Could not save (e.g. no valid To yet): keep the window, and its history entry, alive.
          if (o.fromRoute) { try { history.pushState(null, '', hashFor(Object.assign(current(), { compose: C.routeCompose, draft: C.routeDraft }))); } catch (_) {} }
          win.classList.remove('min');
          if (o.fromRoute) return;
          // The X must always be able to close: a draft that cannot be saved yet (no valid To, or no text) asks once, then closes.
          const drop = await askConfirm(C.draftId ? 'Close without saving these changes?' : 'Discard this message?', {
            body: C.draftId ? 'These changes cannot be saved until To has one valid email address. The earlier saved draft stays in Drafts.'
              : 'It cannot be saved as a draft until To has one valid email address and the message has some text. Closing now discards it' + (A.items.length ? ' and its attachments' : '') + '.',
            subtitle: 'Draft not saved', confirmLabel: C.draftId ? 'Close' : 'Discard',
          });
          if (!drop) { toIn.focus(); return; }
          if (!C.draftId) mailAttachRemove(A.items.map(a => a.path).concat(A.gone));
        }
        if (r && r !== 'empty') snack('Draft saved.');
      }
      destroyQuiet();
      if (!o.fromRoute && !o.keepRoute) {
        if (S.pushedCompose && history.length > 1) { S.pushedCompose = false; history.back(); }
        else nav({ compose: null, draft: null }, { replace: true });
      }
    }
    function destroyQuiet() {
      win.remove(); scrim.remove();
      document.documentElement.classList.remove('gm-lock');
      if (composer === api) composer = null;
      if (fab) fab.hidden = !!S.thread;
    }
    const api = {
      routed: C.routed, routeCompose: C.routeCompose, routeDraft: C.routeDraft,
      close, destroyQuiet,
      focus: () => { win.classList.remove('min'); toIn.focus(); },
      // stats arrived after the window opened: rebuild From from the server's list, keep the choice
      refreshFrom: () => { fillFrom(String(fromSel.value || wantFrom)); if (wantFrom && sendBoxes().some(b => b.mailbox === wantFrom) && !C.dirty) fromSel.value = wantFrom; paintFrom(); },
      fill: (i) => { if (!i) return; if (i.to && !toIn.value) { toIn.value = i.to; paintTo(); } if (i.subject && !subjIn.value) { subjIn.value = i.subject; titleEl.textContent = i.subject; }
        if (i.from && sendBoxes().some(b => b.mailbox === String(i.from).toLowerCase())) { fromSel.value = String(i.from).toLowerCase(); paintFrom(); }
        // body goes ABOVE an untouched signature (forward, prefilled links)
        if (i.bodyHtml && onlySig()) { const first = editor.node.firstChild; sanitizeNodes(i.bodyHtml).forEach(n => editor.node.insertBefore(n, first)); }
        if (i.note) { err.textContent = i.note; err.hidden = false; }
        C.dirty = true; },
    };
    return api;
  }

  // ── Gmail keyboard shortcuts ──
  function keyboard(e) {
    if (!root.isConnected) return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) {
      if (e.key === 'Escape' && t === searchIn) searchIn.blur();
      return;
    }
    if (document.getElementById('cc-drawer-root')) return;
    const k = e.key;
    const rows = [...mainHost.querySelectorAll('.gm-row')];
    const focusIdx = rows.indexOf(document.activeElement);
    if (k === 'c' && S.canDraft) { e.preventDefault(); openCompose({}); }
    else if (k === '/') { e.preventDefault(); searchIn.focus(); }
    else if (k === 'u' && S.thread) { backToList(); }
    else if ((k === 'j' || k === 'k') && S.thread) {
      const idx = S.threads.findIndex(x => x.thread_key === S.thread);
      const nt = S.threads[idx + (k === 'j' ? 1 : -1)];
      if (nt) nav({ thread: nt.thread_key }, { replace: true, markRead: true });
    } else if ((k === 'j' || k === 'k') && rows.length) {
      const n = rows[Math.min(rows.length - 1, Math.max(0, focusIdx + (k === 'j' ? 1 : -1)))];
      if (n) n.focus();
    } else if (k === 'x' && focusIdx >= 0) {
      const key = rows[focusIdx].dataset.key; if (S.sel.has(key)) S.sel.delete(key); else S.sel.add(key); paintListView();
      const again = mainHost.querySelector('.gm-row[data-key="' + CSS.escape(key) + '"]'); if (again) again.focus();
    } else {
      const keys = S.thread ? [S.thread] : (S.sel.size ? [...S.sel] : (focusIdx >= 0 ? [rows[focusIdx].dataset.key] : []));
      if (!keys.length) return;
      const rowsT = S.threads.filter(x => keys.includes(x.thread_key));
      if (k === 'e' && S.canDraft) act(keys, 'archive');
      else if (k === '#' && S.canSend) act(keys, 'trash');
      else if (k === 's') act(keys, rowsT.some(x => x.starred) ? 'unstar' : 'star', { quiet: true });
      else if (k === 'I') act(keys, 'read');
      else if (k === 'U') act(keys, 'unread');
      else if (k === 'r' && S.thread) { e.preventDefault(); startReply('reply'); }
      else if (k === 'f' && S.thread) { const last = [...(S.msgs || [])].reverse().find(m => m.status !== 'draft'); if (last) startForward(last); }
    }
  }

  return { host, root, apply, destroy };
}

// Scoped styles, injected once into <head> (the view host is re-mounted on every route change).
// Colours, sizes and spacing follow Gmail's 2024 web + Android layout.
function injectStyleOnce() {
  if (document.getElementById('gm-mail-style')) return;
  document.head.appendChild(el('style', { id: 'gm-mail-style' }, `
.cc-content:has(> .gm){max-width:none;padding:0}
.gm,.gm-cmp,.gm-snack,.gm-sheet,.gm-snooze{--gm-bg:#f6f8fc;--gm-ink:#1f1f1f;--gm-mut:#5f6368;--gm-ic:#444746;--gm-blue:#0b57d0;--gm-act:#d3e3fd;--gm-hov:rgba(68,71,70,.08);--gm-line:#eceff1}
.gm{display:grid;grid-template-columns:256px minmax(0,1fr);grid-template-rows:64px minmax(0,1fr);grid-template-areas:"top top" "rail main";
  background:var(--gm-bg);color:var(--gm-ink);font:14px/20px "Google Sans",Roboto,"Segoe UI",Arial,sans-serif;min-height:420px;position:relative}
.gm.rail-collapsed{grid-template-columns:72px minmax(0,1fr)}
.gm *{box-sizing:border-box}
.gm-i{display:inline-flex;align-items:center;justify-content:center;flex:none;line-height:0}
.gm-i.filled svg{fill:#f4b400;stroke:#f4b400}
.gm-ib{width:40px;height:40px;border-radius:50%;border:0;background:transparent;color:var(--gm-ic);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;padding:0;text-decoration:none}
.gm-ib:hover{background:var(--gm-hov);color:var(--gm-ink)}
.gm-ib:disabled{opacity:.38;cursor:default;background:transparent}
.gm-flex{flex:1}
.gm-linkbtn{border:0;background:none;color:var(--gm-blue);cursor:pointer;font:inherit;padding:0;text-decoration:underline}
.gm-m-only{display:none!important}
/* top */
.gm-top{grid-area:top;display:flex;align-items:center;gap:8px;padding:8px 16px 8px 12px}
.gm-msbtn{margin-left:auto}
.gm-ms{display:flex;flex-direction:column;gap:12px}
.gm-ms-note{margin:0;color:#5f6368;font-size:13px;line-height:1.45}
.gm-ms-row{border:1px solid #e0e3e7;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
.gm-ms-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.gm-ms-dot{width:10px;height:10px;border-radius:50%}
.gm-ms-addr{color:#5f6368;font-size:13px}
.gm-ms-pill{margin-left:auto;font-size:12px;padding:2px 8px;border-radius:999px;background:#eef0f2;color:#3c4043}
.gm-ms-pill.g{background:#e6f4ea;color:#137333}.gm-ms-pill.a{background:#fef7e0;color:#8a5a00}.gm-ms-pill.r{background:#fce8e6;color:#b3261e}
.gm-ms-sub{font-size:12px;color:#5f6368}.gm-ms-err{font-size:12px;color:#b3261e}
.gm-ms-form{display:flex;gap:8px;flex-wrap:wrap}
.gm-ms-in{flex:1;min-width:180px;padding:8px 10px;border:1px solid #c4c7c5;border-radius:8px;font:inherit}
.gm-ms-btn{padding:7px 14px;border-radius:999px;border:1px solid #c4c7c5;background:#fff;cursor:pointer;font:inherit;font-size:13px}
.gm-ms-btn.pri{background:#0b57d0;border-color:#0b57d0;color:#fff}
.gm-ms-btn:disabled{opacity:.6;cursor:default}
.gm-railbtn{margin-right:6px}
.gm-search{flex:1;max-width:720px;height:48px;border-radius:24px;background:#eaf1fb;display:flex;align-items:center;padding:0 6px;transition:background .15s,box-shadow .15s}
.gm-search:focus-within{background:#fff;box-shadow:0 1px 1px 0 rgba(65,69,73,.3),0 1px 3px 1px rgba(65,69,73,.15)}
.gm-search-in{flex:1;border:0;background:transparent;outline:0;font:16px "Google Sans",Roboto,Arial,sans-serif;color:var(--gm-ink);min-width:0;padding:0 4px}
.gm-search-in::-webkit-search-cancel-button{display:none}
.gm-search-x{visibility:hidden}.gm-search.has-q .gm-search-x{visibility:visible}
.gm-search-menu{display:none}
/* rail */
.gm-rail{grid-area:rail;overflow-y:auto;overflow-x:hidden;padding:0 0 16px}
.gm-compose{display:inline-flex;align-items:center;gap:12px;height:56px;min-width:56px;margin:8px 0 16px 8px;padding:0 24px 0 16px;border:0;border-radius:16px;background:#c2e7ff;color:#001d35;font:500 14px "Google Sans",Roboto,Arial,sans-serif;cursor:pointer;transition:box-shadow .15s}
.gm-compose:hover{box-shadow:0 1px 3px 0 rgba(60,64,67,.3),0 4px 8px 3px rgba(60,64,67,.15)}
.gm-navs{display:flex;flex-direction:column}
.gm-nav{display:flex;align-items:center;gap:18px;height:32px;padding:0 12px 0 26px;margin-right:8px;border-radius:0 16px 16px 0;color:#202124;text-decoration:none;font-size:14px;border:0;background:none;cursor:pointer;text-align:left;font-family:inherit;white-space:nowrap}
.gm-nav:hover{background:rgba(32,33,36,.06)}
.gm-nav.active{background:var(--gm-act);color:#001d35;font-weight:700}
.gm-nav.bold{font-weight:700}
.gm-nav .gm-i{color:var(--gm-ic)}.gm-nav.active .gm-i{color:#001d35}
.gm-nav-t{flex:1;overflow:hidden;text-overflow:ellipsis}
.gm-nav-c{font-size:12px;letter-spacing:.2px}
.gm-labels-h{display:flex;align-items:center;height:40px;padding:0 16px 0 26px;margin-top:12px;font:500 16px "Google Sans",Roboto,Arial,sans-serif;color:var(--gm-ink)}
.gm.rail-collapsed .gm-compose{padding:0;width:56px;justify-content:center}
.gm.rail-collapsed .gm-compose span:last-child,.gm.rail-collapsed .gm-nav-t,.gm.rail-collapsed .gm-nav-c,.gm.rail-collapsed .gm-labels-h span{display:none}
.gm.rail-collapsed .gm-nav{width:56px;margin:0 8px;padding:0;justify-content:center;border-radius:16px}
.gm.rail-collapsed .gm-labels-h{padding:0;margin:8px 16px 0;border-top:1px solid #dadce0;height:8px}
/* main */
.gm-mainwrap{grid-area:main;min-width:0;min-height:0;position:relative;display:flex;flex-direction:column;margin:0 16px 16px 0}
.gm-main{flex:1;min-height:0;background:#fff;border-radius:16px;display:flex;flex-direction:column;overflow:hidden}
.gm-progress{position:absolute;left:0;right:0;top:0;height:3px;z-index:3;overflow:hidden;border-radius:16px 16px 0 0}
.gm-progress::after{content:"";position:absolute;inset:0;width:40%;background:var(--gm-blue);animation:gm-prog 1s ease-in-out infinite}
@keyframes gm-prog{0%{transform:translateX(-100%)}100%{transform:translateX(260%)}}
.gm-tb{display:flex;align-items:center;justify-content:space-between;min-height:48px;padding:0 8px 0 8px;gap:4px;flex:none}
.gm-tb-l{display:flex;align-items:center;gap:2px;min-width:0;flex-wrap:wrap}
.gm-tb-sep{display:inline-block;width:1px;height:20px;background:#dadce0;margin:0 6px}
.gm-cbwrap{display:inline-flex;align-items:center;padding-left:8px;border-radius:4px}
.gm-cbwrap:hover{background:var(--gm-hov)}
.gm-selcaret .gm-ib{width:20px;border-radius:4px}
.gm-cb{width:18px;height:18px;margin:0;accent-color:#444746;cursor:pointer}
.gm-pager{display:flex;align-items:center;gap:0;color:var(--gm-mut);font-size:12px;flex:none}
.gm-range{padding:0 8px;white-space:nowrap}
.gm-range-scope{color:var(--gm-ink);font-weight:600}
.gm-drop{position:relative;display:inline-flex}
.gm-menu{position:absolute;top:100%;left:0;z-index:40;min-width:180px;background:#fff;border-radius:4px;padding:6px 0;box-shadow:0 2px 2px 0 rgba(0,0,0,.14),0 3px 1px -2px rgba(0,0,0,.12),0 1px 5px 0 rgba(0,0,0,.2)}
.gm-menu-up{top:auto;bottom:100%}
.gm-menu-i{display:block;width:100%;text-align:left;border:0;background:none;padding:6px 20px;font:14px/20px "Google Sans",Roboto,Arial,sans-serif;color:var(--gm-ink);cursor:pointer;white-space:nowrap}
.gm-menu-i:hover{background:#f1f3f4}
.gm-tabs{display:flex;border-bottom:1px solid var(--gm-line);flex:none;padding-left:8px}
.gm-tabs[hidden]{display:none}
.gm-tab{flex:0 1 250px;display:flex;align-items:center;gap:16px;height:56px;padding:0 16px;color:var(--gm-ic);text-decoration:none;position:relative;font-weight:500;font-size:14px;border-radius:0}
.gm-tab:hover{background:#f5f5f5}
.gm-tab.active{color:var(--gm-blue)}
.gm-tab.active::after{content:"";position:absolute;left:8px;right:8px;bottom:0;height:3px;border-radius:3px 3px 0 0;background:var(--gm-blue)}
.gm-badge{font-size:12px;line-height:18px;padding:0 8px;border-radius:9px;color:#fff;font-weight:500;white-space:nowrap}
.gm-badge.orange{background:#e37400}.gm-badge.blue{background:#0b57d0}
.gm-mhead{display:none}
.gm-list{flex:1;overflow-y:auto;min-height:0}
.gm-empty{padding:48px 24px;text-align:center;color:var(--gm-mut);font-size:14px;line-height:1.6}
/* rows */
.gm-row{position:relative;display:grid;grid-template-columns:34px 30px minmax(120px,200px) minmax(0,1fr) 132px;align-items:center;height:40px;padding:0 16px 0 12px;
  background:#f2f6fc;color:#202124;cursor:pointer;border-bottom:1px solid var(--gm-line);outline:none}
.gm-row.unread{background:#fff}
.gm-row.unread .gm-from,.gm-row.unread .gm-subj,.gm-row.unread .gm-date{font-weight:700;color:#1f1f1f}
.gm-row:hover{box-shadow:inset 1px 0 0 #dadce0,inset -1px 0 0 #dadce0,0 1px 2px 0 rgba(60,64,67,.3),0 1px 3px 1px rgba(60,64,67,.15);z-index:2}
.gm-row:focus-visible{box-shadow:inset 4px 0 0 #0b57d0}
.gm-row.sel{background:#c2dbff}
.gm-c-av{display:none}
.gm-from{display:flex;align-items:center;gap:4px;min-width:0;padding-right:24px;white-space:nowrap}
.gm-from-t{overflow:hidden;text-overflow:ellipsis}
.gm-count{color:var(--gm-mut);font-size:12px;font-weight:400}
.gm-draft{color:#d93025;font-weight:400}
.gm-mid{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.gm-snip{color:var(--gm-mut);font-weight:400}
.gm-chip{display:inline-block;font-size:12px;line-height:18px;padding:0 6px;border-radius:4px;background:#e8eaed;color:#444746;margin-right:6px;font-weight:400;vertical-align:1px;white-space:nowrap}
.gm-chip.amber{background:#fef7e0;color:#b06000}.gm-chip.blue{background:#e8f0fe;color:#1a73e8}
.gm-wk{display:inline-block;font-size:11.5px;line-height:18px;padding:0 6px;border-radius:9px;background:#f1f3f4;color:#444746;margin-right:6px;font-weight:500;vertical-align:1px;white-space:nowrap;text-transform:none}
.gm-wk.r-carrier{background:#e6f4ea;color:#137333}.gm-wk.r-broker{background:#e8f0fe;color:#1a56c4}.gm-wk.r-shipper{background:#e4f7fb;color:#007b83}
.gm-wk.r-dispatcher{background:#f3e8fd;color:#8430ce}.gm-wk.r-vendor{background:#fef7e0;color:#9a6700}.gm-wk.r-unknown{background:#f1f3f4;color:#5f6368}
.gm-wk.due.l0{background:#f1f3f4;color:#3c4043}.gm-wk.due.l1{background:#fef7e0;color:#b06000}.gm-wk.due.l2,.gm-wk.due.l3{background:#fce8e6;color:#c5221f}
.gm-wk.fu{background:#fff4e5;color:#b45309}.gm-wk.wait{background:#e8f0fe;color:#1a73e8}.gm-wk.own{background:#fff;border:1px solid #dadce0}.gm-wk.view{background:#fce8e6;color:#c5221f}
.gm-nav.gm-alarm .gm-nav-c{color:#c5221f;font-weight:700}
.gm-rolebar{display:flex;gap:6px;flex-wrap:wrap;padding:6px 16px 2px}
.gm-rolep{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid #dadce0;border-radius:14px;font-size:13px;color:#3c4043;text-decoration:none;background:#fff}
.gm-sortp{margin-left:auto;cursor:pointer;font:inherit;font-size:13px}
.gm-rolep.active{background:#e8f0fe;border-color:#1a73e8;color:#1a56c4;font-weight:600}
.gm-rolep-n{font-size:11.5px;font-weight:700;background:#f1f3f4;border-radius:9px;padding:0 6px;line-height:18px}
.gm-wbans{margin:4px 0 8px}.gm-wban{font-size:13px;color:#3c4043;padding:6px 0}.gm-wban.warn{background:#fce8e6;color:#a50e0e;border-radius:8px;padding:8px 12px;margin-bottom:6px}
.gm-date{font-size:12px;text-align:right;color:var(--gm-mut);white-space:nowrap}
.gm-hover{display:none;position:absolute;right:8px;top:0;bottom:0;align-items:center;background:inherit;padding-left:8px}
.gm-row:hover .gm-hover{display:flex}.gm-row:hover .gm-date{visibility:hidden}
.gm-star{border:0;background:none;padding:0;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;color:#c4c7c5;cursor:pointer;border-radius:50%}
.gm-row.unread .gm-star{color:#444746}
.gm-star:hover{color:#1f1f1f;background:var(--gm-hov)}
.gm-star.on{color:#f4b400}
.gm-star-lg{width:40px;height:40px}
.gm-av{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;font-weight:500;flex:none;user-select:none}
.gm-av-sel{background:#0b57d0!important;width:40px;height:40px}
.gm-avbtn{border:0;background:none;padding:0;cursor:pointer;border-radius:50%;line-height:0}
/* thread */
.gm-th-scroll{flex:1;overflow-y:auto;min-height:0;padding-bottom:24px}
/* bl_mail_0582 sender record panel */
.gm-th-wrap{flex:1;min-height:0;display:flex}.gm-th-wrap>.gm-th-scroll{min-width:0}
.gm-sp{width:300px;flex:none;overflow-y:auto;border-left:1px solid var(--gm-line);padding:16px 16px 24px;font-size:13px;color:#3c4043}
.gm-sp-head{display:flex;gap:12px;align-items:flex-start;padding-bottom:12px}.gm-sp-who{min-width:0}
.gm-sp-name{font:500 15px/20px "Google Sans",Roboto,Arial,sans-serif;color:var(--gm-ink);word-break:break-word}
.gm-sp-mail{color:var(--gm-mut);word-break:break-all;margin-bottom:4px}
.gm-sp-sec{border-top:1px solid var(--gm-line);padding:10px 0}.gm-sp-sec h4{margin:0 0 6px;font:500 12px/16px Roboto,Arial,sans-serif;letter-spacing:.3px;text-transform:uppercase;color:var(--gm-mut)}
.gm-sp-org{font-weight:500;color:var(--gm-ink);margin-bottom:4px}.gm-sp-org a{color:var(--gm-blue);text-decoration:none}.gm-sp-org a:hover{text-decoration:underline}
.gm-sp-ln{display:flex;justify-content:space-between;gap:8px;padding:2px 0}.gm-sp-k{color:var(--gm-mut)}.gm-sp-v{text-align:right}
.gm-sp-v.s-missing,.gm-sp-v.s-rejected,.gm-sp-v.s-expired{color:#b3261e;font-weight:500}.gm-sp-v.s-pending{color:#8a5a00}
.gm-sp-att{border:1px solid var(--gm-line);border-radius:8px;padding:8px;margin:6px 0}.gm-sp-attn{word-break:break-all;font-size:13px}.gm-sp-attr{display:flex;gap:6px;margin:6px 0 2px}.gm-sp-sel{flex:1;min-width:0;font-size:12px;padding:4px;border:1px solid var(--gm-line);border-radius:6px;background:transparent;color:inherit}.gm-sp-btn{font-size:12px;padding:4px 10px;border-radius:6px;border:0;background:#0b57d0;color:#fff;cursor:pointer}.gm-sp-btn:disabled{opacity:.6;cursor:default}.gm-sp-file{font-size:12px;max-width:100%;margin-top:4px}.gm-sp-ok{color:#146c2e}.gm-sp-note,.gm-sp-load{color:var(--gm-mut)}.gm-sp-unk{color:var(--gm-mut);font-style:italic}.gm-sp-mut{color:var(--gm-mut);font-size:12px}
.gm-sp-load-r{padding:3px 0}
.gm-sp-mailr{display:grid;grid-template-columns:16px 1fr auto;gap:6px;align-items:baseline;padding:4px 6px;margin:0 -6px;border-radius:6px;color:inherit;text-decoration:none}
a.gm-sp-mailr:hover{background:var(--gm-hov)}.gm-sp-mailr.here{background:var(--gm-bg)}.gm-sp-subj{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gm-sp-dir{color:var(--gm-mut)}
@media (max-width:1100px){.gm-th-wrap{flex-direction:column;overflow-y:auto}.gm-th-wrap>.gm-th-scroll{flex:none;overflow:visible}.gm-sp{width:auto;border-left:0;border-top:1px solid var(--gm-line);overflow:visible;padding:8px 16px 4px 72px}}
@media (max-width:780px){.gm-th-wrap{overflow:visible}.gm-sp{padding:8px 16px 4px}}
.gm-th-head{display:flex;align-items:flex-start;gap:8px;padding:20px 16px 8px 72px}
.gm-th-subj{flex:1;margin:0;font:400 22px/28px "Google Sans",Roboto,Arial,sans-serif;color:var(--gm-ink);word-break:break-word}
.gm-chip-x{font-size:12px;vertical-align:4px;margin-left:4px}
.gm-th-tools{display:flex;align-items:center;gap:4px}
.gm-msgs{display:flex;flex-direction:column}
.gm-msg{display:grid;grid-template-columns:40px minmax(0,1fr);gap:0 16px;padding:16px 16px 8px 16px;border-top:1px solid transparent}
.gm-msg + .gm-msg,.gm-folded + .gm-msg{border-top-color:var(--gm-line)}
.gm-msg-c{cursor:pointer;padding:12px 16px}
.gm-msg-c:hover{background:#f8f9fa}
.gm-msg-c-top{display:flex;justify-content:space-between;gap:12px}
.gm-msg-snip{color:var(--gm-mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gm-msg-h{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;cursor:pointer}
.gm-msg-who{min-width:0;line-height:20px}
.gm-msg-name{font-weight:700;color:var(--gm-ink)}
.gm-msg-email{color:var(--gm-mut);font-size:12px}
.gm-msg-to{color:var(--gm-mut);font-size:12px}
.gm-msg-right{display:flex;align-items:center;gap:0;flex:none}
.gm-msg-date{color:var(--gm-mut);font-size:12px;white-space:nowrap;margin-right:6px}
.gm-msg-date-s{display:none}
.gm-msg-body{margin-top:12px;min-width:0}
.gm-own{font:14px/1.5 Arial,Helvetica,sans-serif;color:#222;word-break:break-word}
.gm-own p{margin:0 0 10px}.gm-own blockquote{margin:0 0 0 8px;padding-left:8px;border-left:2px solid #ccc;color:#555}
.gm-plain{white-space:pre-wrap;word-break:break-word;font:14px/1.5 Arial,Helvetica,sans-serif;color:#222}
.gm-frame{width:100%;border:0;display:block;background:#fff}
.gm-frame-tools{display:flex;gap:16px;margin-top:6px;font-size:12px}
.gm-imgbar{display:flex;align-items:center;gap:8px;background:#f1f3f4;border-radius:8px;padding:8px 12px;margin-bottom:10px;font-size:13px;color:#3c4043}
.gm-attach{display:flex;align-items:center;gap:6px;margin-top:10px;font-size:12px;color:var(--gm-mut)}
.gm-att-row{display:flex;flex-wrap:wrap;gap:8px;padding:8px 16px 4px}
.gm-att-row[hidden]{display:none}
.gm-att-sent{padding:10px 0 0}
.gm-att-chip{position:relative;display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:6px 8px 6px 10px;border:1px solid #dadce0;border-radius:8px;background:#f5f7fa;color:#10223B;font-size:13px;line-height:1.2;overflow:hidden}
button.gm-att-chip{cursor:pointer;font-family:inherit}
button.gm-att-chip:hover{background:#e8f0fe;border-color:#0883F7}
.gm-att-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}
.gm-att-size{color:#5f6368;font-size:12px;white-space:nowrap}
.gm-att-chip.up{background:#fff}
.gm-att-bar{position:absolute;left:0;right:0;bottom:0;height:3px;background:#e2e8f0}
.gm-att-bar i{display:block;height:100%;width:0;background:#0883F7;transition:width .15s}
.gm-files{display:flex;flex-direction:column;gap:6px;margin:10px 0 2px}.gm-files:empty{display:none}.gm-file{display:flex;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid var(--gm-line);border-radius:8px;padding:8px 10px;font-size:13px;max-width:520px}.gm-file-n{flex:1 1 140px;min-width:0;overflow-wrap:anywhere;font-weight:600}.gm-file-s{color:var(--gm-mut);font-size:12px}.gm-file-btn{border:1px solid var(--gm-line);background:transparent;color:inherit;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer}.gm-file-btn[disabled]{opacity:.55;cursor:default}.gm-sp-pick{display:block;text-align:left;margin:6px 0;overflow-wrap:anywhere}
.gm-folded{display:flex;align-items:center;height:26px;border:0;border-top:1px solid var(--gm-line);border-bottom:1px solid var(--gm-line);background:repeating-linear-gradient(#fff 0 3px,#f1f3f4 3px 4px);cursor:pointer;padding:0 0 0 20px;margin:4px 0}
.gm-folded-n{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:#fff;border:1px solid #dadce0;color:var(--gm-mut);font-size:13px}
.gm-reply-btns{display:flex;gap:12px;padding:20px 16px 8px 72px;flex-wrap:wrap}
.gm-pill{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 24px 0 16px;border:1px solid #747775;border-radius:20px;background:#fff;color:var(--gm-ic);font:500 14px "Google Sans",Roboto,Arial,sans-serif;cursor:pointer}
.gm-pill:hover{background:#f3f6fc;color:var(--gm-ink)}
.gm-reply-note{padding:20px 16px 8px 72px;color:var(--gm-mut)}
.gm-reply{display:grid;grid-template-columns:40px minmax(0,1fr);gap:0 16px;padding:16px}
.gm-reply-card{border-radius:8px;box-shadow:0 1px 2px 0 rgba(60,64,67,.3),0 2px 6px 2px rgba(60,64,67,.15);background:#fff;display:flex;flex-direction:column;min-width:0}
.gm-reply-to{display:flex;align-items:center;gap:8px;padding:12px 16px 4px;color:var(--gm-ink);flex-wrap:wrap}
.gm-reply-from{color:var(--gm-mut);font-size:12px;margin-left:auto}
.gm-reply .gm-editor{min-height:140px}
.gm-reply-status{color:var(--gm-mut);font-size:12px;margin-left:8px}
/* editor + composer */
.gm-editor{flex:1;min-height:120px;overflow-y:auto;padding:10px 16px;outline:0;font:14px/1.5 Arial,Helvetica,sans-serif;color:#222;word-break:break-word}
.gm-editor p{margin:0 0 10px}.gm-editor blockquote{margin:0 0 0 8px;padding-left:8px;border-left:2px solid #ccc;color:#555}
.gm-editor:empty::before{content:"";}
.gm-fmtbar{display:flex;align-items:center;flex-wrap:wrap;gap:0;margin:0 16px 8px;padding:2px 6px;border-radius:16px;background:#eef2f9}
.gm-fmtbar[hidden]{display:none}
.gm-fmt{width:32px;height:32px}
.gm-aa.on{background:#d3e3fd}
.gm-cmp-bottom{display:flex;align-items:center;gap:4px;padding:8px 16px 12px}
.gm-send-grp{display:inline-flex;align-items:center;margin-right:8px}
.gm-send{height:36px;padding:0 16px 0 24px;border:0;border-radius:18px;background:var(--gm-blue);color:#fff;font:500 14px "Google Sans",Roboto,Arial,sans-serif;cursor:pointer}
.gm-send-grp .gm-send{border-radius:18px 0 0 18px}
.gm-send:hover{box-shadow:0 1px 2px 0 rgba(60,64,67,.3),0 1px 3px 1px rgba(60,64,67,.15);background:#0a4ec0}
.gm-send:disabled{opacity:.6;cursor:default}
.gm-send-caret{height:36px;width:32px;border:0;border-left:1px solid rgba(255,255,255,.35);border-radius:0 18px 18px 0;background:var(--gm-blue);color:#fff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0}
.gm-cmp-err{margin:8px 16px 0;padding:8px 12px;border-radius:8px;background:#fce8e6;color:#a50e0e;font-size:13px;line-height:1.45}
.gm-cmp-err[hidden]{display:none}
.gm-cmp{position:fixed;right:16px;bottom:0;width:560px;height:min(560px,calc(100vh - 80px));z-index:1200;background:#fff;border-radius:8px 8px 0 0;display:flex;flex-direction:column;
  box-shadow:0 8px 10px 1px rgba(0,0,0,.14),0 3px 14px 2px rgba(0,0,0,.12),0 5px 5px -3px rgba(0,0,0,.2);font:14px/20px "Google Sans",Roboto,Arial,sans-serif;color:#1f1f1f}
.gm-cmp *{box-sizing:border-box}
.gm-cmp.min{height:40px;width:320px}.gm-cmp.min .gm-cmp-body{display:none}
.gm-cmp.max{right:auto;bottom:auto;left:50%;top:50%;transform:translate(-50%,-50%);width:min(80vw,1100px);height:min(86vh,820px);border-radius:8px}
.gm-cmp-scrim{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:1199}
.gm-cmp-scrim[hidden]{display:none}
.gm-cmp-head{display:flex;align-items:center;height:40px;padding:0 4px 0 16px;background:#f2f6fc;border-radius:8px 8px 0 0;flex:none;cursor:default}
.gm-cmp.min .gm-cmp-head{cursor:pointer}
.gm-cmp-head .gm-ib{width:32px;height:32px}
.gm-cmp-title{font-weight:500;color:#041e49;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:70%}
.gm-cmp-body{flex:1;display:flex;flex-direction:column;min-height:0}
.gm-fld{display:flex;align-items:center;min-height:40px;margin:0 16px;border-bottom:1px solid #f1f3f4;gap:8px;flex:none}
.gm-fld-l{color:#444746;min-width:0}
.gm-to-box{flex:1;min-width:0;display:flex;align-items:center}
.gm-to-chip{display:inline-flex;align-items:center;gap:6px;max-width:100%;height:28px;padding:0 4px 0 2px;border:1px solid #dadce0;border-radius:14px;background:#fff;cursor:text;margin:6px 0}
.gm-to-chip[hidden]{display:none}
.gm-to-av{width:24px;height:24px;border-radius:50%;background:#5f6bc4;color:#fff;font:500 13px/24px Roboto,Arial,sans-serif;text-align:center;flex:none}
.gm-to-addr{font:14px/20px "Google Sans",Roboto,Arial,sans-serif;color:#1f1f1f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gm-to-x{border:0;background:transparent;color:#444746;font-size:18px;line-height:20px;width:22px;height:22px;border-radius:50%;cursor:pointer;flex:none}
.gm-to-x:hover{background:#f1f3f4}
.gm-fld-in.bad{color:#b3261e;text-decoration:underline wavy #b3261e}
.gm-fld-in:focus,.gm-fld-in:focus-visible,.gm-editor:focus-visible{outline:none!important;box-shadow:none!important}
.gm-fld-in{flex:1;min-width:0;border:0;outline:0;background:transparent;font:14px/20px "Google Sans",Roboto,Arial,sans-serif;color:#1f1f1f;padding:8px 0}
.gm-from-sel{appearance:none;-webkit-appearance:none;cursor:pointer}
/* snackbar */
.gm-snack{position:fixed;left:24px;bottom:24px;z-index:9400;display:flex;align-items:center;gap:16px;min-width:288px;max-width:568px;padding:6px 8px 6px 24px;border-radius:4px;background:#323232;color:#fff;font:14px/20px "Google Sans",Roboto,Arial,sans-serif;box-shadow:0 3px 5px -1px rgba(0,0,0,.2),0 6px 10px 0 rgba(0,0,0,.14)}
.gm-snack span{flex:1;padding:8px 0}
.gm-snack-undo{border:0;background:none;color:#a8c7fa;font:500 14px "Google Sans",Roboto,Arial,sans-serif;cursor:pointer;padding:8px}
.gm-snack-x{border:0;background:none;color:#fff;cursor:pointer;padding:6px;border-radius:50%;line-height:0}
/* snooze + phone folder sheet (inside openDrawer) */
.gm-snooze{display:flex;flex-direction:column}
.gm-snooze-i{display:flex;justify-content:space-between;gap:16px;padding:12px 8px;border:0;border-bottom:1px solid #f1f3f4;background:none;font:14px "Google Sans",Roboto,Arial,sans-serif;cursor:pointer;text-align:left;color:#1f1f1f}
.gm-snooze-i:hover{background:#f1f3f4}
.gm-snooze-t{color:#5f6368}
.gm-snooze-custom{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 8px 4px}
.gm-sheet .gm-compose{margin:0 0 12px}
.gm-sheet .gm-nav{margin-right:0;border-radius:16px;padding-left:16px}
.gm-sheet .gm-labels-h{padding-left:16px}
.gm-fab{display:none}
html.gm-lock,html.gm-lock body{overflow:hidden}

/* ── phones: the Gmail app ── */
@media (max-width:780px){
  .gm{display:block;background:#fff;min-height:0;padding-bottom:84px}
  .gm-top{padding:8px 12px}
  .gm-railbtn,.gm-rail{display:none}
  .gm-search{max-width:none;background:#eef2f9;border-radius:28px;height:52px}
  .gm-search-menu{display:inline-flex}.gm-search-go{display:none}
  .gm-mainwrap{margin:0}
  .gm-main{border-radius:0;overflow:visible}
  .gm-progress{position:fixed;top:0;border-radius:0;z-index:50}
  .gm-m-only{display:inline-flex!important}
  .gm-tb{display:none;position:sticky;top:0;z-index:15;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.12)}
  .gm-tb.has-sel,.gm-tb-thread{display:flex}
  .gm-tb.has-sel .gm-cbwrap,.gm-tb.has-sel .gm-pager{display:none}
  .gm-tb-thread{box-shadow:none}
  .gm-tb-thread .gm-pager{display:none}
  .gm-tb-thread .gm-tb-l{flex:1;flex-wrap:nowrap;justify-content:space-between}
  .gm-msg-date-l{display:none}.gm-msg-date-s{display:inline}
  .gm-msg-h{flex-wrap:nowrap}
  .gm-msg-who{flex:1}
  .gm-msg-right .gm-ib[title="Forward"]{display:none}
  .gm-cmp .gm-send-grp{display:none}
  .gm-selcount{font:500 18px "Google Sans",Roboto,Arial,sans-serif;margin:0 auto 0 8px;display:inline-flex}
  .gm-tb.has-sel .gm-tb-l{flex:1;flex-wrap:nowrap}
  .gm-tb-sep{display:none}
  .gm-tabs{display:none!important}
  .gm-mhead{display:flex;align-items:center;justify-content:space-between;padding:10px 16px 4px;color:#444746;font-size:14px}
  .gm-list{overflow:visible}
  .gm-row{grid-template-columns:40px minmax(0,1fr) auto;grid-template-areas:"av from date" "av subj star" "av snip star";
    column-gap:14px;row-gap:0;height:auto;padding:10px 16px;background:#fff;border-bottom:0;align-items:center}
  .gm-row:hover{box-shadow:none}
  .gm-row.sel{background:#d3e3fd}
  .gm-c-cb,.gm-hover,.gm-chip{display:none!important}
  .gm-c-av{display:block;grid-area:av;align-self:start;padding-top:2px}
  .gm-from{grid-area:from;padding-right:0;font-size:16px;line-height:22px;color:#444746}
  .gm-date{grid-area:date;align-self:center}
  .gm-row:hover .gm-date{visibility:visible}
  .gm-mid{display:contents}
  .gm-subj{grid-area:subj;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#444746}
  .gm-snip{grid-area:snip;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .gm-row .gm-snip{font-size:14px}
  .gm-c-star{grid-area:star;grid-row:2 / span 2;justify-self:end}
  .gm-row.unread .gm-from,.gm-row.unread .gm-subj{color:#1f1f1f}
  .gm-fab{display:inline-flex;align-items:center;gap:12px;position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:30;height:56px;padding:0 20px 0 16px;border:0;border-radius:16px;
    background:#c2e7ff;color:#001d35;font:500 14px "Google Sans",Roboto,Arial,sans-serif;box-shadow:0 1px 3px 0 rgba(60,64,67,.3),0 4px 8px 3px rgba(60,64,67,.15);transition:padding .2s}
  .gm-fab[hidden]{display:none}
  .gm-fab.shrunk{padding:0 16px}.gm-fab.shrunk span:last-child{display:none}
  .gm.in-thread .gm-top{display:none}
  .gm-th-scroll{overflow:visible;padding-bottom:96px}
  .gm-th-head{padding:8px 16px 8px 16px}
  .gm-th-subj{font-size:20px;line-height:26px}
  .gm-th-tools .gm-ib{display:none}
  .gm-msg{padding:14px 12px 6px 16px;gap:0 12px}
  .gm-msg-email{display:none}
  .gm-msg-right .gm-msg-date{margin-right:0}
  .gm-msg-body{margin-left:-52px;margin-top:10px}
  .gm-reply-btns{padding:16px;justify-content:space-between}
  .gm-pill{flex:1;justify-content:center;height:40px}
  .gm-reply{grid-template-columns:1fr;padding:12px}
  .gm-reply > .gm-av{display:none}
  .gm-reply-note{padding:16px}
  .gm-cmp,.gm-cmp.max,.gm-cmp.min{inset:0;width:auto;height:auto;transform:none;border-radius:0;box-shadow:none;z-index:9100}
  .gm-cmp.min .gm-cmp-body{display:flex}
  .gm-cmp-head{height:56px;background:#fff;border-radius:0;padding:0 4px 0 4px}
  .gm-cmp-head .gm-ib{width:44px;height:44px}
  .gm-cmp-head .gm-ib[title="Minimize"],.gm-cmp-head .gm-ib[title="Full screen"],.gm-cmp-head .gm-ib[title="Save & close"]:not(.gm-m-only){display:none}
  .gm-cmp-title{font-size:18px;font-weight:400;color:#1f1f1f;margin-left:4px}
  .gm-m-send{color:#1f1f1f}
  .gm-fld{margin:0 16px;min-height:52px}
  .gm-fld-in{font-size:16px}
  .gm-editor{font-size:16px;padding:14px 16px}
  .gm-cmp-scrim{display:none!important}
  .gm-snack{left:16px;right:16px;bottom:calc(88px + env(safe-area-inset-bottom,0px));min-width:0;max-width:none}
}
/* ── four mailboxes (bl_mail_0489) ── */
.gm-boxic{--bx:#5f6368;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;flex:none;
  background:color-mix(in srgb,var(--bx) 14%,#fff);color:var(--bx)}
.gm-boxic.all{background:#e8eaed;color:#444746}
.gm-boxnav{gap:14px}
.gm-boxnav.active{background:color-mix(in srgb,var(--bx,#0b57d0) 16%,#fff);color:#1f1f1f}
.gm-boxnav.active .gm-boxic{background:var(--bx,#0b57d0);color:#fff}
.gm-boxnav .gm-boxic .gm-i{color:inherit!important}
.gm-from .gm-boxtag{display:none}
.gm-boxnav:not([style]).active{background:var(--gm-act)}
.gm-boxnav:not([style]).active .gm-boxic{background:#001d35;color:#fff}
.gm-folders-h{margin-top:8px}
.gm.rail-collapsed .gm-boxnav .gm-boxic{width:32px;height:32px}
.gm-boxtag{--bx:#5f6368;display:inline-flex;align-items:center;gap:5px;font-size:12px;line-height:18px;padding:0 8px 0 6px;border-radius:9px;margin-right:6px;
  font-weight:500;white-space:nowrap;vertical-align:1px;background:color-mix(in srgb,var(--bx) 12%,#fff);color:color-mix(in srgb,var(--bx) 80%,#000)}
.gm-boxtag::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--bx)}
.gm-th-subj .gm-boxtag{font-size:12px;vertical-align:4px;margin-left:4px}
.gm-boxbar-wrap{flex:none;border-bottom:1px solid var(--gm-line)}
.gm-boxbar{display:flex;flex-wrap:wrap;gap:8px;padding:10px 16px;overflow-x:auto;scrollbar-width:none}
.gm-boxbar::-webkit-scrollbar{display:none}
.gm-bxp{--bx:#444746;display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 14px 0 12px;border-radius:17px;border:1px solid #dadce0;
  background:#fff;color:#1f1f1f;text-decoration:none;font:500 14px "Google Sans",Roboto,Arial,sans-serif;white-space:nowrap;flex:none;transition:background .15s,border-color .15s,box-shadow .15s}
.gm-bxp .gm-i{color:var(--bx)}
.gm-bxp:hover{background:color-mix(in srgb,var(--bx) 7%,#fff);border-color:color-mix(in srgb,var(--bx) 35%,#dadce0)}
.gm-bxp.active{background:var(--bx);border-color:var(--bx);color:#fff;box-shadow:0 1px 3px color-mix(in srgb,var(--bx) 45%,transparent)}
.gm-bxp.active .gm-i{color:#fff}
.gm-bxp:not([style]).active{background:#1f1f1f;border-color:#1f1f1f}
.gm-bxp-n{min-width:20px;height:20px;padding:0 6px;border-radius:10px;font-size:12px;line-height:20px;text-align:center;font-weight:700;
  background:color-mix(in srgb,var(--bx) 14%,#fff);color:color-mix(in srgb,var(--bx) 85%,#000)}
.gm-bxp.active .gm-bxp-n{background:rgba(255,255,255,.25);color:#fff}
.gm-bxp-read{color:var(--gm-mut);font-size:12px}
.gm-bxp.active .gm-bxp-read{color:inherit}
.gm-boxban{--bx:#0b57d0;display:flex;align-items:center;gap:14px;margin:0 16px 12px;padding:12px 16px;border-radius:14px;
  background:linear-gradient(100deg,color-mix(in srgb,var(--bx) 11%,#fff),color-mix(in srgb,var(--bx) 3%,#fff));border:1px solid color-mix(in srgb,var(--bx) 22%,#fff)}
.gm-boxban .gm-boxic{width:44px;height:44px;border-radius:12px;background:var(--bx);color:#fff;box-shadow:0 2px 6px color-mix(in srgb,var(--bx) 35%,transparent)}
.gm-boxban-t{flex:1;min-width:0}
.gm-boxban-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.gm-boxban-h b{font:500 18px/24px "Google Sans",Roboto,Arial,sans-serif;color:#1f1f1f}
.gm-boxban-a{color:color-mix(in srgb,var(--bx) 75%,#000);font-size:13px}
.gm-boxban-p{color:var(--gm-mut);font-size:13px;line-height:18px;margin-top:2px}
.gm-boxban-warn{color:#8a5300}
.gm-boxban-k{display:flex;gap:18px;flex:none;color:var(--gm-mut);font-size:12px}
.gm-boxban-kpi b{display:block;font:500 18px/22px "Google Sans",Roboto,Arial,sans-serif;color:#1f1f1f}
.gm-boxban-cmp{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 16px;border-radius:18px;border:0;flex:none;cursor:pointer;
  background:var(--bx);color:#fff;font:500 14px "Google Sans",Roboto,Arial,sans-serif}
.gm-boxban-cmp:hover{filter:brightness(1.07);box-shadow:0 1px 4px color-mix(in srgb,var(--bx) 45%,transparent)}
.gm-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--bx,#5f6368);margin-right:6px;vertical-align:1px}
.gm-cmp{--bx:#0b57d0}
.gm-cmp .gm-cmp-head{box-shadow:inset 0 3px 0 var(--bx)}
.gm-cmp-box{margin-left:8px;font-size:12px;font-weight:500;padding:0 8px;border-radius:9px;line-height:18px;
  background:color-mix(in srgb,var(--bx) 14%,#fff);color:color-mix(in srgb,var(--bx) 85%,#000)}
.gm-sig{color:#5f6368}
@media (max-width:1100px){.gm-boxban-k{display:none}}
@media (max-width:780px){
  .gm-boxbar-wrap{border-bottom:0}
  .gm-boxbar{padding:4px 12px 8px;flex-wrap:nowrap}
  .gm-bxp{height:32px}
  .gm-range-scope{display:none}
  .gm-boxban{margin:0 12px 8px;padding:10px 12px;gap:10px;flex-wrap:wrap}
  .gm-boxban .gm-boxic{width:36px;height:36px}
  .gm-boxban-cmp{width:100%;justify-content:center}
  .gm-mid .gm-boxtag{display:none}
  .gm-from .gm-boxtag{display:inline-flex;font-size:11px;line-height:16px;padding:0 6px 0 5px;margin-left:6px;font-weight:500}
}

/* ── 10 Dec 2026 redesign: two-line rows, calmer filter bars, real loading / empty / error states ── */
.gm-main{box-shadow:0 1px 2px rgba(15,23,42,.05),0 0 0 1px rgba(15,23,42,.04)}
.gm-tb{border-bottom:1px solid var(--gm-line)}
.gm-list{overscroll-behavior:contain}
.gm-row{grid-template-columns:34px 32px minmax(0,1fr) auto;grid-template-rows:22px 22px;grid-template-areas:"cb star from date" "cb star mid tags";column-gap:0;row-gap:2px;height:auto;padding:8px 18px 8px 12px;
  background:#fff;transition:background .12s}
.gm-row.unread{background:#fff;box-shadow:inset 3px 0 0 var(--gm-blue)}
.gm-row:hover{background:#f5f8fc;box-shadow:none;z-index:auto}
.gm-row.unread:hover{box-shadow:inset 3px 0 0 var(--gm-blue)}
.gm-row:focus-visible{box-shadow:inset 3px 0 0 var(--gm-blue),inset 0 0 0 1px #a8c7fa}
.gm-row.sel,.gm-row.sel:hover{background:#e8f0fe}
.gm-c-cb{grid-area:cb;display:flex;align-items:center}.gm-c-star{grid-area:star;display:flex;align-items:center}
.gm-c-cb,.gm-c-star{grid-row:1 / span 2}
.gm-from{grid-area:from;padding-right:16px;gap:8px;color:#3c4043;font-size:14px}
.gm-row.unread .gm-from{color:#1f1f1f}
.gm-from-t{flex:0 1 auto;min-width:0}
.gm-count{flex:none}
.gm-draft{flex:none;font-size:12px;font-weight:600;background:#fce8e6;color:#b3261e;border-radius:9px;padding:0 7px;line-height:18px}
.gm-mid{grid-area:mid;padding-right:16px;color:#3c4043;font-size:13.5px}
.gm-row.unread .gm-subj{font-weight:600}
.gm-subj{color:#1f1f1f}
.gm-snip{margin-left:8px}
.gm-snip::before{content:"";display:inline-block;width:3px;height:3px;border-radius:50%;background:#bdc1c6;vertical-align:middle;margin-right:8px}
.gm-tags{grid-area:tags;display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;max-width:46vw;overflow:hidden;white-space:nowrap}
.gm-tags>*{flex:none;margin-right:0}
.gm-date{grid-area:date;align-self:center;font-variant-numeric:tabular-nums}
.gm-wk{font-size:11.5px;line-height:19px;padding:0 7px;border-radius:6px;font-weight:600}
.gm-wk.due{font-variant-numeric:tabular-nums}
.gm-hover{top:6px;bottom:6px;right:10px;background:#f5f8fc;border-radius:20px;padding-left:4px;box-shadow:-14px 0 12px -4px #f5f8fc}
.gm-row.sel .gm-hover{background:#e8f0fe;box-shadow:-14px 0 12px -4px #e8f0fe}
.gm-row:hover .gm-tags{visibility:hidden}
.gm-boxbar{flex-wrap:nowrap;padding:8px 16px}
.gm-bxp{flex:none;height:30px;padding:0 12px 0 10px}
.gm-bxp-read{display:none}
.gm-rolebar{flex:none;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:8px 16px;border-bottom:1px solid var(--gm-line);align-items:center}
.gm-rolebar::-webkit-scrollbar{display:none}
.gm-rolep{flex:none;height:26px;font-size:12.5px;border-radius:13px;transition:background .12s,border-color .12s}
.gm-rolep:hover{background:#f5f8fc;border-color:#c4c7c5}
.gm-rolep.active{background:#1f1f1f;border-color:#1f1f1f;color:#fff}
.gm-rolep.active .gm-rolep-n{background:rgba(255,255,255,.22);color:#fff}
.gm-sortp{border-color:transparent;color:var(--gm-mut)}
.gm-wbans{margin:0 16px 4px 72px}
.gm-sk{display:grid;grid-template-columns:34px 32px minmax(0,1fr) 80px;grid-template-rows:22px 22px;row-gap:2px;align-items:center;padding:8px 18px 8px 12px;border-bottom:1px solid var(--gm-line)}
.gm-sk i{display:block;height:11px;border-radius:6px;background:linear-gradient(90deg,#edf0f4 25%,#f6f8fa 37%,#edf0f4 63%);background-size:400% 100%;animation:gm-sk 1.3s ease infinite}
.gm-sk i:nth-child(1){grid-column:3;grid-row:1;width:min(180px,40%)}.gm-sk i:nth-child(2){grid-column:4;grid-row:1;justify-self:end;width:56px}
.gm-sk i:nth-child(3){grid-column:3;grid-row:2;width:min(520px,82%)}.gm-sk i:nth-child(4){grid-column:1 / span 2;grid-row:1 / span 2;width:18px;height:18px;border-radius:4px;margin-left:0}
@keyframes gm-sk{0%{background-position:100% 0}100%{background-position:0 0}}
.gm-state{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:6px;padding:64px 24px;min-height:60%;color:var(--gm-mut)}
.gm-state-ic{width:60px;height:60px;border-radius:18px;background:#f1f4f9;color:#5f6368;display:grid;place-items:center;margin-bottom:8px}
.gm-state.err .gm-state-ic{background:#fce8e6;color:#b3261e}
.gm-state b{font:500 16px/22px "Google Sans",Roboto,Arial,sans-serif;color:var(--gm-ink)}
.gm-state p{margin:0;max-width:440px;font-size:13.5px;line-height:1.55}
.gm-statebtn{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 16px;margin-top:10px;border-radius:18px;border:1px solid #c4c7c5;background:#fff;color:var(--gm-blue);font:500 14px "Google Sans",Roboto,Arial,sans-serif;cursor:pointer}
.gm-statebtn:hover{background:#f5f8fc}
.gm-resend{display:inline-flex;align-items:center;height:22px;margin-left:8px;padding:0 10px;border-radius:11px;border:1px solid #b3261e;background:#fff;color:#b3261e;font:600 12px/1 Roboto,Arial,sans-serif;cursor:pointer;vertical-align:middle}
.gm-resend:hover{background:#b3261e;color:#fff}.gm-resend:disabled{opacity:.6;cursor:default}
@media (min-width:781px){
  .gm:not(.rail-collapsed) .gm-boxbar{display:none}
  .gm:not(.rail-collapsed) .gm-boxbar-wrap{border-bottom:0}
  .gm:not(.rail-collapsed) .gm-boxban{margin-top:12px}
}
@media (max-width:780px){
  .gm-main{box-shadow:none}
  .gm-tb{border-bottom:0}
  .gm-row{grid-template-columns:52px minmax(0,1fr) auto 28px;grid-template-rows:auto;grid-template-areas:"av from date date" "av subj subj star" "av snip snip star" "av tags tags tags";column-gap:0;row-gap:0;padding:10px 16px}
  .gm-date{padding-left:8px}
  .gm-row.unread,.gm-row.unread:hover{box-shadow:none}
  .gm-row:hover{background:#fff}
  .gm-c-star{grid-area:star;grid-row:2 / span 2;justify-self:end;align-self:center}
  .gm-from{padding-right:0;gap:6px}
  .gm-from-t{min-width:0;flex:0 1 auto}
  .gm-snip{margin-left:0}.gm-snip::before{display:none}
  .gm-tags{justify-content:flex-start;max-width:none;margin-top:5px;visibility:visible!important}
  .gm-tags:empty{display:none}
  .gm-tags .gm-boxtag{display:inline-flex;margin-right:0}
  .gm-rolebar{padding:4px 12px 8px;border-bottom:0}
  .gm-wbans{margin:0 16px 4px}
  .gm-sk{grid-template-columns:52px minmax(0,1fr) 56px;padding:12px 16px}
  .gm-sk i:nth-child(1){grid-column:2}.gm-sk i:nth-child(2){grid-column:3}.gm-sk i:nth-child(3){grid-column:2}
  .gm-sk i:nth-child(4){grid-column:1;width:40px;height:40px;border-radius:50%}
  .gm-state{padding:48px 24px}
}
@media (prefers-reduced-motion:reduce){.gm-sk i{animation:none}.gm-row{transition:none}}
`));
}

export default renderMailbox;
