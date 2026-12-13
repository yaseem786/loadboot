// Onboarding step 5 (Documents) as a whole: `NEW=1 COIMISS=1 STEPS=./steps-docstep.mjs node web.mjs onb <off|on> '#onboarding'`
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.evaluate(() => { sessionStorage.setItem('lb:onb:jump', '4'); location.hash = '#dashboard'; }); await page.waitForTimeout(700);
  await page.evaluate(() => { location.hash = '#onboarding'; }); await page.waitForTimeout(3000);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const W = +(process.env.W || 360);
  await page.setViewportSize({ width: W, height: 4600 }); await page.waitForTimeout(700);
  await page.screenshot({ path: `ref/docstep-${W}-${theme}.png` });
}
