// Health engine Phase 6 (bl_health_0715): `STEPS=./steps43.mjs node web.mjs rate <off|on> '#health'` (RW=1 = both rewards earned
// + a Protected call window) - the Rewards card on its own, then the status banner and the Trust profile card (Top Carrier pill).
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const tag = process.env.RW ? 'earned' : 'progress';
  const card = (txt) => page.locator('.cp-card').filter({ hasText: txt }).first();
  await card('Keep the account clean').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await card('Keep the account clean').screenshot({ path: `ref/rw-${tag}-${theme}.png` });
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  await page.locator('.cp-card').nth(1).screenshot({ path: `ref/rw-${tag}-banner-${theme}.png` });
  const tp = card('What brokers & shippers see'); await tp.scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
  await tp.screenshot({ path: `ref/rw-${tag}-trust-${theme}.png` });
}
