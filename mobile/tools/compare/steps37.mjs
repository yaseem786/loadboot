// Carrier sees a dispatch hold (bl_disp_0654, 12 Dec 2026):
//   `HOLD=1 STEPS=./steps37.mjs node web.mjs dispw <off|on> '#dispatcher'`   (HOLD=noreason = an old internal reason: no reason shown)
// Shots: ref/hold-*.png. Prints the hero's words, that no "being matched" text is left, and where the WhatsApp button goes.
export default async function (page, mode, theme) {
  const tag = (process.env.HOLD === 'noreason' ? 'noreason-' : process.env.HOLD ? '' : 'nohold-') + theme;
  await page.waitForTimeout(3000);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  console.log('state:', await page.locator('.dx-state').innerText(), '· note:', (await page.locator(process.env.HOLD ? '.dx-hold' : '.dx-note').innerText()).replace(/\n/g, ' | '));
  console.log('numbers:', (await page.locator('.dx-nums').innerText()).replace(/\n/g, ' | '));
  console.log('being matched / taking longer left on the page:', await page.getByText(/yours is being matched|TAKING LONGER|ASSIGNING/).count(), '(must be 0)');
  console.log('page width', await page.evaluate(() => innerWidth + ' / ' + document.documentElement.scrollWidth));
  await page.screenshot({ path: `ref/hold-top-${tag}.png` });
  await page.evaluate(() => { window.open = (u) => { console.log('OPENS ' + decodeURIComponent(u)); return null; }; });
  page.on('console', (m) => { if (m.text().startsWith('OPENS')) console.log(m.text().slice(0, 150)); });
  if (process.env.HOLD) await page.locator('.dx-hold .hb').click(); await page.waitForTimeout(300);
  await page.evaluate(() => { location.hash = '#dashboard'; }); await page.waitForTimeout(2500);
  const card = page.locator('.dc-card'); if (await card.count()) { await card.first().scrollIntoViewIfNeeded(); console.log('dashboard card:', (await card.first().innerText()).replace(/\n/g, ' | ').slice(0, 220)); await page.screenshot({ path: `ref/hold-card-${tag}.png` }); } else console.log('no dashboard card');
}
