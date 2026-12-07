// Premium pass, "Know your number" + profile strength / preference questions (web twin of nat.mjs prem / premb):
// `STEPS=./steps30.mjs OUT=<folder> PFX=<before|after> node web.mjs <prem|premb> <off|on> '#dashboard'` (W=1280 for a laptop).
// prem = nothing entered (the question, 0 % strength, the lanes sheet with "Dallas, TX" typed); premb = the break-even answer, 75 %.
export default async function (page, mode, theme) {
  const dir = process.env.OUT || 'ref', pfx = process.env.PFX || 'after', W = +(process.env.W || 360);
  const tag = W > 600 ? 'desk' : theme;
  const out = (n) => `${dir}/${pfx}-${mode}-${n}-${tag}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  // a sheet may open by itself 1.6 s in (the next unanswered question): shut it for the card shots
  const x = page.locator('#psxModal #psxX'); if (await x.count()) { await x.first().click(); await page.waitForTimeout(500); }
  const mark = async () => page.evaluate(() => {
    let el = document.querySelector('[data-lbe="card"]');
    if (!el) { el = document.querySelector('.lbe-go, .lbe-edit'); while (el && !/padding:\s*16px 18px/.test(el.getAttribute('style') || '')) el = el.parentElement; }
    if (el) el.setAttribute('data-shot', 'econ');
  });
  await page.setViewportSize({ width: W, height: 3000 }); await page.waitForTimeout(600);
  // fixed page chrome (tab bar, the "?" help bubble) would sit on top of an element screenshot: hide everything fixed outside the sheet
  const tidy = () => page.evaluate(() => { document.querySelectorAll('body *').forEach((el) => { if (getComputedStyle(el).position === 'fixed' && !el.closest('#psxModal') && !el.querySelector('[data-shot]')) el.style.visibility = 'hidden'; }); });
  await mark(); await tidy();
  await mark();
  const econ = page.locator('[data-shot="econ"]');
  if (await econ.count()) await econ.screenshot({ path: out('econ') }); else console.log('NO ECON CARD');
  if (mode === 'premb' && await page.locator('.lbe-edit').count()) {
    await page.locator('.lbe-edit').click(); await page.waitForTimeout(400); await mark();
    await page.locator('.lbe-go').click(); await page.waitForTimeout(300); // empty → the error line
    await page.locator('[data-shot="econ"]').screenshot({ path: out('econ-edit') });
  }
  const card = page.locator('.psx-card');
  if (!(await card.count())) { console.log('NO STRENGTH CARD'); return; }
  await card.screenshot({ path: out('strength') });
  await page.setViewportSize({ width: W, height: W > 600 ? 900 : 780 }); await page.waitForTimeout(300);
  await card.click({ position: { x: 20, y: 20 } }); await page.waitForTimeout(700); await tidy();
  await page.locator('#psxModal .psx-sheet').evaluate((el) => { el.style.maxHeight = 'none'; });
  await page.setViewportSize({ width: W, height: 1100 }); await page.waitForTimeout(400);
  await page.locator('#psxModal .psx-sheet').screenshot({ path: out('checklist') });
  await page.setViewportSize({ width: W, height: W > 600 ? 900 : 780 }); await page.waitForTimeout(300);
  await page.locator('#psxModal .psx-row[data-sec="lanes"]').click(); await page.waitForTimeout(900);
  await page.locator('#mxFrom').fill('Dallas, TX'); await page.waitForTimeout(200);
  await page.locator('#psxModal .psx-sheet').screenshot({ path: out('lanes') });
  await page.locator('#mxTo').fill('Atlanta, GA'); await page.locator('#mxAddLane').click(); await page.waitForTimeout(300);
  await page.locator('#psxModal .psx-sheet').screenshot({ path: out('lanes-added') });
}
