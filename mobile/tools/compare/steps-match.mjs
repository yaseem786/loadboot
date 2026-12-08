// Account → Dispatch match profile (web): `STEPS=./steps-match.mjs node web.mjs <match|matchd> <off|on> '#account'`
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.locator('#s-disp').scrollIntoViewIfNeeded();
  await page.locator('#s-disp').screenshot({ path: `ref/${mode}-card-${theme}.png` });
  await page.locator('.pmx-row[data-sec="home_time"]').click(); await page.waitForTimeout(900);
  await page.screenshot({ path: `ref/${mode}-ask-${theme}.png` });
  page.on('request', (r) => { if (/rpc\/cc_prefs_save_section/.test(r.url())) console.log('RPC', r.postData()); });
  await page.locator('#psxSave').click(); await page.waitForTimeout(2500);
  console.log('sheet open after save:', await page.locator('#psxModal').count(), '· match card:', await page.locator('.pmx-hero').count());
  await page.setViewportSize({ width: 1200, height: 900 }); await page.waitForTimeout(800);
  await page.locator('#s-disp').screenshot({ path: `ref/${mode}-wide-${theme}.png` });
}
