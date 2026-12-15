// Account page Health tile (bl_health_0711): `AHT=1 STEPS=./steps40.mjs node web.mjs premb <off|on> '#account'` - the tile shows
// the Account Health Rating (0-1000, band colour) and opens the Account Health tab. Native twin: `AHT=1 ACCTILE=1 node nat.mjs premb <off|on>`.
export default async function (page) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'ref/acctile-' + (process.argv[3] || 'off') + '.png' });
  await page.getByText('Health ›', { exact: true }).first().click(); await page.waitForTimeout(1800);
  console.log('after tap:', await page.evaluate(() => location.hash));
}
