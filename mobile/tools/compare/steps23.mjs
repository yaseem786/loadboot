// 0.9 Driver invite — app/carrier/driver-invite.html. Native twin: node nat.mjs <inv|invold|invbad|invjoin> <off|on>
// STEPS=./steps23.mjs node web.mjs <inv|invold|invbad> off 'driver-invite.html?t=ab12cd34ef56ab12cd34ef56ab12cd34&c=c0ffee00c0ffee00'
// (the page is always dark, so `off` is enough; the joined screen differs on purpose — the web shows "install the app" steps)
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  await page.screenshot({ path: out(mode) });
  if (mode !== 'inv') return;
  const ins = page.locator('input');
  await ins.nth(0).fill('Marcus Reed'); await ins.nth(1).fill('marcus@gmail.com'); await ins.nth(2).fill('short');
  await page.getByText('Create driver account & join', { exact: true }).click(); await page.waitForTimeout(300);
  await page.screenshot({ path: out('inv-short') });
  await ins.nth(2).fill('drive12345');
  await page.getByText('Create driver account & join', { exact: true }).click(); await page.waitForTimeout(3000);
  await page.screenshot({ path: out('inv-joined'), fullPage: true });
}
