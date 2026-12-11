// Finance reference: `STEPS=./steps8.mjs node web.mjs finance <off|on> '#finance'` — the three numbers on top, the seven
// sections, an open trip statement, the cost model, factoring, the fuel import, the statement, the fee-invoice pay panel
// (opened from the card's own Pay button), the factoring packet popup.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { out, tall } = tools(page, theme);
  const shut = async () => { await page.locator('.cp-modal-x').last().click().catch(() => {}); await page.waitForTimeout(500); };
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await page.screenshot({ path: out('fin-top') });
  await page.getByText('Chicago, IL → Nashville, TN').first().click(); await page.waitForTimeout(500);
  await tall('fin-earn');
  await page.getByLabel('My cost model').click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('fin-costmodel') }); await shut();
  for (const [k, lbl] of [['in', 'Money in'], ['fees', 'Fees'], ['cost', 'Costs'], ['tax', 'Taxes'], ['pay', 'Payroll'], ['acct', 'Books']]) {
    await page.getByRole('tab', { name: lbl }).click(); await page.waitForTimeout(1500);
    await tall('fin-' + k);
  }
  await page.getByLabel(/owed you/i).click(); await page.waitForTimeout(1200); // a top number opens its tab
  await page.getByText(/^\s*(Manage|Set up) factoring$/).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('fin-factoring') }); await shut();
  await page.getByRole('tab', { name: 'Costs' }).click(); await page.waitForTimeout(1200);
  await page.getByLabel('Import a fuel-card statement').first().click(); await page.waitForTimeout(800);
  await page.screenshot({ path: out('fin-fuel') }); await shut();
  await page.getByLabel(/you owe/i).click(); await page.waitForTimeout(1200);
  await page.locator('button', { hasText: 'Statement' }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('fin-statement') }); await shut();
  await page.locator('button', { hasText: /^\s*Pay (\$[\d,.]+ now|oldest)/ }).first().click(); await page.waitForTimeout(1800);
  await tall('fin-paynow');
  await page.locator('button', { hasText: 'Packet' }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('fin-packet') });
  await shut();
  // the same page on a desktop
  await page.setViewportSize({ width: 1280, height: 1500 }); await page.waitForTimeout(600);
  for (const [k, lbl] of [['earn', 'Earnings'], ['in', 'Money in'], ['fees', 'Fees'], ['cost', 'Costs']]) {
    await page.getByRole('tab', { name: lbl }).click(); await page.waitForTimeout(1300);
    await page.screenshot({ path: out('fin-desk-' + k) });
  }
}
