// 2.19 Driver mode reference: `STEPS=./steps24.mjs node web.mjs drv <off|on> '#dashboard'` — Today, Me, Earnings,
// Documents (read-only), Fleet (read-only) for a driver with every optional permission. Native twin: `node nat.mjs drv <off|on>`.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  await page.waitForTimeout(3000);
  for (const [t, h] of [['dashboard', 1700], ['account', 1700], ['finance', 1500], ['documents', 1000], ['fleet', 1000]]) {
    await page.evaluate((t) => { location.hash = '#' + t; }, t); await page.waitForTimeout(2500);
    await tall('drv-' + t, h);
  }
}
