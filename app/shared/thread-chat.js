// thread-chat.js — one WhatsApp-style chat for the 3-way dispatcher thread
// (dispatcher · carrier · LoadBoot). bl_ui_0502
//
// Used by CC Dispatcher 360, CC Dispatchers, the carrier's Dispatcher desk and the
// dispatcher workspace, so every side reads and writes the thread the same way:
//   • bubbles — mine on the right, others on the left, sender colour by role
//   • line breaks kept, links / e-mails / phones clickable (no innerHTML anywhere)
//   • day separators, grouped consecutive messages, time + delivery tick
//   • auto-growing composer: Enter sends, Shift+Enter = new line (touch: button sends)
//   • optimistic send with Retry, draft kept per thread, 4000-char guard
//   • polls while visible, marks read, "new messages" jump when scrolled up
//   • reply to a specific message (quote shown on the bubble, tap it to jump) — bl_thread_0569
//   • "Translate" under a message others wrote: each user picks a reading language once — bl_ui_0650
//   • Command Center picks a department; staff messages read "LoadBoot Support", "LoadBoot Billing", …
// Plain DOM only — no dependency on any portal's h()/el() helper.
import { dispatcherThreadList, dispatcherThreadSend, dispatcherThreadMarkRead, msgLangGet, msgLangSet, threadTranslate } from './api.js';
import { getClient } from './supabaseClient.js';
import { getUser } from './session.js';
import { voiceNote, measureWave } from './voice-note.js';   // bl_ui_0648 — the one WhatsApp-style voice player (native twin: VoiceNote in thread-chat.tsx)

// ---- bl_thread_0646: photos, files and voice notes. Private bucket `thread-media`, path <assignment>/<my uid>/<file>;
// the server checks every path again when the message is sent, and only the people of the thread can read a file.
const MEDIA = 'thread-media';
const ATT_MAX = 4; const FILE_MAX = 12 * 1024 * 1024; const VOICE_MAX_S = 180;
const urlCache = new Map();   // path -> { url, at }
async function mediaUrl(path) {
  const c = urlCache.get(path); if (c && Date.now() - c.at < 50 * 60e3) return c.url;
  const sb = await getClient();
  const { data, error } = await sb.storage.from(MEDIA).createSignedUrl(path, 3600);
  if (error || !data) throw new Error('Could not open the file.');
  urlCache.set(path, { url: data.signedUrl, at: Date.now() }); return data.signedUrl;
}
// phone photos are 3-8 MB: draw them down to 1600 px JPEG first, so they send fast on a truck-stop connection
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.82));
    return blob && blob.size < file.size ? new File([blob], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch (_) { return file; }
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/wav': 'wav', 'video/webm': 'webm' };
async function mediaUpload(assignment, file) {
  const type = String(file.type || '').split(';')[0];
  if (!EXT[type]) throw new Error('Only photos, PDF files and voice notes can be sent here.');
  if (file.size > FILE_MAX) throw new Error('That file is larger than 12 MB.');
  const sb = await getClient(); const user = await getUser();
  if (!user) throw new Error('Please sign in again.');
  const path = assignment + '/' + user.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '.' + EXT[type];
  const { error } = await sb.storage.from(MEDIA).upload(path, file, { contentType: type, upsert: false });
  if (error) throw new Error(error.message || 'Upload failed.');
  return path;
}
const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB');
const svg = (d, n = 20) => { const x = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); x.setAttribute('viewBox', '0 0 24 24'); x.setAttribute('width', n); x.setAttribute('height', n); x.setAttribute('fill', 'none'); x.setAttribute('stroke', 'currentColor'); x.setAttribute('stroke-width', '2'); x.setAttribute('stroke-linecap', 'round'); x.setAttribute('stroke-linejoin', 'round'); d.split('|').forEach((dd) => { const pth = document.createElementNS('http://www.w3.org/2000/svg', 'path'); pth.setAttribute('d', dd); x.appendChild(pth); }); return x; };
const IC = { clip: 'M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5', mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z|M19 10v2a7 7 0 0 1-14 0v-2|M12 19v3', play: 'M7 4l13 8-13 8z', pause: 'M8 4v16|M16 4v16', trash: 'M3 6h18|M8 6V4h8v2|M6 6l1 14h10l1-14', doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6', x: 'M6 6l12 12|M18 6L6 18' };

const MAX = 4000;
const ROLE_COLOR = { dispatcher: '#0883F7', carrier: '#0E9F6E', staff: '#FC5305', system: '#64748b' };
const DEPTS = [['support', 'Support'], ['dispatch_ops', 'Dispatch Ops'], ['compliance', 'Compliance'], ['billing', 'Billing'], ['safety', 'Safety & Claims']];
const DEPT_KEY = 'tc-dept';

function E(tag, attrs, kids) {
  const n = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  (Array.isArray(kids) ? kids : [kids]).forEach((c) => { if (c == null || c === false) return; n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
  return n;
}

let cssDone = false;
function injectCss() {
  if (cssDone || document.getElementById('tc-css')) { cssDone = true; return; }
  cssDone = true;
  const s = document.createElement('style'); s.id = 'tc-css';
  s.textContent = `
.tc{--tc-bg:#eef2f7;--tc-them:#fff;--tc-them-ink:#0f1f33;--tc-me:#0883F7;--tc-me-ink:#fff;--tc-line:#dfe6ef;--tc-mut:#64748b;--tc-in:#fff;--tc-in-ink:#0f1f33;--tc-sys:#e2e8f0;
  display:flex;flex-direction:column;border:1px solid var(--tc-line);border-radius:16px;overflow:hidden;background:var(--tc-bg);font-family:inherit;position:relative}
.tc[data-theme=dark]{--tc-bg:#0b1728;--tc-them:#14263f;--tc-them-ink:#eaf1fb;--tc-me:#0883F7;--tc-me-ink:#fff;--tc-line:rgba(255,255,255,.1);--tc-mut:#8ea3c2;--tc-in:#0f1f35;--tc-in-ink:#eaf1fb;--tc-sys:rgba(255,255,255,.07)}
.tc-head{padding:8px 14px;font-size:11.5px;color:var(--tc-mut);border-bottom:1px solid var(--tc-line);background:var(--tc-in);display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.tc-dot{width:7px;height:7px;border-radius:50%;display:inline-block;margin-right:3px}
.tc-list{overflow-y:auto;padding:14px 12px 10px;display:flex;flex-direction:column;gap:2px;overscroll-behavior:contain;scroll-behavior:auto}
.tc-day{align-self:center;margin:10px 0 8px;font-size:11px;font-weight:700;color:var(--tc-mut);background:var(--tc-sys);padding:3px 10px;border-radius:999px}
.tc-row{display:flex;flex-direction:column;max-width:78%;align-self:flex-start;margin-top:8px}
.tc-row.cont{margin-top:2px}
.tc-row.me{align-self:flex-end;align-items:flex-end}
.tc-name{font-size:11.5px;font-weight:800;margin:0 10px 2px}
.tc-b{background:var(--tc-them);color:var(--tc-them-ink);padding:7px 11px 5px;border-radius:14px;border-top-left-radius:4px;box-shadow:0 1px 1px rgba(15,31,51,.08);font-size:14px;line-height:1.45;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere}
.tc-row.cont .tc-b{border-top-left-radius:14px}
.tc-row.me .tc-b{background:var(--tc-me);color:var(--tc-me-ink);border-top-left-radius:14px;border-top-right-radius:4px}
.tc-row.me.cont .tc-b{border-top-right-radius:14px}
.tc-b a{color:inherit;text-decoration:underline;text-underline-offset:2px}
.tc-meta{display:block;text-align:right;font-size:10.5px;opacity:.72;margin-top:2px;white-space:nowrap}
.tc-row.failed .tc-b{background:#fee2e2;color:#7f1d1d}
.tc-fail{font-size:11.5px;color:#dc2626;margin:3px 6px 0;display:flex;gap:10px}
.tc-fail button{border:0;background:none;color:inherit;font:inherit;font-weight:800;cursor:pointer;padding:0;text-decoration:underline}
.tc-sys{align-self:center;max-width:88%;text-align:center;font-size:12px;color:var(--tc-mut);background:var(--tc-sys);padding:5px 12px;border-radius:10px;margin:8px 0;white-space:pre-wrap}
.tc-empty{margin:auto;text-align:center;color:var(--tc-mut);font-size:13px;padding:24px 10px;max-width:420px}
.tc-chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:10px}
.tc-chip{border:1px solid var(--tc-line);background:var(--tc-in);color:var(--tc-in-ink);border-radius:999px;padding:5px 11px;font:inherit;font-size:12px;cursor:pointer}
.tc-jump{position:absolute;right:16px;bottom:78px;border:0;background:var(--tc-me);color:#fff;border-radius:999px;padding:6px 12px;font:inherit;font-size:12px;font-weight:800;box-shadow:0 4px 14px rgba(8,131,247,.35);cursor:pointer;display:none}
.tc-quick{display:flex;gap:7px;overflow-x:auto;padding:9px 12px 0;background:var(--tc-in);border-top:1px solid var(--tc-line);scrollbar-width:none}.tc-quick::-webkit-scrollbar{display:none}.tc-quick .tc-chip{flex:none;white-space:nowrap;font-weight:700;padding:7px 12px;background:var(--tc-bg,transparent)}.tc-quick+.tc-comp{border-top:0}
.tc-ibtn{flex:none;width:40px;height:46px;border-radius:50%;border:0;background:none;color:var(--tc-mut,#8ea3c2);display:grid;place-items:center;cursor:pointer;transition:background .12s,transform .12s}.tc-ibtn:hover{background:rgba(148,163,184,.16)}.tc-ibtn:active{transform:scale(.92)}.tc-ibtn:disabled{opacity:.4;cursor:default}
.tc-mic{flex:none;width:46px;height:46px;border-radius:50%;border:0;background:linear-gradient(135deg,#16A34A,#0E9F6E);box-shadow:0 8px 16px -8px rgba(22,163,74,.9);color:#fff;display:grid;place-items:center;cursor:pointer;transition:transform .12s}.tc-mic:active{transform:scale(.92)}
.tc-stage{display:flex;gap:8px;overflow-x:auto;padding:10px 12px 0;background:var(--tc-in)}.tc-stage:empty{display:none}
.tc-st{position:relative;flex:none;width:64px;height:64px;border-radius:12px;overflow:hidden;border:1px solid var(--tc-line);background:var(--tc-bg);display:grid;place-items:center;color:var(--tc-in-ink);font-size:10px;font-weight:700;text-align:center}.tc-st img{width:100%;height:100%;object-fit:cover}
.tc-st button{position:absolute;top:2px;right:2px;width:20px;height:20px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0}
.tc-rec{flex:1;min-width:0;display:flex;align-items:center;gap:9px;min-height:46px;padding:0 4px 0 2px;border-radius:23px;background:var(--tc-bg);color:var(--tc-in-ink)}
.tc-rec .rb{flex:none;width:38px;height:38px;border:0;border-radius:50%;background:none;display:grid;place-items:center;cursor:pointer;color:var(--tc-mut)}.tc-rec .rb.del{color:#dc2626}.tc-rec .rb:hover{background:rgba(148,163,184,.16)}
.tc-rec .rd{width:10px;height:10px;border-radius:50%;background:#EF4444;flex:none;animation:tcpulse 1s steps(2,start) infinite}.tc-rec.off .rd{animation:none;opacity:.35}
.tc-rec b{font-weight:800;font-size:15px;font-variant-numeric:tabular-nums;min-width:38px;flex:none}
.tc-rec .rw{flex:1;display:flex;align-items:center;gap:2px;height:26px;overflow:hidden;min-width:0}
.tc-rec .rw i{flex:1;max-width:3px;min-width:2px;border-radius:2px;background:#0883F7;height:6px;animation:tcwave .9s ease-in-out infinite}.tc-rec.off .rw i{animation:none;opacity:.45}
@keyframes tcpulse{50%{opacity:.25}}@keyframes tcwave{0%,100%{height:6px}50%{height:24px}}
.tc .vn{--vn-on:#0883F7;--vn-off:rgba(100,116,139,.40);--vn-ink:#54657a;--vn-halo:var(--tc-them)}
.tc[data-theme=dark] .vn{--vn-on:#4aa8ff;--vn-off:rgba(148,163,184,.38);--vn-ink:#b9c8de}
.tc .tc-row.me .vn{--vn-on:#fff;--vn-off:rgba(255,255,255,.42);--vn-ink:#fff;--vn-halo:var(--tc-me)}.tc .tc-row.me .vn-sp{background:rgba(255,255,255,.24)}
.tc .tc-b .vn+.tc-meta{margin-top:-2px}
.tc-atts{display:grid;gap:4px;margin:-2px -4px 6px}.tc-atts.n2,.tc-atts.n3,.tc-atts.n4{grid-template-columns:1fr 1fr}
.tc-img{display:block;border:0;padding:0;border-radius:10px;overflow:hidden;cursor:zoom-in;background:rgba(148,163,184,.2);min-height:90px;max-width:260px}.tc-atts.n1 .tc-img{min-width:200px}
.tc-img img{display:block;width:100%;max-height:300px;object-fit:cover}.tc-atts:not(.n1) .tc-img img{height:120px}
.tc-file{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:10px;background:rgba(148,163,184,.18);border:0;color:inherit;font:inherit;cursor:pointer;text-align:left;max-width:260px}.tc-file b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tc-file span{font-size:11px;opacity:.75}
.tc-view{position:fixed;inset:0;z-index:2147483600;background:rgba(3,8,18,.94);display:grid;place-items:center;cursor:zoom-out}.tc-view img{max-width:96vw;max-height:92dvh;border-radius:8px}.tc-view button{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;width:42px;height:42px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;display:grid;place-items:center;cursor:pointer}
.tc-comp{display:flex;align-items:flex-end;gap:6px;padding:8px 10px;border-top:1px solid var(--tc-line);background:var(--tc-in)}
.tc-ta{flex:1;min-width:0;resize:none;border:1px solid var(--tc-line);border-radius:23px;padding:11px 16px;font:inherit;font-size:16px;line-height:22px;max-height:134px;min-height:46px;background:var(--tc-bg);color:var(--tc-in-ink);outline:none;box-sizing:border-box;overflow-y:hidden}
.tc-ta:focus{border-color:#0883F7;box-shadow:0 0 0 3px rgba(8,131,247,.15)}
.tc-ta:disabled{opacity:.6;cursor:not-allowed}
.tc-send{flex:none;width:46px;height:46px;border-radius:50%;border:0;background:linear-gradient(135deg,#0883F7,#1257C9);box-shadow:0 8px 16px -8px rgba(8,131,247,.9);color:#fff;display:grid;place-items:center;cursor:pointer;transition:transform .12s,opacity .12s}
.tc-send:disabled{background:#64748b;box-shadow:none;opacity:.45;cursor:default}
.tc-send:not(:disabled):active{transform:scale(.92)}
.tc-foot{display:flex;justify-content:space-between;gap:8px;padding:0 14px 8px;font-size:11px;color:var(--tc-mut);background:var(--tc-in)}
.tc-foot .over{color:#dc2626;font-weight:800}
.tc-q{display:block;border-left:3px solid currentColor;background:rgba(15,31,51,.06);border-radius:8px;padding:5px 9px;margin:1px 0 6px;font-size:12.5px;line-height:1.35;cursor:pointer;white-space:normal;max-height:4.2em;overflow:hidden;text-align:left}
.tc[data-theme=dark] .tc-q{background:rgba(255,255,255,.08)}
.tc-row.me .tc-q{background:rgba(255,255,255,.18)}
.tc-q b{display:block;font-size:11.5px;margin-bottom:1px}
.tc-act{border:0;background:none;color:var(--tc-mut);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;padding:2px 8px;opacity:0;transition:opacity .12s}
.tc-row:hover .tc-act,.tc-act:focus{opacity:1}
@media (pointer:coarse){.tc-act{opacity:.85}}
.tc-row.flash .tc-b{animation:tcFlash 1.4s ease}
@keyframes tcFlash{0%,40%{box-shadow:0 0 0 3px rgba(252,83,5,.55)}100%{box-shadow:0 1px 1px rgba(15,31,51,.08)}}
.tc-rbar{display:none;align-items:center;gap:10px;padding:8px 12px 0;background:var(--tc-in);font-size:12.5px;color:var(--tc-in-ink)}
.tc-rbar .q{flex:1;min-width:0;border-left:3px solid #0883F7;padding:3px 9px;background:var(--tc-bg);border-radius:8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.tc-rbar button{border:0;background:none;color:var(--tc-mut);font-size:18px;line-height:1;cursor:pointer;padding:2px 4px}
.tc-dept{flex:none;height:40px;border:1px solid var(--tc-line);border-radius:20px;padding:0 10px;font:inherit;font-size:12.5px;font-weight:700;background:var(--tc-bg);color:#FC5305;max-width:185px}
.tc-acts{display:flex;gap:4px;margin:2px 2px 0}
.tc-act.tr{color:#0883F7}.tc-act.tr:disabled{cursor:default}
.tc-trtag{display:flex;align-items:center;gap:5px;font-size:11px;font-weight:700;color:#0883F7;margin-bottom:3px;white-space:normal}
.tc-trtext{line-height:1.6}.tc-trtext.big{font-size:15px;line-height:1.65}
.tc-trlinks{display:flex;gap:12px;margin-top:4px;white-space:normal}
.tc-trlinks button,.tc-trnote button{border:0;background:none;padding:0;font:inherit;font-size:11.5px;font-weight:700;color:#0883F7;cursor:pointer}
.tc-trnote{font-size:11.5px;color:var(--tc-mut);margin:3px 8px 0;display:flex;gap:10px;flex-wrap:wrap}
.tc[data-theme=dark] .tc-act.tr,.tc[data-theme=dark] .tc-trtag,.tc[data-theme=dark] .tc-trlinks button,.tc[data-theme=dark] .tc-trnote button{color:#4aa8ff}
.tc-lbg{position:fixed;inset:0;z-index:2147483600;background:rgba(11,18,32,.55);display:flex;align-items:center;justify-content:center;padding:16px}
.tc-lsh{width:100%;max-width:400px;max-height:calc(100dvh - 32px);overflow:auto;background:#fff;color:#0f1f33;border-radius:18px;padding:16px 0 18px;box-shadow:0 30px 80px -20px rgba(0,0,0,.5);--l-mut:#64748b;--l-on:#eff6ff;--l-ring:#cbd5e1}
.tc-lsh[data-theme=dark]{background:#101A2E;color:#eaf1fb;--l-mut:#8ea3c2;--l-on:rgba(8,131,247,.18);--l-ring:rgba(255,255,255,.28)}
.tc-lgrab{display:none;width:40px;height:5px;border-radius:3px;background:var(--l-ring);margin:-6px auto 10px}
.tc-lsh h3{margin:0 18px 2px;font-size:17px;font-weight:800}.tc-lsh p{margin:0 18px 10px;color:var(--l-mut);font-size:12.5px}
.tc-lrow{display:flex;align-items:center;gap:12px;width:100%;padding:9px 18px;border:0;background:none;color:inherit;font:inherit;font-size:15px;cursor:pointer;text-align:left}
.tc-lrow b{font-weight:800}.tc-lrow span{margin-left:auto;color:var(--l-mut);font-size:12.5px}
.tc-lrow i{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;border:2px solid var(--l-ring);flex:none;box-sizing:border-box;color:transparent}
.tc-lrow[aria-checked=true]{background:var(--l-on)}.tc-lrow[aria-checked=true] i{border-color:#0883F7;background:#0883F7;color:#fff}
.tc-lgo{display:block;width:calc(100% - 36px);margin:12px 18px 0;height:46px;border:0;border-radius:12px;background:#FC5305;color:#fff;font:inherit;font-weight:800;font-size:15px;cursor:pointer}.tc-lgo:disabled{opacity:.45;cursor:default}
.tc-lerr{margin:8px 18px 0;color:#dc2626;font-size:12.5px}.tc-lerr:empty{display:none}
@media (max-width:640px){.tc-lbg{align-items:flex-end;padding:0}.tc-lsh{max-width:none;border-radius:22px 22px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom))}.tc-lgrab{display:block}}
.tc-ro{padding:10px 14px;font-size:12.5px;color:var(--tc-mut);background:var(--tc-in);border-top:1px solid var(--tc-line);text-align:center}
@media (max-width:640px){.tc-row{max-width:88%}.tc-hint{display:none}.tc-dept{max-width:118px;font-size:11.5px}}
`;
  document.head.appendChild(s);
}

const URLRE = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})/gi;
function richText(text) {
  const out = []; const s = String(text == null ? '' : text); let last = 0; let m;
  URLRE.lastIndex = 0;
  while ((m = URLRE.exec(s))) {
    let tok = m[0]; let trail = '';
    while (/[).,;:!?]$/.test(tok)) { trail = tok.slice(-1) + trail; tok = tok.slice(0, -1); }
    if (m.index > last) out.push(document.createTextNode(s.slice(last, m.index)));
    let href;
    if (/@/.test(tok) && !/^https?:/i.test(tok)) href = 'mailto:' + tok;
    else if (/^[+\d(]/.test(tok.trim()) && !/^https?:/i.test(tok)) href = 'tel:' + tok.replace(/[^\d+]/g, '');
    else href = /^https?:/i.test(tok) ? tok : 'https://' + tok;
    out.push(E('a', { href, target: /^https?:/i.test(href) ? '_blank' : null, rel: 'noopener noreferrer' }, tok));
    if (trail) out.push(document.createTextNode(trail));
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(document.createTextNode(s.slice(last)));
  return out;
}

function fmt(d, tz, opts) { try { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, opts)).format(d); } catch (_) { return d.toLocaleString(); } }
function dayKey(d, tz) { return fmt(d, tz, { year: 'numeric', month: '2-digit', day: '2-digit' }); }
function dayLabel(d, tz) {
  const k = dayKey(d, tz); const now = new Date();
  if (k === dayKey(now, tz)) return 'Today';
  if (k === dayKey(new Date(now.getTime() - 864e5), tz)) return 'Yesterday';
  return fmt(d, tz, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}
const SEND_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/></svg>';
const touch = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (_) { return false; } };

// ---- bl_ui_0650: translate a message. One reading language per user (server: user_msg_lang), asked once.
// [code, the language's own name, its English name]
export const MSG_LANGS = [['en', 'English', ''], ['pa', 'ਪੰਜਾਬੀ', 'Punjabi'], ['ur-Latn', 'Roman Urdu', 'Urdu in English letters'], ['ur', 'اردو', 'Urdu'], ['hi', 'हिन्दी', 'Hindi'], ['es', 'Español', 'Spanish'], ['ru', 'Русский', 'Russian'], ['uk', 'Українська', 'Ukrainian'], ['uz', 'Oʻzbekcha', 'Uzbek']];
const langName = (code) => { const l = MSG_LANGS.find((x) => x[0] === code); return l ? l[1] : code; };
let myLang;          // undefined = the server has no translate (or not asked yet) · null = not picked · 'pa', …
let langAsk = null;  // the one msg_lang_get of this page
function msgLangReady() {
  if (!langAsk) langAsk = msgLangGet().then((v) => { myLang = v || null; return true; }, () => { langAsk = null; myLang = undefined; return false; });
  return langAsk;
}
/** Account → Message language: { ok: the server has translate, lang: my pick or null } */
export const msgLangState = () => msgLangReady().then((ok) => ({ ok, lang: ok ? myLang || null : null }));
export const msgLangName = langName;
/** the language list (bottom sheet on a phone, centred dialog on a desk). Saves the pick → the code, or null if closed. */
export function pickMsgLang(opts) {
  injectCss();
  const o = Object.assign({ theme: 'light', cta: 'Save' }, opts || {});
  return new Promise((done) => {
    let pick = myLang || null; let busy = false;
    const err = E('div', { class: 'tc-lerr', role: 'alert' });
    const go = E('button', { class: 'tc-lgo', type: 'button', disabled: !pick }, o.cta);
    const rows = MSG_LANGS.map(([code, own, en]) => E('button', { class: 'tc-lrow', type: 'button', role: 'radio', 'aria-checked': String(code === pick), lang: code,
      onClick: () => { pick = code; rows.forEach((r) => r.setAttribute('aria-checked', String(r === row(code)))); go.disabled = false; } }, [E('i', null, svg('M5 12.5l4.5 4.5L19 7.5', 13)), E('b', null, own), en ? E('span', null, en) : null]));
    const row = (code) => rows[MSG_LANGS.findIndex((x) => x[0] === code)];
    const sheet = E('div', { class: 'tc-lsh', 'data-theme': o.theme, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Translate messages into' }, [E('div', { class: 'tc-lgrab' }),
      E('h3', null, 'Translate messages into'), E('p', null, 'Picked once, kept for your account. Change it any time.'), E('div', { role: 'radiogroup' }, rows), err, go]);
    const bg = E('div', { class: 'tc-lbg' }, sheet);
    const prev = document.body.style.overflow;
    const shut = (v) => { bg.remove(); document.body.style.overflow = prev; document.removeEventListener('keydown', key, true); done(v); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(null); } };
    bg.addEventListener('click', (e) => { if (e.target === bg) shut(null); });
    go.addEventListener('click', async () => {
      if (!pick || busy) return; busy = true; go.disabled = true; err.textContent = '';
      try { const r = await msgLangSet(pick); if (r && r.error) throw new Error(r.error); myLang = pick; shut(pick); }
      catch (e) { busy = false; go.disabled = false; err.textContent = (e && e.message) || 'Could not save. Try again.'; }
    });
    document.addEventListener('keydown', key, true);
    document.body.style.overflow = 'hidden'; document.body.appendChild(bg);
    (pick ? row(pick) : rows[0]).focus();
  });
}

/**
 * threadChat({ assignmentId, theme, height, placeholder, chips, emptyText, poll, tz, tzLabel, onSent, onLoaded })
 * → { el, refresh, focus, destroy }
 */
export function threadChat(opts) {
  injectCss();
  const o = Object.assign({ theme: 'light', height: '440px', poll: 20000, tz: 'America/New_York', tzLabel: 'ET', placeholder: 'Type a message', chips: null, emptyText: 'No messages yet. Everyone in this thread — dispatcher, carrier and LoadBoot — sees what you write.', showHead: true }, opts || {});
  const id = o.assignmentId;
  const dkey = 'tc-draft:' + id;
  let msgs = []; let pending = []; let lastId = null; let viewerRole = null; let status = 'active'; let timer = null; let dead = false; let loading = false;
  let replyTo = null; // { id, by, body } of the message being answered
  // bl_ui_0650: message id -> { st: 'load' | 'ok' | 'same' | 'err', text, src, lang, show, err }
  const tr = new Map(); let canTr = false;
  msgLangReady().then((ok) => { if (ok && !dead) { canTr = true; if (list.dataset.painted) paint(); } });
  async function translate(m, change) {
    let lang = myLang;
    if (!lang || change) {
      const p = await pickMsgLang({ theme: o.theme, cta: 'Translate' });
      if (!p || dead) return;
      if (p !== lang) tr.clear();
      lang = p;
    }
    const had = tr.get(m.id);
    if (had && had.st === 'ok') { had.show = true; paint(); return; }
    if (had && had.st === 'load') return;
    tr.set(m.id, { st: 'load' }); paint();
    let r = null; try { r = await threadTranslate(m.id, lang); } catch (_) {}
    if (dead) return;
    if (!r || !r.ok) tr.set(m.id, { st: 'err', err: (r && r.error) || 'Could not translate right now. Try again.' });
    else if (r.same || String(r.text).trim() === String(m.body).trim()) tr.set(m.id, { st: 'same', lang });
    else tr.set(m.id, { st: 'ok', text: r.text, src: r.src, lang, show: true });
    paint();
  }

  const head = E('div', { class: 'tc-head' });
  const list = E('div', { class: 'tc-list', role: 'log', 'aria-live': 'polite', style: 'height:' + o.height + ';max-height:' + o.height }, E('div', { class: 'tc-empty' }, 'Loading messages…'));
  const jump = E('button', { class: 'tc-jump', type: 'button', onClick: () => { toBottom(); jump.style.display = 'none'; } }, '↓ New messages');
  const ta = E('textarea', { class: 'tc-ta', rows: '1', maxlength: String(MAX + 500), placeholder: o.placeholder, 'aria-label': 'Message' });
  const sendBtn = E('button', { class: 'tc-send', type: 'button', 'aria-label': 'Send message', title: 'Send', disabled: true });
  sendBtn.innerHTML = SEND_SVG;
  const count = E('span');
  const hint = E('span', { class: 'tc-hint' }, touch() ? '' : 'Enter to send · Shift+Enter for a new line');
  const players = new Map();   // file -> voice-note player (bl_ui_0648)
  let savedDept = 'support'; try { savedDept = localStorage.getItem(DEPT_KEY) || 'support'; } catch (_) {}
  const deptSel = E('select', { class: 'tc-dept', 'aria-label': 'Reply as department', title: 'Your message shows as "LoadBoot <department>"', style: 'display:none' },
    DEPTS.map(([v, l]) => E('option', { value: v, selected: v === savedDept }, 'LoadBoot ' + l)));
  deptSel.addEventListener('change', () => { try { localStorage.setItem(DEPT_KEY, deptSel.value); } catch (_) {} });
  const rbarQ = E('div', { class: 'q' });
  const rbar = E('div', { class: 'tc-rbar' }, [rbarQ, E('button', { type: 'button', 'aria-label': 'Cancel reply', title: 'Cancel reply', onClick: () => setReply(null) }, '×')]);
  // ---- bl_thread_0646: attach + voice ----
  let staged = [];   // { file, url (preview), kind }
  let rec = null;    // the recording in progress
  const stage = E('div', { class: 'tc-stage' });
  const picker = E('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, style: 'display:none' });
  const clipBtn = E('button', { class: 'tc-ibtn', type: 'button', 'aria-label': 'Attach a photo or a PDF', title: 'Photo or PDF' }, svg(IC.clip, 21));
  const micBtn = E('button', { class: 'tc-mic', type: 'button', 'aria-label': 'Record a voice note', title: 'Voice note' }, svg(IC.mic, 19));
  const canVoice = true;   // always shown; a browser that cannot record says so when the button is tapped
  const recBox = E('div', { class: 'tc-rec', style: 'display:none' });
  const comp = E('div', { class: 'tc-comp' }, [deptSel, clipBtn, ta, recBox, micBtn, sendBtn, picker]);
  function paintStage() {
    stage.replaceChildren(...staged.map((a) => E('div', { class: 'tc-st' }, [a.kind === 'image' ? E('img', { src: a.url, alt: '' }) : 'PDF',
      E('button', { type: 'button', 'aria-label': 'Remove', onClick: () => { staged = staged.filter((x) => x !== a); paintStage(); sync(); } }, svg(IC.x, 12))])));
  }
  async function addFiles(files) {
    for (const f0 of Array.from(files || [])) {
      if (staged.length >= ATT_MAX) { fail('At most ' + ATT_MAX + ' files in one message.'); break; }
      const isImg = /^image\//.test(f0.type);
      if (!isImg && f0.type !== 'application/pdf') { fail('Only photos and PDF files can be sent here.'); continue; }
      const f = isImg ? await shrinkImage(f0) : f0;
      if (f.size > FILE_MAX) { fail('That file is larger than 12 MB.'); continue; }
      staged.push({ file: f, kind: isImg ? 'image' : 'file', url: isImg ? URL.createObjectURL(f) : null, name: f0.name || '' });
    }
    paintStage(); sync();
  }
  function fail(t) { hint.textContent = t; hint.style.color = '#f87171'; setTimeout(() => { hint.style.color = ''; hint.textContent = touch() ? '' : 'Enter to send · Shift+Enter for a new line'; }, 4500); }
  clipBtn.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => { addFiles(picker.files); picker.value = ''; });
  ta.addEventListener('paste', (e) => { const fs = Array.from((e.clipboardData && e.clipboardData.files) || []); if (fs.length) { e.preventDefault(); addFiles(fs); } });
  function recUi(on) { ta.style.display = on ? 'none' : ''; clipBtn.style.display = on ? 'none' : ''; recBox.style.display = on ? 'flex' : 'none'; sync(); }
  // bl_ui_0648 — the recorder reads like WhatsApp's (and the dispatcher's WhatsApp dock): bin · blinking dot + clock ·
  // moving wave · pause/resume · the round send button. Paused time is not counted.
  const recSecs = () => (rec ? rec.acc + (rec.since ? (Date.now() - rec.since) / 1000 : 0) : 0);
  async function recStart() {
    if (rec || readOnly()) return;
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) { fail('This browser cannot record a voice note. Try Chrome or Safari.'); return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (_) { fail('Allow the microphone to record a voice note.'); return; }
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = []; const clock = E('b', null, '0:00');
    rec = { mr, stream, acc: 0, since: Date.now(), send: false };
    let fed = null;   // resolves when the next piece of audio has arrived (requestData on pause)
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); if (fed) { fed(); fed = null; } };
    mr.onstop = async () => {
      clearInterval(rec.iv); stream.getTracks().forEach((t) => t.stop()); if (rec.prev) rec.prev.pause();
      const dur = recSecs(); const go = rec.send; rec = null; recUi(false);
      if (!go || dur < 0.7) return;
      const mt = (mr.mimeType || type || 'audio/webm').split(';')[0];
      const blob = new Blob(chunks, { type: mt });
      const wave = await measureWave(blob);   // bl_ui_0649: the note's real shape, sent with it
      post('', [{ file: new File([blob], 'voice', { type: mt }), kind: 'audio', url: URL.createObjectURL(blob), dur, wave }]);
    };
    rec.iv = setInterval(() => { const s = recSecs(); clock.textContent = mmss(s); if (s >= VOICE_MAX_S) recStop(true); }, 250);
    const bars = []; for (let i = 0; i < 22; i++) bars.push(E('i', { style: 'animation-delay:' + (i * 60) + 'ms' }));
    const pauseBtn = E('button', { class: 'rb', type: 'button', 'aria-label': 'Pause recording', title: 'Pause' }, svg(IC.pause, 18));
    // Pause → listen → resume (11 Dec 2026, WhatsApp): while paused, what was recorded so far is a playable note in the
    // strip (the same player as the bubbles); the mic carries on recording into the SAME note.
    const dot = E('span', { class: 'rd' }); const wv = E('span', { class: 'rw' }, bars); const live = [dot, clock, wv];
    const showLive = () => { if (rec && rec.prev) { rec.prev.pause(); rec.prev.el.remove(); rec.prev = null; } live.forEach((x) => { x.style.display = ''; }); };
    async function showPrev() {
      const me = rec; if (!me || typeof me.mr.requestData !== 'function') return;
      await new Promise((ok) => { fed = ok; try { me.mr.requestData(); } catch (_) { ok(); } setTimeout(ok, 1200); });
      if (rec !== me || me.since || !chunks.length) return;
      const blob = new Blob(chunks, { type: (me.mr.mimeType || type || 'audio/webm').split(';')[0] });
      const wave = await measureWave(blob);
      if (rec !== me || me.since) return;
      me.prev = voiceNote({ id: 'draft-' + me.t0, url: URL.createObjectURL(blob), dur: me.acc, wave, bare: true });
      live.forEach((x) => { x.style.display = 'none'; }); recBox.insertBefore(me.prev.el, pauseBtn);
    }
    pauseBtn.onclick = () => {
      if (!rec) return;
      try {
        if (rec.since) { rec.mr.pause(); rec.acc += (Date.now() - rec.since) / 1000; rec.since = 0; }
        else { showLive(); rec.mr.resume(); rec.since = Date.now(); }
      } catch (_) { return; }
      const on = !rec.since; recBox.classList.toggle('off', on);
      pauseBtn.replaceChildren(svg(on ? IC.mic : IC.pause, 18)); pauseBtn.setAttribute('aria-label', on ? 'Resume recording' : 'Pause recording'); pauseBtn.title = on ? 'Resume' : 'Pause';
      if (on) showPrev();
    };
    if (typeof mr.pause !== 'function') pauseBtn.style.display = 'none';
    rec.t0 = Date.now();
    recBox.classList.remove('off');
    recBox.replaceChildren(E('button', { class: 'rb del', type: 'button', 'aria-label': 'Delete the recording', title: 'Delete', onClick: () => recStop(false) }, svg(IC.trash, 19)),
      dot, clock, wv, pauseBtn);
    recUi(true); mr.start(200);
  }
  function recStop(sendIt) { if (!rec) return; rec.send = sendIt; try { rec.mr.stop(); } catch (_) {} }
  micBtn.addEventListener('click', recStart);
  // opts.quick (10 Dec 2026, carrier Dispatcher desk): one-tap starters above the box; hidden while there is a draft
  const quickRow = o.quick && o.quick.length ? E('div', { class: 'tc-quick' }, o.quick.map((t) => E('button', { class: 'tc-chip', type: 'button', onClick: () => { ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); } }, t))) : null;
  if (quickRow) ta.addEventListener('input', () => { quickRow.style.display = ta.value ? 'none' : ''; });
  const foot = E('div', { class: 'tc-foot' }, [hint, count]);
  const ro = E('div', { class: 'tc-ro', style: 'display:none' });
  const root = E('div', { class: 'tc', 'data-theme': o.theme }, [o.showHead ? head : null, list, jump, quickRow, rbar, stage, comp, foot, ro]);
  root.addEventListener('dragover', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); });
  root.addEventListener('drop', (e) => { const fs = e.dataTransfer && e.dataTransfer.files; if (fs && fs.length && !readOnly()) { e.preventDefault(); addFiles(fs); } });

  try { const d = sessionStorage.getItem(dkey); if (d) ta.value = d; } catch (_) {}

  function nearBottom() { return list.scrollHeight - list.scrollTop - list.clientHeight < 80; }
  function toBottom() { list.scrollTop = list.scrollHeight; }
  function grow() { ta.style.height = 'auto'; const cap = parseFloat(getComputedStyle(ta).maxHeight) || 150; const h = Math.min(ta.scrollHeight, cap); ta.style.height = h + 'px'; ta.style.overflowY = ta.scrollHeight > cap ? 'auto' : 'hidden'; }
  function sync() {
    const n = ta.value.length; const empty = !ta.value.trim();
    const has = staged.length > 0; const recOn = !!rec;
    sendBtn.disabled = recOn ? false : ((empty && !has) || n > MAX || readOnly());
    const showMic = canVoice && empty && !has && !recOn && !readOnly();   // WhatsApp-style: mic until there is something to send
    micBtn.style.display = showMic ? '' : 'none'; sendBtn.style.display = showMic ? 'none' : '';
    clipBtn.disabled = readOnly();
    count.textContent = n > MAX - 500 ? (n > MAX ? (n - MAX) + ' over the 4000 limit' : (MAX - n) + ' left') : '';
    count.className = n > MAX ? 'over' : '';
    try { if (ta.value) sessionStorage.setItem(dkey, ta.value); else sessionStorage.removeItem(dkey); } catch (_) {}
  }
  function readOnly() { return status !== 'active' && viewerRole !== 'staff' && viewerRole !== null; }

  function isMine(m) { return !!m.mine || (viewerRole === 'staff' && m.role === 'staff'); }
  function sender(m) { return m.by || (m.role === 'carrier' ? 'Carrier' : m.role === 'dispatcher' ? 'Dispatcher' : 'LoadBoot'); }
  function deptLabel(v) { const d = DEPTS.find((x) => x[0] === v); return d ? 'LoadBoot ' + d[1] : 'LoadBoot'; }
  function snippet(t, n) { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function setReply(m) {
    replyTo = m ? { id: m.id, by: sender(m), body: m.body, role: m.role } : null;
    rbar.style.display = replyTo ? 'flex' : 'none';
    rbarQ.replaceChildren(...(replyTo ? [E('b', { style: 'color:' + (ROLE_COLOR[replyTo.role] || ROLE_COLOR.system) }, 'Replying to ' + replyTo.by + ': '), snippet(replyTo.body || 'Attachment', 120)] : []));
    if (replyTo) ta.focus();
  }
  function jumpTo(mid) {
    const n = list.querySelector('[data-mid="' + String(mid).replace(/"/g, '') + '"]');
    if (!n) return;
    n.scrollIntoView({ block: 'center', behavior: 'smooth' });
    n.classList.remove('flash'); void n.offsetWidth; n.classList.add('flash');
  }

  function paint() {
    const stick = nearBottom() || !list.dataset.painted;
    const all = msgs.concat(pending);
    const kids = [];
    if (!all.length) {
      kids.push(E('div', { class: 'tc-empty' }, [o.emptyText, o.chips && o.chips.length && !readOnly() ? E('div', { class: 'tc-chips' }, o.chips.map((t) => E('button', { class: 'tc-chip', type: 'button', onClick: () => { ta.value = t; grow(); sync(); ta.focus(); } }, t))) : null]));
    }
    let prevDay = null; let prev = null;
    all.forEach((m) => {
      const d = new Date(m.at || Date.now());
      const dk = dayKey(d, o.tz);
      if (dk !== prevDay) { kids.push(E('div', { class: 'tc-day' }, dayLabel(d, o.tz))); prevDay = dk; prev = null; }
      if (m.role === 'system') { kids.push(E('div', { class: 'tc-sys' }, richText(m.body).concat([E('span', { class: 'tc-meta', style: 'text-align:center' }, fmt(d, o.tz, { hour: 'numeric', minute: '2-digit' }))]))); prev = null; return; }
      const mine = isMine(m);
      const cont = prev && prev.role === m.role && sender(prev) === sender(m) && isMine(prev) === mine && (d - new Date(prev.at || Date.now())) < 5 * 60e3;
      const tick = m._state === 'sending' ? ' 🕓' : m._state === 'failed' ? ' ⚠' : mine ? ' ✓' : '';
      const meta = E('span', { class: 'tc-meta' }, fmt(d, o.tz, { hour: 'numeric', minute: '2-digit' }) + (cont ? '' : ' ' + o.tzLabel) + tick);
      const q = m.reply_to;
      const quote = q ? E('span', { class: 'tc-q', role: 'button', tabindex: '0', title: 'Show the original message', onClick: () => jumpTo(q.id), onKeydown: (e) => { if (e.key === 'Enter') jumpTo(q.id); } },
        [E('b', { style: mine ? '' : 'color:' + (ROLE_COLOR[q.role] || ROLE_COLOR.system) }, q.by || 'Message'), snippet(q.body, 160)]) : null;
      const showName = !cont && (!mine || m.role === 'staff');
      const canReply = !m._state && !readOnly() && m.id && !String(m.id).startsWith('tmp-');
      // Translate: text other people wrote (not my own messages, not a voice note or a photo on its own)
      const canT = canTr && !mine && !m._state && m.id && !String(m.id).startsWith('tmp-') && !!String(m.body || '').trim();
      const t = canT ? tr.get(m.id) : null; const shown = !!t && t.st === 'ok' && t.show;
      const row = E('div', { class: 'tc-row' + (mine ? ' me' : '') + (cont ? ' cont' : '') + (m._state === 'failed' ? ' failed' : ''), 'data-mid': m.id }, [
        showName ? E('div', { class: 'tc-name', style: 'color:' + (ROLE_COLOR[m.role] || ROLE_COLOR.system) }, sender(m) + (m.role === 'dispatcher' ? ' · dispatcher' : m.role === 'carrier' ? ' · carrier' : '')) : null,
        E('div', { class: 'tc-b' }, (quote ? [quote] : []).concat(attNodes(m), shown ? [
          E('div', { class: 'tc-trtag' }, '🌐 Translated' + (t.src ? ' from ' + t.src : '')),
          E('div', { class: 'tc-trtext' + (/^(pa|hi|ur)$/.test(t.lang) ? ' big' : ''), dir: 'auto', lang: t.lang }, richText(t.text)),
          E('div', { class: 'tc-trlinks' }, [E('button', { type: 'button', onClick: () => { t.show = false; paint(); } }, 'See original'), E('button', { type: 'button', onClick: () => translate(m, true) }, 'Change language')]),
        ] : m.body ? richText(m.body) : [], [meta])),
        (canT && !shown && (!t || t.st !== 'same')) || canReply ? E('div', { class: 'tc-acts' }, [
          canT && !shown && (!t || t.st !== 'same') ? E('button', { class: 'tc-act tr', type: 'button', disabled: !!t && t.st === 'load', 'aria-label': 'Translate this message', onClick: () => translate(m) }, t && t.st === 'load' ? '🌐 Translating…' : '🌐 Translate') : null,
          canReply ? E('button', { class: 'tc-act', type: 'button', 'aria-label': 'Reply to this message', onClick: () => setReply(m) }, '↩ Reply') : null,
        ]) : null,
        t && t.st === 'same' ? E('div', { class: 'tc-trnote' }, ['Already in ' + langName(t.lang) + '.', E('button', { type: 'button', onClick: () => translate(m, true) }, 'Change language')]) : null,
        t && t.st === 'err' ? E('div', { class: 'tc-fail' }, t.err) : null,
        // bl_disp_0647: a dispatcher's attachment is held until the conduct guard has read it (sender + staff see this)
        m.guard ? E('div', { class: 'tc-fail', style: m.guard === 'pending' ? 'color:#64748b' : '' }, m.guard === 'pending'
          ? '🔎 Checking the attachment — the carrier sees it once it passes LoadBoot\'s conduct check.'
          : '⛔ Not delivered — this attachment broke LoadBoot\'s conduct rule (no personal contact details or off-platform deals). Logged for review.') : null,
        m._state === 'failed' ? E('div', { class: 'tc-fail' }, [m._err || 'Not sent.', E('button', { type: 'button', onClick: () => retry(m) }, 'Retry'), E('button', { type: 'button', onClick: () => { pending = pending.filter((x) => x !== m); paint(); } }, 'Delete')]) : null,
      ]);
      kids.push(row); prev = m;
    });
    list.replaceChildren(...kids);
    list.dataset.painted = '1';
    if (stick) { toBottom(); jump.style.display = 'none'; }
  }

  function paintHead(P) {
    if (!o.showHead) return;
    const bits = [['dispatcher', P.dispatcher || 'Dispatcher'], ['carrier', P.carrier || 'Carrier'], ['staff', 'LoadBoot']];
    head.replaceChildren(E('span', { style: 'font-weight:700' }, 'In this thread:'), ...bits.map(([r, n]) => E('span', null, [E('span', { class: 'tc-dot', style: 'background:' + ROLE_COLOR[r] }), n])), E('span', { style: 'margin-left:auto' }, 'Everyone sees every message'));
  }

  function applyStatus() {
    const r = readOnly();
    ta.disabled = r; comp.style.display = r ? 'none' : ''; if (quickRow) quickRow.style.display = r || ta.value ? 'none' : ''; foot.style.display = r ? 'none' : '';
    deptSel.style.display = viewerRole === 'staff' && !r ? '' : 'none';
    if (r && replyTo) setReply(null);
    ro.style.display = r ? '' : 'none';
    ro.textContent = r ? 'This assignment is ' + status + ' — the thread is read-only.' : '';
    sync();
  }

  // one attachment block per message: photos in a grid (tap = full view), a voice note with a player, a file chip
  function attNodes(m) {
    const at = m.attachments || []; if (!at.length) return [];
    const imgs = at.filter((a) => a.kind === 'image'); const out = [];
    if (imgs.length) out.push(E('div', { class: 'tc-atts n' + imgs.length }, imgs.map((a) => {
      const im = E('img', { alt: 'Photo', loading: 'lazy' });
      const b = E('button', { class: 'tc-img', type: 'button', 'aria-label': 'Open photo' }, im);
      const set = (u) => { im.src = u; b.onclick = () => viewImage(u); };
      if (a._url) set(a._url); else mediaUrl(a.path).then(set).catch(() => { b.textContent = 'Photo unavailable'; });
      return b;
    })));
    at.filter((a) => a.kind === 'audio').forEach((a) => out.push(audioNode(a, m)));
    at.filter((a) => a.kind === 'file').forEach((a) => out.push(E('button', { class: 'tc-file', type: 'button', onClick: async () => { try { window.open(a._url || await mediaUrl(a.path), '_blank', 'noopener'); } catch (_) {} } },
      [svg(IC.doc, 22), E('div', { style: 'min-width:0' }, [E('b', null, a.name || 'Document'), E('span', null, 'PDF · ' + kb(a.size))])])));
    return out;
  }
  // bl_ui_0648 — WhatsApp-style player (voice-note.js). Kept per file, so a note that is playing keeps playing when
  // a new message arrives and the list is drawn again.
  function audioNode(a, m) {
    const key = a.path || a._url;
    const had = key && players.get(key); if (had) return had.el;
    const mine = isMine(m);
    const p = voiceNote({ id: key, dur: a.dur, wave: a.wave, mine, initial: (sender(m).trim()[0] || '•'), color: mine ? 'rgba(255,255,255,.24)' : (ROLE_COLOR[m.role] || ROLE_COLOR.system),
      url: a._url || null, getUrl: () => mediaUrl(a.path) });
    if (key) players.set(key, p);
    return p.el;
  }
  function viewImage(u) {
    const v = E('div', { class: 'tc-view', role: 'dialog', 'aria-label': 'Photo' }, [E('img', { src: u, alt: 'Photo' }), E('button', { type: 'button', 'aria-label': 'Close' }, svg(IC.x, 20))]);
    const shut = () => { v.remove(); document.removeEventListener('keydown', k); }; const k = (e) => { if (e.key === 'Escape') shut(); };
    v.onclick = shut; document.addEventListener('keydown', k); document.body.appendChild(v);
  }

  async function load(first) {
    if (dead || loading) return; loading = true;
    try {
      const r = await dispatcherThreadList(id, 200);
      if (r && r.error) throw new Error(r.error);
      viewerRole = (r && r.role) || viewerRole; status = (r && r.status) || 'active';
      const ms = (r && r.messages) || [];
      const newest = ms.length ? ms[ms.length - 1].id : null;
      paintHead((r && r.participants) || {}); applyStatus();
      if (first || newest !== lastId) {
        const wasBottom = nearBottom();
        const grew = !first && lastId && newest !== lastId;
        msgs = ms; lastId = newest; paint();
        if (grew && !wasBottom) jump.style.display = 'block';
        dispatcherThreadMarkRead(id).catch(() => {});
        if (o.onLoaded) try { o.onLoaded(r); } catch (_) {}
      }
    } catch (e) {
      if (first) list.replaceChildren(E('div', { class: 'tc-empty' }, (e && e.message) || 'Could not load messages.'));
    } finally { loading = false; }
  }

  async function deliver(m) {
    try {
      // upload first (once - a Retry reuses the paths), then the message names the files
      if (m._files && !m._paths) { const ps = []; for (const a of m._files) ps.push({ path: await mediaUpload(id, a.file), name: a.name || '', dur: a.dur || null, wave: a.wave || null }); m._paths = ps; }
      const r = await dispatcherThreadSend(id, m.body, { replyTo: m._replyId || null, dept: m._dept || null, attachments: m._paths || null });
      if (r && r.error) throw new Error(r.error);
      pending = pending.filter((x) => x !== m);
      lastId = null; await load(false);
      if (o.onSent) try { o.onSent(r); } catch (_) {}
    } catch (e) { m._state = 'failed'; m._err = (e && e.message) || 'Not sent.'; paint(); }
  }
  function retry(m) { m._state = 'sending'; m._err = null; paint(); deliver(m); }
  function send() {
    if (rec) { recStop(true); return; }   // while recording, the send button sends the voice note
    const body = ta.value.replace(/\s+$/, '');
    if ((!body.trim() && !staged.length) || body.length > MAX || readOnly()) return;
    const files = staged; staged = []; paintStage();
    post(body, files);
  }
  function post(body, files) {
    const staff = (viewerRole || 'staff') === 'staff';
    const m = { id: 'tmp-' + Date.now(), role: viewerRole || 'staff', body, at: new Date().toISOString(), mine: true, _state: 'sending',
      _replyId: replyTo ? replyTo.id : null, _dept: staff ? deptSel.value : null,
      by: staff ? deptLabel(deptSel.value) : undefined,
      _files: files && files.length ? files : null,
      attachments: files && files.length ? files.map((a) => ({ kind: a.kind, _url: a.url, name: a.name, dur: a.dur, wave: a.wave, size: a.file.size })) : null,
      reply_to: replyTo ? { id: replyTo.id, by: replyTo.by, body: replyTo.body || 'Attachment', role: replyTo.role } : null };
    pending.push(m); if (body) ta.value = ''; setReply(null); grow(); sync(); paint(); toBottom(); if (body) ta.focus();
    deliver(m);
  }

  ta.addEventListener('input', () => { grow(); sync(); });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && replyTo) { e.preventDefault(); setReply(null); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touch()) { e.preventDefault(); send(); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
  });
  sendBtn.addEventListener('click', send);
  list.addEventListener('scroll', () => { if (nearBottom()) jump.style.display = 'none'; });

  load(true); requestAnimationFrame(() => { grow(); sync(); });
  if (o.poll) timer = setInterval(() => {
    if (!document.body.contains(root)) { if (list.dataset.painted) destroy(); return; }
    if (document.visibilityState === 'visible') load(false);
  }, o.poll);
  function destroy() { dead = true; players.forEach((p) => p.pause()); if (rec) recStop(false); if (timer) clearInterval(timer); timer = null; }
  return { el: root, refresh: () => load(false), focus: () => ta.focus(), destroy };
}


// ---- full screen (10 Dec 2026): the same chat element moves into a page-sized layer and back, so nothing reloads and
// the draft stays. Used by the carrier's Dispatcher desk and the dispatcher workspace.
// chatFullScreen(chat, { name, sub, initials, links: [{ href, label, icon: 'chat'|'phone' }] }) -> close()
const FS_CSS = `
.tcf{position:fixed;left:0;top:0;width:100%;height:100dvh;z-index:2147483000;display:flex;flex-direction:column;background:#0b1728}
.tcf-h{display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;background:linear-gradient(150deg,#07162F,#0B2A62 58%,#1257C9);color:#fff}
.tcf-h .a{display:grid;place-items:center;flex:none;width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#0883F7,#FC5305);font-weight:800;font-size:14px}
.tcf-h .n{flex:1;min-width:0}.tcf-h .n b{display:block;font-weight:800;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tcf-h .n span{display:flex;align-items:center;gap:5px;font-size:11.5px;color:#C4D4EE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tcf-h .n i{flex:none;width:7px;height:7px;border-radius:50%;background:#34D399}
.tcf-h button,.tcf-h a{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.1);color:#fff;cursor:pointer}
.tcf .tc{flex:1;min-height:0;display:flex;flex-direction:column;border:0;border-radius:0}
.tcf .tc-list{flex:1;height:auto!important;max-height:none!important}
.tcf .tc-comp{padding-bottom:calc(8px + env(safe-area-inset-bottom))}
.tc-fsbtn{display:inline-flex;align-items:center;gap:7px;padding:8px 13px;border-radius:999px;border:0;cursor:pointer;font:inherit;font-weight:800;font-size:12.5px;color:#fff;background:linear-gradient(135deg,#0883F7,#1257C9);box-shadow:0 10px 20px -12px rgba(8,131,247,.9);white-space:nowrap}
.tc-fsbtn:active{transform:scale(.97)}`;
const FS_IC = { chat: 'M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z', phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z', expand: 'M4 9.5V4h5.5|M20 9.5V4h-5.5|M4 14.5V20h5.5|M20 14.5V20h-5.5' };
export function chatFullScreen(chat, info) {
  if (!document.getElementById('tcf-css')) { const st = document.createElement('style'); st.id = 'tcf-css'; st.textContent = FS_CSS; document.head.appendChild(st); }
  const E2 = (tag, attrs, kids) => { const n = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (v != null) n.setAttribute(k, v); }); [].concat(kids || []).forEach((k) => { if (k != null) n.append(k); }); return n; };
  const i = info || {}; const home = chat.el.parentNode; const next = chat.el.nextSibling;
  const shut = E2('button', { type: 'button', 'aria-label': 'Close full screen', title: 'Close' }, svg(IC.x, 18));
  const links = (i.links || []).filter((l) => l && l.href).map((l) => E2('a', { href: l.href, target: /^https/.test(l.href) ? '_blank' : null, rel: 'noopener', 'aria-label': l.label, title: l.label }, svg(FS_IC[l.icon] || FS_IC.chat, 18)));
  const layer = E2('div', { class: 'tcf', role: 'dialog', 'aria-label': 'Shared thread' }, [
    E2('div', { class: 'tcf-h' }, [shut, E2('div', { class: 'a', 'aria-hidden': 'true' }, i.initials || '•'), E2('div', { class: 'n' }, [E2('b', null, i.name || 'Shared thread'), E2('span', null, [E2('i'), i.sub || ''])])].concat(links))]);
  // phones: the layer follows the visible area, so the box you type in stays above the keyboard
  const vv = window.visualViewport;
  const fit = () => { if (vv) { layer.style.height = vv.height + 'px'; layer.style.top = vv.offsetTop + 'px'; } try { const l = chat.el.querySelector('.tc-list'); if (l) l.scrollTop = l.scrollHeight; } catch (_) {} };
  const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.tc-view')) close(); };
  const prev = document.body.style.overflow;
  function close() { if (home) home.insertBefore(chat.el, next && next.parentNode === home ? next : null); layer.remove(); document.body.style.overflow = prev; document.removeEventListener('keydown', key); if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); } }
  shut.onclick = close;
  layer.style.background = chat.el.getAttribute('data-theme') === 'dark' ? '#0b1728' : '#eef2f7';
  layer.appendChild(chat.el); document.body.appendChild(layer); document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', key); if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); } fit();
  return close;
}
/** the blue "Full screen" pill */
export function chatFullScreenButton(onClick) {
  if (!document.getElementById('tcf-css')) { const st = document.createElement('style'); st.id = 'tcf-css'; st.textContent = FS_CSS; document.head.appendChild(st); }
  const b = document.createElement('button'); b.type = 'button'; b.className = 'tc-fsbtn'; b.append(svg(FS_IC.expand, 15), 'Full screen'); b.addEventListener('click', onClick); return b;
}
