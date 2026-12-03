// Account reference: `STEPS=./steps11.mjs node web.mjs acct <off|on> '#account'` — the whole page, the dispatch form open,
// the payout sheet, and the two confirm dialogs (auto-pay, change verified details).
import { tools } from './lib.mjs';
export default async function (page, mode, theme) {
  const { tall, dump } = tools(page, theme);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await tall('acct-0', 7000); await dump('acct-0', '.acx');
  const ed = page.locator('.lbp-btn').first(); if (await ed.count()) { await ed.click(); await page.waitForTimeout(600); }
  await tall('acct-1', 8200); await dump('acct-1', '#s-disp');
  await page.locator('#acx-addpay').click(); await page.waitForTimeout(800);
  await page.screenshot({ path: `ref/acct-pay-${theme}.png` });
  await dump('acct-pay', 'body > div:last-of-type');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelectorAll('.cp-modal-ov,.modal-ov,[class*=modal]').forEach((x) => { if (getComputedStyle(x).position === 'fixed') x.remove(); }));
  await page.locator('#acx-autopay').click(); await page.waitForTimeout(500);
  await page.screenshot({ path: `ref/acct-ap-${theme}.png` });
  await page.locator('#lbc-no').click(); await page.waitForTimeout(300);
  const ch = page.locator('#acx-bizchange'); if (await ch.count()) { await ch.click(); await page.waitForTimeout(500); await page.screenshot({ path: `ref/acct-biz-${theme}.png` }); await page.locator('#lbc-no').click(); }
  // bl_acct_0624: the two saves the page used to drop — print what is sent and what the page says
  page.on('request', (r) => { if (/rpc\/(cc_set_my_business|update_my_carrier_profile)/.test(r.url())) console.log('RPC', r.url().split('/rpc/')[1], r.postData()); });
  await page.evaluate(() => document.querySelectorAll('.cp-modal-ov,.modal-ov,[class*=modal]').forEach((x) => { if (getComputedStyle(x).position === 'fixed') x.remove(); }));
  await page.locator('#acx-etype').selectOption('corporation');
  await page.locator('#acx-bizsave').click(); await page.waitForTimeout(800);
  console.log('BIZ MSG:', await page.locator('#acx-bizmsg').textContent());
  await page.locator('#acx-phone').fill('(214) 555-0199');
  await page.locator('#acx-profsave').click(); await page.waitForTimeout(700);
  console.log('PROFILE TOAST:', await page.locator('#acx-toast').textContent());
}
