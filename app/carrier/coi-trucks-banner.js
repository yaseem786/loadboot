// The ONE Insurance card on the carrier dashboard (bl_comp_0667, "Insurance verification plan" step 3).
// Replaces the bl_comp_0504/0545 "Insurance approved — send us your vehicle list" banner.
// Server decides everything (carrier_coi_trucks_banner):
//   A / B — something is still owed (agent copy and/or truck VINs): the card always shows, no ✕.
//   C     — nothing owed: a short "Insurance verified" strip with ✕; hides 2 days after this user first saw it.
// Native copy: mobile/src/screens/dash/coi-banner.tsx — same words, same rules.
import { getClient } from '../shared/supabaseClient.js';

async function rpc(name, args) {
  const sb = await getClient();
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw error;
  return data;
}

const esc = (s) => String(s == null ? '' : s);
const shortDate = (d) => { try { return new Date(String(d) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (_) { return esc(d); } };
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (_) { /* older browsers / no permission */ }
  try {
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (_) { return false; }
}

export async function mountCoiTrucksBanner(host, ctx = {}) {
  const h = ctx.h;
  if (!host || typeof h !== 'function') return;
  let b = null;
  try { b = await rpc('carrier_coi_trucks_banner'); } catch (_) { return; }
  host.replaceChildren();
  if (!b || !b.show) return;
  const refresh = () => mountCoiTrucksBanner(host, ctx);
  const openCards = () => { if (typeof ctx.openIdCards === 'function') ctx.openIdCards(refresh); else if (ctx.go) ctx.go('documents'); };
  host.appendChild(Number(b.owed || 0) > 0 ? owedCard(h, b, openCards) : doneStrip(h, b, ctx));
}

// ---- A / B: still owed -------------------------------------------------------------------------------------------
function owedCard(h, b, openCards) {
  const ac = (b.agent_copy && b.agent_copy.pending) ? b.agent_copy : null;
  const received = !!(b.agent_copy && !b.agent_copy.pending);
  const pend = !!b.vins_pending;
  const inReview = Number(b.id_cards_in_review || 0);
  const owed = Number(b.owed || 0);
  const anyAuto = b.mode === 'any_auto';
  const covered = Number(b.covered || 0);
  const days = ac ? Number(ac.days_left || 0) : 0;

  const sub = plural(owed, 'thing') + ' to finish' + (ac ? ' · by ' + shortDate(ac.due) : '');
  const head = h('div', { style: 'display:flex;gap:12px;align-items:center' }, [
    h('div', { 'aria-hidden': 'true', style: 'width:42px;height:42px;border-radius:13px;display:flex;align-items:center;justify-content:center;font-size:20px;flex:none;background:linear-gradient(135deg,#0883F7,#0A6FD6)' }, '🛡️'),
    h('div', { style: 'min-width:0' }, [
      h('b', { style: 'display:block;font-size:16px;line-height:1.3;color:#fff' }, 'Insurance approved'),
      h('span', { style: 'font-size:12.5px;color:#8ea2c3' }, sub)]),
    ac ? h('span', { style: 'margin-left:auto;border-radius:99px;font-size:11px;font-weight:800;padding:4px 10px;white-space:nowrap;background:rgba(249,168,107,.16);color:#f9a86b' }, plural(days, 'day')) : null,
  ].filter(Boolean));

  let countdown = null;
  if (ac) {
    const total = Math.max(Number(ac.total_days || 14), 1);
    const pct = Math.min(100, Math.max(4, Math.round(((total - days) / total) * 100)));
    countdown = h('div', { style: 'margin-top:12px;padding:11px 12px;border-radius:13px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)' }, [
      h('div', { style: 'display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:700;color:#dbe7f5' }, [
        h('span', { style: 'flex:1;min-width:0' }, 'Insurance copy from your agent'), h('span', { style: 'flex:none;white-space:nowrap;color:#f9a86b' }, 'Due ' + shortDate(ac.due))]),
      h('div', { style: 'height:6px;border-radius:3px;background:rgba(255,255,255,.1);margin-top:8px;overflow:hidden' }, [
        h('i', { style: 'display:block;height:6px;border-radius:3px;background:#3B9DFF;width:' + pct + '%' })]),
      h('div', { style: 'font-size:12px;color:#8ea2c3;margin-top:7px;line-height:1.45' }, 'If it has not arrived by then, insurance goes back to review and bookings pause.'),
    ]);
  }

  let n = 0;
  const row = (state, title, text, go) => h('div', { style: 'display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:13px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)' }, [
    h('span', { 'aria-hidden': 'true', style: 'width:24px;height:24px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:800;'
      + (state === 'done' ? 'background:rgba(52,211,153,.18);color:#6ee7b7' : 'background:rgba(59,157,255,.18);color:#7cc0ff') },
      state === 'done' ? '✓' : state === 'wait' ? '…' : String(++n)),
    h('div', { style: 'min-width:0;flex:1' }, [
      h('b', { style: 'display:block;font-size:13.5px;color:#fff' }, title),
      text ? h('span', { style: 'font-size:12px;color:#8ea2c3;line-height:1.4' }, text) : null].filter(Boolean)),
    go ? h('button', { type: 'button', onClick: go[1], style: 'margin-left:auto;background:none;border:0;padding:4px 0;font:inherit;font-size:12.5px;font-weight:800;color:#7cc0ff;cursor:pointer;white-space:nowrap' }, go[0]) : null,
  ].filter(Boolean));

  const todo = [];
  if (ac) todo.push(row('owed', 'Your insurance agent emails us a copy', pend ? 'Ask your agent to email the same insurance certificate + your vehicle schedule to hello@loadboot.com' : 'Ask your agent to email the same insurance certificate to hello@loadboot.com'));
  else if (received) todo.push(row('done', 'Insurance copy received from your agent', ''));
  if (pend) {
    if (inReview > 0) todo.push(row('wait', plural(inReview, 'ID card') + ' sent — we are checking them', 'Usually within one business day', ['Add more →', openCards]));
    else todo.push(row('owed', 'Truck VINs', ac ? 'Comes with the schedule — or upload ID cards now' : 'Upload an insurance ID card for each truck, or the vehicle schedule', ['Upload →', openCards]));
  } else {
    todo.push(row('done', anyAuto ? 'Every truck covered (any auto)' : plural(covered, 'truck') + ' covered', 'You can post them now'));
  }

  const btn = (label, primary, on) => h('button', { type: 'button', onClick: on,
    style: 'display:block;width:100%;margin-top:' + (primary ? '12px' : '8px') + ';border-radius:13px;padding:12px;font:inherit;font-weight:800;font-size:14px;cursor:pointer;color:#fff;'
      + (primary ? 'border:0;background:linear-gradient(135deg,#FC5305,#e04a04);box-shadow:0 12px 24px -12px rgba(252,83,5,.85)' : 'border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);color:#dbe7f5') }, label);

  const buttons = [];
  if (ac && b.agent_msg) {
    const label = 'Copy message for my agent';
    const cb = btn(label, true, async () => {
      const ok = await copyText(b.agent_msg);
      cb.textContent = ok ? '✓ Copied — paste it into an email to your agent' : 'Could not copy — the message is in your email from us';
      setTimeout(() => { cb.textContent = label; }, 3500);
    });
    buttons.push(cb);
  }
  if (pend && inReview === 0) buttons.push(btn('Upload insurance ID cards', !buttons.length, openCards));

  return h('div', { class: 'cp-card lbc-dark', role: 'status', 'data-lb': 'insurance-card',   // stays dark in Light, like the old banner
    style: 'position:relative;overflow:hidden;border-radius:18px;padding:16px;color:#eaf1fb;border:1px solid rgba(255,255,255,.09);background:linear-gradient(135deg,#132a49 0%,#0c182d 100%)' }, [
    head, countdown,
    h('div', { style: 'margin-top:12px;display:flex;flex-direction:column;gap:8px' }, todo),
    ...buttons,
  ].filter(Boolean));
}

// ---- C: nothing owed -------------------------------------------------------------------------------------------
function doneStrip(h, b, ctx) {
  const units = (b.fmcsa_units == null) ? null : Number(b.fmcsa_units);   // null = unknown, never guessed
  const covered = Number(b.covered || 0);
  const anyAuto = b.mode === 'any_auto';
  const gap = (b.mode === 'scheduled' && units != null && units > covered) ? units - covered : 0;
  const what = anyAuto ? 'every truck covered' : covered ? plural(covered, 'truck') + ' covered' : '';
  const link = (label, on) => h('button', { type: 'button', onClick: on, style: 'background:none;border:0;padding:2px 0;font:inherit;font-size:13px;font-weight:800;color:#7cc0ff;cursor:pointer;white-space:nowrap' }, label);
  const strip = h('div', { class: 'cp-card lbc-dark', role: 'status', 'data-lb': 'insurance-card',
    style: 'border-radius:14px;padding:11px 13px;background:linear-gradient(135deg,#0d3a2a,#0f2a40);border:1px solid rgba(52,211,153,.3);color:#c9f5e3' }, [
    h('div', { style: 'display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:700' }, [
      h('span', { style: 'min-width:0' }, '✓ Insurance verified' + (what ? ' · ' + what : '')),
      h('span', { style: 'margin-left:auto' }, link('Post →', () => { if (typeof ctx.openAvail === 'function') ctx.openAvail(); else if (ctx.go) ctx.go('fleet'); })),
      h('button', { type: 'button', 'aria-label': 'Dismiss', style: 'background:none;border:0;color:#8ea2c3;font-size:18px;line-height:1;cursor:pointer;padding:0 2px', onClick: async () => {
        strip.remove(); try { await rpc('carrier_coi_trucks_banner_dismiss', { p_key: b.key }); } catch (_) {} } }, '✕'),
    ]),
    gap > 0 ? h('div', { style: 'display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:7px;font-size:12.5px;color:#ffe1d2;line-height:1.45' }, [
      h('span', null, 'FMCSA lists ' + units + ' power units; ' + plural(gap, 'truck is', 'trucks are') + ' not on your policy yet.'),
      link('Upload updated certificate', () => { if (ctx.go) ctx.go('documents'); })]) : null,
  ].filter(Boolean));
  return strip;
}
