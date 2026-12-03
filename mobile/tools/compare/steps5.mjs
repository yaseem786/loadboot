// My Loads reference: `STEPS=./steps5.mjs node web.mjs trips <off|on> '#trips'` (list, open tools, panels, sheets + computed CSS)
import fs from 'fs';
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const tall = async (n, h = 4200) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(600); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await page.waitForTimeout(1500);
  await tall('trips-list');
  const css = await page.evaluate(() => {
    const P = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderTopWidth', 'borderRadius', 'padding', 'margin', 'fontSize', 'fontWeight', 'lineHeight', 'boxShadow', 'width', 'height', 'gap', 'minHeight', 'letterSpacing'];
    const q = (sel, i = 0) => { const e = document.querySelectorAll(sel)[i]; if (!e) return sel + ' — none'; const c = getComputedStyle(e); return sel + '[' + i + '] ' + P.map((k) => k + ':' + c[k]).join(' | '); };
    const t0 = document.querySelector('.cp-trip');
    const kids = (e, d = 0) => !e || d > 3 ? [] : [...e.children].flatMap((c) => { const s = getComputedStyle(c); return ['  '.repeat(d) + c.tagName + '.' + (c.className || '') + ' "' + (c.childElementCount ? '' : (c.textContent || '').slice(0, 30)) + '" ' + ['color', 'backgroundColor', 'backgroundImage', 'fontSize', 'fontWeight', 'padding', 'margin', 'borderRadius', 'borderTopColor', 'borderTopWidth', 'height', 'width'].map((k) => k + ':' + s[k]).join('|'), ...kids(c, d + 1)]; });
    return [q('.cp-card'), q('.cp-trip'), q('.cp-trip', 3), q('.cp-trip-slim'), q('.cp-steps'), q('.cp-step-dot', 0), q('.cp-step-dot', 1), q('.cp-step-lbl', 0), q('.cp-step-lbl', 2), q('.cp-step-line', 0), q('.cp-step-line', 1), q('.cp-trip-actions'), q('.cp-trip-actions > *', 0), q('.cp-trip-actions > .ghost', 0), ...kids(t0)].join('\n');
  });
  fs.writeFileSync(`ref/css-trips-${theme}.txt`, css);
  const first = page.locator('.cp-trip').first();
  await first.getByText('Documents & tools').click(); await page.waitForTimeout(300);
  await first.getByText('Arrive / depart').click(); await first.getByText('Report issue').click(); await first.getByText('Pay claims').click(); await page.waitForTimeout(1500);
  await first.getByText('Reloads').count();
  await tall('trips-open');
  const third = page.locator('.cp-trip').nth(2);
  await third.getByText('Proof of delivery').click(); await third.getByText('⭐ Rate').count();
  await third.getByText('Documents & tools').click(); await third.getByText('⭐ Rate').click(); await page.waitForTimeout(1200);
  await tall('trips-pod');
  const sheet = async (btn, n, from = first) => { await from.getByText(btn, { exact: false }).first().click(); await page.waitForTimeout(1300); await page.screenshot({ path: out(n) }); await page.click('.cp-modal-x'); await page.waitForTimeout(400); };
  await sheet('Start your trip', 'trips-start');
  await sheet('Dispatch pack', 'trips-dpack');
  await sheet('Cancel load', 'trips-cancel');
  await sheet('Emergency', 'trips-emergency');
  await sheet('Contact', 'trips-contact');
  await sheet('Settlement', 'trips-settle');
  await sheet('Dispatch sheet', 'trips-sheet');
  await sheet('Rate con', 'trips-rc');
  await sheet('History', 'trips-history');
  await sheet('Assign driver/truck', 'trips-assign');
  await sheet('Delivery docs', 'trips-ddocs', third);
}
