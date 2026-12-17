// LoadBoot — Call Support Portal: the agent's browser phone (bl_sp_0661).
// One Telnyx WebRTC registration per seated agent. The token comes from the telnyx-token edge function
// ({ portal: 'support' }); the Telnyx API key never reaches the browser. The portal screen is still driven by the
// server (sp_bootstrap): this module only carries the sound and answers / ends the phone leg.
// Same SDK and the same lessons as app/shared/dialer.js (stale-client guard, bind the remote stream ourselves).
import { getClient } from '../shared/supabaseClient.js';

let SDK = null, client = null, call = null;
let state = 'off';        // off | connecting | ready | error | mic
let msg = '';
let want = false, muted = false, micOk = false, reg = false;
let beatTimer = null, retryTimer = null, retry = 0;
let listener = () => {};

const audio = document.createElement('audio');
audio.id = 'sp-remote'; audio.autoplay = true; audio.setAttribute('playsinline', '');
audio.style.display = 'none';
document.body.appendChild(audio);

const MIC_MSG = 'The microphone is blocked, so the caller cannot hear you. Allow it with the icon in the address bar, then press Answer again.';
function emit() { try { listener(); } catch (_) {} }
function set(st, m) { state = st; msg = m || ''; emit(); }

async function rpc(name, args) {
  const sb = await getClient();
  const { data, error } = await sb.rpc(name, args || {});
  if (error) throw new Error(error.message);
  return data;
}
async function token() {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-token', { body: { portal: 'support' } });
  if (error) {
    let m = 'Could not reach the phone service.';
    try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (_) {}
    throw new Error(m);
  }
  if (!data || !data.token) throw new Error((data && data.error) || 'Could not get a phone token.');
  return data.token;
}
function beat(on) { rpc('sp_phone_beat', { p_on: on }).catch(() => {}); }
function startBeat() { stopBeat(); beat(true); beatTimer = setInterval(() => { if (state === 'ready') beat(true); }, 30000); }
function stopBeat() { clearInterval(beatTimer); beatTimer = null; }

// Ask for the microphone only when it is needed: when the agent answers a caller. Going Ready registers the phone
// (so calls can ring this browser) without touching the microphone.
async function askMic() {
  if (micOk) return true;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach(t => t.stop());
    micOk = true; return true;
  } catch (_) { return false; }
}

function teardown() {
  reg = false;
  try { if (client) { client.off && client.off('telnyx.notification'); client.disconnect(); } } catch (_) {}
  client = null;
}
function scheduleRetry() {
  if (retryTimer || !want || call) return;
  const wait = Math.min(30000, 2000 * Math.pow(2, retry++));
  retryTimer = setTimeout(() => { retryTimer = null; if (want) connect(); }, wait);
}

async function connect() {
  if (!want) return;
  clearTimeout(retryTimer); retryTimer = null;
  set('connecting');
  try {
    if (!SDK) SDK = await import('../shared/vendor/telnyx-webrtc.js');
    const t = await token();
    if (!want) return;
    teardown();
    client = new SDK.TelnyxRTC({ login_token: t });
    const me = client;      // events from a client we already replaced must not touch the new one
    client.remoteElement = 'sp-remote';
    client.on('telnyx.ready', () => { if (client !== me) return; retry = 0; reg = true; set('ready'); startBeat(); });
    client.on('telnyx.error', (e) => { if (client !== me) return; if (state !== 'ready') set('error', (e && e.error && e.error.message) || (e && e.message) || 'Phone service error'); });
    const lost = () => { if (client !== me) return; reg = false; stopBeat(); beat(false); set('connecting'); scheduleRetry(); };
    client.on('telnyx.socket.close', lost);
    client.on('telnyx.socket.error', lost);
    client.on('telnyx.notification', (n) => { if (client === me) onNotification(n); });
    client.connect();
  } catch (e) {
    stopBeat(); beat(false);
    set('error', String((e && e.message) || e));
    scheduleRetry();
  }
}

function onNotification(n) {
  if (!n) return;
  if (n.type === 'userMediaError') { micOk = false; set('mic', MIC_MSG); return; }
  if (n.type !== 'callUpdate' || !n.call) return;
  const sdk = n.call, st = sdk.state;
  if (!call && sdk.direction === 'inbound' && st === 'ringing') { call = { sdk, state: 'ringing' }; muted = false; emit(); return; }
  if (!call || call.sdk !== sdk) { if (call && sdk.direction === 'inbound' && st === 'ringing') { try { sdk.hangup(); } catch (_) {} } return; }   // busy: a second call is declined
  call.state = st;
  if (st === 'early' || st === 'active') {
    try { const rs = sdk.remoteStream; if (rs && audio.srcObject !== rs) audio.srcObject = rs; audio.muted = false; audio.volume = 1; const p = audio.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  }
  if (st === 'hangup' || st === 'destroy' || st === 'purge') {
    call = null; muted = false;
    if (!want) { stopBeat(); beat(false); teardown(); state = 'off'; msg = ''; }   // went Away during the call
    else if (state === 'mic' && reg) set('ready');   // the microphone is asked again on the next call
    else if (state !== 'ready') scheduleRetry();
  }
  emit();
}

export const phone = {
  onChange(fn) { listener = fn || (() => {}); },
  get state() { return state; },
  get msg() { return msg; },
  get muted() { return muted; },
  get ringing() { return !!(call && call.state === 'ringing'); },
  get live() { return !!(call && call.state === 'active'); },
  get hasCall() { return !!call; },
  // The agent pressed "Ready for calls" (and real calls are on): connect, and stay connected.
  start() { if (want) return; want = true; retry = 0; connect(); },
  // Away / signed out / real calls switched off: let the line go. A call that is up is not cut.
  stop() {
    if (!want && state === 'off') return;
    want = false; clearTimeout(retryTimer); retryTimer = null;
    if (call) return;
    stopBeat(); beat(false); teardown(); set('off');
  },
  // Resolves true once the phone leg is answered. The browser asks for the microphone here, the first time.
  async answer() {
    if (!call || !call.sdk) return false;
    if (!(await askMic())) { set('mic', MIC_MSG); return false; }
    if (!call || !call.sdk) return false;          // the caller hung up while the browser was asking
    if (state === 'mic') set(reg ? 'ready' : state);
    try { call.sdk.answer({ remoteElement: 'sp-remote' }); return true; } catch (_) { return false; }
  },
  hangup() { if (call && call.sdk) { try { call.sdk.hangup(); } catch (_) {} } },
  toggleMute() {
    if (!call || !call.sdk) return;
    try { muted ? call.sdk.unmuteAudio() : call.sdk.muteAudio(); muted = !muted; } catch (_) {}
    emit();
  },
};
