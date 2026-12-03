// Fleet page reference: `STEPS=./steps7.mjs node web.mjs fleetpage <off|on> '#fleet'` (the page, invite, manage access, driver documents, log service)
import fs from 'fs';
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const tall = async (n, h = 9000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(700); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await page.waitForTimeout(3000);
  await tall('fleetpage');
  const css = await page.evaluate(() => {
    const KS = ['display', 'gap', 'marginTop', 'marginBottom', 'paddingTop', 'paddingLeft', 'height', 'width', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'backgroundColor', 'backgroundImage', 'borderTopWidth', 'borderTopColor', 'borderLeftWidth', 'borderLeftColor', 'borderTopStyle', 'borderRadius', 'gridTemplateColumns', 'textAlign', 'opacity', 'textTransform'];
    const g = (el) => { const c = getComputedStyle(el); return KS.map((k) => k + ':' + c[k]).filter((x) => !/:(0px|none|normal|auto|start|1)$/.test(x)).join('; '); };
    const o = [];
    const walk = (el, d) => { if (d > 7) return; [...el.children].forEach((k) => { if (k.tagName === 'svg' || k.tagName === 'OPTION') return; o.push(' '.repeat(d * 2) + k.tagName + '.' + String(k.className).slice(0, 40) + ' | ' + g(k) + ' | ' + (k.children.length ? '' : (k.textContent || k.placeholder || '').slice(0, 50))); walk(k, d + 1); }); };
    walk(document.querySelector('#cp-content') || document.querySelector('.cp-content') || document.querySelector('main'), 0);
    return o.join('\n');
  });
  fs.writeFileSync(`ref/css-fleetpage-${theme}.txt`, css);
  const shut = async () => { await page.click('.cp-modal-x'); await page.waitForTimeout(400); };
  const dumpModal = async (n) => {
    const c = await page.evaluate(() => {
      const KS = ['display', 'gap', 'marginTop', 'marginBottom', 'paddingTop', 'paddingLeft', 'height', 'width', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'backgroundColor', 'backgroundImage', 'borderTopWidth', 'borderTopColor', 'borderTopStyle', 'borderRadius', 'gridTemplateColumns', 'textAlign', 'opacity', 'textTransform', 'position'];
      const g = (el) => { const c = getComputedStyle(el); return KS.map((k) => k + ':' + c[k]).filter((x) => !/:(0px|none|normal|auto|start|1|static)$/.test(x)).join('; '); };
      const o = []; const walk = (el, d) => { if (d > 7) return; [...el.children].forEach((k) => { if (k.tagName === 'svg') return; o.push(' '.repeat(d * 2) + k.tagName + '.' + String(k.className).slice(0, 40) + ' | ' + g(k) + ' | ' + (k.children.length ? '' : (k.textContent || k.placeholder || '').slice(0, 50))); walk(k, d + 1); }); };
      walk(document.querySelector('.cp-modal-body'), 0); return o.join('\n');
    });
    fs.writeFileSync(`ref/css-${n}-${theme}.txt`, c);
  };
  await page.locator('[data-da="invite"]').first().click(); await page.waitForTimeout(1200);
  await tall('fleetpage-invite', 2600); await dumpModal('fleetpage-invite');
  await page.getByText('Send invite', { exact: true }).click(); await page.waitForTimeout(1200);
  await tall('fleetpage-invite-ready', 900); await shut();
  await page.locator('[data-da="access"]').first().click(); await page.waitForTimeout(1200);
  await tall('fleetpage-access', 2600); await shut();
  await page.locator('[data-da="docs"]').first().click(); await page.waitForTimeout(1200);
  await tall('fleetpage-docs', 900); await dumpModal('fleetpage-docs'); await shut();
  await page.getByText('+ Log service', { exact: true }).click(); await page.waitForTimeout(800);
  await tall('fleetpage-service', 900); await shut();
}
