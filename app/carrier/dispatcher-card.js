// dispatcher-card.js — carrier DASHBOARD: compact "Meet your dispatcher" card (bl_disp_0409, 23 Sep 2026).
// Replaces the 2026-08-29 full card (thread, SOP, availability, confirm step). All of that now lives in the
// Dispatcher tab (dispatcher-desk.js); the owner asked the dashboard to show only WHO the dispatcher is and
// WHAT STATE things are in. Reads the same RPC as the tab, so the contact-release rule holds here too:
// nothing personal is shown, the dispatcher's line/mailbox appear only after CC releases them.
import { carrierDispatcherDesk } from '../shared/api.js';
import { el, mount } from '../shared/ui/dom.js';
import { glyph } from './glyphs.js';   // the native app's icons - this card is drawn the same as the native one

const h = el;
const day = (v) => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
const initials = (n) => (n || 'LB').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('') || 'LB';
const go = (tab) => { try { location.hash = '#' + tab; } catch (_) {} };

// 10 Dec 2026 (owner): drawn as the same navy card as the Dispatcher tab's hero (dispatcher-desk.js .dx-hero) -
// navy in light and dark mode alike, round avatar with a state dot, toned state pill, glass rows. Native twin:
// mobile/src/screens/dash/dispatcher-card.tsx - change both together.
const CSS = `
.dc-card{position:relative;overflow:hidden;border-radius:22px;padding:16px;margin-bottom:12px;color:#fff;background:linear-gradient(150deg,#07162F 0%,#0B2A62 58%,#1257C9 100%);box-shadow:0 22px 40px -22px rgba(8,40,110,.75);container-type:inline-size}
.dc-card:before{content:"";position:absolute;top:-150px;right:-130px;width:380px;height:380px;border-radius:50%;background:radial-gradient(circle,rgba(90,176,255,.45),rgba(90,176,255,0) 70%);pointer-events:none}
.dc-card>*{position:relative}
.dc-top{display:flex;justify-content:space-between;align-items:center;gap:10px}
.dc-eyebrow{font-weight:800;font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase;color:#8EC5FF}
.dc-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;font-weight:800;font-size:10.5px;letter-spacing:.5px;text-transform:uppercase;white-space:nowrap;background:rgba(52,211,153,.16);color:#A7F3D0}
.dc-pill i{width:7px;height:7px;border-radius:50%;background:#34D399}
.dc-pill.warn{background:rgba(245,158,11,.18);color:#FDE68A}.dc-pill.warn i{background:#FBBF24}
.dc-pill.blue{background:rgba(8,131,247,.24);color:#BFDBFE}.dc-pill.blue i{background:#5AB0FF}
.dc-pill.bad{background:rgba(239,68,68,.2);color:#FECACA}.dc-pill.bad i{background:#F87171}
.dc-row{display:flex;gap:13px;align-items:center;margin-top:12px}
.dc-avatar{position:relative;flex:none;width:54px;height:54px;border-radius:50%;padding:3px;background:rgba(255,255,255,.18);box-sizing:border-box}
.dc-avatar b{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;background:linear-gradient(135deg,#0883F7,#FC5305);font-weight:800;font-size:17px;color:#fff}
.dc-avatar.wait b{background:rgba(3,12,30,.35);border:1.5px dashed rgba(255,255,255,.45);box-sizing:border-box}
.dc-avatar i{position:absolute;right:0;bottom:0;width:15px;height:15px;border-radius:50%;border:3px solid #0B2A62;background:#34D399;box-sizing:border-box}
.dc-avatar.warn i{background:#FBBF24}.dc-avatar.blue i{background:#5AB0FF}.dc-avatar.bad i{background:#F87171}
.dc-main{flex:1;min-width:0}
.dc-name{font-weight:800;font-size:18px;line-height:23px;letter-spacing:-.3px;color:#fff}
.dc-sub{margin-top:2px;font-size:12.8px;line-height:18px;color:#C4D4EE}
.dc-next{display:flex;gap:11px;align-items:center;margin-top:12px;padding:11px;border-radius:16px;border:1px solid rgba(255,255,255,.13);background:rgba(3,12,30,.32);font-size:13.4px;line-height:19.5px;color:#C4D4EE}
.dc-next.hot{border-color:rgba(252,83,5,.5);background:rgba(252,83,5,.16)}
.dc-next .ic{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:10px;background:rgba(8,131,247,.24)}
.dc-next.ok .ic{background:rgba(52,211,153,.16)}
.dc-next.hot .ic{background:#FC5305}
.dc-next b{color:#fff;font-weight:800}
.dc-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.dc-btn{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:11px 12px;border-radius:14px;font:inherit;font-weight:800;font-size:13.5px;cursor:pointer;text-decoration:none;white-space:nowrap;color:#fff;border:0;background:#0883F7;box-shadow:0 12px 24px -12px rgba(8,131,247,.95)}
.dc-btn.ghost{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);box-shadow:none}
.dc-btn.wa{background:#16A34A;box-shadow:0 12px 24px -12px rgba(22,163,74,.95)}
.dc-btn:hover{filter:brightness(1.08)}
@container (max-width:420px){.dc-name{font-size:17px;line-height:22px}}
`;
function ensureCss() { if (document.getElementById('dc-css')) return; const s = document.createElement('style'); s.id = 'dc-css'; s.textContent = CSS; document.head.appendChild(s); }
const pill = (t, k) => h('span', { class: 'dc-pill ' + (k || '') }, [h('i'), t]);

export async function mountDispatcherCard(host) {
  let d; try { d = await carrierDispatcherDesk(); } catch (_) { d = null; }
  if (!d || d.error) { host.remove(); return; }
  ensureCss();
  const stage = (d.onboarding && d.onboarding.stage) || 'not_started';
  if (stage === 'not_started' || stage === 'rejected') { host.remove(); return; }   // the onboarding hero already owns these states
  const a = d.assignment; const dp = (a && a.dispatcher) || {}; const sla = d.sla || {};
  const released = !!(a && a.contact_released);
  const ready = Array.isArray(d.readiness) ? d.readiness : [];
  const hard = ready.filter((r) => !r.done && r.blocker !== false);
  const wa = d.program && d.program.whatsapp ? String(d.program.whatsapp).replace(/[^\d]/g, '') : '';
  const unread = (d.thread && d.thread.unread) || 0;

  const wait = (ic, tone) => h('div', { class: 'dc-avatar wait ' + tone, 'aria-hidden': 'true' }, [h('b', null, glyph(ic, 22, '#C4D4EE', 1.8, 0.18)), h('i')]);

  // headline + status pill per state
  let name, sub, status, avatar;
  if (a) {
    name = dp.name || 'Your LoadBoot dispatcher';
    sub = 'Your dedicated LoadBoot dispatcher' + (a.assigned_at ? ' · since ' + day(a.assigned_at) : '') + (released ? '' : ' · direct line after compliance check') + ' · reaches you only from the LoadBoot line and your LoadBoot group — anything else, report it in the Dispatcher tab';
    status = a.status === 'paused' ? pill('Paused by you', 'warn') : pill('Active', 'ok');
    avatar = h('div', { class: 'dc-avatar' + (a.status === 'paused' ? ' warn' : ''), 'aria-hidden': 'true' }, [h('b', null, initials(dp.name)), h('i')]);
  } else if (stage === 'approved' && d.dispatch_hold) {   // bl_disp_0654
    name = 'Dispatch on hold'; sub = (d.dispatch_hold.reason ? d.dispatch_hold.reason + ' · ' : '') + 'WhatsApp LoadBoot to activate your account'; status = pill('On hold', 'warn'); avatar = wait('alert', 'warn');
  } else if (stage === 'approved') {
    name = sla.overdue ? 'Matching your dispatcher' : 'Dispatcher on the way';
    sub = sla.overdue ? 'LoadBoot dispatch is matching you by hand — we answer the same day' : (sla.business_days_left == null ? sla.business_days : sla.business_days_left) + ' business day' + (sla.business_days_left === 1 ? '' : 's') + ' left · by ' + day(sla.assign_by);
    status = pill(sla.overdue ? 'Matching' : 'Assigning', 'blue');
    avatar = wait('clock', 'blue');
  } else if (stage === 'info_needed') {
    name = 'One thing needed'; sub = 'LoadBoot asked for a document fix before your dispatcher is assigned'; status = pill('Action needed', 'bad'); avatar = wait('alert', 'bad');
  } else {
    name = 'Verification in review'; sub = 'Usually under 24 hours · your dispatcher is assigned within ' + (sla.business_days || 3) + ' business days of approval'; status = pill('In review', 'warn'); avatar = wait('shield', 'warn');
  }

  // the ONE next thing
  let next;
  if (hard.length) next = h('div', { class: 'dc-next hot' }, [h('span', { class: 'ic' }, glyph('alert', 16, '#fff', 2, 0.25)), h('div', null, [h('b', null, hard.length === 1 ? '1 thing is stopping your dispatcher: ' : hard.length + ' things are stopping your dispatcher: '), hard[0].label + (hard[0].detail ? ' — ' + hard[0].detail : ''), hard.length > 1 ? ' +' + (hard.length - 1) + ' more' : ''])]);
  else if (a && unread) next = h('div', { class: 'dc-next' }, [h('span', { class: 'ic' }, glyph('chat', 16, '#BFDBFE', 2, 0.2)), h('div', null, [h('b', null, unread + ' new message' + (unread > 1 ? 's' : '')), ' from ' + (dp.first_name || 'your dispatcher')])]);
  else if (a) next = h('div', { class: 'dc-next ok' }, [h('span', { class: 'ic' }, glyph('check', 16, '#6EE7B7', 2.4)), h('div', null, [h('b', null, 'All set. '), 'Keep availability current — ' + (dp.first_name || 'your dispatcher') + ' plans from it every morning.'])]);
  else next = null;

  mount(host, h('div', { class: 'dc-card' }, [
    h('div', { class: 'dc-top' }, [h('div', { class: 'dc-eyebrow' }, a ? 'Meet your dispatcher' : 'Your dedicated dispatcher'), status]),
    h('div', { class: 'dc-row' }, [avatar, h('div', { class: 'dc-main' }, [h('div', { class: 'dc-name' }, name), h('div', { class: 'dc-sub' }, sub)])]),
    next,
    h('div', { class: 'dc-acts' }, [
      h('button', { class: 'dc-btn', type: 'button', onClick: () => go('dispatcher') }, [glyph('handshake', 16, '#fff', 2, 0.25), a ? 'Open Dispatcher tab' : 'See what happens next']),
      a ? h('button', { class: 'dc-btn ghost', type: 'button', onClick: () => go('dispatcher') }, [glyph('send', 16, '#fff', 2, 0.25), 'Message ' + (dp.first_name || 'dispatcher')]) : null,
      wa ? h('a', { class: 'dc-btn wa', href: 'https://wa.me/' + wa, target: '_blank', rel: 'noopener' }, [glyph('chat', 16, '#fff', 2, 0.25), 'WhatsApp']) : null,
    ].filter(Boolean)),
  ]));
}
