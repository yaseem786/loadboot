// The dialer's voice engine (bl_dial_0351, native). The web dialer (app/shared/dialer.js) runs the Telnyx WebRTC SDK in
// the page; the app runs the SAME vendored SDK file (lib/agent-telnyx-sdk.ts, generated from
// app/shared/vendor/telnyx-webrtc.js) inside one hidden 1x1 WebView, so signalling, codecs and call states are the web's.
// This file is the bridge: the static page the WebView loads, the commands sent into it (injectJavaScript) and the SDK
// events that come back (postMessage). Every decision — who may call, which number, the terms gate, the reports to
// the server — stays in lib/agent-dialer.ts; the page only drives the SDK and plays the far side's audio.
import { TELNYX_SDK_SOURCE } from './agent-telnyx-sdk';

/** the page's origin: a secure context, so getUserMedia / RTCPeerConnection are allowed in the WebView */
export const ENGINE_BASE_URL = 'https://loadboot.com';

export type CallInfo = {
  id: string;
  state: string;
  direction: 'inbound' | 'outbound' | string;
  cause: string | null;
  sipCode: number | null;
  /** the caller's number on an inbound call (options.remoteCallerNumber || options.callerNumber) */
  remote: string;
  ids: { call_control_id?: string; session_id?: string; leg_id?: string };
};
export type EngineEvent =
  | { t: 'boot'; media: boolean; secure: boolean }
  | { t: 'ready' }
  | { t: 'error'; msg: string; load?: boolean }
  | { t: 'close' }
  | { t: 'call'; call: CallInfo }
  | { t: 'mediaError' }
  | { t: 'placed'; ref: number; id: string }
  | { t: 'placeErr'; ref: number; msg: string }
  | { t: 'answerErr'; msg: string }
  | { t: 'devices'; ok: boolean; mics: { deviceId: string; label: string }[] }
  | { t: 'gone' }
  | { t: 'log'; msg: string };
export type EngineCmd =
  | { c: 'login'; token: string }
  | { c: 'logout' }
  | { c: 'call'; ref: number; o: Record<string, unknown> }
  | { c: 'answer'; id: string; micId?: string }
  | { c: 'hangup'; id: string }
  | { c: 'mute'; id: string; on: boolean }
  | { c: 'hold'; id: string; on: boolean }
  | { c: 'dtmf'; id: string; d: string }
  | { c: 'devices' }
  | { c: 'tone'; f: number[]; ms: number; vol?: number }
  | { c: 'ring'; on: boolean };

// ---------------------------------------------------------------- the page (our own static HTML, no remote content)
// The SDK is an ES module: it is handed to the page as a string and imported from a Blob URL (dynamic import()).
// Ring and DTMF tones are the web's Web Audio oscillators (dialer.js tone/ringStart), so they sound the same.
const PAGE_JS = `
(function(){
var SDK=null,client=null,calls={},actx=null,ringT=null;
function post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}}
function info(c){var t=c.telnyxIDs||{},o=c.options||{};return{id:c.id,state:c.state,direction:c.direction,cause:c.cause||null,sipCode:c.sipCode||null,remote:o.remoteCallerNumber||o.callerNumber||'',ids:{call_control_id:t.telnyxCallControlId,session_id:t.telnyxSessionId,leg_id:t.telnyxLegId}}}
function sdk(){if(SDK)return Promise.resolve(SDK);var u=URL.createObjectURL(new Blob([window.__TX],{type:'text/javascript'}));return import(u).then(function(m){SDK=m;return m})}
function ac(){try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();if(actx.state==='suspended')actx.resume()}catch(e){}return actx}
function tone(f,ms,vol){var c=ac();if(!c)return;var g=c.createGain();g.gain.value=vol||0.06;g.connect(c.destination);f.forEach(function(x){var o=c.createOscillator();o.frequency.value=x;o.connect(g);o.start();o.stop(c.currentTime+ms/1000)});setTimeout(function(){try{g.disconnect()}catch(e){}},ms+60)}
function bind(c){try{var a=document.getElementById('lbd-remote');var rs=c.remoteStream;if(rs&&a.srcObject!==rs)a.srcObject=rs;a.muted=false;a.volume=1;var p=a.play();if(p&&p.catch)p.catch(function(){})}catch(e){}}
function teardown(){try{if(client){client.off&&client.off('telnyx.notification');client.disconnect()}}catch(e){}client=null;calls={}}
function err(e){return String((e&&e.message)||e)}
var H={
login:function(m){sdk().then(function(S){teardown();var me=new S.TelnyxRTC({login_token:m.token});client=me;me.remoteElement='lbd-remote';
 me.on('telnyx.ready',function(){if(client===me)post({t:'ready'})});
 me.on('telnyx.error',function(e){if(client===me)post({t:'error',msg:(e&&e.error&&e.error.message)||(e&&e.message)||'Phone service error'})});
 me.on('telnyx.socket.close',function(){if(client===me)post({t:'close'})});
 me.on('telnyx.socket.error',function(){if(client===me)post({t:'close'})});
 me.on('telnyx.notification',function(n){if(client!==me||!n)return;if(n.type==='userMediaError'){post({t:'mediaError'});return}if(n.type!=='callUpdate'||!n.call)return;var c=n.call;calls[c.id]=c;if(c.state==='early'||c.state==='active')bind(c);post({t:'call',call:info(c)});if(c.state==='destroy'||c.state==='purge')delete calls[c.id]});
 me.connect()}).catch(function(e){post({t:'error',msg:err(e),load:true})})},
logout:function(){teardown()},
call:function(m){try{if(!client)throw new Error('Phone is not connected');ac();var c=client.newCall(m.o);calls[c.id]=c;post({t:'placed',ref:m.ref,id:c.id})}catch(e){post({t:'placeErr',ref:m.ref,msg:err(e)})}},
answer:function(m){var c=calls[m.id];if(!c)return;ac();try{var o={remoteElement:'lbd-remote'};if(m.micId)o.micId=m.micId;c.answer(o)}catch(e){post({t:'answerErr',msg:err(e)})}},
hangup:function(m){var c=calls[m.id];if(c)try{c.hangup()}catch(e){}},
mute:function(m){var c=calls[m.id];if(c)try{m.on?c.muteAudio():c.unmuteAudio()}catch(e){}},
hold:function(m){var c=calls[m.id];if(c)try{m.on?c.hold():c.unhold()}catch(e){}},
dtmf:function(m){var c=calls[m.id];if(c)try{c.dtmf(String(m.d))}catch(e){}},
devices:function(){try{navigator.mediaDevices.enumerateDevices().then(function(d){post({t:'devices',ok:true,mics:d.filter(function(x){return x.kind==='audioinput'&&x.deviceId}).map(function(x){return{deviceId:x.deviceId,label:x.label||''}})})}).catch(function(){post({t:'devices',ok:false,mics:[]})})}catch(e){post({t:'devices',ok:false,mics:[]})}},
tone:function(m){tone(m.f,m.ms,m.vol)},
ring:function(m){if(ringT){clearInterval(ringT);ringT=null}if(!m.on)return;var b=function(){tone([440,480],900,0.09)};b();ringT=setInterval(b,2600)}
};
window.__lbd=function(m){try{var f=H[m.c];if(f)f(m)}catch(e){post({t:'log',msg:err(e)})}};
post({t:'boot',media:!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia),secure:!!window.isSecureContext});
})();`;

let page: string | null = null;
/** the WebView's HTML (built once): the remote-audio element, the SDK source as a string, the command handler */
export function enginePage(): string {
  if (page) return page;
  // a JSON string is a valid JS string literal; "</" is written "<\/" so the SDK text can never close the <script>
  const tx = JSON.stringify(TELNYX_SDK_SOURCE).replace(/<\//g, '<\\/').replace(/<!--/g, '<\\!--');
  page =
    '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;background:transparent"><audio id="lbd-remote" autoplay playsinline></audio>' +
    '<script>window.__TX=' +
    tx +
    ';</script><script>' +
    PAGE_JS +
    '</script></body></html>';
  return page;
}

// ---------------------------------------------------------------- the bridge (one engine per app)
type Sink = { injectJavaScript: (js: string) => void };
let sink: Sink | null = null;
let booted = false;
let queue: EngineCmd[] = [];
const subs = new Set<(e: EngineEvent) => void>();
let refN = 0;
const waits = new Map<number, { ok: (id: string) => void; no: (e: Error) => void }>();

const run = (cmd: EngineCmd) => sink && sink.injectJavaScript('window.__lbd&&window.__lbd(' + JSON.stringify(cmd) + ');true;');

/** the engine component hands its WebView here (null when it unmounts or its page is reloading) */
export function engineAttach(s: Sink | null) {
  sink = s;
  booted = false;
}
/** a message from the page (WebView onMessage) */
export function engineMessage(raw: string) {
  let e: EngineEvent;
  try {
    e = JSON.parse(raw);
  } catch {
    return;
  }
  if (e.t === 'boot') {
    booted = true;
    const q = queue;
    queue = [];
    q.forEach(run);
  }
  if (e.t === 'placed' || e.t === 'placeErr') {
    const w = waits.get(e.ref);
    waits.delete(e.ref);
    if (w) {
      if (e.t === 'placed') w.ok(e.id);
      else w.no(new Error(e.msg));
    }
    return;
  }
  if (e.t === 'log') console.log('[dialer engine]', e.msg);
  subs.forEach((f) => f(e));
}
/** the page died (Android renderer gone / iPhone content process ended): the engine remounts, the client is lost */
export function engineGone() {
  booted = false;
  waits.forEach((w) => w.no(new Error('The phone engine restarted')));
  waits.clear();
  subs.forEach((f) => f({ t: 'gone' }));
}
export function engineSend(cmd: EngineCmd) {
  if (sink && booted) run(cmd);
  else if (cmd.c === 'login' || cmd.c === 'logout') queue = [...queue.filter((q) => q.c !== 'login' && q.c !== 'logout'), cmd];
}
/** client.newCall(o) → the SDK call id */
export function engineCall(o: Record<string, unknown>): Promise<string> {
  const ref = ++refN;
  return new Promise((ok, no) => {
    if (!sink || !booted) return no(new Error('Phone is not connected'));
    waits.set(ref, { ok, no });
    run({ c: 'call', ref, o });
    setTimeout(() => {
      const w = waits.get(ref);
      if (w) {
        waits.delete(ref);
        w.no(new Error('The phone did not answer'));
      }
    }, 15000);
  });
}
export function onEngine(f: (e: EngineEvent) => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}
