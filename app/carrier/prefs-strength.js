// lb-cdn-bump 2026-08-15: force fresh Netlify blob upload (corrupt-deploy recovery) — no code changes.
// prefs-strength.js v2 — Carrier Preferences Completion System (LinkedIn-style).
// Ring card (fully clickable) → checklist sheet of all sections → chip popups with PREFILL
// (edit any answered section) → save auto-advances to the next missing section (chain) → 🎉 at 100%.
// Data truth: answers save into carrier_dispatch_prefs (same row Account → Dispatch reads);
// removing data later deducts the score again (prefs_strength v2, bl_pref_0193).
// Backend: cc_prefs_profile_strength() + cc_prefs_save_section() + cc_get_dispatch_prefs().
import { prefsProfileStrength, prefsSaveSection, getDispatchPrefs, setDispatchPrefs, myHazmatReadiness, carrierDispatcherDesk } from '../shared/api.js';
import { getClient } from '../shared/supabaseClient.js';
import { pushLayer, popLayer } from '../shared/backnav.js';
import { lockPage, unlockPage } from '../shared/ui/scrollLock.js';   // bl_ui_0413: page lock behind every sheet/drawer

const SEC = {
  lanes:      { icon: 'trips', title: 'Your favorite lanes', sub: 'We push loads on these lanes to the top of your board.', pct: 15 },
  home_base:  { icon: 'pin', title: 'Home base & radius', sub: 'How far from home do you want to run?', pct: 15 },
  equipment:  { icon: 'truck', title: 'Your equipment', sub: 'Only see loads your trailer can actually haul.', pct: 15 },
  rate_floor: { icon: 'wallet', title: 'Your minimum rate', sub: 'We flag anything under your floor before you waste a call.', pct: 10 },
  home_time:  { icon: 'dash', title: 'Home time', sub: 'Matches plan your reloads around getting you home.', pct: 10 },
  load_size:  { icon: 'loads', title: 'Load size', sub: 'Full truckload, partials, or both?', pct: 10 },
  facility:   { icon: 'building', title: 'Facility likes & dislikes', sub: 'We remember which docks treat drivers right.', pct: 10 },
  weekends:   { icon: 'clock', title: 'Weekend driving', sub: 'Should we offer Saturday/Sunday pickups?', pct: 5 },
  boards:     { icon: 'clipboard', title: 'Load board access', sub: 'Optional — if you run DAT or Truckstop, your dedicated dispatcher can work those boards for you too.', pct: 10 },
};
// Premium pass (7 Dec 2026): a section's icon is a white line icon on the brand-blue tile (was an emoji) — the same
// paths and tile as the native app (mobile/src/screens/dash/strength.tsx, SecIcon).
const SEC_ICON = {
  trips: 'M3 11l19-9-9 19-2-8-8-2z',
  pin: 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8',
  truck: 'M3 7h13v10H3zM16 10h3l2 3v4h-5M6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z',
  wallet: 'M3 7a2 2 0 012-2h12v4M3 7v10a2 2 0 002 2h14a2 2 0 002-2v-6a2 2 0 00-2-2H5a2 2 0 01-2-2M17 13h.01',
  dash: 'M3 12l9-9 9 9M5 10v10h14V10',
  loads: 'M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.3 7l8.7 5 8.7-5M12 22V12',
  building: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M15 9h.01M9 13h.01M15 13h.01',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  clipboard: 'M9 3h6v3H9zM7 4H5v18h14V4h-2M9 12h6M9 16h6',
  // the "More details" rows (same paths as the native app's Icon)
  nav: 'M3 11l19-9-9 19-2-8-8-2z',
  finance: 'M12 1v22M5 5h11a3 3 0 010 6H8a3 3 0 000 6h11',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5V8zM3.3 7.8L12 13l8.7-5.2M12 22V13',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15',
  alert: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  shield: 'M12 2l8 3v6c0 5-3.4 8.4-8 11-4.6-2.6-8-6-8-11V5z',
};
function secIcon(name, size) {
  const g = Math.round(size * 0.5);
  return '<span aria-hidden="true" style="width:' + size + 'px;height:' + size + 'px;border-radius:' + (size * 0.32).toFixed(1) + 'px;flex:none;display:inline-flex;align-items:center;justify-content:center;'
    + 'background:linear-gradient(135deg,#0883F7,#0A6FD6);box-shadow:0 8px 16px -9px rgba(8,131,247,.75);color:#fff">'
    + '<svg width="' + g + '" height="' + g + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (SEC_ICON[name] || '') + '"/></svg></span>';
}
const ORDER = ['lanes', 'home_base', 'equipment', 'rate_floor', 'home_time', 'load_size', 'facility', 'weekends', 'boards'];
const EQUIP = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Power Only', 'Hotshot', 'Box Truck', 'Cargo Van', 'Sprinter Van'];   // bl_ux_0509: vans were missing here (onboarding + Fleet already had them)
const FAC_LIKES = ['Drop & hook', 'Fast loading', 'Overnight parking', 'Flexible appointment', 'Driver restrooms'];
const FAC_DISLIKES = ['Long detention', 'No parking', 'Strict appointments', 'Heavy lumper use', 'No overnight'];

let _strength = null;
let _prefs = null;
let _host = null;
let _desk = null;

export async function fetchStrength() {
  try { _strength = await prefsProfileStrength(); } catch (_) { _strength = null; }
  return _strength;
}
async function fetchPrefs() {
  try { _prefs = await getDispatchPrefs(); } catch (_) { _prefs = _prefs || {}; }
  return _prefs || {};
}

function ringSVG(score, size) {
  size = size || 84;
  const R = 34, C = 2 * Math.PI * R, off = C * (1 - Math.max(0, Math.min(100, score)) / 100);
  const col = score >= 80 ? 'var(--lbc-x-ok,#34d399)' : score >= 40 ? '#0883F7' : '#FC5305';
  return '<svg viewBox="0 0 84 84" width="' + size + '" height="' + size + '" role="img" aria-label="Profile strength ' + score + '%">'
    + '<circle cx="42" cy="42" r="' + R + '" fill="none" style="stroke:var(--lbc-x-line,rgba(255,255,255,.09))" stroke-width="8"/>'
    + '<circle cx="42" cy="42" r="' + R + '" fill="none" style="stroke:' + col + '" stroke-width="8" stroke-linecap="round"'
    + ' stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 42 42)" style="transition:stroke-dashoffset .8s ease"/>'
    + '<text x="42" y="47" text-anchor="middle" font-size="20" font-weight="800" fill="#eaf1fb" style="fill:var(--lbc-x-ink,#eaf1fb)">' + score + '%</text></svg>';
}

// The dashboard card (8 Dec 2026): the same match card as Account → Dispatch, showing only what is still open —
// an answered section leaves the dashboard. At 100% it gives way to one slim line, which goes too after a week.
export async function mountStrengthCard(host) {
  _host = host;
  return mountMatchProfile(host, { compact: true, loadDesk: carrierDispatcherDesk, onAccount: () => { location.hash = '#account/dispatch'; } });
}

export async function maybeShowMicroAsk() {
  const s = _strength || await fetchStrength();
  if (!s || s.error || !s.next || !s.next.key) return;
  const k = 'lb:psx:last'; let last = 0;
  try { last = +(localStorage.getItem(k) || 0); } catch (_) {}
  if (Date.now() - last < 6 * 60 * 60 * 1000) return;
  try { localStorage.setItem(k, String(Date.now())); } catch (_) {}
  openMicroAsk(s.next.key, _host, { chain: true });
}

// ---------- shared sheet shell ----------
function sheet(innerHTML) {
  const old = document.getElementById('psxModal'); if (old) { if (old.__psxGuard) popLayer(old.__psxGuard); old.remove(); }
  const wrap = document.createElement('div'); wrap.id = 'psxModal';
  wrap.innerHTML = '<div class="psx-ov" style="position:fixed;inset:0;background:rgba(4,8,16,.72);z-index:2400;display:flex;align-items:flex-end;justify-content:center">'
    + '<div class="psx-sheet" style="background:var(--lbc-x-field,#0d1526);border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:20px 20px 0 0;max-width:560px;width:100%;max-height:86vh;overflow:auto;padding:22px 20px 18px;box-shadow:0 -20px 60px rgba(0,0,0,.5)">'
    + innerHTML + '</div></div>'
    + '<style>#psxModal .mx-chips{display:flex;gap:8px;flex-wrap:wrap}'
    + '#psxModal .mx-chip{background:var(--lbc-x-field,#0a1322);border:1.5px solid var(--lbc-x-line,rgba(255,255,255,.14));color:var(--lbc-x-ink2,#c7d5ea);border-radius:999px;padding:9px 16px;font-size:.9rem;font-weight:700;cursor:pointer}'
    + '#psxModal .mx-chip.on{background:rgba(8,131,247,.2);border-color:#0883F7;color:var(--lbc-x-link,#7cc0ff)}'
    + '#psxModal .mx-sub{color:var(--lbc-x-ink3,#8ea2c3);font-size:.84rem;margin-bottom:6px}'
    + '#psxModal .mx-in{background:var(--lbc-x-field,#0a1322);border:1.5px solid var(--lbc-x-line,rgba(255,255,255,.14));border-radius:10px;color:var(--lbc-x-ink,#eaf1fb);padding:10px 12px;font-size:.92rem}'
    + '#psxModal .psx-row{display:flex;align-items:center;gap:12px;padding:13px 10px;border-radius:12px;cursor:pointer;border:1px solid transparent}'
    + '#psxModal .psx-row:hover{background:rgba(8,131,247,.08);border-color:rgba(8,131,247,.25)}'
    + '@keyframes psxPop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'
    + '#psxModal .psx-anim{animation:psxPop .28s ease}'
    + '@media(min-width:640px){#psxModal .psx-ov{align-items:center!important}#psxModal .psx-sheet{border-radius:20px!important}}</style>';
  document.body.appendChild(wrap);
  // Android back closes this sheet (instead of leaving the portal); manual closes unwind.
  const psxGuard = () => { const m9 = document.getElementById('psxModal'); if (m9) m9.remove(); };
  wrap.__psxGuard = psxGuard; pushLayer(psxGuard); lockPage(wrap);
  const psxUnwind = () => popLayer(psxGuard);
  wrap.querySelector('.psx-ov').addEventListener('click', (e) => { if (e.target === e.currentTarget) { wrap.remove(); psxUnwind(); } });
  return wrap;
}
// the sheet's own back-button guard, unwound from outside sheet() (psxUnwind used to be out of scope here: the × threw
// after removing the sheet, so the card behind it was never refreshed)
const psxUnwind = () => { const m = document.getElementById('psxModal'); if (m && m.__psxGuard) popLayer(m.__psxGuard); };
// a host can bring its own renderer (the Account match profile); the dashboard ring is the default
const refreshCard = () => { if (!_host) return; if (_host.__psxRender) _host.__psxRender(); else mountStrengthCard(_host); };
// every other copy of the preferences on the page (the Online switch, cost cards) reads them again
const tellSaved = () => { try { window.dispatchEvent(new CustomEvent('lb:dispatch-prefs-saved')); } catch (_) {} };

// ---------- LinkedIn-style checklist of ALL sections ----------
export async function openChecklist(refreshHost) {
  if (refreshHost) _host = refreshHost;
  const s = _strength || await fetchStrength();
  if (!s || s.error) return;
  const bykey = {}; (s.sections || []).forEach((x) => { bykey[x.key] = x; });
  const wrap = sheet('<div class="psx-anim">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px">'
    + '<div style="display:flex;align-items:center;gap:14px">' + ringSVG(s.score, 64)
    + '<div><div style="font-weight:800;color:var(--lbc-x-ink,#eaf1fb);font-size:1.08rem">Complete your profile</div>'
    + '<div style="color:var(--lbc-x-ink3,#8ea2c3);font-size:.85rem">Each answer sharpens your load matches — edit any time.</div></div></div>'
    + '<button type="button" id="psxX" style="background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-size:1.4rem;cursor:pointer;line-height:1">×</button></div>'
    + '<div style="margin-top:14px">'
    + ORDER.map((key) => {
      const m = SEC[key], st = bykey[key] || {};
      return '<div class="psx-row" data-sec="' + key + '">'
        + secIcon(m.icon, 38)
        + '<div style="flex:1"><div style="color:var(--lbc-x-ink,#eaf1fb);font-weight:700;font-size:.94rem">' + m.title + '</div>'
        + '<div style="color:var(--lbc-x-ink3,#8ea2c3);font-size:.78rem">' + m.sub + '</div></div>'
        + (st.filled
          ? '<span style="color:var(--lbc-x-ok,#34d399);font-weight:800;font-size:.82rem;white-space:nowrap">✓ Added</span>'
          : '<span style="background:rgba(252,83,5,.15);border:1px solid rgba(252,83,5,.4);color:var(--lbc-x-warn,#ff8a50);border-radius:999px;padding:4px 11px;font-size:.78rem;font-weight:800;white-space:nowrap">+' + (st.weight || m.pct) + '%</span>')
        + '</div>';
    }).join('')
    + '</div></div>');
  wrap.querySelector('#psxX').onclick = () => { psxUnwind(); wrap.remove(); };
  wrap.querySelectorAll('.psx-row').forEach((r) => r.addEventListener('click', () => openMicroAsk(r.dataset.sec, _host, { backToList: true })));
}

// ---------- section bodies (with PREFILL from saved prefs) ----------
function chip(v, label, group, multi, on) {
  return '<button type="button" class="mx-chip' + (on ? ' on' : '') + '" data-g="' + group + '" data-v="' + String(v).replace(/"/g, '&quot;') + '" data-multi="' + (multi ? 1 : 0) + '">' + label + '</button>';
}
function laneChipHTML(lane) {
  return '<span data-lane="' + lane.replace(/"/g, '&quot;') + '" style="background:rgba(8,131,247,.14);border:1px solid rgba(8,131,247,.35);color:var(--lbc-x-link,#7cc0ff);border-radius:999px;padding:6px 12px;font-size:.84rem;font-weight:700;cursor:pointer">' + lane + '  ✕</span>';
}
function bodyFor(key, p) {
  p = p || {};
  const eb = p.external_boards || {};
  switch (key) {
    case 'lanes': return '<div style="display:flex;align-items:center;gap:6px"><input class="mx-in" id="mxFrom" list="lb-uscities" placeholder="From (City, ST)" style="flex:1;min-width:0;width:0"><span aria-hidden="true" style="color:var(--lbc-x-ink3,#8ea2c3);font-weight:800;font-size:15px">→</span><input class="mx-in" id="mxTo" list="lb-uscities" placeholder="To (City, ST)" style="flex:1;min-width:0;width:0"></div>'
      + '<button type="button" id="mxAddLane" aria-disabled="true" style="display:block;width:100%;height:46px;margin-top:8px;border-radius:12px;border:1.5px solid #0883F7;background:rgba(8,131,247,.12);color:var(--lbc-x-link,#7cc0ff);font:inherit;font-weight:800;font-size:14.08px;cursor:pointer;opacity:.55">+ Add this lane</button>'
      + '<div id="mxLaneList" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">' + (Array.isArray(p.preferred_lanes) ? p.preferred_lanes.map(laneChipHTML).join('') : '') + '</div>';
    case 'home_base': { const rad = p.operating_radius_miles;
      return '<input class="mx-in" id="mxCity" list="lb-uscities" placeholder="Home city (City, ST)" value="' + String(p.home_base || '').replace(/"/g, '&quot;') + '" style="width:100%;box-sizing:border-box;margin-bottom:10px">'
      + '<div class="mx-sub">How far out will you run?</div>'
      + '<div class="mx-chips">' + [100, 250, 500, 750, 1000].map((r) => chip(r, r + ' mi', 'radius', false, rad === r)).join('') + chip('', 'Anywhere', 'radius', false, p.home_base && !rad) + '</div>'; }
    case 'equipment': { const cur = p.preferred_equipment || []; const extra = cur.filter((e) => EQUIP.indexOf(e) < 0);
      return '<div class="mx-chips">' + EQUIP.concat(extra).map((e) => chip(e, e, 'equip', true, cur.indexOf(e) >= 0)).join('') + '</div>'
      + '<input class="mx-in" id="mxEqDetail" placeholder="Detail (optional): 53ft, air-ride, tarps, temp range…" value="' + String((p.equipment_detail && p.equipment_detail.note) || '').replace(/"/g, '&quot;') + '" style="width:100%;box-sizing:border-box;margin-top:10px">'; }
    case 'rate_floor': { const cur = p.min_rpm != null ? Number(p.min_rpm).toFixed(2) : ''; const std = ['1.75', '2.00', '2.25', '2.50', '3.00'];
      return '<div class="mx-sub">Never show me below…</div>'
      + '<div class="mx-chips">' + std.map((r) => chip(r, '$' + r + '/mi', 'rpm', false, cur === r)).join('') + '</div>'
      + '<input class="mx-in" id="mxRpm" inputmode="decimal" placeholder="Custom $/mi" value="' + (cur && std.indexOf(cur) < 0 ? cur : '') + '" style="width:160px;margin-top:10px">'; }
    case 'home_time': return '<div class="mx-chips">' + [['daily', 'Home daily'], ['weekly', 'Home weekly'], ['biweekly', 'Every 2 weeks'], ['flexible', 'Flexible'], ['otr', 'OTR — out long']].map(([v, l]) => chip(v, l, 'ht', false, p.home_time === v)).join('') + '</div>';
    case 'weekends': return '<div class="mx-chips">' + chip('true', 'Weekends OK', 'wk', false, p.weekend_ok === true) + chip('false', 'Keep my weekends', 'wk', false, p.weekend_ok === false) + '</div>';
    case 'load_size': return '<div class="mx-chips">' + [['full', 'Full truckload'], ['partial', 'Partials'], ['both', 'Both']].map(([v, l]) => chip(v, l, 'ls', false, p.load_size === v)).join('') + '</div>';
    case 'facility': { const fl = p.facility_likes || [], fd = p.facility_dislikes || [];
      const exL = fl.filter((f) => FAC_LIKES.indexOf(f) < 0), exD = fd.filter((f) => FAC_DISLIKES.indexOf(f) < 0);
      return '<div class="mx-sub">Love to see:</div><div class="mx-chips">' + FAC_LIKES.concat(exL).map((f) => chip(f, f, 'flike', true, fl.indexOf(f) >= 0)).join('') + '</div>'
      + '<div class="mx-sub" style="margin-top:12px">Avoid:</div><div class="mx-chips">' + FAC_DISLIKES.concat(exD).map((f) => chip(f, f, 'fdis', true, fd.indexOf(f) >= 0)).join('') + '</div>'; }
    case 'boards': return '<div class="mx-sub">DAT:</div><div class="mx-chips">' + [['active', 'I have DAT'], ['interested', 'Want it'], ['none', 'No']].map(([v, l]) => chip(v, l, 'dat', false, eb.dat === v)).join('') + '</div>'
      + '<div class="mx-sub" style="margin-top:12px">Truckstop:</div><div class="mx-chips">' + [['active', 'I have Truckstop'], ['interested', 'Want it'], ['none', 'No']].map(([v, l]) => chip(v, l, 'ts', false, eb.truckstop === v)).join('') + '</div>';
  }
  return '';
}

function collect(modal, key) {
  const picked = (g) => Array.prototype.slice.call(modal.querySelectorAll('.mx-chip.on[data-g="' + g + '"]')).map((b) => b.dataset.v);
  switch (key) {
    case 'lanes': { const lanes = Array.prototype.slice.call(modal.querySelectorAll('#mxLaneList [data-lane]')).map((x) => x.dataset.lane); return lanes.length ? { preferred_lanes: lanes } : null; }
    case 'home_base': { const c = modal.querySelector('#mxCity').value.trim(); const r = picked('radius')[0]; if (!c) return null; const out = { home_base: c }; if (r) out.operating_radius_miles = +r; return out; }
    case 'equipment': { const eq = picked('equip'); if (!eq.length) return null; const d = modal.querySelector('#mxEqDetail').value.trim(); return { preferred_equipment: eq, equipment_detail: d ? { note: d } : {} }; }
    case 'rate_floor': { const v = modal.querySelector('#mxRpm').value.trim() || picked('rpm')[0]; if (!v || isNaN(+v)) return null; return { min_rpm: v }; }
    case 'home_time': { const v = picked('ht')[0]; return v ? { home_time: v } : null; }
    case 'weekends': { const v = picked('wk')[0]; return v ? { weekend_ok: v === 'true' } : null; }
    case 'load_size': { const v = picked('ls')[0]; return v ? { load_size: v } : null; }
    case 'facility': { const l = picked('flike'), d = picked('fdis'); if (!l.length && !d.length) return null; return { facility_likes: l, facility_dislikes: d }; }
    case 'boards': { const dat = picked('dat')[0], ts = picked('ts')[0]; if (!dat && !ts) return null; const eb = {}; if (dat) eb.dat = dat; if (ts) eb.truckstop = ts; return { external_boards: eb }; }
  }
  return null;
}

// ---------- one section popup (chain: save → next missing; back: return to checklist) ----------
export async function openMicroAsk(key, refreshHost, opts) {
  opts = opts || {};
  if (refreshHost) _host = refreshHost;
  const meta = SEC[key]; if (!meta) return;
  const p = await fetchPrefs();
  const prevScore = (_strength && _strength.score) || 0;
  const wrap = sheet('<div class="psx-anim">'
    + '<div id="psxGain"></div>'
    + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">'
    + '<div><div style="display:flex;align-items:center;gap:12px">' + secIcon(meta.icon, 44)
    + '<span style="background:rgba(252,83,5,.15);border:1px solid rgba(252,83,5,.4);color:var(--lbc-x-warn,#ff8a50);border-radius:999px;padding:3px 10px;font-size:.75rem;font-weight:800">+' + meta.pct + '% better matches</span></div>'
    + '<div style="font-weight:800;color:var(--lbc-x-ink,#eaf1fb);font-size:1.08rem;margin-top:10px">' + meta.title + '</div>'
    + '<div style="color:var(--lbc-x-ink3,#8ea2c3);font-size:.86rem;margin-top:2px">' + meta.sub + '</div></div>'
    + '<button type="button" id="psxX" style="background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-size:1.4rem;cursor:pointer;line-height:1">×</button></div>'
    + '<div style="margin:16px 0 18px" id="psxBody">' + bodyFor(key, p) + '</div>'
    + '<div style="display:flex;gap:10px;justify-content:space-between;align-items:center">'
    + (opts.backToList ? '<button type="button" id="psxBack" style="background:none;border:0;color:var(--lbc-x-link,#7cc0ff);font-weight:700;cursor:pointer;padding:10px">‹ All sections</button>' : '<span></span>')
    + '<div style="display:flex;gap:10px;align-items:center">'
    + '<button type="button" id="psxSkip" style="background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-weight:700;cursor:pointer;padding:10px">Ask me later</button>'
    + '<button type="button" id="psxSave" style="background:#FC5305;border:0;color:#fff;border-radius:12px;padding:12px 26px;font-weight:800;font-size:.95rem;cursor:pointer">Save</button></div></div>'
    + '</div>');
  wrap.querySelectorAll('.mx-chip').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.multi === '1') { b.classList.toggle('on'); }
    else { wrap.querySelectorAll('.mx-chip[data-g="' + b.dataset.g + '"]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); }
  }));
  const addLane = () => {
    const f = wrap.querySelector('#mxFrom'), t = wrap.querySelector('#mxTo');
    if (!f || !t || !f.value.trim() || !t.value.trim()) return;
    const lane = f.value.trim() + ' → ' + t.value.trim();
    const list = wrap.querySelector('#mxLaneList'); const tmp = document.createElement('div');
    tmp.innerHTML = laneChipHTML(lane); const el2 = tmp.firstChild; el2.onclick = () => el2.remove();
    list.appendChild(el2); f.value = ''; t.value = ''; f.focus();
  };
  const al = wrap.querySelector('#mxAddLane');
  if (al) {
    al.addEventListener('click', addLane);
    // the button is full strength only once both ends are typed; Enter in "To" adds the lane (as on the phone)
    const f9 = wrap.querySelector('#mxFrom'), t9 = wrap.querySelector('#mxTo');
    const ready = () => { const ok = !!(f9.value.trim() && t9.value.trim()); al.style.opacity = ok ? '1' : '.55'; al.setAttribute('aria-disabled', ok ? 'false' : 'true'); };
    [f9, t9].forEach((i9) => i9.addEventListener('input', ready));
    al.addEventListener('click', ready);
    t9.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLane(); ready(); } });
  }
  wrap.querySelectorAll('#mxLaneList [data-lane]').forEach((el2) => { el2.onclick = () => el2.remove(); });
  const close = () => { psxUnwind(); wrap.remove(); refreshCard(); };
  wrap.querySelector('#psxX').onclick = close;
  const back = wrap.querySelector('#psxBack'); if (back) back.onclick = () => { refreshCard(); openChecklist(_host); };
  wrap.querySelector('#psxSkip').onclick = async () => { close(); try { _strength = await prefsSaveSection(key, { _skip: true }); } catch (_) {} refreshCard(); };
  wrap.querySelector('#psxSave').onclick = async () => {
    const payload = collect(wrap, key);
    const btn = wrap.querySelector('#psxSave');
    if (!payload) { btn.textContent = 'Pick one first'; setTimeout(() => { btn.textContent = 'Save'; }, 1400); return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      _strength = await prefsSaveSection(key, payload);
      _prefs = null; // re-fetch next time (data changed)
      tellSaved();
      if (opts.solo) { psxUnwind(); wrap.remove(); refreshCard(); if (opts.onSaved) opts.onSaved(_strength); return; }
      refreshCard();
      const ns = _strength && _strength.next;
      if (opts.backToList) { openChecklist(_host); return; }
      if (ns && ns.key && SEC[ns.key]) {
        // LinkedIn-style chain: straight to the next missing section, with a gain banner.
        openMicroAsk(ns.key, _host, { chain: true });
        const g = document.querySelector('#psxModal #psxGain');
        if (g) g.innerHTML = '<div class="psx-anim" style="background:rgba(52,211,153,.12);border:1px solid rgba(52,211,153,.35);color:var(--lbc-x-ok,#34d399);border-radius:11px;padding:9px 13px;font-weight:800;font-size:.85rem;margin-bottom:12px">✓ Saved — profile now ' + (_strength.score || 0) + '% (was ' + prevScore + '%)</div>';
        return;
      }
      // Nothing missing → celebration.
      sheet('<div class="psx-anim" style="text-align:center;padding:18px 6px">'
        + '<div style="font-size:2.6rem">🎉</div>'
        + '<div style="margin:10px auto">' + ringSVG((_strength && _strength.score) || 100, 96) + '</div>'
        + '<h3 style="color:var(--lbc-x-ink,#eaf1fb);margin:6px 0 6px">Profile fully tuned</h3>'
        + '<p style="color:var(--lbc-x-ink3,#8ea2c3);font-size:.9rem;max-width:380px;margin:0 auto 16px">Matching now runs on your complete profile — best-fit loads reach you first. Edit any answer from the Profile strength card.</p>'
        + '<button type="button" id="psxDone" style="background:#0883F7;border:0;color:#fff;border-radius:12px;padding:12px 30px;font-weight:800;cursor:pointer">Done</button></div>')
        .querySelector('#psxDone').onclick = () => { const m2 = document.getElementById('psxModal'); if (m2) { if (m2.__psxGuard) popLayer(m2.__psxGuard); m2.remove(); } refreshCard(); };
    } catch (e) { btn.disabled = false; btn.textContent = 'Retry'; }
  };
}


// ---------- Account → Dispatch: the match profile (8 Dec 2026; native twin: mobile/src/screens/account/match.tsx) ----------
// The same engine as the dashboard ring, laid out as the page's own summary: the ring and level, the next answer worth
// giving, what an assigned dispatcher still needs (the server's own readiness list — nothing is decided here), and one
// row per section that opens its popup alone (solo: save closes it, no chain).
const ROW_NAME = { lanes: 'Favorite lanes', home_base: 'Home base', equipment: 'Equipment', rate_floor: 'Minimum rate', home_time: 'Home time', load_size: 'Load size', facility: 'Facility types', weekends: 'Weekends', boards: 'Load boards' };
const DONE_KEY = 'lb:match:done', DONE_DAYS = 7;   // how long the "complete" line stays on the dashboard
const NEEDS = { floor: 'rate_floor', lanes: 'home_base', hometime: 'home_time' };   // disp_carrier_ready key → section
const escM = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const listM = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 3).join(', ');
function answerM(k, p) {
  p = p || {};
  if (k === 'lanes') return listM(p.preferred_lanes);
  if (k === 'home_base') return [p.home_base, p.operating_radius_miles ? p.operating_radius_miles + ' mi' : ''].filter(Boolean).join(' · ');
  if (k === 'equipment') return listM(p.preferred_equipment);
  if (k === 'rate_floor') return p.min_rpm ? '$' + Number(p.min_rpm).toFixed(2) + ' / mile' : '';
  if (k === 'home_time') return p.home_time ? String(p.home_time).replace(/_/g, ' ') : '';
  if (k === 'load_size') return p.load_size ? String(p.load_size).replace(/_/g, ' ') : '';
  if (k === 'facility') return listM(p.facility_likes);
  if (k === 'weekends') return p.weekend_ok === true ? 'Yes, offer weekends' : p.weekend_ok === false ? 'No weekends' : '';
  return '';
}
// ---------- Account → Dispatch: "More details" + the dispatcher's suggestions (9 Dec 2026; native twin: mobile/src/screens/account/details.tsx) ----------
// The answers the nine scored sections do not ask, as the same row + small sheet. They replace the old "All answers"
// card and its long form. Saves go through cc_set_dispatch_prefs (which writes min rate, equipment, lanes, home base
// and max deadhead on every call — so the saved ones go back with the change) and cc_set_dispatch_terms.
const m2M = (v) => (v == null || v === '' ? '' : '$' + Number(v).toFixed(2) + '/mi');
const numM = (v) => (v == null || v === '' ? '' : Number(v).toLocaleString('en-US'));
const HAUL_M = { local: 'Local (≤250 mi)', regional: 'Regional (250–800 mi)', otr: 'OTR (800+ mi)' };
const ROUND_M = { any: 'One-way is fine', prefer: 'Round trips preferred', only: 'Round trips only' };
const DAT_M = { yes: 'Yes', paid: 'Yes — the seat has a cost', no: 'No' };
const BASIS_M = { loaded: 'loaded miles', all: 'all miles' };
const joinM = (a) => a.filter(Boolean).join(' · ');
const DETAILS = [
  { key: 'distance', icon: 'nav', name: 'Trip distance', sub: 'How far you run, and how far you will drive empty to reach a pickup.', fields: ['haul_types', 'min_trip_miles', 'max_trip_miles', 'max_deadhead_miles'],
    show: (p) => joinM([(p.haul_types || []).map((x) => HAUL_M[String(x).toLowerCase()] || x).join(', '), (p.min_trip_miles != null || p.max_trip_miles != null) ? (numM(p.min_trip_miles) || '0') + ' – ' + (numM(p.max_trip_miles) || '∞') + ' mi' : '', numM(p.max_deadhead_miles) ? numM(p.max_deadhead_miles) + ' mi deadhead' : '']) },
  { key: 'rates', icon: 'finance', name: 'Rates & costs', sub: 'Only you and your dispatcher see this. A rate floor below your cost per mile loses money.', fields: ['target_rpm', 'cost_per_mile', 'min_rpm_basis'],
    show: (p) => joinM([m2M(p.target_rpm) ? 'Target ' + m2M(p.target_rpm) : '', m2M(p.cost_per_mile) ? 'Cost ' + m2M(p.cost_per_mile) : '', p.min_rpm_basis ? 'Floor on ' + (BASIS_M[p.min_rpm_basis] || p.min_rpm_basis) : '']) },
  { key: 'limits', icon: 'box', name: 'Load limits', sub: 'The heaviest load you take, and how much warning you need before a pickup.', fields: ['max_weight_lbs', 'min_notice_hours'],
    show: (p) => joinM([numM(p.max_weight_lbs) ? numM(p.max_weight_lbs) + ' lb' : '', p.min_notice_hours != null && p.min_notice_hours !== '' ? p.min_notice_hours + ' h notice' : '']) },
  { key: 'round', icon: 'refresh', name: 'Round trips', sub: 'Do you want a load back, or is one-way fine?', fields: ['round_trip_pref'], show: (p) => (p.round_trip_pref ? ROUND_M[p.round_trip_pref] || p.round_trip_pref : '') },
  { key: 'avoid', icon: 'alert', name: 'States to avoid', sub: 'We keep loads that pick up or deliver in these states away from you.', fields: ['avoid_states'], show: (p) => (p.avoid_states || []).join(', ') },
  { key: 'ops', icon: 'shield', name: 'Hazmat & team', sub: 'Hazmat needs your endorsement documents approved first. Team means two drivers and longer runs.', fields: ['hazmat', 'team_drivers'],
    show: (p) => joinM([p.hazmat ? 'Hazmat' : '', p.team_drivers ? 'Team drivers' : '']) },
  { key: 'dat', icon: 'clipboard', name: 'DAT seat', title: 'DAT seat for your dispatcher', sub: 'Can your dispatcher use a DAT seat to find loads for you?', fields: ['dat_seat'], show: (p) => (p.dat_seat ? DAT_M[p.dat_seat] || p.dat_seat : '') },
];
const SEC_FIELDS = { lanes: ['preferred_lanes'], home_base: ['home_base', 'operating_radius_miles'], equipment: ['preferred_equipment'], rate_floor: ['min_rpm'], home_time: ['home_time'], load_size: ['load_size'], facility: ['facility_likes', 'facility_dislikes'], weekends: ['weekend_ok'], boards: [] };
const dayM = (d) => { try { return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (_) { return ''; } };
// "Updated by your dispatcher (Sara) on Nov 27" for the first of these fields somebody else changed
function whoChangedM(fields, sources) {
  for (const f of fields || []) {
    const src = sources && sources[f]; if (!src || !src.role) continue;
    const when = src.at ? ' on ' + dayM(src.at) : '';
    if (src.role === 'dispatcher') return 'Updated by your dispatcher' + (src.by_name ? ' (' + src.by_name + ')' : '') + when;
    if (src.role === 'staff' || src.role === 'system') return 'Updated by LoadBoot' + when;
  }
  return '';
}
const SUG_LABEL = { min_rpm: 'Rate floor', target_rpm: 'Target rate', cost_per_mile: 'Cost per mile', preferred_equipment: 'Equipment', haul_types: 'Haul type', home_base: 'Home base', operating_radius_miles: 'Operating radius', max_deadhead_miles: 'Max deadhead', preferred_lanes: 'Preferred lanes', avoid_states: 'Avoid states', home_time: 'Home time', round_trip_pref: 'Round trips', weekend_ok: 'Weekends', min_notice_hours: 'Notice needed', max_weight_lbs: 'Max weight', load_size: 'Load size', hazmat: 'Hazmat', team_drivers: 'Team drivers' };
const groupHeadM = (t, right) => '<div class="pmx-gh"><span>' + t + '</span><span class="pmx-ghr">' + escM(right || '') + '</span></div>';

async function openDetail(key, opts) {
  opts = opts || {};
  const d = DETAILS.find((x) => x.key === key); if (!d) return;
  const p = await fetchPrefs();
  const val = (v) => escM(v == null ? '' : v);
  const lab = (t, top) => '<div class="mx-lab"' + (top ? ' style="margin-top:14px"' : '') + '>' + t + '</div>';
  const hint = (t) => '<div class="mx-sub" style="margin:6px 0 0">' + t + '</div>';
  const box = (id, ph, v, mode) => '<input class="mx-in" id="' + id + '" inputmode="' + (mode || 'decimal') + '" placeholder="' + ph + '" value="' + val(v) + '" style="width:100%;box-sizing:border-box">';
  const two = (l, r) => '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div>' + l + '</div><div>' + r + '</div></div>';
  // data-clear: a second click on the chosen one puts it back to "not set"
  const one = (g, list, cur, clear) => '<div class="mx-chips">' + list.map(([v, l]) => chip(v, l, g, false, cur === v).replace('data-multi="0"', 'data-multi="0"' + (clear ? ' data-clear="1"' : ''))).join('') + '</div>';
  let body = '';
  if (key === 'distance') { const h = (p.haul_types || []).map(String);
    body = lab('How do you run? Pick all that apply') + '<div class="mx-chips">' + [['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']].map(([v, l, r]) => chip(v, l + ' <span style="font-weight:600;opacity:.7">' + r + '</span>', 'haul', true, h.indexOf(v) >= 0)).join('') + '</div>'
      + hint('Leave all three off and we show you everything.')
      + two(lab('Shortest trip (mi)', 1) + box('mxTripMin', 'e.g. 150', p.min_trip_miles, 'numeric'), lab('Longest trip (mi)', 1) + box('mxTripMax', 'e.g. 1200', p.max_trip_miles, 'numeric'))
      + lab('Max deadhead — empty miles to a pickup', 1) + box('mxDead', 'e.g. 100', p.max_deadhead_miles, 'numeric'); }
  else if (key === 'rates') body = two(lab('Target rate ($/mi)') + box('mxTarget', 'e.g. 2.75', p.target_rpm), lab('Your cost per mile ($/mi)') + box('mxCpm', 'e.g. 1.85', p.cost_per_mile))
    + hint('Cost per mile = fuel, insurance, truck and you.') + lab('Your minimum rate counts on…', 1) + one('basis', [['loaded', 'Loaded miles only'], ['all', 'All miles (deadhead included)']], p.min_rpm_basis || '', true);
  else if (key === 'limits') body = two(lab('Max weight (lbs)') + box('mxWeight', 'e.g. 44000', p.max_weight_lbs, 'numeric'), lab('Notice needed (hours)') + box('mxNotice', 'e.g. 4', p.min_notice_hours));
  else if (key === 'round') body = one('round', [['any', 'One-way is fine'], ['prefer', 'Round trips preferred'], ['only', 'Round trips only']], p.round_trip_pref || '', true);
  else if (key === 'avoid') body = '<input class="mx-in" id="mxAvoid" placeholder="e.g. NY, CA" autocapitalize="characters" autocomplete="off" value="' + val((p.avoid_states || []).join(', ')) + '" style="width:100%;box-sizing:border-box">' + hint('Two-letter state codes, separated by commas. Leave it empty to avoid none.');
  else if (key === 'ops') body = lab('Do you haul hazmat?') + one('hazmat', [['yes', 'Yes, hazmat'], ['no', 'No hazmat']], p.hazmat ? 'yes' : 'no') + lab('Team drivers?', 1) + one('team', [['yes', 'Yes, a team'], ['no', 'Solo']], p.team_drivers ? 'yes' : 'no');
  else if (key === 'dat') body = one('dat', [['yes', 'Yes'], ['paid', 'Yes — the seat has a cost'], ['no', 'No']], p.dat_seat || '', true);

  const wrap = sheet('<div class="psx-anim">'
    + '<style>#psxModal .mx-lab{font-weight:700;font-size:.8rem;color:var(--lbc-x-ink2,#c7d5ea);margin-bottom:6px}</style>'
    + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div style="font-weight:800;color:var(--lbc-x-ink,#eaf1fb);font-size:1.08rem">' + (d.title || d.name) + '</div>'
    + '<button type="button" id="psxX" aria-label="Close" style="background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-size:1.4rem;cursor:pointer;line-height:1">×</button></div>'
    + '<div style="display:flex;align-items:center;gap:12px;margin-top:12px">' + secIcon(d.icon, 44) + '<div style="color:var(--lbc-x-ink3,#8ea2c3);font-size:.86rem">' + d.sub + '</div></div>'
    + '<div style="margin:16px 0 14px">' + body + '</div>'
    + '<div id="psxErr" role="alert" style="display:none;color:var(--lbc-x-warn,#ff8a50);font-weight:700;font-size:.8rem;margin-bottom:10px"></div>'
    + '<div style="display:flex;gap:10px;justify-content:flex-end;align-items:center">'
    + '<button type="button" id="psxCancel" style="background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-weight:700;cursor:pointer;padding:10px">Cancel</button>'
    + '<button type="button" id="psxSave" style="background:#FC5305;border:0;color:#fff;border-radius:12px;padding:12px 26px;font-weight:800;font-size:.95rem;cursor:pointer">Save</button></div></div>');
  wrap.querySelectorAll('.mx-chip').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.multi === '1') { b.classList.toggle('on'); return; }
    const was = b.classList.contains('on');
    wrap.querySelectorAll('.mx-chip[data-g="' + b.dataset.g + '"]').forEach((x) => x.classList.remove('on'));
    if (!(was && b.dataset.clear === '1')) b.classList.add('on');
  }));
  const close = () => { psxUnwind(); wrap.remove(); };
  wrap.querySelector('#psxX').onclick = close; wrap.querySelector('#psxCancel').onclick = close;
  const errEl = wrap.querySelector('#psxErr'), btn = wrap.querySelector('#psxSave');
  const fail = (m) => { errEl.textContent = m; errEl.style.display = ''; btn.disabled = false; btn.textContent = 'Save'; };
  const txt = (id) => { const e = wrap.querySelector('#' + id); return e ? e.value.trim().replace(',', '.') : ''; };
  const numv = (id) => (txt(id) ? Number(txt(id)) : null);
  const bad = (...ids) => ids.some((id) => txt(id) && isNaN(Number(txt(id))));
  const picked = (g) => Array.prototype.slice.call(wrap.querySelectorAll('.mx-chip.on[data-g="' + g + '"]')).map((b) => b.dataset.v);
  btn.onclick = async () => {
    errEl.style.display = 'none';
    let change = null, terms = null;
    if (key === 'distance') {
      if (bad('mxTripMin', 'mxTripMax', 'mxDead')) return fail('Miles must be numbers.');
      if (txt('mxTripMin') && txt('mxTripMax') && Number(txt('mxTripMin')) > Number(txt('mxTripMax'))) return fail('The shortest trip is longer than the longest.');
      change = { haul_types: picked('haul'), min_trip_miles: numv('mxTripMin'), max_trip_miles: numv('mxTripMax'), max_deadhead_miles: numv('mxDead') };
    } else if (key === 'rates') {
      if (bad('mxTarget', 'mxCpm')) return fail('Rates must be numbers, for example 2.75.');
      change = { target_rpm: numv('mxTarget'), cost_per_mile: numv('mxCpm') }; terms = { basis: picked('basis')[0] || '' };
    } else if (key === 'limits') {
      if (bad('mxWeight', 'mxNotice')) return fail('Use numbers only.');
      change = { max_weight_lbs: numv('mxWeight'), min_notice_hours: numv('mxNotice') };
    } else if (key === 'round') change = { round_trip_pref: picked('round')[0] || null };
    else if (key === 'avoid') change = { avoid_states: wrap.querySelector('#mxAvoid').value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) };
    else if (key === 'dat') terms = { dat: picked('dat')[0] || '' };
    else if (key === 'ops') {
      const haz = picked('hazmat')[0] === 'yes';
      if (haz && !p.hazmat) {
        // the same gate as before: hazmat switches on only once its three documents are approved
        btn.disabled = true; btn.textContent = 'Checking…';
        let ready = false, items = [];
        try { const r = await myHazmatReadiness(); ready = !!(r && r.ready); items = (r && r.items) || []; } catch (_) {}
        if (!ready) {
          const missing = items.filter((i) => String(i.status || '').toLowerCase() !== 'valid').map((i) => i.name + ' (' + String(i.status || 'missing').replace('_', ' ') + ')');
          return fail('Hazmat is locked until 3 documents are approved: ' + (missing.join(' · ') || 'PHMSA Registration · CDL-H Endorsement · Hazmat COI') + '. Upload them in the Documents tab.');
        }
      }
      change = { hazmat: haz, team_drivers: picked('team')[0] === 'yes' };
    }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const dp = (await getDispatchPrefs()) || {};
      if (change) await setDispatchPrefs(Object.assign({ min_rpm: dp.min_rpm == null ? null : dp.min_rpm, preferred_equipment: dp.preferred_equipment || [], preferred_lanes: dp.preferred_lanes || [], home_base: dp.home_base || null, max_deadhead_miles: dp.max_deadhead_miles == null ? null : dp.max_deadhead_miles }, change));
      if (terms) {
        const sb = await getClient();
        const r9 = await sb.rpc('cc_set_dispatch_terms', { p_min_rpm_basis: terms.basis != null ? terms.basis : (dp.min_rpm_basis || ''), p_dat_seat: terms.dat != null ? terms.dat : (dp.dat_seat || '') });
        if (r9.error || (r9.data && r9.data.error)) throw new Error((r9.data && r9.data.error) || r9.error.message);
      }
      _prefs = null; tellSaved(); close();
      if (opts.toast) opts.toast(d.name + ' saved');
      if (opts.onSaved) opts.onSaved();
    } catch (e) { fail((e && e.message) || 'Could not save.'); btn.textContent = 'Retry'; }
  };
}

export async function mountMatchProfile(host, opts) {
  opts = opts || {};
  let desk = opts.desk || _desk || null, prefs = opts.dp || null;   // _desk: the last read, so a redraw after a save does not blink blue → orange
  const render = async (fresh) => {
    const s = (!fresh && _strength) || await fetchStrength();
    if (!s || s.error || typeof s.score !== 'number') { host.innerHTML = ''; return; }
    if (!opts.compact && (fresh || !prefs)) prefs = await fetchPrefs();
    const by = {}; (s.sections || []).forEach((x) => { by[x.key] = x; });
    const missing = ORDER.filter((k) => by[k] && !by[k].filled);
    const needed = (desk && desk.assignment && Array.isArray(desk.readiness) ? desk.readiness : []).filter((r) => r && !r.done && NEEDS[r.key] && by[NEEDS[r.key]] && !by[NEEDS[r.key]].filled).map((r) => NEEDS[r.key]);
    const hot = needed.length > 0;
    if (opts.compact && !ORDER.some((k) => by[k] && !by[k].filled)) {
      // complete: one slim line for a week, then nothing (the answers live in Account → Dispatch)
      let at = 0; try { at = +(localStorage.getItem(DONE_KEY) || 0); if (!at) { at = Date.now(); localStorage.setItem(DONE_KEY, String(at)); } } catch (_) {}
      if (at && Date.now() - at >= DONE_DAYS * 86400e3) { host.innerHTML = ''; return; }
      host.innerHTML = '<button type="button" class="pmx-done" style="display:flex;width:100%;align-items:center;gap:11px;text-align:left;font:inherit;cursor:pointer;margin-bottom:14px;border-radius:16px;padding:11px 12px;background:var(--lbc-x-field,#111c31);border:1px solid rgba(52,211,153,.3)">'
        + '<span style="width:34px;height:34px;border-radius:11px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:rgba(52,211,153,.16);color:var(--lbc-x-ok,#34d399);font-weight:800">\u2713</span>'
        + '<span style="flex:1;min-width:0"><span style="display:block;font-weight:800;font-size:.9rem;color:var(--lbc-x-ink,#eaf1fb)">Match profile complete</span><span style="display:block;font-size:.78rem;color:var(--lbc-x-ink3,#8ea2c3)">Loads are matched on your full profile</span></span>'
        + '<span style="font-weight:800;font-size:.8rem;color:var(--lbc-x-link,#7cc0ff);white-space:nowrap">Edit \u203a</span></button>';
      host.querySelector('.pmx-done').addEventListener('click', () => opts.onAccount && opts.onAccount());
      return;
    }
    if (opts.compact) { try { localStorage.removeItem(DONE_KEY); } catch (_) {} }   // an answer was taken away: the week starts afresh
    const dn = (desk && desk.assignment && desk.assignment.dispatcher) || {};
    const first = dn.first_name || String(dn.name || 'Your dispatcher').split(' ')[0];
    const ini = String(dn.name || 'D').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
    const next = hot ? needed[0] : ((s.next && s.next.key && SEC[s.next.key] && s.next.key) || missing[0]);
    const lv = s.score >= 100 ? 3 : s.score >= 70 ? 2 : s.score >= 40 ? 1 : 0;
    const head = hot ? first + ' needs ' + needed.length + ' answer' + (needed.length === 1 ? '' : 's') : ['Getting started', 'Good start', 'Strong profile', 'Fully tuned'][lv];
    const acc = hot ? '#FC5305' : '#0883F7';
    const R = 34, C = 2 * Math.PI * R;
    const ring = '<div style="position:relative;width:86px;height:86px;flex:none"><svg viewBox="0 0 86 86" width="86" height="86" role="img" aria-label="Match profile ' + s.score + '%">'
      + '<circle cx="43" cy="43" r="' + R + '" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="8"/>'
      + '<circle cx="43" cy="43" r="' + R + '" fill="none" stroke="#3EA6FF" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - Math.max(0, Math.min(100, s.score)) / 100)).toFixed(1) + '" transform="rotate(-90 43 43)" style="transition:stroke-dashoffset .8s ease"/>'
      + '<text x="43" y="50" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">' + s.score + '%</text></svg></div>';
    const face = '<div style="position:relative;width:86px;height:86px;flex:none;border-radius:26px;background:linear-gradient(135deg,#FF7A2F,#FC5305);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:1.7rem;box-shadow:0 14px 26px -14px rgba(252,83,5,.9)">' + escM(ini)
      + '<span style="position:absolute;right:-8px;bottom:-8px;background:#fff;color:#C2410C;border-radius:999px;padding:2px 9px;font-size:.72rem;font-weight:800">' + needed.length + ' left</span></div>';
    const steps = ['Basic', 'Good', 'Strong', 'Complete'];
    // the dispatcher's pending suggestions, one card each: old → new, the reason, Accept / Keep mine
    const sugs = (opts.suggestions || []).filter((x) => x && x.status === 'pending' && (x.tbl === 'prefs' || !x.tbl));
    const sugHTML = opts.compact || !sugs.length ? '' : '<div class="pmx-sugs">' + groupHeadM('From your dispatcher', sugs.length + ' waiting') + sugs.map((x, i) =>
      '<div class="pmx-sug" data-sug="' + i + '"><div style="font-size:.66rem;font-weight:800;letter-spacing:.09em;color:var(--lbc-x-warn,#ff8a50);text-transform:uppercase">' + escM(x.source === 'call_ai' ? 'From your call' + (x.suggested_by_name ? ' with ' + x.suggested_by_name : '') : (x.suggested_by_name || 'Your dispatcher') + ' suggests') + '</div>'
      + '<div style="font-weight:800;font-size:.95rem;margin-top:4px">' + escM(x.label || SUG_LABEL[x.field] || x.field) + '</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-top:4px;font-size:.84rem">' + (x.old_text && x.old_text !== '—' ? '<s style="color:var(--lbc-x-ink3,#8ea2c3)">' + escM(x.old_text) + '</s><b style="color:var(--lbc-x-ink3,#8ea2c3)">→</b>' : '') + '<b>' + escM(x.new_text) + '</b></div>'
      + (x.reason ? '<div style="font-size:.78rem;color:var(--lbc-x-ink3,#8ea2c3);margin-top:4px">“' + escM(x.reason) + '”</div>' : '')
      + '<div class="pmx-sugb" style="display:flex;gap:8px;margin-top:11px"><button type="button" class="ok">Accept</button><button type="button" class="no">Keep mine</button></div></div>').join('') + '</div>';
    host.innerHTML = '<div class="pmx"' + (opts.compact ? ' style="margin-bottom:14px"' : '') + '>'
      + '<style>.pmx-hero{border-radius:20px;padding:18px;color:#fff;background:' + (hot ? 'linear-gradient(150deg,#3A1A0B,#16203A 62%,#0D1930)' : 'linear-gradient(150deg,#0F2A52,#0D1930 62%,#0B1528)') + ';border:1px solid rgba(255,255,255,.08);box-shadow:0 22px 40px -28px rgba(8,20,45,.9)}'
      + '.pmx-next{display:block;width:100%;text-align:left;margin-top:14px;border-radius:16px;padding:13px 14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.07);color:#fff;cursor:pointer;font:inherit}.pmx-next:hover{background:rgba(255,255,255,.11)}'
      + '.pmx-rows{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-top:12px}'
      + '.pmx-row{display:flex;align-items:center;gap:12px;text-align:left;padding:11px 12px;border-radius:16px;cursor:pointer;font:inherit;background:var(--lbc-x-field,#111c31);border:1px solid var(--lbc-x-line,rgba(255,255,255,.09));color:var(--lbc-x-ink,#eaf1fb);transition:border-color .15s,transform .15s}'
      + '.pmx-row:hover{border-color:rgba(8,131,247,.5);transform:translateY(-1px)}.pmx-row:focus-visible,.pmx-next:focus-visible{outline:2px solid #3EA6FF;outline-offset:2px}'
      + '.pmx-t{font-weight:800;font-size:.92rem;line-height:1.3}.pmx-a{font-size:.8rem;color:var(--lbc-x-ink3,#8ea2c3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.pmx-chip{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 11px 5px 6px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.08);color:#fff;font:inherit;font-size:.78rem;font-weight:700;cursor:pointer}.pmx-chip:hover{background:rgba(255,255,255,.14)}'
      + '.pmx-foot{display:flex;width:100%;justify-content:space-between;align-items:center;margin-top:12px;padding:11px 0 0;border:0;border-top:1px solid rgba(255,255,255,.1);background:none;color:#7CC0FF;font:inherit;font-size:.8rem;font-weight:800;cursor:pointer;text-align:left}'
      + '.pmx-b{flex:none;border-radius:999px;padding:3px 9px;font-size:.72rem;font-weight:800}'
      + '.pmx-gh{display:flex;justify-content:space-between;align-items:center;margin:18px 0 0;font-size:.68rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--lbc-x-ink3,#7f92b3)}.pmx-ghr{font-size:.72rem;font-weight:700;letter-spacing:0;text-transform:none}'
      + '.pmx-gh + .pmx-rows{margin-top:8px}.pmx-n{display:block;font-size:.7rem;font-weight:700;color:var(--lbc-x-warn,#f9a86b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.pmx-a{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}'
      + '.pmx-sug{margin-top:8px;border-radius:16px;padding:13px;border:1px solid rgba(252,83,5,.38);background:rgba(252,83,5,.09);color:var(--lbc-x-ink,#eaf1fb)}'
      + '.pmx-sug button{flex:1;min-height:40px;border-radius:12px;font:inherit;font-weight:800;font-size:.84rem;cursor:pointer}.pmx-sug .ok{background:#0883F7;border:0;color:#fff}.pmx-sug .no{background:transparent;border:1px solid var(--lbc-x-line,rgba(255,255,255,.2));color:var(--lbc-x-ink,#eaf1fb)}</style>'
      + '<div class="pmx-hero"><div style="display:flex;gap:16px;align-items:center">' + (hot ? face : ring)
      + '<div style="min-width:0"><div style="font-size:.68rem;font-weight:800;letter-spacing:.09em;color:' + (hot ? '#FFB48A' : '#7CC0FF') + '">' + (hot ? 'YOUR DISPATCHER IS READY' : 'MATCH PROFILE') + '</div>'
      + '<div style="font-size:1.35rem;font-weight:800;letter-spacing:-.02em;line-height:1.2;margin-top:2px">' + escM(head) + '</div>'
      + '<div style="font-size:.86rem;color:rgba(255,255,255,.72);margin-top:3px">' + (hot ? 'Loads get booked for you once these are in.' : s.score >= 100 ? 'Matching runs on your full profile.' : 'The more you answer, the closer the loads fit you.') + '</div></div></div>'
      + '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:16px">' + steps.map((t, i) => '<div><div style="height:5px;border-radius:99px;background:' + (i <= lv ? acc : 'rgba(255,255,255,.14)') + '"></div><div style="font-size:.7rem;margin-top:5px;font-weight:' + (i === lv ? '800;color:#fff' : '600;color:rgba(255,255,255,.55)') + ';text-align:' + (i === 0 ? 'left' : i === 3 ? 'right' : 'center') + '">' + t + '</div></div>').join('') + '</div>'
      + (next ? '<button type="button" class="pmx-next" data-sec="' + next + '"><span style="display:flex;justify-content:space-between;font-size:.66rem;font-weight:800;letter-spacing:.09em;color:rgba(255,255,255,.6)"><span>' + (hot ? 'NEEDED FIRST' : 'NEXT ANSWER') + '</span><span>' + (hot ? needed.length : missing.length) + ' LEFT</span></span>'
        + '<span style="display:block;font-weight:800;font-size:1rem;margin-top:6px">' + SEC[next].title + '</span><span style="display:block;font-size:.82rem;color:rgba(255,255,255,.68);margin-top:2px">' + SEC[next].sub + '</span>'
        + '<span style="display:inline-block;margin-top:10px;border-radius:12px;padding:9px 14px;background:' + acc + ';font-weight:800;font-size:.86rem">Answer now &nbsp;·&nbsp; +' + ((by[next] && by[next].weight) || SEC[next].pct) + '%</span></button>' : '')
      + (opts.pending ? '<button type="button" class="pmx-next pmx-rev" style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;border-color:rgba(252,83,5,.45);background:rgba(252,83,5,.12)"><span style="font-weight:700;font-size:.86rem;color:#FFB48A">' + opts.pending + ' suggestion' + (opts.pending === 1 ? '' : 's') + ' from your dispatcher</span><span style="font-weight:800;font-size:.84rem;white-space:nowrap;flex:none;margin-left:10px">Review ›</span></button>' : '')
      + (opts.compact ? (() => {
        // the open sections other than the one the card already asks, needed ones first; an answered one is not here
        const rest = needed.concat(missing.filter((k) => needed.indexOf(k) < 0)).filter((k, i, all) => k !== next && all.indexOf(k) === i);
        const done = ORDER.filter((k) => by[k] && by[k].filled).length;
        return (rest.length ? '<div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:12px">' + rest.slice(0, 3).map((k) => '<button type="button" class="pmx-chip" data-sec="' + k + '">' + secIcon(SEC[k].icon, 22) + '<span>' + ROW_NAME[k] + '</span><b style="color:' + (hot ? '#FFB48A' : '#7CC0FF') + '">' + (needed.indexOf(k) >= 0 ? 'Needed' : '+' + (by[k].weight || SEC[k].pct) + '%') + '</b></button>').join('')
          + (rest.length > 3 ? '<button type="button" class="pmx-chip pmx-acct" style="padding:8px 12px">+' + (rest.length - 3) + ' more</button>' : '') + '</div>' : '')
          + '<button type="button" class="pmx-acct pmx-foot"><span>' + (done ? done + ' answered \u00b7 see or edit in Account' : 'See all answers in Account') + '</span><span aria-hidden="true">\u203a</span></button></div></div>';
      })() : '</div>' + sugHTML
        + groupHeadM('What we match on', ORDER.filter((k) => by[k] && by[k].filled).length + ' of ' + ORDER.filter((k) => by[k]).length + ' answered')
        + '<div class="pmx-rows">' + ORDER.filter((k) => by[k]).map((k) => {
        const f = !!by[k].filled, need = needed.indexOf(k) >= 0, a = answerM(k, prefs), note = f ? whoChangedM(SEC_FIELDS[k], opts.sources) : '';
        return '<button type="button" class="pmx-row" data-sec="' + k + '" aria-label="' + ROW_NAME[k] + (f ? ', answered' : ', not answered') + '">' + secIcon(SEC[k].icon, 40)
          + '<span style="flex:1;min-width:0"><span class="pmx-t" style="display:block">' + ROW_NAME[k] + '</span><span class="pmx-a">' + escM(a || (f ? 'Answered' : 'Not set yet')) + '</span>' + (note ? '<span class="pmx-n">' + escM(note) + '</span>' : '') + '</span>'
          + (f ? '<span class="pmx-b" style="background:rgba(52,211,153,.14);color:var(--lbc-x-ok,#34d399)">✓</span>' : need ? '<span class="pmx-b" style="background:rgba(252,83,5,.15);color:var(--lbc-x-warn,#ff8a50)">Needed</span>' : '<span class="pmx-b" style="background:rgba(8,131,247,.14);color:var(--lbc-x-link,#7cc0ff)">+' + (by[k].weight || SEC[k].pct) + '%</span>')
          + '<span aria-hidden="true" style="color:var(--lbc-x-ink3,#8ea2c3);font-weight:800">›</span></button>';
      }).join('') + '</div>'
        // the answers the nine sections do not ask (the old "All answers" form), as the same rows
        + groupHeadM('More details', DETAILS.filter((d) => d.show(prefs || {})).length + ' of ' + DETAILS.length + ' set')
        + '<div class="pmx-rows">' + DETAILS.map((d) => {
        const a = d.show(prefs || {}), note = (d.key === 'ops' && opts.hazWarn && prefs && prefs.hazmat) ? 'Hazmat documents in review' : whoChangedM(d.fields, opts.sources);
        return '<button type="button" class="pmx-row" data-det="' + d.key + '" aria-label="' + d.name + (a ? ', ' + escM(a) : ', not set') + '">' + secIcon(d.icon, 40)
          + '<span style="flex:1;min-width:0"><span class="pmx-t" style="display:block">' + d.name + '</span><span class="pmx-a">' + escM(a || 'Not set yet') + '</span>' + (note ? '<span class="pmx-n">' + escM(note) + '</span>' : '') + '</span>'
          + (a ? '<span class="pmx-b" style="background:rgba(52,211,153,.14);color:var(--lbc-x-ok,#34d399)">✓</span>' : '<span class="pmx-b" style="background:rgba(148,163,184,.16);color:var(--lbc-x-ink3,#8ea2c3)">Add</span>')
          + '<span aria-hidden="true" style="color:var(--lbc-x-ink3,#8ea2c3);font-weight:800">›</span></button>';
      }).join('') + '</div></div>');
    // dashboard: save moves on to the next open section (as before); Account: the popup closes on save
    host.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => openMicroAsk(b.dataset.sec, host, opts.compact ? { chain: true } : { solo: true, onSaved: opts.onSaved })));
    host.querySelectorAll('.pmx-acct').forEach((b) => b.addEventListener('click', () => opts.onAccount && opts.onAccount()));
    const rv = host.querySelector('.pmx-rev'); if (rv) rv.addEventListener('click', () => { const t = host.querySelector('.pmx-sugs'); if (t) { try { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} } else if (opts.onReview) opts.onReview(); });
    host.querySelectorAll('[data-det]').forEach((b) => b.addEventListener('click', () => openDetail(b.dataset.det, { toast: opts.toast, onSaved: opts.onSaved })));
    host.querySelectorAll('.pmx-sug').forEach((c) => { const x = sugs[+c.dataset.sug], bar = c.querySelector('.pmx-sugb');
      const decide = async (ok) => { if (!opts.onDecide) return; bar.querySelectorAll('button').forEach((b) => { b.disabled = true; b.style.opacity = '.55'; });
        try { await opts.onDecide(x, ok); bar.innerHTML = '<b style="color:var(--lbc-x-ok,#34d399);font-size:.84rem">' + (ok ? 'Accepted ✓' : 'Kept yours') + '</b>'; }
        catch (e) { bar.querySelectorAll('button').forEach((b) => { b.disabled = false; b.style.opacity = ''; }); if (opts.toast) opts.toast((e && e.message) || 'Could not save.'); } };
      c.querySelector('.ok').addEventListener('click', () => decide(true)); c.querySelector('.no').addEventListener('click', () => decide(false)); });
  };
  host.__psxRender = () => render(true);
  await render(false);
  if (!opts.desk && opts.loadDesk) { try { desk = _desk = await opts.loadDesk(); } catch (_) { desk = null; } if (desk && desk.assignment) render(false); }
}
