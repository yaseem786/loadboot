// Post-your-truck reference: `STEPS=./steps4.mjs node web.mjs post <off|on>` (quick post, the full form, edit a posting)
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const tall = async (n) => { await page.setViewportSize({ width: 360, height: 2400 }); await page.waitForTimeout(500); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await page.locator('.cp-tabbar').getByText('Load Board').click(); await page.waitForTimeout(3500);
  await page.getByText('Available loads').click(); await page.waitForTimeout(500);
  await page.getByText('+ Post availability', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('post-quick') });
  await page.getByText('More details', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('post-full');
  await page.click('.cp-modal-x'); await page.waitForTimeout(400);
  await page.getByText('Need a backhaul', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('post-backhaul');
  await page.click('.cp-modal-x'); await page.waitForTimeout(400);
  await page.getByText('✎', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await tall('post-edit');
}
