// Public site shot `shots/acct-carrier-profile.webp` (compliance.html): `ALLDOCS=1 AHT=1 W=390 STEPS=./steps44.mjs node web.mjs premb on '#account'`
// - the Account page top with the new Account Health Rating tile (0-1000), canned data only (fake phone). Writes ref/site-acct-profile.png
export default async function (page) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
  await page.screenshot({ path: 'ref/site-acct-profile.png' });
}
