// Support reference: `STEPS=./steps18.mjs node web.mjs sup <off|on> '#support'` — desk, help centre, raise an issue, lists.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall('sup-0', 3400);
}
