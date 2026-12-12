// Account → Message language (bl_ui_0650, 12 Dec 2026): `STEPS=./steps35.mjs node web.mjs acct <off|on> '#account'`.
// Canned: no language picked yet → Choose → Punjabi → Save → the row reads it → Change shows it ticked.
// `NOLANG=1` = a server without msg_lang_get: the row must not show. `W=1280` = desktop. Shots: ref/mlang-*.png.
export default async function (page, mode, theme) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const json = (r, b, status = 200) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(b) });
  let lang = null; const off = !!process.env.NOLANG;
  await page.route('**/rest/v1/rpc/msg_lang_get', (r) => off ? json(r, { code: 'PGRST202', message: 'Could not find the function public.msg_lang_get' }, 404) : json(r, lang));
  await page.route('**/rest/v1/rpc/msg_lang_set', (r) => { lang = JSON.parse(r.request().postData() || '{}').p_lang; console.log('msg_lang_set', lang); return json(r, { lang }); });
  const W = +(process.env.W || 360); const tag = (W > 600 ? 'desk-' : '') + theme;
  if (W > 600) await page.setViewportSize({ width: W, height: 900 });
  await page.reload(); await page.waitForTimeout(3000);   // the routes above must be in place before the page's one msg_lang_get
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const row = page.locator('#acx-mlang-row');
  console.log('row shown:', await row.isVisible(), off ? '(must be false)' : '(must be true)');
  if (off) return;
  const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: `ref/mlang-${n}-${tag}.png` }); };
  await row.scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector('#s-notif').scrollIntoView({ block: 'center' }));
  console.log('row:', (await row.innerText()).replace(/\n/g, ' | '));
  console.log('page width', await page.evaluate(() => innerWidth + ' / ' + document.documentElement.scrollWidth));
  await shot('1-row');
  await page.locator('#acx-mlang').click(); await shot('2-sheet');
  console.log('cta:', await page.locator('.tc-lgo').innerText(), '· disabled before a pick:', await page.locator('.tc-lgo').isDisabled());
  await page.locator('.tc-lrow[lang=pa]').click(); await page.locator('.tc-lgo').click(); await page.waitForTimeout(500);
  console.log('row:', (await row.innerText()).replace(/\n/g, ' | '), '· toast:', await page.locator('#acx-toast').textContent());
  await shot('3-saved');
  await page.locator('#acx-mlang').click(); await page.waitForTimeout(300);
  console.log('ticked on reopen:', await page.locator('.tc-lrow[aria-checked=true]').getAttribute('lang'));
  await shot('4-change');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('sheet closed by Esc:', (await page.locator('.tc-lbg').count()) === 0, '· row unchanged:', (await row.innerText()).replace(/\n/g, ' | '));
}
