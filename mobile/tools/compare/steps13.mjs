// Ratings reference: `STEPS=./steps13.mjs node web.mjs rate <off|on> '#health'` — the whole page with one breakdown area opened.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.getByText('Communication & tracking', { exact: true }).first().click(); await page.waitForTimeout(500);
  // clicking the area scrolls the page; go back to the top so the shot starts at the gauge
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); });
  await tall('rate-0', 4600);
}
