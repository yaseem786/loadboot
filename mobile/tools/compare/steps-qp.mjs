// web walk of the premium "Post your availability" sheet (qp-states.mjs). Screenshots go to qp/.
import fs from 'fs';
export default async function (page, mode, theme) {
  const q = process.env.QP; fs.mkdirSync('qp', { recursive: true });
  page.on('request', (r) => { if (/cc_pocket_set_truck_driver|cc_post_truck/.test(r.url()) && r.method() === 'POST') console.log('RPC', r.url().split('/rpc/')[1], r.postData()); });
  const open = async () => {
    await page.evaluate(() => { location.hash = '#loads'; }); await page.waitForTimeout(2500);
    await page.getByText('+ Post availability', { exact: true }).first().dispatchEvent('click'); await page.waitForTimeout(1800);
  };
  await page.waitForTimeout(2000);
  await page.setViewportSize({ width: 360, height: 2300 });
  await open();
  await page.screenshot({ path: `qp/web-sheet-${q}-${theme}.png` });
  // the live truck's card → "Availability is live", with the trucks that are not live under it (18 Dec 2026)
  if (q === 'coi') {
    await page.locator('[data-lb="qp-truck"] .cp-qp-top').first().click(); await page.waitForTimeout(2500);
    await page.screenshot({ path: `qp/web-live-${theme}.png` });
    await page.locator('[data-lb="lp-other"]').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
    await page.screenshot({ path: `qp/web-live2-${theme}.png` });
    return;
  }
  if (theme !== 'off' || q !== 'plain') return;
  // a driver picked on the truck with none → the server call, the "now on" labels redraw
  const sel = page.locator('select[aria-label="Driver on Unit T-307"]');
  console.log('T-307 options:', await sel.evaluate((s) => [...s.options].map((o) => o.textContent)));
  await sel.selectOption('d3'); await page.waitForTimeout(900);
  await page.screenshot({ path: 'qp/web-driver-set.png', clip: { x: 0, y: 0, width: 360, height: 900 } });
  // + Add a new driver → Fleet's Add driver form
  await page.locator('select[aria-label="Driver on Unit T-305"]').selectOption('__add_driver__'); await page.waitForTimeout(2500);
  console.log('after + Add a new driver:', page.url().split('#')[1], '| dialog:', await page.locator('.cp-modal-head h3').allTextContents());
  await page.screenshot({ path: 'qp/web-add-driver.png', clip: { x: 0, y: 0, width: 360, height: 900 } });
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  // the posting form's Which truck list → + Add another truck
  await open();
  await page.getByText('More details', { exact: true }).first().click(); await page.waitForTimeout(1800);
  const pick = page.locator('select.cp-in').filter({ has: page.locator('option[value="__add_truck__"]') }).first();
  console.log('posting form trucks:', await pick.evaluate((s) => [...s.options].map((o) => o.textContent)), '| picked:', await pick.inputValue());
  await pick.selectOption('__add_truck__'); await page.waitForTimeout(2500);
  console.log('after + Add another truck:', page.url().split('#')[1], '| dialog:', await page.locator('.cp-modal-head h3').allTextContents());
  await page.screenshot({ path: 'qp/web-add-truck.png', clip: { x: 0, y: 0, width: 360, height: 900 } });
}
