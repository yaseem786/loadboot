// Finance reference: `STEPS=./steps8.mjs node web.mjs finance <off|on> '#finance'` — the six sections, an open trip statement,
// the cost model, the fee-invoice pay panel, the factoring packet popup.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, dump } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await page.getByText('Chicago, IL → Nashville, TN').first().click(); await page.waitForTimeout(500);
  await page.getByText('⚙ Cost model').click(); await page.waitForTimeout(800);
  await tall('fin-earn'); await dump('fin-earn', '.cp-content');
  for (const [k, lbl] of [['in', '📥 Money in'], ['cost', '📤 Costs'], ['acct', '📒 Accounting'], ['tax', '🧾 Taxes'], ['pay', '👥 Payroll']]) {
    await page.getByText(lbl, { exact: true }).click(); await page.waitForTimeout(1500);
    await tall('fin-' + k); await dump('fin-' + k, '[data-tour="fin-summary"]');
  }
  await page.locator('button', { hasText: 'Pay now' }).first().click(); await page.waitForTimeout(1500);
  await page.getByText('Dispute', { exact: true }).nth(1).click().catch(() => {}); await page.waitForTimeout(500);
  await tall('fin-paynow'); await dump('fin-fees', '.cp-content > div > .cp-card:last-child');
  await page.getByText('Factoring packet').first().click(); await page.waitForTimeout(1200);
  await tall('fin-packet', 1400); await dump('fin-packet', '.cp-modal-body');
}
