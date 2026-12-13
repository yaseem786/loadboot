// Popup forms: required blanks turn red after a refused Save / Post (13 Dec 2026).
// `STEPS=./steps-req2.mjs node web.mjs fleet <off|on> '#fleet'` (Add driver, Add truck) and
// `STEPS=./steps-req2.mjs node web.mjs post <off|on> '#tab/loads'` (the full posting form) — web twin of `REQ=1 node nat.mjs <fleet|post> <off|on>`.
export default async function (page, mode, theme) {
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  page.on('dialog', (d) => d.accept());
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const red = async (n, h) => {
    await page.waitForTimeout(900);
    console.log(n, 'red:', await page.locator('.lb-req-on, [style*="248, 113, 113"]').evaluateAll((els) => els.map((e) => e.placeholder || e.getAttribute('aria-label') || e.tagName + '.' + e.className.replace(' lb-req-on', ''))), '· notes:', await page.locator('.lb-req').count());
    await page.screenshot({ path: `ref/req-${n}-${theme}.png` });
    if (h) { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(500); await page.screenshot({ path: `ref/req-${n}-tall-${theme}.png` }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); }
  };
  await page.waitForTimeout(2500);
  if (mode === 'fleet') {
    await page.click('[data-lb="add-driver"]'); await page.waitForTimeout(800);
    await page.locator('.cp-modal').getByRole('button', { name: 'Save', exact: true }).click(); await red('driver');
    await page.getByPlaceholder('Driver name *').fill('Marcus Reed'); await page.getByPlaceholder('License #').fill('TX1234567');
    await page.locator('.cp-modal').getByRole('button', { name: 'Save', exact: true }).click(); await red('driver-state');
    await page.click('.cp-modal-x'); await page.waitForTimeout(400);
    await page.click('[data-lb="add-truck"]'); await page.waitForTimeout(800);
    await page.locator('.cp-modal').getByRole('button', { name: /^Save/ }).last().click(); await red('truck', 3600);
  } else {
    await page.locator('.cp-tabbar').getByText('Load Board').click(); await page.waitForTimeout(3500);
    await page.getByText('Available loads').click(); await page.waitForTimeout(500);
    await page.getByText('+ Post availability', { exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.getByText('More details', { exact: true }).click(); await page.waitForTimeout(1500);
    await page.locator('.cp-modal select').nth(1).selectOption(''); // no truck picked
    for (const d of await page.locator('.cp-modal input[type=date]').all()) await d.fill('');
    await page.locator('.cp-modal').getByRole('button', { name: /^(Post availability|Save changes)$/ }).click(); await red('post', 2600);
  }
}
