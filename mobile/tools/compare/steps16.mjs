// My Profile reference: `STEPS=./steps16.mjs node web.mjs <prof|profn> <off|on> '#profile'` — the page, then each FMCSA tab.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall(mode + '-0', mode === 'prof' ? 3400 : 1600);
  if (mode !== 'prof') return;
  const out = (n) => `ref/${n}-${theme}.png`;
  for (const t of ['Fleet', 'Insurance', 'Safety', 'Inspections', 'Violations', 'Crashes']) {
    await page.locator('#lbmp .tab', { hasText: t }).first().click(); await page.waitForTimeout(400);
    await page.locator('#lbmp .tab', { hasText: t }).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await page.screenshot({ path: out('prof-' + t.toLowerCase()) });
  }
}
