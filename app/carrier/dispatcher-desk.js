// dispatcher-desk.js — carrier portal "Dispatcher" tab (bl_disp_0408, 22 Sep 2026).
// One screen that follows the carrier from "not verified" to "dedicated dispatcher on the line":
//   not_started → in review → approved (countdown to assignment, 3 business days) → assigned
//   (contact locked until LoadBoot compliance releases it) → released (call / WhatsApp / e-mail,
//   call log, loads, reply time). Owner rules: the number shown is the LoadBoot line, never a
//   personal one; no "confirm your dispatcher" step — only Pause and Request a change.
// Backend: public.carrier_dispatcher_desk(), carrier_dispatcher_change_request(),
//   carrier_dispatcher_pause(), dispatcher_thread_list/send/mark_read (all existing + 0408).
import { carrierDispatcherDesk, carrierDispatcherChangeRequest, carrierDispatcherPause,
  carrierReportDispatcher } from '../shared/api.js';
import { threadChat, chatFullScreen, chatFullScreenButton } from '../shared/thread-chat.js';   // bl_ui_0502
import { el, mount } from '../shared/ui/dom.js';
import { icon } from '../shared/ui/icons.js';
import { glyph } from './glyphs.js';   // the native app's icons - the assigned desk is drawn the same as mobile/src/screens/dispatcher.tsx

const h = el;
let SEG = 'home';   // which of the assigned desk's five tabs is open; kept across the re-render after Pause/Resume
const SLA_FALLBACK = 3;
const when = (v, o) => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('en-US', o || { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
const day = (v) => when(v, { weekday: 'short', month: 'short', day: 'numeric' });
const ago = (v) => { if (!v) return ''; const m = Math.round((Date.now() - new Date(v).getTime()) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const hh = Math.round(m / 60); if (hh < 48) return hh + ' h ago'; return Math.round(hh / 24) + ' d ago'; };
const money = (v) => '$' + Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const mins = (s) => { s = Number(s || 0); if (s < 60) return s + 's'; const m = Math.floor(s / 60); return m + 'm ' + (s % 60) + 's'; };
const initials = (n) => (n || 'LB').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('') || 'LB';
const nav = (tab) => { try { if (location.hash === '#' + tab) { window.dispatchEvent(new HashChangeEvent('hashchange')); } else location.hash = '#' + tab; } catch (_) {} };   // 'tab/target' deep links are parsed by the carrier router (LB_DEEP)
const toast = (m, kind) => { try { (window.__lbUI && window.__lbUI.lbToast) ? window.__lbUI.lbToast(m, kind) : alert(m); } catch (_) {} };

const CSS = `
.dd-wrap{display:grid;gap:14px;max-width:1080px}
.dd-hero{position:relative;overflow:hidden;border-radius:22px;padding:22px 22px 20px;background:var(--lbc-x-hero,linear-gradient(135deg,#132a4d 0%,#0f1f3a 55%,#0d1a31 100%));border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));box-shadow:0 24px 50px -30px rgba(0,0,0,.8)}
.dd-hero:before{content:"";position:absolute;inset:-40% -20% auto auto;width:420px;height:420px;border-radius:50%;background:radial-gradient(closest-side,rgba(8,131,247,.28),rgba(8,131,247,0));pointer-events:none}
.dd-eyebrow{font-size:.68rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--lbc-x-link,#7fb4ff);margin-bottom:8px}
.dd-h1{font-size:1.45rem;font-weight:900;color:var(--lbc-x-ink,#fff);letter-spacing:-.01em;line-height:1.2;margin:0 0 8px}
.dd-sub{color:var(--lbc-x-ink2,#b9c8e2);font-size:.93rem;line-height:1.5;max-width:640px;margin:0}
.dd-pill{display:inline-flex;align-items:center;gap:6px;font-size:.7rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:5px 10px;border-radius:999px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));background:var(--lbc-x-panel,rgba(255,255,255,.06));color:var(--lbc-x-ink,#dfe9fb)}
.dd-pill.ok{background:rgba(52,211,153,.14);border-color:rgba(52,211,153,.4);color:var(--lbc-x-ok,#6ee7b7)}
.dd-pill.warn{background:rgba(245,158,11,.14);border-color:rgba(245,158,11,.45);color:var(--lbc-x-gold,#fcd34d)}
.dd-pill.bad{background:rgba(239,68,68,.14);border-color:rgba(239,68,68,.45);color:var(--lbc-x-danger,#fca5a5)}
.dd-pill.blue{background:rgba(8,131,247,.16);border-color:rgba(8,131,247,.5);color:var(--lbc-x-link,#8ec5ff)}
.dd-steps{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:18px}
.dd-step{position:relative;padding:10px 4px 0;font-size:.72rem;color:var(--lbc-x-ink3,#8ea2c3);text-align:center;line-height:1.25}
.dd-step:before{content:"";display:block;height:4px;border-radius:4px;background:var(--lbc-x-panel,rgba(255,255,255,.1));margin-bottom:8px}
.dd-step.done:before{background:#34d399}.dd-step.now:before{background:#0883F7;box-shadow:0 0 0 3px rgba(8,131,247,.25)}
.dd-step.done,.dd-step.now{color:var(--lbc-x-ink,#eaf1fb);font-weight:700}
.dd-count{display:flex;align-items:baseline;gap:10px;margin-top:16px;flex-wrap:wrap}
.dd-count b{font-size:2.6rem;font-weight:900;color:var(--lbc-x-ink,#fff);letter-spacing:-.03em;line-height:1}
.dd-count span{color:var(--lbc-x-ink2,#b9c8e2);font-size:.9rem}
.dd-person{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.dd-avatar{width:64px;height:64px;border-radius:20px;display:grid;place-items:center;font-weight:900;font-size:1.35rem;color:#fff;background:linear-gradient(135deg,#0883F7,#FC5305);box-shadow:0 10px 24px -10px rgba(8,131,247,.8);flex:none}
.dd-badges{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.dd-actions{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:6px}
.dd-act{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:14px;border-radius:16px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));background:var(--lbc-x-panel,rgba(255,255,255,.04));color:var(--lbc-x-ink,#eaf1fb);text-decoration:none;transition:transform .12s,background .12s}
.dd-act:hover{background:var(--lbc-x-panel,rgba(255,255,255,.08));transform:translateY(-1px)}
.dd-act .t{font-weight:800;font-size:.92rem;display:flex;align-items:center;gap:6px}
.dd-act .v{font-size:.8rem;color:var(--lbc-x-ink2,#b9c8e2);word-break:break-all}
.dd-act.call .t{color:var(--lbc-x-link,#8ec5ff)}.dd-act.wa .t{color:var(--lbc-x-ok,#6ee7b7)}.dd-act.mail .t{color:var(--lbc-x-gold,#fcd34d)}
.dd-lock{display:flex;gap:14px;align-items:flex-start;padding:16px;border-radius:16px;border:1px dashed var(--lbc-x-line,rgba(255,255,255,.2));background:var(--lbc-x-panel,rgba(255,255,255,.03))}
.dd-lock .ic{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(245,158,11,.14);color:var(--lbc-x-gold,#fcd34d);flex:none}
.dd-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.dd-stat{padding:14px;border-radius:16px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.08));background:var(--lbc-x-panel,rgba(255,255,255,.03))}
.dd-stat .k{font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--lbc-x-ink3,#8ea2c3)}
.dd-stat .v{font-size:1.35rem;font-weight:900;color:var(--lbc-x-ink,#fff);margin-top:4px;letter-spacing:-.02em}
.dd-stat .s{font-size:.74rem;color:var(--lbc-x-ink3,#8ea2c3);margin-top:2px}
.dd-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
.dd-act.off{opacity:.55;pointer-events:none}
.dd-cols{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
.dd-block{border-radius:20px;padding:16px 18px;background:linear-gradient(135deg,rgba(252,83,5,.16),rgba(252,83,5,.05) 60%,rgba(255,255,255,.02));border:1px solid rgba(252,83,5,.45)}
.dd-block .hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dd-block .hd b{color:var(--lbc-x-ink,#fff);font-size:1.02rem}
.dd-block .hd span{color:var(--lbc-x-warn,#f8c9b0);font-size:.86rem}
.dd-blist{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-top:12px}
.dd-bitem{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:14px;background:var(--lbc-x-panel,rgba(10,19,34,.55));border:1px solid rgba(252,83,5,.35);color:var(--lbc-x-ink,#eaf1fb);text-decoration:none;transition:transform .12s,border-color .12s}
.dd-bitem:hover{transform:translateY(-1px);border-color:#FC5305}
.dd-bitem .n{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:#FC5305;color:#fff;font-weight:900;font-size:.8rem;flex:none}
.dd-bitem .m{flex:1;min-width:0}.dd-bitem .m b{display:block;font-size:.9rem}.dd-bitem .m span{display:block;font-size:.76rem;color:var(--lbc-x-warn,#f8c9b0);margin-top:1px}
.dd-bitem .go{font-weight:800;color:var(--lbc-x-warn,#ffb38a);white-space:nowrap;font-size:.82rem}
.dd-allok{display:flex;gap:12px;align-items:center;padding:14px 16px;border-radius:16px;background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.4);color:var(--lbc-x-ok,#d1fae5);font-size:.9rem}
.dd-sec{font-size:.7rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--lbc-x-link,#7fb4ff);margin:14px 0 4px}
.dd-sec:first-child{margin-top:0}
.dd-thread.empty{height:auto}
.dd-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;color:var(--lbc-x-ink3,#8ea2c3);font-size:.86rem;padding:14px 10px 8px}
.dd-chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.dd-chip{font-size:.78rem;font-weight:700;padding:6px 11px;border-radius:999px;border:1px solid rgba(8,131,247,.45);background:rgba(8,131,247,.12);color:var(--lbc-x-link,#8ec5ff);cursor:pointer}
.dd-list{display:grid;gap:2px}
.dd-row{display:flex;gap:12px;align-items:center;padding:10px 6px;border-top:1px solid var(--lbc-x-line,rgba(255,255,255,.07))}
.dd-row:first-child{border-top:0}
.dd-check{width:26px;height:26px;border-radius:9px;display:grid;place-items:center;flex:none;border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));color:var(--lbc-x-ink3,#8ea2c3)}
.dd-check.on{background:rgba(52,211,153,.16);border-color:rgba(52,211,153,.5);color:var(--lbc-x-ok,#6ee7b7)}
.dd-row .l{flex:1;min-width:0}.dd-row .l b{display:block;color:var(--lbc-x-ink,#eaf1fb);font-size:.9rem}.dd-row .l span{display:block;color:var(--lbc-x-ink3,#8ea2c3);font-size:.76rem;margin-top:1px}
.dd-row a.fix{font-size:.78rem;font-weight:800;color:var(--lbc-x-link,#8ec5ff);text-decoration:none;white-space:nowrap}
.dd-ring{--p:0;width:64px;height:64px;border-radius:50%;background:conic-gradient(#0883F7 calc(var(--p)*1%),rgba(255,255,255,.08) 0);display:grid;place-items:center;flex:none}
.dd-ring i{width:50px;height:50px;border-radius:50%;background:var(--lbc-x-field,#111c31);display:grid;place-items:center;font-style:normal;font-weight:900;color:var(--lbc-x-ink,#fff);font-size:.9rem}
.dd-faq{border-top:1px solid var(--lbc-x-line,rgba(255,255,255,.07))}
.dd-faq summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px;padding:12px 4px;font-weight:800;color:var(--lbc-x-ink,#eaf1fb);font-size:.92rem}
.dd-faq summary::-webkit-details-marker{display:none}
.dd-faq summary .ic{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;background:rgba(8,131,247,.14);color:var(--lbc-x-link,#8ec5ff);flex:none}
.dd-faq p{margin:0 0 12px 44px;color:var(--lbc-x-ink2,#b9c8e2);font-size:.86rem;line-height:1.55}
.dd-thread{height:300px;overflow:auto;padding:4px 2px;margin:8px 0;display:grid;gap:6px;align-content:start}
.dd-msg{max-width:84%;padding:8px 11px;border-radius:14px;font-size:.88rem;line-height:1.4;white-space:pre-wrap}
.dd-msg.me{margin-left:auto;background:rgba(8,131,247,.2);border:1px solid rgba(8,131,247,.38)}
.dd-msg.them{background:var(--lbc-x-panel,rgba(255,255,255,.06));border:1px solid var(--lbc-x-line,rgba(255,255,255,.1))}
.dd-msg.sys{max-width:100%;text-align:center;border:1px dashed var(--lbc-x-line,rgba(255,255,255,.18));font-size:.8rem;opacity:.85}
.dd-msg .who{font-size:.64rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;opacity:.65;margin-bottom:2px}
.dd-call{display:flex;gap:10px;align-items:center;padding:9px 4px;border-top:1px solid var(--lbc-x-line,rgba(255,255,255,.07))}
.dd-call .dir{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;flex:none;background:var(--lbc-x-panel,rgba(255,255,255,.05));color:var(--lbc-x-ink3,#8ea2c3)}
.dd-call .dir.in{color:var(--lbc-x-ok,#6ee7b7)}.dd-call .dir.out{color:var(--lbc-x-link,#8ec5ff)}
.dd-call .m{flex:1;min-width:0}.dd-call .m b{display:block;color:var(--lbc-x-ink,#eaf1fb);font-size:.86rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dd-call .m span{color:var(--lbc-x-ink3,#8ea2c3);font-size:.74rem}
.dd-call .d{font-size:.78rem;color:var(--lbc-x-ink2,#b9c8e2);white-space:nowrap}
.dd-delay{margin-top:16px;padding:16px 18px;border-radius:18px;background:var(--lbc-x-panel,rgba(10,19,34,.55));border:1px solid rgba(245,158,11,.45);display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:start}
.dd-delay .ic{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fcd34d)}
.dd-delay h3{margin:0 0 4px;font-size:1rem;color:var(--lbc-x-ink,#fff)}
.dd-delay p{margin:0;color:var(--lbc-x-ink,#dfe9fb);font-size:.9rem;line-height:1.55}
.dd-delay .why{margin-top:10px;display:grid;gap:6px}
.dd-delay .why div{display:flex;gap:8px;align-items:flex-start;font-size:.84rem;color:var(--lbc-x-ink2,#b9c8e2)}
.dd-delay .why b{color:var(--lbc-x-gold,#fcd34d);flex:none}
.dd-delay .note{margin-top:10px;padding:10px 12px;border-radius:12px;background:rgba(245,158,11,.08);border:1px dashed rgba(245,158,11,.4);font-size:.86rem;color:var(--lbc-x-gold,#fde68a)}
.dd-delay .eta{display:inline-flex;align-items:center;gap:6px;margin-top:10px;font-weight:800;color:var(--lbc-x-ink,#fff);font-size:.9rem}
.dd-cta{display:inline-flex;align-items:center;gap:8px;padding:12px 18px;border-radius:14px;background:#0883F7;color:#fff;font-weight:800;border:0;cursor:pointer;font-size:.92rem;box-shadow:0 12px 26px -12px rgba(8,131,247,.9)}
.dd-cta.ghost{background:var(--lbc-x-panel,rgba(255,255,255,.07));color:var(--lbc-x-ink,#fff);box-shadow:none;border:1px solid var(--lbc-x-line,rgba(255,255,255,.14))}
.dd-cta.danger{background:rgba(239,68,68,.14);color:var(--lbc-x-danger,#fca5a5);border:1px solid rgba(239,68,68,.4);box-shadow:none}
.dd-btnrow{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.dd-wrap{container-type:inline-size}
@container (max-width:760px){.dd-delay{grid-template-columns:1fr}.dd-grid2,.dd-cols{grid-template-columns:1fr}.dd-thread{height:260px}.dd-actions{grid-template-columns:1fr}.dd-steps{grid-template-columns:repeat(5,minmax(0,1fr))}.dd-step{font-size:.62rem}.dd-hero{padding:18px 16px}.dd-h1{font-size:1.25rem}.dd-count b{font-size:2.1rem}.dd-stats{grid-template-columns:1fr 1fr}.dd-blist{grid-template-columns:1fr}.dd-btnrow{flex-direction:column;align-items:stretch}.dd-btnrow>div{display:grid!important;grid-template-columns:1fr 1fr;gap:8px}.dd-btnrow .dd-cta{width:100%;justify-content:center}.dd-person{flex-direction:row}.dd-avatar{width:52px;height:52px;border-radius:16px;font-size:1.1rem}.dd-act .v{font-size:.78rem}.dd-row .l b{font-size:.86rem}.dd-faq p{margin-left:0}}
@supports not (container-type:inline-size){@media (max-width:760px){.dd-grid2,.dd-cols{grid-template-columns:1fr}.dd-thread{height:260px}.dd-actions{grid-template-columns:1fr}.dd-steps{grid-template-columns:repeat(5,minmax(0,1fr))}.dd-step{font-size:.62rem}.dd-hero{padding:18px 16px}.dd-h1{font-size:1.25rem}.dd-count b{font-size:2.1rem}.dd-stats{grid-template-columns:1fr 1fr}.dd-blist{grid-template-columns:1fr}.dd-btnrow{flex-direction:column;align-items:stretch}.dd-btnrow>div{display:grid!important;grid-template-columns:1fr 1fr;gap:8px}.dd-btnrow .dd-cta{width:100%;justify-content:center}.dd-person{flex-direction:row}.dd-avatar{width:52px;height:52px;border-radius:16px;font-size:1.1rem}.dd-act .v{font-size:.78rem}.dd-row .l b{font-size:.86rem}.dd-faq p{margin-left:0}}}
/* ---- 10 Dec 2026: the assigned desk, same as the native app (mobile/src/screens/dispatcher.tsx): navy card, five tabs, desk tiles ---- */
.dd-wrap{--dx-card:#fff;--dx-page:#F5F7FA}
[data-lbtheme="dark"] .dd-wrap{--dx-card:rgba(255,255,255,.045);--dx-page:#0D1C34}
.dx-hero{position:relative;overflow:hidden;border-radius:26px;padding:16px;background:linear-gradient(150deg,#07162F 0%,#0B2A62 58%,#1257C9 100%);box-shadow:0 22px 40px -22px rgba(8,40,110,.75);color:#fff}
.dx-hero:before{content:"";position:absolute;top:-150px;right:-130px;width:380px;height:380px;border-radius:50%;background:radial-gradient(circle,rgba(90,176,255,.45),rgba(90,176,255,0) 70%);pointer-events:none}
.dx-hero>*{position:relative}
.dx-top{display:flex;justify-content:space-between;align-items:center;gap:10px}
.dx-eye{font-weight:800;font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase;color:#8EC5FF}
.dx-state{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;font-weight:800;font-size:10.5px;letter-spacing:.5px;background:rgba(52,211,153,.16);color:#A7F3D0;white-space:nowrap}
.dx-state i{width:7px;height:7px;border-radius:50%;background:#34D399}
.dx-state.p,.dx-state.t-warn{background:rgba(245,158,11,.18);color:#FDE68A}.dx-state.p i,.dx-state.t-warn i{background:#FBBF24}
.dx-state.t-blue{background:rgba(8,131,247,.24);color:#BFDBFE}.dx-state.t-blue i{background:#5AB0FF}
.dx-state.t-bad{background:rgba(239,68,68,.2);color:#FECACA}.dx-state.t-bad i{background:#F87171}
.dx-state.t-off{background:rgba(255,255,255,.12);color:#DCE8FB}.dx-state.t-off i{background:#9DB4D9}
.dx-who{display:flex;gap:14px;align-items:center;margin-top:14px}
.dx-ava{position:relative;flex:none;width:64px;height:64px;border-radius:50%;padding:3px;background:rgba(255,255,255,.18);box-sizing:border-box}
.dx-ava b{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;background:linear-gradient(135deg,#0883F7,#FC5305);font-weight:800;font-size:20px;color:#fff}
.dx-ava i{position:absolute;right:1px;bottom:1px;width:16px;height:16px;border-radius:50%;border:3px solid #0B2A62;background:#34D399;box-sizing:border-box}
.dx-ava.p i,.dx-ava.t-warn i{background:#FBBF24}.dx-ava.t-blue i{background:#5AB0FF}.dx-ava.t-bad i{background:#F87171}.dx-ava.t-off i{background:#9DB4D9}
.dx-ava.none b{background:rgba(3,12,30,.35);border:1.5px dashed rgba(255,255,255,.45);box-sizing:border-box}
.dx-note{display:flex;gap:11px;margin-top:14px;padding:13px;border-radius:18px;border:1px solid rgba(255,255,255,.13);background:rgba(3,12,30,.32)}
.dx-note .i{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:rgba(8,131,247,.24);color:#BFDBFE}
.dx-note.t-warn .i{background:rgba(245,158,11,.18);color:#FDE68A}.dx-note.t-bad .i{background:rgba(239,68,68,.2);color:#FECACA}.dx-note.t-off .i{background:rgba(255,255,255,.12);color:#DCE8FB}
.dx-note b{display:block;font-weight:800;font-size:15.5px;line-height:20px;color:#fff}
.dx-note p{margin:3px 0 0;font-size:13.4px;line-height:19.5px;color:#C4D4EE}
.dx-hold{margin-top:14px;padding:15px;border-radius:20px;border:1px solid rgba(251,191,36,.38);background:linear-gradient(160deg,rgba(245,158,11,.16),rgba(3,12,30,.38) 62%);box-shadow:0 18px 34px -24px rgba(245,158,11,.7)}
.dx-hold .hh{display:flex;gap:12px;align-items:center}.dx-hold .hi{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:rgba(245,158,11,.22);color:#FDE68A}
.dx-hold .he{font-weight:800;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#FCD34D}.dx-hold .ht{margin-top:2px;font-weight:800;font-size:16.5px;line-height:21px;color:#fff}.dx-hold .hs{margin-top:2px;font-size:12px;line-height:16px;color:#9DB4D9}
.dx-hold .hr{margin-top:13px;padding:12px 13px 12px 14px;border-radius:13px;border-left:3px solid #FBBF24;background:rgba(3,12,30,.5)}.dx-hold .hr span{display:block;font-weight:800;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#9DB4D9}
.dx-hold .hr p{margin:5px 0 0;font-weight:600;font-size:14.5px;line-height:21px;color:#fff;white-space:pre-wrap;overflow-wrap:anywhere}
.dx-hold .hn{margin:12px 0 0;font-size:13px;line-height:19px;color:#C4D4EE}
.dx-hold .hb{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:13px;padding:13px 10px;border-radius:14px;border:0;background:#16A34A;box-shadow:0 14px 26px -14px rgba(22,163,74,.95);color:#fff;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer}.dx-hold .hb:hover{filter:brightness(1.08)}
.dx-hold .hw{margin-top:8px;text-align:center;font-size:11.5px;line-height:15px;color:#9DB4D9}
.dx-ctas{display:flex;gap:8px;margin-top:10px}
.dx-cta{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:12px 10px;border-radius:14px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.1);color:#fff;font:inherit;font-weight:800;font-size:14px;cursor:pointer}
.dx-cta.main{border:0;background:#0883F7;box-shadow:0 12px 24px -12px rgba(8,131,247,.95)}.dx-cta:hover{filter:brightness(1.08)}
.dx-lockpg{display:grid;justify-items:center;gap:10px;padding:10px 0;text-align:center}
.dx-lockpg .i{display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:rgba(8,131,247,.14);color:var(--lbc-x-link,#8ec5ff)}
.dx-lockpg p{margin:0;max-width:520px;font-size:13.6px;line-height:20px;color:var(--lbc-x-ink2,#b9c8e2)}
.dx-lockpg a{text-decoration:none}.dx-panel>.dd-delay{margin-top:0}
.dx-name{display:flex;align-items:center;gap:6px;margin:0;font-weight:800;font-size:22px;line-height:27px;letter-spacing:-.4px;color:#fff}
.dx-name span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dx-role{margin-top:2px;font-weight:500;font-size:13px;line-height:18px;color:#C4D4EE}
.dx-since{font-size:12px;line-height:17px;color:#9DB4D9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dx-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.dx-chip{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:999px;font-weight:700;font-size:10.8px;background:rgba(255,255,255,.09);color:#DCE8FB}
.dx-chip.ok{background:rgba(52,211,153,.14);color:#BBF7D0}
.dx-nums{display:flex;margin-top:14px;border-radius:18px;border:1px solid rgba(255,255,255,.13);background:rgba(3,12,30,.32);overflow:hidden}
.dx-num{flex:1;min-width:0;border:0;border-left:1px solid rgba(255,255,255,.12);background:none;cursor:pointer;font:inherit;padding:11px 4px;text-align:center;color:#fff}
.dx-num:first-child{border-left:0}.dx-num:hover{background:rgba(255,255,255,.08)}
.dx-num b{display:block;font-weight:800;font-size:19px;line-height:24px;letter-spacing:-.4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dx-num span{display:block;margin-top:1px;font-weight:600;font-size:10.5px;line-height:14px;color:#9DB4D9}
.dx-acts{display:flex;gap:8px;margin-top:10px}
.dx-act{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:7px;padding:11px 4px 9px;border-radius:18px;border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.08);cursor:pointer;font:inherit;font-weight:700;font-size:11.5px;color:#fff;text-decoration:none}
.dx-act:hover{background:rgba(255,255,255,.18)}
.dx-act .c{position:relative;display:grid;place-items:center;width:38px;height:38px;border-radius:50%}
.dx-act.lock{color:#9DB4D9}.dx-act.lock .c{background:rgba(255,255,255,.1)!important;box-shadow:none!important}
.dx-act em{position:absolute;top:-5px;right:-7px;min-width:19px;height:19px;border-radius:10px;padding:0 5px;display:grid;place-items:center;background:#EF4444;border:2px solid #0C2B63;font-weight:800;font-size:10px;font-style:normal;color:#fff;box-sizing:border-box}
.dx-hero .dd-step{color:#8EA2C3}.dx-hero .dd-step:before{background:rgba(255,255,255,.14)}
.dx-hero .dd-step.done,.dx-hero .dd-step.now{color:#EAF1FB}
.dx-bar{display:flex;margin-top:12px;padding:4px;border-radius:20px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));background:var(--dx-card);box-shadow:0 10px 24px -20px rgba(15,31,51,.5)}
.dx-tab{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 2px;border-radius:16px;border:0;background:none;cursor:pointer;font:inherit;font-weight:600;font-size:10.8px;color:var(--lbc-x-ink2,#b9c8e2)}
.dx-tab .g{position:relative;color:var(--lbc-x-ink3,#8ea2c3)}
.dx-tab.on{background:linear-gradient(135deg,#0883F7,#1257C9);color:#fff;font-weight:800}.dx-tab.on .g{color:#fff}
.dx-tab em{position:absolute;top:-5px;right:-11px;min-width:16px;height:16px;border-radius:8px;padding:0 4px;display:grid;place-items:center;background:#EF4444;font-weight:800;font-size:9.5px;font-style:normal;color:#fff;box-sizing:border-box}
.dx-tab em.o{background:#FC5305}
.dx-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:13px;margin-top:13px}
.dx-head{display:flex;align-items:baseline;justify-content:space-between;margin:7px 2px -4px}
.dx-head b{font-weight:800;font-size:16px;letter-spacing:-.2px;color:var(--lbc-x-ink,#fff)}.dx-head span{font-weight:600;font-size:11.5px;color:var(--lbc-x-ink3,#8ea2c3)}
.dx-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.dx-tile{position:relative;overflow:hidden;text-align:left;padding:13px;border-radius:20px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));background:var(--dx-card);cursor:pointer;font:inherit;transition:transform .12s;box-shadow:0 10px 24px -20px rgba(15,31,51,.5)}
.dx-tile:active{transform:scale(.97)}
.dx-tile.al{border-color:rgba(252,83,5,.55);background-image:linear-gradient(160deg,rgba(252,83,5,.13),rgba(252,83,5,0))}
.dx-tile .t{display:flex;align-items:center;gap:9px;font-weight:700;font-size:12.5px;color:var(--lbc-x-ink2,#b9c8e2)}
.dx-tile .i{display:grid;place-items:center;width:36px;height:36px;border-radius:12px;flex:none}
.dx-tile .v{margin-top:11px;font-weight:800;font-size:22px;line-height:27px;letter-spacing:-.5px;color:var(--lbc-x-ink,#fff);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dx-tile .p{margin-top:6px;height:5px;border-radius:3px;background:rgba(148,163,184,.25);overflow:hidden}.dx-tile .p i{display:block;height:5px;border-radius:3px}
.dx-tile .s{margin-top:2px;font-weight:500;font-size:11.3px;line-height:15px;color:var(--lbc-x-ink3,#8ea2c3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dx-tile .p+.s{margin-top:6px}.dx-tile.al .s{color:var(--lbc-x-warn,#C2410C)}
`;
function ensureCss() { if (document.getElementById('dd-css2')) return; const s = document.createElement('style'); s.id = 'dd-css2'; s.textContent = CSS; document.head.appendChild(s); }

const card = (title, sub, body, right) => h('div', { class: 'cp-card' }, [
  h('div', { class: 'cp-cardhead' }, [h('div', null, [h('h3', null, title), sub ? h('span', { class: 'cp-cardhead-sub' }, sub) : null].filter(Boolean)), right || null].filter(Boolean)),
  body,
]);
const pill = (t, k) => h('span', { class: 'dd-pill ' + (k || '') }, t);

// ---------- what a carrier gets from a LoadBoot dispatcher (industry standard, plain words) ----------
const YOU_GET = [
  ['Load sourcing, every day', 'DAT / Truckstop / 123Loadboard, broker e-mail blasts and direct shippers — matched to your truck, lanes and rate floor.'],
  ['Rate negotiation', 'Every load is negotiated against live market rates and your cost per mile. Never below your floor.'],
  ['Broker vetting', 'MC/authority, credit and days-to-pay checked before a rate confirmation is signed. Double-brokering set-ups are refused.'],
  ['Paperwork handled', 'Carrier packet, rate confirmations, BOL flow — LoadBoot approves every RC before your driver moves.'],
  ['Check-calls and tracking', 'Pickup, in-transit and delivery updates to the broker, so you are not the one answering the phone.'],
  ['Detention, TONU, layover, lumper', 'Accessorials are claimed and chased for you — with the proof attached.'],
  ['Weekly plan and home time', 'The last load of the week ends where you live. Availability planned a day ahead.'],
  ['Invoicing support', 'Delivered-load paperwork bundled for your invoice or your factoring company.'],
  ['Compliance awareness', 'HOS-legal planning only. No illegal driving advice, ever.'],
  ['One shared thread', 'You, your dispatcher and LoadBoot in one place — nothing happens that LoadBoot cannot see.'],
];

const HOW = [
  ['dollar', 'Who pays your dispatcher?', 'LoadBoot does. Your only fee is the flat 5% of line haul on loads you deliver — your dispatcher\'s pay comes out of LoadBoot\'s side and is never added to your invoice. No base fee, no per-truck charge, nothing out of your pocket.'],
  ['globe', 'Where do we hire from?', 'Experienced US-freight dispatchers, hired remotely from a global pool and working US hours. Every one must already source and book loads themselves — their own load-board access or a live broker network — before they are even tested.'],
  ['award', 'How are they screened?', 'Government photo ID on file · an 18-question written skills test (75 minutes; at least 70% overall and 60% on compliance; must catch a double-brokering set-up and refuse an illegal-hours plan) · a spoken broker-negotiation drill · a signed Independent Dispatcher Agreement · then a 10-working-day monitored trial before they are confirmed.'],
  ['shield', 'Who supervises them?', 'LoadBoot dispatch. Calls go through a LoadBoot line and messages through the shared thread, so everything is logged and read. Every rate confirmation is approved by LoadBoot before your driver moves. Your dispatcher books under YOUR authority as your agent (FMCSA 88 FR 39368): never touches your money, never re-brokers, never books below your floor.'],
];

// ---------- why a match is taking longer than the promised window (reason set by CC; honest default otherwise) ----------
const DELAY_COPY = {
  authority_new: { title: 'Your authority is new — brokers are the bottleneck, not you',
    body: 'Most brokers will not tender freight to an MC younger than 90–180 days, and a dispatcher cannot book what brokers will not release. We are matching you with a dispatcher who works the brokers that do take new authorities, and that pool is smaller — so the match takes longer.',
    why: [['What we are doing', 'Placing you with a dispatcher who has active new-authority broker relationships and DAT/Truckstop access.'], ['What helps most', 'Keep insurance, W-9 and availability current — a complete packet is what those brokers check first.']] },
  capacity: { title: 'All our dispatchers are at full load right now',
    body: 'Every LoadBoot dispatcher carries a fixed number of trucks so your truck gets real attention, and every seat is taken this week. New dispatchers are in the final stage of screening.',
    why: [['What we are doing', 'Onboarding the next screened dispatchers and freeing a seat for you first.'], ['What helps most', 'Nothing on your side — you are next in line.']] },
  docs_pending: { title: 'One of your documents is still being verified',
    body: 'A dispatcher is assigned only once the packet brokers ask for is approved. One item is still with compliance; the countdown resumes the moment it clears.',
    why: [['What we are doing', 'Compliance is reviewing it now.'], ['What helps most', 'Check the Documents page — if something was sent back, a corrected copy clears it same day.']] },
  working: { title: 'We are working on it',
    body: 'Your match is taking longer than our usual window. Some matches need more time — the right dispatcher for your equipment and lanes is worth a day or two more than the wrong one.',
    why: [['What we are doing', 'LoadBoot dispatch is matching you by hand and checks in daily.'], ['What helps most', 'Keep availability current so the dispatcher can start the day they are assigned.']] },
  other: { title: 'Your match is taking longer than planned',
    body: 'LoadBoot dispatch has a specific reason on file for your account — it is in the note below.',
    why: [['What we are doing', 'Matching you by hand.'], ['What helps most', 'Reply on WhatsApp if anything on your side has changed.']] },
};
function delayCard(sla, program) {
  const dl = sla.delay || {}; const c = DELAY_COPY[dl.reason] || DELAY_COPY.working;
  return h('div', { class: 'dd-delay' }, [
    h('div', { class: 'ic' }, icon('clock', 22)),
    h('div', null, [
      h('h3', null, c.title), h('p', null, c.body),
      h('div', { class: 'why' }, c.why.map((r) => h('div', null, [h('b', null, r[0] + ':'), h('span', null, r[1])]))),
      dl.note ? h('div', { class: 'note' }, ['From LoadBoot dispatch: ', dl.note]) : null,
      dl.eta_days ? h('div', { class: 'eta' }, [icon('cal', 14), ' We expect to match you within ' + dl.eta_days + ' business day' + (dl.eta_days === 1 ? '' : 's')]) : null,
      h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, ['Questions? WhatsApp us or write to ', h('a', { href: 'mailto:' + (program && program.escalation_email || 'dispatch@loadboot.com'), style: 'color:var(--lbc-x-link,#8ec5ff)' }, program && program.escalation_email || 'dispatch@loadboot.com'), ' — a person answers the same day.']),
    ]),
  ]);
}

export async function renderDispatcherDesk(host) {
  ensureCss();
  mount(host, h('div', { class: 'cp-muted' }, 'Loading your dispatcher desk…'));
  let d; try { d = await carrierDispatcherDesk(); } catch (e) { d = { error: (e && e.message) || 'load error' }; }
  if (!d || d.error) { mount(host, card('Dispatcher', null, h('div', { class: 'cp-err' }, d && d.error ? d.error : 'Could not load.'))); return; }
  const ob = d.onboarding || {}; const sla = d.sla || {}; const a = d.assignment; const dp = (a && a.dispatcher) || {};
  const released = !!(a && a.contact_released); const c = d.contact || {}; const perf = d.performance || null; const calls = d.calls || null;
  const stage = ob.stage || 'not_started';
  const slaDays = sla.business_days || SLA_FALLBACK;
  const ready = Array.isArray(d.readiness) ? d.readiness : []; const readyDone = ready.filter((r) => r.done).length; const readyPct = ready.length ? Math.round(100 * readyDone / ready.length) : 0;
  const firstLoad = !!(perf && perf.loads_total > 0);

  // ---------- journey ----------
  const inReview = ['submitted', 'docs_review', 'compliance_check', 'info_needed'].includes(stage);
  const approved = stage === 'approved';
  const steps = [['Verification', stage !== 'not_started', stage === 'not_started' || inReview], ['Approved', approved, false], ['Dispatcher assigned', !!a, approved && !a], ['Direct line released', released, !!a && !released], ['First load booked', firstLoad, released && !firstLoad]];
  const stepper = h('div', { class: 'dd-steps', role: 'list' }, steps.map((s) => h('div', { class: 'dd-step' + (s[1] ? ' done' : s[2] ? ' now' : ''), role: 'listitem' }, s[0])));

  // ---------- contact: WhatsApp (the LoadBoot line) in EVERY state; dispatcher line + mailbox after release ----------
  const waNum = (d.program && d.program.whatsapp) || c.whatsapp || '';
  const waDigits = String(waNum).replace(/[^\d]/g, '');
  const waTile = waDigits
    ? h('a', { class: 'dd-act wa', href: 'https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — '), target: '_blank', rel: 'noopener' }, [h('span', { class: 't' }, [icon('chat', 15), ' WhatsApp LoadBoot']), h('span', { class: 'v' }, waNum), h('span', { class: 'v', style: 'font-size:.7rem' }, a ? 'Goes straight to ' + (dp.first_name || 'your dispatcher') + ' · LoadBoot reads it' : 'LoadBoot dispatch desk · answered by a person')])
    : h('div', { class: 'dd-act wa off' }, [h('span', { class: 't' }, [icon('chat', 15), ' WhatsApp LoadBoot']), h('span', { class: 'v' }, 'Number not set yet')]);
  const offTile = (cls, ic, label, note) => h('div', { class: 'dd-act ' + cls + ' off' }, [h('span', { class: 't' }, [icon(ic, 15), ' ' + label]), h('span', { class: 'v' }, note)]);
  const callTile = a && released
    ? (c.phone ? h('a', { class: 'dd-act call', href: 'tel:' + c.phone }, [h('span', { class: 't' }, [icon('phone', 15), ' Call or text ' + (dp.first_name || '')]), h('span', { class: 'v' }, c.phone), h('span', { class: 'v', style: 'font-size:.7rem' }, c.phone_label || 'LoadBoot line')]) : offTile('call', 'phone', 'Call or text', 'Line being provisioned — use WhatsApp or the thread'))
    : offTile('call', 'phone', 'Call or text', a ? 'Unlocks after LoadBoot\'s compliance check' : 'Your dispatcher\'s LoadBoot line appears here once assigned');
  const mailTile = a && released
    ? (c.email ? h('a', { class: 'dd-act mail', href: 'mailto:' + c.email }, [h('span', { class: 't' }, [icon('mail', 15), ' E-mail ' + (dp.first_name || '')]), h('span', { class: 'v' }, c.email), h('span', { class: 'v', style: 'font-size:.7rem' }, 'Company mailbox')]) : offTile('mail', 'mail', 'E-mail', 'Mailbox being set up'))
    : offTile('mail', 'mail', 'E-mail', a ? 'Unlocks after LoadBoot\'s compliance check' : 'Your dispatcher\'s company mailbox appears here once assigned');
  const contactSub = a && released ? 'Company line and mailbox — every call and message is logged with LoadBoot'
    : a ? 'WhatsApp works now · direct line and mailbox unlock after LoadBoot\'s compliance check (usually the first working day)'
    : 'One WhatsApp number for the whole company — write any time, before or after your dispatcher is assigned';
  const contact = card(a ? 'Reach ' + (dp.first_name || 'your dispatcher') : 'Reach LoadBoot dispatch', contactSub, h('div', null, [
    h('div', { class: 'dd-actions' }, [waTile, callTile, mailTile]),
    a && released ? h('div', { class: 'cp-row-s', style: 'margin-top:10px' }, ['Released by LoadBoot compliance ', when(a.contact_released_at), c.escalation_email ? [' · Not happy? Escalate to ', h('a', { href: 'mailto:' + c.escalation_email, style: 'color:var(--lbc-x-link,#8ec5ff)' }, c.escalation_email)] : null]) : null,
  ]));

  // ---------- stats + call log ----------
  let stats = null; let callLog = null;
  if (a && released) {
    stats = h('div', { class: 'dd-stats' }, [
      stat('Loads booked', perf ? perf.loads_total : 0, perf && perf.loads_delivered ? perf.loads_delivered + ' delivered' : 'under your MC'),
      stat('Gross this month', money(perf && perf.gross_month), 'booked, before the 5% fee'),
      stat('Avg rate', perf && perf.avg_rpm ? '$' + Number(perf.avg_rpm).toFixed(2) + '/mi' : '—', 'all loads booked for you'),
      stat('Reply time', perf && perf.reply_minutes_median != null ? Math.round(perf.reply_minutes_median) + ' min' : '—', 'median, last 30 days'),
      stat('Calls (30 d)', calls ? calls.count_30d : 0, calls ? (calls.minutes_30d || 0) + ' min on the line' : ''),
    ]);
    const rows = (calls && calls.recent) || [];
    callLog = card('Call log', 'Calls your dispatcher made and took for your trucks on the LoadBoot line', rows.length ? h('div', null, rows.map((r) => h('div', { class: 'dd-call' }, [
      h('div', { class: 'dd-dir dir ' + (r.direction === 'inbound' ? 'in' : 'out') }, icon(r.direction === 'inbound' ? 'back' : 'arrow', 14)),
      h('div', { class: 'm' }, [h('b', null, (r.who || 'Unknown') + (r.kind ? ' · ' + r.kind : '')), h('span', null, [when(r.at), r.outcome ? ' · ' + r.outcome : r.status ? ' · ' + r.status : ''])]),
      h('div', { class: 'd' }, r.answered ? mins(r.duration_sec) : 'no answer'),
    ]))) : h('div', { class: 'cp-muted' }, 'No calls logged yet. Broker and shipper calls for your trucks will show here, with duration and outcome.'));
  }

  // ---------- blockers: what stops the dispatcher from working today, each with its exact deep link ----------
  const missing = ready.filter((r) => !r.done);
  const hard = missing.filter((r) => r.blocker !== false);
  const soft = missing.filter((r) => r.blocker === false);
  // availability lands on the card AND opens the post form (same as the native app)
  const linkOf = (r) => { const l = r.link || r.tab || 'account'; return l === 'dashboard/availability' || l === 'availability' ? 'dashboard/post-availability' : l; };
  const bitem = (r, i) => h('a', { class: 'dd-bitem', href: '#' + linkOf(r), onClick: (e) => { e.preventDefault(); nav(linkOf(r)); } }, [
    h('span', { class: 'n' }, String(i + 1)), h('span', { class: 'm' }, [h('b', null, r.label), h('span', null, r.detail || r.why || '')]), h('span', { class: 'go' }, 'Fix now →')]);
  const blockers = stage === 'not_started' || stage === 'rejected' ? null
    : hard.length ? h('div', { class: 'dd-block' }, [
        h('div', { class: 'hd' }, [icon('alert', 18), h('b', null, hard.length === 1 ? '1 thing is stopping your dispatcher from booking' : hard.length + ' things are stopping your dispatcher from booking'), h('span', null, '— each link opens the exact field')]),
        h('div', { class: 'dd-blist' }, hard.map(bitem)),
        soft.length ? h('div', { class: 'cp-row-s', style: 'margin-top:10px;color:var(--lbc-x-warn,#f8c9b0)' }, ['Also worth setting: ', soft.map((r, i) => [i ? ' · ' : '', h('a', { href: '#' + linkOf(r), style: 'color:var(--lbc-x-warn,#ffb38a);font-weight:700', onClick: (e) => { e.preventDefault(); nav(linkOf(r)); } }, r.label)])]) : null,
      ])
    : h('div', { class: 'dd-allok' }, [icon('check', 18), h('div', null, [h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, 'Nothing is blocking your dispatcher. '), soft.length ? ['Optional: ', soft.map((r, i) => [i ? ' · ' : '', h('a', { href: '#' + linkOf(r), style: 'color:var(--lbc-x-ok,#6ee7b7);font-weight:700', onClick: (e) => { e.preventDefault(); nav(linkOf(r)); } }, r.label)])] : 'Every item on the checklist is done.'])]);

  // ---------- setup card: rules (if assigned) + readiness, one card, rows in two columns ----------
  const row = (on, label, why, fixTab) => h('div', { class: 'dd-row' }, [
    h('div', { class: 'dd-check' + (on ? ' on' : '') }, icon(on ? 'check' : 'dot', 13)),
    h('div', { class: 'l' }, [h('b', null, label), why ? h('span', null, why) : null]),
    on || !fixTab ? null : h('a', { class: 'fix', href: '#' + fixTab, onClick: (e) => { e.preventDefault(); nav(fixTab); } }, 'Fix →'),
  ]);
  let sopRows = [];
  if (a && a.sop && Object.keys(a.sop).length) {
    const s = a.sop;
    if (s.min_rate) sopRows.push(['Rate floor', '$' + s.min_rate + '/mi' + (s.min_rate_note ? ' · ' + s.min_rate_note : '')]);
    if (s.home_time) sopRows.push(['Home time', s.home_time]);
    if (s.truck) sopRows.push(['Trucks covered', s.truck]);
    if (s.scope || s.scope_basis) sopRows.push(['Scope', s.scope || s.scope_basis]);
    sopRows.push(['Before the driver moves', 'RC goes to LoadBoot first' + (s.driver_moves_only_after_approval === false ? '' : ' · driver moves only after approval')]);
  }
  const setup = card(a ? 'Your setup with ' + (dp.first_name || 'your dispatcher') : 'What your dispatcher needs from you',
    readyDone + ' of ' + ready.length + ' ready — every missing item is a load you cannot take', h('div', null, [
      sopRows.length ? h('div', { class: 'dd-sec' }, 'Rules your dispatcher works to · change them in Account → Dispatch') : null,
      sopRows.length ? h('div', { class: 'dd-cols' }, sopRows.map((r) => row(true, r[0], r[1]))) : null,
      sopRows.length ? h('div', { class: 'dd-sec' }, 'What your dispatcher needs from you') : null,
      // bl_disp_0555 — availability gate: the dispatcher works only trucks the CARRIER marked available (their own post, not the dispatcher's)
      (d.availability_gate && d.availability_gate.assigned && !d.availability_gate.fresh) ? h('div', { class: 'dd-sec', style: 'color:' + (d.availability_gate.blocked ? '#fca5a5' : '#fcd34d') },
        (d.availability_gate.blocked ? '⛔ Your load board is hidden until you post availability' : '⚠ Post today’s availability — ' + (dp.first_name || 'your dispatcher') + ' hunts loads only for trucks you mark available')
        + ' · last post: ' + (d.availability_gate.last_label || 'never') + ' · ') : null,
      (d.availability_gate && d.availability_gate.assigned && !d.availability_gate.fresh) ? h('a', { class: 'fix', href: '#availability', style: 'display:inline-block;margin:0 0 8px', onClick: (e) => { e.preventDefault(); nav('dashboard/post-availability'); } }, 'Post availability →') : null,
      h('div', { class: 'dd-cols' }, ready.map((r) => row(!!r.done, r.label, r.detail ? r.detail + ' · ' + (r.why || '') : r.why, r.link || r.tab || 'account'))),
    ]), h('div', { class: 'dd-ring', style: '--p:' + readyPct + ';width:52px;height:52px' }, h('i', { style: 'width:40px;height:40px;font-size:.78rem' }, readyPct + '%')));
  const readiness = setup; const sop = null;

  // ---------- thread + actions ----------
  let thread = null; let manage = null;
  if (a) {
    const chat = threadChat({ assignmentId: a.assignment_id, theme: 'dark', height: '380px',   // bl_ui_0502
      placeholder: 'Message ' + (dp.first_name || 'your dispatcher') + '…',
      quick: ['My truck is empty from ', 'What is the rate on this load?', 'Call me before booking', 'Send me the rate con', 'Driver is off this weekend'],
      emptyText: 'No messages yet. Pickup details, availability and rate questions all live here — LoadBoot reads along.',
      chips: ['My truck is empty from ', 'What is the rate on this load?', 'Call me before booking', 'Driver is off this weekend'] });
    // Pause / resume + change request (owner rule: no confirm step, only these two)
    const pauseBtn = h('button', { class: 'dd-cta ghost', onClick: async () => {
      const pausing = a.status !== 'paused'; const reason = pausing ? prompt('Pause your dispatcher — tell them why (truck down, home time, …):', '') : null; if (pausing && reason === null) return;
      pauseBtn.disabled = true; try { const r = await carrierDispatcherPause(a.assignment_id, pausing, reason || null); if (r && r.error) throw new Error(r.error); toast(pausing ? 'Dispatcher paused — nothing is booked until you resume.' : 'Dispatcher resumed.'); renderDispatcherDesk(host); } catch (e) { toast((e && e.message) || 'Could not update.', 'error'); pauseBtn.disabled = false; }
    } }, a.status === 'paused' ? [icon('play', 14), ' Resume dispatcher'] : [icon('pause', 14), ' Pause bookings']);
    const chgHost = h('div');
    const chgBtn = h('button', { class: 'dd-cta danger', onClick: () => {
      const ta = h('textarea', { class: 'cp-in', rows: 3, placeholder: 'What went wrong? One line is enough — LoadBoot dispatch reads it today.' }); const e2 = h('div', { class: 'cp-err', style: 'display:none' });
      const go = h('button', { class: 'dd-cta danger', onClick: async () => { go.disabled = true; try { const r = await carrierDispatcherChangeRequest(ta.value); if (r && r.error) throw new Error(r.error); mount(chgHost, h('div', { class: 'cp-row-s', style: 'margin-top:8px;color:var(--lbc-x-ok,#6ee7b7)' }, '✓ Sent to LoadBoot dispatch. We reply in the thread, usually the same day.')); } catch (e) { e2.textContent = (e && e.message) || 'Could not send.'; e2.style.display = 'block'; go.disabled = false; } } }, 'Send request');
      mount(chgHost, h('div', { style: 'margin-top:10px;padding:12px;border-radius:14px;border:1px solid rgba(239,68,68,.35);background:rgba(239,68,68,.06)' }, [h('div', { style: 'font-weight:800;color:var(--lbc-x-danger,#fca5a5);margin-bottom:6px' }, 'Ask LoadBoot for a different dispatcher'), ta, e2, h('div', { class: 'dd-btnrow' }, [go, h('button', { class: 'dd-cta ghost', onClick: () => mount(chgHost, []) }, 'Cancel')])]));
    } }, 'Request a change');
    // full screen: the same chat element moves into a page-sized layer and back, so nothing reloads and the draft stays
    const chatSlot = h('div', null, chat.el);
    const fsBtn = chatFullScreenButton(() => chatFullScreen(chat, { name: dp.name || 'Your LoadBoot dispatcher', initials: initials(dp.name), sub: 'You · ' + (dp.first_name || 'your dispatcher') + ' · LoadBoot',
      links: [waDigits ? { href: 'https://wa.me/' + waDigits, label: 'WhatsApp', icon: 'chat' } : null, released && c.phone ? { href: 'tel:' + c.phone, label: 'Call', icon: 'phone' } : null] }));
    thread = card('Shared thread', 'You · ' + (dp.first_name || 'your dispatcher') + ' · LoadBoot', h('div', { class: 'dd-body' }, [chatSlot]),
      h('div', { style: 'display:flex;align-items:center;gap:8px' }, [d.thread && d.thread.unread ? h('span', { title: d.thread.unread + ' new', 'aria-label': d.thread.unread + ' new messages', style: 'flex:none;min-width:22px;height:22px;padding:0 6px;box-sizing:border-box;border-radius:11px;background:#EF4444;color:#fff;font-weight:800;font-size:12px;line-height:22px;text-align:center' }, d.thread.unread > 99 ? '99+' : String(d.thread.unread)) : null, fsBtn].filter(Boolean)));
    manage = card('Manage ' + (dp.first_name || 'your dispatcher'), 'Pause bookings any time, or ask LoadBoot for a different dispatcher', h('div', { class: 'dd-body' }, [
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [pauseBtn, chgBtn]),
      chgHost,
    ]));
  }

  // ---------- what you get + how it works ----------
  const youGet = card('What your dispatcher does for you', 'The standard every LoadBoot dispatcher is held to', h('div', { class: 'dd-list' }, YOU_GET.map((r) => h('div', { class: 'dd-row' }, [h('div', { class: 'dd-check on' }, icon('check', 13)), h('div', { class: 'l' }, [h('b', null, r[0]), h('span', null, r[1])])]))));
  const how = card('How the LoadBoot dispatcher program works', 'Plain answers to the four questions every carrier asks', h('div', null, HOW.map((r, i) => h('details', { class: 'dd-faq', open: window.innerWidth > 560 }, [h('summary', null, [h('span', { class: 'ic' }, icon(r[0], 15)), r[1]]), h('p', null, r[2])]))));

  // ---------- bl_disp_0443: the ONE rule that protects the carrier, and the report form behind it ----------
  let protect = null;
  if (a) {
    const lineTxt = a && released && c.phone ? 'the LoadBoot line ' + c.phone : 'the LoadBoot line shown on this page';
    const repHost = h('div');
    const openReport = () => {
      const kind = h('select', { class: 'cp-in' }, [
        h('option', { value: 'off_platform_contact' }, 'Contacted me from a number / account that is not LoadBoot'),
        h('option', { value: 'asked_personal_contact' }, 'Asked for my personal number, WhatsApp or e-mail'),
        h('option', { value: 'off_platform_offer' }, 'Offered to work outside LoadBoot'),
        h('option', { value: 'other' }, 'Something else'),
      ]);
      const chan = h('select', { class: 'cp-in' }, ['call', 'sms', 'whatsapp', 'email', 'social', 'other'].map((v) => h('option', { value: v }, v === 'sms' ? 'Text / SMS' : v === 'email' ? 'E-mail' : v === 'social' ? 'Facebook / Instagram / other social' : v[0].toUpperCase() + v.slice(1))));
      const seen = h('input', { class: 'cp-in', placeholder: 'The number, WhatsApp or address they used (e.g. +1 555 010 0199)' });
      const ta = h('textarea', { class: 'cp-in', rows: 3, placeholder: 'What happened, in one or two lines. Screenshots can be sent to LoadBoot afterwards.' });
      const e2 = h('div', { class: 'cp-err', style: 'display:none' });
      const go = h('button', { class: 'dd-cta danger', onClick: async () => {
        go.disabled = true; e2.style.display = 'none';
        try { const r = await carrierReportDispatcher(kind.value, chan.value, seen.value, ta.value); if (r && r.error) throw new Error(r.error);
          mount(repHost, h('div', { class: 'cp-row-s', style: 'margin-top:10px;padding:12px;border-radius:14px;border:1px solid rgba(52,211,153,.4);background:rgba(52,211,153,.08);color:var(--lbc-x-ink,#dfe9fb)' }, [h('b', { style: 'color:var(--lbc-x-ok,#6ee7b7)' }, '✓ Report sent to LoadBoot. '), 'Do not respond to that contact. We review every report, usually within one working day, and come back to you here and by e-mail.']));
          toast('Report sent — LoadBoot is reviewing it', 'ok');
        } catch (err) { e2.textContent = (err && err.message) || 'Could not send the report.'; e2.style.display = ''; go.disabled = false; }
      } }, [icon('alert', 14), ' Send report to LoadBoot']);
      mount(repHost, h('div', { style: 'margin-top:10px;padding:12px;border-radius:14px;border:1px solid rgba(239,68,68,.35);background:rgba(239,68,68,.06)' }, [
        h('div', { style: 'font-weight:800;color:var(--lbc-x-danger,#fca5a5);margin-bottom:6px' }, 'Report a contact outside LoadBoot'),
        h('div', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'Only LoadBoot sees this. The dispatcher is not told who reported.'),
        h('div', { style: 'display:grid;gap:8px' }, [kind, chan, seen, ta]), e2,
        h('div', { class: 'dd-btnrow', style: 'margin-top:8px' }, [go, h('button', { class: 'dd-cta ghost', onClick: () => mount(repHost, []) }, 'Cancel')]),
      ]));
    };
    protect = card('Protect yourself — one rule', 'Standard on every dispatcher marketplace: nothing outside the platform is covered', h('div', null, [
      h('div', { class: 'dd-list' }, [
        h('div', { class: 'dd-row' }, [h('div', { class: 'dd-check on' }, icon('check', 13)), h('div', null, [h('b', null, (dp.first_name || 'Your dispatcher') + ' reaches you only from ' + lineTxt + ' and your LoadBoot WhatsApp group.'), ' Every call and message there is logged with LoadBoot.'])]),
        h('div', { class: 'dd-row' }, [h('div', { class: 'dd-check', style: 'background:rgba(239,68,68,.18);color:var(--lbc-x-danger,#fca5a5)' }, icon('alert', 13)), h('div', null, [h('b', null, 'Any other number, WhatsApp, e-mail or social account claiming to be your dispatcher: do not respond — report it here.'), ' LoadBoot reviews every report. A dispatcher who breaks this rule is blocked from LoadBoot permanently.'])]),
        h('div', { class: 'dd-row' }, [h('div', { class: 'dd-check', style: 'background:rgba(245,158,11,.18);color:var(--lbc-x-gold,#fcd34d)' }, icon('shield', 13)), h('div', null, [h('b', null, 'Work arranged outside LoadBoot channels is not covered by LoadBoot'), ' — no logged calls, no rate confirmation in your name, no LoadBoot support if it goes wrong.'])]),
      ]),
      h('div', { class: 'dd-btnrow', style: 'margin-top:10px' }, [h('button', { class: 'dd-cta danger', onClick: openReport }, [icon('alert', 14), ' Report a contact'])]),
      repHost,
    ]));
  }

  // ---------- the desk (same as the native app): navy card, five tabs, desk tiles - the SAME before and after assignment ----------
  // (10 Dec 2026, owner: one design for both.) Not yet assigned, the card says plainly that no dispatcher is assigned yet,
  // when one will be (3 business days from approval) and what to do now; WhatsApp works, the other three buttons unlock later.
  const unread = (d.thread && d.thread.unread) || 0;
  const paused = !!(a && a.status === 'paused');
  const lockedTip = () => toast(a ? "Unlocks after LoadBoot's compliance check — WhatsApp and Message work now." : 'Opens the day your dispatcher is assigned — WhatsApp LoadBoot works now.');
  // bl_disp_0654: a Carrier 360 hold / hide is no longer silent — the carrier reads it here, with the reason, and is sent to WhatsApp
  const hold = !a && approved && d.dispatch_hold ? d.dispatch_hold : null;
  const overdue = !a && approved && !hold && !!sla.overdue;
  const stageWord = approved ? 'Approved' : stage === 'rejected' ? 'Not approved' : stage === 'info_needed' ? 'Fix needed' : inReview ? 'In review' : 'Not started';
  const verifyTab = stage === 'info_needed' ? 'documents' : stage === 'rejected' ? 'support' : 'onboarding';
  const pre = a ? null
    : hold ? { state: 'ON HOLD', tone: 'warn', role: 'No dispatcher is being matched right now', since: 'Details below', title: '', body: '', ctas: [] }
    : overdue ? { state: 'TAKING LONGER', tone: 'warn', role: 'Past the usual ' + slaDays + '-business-day window', since: sla.assign_by ? 'Was due ' + day(sla.assign_by) : '', title: 'Your match is taking longer than ' + slaDays + ' business days', body: 'The usual window (' + slaDays + ' business days from approval) has passed. The reason, and what happens next, is right below.', ctas: [] }
    : approved ? { state: 'ASSIGNING', tone: 'blue', role: 'Assigned within ' + slaDays + ' business days of approval', since: sla.assign_by ? 'Due by ' + day(sla.assign_by) : '', title: 'No dispatcher yet — yours is being matched', body: 'You are verified. A screened LoadBoot dispatcher is assigned to your trucks within ' + slaDays + ' business days of approval — you will get an e-mail and an in-app notice the moment it happens. Until then, WhatsApp LoadBoot dispatch with anything.', ctas: [] }
    : stage === 'rejected' ? { state: 'NOT APPROVED', tone: 'bad', role: 'A dispatcher is assigned only after approval', since: '', title: 'Verification was not approved', body: ob.note || 'Contact support and we will tell you exactly what to fix.', ctas: [['Talk to support', 'support', true]] }
    : stage === 'info_needed' ? { state: 'ACTION NEEDED', tone: 'bad', role: 'Assigned within ' + slaDays + ' business days of approval', since: '', title: 'One thing is needed before we continue', body: ob.note || 'LoadBoot asked for a document fix — check your Documents page.', ctas: [['Open Documents', 'documents', true, 'doc']] }
    : inReview ? { state: 'IN REVIEW', tone: 'warn', role: 'Assigned within ' + slaDays + ' business days of approval', since: ob.submitted_at ? 'Submitted ' + when(ob.submitted_at) : '', title: 'No dispatcher yet — verification in progress', body: 'LoadBoot is reviewing your documents (usually under 24 hours). The moment you are approved, the ' + slaDays + '-business-day clock starts and your dispatcher is assigned.', ctas: [] }
    : { state: 'VERIFY FIRST', tone: 'off', role: 'Assigned within ' + slaDays + ' business days of approval', since: '', title: 'A dedicated dispatcher is waiting for your trucks', body: 'Finish verification and LoadBoot assigns a screened, supervised dispatcher to you within ' + slaDays + ' business days. LoadBoot pays them — your only fee is the flat 5% on loads you deliver.', ctas: [['Start verification', 'onboarding', true, 'shield'], ['Upload documents', 'documents', false]] };
  const tone = pre ? pre.tone : paused ? 'warn' : 'ok';
  const waLink = waDigits ? 'https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — ') : null;
  const waPretty = /^1\d{10}$/.test(waDigits) ? '+1 (' + waDigits.slice(1, 4) + ') ' + waDigits.slice(4, 7) + '-' + waDigits.slice(7) : waNum;
  const holdWa = () => { if (waDigits) window.open('https://wa.me/' + waDigits + '?text=' + encodeURIComponent('Hi LoadBoot — my account is on hold for dispatch. Please activate it.'), '_blank', 'noopener'); else toast('WhatsApp number not set yet.'); };
  const panel = h('div', { class: 'dx-panel' });
  const act = (ic, label, tint, o) => {
    const kids = [h('span', { class: 'c', style: 'background:' + tint + ';box-shadow:0 8px 16px -8px ' + tint }, [glyph(o.locked ? 'lock' : ic, 18, o.locked ? '#9DB4D9' : '#fff', 2, 0.25), o.badge ? h('em', null, String(o.badge)) : null].filter(Boolean)), label];
    return o.href && !o.locked ? h('a', { class: 'dx-act', href: o.href, target: /^https/.test(o.href) ? '_blank' : null, rel: 'noopener' }, kids)
      : h('button', { class: 'dx-act' + (o.locked ? ' lock' : ''), type: 'button', onClick: o.locked && !o.tap ? lockedTip : o.onClick }, kids);
  };
  const num = (v, label, go) => h('button', { class: 'dx-num', type: 'button', onClick: typeof go === 'function' ? go : () => nav(go) }, [h('b', null, v), h('span', null, label)]);
  const chips = !a ? [['ID verified', 1], ['Skills-tested', 1], ['LoadBoot-supervised', 1], ['US hours', 0], ['LoadBoot pays them', 0]] : [
    dp.skills_test_passed ? ['Skills test ' + (dp.skills_test_pct ? dp.skills_test_pct + '%' : 'passed'), 1] : null,
    dp.id_verified ? ['ID verified', 1] : null,
    ['LoadBoot-supervised', 1],   // owner call 22 Sep: trial vs permanent is never shown to the carrier
    dp.us_hours ? ['US hours', 0] : null,
    dp.years_exp ? [dp.years_exp + ' yrs US freight', 0] : null,
    dp.english_level ? ['English · ' + dp.english_level, 0] : null,
  ].filter(Boolean);
  const left = sla.business_days_left;
  const heroCard = h('div', { class: 'dx-hero', 'data-tour': 'disp-hero' }, [
    h('div', { class: 'dx-top' }, [h('div', { class: 'dx-eye' }, 'Your dedicated dispatcher'), h('span', { class: 'dx-state t-' + tone }, [h('i'), pre ? pre.state : paused ? 'PAUSED BY YOU' : 'ACTIVE'])]),
    h('div', { class: 'dx-who' }, [
      a ? h('div', { class: 'dx-ava t-' + tone, 'aria-hidden': 'true' }, [h('b', null, initials(dp.name)), h('i')])
        : h('div', { class: 'dx-ava none t-' + tone, 'aria-hidden': 'true' }, [h('b', null, glyph('user', 26, '#C4D4EE', 1.8, 0.18)), h('i')]),
      h('div', { style: 'flex:1;min-width:0' }, [
        h('h2', { class: 'dx-name' }, [h('span', null, a ? dp.name || 'Your LoadBoot dispatcher' : 'Not assigned yet'), a && dp.id_verified ? glyph('shield', 17, '#6EE7B7', 2, 0.3) : null].filter(Boolean)),
        h('div', { class: 'dx-role' }, pre ? pre.role : 'LoadBoot dispatcher'),
        h('div', { class: 'dx-since' }, pre ? pre.since : [[dp.city, dp.country].filter(Boolean).join(', '), a.assigned_at ? 'since ' + when(a.assigned_at, { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ')),
      ]),
    ]),
    // bl_disp_0654: the hold card — the reason is the staff's own words from Carrier 360, shown exactly as written
    hold ? h('div', { class: 'dx-hold' }, [
      h('div', { class: 'hh' }, [h('span', { class: 'hi' }, glyph('alert', 21, 'currentColor', 2, 0.2)), h('div', { style: 'min-width:0' }, [h('div', { class: 'he' }, 'Account on hold'), h('div', { class: 'ht' }, 'Dispatch is on hold for your account'), hold.since ? h('div', { class: 'hs' }, 'Since ' + day(hold.since)) : null].filter(Boolean))]),
      hold.reason ? h('div', { class: 'hr' }, [h('span', null, 'Reason from LoadBoot'), h('p', null, hold.reason)]) : null,
      h('p', { class: 'hn' }, 'No dispatcher is matched to your trucks while the hold is on. Message LoadBoot on WhatsApp to be activated again.'),
      h('button', { class: 'hb', type: 'button', onClick: holdWa }, [glyph('chat', 17, '#fff', 2, 0.25), 'Activate on WhatsApp']),
      waNum ? h('div', { class: 'hw' }, waPretty + ' · a person answers') : null,
    ].filter(Boolean))
    : pre ? h('div', { class: 'dx-note t-' + tone }, [h('span', { class: 'i' }, glyph(pre.tone === 'bad' ? 'alert' : pre.tone === 'off' ? 'shield' : 'clock', 18, 'currentColor', 2, 0.2)), h('div', null, [h('b', null, pre.title), h('p', null, pre.body)])]) : null,
    pre && pre.ctas.length ? h('div', { class: 'dx-ctas' }, pre.ctas.map((b2) => h('button', { class: 'dx-cta' + (b2[2] ? ' main' : ''), type: 'button', onClick: () => nav(b2[1]) }, [b2[3] ? glyph(b2[3], 15, '#fff', 2, 0.25) : null, b2[0]].filter(Boolean)))) : null,
    h('div', { class: 'dx-chips' }, chips.map((c2) => h('span', { class: 'dx-chip' + (c2[1] ? ' ok' : '') }, [c2[1] ? glyph('check', 11, '#6EE7B7', 2.6) : null, c2[0]].filter(Boolean)))),
    h('div', { class: 'dx-nums' }, a ? [
      num(String(perf ? perf.loads_total || 0 : 0), 'Loads booked', 'trips'),
      num(money(perf && perf.gross_month), 'Gross this month', 'finance'),
      num(perf && perf.avg_rpm ? '$' + Number(perf.avg_rpm).toFixed(2) : '—', 'Avg rate / mi', 'loads'),
    ] : hold ? [
      num('On hold', 'Dispatch', holdWa),
      num(hold.since ? when(hold.since, { month: 'short', day: 'numeric' }) : '—', 'Since', holdWa),
      num(readyPct + '%', 'Your setup', () => show('setup')),
    ] : [
      overdue ? num(sla.delay && sla.delay.eta_days ? String(sla.delay.eta_days) : '—', 'New estimate · days', () => show('home'))
        : approved ? num(String(left == null ? slaDays : left), left === 1 ? 'Business day left' : 'Business days left', () => show('home'))
        : num(String(slaDays), 'Days after approval', () => show('info')),
      approved ? num(sla.assign_by ? when(sla.assign_by, { month: 'short', day: 'numeric' }) : '—', overdue ? 'Was due' : 'Assigned by', () => show('home')) : num(stageWord, 'Verification', verifyTab),
      num(readyPct + '%', 'Your setup', () => show('setup')),
    ]),
    h('div', { class: 'dx-acts' }, [
      act('chat', 'WhatsApp', '#16A34A', waLink ? { href: waLink } : { onClick: () => toast('WhatsApp number not set yet.') }),
      act('phone', 'Call', '#0883F7', { href: released && c.phone ? 'tel:' + c.phone : null, locked: !(released && c.phone) }),
      act('send', 'Message', '#FC5305', a ? { onClick: () => show('chat'), badge: unread } : { onClick: () => show('chat'), locked: true, tap: true }),
      act('mail', 'E-mail', '#7C3AED', { href: released && c.email ? 'mailto:' + c.email : null, locked: !(released && c.email) }),
    ]),
    steps.every((st) => st[1]) ? null : stepper,
  ].filter(Boolean));

  const tile = (ic, tint, v, label, hint, onClick, o) => h('button', { class: 'dx-tile' + (o && o.alert ? ' al' : ''), type: 'button', onClick }, [
    h('div', { class: 't' }, [h('span', { class: 'i', style: 'background:' + tint + '22' }, glyph(ic, 18, tint, 2, 0.2)), label]),
    h('div', { class: 'v' }, v),
    o && o.pct != null ? h('div', { class: 'p' }, h('i', { style: 'width:' + o.pct + '%;background:' + tint })) : null,
    h('div', { class: 's' }, hint),
  ].filter(Boolean));
  const gate2 = d.availability_gate; const posted = !!(gate2 && gate2.fresh);
  const home = [
    overdue ? delayCard(sla, d.program) : null,
    blockers,
    h('div', { class: 'dx-head' }, [h('b', null, 'Your desk today'), h('span', null, 'tap to open')]),
    h('div', { class: 'dx-tiles' }, [
      tile('cal', posted ? '#16A34A' : '#FC5305', posted ? 'Posted' : 'Not posted', 'Availability', posted ? 'fresh · tap to update' : gate2 && gate2.last_label ? 'last posted ' + gate2.last_label : 'post so loads can be hunted', () => nav('dashboard/post-availability'), { alert: !posted }),
      a ? tile('chat', '#FC5305', unread ? unread + ' new' : perf && perf.reply_minutes_median != null ? Math.round(perf.reply_minutes_median) + ' min' : '—', unread ? 'Messages' : 'Reply time', unread ? 'open the shared thread' : 'median · open messages', () => show('chat'), { alert: !!unread })
        : tile('shield', approved ? '#16A34A' : '#FC5305', stageWord, 'Verification', hold ? 'done · dispatch on hold' : approved ? 'done · dispatcher next' : 'tap to continue', () => nav(verifyTab), { alert: !approved }),
      tile('clipboard', '#0883F7', readyPct + '%', 'Setup', readyDone + ' of ' + ready.length + ' done', () => show('setup'), { pct: readyPct }),
      a ? tile('phone', '#7C3AED', String(calls ? calls.count_30d || 0 : 0), 'Calls · 30 d', calls ? (calls.minutes_30d || 0) + ' min on the line' : 'open the call log', () => show('calls'))
        : tile('chat', '#16A34A', 'WhatsApp', 'LoadBoot dispatch', 'a person answers', () => { if (waLink) window.open(waLink, '_blank', 'noopener'); else toast('WhatsApp number not set yet.'); }),
      tile('bolt', '#F59E0B', 'Offers', 'Load Board', 'loads for your trucks', () => nav('loads')),
      tile('doc', '#0EA5E9', 'Packet', 'Documents', 'insurance · W-9', () => nav('documents')),
    ]),
    manage,
  ];
  const callsPage = callLog || card('Call log', 'Calls your dispatcher makes and takes for your trucks on the LoadBoot line',
    h('div', { class: 'cp-muted' }, a ? 'The call log opens once LoadBoot releases your dispatcher’s direct line (after the compliance check). Until then, WhatsApp and the shared thread work.'
      : 'The call log starts once your dispatcher is assigned and LoadBoot releases their direct line. Every broker and shipper call for your trucks will show here, with duration and outcome.'));
  // before assignment there is no thread yet: the Messages page says so and offers WhatsApp
  const chatPage = thread || card('Shared thread', 'You · your dispatcher · LoadBoot', h('div', { class: 'dx-lockpg' }, [
    h('span', { class: 'i' }, glyph('lock', 22, 'currentColor', 2, 0.2)),
    h('p', null, 'Your shared thread with your dispatcher opens the day they are assigned — you, your dispatcher and LoadBoot, in one place. Until then, WhatsApp LoadBoot dispatch: a person answers.'),
    waLink ? h('a', { class: 'dd-cta', href: waLink, target: '_blank', rel: 'noopener' }, [icon('chat', 15), ' WhatsApp LoadBoot']) : null,
  ].filter(Boolean)));
  const pages = { home, chat: [chatPage], setup: [setup], calls: [stats, callsPage], info: [contact, protect, h('div', { class: 'dd-grid2' }, [youGet, how])] };
  const segs = [['home', 'Overview', 'grid', 0], ['chat', 'Messages', 'chat', unread], ['setup', 'Setup', 'clipboard', hard.length], ['calls', 'Calls', 'phone', 0], ['info', a ? 'Safety' : 'About', a ? 'shield' : 'info', 0]];
  const bar = h('div', { class: 'dx-bar', role: 'tablist' });
  function show(k) {
    SEG = pages[k] ? k : 'home';
    mount(bar, segs.map((sg) => h('button', { class: 'dx-tab' + (SEG === sg[0] ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': SEG === sg[0] ? 'true' : 'false', onClick: () => show(sg[0]) }, [
      h('span', { class: 'g' }, [glyph(sg[2], 18, 'currentColor', 2, SEG === sg[0] ? 0.3 : 0), sg[3] ? h('em', { class: sg[0] === 'setup' ? 'o' : '' }, String(sg[3])) : null].filter(Boolean)), sg[1]])));
    mount(panel, pages[SEG].filter(Boolean));
  }
  show(SEG);
  mount(host, h('div', { class: 'dd-wrap' }, [heroCard, bar, panel]));
}

function stat(k, v, s) { return h('div', { class: 'dd-stat' }, [h('div', { class: 'k' }, k), h('div', { class: 'v' }, String(v == null ? '—' : v)), s ? h('div', { class: 's' }, s) : null].filter(Boolean)); }
