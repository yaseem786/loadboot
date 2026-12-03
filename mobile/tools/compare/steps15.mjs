// Dispatcher reference: `STEPS=./steps15.mjs node web.mjs <disp|dispw> <off|on> '#dispatcher'` — the desk, FAQ + report + change opened.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  if (mode === 'disp') {
    await page.getByText('Report a contact', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(300);
    await page.getByText('Request a change', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(300);
  }
  await tall(mode + '-0', mode === 'disp' ? 6400 : 3600);
}
