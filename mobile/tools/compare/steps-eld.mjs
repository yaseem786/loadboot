// Fleet page → ELD & telematics card states (13 Dec 2026).
// `ELD=wait|tok|fail STEPS=./steps-eld.mjs node web.mjs fleetpage <off|on> '#fleet'` — web twin of `ELD=… node nat.mjs fleetpage <off|on>`.
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.setViewportSize({ width: +(process.env.W || 360), height: 9000 }); await page.waitForTimeout(700);
  await page.locator('.cp-eld-conns').first().screenshot({ path: `ref/eld-${process.env.ELD || 'live'}-${theme}.png` });
}
