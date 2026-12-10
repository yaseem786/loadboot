// lb-cdn-bump 2026-08-15: force fresh Netlify blob upload (corrupt-deploy recovery) — no code changes.
// trip-map.js — LoadBoot premium live trip (v3).
// inDrive-class experience, trucking semantics:
// • Opens straight onto the A→B leg (real road route via OSRM, dark CARTO tiles)
// • "I am on my way" → broker-visible check-in event
// • AUTO GEOFENCE: entering 800 m of the stop checks the driver in automatically
//   (server-verified cc_trip_arrive_gps → status flips for carrier AND broker);
//   leaving the pickup radius auto-records departure → On the road (in_transit)
// • External navigation row (Google / Waze / phone chooser) like inDrive —
//   navigate anywhere, proof always lands in LoadBoot
// • Manual buttons remain as fallback when GPS is flaky
import { tripArriveGps, tripDepart, pocketAdvanceTrip, tripSetStopCoords, tripCheckin, pocketPostLocation, pocketUploadTripDoc, ccLoadStops, tripStopsProgress } from '../shared/api.js';
import { lockPage, unlockPage } from '../shared/ui/scrollLock.js';   // bl_ui_0413: page lock behind every sheet/drawer
import { geoFetch } from '../shared/geo-api.js';   // board audit #9

const RADIUS_M = 800;
const ORANGE = '#FC5305', BLUE = '#0883F7';
const hav = (a, b, c, d) => {
  const r = (x) => x * Math.PI / 180;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(
    Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2)));
};
const fmtKm = (m) => m == null ? '' : m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m';

let leafletP = null;
function ensureLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletP) return leafletP;
  leafletP = new Promise((res, rej) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
    document.head.appendChild(css);
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    s.onload = () => res(window.L);
    s.onerror = () => { leafletP = null; rej(new Error('Could not load the map library.')); };
    document.head.appendChild(s);
  });
  return leafletP;
}
function ensurePulseCss() {
  if (document.getElementById('lb-map-css2')) return;
  const st = document.createElement('style'); st.id = 'lb-map-css2';
  st.textContent = '@keyframes lbpulse{0%{box-shadow:0 0 0 0 rgba(252,83,5,.45)}70%{box-shadow:0 0 0 22px rgba(252,83,5,0)}100%{box-shadow:0 0 0 0 rgba(252,83,5,0)}} .lb-flow{stroke-dasharray:2 16;animation:lbdash 1.1s linear infinite} @keyframes lbdash{to{stroke-dashoffset:-18}} .lb-auto::before{content:"";flex:none;width:9px;height:9px;border-radius:50%;background:#0883F7;animation:lbblink 1.4s ease-in-out infinite} @keyframes lbblink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.7)}} .lb-sheet-in::-webkit-scrollbar{display:none} @keyframes lbdrop{0%{transform:translate(-50%,-140%);opacity:0}100%{transform:translate(-50%,0);opacity:1}}';
  document.head.appendChild(st);
}
async function geocode(q) {
  if (!q) return null;
  try {
    // 22 Oct 2026: limit=1 took whatever came first — "Terrell, TX" pinned Terrell COUNTY, 400 mi away, and locked the
    // driver out of delivery. Prefer a city/town of that name in that state; never a county or other admin area.
    const r = await geoFetch('https://photon.komoot.io/api/?limit=8&q=' + encodeURIComponent(q));
    const j = await r.json(); const fs = (j && j.features) || [];
    const parts = String(q).split(',').map(s => s.trim().toLowerCase());
    const city = parts[0] || '', st = (parts[1] || '').replace(/[^a-z]/g, '');
    const ST = { al:'alabama',ak:'alaska',az:'arizona',ar:'arkansas',ca:'california',co:'colorado',ct:'connecticut',de:'delaware',fl:'florida',ga:'georgia',hi:'hawaii',id:'idaho',il:'illinois',in:'indiana',ia:'iowa',ks:'kansas',ky:'kentucky',la:'louisiana',me:'maine',md:'maryland',ma:'massachusetts',mi:'michigan',mn:'minnesota',ms:'mississippi',mo:'missouri',mt:'montana',ne:'nebraska',nv:'nevada',nh:'new hampshire',nj:'new jersey',nm:'new mexico',ny:'new york',nc:'north carolina',nd:'north dakota',oh:'ohio',ok:'oklahoma',or:'oregon',pa:'pennsylvania',ri:'rhode island',sc:'south carolina',sd:'south dakota',tn:'tennessee',tx:'texas',ut:'utah',vt:'vermont',va:'virginia',wa:'washington',wv:'west virginia',wi:'wisconsin',wy:'wyoming' };
    const stName = ST[st] || st;
    const okState = (p) => !stName || [String(p.state || '').toLowerCase(), String(p.state_code || '').toLowerCase()].some(v => v && (v === stName || v === st));
    const isAdmin = (p) => /county|state|administrative|region/.test(String(p.type || '') + ' ' + String(p.osm_value || ''));
    const isTown = (p) => p.osm_key === 'place' && /city|town|village|hamlet|suburb/.test(String(p.osm_value || ''));
    const cand = fs.filter(f => f && f.geometry && f.properties && !isAdmin(f.properties) && okState(f.properties));
    const f = cand.find(f => isTown(f.properties) && String(f.properties.name || '').toLowerCase() === city)
      || cand.find(f => String(f.properties.city || f.properties.name || '').toLowerCase() === city)
      || cand[0];
    return f ? { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] } : null;
  } catch (_) { return null; }
}
async function osrmRoute(a, b, withSteps, alts) {
  if (!a || !b) return null;
  try {
    const u = 'https://router.project-osrm.org/route/v1/driving/' + a.lng + ',' + a.lat + ';' + b.lng + ',' + b.lat + '?overview=full&geometries=geojson' + (withSteps ? '&steps=true' : '') + (alts ? '&alternatives=2' : '');
    const r = await geoFetch(u); const j = await r.json();
    if (alts && j && j.routes) return j.routes.map(rt2 => parseRt(rt2, withSteps));
    const rt = j && j.routes && j.routes[0]; if (!rt) return null;
    return parseRt(rt, withSteps);
  } catch (_) { return null; }
}
function parseRt(rt, withSteps) {
  const out = { latlngs: rt.geometry.coordinates.map(c => [c[1], c[0]]), km: rt.distance / 1000, min: Math.round(rt.duration / 60), steps: null };
  if (withSteps && rt.legs && rt.legs[0] && rt.legs[0].steps) {
    out.steps = rt.legs[0].steps.filter(st2 => st2.maneuver && st2.maneuver.type !== 'depart').map(st2 => ({
      lat: st2.maneuver.location[1], lng: st2.maneuver.location[0],
      type: st2.maneuver.type, mod: st2.maneuver.modifier || '', name: st2.name || '', dist: st2.distance || 0, dur: st2.duration || 0,
    }));
  }
  return out;
}
const TURN_ICON = (type, mod) => {
  if (type === 'arrive') return '🏁';
  if (type === 'roundabout' || type === 'rotary') return '↻';
  if (/uturn/.test(mod)) return '⮌';
  if (/left/.test(mod)) return /slight/.test(mod) ? '⬉' : '⬅';
  if (/right/.test(mod)) return /slight/.test(mod) ? '⬈' : '➡';
  return '⬆';
};
// slim Google-style stroked arrows for the main banner
const TURN_SVG = (type, mod) => {
  const P = (d) => '<svg width="40" height="40" viewBox="0 0 36 36" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  if (type === 'arrive') return '<div style="font-size:1.9rem;line-height:1">🏁</div>';
  if (type === 'roundabout' || type === 'rotary') return '<svg width="40" height="40" viewBox="0 0 36 36" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><circle cx="18" cy="20" r="8"/><path d="M18 12 V4 M14 8 L18 4 L22 8"/></svg>';
  if (/uturn/.test(mod)) return P('M12 30 V14 a6 6 0 0 1 12 0 V26 M18 22 L24 29 L30 22');
  if (/slight left/.test(mod)) return P('M22 30 V18 L12 8 M12 17 V8 H21');
  if (/slight right/.test(mod)) return P('M14 30 V18 L24 8 M24 17 V8 H15');
  if (/left/.test(mod)) return P('M26 30 V18 a4 4 0 0 0 -4 -4 H8 M14 8 L8 14 L14 20');
  if (/right/.test(mod)) return P('M10 30 V18 a4 4 0 0 1 4 -4 H28 M22 8 L28 14 L22 20');
  return P('M18 30 V8 M10 15 L18 7 L26 15');
};
const TURN_TXT = (type, mod, name) => {
  const road = name ? ' onto ' + name : '';
  if (type === 'arrive') return 'Arrive at your stop';
  if (type === 'roundabout' || type === 'rotary') return 'Take the roundabout' + road;
  if (/uturn/.test(mod)) return 'Make a U-turn';
  if (mod) return 'Turn ' + mod + road;
  return 'Continue' + road;
};

const stKey = (id, k) => 'lbmap3:' + id + (k ? ':' + k : '');
const getStep = (t) => {
  // server status is the truth — the cached step may be stale (resets, other devices)
  const saved = sessionStorage.getItem(stKey(t.id));
  if (t.status === 'delivered' || t.status === 'invoiced') return 'done';
  if (t.status === 'in_transit') return saved === 'at_delivery' ? 'at_delivery' : 'to_delivery';
  // 10 Dec 2026: 'dispatched' does not prove a pickup check-in (a dispatcher can set it). Opening such a trip as
  // at_pickup skipped the check-in for good, and without one the server never lets the trip go in_transit.
  // It opens as to_pickup: inside 800 m the check-in runs (an existing one answers "already recorded"), see `probe`.
  if (t.status === 'dispatched') return saved === 'at_pickup' ? 'at_pickup' : 'to_pickup';
  return 'to_pickup'; // planned: Mark delivered can NEVER appear here
};
const setStep = (t, s) => { try { sessionStorage.setItem(stKey(t.id), s); } catch (_) {} };
const el = (tag, style, txt) => { const e = document.createElement(tag); if (style) e.style.cssText = style; if (txt != null) e.textContent = txt; return e; };
const money = (n) => '$' + Number(n || 0).toLocaleString();

export async function openTripMap(t, opts = {}) {
  ensurePulseCss();
  const ov = el('div', 'position:fixed;inset:0;height:100dvh;z-index:9999;background:#0f1114;display:flex;flex-direction:column;font-family:Manrope,system-ui,sans-serif');
  document.body.appendChild(ov); lockPage(ov);
  const mapWrap = el('div', 'position:relative;flex:1;min-height:0');
  const mapDiv = el('div', 'position:absolute;inset:0');
  mapWrap.appendChild(mapDiv);
  ov.appendChild(mapWrap);
  const ui = mapWrap; // controls live INSIDE the map pane; the sheet sits below it

  // ---- top bar: stage chip + rate + docs/close ----
  const top = el('div', 'position:absolute;top:0;left:0;right:0;z-index:1000;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:13px 14px;background:none');
  const stageChip = { set textContent(v) {} }; // the sheet's hero says this now (paint → setHero)
  // 10 Dec 2026: the sheet follows the portal theme and the native app's design (mobile/src/screens/trips/map-parts.tsx)
  let tripRt = null; // the whole A→B road, for the hero before there is a GPS fix
  const DARK = document.documentElement.getAttribute('data-lbtheme') === 'dark';
  const C = DARK
    ? { surface: '#121A2B', surface2: '#1A2336', border: '#273247', border2: '#34405A', text: '#E6EAF0', text2: '#A9B4C4', text3: '#8C98A8', link: '#6CB6FA', okText: '#86EFAC', warnText: '#FDBA74', tintInfo: 'rgba(8,131,247,.18)' }
    : { surface: '#FFFFFF', surface2: '#EEF2F7', border: '#E3E8EF', border2: '#CBD3DE', text: '#10223B', text2: '#4B5A6E', text3: '#5F6B7A', link: '#0868C9', okText: '#166534', warnText: '#B53F04', tintInfo: 'rgba(8,131,247,.08)' };
  const LIFT = 'box-shadow:0 4px 14px rgba(16,34,59,' + (DARK ? '.45' : '.16') + ')';
  const plain = (v) => { const o = String(v == null ? '' : v).replace(/^[^A-Za-z0-9$]+/, ''); return o || String(v == null ? '' : v); };
  const svg = (d, fill) => '<svg width="20" height="20" viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (fill ? 0 : 2) + '" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  const IC = {
    doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    volume: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
    mute: svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>'),
    moon: svg('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14.5 14.5 0 0 1 0 18M12 3a14.5 14.5 0 0 0 0 18"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    nav: svg('<path d="M3 11.5 21 3l-8.5 18-1.7-7.8z"/>'),
    flask: svg('<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>'),
    stop: svg('<rect x="6" y="6" width="12" height="12" rx="2.5"/>', true),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    down: svg('<path d="m6 9 6 6 6-6"/>'),
  };
  const topSpacer = el('div', '');
  const chipBtn = (ico, label) => { const b0 = el('button', 'pointer-events:auto;background:' + C.surface + ';border:0;color:' + C.text + ';width:42px;height:42px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;' + LIFT); b0.innerHTML = ico; if (label) { b0.title = label; b0.setAttribute('aria-label', label); } return b0; };
  const docsBtn = chipBtn(IC.doc, 'Trip documents');
  const styleBtn = chipBtn({ day: IC.moon, dark: IC.globe, sat: IC.sun }[localStorage.getItem('lb:mapstyle') || 'day'] || IC.moon, 'Map style');
  let voiceOn = localStorage.getItem('lb:voice') !== '0';
  const voiceBtn = chipBtn(voiceOn ? IC.volume : IC.mute, 'Voice directions');
  voiceBtn.onclick = () => { voiceOn = !voiceOn; localStorage.setItem('lb:voice', voiceOn ? '1' : '0'); voiceBtn.innerHTML = voiceOn ? IC.volume : IC.mute; };
  const say = (txt) => { if (!voiceOn) return; try { const u2 = new SpeechSynthesisUtterance(txt); u2.lang = 'en-US'; u2.rate = 1.02; speechSynthesis.cancel(); speechSynthesis.speak(u2); } catch (_) {} };
  styleBtn.onclick = () => {
    mode = MODE_NEXT[mode] || 'day';
    localStorage.setItem('lb:mapstyle', mode);
    styleBtn.innerHTML = MODE_ICON[mode];
    tiles.setUrl(TILES[mode]); setTileLook();
    if (mode === 'sat') tiles.options.maxZoom = 19;
    mapDiv.style.background = mode === 'day' ? '#e8ecf1' : '#0f1114';
    try { openTripMap._flow && openTripMap._flow.setStyle({ color: mode === 'day' ? '#10223B' : '#ffffff' }); } catch (_) {}
  };
  const sim = { on: false, timer: null, path: [], i: 0, pauseUntil: 0, pausedOnce: false };
  // bl_train_0548: training carriers get the test-drive simulator too — a trainee is never physically at the pickup.
  const DEV_HOST = /^(\d+\.|localhost$|192\.|172\.|10\.)/.test(location.hostname) || !!window.__LB_TRAINING;
  const gmapBtn = chipBtn(IC.nav); gmapBtn.setAttribute('aria-label', 'Navigate in Google Maps'); gmapBtn.title = 'Navigate in Google Maps — switch back to LoadBoot at each stop so your check-in is recorded';
  const simBtn = DEV_HOST ? chipBtn(IC.flask, 'Test drive') : null;
  const x = chipBtn(IC.x, 'Close map');
  const btns = el('div', 'display:flex;gap:7px;align-items:center');
  btns.append(...[gmapBtn, simBtn, voiceBtn, styleBtn, docsBtn, x].filter(Boolean));
  gmapBtn.onclick = () => {
    const tg9 = (typeof target === 'function' ? target() : null) || D || P;
    if (!tg9) { flash('Stops not pinned yet — wait a moment.'); return; }
    try { window.open('https://www.google.com/maps/dir/?api=1&destination=' + tg9.lat + ',' + tg9.lng + '&travelmode=driving', '_blank', 'noopener'); } catch (_) {}
    flash('🗺 Google Maps opened for navigation. Tracking pauses while LoadBoot is not on your screen — switch back when you reach each stop so your check-in and detention time are recorded.');
  };
  top.append(topSpacer, btns);
  ui.appendChild(top);
  const navBox = el('div', 'position:absolute;top:66px;left:10px;right:10px;z-index:1000;display:none;background:linear-gradient(135deg,#10223B,#173456);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:15px 18px;box-shadow:0 12px 34px rgba(0,0,0,.55)');
  const navMain = el('div', 'display:flex;align-items:center;gap:16px');
  const navArrow = el('div', 'flex:none;width:44px;height:44px;display:flex;align-items:center;justify-content:center');
  const navTxtW = el('div', 'min-width:0');
  const navRoad = el('div', 'color:#fff;font-weight:800;font-size:1.28rem;line-height:1.25', '');
  const navDist = el('div', 'color:#9fc0e8;font-weight:700;font-size:.92rem;margin-top:3px;letter-spacing:.01em', '');
  navTxtW.append(navRoad, navDist);
  navMain.append(navArrow, navTxtW);
  const navThen = el('div', 'color:#dbe7f8;font-size:1.02rem;font-weight:800;margin-top:9px;padding-top:9px;border-top:1px solid rgba(255,255,255,.12);display:none;line-height:1.35', '');
  navBox.append(navMain, navThen);
  ui.appendChild(navBox);
  const bottom = el('div', 'flex:none');
  ov.appendChild(bottom);

  let watchId = null;
  let wake = null;
  const grabWake = async () => { try { wake = await navigator.wakeLock.request('screen'); } catch (_) {} };
  grabWake();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') grabWake(); });
  const fitViewport = () => {
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    ov.style.height = vh + 'px';
  };
  fitViewport();
  const _vv = window.visualViewport;
  const onVV = () => { fitViewport(); try { map && map.invalidateSize(); } catch (_) {} };
  if (_vv) { _vv.addEventListener('resize', onVV); _vv.addEventListener('scroll', onVV); }
  window.addEventListener('resize', onVV);
  const close = () => {
    try { wake && wake.release(); } catch (_) {}
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    if (_vv) { _vv.removeEventListener('resize', onVV); _vv.removeEventListener('scroll', onVV); }
    window.removeEventListener('resize', onVV);
    ov.remove();
  };
  x.onclick = close;
  docsBtn.onclick = () => { close(); if (opts.docs) try { opts.docs(); } catch (_) {} };

  let L;
  try { L = await ensureLeaflet(); } catch (e) { bottom.appendChild(el('div', 'color:#fff', e.message)); return; }
  const map = L.map(mapDiv, { zoomControl: false, attributionControl: false }).setView([31.5, 73.0], 6);
  // 22 Oct 2026: CARTO basemaps started painting "API KEY REQUIRED" over the driver map. OpenStreetMap tiles need no key;
  // dark = the same tiles through a CSS invert (applied in setTileLook) so all three modes keep working.
  const TILES = { dark: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', day: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', sat: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}' };
  const MODE_ICON = { day: IC.moon, dark: IC.globe, sat: IC.sun }; // icon = what you get NEXT
  const MODE_NEXT = { day: 'dark', dark: 'sat', sat: 'day' };
  let mode = localStorage.getItem('lb:mapstyle') || 'day';
  let tiles = L.tileLayer(TILES[mode] || TILES.day, { maxZoom: 19 }).addTo(map);
  const setTileLook = () => { try { const tp = map.getPane('tilePane'); if (tp) tp.style.filter = mode === 'dark' ? 'invert(1) hue-rotate(180deg) brightness(.92) contrast(.9)' : ''; } catch (_) {} };
  setTileLook();
  mapDiv.style.background = mode === 'day' ? '#e8ecf1' : '#0f1114';
  L.control.attribution({ prefix: false, position: 'topright' }).addAttribution('© OpenStreetMap contributors').addTo(map);
  requestAnimationFrame(() => { try { map.invalidateSize(); } catch (_) {} });
  setTimeout(() => { try { map.invalidateSize(); if (routeLine) map.fitBounds(routeLine.getBounds(), { padding: [70, 70] }); } catch (_) {} }, 400);

  const dot = (color, letter) => L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15],
    html: '<div style="width:30px;height:30px;border-radius:50%;background:' + color + ';display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;font-family:Manrope,sans-serif;box-shadow:0 0 0 4px ' + color + '44,0 4px 12px rgba(0,0,0,.6)">' + letter + '</div>' });
  const truckIcon = L.divIcon({ className: '', iconSize: [46, 46], iconAnchor: [23, 23],
    html: '<div style="width:46px;height:46px;border-radius:50%;background:' + ORANGE + ';display:flex;align-items:center;justify-content:center;font-size:23px;animation:lbpulse 2s infinite;box-shadow:0 6px 16px rgba(0,0,0,.6)">🚛</div>' });
  const bubble = (ll, txt) => L.marker(ll, { zIndexOffset: 1200, icon: L.divIcon({ className: '', iconSize: [1, 1],
    html: '<div style="display:inline-block;width:max-content;transform:translate(-50%,-135%);background:#10223B;border:1px solid rgba(255,255,255,.3);color:#fff;font-weight:800;font-size:13px;font-family:Manrope,sans-serif;padding:7px 12px;border-radius:12px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.45)">' + txt + '</div>' }), interactive: false }).addTo(map);

  let P = (t.pickup_lat != null && t.pickup_lng != null) ? { lat: t.pickup_lat, lng: t.pickup_lng } : await geocode(t.origin);
  let D = (t.delivery_lat != null && t.delivery_lng != null) ? { lat: t.delivery_lat, lng: t.delivery_lng } : await geocode(t.destination);
  // 22 Oct 2026: never pin a guessed pair that disagrees with the load's own miles — a wrong pin is worse than none
  // (the server then demands a GPS check-in at a place the driver will never reach).
  if ((t.pickup_lat == null || t.delivery_lat == null) && P && D && Number(t.miles) > 0
      && hav(P.lat, P.lng, D.lat, D.lng) / 1609.34 > Number(t.miles) * 1.6 + 40) {
    if (t.pickup_lat == null) P = null;
    if (t.delivery_lat == null) D = null;
  }
  if ((t.pickup_lat == null && P) || (t.delivery_lat == null && D)) tripSetStopCoords(t.id, P && P.lat, P && P.lng, D && D.lat, D && D.lng).catch(() => {});
  if (P) { L.marker([P.lat, P.lng], { icon: dot(BLUE, 'A') }).addTo(map); L.circle([P.lat, P.lng], { radius: RADIUS_M, color: BLUE, weight: 1, opacity: .5, fillOpacity: .07 }).addTo(map); }
  if (D) { L.marker([D.lat, D.lng], { icon: dot(ORANGE, 'B') }).addTo(map); L.circle([D.lat, D.lng], { radius: RADIUS_M, color: ORANGE, weight: 1, opacity: .5, fillOpacity: .07 }).addTo(map); }

  let me = null, meMark = null, routeGlow = null, routeLine = null, etaBub = null, feeder = null, abDrawn = false;
  let step = getStep(t);
  let onway = localStorage.getItem(stKey(t.id, 'onway')) === '1' || t.status === 'dispatched';
  // a dispatched trip opened away from the pickup: one try to close an arrival another device may have left open
  let probe = t.status === 'dispatched' && step === 'to_pickup';
  let autoBusy = false, follow = true;
  // 10 Dec 2026: a refused automatic step used to be asked again on every GPS fix (every few seconds). A refused
  // "rolling" alerts the broker each time it is asked, so that one waits 5 minutes; anything else waits a minute.
  let autoRetryAt = 0;
  let lastRefused = '';
  const waitAfter = (e) => { lastRefused = (e && e.message) || ''; autoRetryAt = Date.now() + (/HOLD/.test(lastRefused) ? 300000 : 60000); };
  // ---- MULTI-STOP (Stage 2): extra stops ride between pickup and delivery ----
  let XS = [], xsIdx = 0, atStop = false;
  (async () => {
    try {
      if (!t.load_id) return;
      const r0 = await ccLoadStops(t.load_id);
      if (!r0 || !r0.count || !r0.full) return;
      XS = (r0.stops || []).filter((s0) => s0.lat && s0.lng)
        .map((s0) => ({ seq: parseInt(s0.seq, 10) || 0, lat: +s0.lat, lng: +s0.lng, address: s0.address || '', kind: s0.kind || 'delivery', purpose: s0.purpose || '', sched: s0.sched || '', time: s0.time || '', window: s0.window || '', date: s0.date || '' }))
        .sort((a0, b0) => a0.seq - b0.seq);
      if (!XS.length) return;
      try {
        const pr = await tripStopsProgress(t.id);
        (Array.isArray(pr) ? pr : []).forEach((d0) => {
          // 8 Dec 2026: the server names a stop by its own seq (load_stop_coords), not by its place in this list
          const k0 = XS.findIndex((s9) => s9.seq === (parseInt(String(d0.stop || '').replace('stop_', ''), 10) || 0)) + 1;
          if (!k0) return;
          if (d0.departed_at) xsIdx = Math.max(xsIdx, k0);
          else if (d0.arrived_at) { xsIdx = Math.max(xsIdx, k0 - 1); atStop = true; }
        });
      } catch (_) {}
      XS.forEach((s0, i0) => { try {
        L.marker([s0.lat, s0.lng], { icon: dot('#a855f7', 'S' + (i0 + 1)) }).addTo(map);
        L.circle([s0.lat, s0.lng], { radius: RADIUS_M, color: '#a855f7', weight: 1, opacity: .5, fillOpacity: .07 }).addTo(map);
      } catch (_) {} });
      buildNav(true); paint();
    } catch (_) {}
  })();
  const target = () => (step === 'to_delivery' || step === 'at_delivery')
    ? ((step === 'to_delivery' && xsIdx < XS.length) ? XS[xsIdx] : D) : P;

  const nav = { line: null, steps: null, idx: 0, legKey: null, lastFetch: 0, spoke: {} };
  async function buildNav(force) {
    const tg = target(); if (!me || !tg) return;
    const now2 = Date.now();
    const lk9 = step + ':x' + xsIdx + ':' + (atStop ? 1 : 0);
    if (!force && nav.legKey === lk9 && nav.steps && now2 - nav.lastFetch < 45000) return;
    nav.lastFetch = now2; nav.legKey = lk9;
    const routes = await osrmRoute(me, tg, true, true);
    if (!routes || !routes.length) return;
    const useRt = (rt) => {
      if (nav.line) { nav.line.remove(); nav.line = null; }
      nav.line = L.polyline(rt.latlngs, { color: BLUE, weight: 5.5, opacity: .92 }).addTo(map);
      nav.steps = rt.steps || []; nav.idx = 0; nav.spoke = {};
      nav.min = rt.min; nav.km = rt.km; nav.at = new Date(Date.now() + rt.min * 60000);
    };
    (nav.altLines || []).forEach(l3 => l3.remove()); nav.altLines = [];
    routes.slice(1).forEach(alt => {
      const extra = alt.min - routes[0].min;
      const al = L.polyline(alt.latlngs, { color: '#7d8aa0', weight: 5, opacity: .55, dashArray: '1 10' }).addTo(map);
      al.bindTooltip((extra >= 0 ? '+' : '') + extra + ' min · tap to take this route', { sticky: true });
      al.on('click', () => { (nav.altLines || []).forEach(l3 => l3.remove()); nav.altLines = []; useRt(alt); navTick(); paint(); flash('Route switched — ' + alt.min + ' min · ' + alt.km.toFixed(1) + ' km'); });
      nav.altLines.push(al);
    });
    useRt(routes[0]);
    if (feeder) { feeder.remove(); feeder = null; }
  }
  function navTick() {
    if (!nav.steps || !nav.steps.length || step === 'at_pickup' || step === 'at_delivery' || step === 'done') { navBox.style.display = 'none'; return; }
    // advance past maneuvers we have reached
    while (nav.idx < nav.steps.length - 1 && me && hav(me.lat, me.lng, nav.steps[nav.idx].lat, nav.steps[nav.idx].lng) < 32) { nav.idx++; nav.spoke = {}; }
    const up = nav.steps[nav.idx]; if (!up || !me) { navBox.style.display = 'none'; return; }
    const d2 = hav(me.lat, me.lng, up.lat, up.lng);
    navArrow.innerHTML = TURN_SVG(up.type, up.mod);
    const secs2 = Math.round(d2 / Math.max(lastSpeed || 12, 6));
    navDist.textContent = (d2 >= 1000 ? (d2 / 1000).toFixed(1) + ' km' : d2 + ' m') + ' · ' + (secs2 < 60 ? secs2 + ' sec' : Math.round(secs2 / 60) + ' min') + ' ahead';
    const _act = TURN_TXT(up.type, up.mod, '');
    navRoad.innerHTML = up.name
      ? '<span style="color:#9fc0e8;font-size:.85rem;font-weight:700;display:block;margin-bottom:1px">' + _act.toLowerCase() + ' onto</span>' + up.name
      : _act;
    const nxt = nav.steps[nav.idx + 1];
    if (nxt) {
      navThen.style.display = '';
      navThen.innerHTML = '<span style="color:#8fa6c4;font-size:.8rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;margin-right:8px">Then</span>'
        + '<span style="font-size:1.25rem;vertical-align:-2px;margin-right:6px">' + TURN_ICON(nxt.type, nxt.mod) + '</span>' + TURN_TXT(nxt.type, nxt.mod, nxt.name);
    } else navThen.style.display = 'none';
    navBox.style.display = '';
    if (d2 < 450 && !nav.spoke.far) { nav.spoke.far = true; say('In ' + Math.round(d2 / 50) * 50 + ' meters, ' + TURN_TXT(up.type, up.mod, up.name)); }
    if (d2 < 90 && !nav.spoke.near) { nav.spoke.near = true; say(TURN_TXT(up.type, up.mod, up.name) + (nxt ? '. Then ' + TURN_TXT(nxt.type, nxt.mod, nxt.name) : '')); }
    // off-route? recalc (throttled by buildNav)
    let mind = Infinity; const pts2 = nav.line ? nav.line.getLatLngs() : [];
    for (let i2 = 0; i2 < pts2.length; i2 += Math.max(1, Math.floor(pts2.length / 60))) {
      const dd2 = hav(me.lat, me.lng, pts2[i2].lat, pts2[i2].lng); if (dd2 < mind) mind = dd2;
    }
    if (mind > 260) { say('Rerouting'); buildNav(true); }
  }
  function updateFeeder() {
    const tg = target();
    if (nav.line) { navTick(); return; }
    if (feeder) { feeder.remove(); feeder = null; }
    if (me && tg) feeder = L.polyline([[me.lat, me.lng], [tg.lat, tg.lng]], { color: BLUE, weight: 3, opacity: .85, dashArray: '8 8' }).addTo(map);
  }
  async function drawRoute() {
    // full load route A→B is ALWAYS on the map — no GPS needed for it
    if (!abDrawn && P && D) {
      abDrawn = true;
      const rt = await osrmRoute(P, D); tripRt = rt; try { paint(); } catch (_) {}
      const pts = rt ? rt.latlngs : [[P.lat, P.lng], [D.lat, D.lng]];
      routeGlow = L.polyline(pts, { color: ORANGE, weight: 11, opacity: .16 }).addTo(map);
      routeLine = L.polyline(pts, { color: ORANGE, weight: 4.5, opacity: .95 }).addTo(map);
      openTripMap._flow = L.polyline(pts, { color: mode === 'day' ? '#10223B' : '#ffffff', weight: 2.5, opacity: .9, className: 'lb-flow' }).addTo(map);
      map.fitBounds(routeLine.getBounds(), { padding: [70, 70] });
      if (rt) { etaBub = bubble([D.lat, D.lng], rt.min + ' min · ' + rt.km.toFixed(1) + ' km'); openTripMap._km = rt.km; }
    } else if (!abDrawn) {
      const tg = target() || P || D; if (tg) map.setView([tg.lat, tg.lng], 11);
    }
    updateFeeder();
  }

  // ---- bottom sheet (10 Dec 2026: same design as the native app — hero, thin steps, one orange button, joined cards) ----
  const sheet = el('div', 'background:' + C.surface + ';border-radius:28px 28px 0 0;margin-top:-22px;position:relative;z-index:1001;padding:8px 18px calc(14px + env(safe-area-inset-bottom, 10px));box-shadow:0 -10px 34px rgba(16,34,59,' + (DARK ? '.55' : '.18') + ')');
  try { new ResizeObserver(() => { try { map.invalidateSize(); } catch (_) {} }).observe(sheet); } catch (_) {}
  bottom.appendChild(sheet);
  const handle = el('div', 'width:100%;padding:2px 0 10px;cursor:pointer');
  handle.appendChild(el('div', 'width:40px;height:5px;border-radius:99px;background:' + C.border2 + ';margin:0 auto'));
  sheet.appendChild(handle);
  const contentWrap = el('div', 'max-height:56dvh;overflow-y:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch');
  contentWrap.className = 'lb-sheet-in';
  const miniRow = el('div', 'display:none;align-items:center;justify-content:space-between;gap:10px;padding:0 0 4px;cursor:pointer');
  const miniL = el('div', 'min-width:0;flex:1');
  const miniTime = el('div', 'color:' + C.text + ';font-weight:800;font-size:1.4rem;letter-spacing:-.02em;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis', '');
  const miniTxt = el('div', 'color:' + C.text2 + ';font-weight:600;font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis', '');
  miniL.append(miniTime, miniTxt);
  const exitBtn = el('button', 'flex:none;border:0;border-radius:99px;padding:12px 20px;background:#dc2626;color:#fff;font-weight:800;font-size:.9rem;cursor:pointer;font-family:Manrope,sans-serif', 'Exit');
  exitBtn.onclick = (e2) => { e2.stopPropagation(); close(); };
  const openHint = el('button', 'flex:none;border:0;border-radius:99px;padding:12px 16px;background:' + C.surface2 + ';color:' + C.text + ';font-weight:800;font-size:.85rem;cursor:pointer;font-family:Manrope,sans-serif', 'Details');
  openHint.setAttribute('aria-label', 'Open trip details');
  openHint.onclick = (e2) => { e2.stopPropagation(); toggleSheet(); };
  miniRow.append(miniL, openHint, exitBtn);
  sheet.appendChild(miniRow);
  let collapsed = false;
  const toggleSheet = () => {
    collapsed = !collapsed;
    contentWrap.style.display = collapsed ? 'none' : '';
    miniRow.style.display = collapsed ? 'flex' : 'none';
    if (openTripMap._fs) openTripMap._fs.textContent = collapsed ? 'Trip details' : 'Full map';
    try { paint(); } catch (_) {}
    setTimeout(() => { try { map.invalidateSize(); if (routeLine && !collapsed) map.fitBounds(routeLine.getBounds(), { padding: [70, 70] }); } catch (_) {} }, 60);
  };
  handle.onclick = toggleSheet; miniRow.onclick = toggleSheet;
  openTripMap._toggle = toggleSheet;
  sheet.appendChild(contentWrap);
  // hero: a small status line, one big number, one line under it; the rate and the fold button on the right
  const heroRow = el('div', 'display:flex;align-items:flex-start;gap:12px');
  const heroL = el('div', 'flex:1;min-width:0');
  const eyeRow = el('div', 'display:flex;align-items:center;gap:6px');
  const eyeDot = el('span', 'flex:none;width:7px;height:7px;border-radius:50%;background:' + BLUE);
  const eyeTxt = el('span', 'font-weight:800;font-size:.69rem;letter-spacing:.08em;color:' + C.link + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis', '');
  eyeRow.append(eyeDot, eyeTxt);
  const heroBig = el('div', 'margin-top:2px;font-weight:800;font-size:1.9rem;line-height:1.2;letter-spacing:-.03em;color:' + C.text + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis', '');
  const heroSub = el('div', 'font-weight:600;font-size:.85rem;line-height:1.4;color:' + C.text2 + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis', '');
  heroL.append(eyeRow, heroBig, heroSub);
  const heroR = el('div', 'flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:8px');
  const foldBtn = el('button', 'width:38px;height:38px;border:0;border-radius:50%;background:' + C.surface2 + ';color:' + C.text + ';display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0');
  foldBtn.innerHTML = IC.down; foldBtn.setAttribute('aria-label', 'Full map'); foldBtn.onclick = () => toggleSheet();
  const headRate = el('div', 'color:' + C.text + ';font-weight:800;font-size:1.06rem;letter-spacing:-.01em');
  headRate.textContent = money(t.rate);
  heroR.append(foldBtn, headRate);
  heroRow.append(heroL, heroR);
  contentWrap.appendChild(heroRow);
  let heroNow = { big: '', sub: '' };
  const setHero = (eyebrow, tone, big, sub) => {
    eyeTxt.textContent = eyebrow; eyeTxt.style.color = tone === 'ok' ? C.okText : tone === 'warn' ? C.warnText : C.link;
    eyeDot.style.background = tone === 'ok' ? '#16A34A' : tone === 'warn' ? ORANGE : BLUE;
    heroBig.textContent = big; heroSub.textContent = sub; heroSub.style.display = sub ? '' : 'none';
    heroNow = { big, sub };
  };
  // ---- journey: five thin bars — done green, current orange ----
  const STEPS = ['Start', 'Pickup', 'Drive', 'Deliver', 'Paid'];
  const stepsRow = el('div', 'display:flex;gap:6px;margin:14px 0 14px');
  const stepEls = STEPS.map((lb) => {
    const wrap = el('div', 'flex:1;min-width:0');
    const bar = el('div', 'height:4px;border-radius:2px;background:' + C.border + ';transition:background .25s');
    const txt = el('div', 'font-size:.66rem;font-weight:700;color:' + C.text3 + ';margin-top:6px', lb);
    wrap.append(bar, txt); wrap._bar = bar; wrap._txt = txt;
    return wrap;
  });
  stepEls.forEach(w => stepsRow.appendChild(w));
  contentWrap.appendChild(stepsRow);
  function paintSteps(idx) { // idx = current step 0..4
    stepEls.forEach((w, i) => {
      const done = i < idx, cur = i === idx;
      w._bar.style.background = done ? '#16A34A' : cur ? ORANGE : C.border;
      w._txt.style.color = cur ? C.text : done ? C.text2 : C.text3;
      w._txt.style.fontWeight = cur ? '800' : '700';
    });
  }
  const card = el('div', '');
  contentWrap.appendChild(card);
  const ACT_CSS = 'width:100%;min-height:56px;border:0;border-radius:18px;padding:14px 16px;font-size:1.03rem;font-weight:800;font-family:Manrope,sans-serif;cursor:pointer;background:' + ORANGE + ';color:#fff;box-shadow:0 8px 22px rgba(252,83,5,.32);transition:opacity .15s';
  const AUTO_CSS = 'width:100%;min-height:54px;border:0;border-radius:18px;padding:13px 16px;font-size:.92rem;font-weight:700;font-family:Manrope,sans-serif;cursor:default;background:' + C.tintInfo + ';color:' + C.text + ';display:flex;align-items:center;gap:11px;text-align:left;line-height:1.35';
  const actBtn = el('button', ACT_CSS, '…');
  const statEl = el('div', 'color:' + C.text2 + ';font-size:.83rem;font-weight:500;margin:10px 2px 0;line-height:1.5');
  // an automatic step is a calm blue row with a live dot, not a faded orange button; emoji stay out of the sheet
  function dress() {
    const raw = actBtn.textContent, wait = /Waiting for GPS/.test(raw), auto = actBtn.disabled && !wait;
    actBtn.textContent = plain(raw);
    actBtn.className = auto ? 'lb-auto' : '';
    actBtn.style.cssText = auto ? AUTO_CSS : ACT_CSS + (wait ? ';opacity:.5;cursor:default' : '');
    statEl.textContent = plain(statEl.textContent);
  }
  // pickup → delivery as one card
  const when = (iso) => { if (!iso) return ''; try { return new Date(iso).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (_) { return ''; } };
  const routeCard = el('div', 'border-radius:18px;background:' + C.surface2 + ';padding:14px;margin-top:14px');
  const rcRow = (color, letter, title, sub, last) => {
    const r0 = el('div', 'display:flex;gap:12px');
    const rail = el('div', 'flex:none;width:24px;display:flex;flex-direction:column;align-items:center');
    const pin = el('div', 'width:24px;height:24px;border-radius:50%;background:' + color + ';color:#fff;font-weight:800;font-size:.72rem;display:flex;align-items:center;justify-content:center', letter);
    rail.appendChild(pin);
    if (!last) rail.appendChild(el('div', 'flex:1;width:2px;min-height:14px;margin:3px 0;border-radius:1px;background:' + C.border2));
    const body = el('div', 'flex:1;min-width:0;padding-bottom:' + (last ? '0' : '12px'));
    const ti = el('div', 'font-weight:700;font-size:.94rem;line-height:1.4;color:' + C.text, title);
    const su = el('div', 'font-weight:500;font-size:.78rem;line-height:1.4;color:' + C.text3 + (sub ? '' : ';display:none'), sub);
    body.append(ti, su); r0.append(rail, body); r0._pin = pin; r0._ti = ti;
    return r0;
  };
  const rcStops = rcRow('#a855f7', '', '', 'Purple pins on the map');
  rcStops.style.display = 'none';
  routeCard.append(
    rcRow(BLUE, 'A', t.origin || 'Pickup', t.pickup_mode === 'fcfs' ? 'First come, first served' : when(t.scheduled_pickup)),
    rcStops,
    rcRow(ORANGE, 'B', t.destination || 'Delivery', when(t.scheduled_delivery), true));
  const statsRow = el('div', 'display:flex;border-radius:18px;background:' + C.surface2 + ';margin-top:10px;padding:12px 0');
  const statBox = (label2, first) => {
    const b2 = el('div', 'flex:1;min-width:0;text-align:center;padding:0 8px' + (first ? '' : ';border-left:1px solid ' + C.border2));
    const v2 = el('div', 'color:' + C.text + ';font-weight:800;font-size:1rem;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis', '—');
    b2.append(v2, el('div', 'color:' + C.text3 + ';font-size:.7rem;font-weight:600;margin-top:2px', label2));
    b2._v = v2; return b2;
  };
  const sbSpeed = statBox('Speed', true), sbDist = statBox('Left'), sbSched = statBox('Appointment');
  statsRow.append(sbSpeed, sbDist, sbSched);
  const capLbl = (txt) => el('div', 'font-weight:800;font-size:.66rem;letter-spacing:.08em;color:' + C.text3 + ';margin:16px 2px 8px', txt);
  const proofSlot = el('div', 'display:none');
  // external navigation row — always available
  const extRow = el('div', 'display:flex;gap:8px');
  const extBtn = (label) => el('button', 'flex:1;min-width:0;border:0;border-radius:14px;padding:12px 6px;font-size:.8rem;font-weight:700;cursor:pointer;background:' + C.surface2 + ';color:' + C.text + ';font-family:Manrope,sans-serif', label);
  const gBtn = extBtn('Google Maps'), wBtn = extBtn('Waze'), oBtn = extBtn('Other apps');
  extRow.append(gBtn, wBtn, oBtn);
  const extNote = el('div', 'color:' + C.text3 + ';font-size:.74rem;font-weight:500;margin:8px 2px 0;line-height:1.45', 'Check-ins and proof stay in LoadBoot whichever app you drive with.');
  card.append(actBtn, statEl, routeCard, statsRow, proofSlot, capLbl('NAVIGATE WITH'), extRow, extNote);
  // ---- one-time coach card: explains that the trip runs itself ----
  let coachEl = null;
  try {
    if (!localStorage.getItem('lb:trip:coach')) {
      coachEl = el('div', 'background:' + C.tintInfo + ';border-radius:18px;padding:14px;margin-top:14px');
      coachEl.append(
        el('div', 'color:' + C.text + ';font-weight:800;font-size:.9rem;margin-bottom:4px', 'This trip mostly drives itself'),
        el('div', 'color:' + C.text2 + ';font-size:.8rem;font-weight:500;line-height:1.55', 'Just drive — LoadBoot checks you in automatically at pickup and delivery, starts your detention clock at the dock, and records departure. Your only taps: “I am on my way” at the start, “Mark delivered” at the end, then upload the POD to get paid.'));
      const okB = el('button', 'margin-top:8px;border:0;padding:4px 0;font-weight:800;font-size:.84rem;cursor:pointer;background:none;color:' + C.link + ';font-family:Manrope,sans-serif', 'Got it');
      okB.onclick = () => { try { localStorage.setItem('lb:trip:coach', '1'); } catch (_) {} coachEl.remove(); coachEl = null; };
      coachEl.appendChild(okB);
      contentWrap.appendChild(coachEl);
    }
  } catch (_) {}
  // ---- dock evidence quick-capture: shows ONLY while on site (paper + GPS = bulletproof claim) ----
  const proofRow = el('div', 'display:flex;gap:8px');
  const proofNote = el('div', 'color:' + C.text3 + ';font-size:.74rem;font-weight:500;margin:8px 2px 0;line-height:1.45', 'Photo the dock, the facility-signed BOL/POD (with IN/OUT times) and any lumper receipt \u2014 they attach to this trip and land in any claim automatically.');
  const proofInput = (() => { const i9 = el('input', 'display:none'); i9.type = 'file'; i9.accept = '.pdf,.jpg,.jpeg,.png,.webp'; return i9; })();
  let proofKind = 'stop_photo';
  const mkProof = (label9, kind9) => { const b9 = extBtn(label9); b9.onclick = () => { proofKind = kind9; proofInput.click(); }; return b9; };
  proofRow.append(mkProof('Dock photo', 'stop_photo'), mkProof('Signed BOL/POD', 'bol_signed'), mkProof('Lumper receipt', 'lumper_receipt'));
  proofInput.onchange = async () => {
    const f9 = proofInput.files && proofInput.files[0]; if (!f9) return;
    const kind9 = (proofKind === 'bol_signed' && (step === 'at_delivery' || step === 'to_delivery' || step === 'done')) ? 'pod_signed' : proofKind;
    try {
      flash('\u23F3 Uploading proof\u2026');
      const st9 = await import('../shared/storage.js');
      const m9 = await st9.uploadTripDoc(f9, t.id, kind9);
      await pocketUploadTripDoc({ trip: t.id, kind: kind9, path: m9.path, fileName: m9.fileName, contentType: m9.contentType, size: m9.size });
      flash('\u2713 Proof attached \u2014 it goes into any claim automatically');
    } catch (e9) { flash((e9 && e9.message) || 'Upload failed', true); }
    proofInput.value = '';
  };
  proofSlot.append(capLbl('ADD PROOF WHILE YOU WAIT'), proofRow, proofNote, proofInput);
  const destLL = () => { const tg = target(); return tg ? tg.lat + ',' + tg.lng : encodeURIComponent(((step === 'to_delivery' || step === 'at_delivery') ? t.destination : t.origin) || ''); };
  gBtn.onclick = () => window.open('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + destLL(), '_blank');
  wBtn.onclick = () => window.open('https://waze.com/ul?ll=' + destLL() + '&navigate=yes', '_blank');
  oBtn.onclick = () => {
    const q2 = destLL();
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) window.open('https://maps.apple.com/?daddr=' + q2 + '&dirflg=d', '_blank');
    else location.href = 'geo:' + q2;
  };
  // recenter
  const ICO = {
    globe: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14.5 14.5 0 0 1 0 18M12 3a14.5 14.5 0 0 0 0 18"/></svg>',
    route: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="19" r="2.6"/><circle cx="18" cy="5" r="2.6"/><path d="M8 17c6-2 2-8 8-10" stroke-dasharray="3 3"/></svg>',
    locate: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3 11.5 L21 3 L12.5 21 L10.8 13.2 Z"/></svg>',
    warn: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97706" stroke-width="2" stroke-linejoin="round"><path d="M12 3 L22 20 H2 Z"/><path d="M12 9v5" stroke-linecap="round"/><circle cx="12" cy="17" r="0.6" fill="#D97706"/></svg>',
  };
  const stack = el('div', 'position:absolute;right:12px;bottom:30px;z-index:1000;display:flex;flex-direction:column;background:' + C.surface + ';color:' + C.text + ';border-radius:99px;overflow:hidden;' + LIFT);
  const stackBtn = (svg) => { const b2 = el('button', 'width:52px;height:52px;border:0;background:none;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer'); b2.innerHTML = svg; return b2; };
  const sep = () => el('div', 'height:1px;margin:0 14px;background:' + C.border);
  const glBtn = stackBtn(ICO.globe);
  glBtn.onclick = () => styleBtn.onclick();
  const ovwBtn = stackBtn(ICO.route);
  ovwBtn.onclick = () => { follow = false; recPillShow(); try { if (routeLine) map.fitBounds(routeLine.getBounds(), { padding: [60, 60] }); } catch (_) {} };
  const rec = stackBtn(ICO.locate);
  stack.append(glBtn, sep(), ovwBtn, sep(), rec);
  ui.appendChild(stack);
  const hazBtn = el('button', 'position:absolute;right:12px;bottom:212px;z-index:1000;width:52px;height:52px;border-radius:50%;border:0;background:' + C.surface + ';display:flex;align-items:center;justify-content:center;cursor:pointer;' + LIFT);
  hazBtn.innerHTML = ICO.warn;
  hazBtn.onclick = () => { close(); if (opts.emergency) try { opts.emergency(); } catch (_) {} };
  ui.appendChild(hazBtn);
  let recPillShow = () => {};
  const fsPill = el('button', 'position:absolute;left:14px;bottom:30px;z-index:1000;border:0;border-radius:99px;padding:12px 16px;font-size:.84rem;font-weight:800;font-family:Manrope,sans-serif;background:' + C.surface + ';color:' + C.text + ';cursor:pointer;' + LIFT, 'Full map');
  ui.appendChild(fsPill);
  openTripMap._fs = fsPill;
  fsPill.onclick = () => { if (openTripMap._toggle) openTripMap._toggle(); };
  const recPill = el('button', 'position:absolute;left:14px;bottom:86px;z-index:1000;display:none;border:0;border-radius:99px;padding:13px 18px;font-size:.9rem;font-weight:900;font-family:Manrope,sans-serif;background:#0883F7;color:#fff;cursor:pointer;box-shadow:0 8px 20px rgba(8,131,247,.45)', 'Re-center');
  ui.appendChild(recPill);
  const doRecenter = () => {
    follow = true; recPill.style.display = 'none';
    if (me) map.setView([me.lat, me.lng], 16, { animate: true });
    else try { if (routeLine) map.fitBounds(routeLine.getBounds(), { padding: [70, 70] }); } catch (_) {} };
  recPill.onclick = doRecenter;
  recPillShow = () => { recPill.style.display = ''; };
  rec.onclick = () => doRecenter();

  const puIn = () => {
    if (t.pickup_mode === 'fcfs') return ' \u00b7 FCFS';
    if (!t.scheduled_pickup) return '';
    let d2 = Math.floor((new Date(t.scheduled_pickup).getTime() - Date.now()) / 60000);
    const late = d2 < 0; if (late) d2 = -d2;
    const hh = Math.floor(d2 / 60), mm = d2 % 60;
    return (late ? ' \u00b7 \u26a0 PU late ' : ' \u00b7 PU in ') + (hh ? hh + 'h ' : '') + mm + 'm';
  };
  let lastSpeed = null;
  function paint() {
    const tg = target();
    const distM = (me && tg) ? hav(me.lat, me.lng, tg.lat, tg.lng) : null;
    if (collapsed) {
    }
    sbSpeed._v.textContent = lastSpeed != null ? Math.round(lastSpeed * 3.6) + ' km/h' : '—';
    sbDist._v.textContent = distM != null ? fmtKm(distM) : '—';
    const schedT = (step === 'to_delivery' || step === 'at_delivery') ? t.scheduled_delivery : t.scheduled_pickup;
    sbSched._v.textContent = t.pickup_mode === 'fcfs' ? 'FCFS' : schedT ? new Date(schedT).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—';
    if (step === 'to_delivery' && xsIdx < XS.length && XS[xsIdx]) { sbSched._v.textContent = XS[xsIdx].sched === 'Appointment' ? (XS[xsIdx].time || 'appt') : (XS[xsIdx].window ? 'FCFS' : sbSched._v.textContent); }
    paintSteps(step === 'to_pickup' ? (onway ? 1 : 0) : step === 'at_pickup' ? 1 : step === 'to_delivery' ? 2 : step === 'at_delivery' ? 3 : 4);
    const onSite = step === 'at_pickup' || step === 'at_delivery' || atStop;
    proofSlot.style.display = onSite ? 'block' : 'none';
    const near = distM != null && distM <= RADIUS_M;
    actBtn.disabled = false; actBtn.style.opacity = '1';
    const etaTxt = nav.min != null ? (nav.min + ' min · ' + nav.km.toFixed(1) + ' km · ' + nav.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : null;
    if (step === 'to_pickup') {
      stageChip.textContent = etaTxt ? '🚛 ' + etaTxt : '🚛 To pickup' + (distM != null ? ' · ' + fmtKm(distM) : '') + puIn();
      if (!onway) {
        if (me) { actBtn.textContent = '🚛  I am on my way'; statEl.textContent = 'Tap to let dispatch and the broker know you are rolling toward A.'; }
        else if (DEV_HOST) { actBtn.textContent = '🧪  Start test drive'; statEl.textContent = 'No GPS on this test address — the simulator drives the whole trip for you: auto check-in, dock time, departure, delivery.'; }
        else { actBtn.textContent = '📡  Waiting for GPS…'; actBtn.disabled = true; actBtn.style.opacity = '.5'; statEl.textContent = 'The trip cannot start without location — enable GPS to begin.'; }
      } else if (near) {
        actBtn.textContent = '📍  Checking you in at the pickup…';
        statEl.textContent = 'You are inside the pickup zone — auto check-in is running.';
      } else {
        actBtn.textContent = '📍  Auto check-in at 800 m' + (distM != null ? ' — ' + fmtKm(distM) + ' to go' : '');
        actBtn.disabled = true; actBtn.style.opacity = '.55';
        statEl.textContent = 'Just drive. The moment you enter the blue circle at A, LoadBoot checks you in and updates the broker — no tap needed.';
      }
    } else if (step === 'at_pickup') {
      stageChip.textContent = '📦 At pickup · detention clock running';
      // 10 Dec 2026: the server refuses a departure inside 800 m (or without GPS), so inside the zone this button could only fail
      if (!me || (P && hav(me.lat, me.lng, P.lat, P.lng) <= RADIUS_M)) {
        actBtn.textContent = '🚛  Just drive out — leaving records itself'; actBtn.disabled = true; actBtn.style.opacity = '.55';
        statEl.textContent = 'Checked in at A ✓ (broker notified). Load up — when you drive out of the 800 m zone, your departure records itself. No tap needed.';
      } else {
        actBtn.textContent = '🚛  Loaded — leaving pickup';
        statEl.textContent = 'Checked in at A ✓ (broker notified). When you drive out of the zone we record departure automatically — or tap when loaded.';
      }
    } else if (step === 'to_delivery' && atStop && XS[xsIdx]) {
      stageChip.textContent = '📦 At stop ' + (xsIdx + 1) + '/' + XS.length + ' · detention clock running';
      if (!me || hav(me.lat, me.lng, XS[xsIdx].lat, XS[xsIdx].lng) <= RADIUS_M) { actBtn.textContent = '🚛  Just drive out — leaving stop ' + (xsIdx + 1) + ' records itself'; actBtn.disabled = true; actBtn.style.opacity = '.55'; }
      else actBtn.textContent = '🚛  Done here — leaving stop ' + (xsIdx + 1);
      statEl.textContent = (XS[xsIdx].kind === 'pickup' ? '📦 Load the freight: ' : '📤 Drop the freight: ') + (XS[xsIdx].purpose || 'as per rate con') + ' — GPS-stamped, broker notified. Drive out of the zone and departure records itself.';
    } else if (step === 'to_delivery' && xsIdx < XS.length) {
      stageChip.textContent = etaTxt ? '🚛 ' + etaTxt + ' · stop ' + (xsIdx + 1) + '/' + XS.length : '🚛 To stop ' + (xsIdx + 1) + '/' + XS.length + (distM != null ? ' · ' + fmtKm(distM) : '');
      if (near) { actBtn.textContent = '📍  Checking you in at stop ' + (xsIdx + 1) + '…'; statEl.textContent = 'Inside the stop zone — auto check-in is running.'; }
      else { actBtn.textContent = '📍  Auto check-in at 800 m — stop ' + (xsIdx + 1) + (distM != null ? ' · ' + fmtKm(distM) : ''); actBtn.disabled = true; actBtn.style.opacity = '.55'; statEl.textContent = (XS[xsIdx].kind === 'pickup' ? '📦 EXTRA PICKUP' : '📤 EXTRA DELIVERY') + ' ' + (xsIdx + 1) + (XS[xsIdx].purpose ? ' — ' + XS[xsIdx].purpose : '') + (XS[xsIdx].address ? ' · ' + XS[xsIdx].address : '') + '. Entering the purple circle checks you in automatically — its own detention clock and stop-off fee are tracked.'; }
    } else if (step === 'to_delivery') {
      stageChip.textContent = etaTxt ? '🚛 ' + etaTxt : '🚛 On the road' + (distM != null ? ' · ' + fmtKm(distM) + ' to B' : '') + ' · ' + money(t.rate);
      // 10 Dec 2026: this was a "Mark delivered" button, but the server only accepts delivered after a GPS check-in at a pinned delivery, so it could never work
      if (!tg) { actBtn.textContent = '📍  Delivery not on the map'; actBtn.disabled = true; actBtn.style.opacity = '.55'; statEl.textContent = 'The delivery could not be placed on the map, so check-in cannot run. Ask your dispatcher to set the delivery address on the load.'; }
      else if (near) { actBtn.textContent = '📍  Checking you in at the delivery…'; statEl.textContent = 'Inside the delivery zone — auto check-in is running.'; }
      else { actBtn.textContent = '📍  Auto check-in at 800 m' + (distM != null ? ' — ' + fmtKm(distM) + ' to go' : ''); actBtn.disabled = true; actBtn.style.opacity = '.55'; statEl.textContent = 'Drive to B. Entering the orange circle checks you in automatically.'; }
    } else if (step === 'at_delivery') {
      stageChip.textContent = '🏁 At delivery';
      actBtn.textContent = '✓  Mark delivered';
      statEl.textContent = 'Checked in at B ✓ Unload, mark delivered, then upload the POD to get paid faster.';
    } else {
      stageChip.textContent = '✅ Delivered';
      actBtn.textContent = opts.pod ? '📄  Upload POD' : 'Delivered ✓ — close';
      statEl.textContent = opts.pod ? 'Trip complete. Tap Upload POD to send the signed BOL/POD and get paid.' : 'Trip complete. Upload your POD from the trip card.';
    }
    // while a refused automatic step waits for its next try, the driver keeps seeing why (it used to vanish on the next GPS fix)
    if (lastRefused && Date.now() < autoRetryAt) statEl.textContent = lastRefused;
    dress();
    // hero — the same words the native app shows
    const xOn = step === 'to_delivery' && xsIdx < XS.length && XS[xsIdx];
    const xLbl = (xsIdx + 1) + ' of ' + XS.length;
    const mins = (m) => m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min';
    const arr = () => nav.km.toFixed(1) + ' km \u00b7 arrive ' + nav.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (step === 'done') setHero('DELIVERED', 'ok', 'Delivered', opts.pod ? 'Upload the POD to get paid' : 'Upload your POD from the trip card');
    else if (xOn && atStop) setHero('CHECKED IN', 'warn', 'At stop ' + xLbl, 'Detention clock running');
    else if (step === 'at_pickup') setHero('CHECKED IN', 'ok', 'At pickup', 'Detention clock running');
    else if (step === 'at_delivery') setHero('CHECKED IN', 'ok', 'At delivery', 'Unload, then mark delivered');
    else {
      const eb = xOn ? 'TO STOP ' + (xsIdx + 1) + '/' + XS.length : step === 'to_pickup' ? 'TO PICKUP' : 'ON THE ROAD';
      if (nav.min != null) setHero(eb, xOn ? 'warn' : 'info', mins(nav.min), arr());
      else setHero(eb, xOn ? 'warn' : 'info', distM != null ? fmtKm(distM) : tripRt ? mins(tripRt.min) : '\u2014', xOn ? 'to stop ' + xLbl : step === 'to_pickup' ? 'to pickup' + puIn() : 'to delivery');
    }
    rcStops.style.display = XS.length ? 'flex' : 'none';
    if (XS.length) { rcStops._pin.textContent = String(XS.length); rcStops._ti.textContent = XS.length === 1 ? '1 extra stop on the way' : XS.length + ' extra stops on the way'; }
    if (collapsed) { miniTime.textContent = heroNow.big; miniTxt.textContent = heroNow.sub; }
  }

  function flash(msg, bad) {
    const b2 = el('div', 'position:absolute;top:64px;left:50%;transform:translate(-50%,0);z-index:1002;display:flex;align-items:center;gap:9px;background:#10223B;color:#fff;font-weight:700;font-size:.86rem;line-height:1.4;padding:11px 18px;border-radius:22px;box-shadow:0 10px 28px rgba(0,0,0,.35);animation:lbdrop .3s ease-out;max-width:88%');
    b2.append(el('span', 'flex:none;width:8px;height:8px;border-radius:50%;background:' + (bad ? '#F87171' : '#34D399')), el('span', 'min-width:0', plain(msg)));
    mapWrap.appendChild(b2);
    try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (_) {}
    setTimeout(() => { b2.style.transition = 'opacity .4s'; b2.style.opacity = '0'; setTimeout(() => b2.remove(), 450); }, 3200);
  }
  async function doArrive(stop) {
    if (autoBusy) return; autoBusy = true;
    try {
      let again = false;
      try { await tripArriveGps(t.id, stop, me && me.lat, me && me.lng, sim.on ? 0 : undefined); }
      catch (e) { if (!/already recorded/i.test(e.message || '')) throw e; again = true; }
      step = stop === 'pickup' ? 'at_pickup' : 'at_delivery'; probe = false;
      setStep(t, step); await drawRoute(); paint();
      if (nav.line) { nav.line.remove(); nav.line = null; } nav.steps = null; navBox.style.display = 'none';
      openUp();
      if (!again) flash(stop === 'pickup' ? '\u2713 Checked in at pickup \u2014 broker notified' : '\u2713 Checked in at delivery \u2014 almost done');
    } catch (e) { waitAfter(e); flash((e && e.message) || 'Check-in failed — try the button.', true); statEl.textContent = (e && e.message) || ''; }
    autoBusy = false;
  }
  // checked in at a stop: the folded sheet opens again and the buttons come back, so the next button is in sight
  function openUp() { try { if (collapsed) toggleSheet(); lastReveal = Date.now(); setChrome(true); } catch (_) {} }
  // dispatched trip, truck already away from the pickup: if an arrival is open there, close it and roll; if none, keep heading to A
  async function doProbeDepart() {
    if (autoBusy) { probe = true; return; } autoBusy = true;
    let left = false;
    try {
      try { await tripDepart(t.id, 'pickup', me && me.lat, me && me.lng); left = true; } catch (e) { if (!/no open/i.test(e.message || '')) throw e; }
      if (left) {
        step = 'at_pickup'; // if rolling is refused (rate con not signed), the trip stays at this step and tries again, as before
        await pocketAdvanceTrip(t.id, 'in_transit');
        step = 'to_delivery'; setStep(t, step); await drawRoute(); paint(); buildNav(true);
        flash('\ud83d\ude9b On the road \u2014 departure recorded, detention stamped');
      }
    } catch (e) { waitAfter(e); statEl.textContent = (e && e.message) || ''; }
    autoBusy = false;
  }
  async function doDepartPickup() {
    if (autoBusy) return; autoBusy = true;
    try {
      try { await tripDepart(t.id, 'pickup', me && me.lat, me && me.lng); } catch (e) { if (!/already|no open/i.test(e.message || '')) throw e; }
      await pocketAdvanceTrip(t.id, 'in_transit'); // 22 Oct 2026: was swallowed — the map moved on while the trip stayed 'dispatched'
      step = 'to_delivery'; setStep(t, step); await drawRoute(); paint();
      buildNav(true);
      flash('\ud83d\ude9b On the road \u2014 departure recorded, detention stamped');
    } catch (e) { waitAfter(e); statEl.textContent = (e && e.message) || 'Could not record departure.'; }
    autoBusy = false;
  }

  async function doDepartDelivery() {
    if (autoBusy) return; autoBusy = true;
    try {
      try { await tripDepart(t.id, 'delivery', me && me.lat, me && me.lng); } catch (e) { if (!/already|no open/i.test(e.message || '')) throw e; }
      flash('\u2713 Left the receiver \u2014 dock time recorded. Tracking ended.');
      try { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } } catch (_) {}
      try { if (sim.on) { sim.on = false; window.__lbSimOn = false; clearInterval(sim.timer); } } catch (_) {}
      statEl.textContent = 'Delivery dock time is GPS-stamped \u2014 if the receiver held you past free time, the detention claim builds itself.';
    } catch (e) { waitAfter(e); statEl.textContent = (e && e.message) || ''; }
    autoBusy = false;
  }
  async function doArriveStop() {
    if (autoBusy || xsIdx >= XS.length) return; autoBusy = true;
    const k9 = 'stop_' + XS[xsIdx].seq;   // 8 Dec 2026: the stop's own seq — the list skips stops without a pin, so its index can point at the wrong stop
    try {
      try { await tripArriveGps(t.id, k9, me && me.lat, me && me.lng, sim.on ? 0 : undefined); }
      catch (e) { if (!/already recorded/i.test(e.message || '')) throw e; }
      atStop = true; await drawRoute(); paint();
      if (nav.line) { nav.line.remove(); nav.line = null; } nav.steps = null; navBox.style.display = 'none';
      openUp();
      flash('\u2713 Checked in at stop ' + (xsIdx + 1) + '/' + XS.length + ' \u2014 its own detention clock is running');
    } catch (e) { waitAfter(e); flash((e && e.message) || 'Stop check-in failed \u2014 try the button.', true); statEl.textContent = (e && e.message) || ''; }
    autoBusy = false;
  }
  async function doDepartStop() {
    if (autoBusy || !atStop) return; autoBusy = true;
    const k9 = 'stop_' + XS[xsIdx].seq;   // 8 Dec 2026: the stop's own seq — the list skips stops without a pin, so its index can point at the wrong stop
    try {
      try { await tripDepart(t.id, k9, me && me.lat, me && me.lng); } catch (e) { if (!/already|no open/i.test(e.message || '')) throw e; }
      atStop = false; xsIdx = Math.min(xsIdx + 1, XS.length);
      await drawRoute(); paint(); buildNav(true);
      flash('\ud83d\ude9b Stop ' + xsIdx + '/' + XS.length + ' done \u2014 dock time + stop-off fee recorded. Next: ' + (xsIdx < XS.length ? 'stop ' + (xsIdx + 1) : 'final delivery'));
    } catch (e) { waitAfter(e); statEl.textContent = (e && e.message) || 'Could not record stop departure.'; }
    autoBusy = false;
  }
  function warnGate(o) {
    return new Promise(function (resolve) {
      const ov = el('div', 'position:absolute;inset:0;z-index:1003;background:rgba(2,8,20,.74);display:flex;align-items:center;justify-content:center;padding:20px', '');
      const card = el('div', 'background:#0f1a2e;border:1px solid rgba(255,255,255,.12);border-radius:18px;max-width:340px;width:100%;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.6)', '');
      card.appendChild(el('div', 'font-weight:800;font-size:1.02rem;color:#fca5a5;margin-bottom:8px', o.title));
      card.appendChild(el('div', 'font-size:.9rem;color:#cbd5e1;line-height:1.55;margin-bottom:16px', o.body));
      const yes = el('button', 'width:100%;border:0;border-radius:12px;padding:13px;font-weight:800;font-size:1rem;cursor:pointer;background:#FC5305;color:#fff;font-family:inherit', o.cta);
      const no = el('button', 'width:100%;border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:11px;margin-top:9px;font-weight:700;cursor:pointer;background:transparent;color:#cbd5e1;font-family:inherit', 'Not yet \u2014 go back');
      yes.onclick = function () { ov.remove(); resolve(true); };
      no.onclick = function () { ov.remove(); resolve(false); };
      card.appendChild(yes); card.appendChild(no); ov.appendChild(card); mapWrap.appendChild(ov);
    });
  }
  actBtn.onclick = async () => {
    const was = actBtn.textContent; actBtn.disabled = true; actBtn.textContent = '…';
    // no pinned delivery point → the manual Mark delivered path (same release gate as a GPS check-in)
    const manualDel = step === 'to_delivery' && !atStop && xsIdx >= XS.length && !target();
    if (manualDel) step = 'at_delivery';
    try {
      if (step === 'to_pickup' && !onway) {
        if (!me && DEV_HOST) { actBtn.disabled = false; actBtn.textContent = was; toggleSim(); return; }
        onway = true; localStorage.setItem(stKey(t.id, 'onway'), '1');
        say('Navigation started.');
        try { await tripCheckin(t.id, { lat: me && me.lat, lng: me && me.lng, note: 'Driver is on the way to the pickup', source: 'manual_checkin' }); } catch (_) {}   // 8 Dec 2026: 'onway' is not a source cc_trip_checkin accepts — it was refused (22023) and swallowed here, so the broker never saw it
      } else if (step === 'to_pickup') { await doArrive('pickup'); }
      else if (step === 'at_pickup') {
        if (!(await warnGate({ title: '\u26a0 Only if you\u2019re actually rolling out', body: 'Tap this only once you\u2019re LOADED and driving out of the facility. Your detention is measured until you leave \u2014 tapping while the dock still has you can cost your detention pay. It also records automatically the moment you drive 800 m out, so you can just drive.', cta: '\ud83d\ude9b Yes, I\u2019m loaded & leaving' }))) { actBtn.textContent = was; actBtn.disabled = false; return; }
        actBtn.textContent = '\u2026'; await doDepartPickup();
      }
      else if (step === 'to_delivery') { if (atStop) { await doDepartStop(); } else if (xsIdx < XS.length) { await doArriveStop(); } else { await doArrive('delivery'); } }
      else if (step === 'at_delivery') {
        if (!(await warnGate({ title: '\u26a0 Has the receiver released you?', body: 'Mark delivered ONLY after the facility has finished unloading and released you. Your dock time (detention) is measured until then \u2014 marking early can lose your detention proof. Tracking keeps running until you drive out of the receiver.', cta: '\u2713 Yes, unloaded & released' }))) { if (manualDel) step = 'to_delivery'; actBtn.textContent = was; actBtn.disabled = false; return; }
        actBtn.textContent = '\u2026'; await pocketAdvanceTrip(t.id, 'delivered'); step = 'done'; setStep(t, step);
        flash('\ud83c\udfc1 Delivered \u2713 \u2014 tracking stays ON until you leave the receiver (800 m) so your dock time is GPS-proven for detention.');
      }
      else { close(); try { if (opts.pod) opts.pod(); } catch (_) {} return; } // 22 Oct 2026: the POD lives on the trip card — take the driver there
      paint();
    } catch (e) { if (manualDel && step === 'at_delivery') step = 'to_delivery'; actBtn.textContent = was; flash((e && e.message) || 'Could not update the trip.', true); }
    actBtn.disabled = false;
    if (autoRetryAt - Date.now() < 61000) autoRetryAt = 0; // a refused tap does not hold the automatic steps back (a rate-con HOLD still does)
    paint();
  };

  let firstFix = true;
  let __lastPost = 0;
  function handleFix(f) {
    me = { lat: f.lat, lng: f.lng };
    // Broker live tracker + blackout watchdog feed on this — throttled to every 25s.
    if (Date.now() - __lastPost > 25000) { __lastPost = Date.now(); try { pocketPostLocation(t.id, f.lat, f.lng, null).catch(() => {}); } catch (_) {} }
    lastSpeed = f.speed != null ? f.speed : null;
    if (!meMark) meMark = L.marker([me.lat, me.lng], { icon: truckIcon }).addTo(map); else meMark.setLatLng([me.lat, me.lng]);
    try { if (f.heading != null && meMark._icon) meMark._icon.firstChild.style.transform = 'rotate(' + Math.round(f.heading) + 'deg)'; } catch (_) {}
    if (firstFix) { firstFix = false; drawRoute(); buildNav(true); }
    else if (follow) {
      const spd2 = lastSpeed || 0;
      const z2 = spd2 > 22 ? 13 : spd2 > 13 ? 14 : spd2 > 6 ? 15 : 16;
      map.setView([me.lat, me.lng], spd2 > 2 ? z2 : Math.max(map.getZoom(), 14), { animate: true });
    }
    buildNav(false); updateFeeder(); navTick(); autoImmerse();
    // AUTO GEOFENCE — the map does the work:
    const tg = target();
    if (tg && me && Date.now() >= autoRetryAt) {
      const dm = hav(me.lat, me.lng, tg.lat, tg.lng);
      if (step === 'to_pickup' && probe && P && hav(me.lat, me.lng, P.lat, P.lng) > RADIUS_M + 150) { probe = false; doProbeDepart(); }
      else if (step === 'to_pickup' && onway && dm <= RADIUS_M) doArrive('pickup');
      else if (step === 'at_pickup' && P && hav(me.lat, me.lng, P.lat, P.lng) > RADIUS_M + 150) doDepartPickup();
      else if (step === 'to_delivery' && atStop && XS[xsIdx] && hav(me.lat, me.lng, XS[xsIdx].lat, XS[xsIdx].lng) > RADIUS_M + 150) doDepartStop();
      else if (step === 'to_delivery' && !atStop && dm <= RADIUS_M) { if (xsIdx < XS.length) doArriveStop(); else doArrive('delivery'); }
      else if ((step === 'at_delivery' || step === 'done') && D && hav(me.lat, me.lng, D.lat, D.lng) > RADIUS_M + 150) doDepartDelivery();
    }
    paint();
  }
  if (navigator.geolocation) {
    watchId = navigator.geolocation.watchPosition((pos) => {
      if (sim.on) return; // simulation drives the truck
      handleFix({ lat: pos.coords.latitude, lng: pos.coords.longitude, speed: pos.coords.speed, heading: pos.coords.heading });
    }, () => { if (!sim.on) statEl.textContent = (location.protocol !== 'https:' && !/^localhost$/.test(location.hostname)) ? 'Browser blocks GPS on this HTTP test address — tap Start test drive to experience the full trip in simulation.' : 'GPS is off — enable location. Auto check-in needs it.'; },
    { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 });
  }
  map.on('dragstart', () => { follow = false; recPill.style.display = ''; });

  // Immersive driving: chrome melts away while rolling; any tap brings it back
  let chromeHidden = false, lastReveal = Date.now();
  function setChrome(show) {
    chromeHidden = !show;
    [top, fsPill, hazBtn, stack].forEach(e2 => { e2.style.transition = 'opacity .35s'; e2.style.opacity = show ? '1' : '0'; e2.style.pointerEvents = show ? '' : 'none'; });
    navBox.style.transition = 'top .35s';
    navBox.style.top = show ? '66px' : 'calc(10px + env(safe-area-inset-top, 0px))';
  }
  mapDiv.addEventListener('click', () => { lastReveal = Date.now(); if (chromeHidden) setChrome(true); });
  function autoImmerse() {
    const moving = (lastSpeed || 0) > 2 && (step === 'to_pickup' || step === 'to_delivery');
    if (moving && !chromeHidden && Date.now() - lastReveal > 12000) {
      setChrome(false);
      if (!collapsed) toggleSheet(); // full map while driving
    }
  }

  // 🧪 SIMULATION (test devices only): drives the truck along the real road route —
  // approach → auto check-in at pickup → 80s dock time (detention proof builds, free time 0)
  // → auto departure → highway → auto check-in at delivery. Everything real except the wheels.
  async function toggleSim() {
    if (sim.on) { sim.on = false; window.__lbSimOn = false; clearInterval(sim.timer); simBtn.innerHTML = IC.flask; flash('Simulation stopped'); return; }
    if (!P || !D) { alert('Stops are not pinned yet — wait a moment.'); return; }
    // multi-stop sim: drive THROUGH every extra stop (P → S1 → … → D)
    const wps9 = [P, ...XS, D];
    let road = [];
    for (let w9 = 0; w9 < wps9.length - 1; w9++) {
      const rt9 = await osrmRoute(wps9[w9], wps9[w9 + 1], false);
      const leg9 = rt9 ? rt9.latlngs : [[wps9[w9].lat, wps9[w9].lng], [wps9[w9 + 1].lat, wps9[w9 + 1].lng]];
      road = road.concat(leg9, [[wps9[w9 + 1].lat, wps9[w9 + 1].lng]]);
    }
    const a0 = { lat: P.lat + 0.045, lng: P.lng - 0.055 };
    const approach = []; for (let i2 = 0; i2 <= 13; i2++) approach.push([a0.lat + (P.lat - a0.lat) * i2 / 13, a0.lng + (P.lng - a0.lng) * i2 / 13]);
    const stepN = Math.max(1, Math.floor(road.length / (220 + XS.length * 80)));
    sim.path = approach.concat(road.filter((_, i2) => i2 % stepN === 0), [[D.lat, D.lng]]);
    sim.i = 0; sim.on = true; window.__lbSimOn = true; sim.pauseUntil = 0; sim.pausedOnce = false; sim.stopPaused = {}; simBtn.innerHTML = IC.stop;
    onway = true; localStorage.setItem(stKey(t.id, 'onway'), '1');
    follow = true;
    say('Navigation started.');
    flash('🧪 Test drive started — sit back and watch the whole trip');
    sim.timer = setInterval(() => {
      if (!sim.on) return;
      if (Date.now() < sim.pauseUntil) { paint(); return; }
      if (step === 'at_pickup' && !sim.pausedOnce) {
        sim.pausedOnce = true; sim.pauseUntil = Date.now() + 80000;
        flash('⏳ Dock time (80s) — watch the detention proof build');
        return;
      }
      if (atStop && !((sim.stopPaused || (sim.stopPaused = {}))[xsIdx])) {
        sim.stopPaused[xsIdx] = true; sim.pauseUntil = Date.now() + 50000;
        flash('⏳ Extra stop ' + (xsIdx + 1) + ' dock time (50s) — stop-off + detention proof building');
        return;
      }
      const pt2 = sim.path[sim.i];
      if (!pt2) { sim.on = false; window.__lbSimOn = false; clearInterval(sim.timer); simBtn.innerHTML = IC.flask; flash('🏁 Simulation complete — mark it delivered'); return; }
      const prev = sim.path[Math.max(0, sim.i - 1)];
      const hd2 = 90 - Math.atan2(pt2[0] - prev[0], pt2[1] - prev[1]) * 180 / Math.PI;
      handleFix({ lat: pt2[0], lng: pt2[1], speed: 16, heading: hd2 });
      sim.i++;
    }, 700);
  }
  if (simBtn) simBtn.onclick = toggleSim;

  paint(); drawRoute();
}
