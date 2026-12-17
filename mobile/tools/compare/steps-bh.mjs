// bl_disp_0726 trip card "Post backhaul": `STEPS=./steps-bh.mjs node web.mjs trips off '#trips'`
export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  const btn = page.getByText('Post backhaul').first(); await btn.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await page.screenshot({ path: `ref/bh-card-${theme}.png` });
  await btn.click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: `ref/bh-form-${theme}.png` });
  console.log('origin field:', await page.evaluate(() => [...document.querySelectorAll('.cp-modal-body input')].map((i) => i.placeholder + '=' + i.value).filter((s) => /=\S/.test(s)).slice(0, 6).join(' | ')));
}
