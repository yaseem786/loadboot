// Fleet forms reference: `STEPS=./steps6.mjs node web.mjs fleet <off|on> '#fleet'` (Add driver, Add truck, Edit truck)
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const tall = async (n, h = 3600) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(500); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await page.waitForTimeout(2500);
  await page.click('[data-lb="add-driver"]'); await page.waitForTimeout(800);
  await tall('fleet-driver', 900);
  const css = await page.evaluate(() => {
    const g = (el, ks) => { const c = getComputedStyle(el); return ks.map((k) => k + ':' + c[k]).join('; '); };
    const body = document.querySelector('.cp-modal-body'); const o = [];
    [...body.children].forEach((el) => o.push(el.tagName + '.' + el.className + ' | ' + g(el, ['display', 'gap', 'marginTop', 'marginBottom', 'height', 'fontSize', 'fontWeight', 'color', 'gridTemplateColumns']) + ' | ' + (el.textContent || el.placeholder || '').slice(0, 40)));
    return o.join('\n');
  });
  await page.click('.cp-modal-x'); await page.waitForTimeout(400);
  await page.click('[data-lb="add-truck"]'); await page.waitForTimeout(800);
  await tall('fleet-truck');
  const css2 = await page.evaluate(() => {
    const g = (el, ks) => { const c = getComputedStyle(el); return ks.map((k) => k + ':' + c[k]).join('; '); };
    const body = document.querySelector('.cp-modal-body > div'); const o = [];
    const walk = (el, d) => { if (d > 2) return; [...el.children].forEach((k) => { o.push(' '.repeat(d * 2) + k.tagName + '.' + k.className + ' | ' + g(k, ['display', 'gap', 'marginTop', 'marginBottom', 'paddingTop', 'height', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'gridTemplateColumns', 'borderTopColor']) + ' | ' + ((k.children.length ? '' : k.textContent) || k.placeholder || '').slice(0, 40)); if (k.tagName === 'DIV' || k.tagName === 'LABEL') walk(k, d + 1); }); };
    walk(body, 0);
    return o.join('\n');
  });
  (await import('fs')).writeFileSync(`ref/css-fleet-forms-${theme}.txt`, css + '\n\n' + css2);
  // an open-deck reefer-less variant: pick Hotshot, temperature Frozen, liftgate on
  await page.locator('.cp-modal-body select').nth(0).selectOption('Hotshot');
  await page.locator('.cp-modal-body select').filter({ hasText: 'No temperature control' }).selectOption('frozen');
  await page.locator('.cp-modal-body label').filter({ hasText: /^Liftgate$/ }).click();
  await tall('fleet-truck-hotshot');
  await page.click('.cp-modal-x'); await page.waitForTimeout(400);
  await page.getByText('Edit', { exact: true }).last().click(); await page.waitForTimeout(1200);
  await tall('fleet-truck-edit');
}
