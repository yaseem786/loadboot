// Account Health appeals (bl_health_0711): `HB=risk STEPS=./steps39.mjs node web.mjs rate <off|on> '#health'` - the
// Dispute form (opened from an item) and the "ask to leave a load out" form (opened from a red metric).
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.getByText('Dispute this', { exact: true }).first().click();
  await page.waitForTimeout(1500);
  await tall('hb-dispute', 1500);
  await page.getByText('Cancel', { exact: true }).first().click();
  await page.waitForTimeout(1800);
  await page.getByText('Not my fault? Ask to exclude a load', { exact: true }).first().click();
  await page.waitForTimeout(1800);
  await tall('hb-exclude', 1700);
}
