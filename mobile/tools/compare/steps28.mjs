// Premium pass, sign-in + two-factor (7 Dec 2026). Native twin: `node nat.mjs unconf <off|on>` and the 2FA part of `node nat.mjs premb <off|on>`.
//   STEPS=./steps28.mjs OUT=ref node web.mjs unconf <off|on>            — sign in with an unconfirmed email → the confirm card → Send again → a fresh sign-up
//   STEPS=./steps28.mjs OUT=ref node web.mjs sett <off|on> '#settings'  — Enable → the set-up dialog, Copy the key, a wrong code, close + reopen (same key), 123456
// OUT = screenshot folder, PRE = file-name prefix (before- / after-), W=1280 for a laptop-width run.
export default async function (page, mode, theme) {
  const dir = process.env.OUT || 'ref', pre = process.env.PRE || '', suf = +(process.env.W || 360) > 600 ? 'desk' : theme;
  const out = (n) => `${dir}/${pre}${n}-${suf}.png`;
  const shot = async (n, full = true) => { await page.waitForTimeout(350); await page.screenshot({ path: out(n), fullPage: full }); };
  if (mode === 'unconf') {
    await page.click('.cp-rolecard'); await page.waitForTimeout(400);
    await page.getByPlaceholder('you@company.com').fill('sam@newroad.com'); await page.getByPlaceholder('Password').fill('secret-123');
    await page.locator('.cp-btn.cp-btn-lg').click(); await page.waitForTimeout(1500);
    await shot('unconf-signin');
    const again = page.getByText('Send confirmation link again');
    if (await again.count()) { await again.click(); await page.waitForTimeout(1200); await shot('unconf-resent'); }
    await page.getByText('Create an account').click(); await page.waitForTimeout(400);
    await page.getByPlaceholder('Company / carrier name').fill('New Road LLC'); await page.getByPlaceholder('Your full name').fill('Sam Carter'); await page.getByPlaceholder('Mobile number').fill('8155550142');
    await page.locator('.cp-btn.cp-btn-lg').click(); await page.waitForTimeout(1500);
    await shot('unconf-created');
    const wrong = page.getByText('Create the account again');
    if (await wrong.count()) { await wrong.click(); await page.waitForTimeout(400); console.log('wrong address →', await page.locator('.cp-auth-card h1').last().textContent()); }
    return;
  }
  // two-factor set-up
  const later = page.getByText('Maybe later', { exact: true }); if (await later.count()) { await later.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const enable = page.getByText('Enable', { exact: true }).first();
  await enable.scrollIntoViewIfNeeded(); await enable.click(); await page.waitForTimeout(1500);
  const key = async () => { const k = page.locator('.cp-pa-key'); return ((await (await k.count() ? k : page.locator('.cp-modal-body')).innerText()).replace(/\s+/g, '').match(/[A-Z2-7]{32}/) || [])[0]; };
  const k1 = await key();
  await shot('2fa', false);
  const copy = page.getByText('Copy the key');
  if (await copy.count()) { await copy.click(); await page.waitForTimeout(500); }
  await page.locator('.cp-modal-body input').fill('654321'); await shot('2fa-copied', false);
  await page.locator('.cp-modal-body .cp-btn').last().click(); await page.waitForTimeout(1200);
  await shot('2fa-wrong', false);
  await page.click('.cp-modal-x'); await page.waitForTimeout(500);
  await enable.click(); await page.waitForTimeout(1500);
  const k2 = await key();
  console.log('key on first open:', k1, '| after close + reopen:', k2, k1 === k2 ? '→ SAME key' : '→ NEW key (re-enrolled)');
  await shot('2fa-reopen', false);
  await page.locator('.cp-modal-body input').fill('123456');
  await page.locator('.cp-modal-body .cp-btn').last().click(); await page.waitForTimeout(2000);
  await shot('2fa-done', false);
}
