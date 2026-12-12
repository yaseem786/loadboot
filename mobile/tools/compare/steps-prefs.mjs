// Dispatch preferences step, premium pass (12 Dec 2026): `STEPS=./steps-prefs.mjs node web.mjs onb <off|on> '#onboarding'`
// — the web twin of `PREFS=1 node nat.mjs onb <off|on>` (saved, state picker, empty + home start, city list, lane, all 48).
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const go = async () => { await page.getByText(/^(Save|Verify) & continue$/).click(); await page.waitForTimeout(2200); };
  for (let i = 0; i < 6 && !(await page.getByText('Your rate floor *').count()); i++) {
    const v = page.getByText('Verify with FMCSA', { exact: true }); if (await v.count()) { await v.click(); await page.waitForTimeout(1500); }
    const fct = page.getByPlaceholder('exactly as the factor wrote it'); if (await fct.count()) { await fct.fill('OTR Capital LLC'); await page.getByLabel('Factor’s bank *').fill('JPMorgan Chase'); }
    await go();
  }
  await page.waitForTimeout(9000);
  await tall('prefs-1-saved', 2130);
  await page.getByText('Pick exact states', { exact: true }).click(); await page.waitForTimeout(400); await page.getByLabel('GA', { exact: true }).click(); await page.getByLabel('IL', { exact: true }).click(); await page.waitForTimeout(400);
  await tall('prefs-2-states', 2900);
  await page.getByText('Done', { exact: true }).click(); await page.getByText('Clear all', { exact: true }).click(); await page.waitForTimeout(500);
  await tall('prefs-3-empty', 2150);
  await page.getByText('Add Southwest', { exact: true }).click(); await page.getByLabel('5 cents more').click();
  await page.getByLabel('Lane from').click(); await page.waitForTimeout(500); await tall('prefs-4a-cities', 2700);
  await page.getByLabel('Lane from').click(); await page.waitForTimeout(300); await page.getByLabel('Dallas, TX', { exact: true }).click();
  await page.getByLabel('Lane to').click(); await page.getByLabel('Lane to').fill('atl'); await page.waitForTimeout(400); await page.getByLabel('Atlanta, GA', { exact: true }).click(); await page.waitForTimeout(300);
  await page.getByText('+ Add lane', { exact: true }).click(); await page.waitForTimeout(500);
  await tall('prefs-4-home', 2250);
  await page.getByText('I run anywhere — show me every load.', { exact: true }).click(); await page.waitForTimeout(500);
  await tall('prefs-5-all48', 1500);
  await go(); await page.waitForTimeout(800);
}
