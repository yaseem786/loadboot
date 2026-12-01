// bl_disp_0610 — dispatcher phone verification by a WhatsApp one-time code.
// Two surfaces share this file:
//   phoneVerifyBox(getPhone)  — the box under the phone field in the dispatcher application (app/carrier/app.js)
//   checkPhoneGate()          — the agent portal: a banner during the grace period, a lock screen after it
// All rules live in Postgres (svc_dispatcher_phone_start / dispatcher_phone_code / dispatcher_phone_status) and the
// code is sent by the `dispatcher-phone-otp` edge function. This file only draws the steps; it never sees a code
// the person did not type himself.
import { dispatcherPhoneStatus, dispatcherPhoneSend, dispatcherPhoneCode, dispatcherPhoneCall } from '../api.js';
import { dialPicker } from './dialCodes.js';

const mk = (tag, style, text) => { const n = document.createElement(tag); if (style) n.setAttribute('style', style); if (text != null) n.textContent = text; return n; };
const S = {
  box: 'border:1px solid rgba(148,163,184,.35);border-radius:12px;padding:12px 14px;margin:2px 0 10px;display:grid;gap:8px;line-height:1.55;font-size:.92rem',
  ok: 'border-color:rgba(34,197,94,.55);background:rgba(34,197,94,.08)',
  btn: 'justify-self:start;background:#25D366;color:#06301a;border:0;border-radius:10px;padding:10px 14px;font:inherit;font-weight:800;cursor:pointer',
  ghost: 'justify-self:start;background:none;border:0;padding:0;color:inherit;opacity:.8;text-decoration:underline;font:inherit;font-size:.86rem;cursor:pointer',
  input: 'width:100%;max-width:220px;padding:11px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.45);background:transparent;color:inherit;font:inherit;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:1.25rem;letter-spacing:.3em;text-align:center',
  err: 'color:#ef4444;font-size:.86rem;font-weight:600',
  mut: 'opacity:.75;font-size:.84rem',
};

/**
 * The verification box. getPhone() returns the number currently typed in the form (or null to use the one on file).
 * Returns { el, refresh(), isVerified(), required() }.
 */
export function phoneVerifyBox(getPhone, opts = {}) {
  const el = mk('div', S.box); el.id = 'lb-disp-phone-verify';
  let st = null, step = 'idle', err = '', busy = false, sentTo = '', nextAt = 0, tick = null, lastPhone = null, via = 'whatsapp';
  const phone = () => { const p = (getPhone && getPhone()) || ''; return String(p).trim() || null; };

  async function refresh() {
    lastPhone = phone();
    try { st = await dispatcherPhoneStatus(lastPhone); } catch (_) { st = null; }
    if (st && st.verified) step = 'idle';
    draw();
    return st;
  }
  function cooldown() {
    clearInterval(tick);
    tick = setInterval(() => { if (Date.now() >= nextAt) { clearInterval(tick); } draw(); }, 1000);
  }
  // how = 'whatsapp' (the main route) or 'call' (bl_disp_0611: a voice call reads the code, when WhatsApp did not arrive)
  async function send(how) {
    if (busy) return; busy = true; err = ''; via = how === 'call' ? 'call' : 'whatsapp'; draw();
    let r = null;
    try { r = await (via === 'call' ? dispatcherPhoneCall(phone()) : dispatcherPhoneSend(phone())); } catch (_) { r = { ok: false, why: 'Could not reach LoadBoot. Check your connection and try again.' }; }
    busy = false;
    if (r && r.next_send_at) { nextAt = new Date(r.next_send_at).getTime(); cooldown(); }
    if (!r || !r.ok) { err = (r && r.why) || 'Could not send the code.'; draw(); return; }
    if (r.already) { await refresh(); if (opts.onVerified) opts.onVerified(); return; }
    sentTo = r.to || ''; step = 'code'; draw();
    const i = el.querySelector('input'); if (i) i.focus();
  }
  async function check(code) {
    if (busy) return; busy = true; err = ''; draw();
    let r = null;
    try { r = await dispatcherPhoneCode(code); } catch (_) { r = { ok: false, why: 'Could not reach LoadBoot. Check your connection and try again.' }; }
    busy = false;
    if (!r || !r.ok) { err = (r && r.why) || 'That code did not work.'; draw(); const i = el.querySelector('input'); if (i) { i.value = ''; i.focus(); } return; }
    await refresh();
    if (opts.onVerified) opts.onVerified();
  }

  function draw() {
    // The cooldown redraws this box every second. Keep what the person has typed (and the caret) across a redraw -
    // otherwise the code box wipes itself while "send a new code in N s" is counting (seen on the first real test).
    const old = el.querySelector('input'); const kept = old ? old.value : ''; const focused = !!old && document.activeElement === old;
    el.textContent = ''; el.setAttribute('style', S.box);
    if (!st || !st.enabled) { el.style.display = 'none'; return; }   // feature off: the box does not exist
    el.style.display = 'grid';
    if (st.verified) {
      el.setAttribute('style', S.box + ';' + S.ok);
      el.appendChild(mk('div', 'font-weight:800', '✓ WhatsApp number verified' + (st.verified_phone ? ' · ' + st.verified_phone : '')));
      el.appendChild(mk('div', S.mut, 'If you change the number above, you will be asked to verify the new one.'));
      return;
    }
    el.appendChild(mk('div', 'font-weight:800', (st.enforce ? 'Required: ' : '') + 'verify this number on WhatsApp'));
    if (step !== 'code') {
      el.appendChild(mk('div', S.mut, st.verified_phone
        ? 'You verified ' + st.verified_phone + ' before. The number above is different, so it needs its own code.'
        : 'We send a 6-digit code to this number on WhatsApp. It must be YOUR number: choose your country code from the list, then type the number.'));
      const wait = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
      const b = mk('button', S.btn + (busy || wait ? ';opacity:.6;cursor:default' : ''), busy ? 'Sending…' : wait ? 'Send again in ' + wait + ' s' : '💬 Verify on WhatsApp');
      b.type = 'button'; b.disabled = busy || wait > 0; b.addEventListener('click', () => send('whatsapp'));
      el.appendChild(b);
    } else {
      el.appendChild(mk('div', null, via === 'call'
        ? 'We are calling ' + (sentTo || 'your number') + ' now. A voice reads a 6-digit code — enter it here (it lasts 10 minutes).'
        : 'We sent a 6-digit code on WhatsApp to ' + (sentTo || 'your number') + '. Enter it here (it lasts 10 minutes).'));
      const i = mk('input', S.input); i.type = 'text'; i.inputMode = 'numeric'; i.autocomplete = 'one-time-code'; i.maxLength = 6; i.placeholder = '••••••';
      i.setAttribute('aria-label', '6-digit verification code');
      i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 6); if (i.value.length === 6) check(i.value); });
      el.appendChild(i);
      if (kept) i.value = kept;
      if (focused) i.focus();
      if (busy) el.appendChild(mk('div', S.mut, 'Checking…'));
      const wait = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
      const again = mk('button', S.ghost, wait ? 'No message? You can send a new code in ' + wait + ' s' : 'No message? Send a new code');
      again.type = 'button'; again.disabled = wait > 0 || busy; again.addEventListener('click', () => { step = 'idle'; send('whatsapp'); });
      el.appendChild(again);
      if (st.call_enabled) {
        const call = mk('button', S.ghost, wait ? '📞 Call me instead (in ' + wait + ' s)' : '📞 Call me instead — a voice reads the code');
        call.type = 'button'; call.disabled = wait > 0 || busy; call.addEventListener('click', () => { step = 'idle'; send('call'); });
        el.appendChild(call);
      }
      const back = mk('button', S.ghost, 'Wrong number? Change it above, then verify again');
      back.type = 'button'; back.addEventListener('click', () => { step = 'idle'; err = ''; draw(); });
      el.appendChild(back);
    }
    if (err) el.appendChild(mk('div', S.err, err));
  }

  draw(); refresh();
  return {
    el, refresh,
    phoneChanged: () => { if (phone() !== lastPhone) { step = 'idle'; err = ''; refresh(); } },
    isVerified: () => !!(st && st.verified),
    required: () => !!(st && st.enforce),
  };
}

/**
 * Agent portal. Existing dispatchers get a grace period (set in CC when verification becomes mandatory):
 * a dismissible banner until the deadline, a full-screen lock after it. Returns true when the lock is up.
 */
export async function checkPhoneGate() {
  const ID = 'lb-phone-gate';
  if (document.getElementById(ID)) return true;
  let st = null;
  try { st = await dispatcherPhoneStatus(null); } catch (_) { return false; }
  if (!st || !st.enforce || st.verified || !st.existing) return false;
  const locked = !!st.must_verify;
  if (!locked) { try { if (sessionStorage.getItem('lb.phoneGate.later') === '1') return false; } catch (_) { /* private mode */ } }

  const ov = mk('div', locked
    ? 'position:fixed;inset:0;z-index:2147483645;background:rgba(10,22,40,.97);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto;font-family:Manrope,system-ui,sans-serif'
    : 'position:fixed;left:12px;right:12px;bottom:84px;z-index:2147483000;display:flex;justify-content:center;font-family:Manrope,system-ui,sans-serif;pointer-events:none');
  ov.id = ID;
  if (locked) { ov.setAttribute('role', 'alertdialog'); ov.setAttribute('aria-modal', 'true'); }
  const card = mk('div', 'max-width:520px;width:100%;background:#10223B;border:1.5px solid rgba(37,211,102,.55);border-radius:18px;padding:20px 18px;color:#e2e8f0;box-shadow:0 20px 60px rgba(0,0,0,.45);pointer-events:auto');
  const days = st.deadline ? Math.max(0, Math.ceil((new Date(st.deadline).getTime() - Date.now()) / 86400000)) : null;
  card.appendChild(mk('h2', 'margin:0 0 8px;font-size:19px;line-height:1.3;color:#fff', locked ? 'Verify your WhatsApp number to continue' : 'Please verify your WhatsApp number'));
  card.appendChild(mk('p', 'margin:0 0 10px;line-height:1.6;color:#cbd5e1;font-size:14px', locked
    ? 'LoadBoot now requires every dispatcher to verify the WhatsApp number on their profile. It takes one minute. Your carriers, line and mailbox are not affected.'
    : 'LoadBoot now requires every dispatcher to verify the WhatsApp number on their profile.' + (days != null ? ' You have ' + days + (days === 1 ? ' day' : ' days') + ' left before the portal asks for it at sign-in.' : '')));
  card.appendChild(mk('div', 'font-size:14px;margin:0 0 4px;color:#94a3b8', 'Number on your profile: ' + (st.phone_on_file || 'none')));
  if (st.needs_plus) card.appendChild(mk('div', 'font-size:13px;margin:0 0 6px;color:#fbbf24', 'This number has no country code. Choose your country code below, then check the number.'));
  const inp = mk('input', 'width:100%;box-sizing:border-box;padding:11px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.45);background:rgba(255,255,255,.06);color:#fff;font:inherit;margin:4px 0 8px');
  inp.type = 'tel'; inp.value = st.phone_on_file || ''; inp.setAttribute('aria-label', 'Your WhatsApp number with country code');
  const pick = dialPicker(inp, { selStyle: 'padding:11px 8px;border-radius:10px;border:1px solid rgba(148,163,184,.45);background:#0c1b30;color:#fff;font:inherit;margin:4px 0 8px', selWidth: '140px' });
  pick.set(st.phone_on_file || '');
  card.appendChild(pick.el);
  const box = phoneVerifyBox(() => pick.value(), { onVerified: () => { ov.remove(); } });
  inp.addEventListener('change', () => box.phoneChanged());
  pick.sel.addEventListener('change', () => box.phoneChanged());
  card.appendChild(box.el);
  card.appendChild(mk('div', 'font-size:12.5px;color:#94a3b8;line-height:1.5', 'A different number than the one on your profile? Verify it here, then tell LoadBoot on WhatsApp so your profile is updated.'));
  if (!locked) {
    const later = mk('button', 'display:block;margin:10px 0 0;background:none;border:0;color:#94a3b8;font-size:13px;text-decoration:underline;cursor:pointer;padding:0', 'Later');
    later.type = 'button'; later.addEventListener('click', () => { try { sessionStorage.setItem('lb.phoneGate.later', '1'); } catch (_) { /* private mode */ } ov.remove(); });
    card.appendChild(later);
  }
  ov.appendChild(card); document.body.appendChild(ov);
  return locked;
}
