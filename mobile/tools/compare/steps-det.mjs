// Account → Dispatch, all details in the new design (web): `STEPS=./steps-det.mjs node web.mjs match <off|on> '#account'`
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `ref/det-top-${theme}.png` });
  await tall('det-page', 6400);
  await page.locator('#s-disp').scrollIntoViewIfNeeded();
  await page.locator('#s-disp').screenshot({ path: `ref/det-disp-${theme}.png` });
  console.log('rows:', await page.locator('.pmx-row').count(), 'det rows:', await page.locator('[data-det]').count(), 'sugs:', await page.locator('.pmx-sug').count());
  page.on('request', (r) => { if (/rpc\/(cc_set_dispatch_prefs|cc_set_dispatch_terms|cc_pocket_field_suggestion_decide)/.test(r.url())) console.log('RPC', r.url().split('/rpc/')[1], r.postData()); });
  for (const k of ['rates', 'ops']) {
    await page.locator(`[data-det="${k}"]`).click(); await page.waitForTimeout(900);
    await page.screenshot({ path: `ref/det-sheet-${k}-${theme}.png` });
    if (k === 'rates') { await page.locator('#psxSave').click(); await page.waitForTimeout(1800); console.log('sheet open after save:', await page.locator('#psxModal').count()); }
    else { await page.keyboard.press('Escape'); await page.waitForTimeout(500); if (await page.locator('#psxModal').count()) await page.getByText('Cancel', { exact: true }).first().click(); }
    await page.waitForTimeout(600);
  }
}
