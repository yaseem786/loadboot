// Post your availability — premium quick sheet (owner, 17 Dec 2026). Each truck a card with its driver, + Add driver,
// at the end the insurance's not-added trucks or "+ Add another truck", and "+ Add another truck" in the posting form.
//   QP=coi|plain  STEPS=./steps-qp.mjs node web.mjs premb <off|on> '#loads'     then   QP=… node nat.mjs premb <off|on>
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const TR = [
  { id: 'tr1', unit_no: 'T-303', equipment: 'Box Truck', vin: '1FVACWDT3HHJ04521', status: 'active', domicile_city: 'Dallas', domicile_state: 'TX', max_radius_miles: 500, min_rpm: 2.5 },
  { id: 'tr2', unit_no: 'T-305', equipment: 'Reefer', vin: '1FUJGLDR5CLBP8834', status: 'active', domicile_city: 'Houston', domicile_state: 'TX', max_radius_miles: 300, min_rpm: 2.8 },
  { id: 'tr3', unit_no: 'T-307', equipment: 'Dry Van', vin: null, status: 'active', domicile_city: 'Austin', domicile_state: 'TX' },
  { id: 'tr4', unit_no: 'T-309', equipment: 'Dry Van', vin: '3AKJHHDR7LSLM2210', status: 'active', domicile_city: 'Fort Worth', domicile_state: 'TX' },
  { id: 'tr5', unit_no: 'T-311', equipment: 'Flatbed', vin: '1XKYD49X6KJ331107', status: 'active', domicile_city: 'Waco', domicile_state: 'TX' },
];
// 18 Dec 2026: each card's state band + insurance chip. tr4 is on a load; coverage from cc_coi_vehicles
const TRIP = { tr4: { id: 'trip4', status: 'in_transit', destination: 'Memphis, TN', delivery_date: day(1) } };
const COV = (c2) => ({ mode: 'vins', expiry_date: day(200), vins: [], trucks: TR.map((t) => ({ id: t.id, unit_no: t.unit_no, vin: t.vin, equipment: t.equipment, coverage: t.vin ? (t.id === 'tr2' ? c2 : 'covered') : null })) });
const P = { id: 'p1', truck_id: 'tr1', unit_no: 'T-303', origin: 'Dallas, TX', origin_city: 'Dallas', origin_state: 'TX', dest_pref: null, radius: 500, min_rpm: 2.5,
  equipment: ['Box Truck'], from: day(0), to: day(1), status: 'active', is_live: true, is_fresh: true, hours_left: 21, hours_since_confirm: 3,
  last_confirmed_at: new Date(Date.now() - 3 * 36e5).toISOString(), matches: 4, post_kind: 'empty', created_at: day(0) };
const AT = (extra) => ({ role: 'owner', unlinked_fresh: 0, coi_extra: extra, hold: null,
  trucks: TR.map((t) => ({ id: t.id, unit_no: t.unit_no, equipment: t.equipment, vin: t.vin, posted: t.id === 'tr1', live: t.id === 'tr1', paused: false, confirmed_h: t.id === 'tr1' ? 3 : null, backhaul_posted: false, trip: TRIP[t.id] || null })) });
const base = {
  // T-305 posted before (expired yesterday) = "Not posted today"; T-307 never posted = "Never posted"
  cc_pocket_trucks: TR, cc_my_truck_postings: [P, { ...P, id: 'p0', truck_id: 'tr2', unit_no: 'T-305', origin: 'Houston, TX', origin_city: 'Houston', status: 'expired', is_live: false, is_fresh: false, hours_left: 0, matches: 0, from: day(-2), to: day(-1), created_at: day(-2) }],
  cc_pocket_drivers: [{ id: 'd1', name: 'Marcus Reed', status: 'active' }, { id: 'd2', name: 'Dana Ortiz', status: 'active' }, { id: 'd3', name: 'Lee Park', status: 'active' }],
  cc_pocket_truck_drivers: { tr1: 'd1', tr2: 'd2' },
  cc_pocket_set_truck_driver: { ok: true, driver_name: 'Lee Park' },
  cc_coi_vehicles: COV('covered'),
};
export const QP = {
  coi: { ...base, cc_coi_vehicles: COV('not_covered'), cc_my_availability_trucks: AT([{ vin: '1FVACWDT2HHJ04588', kind: 'truck', source: 'reviewer', label: '2017 Freightliner M2' }]) },
  plain: { ...base, cc_my_availability_trucks: AT([]), cc_pocket_upsert_driver: 'd9' },
};
/** a tall shot of the open sheet: the dialog itself (web) or the whole page (native) */
export async function sheetShot(page, path) {
  await page.waitForTimeout(900);
  const d = page.locator('[role="dialog"]').last();
  if (await d.count()) {
    const box = await d.evaluate((n) => { const sc = n.querySelector('.cp-modal-body, [class*="body"]') || n; return { sh: sc.scrollHeight, ch: sc.clientHeight }; });
    if (box.sh > box.ch) { const vp = page.viewportSize(); await page.setViewportSize({ width: vp.width, height: Math.min(4000, vp.height + box.sh - box.ch + 40) }); await page.waitForTimeout(600); }
  }
  await page.screenshot({ path });
}
