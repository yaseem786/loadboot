// voice-note.js — ONE WhatsApp-style voice-note player for every chat on the web (bl_ui_0648)
//
// Used by the 3-way dispatcher thread (thread-chat.js), the dispatcher's WhatsApp dock (dialer-wa.js) and
// Command Center's WhatsApp inbox (whatsappLive.js), so a voice note looks and works the same everywhere.
// The native twin is `VoiceNote` in mobile/src/components/thread-chat.tsx — change both together.
//
//   [ ▶ ]  ▂▅▇▃▆█▅▂▃▆▇▅▃ ●▂▃▅▂▃   [ avatar + mic ]
//          0:12                    (while playing the avatar becomes a 1× / 1.5× / 2× speed pill)
//
//   • play / pause; only one voice note plays at a time, anywhere on the page
//   • the wave fills as it plays; tap or drag on the wave to jump
//   • speed 1× → 1.5× → 2× (kept for the next note, like WhatsApp)
//   • the mic is green until you have played that note once, then blue
// The wave is the note's REAL loudness (bl_ui_0649): the recorder measures it and sends it with the note as
// `wave` (32 hex characters, 0 = silence … f = loudest). A note without one (older notes, WhatsApp notes) gets an
// id-seeded wave first, then its real one once the audio has loaded here (measured from the file, kept per browser).
//
// Colours come from CSS variables, so each chat sets its own: --vn-on (played bars + dot), --vn-off
// (unplayed bars), --vn-ink (play button + time).

const BARS = 32;
const MIC = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3z"/><path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V21h-2a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2h-2v-3.08A7 7 0 0 0 19 11z"/></svg>';
const PLAY = '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>';
const PAUSE = '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>';

export const VN_CSS = `
.vn{display:flex;align-items:center;gap:8px;width:262px;max-width:100%;padding:3px 0 1px;color:var(--vn-ink,inherit);
  --vn-on:#0883F7;--vn-off:rgba(100,116,139,.42);user-select:none;-webkit-user-select:none}
.vn-play{flex:none;width:36px;height:36px;border:0;background:none;padding:0;color:var(--vn-ink,inherit);display:grid;place-items:center;cursor:pointer;opacity:.85;border-radius:50%}
.vn-play:hover{opacity:1}.vn-play:disabled{opacity:.35;cursor:default}
.vn-play.load{animation:vnspin 1s linear infinite;opacity:.5}
@keyframes vnspin{to{transform:rotate(360deg)}}
.vn-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;padding-top:14px}
.vn-wave{position:relative;height:28px;display:flex;align-items:center;gap:2px;cursor:pointer;touch-action:none}
.vn-wave i{flex:1;min-width:2px;max-width:3.5px;border-radius:3px;background:var(--vn-off);transition:background .08s}
.vn-wave i.on{background:var(--vn-on)}
.vn-dot{position:absolute;top:50%;left:0;width:13px;height:13px;margin:-6.5px 0 0 -6.5px;border-radius:50%;background:var(--vn-on);
  box-shadow:0 1px 3px rgba(0,0,0,.3);pointer-events:none;transition:transform .12s}
.vn-wave:active .vn-dot{transform:scale(1.25)}
.vn-t{font-size:11px;line-height:13px;opacity:.72;font-variant-numeric:tabular-nums;min-height:13px}
.vn-side{flex:none;position:relative;width:46px;height:46px;display:grid;place-items:center}
.vn-av{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;color:#fff;font:800 17px/1 Inter,system-ui,sans-serif;overflow:hidden}
.vn-av img{width:100%;height:100%;object-fit:cover}
.vn-mic{position:absolute;left:-5px;bottom:-1px;width:20px;height:20px;display:grid;place-items:center;color:#25D366;filter:drop-shadow(0 0 1.5px var(--vn-halo,#fff)) drop-shadow(0 0 1px var(--vn-halo,#fff))}
.vn.heard .vn-mic{color:#53bdeb}
.vn.mine .vn-mic{color:var(--vn-on)}
.vn-sp{display:none;min-width:40px;height:26px;padding:0 9px;border:0;border-radius:13px;background:rgba(100,116,139,.28);color:var(--vn-ink,inherit);
  font:800 12.5px/26px Inter,system-ui,sans-serif;cursor:pointer;font-variant-numeric:tabular-nums}
.vn.live .vn-av,.vn.live .vn-mic{display:none}.vn.live .vn-sp{display:block}
.vn.bare{flex:1;width:auto;min-width:0;gap:6px;padding:0}.vn.bare .vn-mid{padding-top:0}.vn.bare .vn-side{display:none}
.vn.bare>.vn-t{flex:none;min-width:36px;font-weight:800;font-size:14px;line-height:18px;opacity:1}
`;

let cssIn = false;
function css() {
  if (cssIn || typeof document === 'undefined') return; cssIn = true;
  const s = document.createElement('style'); s.setAttribute('data-vn', '1'); s.textContent = VN_CSS; document.head.appendChild(s);
}

export function mmss(s) { s = Math.max(0, Math.round(Number(s) || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

// the same id always gives the same wave: a seeded walk, smoothed, with quieter ends like real speech
export function waveFor(seed, n = BARS) {
  let h = 2166136261; const str = String(seed || 'voice');
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const raw = []; for (let i = 0; i < n; i++) raw.push(rnd());
  return raw.map((v, i) => {
    const a = raw[i - 1] ?? v; const b = raw[i + 1] ?? v;
    const edge = Math.min(1, (i + 1) / 3, (n - i) / 3);
    return Math.max(0.16, Math.min(1, (0.35 * a + 0.4 * v + 0.25 * b) * 1.25 * (0.55 + 0.45 * edge)));
  });
}

// ---- the real wave (bl_ui_0649) - the same code is in mobile/src/components/thread-chat.tsx
// dB samples (any number, -160…0) → 32 hex characters: each bar is the loudest sample in its slice, mapped from
// -50 dB (silent) to 0 dB, then scaled so the loudest bar is f. All silence → null (keep the seeded wave).
export function waveHexFromDb(db, n = BARS) {
  const xs = (db || []).filter((v) => typeof v === 'number' && isFinite(v)).map((v) => Math.max(0, Math.min(1, (v + 50) / 50)));
  if (!xs.length) return null;
  const out = [];
  for (let i = 0; i < n; i++) {
    if (xs.length >= n) { let m = 0; for (let j = Math.floor(i * xs.length / n); j < Math.max(Math.floor((i + 1) * xs.length / n), Math.floor(i * xs.length / n) + 1); j++) m = Math.max(m, xs[j]); out.push(m); }
    else { const f = xs.length === 1 ? 0 : i * (xs.length - 1) / (n - 1); const lo = Math.floor(f); const hi = Math.min(xs.length - 1, lo + 1); out.push(xs[lo] + (xs[hi] - xs[lo]) * (f - lo)); }
  }
  const top = Math.max(...out); if (top < 0.05) return null;
  return out.map((v) => Math.round((v / top) * 15).toString(16)).join('');
}
/** 32 hex characters → bar heights 0.12…1, or null when it is not a wave */
export function waveFromHex(h) {
  if (typeof h !== 'string' || !/^[0-9a-f]{32}$/.test(h)) return null;
  return [...h].map((c) => 0.12 + 0.88 * (parseInt(c, 16) / 15));
}
/** a recorded or downloaded audio file → its wave (32 hex), measured in 50 ms windows; null if it cannot be decoded */
export async function measureWave(blob) {
  try {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC || !blob) return null;
    const buf = await new OAC(1, 44100, 44100).decodeAudioData(await blob.arrayBuffer());
    const d = buf.getChannelData(0); const w = Math.max(1, Math.round(buf.sampleRate * 0.05)); const db = [];
    for (let i = 0; i < d.length; i += w) { let q = 0; const e = Math.min(d.length, i + w); for (let j = i; j < e; j++) q += d[j] * d[j]; const rms = Math.sqrt(q / (e - i)); db.push(rms > 0 ? 20 * Math.log10(rms) : -160); }
    return waveHexFromDb(db);
  } catch (_) { return null; }
}
// waves measured here for notes that came without one (WhatsApp, older notes), so they show at once next time
const WAVE_KEY = 'lb_vn_wave';
function waveCache() { try { return JSON.parse(localStorage.getItem(WAVE_KEY) || '{}') || {}; } catch (_) { return {}; } }
function waveKeep(id, hex) {
  if (!id || !hex) return;
  try { const c = waveCache(); delete c[id]; c[id] = hex; const ks = Object.keys(c); for (const k of ks.slice(0, Math.max(0, ks.length - 300))) delete c[k]; localStorage.setItem(WAVE_KEY, JSON.stringify(c)); } catch (_) {}
}

// "heard" = this browser has played the note at least once (WhatsApp's green → blue mic)
const HEARD_KEY = 'lb_vn_heard';
function heardSet() { try { return new Set(JSON.parse(localStorage.getItem(HEARD_KEY) || '[]')); } catch (_) { return new Set(); } }
function markHeard(id) {
  if (!id) return;
  try { const s = heardSet(); s.delete(id); s.add(id); localStorage.setItem(HEARD_KEY, JSON.stringify([...s].slice(-400))); } catch (_) {}
}

let current = null;          // the player that is playing now (one at a time)
let rate = 1;                // speed carries over to the next note, like WhatsApp
try { rate = Number(sessionStorage.getItem('lb_vn_rate')) || 1; } catch (_) {}
const RATES = [1, 1.5, 2];

/**
 * voiceNote({ id, url, getUrl, dur, wave, initial, color, photo, mine, onError })
 *   id       stable id (path / message id) — seeds the wave and remembers "heard"
 *   url | getUrl   the audio, or an async function that returns it (signed URLs are fetched on first play)
 *   dur      seconds, if known (shown before the file has loaded)
 *   wave     the note's real wave (32 hex, sent by the recorder); without it the wave is measured from the audio here
 *   initial / color / photo   the avatar on the right (photo wins)
 *   preload  fetch the audio now, so the length shows before the first play (WhatsApp notes carry no length)
 *   mine     my own note (its mic takes the bubble's colour; it is never "unheard")
 *   bare     the recorder's paused preview: no avatar / speed pill, the clock on the right, never "heard"
 */
export function voiceNote(o) {
  css();
  const el = (tag, cls, html) => { const x = document.createElement(tag); if (cls) x.className = cls; if (html != null) x.innerHTML = html; return x; };
  const root = el('div', 'vn' + (o.bare ? ' bare' : o.mine ? ' mine' : heardSet().has(o.id) ? ' heard' : ''));
  const play = el('button', 'vn-play', PLAY); play.type = 'button'; play.setAttribute('aria-label', 'Play voice note');
  const mid = el('div', 'vn-mid'); const wave = el('div', 'vn-wave'); const dot = el('span', 'vn-dot'); const t = el('div', 'vn-t');
  const real = waveFromHex(o.wave) || waveFromHex(waveCache()[o.id]);
  const hpx = (v) => Math.round(4 + v * 22) + 'px';
  const bars = (real || waveFor(o.id)).map((v) => { const b = el('i'); b.style.height = hpx(v); wave.appendChild(b); return b; });
  // no real wave yet: measure the audio once it is fetched (blob: URLs and storage links both read with fetch)
  const measure = real ? null : async (src) => {
    try { const hex = await measureWave(await (await fetch(src)).blob()); const hs = waveFromHex(hex); if (!hs) return; waveKeep(o.id, hex); hs.forEach((v, i) => { if (bars[i]) bars[i].style.height = hpx(v); }); } catch (_) {}
  };
  wave.appendChild(dot); wave.setAttribute('role', 'slider'); wave.setAttribute('aria-label', 'Voice note position'); wave.tabIndex = -1;
  mid.append(wave); if (!o.bare) mid.append(t);
  const side = el('div', 'vn-side'); const av = el('div', 'vn-av');
  if (o.photo) { const im = el('img'); im.alt = ''; im.src = o.photo; av.appendChild(im); } else av.textContent = (o.initial || '•').slice(0, 2).toUpperCase();
  av.style.background = o.color || '#64748b';
  const mic = el('span', 'vn-mic', MIC); const sp = el('button', 'vn-sp'); sp.type = 'button'; sp.setAttribute('aria-label', 'Playback speed');
  side.append(av, mic, sp);
  root.append(play, mid, o.bare ? t : side);

  let au = null; let total = Number(o.dur) || 0; let pos = 0; let dragging = false;
  const fmtRate = () => (rate === 1.5 ? '1.5×' : rate + '×');
  sp.textContent = fmtRate();
  const draw = () => {
    const p = total > 0 ? Math.min(1, pos / total) : 0;
    const k = Math.round(p * bars.length);
    bars.forEach((b, i) => b.classList.toggle('on', i < k));
    dot.style.left = (p * 100) + '%';
    t.textContent = mmss(au && (!au.paused || pos > 0) ? pos : total);
    wave.setAttribute('aria-valuenow', String(Math.round(pos)));
  };
  const icon = (on) => { play.innerHTML = on ? PAUSE : PLAY; play.setAttribute('aria-label', on ? 'Pause voice note' : 'Play voice note'); };
  const live = (on) => root.classList.toggle('live', on);
  draw();

  let loading = null;   // one fetch, even if preload, a tap on play and a drag on the wave all ask at once
  function ensure() {
    if (au) return Promise.resolve(au);
    if (loading) return loading;
    play.classList.add('load'); play.disabled = true;
    loading = (async () => {
      const src = o.url || (o.getUrl ? await o.getUrl() : null);
      if (!src) throw new Error('no audio');
      const a = new Audio(); a.preload = 'auto';
      const len = () => { if (isFinite(a.duration) && a.duration > 0) { total = a.duration; draw(); } };
      a.addEventListener('loadedmetadata', len); a.addEventListener('durationchange', len);
      a.addEventListener('timeupdate', () => { if (!dragging) { pos = a.currentTime; if (pos > total) total = pos; draw(); } });
      a.addEventListener('play', () => { icon(true); live(true); });
      a.addEventListener('pause', () => { icon(false); if (current === api) current = null; });
      a.addEventListener('ended', () => { icon(false); live(false); pos = 0; draw(); if (current === api) current = null; });
      a.src = src; au = a; if (measure) measure(src);
      return a;
    })().finally(() => { loading = null; play.classList.remove('load'); play.disabled = false; });
    return loading;
  }
  async function toggle() {
    try {
      const a = await ensure();
      if (!a.paused) { a.pause(); return; }
      if (current && current !== api) current.pause();
      document.querySelectorAll('audio').forEach((x) => { try { x.pause(); } catch (_) {} });
      current = api; a.playbackRate = rate;
      if (total > 0 && a.currentTime >= total - 0.05) a.currentTime = 0;
      await a.play();
      if (!o.mine && !o.bare) { markHeard(o.id); root.classList.add('heard'); }
    } catch (e) { t.textContent = 'Cannot play'; if (o.onError) o.onError(e); }
  }
  const api = { el: root, pause: () => { if (au && !au.paused) au.pause(); }, setRate: (r) => { if (au) au.playbackRate = r; sp.textContent = fmtRate(); } };

  if (o.preload) ensure().catch(() => { t.textContent = 'Audio unavailable'; play.disabled = true; });
  play.addEventListener('click', toggle);
  sp.addEventListener('click', (e) => {
    e.stopPropagation();
    rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    try { sessionStorage.setItem('lb_vn_rate', String(rate)); } catch (_) {}
    api.setRate(rate);
  });
  // tap or drag on the wave to jump; before the first play the jump is kept and playing starts there
  const at = (e) => { const r = wave.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  wave.addEventListener('pointerdown', (e) => {
    e.preventDefault(); dragging = true; try { wave.setPointerCapture(e.pointerId); } catch (_) {}
    const ready = ensure().catch(() => null);
    const move = (ev) => { if (total > 0) { pos = at(ev) * total; draw(); } };
    const up = async (ev) => {
      move(ev);
      wave.removeEventListener('pointermove', move); wave.removeEventListener('pointerup', up); wave.removeEventListener('pointercancel', up);
      const a = await ready; dragging = false;
      if (a && total > 0) { try { a.currentTime = pos; } catch (_) {} if (pos > 0) live(true); }
    };
    move(e); wave.addEventListener('pointermove', move); wave.addEventListener('pointerup', up); wave.addEventListener('pointercancel', up);
  });
  return api;
}
