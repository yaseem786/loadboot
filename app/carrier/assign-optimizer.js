// Fleet plan + Fleet optimization cards on the Fleet page (premium pass, 7 Dec 2026 — same as the native
// FleetPlan / Optimization in mobile/src/screens/fleet.tsx).
// carrier_fleet_plan(): globally optimized, conflict-free assignment across the whole fleet (one load → one truck),
// per-truck deadhead anchors, reload chaining (2-leg lookahead) and fleet KPIs. Read-only; booking stays on the
// Load Board. Each state says what it means and what to do next: no truck → add one; nothing fits → post the truck;
// a plan → open it on the board.
import { carrierFleetPlan, myAvailabilityTrucks, myTruckPostings } from '../shared/api.js';

const IC = {
  pin: 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8z',
  truck: 'M3 7h13v10H3zM16 10h3l2 3v4h-5M6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z',
  chart: 'M3 3v18h18M7 15l3-4 3 2 4-6',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15',
  zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  check: 'M5 12l5 5 9-10',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
};
const svg = (n, s, sw) => '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + IC[n] + '"/></svg>';
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (n) => '$' + Number(n || 0).toLocaleString('en-US');
const pl = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));

const head = (ic, eyebrow, title, pill) => '<div class="cp-fl-head"><span class="cp-fl-head-ic blue">' + svg(ic, 21, 2.1) + '</span><div><div class="cp-fl-eyebrow cp-fp-eyebrow">' + eyebrow + '</div><div class="cp-fl-title">' + esc(title) + '</div></div>' + (pill ? '<span class="cp-fl-count on">' + esc(pill) + '</span>' : '') + '</div>';
const tile = (n, label, cls) => '<div class="cp-fl-tile' + (cls ? ' ' + cls : '') + '"><b>' + esc(n) + '</b><span>' + esc(label) + '</span></div>';
const HOW = '<div class="cp-fp-how"><div class="cp-fp-how-t">How the plan picks a load</div>'
  + [['truck', 'The truck’s equipment fits the load'], ['chart', 'Best $/mile after the deadhead from that truck’s last drop'], ['refresh', 'A reload is lined up after the delivery']]
    .map((r) => '<div class="cp-fp-how-r"><span>' + svg(r[0], 14, 2) + '</span>' + r[1] + '</div>').join('') + '</div>';

export async function renderAssignOptimizer(host, opts) {
  opts = opts || {};
  host.classList.add('cp-fp');
  host.innerHTML = head('pin', 'FLEET PLAN', 'Building your plan…') + '<p class="cp-fl-sub">Checking the live board against each of your trucks.</p>';

  let d; try { d = await carrierFleetPlan(); }
  catch (e) { host.innerHTML = head('pin', 'FLEET PLAN', 'Plan not available right now') + '<p class="cp-fl-sub">' + esc((e && e.message) || 'Could not build the plan.') + '</p>'; return; }
  const k = (d && d.kpis) || {};
  const plan = (d && d.plan) || [];
  const T = +k.trucks || 0, busy = +k.busy || 0, free = Math.max(T - busy, 0);
  const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'cp-btn cp-fp-cta'; b.textContent = label; b.onclick = fn; host.appendChild(b); };

  // 1) no truck yet — the plan has nothing to work with
  if (!T && !plan.length) {
    host.innerHTML = head('pin', 'FLEET PLAN', 'Add a truck to get a plan')
      + '<p class="cp-fl-sub">The plan matches live loads to each of your trucks, so it needs at least one truck to work with.</p>' + HOW;
    if (opts.addTruck) btn('+ Add truck', opts.addTruck);
    return;
  }
  // 2) trucks, but nothing on the board fits right now. bl_disp_0721 (owner, 17 Dec 2026): the button follows what is
  //    already posted — none / some / all of the free trucks. Native twin: FleetPlan in mobile/src/screens/fleet.tsx.
  if (!plan.length) {
    let at = null, ps = [];
    try { [at, ps] = await Promise.all([myAvailabilityTrucks().catch(() => null), myTruckPostings().catch(() => [])]); } catch (_) {}
    ps = Array.isArray(ps) ? ps : ((ps && ps.rows) || []);
    const liveOf = (tid) => ps.filter((r) => r.truck_id === tid && r.status === 'active' && r.is_live).sort((a, b) => String(b.last_confirmed_at || '').localeCompare(String(a.last_confirmed_at || '')))[0] || null;
    const freeT = ((at && at.trucks) || []).filter((t) => !t.trip && !t.paused);
    const liveT = freeT.map((t) => liveOf(t.id)).filter(Boolean);
    const restT = freeT.filter((t) => !liveOf(t.id));
    const known = freeT.length > 0, allLive = known && !restT.length, someLive = known && liveT.length > 0 && restT.length > 0;
    const place = (r) => [r.origin_city, r.origin_state].filter(Boolean).join(', ') || r.origin || '—';
    host.innerHTML = head('pin', 'FLEET PLAN', !free ? 'Every truck is on a load' : allLive ? 'Posted — waiting for a match' : 'No matching loads right now')
      + '<p class="cp-fl-sub">' + (!free
        ? (T === 1 ? 'Your truck is' : 'All ' + T + ' trucks are') + ' busy. The next plan shows here as soon as one comes free.'
        : allLive ? (liveT.length === 1 ? 'Your truck has availability posted' : 'Every free truck has availability posted') + ' and nothing on the board fits yet. Your dispatcher is on it, and you get an alert the moment a load matches.'
        : someLive ? liveT.length + ' of ' + freeT.length + ' free trucks have availability posted. Post the other' + (restT.length === 1 ? ' one' : 's') + ' so your dispatcher works ' + (restT.length === 1 ? 'it' : 'them') + ' too.'
        : pl(free, 'truck is', 'trucks are') + ' free and none has availability posted. Your dispatcher only works trucks with availability posted — post where each will be empty.') + '</p>'
      + '<div class="cp-fl-tiles">' + (allLive || someLive
        ? tile(T, 'Trucks') + tile(liveT.length, 'Posted', 'ok') + (someLive ? tile(restT.length, 'Not posted') : tile(busy, 'On loads'))
        : tile(T, 'Trucks') + tile(busy, 'On loads') + tile(free, 'Free', free ? 'ok' : '')) + '</div>'
      + liveT.map((r) => '<div class="cp-fp-live">' + svg('check', 15, 2.4) + '<span><b>' + esc(r.unit_no || 'Truck') + '</b> live in ' + esc(place(r)) + (r.hours_left != null ? ' · ' + Math.max(0, Math.round(+r.hours_left)) + ' h left' : '') + '</span></div>').join('')
      + HOW;
    // bl_comp_0723: insured trucks that are not in Fleet yet — same block as the Dashboard (opts.coiMore renders it)
    const coiTail = () => { if (opts.coiMore && at) { const b = opts.coiMore(at); if (b) host.appendChild(b); } };
    if (!free || !opts.postTruck) { coiTail(); return; }
    if (allLive) {
      const two = document.createElement('div'); two.className = 'cp-fp-two';
      const b1 = document.createElement('button'); b1.type = 'button'; b1.className = 'cp-btn ghost'; b1.innerHTML = svg('truck', 16, 2) + '<span>' + (liveT.length === 1 ? 'Open post' : 'Open posts') + '</span>'; b1.onclick = () => opts.postTruck(); two.appendChild(b1);
      if (liveT.length === 1 && opts.editPost) { const b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'cp-btn ghost'; b2.innerHTML = svg('pen', 16, 2) + '<span>Edit post</span>'; b2.onclick = () => opts.editPost(liveT[0]); two.appendChild(b2); }
      host.appendChild(two);
    } else if (someLive) btn(restT.length === 1 ? 'Post availability · ' + (restT[0].unit_no || 'truck') : 'Post availability · ' + restT.length + ' other trucks', () => opts.postTruck(restT.length === 1 ? restT[0].id : null));
    else btn(free > 1 ? 'Post availability · ' + free + ' trucks' : 'Post your availability', () => opts.postTruck());
    coiTail();
    return;
  }
  // 3) a plan
  const planned = +k.planned || plan.length, idle = +k.idle_after_plan || 0;
  let html = head('pin', 'FLEET PLAN', pl(planned, 'load') + ' planned · ' + money(k.planned_revenue), T ? planned + ' of ' + T : '')
    + '<p class="cp-fl-sub">The best fit on the live board for each free truck, with the reload after it. Booking happens on the board.</p>'
    + '<div class="cp-fl-tiles">' + tile(planned, 'Planned', 'ok') + tile(idle, 'Still idle') + (k.deadhead_pct != null ? tile(k.deadhead_pct + '%', 'Deadhead') : tile(busy, 'On loads')) + '</div>'
    + '<div class="cp-fp-list">';
  plan.forEach((a, i) => {
    const chips = [];
    if (a.rpm != null) chips.push(['$' + a.rpm + '/mi', 'ok']);
    if (a.deadhead_mi != null) chips.push([a.deadhead_mi + ' mi deadhead', '']);
    if (a.lane_trips > 0) chips.push(['Ran this lane ' + a.lane_trips + '×', '']);
    if (a.pickup_date) { const dt = new Date(String(a.pickup_date).slice(0, 10) + 'T12:00:00'); chips.push(['Pickup ' + (isNaN(dt) ? a.pickup_date : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })), '']); }
    html += '<div class="cp-fp-item">'
      + '<div class="cp-fp-top"><span class="cp-fp-trk">' + svg('truck', 15, 2) + '</span><div class="cp-fp-who"><b>' + esc(a.truck || 'Truck') + '</b><span>' + esc([a.equipment, a.from_city ? 'from ' + a.from_city : ''].filter(Boolean).join(' · ') || '—') + '</span></div><span class="cp-fp-pill">PLANNED</span></div>'
      + '<div class="cp-fp-lane">' + esc(a.lane) + '</div>'
      + (chips.length ? '<div class="cp-fp-chips">' + chips.map((c) => '<span class="' + c[1] + '">' + esc(c[0]) + '</span>').join('') + '</div>' : '')
      + '<div class="cp-fp-pay"><div><b>' + money(a.rate) + '</b>' + (a.miles ? '<span>' + Number(a.miles).toLocaleString('en-US') + ' mi</span>' : '') + '</div><button type="button" class="cp-fp-open" data-i="' + i + '">Open on board →</button></div>'
      + (a.reload && a.reload.lane ? '<div class="cp-fp-reload"><span>' + svg('refresh', 14, 2.2) + '</span><div><b>Then reload</b> ' + esc(a.reload.lane) + ' · <b class="ok">' + money(a.reload.rate) + '</b>'
        + (a.reload.rpm != null ? ' · $' + a.reload.rpm + '/mi' : '') + (a.reload.deadhead_mi != null ? ' · ' + a.reload.deadhead_mi + ' mi from your delivery' : '') + '</div></div>' : '')
      + '</div>';
  });
  html += '</div><div class="cp-fl-fine cp-fp-fine">Read-only plan. First acceptance on the board wins, and the plan is rebuilt on every visit as the board moves.</div>';
  host.innerHTML = html;
  host.querySelectorAll('.cp-fp-open').forEach((b) => { b.onclick = () => { const a = plan[+b.getAttribute('data-i')]; if (opts.goBoard) opts.goBoard(a && a.load_id); else location.hash = '#loads'; }; });
  if (opts.coiMore) { try { const at = await myAvailabilityTrucks(); const b = opts.coiMore(at); if (b) host.appendChild(b); } catch (_) {} }   // bl_comp_0723
}

// Fleet optimization — real per-truck utilization + top lanes from delivered trips (carrier_fleet_optimization).
export function renderFleetOptimization(host, d) {
  host.classList.add('cp-fp');
  const tr = (d && d.trucks) || [], ln = (d && d.top_lanes) || [], days = (d && d.window_days) || 90;
  if (!d) { host.innerHTML = head('chart', 'FLEET OPTIMIZATION · LAST ' + days + ' DAYS', 'Loading…'); return; }
  if (!tr.length) {
    host.innerHTML = head('chart', 'FLEET OPTIMIZATION · LAST ' + days + ' DAYS', 'No delivered trips yet')
      + '<p class="cp-fl-sub">After your first deliveries this card shows, from your real trips:</p>'
      + '<div class="cp-fp-how">' + [['truck', 'Which truck earns the most, and its $/mile'], ['clock', 'How many days each truck worked and how many it sat'], ['pin', 'The lanes that pay you best']]
        .map((r) => '<div class="cp-fp-how-r"><span>' + svg(r[0], 14, 2) + '</span>' + r[1] + '</div>').join('') + '</div>';
    return;
  }
  const total = tr.reduce((s, t) => s + (+t.revenue || 0), 0);
  let html = head('chart', 'FLEET OPTIMIZATION · LAST ' + days + ' DAYS', money(total) + ' from ' + pl(tr.reduce((s, t) => s + (+t.trips || 0), 0), 'delivered trip'))
    + '<p class="cp-fl-sub">Which trucks earn and which sit, and the lanes that pay you best. Set the truck on every trip to sharpen this.</p><div class="cp-fp-list">';
  tr.forEach((t) => {
    const pct = Math.max(0, Math.min(100, Math.round(((+t.active_days || 0) / days) * 100)));
    html += '<div class="cp-fp-item"><div class="cp-fp-top"><span class="cp-fp-trk">' + svg('truck', 15, 2) + '</span><div class="cp-fp-who"><b>' + esc(t.truck) + '</b><span>' + pl(+t.trips || 0, 'trip') + ' · ' + Number(t.miles || 0).toLocaleString('en-US') + ' mi</span></div>'
      + '<div class="cp-fp-rev"><b>' + money(t.revenue || 0) + '</b>' + (t.rpm != null ? '<span>$' + t.rpm + '/mi</span>' : '') + '</div></div>'
      + '<div class="cp-fp-bar"><i style="width:' + pct + '%"></i></div><div class="cp-fp-barl"><span>Worked ' + (+t.active_days || 0) + ' of ' + days + ' days</span><span>' + pct + '% in use</span></div></div>';
  });
  html += '</div>';
  if (ln.length) {
    html += '<div class="cp-fp-how"><div class="cp-fp-how-t">Your best lanes</div>' + ln.map((l) => '<div class="cp-fp-lane-r"><div><b>' + esc(l.lane) + '</b><span>' + pl(+l.trips || 0, 'trip') + (l.rpm != null ? ' · $' + l.rpm + '/mi' : '') + '</span></div><b class="ok">' + money(l.revenue || 0) + '</b></div>').join('') + '</div>';
  }
  host.innerHTML = html;
}
