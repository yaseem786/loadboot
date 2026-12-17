// Daily truck availability — owner rule 5 Sep 2026.
//
// One card, three places (Dashboard, Load Board, and the posting form's footer) that always says the
// same thing: LoadBoot's dedicated dispatcher works a carrier's loads ONLY while at least one
// availability post was confirmed in the last 24 hours. A post is either "my truck is empty at X"
// or "I'm booked, I deliver at X on <date> and need a backhaul toward Y". Posts go stale daily.
//
// Additive module. It receives the portal's own h() so it renders in the portal's theme, and it
// never talks to the backend itself — the caller passes the status object from
// cc_my_availability_status() and the callbacks. Nothing here can break booking/settlement engines.

export const AVAIL_RULE = 'Your dedicated LoadBoot dispatcher works your loads only while an availability post is confirmed within the last 24 hours. Posts expire daily — confirm every morning, or post the backhaul the moment you are booked.';

export function fleetGap(status) {
  const s = status || {};
  if (s.has_truck === false && s.has_driver === false) return 'truck and driver';
  if (s.has_truck === false) return 'truck';
  if (s.has_driver === false) return 'driver';
  return null;
}

function agoText(hours) {
  if (hours == null) return '';
  if (hours < 1) return 'just now';
  if (hours < 24) return hours + 'h ago';
  const d = Math.floor(hours / 24);
  return d + ' day' + (d === 1 ? '' : 's') + ' ago';
}

// Route the carrier to the exact missing Fleet step. #fleet/add-truck and #fleet/add-driver are
// existing deep links (LB_DEEP in app.js) that open the matching form on arrival.
export function goFleet(which) {
  try { location.hash = which === 'driver' ? '#fleet/add-driver' : '#fleet/add-truck'; } catch (_) {}
}

// The carrier has finished the onboarding steps: submitted for review, approved, or documents verified.
export function onboardingDone(ov) {
  const st = String((ov && ov.onboarding_stage) || '').toLowerCase();
  return !!(ov && ov.compliance_ok) || ['submitted', 'docs_review', 'in_review', 'review', 'compliance_check', 'changes_requested', 'approved', 'active', 'completed'].indexOf(st) >= 0;
}

// ---------------------------------------------------------------------------------------------
// bl_disp_0720 (owner plan 17 Dec 2026, preview approved "Plan bana do"): WHICH card, and when a ✕ is allowed.
// availPlan() is the one rule book; mobile/src/screens/dash/availability.tsx carries a line-for-line copy.
//   hold  bookings on hold (health_gate)            → hold card, no ✕
//   H1    no truck / no driver                      → Setup needed, no ✕
//   H4    a post is 24h+ unconfirmed, or 20h+ old   → Confirm today, no ✕
//   H7    a truck is on a load with no backhaul     → ✕ for that trip (Dashboard only)
//   H6    the carrier switched the truck(s) off     → ✕ for 7 days (Dashboard only)
//   H5    nothing posted                            → no ✕, "Not working today" hides it until tomorrow
//   HA    insurance lists TRUCK VINs not in Fleet   → ✕ 7 days (Dashboard only); undecided VINs: truck or trailer? (bl_comp_0723)
//   H3    some trucks posted, some not              → ✕ until tomorrow; per truck Post / Not today
//   H2    every truck posted                        → ✕ until the posted set changes (Dashboard only)
// A driver login never sees the card. at = cc_my_availability_trucks(); without it the card falls back to counts.
// ---------------------------------------------------------------------------------------------
export const AVAIL_DISMISS_KEY = 'lb:avail:x';
const DAY_MS = 86400000;
export function availDayKey(now) { const d = new Date(now); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function availEndOfDay(now) { const d = new Date(now); d.setHours(24, 0, 0, 0); return d.getTime(); }
function shortDay(d) { try { return new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (_) { return ''; } }
function cityOf(dest) { return String(dest || '').split(',')[0].trim(); }

export function availPlan(s, at, dism, variant, now) {
  s = s || {}; dism = dism || {}; now = now || Date.now();
  const board = variant === 'board';
  const today = availDayKey(now);
  const off = (k) => Number(dism[k] || 0) > now;
  if (at && at.role === 'driver') return null;
  if (at && at.hold) {
    return { kind: 'hold', tone: 'danger', label: 'Account Health · on hold', title: at.hold.title || 'New bookings are on hold',
      body: 'New bookings are on hold, so your dispatcher is paused. Open Account Health to see why and what clears it. Loads already in transit go on.',
      actions: [{ t: 'Open Account Health', a: 'health' }] };
  }
  const gap = fleetGap(s);
  if (gap) {
    return { kind: 'setup', tone: 'orange', label: 'Setup needed', title: 'Post your availability — add your ' + gap + ' first',
      body: 'We post trucks, not accounts. Add at least one truck and one driver under Fleet, then post where the truck is today.',
      actions: [s.has_truck === false ? { t: '+ Add truck', a: 'add-truck' } : null,
                s.has_driver === false ? { t: '+ Add driver', a: 'add-driver', ghost: s.has_truck === false } : null].filter(Boolean) };
  }
  const trucks = (at && Array.isArray(at.trucks)) ? at.trucks : [];
  const live = Number(s.live || 0), fresh = Number(s.fresh || 0), paused = Number(s.paused || 0);
  const hrs = s.hours_since_confirm;
  const posted = trucks.filter((t) => t.posted);
  const oldest = posted.reduce((m, t) => Math.max(m, Number(t.confirmed_h || 0)), -1);
  if ((live > 0 && fresh === 0) || (fresh > 0 && (posted.length ? oldest >= 20 : (hrs != null && hrs >= 20)))) {
    const h4 = fresh > 0 ? (posted.length ? oldest : hrs) : hrs;
    return { kind: 'confirm', tone: 'gold', label: 'Confirm today',
      title: fresh > 0 ? 'Your post expires in ' + Math.max(1, 24 - h4) + 'h — still right?' : 'Your post is ' + (h4 != null ? h4 + ' hours' : 'a day') + ' old — still right?',
      body: fresh > 0 ? 'Confirm now so your dedicated dispatcher keeps working your loads. One tap if the truck is still there; update it if it moved.'
                      : 'Until you confirm, your dedicated dispatcher is paused on your loads. One tap if the truck is still there; update it if it moved.',
      actions: [{ t: '✓ Still available today', a: 'confirm' }, { t: 'Truck moved — update', a: 'post-empty', ghost: true }],
      rule: 'Posts expire 24 hours after you last confirm them.' };
  }
  if (!board) {
    const onLoad = trucks.find((t) => t.trip && !t.backhaul_posted && !off('h7:' + t.trip.id));
    if (onLoad) {
      const c = cityOf(onLoad.trip.destination);
      return { kind: 'backhaul', tone: 'blue', label: 'On a load' + (onLoad.unit_no ? ' · ' + onLoad.unit_no : ''),
        title: 'Delivering in ' + (onLoad.trip.destination || 'your drop city') + (onLoad.trip.delivery_date ? ' on ' + shortDay(onLoad.trip.delivery_date) : '') + '?',
        body: 'Post the backhaul now so your dispatcher can line up the load back before you unload. Empty miles cost you money.',
        actions: [{ t: 'Post backhaul' + (c ? ' from ' + c : ''), a: 'post-backhaul' }],
        close: { keys: ['h7:' + onLoad.trip.id], until: now + 60 * DAY_MS } };
    }
  }
  if (fresh === 0) {
    if (paused > 0 && live === 0) {
      if (board || off('h6')) return null;
      return { kind: 'off', tone: 'grey', label: 'You marked it not available', title: paused + ' truck' + (paused === 1 ? '' : 's') + ' switched off — dispatcher stopped',
        body: 'Nothing is being sourced for you right now, by your own choice. When the truck frees up, tap Available: everything you posted last time comes back, and you only enter today’s dates.',
        actions: [{ t: 'Available again', a: 'reactivate' }], close: { keys: ['h6'], until: now + 7 * DAY_MS } };
    }
    if (trucks.length && trucks.every((t) => t.trip)) return null;   // every truck is on a load: H7 (or nothing) is the right card
    if (off('h5:' + today)) return null;
    return { kind: 'paused', tone: 'orange', label: 'Dispatcher paused', title: 'No availability posted today',
      body: 'Your dedicated dispatcher is not working your loads right now — we only source for trucks we know are free. Tell us where the truck is (30 seconds), or where it delivers if you are booked and need a backhaul.',
      actions: [{ t: '+ Post availability', a: 'post-empty' }, { t: 'Booked — need a backhaul', a: 'post-backhaul', ghost: true }],
      link: { t: 'Not working today →', keys: ['h5:' + today], until: availEndOfDay(now) },
      rule: 'Your dispatcher works only trucks posted in the last 24 hours.' };
  }
  if (!board) {
    // bl_comp_0723: only TRUCKS on the insurance are asked to be added. A VIN nobody has decided yet gets one question
    // (truck or trailer?), answered on the server (carrier_coi_vin_kind) so every phone, the website and CC see it.
    // Trailers never come here (the server leaves them out). ✕ hides the card for 7 days on this device only.
    const extra = coiMore(at).filter((v) => !off('ha:' + v.vin));
    if (extra.length) {
      const keys = extra.map((v) => 'ha:' + v.vin);
      return Object.assign({ kind: 'insurance', tone: 'green', label: 'Insurance verified' }, coiMoreText(extra),
        { rows: extra.map(coiRow), actions: [], close: { keys, until: now + 7 * DAY_MS } });
    }
  }
  const unposted = (at && !(Number(at.unlinked_fresh || 0) > 0))
    ? trucks.filter((t) => !t.posted && !t.paused && !t.trip && !off('nt:' + t.id + ':' + today)) : [];
  if (unposted.length && !off('h3:' + today)) {
    const total = trucks.filter((t) => !t.paused).length;
    const names = posted.map((t) => t.unit_no).filter(Boolean);
    if (board) {
      return { kind: 'some', tone: 'green', label: 'Dispatcher working · ' + posted.length + ' of ' + total + ' trucks',
        title: unposted.length + ' truck' + (unposted.length === 1 ? '' : 's') + ' with no availability today', body: '',
        actions: [{ t: 'Post your availability', a: 'post-empty' }], close: { keys: ['h3:' + today], until: availEndOfDay(now) } };
    }
    return { kind: 'some', tone: 'green', label: 'Dispatcher working · ' + posted.length + ' of ' + total + ' trucks',
      title: names.length ? 'Availability posted only for ' + names.join(', ') : 'Availability posted for ' + posted.length + ' truck' + (posted.length === 1 ? '' : 's'),
      body: 'Your dispatcher is sourcing loads for ' + (names.length ? names.join(', ') : 'your posted trucks') + ' only. A truck with no availability posted gets no loads today.',
      sub: 'No availability today',
      rows: unposted.map((t) => ({ t: t.unit_no || 'Truck', s: t.equipment || '',
        btns: [{ t: 'Post availability', a: 'post-truck', truck: t.id, primary: true }, { t: 'Not today', a: 'dismiss', keys: ['nt:' + t.id + ':' + today], until: availEndOfDay(now) }] })),
      actions: [{ t: 'Booked — post backhaul', a: 'post-backhaul', ghost: true }],
      close: { keys: ['h3:' + today], until: availEndOfDay(now) } };
  }
  if (board) return null;
  const sig = 'h2:' + (posted.length ? posted.map((t) => t.id).sort().join(',') : String(fresh));
  if (off(sig)) return null;
  const names2 = posted.map((t) => t.unit_no).filter(Boolean);
  let body2 = 'Your dispatcher is sourcing loads for ' + (names2.length ? names2.join(', ') : 'your truck') + ' right now. The post expires ' + (hrs != null ? 'in ' + Math.max(0, 24 - hrs) + 'h' : 'in 24h') + ' — confirm again tomorrow morning.';
  if (paused > 0) body2 += ' ' + paused + ' other truck' + (paused === 1 ? ' is' : 's are') + ' switched off.';
  return { kind: 'working', tone: 'green', label: 'Dispatcher working your loads',
    title: 'Availability live · ' + fresh + ' truck' + (fresh === 1 ? '' : 's') + ' · confirmed ' + agoText(hrs), body: body2,
    actions: [{ t: 'Booked — post backhaul', a: 'post-backhaul' }, { t: 'Edit this post', a: 'edit', ghost: true }],
    rule: 'full', close: { keys: [sig], until: now + 365 * DAY_MS } };
}

// ---------------------------------------------------------------------------------------------
// bl_comp_0723 — "your insurance lists N more trucks". The same words and buttons on the Dashboard card, the
// "All availability live" sheet and the Fleet plan (native twin in mobile/src/screens/dash/availability.tsx).
//   kind 'truck' → Add truck (VIN filled in) · kind null → "Truck · add it" / "Trailer" · trailers: never shown
// ---------------------------------------------------------------------------------------------
export function coiMore(at) {
  return ((at && at.coi_extra) || []).filter((v) => v && v.vin && v.kind !== 'trailer');
}
export function coiMoreText(extra) {
  const n = extra.length, one = n === 1, ask = extra.some((v) => !v.kind);
  return ask
    ? { title: 'Your insurance lists ' + n + ' more vehicle' + (one ? '' : 's'),
        body: 'Covered but not in your Fleet yet. Tell us what ' + (one ? 'it is' : 'each one is') + ': a truck is added with its VIN filled in; a trailer is just noted, nothing else to do.' }
    : { title: 'Your insurance lists ' + n + ' more truck' + (one ? '' : 's'),
        body: (one ? 'It is' : 'They are') + ' covered but not in your Fleet yet, so ' + (one ? 'it' : 'they') + ' cannot be posted. Add ' + (one ? 'it' : 'the ones you run on LoadBoot') + ' — the VIN is filled in for you.' };
}
export function coiRow(v) {
  return { t: v.vin, d: v.label ? v.label + (v.kind === 'truck' ? ' · truck' : ' · truck or trailer?') : v.descr || (v.kind ? '' : 'Truck or trailer?'),
    btns: v.kind === 'truck' ? [{ t: 'Add truck', a: 'add-vin', vin: v.vin, primary: true }]
      : [{ t: 'Truck · add it', a: 'vin-truck', vin: v.vin, primary: true }, { t: 'It’s a trailer', a: 'vin-trailer', vin: v.vin }] };
}
// The two answers. onVinKind(vin, kind) saves on the server (and shows its own error); then a truck opens Add truck.
export async function coiAnswer(b, opts, after) {
  const k = b.a === 'vin-trailer' ? 'trailer' : 'truck';
  if (opts.onVinKind) { try { await opts.onVinKind(b.vin, k); } catch (_) { return; } }
  if (k === 'truck') { if (opts.onAddVin) opts.onAddVin(b.vin); else goFleet('truck'); }
  if (after) after(b.vin, k);
}
// A compact block for the live sheet and the Fleet plan. opts: { onAddVin, onVinKind }. null when there is nothing to ask.
export function renderCoiMore(h, at, opts) {
  at = at || {}; opts = opts || {};
  const box = h('div');
  const draw = () => {
    box.innerHTML = '';
    const extra = coiMore(at);
    if (!extra.length) { box.style.display = 'none'; return; }
    box.style.display = '';
    const tx = coiMoreText(extra);
    box.appendChild(h('div', { 'data-lb': 'coi-more', style: 'margin-top:12px;border:1px solid rgba(74,222,128,.35);border-left:4px solid var(--lbc-x-ok,#4ade80);background:rgba(74,222,128,.07);border-radius:14px;padding:12px' }, [
      h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:800;letter-spacing:.02em;text-transform:uppercase;font-size:.72rem;margin:0' }, 'Insurance verified'),
      h('div', { class: 'cp-row-t', style: 'margin-top:2px' }, tx.title),
      h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.5' }, tx.body),
      h('div', { style: 'display:flex;flex-direction:column;gap:8px;margin-top:10px' }, extra.map(coiRow).map((r) =>
        h('div', { class: 'cp-av-row', style: 'border:1px solid rgba(148,163,184,.22);border-radius:12px;padding:10px;background:rgba(255,255,255,.55)' }, [
          h('b', { class: 'cp-row-t', style: 'font-size:.9rem;white-space:nowrap' }, r.t),
          r.d ? h('div', { class: 'cp-row-s', style: 'font-size:.8rem;margin:2px 0 0' }, r.d) : null,
          h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, r.btns.map((b) => h('button', { type: 'button', class: 'cp-btn cp-btn-sm' + (b.primary ? '' : ' ghost'),
            style: 'flex:' + (b.primary ? '1.4' : '1') + ' 1 0;min-width:0;min-height:38px;padding:0 10px;font-size:.84rem;display:flex;align-items:center;justify-content:center;white-space:nowrap',
            onClick: () => (b.a === 'add-vin' ? (opts.onAddVin ? opts.onAddVin(b.vin) : goFleet('truck'))
              : coiAnswer(b, opts, (vin, k) => { const v = (at.coi_extra || []).find((x) => x.vin === vin); if (v) v.kind = k; draw(); })) }, b.t))),
        ]))),
    ]));
  };
  draw();
  return box;
}

export function availReadDismiss() { try { return JSON.parse(localStorage.getItem(AVAIL_DISMISS_KEY) || '{}') || {}; } catch (_) { return {}; } }
export function availSaveDismiss(keys, until) {
  const d = availReadDismiss(); const now = Date.now();
  Object.keys(d).forEach((k) => { if (!(Number(d[k]) > now)) delete d[k]; });   // drop what has run out
  (keys || []).forEach((k) => { d[k] = until; });
  try { localStorage.setItem(AVAIL_DISMISS_KEY, JSON.stringify(d)); } catch (_) {}
  // bl_disp_0726: the account remembers it too, so the website and every phone agree
  if ((keys || []).length) import('../shared/api.js').then((m) => m.carrierAvailDismiss(keys, until)).catch(() => {});
}
// the device's hidden keys merged with the account's (cc_my_availability_status().dismiss); the later "until" wins
export function availMergeDismiss(local, server) {
  const d = Object.assign({}, local || {});
  Object.keys(server || {}).forEach((k) => { const v = Number(server[k]); if (!(Number(d[k]) >= v)) d[k] = v; });
  return d;
}

// opts: { h, status, trucks (cc_my_availability_trucks), variant: 'dashboard'|'board', onboardingDone,
//         onPost(kind, truckId?), onConfirm(), onReactivate(), onEdit(), onAddVin(vin), onVinKind(vin, kind), onHealth() }
export function renderAvailabilityCard(host, opts) {
  const h = opts.h; const variant = opts.variant || 'dashboard';
  host.innerHTML = '';
  const plan = availPlan(opts.status, opts.trucks, availMergeDismiss(availReadDismiss(), opts.status && opts.status.dismiss), variant, Date.now());
  if (!plan) return null;
  // "Setup needed" (no truck / no driver yet) waits until the onboarding steps are done: one thing at a time.
  if (plan.kind === 'setup' && opts.onboardingDone === false) return null;
  const redraw = () => renderAvailabilityCard(host, opts);
  const hide = (keys, until) => { availSaveDismiss(keys, until); redraw(); };
  const TONES = {
    green: ['var(--lbc-x-ok,#4ade80)', 'rgba(74,222,128,.07)'], gold: ['var(--lbc-x-gold,#fbbf24)', 'rgba(251,191,36,.08)'],
    orange: ['#FC5305', 'rgba(252,83,5,.08)'], grey: ['var(--lbc-x-ink3,#94a3b8)', 'rgba(148,163,184,.08)'],
    blue: ['var(--lbc-x-link,#38bdf8)', 'rgba(56,189,248,.08)'], danger: ['var(--lbc-x-danger,#f87171)', 'rgba(248,113,113,.07)'],
  };
  const [c, bg] = TONES[plan.tone] || TONES.green;
  const run = (b) => {
    if (b.a === 'post-empty') opts.onPost && opts.onPost('empty');
    else if (b.a === 'post-backhaul') opts.onPost && opts.onPost('backhaul');
    else if (b.a === 'post-truck') opts.onPost && opts.onPost('empty', b.truck);
    else if (b.a === 'confirm') opts.onConfirm && opts.onConfirm();
    else if (b.a === 'reactivate') (opts.onReactivate ? opts.onReactivate() : (opts.onPost && opts.onPost('empty')));
    else if (b.a === 'edit') (opts.onEdit ? opts.onEdit() : (opts.onPost && opts.onPost('empty')));
    else if (b.a === 'add-truck') goFleet('truck');
    else if (b.a === 'add-driver') goFleet('driver');
    else if (b.a === 'add-vin') opts.onAddVin ? opts.onAddVin(b.vin) : goFleet('truck');
    else if (b.a === 'vin-truck' || b.a === 'vin-trailer') coiAnswer(b, opts, (vin, k) => {   // bl_comp_0723
      const v = ((opts.trucks && opts.trucks.coi_extra) || []).find((x) => x.vin === vin); if (v) v.kind = k; redraw(); });
    else if (b.a === 'health') opts.onHealth && opts.onHealth();
    else if (b.a === 'dismiss') hide(b.keys, b.until);
  };
  const btn = (b) => h('button', { class: 'cp-btn cp-btn-sm' + (b.ghost ? ' ghost' : ''), 'data-lb': b.a === 'post-empty' ? 'avail-post' : null, onClick: () => run(b) }, b.t);
  // one row per truck: name on top, then the two buttons side by side at equal height (owner, 17 Dec 2026: everything aligned)
  const rows = (plan.rows || []).length ? h('div', { style: 'display:flex;flex-direction:column;gap:8px;margin-top:10px' }, plan.rows.map((r) =>
    h('div', { class: 'cp-av-row', style: 'border:1px solid rgba(148,163,184,.22);border-radius:12px;padding:10px;background:rgba(255,255,255,.55)' }, [
      h('div', { style: 'display:flex;align-items:baseline;gap:6px;min-width:0' }, [h('b', { class: 'cp-row-t', style: 'font-size:.9rem;white-space:nowrap' }, r.t), r.s ? h('span', { class: 'cp-row-s', style: 'font-size:.78rem;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, '· ' + r.s) : null]),
      r.d ? h('div', { class: 'cp-row-s', style: 'font-size:.8rem;margin:2px 0 0' }, r.d) : null,   // bl_comp_0723: what the vehicle is, on its own line
      h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, r.btns.map((b) => h('button', { class: 'cp-btn cp-btn-sm' + (b.primary ? '' : ' ghost'),
        style: 'flex:' + (b.primary ? '1.4' : '1') + ' 1 0;min-width:0;min-height:38px;padding:0 10px;font-size:.84rem;display:flex;align-items:center;justify-content:center;white-space:nowrap', onClick: () => run(b) }, b.t))),
    ]))) : null;
  const card = h('div', { class: 'cp-card', 'data-lb': 'avail-card', style: 'position:relative;border-left:4px solid ' + c + ';background:' + bg + (variant === 'board' ? ';margin-bottom:12px' : '') }, [
    plan.close ? h('button', { type: 'button', 'aria-label': 'Hide', title: 'Hide', onClick: () => hide(plan.close.keys, plan.close.until),
      style: 'position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;border:0;background:rgba(148,163,184,.16);color:var(--lbc-x-ink2,#cbd5e1);font-weight:800;cursor:pointer;line-height:30px;padding:0' }, '✕') : null,
    h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap' }, [
      h('div', { style: 'min-width:min(100%,260px);flex:1 1 260px;' + (plan.close ? 'padding-right:30px' : '') }, [   // 23 Sep 2026: real minimum so the buttons wrap under the text on phones instead of crushing it
        h('div', { class: 'cp-row-s', style: 'color:' + c + ';font-weight:800;letter-spacing:.02em;text-transform:uppercase;font-size:.72rem' }, plan.label),
        h('div', { class: 'cp-row-t', style: 'margin-top:2px' }, plan.title),
        plan.body ? h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.5' }, plan.body) : null,
        plan.sub ? h('div', { class: 'cp-row-s', style: 'margin-top:10px;font-weight:800' }, plan.sub) : null,
        rows,
      ]),
      (plan.actions || []).length || plan.link ? h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;flex:0 1 auto;max-width:100%' }, [
        ...(plan.actions || []).map(btn),
        plan.link ? h('button', { type: 'button', class: 'cp-btn cp-btn-sm ghost', style: 'border:0;background:none;color:var(--lbc-x-link,#38bdf8)', onClick: () => hide(plan.link.keys, plan.link.until) }, plan.link.t) : null,
      ]) : null,
    ]),
    plan.rule ? h('div', { class: 'cp-row-s', style: 'margin-top:10px;padding-top:8px;border-top:1px solid rgba(148,163,184,.18);font-size:.78rem;color:var(--lbc-x-ink3,#94a3b8);line-height:1.5' }, [
      h('span', { style: 'font-weight:800;color:var(--lbc-x-ink2,#cbd5e1)' }, plan.rule === 'full' ? 'The rule: ' : 'Rule: '), plan.rule === 'full' ? AVAIL_RULE : plan.rule,
    ]) : null,
  ]);
  host.appendChild(card);
  return card;
}

// Short line for the posting form footer and the per-post rows.
export function freshnessLine(h, p) {
  if (!p) return null;
  if (p.status === 'paused') return null;
  if (p.is_fresh) return h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:700;margin-top:2px' }, '● Confirmed ' + agoText(p.hours_since_confirm) + ' · dispatcher working it');
  if (p.is_live) return h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-gold,#fbbf24);font-weight:700;margin-top:2px' }, '◐ Not confirmed today (' + agoText(p.hours_since_confirm) + ') — dispatcher paused until you confirm');
  return null;
}

// ---------------------------------------------------------------------------------------------
// Place pickers (5 Sep 2026 v2): State → City dropdowns from the offline US_CITIES list, free-text
// "other city", optional ZIP. Returns { el, get(), set(v) }. get() → { city, state, zip, text }.
// ---------------------------------------------------------------------------------------------
export const US_STATES = [
  ['AL','Alabama'],['AK','Alaska'],['AZ','Arizona'],['AR','Arkansas'],['CA','California'],['CO','Colorado'],['CT','Connecticut'],
  ['DE','Delaware'],['DC','District of Columbia'],['FL','Florida'],['GA','Georgia'],['HI','Hawaii'],['ID','Idaho'],['IL','Illinois'],
  ['IN','Indiana'],['IA','Iowa'],['KS','Kansas'],['KY','Kentucky'],['LA','Louisiana'],['ME','Maine'],['MD','Maryland'],['MA','Massachusetts'],
  ['MI','Michigan'],['MN','Minnesota'],['MS','Mississippi'],['MO','Missouri'],['MT','Montana'],['NE','Nebraska'],['NV','Nevada'],
  ['NH','New Hampshire'],['NJ','New Jersey'],['NM','New Mexico'],['NY','New York'],['NC','North Carolina'],['ND','North Dakota'],['OH','Ohio'],
  ['OK','Oklahoma'],['OR','Oregon'],['PA','Pennsylvania'],['RI','Rhode Island'],['SC','South Carolina'],['SD','South Dakota'],['TN','Tennessee'],
  ['TX','Texas'],['UT','Utah'],['VT','Vermont'],['VA','Virginia'],['WA','Washington'],['WV','West Virginia'],['WI','Wisconsin'],['WY','Wyoming'],
];

function citiesIn(all, st) {
  const out = [];
  (all || []).forEach((c) => { const i = c.lastIndexOf(', '); if (i > 0 && c.slice(i + 2) === st) out.push(c.slice(0, i)); });
  return out;
}

// opts: { h, cities: US_CITIES, withZip: bool, value: {city,state,zip}, cityPlaceholder }
export function buildPlacePicker(opts) {
  const h = opts.h; const cities = opts.cities || [];
  const stSel = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'State…')].concat(US_STATES.map((s) => h('option', { value: s[0] }, s[0] + ' — ' + s[1]))));
  const citySel = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'Pick a state first')]);
  const cityTxt = h('input', { class: 'cp-in', placeholder: opts.cityPlaceholder || 'City name (e.g. Laredo)', style: 'display:none' });
  const zip = opts.withZip ? h('input', { class: 'cp-in', inputmode: 'numeric', maxlength: '5', placeholder: 'ZIP (optional, e.g. 75201) — exact deadhead' }) : null;
  const OTHER = '__other__';
  const fillCities = (st, keep) => {
    const list = citiesIn(cities, st);
    citySel.innerHTML = '';
    citySel.appendChild(h('option', { value: '' }, list.length ? 'City… (' + list.length + ' in ' + st + ')' : 'City…'));
    list.forEach((c) => citySel.appendChild(h('option', { value: c }, c)));
    citySel.appendChild(h('option', { value: OTHER }, 'Other city — type it'));
    if (keep && list.indexOf(keep) >= 0) { citySel.value = keep; cityTxt.style.display = 'none'; }
    else if (keep) { citySel.value = OTHER; cityTxt.value = keep; cityTxt.style.display = ''; }
    else { cityTxt.style.display = 'none'; cityTxt.value = ''; }
  };
  stSel.addEventListener('change', () => fillCities(stSel.value, null));
  citySel.addEventListener('change', () => { cityTxt.style.display = citySel.value === OTHER ? '' : 'none'; if (citySel.value === OTHER) cityTxt.focus(); });
  if (zip) zip.addEventListener('input', () => { zip.value = zip.value.replace(/\D/g, '').slice(0, 5); });
  const row = h('div', { class: 'cp-formrow2', style: 'grid-template-columns:1fr 1.4fr' }, [stSel, citySel]);
  const el = h('div', null, [row, cityTxt, zip].filter(Boolean));
  const api = {
    el,
    get() {
      const state = stSel.value || '';
      const city = (citySel.value === OTHER ? cityTxt.value : citySel.value || '').trim();
      const z = zip ? zip.value.trim() : '';
      return { city, state, zip: z, text: city && state ? city + ', ' + state : '' };
    },
    set(v) {
      v = v || {};
      let city = v.city || '', state = v.state || '';
      if ((!city || !state) && v.text) { const i = String(v.text).lastIndexOf(', '); if (i > 0) { city = city || v.text.slice(0, i); state = state || v.text.slice(i + 2).toUpperCase(); } }
      stSel.value = state || '';
      fillCities(state || '', city || null);
      if (zip) zip.value = v.zip || '';
    },
    focusState() { stSel.focus(); },
  };
  api.set(opts.value || {});
  return api;
}

// Destination: Anywhere | A state | A city. get() → text for dest_pref ('' = anywhere).
// opts: { h, cities, value: text, allowAnywhere: bool }
export function buildDestPicker(opts) {
  const h = opts.h;
  const mode = h('select', { class: 'cp-in' }, [
    opts.allowAnywhere !== false ? h('option', { value: 'any' }, 'Anywhere — best paying load wins') : null,
    h('option', { value: 'state' }, 'Toward a state (e.g. TX)'),
    h('option', { value: 'city' }, 'Toward a city (e.g. Dallas, TX)'),
  ].filter(Boolean));
  const stSel = h('select', { class: 'cp-in', style: 'display:none' }, [h('option', { value: '' }, 'State…')].concat(US_STATES.map((s) => h('option', { value: s[0] }, s[0] + ' — ' + s[1]))));
  const place = buildPlacePicker({ h, cities: opts.cities, withZip: false, cityPlaceholder: 'City you want to reload toward' });
  place.el.style.display = 'none';
  const paint = () => { stSel.style.display = mode.value === 'state' ? '' : 'none'; place.el.style.display = mode.value === 'city' ? '' : 'none'; };
  mode.addEventListener('change', paint);
  const el = h('div', null, [mode, stSel, place.el]);
  const api = {
    el,
    get() { if (mode.value === 'any') return ''; if (mode.value === 'state') return stSel.value || ''; const p = place.get(); return p.text || ''; },
    set(text) {
      text = (text || '').trim();
      if (!text) { mode.value = opts.allowAnywhere !== false ? 'any' : 'state'; stSel.value = ''; place.set({}); }
      else if (/^[A-Za-z]{2}$/.test(text)) { mode.value = 'state'; stSel.value = text.toUpperCase(); }
      else if (text.indexOf(',') > 0) { mode.value = 'city'; place.set({ text }); }
      else { mode.value = 'state'; const m = US_STATES.find((s) => s[1].toLowerCase() === text.toLowerCase()); stSel.value = m ? m[0] : ''; }
      paint();
    },
    setAllowAnywhere(ok) { const o = mode.querySelector('option[value="any"]'); if (o) o.disabled = !ok; if (!ok && mode.value === 'any') { mode.value = 'state'; paint(); } },
    isValid() { if (mode.value === 'any') return true; if (mode.value === 'state') return !!stSel.value; const p = place.get(); return !!(p.city && p.state); },
  };
  api.set(opts.value || '');
  return api;
}

// Hard fleet gate modal body: explains and routes. opts: { h, status }
export function fleetGateBody(opts) {
  const h = opts.h; const s = opts.status || {}; const gap = fleetGap(s) || 'truck and driver';
  return h('div', null, [
    h('div', { style: 'border-left:4px solid #FC5305;background:rgba(252,83,5,.08);border-radius:12px;padding:12px 14px;margin-bottom:12px' }, [
      h('div', { class: 'cp-row-t' }, 'Add your ' + gap + ' first'),
      h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.55' }, 'Availability is posted per truck, and a dispatcher only sells a unit with a driver behind it. Add at least one truck (with its VIN) and one driver under Fleet — then come back here; it takes a minute.'),
    ]),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
      (s.has_truck === false) ? h('button', { class: 'cp-btn', onClick: () => goFleet('truck') }, '+ Add truck') : null,
      (s.has_driver === false) ? h('button', { class: 'cp-btn' + (s.has_truck === false ? ' ghost' : ''), onClick: () => goFleet('driver') }, '+ Add driver') : null,
    ].filter(Boolean)),
    h('div', { class: 'cp-row-s', style: 'margin-top:12px;font-size:.8rem;color:var(--lbc-x-ink3,#94a3b8);line-height:1.5' }, AVAIL_RULE),
  ]);
}

// Expiry line for a posting row (v2): counts down to expires_at; expired → red.
export function expiryLine(h, p) {
  if (!p) return null;
  if (p.status === 'paused') return h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ink3,#94a3b8);font-weight:700;margin-top:2px' }, '⏸ Not available — off the board, dispatcher stopped. Tap Available when the truck frees up.');
  if (p.status === 'expired' || (p.is_live === false && p.hours_left === 0)) return h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#fca5a5);font-weight:700;margin-top:2px' }, '⚠ Expired — dispatcher stopped. Tap Repost if the truck is still there, or post where it is now.');
  if (p.is_fresh) return h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:700;margin-top:2px' }, '● Live · expires in ' + (p.hours_left != null ? p.hours_left + 'h' : '24h') + ' · dispatcher working it' + (p.geocoded ? '' : ' · locating…'));
  if (p.is_live) return h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-gold,#fbbf24);font-weight:700;margin-top:2px' }, '◐ Not confirmed today (' + agoText(p.hours_since_confirm) + ') — dispatcher paused until you confirm');
  return null;
}
