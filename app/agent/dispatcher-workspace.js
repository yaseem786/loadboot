// dispatcher-workspace.js — the hired dispatcher's working surface (bl_disp_0288 → 0300).
// Mounted by carrier/app.js → renderDispatcherHome() once the dispatcher is in trial/verified/active.
// Self-contained: own scoped styles (dark premium, brand palette), own data loop, no edits to the
// application form or referral code. Everything it shows comes from dispatcher_workspace_feed()
// and is assignment-scoped server-side — the module never decides what a dispatcher may see.
//
// Tabs: Today (work queue + KPIs) · Board · Trucks (specs + availability) · Bookings (log / RC /
// status / check calls / trip) · Brokers · Money · Messages · Packet · My KPIs.
//
// 2026-08-29 audit rework: every time is US Eastern (the dispatcher is in Pakistan, the trucks are in
// the US — brokers, RCs and appointments are all ET). No alert/confirm/prompt: modals only (mobile
// Safari swallows them). Queue rules use server timestamps (last_event_at). Availability sends only
// the keys the dispatcher changed. Money shows pending/approved/paid + the real payout. Messages poll
// and mark read. Packet is the four broker-setup documents only.
import {
  dispatcherWorkspaceFeed, dispatcherSetAvailability, dispatcherLogBooking, dispatcherBookingUpdate,
  dispatcherBookingEvent, dispatcherBookingTimeline, dispatcherBrokerUpsert, dispatcherBrokerDelete,
  dispatcherThreadList, dispatcherThreadSend, dispatcherThreadMarkRead,
  dispatcherBoard, dispatcherLoadDetail, dispatcherRequestBook, dispatcherPostTruck, dispatcherUpdatePosting, dispatcherPostingMatches, dispatcherMyKpis,
  dispatcherTrip, dispatcherTripAction, dispatcherTrialFeedback, sessionDemoState,
  dispatcherPostLoad, dispatcherUpdateLoad, dispatcherWithdrawLoad, dispatcherMyPosts, dispatcherBrokerScreen, fmcsaVerify,   // bl_disp_0549 — post a 3rd-party load on the carrier's board
} from '../shared/api.js';
import { setTrainingBanner, trainingBannerHeight } from '../shared/training-banner.js';   // bl_train_0548
import { BALL_LABEL, introLastText } from '../shared/dispatcher-rules.js';   // bl_disp_0555 — "where is the load" line on your posts
import { threadChat, chatFullScreen, chatFullScreenButton } from '../shared/thread-chat.js';   // bl_ui_0502
import { uploadDocument, signedDocumentUrl } from '../shared/storage.js';
import { el, mount, clear } from '../shared/ui/dom.js';
import { lockPage, unlockPage } from '../shared/ui/scrollLock.js';   // bl_ui_0413: page lock behind every sheet/drawer
import { roadMiles } from '../shared/usGeo.js';
// bl_disp_0554 — same rule as app_private.disp_city_st: "City, ST" with a US state / DC / PR / Canadian province
const DISP_STATES = new Set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR AB BC MB NB NL NS NT NU ON PE QC SK YT'.split(' '));
function cityST(v) {
  let s = String(v || '').replace(/\s+/g, ' ').trim().replace(/[ ,]+(USA|US|United States|Canada|CAN)\.?$/i, '').replace(/[ ,]+\d{5}(-\d{4})?$/, '').replace(/[ ,]+[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/, '');
  const m = s.match(/^(.+?)[ ,]+([A-Za-z]{2})\.?$/); if (!m) return null;
  let city = m[1].replace(/^[ ,]+|[ ,]+$/g, ''); const st = m[2].toUpperCase();
  if (!DISP_STATES.has(st) || !/^\p{L}[\p{L} .'-]{1,39}$/u.test(city)) return null;
  if (city === city.toLowerCase() || city === city.toUpperCase()) city = city.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
  return city + ', ' + st;
}
import { postMissing, postSeenLine } from '../shared/dispatcher-post-quality.js';   // bl_disp_0551 — seen + gaps on your posts
import { icon as sharedIcon } from '../shared/ui/icons.js';
import { dispatchLiveJoin } from '../shared/dispatch-live.js';
import { mountDispatcherMail } from '../shared/dmail.js';   // bl_dmail_0356 — company mailbox assigned from the Command Center; no login here
import { mountDialer } from '../shared/dialer.js';
import { prefsCard } from '../shared/ui/prefs-card.js';   // bl_pref_0536 — shared Dispatch preferences tiles
import { mountCarrierFill } from './carrier-fill.js';   // bl_disp_0459 — guided carrier work sheet (locked vs open fields, call script, provenance)   // bl_dial_0351 — softphone dock; also turns every tel: link into click-to-call

// Line icons (Lucide-style, stroke=currentColor) — shared set + a few extras this module needs.
const XP = {
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3-2 6-2 6-2s0 3-2 6l-6 6-4-4 6-6z"/><path d="M9 12 5.5 11 8 8.5M12 15l1 3.5 2.5-2.5"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  scale: '<path d="M12 3v18M3 7h18M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-5 4 3 5-7"/>',
  paperclip: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  fileCheck: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m9 15 2 2 4-4"/>',
  navigation: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
};
function ic(name, size) {
  if (XP[name]) return h('span', { class: 'dw-ic', 'aria-hidden': 'true', html: '<svg xmlns="http://www.w3.org/2000/svg" width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + XP[name] + '</svg>' });
  const s0 = sharedIcon(name, size || 18); s0.className = 'dw-ic'; return s0;
}
// RC reader (edge fn rc-parse, Gemini). Advisory only: returns null on ANY failure, never blocks.
async function readRateCon(file) {
  try {
    if (!file || file.size > 8 * 1024 * 1024) return null;
    const mime = file.type || 'application/pdf';
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null;
    const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(file); });
    if (!b64) return null;
    const { getClient } = await import('../shared/supabaseClient.js');
    const sb = await getClient(); const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    const env = window.__LB_ENV || {};
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 60000);
    const r = await fetch(env.supabaseUrl + '/functions/v1/rc-parse', { method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', apikey: env.supabaseAnonKey, Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ mime, data_b64: b64 }) });
    clearTimeout(tm);
    const j = await r.json().catch(() => null);
    return j && j.ok ? j : null;
  } catch (_) { return null; }
}
const stars = (n) => h('span', { class: 'dw-stars', title: n + '/5' }, Array.from({ length: 5 }, (_, i) => h('span', { style: 'opacity:' + (i < n ? 1 : .25) }, ic('star', 12))));

const h = el;
const money = (v) => { const n = Number(v || 0); return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
const num = (v) => (v == null || v === '' ? '—' : Number(v).toLocaleString('en-US'));
const yn = (v) => (v === true ? 'Yes' : v === false ? 'No' : '—');
const inches = (v) => (v == null ? '—' : v + '"');
const ftin = (v) => { if (v == null) return '—'; const f = Math.floor(v / 12), i = v % 12; return f + '\'' + (i ? ' ' + i + '"' : ''); };

// ---------------------------------------------------------------- time: everything the dispatcher sees is US Eastern
const ET = 'America/New_York';
const PKT = 'Asia/Karachi';
function partsIn(d, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {}; for (const p of f.formatToParts(d)) if (p.type !== 'literal') o[p.type] = Number(p.value);
  if (o.hour === 24) o.hour = 0;
  return o;
}
// ISO/Date → 'YYYY-MM-DDTHH:MM' in ET (for datetime-local inputs)
const dtET = (v) => { if (!v) return ''; const d = new Date(v); if (isNaN(d)) return ''; const p = partsIn(d, ET); const z = (n) => String(n).padStart(2, '0'); return p.year + '-' + z(p.month) + '-' + z(p.day) + 'T' + z(p.hour) + ':' + z(p.minute); };
// 'YYYY-MM-DDTHH:MM' typed as ET → ISO (UTC). Two-pass offset resolution handles DST edges.
function fromET(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s); if (!m) return null;
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let guess = want;
  for (let i = 0; i < 2; i++) { const p = partsIn(new Date(guess), ET); const got = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); guess += want - got; }
  return new Date(guess).toISOString();
}
const dateET = (d) => { const p = partsIn(d || new Date(), ET); const z = (n) => String(n).padStart(2, '0'); return p.year + '-' + z(p.month) + '-' + z(p.day); };
const when = (v, opts) => { if (!v) return '—'; const d = new Date(v); if (isNaN(d)) return String(v); return d.toLocaleString('en-US', Object.assign({ timeZone: ET, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, opts || {})) + ' ET'; };
const whenDay = (v) => { if (!v) return '—'; const d = new Date(v); if (isNaN(d)) return String(v); return d.toLocaleString('en-US', { timeZone: ET, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'; };
const clock = (tz) => new Date().toLocaleString('en-US', { timeZone: tz, weekday: 'short', hour: 'numeric', minute: '2-digit' });
const ago = (v) => { if (!v) return ''; const m = Math.round((Date.now() - new Date(v).getTime()) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const hh = Math.round(m / 60); if (hh < 48) return hh + ' h ago'; return Math.round(hh / 24) + ' d ago'; };
// 06:00 ET today as epoch ms — the daily availability line is due before the US morning
function sixAmET() { const p = partsIn(new Date(), ET); const z = (n) => String(n).padStart(2, '0'); return new Date(fromET(p.year + '-' + z(p.month) + '-' + z(p.day) + 'T06:00')).getTime(); }

const STATUS = {
  pending_rc: ['Awaiting RC', 'var(--lbc-x-gold,#fbbf24)'], rc_received: ['RC in — awaiting LoadBoot approval', 'var(--lbc-x-link,#7cc0ff)'],
  approved: ['Approved — dispatch the driver', 'var(--lbc-x-ok,#4ade80)'], dispatched: ['Dispatched', 'var(--lbc-x-ok,#4ade80)'], picked_up: ['Picked up · in transit', 'var(--lbc-x-ok,#4ade80)'],
  delivered: ['Delivered', 'var(--lbc-x-ok,#a7f3d0)'], invoiced: ['Invoiced', 'var(--lbc-x-ok,#a7f3d0)'], paid: ['Paid', 'var(--lbc-x-ok,#a7f3d0)'],
  cancelled: ['Cancelled', 'var(--lbc-x-ink3,#94a3b8)'], rejected: ['Not approved', 'var(--lbc-x-danger,#f87171)'],
};
const OPEN = ['pending_rc', 'rc_received', 'approved', 'dispatched', 'picked_up'];
const MOVING = ['approved', 'dispatched', 'picked_up'];
const DONE = ['delivered', 'invoiced', 'paid', 'cancelled', 'rejected'];
const dwDay = (s) => { if (!s) return '?'; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(s)) ? s + 'T12:00:00' : s); return isNaN(d) ? String(s) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };   // ux-audit A11
const pill = (s) => { const m = STATUS[s] || [s, 'var(--lbc-x-ink2,#cbd5e1)']; return h('span', { class: 'dw-pill', style: 'color:' + m[1] + ';border-color:color-mix(in srgb,' + m[1] + ' 33%,transparent)' }, m[0]); };

const CSS = `
.dw-tel{color:var(--lbc-x-link,#9fc3ff);text-decoration:none;white-space:nowrap;display:inline-flex;align-items:center;gap:3px}.dw-tel:hover{text-decoration:underline}
.dw{--dw-line:rgba(255,255,255,.09);--dw-line2:rgba(255,255,255,.16);--dw-panel:rgba(255,255,255,.045);--dw-panel2:rgba(255,255,255,.07);--dw-ink:#eaf1fb;--dw-ink2:#c3d1e6;--dw-muted:#7f92b3;--dw-blue:#4EA6F9;--dw-orange:#FC5305;color:var(--dw-ink);font-family:Manrope,system-ui,sans-serif}
.dw *{box-sizing:border-box}
.dw-clock{display:flex;gap:14px;flex-wrap:wrap;align-items:center;font-size:.78rem;color:var(--dw-muted);font-weight:800;letter-spacing:.04em;margin:0 0 10px;padding:0 4px}
.dw-clock b{color:var(--lbc-x-ink,#fff)}
.dw-clock .et{color:var(--lbc-x-link,#7cc0ff)}
.dw-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 14px;padding:6px;border-radius:16px;background:var(--dw-panel);border:1px solid var(--dw-line)}
.dw-tab{border:0;background:transparent;color:var(--dw-ink2);font:inherit;font-weight:800;font-size:.86rem;padding:9px 13px;border-radius:11px;cursor:pointer;display:flex;gap:7px;align-items:center}
.dw-tab.on{background:linear-gradient(135deg,#0883F7,#0a6fd6);color:#fff;box-shadow:0 8px 18px -10px rgba(8,131,247,.6)}
.dw-tab:focus-visible,.dw-btn:focus-visible,.dw-book:focus-visible,.dw-q:focus-visible{outline:2px solid rgba(78,166,249,.9);outline-offset:2px}
.dw-ic{display:inline-flex;align-items:center;vertical-align:-3px;line-height:0}
.dw-ic svg{display:block}
.dw-card h3 .dw-ic{color:var(--dw-blue);margin-right:2px}
.dw-stars{display:inline-flex;gap:1px;color:var(--lbc-x-gold,#fbbf24)}
.dw-btn .dw-ic{margin-right:6px}
.dw-q .ic{color:var(--dw-blue);padding-top:2px}
.dw-q.hot .ic{color:var(--dw-orange)}
.dw-tab .n{background:var(--dw-orange);color:#fff;border-radius:99px;font-size:.7rem;padding:1px 7px}
.dw-card{background:var(--dw-panel);border:1px solid var(--dw-line);border-radius:18px;padding:18px 20px;margin-bottom:14px}
.dw-card h3{margin:0 0 10px;font-size:1.02rem;font-weight:900;color:var(--lbc-x-ink,#fff);display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
.dw-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:14px}
.dw-kpi{background:var(--dw-panel);border:1px solid var(--dw-line);border-radius:14px;padding:12px 14px}
.dw-kpi b{display:block;font-size:1.35rem;color:var(--lbc-x-ink,#fff);font-weight:900}
.dw-kpi span{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--dw-muted);font-weight:800}
.dw-pill{display:inline-block;border:1px solid;border-radius:99px;padding:3px 10px;font-size:.74rem;font-weight:800;white-space:nowrap}
.dw-muted{color:var(--dw-muted);font-size:.86rem}
.dw-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.dw-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 14px}
.dw-f{padding:6px 0;border-bottom:1px solid var(--dw-line)}
.dw-f .k{font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;color:var(--dw-muted);font-weight:800}
.dw-f .v{font-weight:700;color:var(--dw-ink);margin-top:2px;word-break:break-word}
.dw-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px 12px}
.dw-form label{display:flex;flex-direction:column;gap:4px;font-size:.74rem;font-weight:800;color:var(--dw-muted);letter-spacing:.04em}
.dw-form .wide{grid-column:1/-1}
.dw .dw-in{width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--dw-line2);background:rgba(0,0,0,.25);color:var(--lbc-x-ink,#fff);font:inherit;font-size:.92rem}
.dw .dw-in:focus{outline:2px solid rgba(8,131,247,.55);border-color:transparent}
.dw select.dw-in option{color:#000}
.dw-btn{border:0;border-radius:12px;padding:10px 16px;font:inherit;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#0883F7,#0a6fd6);color:#fff;box-shadow:0 8px 18px -10px rgba(8,131,247,.55)}
.dw-btn.ghost{background:transparent;border:1px solid var(--dw-line2);color:var(--dw-ink2);box-shadow:none}
.dw-btn.warn{background:linear-gradient(135deg,#FC5305,#e04a03)}
.dw-btn.accent{background:linear-gradient(180deg,rgba(255,145,80,.20),rgba(255,145,80,.08));border:1px solid rgba(255,160,100,.45);color:var(--lbc-x-warn,#ffe2cf);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 10px 24px -16px rgba(255,130,60,.55);gap:6px;transition:background .15s,border-color .15s}
.dw-btn.accent:hover{background:linear-gradient(180deg,rgba(255,145,80,.30),rgba(255,145,80,.14));border-color:rgba(255,170,115,.7)}
.dw-pick{display:flex;flex-wrap:wrap;gap:8px}
.dw-pick button{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:7px 13px;border-radius:12px;border:1px solid var(--dw-line2);background:var(--dw-panel);color:var(--dw-ink2);font:inherit;font-size:.84rem;font-weight:800;cursor:pointer;-webkit-tap-highlight-color:transparent}
.dw-pick button[aria-pressed="true"]{border-color:rgba(78,166,249,.7);background:rgba(78,166,249,.14);color:var(--lbc-x-ink,#fff);box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
.dw-pick button .tick{width:16px;height:16px;border-radius:5px;border:1.5px solid currentColor;display:inline-flex;align-items:center;justify-content:center;font-size:.7rem;line-height:1}
.dw-pick button[aria-pressed="true"] .tick{background:#4EA6F9;border-color:#4EA6F9;color:#0b1220}
.dw-btn.sm{padding:7px 11px;font-size:.8rem;border-radius:10px}
.dw-btn:disabled{opacity:.5;cursor:default}
.dw-q{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--dw-line)}
.dw-q:last-child{border-bottom:0}
.dw-q .ic{font-size:1.25rem;line-height:1.2}
.dw-q b{color:var(--lbc-x-ink,#fff)}
.dw-q.hot{border-left:3px solid var(--dw-orange);padding-left:10px}
.dw-book{padding:12px 0;border-bottom:1px solid var(--dw-line);cursor:pointer}
.dw-book:hover{background:var(--lbc-x-panel,rgba(255,255,255,.02))}
.dw-lane{font-weight:900;color:var(--lbc-x-ink,#fff);font-size:1rem}
.dw-msg{max-width:78%;padding:9px 12px;border-radius:14px;margin:6px 0;background:var(--dw-panel2);border:1px solid var(--dw-line)}
.dw-msg.mine{margin-left:auto;background:rgba(8,131,247,.22);border-color:rgba(8,131,247,.4)}
.dw-msg .who{font-size:.68rem;color:var(--dw-muted);font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.dw-msg.staff{border-color:rgba(252,83,5,.45)}
.dw-msg.system{max-width:100%;text-align:center;background:transparent;border-style:dashed;color:var(--dw-ink2);font-size:.84rem}
.dw-tl{border-left:2px solid var(--dw-line2);margin-left:8px;padding-left:14px}
.dw-tl>div{position:relative;padding:4px 0 10px}
.dw-tl>div:before{content:'';position:absolute;left:-19px;top:9px;width:8px;height:8px;border-radius:50%;background:var(--dw-blue)}
.dw-warn{background:rgba(252,83,5,.12);border:1px solid rgba(252,83,5,.45);border-radius:12px;padding:10px 12px;color:var(--lbc-x-warn,#ffb38a);font-weight:700;font-size:.86rem}
.dw-ok{background:rgba(74,222,128,.1);border:1px solid rgba(74,222,128,.4);border-radius:12px;padding:10px 12px;color:var(--lbc-x-ok,#86efac);font-weight:700;font-size:.86rem}
.dw-info{background:rgba(8,131,247,.1);border:1px solid rgba(8,131,247,.35);border-radius:12px;padding:10px 12px;color:var(--lbc-x-link,#bfdcff);font-weight:700;font-size:.86rem}
.dw-err{color:var(--lbc-x-danger,#f87171);font-weight:700;font-size:.86rem;margin-top:8px}
.dw-err:empty{display:none}
.dw-table{width:100%;border-collapse:collapse;font-size:.86rem}
.dw-table th{text-align:left;font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;color:var(--dw-muted);padding:6px 8px;border-bottom:1px solid var(--dw-line2)}
.dw-table td{padding:8px;border-bottom:1px solid var(--dw-line);vertical-align:top}
.dw-tablewrap{overflow-x:auto}
.dw-modal{position:fixed;inset:0;background:rgba(3,8,18,.72);z-index:9000;display:flex;align-items:flex-end;justify-content:center;padding:0}
.dw-modal .box{background:var(--lbc-x-field,#0b1220);border:1px solid var(--dw-line2);border-radius:22px 22px 0 0;width:min(820px,100%);max-height:92vh;overflow:auto;padding:18px 20px 28px;color:var(--dw-ink);font-family:Manrope,system-ui,sans-serif}
.dw-modal .box.narrow{width:min(480px,100%)}
@media(min-width:720px){.dw-modal{align-items:center;padding:20px}.dw-modal .box{border-radius:22px}}
.dw-modal h3{margin:0 0 12px;color:var(--lbc-x-ink,#fff);display:flex;justify-content:space-between;align-items:center;gap:10px}
.dw-x{background:transparent;border:1px solid var(--dw-line2);color:var(--lbc-x-ink,#fff);border-radius:10px;padding:5px 10px;cursor:pointer;font-weight:800}
.dw-chip{display:inline-block;padding:3px 9px;border-radius:99px;background:var(--dw-panel2);border:1px solid var(--dw-line);font-size:.74rem;font-weight:700;color:var(--dw-ink2);margin:2px 3px 2px 0}
.dw-chip.no{opacity:.45;text-decoration:line-through}
.dw-avail{background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.3);border-radius:14px;padding:12px 14px;margin-top:10px}
.dw-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--lbc-x-field,#0b1220);border:1px solid rgba(74,222,128,.5);color:var(--lbc-x-ok,#86efac);padding:10px 16px;border-radius:12px;font-weight:800;z-index:9500;box-shadow:0 10px 30px rgba(0,0,0,.5);font-family:Manrope,system-ui,sans-serif;max-width:min(92vw,520px)}
.dw-toast.bad{border-color:rgba(248,113,113,.6);color:var(--lbc-x-danger,#fca5a5)}
.dw-stop{display:grid;grid-template-columns:90px 1fr 150px 32px;gap:6px;align-items:center;margin:4px 0}
@media(max-width:640px){.dw-stop{grid-template-columns:1fr 1fr;grid-auto-rows:auto}}
/* ---- 20 Sep 2026 · mobile pass (phone-first, app-grade). Desktop rules above are untouched. ---- */
.dw-btn,.dw-tab,.dw-x,.dw-book,.dw-q,.dw-more-row{-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.dw-btn:active:not(:disabled),.dw-tab:active,.dw-more-row:active{transform:scale(.98)}
.dw-bn{position:absolute;top:2px;left:calc(50% + 5px);min-width:17px;height:17px;padding:0 5px;border-radius:99px;background:#FC5305;color:#fff;font-size:.62rem;font-weight:800;font-style:normal;line-height:17px;text-align:center;box-shadow:0 0 0 2px #0e1830}
.dw-more-h{font-size:.68rem;letter-spacing:.12em;text-transform:uppercase;color:var(--dw-muted,#7f92b3);font-weight:800;margin:14px 2px 6px}
.dw-more-row{display:flex;align-items:center;gap:12px;width:100%;min-height:54px;padding:8px 12px;margin:0 0 6px;border-radius:14px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.09));background:var(--lbc-x-panel,rgba(255,255,255,.045));color:var(--lbc-x-ink,#eaf1fb);font:inherit;font-weight:800;font-size:.95rem;text-align:left;cursor:pointer}
.dw-more-row .i{width:36px;height:36px;border-radius:11px;background:rgba(8,131,247,.14);color:var(--lbc-x-link,#4EA6F9);display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto}
.dw-more-row .t{flex:1;min-width:0}
.dw-more-row .n{background:#FC5305;color:#fff;border-radius:99px;font-size:.7rem;padding:1px 8px}
.dw-more-row .c{color:var(--lbc-x-ink3,#7f92b3);font-size:1.3rem;line-height:1}
@media(max-width:900px){
.cp-tabbar.dw-bar .cp-navlink{position:relative;min-height:50px;justify-content:center}
/* rail mode (.cp-shell--rail) shrinks navlinks to 46x44 and hides their spans - undo that inside our bar */
.cp-tabbar.dw-bar .cp-navlink{width:auto!important;height:auto!important;padding:6px 4px!important;gap:3px!important}
.cp-tabbar.dw-bar .cp-navlink>span{display:inline-flex!important}
/* bl_ui_0387 — the top rail is gone; the dispatcher bar now uses the same pill active state as the carrier, broker and shipper bars (see .cp-tabbar rules in app/carrier/carrier.css). */
.cp-tabbar.dw-bar .dw-ic{line-height:0}
/* bl_ui_0392 — the raised centre action. The .dw-bar overrides above are !important and only
   target .cp-navlink, so the fab keeps the shared look from app/carrier/carrier.css. */
.cp-tabbar.dw-bar .cp-fab{min-height:50px}
}
@media(max-width:760px){
.dw-clock{flex-wrap:nowrap;gap:12px;font-size:.72rem;margin:0 0 8px;padding:0 2px;white-space:nowrap;overflow:hidden}
.dw-clock-note{display:none}
}
@media(max-width:900px){.dw.dw-barred .dw-tabs{display:none}}   /* ux-audit A2: the bottom bar carries the ten tabs on phone (≤900, where .cp-tabbar shows) — one nav, not two */
@media(max-width:760px){
.dw-tabs{flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch;position:sticky;top:var(--dw-top,0px);z-index:15;margin:0 -14px 12px;padding:8px 14px;gap:8px;border-radius:0;border-width:0 0 1px;background:var(--lbc-x-field,rgba(11,18,32,.94));-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.dw-tabs::-webkit-scrollbar{display:none}
.dw-tab{flex:0 0 auto;min-height:40px;white-space:nowrap;border-radius:99px;padding:8px 14px;font-size:.84rem;background:var(--lbc-x-panel,rgba(255,255,255,.055));border:1px solid var(--lbc-x-line,rgba(255,255,255,.07))}
.dw-tab.on{border-color:transparent}
.dw-card{padding:14px;border-radius:16px;margin-bottom:12px}
.dw-card h3{font-size:.98rem;line-height:1.3}
.dw-card h3 select.dw-in{width:100%!important}
.dw-kpis{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px}
.dw-kpi{padding:10px 10px 9px;border-radius:13px;min-width:0}
.dw-kpi b{font-size:1.06rem;line-height:1.2;overflow-wrap:anywhere}
.dw-kpi span{display:block;font-size:.58rem;letter-spacing:.05em;line-height:1.3;margin-top:3px}
.dw-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px}
.dw-f.wide{grid-column:1/-1}
.dw-filter{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dw-filter>span{grid-column:1/-1}
.dw-filter .dw-in{width:100%!important}
.dw-filter .dw-in:last-child{grid-column:1/-1}
.dw-f .v{overflow-wrap:anywhere;word-break:normal;font-size:.92rem}
.dw select.dw-in{text-overflow:ellipsis;padding-right:30px}
.dw .dw-in{font-size:16px;min-height:46px;border-radius:12px}
.dw textarea.dw-in{min-height:72px}
.dw-btn{min-height:44px;display:inline-flex;align-items:center;justify-content:center}
.dw-btn.sm{min-height:40px;padding:8px 12px}
.dw-x{min-width:40px;min-height:40px;display:inline-flex;align-items:center;justify-content:center}
.dw-tel{padding:9px 0;min-height:40px}
.dw-q{padding:13px 0;min-height:56px}
.dw-book{padding:14px 0}
.dw-lane{font-size:.98rem;line-height:1.35}
.dw-msg{max-width:88%}
.dw-thread{max-height:calc(100dvh - 430px)!important;min-height:220px}
.dw-kbd{display:none}
.dw-send .dw-btn:first-child{flex:1}
.dw-tablewrap{overflow:visible}
.dw-table,.dw-table tbody,.dw-table tr,.dw-table td{display:block;width:100%}
.dw-table thead{display:none}
.dw-table tr{border:1px solid var(--dw-line);border-radius:14px;padding:6px 12px;margin:0 0 10px;background:var(--lbc-x-panel,rgba(255,255,255,.03))}
.dw-table tr:has(th){display:none}
.dw-table td{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:8px 0;border-bottom:1px solid var(--dw-line);text-align:right;overflow-wrap:anywhere}
.dw-table td:last-child{border-bottom:0}
.dw-table td:empty{display:none}
.dw-table td[data-l]:before{content:attr(data-l);flex:0 0 auto;font-size:.64rem;letter-spacing:.1em;text-transform:uppercase;color:var(--dw-muted);font-weight:800;text-align:left}
.dw-table td[data-l='']:before{display:none}
.dw-table td:first-child{font-size:1rem;font-weight:900;color:var(--lbc-x-ink,#fff)}
.dw-stop{grid-template-columns:minmax(0,1fr) 44px!important;gap:8px;padding:10px;margin:8px 0;border:1px solid var(--dw-line);border-radius:14px;background:var(--lbc-x-panel,rgba(255,255,255,.03))}
.dw-stop>:nth-child(1){grid-area:1/1}
.dw-stop>:nth-child(4){grid-area:1/2;align-self:stretch}
.dw-stop>:nth-child(2){grid-area:2/1/3/3}
.dw-stop>:nth-child(3){grid-area:3/1/4/3}
.dw-stop>:nth-child(5){grid-area:4/1/5/3}
.dw-modal .box{max-height:92dvh;padding:8px 16px calc(24px + env(safe-area-inset-bottom));overscroll-behavior:contain;animation:dwSheet .22s cubic-bezier(.2,.8,.2,1)}
.dw-modal .box:before{content:'';display:block;width:40px;height:4px;border-radius:99px;background:var(--lbc-x-panel,rgba(255,255,255,.22));margin:2px auto 6px}
.dw-modal h3{position:sticky;top:-8px;z-index:3;background:var(--lbc-x-field,#0b1220);margin:0 -16px 10px;padding:10px 16px;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.08));font-size:1.02rem}
.dw-toast{bottom:calc(84px + env(safe-area-inset-bottom));width:max-content}
}
@media(max-width:350px){.dw-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* ---- 20 Sep 2026 · premium phone header + drawer (scoped to .dw-head / .dw-dr; shell CSS untouched) ---- */
.dw-ava{display:none}
@media(max-width:900px){
.cp-top.dw-head{padding:10px 14px;gap:10px;background:var(--lbc-x-hero,linear-gradient(180deg,rgba(16,34,59,.97),rgba(11,18,32,.94)))!important;-webkit-backdrop-filter:blur(16px) saturate(140%);backdrop-filter:blur(16px) saturate(140%);border-bottom:0!important;box-shadow:0 10px 30px -18px rgba(0,0,0,.9)}
.cp-top.dw-head:before{content:'';position:absolute;left:-40px;top:-60px;width:220px;height:140px;background:radial-gradient(closest-side,rgba(8,131,247,.28),transparent);pointer-events:none}
.cp-top.dw-head:after{content:'';position:absolute;left:0;right:0;bottom:0;height:1.5px;background:linear-gradient(90deg,#0883F7 0%,rgba(8,131,247,.25) 45%,rgba(252,83,5,.55) 100%)}
.cp-top.dw-head .cp-top-left{gap:12px;position:relative}
.cp-top.dw-head .cpx-burger,.cp-top.dw-head .cp-iconbtn{width:42px;height:42px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:13px;background:var(--lbc-x-panel,rgba(255,255,255,.06))!important;border:1px solid var(--lbc-x-line,rgba(255,255,255,.1))!important;color:var(--lbc-x-ink,#eaf1fb)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.07);-webkit-tap-highlight-color:transparent;flex:none}
.cp-top.dw-head .cpx-burger:active,.cp-top.dw-head .cp-iconbtn:active,.dw-ava:active{transform:scale(.94);background:rgba(8,131,247,.2)!important}
.cp-top.dw-head .cp-top-title{font-size:1.12rem;font-weight:900;letter-spacing:-.01em;line-height:1.15;color:var(--lbc-x-ink,#fff)}
.cp-top.dw-head .cp-top-title:before{content:'LOADBOOT · DISPATCH';display:block;font-size:.56rem;font-weight:800;letter-spacing:.18em;color:var(--lbc-x-link,#4EA6F9);margin-bottom:2px}
.cp-top.dw-head .cp-top-right{gap:8px;position:relative}
.dw-ava{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:50%;border:0;padding:0;font:800 .86rem Manrope,system-ui,sans-serif;color:#fff;background:linear-gradient(135deg,#0883F7,#0a5fc0);box-shadow:0 0 0 2px #0b1220,0 0 0 3.5px rgba(8,131,247,.55);cursor:pointer;position:relative;flex:none;-webkit-tap-highlight-color:transparent}
.dw-ava:after{content:'';position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid #0b1220}
}
@media(max-width:760px){
.dw-clock{gap:8px!important;margin:2px 0 10px!important}
.dw-clock{gap:6px!important;overflow-x:auto!important;scrollbar-width:none;letter-spacing:0!important}
.dw-clock::-webkit-scrollbar{display:none}
.dw-clock>span{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:99px;background:var(--lbc-x-panel,rgba(255,255,255,.05));border:1px solid var(--lbc-x-line,rgba(255,255,255,.08));font-size:.64rem;flex:none}
.dw-clock>span.et{background:rgba(8,131,247,.12);border-color:rgba(8,131,247,.3)}
}
.dw-dr-scrim{position:fixed;inset:0;z-index:9100;background:rgba(2,6,23,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .22s}
.dw-dr-scrim.show{opacity:1}
.dw-dr{position:fixed;top:0;bottom:0;left:0;z-index:9101;width:min(86vw,340px);display:flex;flex-direction:column;background:var(--lbc-x-hero,linear-gradient(180deg,#10223B 0%,#0b1220 38%,#080e1a 100%));border-right:1px solid var(--lbc-x-line,rgba(255,255,255,.09));box-shadow:30px 0 80px -20px rgba(0,0,0,.8);transform:translateX(-102%);transition:transform .26s cubic-bezier(.2,.8,.2,1);color:var(--lbc-x-ink,#eaf1fb);font-family:Manrope,system-ui,sans-serif;padding-top:env(safe-area-inset-top)}
.dw-dr.show{transform:none}
.dw-dr-head{position:relative;overflow:hidden;padding:20px 18px 16px;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.08))}
.dw-dr-head:before{content:'';position:absolute;right:-60px;top:-70px;width:220px;height:200px;background:radial-gradient(closest-side,rgba(8,131,247,.32),transparent);pointer-events:none}
.dw-dr-head:after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:1.5px;background:linear-gradient(90deg,#0883F7,rgba(252,83,5,.6))}
.dw-dr-who{display:flex;align-items:center;gap:13px;position:relative}
.dw-dr-who .a{width:54px;height:54px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:1.15rem;color:#fff;background:linear-gradient(135deg,#0883F7,#0a5fc0);box-shadow:0 0 0 2px #10223B,0 0 0 4px rgba(8,131,247,.5)}
.dw-dr-who .nm{font-weight:900;font-size:1.04rem;color:var(--lbc-x-ink,#fff);line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dw-dr-who .rl{display:inline-flex;align-items:center;gap:6px;margin-top:5px;font-size:.62rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--lbc-x-ok,#86efac);background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.35);border-radius:99px;padding:3px 9px}
.dw-dr-who .rl i{width:6px;height:6px;border-radius:50%;background:#22c55e}
.dw-dr-x{position:absolute;right:12px;top:calc(12px + env(safe-area-inset-top));width:38px;height:38px;border-radius:12px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));background:var(--lbc-x-panel,rgba(255,255,255,.06));color:var(--lbc-x-ink,#fff);display:flex;align-items:center;justify-content:center;cursor:pointer;z-index:2}
.dw-dr-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:14px;position:relative}
.dw-dr-stats div{background:var(--lbc-x-panel,rgba(255,255,255,.055));border:1px solid var(--lbc-x-line,rgba(255,255,255,.08));border-radius:13px;padding:9px 8px;text-align:center}
.dw-dr-stats b{display:block;font-size:1rem;font-weight:900;color:var(--lbc-x-ink,#fff)}
.dw-dr-stats span{display:block;font-size:.54rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--lbc-x-ink3,#7f92b3);margin-top:2px;line-height:1.3}
.dw-dr-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:6px 10px 10px}
.dw-dr-h{font-size:.6rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--lbc-x-ink3,#64789a);margin:14px 10px 6px}
.dw-dr-it{position:relative;display:flex;align-items:center;gap:13px;width:100%;min-height:50px;padding:7px 10px;border:0;border-radius:14px;background:none;color:var(--lbc-x-ink,#dbe6f5);font:inherit;font-weight:800;font-size:.93rem;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.dw-dr-it .i{width:36px;height:36px;border-radius:11px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:var(--lbc-x-panel,rgba(255,255,255,.055));color:var(--lbc-x-ink2,#9fb3d1)}
.dw-dr-it .t{flex:1;min-width:0}
.dw-dr-it .n{background:#FC5305;color:#fff;border-radius:99px;font-size:.68rem;padding:1px 8px}
.dw-dr-it:active{background:var(--lbc-x-panel,rgba(255,255,255,.06))}
.dw-dr-it.on{background:linear-gradient(90deg,rgba(8,131,247,.2),rgba(8,131,247,.04));color:#fff}
.dw-dr-it.on:before{content:'';position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;background:#0883F7}
.dw-dr-it.on .i{background:linear-gradient(135deg,#0883F7,#0a6fd6);color:#fff;box-shadow:0 8px 18px -8px rgba(8,131,247,.7)}
.dw-dr-foot{padding:10px 12px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--lbc-x-line,rgba(255,255,255,.08))}
.dw-dr-out{width:100%;min-height:46px;border-radius:13px;border:1px solid rgba(248,113,113,.35);background:rgba(248,113,113,.08);color:var(--lbc-x-danger,#fca5a5);font:inherit;font-weight:800;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
.dw-dr-site{text-align:center;font-size:.6rem;color:var(--lbc-x-ink3,#4b5d7c);font-weight:700;letter-spacing:.04em;margin-top:9px}
@media(prefers-reduced-motion:reduce){.dw-dr,.dw-dr-scrim{transition:none}}
.dw-fold{display:none}
@media(max-width:760px){
.dw-grid:not(.show-empty)>.dw-f.empty{display:none}
.dw-fold{display:block;grid-column:1/-1;min-height:40px;margin-top:4px;padding:8px 12px;border-radius:11px;border:1px dashed var(--lbc-x-line,rgba(255,255,255,.16));background:transparent;color:var(--lbc-x-ink2,#9fb3d1);font:inherit;font-size:.78rem;font-weight:800;text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.dw-statuscard{padding:0!important;margin-bottom:10px!important;border-radius:14px!important;overflow:hidden}
.dw-statuscard .cp-cardhead{margin:0!important;padding:11px 14px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.dw-statuscard .cp-cardhead h3{font-size:.86rem!important}
.dw-statuscard .cp-cardhead:after{content:'';width:8px;height:8px;border-right:2px solid var(--lbc-x-line,#7f92b3);border-bottom:2px solid var(--lbc-x-line,#7f92b3);transform:rotate(45deg);transition:transform .2s;flex:none;margin:-3px 4px 0 10px}
.dw-statuscard.open .cp-cardhead:after{transform:rotate(-135deg);margin-top:4px}
.dw-statuscard:not(.open)>*:not(.cp-cardhead){display:none!important}
.dw-statuscard.open>*:not(.cp-cardhead){margin-left:14px;margin-right:14px}
.dw-statuscard.open>*:last-child{margin-bottom:14px}
}
.dw-acc{display:none}
@media(max-width:760px){
.dw-clock>span.dw-clock-note{display:none}
.dw-acc{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:44px;margin-top:10px;padding:8px 12px;border-radius:12px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));background:var(--lbc-x-panel,rgba(255,255,255,.045));color:var(--lbc-x-ink,#dbe6f5);font:inherit;font-size:.86rem;font-weight:800;cursor:pointer;-webkit-tap-highlight-color:transparent}
.dw-acc .dw-ic{color:var(--lbc-x-link,#4EA6F9);margin-right:4px}
.dw-acc i{width:8px;height:8px;border-right:2px solid var(--lbc-x-line,#7f92b3);border-bottom:2px solid var(--lbc-x-line,#7f92b3);transform:rotate(45deg);transition:transform .2s;margin:-3px 4px 0 0}
.dw-acc.open i{transform:rotate(-135deg);margin-top:4px}
.dw-acc:not(.open)+.dw-grid,.dw-acc:not(.open)~.dw-chips{display:none}
}
@keyframes dwSheet{from{transform:translateY(24px);opacity:.6}to{transform:none;opacity:1}}
@media(prefers-reduced-motion:reduce){.dw-modal .box{animation:none}.dw-btn:active,.dw-tab:active,.dw-more-row:active{transform:none}}
`;

export async function mountDispatcherWorkspace(host, opts = {}) {
  const root = h('div', { class: 'dw' });
  if (!document.getElementById('dw-css')) { const s = document.createElement('style'); s.id = 'dw-css'; s.textContent = CSS; document.head.appendChild(s); }
  mount(host, root);
  try { mountDialer(); } catch (_) {}   // idempotent singleton; shows nothing unless the dialer is on and a line is assigned
  let feed = null; let tab = (opts.tab) || (sessionStorage.getItem('dw_tab') || 'today');
  const clockEl = h('div', { class: 'dw-clock' });
  const body = h('div');
  const tabsEl = h('div', { class: 'dw-tabs', role: 'tablist', 'data-tour': 'dw-tabs' });
  root.append(clockEl, tabsEl, body);
  // phones: every data table becomes a stack of labelled cards (CSS reads td[data-l]); re-labelled on every repaint
  const labelTables = () => { try { body.querySelectorAll('.dw-table').forEach((tb) => { const hs = Array.from(tb.querySelectorAll('th')).map((x) => (x.textContent || '').trim()); tb.querySelectorAll('tr').forEach((tr) => Array.from(tr.children).forEach((td, i) => { if (td.tagName === 'TD' && hs[i] != null && !td.hasAttribute('data-l')) td.setAttribute('data-l', hs[i]); })); }); } catch (_) {} };
  const foldGrids = () => { try { body.querySelectorAll('.dw-grid:not([data-fold])').forEach((g) => {
    g.setAttribute('data-fold', '1'); const n = g.querySelectorAll(':scope > .dw-f.empty').length; if (!n) return;
    const b = h('button', { class: 'dw-fold', type: 'button', 'aria-expanded': 'false' }, '');
    const paint = () => { const open = g.classList.contains('show-empty'); b.textContent = open ? 'Hide empty fields' : '+ ' + n + ' field' + (n === 1 ? '' : 's') + ' not on file'; b.setAttribute('aria-expanded', open ? 'true' : 'false'); };
    b.addEventListener('click', (e) => { e.stopPropagation(); g.classList.toggle('show-empty'); paint(); }); paint(); g.appendChild(b);
  }); } catch (_) {} };
  // phones: a truck card leads with status + availability + actions; the spec sheet is one tap away
  const foldSpecs = () => { try { body.querySelectorAll('.dw-card[data-truck]:not([data-acc])').forEach((cd) => {
    const g = cd.querySelector(':scope > .dw-grid'); if (!g) return; cd.setAttribute('data-acc', '1');
    const b = h('button', { class: 'dw-acc', type: 'button', 'aria-expanded': 'false' }, [h('span', null, [ic('truck', 16), ' Truck specs & equipment']), h('i', null, '')]);
    b.addEventListener('click', (e) => { e.stopPropagation(); const o = b.classList.toggle('open'); b.setAttribute('aria-expanded', o ? 'true' : 'false'); });
    cd.insertBefore(b, g);
  }); } catch (_) {} };
  try { new MutationObserver(foldSpecs).observe(body, { childList: true, subtree: true }); } catch (_) {}
  try { new MutationObserver(foldGrids).observe(body, { childList: true, subtree: true }); } catch (_) {}
  // the shell's "Your dispatcher status" card sits above the workspace: on phones it folds to one line
  try { const sc = host.previousElementSibling; if (sc && sc.classList && sc.classList.contains('cp-card') && !sc.classList.contains('dw-statuscard')) { sc.classList.add('dw-statuscard'); const hd = sc.querySelector('.cp-cardhead'); if (hd) { hd.setAttribute('role', 'button'); hd.setAttribute('tabindex', '0'); const tg = () => { if (isPhone()) sc.classList.toggle('open'); }; hd.addEventListener('click', tg); hd.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } }); } } } catch (_) {}
  try { new MutationObserver(labelTables).observe(body, { childList: true, subtree: true }); } catch (_) {}
  const paintClock = () => mount(clockEl, [h('span', { class: 'et' }, [ic('globe', 13), ' US Eastern ', h('b', null, clock(ET))]), h('span', null, ['Pakistan ', h('b', null, clock(PKT))]), h('span', { class: 'dw-clock-note', style: 'opacity:.75' }, 'All times in this workspace are ET — brokers, RCs and appointments use it.')]);
  paintClock(); const clockTimer = setInterval(paintClock, 30000);
  // stop timers when the host is unmounted (tab switch in the shell)
  const mo = new MutationObserver(() => { if (!document.body.contains(root)) { try { setTrainingBanner(false); } catch (_) {} restoreChrome(); clearInterval(clockTimer); stopThreadPoll(); try { dwLive.leave(); } catch (_) {} try { window.removeEventListener('hashchange', dwHash); } catch (_) {} mo.disconnect(); } });
  mo.observe(document.body, { childList: true, subtree: true });
  // ---- realtime wire to the Command Center (shared/dispatch-live.js).
  // Fire-and-forget: every send is a "refetch now" HINT, never data, and every method no-ops
  // when the websocket is down. The polling and reload paths below stay the source of truth.
  const dwLiveOpts = { role: 'dispatcher', name: '', tab: tab,
    onEvent: (e) => { if (['approved', 'rejected', 'message', 'status_change'].includes(e.type)) load(); } };
  const dwLive = dispatchLiveJoin(dwLiveOpts);
  // ---- DEEP TARGETS: every button and every external link lands on the exact card, not the tab.
  // Vocabulary (agent portal): #dashboard/<tab>[/<target>] — the bare #<tab>[/<target>] also works,
  // because the agent shell falls back to the dashboard for any hash it does not know, and it has no
  // hashchange listener of its own, so this module owns its sub-route without touching app.js.
  //   #bookings/<id> · #bookings/new · #trucks/<id> · #trucks/<id>/availability (or #availability/<id>)
  //   #messages/<assignmentId> · #board/<assignmentId> · #brokers/new · #today · #money · #packet · #kpis
  // An unknown tab, or an id that is not in the feed, is IGNORED: the tab still opens and nothing
  // breaks — old links keep working forever.
  const DW_TABS = ['today', 'board', 'trucks', 'bookings', 'brokers', 'money', 'messages', 'email', 'packet', 'kpis'];
  const DW_ALIAS = { queue: 'today', home: 'today', loads: 'board', search: 'board', post: 'board', postload: 'board',
    fleet: 'trucks', truck: 'trucks', availability: 'trucks', booking: 'bookings', rc: 'bookings',
    thread: 'messages', chat: 'messages', message: 'messages', commission: 'money', pay: 'money',
    docs: 'packet', documents: 'packet', packet: 'packet', broker: 'brokers', kpi: 'kpis' };
  let openThreadId = null, openTruckId = null, openBoardId = null, openAction = null;
  let logPrefill = null;   // bl_disp_0549: "Log booking" from a posted load pre-fills the booking form once
  function dwGo(tabId, target) {
    const key = String(tabId == null ? '' : tabId).toLowerCase();
    const t9 = DW_ALIAS[key] || key;
    if (DW_TABS.indexOf(t9) < 0) return false;
    const id = String(target == null ? '' : target).trim();
    openId = null; openThreadId = null; openTruckId = null; openBoardId = null; openAction = null;
    if (t9 === 'bookings') { if (/^(new|log|add)$/i.test(id)) openAction = 'new-booking'; else if (id) openBooking(id); }
    else if (t9 === 'messages') { if (id) openThreadId = id; }
    else if (t9 === 'board') { if (/^(post|new|postload)$/i.test(id)) openAction = 'post-load'; else if (id) openBoardId = id; }   // #board/post → "Post a load" (bl_disp_0549)
    else if (t9 === 'brokers') { if (/^(new|add)$/i.test(id)) openAction = 'new-broker'; }
    else if (t9 === 'trucks') {
      const p9 = id.split('/');
      if (p9[0] && !/^availability$/i.test(p9[0])) openTruckId = p9[0];
      else if (p9[1]) openTruckId = p9[1];
      if (key === 'availability' || /(^|\/)availability$/i.test(id)) openAction = 'availability';
    }
    tab = t9;
    try { sessionStorage.setItem('dw_tab', tab); } catch (_) {}
    try { dwLive.setTab(tab); } catch (_) {}
    render();
    return true;
  }
  // the card a deep link asked for gets the same 3.5 s LoadBoot-blue outline the carrier portal uses
  function dwFlash(node) {
    if (!node) return;
    try {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      node.style.outline = '2px solid #0883F7'; node.style.outlineOffset = '3px';
      setTimeout(() => { node.style.outline = ''; node.style.outlineOffset = ''; }, 3500);
    } catch (_) {}
  }
  function dwReadHash() {
    let raw; try { raw = String(location.hash || '').replace(/^#/, '').split('?')[0]; } catch (_) { return; }
    if (!raw) return;
    let parts; try { parts = raw.split('/').filter(Boolean).map(decodeURIComponent); } catch (_) { parts = raw.split('/').filter(Boolean); }
    const ti = parts.findIndex((x) => String(x).toLowerCase() === 'trial');
    if (ti >= 0) {
      try { history.replaceState(null, '', location.pathname + location.search + '#dashboard'); } catch (_) {}
      trialAsk(String(parts[ti + 1] || '').toLowerCase(), String(parts[ti + 2] || '').toLowerCase());
      return;
    }
    for (let i = 0; i < parts.length; i++) {
      const key = parts[i].toLowerCase();
      if (DW_TABS.indexOf(DW_ALIAS[key] || key) < 0) continue;          // agent-shell tabs pass through untouched
      if (dwGo(key, parts.slice(i + 1).join('/'))) {
        // leave the shell on its own hash so Back still works and targets never re-fire on re-render
        try { history.replaceState(null, '', location.pathname + location.search + '#dashboard'); } catch (_) {}
      }
      return;
    }
  }
  // bl_disp_0484 — the daily trial report's buttons land here: #trial/help · #trial/feedback · #trial/mood/<smooth|mixed|stuck>.
  // Help and feedback need a few words; a mood tap is saved at once ("Stuck" also alerts LoadBoot). Staff read it in CC.
  async function trialAsk(kind, mood) {
    const send = async (k, m, note) => {
      try {
        const r = await dispatcherTrialFeedback(k, m, note);
        if (!r || r.ok === false) { toast((r && r.error) || 'Could not send. Try again, or use Messages.', true); return false; }
        toast(k === 'help' ? 'Sent. A LoadBoot coordinator will get back to you today.' : k === 'feedback' ? 'Thanks. Your feedback reached LoadBoot.' : m === 'stuck' ? 'Got it. LoadBoot will call you today.' : 'Thanks. Noted for today.');
        return true;
      } catch (e) { toast((e && e.message) || 'Could not send. Try again, or use Messages.', true); return false; }
    };
    if (kind === 'mood' && ['smooth', 'mixed', 'stuck'].includes(mood)) {
      if (!(await send('mood', mood, null))) return;
      if (mood === 'stuck') {
        const v = await ask({ title: 'What is blocking you?', text: 'Optional. A line or two helps the coordinator call you with the answer ready.', fields: [{ key: 'note', label: 'What happened', type: 'textarea', rows: 4, placeholder: 'e.g. The carrier has not answered about the truck length since Tuesday.' }], ok: 'Send', cancel: 'Skip' });
        if (v && String(v.note || '').trim()) await send('help', null, v.note);
      }
      return;
    }
    if (kind === 'help' || kind === 'feedback') {
      const help = kind === 'help';
      const v = await ask({
        title: help ? 'I need help' : 'Send feedback',
        text: help ? 'Tell us what is in the way. A LoadBoot coordinator reads this the same day, usually within the hour during US business hours.' : 'What is working, what is not, what would make your day easier. It goes straight to LoadBoot.',
        fields: [{ key: 'note', label: help ? 'What do you need help with?' : 'Your feedback', type: 'textarea', rows: 5, required: true, placeholder: help ? 'e.g. I cannot reach the carrier, the dialer drops calls, I am not sure about a rate…' : '' }],
        ok: 'Send',
      });
      if (v) await send(kind, null, v.note);
    }
  }
  const dwHash = () => dwReadHash();
  window.addEventListener('hashchange', dwHash);

  async function load() {
    try { feed = await dispatcherWorkspaceFeed(); } catch (e) { feed = { error: e.message || 'Could not load your workspace.' }; }
    try { const p0 = (feed && feed.profile) || {}; dwLiveOpts.name = p0.name || p0.full_name || ''; } catch (_) {}
    render();
  }
  function err(msg) { return h('div', { class: 'dw-err' }, msg); }
  const A = () => (feed && feed.assignments) || [];
  // bl_train_0548 — the TRAINING strip shows while the carrier being worked is a demo / training carrier
  let demoOrgs = new Set(); let focusOrg = null;
  const isDemoOrg = (org) => !!org && demoOrgs.has(org);
  const syncTrain = () => {
    try {
      const as = A(); const org = focusOrg || (as.length === 1 ? as[0].carrier_org_id : null);
      const a = isDemoOrg(org) ? as.find((x) => x.carrier_org_id === org) : null;
      setTrainingBanner(!!a, a ? { title: 'TRAINING ACCOUNT — nothing here is real', sub: ((a.carrier && a.carrier.name) || 'This carrier') + ' is a practice carrier — calls, SMS, WhatsApp and emails to it are switched off' } : {});
      root.style.setProperty('--dw-top', (((document.querySelector('.cp-top') || {}).offsetHeight || 0) + trainingBannerHeight()) + 'px');
    } catch (_) {}
  };
  sessionDemoState().then((st) => { demoOrgs = new Set((st && st.demo_orgs) || []); syncTrain(); if (demoOrgs.size && feed) render(); }).catch(() => {});
  const B = () => (feed && feed.bookings) || [];
  const trucksAll = () => A().flatMap((a) => (a.trucks || []).map((t) => ({ ...t, _a: a })));
  const activeFor = (truckId) => B().filter((b) => b.truck_id === truckId && OPEN.includes(b.status));
  const minFor = (t) => (t && t.effective_min_rpm != null ? Number(t.effective_min_rpm) : t && t.min_rpm != null ? Number(t.min_rpm) : t && t._a && t._a.carrier && t._a.carrier.min_rpm != null ? Number(t._a.carrier.min_rpm) : null);

  // ---------------------------------------------------------------- modals (no native dialogs — mobile Safari eats them)
  function modal(title, content, o = {}) {
    const box = h('div', { class: 'box' + (o.narrow ? ' narrow' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': typeof title === 'string' ? title : 'Dialog', tabindex: '-1' });
    const m = h('div', { class: 'dw-modal', onClick: (e) => { if (e.target === m && !o.sticky) close(); } }, box);
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    function close() { m.remove(); unlockPage(m); document.removeEventListener('keydown', onKey); if (prev && prev.focus) try { prev.focus(); } catch (_) {} if (o.onClose) o.onClose(); }
    mount(box, [h('h3', null, [typeof title === 'string' ? h('span', null, title) : title, h('button', { class: 'dw-x', 'aria-label': 'Close', onClick: close }, ic('x', 16))]), content]);
    document.addEventListener('keydown', onKey);
    root.appendChild(m); lockPage(m); setTimeout(() => { const f0 = box.querySelector('input,textarea,select,button.dw-btn'); (f0 || box).focus(); }, 0);
    m.close = close; return m;
  }
  function toast(msg, bad) { const t = h('div', { class: 'dw-toast' + (bad ? ' bad' : ''), role: 'status' }, msg); document.body.appendChild(t); setTimeout(() => t.remove(), bad ? 6000 : 3500); }
  // bl_disp_0555 — availability-first: the carrier posts availability; the chip says where that stands and the one intro call.
  const rulesMode = () => (feed && feed.rules && feed.rules.availability_gate_mode) || 'warn';
  const gated = (a) => !!(a && a.availability && a.availability.blocked);
  const GATE_MSG = 'Carrier has not posted availability — nothing to work until they do.';
  function availabilityChip(a) {
    const g = a && a.availability; if (!g || !g.assigned) return null;
    const intro = a.intro_call_at ? 'Intro call done ' + dwDay(a.intro_call_at) + ' · from here the portal, call only if urgent' : 'Intro call pending' + (a.intro_last ? ' (' + introLastText(a.intro_last) + ') — call again' : ' — the one call you make') + ': show them where to post availability and why';
    if (g.fresh) return h('div', { class: 'dw-ok', style: 'margin-bottom:8px' }, ['✓ Availability posted by the carrier ' + (g.last_label || '') + ' · ' + (g.trucks || 0) + ' truck' + (g.trucks === 1 ? '' : 's') + ' · ', h('span', { class: 'dw-muted' }, intro)]);
    return h('div', { class: g.blocked ? 'dw-warn' : 'dw-info', style: 'margin-bottom:8px' }, [
      h('b', null, '⏳ ' + (g.chip || 'Waiting for availability')),
      ' — ' + (g.blocked ? 'nothing to post or book until the carrier posts it (the board is hidden on their side too).' : 'post only what fits a posted truck.') + ' Do not call about it — the portal reminds them. ',
      h('span', { class: 'dw-muted' }, intro)]);
  }
  // ask({title, text, fields:[{key,label,type,placeholder,required,value,options}], ok, danger}) → values | null
  function ask(o) {
    return new Promise((resolve) => {
      const inputs = {}; const e = h('div', { class: 'dw-err' });
      const fields = (o.fields || []).map((f0) => {
        let inp;
        if (f0.type === 'select') inp = h('select', { class: 'dw-in' }, f0.options.map(([v, l]) => h('option', { value: v, selected: v === f0.value }, l)));
        else if (f0.type === 'textarea') inp = h('textarea', { class: 'dw-in', rows: f0.rows || 3, placeholder: f0.placeholder || '' }, f0.value || '');
        else inp = h('input', { class: 'dw-in', type: f0.type || 'text', placeholder: f0.placeholder || '', value: f0.value == null ? '' : String(f0.value) });
        inputs[f0.key] = inp; return h('label', { class: 'wide' }, [f0.label + (f0.required ? ' *' : ''), inp]);
      });
      let settled = false;
      const done = (v) => { if (settled) return; settled = true; resolve(v); m.close(); };
      const m = modal(o.title, h('div', null, [o.text ? h('div', { class: 'dw-muted', style: 'margin-bottom:10px;line-height:1.6' }, o.text) : null, fields.length ? h('div', { class: 'dw-form' }, fields) : null, e,
        h('div', { class: 'dw-row', style: 'margin-top:14px;justify-content:flex-end' }, [h('button', { class: 'dw-btn ghost', onClick: () => done(null) }, o.cancel || 'Cancel'), h('button', { class: 'dw-btn' + (o.danger ? ' warn' : ''), onClick: () => {
          const v = {}; for (const f0 of (o.fields || [])) { v[f0.key] = inputs[f0.key].value; if (f0.required && !String(v[f0.key] || '').trim()) { e.textContent = f0.label + ' is required.'; inputs[f0.key].focus(); return; } }
          done(v);
        } }, o.ok || 'OK')])]), { narrow: true, onClose: () => { if (!settled) { settled = true; resolve(null); } } });
    });
  }
  const confirmBox = (title, text, ok, danger) => ask({ title, text, ok, danger }).then((v) => v !== null);

  // ---------------------------------------------------------------- queue (client-side rules, all from feed + server timestamps)
  function queue() {
    const q = []; const now = feed.now ? new Date(feed.now).getTime() : Date.now(); const six = sixAmET();
    const p = feed.profile || {};
    if (p.trial_end) { const days = Math.ceil((new Date(p.trial_end + 'T23:59:59') - now) / 86400000); if (days >= 0) q.push({ ic: 'rocket', hot: days <= 2, t: 'Trial: ' + days + ' day' + (days === 1 ? '' : 's') + ' left (ends ' + p.trial_end + ')', s: 'Commission ' + (p.commission_pct || 0) + '% of gross on every load delivered during the trial. My KPIs shows what LoadBoot reviews.', go: 'kpis' }); }
    for (const a of A()) {
      // bl_disp_0534 — the carrier is not answering: LoadBoot has e-mailed them; one logged attempt a day, outcome not graded
      if (a.flagged_at) q.push({ ic: 'alert', t: (a.carrier && a.carrier.name) + ' is unreachable — we e-mailed them', s: 'They did not answer ' + ((a.flag_stats && a.flag_stats.attempts) || 'your') + ' calls' + (a.flag_stats && a.flag_stats.days ? ' over ' + a.flag_stats.days + ' days' : '') + '. Keep one attempt a day from your LoadBoot line and log it. Loads and RCs are not held against you while they are unreachable, and these days are paused in your trial.', go: 'messages', id: a.id });
      if ((a.ack_state || (a.carrier_ack_at ? 'confirmed' : 'pending')) === 'pending') q.push({ ic: 'building', t: (a.carrier && a.carrier.name) + ' has not confirmed you yet', s: 'The owner got the intro e-mail and sees a card in their portal. Introduce yourself in Messages and in the WhatsApp group so they tap it today.', go: 'messages', id: a.id });
      if (a.last_message && a.last_message.role !== 'dispatcher' && Number(a.unread || 0) > 0) q.push({ ic: 'chat', hot: true, t: a.unread + ' unread from ' + (a.last_message.role === 'carrier' ? (a.carrier && a.carrier.name) : 'LoadBoot'), s: a.last_message.body || '', go: 'messages', id: a.id });
    }
    for (const t of trucksAll()) {
      const av = t.availability || {}; const act = activeFor(t.id).filter((b) => MOVING.includes(b.status));
      const label = (t._a.carrier && t._a.carrier.name) + ' · Unit ' + (t.unit_no || '?') + ' (' + (t.equipment || 'truck') + ')';
      if (!act.length && (av.status || 'empty') === 'empty') {
        q.push({ ic: 'search', hot: true, t: 'Find a load — ' + label, s: (av.empty_location ? 'Empty at ' + av.empty_location + (av.empty_at ? ' from ' + when(av.empty_at) : '') : 'Location not set — update availability') + (av.must_be_home_by ? ' · home by ' + whenDay(av.must_be_home_by) : ''), go: 'board', id: t._a.id });
      }
      const upd = av.updated_at ? new Date(av.updated_at).getTime() : 0;
      if (!upd) q.push({ ic: 'pin', hot: true, t: 'Availability not set — ' + label, s: 'Brokers ask "where is the truck and when is it empty?" — set it before you call anyone.', go: 'trucks', id: t.id + '/availability' });
      else if (upd < six && now > six + 2 * 3600000 && av.updated_by_role !== 'eld') q.push({ ic: 'pin', t: 'Daily availability line is due — ' + label, s: 'Last update ' + ago(av.updated_at) + ' by ' + (av.updated_by_role || '?') + '. Ask in the group ("Truck where? Empty since? Home by? Hours OK?") and put the answer in Trucks.', go: 'trucks', id: t.id + '/availability' });
      if (av.must_be_home_by) { const hrs = (new Date(av.must_be_home_by) - now) / 3600000; if (hrs > 0 && hrs < 48) q.push({ ic: 'home', hot: hrs < 24, t: 'Home-time deadline in ' + Math.round(hrs) + ' h — ' + label, s: 'Every load from here must land the truck at ' + (av.home_location || 'home') + ' by ' + whenDay(av.must_be_home_by) + '.', go: 'trucks', id: t.id }); }
      if (av.hos_drive_left_h != null && av.hos_drive_left_h < 3 && act.length) q.push({ ic: 'clock', hot: true, t: 'HOS: only ' + av.hos_drive_left_h + ' h drive left — ' + label, s: 'Plan the next stop around a reset.' + (av.hos_note ? ' (' + av.hos_note + ')' : ''), go: 'trucks', id: t.id });
      if (av.status === 'maintenance' || av.status === 'off') q.push({ ic: 'alert', t: 'Truck is ' + av.status.toUpperCase() + ' — ' + label, s: 'Do not book it. Check with the owner when it is back.', go: 'trucks', id: t.id });
    }
    for (const b of B()) {
      const lane = b.origin + ' → ' + b.destination;
      if (b.status === 'pending_rc') q.push({ ic: 'doc', hot: true, t: 'Attach the rate confirmation — ' + lane, s: 'LoadBoot cannot approve, and the driver cannot move, until the RC is on file.', go: 'bookings', id: b.id });
      if (b.status === 'rc_received') q.push({ ic: 'clock', t: 'Waiting for LoadBoot approval — ' + lane + (b.rc_received_at ? ' (' + ago(b.rc_received_at) + ')' : ''), s: b.below_min ? 'Below the carrier’s minimum rate — LoadBoot needs a reason to approve. Expect a question.' : 'Usually minutes. Message LoadBoot if pickup is close.', go: 'bookings', id: b.id });
      if (b.status === 'approved') q.push({ ic: 'truck', hot: true, t: 'Approved — dispatch the driver — ' + lane, s: (b.carrier_ack ? b.carrier_ack + '. ' : '') + 'Post pickup details in the group, then mark Dispatched.', go: 'bookings', id: b.id });
      if (MOVING.includes(b.status) && b.pickup_at && new Date(b.pickup_at) < now && b.status !== 'picked_up') q.push({ ic: 'alert', hot: true, t: 'Pickup time passed — ' + lane, s: 'Pickup was ' + when(b.pickup_at) + '. Mark Picked up, or log an exception and tell the broker.', go: 'bookings', id: b.id });
      if (['dispatched', 'picked_up'].includes(b.status)) {
        const last = b.last_event_at || b.updated_at; const hrs = (now - new Date(last).getTime()) / 3600000;
        if (hrs >= 4) q.push({ ic: 'phone', hot: hrs >= 8, t: 'Check call due (' + Math.round(hrs) + ' h since last update) — ' + lane, s: 'Log location + ETA. Brokers expect an update every 4 hours.', go: 'bookings', id: b.id });
        if (b.delivery_at && new Date(b.delivery_at) < now) q.push({ ic: 'alert', hot: true, t: 'Delivery time passed — ' + lane, s: 'Mark delivered with the POD, or log an exception.', go: 'bookings', id: b.id });
      }
      if (b.status === 'delivered' && b.trip_id && !Number(b.pod_count || 0)) q.push({ ic: 'doc', t: 'POD missing — ' + lane, s: 'Delivered but no POD photo on the trip. The carrier cannot invoice without it — ask the driver in the group.', go: 'bookings', id: b.id });
      if (b.carrier_ack && /PROBLEM/.test(b.carrier_ack) && MOVING.includes(b.status)) q.push({ ic: 'alert', hot: true, t: 'Carrier flagged a problem — ' + lane, s: b.carrier_ack, go: 'bookings', id: b.id });
    }
    return q.sort((a, b) => (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
  }

  // ---------------------------------------------------------------- email (bl_dmail_0356)
  // ONE persistent inbox instance: the tab can be left and re-entered without losing the open thread or a half-written
  // draft, and the unread badge stays live while the dispatcher works elsewhere. The tab only exists once LoadBoot has
  // assigned a mailbox (dmail_bootstrap decides, server-side).
  let mailOn = false, mailUnread = 0, mailHost = null, mailInst = null;
  function vEmail() {
    if (!mailHost) {
      mailHost = h('div', { class: 'dw-mailhost' });
      mailInst = mountDispatcherMail(mailHost, { onUnread: (n) => { if (n !== mailUnread) { mailUnread = n; if (tab !== 'email') render(); } } });
      const mo2 = new MutationObserver(() => { if (!document.body.contains(root)) { try { mailInst && mailInst.destroy(); } catch (_) {} mo2.disconnect(); } });
      mo2.observe(document.body, { childList: true, subtree: true });
    }
    return mailHost;
  }
  import('../shared/api.js').then((m) => m.dmailBootstrap(null)).then((b) => {
    if (b && (b.enabled || b.reason === 'paused')) { mailOn = true; mailUnread = Number((b.counts || {}).inbox || 0); if (feed) render(); }
  }).catch(() => {});

  // ---------------------------------------------------------------- render
  function render() {
    clear(tabsEl);
    if (!feed || feed.error) { mount(body, h('div', { class: 'dw-card' }, [h('h3', null, 'Dispatcher workspace'), h('div', { class: 'dw-muted' }, (feed && feed.error) || 'Loading…')])); return; }
    const k = feed.kpi || {}; const unread = A().reduce((s, a) => s + Number(a.unread || 0), 0);
    const TABS = [['today', 'Today', 'clipboard', queue().filter((x) => x.hot).length], ['board', 'Board', 'search', 0], ['trucks', 'Trucks', 'truck', 0], ['bookings', 'Bookings', 'package', Number(k.awaiting_rc || 0) + Number(k.approved || 0)], ['brokers', 'Brokers', 'phone', 0], ['money', 'Money', 'dollar', 0], ['messages', 'Messages', 'chat', unread], ...(mailOn ? [['email', 'Email', 'mail', mailUnread]] : []), ['packet', 'Packet', 'paperclip', 0], ['kpis', 'My KPIs', 'chart', 0]];
    TABS.forEach(([id, label, icn, n]) => tabsEl.appendChild(h('button', { class: 'dw-tab' + (tab === id ? ' on' : ''), role: 'tab', 'aria-selected': tab === id ? 'true' : 'false', onClick: () => setTab(id) }, [ic(icn, 16), label, n ? h('span', { class: 'n', 'aria-label': n + ' items' }, String(n)) : null])));
    paintChrome(TABS);
    if (tab !== 'messages') stopThreadPoll();
    const view = { today: vToday, board: vBoard, trucks: vTrucks, bookings: vBookings, brokers: vBrokers, money: vMoney, messages: vMessages, email: vEmail, packet: vPacket, kpis: vKpis }[tab] || vToday;
    if (tab === 'email' && mailHost && mailHost.parentNode === body) return;   // the inbox is live — a feed refresh must not re-attach it (that would reload the open email)
    if (tab !== 'board' && tab !== 'messages') focusOrg = null;
    mount(body, view());
    syncTrain();
  }

  // ---- MOBILE CHROME (20 Sep 2026): on phones the shell's bottom bar becomes the dispatcher's work nav
  // (Today · Board · Bookings · Messages · More), the tab strip is one swipeable sticky row and the
  // header names the open tab. The shell's own links are kept and restored on unmount, and stay
  // reachable under More — nothing in carrier/app.js changes.
  const isPhone = () => { try { return window.matchMedia('(max-width: 900px)').matches; } catch (_) { return false; } };
  function setTab(id) {
    tab = id; try { sessionStorage.setItem('dw_tab', id); } catch (_) {} try { dwLive.setTab(id); } catch (_) {}
    render(); if (isPhone()) { try { window.scrollTo(0, 0); } catch (_) {} }
  }
  let shellBar = null, shellBarKids = null, shellTitle = null, shellTitleText = null;
  let headEl = null, avaEl = null, lastTabs = [];
  // Premium phone header + drawer: the burger opens the DISPATCHER's menu (workspace first, account second).
  const onBurger = (e) => { try { if (!isPhone() || !e.target.closest || !e.target.closest('.cpx-burger')) return; e.preventDefault(); e.stopImmediatePropagation(); openDrawer(); } catch (_) {} };
  function openDrawer() {
    if (document.querySelector('.dw-dr')) return;
    const p = (feed && feed.profile) || {}; const k = (feed && feed.kpi) || {}; const c = (feed && feed.commission) || {};
    const nm = p.full_name || 'Dispatcher'; const ini = nm.trim().split(/\s+/).slice(0, 2).map((x) => x.charAt(0).toUpperCase()).join('') || 'D';
    const scrim = h('div', { class: 'dw-dr-scrim' }); let dr = null;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    function close(then) { scrim.classList.remove('show'); dr.classList.remove('show'); document.removeEventListener('keydown', onKey); setTimeout(() => { scrim.remove(); dr.remove(); if (then) then(); }, 240); }
    const it = (icn, label, n, on, fn) => h('button', { class: 'dw-dr-it' + (on ? ' on' : ''), onClick: () => close(fn) }, [h('span', { class: 'i' }, ic(icn, 19)), h('span', { class: 't' }, label), n ? h('span', { class: 'n' }, String(n)) : null]);
    const acct = Array.from(document.querySelectorAll('.cp-side .cp-nav .cp-navlink')).slice(1);
    const out = document.querySelector('.cp-side .cp-side-out');
    dr = h('aside', { class: 'dw-dr', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu' }, [
      h('button', { class: 'dw-dr-x', 'aria-label': 'Close menu', onClick: () => close() }, ic('x', 16)),
      h('div', { class: 'dw-dr-head' }, [
        h('div', { class: 'dw-dr-who' }, [h('div', { class: 'a' }, ini), h('div', { style: 'min-width:0;padding-right:40px' }, [h('div', { class: 'nm' }, nm), h('div', { class: 'rl' }, [h('i'), 'Dispatcher' + (p.status ? ' · ' + p.status : '')])])]),
        h('div', { class: 'dw-dr-stats' }, [['Loads moving', k.active == null ? '—' : String(k.active)], ['Awaiting RC', k.awaiting_rc == null ? '—' : String(k.awaiting_rc)], ['Commission pending', money(Number(c.pending || 0) + Number(c.approved || 0))]].map(([l, v]) => h('div', null, [h('b', null, v), h('span', null, l)]))),
      ]),
      h('div', { class: 'dw-dr-body' }, [
        h('div', { class: 'dw-dr-h' }, 'Workspace'),
        ...lastTabs.map(([id, label, icn, n]) => it(icn, label, n, tab === id, () => setTab(id))),
        acct.length ? h('div', { class: 'dw-dr-h' }, 'Your account') : null,
        ...acct.map((a) => it(/setting/i.test(a.textContent) ? 'cog' : /verif/i.test(a.textContent) ? 'shield' : /earn|payout/i.test(a.textContent) ? 'dollar' : 'user', (a.textContent || '').trim(), 0, false, () => { try { a.click(); } catch (_) {} })),
      ]),
      h('div', { class: 'dw-dr-foot' }, [
        out ? h('button', { class: 'dw-dr-out', onClick: () => close(() => { try { out.click(); } catch (_) {} }) }, [ic('logout', 16), 'Sign out']) : null,
        h('div', { class: 'dw-dr-site' }, 'loadboot.com · The Operating System for Trucking'),
      ]),
    ]);
    scrim.onclick = () => close();
    document.body.append(scrim, dr); lockPage(scrim); document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => { scrim.classList.add('show'); dr.classList.add('show'); });
  }
  function restoreChrome() {
    try { if (shellBar && shellBarKids) { shellBar.replaceChildren(...shellBarKids); shellBar.classList.remove('dw-bar'); } root.classList.remove('dw-barred'); } catch (_) {}
    try { if (shellTitle && shellTitleText != null && shellTitle.dataset.dw) { shellTitle.textContent = shellTitleText; delete shellTitle.dataset.dw; } } catch (_) {}
    shellBarKids = null;
    try { if (headEl) { headEl.classList.remove('dw-head'); headEl.removeEventListener('click', onBurger, true); } if (avaEl) avaEl.remove(); document.querySelectorAll('.dw-dr,.dw-dr-scrim').forEach((x) => x.remove()); } catch (_) {}
    headEl = null; avaEl = null;
  }
  // bl_ui_0392 — variant C. One list decides both what the bar carries and what More holds, so
  // a tab can never be in neither. Messages moved behind More when the centre action took a
  // slot: its unread count still shows, because More sums every count it holds.
  const DW_MAIN = ['today', 'board', 'bookings'];
  function openMore(TABS) {
    const rest = TABS.filter(([id]) => !DW_MAIN.includes(id));
    let m = null;
    const row = (icn, label, n, fn) => h('button', { class: 'dw-more-row', onClick: () => { if (m) m.close(); fn(); } }, [h('span', { class: 'i' }, ic(icn, 20)), h('span', { class: 't' }, label), n ? h('span', { class: 'n' }, String(n)) : null, h('span', { class: 'c' }, '›')]);
    const portal = (shellBarKids || []).filter((k) => k && k.nodeType === 1 && !/^(Home|Dashboard)$/i.test((k.textContent || '').trim()));
    m = modal('More', h('div', null, [
      h('div', { class: 'dw-more-h' }, 'Workspace'), ...rest.map(([id, label, icn, n]) => row(icn, label, n, () => setTab(id))),
      portal.length ? h('div', { class: 'dw-more-h' }, 'Your account') : null,
      ...portal.map((k) => row('user', (k.textContent || '').trim(), 0, () => { try { k.click(); } catch (_) {} })),
    ]), { narrow: true });
  }
  function paintChrome(TABS) {
    try {
      root.style.setProperty('--dw-top', (((document.querySelector('.cp-top') || {}).offsetHeight || 0) + trainingBannerHeight()) + 'px');
      requestAnimationFrame(() => { const on = tabsEl.querySelector('.on'); if (on && tabsEl.scrollWidth > tabsEl.clientWidth) tabsEl.scrollLeft = on.offsetLeft - (tabsEl.clientWidth - on.offsetWidth) / 2; });
      if (!shellBar) shellBar = document.querySelector('.cp-tabbar');
      if (shellBar) {
        if (!shellBarKids) shellBarKids = Array.from(shellBar.childNodes);
        const by = {}; TABS.forEach((t) => { by[t[0]] = t; });
        const moreN = TABS.filter(([id]) => !DW_MAIN.includes(id)).reduce((s0, t) => s0 + Number(t[3] || 0), 0);
        const item = (id, label, icn, n, fn, on) => h('a', { class: 'cp-navlink' + (on ? ' active' : ''), href: '#' + id, 'aria-current': on ? 'page' : null, onClick: (e) => { e.preventDefault(); fn(); } }, [ic(icn, 21), h('span', null, label), n ? h('i', { class: 'dw-bn', 'aria-label': n + ' items' }, n > 9 ? '9+' : String(n)) : null]);
        const main = DW_MAIN;
        // The centre action is the one the whole workspace is built around: a booking the
        // dispatcher just closed on the phone. It is the same openLogForm the Bookings tab
        // opens, reached through the deep link that already exists (#bookings/new).
        const fab = h('button', { class: 'cp-fab', type: 'button', 'aria-label': 'Log a booking', onClick: () => { try { if (navigator.vibrate) navigator.vibrate(8); } catch (_) {} dwGo('bookings', 'new'); } }, [
          h('span', { class: 'cp-fab-in' }, ic('plus', 24)), h('span', null, 'Log'),
        ]);
        shellBar.classList.add('dw-bar'); root.classList.add('dw-barred');
        const kids = main.map((id) => item(id, by[id][1], by[id][2], by[id][3], () => setTab(id), tab === id));
        kids.splice(2, 0, fab);
        kids.push(item('more', 'More', 'more', moreN, () => openMore(TABS), !main.includes(tab)));
        shellBar.replaceChildren(...kids);
      }
      lastTabs = TABS;
      if (!headEl) { headEl = document.querySelector('.cp-top'); if (headEl) { headEl.classList.add('dw-head'); headEl.addEventListener('click', onBurger, true); const right = headEl.querySelector('.cp-top-right'); if (right) { const nm0 = ((feed && feed.profile && feed.profile.full_name) || 'D').trim(); avaEl = h('button', { class: 'dw-ava', 'aria-label': 'Open menu', onClick: () => openDrawer() }, nm0.split(/\s+/).slice(0, 2).map((x) => x.charAt(0).toUpperCase()).join('')); right.appendChild(avaEl); } } }
      if (!shellTitle) { shellTitle = document.querySelector('.cp-top-title, .cp-title'); if (shellTitle) shellTitleText = shellTitle.textContent; }
      if (shellTitle) {
        if (isPhone()) { const t = TABS.find((x) => x[0] === tab); shellTitle.textContent = t ? t[1] : 'Today'; shellTitle.dataset.dw = '1'; }
        else if (shellTitle.dataset.dw) { shellTitle.textContent = shellTitleText; delete shellTitle.dataset.dw; }
      }
    } catch (_) {}
  }

  function kpis() {
    const k = feed.kpi || {}; const c = feed.commission || {};
    return h('div', { class: 'dw-kpis', 'data-tour': 'dw-kpis' }, [
      ['Loads moving', k.active], ['Awaiting RC', k.awaiting_rc], ['Awaiting approval', k.awaiting_approval],
      ['Gross · 7 days', money(k.gross_7d)], ['Avg $/mile', k.avg_rpm != null ? '$' + Number(k.avg_rpm).toFixed(2) : '—'], ['Commission pending', money(Number(c.pending || 0) + Number(c.approved || 0))],
    ].map(([l, v]) => h('div', { class: 'dw-kpi' }, [h('b', null, v == null ? '—' : String(v)), h('span', null, l)])));
  }

  // ---- TODAY
  function vToday() {
    const q = queue(); const p = feed.profile || {};
    const hourET = partsIn(new Date(), ET).hour;
    return h('div', null, [
      h('div', { class: 'dw-card', style: 'background:linear-gradient(135deg,rgba(8,131,247,.16),rgba(252,83,5,.08))' }, [
        h('h3', null, ['Good ' + (hourET < 12 ? 'morning' : hourET < 18 ? 'afternoon' : 'evening') + ' (ET), ' + (p.full_name || 'dispatcher').split(' ')[0], h('span', { class: 'dw-pill', style: 'color:var(--lbc-x-ok,#4ade80);border-color:#4ade8055' }, (p.status || '').toUpperCase())]),
        h('div', { class: 'dw-muted' }, A().length + ' carrier' + (A().length === 1 ? '' : 's') + ' · ' + trucksAll().length + ' truck' + (trucksAll().length === 1 ? '' : 's') + ' · ' + B().filter((b) => MOVING.includes(b.status)).length + ' load' + (B().filter((b) => MOVING.includes(b.status)).length === 1 ? '' : 's') + ' moving'),
      ]),
      kpis(),
      h('div', { class: 'dw-card', 'data-tour': 'dw-queue' }, [h('h3', null, ['Work queue', h('button', { class: 'dw-btn sm ghost', onClick: load }, [ic('refresh', 14), 'Refresh'])]),
        q.length ? q.map((x) => h('div', { class: 'dw-q' + (x.hot ? ' hot' : ''), style: x.go ? 'cursor:pointer' : '', tabindex: x.go ? '0' : null, role: x.go ? 'button' : null, onKeydown: (e) => { if (x.go && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(x); } }, onClick: () => go(x) }, [h('div', { class: 'ic' }, ic(x.ic, 20)), h('div', null, [h('b', null, x.t), h('div', { class: 'dw-muted' }, x.s)])]))
          : h('div', { class: 'dw-ok' }, 'Nothing urgent. Trucks are covered, RCs are in, check calls are current.')]),
      h('div', { class: 'dw-card' }, [h('h3', null, 'Rules of the road'), h('div', { class: 'dw-muted', style: 'line-height:1.9' }, [
        // bl_disp_0555 — the standing rules come from the server (same words as the brief e-mail and the thread)
        feed.rules && feed.rules.text ? h('div', { class: 'dw-warn', style: 'margin-bottom:10px;line-height:1.7' }, [h('b', null, 'LoadBoot standing rules — every carrier'),
          ...String(feed.rules.text).split('\n').map((ln) => h('div', null, ln)),
          feed.rules.intro_script ? h('div', { style: 'margin-top:6px' }, [h('b', null, 'Intro call, in one breath: '), h('i', null, '“' + feed.rules.intro_script + '”')]) : null,
          feed.rules.call_rule_mode === 'enforce' ? h('div', { style: 'margin-top:4px' }, 'The phone refuses a non-urgent carrier call after the intro.') : h('div', { style: 'margin-top:4px' }, 'The phone asks why before every carrier call; a non-urgent call after the intro is allowed for now but counted.')]) : null,
        h('div', null, '1. Every rate confirmation goes to LoadBoot first (attach it here). The driver does not move until the booking shows Approved.'),
        h('div', null, '2. Below the carrier’s minimum rate? Log it anyway — it is flagged and LoadBoot decides. Never promise the broker before that.'),
        h('div', null, '3. Check call every 4 hours while loaded: location + ETA. Log it under the booking.'),
        h('div', null, '4. Book under the carrier’s MC only. Never touch freight money. Never re-broker. Never send bank details — the Packet has what brokers need.'),
        h('div', null, '5. All carrier and driver communication stays in the WhatsApp group and the Messages thread. Driver calls are for emergencies only — post a summary in the group after.'),
        h('div', null, '6. Something went wrong (detention, breakdown, refused freight)? Log an Exception — LoadBoot is alerted instantly.'),
      ])]),
    ]);
    function go(x) { if (!x.go) return; dwGo(x.go, x.id || ''); }
  }

  // ---- TRUCKS
  function vTrucks() {
    const ts = trucksAll();
    if (!ts.length) return h('div', { class: 'dw-card' }, [h('h3', null, 'Trucks'), h('div', { class: 'dw-muted' }, A().length ? 'Your carrier has no active truck on file yet — ask LoadBoot to add it.' : 'No carrier assigned yet.')]);
    const root = h('div', null, [
      ...A().map((a) => carrierCard(a)),
      ...ts.map((t) => truckCard(t)),
    ]);
    try { mountCarrierFill(root, A(), { reload: load, toast }); } catch (_) {}   // bl_disp_0459 — guides + in-place fill of every empty field, provenance pills
    return root;
  }
  function carrierCard(a) {
    const c = a.carrier || {}; const s = a.sop || {};
    return h('div', { class: 'dw-card', 'data-carrier': a.carrier_org_id }, [
      h('h3', null, [h('span', null, [ic('building'), ' ' + (c.name || 'Carrier')]), h('div', { class: 'dw-row', style: 'gap:6px' }, [
        h('span', { class: 'dw-pill', style: 'color:var(--lbc-x-ok,#4ade80);border-color:currentColor' }, 'ASSIGNED'),
        isDemoOrg(a.carrier_org_id) ? h('span', { class: 'dw-pill', style: 'color:#FC5305;border-color:currentColor;background:#10223B' }, 'TRAINING — NOT REAL') : null,
        h('span', { class: 'dw-pill', style: 'color:' + (c.broker_visible ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-gold,#fbbf24)') + ';border-color:currentColor' }, c.broker_visible ? 'LIVE TO BROKERS' : 'NOT YET VISIBLE')])]),
      h('div', { class: 'dw-grid', 'data-fill': 'profile' }, [
        f('MC', c.mc), f('USDOT', c.dot), f('Contact', c.contact_name), f('Phone', c.phone ? tel(c.phone, { name: c.contact_name || c.name }) : null), f('WhatsApp', c.whatsapp), f('Email', c.email, 'wide'),
        f('Home base', c.home_base), f('Carrier min $/mi', c.min_rpm != null ? '$' + Number(c.min_rpm).toFixed(2) : null), f('Max deadhead', c.max_deadhead != null ? c.max_deadhead + ' mi' : null),
        f('Avoid states', Array.isArray(c.avoid_states) ? c.avoid_states.join(', ') : c.avoid_states), f('Weekends', yn(c.weekend_ok)), f('Factoring', c.factoring_company ? c.factoring_company + (c.factoring_status ? ' · ' + c.factoring_status : '') : null),
      ]),
      // bl_disp_0443 — the contact rule, next to the contact details it governs. Accepted before the choice; repeated here every day.
      h('div', { class: 'dw-avail', style: 'border-color:rgba(239,68,68,.45);background:rgba(239,68,68,.06)' }, [h('b', { style: 'color:var(--lbc-x-danger,#fca5a5)' }, [ic('alert', 16), ' Contact rule — permanent block']), h('div', { class: 'dw-muted', style: 'margin-top:4px;line-height:1.5' }, [
        h('div', null, 'Reach this carrier only through the LoadBoot WhatsApp group, your LoadBoot line and your LoadBoot mailbox. Never a personal phone, WhatsApp, e-mail or social account — yours or theirs. Never move the carrier, a driver, a broker or a load off LoadBoot.'),
        h('div', { style: 'margin-top:4px;color:var(--lbc-x-ink,#fff);font-weight:700' }, 'The carrier is told to report anything else. A confirmed report = same-day suspension, permanent block, no re-application.'),
        // capacity policy — numbers mirror app_private.disp_capacity_policy() (trial 1 · then up to 3 carriers / 5 trucks after 3 delivered loads, added by LoadBoot)
        h('div', { style: 'margin-top:6px' }, 'Carriers: one during the trial. After it, LoadBoot may add up to 3 carriers / 5 trucks once you have 3 delivered loads and no carrier report — you never add a carrier yourself.'),
      ])]),
      availabilityChip(a),   // bl_disp_0555
      (s.scope_value || s.lanes || s.rules || s.min_rate || s.min_rate_note) ? h('div', { class: 'dw-avail' }, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('scale', 16), ' Your SOP for this carrier (set by LoadBoot)']), h('div', { class: 'dw-muted', style: 'line-height:1.8;margin-top:4px' }, [
        s.scope_value ? h('div', null, 'Scope: ' + s.scope_value + ' — only source loads inside this scope.') : null,
        s.lanes ? h('div', null, 'Lanes: ' + s.lanes) : null,
        s.min_rate ? h('div', null, ['Min rate/mile: ', h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, '$' + Number(s.min_rate).toFixed(2)), s.min_rate_note ? ' — ' + s.min_rate_note : '']) : null,
        s.equipment ? h('div', null, 'Equipment: ' + s.equipment) : null, s.home_time ? h('div', null, 'Home time: ' + s.home_time) : null, s.rules ? h('div', null, 'Rules: ' + s.rules) : null,
      ])]) : null,
      prefsBlock(a.prefs),
      driversBlock(a.drivers || []),
    ]);
  }
  // bl_disp_0409 — the carrier's real preference set (what the carrier typed in Account → Dispatch), operating prefs only.
  function prefsBlock(pf) {
    // bl_pref_0536: the grid is always printed (empty tiles become "ask" cells for carrier-fill.js); the note stays on top
    const none9 = !pf; pf = pf || {};
    const noneNote9 = none9 ? h('div', { class: 'dw-avail', style: 'margin-top:10px' }, [h('b', { style: 'color:var(--lbc-x-gold,#fbbf24)' }, [ic('alert', 16), ' No preferences set by the carrier yet']), h('div', { class: 'dw-muted' }, 'Ask the owner for rate floor, lanes and home time in the thread — do not guess them.')]) : null;   // the grid itself now comes from prefsCard (one [data-fill=prefs] per card)
    const arr = (v) => (Array.isArray(v) && v.length ? v.join(', ') : null);
    const money = (v) => (v == null || v === '' ? null : '$' + Number(v).toFixed(2));
    const rows = [
      ['Rate floor', pf.min_rpm != null ? money(pf.min_rpm) + '/mi' + (pf.min_rpm_basis ? ' (' + pf.min_rpm_basis + ')' : '') : pf.min_total_rate != null ? money(pf.min_total_rate) + ' minimum' : null],
      ['Target rate', pf.target_rpm != null ? money(pf.target_rpm) + '/mi' : null],
      ['Home base', pf.home_base], ['Home time', pf.home_time],
      ['Preferred lanes', arr(pf.preferred_lanes)], ['Avoid states', arr(pf.avoid_states)],
      ['Equipment', arr(pf.preferred_equipment)], ['Haul type', arr(pf.haul_types)], ['Load size', pf.load_size],
      ['Operating radius', pf.operating_radius_miles != null ? num(pf.operating_radius_miles) + ' mi' : null], ['Max deadhead', pf.max_deadhead_miles != null ? num(pf.max_deadhead_miles) + ' mi' : null],
      ['Trip length', pf.min_trip_miles != null || pf.max_trip_miles != null ? (pf.min_trip_miles != null ? num(pf.min_trip_miles) : '0') + ' – ' + (pf.max_trip_miles != null ? num(pf.max_trip_miles) : '∞') + ' mi' : null],
      ['Max weight', pf.max_weight_lbs != null ? num(pf.max_weight_lbs) + ' lb' : null],
      ['Hazmat', yn(pf.hazmat)], ['Team drivers', yn(pf.team_drivers)], ['Weekends', yn(pf.weekend_ok)], ['Round trips', pf.round_trip_pref],
      ['Notice needed', pf.min_notice_hours != null ? pf.min_notice_hours + ' h' : null], ['Services', arr(pf.services)],
      ['Likes', arr(pf.facility_likes)], ['Avoids', arr(pf.facility_dislikes)],
    ];
    return h('div', { style: 'margin-top:12px' }, [
      h('div', { class: 'dw-row', style: 'justify-content:space-between;align-items:baseline;margin-bottom:4px' }, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('filter', 16), ' Carrier preferences — set by the owner']), h('span', { class: 'dw-muted', style: 'font-size:.78rem' }, pf.updated_at ? 'updated ' + whenDay(pf.updated_at) : '')]),
      noneNote9,
      prefsCard(pf, { bare: true, viewer: 'dispatcher', fillCompat: true }),   // bl_pref_0536 — same tiles as CC + carrier portal
      pf.notes ? h('div', { class: 'dw-muted', style: 'margin-top:6px;white-space:pre-wrap' }, ['Owner note: ', pf.notes]) : null,
    ]);
  }
  // bl_disp_0409 — drivers with licence / medical / app status and which unit they are on.
  function driversBlock(ds) {
    if (!ds.length) return h('div', { class: 'dw-avail', style: 'margin-top:10px' }, [h('b', { style: 'color:var(--lbc-x-gold,#fbbf24)' }, [ic('alert', 16), ' No driver on file']), h('div', { class: 'dw-muted' }, 'Brokers need a driver name and phone for every load — ask the owner to add one in Fleet.')]);
    const soon = (d) => { if (!d) return ''; const days = Math.round((new Date(d).getTime() - Date.now()) / 864e5); return days < 0 ? ' · EXPIRED' : days < 30 ? ' · expires in ' + days + ' d' : ''; };
    return h('div', { style: 'margin-top:12px' }, [
      h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('user', 16), ' Drivers on file (' + ds.length + ')']),
      h('div', { class: 'dw-grid', style: 'margin-top:4px' }, ds.map((d) => h('div', { class: 'dw-f wide' }, [
        h('div', { class: 'k' }, [d.name || '?', d.driving ? ' · on ' + d.driving : ' · not on a truck', d.status && d.status !== 'active' ? ' · ' + d.status : '']),
        h('div', { class: 'v' }, [
          d.phone ? tel(d.phone, { name: (d.name || 'Driver') + ' (driver)' }) : h('span', { class: 'dw-muted' }, 'no phone'),
          d.email ? ' · ' + d.email : '',
          h('div', { class: 'dw-muted', style: 'font-size:.78rem;margin-top:2px' }, [
            'CDL ' + (d.license_state || '—') + (d.license_exp ? ' · exp ' + whenDay(d.license_exp) + soon(d.license_exp) : ''),
            d.medical_exp ? ' · medical ' + whenDay(d.medical_exp) + soon(d.medical_exp) : '',
            ' · app ' + (d.app_installed ? 'installed' : 'not installed') + (d.location_on ? ' · GPS on' : ''),
            d.last_seen_at ? ' · seen ' + whenDay(d.last_seen_at) : '',
          ]),
        ]),
      ]))),
    ]);
  }
  function tel(n, d) { d = d || {}; return h('a', { href: 'tel:' + n, class: 'dw-tel', 'data-name': d.name || null, 'data-broker': d.broker || null, 'data-booking': d.booking || null, title: 'Call with your LoadBoot phone' }, [ic('phone', 13), ' ' + n]); }
  function f(k, v, cls) { return h('div', { class: 'dw-f' + (cls ? ' ' + cls : '') + (v == null || v === '' ? ' empty' : '') }, [h('div', { class: 'k' }, k), h('div', { class: 'v' }, v == null || v === '' ? '—' : (typeof v === 'string' || typeof v === 'number') ? String(v) : v)]); }
  function truckCard(t) {
    const av = t.availability || {}; const act = activeFor(t.id).filter((b) => MOVING.includes(b.status)); const pend = activeFor(t.id).length - act.length;
    const chips = [['Dock-high', t.dock_high], ['Liftgate' + (t.liftgate && t.liftgate_cap_lbs ? ' ' + num(t.liftgate_cap_lbs) + ' lb' : ''), t.liftgate], ['Pallet jack', t.has_pallet_jack], ['Ramp', t.has_ramp], ['Straps', t.has_straps], ['Chains', t.has_chains], ['Tarps', t.has_tarps], ['E-track', t.has_etrack], ['Load bars', t.has_load_bars], ['Blankets', t.has_blankets], ['Team', t.team_driven], ['Hazmat', t.hazmat_placarded]].filter(([, v]) => v != null);
    const card = h('div', { class: 'dw-card', 'data-truck': t.id });
    const availBox = h('div', { 'data-fill': 'avail' });
    const gps = t.last_gps && t.last_gps.lat != null ? t.last_gps : null;
    const renderAvail = (editing) => {
      if (!editing) {
        mount(availBox, h('div', { class: 'dw-avail' }, [
          h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('pin', 16), ' Availability' + (av.updated_at ? ' · updated ' + ago(av.updated_at) + (av.updated_by_role ? ' by ' + (av.updated_by_role === 'eld' ? 'ELD' : av.updated_by_role) : '') : ' · NOT SET')]), rulesMode() === 'enforce' ? h('span', { class: 'dw-muted', title: 'The carrier posts their own availability. Ask in the thread.' }, 'Carrier posts this — ask in the thread') : h('button', { class: 'dw-btn sm', title: 'A line you enter never counts as the carrier’s own post — ask them to post it in their portal', onClick: () => renderAvail(true) }, av.updated_at ? 'Update' : 'Set availability')]),   // bl_disp_0555
          h('div', { class: 'dw-grid', style: 'margin-top:6px' }, [
            f('Status', (av.status || 'empty').toUpperCase()), f('Empty at', av.empty_location ? av.empty_location + (av.empty_zip ? ' ' + av.empty_zip : '') : null), f('Empty from', av.empty_at ? when(av.empty_at) : null),
            f('Must be home by', av.must_be_home_by ? whenDay(av.must_be_home_by) + (av.home_location ? ' · ' + av.home_location : '') : null),
            f('Overnight weekdays', yn(av.overnight_weekdays)), f('Overnight weekends', yn(av.overnight_weekends)),
            f('HOS drive left', av.hos_drive_left_h != null ? av.hos_drive_left_h + ' h' + (av.hos_note ? ' · ' + av.hos_note : '') : (av.hos_note || null)), f('Driver', av.driver_name ? h('span', null, [av.driver_name, av.driver_phone ? [' · ', tel(av.driver_phone, { name: av.driver_name + ' (driver)' })] : null]) : null),
            gps ? f('Last GPS', h('a', { href: 'https://www.google.com/maps?q=' + gps.lat + ',' + gps.lng, target: '_blank', rel: 'noopener', style: 'color:var(--lbc-x-link,#7cc0ff)' }, Number(gps.lat).toFixed(3) + ', ' + Number(gps.lng).toFixed(3) + ' · ' + ago(gps.at))) : null,
          ]),
          av.note ? h('div', { class: 'dw-muted', style: 'margin-top:6px' }, av.note) : null,
          av.updated_by_role === 'carrier' && av.driver_name ? h('div', { class: 'dw-muted', style: 'margin-top:4px;font-size:.78rem' }, 'The carrier set the driver — ask in the thread before changing it.') : null,
        ]));
        return;
      }
      const I = (k, type, extra) => h('input', Object.assign({ class: 'dw-in', type: type || 'text', value: av[k] == null ? '' : (type === 'datetime-local' ? dtET(av[k]) : String(av[k])) }, extra || {}));
      const st = h('select', { class: 'dw-in' }, ['empty', 'loaded', 'off', 'maintenance'].map((v) => h('option', { value: v, selected: (av.status || 'empty') === v }, v.toUpperCase())));
      const eloc = I('empty_location'), ezip = I('empty_zip'), eat = I('empty_at', 'datetime-local'), home = I('must_be_home_by', 'datetime-local'), hloc = I('home_location');
      const owd = h('input', { type: 'checkbox', checked: av.overnight_weekdays !== false }), owe = h('input', { type: 'checkbox', checked: av.overnight_weekends === true });
      const hos = I('hos_drive_left_h', 'number', { step: '0.5', min: '0', max: '14' }), dn = I('driver_name'), dp = I('driver_phone'), note = h('textarea', { class: 'dw-in', rows: 2 }, av.note || '');
      const e = h('div', { class: 'dw-err' });
      mount(availBox, h('div', { class: 'dw-avail' }, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('pin', 16), ' Update availability']), h('div', { class: 'dw-form', style: 'margin-top:8px' }, [
        h('label', null, ['Status', st]), h('label', null, ['Empty at (City, ST)', eloc]), h('label', null, ['ZIP', ezip]), h('label', null, ['Empty from (ET)', eat]),
        h('label', null, ['Must be home by (ET)', home]), h('label', null, ['Home location', hloc]),
        h('label', null, ['HOS drive hours left (0–14)', hos]), h('label', null, ['Driver name', dn]), h('label', null, ['Driver phone', dp]),
        h('label', { style: 'flex-direction:row;align-items:center;gap:8px' }, [owd, 'Overnight OK on weekdays']), h('label', { style: 'flex-direction:row;align-items:center;gap:8px' }, [owe, 'Overnight OK on weekends']),
        h('label', { class: 'wide' }, ['Note for LoadBoot / carrier', note]),
      ]), e, h('div', { class: 'dw-row', style: 'margin-top:10px' }, [
        h('button', { class: 'dw-btn', onClick: async (ev) => { ev.target.disabled = true; try {
          // send only what changed — the server keeps the rest (and refuses driver overwrites the carrier set)
          const next = { status: st.value, empty_location: eloc.value, empty_zip: ezip.value, empty_at: fromET(eat.value), must_be_home_by: fromET(home.value), home_location: hloc.value, overnight_weekdays: owd.checked, overnight_weekends: owe.checked, hos_drive_left_h: hos.value === '' ? null : Number(hos.value), driver_name: dn.value, driver_phone: dp.value, note: note.value };
          const norm = (k, v) => { if (v == null || v === '') return k === 'overnight_weekdays' ? 'true' : k === 'overnight_weekends' ? 'false' : ''; if (['empty_at', 'must_be_home_by'].includes(k)) { const d0 = new Date(v); return isNaN(d0) ? '' : d0.toISOString().slice(0, 16); } return String(v); };
          const p = {}; for (const k of Object.keys(next)) if (norm(k, av[k]) !== norm(k, next[k])) p[k] = next[k];
          if (!Object.keys(p).length) p.status = st.value; // nothing changed → just re-confirm today's line (bumps updated_at)
          const r = await dispatcherSetAvailability(t.id, p);
          if (r && r.error) throw new Error(r.error); try { dwLive.send('availability_posted', { truck: t.id }); } catch (_) {} toast(r && r.warning ? 'Saved — ' + r.warning : 'Availability saved', !!(r && r.warning)); await load();   // bl_disp_0555
        } catch (x) { e.textContent = x.message; ev.target.disabled = false; } } }, 'Save'),
        h('button', { class: 'dw-btn ghost', onClick: () => renderAvail(false) }, 'Cancel'),
      ])]));
    };
    renderAvail(false);
    if (openTruckId && openTruckId === t.id) {                    // deep link / queue row asked for THIS truck
      const wantAvail = openAction === 'availability'; openTruckId = null; if (wantAvail) openAction = null;
      setTimeout(() => { if (wantAvail) renderAvail(true); dwFlash(card); }, 60);
    }
    const min = minFor(t);
    mount(card, [
      h('h3', null, [h('span', null, [ic('truck'), ' Unit ' + (t.unit_no || '?') + (function () { const d9 = [[t.year, t.make, t.model].filter(Boolean).join(' '), t.equipment].filter(Boolean); return d9.length ? ' — ' + d9.join(' · ') : ''; })()]), h('span', { class: 'dw-pill', style: 'color:' + (act.length ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-gold,#fbbf24)') + ';border-color:currentColor' }, act.length ? act.length + ' LOAD' + (act.length > 1 ? 'S' : '') + ' MOVING' : pend ? pend + ' BOOKING' + (pend > 1 ? 'S' : '') + ' PENDING' : (av.status || 'EMPTY').toUpperCase())]),
      h('div', { class: 'dw-muted' }, (t._a.carrier && t._a.carrier.name) || ''),
      h('div', { class: 'dw-grid', 'data-fill': 'truck', style: 'margin-top:8px' }, [
        f('Payload', t.payload_lbs != null ? num(t.payload_lbs) + ' lb' : null), f('Interior L × W × H', (t.cargo_len_in || t.cargo_width_in || t.cargo_height_in) ? ftin(t.cargo_len_in) + ' × ' + inches(t.cargo_width_in) + ' × ' + inches(t.cargo_height_in) : null),
        f('Deck height', t.deck_height_in != null ? t.deck_height_in + '"' : null), f('GVWR', t.gvwr), f('Pallet positions', t.pallet_positions),
        t.trailer_type ? f('Trailer', t.trailer_type + (t.trailer_len_ft ? ' · ' + t.trailer_len_ft + ' ft' : '')) : null,
        f('Domicile', [t.domicile_city, t.domicile_state, t.domicile_zip].filter(Boolean).join(', ')), f('Floor $/mile', min != null ? '$' + min.toFixed(2) + (t.effective_min_rpm != null && t.min_rpm != null && Number(t.effective_min_rpm) !== Number(t.min_rpm) ? ' (SOP)' : '') : null),
        f('Max radius', t.max_radius_miles != null ? t.max_radius_miles + ' mi' : null), f('Home time', t.home_time), f('Temp control', t.temp_control), f('Inspection exp', t.inspection_exp),
      ]),
      chips.length ? h('div', { class: 'dw-chips', style: 'margin-top:10px' }, chips.map(([l, v]) => h('span', { class: 'dw-chip' + (v ? '' : ' no') }, [ic(v ? 'check' : 'x', 12), ' ' + l]))) : null,
      t.spec_note ? h('div', { class: 'dw-warn', style: 'margin-top:10px' }, [ic('alert', 16), ' ' + t.spec_note]) : null,
      t.capacity_note ? h('div', { class: 'dw-muted', style: 'margin-top:8px;line-height:1.7' }, t.capacity_note) : null,
      availBox,
      h('div', { class: 'dw-row', style: 'margin-top:12px' }, [h('button', { class: 'dw-btn', onClick: () => { tab = 'bookings'; render(); openLogForm(t); } }, [ic('plus', 16), 'Log a booking for this truck']), h('button', { class: 'dw-btn ghost', onClick: () => { tab = 'board'; render(); } }, [ic('search', 16), 'Find a load'])]),
    ]);
    return card;
  }

  // ---- BOOKINGS
  let openId = null;
  function openBooking(id) { openId = id; }
  function vBookings() {
    const bs = B();
    const wrap = h('div');
    const filt = h('select', { class: 'dw-in', style: 'width:auto', 'aria-label': 'Filter bookings', onChange: () => paint() }, [['open', 'Open'], ['', 'All'], ['pending_rc', 'Awaiting RC'], ['rc_received', 'Awaiting approval'], ['approved', 'Approved'], ['dispatched', 'Dispatched'], ['picked_up', 'In transit'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled / rejected']].map(([v, l]) => h('option', { value: v }, l)));
    const list = h('div');
    const paint = () => {
      const v = filt.value; const rows = bs.filter((b) => !v || (v === 'open' ? !DONE.includes(b.status) : v === 'cancelled' ? ['cancelled', 'rejected'].includes(b.status) : b.status === v));
      mount(list, rows.length ? rows.map((b) => bookingRow(b)) : h('div', { class: 'dw-muted', style: 'padding:10px 0' }, v === 'open' ? 'No open bookings. Log one the moment a broker confirms.' : 'No bookings here yet.'));
    };
    paint();
    mount(wrap, [
      h('div', { class: 'dw-card' }, [h('h3', null, ['Bookings', h('div', { class: 'dw-row' }, [filt, h('button', { class: 'dw-btn', onClick: () => openLogForm(null) }, [ic('plus', 16), 'Log a booking'])])]), list]),
    ]);
    if (openId) { const b = bs.find((x) => x.id === openId); if (b) setTimeout(() => showBooking(b), 0); openId = null; }
    if (openAction === 'new-booking') { openAction = null; setTimeout(() => openLogForm(null), 0); }
    return wrap;
  }
  function bookingRow(b) {
    const rpm = b.miles > 0 ? Number(b.gross) / Number(b.miles) : null;
    const t = trucksAll().find((x) => x.id === b.truck_id);
    return h('div', { class: 'dw-book', tabindex: '0', role: 'button', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showBooking(b); } }, onClick: () => showBooking(b) }, [
      h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('div', { class: 'dw-lane' }, b.origin + ' → ' + b.destination), pill(b.status)]),
      h('div', { class: 'dw-muted', style: 'margin-top:4px' }, [b.broker, ' · ', money(b.gross), rpm ? ' · $' + rpm.toFixed(2) + '/mi' : '', b.miles ? ' · ' + num(b.miles) + ' mi' : '', b.pickup_at ? ' · PU ' + when(b.pickup_at) : '', t ? ' · Unit ' + (t.unit_no || '?') : '', b.source === 'loadboot' ? ' · LoadBoot board' : '', b.below_min ? h('span', { style: 'color:var(--lbc-x-warn,#ffb38a);font-weight:800' }, ' · below floor') : '', Array.isArray(b.stops) && b.stops.length > 2 ? ' · ' + b.stops.length + ' stops' : '']),
    ]);
  }
  function dispatchMessage(b, t) {
    const stops = Array.isArray(b.stops) && b.stops.length ? b.stops : [{ kind: 'pickup', location: b.origin, at: b.pickup_at }, { kind: 'delivery', location: b.destination, at: b.delivery_at }];
    const L = ['LOAD — ' + b.origin + ' → ' + b.destination + (t ? ' · Unit ' + (t.unit_no || '?') : ''), 'Broker: ' + b.broker + (b.broker_mc ? ' (MC ' + b.broker_mc + ')' : '') + (b.broker_phone ? ' · ' + b.broker_phone : ''), 'Rate: ' + money(b.gross) + (b.miles ? ' · ' + num(b.miles) + ' mi' : '') + (b.rc_number ? ' · RC # ' + b.rc_number : '')];
    stops.forEach((s, i) => L.push((i + 1) + '. ' + String(s.kind || (i === 0 ? 'pickup' : 'delivery')).toUpperCase() + ': ' + (s.location || '') + (s.at ? ' · ' + whenDay(s.at) : '') + (s.note ? ' · ' + s.note : '')));
    if (b.commodity || b.weight_lbs) L.push('Freight: ' + [b.commodity, b.weight_lbs ? num(b.weight_lbs) + ' lb' : null].filter(Boolean).join(' · '));
    if (b.notes) L.push('Notes: ' + b.notes);
    L.push('Check calls: at pickup (BOL photo), in transit every 4 h, at delivery (POD photo) — in the group.');
    return L.join('\n');
  }
  async function showBooking(b) {
    const body = h('div');
    const m = modal(b.origin + ' → ' + b.destination, body);
    const rpm = b.miles > 0 ? Number(b.gross) / Number(b.miles) : null;
    const t = trucksAll().find((x) => x.id === b.truck_id);
    const tl = h('div', { class: 'dw-muted' }, 'Loading timeline…');
    const e = h('div', { class: 'dw-err' });
    const act = async (fn, msg) => { try { const r = await fn(); if (r && r.error) throw new Error(r.error); m.close(); if (msg) toast(msg); await load(); } catch (x) { e.textContent = x.message; } };
    const noteIn = h('input', { class: 'dw-in', placeholder: 'note (optional)' }), locIn = h('input', { class: 'dw-in', placeholder: 'location (City, ST)' }), etaIn = h('input', { class: 'dw-in', type: 'datetime-local' });
    const rcFile = h('input', { type: 'file', accept: '.pdf,image/*', class: 'dw-in' }), rcNo = h('input', { class: 'dw-in', placeholder: 'RC / load number', value: b.rc_number || '' });
    const actions = [];
    if (['pending_rc', 'rc_received'].includes(b.status)) actions.push(h('div', { class: 'dw-avail', style: 'width:100%' }, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('doc', 16), b.rc_doc_path ? ' Replace rate confirmation' : ' Attach the rate confirmation']), h('div', { class: 'dw-form', style: 'margin-top:8px' }, [h('label', null, ['File (PDF / photo)', rcFile]), h('label', null, ['RC number', rcNo])]),
      h('div', { class: 'dw-row', style: 'margin-top:8px' }, [h('button', { class: 'dw-btn', onClick: (ev) => act(async () => { const f0 = rcFile.files && rcFile.files[0]; if (!f0) throw new Error('Choose the RC file first.'); ev.target.disabled = true; const up = await uploadDocument(f0, 'rate_confirmation'); const rr = await dispatcherBookingUpdate(b.id, { rc_doc_path: up.path, rc_doc_name: up.fileName, rc_number: rcNo.value || null }); if (!(rr && rr.error)) { try { dwLive.send('rc_uploaded', { booking: b.id, lane: b.origin + ' → ' + b.destination }); } catch (_) {} } return rr; }, 'RC sent to LoadBoot for approval') }, 'Upload RC'),
        h('button', { class: 'dw-btn ghost', onClick: () => { m.close(); editBooking(b); } }, [ic('edit', 16), 'Edit booking'])])]));
    if (b.status === 'approved') actions.push(h('button', { class: 'dw-btn', onClick: () => act(() => dispatcherBookingUpdate(b.id, { status: 'dispatched', note: noteIn.value }), 'Marked dispatched — truck shows LOADED') }, [ic('truck', 16), 'Driver dispatched']));
    if (b.status === 'dispatched') actions.push(h('button', { class: 'dw-btn', onClick: () => act(() => dispatcherBookingUpdate(b.id, { status: 'picked_up', note: noteIn.value, location: locIn.value }), 'Picked up') }, [ic('package', 16), 'Picked up / loaded']));
    if (b.status === 'picked_up') actions.push(h('button', { class: 'dw-btn', onClick: () => act(() => dispatcherBookingUpdate(b.id, { status: 'delivered', note: noteIn.value, location: locIn.value }), 'Delivered — truck is EMPTY at ' + b.destination) }, [ic('fileCheck', 16), 'Delivered']));
    if (MOVING.includes(b.status)) {
      actions.push(h('button', { class: 'dw-btn ghost', onClick: () => act(async () => { const rr = await dispatcherBookingEvent(b.id, 'check_call', noteIn.value || 'Check call', locIn.value || null, fromET(etaIn.value)); if (!(rr && rr.error)) { try { dwLive.send('check_call', { booking: b.id }); } catch (_) {} } return rr; }, 'Check call logged') }, [ic('phone', 16), 'Log check call']));
      actions.push(h('button', { class: 'dw-btn warn', onClick: () => act(() => { if (!noteIn.value) throw new Error('Describe the exception in the note.'); return dispatcherBookingEvent(b.id, 'exception', noteIn.value, locIn.value || null, null); }, 'Exception logged — LoadBoot alerted') }, [ic('alert', 16), 'Exception']));
      actions.push(h('button', { class: 'dw-btn ghost', onClick: async () => { try { await navigator.clipboard.writeText(dispatchMessage(b, t)); toast('Dispatch message copied — paste it in the WhatsApp group'); } catch (_) { modal('Dispatch message', h('pre', { style: 'white-space:pre-wrap;font-family:inherit' }, dispatchMessage(b, t)), { narrow: true }); } } }, [ic('copy', 16), 'Copy dispatch message']));
    }
    if (!DONE.includes(b.status)) actions.push(h('button', { class: 'dw-btn ghost', style: 'color:var(--lbc-x-danger,#f87171)', onClick: async () => {
      if (b.status === 'picked_up') { e.textContent = 'The freight is on the truck — only LoadBoot can cancel now. Log an Exception and message LoadBoot.'; return; }
      const v = await ask({ title: 'Cancel this booking?', text: 'The broker, the carrier and LoadBoot are told. Cancelling an approved load counts against you in KPIs.', danger: true, ok: 'Cancel the booking', cancel: 'Keep it', fields: [{ key: 'reason', label: 'Reason', type: 'textarea', required: true, placeholder: 'e.g. broker cancelled — no freight ready; truck broke down; rate cut after booking' }] });
      if (!v) return; act(() => dispatcherBookingUpdate(b.id, { status: 'cancelled', note: v.reason }), 'Booking cancelled');
    } }, 'Cancel booking'));
    actions.push(h('button', { class: 'dw-btn ghost', onClick: () => act(() => { if (!noteIn.value.trim()) throw new Error('Write the note first.'); return dispatcherBookingEvent(b.id, 'note', noteIn.value, locIn.value || null, null); }, 'Note added') }, [ic('edit', 16), 'Add note']));
    const stops = Array.isArray(b.stops) ? b.stops : [];
    mount(body, [
      h('div', { class: 'dw-row', style: 'justify-content:space-between;margin-bottom:8px' }, [pill(b.status), b.below_min ? h('span', { class: 'dw-warn', style: 'padding:4px 10px' }, 'Below the carrier’s floor rate') : null, b.source === 'loadboot' ? h('span', { class: 'dw-chip' }, 'LoadBoot board') : null]),
      b.decision_note ? h('div', { class: b.status === 'rejected' ? 'dw-warn' : 'dw-info', style: 'margin-bottom:8px' }, 'LoadBoot: ' + b.decision_note) : null,
      b.carrier_ack ? h('div', { class: /PROBLEM/.test(b.carrier_ack) ? 'dw-warn' : 'dw-ok', style: 'margin-bottom:8px' }, b.carrier_ack) : null,
      h('div', { class: 'dw-grid' }, [f('Truck', t ? 'Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || '') : null), f('Broker', b.broker + (b.broker_mc ? ' · MC ' + b.broker_mc : '')), f('Rep', (b.broker_rep || b.broker_phone || b.broker_email) ? h('span', null, [b.broker_rep || '', b.broker_phone ? [b.broker_rep ? ' · ' : '', tel(b.broker_phone, { name: b.broker + (b.broker_rep ? ' · ' + b.broker_rep : ''), booking: b.id })] : null, b.broker_email ? ' · ' + b.broker_email : '']) : null), f('Gross', money(b.gross)), f('$/mile', rpm ? '$' + rpm.toFixed(2) : null), f('Miles', b.miles), f('Deadhead', b.deadhead), f('Pickup', whenDay(b.pickup_at)), f('Delivery', whenDay(b.delivery_at)), f('Commodity', b.commodity), f('Weight', b.weight_lbs ? num(b.weight_lbs) + ' lb' : null), f('Equipment', b.equipment), f('RC #', b.rc_number), f('Logged', when(b.created_at)), b.approved_at ? f('Approved', when(b.approved_at)) : null, b.trip_status ? f('Trip', String(b.trip_status).replace('_', ' ') + (b.pod_count ? ' · POD ×' + b.pod_count : '')) : null]),
      stops.length ? h('div', { style: 'margin:8px 0' }, [h('div', { class: 'dw-f' }, [h('div', { class: 'k' }, 'Stops'), h('div', { class: 'v' }, stops.map((s, i) => h('div', null, (i + 1) + '. ' + String(s.kind || '').toUpperCase() + ' · ' + (s.location || '') + (s.at ? ' · ' + whenDay(s.at) : '') + (s.note ? ' — ' + s.note : ''))))])]) : null,
      b.rc_doc_path ? h('div', { style: 'margin:8px 0' }, h('button', { class: 'dw-btn sm ghost', onClick: async () => { try { const u = await signedDocumentUrl(b.rc_doc_path, 600); window.open(u, '_blank'); } catch (x) { e.textContent = x.message; } } }, [ic('doc', 14), 'Open RC · ' + (b.rc_doc_name || 'file')])) : null,
      b.notes ? h('div', { class: 'dw-muted', style: 'margin:6px 0;white-space:pre-wrap' }, b.notes) : null,
      !DONE.includes(b.status) ? h('div', { class: 'dw-form', style: 'margin-top:10px' }, [h('label', null, ['Note', noteIn]), h('label', null, ['Location', locIn]), h('label', null, ['ETA (ET)', etaIn])]) : null,
      e,
      h('div', { class: 'dw-row', style: 'margin-top:10px' }, actions),
      b.trip_id ? tripPanel(b) : null,
      h('h3', { style: 'margin-top:16px;font-size:.9rem' }, 'Timeline'), tl,
    ]);
    try { const r = await dispatcherBookingTimeline(b.id); const rows = Array.isArray(r) ? r : []; mount(tl, rows.length ? h('div', { class: 'dw-tl' }, rows.map((x) => h('div', null, [h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, ({ created: 'Logged', rc: 'RC', status: 'Status', check_call: 'Check call', note: 'Note', exception: 'Exception', decision: 'LoadBoot', eta: 'ETA' })[x.kind] || x.kind), ' · ', h('span', { class: 'dw-muted' }, when(x.created_at) + (x.by ? ' · ' + x.by : '')), h('div', null, [x.note || '', x.location ? ' — ' + x.location : '', x.eta_at ? ' — ETA ' + when(x.eta_at) : ''])]))) : h('div', { class: 'dw-muted' }, 'No events yet.')); } catch (x) { mount(tl, err(x.message)); }
  }
  // edit a booking before approval (gross / miles / times / stops / notes) — the server recomputes the floor flag
  function editBooking(b) {
    const I = (v, type, extra) => h('input', Object.assign({ class: 'dw-in', type: type || 'text', value: v == null ? '' : (type === 'datetime-local' ? dtET(v) : String(v)) }, extra || {}));
    const gross = I(b.gross, 'number', { step: '0.01', min: '0' }), miles = I(b.miles, 'number', { min: '0' }), pu = I(b.pickup_at, 'datetime-local'), dl = I(b.delivery_at, 'datetime-local'), comm = I(b.commodity), wt = I(b.weight_lbs, 'number'), rep = I(b.broker_rep), ph = I(b.broker_phone), em = I(b.broker_email), rcno = I(b.rc_number), notes = h('textarea', { class: 'dw-in', rows: 3 }, b.notes || '');
    const stopsUI = stopsEditor(Array.isArray(b.stops) && b.stops.length ? b.stops : null, () => ({ origin: b.origin, destination: b.destination, pu: pu.value, dl: dl.value }));
    const e = h('div', { class: 'dw-err' });
    const m = modal('Edit booking — ' + b.origin + ' → ' + b.destination, h('div', null, [
      h('div', { class: 'dw-muted', style: 'margin-bottom:10px' }, 'Broker, origin and destination are fixed (cancel and re-log if those changed). Every edit is on the timeline and LoadBoot sees it.'),
      h('div', { class: 'dw-form' }, [h('label', null, ['Gross rate $', gross]), h('label', null, ['Loaded miles', miles]), h('label', null, ['Pickup (ET)', pu]), h('label', null, ['Delivery (ET)', dl]), h('label', null, ['Commodity', comm]), h('label', null, ['Weight (lb)', wt]), h('label', null, ['Rep', rep]), h('label', null, ['Rep phone', ph]), h('label', null, ['Rep email', em]), h('label', null, ['RC number', rcno]), h('label', { class: 'wide' }, ['Stops (multi-stop loads)', stopsUI.el]), h('label', { class: 'wide' }, ['Notes', notes])]), e,
      h('div', { class: 'dw-row', style: 'margin-top:12px' }, [h('button', { class: 'dw-btn', onClick: async (ev) => { ev.target.disabled = true; try {
        const p = { gross: gross.value, miles: miles.value || null, pickup_at: fromET(pu.value), delivery_at: fromET(dl.value), commodity: comm.value, weight_lbs: wt.value || null, broker_rep: rep.value, broker_phone: ph.value, broker_email: em.value, rc_number: rcno.value, notes: notes.value };
        const st = stopsUI.value(); if (st) p.stops = st;
        const r = await dispatcherBookingUpdate(b.id, p); if (r && r.error) throw new Error(r.error); m.close(); toast('Booking updated'); await load();
      } catch (x) { e.textContent = x.message; ev.target.disabled = false; } } }, 'Save changes'), h('button', { class: 'dw-btn ghost', onClick: () => m.close() }, 'Cancel')]),
    ]));
  }
  // stops editor: rows of kind / location / time (ET) / note; returns null when only the plain PU→DEL pair is present
  function stopsEditor(initial, defaults) {
    const list = h('div'); const rows = [];
    const addRow = (s) => {
      s = s || {};
      const kind = h('select', { class: 'dw-in' }, [['pickup', 'Pickup'], ['delivery', 'Delivery']].map(([v, l]) => h('option', { value: v, selected: (s.kind || 'pickup') === v }, l)));
      const loc = h('input', { class: 'dw-in', placeholder: 'City, ST (or facility)', value: s.location || '' }), at = h('input', { class: 'dw-in', type: 'datetime-local', value: s.at ? dtET(s.at) : '' }), note = h('input', { class: 'dw-in', placeholder: 'appt / ref / note', value: s.note || '' });
      const row = h('div', { class: 'dw-stop' }, [kind, loc, at, h('button', { class: 'dw-x', type: 'button', 'aria-label': 'Remove stop', onClick: () => { row.remove(); rows.splice(rows.indexOf(rec), 1); } }, ic('x', 12)), h('div', { style: 'grid-column:1/-1' }, note)]);
      const rec = { row, kind, loc, at, note }; rows.push(rec); list.appendChild(row);
    };
    (initial || []).forEach(addRow);
    const el0 = h('div', null, [h('div', { class: 'dw-muted', style: 'font-weight:400;margin-bottom:4px' }, 'Only for loads with more than one pickup or delivery. Leave empty for a simple A → B load.'), list, h('button', { class: 'dw-btn sm ghost', type: 'button', style: 'margin-top:4px', onClick: () => { if (!rows.length) { const d = defaults(); addRow({ kind: 'pickup', location: d.origin, at: d.pu ? fromET(d.pu) : null }); addRow({ kind: 'delivery', location: d.destination, at: d.dl ? fromET(d.dl) : null }); } addRow({ kind: 'delivery' }); } }, [ic('plus', 14), 'Add stop'])]);
    return { el: el0, value: () => { const v = rows.map((r) => ({ kind: r.kind.value, location: r.loc.value.trim(), at: fromET(r.at.value), note: r.note.value.trim() || undefined })).filter((s) => s.location); return v.length ? v : null; } };
  }
  // ---- TRIP PANEL (bl_disp_0290): the CC trip behind an approved booking — arrive/depart, check-in,
  //      detention/TONU/layover claims, issues, POD status, RC. All via the carrier engines, as the carrier.
  function tripPanel(b) {
    const box = h('div', { class: 'dw-avail', style: 'margin-top:12px' }, h('div', { class: 'dw-muted' }, 'Loading trip…'));
    const e = h('div', { class: 'dw-err' });
    const org = b.carrier_org_id;
    async function paint() {
      let d; try { d = await dispatcherTrip(org, b.trip_id); } catch (x) { d = { error: x.message }; }
      if (d.error) { mount(box, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('navigation', 16), ' Trip']), err(d.error)]); return; }
      const t = d.trip || {}; const stops = d.stops || []; const dwell = d.dwell || []; const pods = d.pods || []; const acc = d.accessorials || []; const exc = d.exceptions || [];
      const open = (stop) => dwell.find((x) => x.stop === stop && x.arrived_at && !x.departed_at);
      const done = (stop) => dwell.find((x) => x.stop === stop && x.departed_at);
      const act = async (action, p, msg) => { e.textContent = ''; const r = await dispatcherTripAction(org, b.trip_id, action, p).catch((x) => ({ error: x.message })); if (r && r.error) { e.textContent = r.error; return; } if (msg) toast(msg); await paint(); };
      const note = h('input', { class: 'dw-in', placeholder: 'note / where is the truck' });
      const stopBtns = ['pickup', 'delivery'].map((stop) => {
        const o = open(stop), dn = done(stop);
        return h('div', { class: 'dw-row', style: 'gap:6px' }, [
          h('span', { class: 'dw-chip' }, stop.toUpperCase() + (dn ? ' · done' : o ? ' · on site since ' + when(o.arrived_at) : '')),
          !o && !dn ? h('button', { class: 'dw-btn sm', onClick: () => act('arrive', { stop, free_minutes: 120 }, 'Arrival logged — detention clock starts after 2 h') }, 'Arrived at ' + stop) : null,
          o ? h('button', { class: 'dw-btn sm', onClick: () => act('depart', { stop, note: note.value }, 'Departure logged') }, 'Departed ' + stop) : null,
        ]);
      });
      mount(box, [
        h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('b', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, [ic('navigation', 16), ' Trip · ' + String(t.status || '').replace('_', ' ').toUpperCase()]), h('button', { class: 'dw-btn sm ghost', 'aria-label': 'Refresh trip', onClick: paint }, ic('refresh', 14))]),
        h('div', { class: 'dw-grid', style: 'margin-top:6px' }, [f('Driver', t.driver_name ? h('span', null, [t.driver_name, t.driver_phone ? [' · ', tel(t.driver_phone, { name: t.driver_name + ' (driver)' })] : null]) : null), f('Truck', t.truck_no), f('Tracking', t.tracking_method), f('Last location', t.last_lat != null ? h('a', { href: 'https://www.google.com/maps?q=' + t.last_lat + ',' + t.last_lng, target: '_blank', rel: 'noopener', style: 'color:var(--lbc-x-link,#7cc0ff)' }, Number(t.last_lat).toFixed(3) + ', ' + Number(t.last_lng).toFixed(3) + ' · ' + ago(t.last_loc_at)) : null), f('Pickup risk', t.pickup_risk), f('POD', pods.length ? pods.length + ' file' + (pods.length > 1 ? 's' : '') + ' · ' + pods[0].status : 'not uploaded — ask the driver for the signed BOL photo')]),
        stops.length ? h('div', { class: 'dw-muted', style: 'margin-top:6px' }, stops.map((s0) => (s0.kind || '') + ': ' + (s0.location || '') + (s0.scheduled_at ? ' · ' + when(s0.scheduled_at) : '')).join('  →  ')) : null,
        h('div', { style: 'margin-top:8px' }, stopBtns),
        h('div', { class: 'dw-form', style: 'margin-top:8px' }, [h('label', { class: 'wide' }, ['Note', note])]),
        h('div', { class: 'dw-row', style: 'margin-top:8px' }, [
          h('button', { class: 'dw-btn sm ghost', onClick: () => act('checkin', { note: note.value || 'check-in' }, 'Check-in logged') }, [ic('pin', 14), 'GPS-less check-in']),
          h('button', { class: 'dw-btn sm ghost', onClick: () => act('accessorial', { kind: 'detention', note: note.value }, 'Detention claim filed') }, 'Claim detention'),
          h('button', { class: 'dw-btn sm ghost', onClick: () => act('accessorial', { kind: 'tonu', note: note.value }, 'TONU claim filed') }, 'Claim TONU'),
          h('button', { class: 'dw-btn sm ghost', onClick: () => act('accessorial', { kind: 'layover', note: note.value }, 'Layover claim filed') }, 'Claim layover'),
          h('button', { class: 'dw-btn sm warn', onClick: async () => { const v = await ask({ title: 'Report an issue', danger: true, ok: 'Report', fields: [{ key: 'kind', label: 'Type', type: 'select', value: 'breakdown', options: [['breakdown', 'Breakdown'], ['accident', 'Accident'], ['weather', 'Weather'], ['missed_appointment', 'Missed appointment'], ['other', 'Other']] }, { key: 'note', label: 'What happened', type: 'textarea', required: true, value: note.value }] }); if (!v) return; act('issue', { kind: v.kind, note: v.note }, 'Issue reported — LoadBoot alerted'); } }, [ic('alert', 14), 'Report issue']),
        ]),
        acc.length ? h('div', { style: 'margin-top:8px' }, [h('div', { class: 'dw-muted', style: 'font-weight:800' }, 'Claims'), ...acc.map((a0) => h('div', { class: 'dw-muted' }, [a0.kind, ' · ', money(a0.amount), ' · ', a0.status, a0.broker_status ? ' · broker ' + a0.broker_status : '', (a0.evidence && a0.evidence.calc) ? ' — ' + a0.evidence.calc : '']))]) : null,
        exc.length ? h('div', { style: 'margin-top:8px' }, [h('div', { class: 'dw-muted', style: 'font-weight:800' }, 'Issues'), ...exc.map((x0) => h('div', { class: 'dw-muted' }, [x0.kind, ' · ', x0.status, x0.description ? ' — ' + x0.description : '', ' · ', when(x0.created_at)]))]) : null,
        e,
      ]);
    }
    paint();
    return box;
  }
  function openLogForm(truck) {
    const ts = trucksAll(); if (!ts.length) { toast('No active truck on file yet — ask LoadBoot.', true); return; }
    const tsel = h('select', { class: 'dw-in' }, ts.map((t) => h('option', { value: t.id, selected: truck && truck.id === t.id }, (t._a.carrier && t._a.carrier.name) + ' · Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || ''))));
    const I = (ph, type, extra) => h('input', Object.assign({ class: 'dw-in', placeholder: ph || '', type: type || 'text' }, extra || {}));
    const broker = I('e.g. TQL'), bmc = I('MC #'), rep = I('rep name'), bphone = I('phone'), bemail = I('email');
    const org = I('City, ST'), dst = I('City, ST'), pu = I('', 'datetime-local'), dl = I('', 'datetime-local');
    const miles = I('loaded miles', 'number', { min: '0' }), dh = I('deadhead miles', 'number', { min: '0' }), gross = I('total $', 'number', { min: '0', step: '0.01' });
    const comm = I('commodity'), wt = I('lbs', 'number'), eq = I('equipment as booked (e.g. 26ft box, liftgate)'), rcno = I('RC / load #'), rcFile = h('input', { type: 'file', accept: '.pdf,image/*', class: 'dw-in' }), notes = h('textarea', { class: 'dw-in', rows: 2, placeholder: 'special instructions, appointment info, pallet count…' });
    const stopsUI = stopsEditor(null, () => ({ origin: org.value, destination: dst.value, pu: pu.value, dl: dl.value }));
    // bl_disp_0549: a posted load the carrier is taking off-platform arrives here pre-filled (one shot)
    if (logPrefill) {
      const P = logPrefill; logPrefill = null;
      const set9 = (inp, v) => { if (v != null && v !== '') inp.value = String(v); };
      set9(broker, P.broker); set9(bmc, P.broker_mc); set9(rep, P.broker_rep); set9(bphone, P.broker_phone); set9(bemail, P.broker_email);
      set9(org, P.origin); set9(dst, P.destination); set9(miles, P.miles); set9(dh, P.deadhead); set9(gross, P.rate); set9(comm, P.commodity);
      set9(wt, P.weight_lbs); set9(eq, P.equipment); set9(rcno, P.source_reference); set9(notes, P.notes);
      const tm9 = (w) => { const m9 = /^(\d{1,2}):(\d{2})/.exec(String(w || '')); return m9 ? m9[1].padStart(2, '0') + ':' + m9[2] : null; };
      if (P.pickup_date) pu.value = P.pickup_date + 'T' + (tm9(P.pickup_window) || '08:00');
      if (P.delivery_date) dl.value = P.delivery_date + 'T' + (tm9(P.delivery_window) || '17:00');
      if (P.truck_id && ts.some((t) => t.id === P.truck_id)) tsel.value = P.truck_id;
      setTimeout(() => { try { calc(); } catch (_) {} }, 0);
    }
    const rpmBox = h('div', { class: 'dw-muted' }, 'Enter miles + gross to see $/mile.');
    const aiBox = h('div', { style: 'display:none;margin-top:8px' });
    // brokers already in the book → quick-fill
    const known = feed.brokers || [];
    const dlist = h('datalist', { id: 'dw-brokers' }, known.map((k) => h('option', { value: k.broker })));
    broker.setAttribute('list', 'dw-brokers');
    broker.addEventListener('change', () => { const k = known.find((x) => x.broker.toLowerCase() === broker.value.trim().toLowerCase()); if (!k) return; if (!bmc.value && k.mc) bmc.value = k.mc; if (!rep.value && k.rep) rep.value = k.rep; if (!bphone.value && k.phone) bphone.value = k.phone; if (!bemail.value && k.email) bemail.value = k.email; });
    rcFile.addEventListener('change', async () => {
      const f0 = rcFile.files && rcFile.files[0]; if (!f0) return;
      aiBox.style.display = 'block'; mount(aiBox, h('div', { class: 'dw-muted' }, [ic('search', 14), ' Reading the rate confirmation…']));
      const r = await readRateCon(f0);
      if (!r) { mount(aiBox, h('div', { class: 'dw-muted' }, 'Could not read this file automatically — fill in the fields by hand.')); return; }
      const F = r.fields || {}; const filled = [];
      const setIf = (inp, v, label) => { if (v != null && v !== '' && !inp.value) { inp.value = String(v); filled.push(label); } };
      setIf(broker, F.broker, 'broker'); setIf(bmc, F.broker_mc, 'MC'); setIf(rep, F.broker_rep, 'rep'); setIf(bphone, F.broker_phone, 'phone'); setIf(bemail, F.broker_email, 'email');
      setIf(org, F.origin, 'origin'); setIf(dst, F.destination, 'destination'); setIf(miles, F.miles, 'miles'); setIf(gross, F.gross, 'gross');
      setIf(comm, F.commodity, 'commodity'); setIf(wt, F.weight_lbs, 'weight'); setIf(eq, F.equipment, 'equipment'); setIf(rcno, F.rc_number, 'RC #');
      // RC times are written in the facility's local time; for Eastern lanes that is ET. Never re-shift a "naive" time.
      const asET = (v) => { const s = String(v); const mm = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(s); if (mm && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) return mm[1] + 'T' + mm[2]; const d0 = new Date(s); return isNaN(d0) ? '' : dtET(d0.toISOString()); };
      if (F.pickup_at && !pu.value) { const v = asET(F.pickup_at); if (v) { pu.value = v; filled.push('pickup'); } }
      if (F.delivery_at && !dl.value) { const v = asET(F.delivery_at); if (v) { dl.value = v; filled.push('delivery'); } }
      if (F.notes && !notes.value) { notes.value = F.notes; filled.push('notes'); }
      calc();
      const t = ts.find((x) => x.id === tsel.value); const cname = t && t._a.carrier && (t._a.carrier.name || ''); const cmc = t && t._a.carrier && String(t._a.carrier.mc || '');
      const named = F.carrier_named ? String(F.carrier_named) : ''; const mcOnRc = String(F.carrier_mc || '');
      const mismatch = named && cname && !named.toLowerCase().includes(cname.toLowerCase().split(' ')[0]) || (mcOnRc && cmc && mcOnRc.replace(/\D/g, '') !== cmc.replace(/\D/g, ''));
      const tone = mismatch ? 'dw-warn' : r.confidence === 'high' ? 'dw-ok' : 'dw-warn';
      mount(aiBox, h('div', { class: tone }, [
        h('div', null, [ic('fileCheck', 14), ' Read from the RC (' + r.confidence + ' confidence): ' + (filled.length ? filled.join(', ') : 'nothing new') + '. Check every field against the document before saving. Times are taken as Eastern.']),
        named ? h('div', { style: 'margin-top:4px' }, 'Carrier named on the RC: ' + named + (mcOnRc ? ' · MC ' + mcOnRc : '')) : null,
        mismatch ? h('div', { style: 'margin-top:4px;font-weight:900' }, '⚠ This RC does not look like it is made out to ' + cname + (cmc ? ' (MC ' + cmc + ')' : '') + '. A load booked under another MC cannot be approved — get the broker to re-issue it.') : null,
        F.stops && F.stops > 2 ? h('div', { style: 'margin-top:4px' }, 'Multi-stop load: ' + F.stops + ' stops — add them under Stops below.') : null,
        (r.warnings || []).length ? h('div', { style: 'margin-top:4px' }, 'Check: ' + r.warnings.join(' · ')) : null,
      ]));
    });
    const calc = () => { const m = Number(miles.value), g = Number(gross.value); const t = ts.find((x) => x.id === tsel.value); const min = minFor(t);
      if (m > 0 && g > 0) { const r = g / m; rpmBox.className = min != null && r < min ? 'dw-warn' : 'dw-ok'; rpmBox.textContent = '$' + r.toFixed(2) + ' per loaded mile' + (min != null ? (r < min ? ' — BELOW the floor of $' + min.toFixed(2) + '. You can log it; LoadBoot needs a written reason to approve.' : ' — above the $' + min.toFixed(2) + ' floor') : '') + (Number(dh.value) > 0 ? ' · all-in $' + (g / (m + Number(dh.value))).toFixed(2) + '/mi' : ''); } else { rpmBox.className = 'dw-muted'; rpmBox.textContent = 'Enter miles + gross to see $/mile.'; } };
    [miles, gross, dh].forEach((x) => x.addEventListener('input', calc)); tsel.addEventListener('change', calc);
    const est = h('button', { class: 'dw-btn sm ghost', type: 'button', onClick: () => { const rm = roadMiles(org.value, dst.value); if (rm) { miles.value = rm; calc(); } else toast('Could not estimate — use "City, ST" for both.', true); } }, 'Estimate');
    const e = h('div', { class: 'dw-err' });
    const m = modal('Log a booking', h('div', null, [
      h('div', { class: 'dw-muted', style: 'margin-bottom:10px' }, 'Log it the moment the broker confirms. Attach the RC first — the fields below fill themselves from it (verify every one). LoadBoot approves from the RC; the driver only moves after approval. All times are Eastern.'),
      dlist,
      h('div', { class: 'dw-form' }, [
        h('label', { class: 'wide' }, ['Truck', tsel]),
        h('label', { class: 'wide' }, ['Rate confirmation (PDF / photo) — attach first, the form fills itself', rcFile]),
        h('label', null, ['Broker *', broker]), h('label', null, ['Broker MC', bmc]), h('label', null, ['Rep', rep]), h('label', null, ['Rep phone', bphone]), h('label', null, ['Rep email', bemail]),
        h('label', null, ['Origin *', org]), h('label', null, ['Destination *', dst]), h('label', null, ['Pickup (ET) *', pu]), h('label', null, ['Delivery (ET)', dl]),
        h('label', null, ['Loaded miles', h('div', { class: 'dw-row', style: 'flex-wrap:nowrap' }, [miles, est])]), h('label', null, ['Deadhead miles', dh]), h('label', null, ['Gross rate $ *', gross]),
        h('label', null, ['Commodity', comm]), h('label', null, ['Weight (lb)', wt]), h('label', null, ['Equipment as booked', eq]),
        h('label', null, ['RC number', rcno]),
        h('label', { class: 'wide' }, ['Stops (multi-stop loads only)', stopsUI.el]),
        h('label', { class: 'wide' }, ['Notes', notes]),
      ]),
      aiBox,
      h('div', { style: 'margin-top:10px' }, rpmBox), e,
      h('div', { class: 'dw-row', style: 'margin-top:12px' }, [h('button', { class: 'dw-btn', onClick: async (ev) => { ev.target.disabled = true; try {
        const t = ts.find((x) => x.id === tsel.value);
        if (!pu.value) throw new Error('Pickup time is required — LoadBoot cannot approve a load without it.');
        const t0 = ts.find((x) => x.id === tsel.value); const wcap = t0 && t0.payload_lbs != null ? Number(t0.payload_lbs) : null;
        if (wcap && Number(wt.value) > wcap) throw new Error('Weight ' + num(wt.value) + ' lb is over the truck payload of ' + num(wcap) + ' lb.');
        let rc = null; const f0 = rcFile.files && rcFile.files[0]; if (f0) rc = await uploadDocument(f0, 'rate_confirmation');
        const p = { carrier_org_id: t._a.carrier_org_id, truck_id: t.id, broker: broker.value.trim(), broker_mc: bmc.value, broker_rep: rep.value, broker_phone: bphone.value, broker_email: bemail.value, origin: org.value.trim(), destination: dst.value.trim(), pickup_at: fromET(pu.value), delivery_at: fromET(dl.value), miles: miles.value || null, deadhead: dh.value || null, gross: gross.value, commodity: comm.value, weight_lbs: wt.value || null, equipment: eq.value || t.equipment, rc_number: rcno.value, rc_doc_path: rc && rc.path, rc_doc_name: rc && rc.fileName, notes: notes.value, source: 'external' };
        const st = stopsUI.value(); if (st) p.stops = st;
        const r = await dispatcherLogBooking(p); if (r && r.availability_warning) toast(r.availability_warning, true);   // bl_disp_0555
        if (r && r.error) throw new Error(r.error); try { dwLive.send('booking_created', { booking: r.id }); } catch (_) {} m.close(); toast(r.status === 'rc_received' ? 'Logged — RC sent to LoadBoot for approval' : 'Logged — attach the RC as soon as you have it'); if (Array.isArray(r.warnings) && r.warnings.length) toast('⚠ ' + r.warnings.join(' · '), true); await load(); tab = 'bookings'; render();
      } catch (x) { e.textContent = x.message; ev.target.disabled = false; } } }, 'Save booking'), h('button', { class: 'dw-btn ghost', onClick: () => m.close() }, 'Cancel')]),
    ]));
  }

  // ---- BROKERS
  function vBrokers() {
    const rows = (feed.brokers || []).slice().sort((a, b) => Number(b.bookings || 0) - Number(a.bookings || 0) || String(a.broker).localeCompare(String(b.broker)));
    const list = h('div', { class: 'dw-tablewrap' });
    const paintRows = () => mount(list, rows.length ? h('table', { class: 'dw-table' }, [h('thead', null, h('tr', null, ['Broker', 'MC', 'Rep', 'Contact', 'Lanes / equipment', 'New MC ok?', 'Loads · gross', 'Last', ''].map((x) => h('th', null, x)))),
      h('tbody', null, rows.map((r) => h('tr', null, [h('td', null, [h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, r.broker), r.rating ? stars(r.rating) : null]), h('td', null, r.mc || '—'), h('td', null, r.rep || '—'), h('td', null, [r.phone ? h('div', null, tel(r.phone, { name: r.broker + (r.rep ? ' · ' + r.rep : ''), broker: r.id })) : null, r.email ? h('div', null, h('a', { href: 'mailto:' + r.email, style: 'color:inherit' }, r.email)) : null]), h('td', null, [r.lanes ? h('div', null, r.lanes) : null, r.equipment ? h('div', { class: 'dw-muted' }, r.equipment) : null]), h('td', null, yn(r.new_authority_ok)), h('td', null, Number(r.bookings || 0) ? r.bookings + ' · ' + money(r.gross) : '—'), h('td', null, [r.last_contact_at ? ago(r.last_contact_at) : '—', r.last_outcome ? h('div', { class: 'dw-muted' }, r.last_outcome) : null]),
        h('td', null, h('div', { class: 'dw-row', style: 'flex-wrap:nowrap' }, [h('button', { class: 'dw-btn sm ghost', onClick: () => brokerForm(r) }, 'Edit'), h('button', { class: 'dw-btn sm ghost', 'aria-label': 'Remove ' + r.broker, onClick: async () => { if (!(await confirmBox('Remove ' + r.broker + '?', 'Only the contact card is removed — bookings stay.', 'Remove', true))) return; await dispatcherBrokerDelete(r.id); toast('Removed'); await load(); } }, ic('x', 14))]))])))]) : h('div', { class: 'dw-muted' }, 'No brokers yet. Every booking you log adds its broker here automatically — or add the ones you already know.'));
    paintRows();
    if (openAction === 'new-broker') { openAction = null; setTimeout(() => brokerForm(null), 0); }
    return h('div', { class: 'dw-card' }, [h('h3', null, ['Broker book (' + rows.length + ')', h('button', { class: 'dw-btn', onClick: () => brokerForm(null) }, [ic('plus', 16), 'Add broker'])]), h('div', { class: 'dw-muted', style: 'margin-bottom:8px' }, 'Your relationships are the asset. Log every rep you speak to — especially the ones who work with new authorities. This book is yours; LoadBoot only sees the brokers on bookings.'), list]);
  }
  function brokerForm(r) {
    r = r || {};
    const I = (k, ph, type) => h('input', { class: 'dw-in', placeholder: ph || '', type: type || 'text', value: r[k] == null ? '' : String(r[k]) });
    const broker = I('broker', 'company *'), mc = I('mc', 'MC #'), rep = I('rep'), phone = I('phone'), email = I('email'), lanes = I('lanes', 'e.g. FL→GA, Southeast'), eq = I('equipment', 'e.g. box truck, hotshot'), rating = h('select', { class: 'dw-in' }, [['', '—'], ['1', '1 / 5'], ['2', '2 / 5'], ['3', '3 / 5'], ['4', '4 / 5'], ['5', '5 / 5']].map(([v, l]) => h('option', { value: v, selected: String(r.rating || '') === v }, l)));
    const na = h('select', { class: 'dw-in' }, [['', 'Unknown'], ['true', 'Yes — works with new MCs'], ['false', 'No — 90/180-day rule']].map(([v, l]) => h('option', { value: v, selected: (r.new_authority_ok == null ? '' : String(r.new_authority_ok)) === v }, l)));
    const out = h('select', { class: 'dw-in' }, [['', '—'], ['quoted', 'Quoted'], ['booked', 'Booked'], ['no capacity', 'No capacity'], ['rate too low', 'Rate too low'], ['setup pending', 'Carrier setup pending'], ['no new MC', 'Will not use new MC'], ['other', 'Other']].map(([v, l]) => h('option', { value: v, selected: String(r.last_outcome || '') === v }, l)));
    const note = h('textarea', { class: 'dw-in', rows: 2 }, r.note || '');
    const e = h('div', { class: 'dw-err' });
    const m = modal(r.id ? 'Edit broker' : 'Add broker', h('div', null, [h('div', { class: 'dw-form' }, [h('label', null, ['Broker *', broker]), h('label', null, ['MC', mc]), h('label', null, ['Rep', rep]), h('label', null, ['Phone', phone]), h('label', null, ['Email', email]), h('label', null, ['Lanes', lanes]), h('label', null, ['Equipment', eq]), h('label', null, ['Rating', rating]), h('label', null, ['New authority?', na]), h('label', null, ['Last outcome', out]), h('label', { class: 'wide' }, ['Notes', note])]), e,
      h('div', { class: 'dw-row', style: 'margin-top:12px' }, [h('button', { class: 'dw-btn', onClick: async () => { try { if (!broker.value.trim()) throw new Error('Broker name is required.'); const x = await dispatcherBrokerUpsert({ id: r.id, broker: broker.value.trim(), mc: mc.value, rep: rep.value, phone: phone.value, email: email.value, lanes: lanes.value, equipment: eq.value, rating: rating.value || null, new_authority_ok: na.value === '' ? null : na.value, last_outcome: out.value || null, note: note.value }); if (x && x.error) throw new Error(x.error); m.close(); toast('Saved'); await load(); } catch (x) { e.textContent = x.message; } } }, 'Save'), h('button', { class: 'dw-btn ghost', onClick: () => m.close() }, 'Cancel')])]));
  }

  // ---- MONEY
  function vMoney() {
    const c = feed.commission || {}; const p = feed.profile || {}; const rows = c.rows || [];
    const PC = { draft: 'var(--lbc-x-gold,#fbbf24)', approved: 'var(--lbc-x-link,#7cc0ff)', paid: 'var(--lbc-x-ok,#4ade80)', void: 'var(--lbc-x-ink3,#94a3b8)' };
    return h('div', null, [
      h('div', { class: 'dw-kpis' }, [['Pending (delivered)', money(c.pending)], ['Approved · unpaid', money(c.approved)], ['Paid', money(c.paid)], ['Your rate', (p.commission_pct || 0) + '% of gross']].map(([l, v]) => h('div', { class: 'dw-kpi' }, [h('b', null, v), h('span', null, l)]))),
      h('div', { class: 'dw-card' }, [h('h3', null, 'How you get paid'), h('div', { class: 'dw-muted', style: 'line-height:1.8' }, [
        h('div', null, 'A commission line is created the moment you mark a load Delivered — ' + (p.commission_pct || 0) + '% of the gross line-haul on that load, at the rate in force when LoadBoot approved it.'),
        h('div', null, 'Pending → LoadBoot approves it once the broker is invoiced → Paid, with the real payout' + (p.currency ? ' in ' + p.currency : '') + ', the exchange rate used and the transfer reference. Cancelled or rejected loads never earn.'),
        p.trial_end ? h('div', null, 'Trial window: ' + dwDay(p.trial_start) + ' → ' + dwDay(p.trial_end) + ' (commission only during the trial).') : null,
      ])]),
      h('div', { class: 'dw-card' }, [h('h3', null, 'Commission ledger'), h('div', { class: 'dw-tablewrap' }, rows.length ? h('table', { class: 'dw-table' }, [h('thead', null, h('tr', null, ['Load', 'Gross', '%', 'Commission', 'Status', 'Paid', 'When'].map((x) => h('th', null, x)))), h('tbody', null, rows.map((r) => h('tr', null, [h('td', null, r.lane || r.booking_id), h('td', null, money(r.gross)), h('td', null, r.pct + '%'), h('td', null, h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, money(r.amount))), h('td', null, [h('span', { class: 'dw-pill', style: 'color:' + (PC[r.status] || 'var(--lbc-x-ink2,#cbd5e1)') + ';border-color:currentColor' }, ({ draft: 'PENDING', approved: 'APPROVED', paid: 'PAID', void: 'VOID' })[r.status] || String(r.status).toUpperCase()), r.note ? h('div', { class: 'dw-muted' }, r.note) : null]), h('td', null, r.status === 'paid' ? [r.paid_amount != null ? Number(r.paid_amount).toLocaleString('en-US') + ' ' + (r.paid_currency || '') : '—', r.fx_rate ? h('div', { class: 'dw-muted' }, '@ ' + r.fx_rate) : null, r.payout_ref ? h('div', { class: 'dw-muted' }, 'ref ' + r.payout_ref) : null] : '—'), h('td', null, r.paid_at ? when(r.paid_at) : when(r.created_at))])))]) : h('div', { class: 'dw-muted' }, 'Nothing yet — your first delivered load appears here.'))]),
    ]);
  }

  // ---- MESSAGES (polls every 30 s while open; marks read on open)
  let threadTimer = null; let threadVisible = false; let activeChat = null;
  function stopThreadPoll() { if (threadTimer) { clearInterval(threadTimer); threadTimer = null; } if (activeChat) { activeChat.destroy(); activeChat = null; } threadVisible = false; }
  function vMessages() {
    const as = A(); if (!as.length) return h('div', { class: 'dw-card' }, [h('h3', null, 'Messages'), h('div', { class: 'dw-muted' }, 'No carrier assigned yet.')]);
    const wrap = h('div'); let cur = (openThreadId && as.find((a) => a.id === openThreadId)) || as.find((a) => Number(a.unread || 0) > 0) || as[0]; openThreadId = null; focusOrg = cur.carrier_org_id;
    // bl_ui_0502 — the shared WhatsApp-style chat (same one the carrier and CC use)
    const slot = h('div'); const title = h('span');
    const open = () => {
      if (activeChat) activeChat.destroy();
      activeChat = threadChat({ assignmentId: cur.id, theme: document.documentElement.getAttribute('data-lbtheme') === 'dark' ? 'dark' : 'light',   // bl_ui_theme: follows the portal theme
        height: '52vh', placeholder: 'Message the carrier…',
        quick: ['Where is the truck empty, and when?', 'I have a load for you — details coming', 'Please send the signed POD', 'Rate con is with LoadBoot for approval', 'Call me when you can'],
        emptyText: 'No messages yet. Introduce yourself — the carrier and LoadBoot both see this.',
        onSent: () => { try { dwLive.send('message', { assignment: cur.id }); } catch (_) {} },
        onLoaded: () => { cur.unread = 0; } });
      slot.replaceChildren(activeChat.el);
      title.replaceChildren(ic('chat'), document.createTextNode(' Thread with ' + ((cur.carrier && cur.carrier.name) || 'carrier') + ' + LoadBoot'));
    };
    const sel = h('select', { class: 'dw-in', style: 'width:auto', 'aria-label': 'Carrier thread', onChange: () => { cur = as.find((a) => a.id === sel.value); focusOrg = cur.carrier_org_id; syncTrain(); open(); } }, as.map((a) => h('option', { value: a.id, selected: a.id === cur.id }, ((a.carrier && a.carrier.name) || 'Carrier') + (Number(a.unread || 0) ? ' (' + a.unread + ')' : ''))));
    stopThreadPoll(); threadVisible = true;
    open();
    // 10 Dec 2026: same full-screen view the carrier has (their name in the header, the box stays above the keyboard)
    const fsBtn = chatFullScreenButton(() => { if (!activeChat) return; const nm = (cur.carrier && cur.carrier.name) || 'Carrier';
      chatFullScreen(activeChat, { name: nm, initials: nm.split(/\s+/).slice(0, 2).map((x) => x.charAt(0)).join('').toUpperCase(), sub: 'You · the carrier · LoadBoot' }); });
    mount(wrap, h('div', { class: 'dw-card' }, [h('h3', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [title, as.length > 1 ? sel : null, h('span', { style: 'margin-left:auto' }, fsBtn)]), slot]));
    return wrap;
  }

  // ---- BOARD (internal LoadBoot board, acting for the assigned carrier — P1, bl_disp_0289)
  const boardCache = {};
  function vBoard() {
    const as = A(); if (!as.length) return h('div', { class: 'dw-card' }, [h('h3', null, 'Load board'), h('div', { class: 'dw-muted' }, 'No carrier assigned yet.')]);
    let cur = (openBoardId && as.find((a) => a.id === openBoardId)) || as[0]; openBoardId = null; focusOrg = cur.carrier_org_id;
    const sel = h('select', { class: 'dw-in', style: 'width:auto', 'aria-label': 'Carrier', onChange: () => { cur = as.find((a) => a.id === sel.value); focusOrg = cur.carrier_org_id; syncTrain(); paint(); } }, as.map((a) => h('option', { value: a.id }, (a.carrier && a.carrier.name) || 'Carrier')));
    const fMin = h('input', { class: 'dw-in', type: 'number', step: '0.05', placeholder: 'min $/mi', style: 'width:110px', 'aria-label': 'Minimum rate per mile' });
    const fDh = h('input', { class: 'dw-in', type: 'number', placeholder: 'max DH mi', style: 'width:110px', 'aria-label': 'Maximum deadhead' });
    const fEq = h('input', { class: 'dw-in', placeholder: 'equipment / text', style: 'width:150px', 'aria-label': 'Filter text' });
    [fMin, fDh, fEq].forEach((x) => x.addEventListener('input', () => paintRows()));
    const body = h('div', { class: 'dw-muted' }, 'Loading the board…');
    let data = null;
    const postsHost = h('div');
    const wrap = h('div', null, [
      // bl_disp_0549 — loads this dispatcher posted for THIS carrier (DAT/Truckstop/… finds), with the carrier's decision
      postsHost,
      h('div', { class: 'dw-card' }, [h('h3', null, [h('span', null, [ic('search'), ' LoadBoot board — ' + ((cur.carrier && cur.carrier.name) || '')]), h('div', { class: 'dw-row' }, [as.length > 1 ? sel : null, h('button', { class: 'dw-btn sm ghost', 'aria-label': 'Refresh board', onClick: () => paint(true) }, ic('refresh', 14)), h('button', { class: 'dw-btn sm accent', 'data-tour': 'dw-post-load', disabled: gated(cur) ? '' : null, title: gated(cur) ? GATE_MSG : null, onClick: () => postLoadForm(cur, null) }, [ic('plus', 16), as.length > 1 ? 'Post a load' : 'Post a load for ' + ((cur.carrier && cur.carrier.name) || 'the carrier')]), h('button', { class: 'dw-btn sm', disabled: gated(cur) ? '' : null, title: gated(cur) ? GATE_MSG : null, onClick: () => postForm(cur) }, [ic('plus', 16), 'Post the truck'])])]),
        availabilityChip(cur),   // bl_disp_0555
        h('div', { class: 'dw-muted', style: 'margin-bottom:8px' }, 'Loads posted on LoadBoot by brokers and shippers, ranked for this carrier’s truck. Requesting a load sends the broker a 30-minute booking request under the carrier’s MC; when the broker accepts, the booking appears under Bookings automatically. Found a load on DAT, Truckstop or a broker call? “Post a load” puts it on the carrier’s LoadBoot board, tagged with your name — they tap “I’ll take it” and the booking opens for the RC.'),
        h('div', { class: 'dw-row dw-filter', style: 'margin-bottom:8px' }, [h('span', { class: 'dw-muted' }, 'Filter:'), fMin, fDh, fEq]),
        body]),
    ]);
    // ---- posts for this carrier (bl_disp_0549)
    const POST_PILL = { available: ['OPEN', 'var(--lbc-x-gold,#fbbf24)'], carrier_accepted: ['ACCEPTED', 'var(--lbc-x-ok,#4ade80)'], booked: ['BOOKED', 'var(--lbc-x-ok,#4ade80)'], declined: ['DECLINED', 'var(--lbc-x-danger,#f87171)'], expired: ['EXPIRED', 'var(--lbc-x-ink3,#94a3b8)'], withdrawn: ['WITHDRAWN', 'var(--lbc-x-ink3,#94a3b8)'], in_transit: ['MOVING', 'var(--lbc-x-ok,#4ade80)'], delivered: ['DELIVERED', 'var(--lbc-x-ok,#4ade80)'] };
    const leftTxt = (iso) => { if (!iso) return ''; const s = Math.floor((new Date(iso).getTime() - Date.now()) / 1000); if (s <= 0) return 'expired'; const m0 = Math.floor(s / 60); return m0 >= 60 ? Math.floor(m0 / 60) + 'h ' + (m0 % 60) + 'm left' : m0 + 'm left'; };
    async function paintPosts() {
      let posts = []; try { posts = await dispatcherMyPosts(cur.carrier_org_id, 30); } catch (e) { posts = []; }
      if (!Array.isArray(posts)) posts = [];
      const openN = posts.filter((p0) => p0.status === 'available' && !p0.expired).length;
      mount(postsHost, h('div', { class: 'dw-card', 'data-tour': 'dw-posts' }, [
        h('h3', null, [h('span', null, [ic('package'), ' Loads you posted for ' + ((cur.carrier && cur.carrier.name) || 'the carrier') + (openN ? ' · ' + openN + ' open' : '')]), h('button', { class: 'dw-btn sm accent', onClick: () => postLoadForm(cur, null) }, [ic('plus', 16), 'Post a load'])]),
        posts.length ? posts.slice(0, 12).map((p0) => {
          const st = p0.expired && p0.status === 'available' ? 'expired' : p0.status; const pm = POST_PILL[st] || [String(st).toUpperCase(), 'var(--lbc-x-ink2,#cbd5e1)'];
          const dec = p0.decision || {}; const wd = p0.withdrawn || {};
          return h('div', { class: 'dw-book', style: 'cursor:default' }, [
            h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('div', { class: 'dw-lane' }, p0.origin + ' → ' + p0.destination), h('span', null, [p0.below_min ? h('span', { class: 'dw-pill', style: 'color:var(--lbc-x-gold,#fbbf24);border-color:currentColor;margin-right:6px', title: p0.below_min_reason || '' }, 'BELOW FLOOR') : null, h('span', { class: 'dw-pill', style: 'color:' + pm[1] + ';border-color:currentColor' }, pm[0])])]),
            h('div', { class: 'dw-muted', style: 'margin-top:4px' }, [money(p0.rate), p0.rpm != null ? '$' + Number(p0.rpm).toFixed(2) + '/mi' : null, p0.miles ? num(p0.miles) + ' mi' : null, p0.equipment, 'PU ' + dwDay(p0.pickup_date), p0.broker, 'found on ' + (p0.board_label || p0.board || '—'), st === 'available' ? '⏳ ' + leftTxt(p0.expires_at) : null, 'posted ' + ago(p0.created_at)].filter(Boolean).join(' · ')),
            // bl_disp_0551 — did the carrier see it, what is missing, and anything LoadBoot told you about it
            (() => { const sn = p0.seen || {}; return h('div', { class: sn.opened_at ? 'dw-ok' : 'dw-info', style: 'margin-top:6px' }, '👁 ' + postSeenLine(p0, (x) => ago(x))); })(),
            // bl_disp_0555 — where the load is and whose move it is (same line the carrier and CC read)
            p0.stage && p0.stage.ball !== 'closed' ? h('div', { class: p0.stage.ball === 'dispatcher' ? 'dw-warn' : 'dw-info', style: 'margin-top:6px' }, '➜ ' + (BALL_LABEL[p0.stage.ball] || p0.stage.ball) + ' · ' + p0.stage.label + (p0.stage.dispatcher_next ? ' — ' + p0.stage.dispatcher_next : '')) : null,
            (() => { const ms = postMissing(p0); const hi = ms.filter((x) => x.level === 'high'); const lo = ms.filter((x) => x.level !== 'high');
              return ms.length ? h('div', { class: hi.length ? 'dw-warn' : 'dw-muted', style: 'margin-top:6px' }, (hi.length ? '⚠ Missing: ' + hi.map((x) => x.label).join(', ') + (lo.length ? ' · also: ' : '') : 'Could add: ') + lo.map((x) => x.label).join(', ')) : null; })(),
            Array.isArray(p0.staff_alerts) && p0.staff_alerts.length ? h('div', { class: 'dw-warn', style: 'margin-top:6px' }, p0.staff_alerts.slice(-2).map((a9) => h('div', null, '🔔 LoadBoot (' + (a9.by || 'staff') + ', ' + ago(a9.at) + '): ' + a9.message))) : null,
            st === 'declined' && dec.reason ? h('div', { class: 'dw-warn', style: 'margin-top:6px' }, 'Carrier declined: ' + dec.reason) : null,
            st === 'carrier_accepted' ? h('div', { class: 'dw-ok', style: 'margin-top:6px' }, 'Carrier said “I’ll take it” — get the rate confirmation from the broker and attach it to the booking.') : null,
            st === 'withdrawn' && wd.reason ? h('div', { class: 'dw-muted', style: 'margin-top:4px' }, 'Withdrawn: ' + wd.reason) : null,
            h('div', { class: 'dw-row', style: 'margin-top:8px' }, [
              st === 'available' ? h('button', { class: 'dw-btn sm', onClick: () => postLoadForm(cur, p0) }, [ic('edit', 14), 'Edit']) : null,
              st === 'available' ? h('button', { class: 'dw-btn sm ghost', onClick: async () => { const v = await ask({ title: 'Withdraw this post?', text: p0.origin + ' → ' + p0.destination + ' comes off the carrier’s board. If they already opened it, they are told.', ok: 'Withdraw', danger: true, fields: [{ key: 'reason', label: 'Reason (the carrier sees it)', type: 'textarea', placeholder: 'e.g. broker covered it elsewhere' }] }); if (!v) return; const r = await dispatcherWithdrawLoad(p0.id, v.reason).catch((e) => ({ error: e.message })); if (r && r.error) { toast(r.error, true); return; } toast('Withdrawn' + (r.carrier_notified ? ' — carrier notified' : '')); paintPosts(); } }, 'Withdraw') : null,
              st === 'available' ? h('button', { class: 'dw-btn sm ghost', title: 'The carrier took it off-platform (phone/WhatsApp) — log the booking with the RC', onClick: () => { logPrefill = Object.assign({}, p0, { truck_id: p0.details && p0.details.truck_id, broker_mc: p0.details && p0.details.broker_mc, broker_rep: p0.details && p0.details.broker_rep, broker_phone: p0.details && p0.details.broker_phone, broker_email: p0.details && p0.details.broker_email, weight_lbs: p0.details && p0.details.weight_lbs }); tab = 'bookings'; render(); openLogForm(null); } }, 'Log booking') : null,
              p0.booking && p0.booking.id ? h('button', { class: 'dw-btn sm', onClick: () => dwGo('bookings', p0.booking.id) }, [ic('doc', 14), p0.booking.status === 'pending_rc' ? 'Attach the RC' : 'Open booking']) : null,
              (st === 'expired' || st === 'declined' || st === 'withdrawn') ? h('button', { class: 'dw-btn sm ghost', onClick: () => postLoadForm(cur, Object.assign({}, p0, { id: null, _repost: true })) }, 'Post again') : null,
            ].filter(Boolean)),
          ]);
        }) : h('div', { class: 'dw-muted' }, 'Nothing posted yet. Found a load on DAT, Truckstop, 123Loadboard, Direct Freight or a broker call? Post it here — it lands on the carrier’s LoadBoot board as “Posted by your dispatcher”, they tap “I’ll take it”, and the booking opens for the RC.'),
      ]));
    }
    function paintRows() {
      const d = data; if (!d || d.error) return;
      const best = (d.best && d.best.loads) || []; const avail = Array.isArray(d.available) ? d.available : []; const reqs = Array.isArray(d.requests) ? d.requests : []; const posts = Array.isArray(d.postings) ? d.postings : [];
      const bestIds = new Set(best.map((x) => x.load));
      const pass = (x) => { const r = Number(x.loaded_rpm || x.rpm || (x.rate && x.miles ? x.rate / x.miles : 0)); if (fMin.value && r && r < Number(fMin.value)) return false; if (fDh.value && x.deadhead_miles != null && Number(x.deadhead_miles) > Number(fDh.value)) return false; if (fEq.value) { const s = JSON.stringify(x).toLowerCase(); if (!s.includes(fEq.value.toLowerCase())) return false; } return true; };
      const req = (loadId, lane) => async () => { const v = await ask({ title: 'Request to book', text: lane + ' — the broker gets a 30-minute booking request under ' + ((cur.carrier && cur.carrier.name) || 'the carrier') + '’s MC.', ok: 'Send request', fields: [{ key: 'note', label: 'Note to the broker (optional)', type: 'textarea', placeholder: 'e.g. can pick up today 14:00, liftgate on board' }] }); if (!v) return; const r = await dispatcherRequestBook(cur.carrier_org_id, loadId, v.note).catch((e) => ({ error: e.message })); if (r && r.error) { toast(r.error, true); return; } if (r && r.availability_warning) toast(r.availability_warning, true); toast('Request sent — the broker has ' + (r.expires_in_minutes || 30) + ' minutes to respond.'); paint(true); };
      const detail = (loadId) => async () => { const box = h('div', { class: 'dw-muted' }, 'Loading…'); modal('Load details', box); const d2 = await dispatcherLoadDetail(cur.carrier_org_id, loadId).catch((e) => ({ error: e.message })); if (!d2 || d2.error) { mount(box, err((d2 && d2.error) || 'Could not load.')); return; } const t = d2.terms || {}; const dx = t.details || {}; mount(box, [h('div', { class: 'dw-lane' }, (d2.origin || '') + ' → ' + (d2.destination || '')), h('div', { class: 'dw-grid', style: 'margin-top:8px' }, [f('Rate', money(d2.rate) + (d2.rpm != null ? ' · $' + Number(d2.rpm).toFixed(2) + '/mi' : '')), f('Miles', d2.miles), f('Equipment', d2.equipment), f('Commodity', d2.commodity), f('Weight', d2.weight), f('Pickup', [d2.pickup_date, t.pickup_window].filter(Boolean).join(' · ')), f('Delivery', [d2.delivery_date, t.delivery_window].filter(Boolean).join(' · ')), f('Scheduling', t.scheduling), f('Reference', t.reference), f('Posted by', d2.posted_by), f('Load size', dx.load_size), f('Pallets', dx.pallets), f('Tarps', dx.tarps), f('Pickup loading', dx.load_method_pickup), f('Delivery unloading', dx.load_method_delivery), f('Pickup hours', dx.dock_hours_pickup), f('Delivery hours', dx.dock_hours_delivery), dx.driver_assist_required ? f('Driver assist', 'REQUIRED') : null, dx.team_required ? f('Drivers', 'TEAM required') : null]), t.instructions ? h('div', { class: 'dw-muted', style: 'margin-top:8px;white-space:pre-wrap' }, t.instructions) : null, h('div', { class: 'dw-info', style: 'margin-top:10px' }, 'Exact addresses, pickup numbers and the executed RC are released the moment the broker accepts the request.'), h('div', { class: 'dw-row', style: 'margin-top:10px' }, [h('button', { class: 'dw-btn', onClick: req(loadId, (d2.origin || '') + ' → ' + (d2.destination || '')) }, 'Request to book')])]); };
      const loadRow = (x, scored) => h('div', { class: 'dw-book', style: 'cursor:default' }, [
        h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('div', { class: 'dw-lane' }, String(x.lane || (x.origin + ' → ' + x.destination)).replace(/[\s,]+$/, '')), scored ? h('span', { class: 'dw-pill', style: 'color:' + (x.score >= 70 ? 'var(--lbc-x-ok,#4ade80)' : x.score >= 45 ? 'var(--lbc-x-gold,#fbbf24)' : 'var(--lbc-x-ink3,#94a3b8)') + ';border-color:currentColor' }, 'FIT ' + x.score + '/100') : (x.direct_to_you ? h('span', { class: 'dw-pill', style: 'color:var(--lbc-x-link,#7cc0ff);border-color:currentColor' }, 'DIRECT OFFER') : null)]),
        h('div', { class: 'dw-muted', style: 'margin-top:4px' }, [x.equipment, x.rate != null ? money(x.rate) : 'rate on request', x.miles ? num(x.miles) + ' mi' : null, (x.loaded_rpm || x.rpm) ? '$' + Number(x.loaded_rpm || x.rpm).toFixed(2) + '/mi' : null, x.deadhead_miles != null ? 'DH ~' + x.deadhead_miles + ' mi' : null, x.all_in_rpm ? 'all-in $' + x.all_in_rpm : null, x.pickup_date ? 'PU ' + x.pickup_date : null, x.broker, x.commodity, x.weight].filter(Boolean).join(' · ')),
        scored && Array.isArray(x.factors) ? h('div', { style: 'margin-top:4px' }, x.factors.map((f0) => h('span', { class: 'dw-chip', title: f0.detail || '' }, f0.factor + ' ' + f0.points + '/' + f0.max))) : null,
        x.requirements ? h('div', { class: 'dw-muted' }, 'Req: ' + x.requirements) : null,
        h('div', { class: 'dw-row', style: 'margin-top:8px' }, [h('button', { class: 'dw-btn sm', onClick: req(x.load || x.id, x.lane || (x.origin + ' → ' + x.destination)) }, 'Request to book'), h('button', { class: 'dw-btn sm ghost', onClick: detail(x.load || x.id) }, 'Details'), x.direct_offer_expired ? h('span', { class: 'dw-muted' }, 'direct offer expired') : null]),
      ]);
      const bestF = best.filter(pass), availF = avail.filter((x) => !bestIds.has(x.id)).filter(pass);
      mount(body, [
        d.best && d.best.assumptions ? h('div', { class: 'dw-muted', style: 'margin-bottom:8px' }, 'Ranking assumes target $' + d.best.assumptions.target_rpm + '/mi, max deadhead ' + d.best.assumptions.max_deadhead + ' mi · location basis: ' + (d.best.last_location_basis || '—') + (d.best.skipped_ineligible ? ' · ' + d.best.skipped_ineligible + ' loads hidden (not eligible for this truck)' : '')) : null,
        h('h3', { style: 'font-size:.9rem;margin:8px 0 4px' }, 'Best fit for this truck (' + bestF.length + (bestF.length !== best.length ? ' of ' + best.length : '') + ')'),
        bestF.length ? bestF.map((x) => loadRow(x, true)) : h('div', { class: 'dw-muted' }, best.length ? 'Nothing passes your filter.' : 'Nothing scores for this truck right now.'),
        h('h3', { style: 'font-size:.9rem;margin:14px 0 4px' }, 'All available (' + availF.length + ')'),
        availF.length ? availF.map((x) => loadRow(x, false)) : h('div', { class: 'dw-muted' }, 'No other loads on the board.'),
        h('h3', { style: 'font-size:.9rem;margin:14px 0 4px' }, 'Booking requests (' + reqs.length + ')'),
        reqs.length ? reqs.map((r) => h('div', { class: 'dw-book', style: 'cursor:default' }, [h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('div', { class: 'dw-lane' }, r.origin + ' → ' + r.destination), h('span', { class: 'dw-pill', style: 'color:' + ({ pending: 'var(--lbc-x-gold,#fbbf24)', approved: 'var(--lbc-x-ok,#4ade80)', declined: 'var(--lbc-x-danger,#f87171)', expired: 'var(--lbc-x-ink3,#94a3b8)', cancelled: 'var(--lbc-x-ink3,#94a3b8)' })[r.status] + ';border-color:currentColor' }, String(r.status).toUpperCase())]), h('div', { class: 'dw-muted' }, [money(r.rate), ' · sent ', when(r.created_at), r.decided_at ? ' · decided ' + when(r.decided_at) : '', r.note ? ' · ' + r.note : ''])])) : h('div', { class: 'dw-muted' }, 'No requests yet.'),
        h('h3', { style: 'font-size:.9rem;margin:14px 0 4px' }, 'Truck postings (' + posts.length + ')'),
        posts.length ? posts.map((p0) => h('div', { class: 'dw-book', style: 'cursor:default' }, [h('div', { class: 'dw-row', style: 'justify-content:space-between' }, [h('div', { class: 'dw-lane' }, (p0.post_kind === 'backhaul' ? 'BACKHAUL · ' : '') + (p0.unit_no ? 'Unit ' + p0.unit_no + ' · ' : '') + (p0.post_kind === 'backhaul' ? 'delivers ' : '') + p0.origin + (p0.origin_zip ? ' ' + p0.origin_zip : '') + (p0.dest_pref ? ' → ' + p0.dest_pref : ' → anywhere')), h('span', { class: 'dw-pill', style: 'color:' + (p0.status === 'active' ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-gold,#fbbf24)') + ';border-color:currentColor' }, String(p0.status).toUpperCase() + ' · ' + (p0.matches || 0) + ' matches')]),
          h('div', { class: 'dw-muted' }, [(p0.equipment || []).join('/'), ' · ', p0.from, ' → ', p0.to, ' · ', p0.radius, ' mi', p0.min_rpm ? ' · min $' + p0.min_rpm + '/mi' : '', p0.notes ? ' · ' + p0.notes : '']),
          // 5 Sep 2026 — daily availability: the carrier must re-confirm every 24h; work only FRESH posts.
          h('div', { class: 'dw-muted', style: 'font-weight:700;color:' + (p0.status === 'paused' ? 'var(--lbc-x-ink3,#94a3b8)' : p0.is_fresh ? 'var(--lbc-x-ok,#4ade80)' : p0.status === 'expired' ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-gold,#fbbf24)') }, p0.status === 'paused' ? '⏸ Carrier marked this truck NOT AVAILABLE — do not source for it.' : p0.is_fresh ? ('● Confirmed by carrier ' + (p0.hours_since_confirm != null ? p0.hours_since_confirm + 'h ago' : 'today') + ' · expires in ' + (p0.hours_left != null ? p0.hours_left + 'h' : '24h') + ' — work this truck') : p0.status === 'expired' ? '⚠ Expired — carrier has not confirmed in 24h. Do not source until they repost.' : '◐ Not confirmed in 24h — ask the carrier to confirm before you work it.'),
          h('div', { class: 'dw-row', style: 'margin-top:6px' }, [
            h('button', { class: 'dw-btn sm ghost', onClick: async () => { const m0 = await dispatcherPostingMatches(cur.carrier_org_id, p0.id).catch((e) => ({ error: e.message })); if (m0 && m0.error) { toast(m0.error, true); return; } const rows = Array.isArray(m0) ? m0 : []; modal('Matches — ' + p0.origin, h('div', null, rows.length ? rows.map((mm) => h('div', { class: 'dw-book', style: 'cursor:default' }, [h('div', { class: 'dw-lane' }, mm.origin + ' → ' + mm.destination), h('div', { class: 'dw-muted' }, [money(mm.rate), mm.miles ? ' · ' + mm.miles + ' mi' : '', ' · ', mm.equipment || '', mm.pickup_date ? ' · PU ' + mm.pickup_date : '', ' · ', mm.basis || '', mm.still_available ? '' : ' · GONE']), mm.still_available ? h('button', { class: 'dw-btn sm', style: 'margin-top:6px', onClick: req(mm.load_id, mm.origin + ' → ' + mm.destination) }, 'Request to book') : null])) : h('div', { class: 'dw-muted' }, 'No matches yet — the matcher runs as brokers post.'))); } }, 'Matches'),
            p0.status === 'active' ? h('button', { class: 'dw-btn sm ghost', onClick: async () => { await dispatcherUpdatePosting(cur.carrier_org_id, p0.id, 'pause'); paint(true); } }, 'Pause') : h('button', { class: 'dw-btn sm ghost', onClick: async () => { await dispatcherUpdatePosting(cur.carrier_org_id, p0.id, 'resume'); paint(true); } }, 'Resume'),
            h('button', { class: 'dw-btn sm ghost', 'aria-label': 'Delete posting', onClick: async () => { if (!(await confirmBox('Delete this posting?', 'Brokers stop seeing the truck immediately.', 'Delete', true))) return; await dispatcherUpdatePosting(cur.carrier_org_id, p0.id, 'delete'); paint(true); } }, ic('x', 14)),
          ])])) : h('div', { class: 'dw-muted' }, 'No active posting. Post the truck so brokers can find it and the matcher can alert you.'),
      ]);
    }
    async function paint(force) {
      mount(body, h('div', { class: 'dw-muted' }, 'Loading the board…'));
      paintPosts();
      let d = boardCache[cur.id]; if (!d || force) { try { d = await dispatcherBoard(cur.carrier_org_id, 20); } catch (e) { d = { error: e.message }; } boardCache[cur.id] = d; }
      data = d;
      if (d.error) { mount(body, err(d.error)); return; }
      paintRows();
    }
    function postForm(a) {
      const ts = (a.trucks || []); if (!ts.length) { toast('No active truck on file for this carrier.', true); return; }
      const t0 = ts[0]; const av = t0.availability || {};
      const tsel = h('select', { class: 'dw-in' }, ts.map((t) => h('option', { value: t.id }, 'Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || ''))));
      const origin = h('input', { class: 'dw-in', placeholder: 'City, ST', value: av.empty_location || [t0.domicile_city, t0.domicile_state].filter(Boolean).join(', ') });
      const dest = h('input', { class: 'dw-in', placeholder: 'e.g. GA / Southeast / anywhere' });
      const from = h('input', { class: 'dw-in', type: 'date', value: av.empty_at ? dateET(new Date(av.empty_at)) : dateET() });
      const to = h('input', { class: 'dw-in', type: 'date', value: av.must_be_home_by ? dateET(new Date(av.must_be_home_by)) : dateET(new Date(Date.now() + 5 * 86400000)) });
      const radius = h('input', { class: 'dw-in', type: 'number', value: t0.max_radius_miles || 300 });
      const minr = h('input', { class: 'dw-in', type: 'number', step: '0.05', value: minFor({ ...t0, _a: a }) != null ? minFor({ ...t0, _a: a }) : '' });
      const notes = h('textarea', { class: 'dw-in', rows: 2, placeholder: 'e.g. liftgate + dock-high, no residential, home by Thursday' }, [t0.liftgate ? 'liftgate' : null, t0.dock_high ? 'dock-high' : null, av.must_be_home_by ? 'home by ' + whenDay(av.must_be_home_by) : null].filter(Boolean).join(', '));
      const e = h('div', { class: 'dw-err' });
      tsel.addEventListener('change', () => { const t = ts.find((x) => x.id === tsel.value) || t0; const av2 = t.availability || {}; origin.value = av2.empty_location || [t.domicile_city, t.domicile_state].filter(Boolean).join(', '); radius.value = t.max_radius_miles || 300; const mn = minFor({ ...t, _a: a }); minr.value = mn != null ? mn : ''; });
      const m = modal('Post the truck on LoadBoot', h('div', null, [h('div', { class: 'dw-muted', style: 'margin-bottom:8px' }, 'Brokers searching LoadBoot see this truck; the matcher alerts you when a fitting load is posted. Auto-request is always OFF for dispatcher postings — you confirm every load. Dates are Eastern.'),
        h('div', { class: 'dw-form' }, [h('label', { class: 'wide' }, ['Truck', tsel]), h('label', null, ['Available at (City, ST) *', origin]), h('label', null, ['Destination preference', dest]), h('label', null, ['From *', from]), h('label', null, ['To *', to]), h('label', null, ['Radius (mi)', radius]), h('label', null, ['Min $/mile', minr]), h('label', { class: 'wide' }, ['Notes for brokers', notes])]), e,
        h('div', { class: 'dw-row', style: 'margin-top:12px' }, [h('button', { class: 'dw-btn', onClick: async (ev) => { ev.target.disabled = true; try { if (!origin.value.trim()) throw new Error('Where is the truck available?'); if (to.value < from.value) throw new Error('"To" is before "From".'); const r = await dispatcherPostTruck(a.carrier_org_id, { truck_id: tsel.value, origin: origin.value, dest_pref: dest.value, available_from: from.value, available_to: to.value, radius_miles: radius.value || null, min_rpm: minr.value || null, notes: notes.value }); if (r && r.error) throw new Error(r.error); m.close(); toast(r && r.availability_warning ? 'Truck posted — ' + r.availability_warning : 'Truck posted', !!(r && r.availability_warning)); paint(true); } catch (x) { e.textContent = x.message; ev.target.disabled = false; } } }, 'Post truck'), h('button', { class: 'dw-btn ghost', onClick: () => m.close() }, 'Cancel')])]));
    }
    // ---- POST A LOAD (bl_disp_0549): one page, grouped like a load-board card. The carrier sees it on THEIR
    // LoadBoot board as "Posted by your dispatcher <name>" with the same card/detail/decision they already know.
    function postLoadForm(a, existing) {
      const ts = (a.trucks || []); const ex = existing || {}; const exd = ex.details || {}; const exa = ex.accessorials || exd.accessorials || {};
      const isEdit = !!ex.id;
      // one form, many carriers: each picked carrier gets its OWN post (only that carrier sees it); edits stay on the one load
      const allA = A(); const multi = !isEdit && allA.length > 1; const nameOf = (x) => (x && x.carrier && x.carrier.name) || 'the carrier';
      const picked = new Set([a.carrier_org_id]); const pickRow = h('div', { class: 'dw-pick' });
      const pickBtn = (label, on, onClick) => h('button', { type: 'button', 'aria-pressed': on ? 'true' : 'false', onClick }, [h('span', { class: 'tick' }, on ? '✓' : ''), label]);
      function paintPick() {
        const all = allA.every((x) => picked.has(x.carrier_org_id));
        mount(pickRow, [allA.length > 2 ? pickBtn('All ' + allA.length + ' carriers', all, () => { allA.forEach((x) => all ? picked.delete(x.carrier_org_id) : picked.add(x.carrier_org_id)); paintPick(); }) : null]
          .concat(allA.map((x) => pickBtn(nameOf(x), picked.has(x.carrier_org_id), () => { if (picked.has(x.carrier_org_id)) picked.delete(x.carrier_org_id); else picked.add(x.carrier_org_id); paintPick(); }))).filter(Boolean));
      }
      if (multi) paintPick();
      const I = (ph, type, extra) => h('input', Object.assign({ class: 'dw-in', placeholder: ph || '', type: type || 'text' }, extra || {}));
      const S = (opts, val) => h('select', { class: 'dw-in' }, opts.map(([v, l]) => h('option', { value: v, selected: String(val == null ? '' : val) === String(v) }, l)));
      const V = (inp, v) => { if (v != null && v !== '') inp.value = String(v); return inp; };
      const sec = (title, kids) => h('div', { style: 'margin:14px 0 4px' }, [h('div', { style: 'font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;color:var(--lbc-x-link,#7cc0ff);font-weight:900;margin-bottom:8px' }, title), h('div', { class: 'dw-form' }, kids)]);
      // source
      const board = S([['', 'Where did you find it? *'], ['dat', 'DAT'], ['truckstop', 'Truckstop'], ['123loadboard', '123Loadboard'], ['direct_freight', 'Direct Freight'], ['broker_direct', 'Broker direct (call / e-mail)'], ['other', 'Other']], ex.board || exd.board || '');
      const bref = V(I('board load ID / reference'), ex.source_reference || exd.board_ref), blink = V(I('link to the posting (optional)', 'url'), exd.source_link);
      // broker
      const known = feed.brokers || [];
      const broker = V(I('company *'), ex.broker || exd.broker), bmc = V(I('MC #'), exd.broker_mc), rep = V(I('rep name'), exd.broker_rep), bphone = V(I('phone', 'tel'), exd.broker_phone), bemail = V(I('email', 'email'), exd.broker_email);
      const dl2 = h('datalist', { id: 'dw-brokers-post' }, known.map((k) => h('option', { value: k.broker }))); broker.setAttribute('list', 'dw-brokers-post');
      broker.addEventListener('change', () => { const k = known.find((x) => x.broker.toLowerCase() === broker.value.trim().toLowerCase()); if (!k) return; if (!bmc.value && k.mc) { bmc.value = k.mc; screen(); } if (!rep.value && k.rep) rep.value = k.rep; if (!bphone.value && k.phone) bphone.value = k.phone; if (!bemail.value && k.email) bemail.value = k.email; });
      const screenBox = h('div', { style: 'display:none' }); let screenRes = (exd.broker_screen && typeof exd.broker_screen === 'object') ? exd.broker_screen : null;
      let confidence = ex.confidence || 'medium';
      async function screen() {
        const mc = bmc.value.replace(/\D/g, ''); if (!mc) { screenBox.style.display = 'none'; return; }
        screenBox.style.display = 'block'; mount(screenBox, h('div', { class: 'dw-muted' }, [ic('search', 14), ' Screening MC ' + mc + ' on FMCSA…']));
        const [lb, live] = await Promise.all([dispatcherBrokerScreen(mc).catch(() => null), fmcsaVerify({ mc }).catch(() => null)]);
        const auth = live && (live.authority || live.status) ? String(live.authority || live.status).toLowerCase() : 'unknown';
        const active = /^(active|authorized|yes|true)$/.test(auth) || live && live.authorityVerified === true && !/not_authorized|out_of_service|inactive/.test(auth);
        const flagged = /not_authorized|out_of_service|inactive|revoked/.test(auth) || (live && live.outOfService === true);
        const since = live && (live.registeredSince || live.registrationDate); let age = null;
        if (since) { const y = (Date.now() - new Date(since).getTime()) / 31557600000; if (isFinite(y) && y >= 0) age = y < 1 ? Math.round(y * 12) + ' months' : Math.round(y * 10) / 10 + ' years'; }
        const scr = lb && lb.screening; const onlb = lb && lb.on_loadboot; const bc = lb && lb.contact;
        screenRes = { mc, authority: flagged ? 'flagged' : active ? 'active' : 'unknown', authority_raw: auth, legal_name: (live && (live.legalName || live.dbaName)) || (scr && scr.legal_name) || null, dot: live && live.dotNumber || null, registered_since: since || null, authority_age: age, broker_authority: live && live.authorityTypes ? !!live.authorityTypes.broker : (scr ? scr.broker_authority : null), out_of_service: !!(live && live.outOfService), source: (live && live.source) || (scr ? 'loadboot-screening' : null), loadboot_tier: onlb && onlb.tier || null, loadboot_screening: scr && scr.outcome || null, checked_at: new Date().toISOString() };
        confidence = flagged ? 'low' : active ? 'high' : 'medium';
        const tone = flagged ? 'dw-warn' : active ? 'dw-ok' : 'dw-info';
        mount(screenBox, h('div', { class: tone }, [
          h('div', { style: 'font-weight:900' }, flagged ? '🚩 Broker authority NOT active — ' + (auth.replace(/_/g, ' ')) + '. You can still post it; the carrier sees this flag.' : active ? '✓ Broker authority active' + (screenRes.broker_authority === false ? ' (carrier authority only — check this is really a broker)' : '') : '◐ Could not confirm the authority live (' + auth.replace(/_/g, ' ') + ') — call the broker and check the MC on FMCSA yourself.'),
          h('div', { class: 'dw-muted', style: 'margin-top:4px' }, [screenRes.legal_name ? screenRes.legal_name : null, screenRes.dot ? 'USDOT ' + screenRes.dot : null, age ? 'authority age ' + age : null, screenRes.broker_authority === true ? 'broker authority on file' : null, onlb ? 'on LoadBoot: ' + (onlb.name || '') + (onlb.tier ? ' (' + onlb.tier + ')' : '') : 'not a LoadBoot brokerage', scr ? 'LoadBoot screening: ' + scr.outcome + (scr.checked_at ? ' ' + ago(scr.checked_at) : '') : null].filter(Boolean).join(' · ')),
          bc ? h('div', { class: 'dw-muted', style: 'margin-top:4px' }, 'Your book: ' + bc.broker + (bc.rep ? ' · ' + bc.rep : '') + (bc.last_outcome ? ' · last ' + bc.last_outcome : '') + (bc.last_contact_at ? ' ' + ago(bc.last_contact_at) : '')) : null,
          live == null && !scr ? h('div', { class: 'dw-muted', style: 'margin-top:4px' }, 'FMCSA live read unavailable right now (insurance on file is not read here — the RC and the broker’s bond are checked by LoadBoot at approval).') : null,
        ]));
        if (bc && !rep.value && bc.rep) rep.value = bc.rep; if (bc && !bphone.value && bc.phone) bphone.value = bc.phone; if (bc && !bemail.value && bc.email) bemail.value = bc.email;
      }
      bmc.addEventListener('blur', screen);
      // lane
      const origin = V(I('City, ST *'), ex.origin || exd.origin), ozip = V(I('ZIP / full address'), exd.origin_zip), dest = V(I('City, ST *'), ex.destination || exd.destination), dzip = V(I('ZIP / full address'), exd.destination_zip);
      const pud = V(I('', 'date'), ex.pickup_date), puw = V(I('e.g. 08:00-14:00 or FCFS'), ex.pickup_window || exd.pickup_window), dld = V(I('', 'date'), ex.delivery_date), dlw = V(I('e.g. by 10:00'), ex.delivery_window || exd.delivery_window);
      const miles = V(I('loaded miles', 'number', { min: '0' }), ex.miles), dh = V(I('deadhead miles', 'number', { min: '0' }), ex.deadhead);
      const est = h('button', { class: 'dw-btn sm ghost', type: 'button', onClick: () => { const rm = roadMiles(origin.value, dest.value); if (rm) { miles.value = rm; calc(); } else toast('Could not estimate — use "City, ST" for both.', true); } }, 'Estimate');
      // freight
      const t0 = ts.find((t) => t.id === (exd.truck_id || '')) || ts[0] || null;
      const tsel = S([['', 'Any truck']].concat(ts.map((t) => [t.id, 'Unit ' + (t.unit_no || '?') + ' · ' + (t.equipment || '')])), exd.truck_id || (t0 && t0.id) || '');
      const eqOpts = Array.from(new Set((multi ? allA.flatMap((x) => x.trucks || []) : ts).map((t) => String(t.equipment || '').trim()).filter(Boolean)));
      const eq = S(eqOpts.map((e0) => [e0, e0]).concat(eqOpts.length ? [] : [['', 'No truck on file']]), ex.equipment || exd.equipment || (t0 && t0.equipment) || eqOpts[0] || '');
      const comm = V(I('commodity'), ex.commodity || exd.commodity), wt = V(I('lbs', 'number', { min: '0' }), exd.weight_lbs || (ex.weight ? String(ex.weight).replace(/\D/g, '') : '')), dimsL = V(I('L in', 'number'), exd.dims && exd.dims.l), dimsW = V(I('W in', 'number'), exd.dims && exd.dims.w), dimsH = V(I('H in', 'number'), exd.dims && exd.dims.h), pieces = V(I('e.g. 4 pallets / 12 pieces'), exd.pieces);
      const ltype = S([['full', 'Full'], ['partial', 'Partial']], exd.load_type || exd.load_size || 'full');
      const haz = h('input', { type: 'checkbox', checked: ex.hazmat || exd.hazmat ? '' : undefined }); const temp = V(I('°F (reefer only)'), exd.temperature);
      const REQ = ['liftgate', 'pallet jack', 'team', 'TWIC', 'tarps', 'straps', 'chains', 'dock-high', 'residential', 'driver assist', 'lumper', 'hazmat endorsement'];
      const reqSet = new Set(Array.isArray(exd.requirements) ? exd.requirements : (ex.requirements ? String(ex.requirements).split(/\s*,\s*/) : []));
      const reqRow = h('div', { class: 'dw-row', style: 'gap:6px' }, REQ.map((r0) => { const b = h('button', { type: 'button', class: 'dw-chip', style: 'cursor:pointer;font:inherit;font-size:.78rem;padding:5px 10px;border-radius:999px;border:1px solid ' + (reqSet.has(r0) ? '#FC5305' : 'var(--dw-line2)') + ';background:' + (reqSet.has(r0) ? 'rgba(252,83,5,.18)' : 'transparent') + ';color:var(--lbc-x-ink,#fff)', onClick: () => { if (reqSet.has(r0)) reqSet.delete(r0); else reqSet.add(r0); b.style.borderColor = reqSet.has(r0) ? '#FC5305' : 'var(--dw-line2)'; b.style.background = reqSet.has(r0) ? 'rgba(252,83,5,.18)' : 'transparent'; } }, r0); return b; }));
      // money
      const rate = V(I('gross line-haul $ *', 'number', { min: '0', step: '0.01' }), ex.rate);
      const rpmBox = h('div', { class: 'dw-muted' }, 'Enter miles + rate to see $/mile.');
      const reasonWrap = h('div', { style: 'display:none;margin-top:8px' }); const reason = h('textarea', { class: 'dw-in', rows: 2, placeholder: 'Why post it anyway? (stored with the load — the carrier and LoadBoot see it)' }, ex.below_min_reason || exd.below_min_reason || '');
      mount(reasonWrap, h('label', { class: 'wide' }, ['Below the carrier’s floor — written reason *', reason]));
      const det = V(I('$/hr', 'number'), exa.detention_per_hr), detFree = V(I('free hrs', 'number'), exa.detention_free_hours), tonu = V(I('$', 'number'), exa.tonu), lay = V(I('$/day', 'number'), exa.layover_per_day);
      const lump = S([['', '—'], ['Reimbursed with receipt', 'Reimbursed with receipt'], ['Paid by broker', 'Paid by broker'], ['Paid by carrier', 'Paid by carrier'], ['No lumper', 'No lumper']], exa.lumper_policy || '');
      const terms = S([['', '—'], ['quick pay', 'Quick pay'], ['net 15', 'Net 15'], ['net 30', 'Net 30'], ['net 45', 'Net 45'], ['net 60', 'Net 60']], exa.payment_terms || ''); const qp = V(I('quick-pay terms, e.g. 3% / 2 days'), exa.quick_pay);
      const fact = h('input', { type: 'checkbox', checked: exa.factoring_ok ? '' : undefined });
      // notes + expiry
      const notes = h('textarea', { class: 'dw-in', rows: 3, placeholder: 'What the carrier should know — dock hours, why it fits, anything the broker said' }, ex.notes || exd.notes || '');
      const EXP = [['0.5', '30 minutes'], ['1', '1 hour'], ['2', '2 hours (default)'], ['4', '4 hours'], ['8', '8 hours'], ['24', '24 hours']];
      const expSel = S(EXP, isEdit ? '' : (exd.expiry_hours || '2')); if (isEdit) expSel.insertBefore(h('option', { value: '', selected: '' }, 'keep current expiry'), expSel.firstChild);
      const minFor9 = () => { const t = ts.find((x) => x.id === tsel.value); return minFor(t ? { ...t, _a: a } : { _a: a }); };
      const calc = () => { const m = Number(miles.value), g = Number(rate.value), d0 = Number(dh.value) || 0; const min = minFor9();
        if (m > 0 && g > 0) { const r = g / m; const below = min != null && r < min; rpmBox.className = below ? 'dw-warn' : 'dw-ok'; rpmBox.textContent = '$' + r.toFixed(2) + ' per loaded mile' + (d0 > 0 ? ' · $' + (g / (m + d0)).toFixed(2) + '/mi all-in with ' + d0 + ' mi deadhead' : '') + (min != null ? (below ? ' — BELOW the floor of $' + min.toFixed(2) + '/mi: a written reason is required.' : ' — above the $' + min.toFixed(2) + ' floor') : ''); reasonWrap.style.display = below ? 'block' : 'none'; }
        else { rpmBox.className = 'dw-muted'; rpmBox.textContent = 'Enter miles + rate to see $/mile.'; reasonWrap.style.display = 'none'; } };
      [miles, rate, dh].forEach((x) => x.addEventListener('input', calc)); tsel.addEventListener('change', () => { const t = ts.find((x) => x.id === tsel.value); if (t && t.equipment) eq.value = t.equipment; autoDh(); calc(); });
      const autoDh = () => { if (dh.value) return; const t = ts.find((x) => x.id === tsel.value) || t0; const av = t && t.availability; const from = (av && av.empty_location) || (t && [t.domicile_city, t.domicile_state].filter(Boolean).join(', ')); if (!from || !origin.value) return; const rm = roadMiles(from, origin.value); if (rm) dh.value = rm; };
      origin.addEventListener('blur', () => { autoDh(); if (!miles.value && dest.value) { const rm = roadMiles(origin.value, dest.value); if (rm) miles.value = rm; } calc(); });
      dest.addEventListener('blur', () => { if (!miles.value && origin.value) { const rm = roadMiles(origin.value, dest.value); if (rm) miles.value = rm; } calc(); });
      if (screenRes && bmc.value) { screenBox.style.display = 'block'; mount(screenBox, h('div', { class: screenRes.authority === 'flagged' ? 'dw-warn' : screenRes.authority === 'active' ? 'dw-ok' : 'dw-info' }, 'Broker screen from the original post: ' + (screenRes.authority || 'unknown') + (screenRes.legal_name ? ' · ' + screenRes.legal_name : '') + ' — re-check by leaving the MC field.')); }
      const e = h('div', { class: 'dw-err' });
      const m = modal(isEdit ? 'Edit the posted load' : multi ? 'Post a load' : 'Post a load for ' + nameOf(a), h('div', null, [
        multi ? sec('Post for', [h('div', { class: 'wide' }, [pickRow, h('div', { class: 'dw-muted', style: 'margin-top:8px' }, 'Pick one or more carriers. Each one gets its own separate post on its own board — no carrier sees another’s. A carrier whose fleet cannot haul the equipment, or whose floor is above the rate without a reason, is skipped and named.')])]) : null,
        h('div', { class: 'dw-info', style: 'margin-bottom:6px' }, 'One page — the truck is empty, so no wizard. The load appears on ' + ((a.carrier && a.carrier.name) || 'the carrier') + '’s LoadBoot board as “Posted by your dispatcher”, only to them. They tap “I’ll take it” or Decline; on yes, a booking opens under Bookings for the rate confirmation and LoadBoot approves from the RC as always. Dates are Eastern.'),
        dl2,
        sec('Source', [h('label', null, ['Board *', board]), h('label', null, ['Board load ID / reference', bref]), h('label', null, ['Link', blink]), h('div', { class: 'wide dw-muted' }, '🔒 For the LoadBoot record — the carrier sees the board load ID and link only after they accept.')]),
        sec('Broker', [h('label', null, ['Company *', broker]), h('label', null, ['MC # (screened on blur)', bmc]), h('label', null, ['Rep', rep]), h('label', null, ['Phone', bphone]), h('label', null, ['Email', bemail]), h('div', { class: 'wide dw-muted' }, '🔒 The carrier sees the company and MC now; rep, phone and email only after they accept.'), h('div', { class: 'wide' }, screenBox)]),
        sec('Lane', [h('label', null, ['Origin *', origin]), h('label', null, ['Origin ZIP / address', ozip]), h('label', null, ['Destination *', dest]), h('label', null, ['Destination ZIP / address', dzip]), h('label', null, ['Pickup date *', pud]), h('label', null, ['Pickup window', puw]), h('label', null, ['Delivery date', dld]), h('label', null, ['Delivery window', dlw]), h('label', null, ['Loaded miles', h('div', { class: 'dw-row', style: 'flex-wrap:nowrap' }, [miles, est])]), h('label', null, ['Deadhead from the truck (auto)', dh])]),
        sec('Freight', [h('label', null, [multi ? 'Truck (' + nameOf(a) + ')' : 'Truck', tsel]), h('label', null, ['Equipment * (must be in the fleet)', eq]), h('label', null, ['Commodity', comm]), h('label', null, ['Weight (lbs)', wt]), h('label', null, ['Dims L × W × H (in)', h('div', { class: 'dw-row', style: 'flex-wrap:nowrap' }, [dimsL, dimsW, dimsH])]), h('label', null, ['Pieces / pallets', pieces]), h('label', null, ['Load type', ltype]), h('label', { style: 'flex-direction:row;align-items:center;gap:8px' }, [haz, 'Hazmat']), h('label', null, ['Reefer temp', temp]), h('label', { class: 'wide' }, ['Special requirements', reqRow])]),
        sec('Money', [h('label', null, ['Rate — gross line-haul $ *', rate]), h('div', { class: 'wide' }, rpmBox), h('div', { class: 'wide' }, reasonWrap), h('label', null, ['Detention $/hr', det]), h('label', null, ['after (free hours)', detFree]), h('label', null, ['TONU $', tonu]), h('label', null, ['Layover $/day', lay]), h('label', null, ['Lumper', lump]), h('label', null, ['Payment terms', terms]), h('label', null, ['Quick pay', qp]), h('label', { style: 'flex-direction:row;align-items:center;gap:8px' }, [fact, 'Factoring OK'])]),
        sec('Notes to the carrier', [h('label', { class: 'wide' }, ['Notes', notes]), h('label', null, ['Expires in', expSel])]),
        e,
        h('div', { class: 'dw-row', style: 'margin-top:14px' }, [h('button', { class: 'dw-btn', onClick: async (ev) => { ev.target.disabled = true; try {
          if (!board.value) throw new Error('Pick the board you found this load on.');
          if (!origin.value.trim() || !dest.value.trim()) throw new Error('Origin and destination are required.');
          if (!cityST(origin.value)) throw new Error('Origin must be City, ST — e.g. Dallas, TX.');
          if (!cityST(dest.value)) throw new Error('Destination must be City, ST — e.g. Houston, TX.');
          origin.value = cityST(origin.value); dest.value = cityST(dest.value);
          if (!(Number(miles.value) >= 1 && Number(miles.value) <= 4000)) throw new Error('Loaded miles are required (1–4,000) — tap Estimate if you do not have them.');
          if (!broker.value.trim()) throw new Error('Broker company is required — the carrier has to know who pays.');
          if (!pud.value) throw new Error('Pickup date is required.');
          if (!(Number(rate.value) > 0)) throw new Error('Rate is required.');
          if (!eq.value) throw new Error('Equipment is required — add a truck to the carrier first.');
          const acc = { detention_per_hr: det.value || null, detention_free_hours: detFree.value || null, tonu: tonu.value || null, layover_per_day: lay.value || null, lumper_policy: lump.value || null, payment_terms: terms.value || null, quick_pay: qp.value || null, factoring_ok: !!fact.checked };
          Object.keys(acc).forEach((k) => { if (acc[k] == null || acc[k] === '') delete acc[k]; });
          const p = { board: board.value, board_ref: bref.value.trim() || null, source_reference: bref.value.trim() || null, source_link: blink.value.trim() || null,
            broker: broker.value.trim(), broker_mc: bmc.value.trim() || null, broker_rep: rep.value.trim() || null, broker_phone: bphone.value.trim() || null, broker_email: bemail.value.trim() || null,
            origin: origin.value.trim(), origin_zip: ozip.value.trim() || null, destination: dest.value.trim(), destination_zip: dzip.value.trim() || null,
            pickup_date: pud.value, pickup_window: puw.value.trim() || null, delivery_date: dld.value || null, delivery_window: dlw.value.trim() || null,
            miles: miles.value || null, deadhead: dh.value || null, truck_id: tsel.value || null, equipment: eq.value, commodity: comm.value.trim() || null, weight_lbs: wt.value || null,
            dims: (dimsL.value || dimsW.value || dimsH.value) ? { l: dimsL.value || null, w: dimsW.value || null, h: dimsH.value || null } : null, pieces: pieces.value.trim() || null, load_type: ltype.value,
            hazmat: !!haz.checked, temperature: temp.value.trim() || null, requirements: Array.from(reqSet), rate: rate.value, accessorials: acc,
            notes: notes.value.trim() || null, confidence, broker_screen: screenRes || {}, below_min_reason: reason.value.trim() || null };
          if (expSel.value) p.expiry_hours = expSel.value;
          if (isEdit) {
            const r = await dispatcherUpdateLoad(ex.id, p);
            if (r && r.error) { if (r.below_min) { reasonWrap.style.display = 'block'; reason.focus(); } throw new Error(r.error); }
            m.close(); toast('Post updated — the carrier sees the new version');
            try { dwLive.send('status_change', { load: r.id }); } catch (_) {}
            paintPosts(); return;
          }
          const targets = allA.filter((x) => picked.has(x.carrier_org_id)); if (!targets.length) targets.push(a);
          if (multi && !allA.some((x) => picked.has(x.carrier_org_id))) throw new Error('Pick at least one carrier.');
          const done = [], bad = []; let flagged = false;
          for (const x of targets) {   // one post per carrier; the truck belongs to the carrier the form opened on
            const r = await dispatcherPostLoad(x.carrier_org_id, x.carrier_org_id === a.carrier_org_id ? p : Object.assign({}, p, { truck_id: null })).catch((err) => ({ error: err.message }));
            if (r && r.availability_warning) toast(r.availability_warning, true);   // bl_disp_0555 (warn mode: posted, but the carrier has no fresh post)
            if (r && r.error) { bad.push([x, r]); continue; }
            done.push(x); picked.delete(x.carrier_org_id); if (r.below_min) flagged = true;
            try { dwLive.send('status_change', { load: r.id }); } catch (_) {}
          }
          if (done.length) paintPosts();
          if (bad.length) {
            if (multi) paintPick();
            if (bad.some(([, r]) => r.below_min)) { reasonWrap.style.display = 'block'; reason.focus(); }
            throw new Error(multi ? (done.length ? 'Posted for ' + done.map(nameOf).join(', ') + '. ' : '') + 'Not posted — ' + bad.map(([x, r]) => nameOf(x) + ': ' + r.error).join(' · ') : bad[0][1].error);
          }
          m.close(); toast(done.length > 1 ? 'Posted — ' + done.length + ' separate posts, one on each carrier’s board' + (flagged ? ' (some flagged below floor)' : '') : 'Posted — it is on ' + nameOf(done[0]) + '’s board now' + (flagged ? ' (flagged below floor)' : ''));
        } catch (x) { e.textContent = x.message; ev.target.disabled = false; } } }, isEdit ? 'Save changes' : multi ? 'Post to each selected carrier' : 'Post to the carrier’s board'), h('button', { class: 'dw-btn ghost', onClick: () => m.close() }, 'Cancel')]),
      ]));
      setTimeout(calc, 0);
    }
    if (openAction === 'post-load') { openAction = null; setTimeout(() => postLoadForm(cur, null), 0); }
    paint();
    return wrap;
  }

  // ---- KPIS (computed server-side from bookings + events — nothing hand-typed)
  function vKpis() {
    const wrap = h('div'); const p = feed.profile || {};
    const trialDays = p.trial_start && p.trial_end ? Math.max(1, Math.ceil((new Date(p.trial_end) - new Date(p.trial_start)) / 86400000) + 1) : null;
    let days = trialDays && p.status === 'trial' ? trialDays : 30;
    const body = h('div', { class: 'dw-muted' }, 'Loading…');
    const opts = [[7, 'Last 7 days'], trialDays ? [trialDays, 'Trial window (' + dwDay(p.trial_start) + ' → ' + dwDay(p.trial_end) + ')'] : null, [30, 'Last 30 days'], [90, 'Last 90 days']].filter(Boolean);
    const sel = h('select', { class: 'dw-in', style: 'width:auto', 'aria-label': 'Period', onChange: () => { days = Number(sel.value); paint(); } }, opts.map(([v, l]) => h('option', { value: v, selected: v === days }, l)));
    async function paint() {
      let k; try { k = await dispatcherMyKpis(days); } catch (e) { mount(body, err(e.message)); return; }
      if (k.error) { mount(body, err(k.error)); return; }
      const tile = (l, v, hint, good) => h('div', { class: 'dw-kpi', title: hint || '', style: good === false ? 'border-color:rgba(252,83,5,.5)' : good === true ? 'border-color:rgba(74,222,128,.5)' : '' }, [h('b', null, v == null ? '—' : String(v)), h('span', null, l)]);
      mount(body, [h('div', { class: 'dw-kpis' }, [
        tile('Bookings', k.bookings), tile('Delivered', k.delivered), tile('Cancelled / rejected', k.cancelled, '', k.cancelled != null ? Number(k.cancelled) === 0 : null), tile('Loads / week / truck', k.loads_per_week_per_truck, 'target ≥ 3', k.loads_per_week_per_truck != null ? Number(k.loads_per_week_per_truck) >= 3 : null),
        tile('Gross booked', money(k.gross)), tile('Gross / truck / week', money(k.gross_per_truck_week)), tile('Avg $/mile', k.avg_rpm != null ? '$' + Number(k.avg_rpm).toFixed(2) : null),
        tile('Deadhead', k.deadhead_pct != null ? k.deadhead_pct + '%' : null, 'deadhead miles as a share of all miles — lower is better', k.deadhead_pct != null ? Number(k.deadhead_pct) <= 15 : null),
        tile('On-time delivery', k.on_time_pct != null ? k.on_time_pct + '%' : null, 'delivered within 30 min of the appointment', k.on_time_pct != null ? Number(k.on_time_pct) >= 95 : null),
        tile('Check calls / load', k.check_calls_per_load, 'logged check calls per dispatched load — target ≥ 2', k.check_calls_per_load != null ? Number(k.check_calls_per_load) >= 2 : null),
        tile('RC attached', k.rc_attach_rate != null ? k.rc_attach_rate + '%' : null, 'bookings with a rate confirmation on file — target 100%', k.rc_attach_rate != null ? Number(k.rc_attach_rate) >= 100 : null),
        tile('RC turnaround', k.rc_turnaround_h != null ? k.rc_turnaround_h + ' h' : null, 'hours from logging a booking to attaching its RC'),
        tile('Below-floor bookings', k.below_min_share != null ? k.below_min_share + '%' : null, 'share of bookings under the carrier’s floor rate'),
        tile('Brokers used', k.brokers_used), tile('Trucks', k.trucks),
      ]), h('div', { class: 'dw-muted', style: 'line-height:1.8' }, [
        h('div', null, 'These are the numbers LoadBoot looks at when the trial ends and when pay is reviewed. They are computed from what you log — so log everything.'),
        h('div', null, 'Good trial: ≥ 3 loads/week per truck, avg $/mile above the floor, 100% RC attached, ≥ 2 check calls per load, deadhead under 15%, 0 cancellations caused by dispatch.'),
      ])]);
    }
    paint();
    mount(wrap, h('div', { class: 'dw-card' }, [h('h3', null, [h('span', null, [ic('chart'), ' My KPIs']), sel]), body]));
    return wrap;
  }

  // ---- PACKET (the four broker-setup documents — never bank details)
  function vPacket() {
    const as = A(); if (!as.length) return h('div', { class: 'dw-card' }, [h('h3', null, 'Carrier packet'), h('div', { class: 'dw-muted' }, 'No carrier assigned yet.')]);
    const LABEL = { authority: 'Operating authority (MC certificate)', insurance: 'Certificate of insurance (COI)', w9: 'W-9', noa: 'Notice of assignment (factoring)' };
    const ORDER = ['authority', 'insurance', 'w9', 'noa'];
    return h('div', null, as.map((a) => { const c = a.carrier || {}; const docs = (a.documents || []).slice().sort((x, y) => ORDER.indexOf(x.type) - ORDER.indexOf(y.type));
      const have = new Set(docs.map((d) => d.type)); const missing = ORDER.filter((k) => !have.has(k) && (k !== 'noa' || c.factoring_company));
      const summary = [c.name, c.mc ? 'MC ' + c.mc : null, c.dot ? 'USDOT ' + c.dot : null, c.contact_name, c.phone, c.email, c.home_base, c.factoring_company ? 'Factoring: ' + c.factoring_company + ' (NOA on file — pay the factor)' : 'Direct pay — payment details come from LoadBoot, not from dispatch'].filter(Boolean).join('\n');
      return h('div', { class: 'dw-card' }, [h('h3', null, [h('span', null, [ic('paperclip'), ' ' + (c.name || 'Carrier') + ' — broker setup packet']), h('button', { class: 'dw-btn sm ghost', onClick: async () => { try { await navigator.clipboard.writeText(summary); toast('Carrier details copied'); } catch (_) {} } }, [ic('copy', 14), 'Copy carrier details'])]),
        h('pre', { class: 'dw-muted', style: 'white-space:pre-wrap;font-family:inherit;margin:0 0 10px' }, summary),
        h('div', { class: 'dw-muted', style: 'margin-bottom:8px' }, 'Approved documents on file. Open → download → attach to the broker’s carrier-setup email. Never edit them. Bank letters, voided checks and insurance changes are never yours to send — those requests go to LoadBoot.'),
        docs.length ? h('div', null, docs.map((d) => h('div', { class: 'dw-row', style: 'justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--dw-line)' }, [h('div', null, [h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, LABEL[d.type] || d.type), h('div', { class: 'dw-muted' }, (d.file_name || '') + ' · ' + when(d.created_at))]), h('button', { class: 'dw-btn sm', onClick: async (ev) => { try { const u = await signedDocumentUrl(d.file_path, 600); window.open(u, '_blank'); } catch (x) { ev.target.textContent = 'No access — ask LoadBoot'; } } }, 'Open')]))) : h('div', { class: 'dw-warn' }, 'No approved documents yet — ask LoadBoot to send you the packet.'),
        missing.length ? h('div', { class: 'dw-warn', style: 'margin-top:8px' }, 'Missing from the packet: ' + missing.map((k) => LABEL[k]).join(', ') + ' — tell LoadBoot before a broker asks.') : null,
      ]); }));
  }

  await load();
  dwReadHash();                                    // an e-mail / notification link lands on the exact card
  return { reload: load, setTab: (t) => { tab = t; try { dwLive.setTab(t); } catch (_) {} render(); }, open: dwGo, live: dwLive };
}

export default mountDispatcherWorkspace;
