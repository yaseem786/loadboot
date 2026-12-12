// Onboarding v2 reference: `NEW=1 DOCSOK=1 STEPS=./steps10.mjs node web.mjs onb <off|on> '#onboarding'` — a brand-new carrier walks the
// six steps exactly like `NEW=1 node nat.mjs onb` (MC typed → FMCSA fills the rest → Save & continue each step → review
// with the pre-filled Add truck form → done card). Without NEW the profile is already filled (the returning carrier).
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const go = async () => { await page.getByText(/^(Save|Verify) & continue$/).click(); await page.waitForTimeout(2200); };
  const NEW = !!process.env.NEW;
  if (NEW) await page.getByLabel('MC number').fill('1234567');
  await tall('onb-0', 1500);
  await page.getByText('Verify with FMCSA', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('onb-0v', 1700);
  await go(); await tall('onb-1', 1900);
  if (NEW) {
    await page.getByText('Dry Van', { exact: true }).click(); await page.getByText('500 mi', { exact: true }).click(); await page.getByText('I drive', { exact: true }).click(); await page.waitForTimeout(300);
    await tall('onb-1b', 1900);
  }
  await go(); await tall('onb-2', 3600);
  await page.getByText('Recommend me a factoring partner', { exact: true }).click(); await page.waitForTimeout(500);
  await tall('onb-2i', 2400);
  await page.getByText('I use factoring', { exact: true }).click(); await page.waitForTimeout(500);
  if (NEW) await page.getByLabel('Factoring company').fill('OTR Capital');
  await page.getByPlaceholder('exactly as the factor wrote it').fill('OTR Capital LLC');
  await page.getByLabel('Factor’s bank *').fill('JPMorgan Chase');
  await tall('onb-2f', 3600);
  await go(); await tall('onb-3', 1900);
  if (NEW) { await page.getByText('$2.25', { exact: true }).click(); await page.getByText('Texas', { exact: true }).click(); await page.getByText('Southeast', { exact: true }).click(); await page.waitForTimeout(300); await tall('onb-3b', 1900); }
  await go(); await tall('onb-4', 5000);
  await go(); await tall('onb-5', 2100); // needs DOCSOK=1 (every required document sent), else the step refuses
  if (NEW) { await page.getByText('Add truck', { exact: true }).first().click(); await page.waitForTimeout(3000); await tall('onb-5-truck', 2600); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    await page.evaluate(() => { location.hash = '#onboarding'; }); await page.waitForTimeout(2500); }
  await page.getByText('Submit for review', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('onb-done', 1200);
}
