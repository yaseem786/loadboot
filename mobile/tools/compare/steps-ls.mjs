import fs from 'fs';
import { PRESS, planShot, tileShot } from './live-states.mjs';
export default async function (page, mode, theme) {
  const ls = process.env.LS; fs.mkdirSync('ls', { recursive: true });
  await page.waitForTimeout(2500);
  await planShot(page, `ls/web-plan-${ls}.png`);
  if (ls === 'none') await tileShot(page, 'ls/web-tiles.png');
  if (PRESS[ls]) {
    const vp = page.viewportSize(); await page.setViewportSize({ width: vp.width, height: 1100 });
    await page.getByText(PRESS[ls], { exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.screenshot({ path: `ls/web-sheet-${ls}.png` });
    if (ls === 'one') { await page.getByText('Post backhaul', { exact: true }).first().click(); await page.waitForTimeout(1500); await page.screenshot({ path: 'ls/web-backhaul.png' }); }
  }
  if (ls === 'some') {   // the daily quick post with one truck already live
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.evaluate(() => { location.hash = '#loads'; }); await page.waitForTimeout(2500);
    await page.getByText('+ Post availability', { exact: true }).first().dispatchEvent('click'); await page.waitForTimeout(1500);
    await page.screenshot({ path: 'ls/web-quick-some.png' });
  }
}
