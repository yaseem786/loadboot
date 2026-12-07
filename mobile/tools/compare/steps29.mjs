// Dashboard "Account status" card (premium pass, 7 Dec 2026):
// `STEPS=./steps29.mjs OUT=<dir> PRE=<before|after> node web.mjs <prem|premr|premb> <off|on> '#dashboard'` (W=1280 for a laptop run).
// prem = brand-new carrier, premr = in review with a rejected COI + the reviewer's note, premb = approved (folded, then opened).
// Native twin: `node nat.mjs <prem|premr|premb> <off|on>` → nat/<mode>-dash-*.png.
export default async function (page, mode, theme) {
  const W = +(process.env.W || 360), dir = process.env.OUT || 'ref', pre = process.env.PRE || 'after';
  const name = (s) => `${dir}/${pre}-${s}-${W > 600 ? 'desk' : theme}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  // the favourite-lanes sheet opens by itself 1.6 s in — close it so the page is readable
  const x = page.locator('.cp-modal-x'); if (await x.count()) { await x.first().click().catch(() => {}); await page.waitForTimeout(400); }
  await page.setViewportSize({ width: W, height: W > 600 ? 1100 : 1500 }); await page.waitForTimeout(700);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: name(mode) });
  const head = page.locator('.cp-as-head');
  if (await head.count()) {
    console.log('status card:', (await page.locator('.cp-as').innerText()).replace(/\n+/g, ' | ').slice(0, 600));
    if (mode === 'premb') {
      await head.click(); await page.waitForTimeout(500); await page.screenshot({ path: name(mode + '-open') });
      console.log('remembered:', await page.evaluate(() => localStorage.getItem('lb:acctstatus:ok')));
      console.log('opened:', (await page.locator('.cp-as').innerText()).replace(/\n+/g, ' | ').slice(0, 600));
    }
  }
}
