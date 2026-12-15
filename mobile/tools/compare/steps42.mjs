// Health engine Phase 7 (bl_health_0713): "Your FMCSA record" panel + the verification hold banner.
// `STEPS=./steps42.mjs node web.mjs rate <off|on> '#health'` (IDH=1 = a verification hold is on). Native twin: `node nat.mjs fmcsa <off|on>`.
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  if (process.env.IDH) await page.screenshot({ path: 'ref/idhold-' + theme + '.png' });
  const t = page.getByText('Your FMCSA record', { exact: true }).first();
  await t.scrollIntoViewIfNeeded(); await t.click(); await page.waitForTimeout(700);
  await page.evaluate(() => { const e = [...document.querySelectorAll('*')].find((x) => x.textContent === 'Your FMCSA record'); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'ref/fmcsa-' + theme + '.png' });
}
