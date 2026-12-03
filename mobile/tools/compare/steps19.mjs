// Safety reference: `STEPS=./steps19.mjs node web.mjs safe <off|on> '#safety'` — the page, then the report sheet.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, out } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall('safe-0', 2600);
  await page.getByText('Report a problem on this trip', { exact: true }).click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('safe-1-sheet') });
  await page.getByText('Breakdown / tire', { exact: true }).click(); await page.getByText('Both', { exact: true }).click(); await page.waitForTimeout(400);
  await page.screenshot({ path: out('safe-2-picked') });
}
