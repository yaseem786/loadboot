// Account → Dispatch → Your favorite lanes, with the onboarding where/lane picker (13 Dec 2026):
// `STEPS=./steps-lanes.mjs node web.mjs match <off|on> '#account'` — web twin of `LANES=1 node nat.mjs match <off|on>`.
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  page.on('request', (r) => { if (/rpc\/cc_prefs_save_section/.test(r.url())) console.log('RPC', r.postData()); });
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.locator('#s-disp').scrollIntoViewIfNeeded();
  await page.locator('.pmx-row[data-sec="lanes"]').click(); await page.waitForTimeout(900);
  const shot = async (n) => { await page.setViewportSize({ width: 360, height: 1500 }); await page.waitForTimeout(500); await page.screenshot({ path: `ref/lanes-${n}-${theme}.png` }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await shot('1-saved');
  await page.getByText('Pick exact states', { exact: true }).click(); await page.getByLabel('GA', { exact: true }).click(); await page.waitForTimeout(300);
  await shot('2-states');
  await page.getByText('Done', { exact: true }).click();
  await page.getByLabel('Lane from').click(); await page.waitForTimeout(300); await page.getByLabel('Dallas, TX', { exact: true }).click();
  await page.getByLabel('Lane to').fill('atl'); await page.waitForTimeout(400); await page.getByLabel('Atlanta, GA', { exact: true }).click();
  await page.getByText('+ Add lane', { exact: true }).click(); await page.waitForTimeout(400);
  await shot('3-lane');
  await page.locator('#psxSave').click(); await page.waitForTimeout(2500);
  console.log('sheet open after save:', await page.locator('#psxModal').count());
}
