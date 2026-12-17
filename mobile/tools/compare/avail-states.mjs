// Availability card states (bl_disp_0720, owner plan 17 Dec 2026). `AV=<state>` swaps the two answers the card reads:
//   AV=h1|h2|h3|h4|h5|h6|h7|ha|hold  STEPS=./steps-av.mjs node web.mjs premb <off|on> '#dashboard'   then   AV=… node nat.mjs premb <off|on>
const T = (id, unit, eq, x = {}) => ({ id, unit_no: unit, equipment: eq, vin: null, posted: false, live: false, paused: false, confirmed_h: null, backhaul_posted: false, trip: null, ...x });
const ST = (x) => ({ has_truck: true, has_driver: true, trucks: 1, drivers: 1, live: 0, fresh: 0, paused: 0, hours_since_confirm: null, ...x });
const AT = (trucks, x = {}) => ({ role: 'owner', trucks, unlinked_fresh: 0, coi_extra: [], hold: null, ...x });
export const AVS = {
  h1: [ST({ has_driver: false, drivers: 0 }), AT([T('t3', 'T-303', 'Box Truck')])],
  h2: [ST({ live: 1, fresh: 1, hours_since_confirm: 0 }), AT([T('t3', 'T-303', 'Box Truck', { posted: true, live: true, confirmed_h: 0 })])],
  h3: [ST({ trucks: 3, live: 1, fresh: 1, hours_since_confirm: 1 }), AT([T('t1', 'T-101', 'Dry Van', { posted: true, live: true, confirmed_h: 1 }), T('t2', 'T-202', 'Reefer'), T('t3', 'T-303', 'Box Truck')])],
  h4: [ST({ live: 1, fresh: 1, hours_since_confirm: 21 }), AT([T('t3', 'T-303', 'Box Truck', { posted: true, live: true, confirmed_h: 21 })])],
  h5: [ST({}), AT([T('t3', 'T-303', 'Box Truck')])],
  h6: [ST({ paused: 1 }), AT([T('t3', 'T-303', 'Box Truck', { paused: true })])],
  h7: [ST({}), AT([T('t3', 'T-303', 'Box Truck', { trip: { id: 'tr1', status: 'in_transit', destination: 'Atlanta, GA', delivery_date: '2026-12-19' } })])],
  ha: [ST({ live: 1, fresh: 1, hours_since_confirm: 0 }), AT([T('t3', 'T-303', 'Box Truck', { posted: true, live: true, confirmed_h: 0 })], { coi_extra: [{ vin: '1FVACWDT2HHJ04588', kind: 'truck', source: 'reviewer', label: '2017 Freightliner M2' }, { vin: '3ALACWDT6KDK17344', kind: null }] })],
  // bl_comp_0723: every VIN already decided as a truck (the reviewer did it in CC)
  ha2: [ST({ live: 1, fresh: 1, hours_since_confirm: 0 }), AT([T('t3', 'T-303', 'Box Truck', { posted: true, live: true, confirmed_h: 0 })], { coi_extra: [{ vin: '1FVACWDT2HHJ04588', kind: 'truck', source: 'reviewer', label: '2017 Freightliner M2' }, { vin: '3ALACWDT6KDK17344', kind: 'truck', source: 'reviewer', label: '2019 Freightliner M2' }] })],
  hold: [ST({ live: 1, fresh: 1, hours_since_confirm: 0 }), AT([T('t3', 'T-303', 'Box Truck', { posted: true })], { hold: { code: 'verification_hold', title: 'New bookings are on hold' } })],
};
// the card's own rectangle: the closest box with the 4px coloured left border around its label
export async function cardShot(page, label, path) {
  const el = page.getByText(label, { exact: true }).first();
  await el.waitFor({ timeout: 15000 });
  await el.scrollIntoViewIfNeeded();
  const r = await el.evaluate((n) => { let e = n; while (e && e.parentElement) { const cs = getComputedStyle(e); if (cs.borderLeftWidth === '4px') break; e = e.parentElement; } const b = e.getBoundingClientRect(); return { x: b.x, y: b.y + window.scrollY, width: b.width, height: b.height }; });
  await page.screenshot({ path, clip: { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: r.width + 12, height: r.height + 12 }, fullPage: true });
}
export const LABEL = { h1: 'Setup needed', h2: 'Dispatcher working your loads', h3: 'Dispatcher working · 1 of 3 trucks', h4: 'Confirm today', h5: 'Dispatcher paused', h6: 'You marked it not available', h7: 'On a load · T-303', ha: 'Insurance verified', ha2: 'Insurance verified', hold: 'Account Health · on hold' };
