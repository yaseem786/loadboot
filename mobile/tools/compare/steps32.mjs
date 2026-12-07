// Premium pass, Account (7 Dec 2026): `STEPS=./steps32.mjs OUT=<dir> PRE=<before|after> node web.mjs <prem|premb> <off|on> '#account'`
// (and '#profile' for My Profile). Element screenshots of the Verification card, the Dispatch preferences card folded
// and open, and the Support card. `W=1280` names the files -desk. `SUG=1` hands the page one pending dispatcher
// suggestion, so the card must open by itself.
export default async function (page, mode, theme) {
  const dir = process.env.OUT || 'ref', pre = process.env.PRE || 'after';
  const tag = +(process.env.W || 360) > 600 ? 'desk' : theme;
  const out = (n) => `${dir}/${pre}-${mode}-${n}-${tag}.png`;
  if (process.env.SUG) {
    await page.route('**/rest/v1/rpc/cc_pocket_field_suggestions', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ rows: [{ id: 's1', tbl: 'prefs', field: 'min_rpm', label: 'Rate floor', status: 'pending', old_text: '$2.25/mi', new_text: '$2.40/mi', reason: 'Your lanes are paying more this month', source: 'dispatcher' }] }) }));
    await page.reload(); await page.waitForTimeout(3500);
  }
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.waitForTimeout(2500);
  await page.setViewportSize({ width: +(process.env.W || 360), height: 5000 }); await page.waitForTimeout(700);
  const shot = async (sel, n) => { const l = page.locator(sel).first(); if (await l.count()) await l.screenshot({ path: out(n) }); else console.log('missing', sel); };
  if (/profile/.test(page.url())) {
    await shot('#lbmp-prefs', 'profile-prefs');
    const h = page.locator('#lbmp-prefs .lbp-fold-head'); if (await h.count()) { await h.click(); await page.waitForTimeout(500); await shot('#lbmp-prefs', 'profile-prefs-open'); }
    return;
  }
  await shot('#s-verify', 'verify');
  if (process.env.SUG) { console.log('opened by itself:', await page.locator('#s-disp .lbp-fold-head').getAttribute('aria-expanded')); await shot('#s-disp', 'prefs-sug'); return; }
  // the canned approved carrier has a suggestion waiting, so its card starts open: name each shot by the state it shows
  const h = page.locator('#s-disp .lbp-fold-head');
  const state = async () => ((await h.count()) && (await h.getAttribute('aria-expanded')) === 'true' ? 'prefs-open' : 'prefs');
  await shot('#s-disp', await state());
  if (await h.count()) { await h.click(); await page.waitForTimeout(500); await shot('#s-disp', await state()); }
  await shot('#s-support', 'support');
}
