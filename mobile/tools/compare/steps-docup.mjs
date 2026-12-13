// Onboarding documents: the pressed button says Checking / Uploading, and Change on an uploaded file retires the old one (13 Dec 2026).
// `NEW=1 STEPS=./steps-docup.mjs node web.mjs onb <off|on> '#onboarding'`
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await page.route('**/*', async (route) => {
    const rq = route.request(), u = new URL(rq.url());
    if (rq.method() === 'OPTIONS') return route.fallback();
    if (u.pathname === '/rest/v1/documents' && rq.method() === 'GET') return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify([{ id: 'old-noa-1', type: 'noa', file_name: 'noa-old.pdf', status: 'pending', created_at: new Date().toISOString() }, { id: 'gone-1', type: 'noa', file_name: 'noa-older.pdf', status: 'superseded' }]) });
    if (u.pathname === '/rest/v1/documents' && rq.method() === 'POST') { console.log('documents insert', rq.postData()); return route.fulfill({ status: 201, headers: cors, contentType: 'application/json', body: '[]' }); }
    if (u.pathname === '/rest/v1/rpc/carrier_replace_document') { console.log('REPLACE rpc', rq.postData()); return route.fulfill({ headers: cors, contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.pathname.startsWith('/storage/v1/object/')) { console.log('storage', rq.method(), u.pathname.slice(0, 60)); await wait(3500); return route.fulfill({ headers: cors, contentType: 'application/json', body: '{"Key":"documents/x"}' }); }
    return route.fallback();
  });
  await page.evaluate(() => { sessionStorage.setItem('lb:onb:jump', '4'); location.hash = '#dashboard'; }); await page.waitForTimeout(700);
  await page.evaluate(() => { location.hash = '#onboarding'; }); await page.waitForTimeout(3000);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  console.log('list rows:', await page.locator('.cp-row').filter({ hasText: 'noa-' }).allInnerTexts());
  const texts = async (tag) => console.log(tag, JSON.stringify(await page.locator('button').evaluateAll((els) => els.filter((e) => /Checking|Uploading|^Change$|^Upload$/.test(e.textContent)).map((e) => e.textContent + (e.disabled ? ' [off]' : '')))));
  const pdf = { name: 'noa-new.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') };
  const fc = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Change', exact: true }).last().click(); // the uploaded file's own Change
  await (await fc).setFiles(pdf);
  await page.waitForTimeout(1200); await texts('checking');
  const go = page.getByRole('button', { name: /Upload to Factoring NOA/ }); if (await go.count()) await go.click();
  for (const t of [300, 1500, 3000, 5000, 8000]) { await page.waitForTimeout(t === 300 ? 300 : 1500); await texts('t+' + t); if (t === 3000) await page.screenshot({ path: `ref/docup-${theme}.png` }); }
}
