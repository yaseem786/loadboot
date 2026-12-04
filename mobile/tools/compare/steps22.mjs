// 0.5 Set a new password — the web's recoveryScreen (boot() opens it when the hash says type=recovery).
// STEPS=./steps22.mjs node web.mjs auth <off|on> '#access_token=x&type=recovery'   (native twin: node nat.mjs reset <off|on>)
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  await page.screenshot({ path: out('reset') });
  const ins = page.locator('input');
  await ins.nth(0).fill('short'); await ins.nth(1).fill('short');
  await page.getByText('Set new password', { exact: true }).click(); await page.waitForTimeout(300);
  await page.screenshot({ path: out('reset-short') });
  await ins.nth(0).fill('newpass123'); await ins.nth(1).fill('newpass124');
  await page.getByText('Set new password', { exact: true }).click(); await page.waitForTimeout(300);
  await page.screenshot({ path: out('reset-mismatch') });
}
