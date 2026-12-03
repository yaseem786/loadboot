// Market Rates reference: `STEPS=./steps17.mjs node web.mjs mkt <off|on> '#rates'` — the widget + the diesel card.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall('mkt-0', 2300);
}
