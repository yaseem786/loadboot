// prefs-card.js — bl_pref_0536 (8 Oct 2026, owner): ONE "Dispatch preferences" card for the three places a carrier's
// preferences are read — CC → Carrier 360 (🎯 card), the dispatcher work sheet (Trucks tab) and the carrier's own
// portal (Account → Dispatch, compact on My Profile). Same tiles, same words, same dark premium look (brand tokens
// docs/brand-kit/loadboot-tokens.css — navy / blue / light-blue, orange only as the accent).
//
//   prefsCard(pf, opts)  → element
//     pf          the carrier_dispatch_prefs row (cc_carrier_prefs / cc_get_dispatch_prefs / assignment.prefs)
//     opts.viewer 'carrier' | 'dispatcher' | 'staff'   — decides the provenance wording and which buttons show
//     opts.sources { [field]: { role, by_name, at } }   — from carrier_field_sources; the carrier reads
//                 "Updated by your dispatcher on Oct 8" when the last change was not theirs. Staff notes never pass here.
//     opts.suggestions  pending bl_fill_0534 rows (tbl = 'prefs'); shown ON the field with Accept / Keep mine (carrier),
//                 Accept / Reject (staff) or "Suggested · pending" (dispatcher). opts.onDecide(row, accept) → Promise
//     opts.onEdit      "Edit" button (carrier portal: opens the existing form — the form's own save path is reused)
//     opts.compact     first 8 answered tiles + "+N more" (My Profile)
//     opts.bare        grid only, no card chrome (inside an existing card)
//     opts.fold        carrier portal only (premium pass, 7 Dec 2026 — same card as the native app): folded to a header,
//                 a progress line "n of m set" and the first three answers; a tap on the header opens it (answers packed
//                 in rows with no gaps + a full-width Edit button). Opens by itself when a suggestion is pending.
//     opts.fillCompat  tiles carry the dispatcher work sheet's classes (dw-grid / dw-f / .k / .v) and the catalog
//                 labels, so carrier-fill.js keeps editing empty fields in place and pinning provenance pills.
// Mobile-first: 2 columns under 600px, 1 column under 380px.
import { el, mount } from './dom.js';

const HOME_TIME = { daily: 'Home daily', weekly: 'Home weekly', biweekly: 'Every 2 weeks', '2_weeks': 'Every 2 weeks', flexible: 'Flexible',
  otr: 'OTR — out as long as it pays', local: 'Local — home every night', regional_daily: 'Regional, home daily', weekends: 'Home on weekends' };
const ROUND = { any: 'One-way is fine', prefer: 'Round trips preferred', only: 'Round trips only' };
const LOAD = { full: 'Full truckload', partial: 'Partials', both: 'Full or partial' };
const HAUL = { local: 'Local (≤250 mi)', regional: 'Regional (250–800 mi)', otr: 'OTR (800+ mi)' };
export const PREF_LABELS = { HOME_TIME, ROUND, LOAD, HAUL };

const money = (v) => (v == null || v === '' ? null : '$' + Number(v).toFixed(2));
const num = (v) => (v == null || v === '' ? null : Number(v).toLocaleString('en-US'));
const arr = (v, map) => (Array.isArray(v) && v.length ? v.map((x) => (map && map[String(x).toLowerCase()]) || x).join(', ') : null);
const yn = (v) => (v === true ? 'Yes' : v === false ? 'No' : null);
// label text = the dispatcher work sheet's catalog labels (carrier-fill.js MAP.prefs) — do not rename
const FIELDS = [
  ['min_rpm', 'Rate floor', (p) => money(p.min_rpm) ? money(p.min_rpm) + '/mi' + (p.min_rpm_basis ? ' (' + p.min_rpm_basis + ' miles)' : '') : (p.min_total_rate != null ? money(p.min_total_rate) + ' minimum' : null)],
  ['target_rpm', 'Target rate', (p) => money(p.target_rpm) ? money(p.target_rpm) + '/mi' : null],
  ['cost_per_mile', 'Cost per mile', (p) => money(p.cost_per_mile) ? money(p.cost_per_mile) + '/mi' : null],
  ['preferred_equipment', 'Equipment', (p) => arr(p.preferred_equipment)],
  ['haul_types', 'Haul type', (p) => arr(p.haul_types, HAUL)],
  ['home_base', 'Home base', (p) => p.home_base || null],
  ['operating_radius_miles', 'Operating radius', (p) => num(p.operating_radius_miles) ? num(p.operating_radius_miles) + ' mi' : null],
  ['max_deadhead_miles', 'Max deadhead', (p) => num(p.max_deadhead_miles) ? num(p.max_deadhead_miles) + ' mi' : null],
  ['preferred_lanes', 'Preferred lanes', (p) => arr(p.preferred_lanes)],
  ['avoid_states', 'Avoid states', (p) => arr(p.avoid_states)],
  ['home_time', 'Home time', (p) => (p.home_time ? HOME_TIME[p.home_time] || p.home_time : null)],
  ['round_trip_pref', 'Round trips', (p) => (p.round_trip_pref ? ROUND[p.round_trip_pref] || p.round_trip_pref : null)],
  ['weekend_ok', 'Weekends', (p) => yn(p.weekend_ok)],
  ['min_notice_hours', 'Notice needed', (p) => (p.min_notice_hours != null && p.min_notice_hours !== '' ? p.min_notice_hours + ' h' : null)],
  ['_trip', 'Trip length', (p) => (p.min_trip_miles != null || p.max_trip_miles != null ? (num(p.min_trip_miles) || '0') + ' – ' + (num(p.max_trip_miles) || '∞') + ' mi' : null)],
  ['max_weight_lbs', 'Max weight', (p) => num(p.max_weight_lbs) ? num(p.max_weight_lbs) + ' lb' : null],
  ['load_size', 'Load size', (p) => (p.load_size ? LOAD[p.load_size] || p.load_size : null)],
  ['hazmat', 'Hazmat', (p) => yn(p.hazmat)],
  ['team_drivers', 'Team drivers', (p) => yn(p.team_drivers)],
  ['services', 'Services', (p) => arr(p.services)],
  ['facility_likes', 'Likes', (p) => arr(p.facility_likes)],
  ['facility_dislikes', 'Avoids', (p) => arr(p.facility_dislikes)],
];

const CSS = `
.lbp{--lbp-navy:#10223B;--lbp-blue:#0883F7;--lbp-blue-l:#4EA6F9;--lbp-orange:#f9a86b;--lbp-ink:#eaf1fb;--lbp-ink2:#c3d1e6;--lbp-muted:#7f92b3;--lbp-line:rgba(255,255,255,.09);--lbp-panel:rgba(255,255,255,.045);
  background:linear-gradient(135deg,#10223B 0%,#0a1020 100%);color:var(--lbp-ink);border:1px solid var(--lbp-line);border-radius:16px;padding:14px 16px 12px;box-shadow:0 18px 40px -30px rgba(15,30,54,.8);font-size:.86rem;line-height:1.45}
.lbp.bare{background:none;border:0;border-radius:0;padding:0;box-shadow:none}
.lbp-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.lbp-title{font-weight:800;font-size:1rem;color:#fff;display:flex;align-items:center;gap:8px;margin:0}
.lbp-sub{color:var(--lbp-muted);font-size:.78rem;font-weight:600;margin-top:2px}
.lbp-btn{background:var(--lbp-blue);color:#fff;border:0;border-radius:10px;padding:8px 14px;font:800 .82rem inherit;cursor:pointer;white-space:nowrap}
.lbp-btn.ghost{background:transparent;border:1px solid rgba(255,255,255,.22);color:var(--lbp-ink2)}
.lbp-btn:disabled{opacity:.55;cursor:default}
.lbp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px 10px}
.lbp-tile{background:var(--lbp-panel);border:1px solid var(--lbp-line);border-radius:12px;padding:8px 10px;min-width:0}
.lbp-tile.empty{opacity:.62;border-style:dashed}
.lbp-tile .k{font-size:.64rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--lbp-muted);display:flex;align-items:center;flex-wrap:wrap;gap:4px}
.lbp-tile .v{font-weight:700;color:#fff;margin-top:2px;word-break:break-word}
.lbp-src{font-size:.68rem;color:var(--lbp-orange);font-weight:700;margin-top:3px}
.lbp-src.mine{color:var(--lbp-muted);font-weight:600}
.lbp-sug{margin-top:6px;padding:7px 9px;border-radius:9px;border:1px solid rgba(78,166,249,.45);background:rgba(8,131,247,.14);font-size:.76rem;color:var(--lbp-ink2);line-height:1.45}
.lbp-sug b{color:#fff}.lbp-sug .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.lbp-sug .lbp-btn{padding:5px 10px;font-size:.74rem}
.lbp-more{margin-top:8px;color:var(--lbp-blue-l);font-weight:700;font-size:.8rem;background:none;border:0;cursor:pointer;padding:0}
.lbp-empty{color:var(--lbp-muted);font-weight:600;padding:6px 2px}
.lbp.fold{padding:0;border-radius:18px;overflow:hidden}
.lbp-fold-head{display:flex;flex-direction:column;gap:12px;width:100%;padding:14px;background:none;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lbp-fold-head:active{opacity:.92}
.lbp-fold-head:focus-visible{outline:2px solid var(--lbp-blue-l);outline-offset:-3px;border-radius:18px}
.lbp-fold-top{display:flex;align-items:center;gap:12px}
.lbp-fold-ico{flex:none;width:42px;height:42px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0883F7,#0A6FD6);box-shadow:0 8px 18px -8px rgba(8,131,247,.8)}
.lbp-fold-tx{flex:1;min-width:0}
.lbp-fold-t{display:block;font-weight:800;font-size:1rem;line-height:1.3;letter-spacing:-.02em;color:#fff}
.lbp-fold-s{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;font-size:.76rem;line-height:1.43;color:var(--lbp-muted)}
.lbp-fold-chev{flex:none;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.09);transition:transform .26s cubic-bezier(.2,.8,.2,1)}
.lbp.fold.open .lbp-fold-chev{transform:rotate(180deg)}
.lbp-fold-prog{display:flex;align-items:center;gap:10px}
.lbp-fold-bar{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.10);overflow:hidden}
.lbp-fold-bar i{display:block;height:6px;border-radius:3px;background:#3B9DFF}
.lbp-fold-bar i.full{background:#34D399}
.lbp-fold-n{font-weight:800;font-size:.75rem;color:var(--lbp-ink2);font-variant-numeric:tabular-nums;white-space:nowrap}
.lbp-fold-sum{display:flex;flex-wrap:wrap;gap:6px}
.lbp-fold-sum[hidden],.lbp-fold-pend[hidden],.lbp-fold-none[hidden]{display:none}
.lbp-fold-chip{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:99px;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.06);padding:4px 10px;font-weight:600;font-size:.75rem;line-height:1.42;color:var(--lbp-ink2)}
.lbp-fold-chip b{font-weight:800;color:#fff;margin-left:.5em}
.lbp-fold-chip.more{border-color:transparent;background:rgba(59,157,255,.16);font-weight:800;color:#7CC0FF}
.lbp-fold-pend{font-weight:700;font-size:.78rem;line-height:1.44;color:var(--lbp-orange)}
.lbp-fold-none{font-weight:600;font-size:.8rem;line-height:1.45;color:var(--lbp-muted)}
.lbp-fold-body{padding:0 10px 14px;border-top:1px solid rgba(255,255,255,.08)}
.lbp-fold-body[hidden]{display:none}
.lbp.fold.open .lbp-fold-body{animation:lbpFold .26s cubic-bezier(.2,.8,.2,1)}
@keyframes lbpFold{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.lbp.fold.open .lbp-fold-body{animation:none}.lbp-fold-chev{transition:none}}
.lbp-rows{display:flex;flex-direction:column;gap:8px;padding:12px 4px 0}
.lbp-row{display:flex;align-items:stretch;gap:8px}
.lbp.fold .lbp-tile{flex:1 1 0;min-height:60px;display:flex;flex-direction:column;justify-content:center;border-radius:13px;padding:9px 10px;border-color:rgba(255,255,255,.12);background:rgba(255,255,255,.055)}
.lbp.fold .lbp-tile.empty{opacity:1;border-color:rgba(255,255,255,.10);background:transparent}
.lbp.fold .lbp-tile.empty .k,.lbp.fold .lbp-tile.empty .v{opacity:.6}
.lbp.fold .lbp-tile .k{display:block;font-size:.625rem;line-height:1.45;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lbp.fold .lbp-tile .v{font-size:.86rem;line-height:1.45}
.lbp.fold .lbp-sug .row{justify-content:space-between;padding-top:12px;border-top:1px solid rgba(255,255,255,.07)}
.lbp-fold-orph{display:flex;flex-direction:column;gap:6px;padding:0 4px}
.lbp-fold-edit{display:flex;align-items:center;justify-content:center;width:calc(100% - 8px);min-height:46px;margin:10px 4px 0;border:0;border-radius:13px;background:linear-gradient(135deg,#0883F7,#0A6FD6);color:#fff;font-family:inherit;font-weight:800;font-size:.875rem;cursor:pointer}
.lbp.fold .lbp-btn{font-family:inherit;font-weight:800;font-size:.74rem}
.lbp-fold-edit:active{opacity:.88}
.lbp-sec{margin-top:14px;padding-top:12px;border-top:1px solid var(--lbp-line)}
.lbp-eye{font-size:.64rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--lbp-blue-l);display:flex;align-items:center;gap:6px}
.lbp-eye-s{color:var(--lbp-muted);font-size:.74rem;font-weight:600;margin:2px 0 10px}
.lbp-hero{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;margin-bottom:8px;border-radius:14px;border:1px solid rgba(78,166,249,.32);background:linear-gradient(135deg,rgba(8,131,247,.22),rgba(8,131,247,.06))}
.lbp-hero-n{font-weight:800;font-size:1.6rem;line-height:1.1;letter-spacing:-.02em;color:#fff;font-variant-numeric:tabular-nums}
.lbp-hero-n small{font-size:.8rem;font-weight:700;color:var(--lbp-ink2);margin-left:4px;letter-spacing:0}
.lbp-hero-k{font-size:.64rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--lbp-muted);margin-bottom:2px}
.lbp-pills{display:flex;gap:6px;flex-wrap:wrap}
.lbp-pill{border-radius:99px;padding:3px 10px;font-size:.72rem;font-weight:800;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:var(--lbp-ink2);white-space:nowrap}
.lbp-pill.ok{border-color:rgba(52,211,153,.4);background:rgba(52,211,153,.14);color:#6ee7b7}
.lbp-pill.warn{border-color:rgba(249,168,107,.45);background:rgba(249,168,107,.14);color:var(--lbp-orange)}
.lbp-pill.dim{opacity:.6;border-style:dashed}
.lbp-tile .d{font-size:.68rem;color:var(--lbp-muted);font-weight:600;margin-top:2px}
.lbp-steps{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 8px}
.lbp-step{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:11px;border:1px solid var(--lbp-line);background:var(--lbp-panel);min-width:0}
.lbp-step i{flex:none;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:.66rem;font-weight:800}
.lbp-step.ok i{background:rgba(52,211,153,.18);color:#6ee7b7}.lbp-step.skip i{background:rgba(249,168,107,.18);color:var(--lbp-orange)}.lbp-step.none i{background:rgba(255,255,255,.07);color:var(--lbp-muted)}
.lbp-step.none{opacity:.62;border-style:dashed}
.lbp-step b{display:block;font-size:.78rem;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lbp-step span{display:block;font-size:.68rem;line-height:1.35;color:var(--lbp-muted);font-weight:600}
@media(max-width:600px){.lbp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:380px){.lbp-grid{grid-template-columns:minmax(0,1fr)}}
`;
let cssDone = false;
function ensureCss() { if (cssDone || document.getElementById('lbp-css')) { cssDone = true; return; } cssDone = true; document.head.appendChild(el('style', { id: 'lbp-css' }, CSS)); }
const day = (d) => { try { return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (_) { return ''; } };

// bl_pref_0664 (14 Dec 2026, owner): staff (CC → Carrier 360) see EVERYTHING the carrier saved — the truck economics the
// carrier volunteered on the break-even / cost screens, the DAT seat answer, and which profile-strength questions were
// answered or skipped. The carrier's own card does not show these: they live on the carrier's Economics screen.
const per = (v) => (v == null || v === '' ? null : '$' + Number(v).toFixed(2) + '/mi');
const ECON = [
  ['truck_mpg', 'Fuel economy', (p) => (p.truck_mpg != null && p.truck_mpg !== '' ? Number(p.truck_mpg).toFixed(1) + ' MPG' : null)],
  ['fuel_price', 'Fuel price', (p) => (p.fuel_price != null && p.fuel_price !== '' ? '$' + Number(p.fuel_price).toFixed(2) + '/gal' : null)],
  ['_fuel_mile', 'Fuel per mile', (p) => (Number(p.truck_mpg) > 0 && Number(p.fuel_price) > 0 ? per(Number(p.fuel_price) / Number(p.truck_mpg)) : null), 'fuel price ÷ MPG'],
  ['driver_pay_per_mile', 'Driver pay', (p) => per(p.driver_pay_per_mile)],
  ['maint_per_mile', 'Maintenance', (p) => per(p.maint_per_mile)],
  ['fixed_per_mile', 'Fixed costs', (p) => per(p.fixed_per_mile)],
  ['factoring_pct', 'Factoring fee', (p) => (p.factoring_pct != null && p.factoring_pct !== '' ? Number(p.factoring_pct) + '%' : null)],
  ['dat_seat', 'Own DAT seat', (p) => (p.dat_seat === 'yes' ? 'Yes' : p.dat_seat === 'no' ? 'No' : p.dat_seat || null), null, (p) => p.dat_seat_note || null],
];
const SECTIONS = [['lanes', 'Lanes'], ['home_base', 'Home base'], ['equipment', 'Equipment'], ['rate_floor', 'Rate floor'], ['home_time', 'Home time'],
  ['weekends', 'Weekends'], ['load_size', 'Load size'], ['facility', 'Facilities'], ['boards', 'Load boards']];

function econSection(pf) {
  const tiles = ECON.map(([f, label, fmt, hint, note]) => ({ f, label, value: fmt(pf), hint, note: note ? note(pf) : null })).filter((t) => t.value != null);
  const wk = pf.weekly_operating_cost != null && pf.weekly_operating_cost !== '' ? Number(pf.weekly_operating_cost) : null;
  if (wk == null && !tiles.length) {
    return el('div', { class: 'lbp-sec', 'data-lb': 'prefs-econ' }, [el('div', { class: 'lbp-eye' }, '💵 Truck economics'),
      el('div', { class: 'lbp-eye-s', style: 'margin-bottom:0' }, 'The carrier has not shared their running costs yet.')]);
  }
  return el('div', { class: 'lbp-sec', 'data-lb': 'prefs-econ' }, [
    el('div', { class: 'lbp-eye' }, '💵 Truck economics'),
    el('div', { class: 'lbp-eye-s' }, 'What the carrier told us it costs to run the truck'),
    wk != null ? el('div', { class: 'lbp-hero' }, [
      el('div', null, [el('div', { class: 'lbp-hero-k' }, 'Weekly operating cost'),
        el('div', { class: 'lbp-hero-n' }, ['$' + Math.round(wk).toLocaleString('en-US'), el('small', null, '/ week')])]),
      el('div', { class: 'lbp-pills' }, [
        pf.weekly_cost_includes_pay === true ? el('span', { class: 'lbp-pill ok' }, 'Includes driver pay')
          : pf.weekly_cost_includes_pay === false ? el('span', { class: 'lbp-pill warn' }, 'Driver pay not included') : null,
        pf.weekly_cost_updated_at ? el('span', { class: 'lbp-pill' }, 'Updated ' + day(pf.weekly_cost_updated_at)) : null,
      ].filter(Boolean)),
    ]) : null,
    tiles.length ? el('div', { class: 'lbp-grid' }, tiles.map((t) => el('div', { class: 'lbp-tile', 'data-pref': t.f }, [
      el('div', { class: 'k' }, t.label), el('div', { class: 'v' }, t.value),
      t.hint ? el('div', { class: 'd' }, t.hint) : null, t.note ? el('div', { class: 'd' }, t.note) : null,
    ].filter(Boolean)))) : null,
  ].filter(Boolean));
}

function sectionsSection(pf) {
  const ps = (pf && typeof pf.prefs_sections === 'object' && pf.prefs_sections) || {};
  const now = Date.now();
  const steps = SECTIONS.map(([k, label]) => {
    const s = ps[k] || {};
    const skipped = s.skipped_at && (!s.answered_at || new Date(s.skipped_at) > new Date(s.answered_at));
    if (s.answered_at && !skipped) return { cls: 'ok', ico: '✓', label, sub: 'Answered ' + day(s.answered_at) };
    if (skipped) {
      const again = s.snooze_until ? (new Date(s.snooze_until).getTime() > now ? ' · asks again ' + day(s.snooze_until) : ' · due to ask again') : '';
      return { cls: 'skip', ico: '↷', label, sub: 'Skipped ' + day(s.skipped_at) + again };
    }
    return { cls: 'none', ico: '·', label, sub: 'Not asked yet' };
  });
  const ok = steps.filter((x) => x.cls === 'ok').length; const sk = steps.filter((x) => x.cls === 'skip').length;
  return el('div', { class: 'lbp-sec', 'data-lb': 'prefs-steps' }, [
    el('div', { class: 'lbp-eye', style: 'justify-content:space-between;flex-wrap:wrap' }, ['📈 Profile strength questions',
      el('span', { class: 'lbp-pills' }, [el('span', { class: 'lbp-pill ok' }, ok + ' answered'), sk ? el('span', { class: 'lbp-pill warn' }, sk + ' skipped') : null].filter(Boolean))]),
    el('div', { class: 'lbp-eye-s' }, 'The short questions on the carrier dashboard — a skipped one is a good thing to ask on the next call'),
    el('div', { class: 'lbp-steps' }, steps.map((x) => el('div', { class: 'lbp-step ' + x.cls }, [el('i', null, x.ico), el('div', { style: 'min-width:0' }, [el('b', null, x.label), el('span', null, x.sub)])]))),
  ]);
}

function provenance(src, viewer) {
  if (!src || !src.role) return null;
  const when = src.at ? ' on ' + day(src.at) : '';
  if (viewer === 'carrier') {
    if (src.role === 'dispatcher') return el('div', { class: 'lbp-src' }, 'Updated by your dispatcher' + (src.by_name ? ' (' + src.by_name + ')' : '') + when);
    if (src.role === 'staff' || src.role === 'system') return el('div', { class: 'lbp-src' }, 'Updated by LoadBoot' + when);
    return null;   // the carrier's own answer needs no line
  }
  if (src.role === 'carrier') return el('div', { class: 'lbp-src mine' }, 'Carrier' + when);
  if (src.role === 'dispatcher') return el('div', { class: 'lbp-src' }, 'Dispatcher' + (src.by_name ? ' · ' + src.by_name : '') + when);
  return el('div', { class: 'lbp-src' }, 'LoadBoot' + (src.by_name ? ' · ' + src.by_name : '') + when);
}

function suggestionBlock(x, opts) {
  const who = x.source === 'call_ai' ? 'From your call' + (x.suggested_by_name ? ' with ' + x.suggested_by_name : '') : (opts.viewer === 'carrier' ? 'Your dispatcher suggests' : (x.suggested_by_name || 'Dispatcher') + ' suggests');
  const box = el('div', { class: 'lbp-sug', 'data-sug': String(x.id) }, [
    el('div', null, [el('b', null, who + ': '), (x.old_text && x.old_text !== '—' ? x.old_text + ' → ' : ''), el('b', null, x.new_text), x.reason ? el('span', { style: 'opacity:.85' }, ' — “' + x.reason + '”') : null]),
  ]);
  if (opts.viewer === 'dispatcher' || typeof opts.onDecide !== 'function') { box.appendChild(el('div', { class: 'row', style: 'color:#c4b5fd;font-weight:700' }, 'Waiting for the carrier / LoadBoot to confirm')); return box; }
  const btn = (t, ok, ghost) => el('button', { type: 'button', class: 'lbp-btn' + (ghost ? ' ghost' : ''), onClick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try { await opts.onDecide(x, ok); box.innerHTML = ''; box.appendChild(el('b', null, ok ? 'Accepted ✓' : (opts.viewer === 'carrier' ? 'Kept yours' : 'Rejected'))); setTimeout(() => { try { box.remove(); } catch (_) {} }, 1800); }
    catch (e) { b.disabled = false; try { alert((e && e.message) || 'Could not save.'); } catch (_) {} }
  } }, t);
  box.appendChild(el('div', { class: 'row' }, [btn('Accept', true, false), btn(opts.viewer === 'carrier' ? 'Keep mine' : 'Reject', false, true)]));
  return box;
}

// opts.fold — the carrier portal's folding card (twin of mobile/src/screens/account/prefs.tsx PrefsCard)
const svg = (d, size, stroke, sw) => { const h = document.createElement('span'); h.style.display = 'flex'; h.innerHTML = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; return h; };
function foldCard(pf, opts, tiles, sugs, viewer) {
  const set = tiles.filter((t) => t.value != null); const answered = set.length; const total = tiles.length;
  const show = opts.compact ? set : tiles;
  const title = opts.title || 'Dispatch preferences';
  const wide = (t) => t.sug.length > 0 || String(t.value == null ? '' : t.value).length > 16;
  // Rows with no holes: short answers sit two to a row, a long one takes the row, and a short one left without a
  // partner takes its row too — so every row ends on the same right edge.
  const rows = []; let lone = null;
  show.forEach((t) => { if (wide(t)) { if (lone) rows.push([lone]); lone = null; rows.push([t]); } else if (lone) { rows.push([lone, t]); lone = null; } else lone = t; });
  if (lone) rows.push([lone]);
  const tile = (t) => el('div', { class: 'lbp-tile' + (t.value == null ? ' empty' : ''), 'data-pref': t.field }, [
    el('div', { class: 'k' }, t.label),
    el('div', { class: 'v' }, t.value == null ? 'Not set' : t.value),
    t.value != null ? provenance(t.src, viewer) : null,
    ...t.sug.map((x) => suggestionBlock(x, opts)),
  ].filter(Boolean));
  const pct = total ? Math.round((answered / total) * 100) : 0;
  const summary = sugs.length ? el('div', { class: 'lbp-fold-pend' }, sugs.length + ' suggestion' + (sugs.length > 1 ? 's' : '') + ' from your dispatcher — tap to review')
    : answered ? el('div', { class: 'lbp-fold-sum' }, set.slice(0, 3).map((t) => el('span', { class: 'lbp-fold-chip' }, [t.label, el('b', null, String(t.value))])).concat(answered > 3 ? [el('span', { class: 'lbp-fold-chip more' }, '+' + (answered - 3) + ' more')] : []))
    : el('div', { class: 'lbp-fold-none' }, 'Nothing set yet — tell us how you run so loads match you.');
  const head = el('button', { type: 'button', class: 'lbp-fold-head' }, [
    el('div', { class: 'lbp-fold-top' }, [
      el('span', { class: 'lbp-fold-ico' }, svg('<rect x="8" y="2" width="8" height="4" rx="1" fill="rgba(207,230,255,.35)"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h6"/>', 20, '#fff', 1.9)),
      el('span', { class: 'lbp-fold-tx' }, [el('span', { class: 'lbp-fold-t' }, title), el('span', { class: 'lbp-fold-s' }, opts.sub || '')]),
      el('span', { class: 'lbp-fold-chev' }, svg('<path d="M6 9l6 6 6-6"/>', 15, '#C3D1E6', 2.4)),
    ]),
    el('div', { class: 'lbp-fold-prog' }, [el('div', { class: 'lbp-fold-bar' }, el('i', { class: pct === 100 ? 'full' : '', style: 'width:' + pct + '%' })), el('span', { class: 'lbp-fold-n' }, answered + ' of ' + total + ' set')]),
    summary,
  ]);
  const grid = el('div', { class: 'lbp-rows' }, rows.map((r) => el('div', { class: 'lbp-row' }, r.map(tile))));
  const orphan = sugs.filter((x) => !FIELDS.some((f) => f[0] === x.field)).map((x) => suggestionBlock(x, opts));
  const body = el('div', { class: 'lbp-fold-body' }, [
    grid,
    orphan.length ? el('div', { class: 'lbp-fold-orph' }, orphan) : null,
    typeof opts.onEdit === 'function' ? el('button', { type: 'button', class: 'lbp-fold-edit', onClick: opts.onEdit }, answered ? 'Edit preferences' : 'Set preferences') : null,
  ].filter(Boolean));
  const root = el('div', { class: 'lbp fold', 'data-lb': 'prefs-card' }, [head, body]);
  const setOpen = (open) => {
    root.classList.toggle('open', open); body.hidden = !open; summary.hidden = open;
    head.setAttribute('aria-expanded', open ? 'true' : 'false');
    head.setAttribute('aria-label', 'Dispatch preferences, ' + answered + ' of ' + total + ' set' + (open ? ', collapse' : ', expand'));
  };
  head.addEventListener('click', () => setOpen(!root.classList.contains('open')));
  setOpen(sugs.length > 0);   // a waiting suggestion needs an answer, so the card opens by itself
  root.lbpGrid = grid;
  return root;
}

export function prefsCard(pf, opts) {
  opts = opts || {}; ensureCss(); pf = pf || {};
  const viewer = opts.viewer || 'carrier';
  const sources = opts.sources || {};
  const sugs = (opts.suggestions || []).filter((x) => x && x.status === 'pending' && (x.tbl === 'prefs' || !x.tbl));
  const tiles = FIELDS.map(([field, label, fmt]) => ({ field, label, value: fmt(pf), src: sources[field] || null, sug: sugs.filter((x) => x.field === field) }));
  if (opts.fold && viewer === 'carrier') return foldCard(pf, opts, tiles, sugs, viewer);
  const answered = tiles.filter((t) => t.value != null);
  let show = tiles; let hidden = 0;
  if (opts.compact) { show = answered.slice(0, 8); hidden = answered.length - show.length; }
  const tile = (t) => el('div', { class: 'lbp-tile' + (opts.fillCompat ? ' dw-f' : '') + (t.value == null ? ' empty' : ''), 'data-pref': t.field }, [
    el('div', { class: 'k' }, t.label),
    el('div', { class: 'v' }, t.value == null ? '—' : t.value),
    t.value != null ? provenance(t.src, viewer) : null,
    ...t.sug.map((x) => suggestionBlock(x, opts)),
  ].filter(Boolean));
  const gridAttrs = { class: 'lbp-grid' + (opts.fillCompat ? ' dw-grid' : '') }; if (opts.fillCompat) gridAttrs['data-fill'] = 'prefs';
  const grid = el('div', gridAttrs, show.map(tile));
  // suggestions on fields the grid does not print (none today, but the catalog can grow)
  const orphan = sugs.filter((x) => !FIELDS.some((f) => f[0] === x.field)).map((x) => suggestionBlock(x, opts));
  const parts = [];
  if (!opts.bare) {
    const head = el('div', { class: 'lbp-head' }, [
      el('div', null, [el('h3', { class: 'lbp-title' }, [opts.icon == null ? '🎯 ' : opts.icon, opts.title || 'Dispatch preferences']),
        el('div', { class: 'lbp-sub' }, opts.sub || (answered.length ? answered.length + ' of ' + FIELDS.length + ' answered' + (pf.updated_at ? ' · updated ' + day(pf.updated_at) : '') : 'Nothing set yet'))]),
      typeof opts.onEdit === 'function' ? el('button', { type: 'button', class: 'lbp-btn' + (answered.length ? ' ghost' : ''), onClick: opts.onEdit }, answered.length ? 'Edit' : 'Set preferences') : null,
    ].filter(Boolean));
    parts.push(head);
  }
  if (!answered.length && opts.compact) parts.push(el('div', { class: 'lbp-empty' }, 'No dispatch preferences yet — set them so loads match the way you run.'));
  else parts.push(grid);
  if (hidden > 0) parts.push(el('button', { type: 'button', class: 'lbp-more', onClick: (ev) => { mount(grid, answered.map(tile)); ev.currentTarget.remove(); } }, '+' + hidden + ' more'));
  orphan.forEach((o) => parts.push(o));
  if (viewer === 'staff' && !opts.compact && !opts.noExtras) { parts.push(econSection(pf)); parts.push(sectionsSection(pf)); }
  if (pf.notes && !opts.compact && viewer !== 'carrier') parts.push(el('div', { class: 'lbp-sub', style: 'margin-top:8px;white-space:pre-wrap' }, 'Owner note: ' + pf.notes));
  const root = el('div', { class: 'lbp' + (opts.bare ? ' bare' : ''), 'data-lb': 'prefs-card' }, parts);
  root.lbpGrid = grid;
  return root;
}
// sources helper: carrier_field_sources rows → { field: {role, by_name, at} } for tbl = 'prefs'
export function prefsSourcesMap(rows) {
  const m = {};
  (rows || []).forEach((r) => { if (r && (r.tbl === 'prefs' || !r.tbl) && r.field) m[r.field] = { role: r.role || r.set_by_role, by_name: r.by_name, at: r.at || r.set_at }; });
  return m;
}
export default prefsCard;
