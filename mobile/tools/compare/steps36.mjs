// Fee invoices: PDF · Packet · Dispute on one line (12 Dec 2026): `STEPS=./steps36.mjs node web.mjs finance <off|on> '#finance'`.
// Prints each invoice's button boxes (same top = same line). Shots: ref/inv3-*.png. `W=1280` = desktop.
export default async function (page, mode, theme) {
  const W = +(process.env.W || 360); const tag = (W > 600 ? 'desk-' : '') + theme;
  if (W > 600) await page.setViewportSize({ width: W, height: 900 });
  await page.waitForTimeout(3000);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.getByRole('tab', { name: 'Fees' }).click(); await page.waitForTimeout(1800);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.fin-inv3')].map((r) => [...r.querySelectorAll('.cp-btn')].map((x) => { const q = x.getBoundingClientRect(); return x.textContent.trim() + ' ' + Math.round(q.width) + 'w@' + Math.round(q.top - r.getBoundingClientRect().top) + (x.scrollWidth > x.clientWidth ? ' CLIPPED' : ''); }).join(' | ')));
  rows.forEach((r) => console.log('invoice:', r));
  console.log('page width', await page.evaluate(() => innerWidth + ' / ' + document.documentElement.scrollWidth));
  await page.evaluate(() => document.querySelector('.fin-inv3').closest('.cp-trip').scrollIntoView({ block: 'start' })); await page.mouse.wheel(0, -90);
  await page.waitForTimeout(500); await page.screenshot({ path: `ref/inv3-${tag}.png` });
}
