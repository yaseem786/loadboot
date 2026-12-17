// bl_disp_0721 preview fixtures — the live-post sheet + Fleet plan button (owner plan 17 Dec 2026).
//   LS=one|soon|some|all|none  STEPS=./steps-ls.mjs node web.mjs premb off '#fleet'      then   LS=… node nat.mjs premb off
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const TR = [
  { id: 'tr1', unit_no: 'T-303', equipment: 'Box Truck', vin: '1FVACWDT3HHJ04521', status: 'active', domicile_city: 'Dallas', domicile_state: 'TX', max_radius_miles: 500, min_rpm: 2.5 },
  { id: 'tr2', unit_no: 'T-305', equipment: 'Reefer', vin: '1FUJGLDR5CLBP8834', status: 'active', domicile_city: 'Houston', domicile_state: 'TX', max_radius_miles: 300, min_rpm: 2.8 },
];
const P = (id, tid, unit, city, x = {}) => ({ id, truck_id: tid, unit_no: unit, origin: city + ', TX', origin_city: city, origin_state: 'TX', dest_pref: null, radius: 500, min_rpm: 2.5,
  equipment: [tid === 'tr1' ? 'Box Truck' : 'Reefer'], from: day(0), to: day(1), status: 'active', is_live: true, is_fresh: true, hours_left: 21, hours_since_confirm: 3,
  last_confirmed_at: new Date(Date.now() - 3 * 36e5).toISOString(), matches: 4, post_kind: 'empty', created_at: day(0), ...x });
const AT = (ids, live) => ({ role: 'owner', unlinked_fresh: 0, coi_extra: [], hold: null,
  trucks: ids.map((t) => ({ id: t.id, unit_no: t.unit_no, equipment: t.equipment, vin: t.vin, posted: live.includes(t.id), live: live.includes(t.id), paused: false, confirmed_h: live.includes(t.id) ? 3 : null, backhaul_posted: false, trip: null })) });
const plan = (n) => ({ kpis: { trucks: n, busy: 0, planned: 0, idle_after_plan: n, planned_revenue: 0 }, plan: [] });
export const LS = {
  one: { cc_pocket_trucks: [TR[0]], cc_my_truck_postings: [P('p1', 'tr1', 'T-303', 'Dallas')], cc_my_availability_trucks: AT([TR[0]], ['tr1']), carrier_fleet_plan: plan(1) },
  soon: { cc_pocket_trucks: [TR[0]], cc_my_truck_postings: [P('p1', 'tr1', 'T-303', 'Dallas', { hours_left: 3, hours_since_confirm: 21 })], cc_my_availability_trucks: AT([TR[0]], ['tr1']), carrier_fleet_plan: plan(1) },
  some: { cc_pocket_trucks: TR, cc_my_truck_postings: [P('p1', 'tr1', 'T-303', 'Dallas')], cc_my_availability_trucks: AT(TR, ['tr1']), carrier_fleet_plan: plan(2) },
  all: { cc_pocket_trucks: TR, cc_my_truck_postings: [P('p1', 'tr1', 'T-303', 'Dallas'), P('p2', 'tr2', 'T-305', 'Houston', { hours_left: 18, matches: 2 })], cc_my_availability_trucks: AT(TR, ['tr1', 'tr2']), carrier_fleet_plan: plan(2) },
  none: { cc_pocket_trucks: TR, cc_my_truck_postings: [], cc_my_availability_trucks: AT(TR, []), carrier_fleet_plan: plan(2) },
};
// the button each state presses after the Fleet plan shot (null = none)
export const PRESS = { one: 'Open post', soon: 'Open post', all: 'Open posts', some: 'Post availability · T-305', none: null };
/** screenshot from just above the FLEET PLAN eyebrow down `h` px */
export async function planShot(page, path, h = 1400) {
  const el = page.getByText('FLEET PLAN', { exact: true }).first();
  await el.waitFor({ timeout: 20000 }); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  const hid = await page.evaluate(() => { const out = []; document.querySelectorAll('body *').forEach((n) => { const c = getComputedStyle(n).position; if ((c === 'fixed' || c === 'sticky') && n.getBoundingClientRect().top > window.innerHeight * 0.5) { out.push(n); n.dataset.lsHid = n.style.visibility; n.style.visibility = 'hidden'; } }); return out.length; });
  const b = await el.evaluate((n) => { let e = n; for (let i = 0; i < 8 && e.parentElement; i++) { e = e.parentElement; const r = e.getBoundingClientRect(); if (r.width > 300 && r.height > 300) break; } const r = e.getBoundingClientRect(); return { x: r.x, y: r.y + window.scrollY, w: r.width, h: r.height }; });
  await page.screenshot({ path, fullPage: true, clip: { x: Math.max(0, b.x - 6), y: Math.max(0, b.y - 6), width: b.w + 12, height: Math.min(b.h + 12, h) } });
  await page.evaluate(() => document.querySelectorAll('[data-ls-hid]').forEach((n) => { n.style.visibility = n.dataset.lsHid; delete n.dataset.lsHid; }));
}
/** the driver-access KPI row ("Not on app" tile, same height as the others) */
export async function tileShot(page, path) {
  const el = page.getByText('Not on app', { exact: true }).first();
  await el.waitFor({ timeout: 20000 }); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  const y = await el.evaluate((n) => n.getBoundingClientRect().top + window.scrollY);
  const w = page.viewportSize().width;
  await page.screenshot({ path, fullPage: true, clip: { x: 0, y: Math.max(0, y - 170), width: w, height: 260 } });
}
