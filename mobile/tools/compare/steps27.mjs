// Scan to PDF → "Attach to my documents" / "Attach to a trip (BOL / POD)" (6 Dec 2026):
// `STEPS=./steps27.mjs node web.mjs docs <off|on> '#documents'`. Adds two camera pages from a generated JPEG, builds the
// PDF, opens both destination lists, submits into the suggested row and attaches to a delivered trip as POD; every
// upload request (storage + RPC body) is printed so the routing can be checked.
import fs from 'fs';
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall } = tools(page, theme);
  page.on('dialog', (d) => d.accept());
  page.on('request', (r) => {
    const u = r.url();
    if (/\/storage\/v1\/object\//.test(u) && r.method() === 'POST') console.log('STORAGE', decodeURIComponent(u.split('/object/')[1]));
    const m = u.match(/\/rpc\/(cc_pocket_upload_pod|cc_pocket_upload_trip_doc|carrier_upload_document|cc_carrier_upload_document|[a-z_]*upload[a-z_]*)$/);
    if (m) console.log('RPC', m[1], r.postData());
  });
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const jpg = 'ref/scan-page.jpg';
  if (!fs.existsSync(jpg)) await page.screenshot({ path: jpg, type: 'jpeg', quality: 70 });
  const cam = page.locator('input[type=file][capture=environment]').first();
  const makePdf = async () => {
    await cam.setInputFiles(jpg); await page.waitForTimeout(300);
    await cam.setInputFiles(jpg); await page.waitForTimeout(300);
    await page.getByText('Make PDF', { exact: true }).click(); await page.waitForTimeout(1500);
  };
  await makePdf();
  await page.locator('[data-lb="scan-to-docs"]').scrollIntoViewIfNeeded();
  await tall('scan-ready', 1400);
  await page.locator('[data-lb="scan-to-docs"]').click(); await page.waitForTimeout(700);
  await tall('scan-where', 1600);
  await page.getByText('Suggested', { exact: true }).first().click(); await page.waitForTimeout(900);
  await tall('scan-submit', 1600);
  await page.getByText('Submit for review', { exact: true }).click(); await page.waitForTimeout(4000);
  await tall('scan-after-doc', 2400);
  // trip: build a fresh PDF (the reload after the submit cleared the card)
  await page.waitForTimeout(1000);
  await makePdf();
  await page.locator('[data-lb="scan-to-trip"]').click(); await page.waitForTimeout(1200);
  await tall('scan-trips', 1400);
  await page.getByText('Chicago, IL → Nashville, TN', { exact: true }).click(); await page.waitForTimeout(1000);
  await tall('scan-trip-kind', 1400);
  await page.getByText('Attach to this trip', { exact: true }).click(); await page.waitForTimeout(2500);
  await tall('scan-after-trip', 1400);
}
