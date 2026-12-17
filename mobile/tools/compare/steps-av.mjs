import fs from 'fs';
import { cardShot, LABEL } from './avail-states.mjs';
export default async function (page, mode, theme) {
  const av = process.env.AV; fs.mkdirSync('av', { recursive: true });
  await page.waitForTimeout(2500); const vp = page.viewportSize(); await page.setViewportSize({ width: vp.width, height: 3000 }); await page.waitForTimeout(800);
  await cardShot(page, LABEL[av], `av/web-${av}-${theme}.png`);
  const x = page.locator('[data-lb="avail-card"] button[aria-label="Hide"]');
  if (await x.count()) { await x.first().click(); await page.waitForTimeout(600); console.log('after X, card count:', await page.locator('[data-lb="avail-card"]').count()); }
}
