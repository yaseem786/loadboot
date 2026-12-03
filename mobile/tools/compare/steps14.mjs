// Reinstatement reference: `STEPS=./steps14.mjs node web.mjs rein <off|on> '#reinstate'` — the paused page with the thread opened.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.getByText('▾ View details', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(500);
  await tall('rein-0', 3400);
}
