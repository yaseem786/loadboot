// Dashboard match card (web): `M=10|75|100|disp STEPS=./steps-dmatch.mjs node web.mjs dmatch <off|on> '#dashboard'`
export default async function (page, mode, theme) {
  const M = process.env.M || '10';
  await page.waitForTimeout(3500);
  const x = page.locator('#psxModal #psxX'); if (await x.count()) { await x.click(); await page.waitForTimeout(500); }   // the popup that opens by itself
  const c = page.locator(M === '100' ? '.pmx-done' : '.pmx-hero').first();
  console.log('card on page:', await c.count());
  if (await c.count()) await c.screenshot({ path: `ref/dmatch-${M}-${theme}.png` });
  if (M === '10') {
    await page.locator('.pmx-chip[data-sec]').first().click(); await page.waitForTimeout(800);
    console.log('chip opens the sheet:', await page.locator('#psxModal').count());
    await page.locator('#psxX').click(); await page.waitForTimeout(500);
    await page.locator('.pmx-foot').click(); await page.waitForTimeout(1500);
    console.log('foot goes to:', await page.evaluate(() => location.hash));
  }
}
