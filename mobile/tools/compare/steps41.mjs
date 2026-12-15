// Health engine Phase 5 (bl_health_0712): the Trust profile card - "Open to book" instead of the old Trust /100.
// `STEPS=./steps41.mjs node web.mjs rate <off|on> '#health'` (NOTOPEN=1 = a suspended / held account). Native twin: `node nat.mjs brokers <off|on>`.
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const t = page.getByText('Trust profile', { exact: true }).first();
  await t.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.evaluate(() => { const e = [...document.querySelectorAll('*')].find((x) => x.textContent === 'Trust profile'); if (e) e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'ref/brokers-' + theme + (process.env.NOTOPEN ? '-notopen' : '') + '.png' });
}
