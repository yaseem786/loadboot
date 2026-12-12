// dispatcher-360.js — the Dispatcher 360 PAGE (bl_disp_0317, 17 Sep 2026).
//
// Yaseen: "jo drawer open hota hai dispatcher pe click karne pe … driver ki jagah agar 360 page open ho
// dispatcher ka, premium advance, proper function bhi kar sake." The drawer in dispatchers.js is retired;
// every dispatcher now opens at  #/dispatcher?id=<user_id>&tab=<overview|test|carriers|performance|loads|money|messages|timeline|documents>
// and every card carries the deep link it would open, so a notification, a board card or a queue row
// lands on the exact thing.
//
// Honesty rules baked in: every number is computed from RPC data (nothing hand-typed); readiness shows
// its own formula; a value we do not have renders as "—" with the reason, never a placeholder.
//
// ctx contract: renderDispatcher360(host, query)   — query: URLSearchParams (id, tab, booking)
import { el, mount } from '../../shared/ui/dom.js';
import { threadChat } from '../../shared/thread-chat.js';   // bl_ui_0502
import { icon } from '../../shared/ui/icons.js';
import { money, fmtDate, fmtDateTime, askReason, askConfirm, openDrawer } from '../../shared/ui/components.js';
import { ccDispatcher360, ccDispatcherDecide, ccDispatcherAssign, ccDispatcherSop, ccDispatcherUnassign, ccDispatcherUnreachableClear, ccDispatcherResign,
         getCarriersDirectory, ccCarrierPrefs, ccDispatcherSetTerms, ccDispatcherBookings, ccDispatcherBookingDecide,
         ccDispatcherCommissionStatus, ccDispatcherCommissionList, ccDispatcherCommissionPay, ccDispatcherResendIntro, ccDispatcherContactRelease,
         ccDispatcherTestInvite, ccDispatcherTestReview, dispatcherThreadList, dispatcherThreadSend, dispatcherThreadMarkRead,
         ccDispatcherKpis, ccDispatcherActivity } from '../../shared/api.js';
import { humanizeError, toast } from '../../shared/errors.js';
import { ccDispatcherSetRejectReasons, ccDispatcherChoices, ccDispatcherChoiceDecide } from '../../shared/api.js';   // bl_disp_0442 — carrier choices
import { fieldSourcesPanel } from './fieldSources.js';   // bl_disp_0459 — who set each carrier field
import { ccDispDeskConfig, ccDispDeskConfigSet, ccDispCallReasons, ccDispCallReasonSet } from '../../shared/api.js';   // bl_disp_0555 — availability gate + call rule
import { STANDING_RULES, introLastText } from '../../shared/dispatcher-rules.js';
import { ccDispatcherIdentity, ccDispatcherDuplicateResolve, ccDispatcherUnblock } from '../../shared/api.js';   // bl_disp_0602 — duplicate applications
import { ccDispatcherPhone, ccDispatcherPhoneVerify, ccDispatcherPhoneConfig } from '../../shared/api.js';   // bl_disp_0610 — WhatsApp phone verification
import { ccDispatcherReports, ccDispatcherReportDecide } from '../../shared/api.js';   // bl_disp_0443 — carrier reports → permanent block
import { ccDispatcherTrialReports, ccDispatcherTrialAck } from '../../shared/api.js';   // bl_disp_0485 — trial daily report history + feedback
import { REASONS, BOARD_RULE, noteContradictsBoardRule } from '../../agent/dispatcher-gaps.js';
import { signedDocumentUrl } from '../../shared/storage.js';
import { renderTestPanel } from './dispatcher-test.js';
import { can } from '../../shared/permissions.js';   // bl_sec_0509 — dispatch.view opens this page read-only
import { dispatcherPostsPanel } from './dispatcherPosts.js';   // bl_disp_0551
import { feedbackReply } from './feedbackReply.js';
import { feedbackReplyHistory } from './feedbackReplyHistory.js';

const ET = 'America/New_York';
const et = (v) => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleString('en-US', { timeZone: ET, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'; };
// A bare YYYY-MM-DD (trial_start/trial_end are Postgres `date`) carries NO time zone, and new Date()
// reads it as UTC midnight. West of UTC that is the PREVIOUS local day, which made dates render a day
// early AND made getDay() test the wrong weekday — the trial window counted 8 working days instead of 9.
// dAt() builds those as a local date; full timestamps still go through Date() untouched.
const dAt = (v) => { const m = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v); };
const dShort = (v) => { if (!v) return '—'; const d = dAt(v);
  return isNaN(d) ? String(v) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const ago = (v) => { if (!v) return '—'; const s = Math.max(0, (Date.now() - new Date(v).getTime()) / 1000); if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago'; };
const daysBetween = (a, b) => Math.round((dAt(b) - dAt(a)) / 86400000);
const workingDays = (a, b) => { let n = 0; const x = dAt(a); const e = dAt(b); while (x <= e) { const d = x.getDay(); if (d !== 0 && d !== 6) n++; x.setDate(x.getDate() + 1); } return n; };
const initials = (n) => { const p = String(n || '').trim().split(/\s+/).filter(Boolean).slice(0, 2); return p.length ? p.map((w) => w[0]).join('').toUpperCase() : '?'; };
const hue = (k) => { let h = 0; const s = String(k || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return ['#7c3aed', '#0e7490', '#b45309', '#0f766e', '#9333ea', '#1d4ed8'][h % 6]; };
export const CHOICE_MK = { exact: ['EXACT MATCH', 'green'], partial: ['PARTIAL MATCH', 'amber'], related: ['RELATED CLASS', 'blue'], unknown: ['EQUIPMENT NOT ON FILE', 'violet'], none: ['OUTSIDE STATED EQUIPMENT', 'red'] };   // bl_disp_0442 · exported for CC → Carrier choices (bl_disp_0481)
const STL = { applied: ['Applied', 'violet'], screening: ['Screening', 'amber'], skills_test: ['Skills test', 'amber'], trial: ['Trial', 'blue'], verified: ['Verified', 'green'], active: ['Active', 'green'], suspended: ['Suspended', 'red'], rejected: ['Rejected', 'red'], withdrawn: ['Withdrawn', 'violet'], resigned: ['Resigned', 'violet'] };
const pill = (txt, tone, ic) => el('span', { class: 'd3-pill ' + (tone || '') }, [ic ? icon(ic, 12) : '', txt]);
const stPill = (st) => { const m = STL[st] || [st || '—', '']; return pill(m[0], m[1]); };
// deep-link chip: the href is the full route, the label is the short form (#/dispatcher/…/money)
const lnk = (href, label) => el('a', { class: 'd3-lnk', href, title: href }, [icon('link', 12), label || href.replace(/^#\/dispatcher\?id=[^&]+&tab=/, '#/dispatcher/…/').replace(/^#/, '')]);
const kbd = (k) => el('kbd', null, k);
const btn = (label, onClick, tone, ic, extra) => el('button', Object.assign({ class: 'd3-btn ' + (tone || '') + (label ? '' : ' ic'), type: 'button', onClick }, extra || {}), [ic ? icon(ic, 15) : '', label]);
const addWorkingDays = (d, n) => { const x = dAt(d); let c = 0;
  while (c < n) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0 && x.getDay() !== 6) c++; }
  return [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join('-'); };

function style() {
  if (document.getElementById('d360-css')) return;
  const s = document.createElement('style'); s.id = 'd360-css';
  s.textContent = `
/* openDrawer() appends to document.body, OUTSIDE .d3 — without this the drawer's
   .d3-btn.p had an unresolved var(--b): transparent background + white text = invisible button. */
.d3,#cc-drawer-root{--n:var(--lb-navy,#10223B);--b:var(--lb-blue,#0883F7);--o:var(--lb-orange,#FC5305);--ink:#0b1626;--ink2:#334155;--mut:#6b7a90;--faint:#9aa8ba;--line:#e6eaf0;--line2:#eef1f5;--bg:#f6f8fb;--ok:#16a34a;--warn:#d97706;--bad:#dc2626;--vio:#7c3aed}
.d3{margin:-18px -22px 0;color:var(--ink);font-family:var(--lb-font,Inter,system-ui,sans-serif);font-size:13.5px;line-height:1.5}
.d3 h1,.d3 h2,.d3 h3{margin:0;font-family:var(--lb-head,var(--lb-font,inherit));font-weight:800;letter-spacing:-.02em}
.d3 a{color:inherit;text-decoration:none}
.d3 .cc-ico{display:inline-flex;vertical-align:-3px;flex:none}
.d3 kbd{font:600 10.5px ui-monospace,monospace;background:#fff;border:1px solid var(--line);border-radius:5px;padding:1px 6px;color:var(--mut)}
.d3-top{height:52px;background:#fff;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:10px;padding:0 22px}
.d3-crumb{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:var(--mut);min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.d3-crumb b{color:var(--ink)}.d3-crumb .cc-ico{color:var(--faint)}
.d3-url{margin-left:12px;display:flex;align-items:center;gap:7px;background:var(--bg);border:1px solid var(--line);border-radius:9px;padding:5px 10px;font:600 11.5px ui-monospace,monospace;color:var(--mut);cursor:pointer}
.d3-url em{font-style:normal;color:var(--b)}.d3-url .cc-ico{color:var(--faint)}
.d3-top .sp{margin-left:auto;display:flex;gap:8px;align-items:center}
.d3-ro{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;background:#fff4e2;color:#b86e00;font-size:12px;font-weight:700}
.d3-hero{background:linear-gradient(120deg,#0b1a2e 0%,#10223B 50%,#152d4c 100%);color:#fff;padding:20px 22px 0;position:relative;overflow:hidden}
.d3-hero:after{content:"";position:absolute;right:-120px;top:-160px;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle,rgba(8,131,247,.26),transparent 60%);pointer-events:none}
.d3-hrow{display:flex;gap:18px;align-items:flex-start;position:relative;z-index:2}
.d3-ava{width:68px;height:68px;border-radius:20px;display:grid;place-items:center;font:800 23px var(--lb-head,inherit);color:#fff;flex:none;position:relative;box-shadow:0 14px 30px -12px rgba(8,131,247,.9)}
.d3-ava i{position:absolute;right:-4px;bottom:-4px;width:20px;height:20px;border-radius:50%;border:3px solid #10223B;background:#94a3b8}
.d3-ava i.on{background:#16a34a}
.d3-hname{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.d3-hname h1{font-size:25px;color:#fff}
.d3-hsub{color:#9db3cf;font-size:12.5px;margin-top:6px;display:flex;gap:14px;flex-wrap:wrap;align-items:center}
.d3-hsub span{display:inline-flex;gap:5px;align-items:center}.d3-hsub .cc-ico{color:#5f7a9c}
.d3-hstats{display:flex;margin-top:16px;border:1px solid rgba(255,255,255,.1);border-radius:12px;background:rgba(255,255,255,.04);overflow:hidden}
.d3-hstats a{padding:9px 16px;border-right:1px solid rgba(255,255,255,.08);display:block;cursor:pointer}.d3-hstats a:last-child{border-right:0}
.d3-hstats b{display:block;font:800 18px/1.1 var(--lb-head,inherit);color:#fff;font-variant-numeric:tabular-nums}
.d3-hstats span{font-size:10.3px;letter-spacing:.07em;text-transform:uppercase;color:#7f95b3;font-weight:800;display:flex;gap:4px;align-items:center}
.d3-hact{margin-left:auto;display:flex;gap:18px;align-items:center}
.d3-ring{position:relative;width:92px;height:92px;flex:none}
.d3-ring b{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font:800 24px/1 var(--lb-head,inherit);color:#fff}
.d3-ring b em{font-style:normal;font-size:7.5px;letter-spacing:.09em;color:#8fa6c2;margin-top:4px;font-weight:800}
.d3-hbtns{display:flex;flex-direction:column;gap:8px}
.d3-rail{display:flex;margin:18px -22px 0;padding:0 22px;background:rgba(255,255,255,.035);border-top:1px solid rgba(255,255,255,.08);position:relative;z-index:2}
.d3-st{flex:1;padding:12px 0 13px;position:relative;display:flex;gap:9px;align-items:flex-start}
.d3-st .d{width:24px;height:24px;border-radius:8px;background:rgba(22,163,74,.2);color:#4ade80;display:grid;place-items:center;flex:none}
.d3-st.now .d{background:var(--o);color:#fff;box-shadow:0 0 0 4px rgba(252,83,5,.22)}
.d3-st.todo .d{background:rgba(255,255,255,.07);color:#5f7a9c}
.d3-st.bad .d{background:rgba(220,38,38,.25);color:#fca5a5}
.d3-st:before{content:"";position:absolute;left:30px;right:10px;top:23px;height:2px;background:#22385a;z-index:-1}
.d3-st:last-child:before{display:none}.d3-st.done:before{background:rgba(22,163,74,.5)}
.d3-st b{display:block;font-size:12.3px;color:#fff}.d3-st.todo b{color:#7f95b3}
.d3-st span{font-size:10.8px;color:#7f95b3;font-weight:600}
.d3-tabs{display:flex;gap:2px;border-bottom:1px solid var(--line);background:#fff;padding:0 22px;position:sticky;top:0;z-index:10;overflow-x:auto;white-space:nowrap;scrollbar-width:none}
.d3-tabs::-webkit-scrollbar{display:none}
.d3-tabs a{display:flex;align-items:center;gap:7px;padding:13px 11px;font-weight:700;font-size:13px;color:var(--mut);border-bottom:2.5px solid transparent;margin-bottom:-1px;flex:none;cursor:pointer}
.d3-tabs a .cc-ico{color:var(--faint)}.d3-tabs a.on{color:var(--n);border-color:var(--b)}.d3-tabs a.on .cc-ico{color:var(--b)}
.d3-tabs a i{font-style:normal;background:#eef2f7;border-radius:999px;padding:1px 7px;font-size:10.5px;color:#475569;font-weight:800}
.d3-tabs a i.hot{background:rgba(252,83,5,.14);color:#c2410c}
.d3-tabs .kb{margin-left:auto;display:flex;gap:8px;align-items:center;font-size:11px;color:var(--faint);font-weight:600;flex:none;padding-left:12px}
.d3-body{padding:18px 22px 44px;background:var(--bg)}
.d3-grid{display:grid;grid-template-columns:minmax(0,1fr) 352px;gap:18px}
.d3-col{display:flex;flex-direction:column;gap:16px;min-width:0}
.d3-card{background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 1px 1px rgba(16,34,59,.04),0 2px 6px rgba(16,34,59,.04)}
.d3-ch{display:flex;align-items:center;gap:9px;padding:13px 18px;border-bottom:1px solid var(--line2)}
.d3-ch .ico{width:30px;height:30px;border-radius:9px;background:var(--bg);display:grid;place-items:center;color:var(--n);flex:none}
.d3-ch>div:nth-child(2){flex:1;min-width:0}.d3-ch h3{font-size:13.5px;white-space:nowrap}.d3-ch .sub{font-size:11.8px;color:var(--mut);font-weight:600}
.d3-ch .sp{margin-left:auto;display:flex;gap:6px;align-items:center;flex:none}
.d3-pad{padding:16px 18px}
.d3-lnk{display:inline-flex;align-items:center;gap:5px;font:600 11.5px ui-monospace,monospace;color:var(--mut);background:var(--bg);border:1px solid var(--line);border-radius:7px;padding:3px 8px;white-space:nowrap;cursor:pointer}
.d3-lnk .cc-ico{color:var(--faint)}.d3-lnk:hover{color:var(--b);border-color:var(--b)}
.d3-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800;background:#eef2f7;color:#334155;white-space:nowrap;line-height:1.5}
.d3-pill.blue{background:rgba(8,131,247,.11);color:#0466c8}.d3-pill.green{background:rgba(22,163,74,.12);color:#15803d}
.d3-pill.amber{background:rgba(217,119,6,.12);color:#b45309}.d3-pill.red{background:rgba(220,38,38,.1);color:#b91c1c}
.d3-pill.violet{background:rgba(124,58,237,.11);color:#6d28d9}.d3-pill.orange{background:rgba(252,83,5,.12);color:#c2410c}
.d3-pill.dark{background:rgba(255,255,255,.12);color:#fff}.d3-pill.line{background:#fff;border:1px solid var(--line);color:var(--ink2)}
.d3-btn{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:10px;padding:8px 13px;font:700 12.5px/1 var(--lb-font,inherit);cursor:pointer;white-space:nowrap;box-shadow:0 1px 1px rgba(16,34,59,.04)}
.d3-btn:disabled{opacity:.55;pointer-events:none}
.d3-btn.p{background:var(--b);border-color:var(--b);color:#fff;box-shadow:0 8px 18px -8px rgba(8,131,247,.75)}
.d3-btn.o{background:var(--o);border-color:var(--o);color:#fff;box-shadow:0 8px 18px -8px rgba(252,83,5,.7)}
.d3-btn.danger{background:#fff;border-color:#fecaca;color:#b91c1c}
.d3-btn.g{background:transparent;box-shadow:none}.d3-btn.dk{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.2);color:#fff;box-shadow:none}
.d3-btn.sm{padding:6px 10px;font-size:12px}.d3-btn kbd{background:rgba(0,0,0,.08);border:0;color:inherit;font-size:10px;padding:1px 5px}
.d3-btn.p kbd,.d3-btn.o kbd,.d3-btn.dk kbd{background:rgba(255,255,255,.2)}
.d3-sec{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;font-weight:800;color:var(--faint)}
.d3-mut{color:var(--mut)}.d3-mono{font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums}
.d3-tr{height:6px;border-radius:5px;background:#edf1f6;overflow:hidden}.d3-tr i{display:block;height:100%;border-radius:5px}
.d3-nba{border-left:3px solid var(--o)}
.d3-nba .row{display:flex;gap:13px;align-items:center;padding:13px 18px;border-top:1px solid var(--line2)}
.d3-nba .ic{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;flex:none}
.d3-nba .row b{font-size:13.3px}.d3-nba .row p{margin:2px 0 0;font-size:12.2px;color:var(--mut)}
.d3-bars .b{display:grid;grid-template-columns:196px 1fr 44px 110px;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--line2);white-space:nowrap}
.d3-bars .b:first-child{border-top:0}.d3-bars .b>span:first-child{font-weight:700;display:flex;gap:8px;align-items:center}.d3-bars .b .cc-ico{color:var(--faint)}
.d3-cc{border:1px solid var(--line);border-radius:12px;padding:14px 15px;background:#fff}
.d3-cc.warn{border-color:#f5cbb0;background:linear-gradient(180deg,#fff9f5,#fff)}.d3-cc.pause{border-color:#fde68a;background:#fffdf2}
.d3-cc .h{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.d3-cc .lg{width:36px;height:36px;border-radius:10px;color:#fff;display:grid;place-items:center;font:800 12.5px var(--lb-head,inherit);flex:none}
.d3-spec{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:12px;padding-top:11px;border-top:1px solid var(--line2);font-size:12.2px;font-weight:600}
.d3-spec b{display:flex;gap:4px;align-items:center;font-size:10px;letter-spacing:.07em;text-transform:uppercase;color:var(--faint);margin-bottom:2px}
.d3-tbl{width:100%;border-collapse:collapse}.d3-tbl th{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--faint);text-align:left;font-weight:800;padding:0 12px 9px}
.d3-tbl td{padding:11px 12px;border-top:1px solid var(--line2);vertical-align:middle}
.d3-dot{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:6px}
.d3-tl{position:relative;padding-left:22px}.d3-tl:before{content:"";position:absolute;left:7px;top:8px;bottom:8px;width:2px;background:var(--line)}
.d3-tl .e{position:relative;padding:0 0 14px}.d3-tl .e:before{content:"";position:absolute;left:-20px;top:5px;width:10px;height:10px;border-radius:50%;background:#fff;border:2.5px solid var(--b)}
.d3-tl .e.g:before{border-color:var(--ok)}.d3-tl .e.o:before{border-color:var(--o)}.d3-tl .e.m:before{border-color:#cbd5e1}
.d3-tl .e b{display:block;font-size:12.5px}.d3-tl .e span{font-size:11.4px;color:var(--mut)}
.d3-doc{display:flex;gap:11px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:11px}.d3-doc+.d3-doc{margin-top:8px}
.d3-doc .x{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--bg);color:var(--n);flex:none}
.d3-doc.ok{border-color:#bfe3cd;background:#f5fcf7}.d3-doc.ok .x{background:rgba(22,163,74,.12);color:#15803d}
.d3-doc.miss{border-color:#f5cbb0;background:#fff9f5}.d3-doc.miss .x{background:rgba(252,83,5,.12);color:#c2410c}
.d3-flag{display:flex;gap:10px;padding:9px 0;font-size:12.3px;align-items:flex-start;border-top:1px solid var(--line2)}.d3-flag:first-child{border-top:0}.d3-flag .cc-ico{margin-top:2px}
.d3-mini{display:grid;grid-template-columns:repeat(2,1fr);gap:9px}.d3-mini>div{border:1px solid var(--line);border-radius:11px;padding:10px 12px}
.d3-mini b{display:block;font:800 18px var(--lb-head,inherit);font-variant-numeric:tabular-nums}.d3-mini span{font-size:10.3px;letter-spacing:.07em;text-transform:uppercase;color:var(--faint);font-weight:800}
.d3-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.d3-kpi{border:1px solid var(--line);border-radius:12px;padding:11px 13px;background:#fff}.d3-kpi.ok{border-color:#bfe3cd}.d3-kpi.bad{border-color:#f5cbb0}
.d3-kpi b{display:block;font:800 19px var(--lb-head,inherit);font-variant-numeric:tabular-nums}.d3-kpi span{font-size:11px;color:var(--mut);font-weight:700}
.d3-in{border:1px solid var(--line);border-radius:10px;padding:8px 11px;font:inherit;color:var(--ink);background:#fff;min-width:0}
.d3-in:focus{outline:none;border-color:var(--b);box-shadow:0 0 0 3px rgba(8,131,247,.15)}
.d3-msgs{max-height:340px;overflow:auto;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.d3-msg{padding:6px 0;border-bottom:1px solid var(--line2);font-size:12.6px}.d3-msg.sys{color:var(--mut);font-style:italic}
.d3-empty{padding:18px;text-align:center;color:var(--mut);font-size:12.6px}
.d3-rl-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.d3-rl-mode{display:flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:10px;padding:7px 9px;background:#fff;min-width:0}
.d3-rl-mode .dt{width:8px;height:8px;border-radius:50%;flex:none;background:#94a3b8}
.d3-rl-mode.warn .dt{background:#d97706;box-shadow:0 0 0 3px rgba(217,119,6,.16)}.d3-rl-mode.enf .dt{background:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.16)}.d3-rl-mode.days .dt{background:var(--b)}
.d3-rl-mode span{display:block;font-size:9.6px;letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d3-rl-mode b{display:block;font-size:12.5px;line-height:1.3}
.d3-rl-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:10px}
.d3-rl-stat{border:1px solid var(--line);border-radius:12px;padding:10px 10px 9px;background:#fff;cursor:help}
.d3-rl-stat b{display:block;font:800 23px/1.05 var(--lb-head,inherit);font-variant-numeric:tabular-nums;color:var(--ink)}
.d3-rl-stat span{display:block;margin-top:4px;font-size:11px;line-height:1.3;color:var(--mut);font-weight:700}
.d3-rl-stat.amber{border-color:#fcd9a8;background:linear-gradient(180deg,#fff8ec,#fff)}.d3-rl-stat.amber b{color:#b45309}
.d3-rl-stat.red{border-color:#fecaca;background:linear-gradient(180deg,#fff4f4,#fff)}.d3-rl-stat.red b{color:#b91c1c}
.d3-rl-stat.ok b{color:#15803d}.d3-rl-stat.blue b{color:#0466c8}
.d3-rl-wait{margin-top:10px;border:1px solid #fcd9a8;background:#fffaf2;border-radius:12px;padding:9px 12px}
.d3-rl-wait .hd{display:flex;gap:6px;align-items:center;font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;font-weight:800;color:#b45309;margin-bottom:2px}
.d3-rl-wait .r{padding:7px 0;border-top:1px solid rgba(217,119,6,.16);font-size:12.3px}.d3-rl-wait .hd+.r{border-top:0}
.d3-rl-wait .r b{display:block}.d3-rl-wait .r span{color:#92400e;font-size:11.8px}
.d3-rl-wait .ft{margin-top:4px;padding-top:7px;border-top:1px dashed rgba(217,119,6,.3);font-size:11.4px;color:var(--mut);line-height:1.45}
.d3-rl-ok{margin-top:10px;display:flex;gap:7px;align-items:center;font-size:12.2px;font-weight:700;color:#15803d;background:#f3fbf6;border:1px solid #bfe3cd;border-radius:11px;padding:9px 12px}
.d3-rl-rules{margin-top:10px;border:1px solid var(--line);border-radius:12px;background:var(--bg);overflow:hidden}
.d3-rl-rules summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:800;font-size:12.6px;color:var(--ink)}
.d3-rl-rules summary::-webkit-details-marker{display:none}
.d3-rl-rules summary>span{flex:1}.d3-rl-rules summary em{font-style:normal;font-size:11px;color:var(--b);font-weight:800}
.d3-rl-rules summary .cc-ico:last-child{color:var(--faint);transition:transform .15s}.d3-rl-rules[open] summary .cc-ico:last-child{transform:rotate(90deg)}
.d3-rl-rules[open] summary em{display:none}
.d3-rl-rule{display:flex;gap:10px;padding:10px 12px;border-top:1px solid var(--line2);background:#fff;font-size:12px;line-height:1.55;color:var(--mut)}
.d3-rl-rule>i{font-style:normal;width:20px;height:20px;border-radius:7px;background:rgba(8,131,247,.11);color:#0466c8;display:grid;place-items:center;font-weight:800;font-size:11px;flex:none;margin-top:1px}
.d3-rl-rule b{display:block;color:var(--ink);font-size:12.6px}
.d3-rl-calls{margin-top:12px}.d3-rl-calls .r{display:flex;gap:9px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line2);font-size:12.2px}
.d3-rl-calls .r b{display:block}.d3-rl-calls .r span{color:var(--mut);font-size:11.6px}
.d3-rl-drawer{display:grid;gap:12px}
.d3-rl-intro{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;background:rgba(8,131,247,.07);border:1px solid rgba(8,131,247,.18);color:#0f3a66;font-size:12.6px;line-height:1.5}.d3-rl-intro .cc-ico{color:var(--b);margin-top:1px;flex:none}
.d3-dsec{border:1px solid var(--line);border-radius:14px;padding:14px 15px;background:#fff}
.d3-dsec h4{margin:0;font-size:14px}.d3-dsec .why{font-size:12px;color:var(--mut);margin:3px 0 11px;line-height:1.5}
.d3-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}
.d3-opt{position:relative;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;text-align:left;border:1.5px solid var(--line);border-radius:12px;padding:11px 12px 11px 36px;background:#fff;cursor:pointer;font:inherit;color:var(--ink);transition:border-color .12s,box-shadow .12s}
.d3-opt:hover{border-color:#b6c6da}
.d3-opt:before{content:"";position:absolute;left:12px;top:13px;width:12px;height:12px;border-radius:50%;border:2px solid #cbd5e1;background:#fff}
.d3-opt.on{border-color:var(--b);background:rgba(8,131,247,.04);box-shadow:0 0 0 3px rgba(8,131,247,.12)}
.d3-opt.on:before{border-color:var(--b);background:var(--b);box-shadow:inset 0 0 0 2.5px #fff}
.d3-opt b{display:block;font-size:13px}.d3-opt span{display:block;font-size:11.8px;color:var(--mut);margin-top:3px;line-height:1.45}
.d3-step{display:flex;gap:6px;align-items:center}
.d3-sw{display:inline-flex;align-items:center;gap:6px;font-size:11.8px;font-weight:700;color:var(--ink2,#334155);cursor:pointer;user-select:none}
.d3-sw input{appearance:none;-webkit-appearance:none;width:30px;height:18px;border-radius:999px;background:#cbd5e1;position:relative;cursor:pointer;margin:0;transition:background .15s;flex:none}
.d3-sw input:before{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
.d3-sw input:checked{background:var(--b)}.d3-sw.o input:checked{background:var(--o)}.d3-sw input:checked:before{left:14px}
.d3-sw input:disabled{opacity:.5;cursor:not-allowed}
.d3-rgrp+.d3-rgrp{margin-top:14px}
.d3-rgrp .gh{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;margin-bottom:6px}.d3-rgrp .gh b{font-size:12.6px}.d3-rgrp .gh span{font-size:11.5px;color:var(--mut)}
.d3-rr{border:1px solid var(--line);border-radius:12px;padding:10px 11px;display:grid;gap:7px;background:#fff}.d3-rr+.d3-rr{margin-top:7px}
.d3-rr.offr{background:var(--bg);opacity:.8}
.d3-rr .d3-in{font-size:13px;padding:7px 10px}.d3-rr .top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.d3-rr code{font:600 10.5px ui-monospace,monospace;color:var(--faint);background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:2px 6px}
.d3-rr .ctl{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.d3-radd{margin-top:12px;border:1.5px dashed var(--line);border-radius:12px;padding:10px 11px;background:var(--bg)}.d3-radd>b{font-size:12.4px}
.d3-radd .d3-in{font-size:13px;padding:7px 10px}.d3-radd .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:7px}
.d3-mnav{display:none}
@media (max-width:760px){
  .d3{margin:-12px -14px 0}
  .d3-top{height:auto;padding:9px 14px;flex-wrap:wrap;gap:8px}.d3-url{display:none}
  .d3-hero{padding:16px 14px 0}.d3-hrow{flex-wrap:wrap;gap:12px}.d3-ava{width:54px;height:54px;font-size:18px;border-radius:16px}.d3-hname h1{font-size:21px}
  .d3-hsub{gap:8px 12px;font-size:12px}
  .d3-hstats{overflow-x:auto;scrollbar-width:none;margin-left:-14px;margin-right:-14px;border-radius:0;border-left:0;border-right:0}.d3-hstats a{flex:none;padding:8px 13px}
  .d3-hact{margin-left:0;width:100%;justify-content:space-between;padding-bottom:14px}.d3-hbtns{flex:1}.d3-hbtns .d3-btn{width:100%;justify-content:center}
  .d3-rail{margin:0 -14px;padding:0 14px;overflow-x:auto;scrollbar-width:none}.d3-st{flex:none;min-width:150px;padding-right:14px}
  .d3-tabs{padding:0 8px}.d3-tabs .kb{display:none}
  .d3-body{padding:14px 14px 90px}.d3-grid{grid-template-columns:1fr;gap:14px}
  .d3-ch{padding:12px 14px}.d3-ch h3{white-space:normal}.d3-ch .sp .d3-lnk{display:none}.d3-ch .ico{display:none}
  .d3-pad{padding:14px}
  .d3-nba .row{flex-wrap:wrap}.d3-nba .row .d3-btn{width:100%;justify-content:center}
  .d3-bars .b{grid-template-columns:1fr 40px;grid-template-areas:"l v" "t t" "k k";white-space:normal}
  .d3-bars .b>span:first-child{grid-area:l}.d3-bars .b .d3-tr{grid-area:t}.d3-bars .b .d3-mono{grid-area:v;text-align:right}.d3-bars .b .d3-lnk{grid-area:k;justify-self:start}
  .d3-cc .h .d3-lnk{display:none}
  .d3-scroll{overflow-x:auto}.d3-tbl{min-width:640px}
  .d3-mnav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:40;background:#fff;border-top:1px solid var(--line);padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));gap:6px;box-shadow:0 -8px 24px -14px rgba(16,34,59,.35)}
  .d3-mnav .d3-btn{flex:1;justify-content:center}
}
/* ================= Dec 2026 — enterprise polish layer (overrides above; logic untouched) ================= */
.d3{--line:#e4e8ef;--line2:#eef1f6;--bg:#f4f6fa;--sh1:0 1px 2px rgba(16,34,59,.05);--sh2:0 1px 2px rgba(16,34,59,.04),0 6px 18px -8px rgba(16,34,59,.10);--sh3:0 2px 4px rgba(16,34,59,.05),0 16px 36px -14px rgba(16,34,59,.20);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;font-feature-settings:"cv11","ss01","tnum"}
.d3-top{height:56px;background:rgba(255,255,255,.92);backdrop-filter:saturate(1.4) blur(8px)}
.d3-url{border-radius:10px;transition:border-color .15s,background .15s}.d3-url:hover{border-color:#c9d4e3;background:#fff}
.d3-hero{background:radial-gradient(1200px 420px at 85% -20%,rgba(8,131,247,.28),transparent 60%),radial-gradient(700px 300px at -10% 120%,rgba(124,58,237,.16),transparent 60%),linear-gradient(135deg,#091527 0%,#0f2038 55%,#132a48 100%);padding:26px 28px 0}
.d3-hero:after{display:none}
.d3-hero:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);background-size:32px 32px;mask-image:linear-gradient(180deg,#000,transparent 85%);-webkit-mask-image:linear-gradient(180deg,#000,transparent 85%);pointer-events:none}
.d3-hrow{gap:22px}
.d3-ava{width:72px;height:72px;border-radius:22px;font-size:24px;box-shadow:0 0 0 1px rgba(255,255,255,.14) inset,0 18px 36px -14px rgba(8,131,247,.85)}
.d3-hname{gap:8px}.d3-hname h1{font-size:28px;letter-spacing:-.03em;line-height:1.15}
.d3-hero .d3-pill{backdrop-filter:blur(6px);padding:4px 10px;font-size:11.2px}
.d3-hero .d3-pill.blue{background:rgba(8,131,247,.20);color:#9fd0ff}.d3-hero .d3-pill.green{background:rgba(22,163,74,.20);color:#86efac}
.d3-hero .d3-pill.red{background:rgba(220,38,38,.22);color:#fecaca}.d3-hero .d3-pill.amber{background:rgba(217,119,6,.22);color:#fde68a}.d3-hero .d3-pill.violet{background:rgba(124,58,237,.24);color:#ddd6fe}
.d3-hsub{gap:8px 18px;margin-top:9px;font-size:12.8px;color:#a9bcd6}
.d3-hstats{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));margin-top:20px;border-radius:14px;background:rgba(255,255,255,.045);border-color:rgba(255,255,255,.09);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.d3-hstats a{padding:12px 16px 11px;border-right:1px solid rgba(255,255,255,.07);min-width:0;transition:background .15s}
.d3-hstats a:hover{background:rgba(255,255,255,.06)}
.d3-hstats b{font-size:21px;letter-spacing:-.02em;white-space:nowrap}
.d3-hstats span{margin-top:5px;font-size:10px;letter-spacing:.08em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex}
.d3-hstats span .cc-ico{flex:none;opacity:.8}
.d3-ring{filter:drop-shadow(0 10px 22px rgba(8,131,247,.35))}
.d3-hbtns .d3-btn{height:40px;padding:0 16px;justify-content:center;border-radius:12px}
.d3-btn.dk{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.16);backdrop-filter:blur(6px)}.d3-btn.dk:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.26)}
.d3-rail{margin:22px -28px 0;padding:0 28px;background:rgba(3,10,22,.28);border-top:1px solid rgba(255,255,255,.07)}
.d3-st{padding:14px 0 15px}.d3-st .d{width:26px;height:26px;border-radius:9px}
.d3-st b{font-size:12.6px;letter-spacing:-.005em}.d3-st span{font-size:11px;margin-top:1px;display:block}
.d3-st:before{top:27px;left:34px;right:12px;border-radius:2px}
.d3-tabs{padding:0 20px;gap:4px;background:rgba(255,255,255,.95);backdrop-filter:saturate(1.4) blur(10px);box-shadow:0 1px 0 var(--line),0 8px 20px -18px rgba(16,34,59,.35);border-bottom:0}
.d3-tabs a{padding:15px 12px 14px;font-size:13.2px;border-bottom-width:2.5px;border-radius:0;transition:color .15s,border-color .15s}
.d3-tabs a:hover{color:var(--ink)}.d3-tabs a:hover .cc-ico{color:var(--ink2)}
.d3-tabs a.on{color:var(--ink);border-color:var(--ink)}.d3-tabs a.on .cc-ico{color:var(--ink)}
.d3-tabs a i{min-width:20px;text-align:center;padding:1px 7px;font-size:10.8px}.d3-tabs a.on i{background:var(--ink);color:#fff}
.d3-body{padding:24px 28px 56px;background:var(--bg)}
.d3-grid{gap:20px}.d3-col{gap:18px}
.d3-card{border-radius:16px;border-color:var(--line);box-shadow:var(--sh2);transition:box-shadow .2s,border-color .2s}
.d3-card:hover{box-shadow:var(--sh3);border-color:#d9e0ea}
.d3-ch{padding:15px 20px;gap:12px;border-radius:16px 16px 0 0;border-bottom-color:var(--line2);background:linear-gradient(180deg,#fff,#fbfcfe)}
.d3-ch .ico{width:34px;height:34px;border-radius:11px;background:linear-gradient(145deg,#eef4ff,#e6eefb);color:#0b4fa0;box-shadow:inset 0 0 0 1px rgba(8,131,247,.12)}
.d3-ch h3{font-size:14.5px;letter-spacing:-.015em}.d3-ch .sub{font-size:12px;margin-top:1px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d3-pad{padding:18px 20px}
.d3-btn{height:36px;padding:0 14px;border-radius:11px;font-weight:700;font-size:12.8px;transition:transform .08s,box-shadow .15s,background .15s,border-color .15s}
.d3-btn:hover{border-color:#c8d2e0;box-shadow:var(--sh2)}.d3-btn:active{transform:translateY(1px)}
.d3-btn:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(8,131,247,.28)}
.d3-btn.p{background:linear-gradient(180deg,#1a8fff,#0679e6);border-color:#0672d8}.d3-btn.p:hover{background:linear-gradient(180deg,#2b98ff,#0a80ef);box-shadow:0 10px 22px -10px rgba(8,131,247,.85)}
.d3-btn.o{background:linear-gradient(180deg,#ff6a22,#f04b00);border-color:#e64800}.d3-btn.o:hover{box-shadow:0 10px 22px -10px rgba(252,83,5,.8)}
.d3-btn.sm{height:30px;padding:0 11px;font-size:12px;border-radius:9px}
.d3-btn.g:hover{background:var(--bg);box-shadow:none}
.d3-btn.danger:hover{background:#fff5f5;border-color:#fca5a5}
.d3-pill{padding:3px 10px;font-size:11px;font-weight:700;letter-spacing:.005em}
.d3-pill.blue{background:#eaf3ff;color:#0459b5;box-shadow:inset 0 0 0 1px rgba(8,131,247,.14)}.d3-pill.green{background:#ebf8f0;color:#136c34;box-shadow:inset 0 0 0 1px rgba(22,163,74,.16)}
.d3-pill.amber{background:#fff6e6;color:#9a4a06;box-shadow:inset 0 0 0 1px rgba(217,119,6,.18)}.d3-pill.red{background:#fff0f0;color:#a61b1b;box-shadow:inset 0 0 0 1px rgba(220,38,38,.16)}
.d3-pill.violet{background:#f4efff;color:#5b21b6;box-shadow:inset 0 0 0 1px rgba(124,58,237,.16)}.d3-pill.orange{background:#fff2ea;color:#b03a05;box-shadow:inset 0 0 0 1px rgba(252,83,5,.16)}
.d3-in{height:38px;border-radius:11px;padding:0 12px;transition:border-color .15s,box-shadow .15s}textarea.d3-in{height:auto;padding:9px 12px}
.d3-in:hover{border-color:#c8d2e0}
.d3-cc{border-radius:14px;padding:16px 17px;box-shadow:var(--sh1);transition:box-shadow .2s,border-color .2s}.d3-cc:hover{box-shadow:var(--sh2)}
.d3-cc .lg{width:40px;height:40px;border-radius:12px;font-size:13px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
.d3-spec{gap:12px 14px;margin-top:14px;padding-top:13px}
.d3-spec>div{background:var(--bg);border:1px solid var(--line2);border-radius:10px;padding:8px 10px}
.d3-kpi,.d3-mini>div,.d3-rl-stat{border-radius:14px;box-shadow:var(--sh1);transition:box-shadow .2s}.d3-kpi:hover,.d3-mini>div:hover{box-shadow:var(--sh2)}
.d3-kpi{padding:13px 15px}.d3-kpi b{font-size:22px;letter-spacing:-.02em}
.d3-tbl th{position:sticky;top:0;background:#fff;padding:10px 12px;border-bottom:1px solid var(--line)}
.d3-tbl td{padding:12px}.d3-tbl tbody tr{transition:background .12s}.d3-tbl tbody tr:hover td{background:#f8fafd}
.d3-nba{border-left:0;position:relative}.d3-nba:before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:linear-gradient(180deg,var(--o),#ff9a5c)}
.d3-nba .row{padding:14px 20px;transition:background .12s}.d3-nba .row:hover{background:#fbfcfe}.d3-nba .ic{width:38px;height:38px;border-radius:12px}
.d3-doc{border-radius:12px;padding:11px 13px;transition:box-shadow .15s}.d3-doc:hover{box-shadow:var(--sh1)}
.d3-msgs{border-radius:14px}
.d3-empty{padding:26px 18px;border:1.5px dashed var(--line);border-radius:14px;background:#fbfcfe}
.d3-lnk{border-radius:8px}
.d3-tl .e:before{box-shadow:0 0 0 3px #fff}
/* searchable carrier picker */
.d3-cp-wrap{border:1px solid var(--line);border-radius:16px;background:linear-gradient(180deg,#fbfcff,#fff);padding:16px 16px 14px;box-shadow:var(--sh1)}
.d3-cp-head b{display:block;font-size:14px;letter-spacing:-.01em}.d3-cp-head span{display:block;font-size:12px;color:var(--mut);margin-top:2px}
.d3-cp-bar{display:flex;gap:10px;align-items:flex-start;margin-top:12px}
.d3-cp{position:relative;flex:1;min-width:0}
.d3-cp-field{display:flex;align-items:center;gap:9px;height:44px;padding:0 12px 0 14px;border:1px solid var(--line);border-radius:12px;background:#fff;color:var(--faint);transition:border-color .15s,box-shadow .15s}
.d3-cp-field:focus-within{border-color:var(--b);box-shadow:0 0 0 4px rgba(8,131,247,.14);color:var(--b)}
.d3-cp-q{flex:1;min-width:0;border:0;outline:0;background:transparent;font:500 14px var(--lb-font,inherit);color:var(--ink);height:100%}
.d3-cp-q::placeholder{color:#94a3b8}
.d3-cp-list{display:none;position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:30;max-height:360px;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:14px;box-shadow:0 24px 48px -18px rgba(16,34,59,.35),0 2px 6px rgba(16,34,59,.06);padding:6px}
.d3-cp.open .d3-cp-list{display:block}
.d3-cp-row{display:flex;align-items:center;gap:11px;padding:9px 10px;border-radius:10px;cursor:pointer}
.d3-cp-row.hi{background:#f0f6ff}.d3-cp-row.own{opacity:.6;cursor:not-allowed}
.d3-cp-row .lg,.d3-cp-card .lg{width:34px;height:34px;border-radius:10px;color:#fff;display:grid;place-items:center;font:800 12px var(--lb-head,inherit);flex:none}
.d3-cp-row .tx{flex:1;min-width:0}.d3-cp-row .tx b{display:block;font-size:13.4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d3-cp-row .tx span{display:block;font-size:11.8px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.d3-cp-row .tg{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex:none;max-width:42%}
.d3-cp-row .eq{font-size:11.2px;font-weight:700;color:var(--ink2);background:var(--bg);border:1px solid var(--line2);border-radius:7px;padding:2px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.d3 .na,.d3-cp-row .eq.na{color:var(--faint);font-weight:500;font-style:italic}
.d3-cp-empty{padding:16px 12px;text-align:center;font-size:12.5px;color:var(--mut)}
.d3-cp-bar .d3-btn{height:44px;padding:0 18px;border-radius:12px;font-size:13.4px}
.d3-cp-meta{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:11.8px;color:var(--mut);font-weight:600}
.d3-cp-chosen:not(:empty){margin-top:12px}
.d3-cp-card{position:relative;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;border:1px solid #cfe2fb;background:linear-gradient(180deg,#f5f9ff,#fff);border-radius:14px;padding:13px 42px 13px 14px}
.d3-cp-card .tx b{display:block;font-size:14px}.d3-cp-card .tx span{font-size:12px;color:var(--mut)}
.d3-cp-card .grid{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:10px}
.d3-cp-card .grid>div{background:#fff;border:1px solid var(--line2);border-radius:10px;padding:7px 10px;font-size:12.4px;font-weight:600}
.d3-cp-card .grid em{display:block;font-style:normal;font-size:9.8px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);font-weight:800;margin-bottom:1px}
.d3-cp-card .x{position:absolute;right:10px;top:10px;width:28px;height:28px;border-radius:8px;border:1px solid var(--line);background:#fff;color:var(--mut);display:grid;place-items:center;cursor:pointer}
.d3-cp-card .x:hover{color:var(--ink);border-color:#c8d2e0}
.d3-cp-note{display:flex;gap:7px;align-items:flex-start;margin-top:12px;padding-top:11px;border-top:1px solid var(--line2);font-size:11.8px;color:var(--mut);line-height:1.5}.d3-cp-note .cc-ico{color:#16a34a;margin-top:1px}
@media (max-width:760px){
  .d3-hero{padding:18px 14px 0}.d3-hname h1{font-size:22px}.d3-rail{margin:16px -14px 0;padding:0 14px}
  .d3-hstats{display:flex}.d3-body{padding:14px 14px 90px}
  .d3-cp-bar{flex-direction:column;align-items:stretch}.d3-cp-bar .d3-btn{width:100%;justify-content:center}
  .d3-cp-row .tg{display:none}
}
/* ================= Dec 2026 v2 (owner review 12 Dec) — Command Center theme on every card, aligned action bars ================= */
.d3{--line:#e6ebf3;--line2:#eef2f7;--bg:#f5f7fb;--sh1:0 1px 2px rgba(16,34,59,.05);--sh2:0 10px 28px -22px rgba(16,34,59,.28),0 1px 2px rgba(16,34,59,.04);--sh3:0 16px 36px -22px rgba(16,34,59,.36),0 1px 2px rgba(16,34,59,.05)}
.d3-tabs a{color:#5b6b84}.d3-tabs a.on{color:var(--b);border-color:var(--b)}.d3-tabs a.on .cc-ico{color:var(--b)}.d3-tabs a.on i{background:var(--b);color:#fff}
.d3-grid{grid-template-columns:minmax(0,1fr) 372px;align-items:start}
.d3-card{border-color:var(--line)}.d3-card:hover{border-color:#dbe3ee}
.d3-ch{align-items:flex-start;padding:16px 20px;gap:13px;background:#fff}
.d3-ch .ico{width:38px;height:38px;border-radius:12px;background:var(--lb-blue-soft,#EFF6FF);color:var(--b);box-shadow:none}
.d3-ch>div:nth-child(2){padding-top:1px}
.d3-ch h3{font-size:15px;line-height:1.3;white-space:normal;color:var(--n)}
.d3-ch .sub{margin-top:3px;font-size:12.2px;line-height:1.45;color:#6b7d99;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.d3-ch .sp{align-self:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;max-width:58%}
.d3-cl{width:32px;height:32px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--faint);display:grid;place-items:center;cursor:pointer;flex:none;padding:0;opacity:0;transition:opacity .15s,background .15s,color .15s,border-color .15s}
.d3-card:hover .d3-cl,.d3-cl:focus-visible{opacity:1}.d3-cl:hover{background:var(--bg);border-color:var(--line);color:var(--b)}.d3-cl:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(8,131,247,.28)}
@media (hover:none){.d3-cl{opacity:1}}
/* buttons: one height per size, label centred, icon-only = square */
.d3-btn{height:38px;padding:0 15px;border-radius:11px;justify-content:center;font-size:12.8px;line-height:1;color:var(--n);border-color:#dfe6f0;box-shadow:none}
.d3-btn:hover{background:#f8fafd;border-color:#c8d2e0;box-shadow:var(--sh1)}
.d3-btn.p,.d3-btn.p:hover{background:linear-gradient(135deg,#0883F7,#0a6fd6);border-color:transparent;color:#fff;box-shadow:0 8px 18px -10px rgba(8,131,247,.6)}.d3-btn.p:hover{filter:brightness(1.06)}
.d3-btn.o,.d3-btn.o:hover{background:linear-gradient(135deg,#ff6a22,#f04b00);border-color:transparent;color:#fff;box-shadow:0 8px 18px -10px rgba(252,83,5,.6)}.d3-btn.o:hover{filter:brightness(1.05)}
.d3-btn.g{background:#eef3fb;border-color:transparent;color:var(--n)}.d3-btn.g:hover{background:#e3ebf7;border-color:transparent;box-shadow:none}
.d3-btn.danger{background:#fff;border-color:#f3c9c9;color:#b91c1c}.d3-btn.danger:hover{background:#fff5f5;border-color:#f0a8a8}
.d3-btn.dk,.d3-btn.dk:hover{color:#fff;box-shadow:none}
.d3-btn.sm{height:32px;padding:0 12px;font-size:12.2px;border-radius:10px}
.d3-btn.ic{width:38px;padding:0}.d3-btn.sm.ic{width:32px}
.d3-hbtns{min-width:176px}.d3-hbtns .d3-btn{height:40px}
.d3-in.sm{height:32px;padding:0 9px;font-size:12.2px;border-radius:10px;font-weight:700;color:var(--n)}
.d3-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px;padding-top:14px;border-top:1px solid var(--line2)}
.d3-lnk{font:700 11.6px var(--lb-font,inherit);padding:4px 9px;color:#5b6b84}
.d3-bars .b{grid-template-columns:200px 1fr 46px minmax(110px,auto);padding:10px 0}.d3-bars .d3-lnk{justify-content:space-between}
/* carrier card: identity, facts, then ONE action bar */
.d3-cc{display:flex;flex-direction:column;padding:0;border-radius:14px;border-color:var(--line);box-shadow:var(--sh1)}
.d3-cc.warn{background:#fff;border-color:#f5cbb0;box-shadow:inset 3px 0 0 var(--o),var(--sh1)}.d3-cc.pause{background:#fff;border-color:#fde68a;box-shadow:inset 3px 0 0 #f59e0b,var(--sh1)}
.d3-cc .h{padding:16px 18px 0;align-items:flex-start;flex-wrap:nowrap;gap:12px}
.d3-cc .h b:first-child{font-size:14.5px;letter-spacing:-.01em;color:var(--n);margin-right:4px}
.d3-cc .h .d3-pill{vertical-align:1px}
.d3-cc>*:not(.h):not(.d3-cc-acts){margin-left:18px;margin-right:18px}
.d3-spec{grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px;margin-top:14px;padding-top:0;border-top:0}
.d3-spec>div{min-width:0;overflow-wrap:anywhere;line-height:1.4}
.d3-cc-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
.d3-cc-acts{order:10;display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:16px;padding:12px 18px;background:#f8fafd;border-top:1px solid var(--line2);border-radius:0 0 13px 13px}
.d3-cc-acts .gap{flex:1}
.d3-cc-acts .d3-btn{background:#fff;border-color:#dfe6f0}.d3-cc-acts .d3-btn:hover{background:#fff;border-color:#b9c6d8}
.d3-cc-acts .d3-btn.danger{border-color:#f3c9c9}.d3-cc-acts .d3-pill{height:24px}
/* loads: lane + amount, fact tiles, action row */
.d3-ld{padding:16px 20px;border-top:1px solid var(--line2);transition:background .12s}.d3-ld:first-child{border-top:0}.d3-ld:hover{background:#fbfcfe}.d3-ld.hot{background:#fffbeb}
.d3-ld .top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.d3-ld .lane{display:flex;gap:8px;align-items:center;font-size:14.5px;color:var(--n);margin-right:4px;min-width:0}.d3-ld .lane .cc-ico{color:var(--faint)}
.d3-ld .amt{margin-left:auto;text-align:right;font-variant-numeric:tabular-nums}.d3-ld .amt b{display:block;font:800 17px/1.15 var(--lb-head,inherit);color:var(--n)}.d3-ld .amt span{font-size:11.5px;color:var(--mut);font-weight:700}
.d3-ld .facts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:12px}
.d3-ld .facts>div{background:var(--bg);border:1px solid var(--line2);border-radius:10px;padding:7px 10px;font-size:12.4px;font-weight:600;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d3-ld .facts em{display:block;font-style:normal;font-size:9.8px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);font-weight:800;margin-bottom:1px}
.d3-ld .nt{margin-top:8px;font-size:12.2px;color:var(--mut);line-height:1.5;white-space:pre-line}.d3-ld .nt b{color:var(--ink2)}.d3-ld .nt.bad,.d3-ld .nt.bad b{color:#b91c1c}
.d3-ld .acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
/* label / value rows, tiles, tables */
.d3-kv{display:grid;grid-template-columns:160px minmax(0,1fr);gap:14px;padding:9px 0;border-top:1px solid var(--line2);font-size:12.8px;overflow-wrap:anywhere}.d3-kv:first-child{border-top:0}
.d3-kv>span:first-child{color:var(--mut);font-weight:600}.d3-kv>span:last-child{font-weight:600;color:var(--ink)}
.d3-mini>div{padding:13px 14px;border-radius:14px;background:linear-gradient(180deg,#fbfcff,#fff)}.d3-mini b{font-size:22px;letter-spacing:-.02em;color:var(--n)}.d3-mini span{display:block;margin-top:3px}
.d3-kpi b{color:var(--n)}
.d3-tbl th{color:#6b7d99}.d3-tbl td{color:#1c2f4d}.d3-tbl td:last-child,.d3-tbl th:last-child{text-align:right}
.d3-tbl td:last-child .d3-btn{vertical-align:middle}
.d3-doc{gap:12px}.d3-doc .d3-btn{flex:none}
@media (max-width:760px){
  .d3-grid{grid-template-columns:1fr}.d3-ch{padding:14px}.d3-ch .sp{max-width:none}
  .d3-cc .h{padding:14px 14px 0}.d3-cc>*:not(.h):not(.d3-cc-acts){margin-left:14px;margin-right:14px}
  .d3-spec{grid-template-columns:1fr 1fr}.d3-ld .facts{grid-template-columns:1fr 1fr}
  .d3-cc-acts{padding:12px 14px}.d3-cc-acts .gap{display:none}.d3-cc-acts .d3-btn{flex:1 1 calc(50% - 4px);height:40px}
  .d3-ld{padding:14px}.d3-ld .amt{margin-left:0;width:100%;text-align:left;display:flex;gap:8px;align-items:baseline}
  .d3-kv{grid-template-columns:1fr;gap:2px}.d3-acts .d3-btn{flex:1 1 auto;height:40px}
  .d3-bars .b{grid-template-columns:1fr 40px}
}`;
  document.head.appendChild(s);
}

// ---------------------------------------------------------------- readiness (formula shown to the user)
function readiness(dd, test, k, bookings, comm) {
  const pp = dd.profile || {}; const s = pp.skills || {};
  const parts = [];
  // identity 20: CV 8, ID 12 (identity is what stops a rejected candidate re-applying)
  const idPts = (s.cv_doc ? 8 : 0) + (s.id_doc ? 12 : 0);
  parts.push({ k: 'identity', label: 'Identity & documents', pts: idPts, max: 20, ic: 'id', tab: 'documents', note: !s.id_doc ? 'no government ID on file' : null });
  // test 20: scored → score% × 20; submitted → 0 with note; none → 0
  const st = test && test.state; let tPts = 0; let tNote = null;
  if (st === 'scored' && test.max_score) tPts = Math.round(20 * Number(test.staff_score || 0) / Number(test.max_score));
  else if (st === 'submitted') tNote = 'submitted, not graded yet'; else if (!st || st === 'none') tNote = 'not sent'; else tNote = st.replace('_', ' ');
  parts.push({ k: 'test', label: 'Skills test', pts: tPts, max: 20, ic: 'clipboard', tab: 'test', note: tNote });
  // coverage 20: 10 for an active carrier, +5 per truck up to 2
  const live = (dd.assignments || []).filter((a) => a.status === 'active');
  const trucks = live.reduce((a, x) => a + Number(x.trucks || 0), 0);
  parts.push({ k: 'coverage', label: 'Coverage capacity', pts: Math.min(20, (live.length ? 10 : 0) + Math.min(2, trucks) * 5), max: 20, ic: 'truck', tab: 'carriers', note: !live.length ? 'no active carrier' : null });
  // trial performance 20: bars cleared / 6 × 20 (only when there are bookings in the window)
  const bars = k && !k.error && Number(k.bookings || 0) > 0 ? scorecardRows(k) : null;
  const cleared = bars ? bars.filter((r) => r.ok === true).length : 0;
  parts.push({ k: 'perf', label: 'Trial performance', pts: bars ? Math.round(20 * cleared / bars.length) : 0, max: 20, ic: 'trend', tab: 'performance', note: bars ? cleared + ' of ' + bars.length + ' bars' : 'no bookings in the window' });
  // compliance 20: RC attach 8 · RC turnaround ≤4h 6 · below-floor share 0 6
  let cPts = 0; const cNotes = [];
  if (k && !k.error && Number(k.bookings || 0) > 0) {
    if (Number(k.rc_attach_rate) >= 100) cPts += 8; else cNotes.push('RC attached ' + (k.rc_attach_rate != null ? k.rc_attach_rate + '%' : '—'));
    if (k.rc_turnaround_h == null || Number(k.rc_turnaround_h) <= 4) cPts += 6; else cNotes.push('RC turnaround ' + k.rc_turnaround_h + ' h');
    if (!Number(k.below_min_share)) cPts += 6; else cNotes.push(k.below_min_share + '% booked under floor');
  } else cNotes.push('no bookings yet');
  parts.push({ k: 'sop', label: 'Compliance & SOP', pts: cPts, max: 20, ic: 'shield', tab: 'loads', note: cNotes.join(' · ') || null });
  const total = parts.reduce((a, p) => a + p.pts, 0);
  return { total, parts };
}

// The trial pass bar (mirrors the KPI RPC + the copy in dispatchers.js)
function scorecardRows(k) {
  const n = (v) => (v == null ? null : Number(v));
  return [
    { label: 'Loads / wk / truck', bar: '≥ 3.0', val: n(k.loads_per_week_per_truck), fmt: (v) => v.toFixed(1), ok: n(k.loads_per_week_per_truck) == null ? null : n(k.loads_per_week_per_truck) >= 3 },
    { label: 'Avg $/mi', bar: 'above floor', val: n(k.avg_rpm), fmt: (v) => '$' + v.toFixed(2), ok: n(k.below_min_share) == null ? null : n(k.below_min_share) === 0, sub: k.below_min_share != null ? k.below_min_share + '% under floor' : null },
    { label: 'RC attached', bar: '100%', val: n(k.rc_attach_rate), fmt: (v) => v + '%', ok: n(k.rc_attach_rate) == null ? null : n(k.rc_attach_rate) >= 100, sub: k.rc_turnaround_h != null ? 'avg ' + k.rc_turnaround_h + ' h' : null },
    { label: 'Check calls / load', bar: '≥ 2', val: n(k.check_calls_per_load), fmt: (v) => v.toFixed(1), ok: n(k.check_calls_per_load) == null ? null : n(k.check_calls_per_load) >= 2 },
    { label: 'Deadhead', bar: '≤ 15%', val: n(k.deadhead_pct), fmt: (v) => v + '%', ok: n(k.deadhead_pct) == null ? null : n(k.deadhead_pct) <= 15 },
    { label: 'Dispatch-caused cancels', bar: '0', val: n(k.cancelled), fmt: (v) => String(v), ok: n(k.cancelled) == null ? null : n(k.cancelled) === 0 },
  ];
}

// ---------------------------------------------------------------- next best action (rules, ranked)
function nextActions(dd, test, k, bookings, comm, go, act) {
  const pp = dd.profile || {}; const s = pp.skills || {}; const out = [];
  const st = pp.status; const ts = test && test.state;
  const push = (rank, ic, tone, title, body, label, fn) => out.push({ rank, ic, tone, title, body, label, fn });
  if (st === 'trial' && pp.trial_end) {
    const left = daysBetween(new Date().toISOString().slice(0, 10), pp.trial_end);
    if (left <= 4) push(1, 'timer', 'o', left < 0 ? 'Trial ended ' + (-left) + ' day' + (left === -1 ? '' : 's') + ' ago — no decision recorded' : 'Trial ends in ' + left + ' day' + (left === 1 ? '' : 's') + ' — no decision recorded',
      (k && !k.error && Number(k.bookings) > 0 ? 'At ' + Number(k.loads_per_week_per_truck || 0).toFixed(1) + ' loads/wk/truck against a bar of 3, RC attached ' + (k.rc_attach_rate != null ? k.rc_attach_rate + '%' : '—') + '.' : 'No bookings in the trial window yet.'), 'Review & decide', () => go('performance'));
  }
  if (ts === 'submitted') push(2, 'clipboard', 'o', 'Skills test is waiting to be graded', 'Submitted ' + ago(test.submitted_at) + (test.auto_score != null ? ' · auto-scored ' + test.auto_score + '/' + test.max_score + ' on the number and multiple-choice items.' : '.'), 'Grade now', () => go('test'));
  if (ts === 'scored' && test.decision === 'pass' && !test.score_email_at) push(3, 'mail', 'o', 'Passed, but the score has not been e-mailed', 'Pass e-mail ' + (test.passed_email_at ? 'went out ' + ago(test.passed_email_at) : 'not sent') + '. The number goes out when every question carries a mark.', 'Open test', () => go('test'));
  if (ts === 'invited' && test.start_by && (new Date(test.start_by) - Date.now()) < 12 * 3600e3) push(4, 'cal', 'o', 'Test invite expires ' + (new Date(test.start_by) > Date.now() ? 'in ' + Math.max(1, Math.round((new Date(test.start_by) - Date.now()) / 3600e3)) + ' h' : 'expired'), 'Sent ' + ago(test.invited_at) + ', never started. A lapsed invite is itself a signal.', 'Open test', () => go('test'));
  const draft = (comm || []).filter((c) => c.status === 'draft').reduce((a, c) => a + Number(c.amount || 0), 0);
  const approved = (comm || []).filter((c) => c.status === 'approved').reduce((a, c) => a + Number(c.amount || 0), 0);
  if (approved > 0) push(5, 'wallet', 'b', money(approved) + ' approved and not paid', 'Record the payout (amount, currency, FX, reference) — the dispatcher is e-mailed the reference.', 'Pay', () => go('money'));
  if (draft > 0) push(6, 'wallet', 'b', money(draft) + ' in commission is sitting on pending', 'Approve once the broker has been invoiced for each delivered load.', 'Open ledger', () => go('money'));
  const rc = (bookings || []).filter((b) => b.status === 'rc_received');
  if (rc.length) push(2, 'doc', 'o', rc.length + ' booking' + (rc.length === 1 ? '' : 's') + ' with an RC waiting for approval', rc.map((b) => b.origin + ' → ' + b.destination + ' · ' + money(b.gross)).slice(0, 2).join(' · '), 'Approve', () => go('loads'));
  (dd.assignments || []).filter((a) => a.status === 'active').forEach((a) => {
    const last = (bookings || []).filter((b) => b.carrier_org_id === a.carrier_org_id || b.carrier === a.carrier).map((b) => b.created_at).sort().pop();
    const quiet = last ? daysBetween(last, new Date()) : daysBetween(a.assigned_at, new Date());
    if (quiet >= 3) push(7, 'truck', 'v', (a.carrier || 'Carrier') + ' — no load booked for ' + quiet + ' days', last ? 'Last booking ' + dShort(last) + '.' : 'Nothing booked since the assignment on ' + dShort(a.assigned_at) + '.', 'Open carrier', () => go('carriers'));
    if (Number(a.unread || 0) > 0) push(8, 'chat', 'b', a.unread + ' unread in the ' + (a.carrier || 'carrier') + ' thread', 'Dispatcher or carrier wrote and nobody from LoadBoot has read it.', 'Open thread', () => go('messages'));
    if (!a.carrier_ack_at) push(9, 'mail', 'b', (a.carrier || 'Carrier') + ' has not opened the intro yet', (a.carrier_notified_at ? 'Intro e-mail sent ' + dShort(a.carrier_notified_at) + ' — no "Got it" tap yet.' : 'Intro e-mail never sent.') + ' The assignment is active either way; a quick call helps.', 'Open carrier', () => go('carriers'));
  });
  if (st === 'applied') push(3, 'eye', 'b', 'Application not screened yet', 'Applied ' + ago(pp.created_at) + '. Start screening or reject — a candidate left in Applied costs trust.', 'Start screening', () => act('screening'));
  if (st === 'screening' && (!ts || ts === 'none')) push(3, 'send', 'b', 'Screened — skills test not sent', 'The candidate gets one e-mail with a button into the portal. ' + 'Bank v2 draws a fresh set per candidate.', 'Send skills test', () => go('test'));
  if (st === 'verified' && !(dd.assignments || []).some((a) => a.status === 'active')) push(4, 'handshake', 'b', 'Verified with no carrier assigned', 'Nothing activates until a carrier is assigned with an SOP.', 'Assign a carrier', () => go('carriers'));
  if (!s.id_doc && !['rejected', 'withdrawn'].includes(st)) push(10, 'id', 'v', 'No government ID on file', 'Identity and country are unverified — this is what stops a rejected candidate re-applying.', 'Documents', () => go('documents'));
  out.sort((a, b) => a.rank - b.rank);
  return out;
}

// ---------------------------------------------------------------- page
// ---- bl_disp_0481: shared Accept / Decline / SOP flow — used by the 360 (Carriers tab) AND by CC → Carrier choices.
// One code path, so accepting from the queue behaves exactly like accepting on the profile.
//   sopDrawer(a, onSave, opts)      a = { carrier_org_id, carrier, sop };  onSave(sop) → Promise<boolean> (true closes)
//   choiceAcceptFlow(c, pp, userId, onDone)   c = a cc_dispatcher_choices row; pp = dispatcher profile (status, terms)
//   choiceDeclineFlow(c, candidateName, onDone)
export function sopDrawer(a, onSave, opts) {
  style();
  const assign = !!(opts && opts.assign);
  const s = a.sop || {};
  const prefsHint = el('div', { class: 'cc-sub', style: 'display:none;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:8px 10px;margin-bottom:10px;color:#1d4ed8;font-weight:600' });
  (async () => { try {
    const pr = await ccCarrierPrefs(a.carrier_org_id);
    if (!pr || pr.error || pr.none) return;
    const eb = pr.external_boards || {}; const bits = [];
    if (eb.dat === 'active' || eb.truckstop === 'active') bits.push('Carrier has ' + [eb.dat === 'active' ? 'DAT' : null, eb.truckstop === 'active' ? 'Truckstop' : null].filter(Boolean).join(' + ') + ' — the dispatcher still uses their OWN board login, never the carrier’s');
    if (!lanes.value && Array.isArray(pr.preferred_lanes) && pr.preferred_lanes.length) lanes.value = pr.preferred_lanes.join(', ');
    if (!minRate.value && pr.min_rpm != null) { minRate.value = String(pr.min_rpm); bits.push('Floor pre-filled from the carrier’s own preference ($' + Number(pr.min_rpm).toFixed(2) + '/mi)'); }
    if (!equipment.value && Array.isArray(pr.preferred_equipment) && pr.preferred_equipment.length) equipment.value = pr.preferred_equipment.join('/');
    if (!homeTime.value && pr.home_time) homeTime.value = pr.home_time;
    if (pr.weekend_ok === false) bits.push('No weekends'); if (pr.load_size) bits.push(pr.load_size + ' loads');
    if (bits.length) { prefsHint.textContent = bits.join('  ·  '); prefsHint.style.display = 'block'; }
  } catch (_) {} })();
  const scopeType = el('select', { class: 'd3-in' }, [['geography', 'Geography (origin region)'], ['equipment', 'Equipment type'], ['commodity', 'Commodity / hazmat'], ['single', 'Single-carrier (no others)']].map(([v9, l9]) => el('option', { value: v9, selected: (s.scope_type || 'geography') === v9 ? '' : undefined }, l9)));
  const scopeVal = el('input', { class: 'd3-in', value: s.scope_value || '', placeholder: 'e.g. "Origins in TX/OK/LA" or "Reefer only"' });
  const lanes = el('input', { class: 'd3-in', value: s.lanes || '', placeholder: 'Preferred lanes (e.g. TX↔CA)' });
  const minRate = el('input', { class: 'd3-in', type: 'number', step: '0.05', min: '0', value: s.min_rate != null && s.min_rate !== '' ? s.min_rate : '', placeholder: 'e.g. 2.10', style: 'max-width:140px' });
  const minNote = el('input', { class: 'd3-in', value: s.min_rate_note || '', placeholder: 'e.g. $2.10/mi loaded, radius 1,000 mi, weekends home', style: 'flex:1' });
  const equipment = el('input', { class: 'd3-in', value: s.equipment || '', placeholder: 'Equipment (van/reefer/flatbed)' });
  const homeTime = el('input', { class: 'd3-in', value: s.home_time || '', placeholder: 'Home-time rule' });
  const rules = el('textarea', { class: 'd3-in', style: 'min-height:70px' }, s.rules || '');
  const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
  const save = btn(assign ? 'Save SOP & assign' : 'Save SOP', async () => {
    const mr = minRate.value === '' ? null : Number(minRate.value);
    if (mr != null && !(mr >= 0 && mr < 20)) { err.textContent = 'Floor rate must be a number per mile (e.g. 2.10).'; return; }
    if (mr == null && !(await askConfirm('No floor rate?', { body: 'Without a floor every booking passes the rate check. Continue?', danger: true }))) return;
    const sop = { scope_type: scopeType.value, scope_value: scopeVal.value.trim(), lanes: lanes.value.trim(), min_rate: mr, min_rate_note: minNote.value.trim(), equipment: equipment.value.trim(), home_time: homeTime.value.trim(), rules: rules.value.trim(), rc_to_staff_first: true, driver_moves_only_after_approval: true };
    const ok = await onSave(sop); if (ok) dr.close();
  }, 'p', 'check');
  const lab = (t) => el('label', { class: 'cc-sub', style: 'margin-top:8px;display:block' }, t);
  const dr = openDrawer('SOP — ' + (a.carrier || 'carrier'), el('div', { class: 'cc-form', style: 'display:flex;flex-direction:column;gap:4px' }, [
    el('div', { class: 'cc-sub', style: 'margin-bottom:6px;line-height:1.5' }, 'Scope basis keeps this carrier’s loads NON-overlapping with your other carriers — no load is ever "allocated" between carriers (FMCSA 88 FR 39371). The floor is what the rate check uses: a booking under it needs your written reason to approve.'),
    prefsHint, lab('Scope basis (required for compliance)'), scopeType, scopeVal,
    lab('Floor rate $/loaded mile (number)'), el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [minRate, minNote]),
    lab('Lanes'), lanes, lab('Equipment'), equipment, lab('Home-time'), homeTime, lab('Do’s / don’ts'), rules, err,
    el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [save, btn('Cancel', () => dr.close())]),
  ]), { subtitle: assign ? 'Assignment is created only after the SOP is saved' : 'The dispatcher sees the SOP in Trucks' });
}
export function choiceAcceptFlow(c, pp, userId, onDone) {
  style();
  const cr = c.carrier || {}; const done = () => { if (onDone) onDone(); };
  const needsTerms = !['trial', 'verified', 'active'].includes(pp.status);
  // step 2: the SOP (pre-filled from the carrier's own preferences), then the one-step accept
  const sopStep = (note) => sopDrawer({ carrier_org_id: c.carrier_org_id, carrier: cr.name, sop: {} }, async (sop) => {
    const r = await ccDispatcherChoiceDecide(c.id, 'accept', note, sop).catch((e) => ({ error: humanizeError(e) }));
    if (r && r.error) { toast(r.error); return false; }
    toast(r.trial_started ? '✓ Trial started + carrier assigned — candidate and carrier notified' : '✓ Carrier assigned — candidate and carrier notified');
    if (r.warning) toast(r.warning);
    done(); return true;
  }, { assign: true });
  if (!needsTerms) { sopStep(null); return; }
  // step 1: the trial terms — the same rule as "Move to trial": no 0% trials by accident
  const pct = el('input', { class: 'd3-in', type: 'number', step: '0.25', min: '0', max: '5', value: pp.commission_pct != null && Number(pp.commission_pct) > 0 ? pp.commission_pct : 2.5, style: 'max-width:110px' });
  const today = new Date().toISOString().slice(0, 10);
  const ts = el('input', { class: 'd3-in', type: 'date', value: pp.trial_start || today });
  const te = el('input', { class: 'd3-in', type: 'date', value: pp.trial_end || addWorkingDays(today, 10) });
  const note = el('textarea', { class: 'd3-in', rows: '3', style: 'width:100%;resize:vertical', placeholder: 'Optional — printed in the trial e-mail as "A note from LoadBoot". E.g. First check-in call Monday 9am ET.' });
  const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
  const goBtn = btn('Next — SOP for ' + (cr.name || 'the carrier'), async () => {
    const p = Number(pct.value); if (!(p > 0 && p <= 5)) { err.textContent = 'Commission must be above 0 and at most 5%.'; return; }
    if (!ts.value || !te.value || te.value < ts.value) { err.textContent = 'Set a valid trial window.'; return; }
    const r = await ccDispatcherSetTerms(userId, p, ts.value, te.value).catch((e) => ({ error: humanizeError(e) }));
    if (r && r.error) { err.textContent = r.error; return; }
    dr.close(); sopStep(note.value.trim() || null);
  }, 'p', 'play');
  const dr = openDrawer('Accept the choice — trial terms first', el('div', { class: 'cc-form' }, [
    el('p', { class: 'cc-sub', style: 'margin:0 0 10px;line-height:1.6' }, (pp.full_name || 'The candidate') + ' chose ' + (cr.name || 'a carrier') + '. Accepting does two things in one step: starts the commission-only trial with these terms, then assigns the carrier with the SOP you set next. The candidate gets the trial e-mail and the full carrier brief; the carrier gets the intro.'),
    el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, [el('span', { class: 'cc-sub' }, '% of gross'), pct, el('span', { class: 'cc-sub' }, 'from'), ts, el('span', { class: 'cc-sub' }, 'to'), te]),
    el('div', { class: 'cc-sub', style: 'margin:13px 0 5px' }, 'A note from LoadBoot — optional.'), note, err,
    el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [goBtn, btn('Cancel', () => dr.close())]),
  ]), { subtitle: 'Step 1 of 2 · terms are recorded in the terms log' });
}
export async function choiceDeclineFlow(c, candidateName, onDone) {
  const cr = c.carrier || {};
  const reason = await askReason('Decline ' + (cr.name || 'this carrier') + ' for ' + (candidateName || 'the candidate') + '? The candidate reads this and chooses again.');
  if (reason === null) return;
  const r = await ccDispatcherChoiceDecide(c.id, 'decline', reason || null, null).catch((e) => ({ error: humanizeError(e) }));
  if (r && r.error) { toast(r.error); return; }
  toast('✓ Declined — the carrier is free and the candidate was told to choose again'); if (onDone) onDone();
}

export async function renderDispatcher360(host, query) {
  style();
  const id = query && query.get('id');
  const focusBooking = query && query.get('booking');
  let tab = (query && query.get('tab')) || 'overview';
  if (!id) { mount(host, el('div', { class: 'cc-deny' }, [el('h2', null, 'No dispatcher selected'), el('p', null, [el('a', { href: '#/dispatchers' }, '← Back to the roster')])])); return; }

  // bl_sec_0509: dispatch.view without carriers.approve / dispatch.manage = read-only, redacted by the server
  const viewOnly = !can('carriers.approve') && !can('dispatch.manage');
  const root = el('div', { class: 'd3' }, el('div', { class: 'd3-empty' }, 'Loading dispatcher…'));
  mount(host, root);

  const state = { dd: null, test: null, kpi: null, kpiDays: 30, bookings: null, comm: null, activity: null, carriers: [], choices: [], reports: [], trial: null, identity: null, phone: null };
  const load = async (what) => {
    const all = !what;
    const jobs = [];
    if (all || what === 'dd') jobs.push(ccDispatcher360(id).then((r) => { state.dd = r; }));
    if (all || what === 'dd') jobs.push(ccDispatcherChoices('all', id).then((r) => { state.choices = Array.isArray(r) ? r : []; }).catch(() => { state.choices = []; }));   // bl_disp_0442
    if (all || what === 'dd') jobs.push(ccDispatcherReports('all', id).then((r) => { state.reports = Array.isArray(r) ? r : []; }).catch(() => { state.reports = []; }));   // bl_disp_0443
    if (all || what === 'dd') jobs.push(ccDispatcherPhone(id).then((r) => { state.phone = r && !r.error ? r : null; }).catch(() => { state.phone = null; }));   // bl_disp_0610
    if (all || what === 'dd') jobs.push(ccDispatcherIdentity(id).then((r) => { state.identity = r && !r.error ? r : null; }).catch(() => { state.identity = null; }));   // bl_disp_0602
    if (all || what === 'trial') jobs.push(ccDispatcherTrialReports(id, 30).then((r) => { state.trial = r; }).catch((e) => { state.trial = { error: humanizeError(e) }; }));   // bl_disp_0485
    if (all || what === 'test') jobs.push(ccDispatcherTestReview(id).then((r) => { state.test = r; }).catch((e) => { state.test = { error: humanizeError(e) }; }));
    if (all || what === 'kpi') jobs.push(ccDispatcherKpis(id, state.kpiDays).then((r) => { state.kpi = r; }).catch((e) => { state.kpi = { error: humanizeError(e) }; }));
    if (all || what === 'bookings') jobs.push(ccDispatcherBookings({ user: id, limit: 200 }).then((r) => { state.bookings = Array.isArray(r) ? r : []; }).catch(() => { state.bookings = []; }));
    if (all || what === 'comm') jobs.push(ccDispatcherCommissionList(id).then((r) => { state.comm = Array.isArray(r) ? r : []; }).catch(() => { state.comm = []; }));
    if (all || what === 'activity') jobs.push(ccDispatcherActivity(id, 60).then((r) => { state.activity = Array.isArray(r) ? r : []; }).catch(() => { state.activity = []; }));
    await Promise.all(jobs);
  };
  try { await load(); } catch (e) { mount(root, el('div', { class: 'd3-empty' }, humanizeError(e))); return; }
  if (!state.dd || state.dd.error || !state.dd.profile) { mount(root, el('div', { class: 'd3-empty' }, (state.dd && state.dd.error) || 'This dispatcher does not exist.')); return; }

  const rerender = async (what) => { await load(what); paint(); };
  const go = (t) => { tab = t; try { history.replaceState(null, '', '#/dispatcher?id=' + encodeURIComponent(id) + '&tab=' + t); } catch (_) {} paint(); window.scrollTo({ top: 0 }); };

  async function decide(action, note) {
    const r = await ccDispatcherDecide(id, action, note).catch((e) => ({ error: humanizeError(e) }));
    if (r && r.error) { toast(r.error); return null; }
    toast('✓ ' + (r.status || 'updated')); if (r.warning) toast('⚠ ' + r.warning); rerender(); return r;
  }
  async function act(action, confirmMsg, body, danger) {
    if (confirmMsg && !(await askConfirm(confirmMsg, { body, danger }))) return;
    let note = null;
        if (action === 'reject') {
          // bl_disp_0378 — the reject dialog collects BOTH the candidate-facing note (which IS the
          // e-mail body) and the machine-readable gaps. The gaps are stored first, so the portal
          // already has them by the time the applicant opens the rejection.
          const r9 = await askReason('Reason for rejecting — this text IS the e-mail the applicant receives', { reasons: REASONS });
          if (!r9) return;
          note = r9.note;
          // bl_disp_0526 — never again send a note that sets the retired "own subscription" rule.
          if (noteContradictsBoardRule(note) && !(await askConfirm('This note contradicts the load-board rule', { body: BOARD_RULE + ' The applicant’s portal says exactly that, so this note will read as the opposite. Send it anyway?', danger: true }))) return;
          const sr9 = await ccDispatcherSetRejectReasons(id, r9.reasons).catch((e) => ({ error: humanizeError(e) }));
          if (sr9 && sr9.error) { toast('Reasons not saved: ' + sr9.error); return; }
        } else if (action === 'suspend') { note = await askReason('Reason for suspending (the dispatcher sees this)'); if (note === null) return; }
    decide(action, note);
  }
  // Move to trial = terms first (commission % + working-day window). No 0% trials by accident.
  function trialForm() {
    const pp = state.dd.profile;
    const pct = el('input', { class: 'd3-in', type: 'number', step: '0.25', min: '0', max: '5', value: pp.commission_pct != null && Number(pp.commission_pct) > 0 ? pp.commission_pct : 2.5, style: 'max-width:110px' });
    const today = new Date().toISOString().slice(0, 10);
    const ts = el('input', { class: 'd3-in', type: 'date', value: pp.trial_start || today });
    const te = el('input', { class: 'd3-in', type: 'date', value: pp.trial_end || addWorkingDays(today, 10) });
    // app_private.disp_trial_email renders p_note as the orange "A note from LoadBoot" block.
    const note = el('textarea', { class: 'd3-in', rows: '3', style: 'width:100%;resize:vertical',
      placeholder: 'Optional — e.g. Start with GABE LOGISTICS (2 dry vans). First check-in call Monday 9am CT.' });
    const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
    const goBtn = btn('Start the trial', async () => {
      const p = Number(pct.value); if (!(p > 0 && p <= 5)) { err.textContent = 'Commission must be above 0 and at most 5%.'; return; }
      if (!ts.value || !te.value || te.value < ts.value) { err.textContent = 'Set a valid trial window.'; return; }
      const r = await ccDispatcherSetTerms(id, p, ts.value, te.value).catch((e) => ({ error: humanizeError(e) }));
      if (r && r.error) { err.textContent = r.error; return; }
      dr.close(); await decide('trial', note.value.trim() || null);
    }, 'p', 'play');
    const dr = openDrawer('Trial terms — ' + (pp.full_name || ''), el('div', { class: 'cc-form' }, [
      el('p', { class: 'cc-sub', style: 'margin:0 0 10px;line-height:1.6' }, 'Commission-only trial: the dispatcher earns this % of gross on every load they book that reaches Delivered inside the window. LoadBoot keeps 5% from the carrier, so the cap is 5. Ten working days is the standard. The dispatcher is e-mailed the terms and the workspace opens once a carrier is assigned.'),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, [el('span', { class: 'cc-sub' }, '% of gross'), pct, el('span', { class: 'cc-sub' }, 'from'), ts, el('span', { class: 'cc-sub' }, 'to'), te]),
      el('div', { class: 'cc-sub', style: 'margin:13px 0 5px' }, 'A note from LoadBoot — optional. Whatever you write here is printed in the trial e-mail as its own block.'),
      note,
      err, el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [goBtn, btn('Cancel', () => dr.close())]),
    ]), { subtitle: 'Recorded in the terms log · the dispatcher is notified' });
  }
  function termsForm() {
    const pp = state.dd.profile;
    const pct = el('input', { class: 'd3-in', type: 'number', step: '0.25', min: '0', max: '5', value: pp.commission_pct != null ? pp.commission_pct : 0, style: 'max-width:110px' });
    const ts = el('input', { class: 'd3-in', type: 'date', value: pp.trial_start || '' });
    const te = el('input', { class: 'd3-in', type: 'date', value: pp.trial_end || '' });
    const save = btn('Save terms', async () => {
      if (!(await askConfirm('Update terms?', { body: 'Commission ' + pct.value + '% of gross' + (ts.value ? ', trial ' + ts.value + ' → ' + te.value : '') + '. Already-approved loads keep the % frozen at approval; the dispatcher is e-mailed the new terms.' }))) return;
      const r = await ccDispatcherSetTerms(id, Number(pct.value), ts.value || null, te.value || null).catch((e) => ({ error: humanizeError(e) }));
      if (r && r.error) { toast(r.error); return; } dr.close(); toast('✓ terms saved'); rerender();
    }, 'p', 'check');
    const dr = openDrawer('Commission & trial window', el('div', { class: 'cc-form' }, [
      el('p', { class: 'cc-sub', style: 'margin:0 0 10px;line-height:1.6' }, 'Per-load commission = this % of gross line-haul on every load the dispatcher books that reaches Delivered. Frozen per load at approval time. LoadBoot keeps 5% from the carrier, so this is capped at 5. Trial dates drive the countdown and the KPI window.'),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, [el('span', { class: 'cc-sub' }, '% of gross'), pct, el('span', { class: 'cc-sub' }, 'trial'), ts, el('span', { class: 'cc-sub' }, '→'), te]),
      el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [save, btn('Cancel', () => dr.close())]),
    ]), { subtitle: 'Recorded in the terms log' });
  }

  // ---- primary pipeline action for the hero (mirrors the old "Verification pipeline" card, one button at a time)
  function primaryAction() {
    const pp = state.dd.profile; const st = pp.status; const ts = state.test && state.test.state;
    // bl_disp_0602: a held duplicate is decided on its Identity card, not pushed into screening
    if (state.identity && state.identity.hold && state.identity.hold.open) return btn(state.identity.hold.via === 'device' ? 'Shared device — review' : 'Duplicate — review', () => go('documents'), 'o', 'alert');
    // bl_disp_0620: closed by the reject list (same ID / verified phone / e-mail / payout as a blocked dispatcher) — the reason is the review note
    if (st === 'rejected' && pp.blocked_at) return pill('Closed — on the reject list', 'red', 'alert');
    if (st === 'applied') return btn('Start screening', () => act('screening'), 'o', 'eye');
    // bl_disp_0602: management's second chance — the SAME application reopens, history intact
    if (st === 'rejected' && !pp.blocked_at) return btn('Reactivate application', () => act('screening', 'Reactivate ' + (pp.full_name || 'this application') + '?', 'Management decision: the rejected application goes back to Screening. Nothing is lost — earlier test scores, trial record and notes stay on file (the old reject note is archived). You can then send the skills test again or move it forward.'), 'o', 'play');
    if (st === 'screening') return ts === 'submitted' ? btn('Grade the test', () => go('test'), 'o', 'clipboard') : btn(ts && ts !== 'none' ? 'Open the test' : 'Send skills test', () => go('test'), 'o', 'send');
    if (st === 'skills_test') return btn('Move to trial — set terms', () => trialForm(), 'o', 'play');
    if (st === 'trial') return btn('Verify — passed trial', () => act('verify', 'Verify ' + (pp.full_name || 'this dispatcher') + '?', 'Check the scorecard first: ≥3 loads/week/truck, avg $/mi above the floor, 100% RC attached, ≥2 check calls per load, no dispatch-caused cancellations.'), 'o', 'award');
    if (st === 'verified') return btn('Assign a carrier', () => go('carriers'), 'o', 'handshake');
    // bl_disp_0443: an upheld carrier report is a permanent block — no Reinstate (the server refuses it too)
    const blocked9 = pp.blocked_at || (state.reports || []).some((r) => r.status === 'upheld');
    if (st === 'suspended' && blocked9) return pill('Permanently blocked', 'red', 'alert');
    if (st === 'suspended') return btn('Reinstate', () => act('reinstate', 'Reinstate?', 'Paused assignments resume; returns to trial if the trial window is still open.'), 'o', 'play');
    if (st === 'active') return btn('Message', () => go('messages'), 'o', 'chat');
    return null;
  }
  function moreMenu() {
    const pp = state.dd.profile; const st = pp.status;
    return btn('', () => {
      const items = [];
      if (['active', 'verified', 'trial'].includes(st)) items.push(['Suspend', () => act('suspend', 'Suspend this dispatcher?', 'Every active assignment is PAUSED immediately: the workspace, documents, thread and bookings close. Carriers are told LoadBoot dispatch covers them.', true)]);
      if (['trial', 'verified', 'active', 'suspended'].includes(st)) items.push(['Mark as resigned', async () => {   // bl_disp_0605
        if (!(await askConfirm('Mark ' + (pp.full_name || 'this dispatcher') + ' as resigned?', { body: 'Every assignment ENDS now, the LoadBoot phone line, mailbox and WhatsApp are released, the portal locks with a hello@loadboot.com rejoin note, the dispatcher gets the resignation email, and each carrier is re-opened to dispatchers who passed the skills test.', danger: true }))) return;
        const note = await askReason('Resignation note (internal, e.g. date + what they said)'); if (note === null) return;
        const r = await ccDispatcherResign(id, note).catch((e) => ({ error: humanizeError(e) }));
        if (r && r.error) { toast(r.error); return; }
        toast('✓ resigned' + (r.carriers ? ' — carrier re-opened: ' + r.carriers : '')); rerender();
      }]);
      if (!['rejected', 'active'].includes(st)) items.push(['Reject application', () => act('reject', 'Reject this applicant?', 'Active assignments end. This is final for the application. The reason you type next is the e-mail the applicant receives.', true)]);
      items.push(['Edit terms', termsForm]);
      items.push(['Copy link to this page', () => { try { navigator.clipboard.writeText(location.origin + location.pathname + '#/dispatcher?id=' + id + '&tab=' + tab); toast('Link copied'); } catch (_) { toast(location.hash); } }]);
      const dr = openDrawer('More — ' + (pp.full_name || ''), el('div', { style: 'display:flex;flex-direction:column;gap:8px' }, items.map(([l, fn]) => btn(l, () => { dr.close(); fn(); }, /Suspend|Reject|resigned/.test(l) ? 'danger' : ''))));
    }, 'dk', 'more', { title: 'More actions' });
  }

  // ---- hero + rail
  function hero() {
    const dd = state.dd; const pp = dd.profile; const s = pp.skills || {}; const t = state.test || {}; const k = state.kpi && !state.kpi.error ? state.kpi : null;
    const live = (dd.assignments || []).filter((a) => a.status === 'active');
    const trucks = live.reduce((a, x) => a + Number(x.trucks || 0), 0);
    const owed = (state.comm || []).filter((c) => c.status === 'approved' || c.status === 'draft').reduce((a, c) => a + Number(c.amount || 0), 0);
    const rd = readiness(dd, state.test, state.kpi, state.bookings, state.comm);
    const trialDay = pp.status === 'trial' && pp.trial_start && pp.trial_end ? { d: workingDays(pp.trial_start, new Date().toISOString().slice(0, 10)), n: workingDays(pp.trial_start, pp.trial_end) } : null;
    const dash = 2 * Math.PI * 39; const off = dash * (1 - Math.max(0, Math.min(100, rd.total)) / 100);
    const stat = (v, l, ic, t2, tip) => el('a', { onClick: () => go(t2), title: tip || l }, [el('b', null, v == null ? '—' : String(v)), el('span', null, [icon(ic, 11), l])]);
    return el('div', { class: 'd3-hero' }, [
      el('div', { class: 'd3-hrow' }, [
        el('div', { class: 'd3-ava', style: 'background:linear-gradient(140deg,' + hue(pp.user_id) + ',#5b3df7)' }, initials(pp.full_name)),
        el('div', { style: 'min-width:0' }, [
          el('div', { class: 'd3-hname' }, [el('h1', null, pp.full_name || '(no name)'), stPill(pp.status),
            trialDay ? pill('Trial · day ' + Math.min(trialDay.d, trialDay.n) + ' of ' + trialDay.n, 'blue', 'timer') : '',
            pp.commission_pct != null && Number(pp.commission_pct) > 0 ? pill(pp.commission_pct + '% of gross', 'green', 'dollar') : (['trial', 'verified', 'active'].includes(pp.status) ? pill('No commission % set', 'red', 'alert') : ''),
            s.id_doc ? pill('ID on file', 'dark', 'shield') : pill('No ID', 'red', 'alert')]),
          el('div', { class: 'd3-hsub' }, [
            dd.email ? el('span', null, [icon('mail', 14), dd.email]) : '',
            el('span', null, [icon('globe', 14), [pp.city, pp.country].filter(Boolean).join(', ') || '—', s.timezone ? ' · ' + s.timezone : '']),
            s.us_hours_overlap ? el('span', null, [icon('clock', 14), 'US-hours overlap']) : el('span', { style: 'color:#fbbf24' }, [icon('alert', 14), 'no US-hours overlap stated']),
            el('span', null, [icon('award', 14), (pp.years_exp || 0) + ' yrs experience']),
            pp.phone ? el('span', null, [icon('phone', 14), pp.phone]) : '',
            el('span', null, [icon('cal', 14), 'applied ' + dShort(pp.created_at)]),
          ]),
          el('div', { class: 'd3-hstats' }, [
            stat(live.length, 'Carriers', 'truck', 'carriers'), stat(trucks, 'Trucks', 'truck', 'carriers'),
            stat(k ? k.bookings : (state.bookings ? state.bookings.length : null), 'Loads booked', 'route', 'loads'),
            // bl_disp_0549 — 3rd-party loads posted on the carrier's board: effort (posted) and outcome (accepted / declined / expired)
            stat(dd.posts ? dd.posts.posted : null, 'Loads posted', 'route', 'carriers'),
            stat(dd.posts ? (dd.posts.accepted || 0) + ' · ' + (dd.posts.declined || 0) + ' · ' + (dd.posts.expired || 0) : null, 'Acc · dec · exp', 'trend', 'carriers', 'Posts accepted · declined · expired'),
            stat(k && k.avg_rpm != null ? '$' + Number(k.avg_rpm).toFixed(2) : null, 'Avg $/mi', 'trend', 'performance'),
            stat(k && k.deadhead_pct != null ? k.deadhead_pct + '%' : null, 'Deadhead', 'fuel', 'performance'),
            stat(money(owed), 'Owed', 'wallet', 'money'),
          ]),
        ]),
        el('div', { class: 'd3-hact' }, [
          el('div', { class: 'd3-ring', title: 'Readiness = identity 20 · skills test 20 · coverage 20 · trial performance 20 · compliance 20' }, [
            el('div', { html: '<svg width="92" height="92" viewBox="0 0 92 92"><circle cx="46" cy="46" r="39" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="8"/><circle cx="46" cy="46" r="39" fill="none" stroke="#0883F7" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 46 46)"/></svg>' }),
            el('b', null, [String(rd.total), el('em', null, 'READINESS')]),
          ]),
          el('div', { class: 'd3-hbtns' }, [primaryAction() || '', btn('Message', () => go('messages'), 'dk', 'chat'),
            el('div', { style: 'display:flex;gap:8px' }, [el('a', { class: 'd3-btn dk', style: 'flex:1;justify-content:center', href: '/app/agent/', target: '_blank', rel: 'noopener' }, [icon('ext', 15), 'Portal']), moreMenu()])]),
        ]),
      ]),
      rail(),
    ]);
  }
  function rail() {
    const dd = state.dd; const pp = dd.profile; const t = state.test || {}; const st = pp.status;
    const order = ['applied', 'screening', 'skills_test', 'trial', 'verified', 'active'];
    const idx = order.indexOf(st);
    const firstAssign = (dd.assignments || []).map((a) => a.assigned_at).sort()[0];
    const steps = [
      { l: 'Applied', s: dShort(pp.created_at) + ((pp.skills || {}).cv_doc ? ' · CV' : '') + ((pp.skills || {}).id_doc ? ' + ID' : ''), done: true },
      { l: 'Screened', s: idx >= 2 ? dShort(pp.reviewed_at) : (st === 'screening' ? 'in progress' : '—'), done: idx >= 2, now: st === 'screening' },
      { l: 'Skills test', s: t.state === 'scored' ? dShort(t.reviewed_at) + ' · ' + (t.staff_score != null ? t.staff_score + ' / ' + t.max_score : t.decision) : t.state === 'submitted' ? 'submitted · grade it' : t.state === 'in_progress' ? 'in progress now' : t.state === 'invited' ? 'invited · not started' : t.state === 'expired' ? 'invite expired' : '—', done: t.state === 'scored' && t.decision === 'pass', now: ['submitted', 'in_progress', 'invited'].includes(t.state) || st === 'skills_test', bad: t.state === 'scored' && t.decision === 'fail' },
      { l: 'Carrier agreed', s: firstAssign ? dShort(firstAssign) + ' · ' + (dd.assignments || []).filter((a) => a.status === 'active').length + ' active' : '—', done: !!firstAssign },
      { l: 'Paid trial', s: pp.trial_start ? dShort(pp.trial_start) + ' → ' + dShort(pp.trial_end) : '—', done: idx >= 4, now: st === 'trial' },
      { l: 'Active', s: st === 'active' ? 'earning' : st === 'verified' ? 'verified · assign a carrier' : '—', done: st === 'active', now: st === 'verified' },
    ];
    if (['suspended', 'rejected', 'withdrawn'].includes(st)) steps.push({ l: STL[st][0], s: dShort(pp.reviewed_at), bad: true });
    return el('div', { class: 'd3-rail' }, steps.map((x) => el('div', { class: 'd3-st ' + (x.bad ? 'bad' : x.now ? 'now' : x.done ? 'done' : 'todo') }, [
      el('div', { class: 'd' }, icon(x.bad ? 'x' : x.now ? 'timer' : x.done ? 'check' : 'dot', 13)), el('div', null, [el('b', null, x.l), el('span', null, x.s)])])));
  }

  const TABS = [['overview', 'Overview', 'grid'], ['test', 'Skills test', 'clipboard'], ['carriers', 'Carriers & trucks', 'truck'], ['performance', 'Performance', 'trend'], ['loads', 'Loads', 'route'], ['money', 'Money', 'wallet'], ['messages', 'Messages', 'chat'], ['timeline', 'Timeline', 'activity'], ['documents', 'Documents', 'doc']];
  function trialOpen() { const s = (state.trial && state.trial.summary) || {}; return Number(s.open_bad || 0) + Number(s.open_feedback || 0); }
  function tabCounts() {
    const t = state.test || {}; const live = (state.dd.assignments || []).filter((a) => a.status === 'active');
    const owed = (state.comm || []).filter((c) => c.status === 'approved' || c.status === 'draft').reduce((a, c) => a + Number(c.amount || 0), 0);
    const unread = (state.dd.assignments || []).reduce((a, x) => a + Number(x.unread || 0), 0);
    const open = (state.bookings || []).filter((b) => ['pending_rc', 'rc_received', 'approved', 'dispatched', 'picked_up'].includes(b.status)).length;
    return { test: t.state === 'scored' && t.staff_score != null ? [String(t.staff_score), false] : t.state === 'submitted' ? ['grade', true] : null, carriers: [String(live.length), false], loads: open ? [String(open), (state.bookings || []).some((b) => b.status === 'rc_received')] : null, money: owed ? [money(owed), true] : null, messages: unread ? [String(unread), true] : null, performance: trialOpen() ? [String(trialOpen()), true] : null };
  }
  function tabs() {
    const c = tabCounts();
    return el('div', { class: 'd3-tabs' }, TABS.map(([k2, l, ic]) => el('a', { class: k2 === tab ? 'on' : '', onClick: () => go(k2) }, [icon(ic, 15), l, c[k2] ? el('i', { class: c[k2][1] ? 'hot' : '' }, c[k2][0]) : '']))
      .concat([el('div', { class: 'kb' }, [kbd('←'), kbd('→'), ' tabs · ', kbd('Esc'), ' roster'])]));
  }

  // ---- shared card builders
  // Dec 2026 v2: the card's deep link is a quiet copy button — the mono chip squeezed the title and the buttons
  const copyLink = (t) => el('button', { class: 'd3-cl', type: 'button', title: 'Copy the link to this card', 'aria-label': 'Copy the link to this card', onClick: () => { const u = location.origin + location.pathname + '#/dispatcher?id=' + id + '&tab=' + t; try { navigator.clipboard.writeText(u); toast('Link copied'); } catch (_) { toast(u); } } }, icon('link', 14));
  const card = (title, sub, ic, body, actions, link) => el('div', { class: 'd3-card' }, [
    el('div', { class: 'd3-ch' }, [el('div', { class: 'ico' }, icon(ic, 15)), el('div', null, [el('h3', null, title), sub ? el('div', { class: 'sub' }, sub) : '']),
      el('div', { class: 'sp' }, (actions || []).concat([link ? copyLink(link) : '']))]), body]);

  function nbaCard() {
    const acts = nextActions(state.dd, state.test, state.kpi, state.bookings, state.comm, go, act);
    const TONE = { o: ['rgba(252,83,5,.12)', '#c2410c'], b: ['rgba(8,131,247,.12)', '#0466c8'], v: ['rgba(124,58,237,.12)', '#6d28d9'] };
    const rows = acts.slice(0, 4).map((a) => el('div', { class: 'row' }, [el('div', { class: 'ic', style: 'background:' + TONE[a.tone][0] + ';color:' + TONE[a.tone][1] }, icon(a.ic, 16)),
      el('div', { style: 'flex:1;min-width:0' }, [el('b', null, a.title), el('p', null, a.body)]), btn(a.label, a.fn, a.rank <= 2 ? 'p' : '', 'arrow')]));
    return el('div', { class: 'd3-card d3-nba' }, [
      el('div', { class: 'd3-ch', style: 'border-bottom:0;padding-bottom:6px' }, [el('div', { class: 'ico', style: 'background:rgba(252,83,5,.12);color:#c2410c' }, icon('flame', 15)),
        el('div', null, [el('h3', null, 'Next best action'), el('div', { class: 'sub' }, acts.length ? 'Ranked by what unblocks money or a decision today' : 'Nothing is waiting on you for this dispatcher')]),
        el('div', { class: 'sp' }, [acts.length > 4 ? pill('+' + (acts.length - 4) + ' more', 'line') : ''])]),
      rows.length ? el('div', null, rows) : el('div', { class: 'd3-empty', style: 'padding:6px 18px 16px;text-align:left' }, 'All clear.'),
    ]);
  }
  function readinessCard() {
    const rd = readiness(state.dd, state.test, state.kpi, state.bookings, state.comm);
    const weakest = rd.parts.slice().sort((a, b) => (a.pts / a.max) - (b.pts / b.max))[0];
    return card('Readiness breakdown', 'Identity 20 · skills test 20 · coverage 20 · trial performance 20 · compliance 20 — computed, nothing hand-typed', 'target',
      el('div', { class: 'd3-pad d3-bars', style: 'padding-top:6px' }, rd.parts.map((p) => el('div', { class: 'b' }, [
        el('span', null, [icon(p.ic, 14), p.label]),
        el('div', { class: 'd3-tr' }, el('i', { style: 'width:' + Math.round(100 * p.pts / p.max) + '%;background:' + (p.pts / p.max >= .8 ? 'var(--ok)' : p.pts / p.max >= .5 ? 'var(--b)' : 'var(--o)') })),
        el('span', { class: 'd3-mono d3-mut' }, p.pts + '/' + p.max),
        el('a', { class: 'd3-lnk', onClick: () => go(p.tab) }, [p.note || p.tab, icon('chev', 12)]),
      ])).concat([weakest && weakest.note ? el('div', { style: 'display:flex;gap:9px;align-items:flex-start;margin-top:10px;padding:10px 12px;border-radius:10px;background:#fff7f2;font-size:12.2px;color:#7c2d12' }, [el('span', { style: 'color:#c2410c;margin-top:2px' }, icon('alert', 15)), el('div', null, [el('b', null, weakest.label + ' is holding the score down. '), weakest.note])]) : ''])),
      [], 'overview');
  }
  // bl_disp_0555 — the standing rules, this dispatcher's call counts, and the switches (warn → enforce) + the CC call-reason list
  // bl_disp_0555 UI pass (15 Oct 2026) — premium layout: the two switches as status tiles, three count tiles, WHO is waiting and why, rules folded.
  const RL_MODE = { off: ['Off', 'off'], warn: ['Warn', 'warn'], enforce: ['Enforced', 'enf'] };
  const RL_WHY = (av, days) => ({
    never: 'Has never posted availability',
    stale: 'Last post ' + (av.last_label || '—') + ' — older than ' + days + ' days',
    dispatcher_only: 'Only the dispatcher entered it — that never counts',
    no_trucks: 'No truck on file yet — the carrier adds a truck first',
  }[av.reason] || 'Has not posted availability');
  function rulesCard() {
    const dd = state.dd || {}; const cs = dd.calls || {}; const ru = dd.rules || {};
    const gate = ru.availability_gate_mode || 'warn', rule = ru.call_rule_mode || 'warn', days = Number(ru.availability_fresh_days || 7);
    const urgent = Number(cs.urgent || 0), off = Number(cs.offpolicy || 0);
    const wl = (dd.assignments || []).filter((a) => a.status === 'active' && a.availability && a.availability.fresh === false);
    // bl_comm_0557 — a carrier with no truck yet is listed (with why) but is not "waiting for availability": they cannot post.
    const waiting = Math.max(Number(cs.waiting_availability || 0), wl.filter((a) => a.availability.reason !== 'no_trucks').length);
    const mode = (label, m) => { const [txt, cls] = RL_MODE[m] || RL_MODE.warn; return el('div', { class: 'd3-rl-mode ' + cls }, [el('i', { class: 'dt' }), el('div', null, [el('span', null, label), el('b', null, txt)])]); };
    const stat = (n, label, tone, tip) => el('div', { class: 'd3-rl-stat ' + tone, title: tip }, [el('b', null, String(n)), el('span', null, label)]);
    return card('Rules & call reasons', 'What every dispatcher follows · this dispatcher, last 7 days', 'shield', el('div', { class: 'd3-pad' }, [
      el('div', { class: 'd3-rl-modes' }, [mode('Gate', gate), mode('Call rule', rule), el('div', { class: 'd3-rl-mode days' }, [el('i', { class: 'dt' }), el('div', null, [el('span', null, 'Post lasts'), el('b', null, days + ' days')])])]),
      el('div', { class: 'd3-rl-stats' }, [
        stat(waiting, waiting === 1 ? 'carrier has not posted availability' : 'carriers have not posted availability', waiting ? (gate === 'enforce' ? 'red' : 'amber') : 'ok', 'Carriers of this dispatcher with no availability post of their own in the last ' + days + ' days'),
        stat(urgent, 'urgent calls', urgent > 5 ? 'amber' : 'blue', 'Calls after the intro with an urgent reason (pickup < 24 h, in-transit problem, broker needs an answer, carrier asked)'),
        stat(off, 'outside the rule', off ? 'amber' : 'ok', 'Non-urgent calls after the intro. Warn: allowed but counted here. Enforce: the phone refuses them.'),
      ]),
      wl.length ? el('div', { class: 'd3-rl-wait' }, [
        el('div', { class: 'hd' }, [icon('clock', 13), gate === 'enforce' ? 'Availability not posted by the carrier · board hidden' : 'Availability not posted by the carrier · nothing blocked (warn)']),
        ...wl.map((a) => el('div', { class: 'r' }, [el('b', null, a.carrier || 'Carrier'), el('span', null, RL_WHY(a.availability, days))])),
        el('div', { class: 'ft' }, gate === 'off' ? 'Gate is off — no reminders go out.' : 'The portal reminds each carrier once a day until they post. The dispatcher does not chase it by phone.'),
      ]) : el('div', { class: 'd3-rl-ok' }, [icon('check', 13), waiting ? 'Waiting carriers are not listed on this screen yet' : 'Every carrier has a fresh availability post']),
      el('details', { class: 'd3-rl-rules' }, [
        el('summary', null, [icon('book', 14), el('span', null, 'The ' + STANDING_RULES.length + ' standing rules'), el('em', null, 'show'), icon('chev', 13)]),
        ...STANDING_RULES.map((r, i) => el('div', { class: 'd3-rl-rule' }, [el('i', null, String(i + 1)), el('div', null, [el('b', null, r[0]), r[1]])])),
      ]),
      Array.isArray(cs.recent) && cs.recent.length ? el('div', { class: 'd3-rl-calls' }, [el('div', { class: 'd3-sec', style: 'margin-bottom:4px' }, 'Recent urgent / off-rule calls'),
        ...cs.recent.slice(0, 6).map((c) => el('div', { class: 'r' }, [
          pill(c.policy === 'urgent' ? 'Urgent' : 'Outside the rule', c.policy === 'urgent' ? 'blue' : 'orange'),
          el('div', null, [el('b', null, c.carrier || 'Carrier'), el('span', null, dShort(c.at) + ' · ' + (c.reason || '—') + (c.answered ? '' : ' · no answer') + (c.note ? ' — ' + c.note : ''))])]))]) : '',
      btn('Modes & call reasons', rulesDrawer, 'p', 'cog', { style: 'width:100%;justify-content:center;margin-top:12px' }),
    ]));
  }
  async function rulesDrawer() {
    const [cfg, rs] = await Promise.all([ccDispDeskConfig().catch(() => []), ccDispCallReasons().catch(() => ({}))]);
    const cfgRows = Array.isArray(cfg) ? cfg : []; const val = (k) => { const r = cfgRows.find((x) => x.key === k); return r ? (r.value || '') : ''; };
    const save = async (key, v, okMsg) => { const r = await ccDispDeskConfigSet(key, v).catch((e) => ({ error: humanizeError(e) })); if (r && r.error) { toast(r.error); return false; } toast('✓ ' + okMsg); rerender('dd'); return true; };
    const section = (title, why, body) => el('div', { class: 'd3-dsec' }, [el('h4', null, title), why ? el('div', { class: 'why' }, why) : '', body]);
    // one radio-card group per switch; Enforce asks first (it changes what carriers and dispatchers can do)
    const choose = (key, cur, opts, label) => {
      const wrap = el('div', { class: 'd3-opts' });
      const paint = (v) => mount(wrap, opts.map(([code, title, effect, confirm]) => el('button', { type: 'button', class: 'd3-opt' + (code === v ? ' on' : ''), onClick: async () => {
        if (code === v) return;
        if (confirm && !(await askConfirm(confirm[0], { body: confirm[1], danger: true }))) return;
        if (await save(key, code, label + ' → ' + title)) { v = code; paint(v); }
      } }, [el('b', null, title), el('span', null, effect)])));
      paint(cur); return wrap;
    };
    const body = el('div', { class: 'd3-rl-drawer' });
    body.appendChild(el('div', { class: 'd3-rl-intro' }, [icon('shield', 16), el('div', null, [el('b', null, 'Start in Warn, enforce when carriers post. '),
      'Warn blocks nothing: carriers get one reminder a day, and CC shows who is waiting and who called outside the rule. Flip the call rule to Enforce first, the availability gate a week later.'])]));
    body.appendChild(section('Availability gate', 'The carrier posts their own availability (a truck posting or a Trucks-tab line). A line the dispatcher enters never counts.',
      choose('availability_gate_mode', val('availability_gate_mode') || 'warn', [
        ['off', 'Off', 'No gate, no reminders, no chips.', null],
        ['warn', 'Warn', 'Chips + a daily reminder to the carrier. Nothing is blocked.', null],
        ['enforce', 'Enforce', 'Board hidden for a waiting carrier; the dispatcher cannot post or book for them.', ['Enforce the availability gate?', 'From now on a carrier with a dispatcher sees NO loads until they post availability, and their dispatcher cannot post or book for them. Carriers waiting right now are blocked immediately.']],
      ], 'Availability gate')));
    const days = el('input', { class: 'd3-in', type: 'number', min: '1', max: '30', value: val('availability_fresh_days') || '7', style: 'width:70px;text-align:center;font-weight:800' });
    const setDays = async (n) => { n = Math.min(30, Math.max(1, Number(n) || 7)); days.value = String(n); await save('availability_fresh_days', String(n), 'a post counts for ' + n + ' days'); };
    days.addEventListener('change', () => setDays(days.value));
    body.appendChild(section('A post counts for', 'After this many days without a new post the carrier is "waiting for availability" again.',
      el('div', { class: 'd3-step' }, [btn('−', () => setDays(Number(days.value) - 1), 'sm'), days, btn('+', () => setDays(Number(days.value) + 1), 'sm'), el('span', { class: 'd3-mut', style: 'font-weight:700;font-size:12.5px' }, 'days')])));
    body.appendChild(section('Call rule after the intro', 'Each carrier gets ONE intro call (it counts once an answered call had the reason "intro"). After that only urgent reasons. Every call needs a reason; calling back within 30 min of the carrier’s own call needs none.',
      choose('call_rule_mode', val('call_rule_mode') || 'warn', [
        ['warn', 'Warn', 'A non-urgent call after the intro still goes through, but it is counted as "outside the rule" and staff is notified.', null],
        ['enforce', 'Enforce', 'The phone refuses a non-urgent call after the intro — it goes in the thread instead.', ['Enforce the call rule?', 'After the intro call, the dispatcher phone will refuse every call whose reason is not urgent. Urgent reasons (pickup within 24 h, in-transit problem, broker needs an answer, carrier asked) still go through.']],
      ], 'Call rule')));
    // call reasons — the list the phone shows in "Why this call?"
    const list = el('div');
    const sw = (checked, disabled, label, tone) => { const i = el('input', { type: 'checkbox', checked: checked ? '' : undefined, disabled: disabled ? '' : undefined }); return [i, el('label', { class: 'd3-sw ' + (tone || '') }, [i, label])]; };
    const paintReasons = (data) => {
      const rows = (data.reasons || []).slice().sort((a, b) => (a.sort ?? 100) - (b.sort ?? 100));
      const row = (r) => {
        const fixed = ['intro', 'callback'].includes(r.code);
        const lab = el('input', { class: 'd3-in', value: r.label || '', style: 'flex:1;min-width:180px;font-weight:700' });
        const hint = el('input', { class: 'd3-in', value: r.hint || '', placeholder: 'Hint the dispatcher sees under this reason', style: 'flex:1;min-width:180px;font-size:12px' });
        const [urg, urgL] = sw(r.urgent, fixed, 'Urgent', 'o'); const [act, actL] = sw(r.active, fixed, 'On');
        const srt = el('input', { class: 'd3-in', type: 'number', value: r.sort ?? 100, title: 'Order in the phone list (lower = higher)', style: 'width:62px;text-align:center' });
        const saveB = btn('Save', async () => { const x = await ccDispCallReasonSet({ code: r.code, label: lab.value, urgent: urg.checked, active: act.checked, sort: Number(srt.value) || 100, hint: hint.value }).catch((e) => ({ error: humanizeError(e) })); if (x && x.error) { toast(x.error); return; } toast('✓ ' + (lab.value || r.code) + ' saved'); paintReasons(x); }, 'sm p', 'check', { disabled: '' });
        [lab, hint, srt].forEach((n) => n.addEventListener('input', () => { saveB.disabled = false; }));
        [urg, act].forEach((n) => n.addEventListener('change', () => { saveB.disabled = false; }));
        return el('div', { class: 'd3-rr' + (r.active ? '' : ' offr') }, [
          el('div', { class: 'top' }, [lab, el('code', null, r.code), fixed ? pill('always on', 'line', 'lock') : '']),
          hint,
          el('div', { class: 'ctl' }, [urgL, actL, el('span', { class: 'd3-mut', style: 'font-size:11.5px;font-weight:700' }, 'Order'), srt, el('span', { style: 'flex:1' }), saveB]),
        ]);
      };
      const grp = (title, sub, arr) => arr.length ? el('div', { class: 'd3-rgrp' }, [el('div', { class: 'gh' }, [el('b', null, title), el('span', null, sub)]), ...arr.map(row)]) : '';
      mount(list, [
        grp('Urgent — allowed any time', 'These still go through after the intro call', rows.filter((r) => r.urgent)),
        grp('Intro period only', 'Before the intro call only — afterwards they count as "outside the rule"', rows.filter((r) => !r.urgent)),
      ]);
    };
    paintReasons(rs || {});
    const code = el('input', { class: 'd3-in', placeholder: 'code (a-z, 0-9, _)', style: 'width:150px' }); const nlab = el('input', { class: 'd3-in', placeholder: 'What the dispatcher sees, e.g. "Detention at the shipper"', style: 'flex:1;min-width:200px' });
    const [nurg, nurgL] = sw(false, false, 'Urgent', 'o');
    const addB = btn('Add reason', async () => { const x = await ccDispCallReasonSet({ code: code.value, label: nlab.value, urgent: nurg.checked, active: true }).catch((e) => ({ error: humanizeError(e) })); if (x && x.error) { toast(x.error); return; } code.value = ''; nlab.value = ''; nurg.checked = false; toast('✓ added'); paintReasons(x); }, 'sm', 'plus');
    body.appendChild(section('Call reasons', 'Before every carrier call the phone asks "Why this call?" and offers this list. Urgent = still allowed after the intro. "intro" and "callback" are built in and cannot be switched off.',
      el('div', null, [list, el('div', { class: 'd3-radd' }, [el('b', null, 'New reason'), el('div', { class: 'row' }, [code, nlab, nurgL, addB])])])));
    openDrawer('Rules & call reasons', body, { size: 'lg' });
  }

  function carrierCard(a) {
    const sop = a.sop || {}; const quiet = (() => { const last = (state.bookings || []).filter((b) => b.carrier_org_id === a.carrier_org_id || b.carrier === a.carrier).map((b) => b.created_at).sort().pop(); return last ? { last, d: daysBetween(last, new Date()) } : null; })();
    const warn = a.status === 'active' && (!quiet || quiet.d >= 3);
    const bk = (state.bookings || []).filter((b) => b.carrier_org_id === a.carrier_org_id || b.carrier === a.carrier);
    const delivered = bk.filter((b) => ['delivered', 'invoiced', 'paid'].includes(b.status)).length;
    const rpm = bk.filter((b) => b.miles > 0).map((b) => Number(b.gross) / Number(b.miles)); const avgRpm = rpm.length ? rpm.reduce((x, y) => x + y, 0) / rpm.length : null;
    const under = bk.filter((b) => b.below_min).length;
    return el('div', { class: 'd3-cc ' + (a.status === 'paused' ? 'pause' : warn ? 'warn' : '') }, [
      el('div', { class: 'h' }, [el('div', { class: 'lg', style: 'background:' + hue(a.carrier_org_id) }, initials(a.carrier)),
        el('div', { style: 'flex:1;min-width:0' }, [el('b', { style: 'font-size:14px' }, a.carrier || a.carrier_org_id), ' ', a.status === 'active' ? (warn ? pill('Needs attention', 'orange', 'alert') : pill('Active', 'green')) : pill(a.status, 'amber'), ' ', a.carrier_mc ? pill('MC ' + a.carrier_mc, 'line') : '',
          el('div', { class: 'd3-mut', style: 'font-size:11.8px;margin-top:2px' }, 'Assigned ' + dShort(a.assigned_at) + (a.carrier_ack_at ? ' · owner confirmed ' + dShort(a.carrier_ack_at) : a.carrier_notified_at ? ' · intro sent ' + dShort(a.carrier_notified_at) + ', not confirmed yet' : ' · intro e-mail not sent') + (a.end_reason && a.status === 'paused' ? ' · ' + a.end_reason : ''))]),
      ]),
      // Dec 2026 v2: one aligned action bar at the foot of the card (was a wrapped row beside the name)
      el('div', { class: 'd3-cc-acts' }, [
        el('a', { class: 'd3-btn sm', href: '#/carriers?id=' + encodeURIComponent(a.carrier_org_id), title: 'Open the carrier 360' }, [icon('ext', 14), 'Carrier 360']),
        btn('SOP', () => editSop(a), 'sm g', 'doc'), btn('Thread' + (a.unread ? ' · ' + a.unread : ''), () => go('messages'), 'sm g', 'chat'),
        // bl_disp_0408 — release / withdraw the dispatcher's LoadBoot line + mailbox + WhatsApp in the carrier's Dispatcher tab
        a.status !== 'ended' ? btn(a.contact_released_at ? 'Contact released ✓' : 'Release contact', async () => {
          const rel = !a.contact_released_at;
          if (!(await askConfirm(rel ? 'Release contact details to ' + (a.carrier || 'the carrier') + '?' : 'Hide the contact details again?', { body: rel ? 'The carrier\'s Dispatcher tab shows the LoadBoot line, the @loadboot.com mailbox and the company WhatsApp, plus the call log and loads. The owner gets an in-app notice and one e-mail (dispatcher.contact.released). Only do this once the line and mailbox are provisioned.' : 'The carrier loses the call / WhatsApp / e-mail buttons and the call log until you release again. No e-mail is sent.', danger: !rel }))) return;
          const note = await askReason(rel ? 'Note for the audit log (optional)' : 'Why hide it? (audit log)'); if (note === null) return;
          const r = await ccDispatcherContactRelease(a.id, rel, note || null).catch((e) => ({ error: humanizeError(e) })); if (r && r.error) { toast(r.error); return; }
          toast(rel ? 'Released — carrier notified.' : 'Contact details hidden.'); await load(); rerender('dd');
        }, 'sm ' + (a.contact_released_at ? 'g' : ''), a.contact_released_at ? 'check' : 'phone') : null,
        btn(a.carrier_notified_at ? 'Re-send intro' : 'Send intro', async () => { if (!(await askConfirm('Send the intro e-mail to ' + (a.carrier || 'the carrier') + '?', { body: 'Branded e-mail to the owner: what the dispatcher can and cannot see, how a load moves, the one-channel rule, the SOP rules, and a one-tap "Got it" link.' }))) return; const r = await ccDispatcherResendIntro(a.id).catch((e) => ({ error: humanizeError(e) })); if (r && r.error) { toast(r.error); return; } toast('✓ intro sent to ' + r.to); rerender('dd'); }, 'sm g', 'send'),
        el('span', { class: 'gap' }),
        a.status === 'active' ? btn('Pause', async () => { const reason = await askReason('Pause this assignment — why? (dispatcher + carrier see it)'); if (reason === null) return; const r = await ccDispatcherUnassign(a.id, reason, true).catch((e) => ({ error: humanizeError(e) })); if (r && r.error) { toast(r.error); return; } toast('✓ paused'); rerender('dd'); }, 'sm g', 'pause') : '',
        // bl_disp_0534 — carrier unreachable: the flag, and after 48 h the one-click end (reason prefilled; nothing ends by itself)
        a.flagged_at ? el('span', { class: 'd3-pill amber', title: 'Flagged ' + new Date(a.flagged_at).toLocaleString() + (a.flag_stats ? ' · ' + (a.flag_stats.attempts || 0) + ' attempts on ' + (a.flag_stats.days || 0) + ' days, none answered' : '') }, 'Carrier unreachable' + (a.unreachable_end_ready ? ' · 48 h' : '')) : '',
        a.flagged_at && a.status === 'active' ? el('button', { class: 'd3-btn sm', type: 'button', title: 'They called / texted / e-mailed somewhere LoadBoot cannot see — clear the flag by hand', onClick: async () => {
          const note = await askReason('Carrier made contact — clear the flag', { optional: true, rows: 3, submitLabel: 'Clear flag', placeholder: 'How did they reach us? (optional)', note: 'Answered calls, inbound calls, WhatsApp/SMS replies, thread messages, e-mail replies and portal logins clear it by themselves within the hour. Use this for anything else.' });
          if (note === null) return;
          const r = await ccDispatcherUnreachableClear(a.id, note || null).catch((e) => ({ error: humanizeError(e) }));
          if (r && r.error) { toast(r.error); return; }
          toast('✓ flag cleared'); rerender('dd');
        } }, 'Carrier made contact') : '',
        a.flagged_at && a.unreachable_end_ready && a.status === 'active' ? el('button', { class: 'd3-btn sm danger', type: 'button', onClick: async () => {
          const st = a.flag_stats || {};
          const pre = 'Carrier unresponsive: ' + (st.attempts || 0) + ' call attempts on ' + (st.days || 0) + ' days with none answered, no reply on any channel, e-mailed ' + (a.flagged_at ? new Date(a.flagged_at).toLocaleDateString() : '') + ', no contact in 48 hours. Assignment ended so the dispatcher can take another carrier; the carrier can restart from their portal.';
          const reason = await askReason('End assignment — carrier unresponsive', { value: pre, rows: 6, submitLabel: 'End assignment', note: 'Reason is prefilled from the call record; edit if you like. Dispatcher + carrier see it.' });
          if (reason === null) return;
          const r = await ccDispatcherUnassign(a.id, reason, false).catch((e) => ({ error: humanizeError(e) }));
          if (r && r.error) { toast(r.error); return; }
          toast('✓ ended — carrier unresponsive'); rerender('dd');
        } }, 'End assignment — carrier unresponsive') : '',
        btn('End', async () => { if (!(await askConfirm('End this assignment?', { body: 'The carrier frees up for reassignment and is told LoadBoot dispatch covers the truck. Blocked while loads are moving unless you add "force".', danger: true }))) return; const reason = await askReason('Reason (dispatcher + carrier see it)'); if (reason === null) return; const r = await ccDispatcherUnassign(a.id, reason, false).catch((e) => ({ error: humanizeError(e) })); if (r && r.error) { toast(r.error); return; } toast('✓ ended'); rerender('dd'); }, 'sm danger', 'x')]),
      fieldSourcesPanel(a.carrier_org_id, true),   // bl_disp_0459
      el('div', { class: 'd3-spec' }, [
        // bl_disp_0555 — the carrier's own availability post (7-day rule) + the one intro call
        el('div', null, [el('b', null, [icon('cal', 11), 'Availability']), a.availability ? (a.availability.fresh ? el('span', { style: 'color:#15803d' }, '✓ posted ' + a.availability.last_label + ' · ' + (a.availability.trucks || 0) + ' truck' + (a.availability.trucks === 1 ? '' : 's')) : el('span', { style: 'color:' + (a.availability.blocked ? '#b91c1c' : '#b45309') }, (a.availability.chip || 'Waiting for availability') + (a.availability.blocked ? ' · board hidden' : ''))) : '—']),
        el('div', null, [el('b', null, [icon('phone', 11), 'Intro call']), a.intro_call_at ? 'done ' + dShort(a.intro_call_at) + ' · urgent only since' : el('span', { style: 'color:#b45309' }, a.status === 'active' ? 'pending' + (a.intro_last ? ' · ' + introLastText(a.intro_last) : a.intro_last === null ? ' — no attempt yet' : '') : '—')]),
        el('div', null, [el('b', null, [icon('truck', 11), 'Trucks']), String(a.trucks || 0) + ' active']),
        el('div', null, [el('b', null, [icon('user', 11), 'Contact']), a.carrier_contact || '—']),
        el('div', null, [el('b', null, [icon('dollar', 11), 'Floor']), sop.min_rate ? '$' + Number(sop.min_rate).toFixed(2) + '/mi' + (sop.min_rate_note ? ' · ' + sop.min_rate_note : '') : el('span', { style: 'color:#b45309' }, 'no floor set')]),
        el('div', null, [el('b', null, [icon('layers', 11), 'Scope']), sop.scope_value || (sop.scope_type ? sop.scope_type : '—')]),
        el('div', null, [el('b', null, [icon('route', 11), 'Lanes / equipment']), [sop.lanes, sop.equipment].filter(Boolean).join(' · ') || '—']),
        el('div', null, [el('b', null, [icon('cal', 11), 'Last load']), quiet ? dShort(quiet.last) + (quiet.d >= 3 ? ' · ' + quiet.d + ' days quiet' : '') : 'none since assignment']),
      ]),
      el('div', { class: 'd3-cc-tags' }, [pill(bk.length + ' loads booked', 'blue'), delivered ? pill(delivered + ' delivered', 'green') : '', avgRpm != null ? pill('avg $' + avgRpm.toFixed(2) + '/mi', '') : '', under ? pill(under + ' booked under floor', 'amber') : '', !sop.min_rate ? pill('No SOP floor', 'red', 'alert') : '']),
    ]);
  }
  // ---- Dec 2026: searchable carrier picker. Was a <select> of the 100 newest carriers (cc_list_carriers' default
  // p_limit), so older ACTIVE carriers could not be chosen at all. Now: every active carrier (server cap 500), searched
  // in the browser by company, MC, USDOT, contact, e-mail, home base or equipment; when the list is at the server cap,
  // each search also asks the server (company / e-mail / MC) so nothing beyond the first 500 is hidden.
  const CAR_CAP = 500;
  const carRow = (c) => ({ id: c.id || c.org_id || c.carrier_id, name: c.company || c.name || c.legal_name || null, contact: c.contact_name || null,
    email: c.email || null, phone: c.phone || null, mc: c.mc || null, dot: c.dot || null, status: c.status || null,
    eq: Array.isArray(c.equipment_types) ? c.equipment_types.filter(Boolean) : [], base: c.home_base || null,
    docOk: c.doc_approved != null ? Number(c.doc_approved) : null, docPend: c.doc_pending != null ? Number(c.doc_pending) : null, created: c.created_at || null });
  async function loadCarriers() {
    if (state.carriersLoading) return state.carriersLoading;
    state.carriersLoading = (async () => {
      const r = await getCarriersDirectory({ status: 'active', limit: CAR_CAP }); const arr = Array.isArray(r) ? r : (r && r.rows) || [];
      state.carriers = arr.map(carRow).filter((c) => c.id).sort((x, y) => String(x.name || '~').localeCompare(String(y.name || '~')));
      state.carriersCapped = arr.length >= CAR_CAP; state.carriersErr = null;
    })().catch((e) => { state.carriersErr = humanizeError(e); }).finally(() => { state.carriersLoading = null; });
    return state.carriersLoading;
  }
  const carHay = (c) => [c.name, c.contact, c.email, c.mc, c.dot, c.mc ? 'mc' + c.mc : '', c.dot ? 'dot' + c.dot : '', c.base, c.eq.join(' ')].filter(Boolean).join(' ').toLowerCase();
  // bl_disp_0481: the SOP drawer is module-level (sopDrawer) so CC → Carrier choices runs the identical flow.
  function editSop(a, onSave) {
    return sopDrawer(a, onSave || (async (sop) => {
      const r = await ccDispatcherSop(a.id, sop).catch((e) => ({ error: humanizeError(e) }));
      if (r && r.error) { toast(r.error); return false; }
      toast('✓ SOP saved — the dispatcher sees it in Trucks'); rerender('dd'); return true;
    }), { assign: !!onSave });
  }
  function assignPicker() {
    const pp = state.dd.profile;
    if (!['trial', 'verified', 'active'].includes(pp.status)) return el('div', { class: 'd3-mut', style: 'font-size:12.3px' }, 'Carriers can be assigned once the dispatcher is on trial, verified or active.');
    const mine = new Set((state.dd.assignments || []).filter((a) => a.status === 'active' || a.status === 'paused').map((a) => String(a.carrier_org_id)));
    const isMine = (c) => mine.has(String(c.id));
    let open = false; let q = ''; let hi = 0; let picked = null; let shown = []; let remote = null; let tmr = null; let seq = 0;
    const input = el('input', { class: 'd3-cp-q', type: 'search', placeholder: 'Search active carriers — company, MC, USDOT, contact, city, equipment…', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Search carriers', role: 'combobox', 'aria-expanded': 'false' });
    const list = el('div', { class: 'd3-cp-list', role: 'listbox' });
    const meta = el('div', { class: 'd3-cp-meta' });
    const chosen = el('div', { class: 'd3-cp-chosen' });
    const box = el('div', { class: 'd3-cp' }, [el('div', { class: 'd3-cp-field' }, [icon('search', 16), input]), list]);
    const assignBtn = btn('Assign — SOP first', () => {
      if (!picked) { toast('Pick a carrier'); input.focus(); return; }
      const c = picked;
      editSop({ carrier_org_id: c.id, carrier: c.name, sop: {} }, async (sop) => {
        const r = await ccDispatcherAssign(id, c.id, sop).catch((e) => ({ error: humanizeError(e) }));
        if (r && r.error) { toast(r.error); return false; }
        toast('✓ assigned — carrier and dispatcher notified'); rerender(); return true;
      });
    }, 'p', 'handshake', { disabled: '' });
    const na = (t) => el('span', { class: 'na' }, t);
    const ids = (c) => [c.mc ? 'MC ' + c.mc : null, c.dot ? 'USDOT ' + c.dot : null].filter(Boolean).join(' · ');
    function row(c, i) {
      const own = isMine(c);
      return el('div', { class: 'd3-cp-row' + (i === hi ? ' hi' : '') + (own ? ' own' : ''), role: 'option', 'aria-selected': i === hi ? 'true' : 'false',
        onMousedown: (e) => { e.preventDefault(); if (!own) choose(c); }, onMouseenter: () => { if (hi !== i) { hi = i; paintRows(); } } }, [
        el('div', { class: 'lg', style: 'background:' + hue(c.id) }, initials(c.name || '?')),
        el('div', { class: 'tx' }, [
          el('b', null, c.name || na('Company name not on file')),
          el('span', null, [ids(c) || na('MC / USDOT not on file'), ' · ', c.base || na('home base not on file')]),
        ]),
        el('div', { class: 'tg' }, [
          c.eq.length ? el('span', { class: 'eq', title: c.eq.join(', ') }, c.eq.slice(0, 2).join(' · ') + (c.eq.length > 2 ? ' +' + (c.eq.length - 2) : '')) : el('span', { class: 'eq na' }, 'equipment not on file'),
          own ? pill('Assigned here', 'blue') : c.docPend ? pill(c.docPend + ' doc' + (c.docPend > 1 ? 's' : '') + ' pending', 'amber') : '',
        ]),
      ]);
    }
    function paintRows() { [...list.children].forEach((n, i) => { if (n.classList.contains('d3-cp-row')) { n.classList.toggle('hi', i === hi); n.setAttribute('aria-selected', i === hi ? 'true' : 'false'); } }); }
    function filtered() {
      const terms = q.toLowerCase().replace(/[#,]/g, ' ').split(/\s+/).filter(Boolean);
      const base = state.carriers.slice();
      (remote || []).forEach((c) => { if (!base.some((b) => String(b.id) === String(c.id))) base.push(c); });
      return terms.length ? base.filter((c) => { const h = carHay(c); return terms.every((t) => h.includes(t)); }) : base;
    }
    function paint() {
      input.setAttribute('aria-expanded', open ? 'true' : 'false'); box.classList.toggle('open', open);
      const total = state.carriers.length;
      meta.textContent = '';
      if (state.carriersLoading && !total) meta.append(icon('timer', 12), ' Loading active carriers…');
      else if (state.carriersErr) meta.append(el('span', { style: 'color:var(--bad)' }, [icon('alert', 12), ' Could not load carriers — ' + state.carriersErr]));
      else meta.append(icon('truck', 12), ' ' + total + ' active carrier' + (total === 1 ? '' : 's') + (q ? ' · ' + filtered().length + ' match' : '') + (state.carriersCapped ? ' · list is at the ' + CAR_CAP + ' cap, searches also ask the server' : ''));
      if (!open) { list.textContent = ''; return; }
      shown = filtered(); if (hi >= shown.length) hi = Math.max(0, shown.length - 1);
      list.textContent = '';
      if (state.carriersLoading && !total) { list.append(el('div', { class: 'd3-cp-empty' }, 'Loading active carriers…')); return; }
      if (!shown.length) { list.append(el('div', { class: 'd3-cp-empty' }, q ? 'No active carrier matches “' + q + '”.' : 'No active carriers found.')); return; }
      shown.slice(0, 200).forEach((c, i) => list.append(row(c, i)));
      if (shown.length > 200) list.append(el('div', { class: 'd3-cp-empty' }, (shown.length - 200) + ' more — keep typing to narrow it down.'));
    }
    function paintChosen() {
      chosen.textContent = ''; assignBtn.disabled = !picked;
      if (!picked) return;
      const c = picked;
      chosen.append(el('div', { class: 'd3-cp-card' }, [
        el('div', { class: 'lg', style: 'background:' + hue(c.id) }, initials(c.name || '?')),
        el('div', { class: 'tx' }, [el('b', null, c.name || na('Company name not on file')), el('span', null, (ids(c) || 'MC / USDOT not on file') + ' · ' + (c.status || 'status unknown'))]),
        el('div', { class: 'grid' }, [
          el('div', null, [el('em', null, 'Contact'), c.contact || na('not on file')]),
          el('div', null, [el('em', null, 'Home base'), c.base || na('not on file')]),
          el('div', null, [el('em', null, 'Equipment'), c.eq.length ? c.eq.join(', ') : na('not on file')]),
          el('div', null, [el('em', null, 'Documents'), c.docOk == null ? na('not available') : c.docOk + ' approved' + (c.docPend ? ' · ' + c.docPend + ' pending' : '')]),
        ]),
        el('button', { class: 'x', type: 'button', title: 'Clear', onClick: () => { picked = null; input.value = ''; q = ''; paintChosen(); input.focus(); } }, icon('x', 14)),
      ]));
    }
    function choose(c) { picked = c; open = false; input.value = c.name || ids(c) || ''; q = ''; paint(); paintChosen(); assignBtn.focus(); }
    function serverSearch() {
      if (!state.carriersCapped || q.trim().length < 2) { remote = null; return; }
      const my = ++seq;
      getCarriersDirectory({ status: 'active', search: q.trim(), limit: 50 }).then((r) => { if (my !== seq) return; const arr = Array.isArray(r) ? r : (r && r.rows) || []; remote = arr.map(carRow).filter((c) => c.id); paint(); }).catch(() => {});
    }
    input.addEventListener('focus', () => { open = true; paint(); });
    input.addEventListener('blur', () => { setTimeout(() => { open = false; paint(); }, 120); });
    input.addEventListener('input', () => { q = input.value; hi = 0; open = true; if (picked && q !== (picked.name || '')) { picked = null; paintChosen(); } paint(); clearTimeout(tmr); tmr = setTimeout(serverSearch, 250); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); open = true; hi = Math.min(hi + 1, Math.max(0, Math.min(shown.length, 200) - 1)); paint(); const n = list.children[hi]; if (n) n.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, hi - 1); paint(); const n = list.children[hi]; if (n) n.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); const c = shown[hi]; if (open && c && !isMine(c)) choose(c); else if (picked) assignBtn.click(); }
      else if (e.key === 'Escape') { if (open) { e.stopPropagation(); open = false; paint(); } }
    });
    const wrap = el('div', { class: 'd3-cp-wrap' }, [
      el('div', { class: 'd3-cp-head' }, [el('div', null, [el('b', null, 'Assign a carrier'), el('span', null, 'Every active carrier on LoadBoot, searchable. Reminder: LoadBoot line and @loadboot.com mailbox first, then the carrier — the SOP is set before anything goes out.')])]),
      el('div', { class: 'd3-cp-bar' }, [box, assignBtn]), meta, chosen,
      el('div', { class: 'd3-cp-note' }, [icon('shield', 13), 'The carrier gets an e-mail + a confirm card in their portal saying exactly what the dispatcher can see — never bank details. They can pause the dispatcher themselves.']),
    ]);
    if (!state.carriers.length && !state.carriersErr) loadCarriers().then(() => { paint(); });
    paint();
    return wrap;
  }
  // ---- bl_disp_0442: the candidate's carrier choice (from the Fleet Book in their portal)
  function acceptChoice(c) { choiceAcceptFlow(c, state.dd.profile, id, () => rerender()); }
  function declineChoice(c) { choiceDeclineFlow(c, state.dd.profile.full_name, () => rerender()); }
  function choiceCards() {
    const pend = (state.choices || []).filter((c) => c.status === 'pending');
    return pend.map((c) => {
      const pp = state.dd.profile; const cr = c.carrier || {}; const dp = c.dispatcher || {};
      const m = CHOICE_MK[c.match_kind] || [String(c.match_kind || '').toUpperCase(), 'violet'];
      const gone = cr.still_available === false;
      const body = el('div', { class: 'd3-pad' }, [
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px' }, [el('b', { style: 'font-size:15px' }, cr.name || 'Carrier'), pill(m[0], m[1]), gone ? pill('No longer available — decline', 'red', 'alert') : '', Number(cr.competing) > 0 ? pill('Also chosen by ' + cr.competing + ' other' + (Number(cr.competing) === 1 ? '' : 's') + ' — accept one, the rest are told', 'amber', 'users') : '']),
        el('div', { class: 'd3-mut', style: 'font-size:12.5px;line-height:1.7' }, [
          'Chosen ' + dShort(c.created_at) + ' · carrier runs ' + ((cr.equipment || []).join(' / ') || 'equipment not on file') + ' · ' + (cr.trucks || 0) + ' truck' + (Number(cr.trucks) === 1 ? '' : 's') + (cr.home_base ? ' · ' + cr.home_base : '') + (cr.min_rpm != null ? ' · floor $' + Number(cr.min_rpm).toFixed(2) + '/mi' : ''),
          el('br'), 'Candidate knows ' + ((dp.equipment || []).join(' / ') || 'nothing listed') + (dp.years_exp != null ? ' · ' + dp.years_exp + ' yr US dispatch' : '') + (dp.score ? ' · test ' + dp.score : '') + ' · status ' + (pp.status || '—'),
        ]),
        c.note ? el('div', { style: 'margin-top:8px;padding:8px 10px;border-left:3px solid #FC5305;background:rgba(252,83,5,.06);font-size:12.5px;line-height:1.5' }, ['“', c.note, '”']) : '',
        el('div', { class: 'd3-acts' }, [
          btn(['trial', 'verified', 'active'].includes(pp.status) ? 'Accept — assign this carrier' : 'Accept — start trial + assign', () => acceptChoice(c), 'p', 'handshake', gone ? { disabled: '' } : {}),
          btn('Decline — candidate chooses again', () => declineChoice(c), 'danger', 'x'),
        ]),
      ]);
      return card('Carrier choice waiting', 'Picked by the candidate from the Fleet Book in their portal · the carrier stays open to other candidates until you accept one', 'handshake', body, [], 'carriers');
    });
  }
  // bl_disp_0443 — a carrier reported this dispatcher. Uphold = same-day suspension + permanent block (no reinstate,
  // no re-apply, assignment ended, line + mailbox released). Dismiss = the carrier is told, nothing changes.
  function reportCards() {
    const reps = state.reports || [];
    const open = reps.filter((r) => r.status === 'open' || r.status === 'reviewing');
    const upheld = reps.filter((r) => r.status === 'upheld');
    const out = [];
    if (upheld.length) {
      const u = upheld[0];
      out.push(card('Permanently blocked', 'A carrier report of contact outside LoadBoot channels was upheld ' + dShort(u.decided_at) + ' · no reinstate, no re-apply', 'alert',
        el('div', { class: 'd3-pad d3-mut', style: 'font-size:12.5px;line-height:1.6' }, [el('b', { style: 'color:#dc2626' }, (u.carrier || {}).name || 'Carrier'), ' · ' + (u.kind_label || u.kind) + (u.contact_seen ? ' · seen: ' + u.contact_seen : ''), u.decision_note ? el('div', null, '“' + u.decision_note + '”') : '']), [], 'carriers'));
    }
    open.forEach((r) => {
      const cr = r.carrier || {}, dp = r.dispatcher || {};
      const body = el('div', { class: 'd3-pad' }, [
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px' }, [el('b', { style: 'font-size:15px' }, cr.name || 'Carrier'), pill(r.kind_label || r.kind, 'red', 'alert'), r.status === 'reviewing' ? pill('Reviewing', 'amber') : '']),
        el('div', { class: 'd3-mut', style: 'font-size:12.5px;line-height:1.7' }, [
          'Reported ' + ago(r.created_at) + ' · channel ' + (r.channel || '—') + ' · contact seen: ', el('b', null, r.contact_seen || '—'),
          el('br'), 'Dispatcher’s LoadBoot line: ' + (dp.line || 'none active') + ' · assignment ' + (r.assignment_status || '—') + ' · ' + (dp.open_reports || 0) + ' open report' + (Number(dp.open_reports) === 1 ? '' : 's') + ' on this dispatcher',
        ]),
        r.detail ? el('div', { style: 'margin-top:8px;padding:8px 10px;border-left:3px solid #dc2626;background:rgba(220,38,38,.06);font-size:12.5px;line-height:1.5' }, ['“', r.detail, '”']) : '',
        el('div', { class: 'd3-mut', style: 'font-size:12px;margin-top:8px' }, 'Check the call log and the shared thread first: the LoadBoot line is the only number the dispatcher may use. Uphold blocks the account permanently and ends every assignment; the carrier and the dispatcher are both e-mailed.'),
        el('div', { class: 'd3-acts' }, [
          btn('Uphold — permanent block', () => decideReport(r, 'uphold'), 'danger', 'x'),
          btn('Dismiss — no breach found', () => decideReport(r, 'dismiss'), '', 'check'),
          r.status !== 'reviewing' ? btn('Mark reviewing', () => decideReport(r, 'reviewing'), '', 'eye') : '',
        ]),
      ]);
      out.push(card('Carrier report waiting', 'Filed by the carrier in their Dispatcher tab · Report a contact', 'alert', body, [], 'carriers'));
    });
    return out;
  }
  // bl_disp_0485 — the 8 AM ET trial report history, and what came back from its Help / Feedback / mood buttons.
  // A red day and an open help request sit on CC home → Needs you now until marked Seen / Handled here.
  async function trialAck(kind, rid, undo) {
    const r = await ccDispatcherTrialAck(kind, rid, undo).catch((e) => ({ error: humanizeError(e) }));
    if (!r || r.error || r.ok === false) { toast((r && r.error) || 'Could not save'); return; }
    toast(undo ? '✓ Reopened' : kind === 'report' ? '✓ Marked seen — off Needs you now' : '✓ Marked handled');
    rerender('trial');
  }
  function trialReportsCard() {
    const t = state.trial;
    if (!t || t.error) return card('Trial daily reports', null, 'mail', el('div', { class: 'd3-empty' }, (t && t.error) || 'Unavailable'), [], 'performance');
    const reps = t.reports || [], fb = t.feedback || [], sm = t.summary || {};
    const TONE = { bad: ['red', 'No activity'], warn: ['amber', 'Quiet day'], good: ['green', 'Solid day'], info: ['blue', 'Kick-off'] };
    const MOOD = { smooth: ['green', 'Smooth'], mixed: ['amber', 'Mixed'], stuck: ['red', 'Stuck'] };
    const n = (w, k) => Number((w || {})[k] || 0);
    const deliv = (d) => !d ? pill('not queued', 'line') : d.failure ? pill('failed', 'red') : d.clicked_at ? pill('clicked', 'green') : d.opened_at ? pill('opened', 'green') : d.delivered_at ? pill('delivered', 'blue') : pill(d.status || 'queued', 'line');
    const openFb = fb.filter((f) => f.needs_action && !f.handled_at);
    const fbRow = (f) => el('div', { style: 'padding:9px 0;border-top:1px solid var(--line2);display:flex;gap:10px;align-items:flex-start' }, [
      el('div', { style: 'flex:1;min-width:0;font-size:12.5px;line-height:1.55' }, [
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, [
          f.kind === 'mood' ? pill((MOOD[f.mood] || ['', f.mood])[1], (MOOD[f.mood] || ['line'])[0]) : pill(f.kind === 'help' ? 'Help' : 'Feedback', f.kind === 'help' ? 'orange' : 'violet'),
          el('span', { class: 'd3-mut' }, ago(f.created_at)),
          f.handled_at ? el('span', { class: 'd3-mut' }, '· handled ' + dShort(f.handled_at) + (f.handled_by ? ' by ' + f.handled_by : '')) : '']),
        f.note ? el('div', { style: 'margin-top:4px;white-space:pre-wrap;overflow-wrap:anywhere' }, f.note) : '',
        !viewOnly && can('comm.view') && state.dd.email ? feedbackReplyHistory(state.dd.email, f.id) : '']),
      el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end' }, [
        !viewOnly && can('comm.send') && state.dd.email ? btn('Reply', () => feedbackReply({ email: state.dd.email, feedback: f, onSent: () => rerender('trial') }), 'sm', 'mail') : '',
        f.needs_action ? (f.handled_at ? btn('Reopen', () => trialAck('feedback', f.id, true), 'sm g') : btn('Handled', () => trialAck('feedback', f.id, false), 'sm', 'check')) : ''])]);
    const body = el('div', null, [
      el('div', { class: 'd3-pad d3-kpis', style: 'padding-bottom:4px' }, [['Reports sent', sm.reports], ['Red days', sm.bad], ['Quiet days', sm.warn], ['Solid days', sm.good], ['Last mood', sm.last_mood ? (MOOD[sm.last_mood.mood] || ['', sm.last_mood.mood])[1] : null]]
        .map(([l, v]) => el('div', { class: 'd3-kpi' }, [el('b', null, v == null ? '—' : String(v)), el('span', null, l)]))),
      reps.length ? el('div', { class: 'd3-scroll', style: 'padding:4px 6px 6px' }, el('table', { class: 'd3-tbl' }, [
        el('thead', null, el('tr', null, ['Sent', 'Day', 'Verdict', 'Broker · carrier · driver', 'Mail out / in', 'Loads', 'E-mail', ''].map((h) => el('th', null, h)))),
        el('tbody', null, reps.map((r) => { const w = r.window || {}; const tn = TONE[r.tone] || ['line', r.tone];
          return el('tr', null, [
            el('td', { class: 'd3-mono', title: r.subject || '' }, dShort(r.report_date)),
            el('td', { class: 'd3-mono' }, r.trial_day + ' / ' + r.trial_days),
            el('td', null, pill(tn[1], tn[0])),
            el('td', { class: 'd3-mono' }, n(w, 'brokers') + ' · ' + n(w, 'carrier') + ' · ' + n(w, 'driver')),
            el('td', { class: 'd3-mono' }, n(w, 'sent') + ' / ' + n(w, 'received')),
            el('td', { class: 'd3-mono' }, String(n(w, 'loads'))),
            el('td', null, deliv(r.delivery)),
            el('td', null, r.tone === 'bad' ? (r.ack_at ? el('span', { class: 'd3-mut', style: 'font-size:11.5px', title: r.ack_by || '' }, 'seen ' + dShort(r.ack_at)) : btn('Seen', () => trialAck('report', r.id, false), 'sm', 'eye')) : ''),
          ]); })),
      ])) : el('div', { class: 'd3-empty' }, state.dd.profile.status === 'trial' ? 'No report sent yet. The first goes out at 8 AM ET on the next working day of the trial.' : 'No trial reports for this dispatcher.'),
      el('div', { class: 'd3-pad', style: 'padding-top:6px' }, [
        el('div', { style: 'font-weight:800;font-size:12.5px;margin-bottom:2px' }, 'What the dispatcher told us' + (openFb.length ? ' · ' + openFb.length + ' open' : '')),
        fb.length ? el('div', null, fb.slice(0, 30).map(fbRow)) : el('div', { class: 'd3-mut', style: 'font-size:12.3px' }, 'No help requests, feedback or mood taps yet.'),
      ]),
    ]);
    const ob = Number(sm.open_bad || 0);
    return card('Trial daily reports', 'The 8 AM ET e-mail for the previous working day, and what came back from its buttons', 'mail', body,
      [ob ? pill(ob + ' red day' + (ob === 1 ? '' : 's') + ' unseen', 'red', 'alert') : '', openFb.length ? pill(openFb.length + ' to answer', 'orange') : ''], 'performance');
  }
  async function decideReport(r, action) {
    let note = null;
    if (action === 'uphold') {
      if (!(await askConfirm('Permanently block ' + (state.dd.profile.full_name || 'this dispatcher') + '?', { body: 'Same-day suspension, every assignment ended, LoadBoot line and mailbox released, no reinstate and no re-apply. The carrier is told the report was upheld; the dispatcher gets the decision letter. This cannot be undone from Command Center.', danger: true }))) return;
      note = await askReason('Note for the dispatcher’s decision letter (optional — what the evidence showed)'); if (note === null) return;
    } else if (action === 'dismiss') {
      note = await askReason('Why no breach? (the carrier reads this line)'); if (note === null) return;
    }
    const res = await ccDispatcherReportDecide(r.id, action, note).catch((e) => ({ error: humanizeError(e) }));
    if (res && res.error) { toast(res.error); return; }
    toast(action === 'uphold' ? '✓ Blocked permanently — carrier and dispatcher e-mailed' : action === 'dismiss' ? '✓ Dismissed — carrier told' : '✓ Marked reviewing');
    rerender();
  }
  function carriersCard(full) {
    const live = (state.dd.assignments || []).filter((a) => a.status !== 'ended');
    const ended = (state.dd.assignments || []).filter((a) => a.status === 'ended');
    return card('Assigned carriers', 'One dedicated dispatcher per carrier · the owner can pause him from their portal', 'truck',
      el('div', { class: 'd3-pad', style: 'display:flex;flex-direction:column;gap:10px' }, (live.length ? live.map(carrierCard) : [el('div', { class: 'd3-empty' }, 'No active carriers assigned.')])
        .concat(full ? [el('div', { style: 'margin-top:4px' }, assignPicker())] : [])
        .concat(full && ended.length ? [el('details', null, [el('summary', { class: 'd3-mut', style: 'cursor:pointer;font-weight:700;font-size:12.3px' }, ended.length + ' ended assignment' + (ended.length === 1 ? '' : 's')),
          el('div', { style: 'margin-top:8px;font-size:12.3px' }, ended.map((a) => el('div', { style: 'padding:6px 0;border-top:1px solid var(--line2)' }, [el('b', null, a.carrier || a.carrier_org_id), ' · ' + dShort(a.assigned_at) + ' → ' + dShort(a.ended_at) + (a.end_reason ? ' · ' + a.end_reason : '')])))])] : [])),
      full ? [] : [btn('All carriers', () => go('carriers'), 'sm g', 'arrow')], 'carriers');
  }
  function scorecardCard(full) {
    const k = state.kpi; const pp = state.dd.profile;
    const trialDays = pp.trial_start && pp.trial_end ? Math.max(1, daysBetween(pp.trial_start, pp.trial_end) + 1) : null;
    const opts = [trialDays ? [trialDays, 'Trial window (' + pp.trial_start + ' → ' + pp.trial_end + ')'] : null, [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']].filter(Boolean);
    const sel = el('select', { class: 'd3-in sm' }, opts.map(([v, l]) => el('option', { value: v, selected: Number(v) === state.kpiDays ? '' : undefined }, l)));
    sel.addEventListener('change', async () => { state.kpiDays = Number(sel.value); await rerender('kpi'); });
    let body;
    if (!k || k.error) body = el('div', { class: 'd3-empty' }, (k && k.error) || 'KPIs unavailable');
    else if (!Number(k.bookings)) body = el('div', { class: 'd3-empty' }, 'No bookings in this window — nothing to score yet.');
    else {
      const rows = scorecardRows(k); const cleared = rows.filter((r) => r.ok === true).length;
      body = el('div', null, [
        el('div', { class: 'd3-scroll', style: 'padding:8px 6px 6px' }, el('table', { class: 'd3-tbl' }, [el('thead', null, el('tr', null, [el('th', null, 'Measure'), el('th', null, 'Pass bar'), el('th', null, 'Actual'), el('th', { style: 'width:110px' }, '')])),
          el('tbody', null, rows.map((r) => el('tr', null, [el('td', null, el('b', null, r.label)), el('td', { class: 'd3-mut d3-mono' }, r.bar), el('td', { class: 'd3-mono' }, [el('b', null, r.val == null ? '—' : r.fmt(r.val)), r.sub ? el('span', { class: 'd3-mut' }, ' ' + r.sub) : '']),
            el('td', null, [el('span', { class: 'd3-dot', style: 'background:' + (r.ok === true ? 'var(--ok)' : r.ok === false ? 'var(--bad)' : '#cbd5e1') }), r.ok === true ? 'Pass' : r.ok === false ? 'Below bar' : 'No data'])])))])),
        full ? el('div', { class: 'd3-pad d3-kpis', style: 'padding-top:4px' }, [['Bookings', k.bookings], ['Delivered', k.delivered], ['Cancelled', k.cancelled], ['Gross', money(k.gross)], ['Gross / truck / wk', money(k.gross_per_truck_week)], ['On-time', k.on_time_pct != null ? k.on_time_pct + '%' : null], ['RC turnaround', k.rc_turnaround_h != null ? k.rc_turnaround_h + ' h' : null], ['Below floor', k.below_min_share != null ? k.below_min_share + '%' : null], ['Brokers used', k.brokers_used], ['Trucks', k.trucks]].map(([l, v]) => el('div', { class: 'd3-kpi' }, [el('b', null, v == null ? '—' : String(v)), el('span', null, l)]))) : '',
      ]);
      body.dataset.cleared = cleared;
    }
    const clearedPill = k && !k.error && Number(k.bookings) ? pill(scorecardRows(k).filter((r) => r.ok === true).length + ' of 6 bars cleared', 'green') : '';
    return card('Trial scorecard', 'Computed from bookings and events — nothing hand-typed', 'trend', body, [clearedPill, sel], 'performance');
  }
  function termsCard() {
    const pp = state.dd.profile;
    const trialDay = pp.trial_start && pp.trial_end ? { d: workingDays(pp.trial_start, new Date().toISOString().slice(0, 10)), n: workingDays(pp.trial_start, pp.trial_end) } : null;
    const left = pp.trial_end ? daysBetween(new Date().toISOString().slice(0, 10), pp.trial_end) : null;
    return card('Terms', pp.commission_pct != null && Number(pp.commission_pct) > 0 ? 'Set ' + dShort((state.dd.terms_log || [])[0] && state.dd.terms_log[0].set_at) : 'No commission set — set it before any trial', 'dollar',
      el('div', { class: 'd3-pad' }, [
        el('div', { class: 'd3-mini', style: 'margin-bottom:12px' }, [el('div', null, [el('b', null, pp.commission_pct != null ? pp.commission_pct + '%' : '—'), el('span', null, 'of gross')]), el('div', null, [el('b', null, trialDay ? trialDay.n + ' d' : '—'), el('span', null, 'trial window')])]),
        trialDay ? el('div', { class: 'd3-tr', style: 'height:9px' }, el('i', { style: 'width:' + Math.min(100, Math.round(100 * trialDay.d / Math.max(1, trialDay.n))) + '%;background:linear-gradient(90deg,#0883F7,#FC5305)' })) : '',
        el('div', { class: 'd3-mut', style: 'font-size:11.8px;margin-top:7px;display:flex;gap:6px;align-items:center' }, [icon('cal', 13), pp.trial_start ? dShort(pp.trial_start) + ' → ' + dShort(pp.trial_end) + (left != null && pp.status === 'trial' ? ' · ' : '') : 'No trial window', left != null && pp.status === 'trial' ? el('b', { style: 'color:' + (left <= 2 ? '#c2410c' : 'inherit') }, left < 0 ? 'ended ' + (-left) + ' d ago' : left + ' day' + (left === 1 ? '' : 's') + ' left') : '']),
        pp.status === 'trial' ? el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [btn('Verify', () => act('verify', 'Verify ' + (pp.full_name || 'this dispatcher') + '?', 'Check the scorecard first.'), 'p', 'check', { style: 'flex:1;justify-content:center' }), btn('Extend', termsForm, '', 'cal', { style: 'flex:1;justify-content:center' })]) : '',
      ]), [btn('', termsForm, 'sm g', 'pen', { title: 'Edit terms' })], 'money');
  }
  function docBtn(path, label) { return btn(label || 'Open', async () => { try { const u = await signedDocumentUrl(path, 600); window.open(u, '_blank', 'noopener'); } catch (e) { toast(humanizeError(e)); } }, 'sm g', 'ext'); }
  function documentsCard(full) {
    const s = state.dd.profile.skills || {};
    const rows = [
      el('div', { class: 'd3-doc ' + (s.cv_doc ? '' : 'miss') }, [el('div', { class: 'x' }, icon('doc', 15)), el('div', { style: 'flex:1;min-width:0' }, [el('b', { style: 'font-size:12.6px' }, 'CV / résumé'), el('div', { class: 'd3-mut', style: 'font-size:11.4px' }, s.cv_doc ? (s.cv_name || 'uploaded') + ' · ' + dShort(state.dd.profile.created_at) : 'No CV uploaded')]), s.cv_doc ? docBtn(s.cv_doc) : '']),
      el('div', { class: 'd3-doc ' + (s.id_doc ? 'ok' : 'miss') }, [el('div', { class: 'x' }, icon('shield', 15)), el('div', { style: 'flex:1;min-width:0' }, [el('b', { style: 'font-size:12.6px' }, 'Government ID'), el('div', { class: 'd3-mut', style: 'font-size:11.4px' }, s.id_doc ? 'On file' + (s.id_uploaded_at ? ' · sent ' + dShort(s.id_uploaded_at) + ' (after applying)' : '') : 'Not on file — identity and country unverified')]), s.id_doc ? docBtn(s.id_doc) : '']),
    ];
    if (full) rows.push(el('div', { class: 'd3-mut', style: 'font-size:11.8px;margin-top:10px;line-height:1.6' }, 'The Independent Dispatcher Service Agreement is exchanged by e-mail during the trial and is not tracked here yet.'));
    return card('Identity & documents', null, 'id', el('div', { class: 'd3-pad' }, rows), [], 'documents');
  }
  function signalsCard() {
    const dd = state.dd; const s = dd.profile.skills || {}; const k = state.kpi && !state.kpi.error ? state.kpi : null; const t = state.test || {}; const ig = t.integrity || {};
    const rows = [];
    const F = (ok, title, body, ic) => rows.push(el('div', { class: 'd3-flag' }, [el('span', { style: 'color:' + (ok === true ? 'var(--ok)' : ok === false ? 'var(--warn)' : 'var(--faint)') }, icon(ic || (ok === true ? 'check' : 'alert'), 15)), el('div', null, [el('b', null, title), el('div', { class: 'd3-mut' }, body)])]));
    if (k && Number(k.bookings)) {
      if (Number(k.below_min_share)) F(false, k.below_min_share + '% of loads booked under the floor', 'Every under-floor booking needs your written reason at approval.'); else F(true, 'Nothing booked under floor', 'Floor discipline holds across the window.');
      if (k.rc_turnaround_h != null && Number(k.rc_turnaround_h) > 4) F(false, 'RC turnaround ' + k.rc_turnaround_h + ' h', 'Target is same-hour attachment.', 'clock'); else if (k.rc_turnaround_h != null) F(true, 'RC turnaround ' + k.rc_turnaround_h + ' h', 'Inside the same-hour target.', 'clock');
    }
    if (ig && (Number(ig.pastes) > 0 || Number(ig.blur) > 5)) F(false, 'Test integrity: ' + (ig.pastes || 0) + ' pastes · ' + (ig.blur || 0) + ' tab leaves', 'Signals, not proof — the broker call is the real check.', 'eye');
    else if (t.state === 'scored' || t.state === 'submitted') F(true, 'Test integrity clean', (ig.pastes || 0) + ' pastes · ' + (ig.blur || 0) + ' tab leaves', 'eye');
    if (s.us_hours_overlap) F(true, 'US-hours overlap', (s.availability_hours || '—') + ' hrs/wk' + (s.timezone ? ' · ' + s.timezone : '')); else F(false, 'No US-hours overlap stated', 'Brokers work ET; confirm his working window before a trial.');
    const boards = (s.own_board_access || []).filter((b) => !/^no\b/i.test(String(b)));
    if (boards.length) F(true, 'Board access', boards.join(', ')); else F(false, 'No load-sourcing route on file', 'Owner rule 21 Sep 2026: the board need not be in their name. Any route counts — a board login (their own, an employer\u2019s or a carrier\u2019s), Facebook/WhatsApp freight groups, their own brokers or direct shippers. Ask how they find and book loads.');
    if (!s.id_doc) F(false, 'No government ID on file', 'Identity and country unverified.', 'id');
    return card('Signals & risk', 'Auto-detected from the test, the profile and the bookings', 'shield', el('div', { class: 'd3-pad', style: 'padding-top:4px' }, rows.length ? rows : el('div', { class: 'd3-empty' }, 'Nothing flagged.')));
  }
  const AICON = { booking: ['route', 'o'], event: ['activity', ''], message: ['chat', ''], assign: ['handshake', 'g'], test: ['clipboard', 'g'], mail: ['mail', 'g'], apply: ['user', 'm'], status: ['flag', ''], terms: ['dollar', ''], money: ['wallet', 'g'], signin: ['eye', 'm'] };
  function activityList(limit) {
    const rows = (state.activity || []).slice(0, limit || 1e9);
    if (!rows.length) return el('div', { class: 'd3-empty' }, 'No activity recorded yet.');
    return el('div', { class: 'd3-tl' }, rows.map((e) => { const m = AICON[e.kind] || ['dot', '']; return el('div', { class: 'e ' + m[1] }, [el('b', null, e.txt), el('span', null, [e.sub ? e.sub + ' · ' : '', et(e.at), e.ref_kind === 'load' && e.ref ? [' · ', el('a', { class: 'd3-lnk', href: '#/dispatcher?id=' + id + '&tab=loads&booking=' + e.ref, style: 'padding:1px 6px' }, 'load')] : ''])]); }));
  }
  function activityCard() {
    return card('Activity', 'Bookings, events, messages, test, money', 'activity', el('div', { class: 'd3-pad' }, [activityList(7), btn('Full timeline', () => go('timeline'), 'g', 'arrow', { style: 'width:100%;justify-content:center' })]), [pill('Live', 'green', 'dot')], 'timeline');
  }
  // ---- bl_disp_0602: who is this, really — earlier applications sharing the phone / e-mail, and the decision on a held duplicate
  // bl_disp_0610 — is the phone on file a WhatsApp number the dispatcher proved he holds?
  function phoneCard() {
    const ph = state.phone; if (!ph) return [];
    const cfg = ph.config || {}; const rec = ph.record;
    const rows = [];
    rows.push(el('div', { style: 'font-size:12.8px;line-height:1.6;margin-bottom:6px' }, [
      'Number on file: ', el('b', { style: 'color:var(--ink)' }, ph.phone_on_file || 'none'), ' · ',
      ph.verified ? el('b', { style: 'color:#15803d' }, '✓ verified') : el('b', { style: 'color:#b45309' }, ph.stale ? 'changed since it was verified' : 'not verified')]));
    if (rec) rows.push(el('div', { class: 'd3-mut', style: 'font-size:12.3px;margin-bottom:6px' },
      (rec.method === 'staff' ? 'Marked verified by ' + (rec.by || 'staff') : rec.method === 'voice_code' ? 'Verified by voice-call code' : 'Verified by WhatsApp code') + ' · ' + rec.phone + ' · ' + dShort(rec.verified_at) + (rec.note ? ' — “' + rec.note + '”' : '')));
    (ph.codes || []).slice(0, 4).forEach((c) => rows.push(el('div', { class: 'd3-mut', style: 'font-size:12px' },
      dShort(c.at) + ' · ' + (c.channel === 'call' ? 'call' : 'WhatsApp') + ' code to ' + c.to + ' · ' + (c.used ? 'used ✓' : c.send === 'failed' ? 'send failed' + (c.error ? ' (' + c.error + ')' : '') : c.send) + (c.attempts ? ' · ' + c.attempts + ' wrong' : ''))));
    if (!cfg.enabled) rows.push(el('div', { class: 'd3-mut', style: 'font-size:12.2px;margin-top:6px' }, 'Code sending is switched off (template ' + (cfg.template || '') + ': ' + (cfg.template_status || 'missing') + ').'));
    const manual = async () => {
      const note = await askReason('Mark this number as verified', { placeholder: 'How did you confirm it is his number? e.g. spoke to him on a WhatsApp call on this number' });
      if (note === null) return;
      const r = await ccDispatcherPhoneVerify(id, typeof note === 'string' ? note : (note && note.note) || '').catch((e) => ({ error: humanizeError(e) }));
      if (r && r.error) { toast(r.error); return; }
      toast('✓ number marked verified'); rerender('dd');
    };
    const settings = async () => {
      const c = await ccDispatcherPhoneConfig({}).catch((e) => ({ error: humanizeError(e) }));
      if (!c || c.error) { toast((c && c.error) || 'Could not load'); return; }
      const set = async (p, okMsg) => {
        const r = await ccDispatcherPhoneConfig(p).catch((e) => ({ error: humanizeError(e) }));
        if (r && r.error) { toast(r.error); return; }
        toast(okMsg); dr.close(); rerender('dd');
      };
      const line = (k, v) => el('div', { style: 'display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:5px 0;border-bottom:1px solid rgba(148,163,184,.25)' }, [el('span', null, k), el('b', null, v)]);
      const dr = openDrawer('WhatsApp phone verification — all dispatchers', el('div', { style: 'display:flex;flex-direction:column;gap:8px' }, [
        line('Template ' + c.template, c.template_status || 'missing'),
        line('Code sending', c.enabled ? 'ON' : 'off'),
        line('“Call me instead” (voice call fallback)', c.call_enabled ? 'ON' : 'off'),
        line('Mandatory (apply + portal)', c.enforce_apply ? 'ON' : 'off'),
        line('Grace for existing dispatchers', c.grace_days + ' days' + (c.existing_deadline ? ' · until ' + dShort(c.existing_deadline) : '')),
        line('Verified dispatchers', String(c.verified_count)),
        line('Existing dispatchers not verified yet', String(c.unverified_existing)),
        el('div', { class: 'd3-mut', style: 'font-size:12.3px;line-height:1.6' }, 'Order: 1) submit the template in WhatsApp templates and wait for Meta to approve it, 2) switch sending on and test with your own number, 3) make it mandatory — new applications then cannot be submitted without a verified number, and existing dispatchers get the grace period before the portal asks at sign-in.'),
        !c.enabled ? btn('Switch code sending ON', () => set({ enabled: true }, '✓ sending is on'), 'o') : null,
        c.enabled && !c.enforce_apply ? btn('Make verification mandatory (' + c.grace_days + '-day grace)', async () => { if (await askConfirm('Make WhatsApp verification mandatory?', { body: 'New applications will need a verified number at once. ' + c.unverified_existing + ' existing dispatchers get ' + c.grace_days + ' days.', confirmLabel: 'Yes, make it mandatory' })) set({ enforce_apply: true }, '✓ mandatory — grace clock started'); }, 'o') : null,
        c.enabled && !c.call_enabled ? btn('Switch “Call me instead” ON', async () => { if (await askConfirm('Switch the voice-call fallback on?', { body: 'Riley will call dispatchers in any country to read the code. Check first in Retell that international calling is allowed on the line and what it costs per minute.', confirmLabel: 'Yes, switch it on' })) set({ call_enabled: true }, '✓ call fallback is on'); }, '') : null,
        c.call_enabled ? btn('Switch “Call me instead” off', () => set({ call_enabled: false }, 'call fallback is off'), '') : null,
        c.enforce_apply ? btn('Stop requiring it', () => set({ enforce_apply: false }, 'verification is optional again'), '') : null,
        c.enabled && !c.enforce_apply ? btn('Switch code sending off', () => set({ enabled: false }, 'sending is off'), '') : null,
      ].filter(Boolean)), { size: 'sm' });
    };
    return [card('Phone verification', 'WhatsApp one-time code', 'phone', el('div', { class: 'd3-pad' }, rows),
      [!ph.verified && ph.phone_on_file ? btn('Mark verified…', manual, '') : null, btn('Settings', settings, '')].filter(Boolean))];
  }

  function identityCards() {
    const idn = state.identity; if (!idn) return [];
    const hold = idn.hold; const ms = idn.matches || [];
    const me9 = idn.self || null;   // bl_disp_0608: the ID number this applicant declared
    if (!hold && !ms.length && !me9) return [];
    const VIA = { id: ['same ID number', 'red'], phone: ['same phone', 'red'], email: ['same e-mail', 'red'], name: ['same name — possible', 'amber'] };   // bl_disp_0608: id
    const orig = hold ? ms.find((m) => m.user_id === hold.dup_of) : null;
    const resolve = async (action, title, placeholder) => {
      const note = await askReason(title, { placeholder });
      if (note === null) return;
      const r = await ccDispatcherDuplicateResolve(id, action, typeof note === 'string' ? note : (note && note.note) || null).catch((e) => ({ error: humanizeError(e) }));
      if (r && r.error) { toast(r.error); return; }
      toast(action === 'allow' ? '✓ allowed — now in screening' : action === 'close_duplicate' ? '✓ duplicate closed' : '✓ original application reactivated');
      if (action === 'reactivate_original' && r.original) { location.hash = '#/dispatcher?id=' + r.original; return; }
      rerender();
    };
    const rows = [];
    // bl_disp_0620: a device hold is not proof of the same person — staff decide (allow, or keep it closed)
    const devHold = hold && hold.via === 'device';
    if (hold && hold.open && devHold) rows.push(el('div', { style: 'border:1px solid #fde68a;background:#fffbeb;color:#92400e;border-radius:11px;padding:10px 12px;font-size:12.6px;line-height:1.6;margin-bottom:8px' }, [
      el('b', null, 'On hold — not in screening. '),
      'This person signed in from a computer or phone that a blocked dispatcher also used' + (Number(hold.attempts) > 1 ? ' (submitted ' + hold.attempts + ' times)' : '') + '. Nothing else matches (ID, phone, e-mail and payout account are different). A shared device can be a family or office computer — check the details, then allow the application or keep it closed. ',
      hold.dup_of ? el('a', { class: 'd3-lnk', href: '#/dispatcher?id=' + hold.dup_of }, 'Open the blocked dispatcher →') : '']));
    else if (hold && hold.open) rows.push(el('div', { style: 'border:1px solid #fecaca;background:#fef2f2;color:#991b1b;border-radius:11px;padding:10px 12px;font-size:12.6px;line-height:1.6;margin-bottom:8px' }, [
      el('b', null, 'Held as a duplicate — not in screening. '),
      'This application has the ' + (hold.via === 'id' ? 'same government ID number' : hold.via === 'phone' ? 'same phone number' : 'same e-mail (dots / +tags ignored)') + ' as an earlier one' + (Number(hold.attempts) > 1 ? ' (submitted ' + hold.attempts + ' times)' : '') + '. It moves only on a management decision below.']));
    else if (hold) rows.push(el('div', { class: 'd3-mut', style: 'font-size:12.3px;margin-bottom:8px' },
      (hold.action === 'allowed' ? 'Re-application allowed by management' : 'Management reactivated the original application instead; this one stays closed') + ' · ' + dShort(hold.resolved_at) + (hold.note ? ' — “' + hold.note + '”' : '')));
    const IDT = { national_id: 'National ID', passport: 'Passport', driver_licence: 'Driver’s licence' };
    rows.push(el('div', { class: 'd3-mut', style: 'font-size:12.4px;margin-bottom:6px' }, me9 ? ['Declared ID: ', el('b', { style: 'color:var(--ink)' }, (IDT[me9.id_type] || 'ID') + ' · ' + me9.id_number)] : 'No ID number on file — applied before it became mandatory (15 Nov 2026).'));
    ms.forEach((m) => {
      const t = m.test || {}; const v = VIA[m.via] || [m.via, ''];
      const facts = [
        'applied ' + dShort(m.applied_at),
        t.status === 'scored' ? 'test ' + (t.score != null ? t.score : '—') + '/' + (t.max || '—') + (t.decision ? ' · ' + t.decision : '') : t.status ? 'test ' + t.status : 'no test',
        Number(m.attempts) > 1 ? m.attempts + ' test attempts' : null,
        m.trial_start ? 'trial ' + m.trial_start + ' → ' + (m.trial_end || '?') : 'no trial',
        Number(m.delivered) ? m.delivered + ' delivered load' + (Number(m.delivered) === 1 ? '' : 's') : null,
        Number(m.reapply_count) ? 're-applied ' + m.reapply_count + '×' : null,
        m.status === 'rejected' && m.reviewed_at ? 'rejected ' + dShort(m.reviewed_at) : null,
      ].filter(Boolean).join(' · ');
      rows.push(el('div', { class: 'd3-flag' }, [el('span', { style: 'color:' + (m.via === 'name' ? 'var(--faint)' : 'var(--warn)') }, icon(m.via === 'name' ? 'user' : 'alert', 15)), el('div', { style: 'min-width:0;flex:1' }, [
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, [
          el('a', { class: 'd3-lnk', href: '#/dispatcher?id=' + m.user_id, style: 'font-weight:700' }, m.name || 'Earlier application'),
          pill(m.status, m.status === 'rejected' ? 'red' : m.status === 'active' || m.status === 'verified' ? 'green' : 'amber'), pill(v[0], v[1]),
          m.blocked ? pill('Permanently blocked', 'red', 'alert') : '', m.held ? pill('itself held', 'amber') : '']),
        el('div', { class: 'd3-mut', style: 'margin-top:3px' }, [m.email || '', m.phone ? ' · ' + m.phone : '', m.country ? ' · ' + m.country : '', m.id_number ? ' · ID ' + m.id_number : '']),
        el('div', { class: 'd3-mut', style: 'margin-top:2px' }, facts),
        m.review_note ? el('div', { style: 'margin-top:5px;border:1px solid var(--line);border-radius:9px;padding:7px 10px;font-size:12px;background:#fcfdff;white-space:pre-wrap' }, m.review_note) : ''])]));
    });
    const acts = [];
    if (hold && hold.open && !viewOnly && devHold) {
      acts.push(btn('Allow — different person', () => resolve('allow', 'Allow this application — why?', 'On the record, never shown to the candidate. e.g. "brother, same home computer — ID and phone checked". The application goes to Screening.'), 'o', 'check'));
      acts.push(btn('Keep it closed', () => resolve('close_duplicate', 'Keep this application closed — note', 'On the record, never shown to the candidate. The application stays out of screening.'), '', 'x'));
    } else if (hold && hold.open && !viewOnly) {
      if (orig && orig.status === 'rejected' && !orig.blocked) acts.push(btn('Reactivate the original', () => resolve('reactivate_original', 'Reactivate ' + (orig.name || 'the original application') + ' — why the second chance?', 'On the record, never shown to the candidate. The original application returns to Screening with its history; this duplicate stays closed. Tell the candidate to sign in with the first e-mail.'), 'o', 'play'));
      // bl_disp_0618 (owner, 1 Dec 2026): one person, one account — "allow" only when the earlier record no longer exists
      if (orig) acts.push(btn('Close this duplicate', () => resolve('close_duplicate', 'Close this duplicate — note', 'On the record, never shown to the candidate. This application stays closed; ' + (orig.name || 'the earlier record') + ' is the only one that counts.'), '', 'x'));
      else acts.push(btn('Allow this application', () => resolve('allow', 'Allow this new application — why?', 'On the record, never shown to the candidate. The earlier application no longer exists, so this one goes to Screening.'), '', 'check'));
    }
    // bl_disp_0621: a reject-list close that was a wrong match can be lifted here (a carrier-report block cannot — the server refuses)
    const pp9 = (state.dd && state.dd.profile) || {};
    if (!viewOnly && pp9.blocked_at && pp9.status === 'rejected') acts.push(btn('Lift the reject-list block', async () => {
      const note = await askReason('Lift the block — why is this a different person?', { placeholder: 'On the record, never shown to the candidate. e.g. "checked the ID photo — different person".' });
      if (note === null) return;
      const r = await ccDispatcherUnblock(id, typeof note === 'string' ? note : (note && note.note) || '').catch((e) => ({ error: humanizeError(e) }));
      if (r && r.error) { toast(r.error); return; }
      toast('✓ Block lifted — you can reactivate the application now'); rerender();
    }, '', 'check'));
    return [card(hold && hold.open ? (devHold ? 'Shared device — needs a decision' : 'Duplicate application') : 'Identity & previous record',
      hold && hold.open && devHold ? 'Same device as a blocked dispatcher; nothing else matches' : hold && hold.open ? 'One person, one application — a new e-mail does not start a clean record' : 'Other applications sharing this ID number, phone, e-mail or name', 'id',
      el('div', { class: 'd3-pad' }, [...rows, acts.length ? el('div', { class: 'd3-acts' }, acts) : '']),
      [hold && hold.open ? pill('Needs a decision', 'red', 'alert') : ms.length ? pill(ms.length + ' on file', 'amber') : pill('No earlier record', 'green', 'check')], 'documents')];
  }
  function noteCard() {
    const pp = state.dd.profile;
    return card('Last decision note', 'Never shown to the dispatcher · written when a status changes', 'lock', el('div', { class: 'd3-pad' }, [
      pp.review_note ? el('div', { style: 'border:1px solid var(--line);border-radius:11px;padding:10px 12px;font-size:12.4px;background:#fcfdff;white-space:pre-wrap' }, pp.review_note) : el('div', { class: 'd3-mut', style: 'font-size:12.3px' }, 'No note on file.'),
      pp.reviewed_at ? el('div', { class: 'd3-mut', style: 'font-size:11.4px;margin-top:6px' }, dShort(pp.reviewed_at)) : '']));
  }

  // ---- loads (bookings) — approve creates load + trip; every server guard surfaced as a flow
  async function previewRc(b) {
    let u; try { u = await signedDocumentUrl(b.rc_doc_path, 600); } catch (e) { toast(humanizeError(e)); return; }
    const isImg = /\.(png|jpe?g|webp)$/i.test(b.rc_doc_name || b.rc_doc_path || '');
    openDrawer('Rate confirmation — ' + (b.origin + ' → ' + b.destination), el('div', null, [
      el('div', { class: 'cc-sub', style: 'margin-bottom:8px' }, ['Check: carrier name + MC on the RC · rate ' + money(b.gross) + ' · pickup ' + et(b.pickup_at) + ' · broker ' + (b.broker || '') + (b.rc_number ? ' · RC # ' + b.rc_number : ''), ' ', el('a', { href: u, target: '_blank', rel: 'noopener' }, 'open in new tab ↗')]),
      isImg ? el('img', { src: u, style: 'max-width:100%;border-radius:8px;border:1px solid #e6edf5' }) : el('iframe', { src: u, style: 'width:100%;height:70vh;border:1px solid #e6edf5;border-radius:8px;background:#fff', title: 'Rate confirmation' }),
    ]), { subtitle: 'Signed link, 10 minutes' });
  }
  async function approveFlow(b, opts = {}) {
    if (!b.rc_doc_path) { toast('No rate confirmation attached — ask the dispatcher for the RC first.'); return false; }
    let note = opts.note || null;
    if (b.below_min && !note) { note = await askReason('Below the carrier’s floor — why approve?', { note: 'This load pays under the floor rate agreed with the carrier. The carrier sees this reason on the load.', placeholder: 'e.g. repositioning toward home, owner OK’d in the group at 9:40 ET' }); if (note === null) return false; }
    if (!opts.skipConfirm && !(await askConfirm('Approve ' + (b.origin + ' → ' + b.destination) + ' at ' + money(b.gross) + '?', { body: 'This creates the CC load + trip under ' + (b.carrier || 'the carrier') + '’s MC, registers the RC as a carrier document, tells the carrier and the dispatcher, and freezes the commission at today’s %. Did you read the RC?', confirmLabel: 'Yes — RC checked, approve' }))) return false;
    const r = await ccDispatcherBookingDecide(b.id, 'approve', note).catch((e) => ({ error: humanizeError(e) }));
    if (r && r.error) {
      if (/override/.test(r.error) && !(note || '').includes('override')) {
        if (await askConfirm('Truck already has a load in that window', { body: r.error, confirmLabel: 'Approve anyway (override)', danger: true })) return approveFlow(b, { note: (note ? note + ' — ' : '') + 'override', skipConfirm: true });
        return false;
      }
      toast(r.error); return false;
    }
    toast('✓ approved' + (r.trip ? ' · trip created' : '')); return true;
  }
  function loadsCard() {
    const BST = { pending_rc: ['awaiting RC', 'amber'], rc_received: ['RC in — approve?', 'orange'], approved: ['approved', 'green'], dispatched: ['dispatched', 'green'], picked_up: ['in transit', 'green'], delivered: ['delivered', 'green'], invoiced: ['invoiced', 'green'], paid: ['paid', 'green'], cancelled: ['cancelled', 'violet'], rejected: ['rejected', 'red'] };
    const filt = el('select', { class: 'd3-in sm' }, [['open', 'Open'], ['all', 'All'], ['rc_received', 'RC to approve'], ['moving', 'Moving'], ['done', 'Delivered / closed']].map(([v, l]) => el('option', { value: v, selected: v === (focusBooking ? 'all' : 'open') ? '' : undefined }, l)));
    const box = el('div');
    const reject = async (b) => { const note = await askReason('Why not? (the dispatcher sees this)'); if (note === null) return; const r = await ccDispatcherBookingDecide(b.id, 'reject', note).catch((e) => ({ error: humanizeError(e) })); if (r && r.error) { toast(r.error); return; } toast('✓ rejected'); rerender('bookings'); };
    const paintRows = () => {
      let rows = state.bookings || []; const v = filt.value; const OPEN = ['pending_rc', 'rc_received', 'approved', 'dispatched', 'picked_up'];
      rows = rows.filter((b) => v === 'all' || (v === 'open' ? OPEN.includes(b.status) : v === 'rc_received' ? b.status === 'rc_received' : v === 'moving' ? ['approved', 'dispatched', 'picked_up'].includes(b.status) : !OPEN.includes(b.status)));
      mount(box, rows.length ? rows.map((b) => {
        const rpm = b.miles > 0 ? (Number(b.gross) / Number(b.miles)).toFixed(2) : null; const hot = focusBooking === b.id; const m = BST[b.status] || [b.status, 'violet'];
        const node = el('div', { id: 'ccb-' + b.id, class: 'd3-ld' + (hot ? ' hot' : '') }, [
          el('div', { class: 'top' }, [el('div', { class: 'lane' }, [el('b', null, b.origin || '—'), icon('arrow', 14), el('b', null, b.destination || '—')]), pill(m[0], m[1]), b.below_min ? pill('below floor', 'red', 'alert') : '', b.source === 'loadboot' ? pill('LoadBoot board', 'violet') : '',
            el('div', { class: 'amt' }, [el('b', null, money(b.gross)), rpm ? el('span', null, '$' + rpm + '/mi') : ''])]),
          el('div', { class: 'facts' }, [['Carrier', b.carrier], ['Truck', b.truck], ['Broker', b.broker ? b.broker + (b.broker_mc ? ' · MC ' + b.broker_mc : '') : null], ['Miles', b.miles ? Number(b.miles).toLocaleString() + ' mi' : null],
            ['Pickup', b.pickup_at ? et(b.pickup_at) : null], ['Delivery', b.delivery_at ? et(b.delivery_at) : null], ['RC #', b.rc_number], ['Freight', [b.commodity, b.weight_lbs ? Number(b.weight_lbs).toLocaleString() + ' lb' : null].filter(Boolean).join(' · ') || null]]
            .filter((x) => x[1]).map(([k9, v9]) => el('div', { title: String(v9) }, [el('em', null, k9), String(v9)]))),
          b.notes ? el('div', { class: 'nt' }, b.notes) : '', b.decision_note ? el('div', { class: 'nt' }, [el('b', null, 'Decision: '), b.decision_note]) : '', b.cancel_reason ? el('div', { class: 'nt bad' }, [el('b', null, 'Cancelled: '), b.cancel_reason]) : '',
          el('div', { class: 'acts' }, [
            b.rc_doc_path ? btn('View RC', () => previewRc(b), 'sm g', 'doc') : pill('No RC attached — cannot approve', 'amber', 'alert'),
            b.status === 'rc_received' ? btn('Approve → create trip', async () => { if (await approveFlow(b)) rerender('bookings'); }, 'sm p', 'check') : '',
            ['pending_rc', 'rc_received'].includes(b.status) ? btn('Reject', () => reject(b), 'sm danger', 'x') : '',
            b.trip_id ? el('a', { class: 'd3-lnk', href: '#/trips?id=' + encodeURIComponent(b.trip_id) }, [icon('ext', 12), 'trip']) : '', b.load_id ? el('a', { class: 'd3-lnk', href: '#/loads?id=' + encodeURIComponent(b.load_id) }, [icon('ext', 12), 'load']) : '',
            b.commission ? pill('commission ' + money(b.commission.amount) + ' · ' + b.commission.status, b.commission.status === 'paid' ? 'green' : 'amber') : '']),
        ]);
        if (hot) setTimeout(() => { try { node.scrollIntoView({ block: 'center' }); } catch (_) {} }, 80);
        return node;
      }) : el('div', { class: 'd3-empty' }, 'No bookings here.'));
    };
    filt.addEventListener('change', paintRows); paintRows();
    return card('Bookings logged by this dispatcher', 'Approve only from the rate confirmation. Approving creates the CC load + trip, registers the RC, freezes the commission % and tells both sides.', 'route', box, [filt], 'loads');
  }
  // ---- money
  function moneyCard() {
    const pp = state.dd.profile; const rows = state.comm || [];
    const tot = (st) => rows.filter((r) => r.status === st).reduce((a, r) => a + Number(r.amount || 0), 0);
    const approved = rows.filter((r) => r.status === 'approved');
    const payDialog = (lines) => {
      const total = lines.reduce((a, r) => a + Number(r.amount || 0), 0);
      const amt = el('input', { class: 'd3-in', type: 'number', step: '0.01', placeholder: 'amount sent', style: 'max-width:160px' });
      const cur = el('input', { class: 'd3-in', value: pp.currency || 'PKR', style: 'max-width:90px' });
      const fx = el('input', { class: 'd3-in', type: 'number', step: '0.0001', placeholder: 'FX rate (1 USD = ?)', style: 'max-width:170px' });
      const ref = el('input', { class: 'd3-in', placeholder: 'transfer id / receipt no. *', style: 'width:100%' });
      const method = el('select', { class: 'd3-in' }, [['wise', 'Wise'], ['payoneer', 'Payoneer'], ['bank', 'Bank transfer'], ['jazzcash', 'JazzCash / Easypaisa'], ['other', 'Other']].map(([v, l]) => el('option', { value: v }, l)));
      const note = el('input', { class: 'd3-in', placeholder: 'note (optional)', style: 'flex:1' });
      const err = el('div', { class: 'cc-sub', style: 'color:#dc2626;min-height:18px' });
      [amt, fx, cur].forEach((i) => i.addEventListener('input', () => { if (fx.value && !amt.value) amt.placeholder = (total * Number(fx.value)).toFixed(2); }));
      const goBtn = btn('Record payout', async () => {
        if (!ref.value.trim()) { err.textContent = 'Payout reference is required — it is what the dispatcher sees.'; return; }
        if (!(Number(amt.value) > 0) || !cur.value.trim()) { err.textContent = 'Enter the amount that actually left the account and its currency.'; return; }
        const r = await ccDispatcherCommissionPay(lines.map((l) => l.id), { paid_amount: Number(amt.value), paid_currency: cur.value.trim().toUpperCase(), fx_rate: fx.value ? Number(fx.value) : null, payout_ref: ref.value.trim(), payout_method: method.value, note: note.value.trim() || null }).catch((e) => ({ error: humanizeError(e) }));
        if (r && r.error) { err.textContent = r.error; return; }
        dr.close(); toast('✓ paid ' + r.paid + ' line' + (r.paid === 1 ? '' : 's') + ' · $' + Number(r.total_usd).toFixed(2)); rerender('comm');
      }, 'p', 'check');
      const dr = openDrawer('Pay commission — ' + money(total) + ' (' + lines.length + ' line' + (lines.length === 1 ? '' : 's') + ')', el('div', { class: 'cc-form' }, [
        el('div', { class: 'cc-sub', style: 'margin-bottom:8px' }, lines.map((l) => money(l.amount) + ' · ' + (l.lane || '')).join(' · ')),
        el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, [amt, cur, fx]), el('div', { style: 'margin-top:8px' }, ref), el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px' }, [method, note]), err,
        el('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [goBtn, btn('Cancel', () => dr.close())]),
      ]), { subtitle: 'Recorded on every line and e-mailed to the dispatcher' });
    };
    const body = el('div', null, [
      el('div', { class: 'd3-pad d3-mini', style: 'grid-template-columns:repeat(3,1fr)' }, [['Pending', tot('draft'), 'delivered · approve once invoiced'], ['Approved · owed', tot('approved'), 'pay and record the reference'], ['Paid', tot('paid'), 'closed']].map(([l, v, s2]) => el('div', null, [el('b', null, money(v)), el('span', null, l), el('div', { class: 'd3-mut', style: 'font-size:11px;margin-top:2px' }, s2)]))),
      rows.length ? el('div', { class: 'd3-scroll' }, el('table', { class: 'd3-tbl' }, [el('thead', null, el('tr', null, [el('th', null, 'Load'), el('th', null, 'Basis'), el('th', null, 'Amount'), el('th', null, 'Status'), el('th', null, '')])),
        el('tbody', null, rows.map((r) => el('tr', null, [
          el('td', null, [el('b', null, r.lane || '—'), el('div', { class: 'd3-mut', style: 'font-size:11.5px' }, dShort(r.created_at) + (r.note ? ' · ' + r.note : ''))]),
          el('td', { class: 'd3-mut d3-mono' }, r.pct + '% of ' + money(r.gross)),
          el('td', { class: 'd3-mono' }, [el('b', null, money(r.amount)), r.paid_at ? el('div', { class: 'd3-mut', style: 'font-size:11.5px' }, 'paid ' + dShort(r.paid_at) + (r.paid_amount != null ? ' · ' + Number(r.paid_amount).toLocaleString() + ' ' + (r.paid_currency || '') : '') + (r.fx_rate ? ' @ ' + r.fx_rate : '') + (r.payout_ref ? ' · ref ' + r.payout_ref : '')) : '']),
          el('td', null, pill(r.status === 'draft' ? 'pending' : r.status, r.status === 'paid' ? 'green' : r.status === 'approved' ? 'amber' : r.status === 'void' ? 'red' : 'violet')),
          el('td', null, el('div', { style: 'display:flex;gap:6px;justify-content:flex-end' }, [
            r.status === 'draft' ? btn('Approve', async () => { if (!(await askConfirm('Approve this commission?', { body: 'Approve once the broker has been invoiced for the load. The dispatcher is notified.' }))) return; const q = await ccDispatcherCommissionStatus(r.id, 'approved').catch((e) => ({ error: humanizeError(e) })); if (q && q.error) { toast(q.error); return; } toast('✓ approved'); rerender('comm'); }, 'sm', 'check') : '',
            r.status === 'approved' ? btn('Pay', () => payDialog([r]), 'sm p', 'wallet') : '',
            ['draft', 'approved'].includes(r.status) ? btn('Void', async () => { const why = await askReason('Void this commission line — why?'); if (why === null) return; const q = await ccDispatcherCommissionStatus(r.id, 'void', why).catch((e) => ({ error: humanizeError(e) })); if (q && q.error) { toast(q.error); return; } toast('voided'); rerender('comm'); }, 'sm danger', 'x') : ''])),
        ])))])) : el('div', { class: 'd3-empty' }, 'No commission lines yet — they appear when a booking is marked Delivered.'),
    ]);
    return card('Per-load commission ledger', 'Pending (delivered) → Approve (broker invoiced) → Pay (records what left the account). Paid lines cannot be changed.', 'wallet', body, [approved.length ? btn('Pay all approved · ' + money(tot('approved')), () => payDialog(approved), 'sm p', 'wallet') : ''], 'money');
  }
  // ---- messages (3-way threads)
  function messagesCard() {
    const live = (state.dd.assignments || []).filter((a) => a.status !== 'ended');
    if (!live.length) return card('Shared thread', 'Dispatcher · carrier · LoadBoot', 'chat', el('div', { class: 'd3-empty' }, 'No assignment, so no thread yet.'));
    const wrap = el('div', { class: 'd3-pad', style: 'display:flex;flex-direction:column;gap:16px' });
    live.forEach((a) => {
      const chat = threadChat({ assignmentId: a.id, theme: 'light', height: '420px', placeholder: 'Message ' + (a.carrier || 'the carrier') + ' + the dispatcher… (both see it)' });   // bl_ui_0502
      wrap.appendChild(el('div', null, [el('div', { style: 'font-weight:800;display:flex;gap:8px;align-items:center;margin-bottom:8px' }, [el('div', { class: 'd3-cc', style: 'padding:0;border:0;width:26px;height:26px;border-radius:8px;background:' + hue(a.carrier_org_id) + ';color:#fff;display:grid;place-items:center;font-size:10px' }, initials(a.carrier)), a.carrier || 'carrier', a.status === 'paused' ? pill('paused', 'amber') : '', a.unread ? pill(a.unread + ' unread', 'orange') : '']), chat.el]));
    });
    return card('Shared thread', 'Dispatcher · carrier · LoadBoot — both sides see everything you write here', 'chat', wrap, [], 'messages');
  }
  function applicationCard() {
    const pp = state.dd.profile; const s = pp.skills || {};
    const kv = (k2, v) => el('div', { class: 'd3-kv' }, [el('span', null, k2), el('span', null, v == null || v === '' ? '—' : String(v))]);
    return card('Application & screening', 'What the candidate told us', 'user', el('div', { class: 'd3-pad', style: 'padding-top:4px' }, [
      kv('English', pp.english_level), kv('Experience', (pp.years_exp || 0) + ' yrs · trucks handled: ' + (s.trucks_handled || '—')),
      kv('Availability', (s.availability_hours || '—') + ' hrs/wk · ' + (s.timezone || '') + (s.us_hours_overlap ? ' · US-hours overlap' : ' · no US-hours overlap stated')),
      kv('Can source loads', s.can_source_loads === 'yes_independent' ? 'Yes — independently' : s.can_source_loads === 'yes_with_board' ? 'Yes — needs board access' : s.can_source_loads === 'learning' ? 'Not yet — learning' : '—'),
      kv('Load boards', (pp.load_boards || []).join(', ')), kv('Board access', (s.own_board_access || []).join(', ') || 'none stated \u2014 ask how they source loads (any route counts)'),
      kv('Freight network', s.network_desc), kv('Equipment', (s.equipment || []).join(', ')),
      kv('Skills', 'negotiation ' + (s.negotiation || '—') + ' · FMCSA/HOS ' + (s.fmcsa_hos || '—') + ' · geography ' + (s.us_geography || '—')),
      s.onsite_lahore ? kv('On-site Lahore', s.onsite_lahore === 'yes' ? '🏢 Yes — can work on-site at the Lahore office' : s.onsite_lahore === 'relocate' ? '🏢 Would relocate to Lahore' : 'No — remote only') : '',
      kv('Location', [pp.city, pp.country].filter(Boolean).join(', ')),
      kv('Tools', s.tools), kv('Payout pref', s.payout_pref), kv('LinkedIn', s.linkedin), kv('References', (pp.refs || []).join('  |  ')), s.note ? kv('Why hire', s.note) : '',
    ]));
  }

  // bl_disp_0551 — loads this dispatcher posted on carriers' LoadBoot boards (same panel as Carrier 360)
  function postsCard() {
    return card('Loads posted on carrier boards', 'Everything they entered, what each carrier did (seen · opened · accepted / declined), what is missing — alert, hide or delete', 'route',
      el('div', { class: 'd3-pad' }, dispatcherPostsPanel({ user: id, noTitle: true })), [], null);
  }

  // ---- compose
  function body() {
    const left = []; const right = [];
    if (tab === 'overview') { left.push(...identityCards(), ...phoneCard(), ...reportCards(), ...choiceCards(), ...(trialOpen() ? [trialReportsCard()] : []), nbaCard(), readinessCard(), carriersCard(false), scorecardCard(false)); right.push(termsCard(), rulesCard(), documentsCard(false), signalsCard(), activityCard(), noteCard()); }   // bl_disp_0555: rulesCard   // bl_disp_0442: a waiting carrier choice comes first
    else if (tab === 'test') { const h = el('div'); renderTestPanel(h, { userId: id, name: state.dd.profile.full_name, onChange: () => rerender('test') }); left.push(h); right.push(signalsCard(), applicationCard()); }
    else if (tab === 'carriers') { left.push(...reportCards(), ...choiceCards(), carriersCard(true)); right.push(termsCard(), signalsCard(), activityCard()); }
    else if (tab === 'performance') { left.push(scorecardCard(true), trialReportsCard(), readinessCard()); right.push(termsCard(), signalsCard()); }
    else if (tab === 'loads') { left.push(postsCard(), loadsCard()); right.push(carriersCard(false), termsCard()); }
    else if (tab === 'money') { left.push(moneyCard()); right.push(termsCard(), activityCard()); }
    else if (tab === 'messages') { left.push(messagesCard()); right.push(carriersCard(false), activityCard()); }
    else if (tab === 'timeline') { left.push(card('Timeline', 'Everything the system recorded, newest first', 'activity', el('div', { class: 'd3-pad' }, activityList()), [], 'timeline')); right.push(termsCard(), noteCard()); }
    else if (tab === 'documents') { left.push(...identityCards(), ...phoneCard(), documentsCard(true), applicationCard()); right.push(signalsCard(), noteCard()); }
    return el('div', { class: 'd3-body' }, el('div', { class: 'd3-grid' }, [el('div', { class: 'd3-col' }, left), el('div', { class: 'd3-col' }, right)]));
  }
  function top() {
    const pp = state.dd.profile;
    const href = '#/dispatcher?id=' + id + '&tab=' + tab;
    return el('div', { class: 'd3-top' }, [
      el('div', { class: 'd3-crumb' }, [icon('users', 15), el('a', { href: '#/dispatchers' }, 'Dispatchers'), icon('chev', 13), el('a', { href: '#/dispatchers' }, 'Roster'), icon('chev', 13), el('b', null, pp.full_name || '—')]),
      el('div', { class: 'd3-url', onClick: () => { try { navigator.clipboard.writeText(location.origin + location.pathname + href); toast('Link copied'); } catch (_) {} } }, [icon('link', 12), 'command-center/', el('em', null, href), icon('copy', 12)]),
      el('div', { class: 'sp' }, [viewOnly ? el('span', { class: 'd3-ro', title: 'Your role can look, not change. Phone, e-mail, CV/ID and broker contacts are hidden; every action is refused by the server.' }, [icon('lock', 13), 'View-only']) : '', el('a', { class: 'd3-btn sm g', href: '#/dispatchers' }, [icon('back', 14), 'Roster', kbd('Esc')])]),
    ]);
  }
  function paint() {
    // bl_perf_0458: a render error used to leave the page on "Loading dispatcher…" for ever — show it instead
    try { paintInner(); } catch (e) { console.error('dispatcher-360 render failed', e); mount(root, el('div', { class: 'd3-empty' }, ['This dispatcher page hit an error while drawing: ', el('code', null, String((e && e.message) || e)), ' — tell LoadBoot dev (tab: ' + tab + ').'])); }
  }
  function paintInner() {
    mount(root, [top(), hero(), tabs(), body(), el('div', { class: 'd3-mnav' }, [btn('Message', () => go('messages'), '', 'chat'), btn('Test', () => go('test'), '', 'clipboard'), primaryAction() || btn('Overview', () => go('overview'), 'o', 'grid')])]);
  }
  paint();

  // keyboard: ← → switch tabs, Esc back to the roster (ignored while typing)
  const onKey = (e) => {
    if (!document.body.contains(root)) { document.removeEventListener('keydown', onKey); return; }
    const tag = (e.target && e.target.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey) return;
    if (document.getElementById('cc-drawer-root')) return;
    const i = TABS.findIndex((t) => t[0] === tab);
    if (e.key === 'ArrowRight' && i < TABS.length - 1) go(TABS[i + 1][0]);
    else if (e.key === 'ArrowLeft' && i > 0) go(TABS[i - 1][0]);
    else if (e.key === 'Escape') location.hash = '#/dispatchers';
  };
  document.addEventListener('keydown', onKey);
}

export default { renderDispatcher360 };
