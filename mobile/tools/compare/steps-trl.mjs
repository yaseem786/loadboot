// bl_disp_0725 premium trailer picker: `STEPS=./steps-trl.mjs node web.mjs fleet <off|on> '#fleet'`
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.click('[data-lb="add-truck"]'); await page.waitForTimeout(800);
  await page.locator('.cp-modal-body select').nth(0).selectOption('Flatbed'); await page.waitForTimeout(400);
  const list = page.locator('.cp-trl'); await list.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  const shot = async (n) => { const bx = await page.locator('.cp-trl').boundingBox(); await page.screenshot({ path: `ref/${n}-${theme}.png`, clip: { x: 0, y: Math.max(0, bx.y - 150), width: 360, height: Math.min(780, bx.height + 330) } }); };
  await shot('trl-empty');
  await page.locator('.cp-trl-c').first().click(); await page.waitForTimeout(300); await shot('trl-pick');
  await page.locator('.cp-trl-c.other').click(); await page.waitForTimeout(300); await page.locator('.cp-modal-body input[placeholder^="Trailer VIN"]').fill('1GRAA0621KB700001'); await page.waitForTimeout(300); await shot('trl-other');
}
