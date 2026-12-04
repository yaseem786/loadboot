// 0.6 Two-factor check reference: `STEPS=./steps26.mjs node web.mjs mfa <off|on>` — the gate, a short code, a wrong
// code (the server's refusal), then 123456. Native twin: `node nat.mjs mfa <off|on>`.
export default async function (page, mode, theme) {
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `ref/mfa-${theme}.png` });
  const inp = page.locator('input.cp-in');
  await inp.fill('12'); await page.getByText('Verify', { exact: true }).click(); await page.waitForTimeout(300);
  await page.screenshot({ path: `ref/mfa-short-${theme}.png` });
  await inp.fill('654321'); await page.getByText('Verify', { exact: true }).click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: `ref/mfa-wrong-${theme}.png` });
  await inp.fill('123456'); await page.getByText('Verify', { exact: true }).click(); await page.waitForTimeout(3000);
  await page.screenshot({ path: `ref/mfa-ok-${theme}.png` });
}
