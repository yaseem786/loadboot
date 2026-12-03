// Onboarding reference: `STEPS=./steps10.mjs node web.mjs onb <off|on> '#onboarding'` — each of the six steps, the FMCSA
// result, factoring "yes" (remit-to box) and "interested" (recommendation note), the done card.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, dump } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const jump = async (n) => {
    await page.evaluate((n) => { sessionStorage.setItem('lb:onb:jump', String(n)); location.hash = '#dashboard'; }, n); await page.waitForTimeout(1500);
    await page.evaluate(() => { location.hash = '#onboarding'; }); await page.waitForTimeout(2500);
  };
  await tall('onb-0', 1600); await dump('onb-0', '.cp-content');
  await page.getByText('Verify with FMCSA', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('onb-0v', 1800);
  await jump(1); await tall('onb-1', 1800); await dump('onb-1', '.cp-content');
  await jump(2); await tall('onb-2', 3200); await dump('onb-2', '.cp-content');
  await page.locator('select.cp-in').first().selectOption('interested'); await page.waitForTimeout(600);
  await tall('onb-2i', 2400);
  await jump(3); await tall('onb-3', 1600); await dump('onb-3', '.cp-content');
  await jump(4); await tall('onb-4', 4000); await dump('onb-4', '.cp-content');
  await jump(5); await tall('onb-5', 1600); await dump('onb-5', '.cp-content');
  await page.getByText('Submit for review', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('onb-done', 1200);
}
