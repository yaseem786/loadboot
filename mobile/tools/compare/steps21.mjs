// Dashboard Notifications card = the Alerts row (4 Dec 2026): `STEPS=./steps21.mjs node web.mjs alerts <off|on> '#dashboard'`
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, out } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  const head = page.locator('.cp-cardhead h3', { hasText: /^Notifications$/ }).first();
  await head.scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -80)); await page.waitForTimeout(600);
  await page.screenshot({ path: out('dashn-0') });
  await page.getByText('Fix it →', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('dashn-1-fixit') });
}
