// Onboarding Documents step: the certificate-holder popup that opens from Upload on the COI row (13 Dec 2026).
// `STEPS=./steps-coi.mjs node web.mjs onb <off|on> '#onboarding'` — web twin of `COI=1 node nat.mjs onb <off|on>`.
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  page.on('filechooser', () => console.log('FILE PICKER OPENED'));
  await page.evaluate(() => { sessionStorage.setItem('lb:onb:jump', '4'); location.hash = '#dashboard'; }); await page.waitForTimeout(800);
  await page.evaluate(() => { location.hash = '#onboarding'; }); await page.waitForTimeout(3500);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  console.log('inline card on the page:', await page.locator('[data-lb="coi-holder"]').count());
  await page.locator('[data-lb="doc-insurance"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `ref/coi-0-row-${theme}.png` });
  await page.locator('[data-lb="docbtn-insurance"]').click(); await page.waitForTimeout(700);
  await page.screenshot({ path: `ref/coi-1-popup-${theme}.png` });
  await page.getByText(/^(Choose my certificate|Continue)$/).click(); await page.waitForTimeout(800);
  console.log('popup open after continue:', await page.locator('.cp-modal').count());
}
