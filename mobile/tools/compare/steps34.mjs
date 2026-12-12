// Translate a message (bl_ui_0650, 11 Dec 2026): `STEPS=./steps34.mjs node web.mjs disp <off|on> '#dispatcher'`.
// Canned: no language picked yet; thread-translate answers Punjabi for m2/m4, "same" for m5. Shots: ref/tr-*.png.
// `W=1280` = desktop (centred dialog instead of the bottom sheet).
const PA = { m2: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ Sam — ਮੈਂ Ali ਹਾਂ। ਕੱਲ੍ਹ T-101 ਕਿੱਥੇ ਖਾਲੀ ਹੋਵੇਗਾ, ਤੇ ਕਿੰਨੇ ਵਜੇ?', m4: 'Dallas → Memphis ਬੁੱਕ ਹੋ ਗਿਆ, $1,850 (452 mi)। RC ਮਨਜ਼ੂਰੀ ਲਈ LoadBoot ਕੋਲ ਹੈ: https://loadboot.com/rc/8812' };
export default async function (page, mode, theme) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const json = (r, b) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(b) });
  let lang = null;
  await page.route('**/rest/v1/rpc/msg_lang_get', (r) => json(r, lang));
  await page.route('**/rest/v1/rpc/msg_lang_set', (r) => { lang = JSON.parse(r.request().postData() || '{}').p_lang; console.log('msg_lang_set', lang); return json(r, { lang }); });
  await page.route('**/functions/v1/thread-translate', (r) => {
    if (r.request().method() === 'OPTIONS') return json(r, null);
    const b = JSON.parse(r.request().postData() || '{}'); console.log('thread-translate', b.message_id, b.lang);
    return json(r, b.message_id === 'm5' ? { ok: true, text: 'x', src: 'Punjabi', same: true } : PA[b.message_id] ? { ok: true, text: PA[b.message_id], src: 'English', cached: false } : { ok: false, error: 'Could not translate right now. Try again.' });
  });
  const W = +(process.env.W || 360); const tag = (W > 600 ? 'desk-' : '') + theme;
  if (W > 600) await page.setViewportSize({ width: W, height: 900 });
  await page.waitForTimeout(2500);
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.getByText('Messages', { exact: true }).first().click(); await page.waitForTimeout(900);
  if (!(await page.locator('.tc').count())) { await page.screenshot({ path: 'ref/tr-0-nochat.png' }); console.log('no chat on the page', page.url()); return; }
  const chat = page.locator('.tc').first();
  console.log('page width', await page.evaluate(() => innerWidth + ' / ' + document.documentElement.scrollWidth));
  await chat.scrollIntoViewIfNeeded();
  const shot = async (n, el) => { await page.waitForTimeout(350); await page.screenshot({ path: `ref/tr-${n}-${tag}.png` }); };
  console.log('translate buttons', await page.locator('.tc-act.tr').count(), '(3 = every message the others wrote, none on mine / system)');
  if (W > 600) await page.locator('.tc-row:not(.me)').first().hover();
  await shot('1-thread', chat);
  await page.locator('.tc-act.tr').first().click(); await shot('2-sheet');
  console.log('cta disabled before a pick:', await page.locator('.tc-lgo').isDisabled());
  await page.locator('.tc-lrow[lang=pa]').click(); await shot('3-picked');
  await page.locator('.tc-lgo').click(); await page.waitForTimeout(600); await shot('4-translated', chat);
  await page.getByText('See original', { exact: true }).click(); await shot('5-original', chat);
  if (W > 600) await page.locator('.tc-row:not(.me)').first().hover();
  await page.locator('.tc-act.tr').first().click(); await page.waitForTimeout(300);   // kept: no second call
  if (W > 600) await page.locator('.tc-row:not(.me)').nth(2).hover();
  await page.locator('.tc-act.tr').last().click(); await page.waitForTimeout(500); await shot('6-same', chat);   // m5: already in my language
  if (W > 600) await page.locator('.tc-row:not(.me)').nth(1).hover();
  await page.locator('.tc-act.tr').first().click(); await page.waitForTimeout(500); await shot('7-two', chat);   // m4, one tap, no sheet
  await page.getByText('Change language', { exact: true }).first().click(); await shot('8-change');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('sheet closed by Esc:', (await page.locator('.tc-lbg').count()) === 0);
}
