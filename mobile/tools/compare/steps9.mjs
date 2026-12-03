// Documents reference: `STEPS=./steps9.mjs node web.mjs docs <off|on> '#documents'` — the page, My uploads open, the
// Resubmit popup, the W-9 wizard (steps 1–2), the agreement, the FMCSA popup (Change on the authority).
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, dump } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall('docs'); await dump('docs', '.cp-content');
  await page.getByText('My uploads — review status').click(); await page.waitForTimeout(1200);
  await tall('docs-uploads');
  const x = async () => { await page.locator('.cp-modal-x').last().click(); await page.waitForTimeout(500); };
  await page.getByText('Resubmit', { exact: true }).first().click(); await page.waitForTimeout(800);
  await tall('docs-submit', 1800); await dump('docs-submit', '.cp-modal-body'); await x();
  await page.getByText('Start your W-9', { exact: true }).first().click(); await page.waitForTimeout(800);
  await tall('docs-w9-1', 1200); await dump('docs-w9', '.cp-modal-body');
  await page.getByText('Me, personally').click(); await page.getByText('Continue', { exact: true }).click(); await page.waitForTimeout(500);
  await tall('docs-w9-2', 1200); await x();
  await page.getByText('Sign', { exact: true }).first().click(); await page.waitForTimeout(800);
  await tall('docs-agr', 1400); await dump('docs-agr', '.cp-modal-body'); await x();
  await page.getByText('Change', { exact: true }).first().click(); await page.waitForTimeout(800);
  await tall('docs-fmcsa', 1200); await x();
}
