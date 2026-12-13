// Onboarding: required blanks turn red after a refused Continue (13 Dec 2026).
// `NEW=1 COIMISS=1 STEPS=./steps-req.mjs node web.mjs onb <off|on> '#onboarding'` — web twin of `REQ=1 NEW=1 node nat.mjs onb <off|on>`.
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  for (const n of [0, 1, 2, 3, 4]) {
    await page.evaluate((n) => { sessionStorage.setItem('lb:onb:jump', String(n)); location.hash = '#dashboard'; }, n); await page.waitForTimeout(700);
    await page.evaluate(() => { location.hash = '#onboarding'; }); await page.waitForTimeout(3000);
    const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
    await page.getByText(/^(Verify & continue|Save & continue)$/).click(); await page.waitForTimeout(n === 0 ? 2500 : 1500);
    console.log('step', n + 1, 'red:', await page.locator('.ob2-bad').evaluateAll((els) => els.map((e) => e.getAttribute('data-ob') || e.getAttribute('data-lb'))));
    await page.screenshot({ path: `ref/req-${n + 1}-${theme}.png` });
    await page.setViewportSize({ width: 360, height: 5000 }); await page.waitForTimeout(500);
    await page.screenshot({ path: `ref/req-${n + 1}-tall-${theme}.png` });
    await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300);
    if (n === 1) { // typing clears the red on that answer only
      await page.getByLabel('Home base (city, ST)').fill('Dallas, TX'); await page.waitForTimeout(300);
      console.log('after typing home base:', await page.locator('.ob2-bad').evaluateAll((els) => els.map((e) => e.getAttribute('data-ob'))));
    }
  }
}
