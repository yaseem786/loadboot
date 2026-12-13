// Onboarding entry: `STEPS=./steps38.mjs node web.mjs onb <off|on> '#onboarding'` (canned stage in_review → the application
// status page; add DOCSMIX=1 for a rejected document, DOCSOK=1 for everything in review). With `STAGE=pending` the wizard
// opens on the first step that still has a required answer open. Native twin: `node nat.mjs onbst <off|on>`.
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await tall('onb-entry', 2600);
  const fix = page.getByText('Upload the corrected one', { exact: true });
  if (await fix.count()) { await fix.first().click(); await page.waitForTimeout(2000); await tall('onb-entry-fix', 2600); }
}
