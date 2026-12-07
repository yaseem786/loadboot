// Fleet plan + Fleet optimization cards: `STEPS=./steps33.mjs OUT=<dir> PRE=<before|after> node web.mjs <prem|premn|premb> <off|on> '#fleet'`
export default async function (page, mode, theme) {
  const dir = process.env.OUT || 'ref', pre = process.env.PRE || 'after';
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(3000);
  await page.addStyleTag({ content: '.cp-tabbar,.lb-tour-help,[class*="tour"],#lb-chat-launcher,.lbc-launcher{display:none!important}' });
  const cards = page.locator('.cp-card.cp-fp');
  const n = await cards.count();
  for (let i = 0; i < n; i++) await cards.nth(i).screenshot({ path: `${dir}/${pre}-${mode}-${i ? 'opt' : 'plan'}-${process.env.W ? 'desk' : theme}.png` });
  console.log('cards', n);
}
