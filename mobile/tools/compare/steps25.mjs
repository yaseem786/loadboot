// Boot sheets reference: `STEPS=./steps25.mjs node web.mjs <sms|smserr> <off|on>` — the one-time SMS opt-in card
// (sms-optin.js), then a tap on "Yes, text me". Native twin: `node nat.mjs <sms|smserr> <off|on>`.
export default async function (page, mode, theme) {
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `ref/${mode}-${theme}.png` });
  console.log(await page.evaluate(() => ['.lbsms', '.lbsms h4', '.lbsms p', '.lbsms-b', '.lbsms-b.ghost', '.lbsms-x', '.lbsms a'].map((q) => { const c = getComputedStyle(document.querySelector(q)); return q + ' | ' + [c.color, c.backgroundColor, c.fontSize, c.fontWeight, c.lineHeight, c.opacity, c.borderColor, c.fontFamily.slice(0, 20)].join(' | '); }).join('\n')));
  await page.locator('[data-yes]').click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: `ref/${mode}-yes-${theme}.png` });
  console.log('sheet still up:', await page.locator('.lbsms').count());
}
