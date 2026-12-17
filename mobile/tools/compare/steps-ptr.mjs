// bl_disp_0725 posting form "Trailer: … · Change" line: `STEPS=./steps-ptr.mjs node web.mjs dash off '#dashboard'`
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__lbOpenPost('backhaul', { truck_id: 'tr1' })); await page.waitForTimeout(2500);
  const el = page.locator('[data-lb="post-trailer"]'); await el.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, -200); await page.waitForTimeout(500);
  console.log('trailer line:', await el.innerText());
  await page.screenshot({ path: `ref/ptr-${theme}.png` });
}
