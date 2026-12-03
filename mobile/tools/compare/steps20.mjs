// Alerts reference: `STEPS=./steps20.mjs node web.mjs alerts <off|on> '#notifications'` — All, Unread, Needs you, Fix it.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, out } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall('alerts-0', 2200);
  await page.getByText(/^Unread · /).click(); await page.waitForTimeout(900);
  await tall('alerts-1-unread', 2000);
  await page.getByText(/^Needs you · /).click(); await page.waitForTimeout(900);
  await tall('alerts-2-needs', 1500);
  await page.getByText(/^All · /).click(); await page.waitForTimeout(900);
  await page.getByText('Fix it →', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('alerts-4-fixit') });
}
