// Settings reference: `STEPS=./steps12.mjs node web.mjs sett <off|on> '#settings'` — the whole page, a shortcut picked,
// the 2FA set-up sheet, and the delete-account sheet.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, dump } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await tall('sett-0', 3400); await dump('sett-0', '.cp-content');
  await page.getByRole('button', { name: 'Delete my account' }).click(); await page.waitForTimeout(600);
  await page.screenshot({ path: `ref/sett-del-${theme}.png` });
}
