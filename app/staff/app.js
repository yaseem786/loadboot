// Call Support Portal — inbound calls on the main line (bl_sp_0660, 12 Dec 2026).
// One screen, one job. Everything an agent may do here is decided in the Command Center
// (Team → Support line): who gets in, how many sit on the line, the scripts. No settings live here.
// Every action is re-checked by the server RPC; this file only draws what the server says.
import { el, mount, clear } from '../shared/ui/dom.js';
import { getClient } from '../shared/supabaseClient.js';
import { getSession, signInWithPassword, signOut } from '../shared/session.js';
import { phone } from './phone.js?v=20261212-0669d';
import { dock } from './dock.js?v=20261212-0669d';
import { liveJoin } from './live.js?v=20261212-0669d';

const root = document.getElementById('sp-app');
const POLL_MS = 2500;        // the poll when the live wire is down
const POLL_LIVE_MS = 6000;   // with the live wire up the poll is only the heartbeat (seat, ring timers)
const OUTCOMES = ['Resolved on the call', 'Sent to dispatch', 'Sent to documents team', 'Sent to billing',
  'Sign-up link to send', 'Call back needed', 'Needs the owner', 'Wrong number or spam'];
const TEST_KINDS = [['new', 'New caller'], ['returning', 'Caller Riley spoke to'], ['carrier', 'Carrier, active'],
  ['carrier_paused', 'Carrier, paused'], ['driver', 'Driver'], ['broker', 'Broker'], ['shipper', 'Shipper'],
  ['dispatcher', 'Dispatcher'], ['private', 'Hidden number']];

let S = null;            // last server snapshot
let ui = null;           // the open call's local state (script step, typed answers)
let stageKey = '';       // what the middle of the screen is showing
let pollTimer = null, tickTimer = null, saveTimer = null, toastTimer = null;
let sentCard = null;     // "sent to Command Center" confirmation, shown briefly after submit
let refs = {};
let view = 'day';        // 'day' = My day dashboard, 'inbound' = the call screen
let live = null;         // the realtime wire (live.js)
let taking = null;       // id of a queued call this agent pressed Answer on, while the phone leg connects

// ───────────── helpers ─────────────
async function rpc(name, args) {
  const sb = await getClient();
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw new Error(error.message || 'Something went wrong.');
  return data;
}
const first = (s) => String(s || '').trim().split(/\s+/)[0] || '';
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
function fmtPhone(e) {
  const d = String(e || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') return '+1 (' + d.slice(1, 4) + ') ' + d.slice(4, 7) + '-' + d.slice(7);
  if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
  return e || 'Hidden number';
}
function fmtDur(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function fmtMins(iso) {
  const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? 'just now' : (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min');
}
function fmtWhen(iso) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days === 0) return 'Today ' + t;
  if (days === 1) return 'Yesterday ' + t;
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + t;
}
const mins = (sec) => !sec ? '' : (sec < 60 ? sec + ' sec' : Math.round(sec / 60) + ' min');
const pretty = (k) => String(k || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
function toast(msg, bad) {
  clearTimeout(toastTimer);
  document.querySelectorAll('.sp-toast').forEach(n => n.remove());
  const t = el('div', { class: 'sp-toast' + (bad ? ' bad' : ''), role: 'status' }, msg);
  document.body.appendChild(t);
  toastTimer = setTimeout(() => t.remove(), 4200);
}
function statusChip(st) {
  const s = String(st || '').toLowerCase();
  const map = { active: ['green', 'Active'], approved: ['green', 'Approved'], verified: ['green', 'Verified'],
    pending: ['amber', 'Pending approval'], paused: ['red', 'Paused'], suspended: ['red', 'Suspended'], blocked: ['red', 'Blocked'],
    rejected: ['red', 'Rejected'], trial: ['amber', 'On trial'], skills_test: ['amber', 'In skills test'],
    contact: ['', 'No LoadBoot account'], lead: ['violet', 'Lead'] };
  const m = map[s] || ['', pretty(s)];
  return s ? el('span', { class: 'sp-chip ' + m[0] }, 'Profile: ' + m[1]) : null;
}
function kindChip(c) {
  const k = (c && c.kind) || 'new';
  const cls = k === 'new' ? 'new' : (k === 'private' ? 'dark' : 'blue');
  return el('span', { class: 'sp-chip ' + cls }, (c && c.tag) || 'New caller');
}
// Agents never see a phone number. A caller is a name plus how they are registered with LoadBoot.
function regLine(c) { c = c || {}; return c.known ? 'Registered ' + String(c.tag || KIND_NAME[c.kind] || 'account').toLowerCase() : (c.kind === 'private' ? 'Hidden number' : 'New caller, not registered'); }
function callerName(c) { return (c && (c.name || c.company)) || (c && c.kind === 'private' ? 'Private number' : 'Unknown caller'); }

// ───────────── ring tone (plain browser beeps; no audio file, no call audio yet) ─────────────
let actx = null, ringInt = null;
function armAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (_) {} }
function beep() {
  if (!actx) return;
  try {
    [0, 0.22].forEach(off => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime + off;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.start(t); o.stop(t + 0.2);
    });
  } catch (_) {}
}
function ringOn() { if (ringInt) return; beep(); ringInt = setInterval(beep, 1800); }
function ringOff() { clearInterval(ringInt); ringInt = null; }

// ───────────── boot / login ─────────────
// Design preview: on a Netlify deploy preview only, ?demo=ring or ?demo=day draws the portal from sample data in
// demo.js, with no sign-in and no server calls. Production hosts never match, so this never runs there.
const DEMO = /^deploy-preview-\d+--[a-z0-9-]+\.netlify\.app$/.test(location.hostname) ? new URLSearchParams(location.search).get('demo') : null;
async function boot() {
  stopLoops();
  if (DEMO === 'ring' || DEMO === 'day') {
    const m = await import('./demo.js?v=20261212-0669d');
    S = m.demoSnapshot(DEMO);
    renderShell(); paint();
    if (refs.live) { refs.live.className = 'sp-phone ok'; refs.live.textContent = 'Demo data'; }
    tickTimer = setInterval(tick, 1000);
    return;
  }
  let session = null;
  try { session = await getSession(); } catch (_) {}
  if (!session) return renderLogin();
  let b;
  try { b = await rpc('sp_bootstrap'); } catch (e) { return renderDeny('We could not load the portal. ' + e.message, true); }
  if (!b || b.error) {
    if (b && b.error === 'not signed in') return renderLogin();
    return renderDeny(b && b.is_staff
      ? 'Your account has not been given the Call Support Portal yet. Ask your lead to add you in the Command Center.'
      : 'This portal is for LoadBoot call support staff. Your account does not have staff access.');
  }
  S = b;
  renderShell();
  paint();
  live = liveJoin(() => poll(), () => { setPollRate(); paintLive(); });
  setPollRate();
  tickTimer = setInterval(tick, 1000);
}
function setPollRate() { clearInterval(pollTimer); pollTimer = setInterval(poll, live && live.isLive() ? POLL_LIVE_MS : POLL_MS); }
function paintLive() {
  if (!refs.live) return;
  const on = !!(live && live.isLive());
  refs.live.className = 'sp-phone ' + (on ? 'ok' : 'wait');
  refs.live.textContent = on ? 'Live' : 'Connecting…';
  refs.live.title = on ? 'This screen updates the moment something changes.' : 'The live connection is not up yet. The screen still updates every few seconds.';
}
function stopLoops() { clearInterval(pollTimer); clearInterval(tickTimer); ringOff(); phone.stop(); if (live) { live.leave(); live = null; } dock.closeWhere(() => true); }

// ───────────── browser phone (real calls, bl_sp_0661) ─────────────
// A call is "real" when it came from the phone network; test calls keep working with no phone at all.
const isReal = (c) => !!(c && !c.is_test && S && S.config && S.config.real_calls);
let lastPhoneCall = false;
phone.onChange(() => {
  if (!S || !refs.phone) return;
  paintPhone();
  if (taking && phone.ringing) phone.answer().then(ok => { if (!ok) toast(phone.msg || 'Could not answer the call.', true); });   // Answer was already pressed on this caller; the leg only arrives now
  // the phone leg ended (the caller hung up): fetch the new state now instead of waiting for the next poll
  if (lastPhoneCall && !phone.hasCall) poll();
  lastPhoneCall = phone.hasCall;
  if (refs.mute) refs.mute.textContent = phone.muted ? 'Unmute' : 'Mute';
});
function paintPhone() {
  const on = S.config.real_calls, st = phone.state;
  const want = on && S.me.state === 'ready';
  const txt = !on ? 'Test calls only' : !want ? 'Phone off' : st === 'ready' ? 'Phone connected' : st === 'mic' ? 'Microphone blocked' : st === 'error' ? 'Phone problem' : 'Connecting phone…';
  refs.phone.textContent = txt;
  refs.phone.className = 'sp-phone ' + (!on || !want ? 'off' : st === 'ready' ? 'ok' : (st === 'mic' || st === 'error') ? 'bad' : 'wait');
  refs.phone.title = phone.msg || (on ? 'Calls to the support line ring in this browser while you are Ready.' : 'Real calls are switched off in the Command Center.');
}

function renderLogin() {
  document.body.classList.remove('sp-focus');
  const err = el('div', { class: 'sp-err', role: 'alert' });
  const email = el('input', { type: 'email', autocomplete: 'username', required: true, id: 'sp-email' });
  const pass = el('input', { type: 'password', autocomplete: 'current-password', required: true, id: 'sp-pass' });
  const btn = el('button', { class: 'sp-btn', type: 'submit' }, 'Sign in');
  const form = el('form', { onSubmit: async (e) => {
    e.preventDefault(); armAudio(); err.textContent = ''; btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const { error } = await signInWithPassword(email.value, pass.value);
      if (error) err.textContent = /invalid/i.test(error.message || '') ? 'That email or password is not right.' : (error.message || 'Could not sign in.');
      else return boot();
    } catch (ex) { err.textContent = ex.message || 'Could not sign in.'; }
    btn.disabled = false; btn.textContent = 'Sign in';
  } }, [el('label', { for: 'sp-email' }, 'Work email'), email, el('label', { for: 'sp-pass' }, 'Password'), pass, btn, err]);
  mount(root, el('div', { class: 'sp-login' }, el('div', { class: 'sp-login-card' }, [
    el('div', { class: 'sp-login-brand' }, [el('img', { src: '/logo-icon.png', alt: '' }), el('b', null, 'LoadBoot Call Support')]),
    el('p', { class: 'sp-login-sub' }, 'Sign in to take calls on the main line.'),
    form,
    el('p', { class: 'sp-login-foot' }, 'Access is given by your lead from the Command Center.'),
  ])));
  root.removeAttribute('aria-busy');
}
function renderDeny(msg, retry) {
  mount(root, el('div', { class: 'sp-deny' }, el('div', { class: 'sp-card' }, [
    el('h2', { style: 'font-size:1.2rem;margin-bottom:10px' }, 'Call Support Portal'),
    el('p', { class: 'sp-muted', style: 'margin:0 0 18px' }, msg),
    el('div', { style: 'display:flex;gap:10px;justify-content:center' }, [
      retry ? el('button', { class: 'sp-btn', onClick: () => boot() }, 'Try again') : null,
      el('button', { class: 'sp-btn ghost', onClick: async () => { await signOut('local'); boot(); } }, 'Sign out'),
    ]),
  ])));
  root.removeAttribute('aria-busy');
}

// ───────────── shell ─────────────
function renderShell() {
  refs = {};
  refs.navCb = el('i', null, '0');
  refs.seats = el('span', { class: 'sp-seats' });
  refs.phone = el('span', { class: 'sp-phone off' });
  refs.live = el('span', { class: 'sp-phone wait' }, 'Connecting…');
  refs.duty = el('span', { class: 'sp-phone off' });
  refs.lineNo = el('div', { class: 'sp-line-no' });
  refs.bReady = el('button', { type: 'button', onClick: () => setState('ready') }, [el('span', { class: 'sp-dot' }), 'Ready for calls']);
  refs.bAway = el('button', { type: 'button', onClick: () => setState('away') }, 'Away');
  refs.stage = el('div');
  refs.below = el('div');
  const go = (id) => () => { if (navLocked()) return lockHint(); setView('inbound'); const n = document.getElementById(id); if (n) n.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  refs.navDay = el('a', { onClick: () => setView('day') }, 'My day');
  refs.navIn = el('a', { onClick: () => { setView('inbound'); window.scrollTo({ top: 0, behavior: 'smooth' }); } }, 'Inbound calls');
  refs.h1 = el('h1', null, 'My day');
  mount(root, el('div', { class: 'sp-shell' }, [
    el('aside', { class: 'sp-side' }, [
      el('div', { class: 'sp-brand' }, [el('img', { src: '/logo-icon-dark.png', alt: '' }), el('div', null, [el('b', null, 'LoadBoot'), el('span', null, 'Call Support')])]),
      (refs.navLock = el('div', { class: 'sp-nav-lock', role: 'status', hidden: true }, [
        (refs.navLockT = el('b', null, 'Finish this call first')),
        (refs.navLockS = el('span', null, 'The other pages open after the record is sent.')),
        (refs.navLockB = el('button', { type: 'button', class: 'sp-nav-lock-b', onClick: () => goToRecord() }, 'Go to the record')),
      ])),
      (refs.nav = el('nav', { class: 'sp-nav' }, [
        refs.navDay,
        refs.navIn,
        (refs.navQ0 = el('a', { onClick: go('sp-sec-q') }, ['Waiting with Riley', (refs.navQ = el('i', null, '0'))])),
        el('a', { onClick: go('sp-sec-cb') }, ['Callbacks from Riley', refs.navCb]),
        el('a', { onClick: go('sp-sec-mine') }, 'My calls today'),
      ])),

      el('div', { class: 'sp-side-foot' }, [
        el('div', { class: 'sp-me' }, [el('span', { class: 'sp-ava' }, initials(S.me.name)), el('div', null, [el('b', null, S.me.name), el('span', null, 'Call support agent')])]),
        el('button', { class: 'sp-out', onClick: async () => { try { await rpc('sp_state_set', { p_state: 'off' }); } catch (_) {} stopLoops(); await signOut('local'); S = null; ui = null; stageKey = ''; boot(); } }, 'Sign out'),
      ]),
    ]),
    el('div', { class: 'sp-main' }, [
      el('header', { class: 'sp-top', id: 'sp-sec-top' }, [
        el('div', null, [refs.h1, refs.lineNo]),
        el('div', { class: 'sp-top-r' }, [refs.duty, refs.live, refs.phone, refs.seats, el('div', { class: 'sp-seg', role: 'group', 'aria-label': 'My status' }, [refs.bReady, refs.bAway])]),
      ]),
      el('main', { class: 'sp-body' }, [
        refs.stage,
        refs.below,
      ]),
    ]),
  ]));
  root.removeAttribute('aria-busy');
}

async function setState(st) {
  armAudio();
  try {
    const r = await rpc('sp_state_set', { p_state: st });
    if (r && r.error) return toast(r.error, true);
    await poll();
  } catch (e) { toast(e.message, true); }
}

async function poll() {
  if (DEMO) return;
  try {
    const b = await rpc('sp_bootstrap');
    if (!b || b.error) { stopLoops(); return boot(); }
    S = b; paint();
  } catch (_) { /* a missed poll is retried by the next one */ }
}

// ───────────── paint (every poll) ─────────────
function paint() {
  const me = S.me, seats = S.seats || {};
  refs.bReady.className = me.state === 'ready' ? 'on ready' : '';
  refs.bAway.className = me.state !== 'ready' ? 'on away' : '';
  refs.seats.textContent = (seats.seated || 0) + ' of ' + (seats.seats || 0) + ' seats taken';
  refs.navCb.textContent = String((S.callbacks || []).filter(c => c.callback_status !== 'done').length);
  refs.lineNo.textContent = 'Main line · ' + fmtPhone(S.config.line || '+18153651168');
  if (S.config.real_calls && me.state === 'ready') phone.start(); else phone.stop();
  paintPhone(); paintLive();
  const q = S.queue || [], duty = S.duty || {};
  refs.navQ.textContent = String(q.length); refs.navQ0.className = q.length ? 'hot' : '';
  refs.duty.hidden = !duty.enforce;
  refs.duty.className = 'sp-phone ' + (duty.open ? 'ok' : 'bad');
  refs.duty.textContent = duty.open ? 'On duty' : 'Off duty · Riley answers';
  refs.duty.title = 'Duty hours: ' + (duty.text || '');
  if (taking && (!S.call || S.call.id !== taking || S.call.status !== 'ringing')) taking = null;
  if (!S.call) dock.closeWhere(t => t.live);     // the cards of a finished call close with it

  // middle of the screen: re-drawn only when the call changes, so typing is never interrupted
  const c = S.call;
  if (c || sentCard) view = 'inbound';   // a call always takes the screen
  const day = view === 'day';
  refs.navDay.className = day ? 'on' : ''; refs.navIn.className = day ? '' : 'on';
  refs.nav.classList.toggle('locked', navLocked()); refs.navLock.hidden = !navLocked();
  if (navLocked()) {
    const ringing = !sentCard && S.call && S.call.status === 'ringing';
    refs.navLockT.textContent = ringing ? 'A call is ringing you' : (S.call && S.call.status === 'wrap_up') ? 'Finish this call record' : (sentCard ? 'Sending the record' : 'You are on a call');
    refs.navLockS.textContent = ringing ? 'Answer it, or it moves on by itself.' : 'The other pages open after the record is sent.';
    refs.navLockB.textContent = ringing ? 'Go to the call' : 'Go to the record';
  }
  refs.h1.textContent = day ? 'My day' : 'Inbound calls';
  const key = sentCard ? 'sent' : (c ? c.id + ':' + c.status + ':' + (c.queue_state || '') + (taking === c.id ? ':t' : '') : (day ? 'day' : 'idle'));
  if (day) { stageKey = key; ui = null; ringOff(); document.body.classList.remove('sp-focus'); drawDay(); clear(refs.below); tick(); return; }
  if (key !== stageKey) {
    stageKey = key;
    if (!c || c.status !== 'ringing') ringOff();
    if (sentCard) drawSent();
    else if (!c) { ui = null; document.body.classList.remove('sp-focus'); drawIdle(); }
    else if (c.status === 'ringing') { ui = null; document.body.classList.remove('sp-focus'); drawIncoming(c); if (me.state === 'ready') ringOn(); }
    else { openCall(c); drawCall(); }
  } else if (!c && !sentCard) drawIdle();
  drawBelow();
  tick();
}

function tick() {
  const now = Date.now() + (S && S.now ? 0 : 0);
  document.querySelectorAll('[data-since]').forEach(n => {
    const t = Date.parse(n.dataset.since); if (!isNaN(t)) n.textContent = fmtDur((now - t) / 1000);
  });
  document.querySelectorAll('[data-mins]').forEach(n => { if (!isNaN(Date.parse(n.dataset.mins))) n.textContent = fmtMins(n.dataset.mins); });
  document.querySelectorAll('[data-left]').forEach(n => {
    const t = Date.parse(n.dataset.left); if (isNaN(t)) return;
    const left = Math.ceil((t - now) / 1000), box = n.parentElement;
    if (left > 0) n.textContent = fmtDur(left);
    else if (box) { box.classList.add('due'); box.textContent = n.dataset.due || ''; }
  });
  document.querySelectorAll('[data-until]').forEach(n => {
    const t = Date.parse(n.dataset.until); if (!isNaN(t)) n.textContent = String(Math.max(0, Math.ceil((t - now) / 1000)));
  });
}

// ───────────── cards (one popup at a time, dock.js) ─────────────
// Only what was actually collected is shown: an empty field is left out, never drawn as a dash.
const tilesBox = (list) => { const t = list.filter(Boolean); return t.length ? el('div', { class: 'sp-tiles' }, t) : null; };
// A card opens as a tab. Up to four stay open; the agent switches, closes or minimises them.
function closeCard(id) { dock.close(id); }
function openCard(id, title, sub, body, opts) {
  dock.open({ id, title, sub, short: opts && opts.short, icon: (opts && opts.icon) || '•', nodes: body, live: !!(opts && opts.live) }, opts);
}
const KIND_NAME = { carrier: 'Carrier', broker: 'Broker', shipper: 'Shipper', driver: 'Driver', dispatcher: 'Dispatcher', lead: 'New lead', new: 'New caller', private: 'Private number' };
function trNodes(text, cut) {
  const rows = String(text || '').split('\n').filter(Boolean).map(l => {
    const m = /^(Agent|User|Riley|Caller)\s*:\s*(.*)$/i.exec(l);
    const isU = m && /^(user|caller)$/i.test(m[1]);
    return el('div', { class: isU ? 'u' : '' }, m ? [el('b', null, (isU ? 'Caller' : 'Riley') + ': '), m[2]] : l);
  });
  return rows.concat(cut ? [el('div', { class: 'sp-muted' }, 'The rest is in the Command Center.')] : []);
}
// The same card the Command Center shows for a Riley call. r = Riley's record (may be missing), sp = the support call (may be missing).
function rileyCard(r, sp, live, id, opts) {
  r = r || {}; const an = r.analysis && typeof r.analysis === 'object' ? r.analysis : {};
  const who = (sp && sp.caller) || (live && live.caller) || {};
  const name = an.caller_name || (r.name && r.name !== 'there' ? r.name : '') || who.name || '';
  const tile = (k, v) => (v == null || String(v).trim() === '' || String(v).trim() === '—') ? null : el('div', { class: 'sp-tile' }, [el('small', null, k), el('span', null, String(v))]);
  const stTxt = !r.status ? 'Taken by Riley' : (/ended|answered|completed/i.test(r.status) ? 'Answered' : pretty(r.status));
  const il = r.interest || an.interest_level;
  const at = r.at || (sp && sp.started_at);
  const cbMine = sp && sp.callback_status === 'claimed' && sp.callback_agent_id === S.me.id;
  const tabId = id || ('riley:' + (r.id || (sp && sp.id) || 'x'));
  const body = [
    el('div', { class: 'sp-card-row' }, [
      el('span', { class: 'sp-chip green' }, stTxt),
      il ? el('span', { class: 'sp-chip ' + (/hot/i.test(il) ? 'red' : (/warm/i.test(il) ? 'amber' : '')) }, (/hot/i.test(il) ? '🔥 ' : '') + pretty(il)) : null,
      an.needs_human === true ? el('span', { class: 'sp-chip red' }, 'Needs a person') : null,
      sp && sp.is_test ? el('span', { class: 'sp-chip amber' }, 'Test call') : null,
      el('span', { class: 'sp-card-when' }, [r.direction === 'outbound' ? 'Riley called them' : 'Inbound', at ? ' · ' + fmtWhen(at) : '', r.duration_sec ? ' · ' + fmtDur(r.duration_sec) : ''].join('')),
    ]),
    recRow(r, sp, live),
    tilesBox([
      tile('Caller', name), tile('Registered as', who.known ? (who.tag || KIND_NAME[who.kind]) : 'Not registered'), tile('Company', an.company_name || who.company),
      tile('Type', KIND_NAME[an.caller_type] || an.caller_type || KIND_NAME[who.kind] || who.kind), tile('MC / DOT', an.mc_number || who.mc || who.dot),
      tile('Email', an.contact_email || who.email), tile('Equipment', an.equipment_type), tile('Trucks', an.truck_count),
      tile('Lanes', an.preferred_lanes), tile('Sentiment', r.sentiment ? pretty(r.sentiment) : ''), tile('Next step', an.next_step), tile('Topic', r.topic),
    ]),
    sp && sp.riley_reason ? el('div', { class: 'sp-card-sec' }, [el('h3', null, 'Why Riley took this call'), el('p', null, sp.riley_reason)]) : null,
    el('div', { class: 'sp-card-sec' }, [el('h3', null, 'Summary'), el('p', null, r.summary || (sp && sp.riley_note) || 'No summary was saved for this call.')]),
    el('div', { class: 'sp-card-sec' }, [el('h3', null, 'Transcript'), r.transcript ? el('div', { class: 'sp-tr sp-tr-lg' }, trNodes(r.transcript, r.transcript_cut)) : el('p', { class: 'sp-muted' }, 'No transcript.')]),
    sp && sp.callback_status && sp.callback_status !== 'done' ? el('div', { class: 'sp-card-row sp-card-act' },
      sp.callback_status === 'claimed' && !cbMine ? [el('span', { class: 'sp-chip amber' }, 'Assigned to ' + first(sp.callback_agent))]
        : [sp.callback_status === 'claimed' ? el('span', { class: 'sp-chip green' }, 'Assigned to you') : el('span', { class: 'sp-chip red' }, 'Needs a callback'),
           el('div', { class: 'sp-act' }, cbButtons(sp, { full: true, after: () => closeCard(tabId) }))]) : null,
  ];
  openCard(tabId, (name || 'Caller') + ' \u2014 Riley call', 'Recording, analysis and transcript', body, Object.assign({ icon: 'R', short: 'Riley \u00b7 ' + (first(name) || 'call'), live: !!live }, opts || {}));
}
// Play is offered only where the server will allow it: the switch is on in the Command Center, and the recording
// belongs to a call back this agent took or to the caller they are on a call with. Every play is logged.
function recRow(r, sp, live) {
  const box = el('div', { class: 'sp-card-row sp-card-rec' });
  const dur = r.duration_sec ? ' · ' + fmtDur(r.duration_sec) : '';
  const on = !!(S.config && S.config.agent_recordings);
  const mine = live ? true : !!(sp && sp._mine);
  const callId = live ? live.id : (sp && sp.id);
  if (!r.id) { box.textContent = 'Riley\u2019s recording and full conversation show here once her record of this call is saved.'; return box; }
  if (r.has_recording === false) { box.textContent = 'No recording on file for this call.'; return box; }
  if (!on) { box.textContent = 'Recording' + dur + '. Playing recordings is switched off for agents.'; return box; }
  if (!mine) { box.textContent = 'Recording' + dur + '. Press "Assign to me" first, then you can play it.'; return box; }
  const btn = el('button', { class: 'sp-btn ghost', type: 'button', onClick: async () => {
    btn.disabled = true; btn.textContent = 'Loading…';
    try {
      const res = await rpc('sp_recording_get', { p_call: callId, p_riley: live ? r.id : null });
      if (!res || res.error) { toast((res && res.error) || 'Recording not available.', true); btn.disabled = false; btn.textContent = '▶ Play'; return; }
      const a = el('audio', { controls: true, autoplay: true, src: res.url, class: 'sp-audio' });
      a.addEventListener('error', () => toast('This recording could not be played here. Ask your lead to play it in the Command Center.', true));
      mount(box, [a]);
    } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = '▶ Play'; }
  } }, '▶ Play');
  mount(box, [btn, el('span', null, 'Recording' + dur)]);
  return box;
}
// One of my own finished calls (used by a follow-up step).
function teamCallCard(c) {
  const who = c.caller || {}, a = c.answers || {};
  const tile = (k, v) => (v == null || String(v).trim() === '' || String(v).trim() === '—') ? null : el('div', { class: 'sp-tile' }, [el('small', null, k), el('span', null, String(v))]);
  const skip = { caller_name: 1, company: 1 };
  const extra = Object.keys(a).filter(k => !skip[k] && a[k] != null && typeof a[k] !== 'object' && String(a[k]).trim() !== '');
  const name = a.caller_name || callerName(who);
  openCard('call:' + c.id, name + ' \u2014 call with ' + (first(c.agent) || 'the team'), 'What was said and what was promised', [
    el('div', { class: 'sp-card-row' }, [el('span', { class: 'sp-chip green' }, 'Sent to Command Center'), kindChip(who),
      c.callback_at ? el('span', { class: 'sp-chip ' + (Date.parse(c.callback_at) < Date.now() ? 'red' : 'amber') }, 'Follow up ' + fmtWhen(c.callback_at)) : null,
      el('span', { class: 'sp-card-when' }, 'Inbound · ' + fmtWhen(c.started_at))]),
    tilesBox([tile('Caller', name), tile('Registered as', who.known ? (who.tag || KIND_NAME[who.kind]) : 'Not registered'), tile('Company', a.company || who.company), tile('Type', KIND_NAME[who.kind] || who.kind),
      tile('Result', c.outcome)].concat(extra.map(k => tile(pretty(k), a[k])))),
    el('div', { class: 'sp-card-sec' }, [el('h3', null, 'Your note'), el('p', null, c.note || 'No note was written.')]),
  ], { icon: 'C', short: 'Call \u00b7 ' + first(name) });
}
async function openCallCard(id) {
  try {
    const r = await rpc('sp_call_detail', { p_id: id });
    if (!r || r.error) return toast((r && r.error) || 'This call could not be opened.', true);
    r.call._mine = !!r.mine;
    if (r.call.handled_by === 'riley') rileyCard(r.riley, r.call); else teamCallCard(r.call);
  } catch (e) { toast(e.message, true); }
}

function navLocked() { return !!(S && (S.call || sentCard)); }
// the sidebar is locked while a call is open (live or wrap-up): say why instead of a silent dead click
function lockHint() {
  const c = S && S.call;
  toast(c && c.status === 'wrap_up' ? 'Finish this call first: press "Send to Command Center" at the bottom of the record. Then the other pages open.' : 'You are on a call. The other pages open when the call is finished and its record is sent.');
}
// jump to the part of the call screen that ends the lock: the Send button in wrap-up, the script while live
function goToRecord() {
  const n = document.getElementById('sp-send-rec') || document.querySelector('.sp-script-h') || document.querySelector('.sp-ri-answer');
  if (n) { n.scrollIntoView({ behavior: 'smooth', block: 'center' }); try { n.focus({ preventScroll: true }); } catch (_) {} }
}
function setView(v) { if (navLocked() && v !== 'inbound') return lockHint(); if (navLocked()) v = 'inbound'; if (v === view) return; view = v; paint(); }

// Premium card header for My day: an icon tile, the title with a one-line subtitle under it, and an optional right side.
const ICONS = {
  team: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.74',
  calls: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  wait: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  me: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  bot: 'M12 8V4M8 4h8M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM9 13v1M15 13v1',
  back: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
};
function svgIcon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICONS[name] || ''); s.appendChild(p); return s;
}
function cardHead(icon, tone, title, sub, right) {
  return el('header', { class: 'sp-ch' }, [
    el('span', { class: 'sp-ch-i ' + tone }, svgIcon(icon)),
    el('div', { class: 'sp-ch-t' }, [el('h2', null, title), sub ? el('p', null, sub) : null]),
    right || null,
  ]);
}
let callsTab = 'all';

// ───────────── my day (dashboard) ─────────────
function drawDay() {
  const me = S.me, st = S.stats || {}, ready = me.state === 'ready', on = !!S.config.enabled;
  const rec = S.recent || [];
  const nm = (c) => (c.answers && c.answers.caller_name) || callerName(c.caller);
  const hr = new Date().getHours();
  const hello = (hr < 12 ? 'Good morning' : (hr < 17 ? 'Good afternoon' : 'Good evening')) + ', ' + first(me.name);
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  // Status: everything here comes from the Command Center (line switch, duty hours) and the server's counts
  const waiting = (S.queue || []).length;
  const mode = !on ? 'off' : (offDuty() ? 'closed' : (ready ? 'ready' : 'away'));
  const MODE = {
    off: ['The support line is off', 'Your lead switches it on in the Command Center. Until then no calls reach this screen.'],
    closed: ['Outside duty hours', 'Riley answers the line and tells callers the hours: ' + ((S.duty && S.duty.text) || '') + '.'],
    ready: ['You are ready for calls', 'The next main-line call rings on your screen.'],
    away: ['You are away', 'Calls go to the rest of the team, then to Riley. Go ready when you are at your desk.'],
  }[mode];
  const kpi = (n, l, hot) => el('div', { class: 'sp-status-kpi' + (hot ? ' hot' : '') }, [el('b', null, String(n || 0)), el('span', null, l)]);
  const hero = el('section', { class: 'sp-card sp-status sp-status-' + mode, 'aria-label': 'My status' }, [
    el('div', { class: 'sp-status-top' }, [
      el('div', { class: 'sp-status-main' }, [
        el('div', { class: 'sp-day-date' }, today),
        el('div', { class: 'sp-status-hello' }, hello),
        el('div', { class: 'sp-status-line', role: 'status' }, [el('span', { class: 'sp-status-dot', 'aria-hidden': 'true' }), MODE[0]]),
        el('p', null, MODE[1]),
      ]),
      mode === 'away' ? el('button', { class: 'sp-btn green', onClick: () => setState('ready') }, 'Go ready for calls')
        : (mode === 'ready' ? el('button', { class: 'sp-btn ghost', onClick: () => setState('away') }, 'Take a break') : null),
    ]),
    el('div', { class: 'sp-status-kpis' }, [
      kpi(st.mine, 'My calls today'),
      kpi(waiting, 'Waiting with Riley now', waiting > 0),
      kpi(st.riley, 'Taken by Riley today'),
    ]),
  ]);

  // Team on the line: seats and people come from the Command Center (seat count, active agents); state from the server
  // Team on the line: who covers the support line right now, and where the next call rings. All of it comes from
  // the server (sp_seats_json, bl_sp_0666); the portal only lays it out.
  const team = ((S.seats && S.seats.agents) || []).slice();
  const seats = (S.seats && S.seats.seats) || 0, seated = (S.seats && S.seats.seated) || 0;
  const busyOf = (a) => a.busy || (a.on_call ? 'on_call' : null);
  const rank = (a) => busyOf(a) ? 0 : (a.state === 'ready' ? 1 : (a.state === 'away' ? 2 : 3));
  team.sort((x, y) => rank(x) - rank(y) || (x.id === me.id ? -1 : (y.id === me.id ? 1 : 0)) || String(x.name).localeCompare(String(y.name)));
  const nFree = team.filter(a => a.state === 'ready' && !busyOf(a)).length;
  const nBusy = team.filter(a => busyOf(a)).length;
  const nextA = team.find(a => a.next);
  const myPhoneOff = ready && S.config.real_calls && phone.state !== 'ready';
  let nxtCls, nxtT, nxtP;
  if (!on) { nxtCls = 'riley'; nxtT = 'The line is switched off'; nxtP = 'No calls come in until it is switched on in the Command Center.'; }
  else if (offDuty()) { nxtCls = 'riley'; nxtT = 'Riley answers the next call'; nxtP = 'It is outside duty hours.'; }
  else if (nextA && nextA.id === me.id) { nxtCls = 'me'; nxtT = 'The next call rings you'; nxtP = nFree > 1 ? 'You have been free the longest.' : 'You are the only free agent.'; }
  else if (nextA) { nxtCls = 'mate'; nxtT = 'The next call rings ' + nextA.name; nxtP = myPhoneOff ? 'Your phone is not connected yet, so calls skip you.' : (ready && !busyOf(team.find(a => a.id === me.id) || {}) ? 'They have been free longer than you.' : 'They have been free the longest.'); }
  else { nxtCls = 'riley'; nxtT = 'Riley answers the next call';
    nxtP = myPhoneOff ? 'Your phone is not connected yet, so calls skip you.'
      : nFree ? 'No ready agent has a connected phone yet.'
      : nBusy ? 'Everyone who is ready is on a call.' : 'Nobody is ready for calls.'; }
  const ST = { on_call: ['blue', 'On a call'], ringing: ['blue', 'Ringing'], wrap_up: ['violet', 'Wrapping up'], ready: ['green', 'Ready'], away: ['amber', 'Away'], off: ['', 'Not signed in'] };
  const teamRow = (a) => {
    const b = busyOf(a), k = ST[b || (a.state === 'ready' ? 'ready' : (a.state === 'away' ? 'away' : 'off'))];
    const meta = b === 'on_call' || b === 'wrap_up'
      ? [k[1] + ' · ', a.since ? el('span', { 'data-since': a.since }, fmtDur((Date.now() - Date.parse(a.since)) / 1000)) : null]
      : (b === 'ringing' ? [k[1]] : (a.state === 'ready' && a.since ? [k[1] + ' · free ', el('span', { 'data-mins': a.since }, fmtMins(a.since))] : [k[1]]));
    return el('li', { class: 'sp-tm' + (a.id === me.id ? ' me' : '') + (a.next ? ' next' : '') }, [
      el('span', { class: 'sp-tm-ava' }, [el('span', { class: 'sp-ava sm' }, initials(a.name)), el('i', { class: 'sp-tm-dot ' + (k[0] || 'grey'), 'aria-hidden': 'true' })]),
      el('div', { class: 'sp-tm-main' }, [
        el('div', { class: 'sp-tm-name' }, [el('b', null, a.name), a.id === me.id ? el('span', { class: 'sp-tm-you' }, 'You') : null, a.next ? el('span', { class: 'sp-tm-next' }, 'Next') : null]),
        el('div', { class: 'sp-tm-meta ' + (k[0] || 'grey') }, meta),
      ]),
      el('div', { class: 'sp-tm-n', title: 'Calls answered today' }, [el('b', null, String(a.calls_today || 0)), el('small', null, 'today')]),
    ]);
  };
  const teamCard = el('section', { class: 'sp-card sp-teamc', 'aria-label': 'Team on the line' }, [
    cardHead('team', 'blue', 'Team on the line', 'Who is covering the support line right now',
      el('span', { class: 'sp-ch-pill ' + (nxtCls === 'riley' ? 'violet' : 'green') }, nxtCls === 'riley' ? 'Riley covering' : 'Line covered')),
    el('div', { class: 'sp-card-b' }, [
      el('div', { class: 'sp-teamc-next ' + nxtCls, role: 'status' }, [
        el('span', { class: 'sp-teamc-next-i', 'aria-hidden': 'true' }, nxtCls === 'riley' ? 'AI' : initials(nextA.name)),
        el('div', null, [el('b', null, nxtT), el('p', null, nxtP)]),
      ]),
      el('div', { class: 'sp-teamc-stats' }, [
        el('div', null, [el('b', null, String(nFree)), el('small', null, 'Free')]),
        el('div', null, [el('b', null, String(nBusy)), el('small', null, 'On calls')]),
        el('div', { class: 'seats' }, [el('b', null, seated + '/' + seats), el('small', null, 'Seats taken'),
          el('div', { class: 'sp-seatbar', 'aria-hidden': 'true' }, Array.from({ length: Math.max(seats, 1) }, (_, i) => el('span', { class: i < seated ? 'on' : '' })))]),
      ]),
      team.length ? el('ul', { class: 'sp-teamc-list' }, team.map(teamRow))
        : el('div', { class: 'sp-empty' }, 'No agents yet. Your lead adds them in the Command Center.'),
    ]),
  ]);
  // Recent calls: the latest finished calls on the support line an agent should know about (sp_bootstrap.line_recent,
  // bl_sp_0667): calls this agent answered, calls Riley handled alone, and every call with a callback. Each line says
  // who the caller last spoke with and what came of it, exactly as the Command Center records it.
  const OUT_TONE = { 'Resolved on the call': 'green', 'Sent to dispatch': 'blue', 'Sent to documents team': 'blue', 'Sent to billing': 'blue',
    'Sign-up link to send': 'amber', 'Call back needed': 'amber', 'Needs the owner': 'amber', 'Wrong number or spam': 'grey' };
  const KIND_I = { carrier: 'C', broker: 'B', shipper: 'S', driver: 'D', dispatcher: 'D', lead: 'L' };
  const lr = S.line_recent || rec;
  const dayKey = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  const dayName = (iso) => { const w = fmtWhen(iso); return w.startsWith('Today') ? 'Today' : (w.startsWith('Yesterday') ? 'Yesterday' : new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })); };
  const secs = (a, b) => (a && b) ? (Date.parse(b) - Date.parse(a)) / 1000 : null;
  const who = (id, name) => id && id === me.id ? 'You' : (first(name) || 'An agent');
  // agents never see a phone number, also not one Riley wrote into its note
  const rileyNote = (c) => c.riley_note ? String(c.riley_note).replace(/^TEST CALL\.\s*/i, '').replace(/\+?\d[\d\s().-]{6,}\d/g, '[number hidden]') : '';
  // The path the call took, as the record shows it: Riley first? which agent answered? a callback, and who has it?
  const journey = (c) => {
    const steps = [];
    if (c.handled_by === 'riley' || c.queue_state === 'taken' || c.riley_reason) steps.push(['riley', 'Riley']);
    if (c.agent_id && c.answered_at) steps.push([c.agent_id === me.id ? 'me' : 'agent', who(c.agent_id, c.agent)]);
    if (c.callback_status) steps.push([c.callback_status === 'done' ? (c.callback_agent_id === me.id ? 'me' : 'agent') : 'cb',
      c.callback_status === 'open' ? 'Callback' : who(c.callback_agent_id, c.callback_agent) + (c.callback_status === 'done' ? ' called back' : ' assigned')]);
    return steps;
  };
  // What came of it, in the record's own words: the outcome the agent picked, else Riley's note.
  const result = (c) => {
    if (c.agent_id && c.answered_at) return c.outcome || (c.submitted_at ? 'No outcome picked' : 'Record not sent yet');
    const n = rileyNote(c); if (n) return n;
    return c.wants_human_at ? 'Asked for a person' : 'Riley handled it';
  };
  const TEAM_OF = { 'Sent to dispatch': 'dispatch', 'Sent to documents team': 'the documents team', 'Sent to billing': 'billing' };
  // Where it stands now, and the one thing to do about it (if any). act: [label, action] on sp_callback_set.
  const standing = (c) => {
    if (c.callback_status === 'open') return { tone: 'red', label: 'Needs a callback' };
    if (c.callback_status === 'claimed') return c.callback_agent_id === me.id
      ? { tone: 'amber', label: 'Assigned to you' }
      : { tone: 'amber', label: 'Assigned to ' + first(c.callback_agent) };
    if (c.callback_status === 'done') return { tone: 'green', label: 'Closed' };
    if (c.agent_id && c.answered_at) {
      if (!c.submitted_at) return { tone: 'red', label: 'Record not sent' };
      if (TEAM_OF[c.outcome]) return { tone: 'blue', label: 'With ' + TEAM_OF[c.outcome] };
      if (OUT_TONE[c.outcome] === 'amber') return { tone: 'amber', label: 'Follow-up in CC' };
      return { tone: 'green', label: 'Closed' };
    }
    if (c.wants_human_at) return { tone: 'amber', label: 'No follow-up recorded' };
    return { tone: 'grey', label: 'Closed by Riley' };
  };
  const needsAct = (c) => { const s = standing(c); return s.tone === 'red' || (s.tone === 'amber' && !(c.callback_status === 'claimed' && c.callback_agent_id !== me.id)); };
  const callRow = (c) => {
    const k = (c.caller && c.caller.kind) || 'new', S2 = standing(c), J = journey(c);
    const tk = c.answered_at ? secs(c.answered_at, c.ended_at) : null;
    const open = () => openCallCard(c.id);
    const sub = [(c.caller && c.caller.tag) || KIND_NAME[k] || 'Caller', tk != null ? fmtDur(tk) + ' talk' : null].filter(Boolean).join(' \u00b7 ');
    const act = cbButtons(c);
    return el('li', { class: 'sp-rc' + (S2.tone === 'red' ? ' urgent' : ''), onClick: open, tabindex: '0', onKeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); } }, [
      el('div', { class: 'sp-rc-who' }, [
        el('span', { class: 'sp-hc-k ' + (k === 'new' || k === 'private' ? 'new' : 'known'), 'aria-hidden': 'true' }, KIND_I[k] || 'N'),
        el('div', { class: 'sp-rc-wm' }, [
          el('div', { class: 'sp-hc-name' }, [el('b', null, nm(c)), c.is_test ? el('span', { class: 'sp-hc-tag' }, 'Test') : null]),
          el('small', null, sub),
        ]),
      ]),
      el('div', { class: 'sp-rc-mid' }, [
        el('div', { class: 'sp-rc-path', 'aria-label': 'Spoke with' }, J.length ? J.map((s, i) => [i ? el('span', { class: 'sp-rc-arrow', 'aria-hidden': 'true' }, '\u203a') : null, el('span', { class: 'sp-hc-who ' + s[0] }, s[1])]).flat() : el('span', { class: 'sp-rc-dim' }, 'Nobody')),
        el('p', { class: 'sp-rc-res', title: result(c) }, [result(c),
          c.callback_at && c.callback_status !== 'done' ? el('span', { class: 'sp-rc-due' }, '\u00b7 Callback ' + fmtWhen(c.callback_at)) : null]),
      ]),
      el('div', { class: 'sp-rc-side' }, [
        el('div', { class: 'sp-rc-meta' }, [el('span', { class: 'sp-ch-pill ' + S2.tone }, S2.label),
          el('span', { class: 'sp-rc-time' }, new Date(c.started_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))]),
        act.length ? el('div', { class: 'sp-rc-act' }, act) : null,
      ]),
    ]);
  };
  const TABS = [['all', 'All', () => true], ['act', 'Needs action', needsAct], ['mine', 'Mine', (c) => c.agent_id === me.id && !!c.answered_at],
    ['riley', 'Riley', (c) => c.handled_by === 'riley' || c.queue_state === 'taken'], ['cb', 'Callbacks', (c) => !!c.callback_status]];
  const listOf = (rows) => { const out = []; let last = null;
    rows.forEach(c => { const dk = dayKey(c.started_at); if (dk !== last) { out.push(el('li', { class: 'sp-hc-day' }, dayName(c.started_at))); last = dk; } out.push(callRow(c)); });
    return el('ul', { class: 'sp-rc-list' }, out); };
  const nAct = lr.filter(needsAct).length;
  const stat = (n, label, tone, ic) => el('div', { class: 'sp-rc-stat ' + (tone || '') }, [el('span', { class: 'sp-rc-si' }, svgIcon(ic)), el('div', { class: 'sp-rc-sv' }, [el('b', null, String(n || 0)), el('small', null, label)])]);
  const lastCard = el('section', { class: 'sp-card sp-rcard', 'aria-label': 'Recent calls' }, [
    cardHead('calls', 'green', 'Recent calls', 'Every finished call on the line: who the caller spoke with, what came of it, and what is still open',
      nAct ? el('span', { class: 'sp-ch-pill red' }, nAct + ' need' + (nAct === 1 ? 's' : '') + ' action') : el('span', { class: 'sp-ch-pill green' }, 'Nothing open')),
    el('div', { class: 'sp-rc-stats' }, [
      stat(st.mine, 'You answered today', 'green', 'me'), stat(st.team, 'Agents answered today', 'blue', 'team'), stat(st.riley, 'Riley took today', 'violet', 'bot'),
      stat(st.callbacks_open, 'Callbacks still open', st.callbacks_open ? 'red' : 'grey', 'back'),
    ]),
    (refs.callsBody = el('div', { class: 'sp-card-b' })),
  ]);
  const drawCalls = () => {
    const f = (TABS.find(x => x[0] === callsTab) || TABS[0])[2], rows = lr.filter(f), shown = rows.slice(0, 8), more = rows.slice(8);
    mount(refs.callsBody, [
      el('div', { class: 'sp-seg', role: 'tablist' }, TABS.map(([k, label, fn]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(callsTab === k),
        class: (callsTab === k ? 'on' : '') + (k === 'act' && lr.filter(fn).length ? ' hot' : ''), onClick: () => { callsTab = k; drawCalls(); } }, [label, el('i', null, String(lr.filter(fn).length))]))),
      rows.length ? listOf(shown) : el('div', { class: 'sp-empty' }, callsTab === 'act' ? 'Nothing needs action. Every call here is closed or with someone.' : (lr.length ? 'No calls here yet.' : 'Finished calls on the line show here.')),
      more.length ? el('details', { class: 'sp-hc-more' }, [el('summary', null, 'Show ' + more.length + ' more'), listOf(more)]) : null,
      el('p', { class: 'sp-hc-foot' }, 'The last 20 finished calls, from the Command Center. Open a call to see its full record.'),
    ]);
  };
  drawCalls();

  // callbacks (Next best call, My plan) come back with the callbacks phase; inbound first
  mount(refs.stage, el('div', { class: 'sp-day' }, [hero, queueCard({ hideEmpty: true }), teamCard, lastCard]));
}

// ───────────── idle ─────────────
const offDuty = () => !!(S && S.duty && S.duty.enforce && !S.duty.open);
// Waiting with Riley: callers on Riley's line who asked for a person, longest wait first (sp_queue_json, bl_sp_0665).
// Routing is automatic (the next free agent's screen rings), so the card only shows the line: place, wait, state, who
// gets the next caller, and the time left before Riley offers a call back (queue_wait_secs, set in the Command Center).
// No phone numbers, and no take-call button: that would move a live call through the phone side, which is not switched on.
// What Riley heard before the caller asked for a person (sp_calls.handoff, bl_sp_0669): reason, who they say they are,
// MC/DOT, a short summary and the transcript so far. Phone numbers are already hidden by the server.
const hoName = (c) => { const k = c.caller || {}, h = c.handoff || {}; return k.name || k.company || h.caller_name || callerName(k); };
const hoIds = (h) => [h && h.mc ? 'MC ' + h.mc : null, h && h.dot ? 'DOT ' + h.dot : null].filter(Boolean);
function hoTranscript(t) {
  const out = [];
  String(t || '').split(/\r?\n/).forEach(line => {
    const m = /^\s*(agent|riley|user|caller)\s*:\s*(.*)$/i.exec(line);
    if (m) out.push({ who: /^(agent|riley)$/i.test(m[1]) ? 'riley' : 'caller', text: m[2] });
    else if (line.trim() && out.length) out[out.length - 1].text += ' ' + line.trim();
    else if (line.trim()) out.push({ who: 'riley', text: line.trim() });
  });
  return out;
}
function openHandoff(c) {
  const h = c.handoff || {}, k = c.caller || {};
  const turns = hoTranscript(h.transcript);
  const body = [
    h.summary ? el('div', { class: 'sp-ho-sum' }, [el('small', null, 'Riley\u2019s summary'), el('p', null, h.summary)]) : null,
    tilesBox([
      h.reason ? el('div', { class: 'sp-tile' }, [el('small', null, 'Why they called'), el('span', null, h.reason)]) : null,
      h.caller_name ? el('div', { class: 'sp-tile' }, [el('small', null, 'Name they gave'), el('span', null, h.caller_name)]) : null,
      h.company ? el('div', { class: 'sp-tile' }, [el('small', null, 'Company they gave'), el('span', null, h.company)]) : null,
      h.mc ? el('div', { class: 'sp-tile' }, [el('small', null, 'MC'), el('span', null, h.mc)]) : null,
      h.dot ? el('div', { class: 'sp-tile' }, [el('small', null, 'DOT'), el('span', null, h.dot)]) : null,
      h.equipment ? el('div', { class: 'sp-tile' }, [el('small', null, 'Equipment'), el('span', null, h.equipment)]) : null,
      el('div', { class: 'sp-tile' }, [el('small', null, 'On file'), el('span', null, regLine(k))]),
    ]),
    turns.length ? el('div', { class: 'sp-ho-tx' }, [
      el('small', null, 'Conversation so far'),
      el('ol', { class: 'sp-ho-turns' }, turns.map(t => el('li', { class: t.who }, [el('b', null, t.who === 'riley' ? 'Riley' : 'Caller'), el('p', null, t.text)]))),
    ]) : null,
    !h.summary && !turns.length ? el('div', { class: 'sp-empty' }, 'Riley has not passed on a summary for this caller.') : null,
  ];
  openCard('ho:' + c.id, hoName(c), 'What Riley heard before they asked for a person', body, { short: first(hoName(c)) || 'Caller', icon: 'AI' });
}
function queueNext() {
  const n = ((S.seats && S.seats.agents) || []).find(a => a.next);
  if (!S.config.enabled) return ['riley', 'AI', 'The line is switched off', 'Riley keeps every caller until it is switched on.'];
  if (offDuty()) return ['riley', 'AI', 'Riley keeps them for now', 'It is outside duty hours.'];
  if (S.call && S.call.status === 'ringing' && (S.call.queue_state === 'offered' || S.call.queue_state === 'taking')) return ['me', initials(S.me.name), 'Caller #1 is ringing you now', 'Answer at the top of the page. If you miss it, it goes to the next agent.'];
  if (n && n.id === S.me.id) return ['me', initials(n.name), 'The next caller rings you', 'Stay ready and your screen rings with caller #1.'];
  if (n) return ['mate', initials(n.name), 'The next caller rings ' + n.name, 'They have been free the longest.'];
  return ['riley', 'AI', 'Riley keeps them for now', 'No agent is free. The first one to become ready gets caller #1.'];
}
function queueCard(opts) {
  const q = S.queue || [];
  if (!q.length && opts && opts.hideEmpty) return null;
  const waitSecs = Number(S.config.queue_wait_secs) || 0;
  let pos = 0;
  const row = (c) => {
    const waiting = c.queue_state === 'waiting', t0 = Date.parse(c.wants_human_at);
    const p = waiting ? ++pos : 0;
    const left = waitSecs && !isNaN(t0) ? Math.ceil((t0 + waitSecs * 1000 - Date.now()) / 1000) : null;
    const due = 'Riley is offering a call back';
    const offer = !waiting || left === null ? null
      : el('span', { class: 'sp-wq-cd' + (left <= 0 ? ' due' : '') }, left > 0
        ? ['Call back offer in ', el('b', { dataset: { left: new Date(t0 + waitSecs * 1000).toISOString(), due } }, fmtDur(left))]
        : due);
    const state = waiting ? el('span', { class: 'sp-ch-pill amber' }, 'Waiting')
      : el('span', { class: 'sp-ch-pill blue' }, (c.queue_state === 'taking' ? 'Connecting to ' : 'Ringing ') + (c.agent ? (c.agent === S.me.name ? 'you' : first(c.agent)) : 'an agent'));
    const h = c.handoff;
    const has = !!(h && (h.summary || h.transcript || h.reason));
    return el('li', { class: 'sp-wq' + (waiting ? '' : ' moving') + (has ? ' sp-click' : ''),
        role: has ? 'button' : null, tabindex: has ? '0' : null, title: has ? 'See what Riley heard' : null,
        onClick: has ? () => openHandoff(c) : null,
        onKeydown: has ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openHandoff(c); } } : null }, [
      el('span', { class: 'sp-wq-pos', 'aria-label': waiting ? 'Place in line ' + p : 'Being connected' }, waiting ? '#' + p : svgIcon('team')),
      el('div', { class: 'sp-wq-who' }, [
        el('div', { class: 'sp-wq-name' }, [el('b', null, hoName(c)), kindChip(c.caller), hoIds(h).map(t => el('span', { class: 'sp-hc-tag' }, t)),
          c.is_test ? el('span', { class: 'sp-hc-tag amber' }, 'Test') : null]),
        h && h.reason ? el('p', { class: 'sp-wq-why' }, [el('b', null, 'Riley: '), h.reason]) : null,
        el('small', null, [regLine(c.caller), has ? el('span', { class: 'sp-wq-open' }, ' · See what Riley heard ›') : null]),
      ]),
      el('div', { class: 'sp-wq-wait' }, [el('b', { dataset: { since: c.wants_human_at } }, isNaN(t0) ? '00:00' : fmtDur((Date.now() - t0) / 1000)), el('small', null, 'waiting')]),
      el('div', { class: 'sp-wq-side' }, [state, offer]),
    ]);
  };
  const rows = q.map(row);
  const nx = queueNext();
  return el('section', { class: 'sp-card sp-queue sp-wqc' + (q.length ? ' hot' : ''), id: 'sp-sec-q', 'aria-label': 'Waiting with Riley' }, [
    cardHead('wait', 'amber', 'Waiting with Riley', 'Callers on Riley\u2019s line who asked for a person. Longest wait first.',
      q.length ? el('span', { class: 'sp-ch-pill amber' }, q.length + ' waiting') : null),
    el('div', { class: 'sp-card-b' }, q.length ? [
      el('div', { class: 'sp-teamc-next sp-wq-next ' + nx[0], role: 'status' }, [
        el('span', { class: 'sp-teamc-next-i', 'aria-hidden': 'true' }, nx[1]),
        el('div', null, [el('b', null, nx[2]), el('p', null, nx[3])]),
      ]),
      el('ol', { class: 'sp-wq-list' }, rows),
    ] : el('div', { class: 'sp-empty' }, 'Nobody is waiting. When a caller on Riley\u2019s line asks for a person, they show here and the next free agent\u2019s screen rings.')),
  ]);
}
function drawIdle() {
  const me = S.me, st = S.stats || {}, ready = me.state === 'ready';
  const kpi = (n, l) => el('div', { class: 'sp-kpi' }, [el('b', null, String(n || 0)), el('span', null, l)]);
  const hero = el('section', { class: 'sp-card' }, el('div', { class: 'sp-card-b' }, [
    el('div', { class: 'sp-wait-hero' }, [
      el('div', { class: 'sp-pulse ' + (ready ? 'ready' : 'away') }, ready ? '✆' : '⏸'),
      el('div', null, [
        el('h2', null, !S.config.enabled ? 'The support line is switched off' : (offDuty() ? 'Outside duty hours. Riley answers the line.' : (ready ? 'You are on the line. Waiting for a call.' : 'You are away. Calls go to Riley.'))),
        el('p', null, !S.config.enabled ? 'Your lead can switch it on in the Command Center.'
          : (offDuty() ? 'Duty hours: ' + S.duty.text + '. Callers who ask for an agent are told these hours and get a call back.'
          : (ready ? 'The next main-line call rings here. Keep this tab open.' : 'Press "Ready for calls" when you are at your desk.'))),
      ]),
    ]),
    el('div', { class: 'sp-kpis' }, [kpi(st.mine, 'My calls today'), kpi(st.team, 'Answered by the team'), kpi(st.riley, 'Taken by Riley'), kpi(st.callbacks_open, 'Callbacks waiting')]),
  ]));
  const kids = [hero];
  if (S.config.test_calls) {
    const fire = async (k, n) => {
      armAudio();
      try {
        let last = null;
        for (let i = 0; i < (n || 1); i++) last = await rpc('sp_test_call', { p_kind: k });
        if (last && last.error) return toast(last.error, true);
        if ((n || 1) === 1 && last && last.went_to === 'riley') toast('No agent was free, so Riley took this one. See "Callbacks from Riley".');
        await poll();
      } catch (e) { toast(e.message, true); }
    };
    kids.push(el('section', { class: 'sp-card sp-test' }, [
      el('div', { class: 'sp-card-h' }, [el('h2', null, 'Test the line'), el('span', { class: 'sp-sub' }, 'Staging only. No real phone rings; it only shows you the screen.')]),
      el('div', { class: 'sp-card-b' }, el('div', { class: 'sp-test-grid' }, [
        ...TEST_KINDS.map(([k, l]) => el('button', { class: 'sp-btn ghost sm', onClick: () => fire(k) }, l)),
        el('button', { class: 'sp-btn orange sm', onClick: () => fire('new', 3) }, '3 calls at the same time'),
        el('button', { class: 'sp-btn violet sm', onClick: async () => {
          armAudio();
          try {
            const r = await rpc('sp_test_queue_call', { p_kind: 'returning' });
            if (r && r.error) return toast(r.error, true);
            const stt = r && r.riley_was_told && r.riley_was_told.state;
            if (stt === 'closed') toast('Outside duty hours: Riley tells the caller the hours and takes a call back.');
            else if (stt !== 'ringing_agent') toast('The caller is waiting with Riley. The next free agent\u2019s screen rings.');
            await poll();
          } catch (e) { toast(e.message, true); }
        } }, 'Caller with Riley asks for a person'),
      ])),
    ]));
  }
  mount(refs.stage, el('div', { class: 'sp-wait' }, kids));
}

function drawBelow() {
  // on a call the agent sees the caller and the script, nothing else
  if (S.call && S.call.status !== 'ringing') { clear(refs.below); return; }
  const cbs = S.callbacks || [], rec = S.recent || [];
  const cbRow = (c) => {
    const mine = c.callback_status === 'claimed' && c.callback_agent_id === S.me.id;
    const act = (c.callback_status === 'open' || mine)
      ? el('div', { class: 'sp-act' }, cbButtons(c, { full: true }))
      : el('span', { class: 'sp-chip' }, 'Assigned to ' + first(c.callback_agent));
    return el('div', { class: 'sp-row' }, [
      el('div', { class: 'sp-row-main sp-click', onClick: () => openCallCard(c.id) }, [
        el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [el('b', null, callerName(c.caller)), kindChip(c.caller), statusChip(c.caller && c.caller.status), el('span', { class: 'sp-open' }, 'Open the call card →')]),
        el('p', null, c.riley_note || 'Riley took this call. Her notes will show here.'),
        el('div', { class: 'sp-row-meta' }, [regLine(c.caller), '·', fmtWhen(c.started_at), c.riley_reason ? '· ' + c.riley_reason : '', c.is_test ? el('span', { class: 'sp-chip amber' }, 'Test') : null]),
      ]),
      act,
    ]);
  };
  const recRow = (c) => el('div', { class: 'sp-row sp-click', onClick: () => openCallCard(c.id) }, [
    el('div', { class: 'sp-row-main' }, [
      el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [el('b', null, (c.answers && c.answers.caller_name) || callerName(c.caller)), kindChip(c.caller)]),
      el('p', null, c.outcome || ''),
      el('div', { class: 'sp-row-meta' }, [regLine(c.caller), '·', fmtWhen(c.started_at), '·', el('span', { class: 'sp-chip green' }, 'Sent to Command Center')]),
    ]),
  ]);
  mount(refs.below, [queueCard(), el('div', { class: 'sp-cols' }, [
    el('section', { class: 'sp-card', id: 'sp-sec-cb' }, [
      el('div', { class: 'sp-card-h' }, [el('h2', null, 'Callbacks from Riley'), el('span', { class: 'sp-sub' }, 'Calls Riley took because every agent was busy')]),
      el('div', { class: 'sp-card-b' }, cbs.length ? el('div', { class: 'sp-list' }, cbs.map(cbRow)) : el('div', { class: 'sp-empty' }, 'No callbacks waiting.')),
    ]),
    el('section', { class: 'sp-card', id: 'sp-sec-mine' }, [
      el('div', { class: 'sp-card-h' }, [el('h2', null, 'My calls today'), el('span', { class: 'sp-sub' }, 'Each one is already in the Command Center')]),
      el('div', { class: 'sp-card-b' }, rec.length ? el('div', { class: 'sp-list' }, rec.map(recRow)) : el('div', { class: 'sp-empty' }, 'Calls you finish show here.')),
    ]),
  ])]);
}
async function cbSet(id, action) {
  let ok = false;
  try { const r = await rpc('sp_callback_set', { p_id: id, p_action: action, p_note: null }); if (r && r.error) toast(r.error, true); else ok = true; await poll(); }
  catch (e) { toast(e.message, true); }
  return ok;
}
// Callback buttons, the same everywhere (Recent calls, the call card). Assign to me / Unassign record in the Command
// Center who owns the callback. Dial now assigns it first if nobody has it yet. Calling out from the portal is the
// callbacks step and is not switched on yet, so Dial now opens the caller's card and says so; it never dials.
async function dialNow(c) {
  if (c.callback_status === 'open' && !(await cbSet(c.id, 'claim'))) return;
  await openCallCard(c.id);     // everything Riley collected and the whole conversation, while the agent calls
  toast('Assigned to you. Calling back from the portal is not switched on yet, so no call was placed.');
}
function cbButtons(c, opts) {
  const full = opts && opts.full, after = (opts && opts.after) || (() => {});
  const stop = (fn) => async (e) => { if (e) e.stopPropagation(); await fn(); after(); };
  const dial = el('button', { type: 'button', class: 'sp-ab primary', title: 'Assigns it to you, then calls the caller back. The number stays hidden.', onClick: async (e) => { if (e) e.stopPropagation(); await dialNow(c); } }, [svgIcon('calls'), 'Dial now']);
  if (c.callback_status === 'open') return [el('button', { type: 'button', class: 'sp-ab', onClick: stop(() => cbSet(c.id, 'claim')) }, 'Assign to me'), dial];
  if (c.callback_status === 'claimed' && c.callback_agent_id === S.me.id) return [
    el('button', { type: 'button', class: 'sp-ab', onClick: stop(() => cbSet(c.id, 'release')) }, 'Unassign'),
    full ? el('button', { type: 'button', class: 'sp-ab ok', onClick: stop(() => cbSet(c.id, 'done')) }, 'Mark called back') : null, dial];
  return [];
}

// ───────────── incoming ─────────────
// The ringing screen is one card: a header (ring mark, caller, tags, timer), the body (what Riley heard, or the caller's
// history with Riley) and an action bar along the bottom edge (secondary link on the left, countdown and Answer on the right).
function drawIncoming(c) {
  const who = c.caller || {}, hist = c.history || {}, rl = hist.riley || [];
  const until = new Date(Date.parse(c.ring_started_at || c.started_at) + (S.config.ring_secs || 20) * 1000).toISOString();
  const last = rl[0];
  const fromQ = c.queue_state === 'offered' || c.queue_state === 'taking';   // a caller Riley is talking to, who asked for a person
  const busy = taking === c.id || c.queue_state === 'taking';
  const h = (fromQ && c.handoff) || {};
  const tags = [el('span', { class: 'sp-ri-tag dark' }, fromQ ? 'Handover from Riley' : 'Incoming · Line ' + (c.line_no || '')), kindChip(who), statusChip(who.status),
    c.is_test ? el('span', { class: 'sp-ri-tag amber' }, 'Test call') : null];
  const sub = [who.company && who.company !== who.name ? who.company : null, regLine(who)].filter(Boolean).join(' · ');
  const head = el('header', { class: 'sp-ri-h' }, [
    el('span', { class: 'sp-ri-mark', 'aria-hidden': 'true' }, svgIcon('calls')),
    el('div', { class: 'sp-ri-who' }, [el('h2', null, fromQ ? hoName(c) : callerName(who)), el('p', null, sub)]),
    el('div', { class: 'sp-ri-tags' }, tags),
    fromQ ? el('span', { class: 'sp-ri-timer', title: 'Time since they asked for a person' }, [el('i', { 'aria-hidden': 'true' }), 'Waiting ',
      el('b', { dataset: { since: c.wants_human_at } }, fmtDur((Date.now() - Date.parse(c.wants_human_at)) / 1000))]) : null,
  ]);
  const facts = [['Name', h.caller_name], ['Company', h.company], ['MC', h.mc], ['DOT', h.dot], ['Equipment', h.equipment]]
    .filter(f => f[1]).map(f => el('div', { class: 'sp-ri-fact' }, [el('small', null, f[0]), el('b', { title: f[1] }, f[1])]));
  const body = fromQ
    ? el('div', { class: 'sp-ri-b' }, [
        el('div', { class: 'sp-ri-riley' }, [el('span', { class: 'sp-ri-ai', 'aria-hidden': 'true' }, 'AI'),
          el('p', null, [el('b', null, 'Riley is with the caller. '), 'They asked for a person, and Riley stays on until you answer.'])]),
        h.reason ? el('div', { class: 'sp-ri-why' }, [el('small', null, 'Why they called'), el('h3', null, h.reason)]) : null,
        h.summary ? el('p', { class: 'sp-ri-sum' }, h.summary) : (h.reason ? null : el('p', { class: 'sp-ri-sum' }, 'Riley has not passed on a summary for this caller yet.')),
        facts.length ? el('div', { class: 'sp-ri-facts' }, facts) : null,
      ])
    : el('div', { class: 'sp-ri-b' }, [
        el('div', { class: 'sp-ri-riley' + (last ? '' : ' none') }, [el('span', { class: 'sp-ri-ai', 'aria-hidden': 'true' }, 'AI'),
          last ? el('p', null, [el('b', null, 'Riley spoke to this caller ' + (rl.length === 1 ? 'once' : rl.length + ' times') + '. '), 'Last time (' + fmtWhen(last.at) + '): ' + (last.summary || last.topic || 'no summary saved.')])
               : el('p', null, who.known ? 'Riley has not spoken to this caller before.' : 'First time this number has called. Nothing on file.')]),
      ]);
  const link = fromQ && (h.transcript || h.summary)
      ? el('button', { class: 'sp-btn ghost sp-ri-link', type: 'button', onClick: () => openHandoff(c) }, [svgIcon('bot'), 'See what Riley heard'])
    : !fromQ && last ? el('button', { class: 'sp-btn ghost sp-ri-link', type: 'button', onClick: () => rileyCard(last, null, null, 'riley:' + last.id) }, [svgIcon('bot'), 'Riley\u2019s last call'])
    : el('span');
  const foot = el('footer', { class: 'sp-ri-f' }, [
    link,
    el('div', { class: 'sp-ri-go' }, [
      busy ? el('span', { class: 'sp-ri-count' }, 'Moving the caller from Riley to you')
           : el('span', { class: 'sp-ri-count' }, [fromQ ? 'Next agent in ' : 'Goes to Riley in ', el('b', { dataset: { until } }, ''), 's']),
      el('button', { class: 'sp-btn green sp-ri-answer', disabled: busy, onClick: () => answer(c.id) }, busy ? 'Connecting\u2026' : 'Answer'),
    ]),
  ]);
  mount(refs.stage, el('section', { class: 'sp-ring' + (fromQ ? ' q' : ''), role: 'alert' }, [head, body, foot]));
}
async function answer(id) {
  const c = S.call;
  if (c && c.queue_state === 'offered' && isReal(c)) {
    // The caller is on the phone with Riley. The server moves their leg to this browser; the phone answers it by itself.
    if (phone.state !== 'ready') return toast('Your phone is not connected: ' + (phone.msg || 'press Ready for calls again.'), true);
    taking = id; ringOff(); paint();
    let msg = null;
    try {
      const sb = await getClient();
      const { data, error } = await sb.functions.invoke('sp-queue', { body: { call_id: id } });
      if (error) { try { const j = await error.context.json(); msg = j && j.error; } catch (_) {} msg = msg || 'The call could not be moved to you.'; }
      else if (!data || data.error) msg = (data && data.error) || 'The call could not be moved to you.';
    } catch (e) { msg = e.message; }
    if (msg) { taking = null; toast(msg, true); }
    return poll();
  }
  if (isReal(S.call)) {
    // the screen can show the call a moment before the phone leg reaches this browser
    if (!phone.ringing) return toast(phone.state === 'ready' ? 'The call is still reaching your browser. Press Answer again in a second.' : 'Your phone is not connected: ' + (phone.msg || 'press Ready for calls again.'), true);
    if (!(await phone.answer())) return toast(phone.msg || 'Could not answer the call.', true);
  }
  ringOff();
  try {
    const r = await rpc('sp_call_answer', { p_id: id });
    if (r && r.error) toast(r.error, true);
    await poll();
  } catch (e) { toast(e.message, true); }
}

// ───────────── on call ─────────────
function scriptFor(kind) {
  const list = S.scripts || [];
  return (list.find(s => (s.caller_kinds || []).indexOf(kind) >= 0) || list[0] || { key: null, name: 'No script', steps: [] });
}
function openCall(c) {
  if (ui && ui.id === c.id) { ui.status = c.status; if (c.status === 'wrap_up') ui.phase = 'review'; return; }
  const who = c.caller || {}, rl = ((c.history || {}).riley || []);
  const sc = (S.scripts || []).find(s => s.key === c.script_key) || scriptFor(who.kind || 'new');
  const answers = Object.assign({}, c.answers || {});
  const from = {};   // which fields were filled for the agent, and from where
  const put = (k, v, src) => { if (v != null && String(v).trim() !== '' && answers[k] == null) { answers[k] = String(v); from[k] = src; } };
  if (who.known) { put('caller_name', who.name, 'On file'); put('company', who.company, 'On file'); }
  else if (who.name) put('caller_name', who.name, 'From Riley');
  const an = rl.length && rl[0].analysis ? rl[0].analysis : null;
  if (an) ['trucks', 'equipment', 'home_base', 'email', 'company'].forEach(k => put(k, an[k], 'From Riley'));
  ui = { id: c.id, status: c.status, scriptKey: sc.key, step: 0, answers, from, note: c.note || '', outcome: '', callbackAt: '',
         phase: c.status === 'wrap_up' ? 'review' : (!who.known && !answers.caller_type ? 'intake' : 'script'), missing: null, openTr: {}, saved: '',
         acct: { email: (who.facts && who.facts.Email) || answers.email || '', busy: false, res: null, err: '' } };
  if (who.known && who.facts && who.facts.Email) setTimeout(() => pullAccount(true), 0);
  // one caller panel beside the script holds everything about the caller (no drawer tabs during a call)
  dock.closeWhere(t => t.live);
  ui.rileyLive = null; ui.rileyWait = c.queue_state === 'taken';
  if (ui.rileyWait) loadRileyLive(c, 0);
}
// A caller handed over by Riley: her record of THIS conversation is saved a few seconds after she drops off.
async function loadRileyLive(c, n) {
  try {
    const r = await rpc('sp_call_detail', { p_id: c.id });
    if (!S || !S.call || S.call.id !== c.id || !ui || ui.id !== c.id) return;
    if (r && r.riley && r.riley.id) { ui.rileyLive = r.riley; ui.rileyWait = false; return drawPanel(); }
  } catch (_) {}
  if (!S || !S.call || S.call.id !== c.id || !ui || ui.id !== c.id) return;
  if (n < 12) setTimeout(() => loadRileyLive(c, n + 1), 5000); else { ui.rileyWait = false; drawPanel(); }
}
function curScript() { return (S.scripts || []).find(s => s.key === ui.scriptKey) || { key: null, name: 'No script', steps: [] }; }
function stepFields(st) { return [st.field, st.field2].filter(Boolean); }
function allFields(sc) { const out = []; (sc.steps || []).forEach(st => stepFields(st).forEach(f => out.push(f))); return out; }
function filled(k) { return ui.answers[k] != null && String(ui.answers[k]).trim() !== ''; }

function drawCall() {
  const c = S.call, who = c.caller || {};
  const live = c.status === 'on_call';
  const bar = el('div', { class: 'sp-callbar' }, [
    el('span', { class: 'sp-live' + (live ? '' : ' wrap') }, [el('span', { class: 'sp-dot' }), live ? 'On call · Line ' + (c.line_no || '') : 'Call ended · finish the record']),
    el('span', { class: 'sp-who' }, callerName(who)),
    el('span', { class: 'sp-num' }, regLine(who)),
    c.is_test ? el('span', { class: 'sp-chip amber' }, 'Test call') : null,
    c.queue_state === 'taken' ? el('span', { class: 'sp-chip violet' }, 'Handed over by Riley') : null,
    live ? el('span', { class: 'sp-timer', dataset: { since: c.answered_at } }, '00:00')
         : el('span', { class: 'sp-timer' }, fmtDur((Date.parse(c.ended_at) - Date.parse(c.answered_at)) / 1000)),
    live && isReal(c) ? (refs.mute = el('button', { class: 'sp-btn ghost', onClick: () => phone.toggleMute() }, phone.muted ? 'Unmute' : 'Mute')) : null,
    live ? el('button', { class: 'sp-btn red', onClick: hangup }, 'End call') : null,
  ]);
  refs.script = el('section', { class: 'sp-card sp-script' });
  refs.panel = el('aside', { class: 'sp-card sp-panel', 'aria-label': 'Caller' });
  refs.launch = null;
  mount(refs.stage, el('div', { style: 'display:flex;flex-direction:column;gap:14px' }, [bar, el('div', { class: 'sp-callgrid' }, [refs.panel, refs.script])]));
  drawPanel(); drawScript();
}

// The one caller panel beside the script: who is on the line, what Riley heard, the account, earlier calls.
function drawPanel() {
  if (!refs.panel || !ui || !S || !S.call || !refs.panel.isConnected) return;
  const c = S.call, who = c.caller || {}, facts = who.facts || {}, fk = Object.keys(facts);
  const h = c.history || {}, rl = h.riley || [], tm = h.team || [], handed = c.queue_state === 'taken';
  const sec = (title, sub, kids, cls) => el('div', { class: 'sp-pan-sec' + (cls ? ' ' + cls : '') }, [el('div', { class: 'sp-pan-h' }, [el('h3', null, title), sub ? el('span', null, sub) : null]), ...kids]);
  const paused = String(who.status || '').toLowerCase() === 'paused';
  const whoNodes = [
    el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [kindChip(who), statusChip(who.status)]),
    el('div', { class: 'sp-who-name' }, callerName(who)),
    who.company && who.company !== who.name ? el('div', { class: 'sp-who-co' }, who.company) : null,
    el('div', { class: 'sp-who-co' }, regLine(who)),
    who.kind === 'new' ? el('div', { class: 'sp-who-note' }, who.name ? 'Not a customer yet. Riley got this name on an earlier call; confirm it.' : 'New caller. Nothing on file. Fill the new caller form first.') : null,
    who.note ? el('div', { class: 'sp-who-note' }, who.note) : null,
    paused ? el('div', { class: 'sp-who-note', style: 'background:#fef2f2;border-color:#fecaca;color:#991b1b' }, 'This account is paused. Do not promise loads. Take the details and mark it for your lead.') : null,
    fk.length ? el('div', { class: 'sp-facts sp-pan-facts' }, fk.map(k => el('div', { class: 'sp-fact' }, [el('small', null, k), el('span', null, String(facts[k]))]))) : null,
  ];
  let riley;
  if (handed) riley = ui.rileyLive ? [histRiley(ui.rileyLive, c, true)] : [
    el('p', { class: 'sp-pan-p' }, c.riley_note || 'The caller was talking to Riley and asked for a person.'),
    ui.rileyWait ? el('p', { class: 'sp-pan-p sp-muted' }, 'Riley is saving her record of this call. It shows here by itself in a few seconds. Until then, ask how you can help.') : null];
  else if (rl.length) riley = [histRiley(rl[0], c, true)];
  else riley = [el('p', { class: 'sp-pan-p sp-muted' }, 'Riley has not spoken to this caller before.')];
  const earlier = (handed ? rl : rl.slice(1)).map(r => histRiley(r, c, false)).concat(tm.map(histTeam));
  refs.acct = el('div');
  mount(refs.panel, [
    sec('Caller', null, whoNodes),
    sec(handed ? 'Riley, this call' : 'Riley, last call', handed ? 'Before you answered' : null, riley, 'riley'),
    refs.acct,
    earlier.length || h.dispatcher_calls ? el('details', { class: 'sp-pan-sec sp-pan-more' }, [
      el('summary', null, 'Earlier calls' + (earlier.length ? ' (' + earlier.length + ')' : '')),
      el('div', { class: 'sp-hist' }, [...earlier,
        h.dispatcher_calls ? el('div', { class: 'sp-muted', style: 'font-size:.82rem;font-weight:600' }, 'A dispatcher has also spoken with this number ' + h.dispatcher_calls + ' time' + (h.dispatcher_calls === 1 ? '' : 's') + '.') : null]),
    ]) : null,
  ]);
  drawAcct();
}

function whoCard(c) {
  const who = c.caller || {}, facts = who.facts || {};
  const fk = Object.keys(facts);
  return el('section', { class: 'sp-card sp-who-card' }, [
    el('div', { class: 'sp-who-top' }, [
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [kindChip(who), statusChip(who.status)]),
      el('div', { class: 'sp-who-name' }, callerName(who)),
      who.company && who.company !== who.name ? el('div', { class: 'sp-who-co' }, who.company) : null,
      el('div', { class: 'sp-who-co' }, regLine(who)),
      who.kind === 'new' ? el('div', { class: 'sp-who-note' }, who.name ? 'Not a customer yet. Riley got this name on an earlier call; confirm it.' : 'New caller. Nothing on file. Fill the new caller form first.') : null,
      who.note ? el('div', { class: 'sp-who-note' }, who.note) : null,
      String(who.status || '').toLowerCase() === 'paused' ? el('div', { class: 'sp-who-note', style: 'background:#fef2f2;border-color:#fecaca;color:#991b1b' }, 'This account is paused. Do not promise loads. Take the details and mark it for your lead.') : null,
    ]),
    fk.length ? el('div', { class: 'sp-facts' }, fk.map(k => el('div', { class: 'sp-fact' }, [el('small', null, k), el('span', null, String(facts[k]))]))) : null,
  ]);
}

function historyCard(c) {
  const h = c.history || {}, rl = h.riley || [], tm = h.team || [];
  const rileyRow = (r) => histRiley(r, c, r === rl[0]);
  const teamCard = histTeam;
  return histWrap(c, rl.map(rileyRow), tm.map(teamCard));
}
function histRiley(r, c, isLast) {
    const an = r.analysis && typeof r.analysis === 'object' ? r.analysis : {};
    const pts = Object.keys(an).filter(k => k !== 'interest_level' && an[k] != null && typeof an[k] !== 'object' && String(an[k]).trim() !== '');
    const trBox = el('div');
    const drawTr = () => {
      if (!ui.openTr[r.id]) return clear(trBox);
      const linesTr = String(r.transcript || '').split('\n').filter(Boolean).map(l => {
        const m = /^(Agent|User|Riley|Caller)\s*:\s*(.*)$/i.exec(l);
        const isU = m && /^(user|caller)$/i.test(m[1]);
        return el('div', { class: isU ? 'u' : '' }, m ? [el('b', null, (isU ? 'Caller' : 'Riley') + ': '), m[2]] : l);
      });
      mount(trBox, el('div', { class: 'sp-tr' }, linesTr.concat(r.transcript_cut ? [el('div', { class: 'sp-muted' }, 'The rest is in the Command Center.')] : [])));
    };
    const tg = r.transcript ? el('button', { class: 'sp-link', type: 'button', onClick: (e) => { ui.openTr[r.id] = !ui.openTr[r.id]; e.currentTarget.textContent = ui.openTr[r.id] ? 'Hide the conversation' : 'Read the full conversation'; drawTr(); } }, 'Read the full conversation') : null;
    return el('div', { class: 'sp-rc' }, [
      el('div', { class: 'sp-rc-h' }, [el('b', null, 'Riley'), fmtWhen(r.at), r.duration_sec ? '· ' + mins(r.duration_sec) : '', r.direction === 'outbound' ? '· Riley called them' : '',
        r.interest ? el('span', { class: 'sp-chip ' + (/hot/i.test(r.interest) ? 'new' : (/risk|cold/i.test(r.interest) ? 'red' : 'violet')) }, r.interest) : null,
        r.sentiment ? el('span', { class: 'sp-chip ' + (/neg/i.test(r.sentiment) ? 'red' : (/pos/i.test(r.sentiment) ? 'green' : '')) }, r.sentiment) : null]),
      el('p', null, r.summary || (r.topic ? 'Topic: ' + r.topic + '. No summary was saved (' + (r.status || 'no answer') + ').' : 'No summary was saved for this call.')),
      pts.length ? el('ul', null, pts.map(k => el('li', null, [el('b', null, pretty(k) + ':'), String(an[k])]))) : null,
      el('div', { style: 'display:flex;gap:14px;flex-wrap:wrap' }, [tg, el('button', { class: 'sp-link', type: 'button', onClick: () => rileyCard(r, null, c, isLast ? 'live:riley' : 'riley:' + r.id) }, 'Recording and full details →')]), trBox,
    ]);
}
function histTeam(t) {
  return el('div', { class: 'sp-rc team' }, [
    el('div', { class: 'sp-rc-h' }, [el('b', null, t.by || 'Team'), fmtWhen(t.at), t.duration_sec ? '· ' + mins(t.duration_sec) : '', t.outcome ? el('span', { class: 'sp-chip blue' }, t.outcome) : null]),
    t.note ? el('p', null, t.note) : null,
  ]);
}
function histWrap(c, rows, teams) {
  const h = c.history || {};
  return el('section', { class: 'sp-card' }, [
    el('div', { class: 'sp-card-h' }, [el('h2', null, 'What was already said'), el('span', { class: 'sp-sub' }, 'So the caller never repeats themselves')]),
    el('div', { class: 'sp-card-b' }, el('div', { class: 'sp-hist' }, [
      ...(rows.length ? rows : [el('div', { class: 'sp-empty', style: 'padding:6px 0;text-align:left' }, 'Riley has not spoken to this number before.')]),
      ...teams,
      h.dispatcher_calls ? el('div', { class: 'sp-muted', style: 'font-size:.82rem;font-weight:600' }, 'A dispatcher has also spoken with this number ' + h.dispatcher_calls + ' time' + (h.dispatcher_calls === 1 ? '' : 's') + '.') : null,
    ])),
  ]);
}

// the script drawer
function sayNodes(text) {
  const c = S.call, who = (c && c.caller) || {};
  const val = { agent: first(S.me.name), caller_name: first(ui.answers.caller_name) || first(who.name), company: ui.answers.company || who.company };
  return String(text || '').split(/(\{[a-z_]+\})/g).map(p => {
    const m = /^\{([a-z_]+)\}$/.exec(p);
    if (!m) return p;
    const v = val[m[1]] != null ? val[m[1]] : ui.answers[m[1]];
    return el('mark', null, v ? String(v) : '[' + pretty(m[1]).toLowerCase() + ']');
  });
}
function fieldNode(f, onChange) {
  const key = f.key, v = ui.answers[key] == null ? '' : String(ui.answers[key]);
  const set = (nv) => { ui.answers[key] = nv; delete ui.from[key]; queueSave(); if (onChange) onChange(); };
  const lab = el('label', { for: 'sp-f-' + key }, [f.label, f.required ? el('em', null, '*') : null, ui.from[key] ? el('i', null, ui.from[key] + ', confirm it') : null]);
  let input;
  if (f.type === 'choice' || f.type === 'yesno') {
    const opts = f.type === 'yesno' ? ['Yes', 'No'] : (f.options || []);
    const box = el('div', { class: 'sp-opts', id: 'sp-f-' + key, role: 'group' });
    const drawOpts = () => mount(box, opts.map(o => el('button', { type: 'button', class: 'sp-opt' + (String(ui.answers[key] || '') === o ? ' on' : ''), onClick: () => { set(o); drawOpts(); } }, o)));
    drawOpts(); input = box;
  } else if (f.type === 'textarea') {
    input = el('textarea', { id: 'sp-f-' + key, placeholder: f.placeholder || '', onInput: (e) => set(e.target.value) }); input.value = v;
  } else {
    const t = { number: 'number', email: 'email', phone: 'tel' }[f.type] || 'text';
    input = el('input', { id: 'sp-f-' + key, type: t, placeholder: f.placeholder || '', autocomplete: 'off', onInput: (e) => set(e.target.value) }); input.value = v;
    if (t === 'number') input.setAttribute('min', '0');
  }
  const bad = ui.missing && f.required && !filled(key);
  return el('div', { class: 'sp-f' + (bad ? ' bad' : '') }, [lab, input]);
}

function drawScript() {
  if (!refs.script || !ui) return;
  const sc = curScript(), steps = sc.steps || [];
  const focusBtn = el('button', { class: 'sp-btn ghost sm', type: 'button', onClick: () => { document.body.classList.toggle('sp-focus'); if (document.body.classList.contains('sp-focus')) dock.minimise(); focusBtn.textContent = document.body.classList.contains('sp-focus') ? 'Show caller details' : 'Focus on the script'; } },
    document.body.classList.contains('sp-focus') ? 'Show caller details' : 'Focus on the script');
  const sel = el('select', { 'aria-label': 'Script', onChange: (e) => { ui.scriptKey = e.target.value; ui.step = 0; ui.missing = null; queueSave(); drawScript(); } },
    (S.scripts || []).map(s => { const o = el('option', { value: s.key }, s.name); if (s.key === ui.scriptKey) o.selected = true; return o; }));
  const head = el('div', { class: 'sp-script-h' }, [el('h2', null, ui.phase === 'review' ? 'Send to Command Center' : 'Call script'), focusBtn, sel]);
  refs.saved = el('span', { class: 'sp-saved' }, ui.saved);

  if (ui.phase === 'review') return drawReview(head, sc);
  if (ui.phase === 'intake') return drawIntake();

  const pills = el('div', { class: 'sp-steps' });
  const drawPills = () => mount(pills, steps.map((st, i) => {
    const fs = stepFields(st), need = fs.some(f => f.required && !filled(f.key)), ok = i < ui.step && !need;
    return el('button', { type: 'button', class: 'sp-pick' + (i === ui.step ? ' on' : (ok ? ' done' : (i < ui.step && need ? ' need' : ''))), onClick: () => { ui.step = i; drawScript(); } }, [(ok ? '✓ ' : (i + 1) + '. ') + st.title]);
  }));
  drawPills();
  const st = steps[ui.step] || {};
  const say = el('p', null, sayNodes(st.say));
  const refresh = () => { drawPills(); mount(say, sayNodes(st.say)); };
  const body = el('div', { class: 'sp-step' }, [
    el('div', null, [el('div', { class: 'sp-step-n' }, 'Step ' + (ui.step + 1) + ' of ' + steps.length), el('div', { class: 'sp-step-t' }, st.title || '')]),
    el('div', { class: 'sp-say' }, [el('small', null, 'Say this'), say]),
    st.tip ? el('div', { class: 'sp-tip' }, st.tip) : null,
    stepFields(st).length ? el('div', { class: 'sp-fields' }, [el('div', { class: 'sp-sec' }, 'Type the answer here'), ...stepFields(st).map(f => fieldNode(f, refresh))]) : null,
    (st.replies || []).length ? el('div', { class: 'sp-replies' }, [el('h4', null, 'If they say this, you say this'),
      ...st.replies.map(r => el('div', { class: 'sp-reply' }, [el('div', { class: 'they' }, [el('b', null, 'They'), '"' + r.they + '"']), el('div', { class: 'you' }, [el('b', null, 'You'), '"' + r.you + '"'])]))]) : null,
  ]);
  const lastStep = ui.step >= steps.length - 1;
  const foot = el('div', { class: 'sp-script-f' }, [
    el('button', { class: 'sp-btn ghost', type: 'button', disabled: ui.step === 0, onClick: () => { ui.step = Math.max(0, ui.step - 1); drawScript(); } }, 'Back'),
    refs.saved,
    el('span', { class: 'sp-sp' }),
    lastStep ? el('button', { class: 'sp-btn orange', type: 'button', onClick: () => { ui.phase = 'review'; drawScript(); } }, 'Review and send')
             : el('button', { class: 'sp-btn', type: 'button', onClick: () => { ui.step = Math.min(steps.length - 1, ui.step + 1); drawScript(); } }, 'Next step'),
  ]);
  mount(refs.script, [head, pills, body, foot]);
  const firstInput = body.querySelector('input,textarea');
  if (firstInput && !firstInput.value) { try { firstInput.focus({ preventScroll: true }); } catch (_) {} }
}

// A caller who is not registered: three questions first, then the right script. The answers go to the Command Center.
const INTAKE = [
  { key: 'caller_name', label: 'Caller\u2019s full name', type: 'text', required: true, placeholder: 'First and last name' },
  { key: 'email', label: 'Email', type: 'email', placeholder: 'name@company.com' },
  { key: 'callback_number', label: 'Best number to reach them', type: 'phone', placeholder: 'Ask: what is the best number to reach you?' },
  { key: 'caller_type', label: 'Who are they?', type: 'choice', required: true, options: ['Carrier or owner-operator', 'Broker', 'Shipper', 'Driver', 'Dispatcher', 'Someone else'] },
];
const INTAKE_KIND = { 'Carrier or owner-operator': 'new', Broker: 'broker', Shipper: 'shipper', Driver: 'driver', Dispatcher: 'dispatcher' };
function drawIntake() {
  const head = el('div', { class: 'sp-script-h' }, [el('h2', null, 'New caller form'), el('span', { class: 'sp-chip new' }, 'New caller')]);
  refs.saved = el('span', { class: 'sp-saved' }, ui.saved);
  const body = el('div', { class: 'sp-step' }, [
    el('div', null, [el('div', { class: 'sp-step-n' }, 'Before the script'), el('div', { class: 'sp-step-t' }, 'Find out who is calling')]),
    el('div', { class: 'sp-say' }, [el('small', null, 'Say this'), el('p', null, ['"Thank you for calling LoadBoot, this is ', el('mark', null, first(S.me.name)),
      '. May I have your full name, please? And what is the best email and phone number to reach you?"'])]),
    el('div', { class: 'sp-tip' }, 'This caller is not in our system yet. Fill this form first. It is saved with the call and goes to the Command Center.'),
    el('div', { class: 'sp-fields' }, [el('div', { class: 'sp-sec' }, 'Type the answers here'), ...INTAKE.map(f => fieldNode(f))]),
  ]);
  const go = () => {
    if (INTAKE.some(f => f.required && !filled(f.key))) { ui.missing = true; toast('Fill the name and who they are first.', true); return drawScript(); }
    ui.missing = null;
    const sc = scriptFor(INTAKE_KIND[ui.answers.caller_type] || 'new');
    if (sc && sc.key) ui.scriptKey = sc.key;
    ui.phase = 'script'; ui.step = 0; queueSave(); drawScript();
    if (ui.answers.email && !ui.acct.email) { ui.acct.email = ui.answers.email; drawAcct(); }
  };
  mount(refs.script, [head, body, el('div', { class: 'sp-script-f' }, [refs.saved, el('span', { class: 'sp-sp' }), el('button', { class: 'sp-btn orange', type: 'button', onClick: go }, 'Continue to the script')])]);
  const fi = body.querySelector('input'); if (fi && !fi.value) { try { fi.focus({ preventScroll: true }); } catch (_) {} }
}

// ───────────── the caller's account (read only) ─────────────
function acctStatusChip(st) {
  const k = String(st || '').toLowerCase();
  const cls = /^(valid|verified|approved|active|waived)$/.test(k) ? 'green' : (/^(rejected|expired|blocked|suspended|paused)$/.test(k) ? 'red' : (/^(missing)$/.test(k) ? '' : 'amber'));
  return el('span', { class: 'sp-chip ' + cls }, pretty(k === 'valid' ? 'verified' : (k || 'unknown')));
}
function day(d) { const t = Date.parse(d); return isNaN(t) ? '' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function acctNode(a) {
  const facts = a.facts || {}, fk = Object.keys(facts), stuck = a.stuck || [], items = a.items || [];
  return el('div', { class: 'sp-acct' }, [
    el('div', { class: 'sp-acct-h' }, [el('span', { class: 'sp-chip dark' }, a.tag || 'Account'), el('b', null, a.name || ''), a.company && a.company !== a.name ? el('span', { class: 'sp-muted' }, a.company) : null,
      el('span', { class: 'sp-sp' }), el('small', null, 'Account'), acctStatusChip(a.status)]),
    stuck.length ? el('div', { class: 'sp-stuck' }, [el('h4', null, 'Where this account is stuck'), el('ul', null, stuck.map(x => el('li', null, [el('b', null, x.what + ': '), x.why])))])
                 : el('div', { class: 'sp-stuck ok' }, 'Nothing is blocking this account.'),
    a.next_step ? el('div', { class: 'sp-acct-next' }, [el('small', null, 'Next step for the caller'), a.next_step]) : null,
    a.status_note ? el('div', { class: 'sp-acct-next' }, [el('small', null, 'Note from our review'), a.status_note]) : null,
    fk.length ? el('div', { class: 'sp-facts' }, fk.map(k => el('div', { class: 'sp-fact' }, [el('small', null, k), el('span', null, String(facts[k]))]))) : null,
    items.length ? el('div', { class: 'sp-docs' }, [el('h4', null, 'Documents and checks'),
      ...items.map(i => { const good = /^(valid|verified|approved|waived)$/.test(String(i.status));
        return el('div', { class: 'sp-doc' }, [
          el('div', { class: 'sp-doc-n' }, [el('b', null, i.name), i.required ? null : el('span', { class: 'sp-muted' }, ' · optional'),
            !good && i.reason ? el('p', { class: 'sp-doc-why' }, [el('b', null, 'Reason: '), i.reason]) : null,
            i.expires ? el('p', { class: 'sp-muted' }, (Date.parse(i.expires) < Date.now() ? 'Expired ' : 'Valid until ') + day(i.expires)) : null]),
          acctStatusChip(i.status)]); })]) : null,
  ]);
}
function drawAcct() {
  if (!refs.acct || !ui || !refs.acct.isConnected) return;
  const A = ui.acct;
  const inp = el('input', { type: 'email', placeholder: 'Email on the caller\u2019s account', autocomplete: 'off', 'aria-label': 'Account email',
    onInput: (e) => { A.email = e.target.value; }, onKeydown: (e) => { if (e.key === 'Enter') pullAccount(); } });
  inp.value = A.email || '';
  const res = A.res;
  mount(refs.acct, el('div', { class: 'sp-pan-sec' }, [
    el('div', { class: 'sp-pan-h' }, [el('h3', null, 'Account'), el('span', null, 'Read only. Every search is recorded.')]),
    el('div', null, [
      el('div', { class: 'sp-acct-find' }, [inp, el('button', { class: 'sp-btn', type: 'button', disabled: A.busy, onClick: () => pullAccount() }, A.busy ? 'Looking…' : 'Pull account')]),
      el('div', { class: 'sp-acct-rule' }, 'Ask: "What email is on your LoadBoot account?" Before you share anything, check that the caller\u2019s name and company match what you see here. Share status only.'),
      A.err ? el('div', { class: 'sp-err' }, A.err) : null,
      res ? (res.accounts.length ? el('div', { class: 'sp-accts' }, res.accounts.map(acctNode))
        : el('div', { class: 'sp-empty', style: 'text-align:left;padding:10px 0' }, 'No account uses ' + res.email + '. Ask if they signed up with another email. If not, treat them as a new caller.')) : null,
    ]),
  ]));
}
async function pullAccount(quiet) {
  if (!ui || !S.call || ui.acct.busy) return;
  const A = ui.acct, email = String(A.email || '').trim();
  if (!email) { if (!quiet) { A.err = 'Ask the caller for the email on their account, then type it here.'; drawAcct(); } return; }
  A.busy = true; A.err = ''; drawAcct();
  try {
    const r = await rpc('sp_account_lookup', { p_call: S.call.id, p_email: email });
    if (!r || r.error) { A.err = quiet ? '' : ((r && r.error) || 'The account could not be opened.'); A.res = null; }
    else A.res = r;
  } catch (e) { A.err = quiet ? '' : e.message; }
  A.busy = false; drawAcct();
}

function drawReview(head, sc) {
  const fields = allFields(sc);
  const live = S.call && S.call.status === 'on_call';
  const outBox = el('div', { class: 'sp-opts' });
  const cbWrap = el('div', { class: 'sp-f wide' });
  const drawOut = () => {
    mount(outBox, OUTCOMES.map(o => el('button', { type: 'button', class: 'sp-opt' + (ui.outcome === o ? ' on' : ''), onClick: () => { ui.outcome = o; drawOut(); } }, o)));
    if (ui.outcome === 'Call back needed') {
      const dt = el('input', { type: 'datetime-local', id: 'sp-cbat', onInput: (e) => { ui.callbackAt = e.target.value; } }); dt.value = ui.callbackAt || '';
      mount(cbWrap, [el('label', { for: 'sp-cbat' }, 'When should we call back?'), dt]);
    } else clear(cbWrap);
  };
  drawOut();
  const note = el('textarea', { id: 'sp-note', placeholder: 'Anything the team should know that is not in the fields above.', onInput: (e) => { ui.note = e.target.value; queueSave(); } }); note.value = ui.note || '';
  const missBox = el('div');
  const body = el('div', { class: 'sp-step' }, [
    el('div', null, [el('div', { class: 'sp-step-n' }, 'Last step'), el('div', { class: 'sp-step-t' }, 'Check what you wrote, then send it')]),
    live ? el('div', { class: 'sp-tip' }, 'The caller is still on the line. Sending the record also ends the call.') : null,
    el('div', null, [el('div', { class: 'sp-sec', style: 'margin-bottom:8px' }, 'How did the call end? *'), outBox]),
    el('div', { class: 'sp-review' }, [
      ...fields.map(f => { const n = fieldNode(f); if (f.type === 'textarea') n.classList.add('wide'); return n; }),
      cbWrap,
      el('div', { class: 'sp-f wide' }, [el('label', { for: 'sp-note' }, 'Note for the team'), note]),
    ]),
    missBox,
  ]);
  const send = async (incomplete) => {
    if (!ui.outcome) { toast('Choose how the call ended.', true); return; }
    btn.disabled = true;
    try {
      const r = await rpc('sp_call_submit', { p_id: ui.id, p: { script_key: ui.scriptKey, answers: ui.answers, outcome: ui.outcome, note: ui.note,
        callback_at: ui.callbackAt ? new Date(ui.callbackAt).toISOString() : null, incomplete: !!incomplete } });
      if (r && r.error === 'missing') {
        ui.missing = r.missing || [];
        mount(missBox, el('div', { class: 'sp-missing' }, [
          'Still empty: ' + ui.missing.join(', ') + '. Fill them in, or ',
          el('button', { class: 'sp-link', style: 'padding:0;color:#991b1b;text-decoration:underline', type: 'button', onClick: () => send(true) }, 'send it as incomplete'), '.']));
        btn.disabled = false; return;
      }
      if (r && r.error) { toast(r.error, true); btn.disabled = false; return; }
      sentCard = { name: ui.answers.caller_name || callerName(S.call && S.call.caller), outcome: ui.outcome };
      ui = null; document.body.classList.remove('sp-focus');
      setTimeout(() => { sentCard = null; if (S) paint(); }, 2600);
      await poll();
    } catch (e) { toast(e.message, true); btn.disabled = false; }
  };
  const btn = el('button', { id: 'sp-send-rec', class: 'sp-btn orange', type: 'button', onClick: () => send(false) }, 'Send to Command Center');
  const foot = el('div', { class: 'sp-script-f' }, [
    el('button', { class: 'sp-btn ghost', type: 'button', onClick: () => { ui.phase = 'script'; drawScript(); } }, 'Back to the script'),
    refs.saved, el('span', { class: 'sp-sp' }), btn,
  ]);
  mount(refs.script, [head, body, foot]);
}

function drawSent() {
  mount(refs.stage, el('section', { class: 'sp-card sp-done' }, [
    el('div', { class: 'sp-tick' }, '✓'),
    el('h2', { style: 'font-size:1.2rem;margin-bottom:6px' }, 'Sent to the Command Center'),
    el('p', { class: 'sp-muted', style: 'margin:0' }, (sentCard.name || 'The call') + ' · ' + sentCard.outcome),
  ]));
}

async function hangup() {
  phone.hangup();
  try {
    const r = await rpc('sp_call_hangup', { p_id: ui.id });
    if (r && r.error) return toast(r.error, true);
    ui.phase = 'review';
    await poll();
    drawScript();
  } catch (e) { toast(e.message, true); }
}

function queueSave() {
  clearTimeout(saveTimer);
  if (refs.saved) refs.saved.textContent = 'Saving…';
  saveTimer = setTimeout(async () => {
    if (!ui) return;
    try {
      const r = await rpc('sp_call_save', { p_id: ui.id, p: { script_key: ui.scriptKey, answers: ui.answers, note: ui.note } });
      ui.saved = r && r.ok ? 'Saved ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) : 'Not saved';
    } catch (_) { if (ui) ui.saved = 'Not saved, will retry'; }
    if (refs.saved && ui) refs.saved.textContent = ui.saved;
  }, 900);
}

window.addEventListener('pointerdown', armAudio, { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S) poll(); });
boot();
