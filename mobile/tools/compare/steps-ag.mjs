// Agent Portal sign-in (checklist 0.4-0.8): STEPS=./steps-ag.mjs node web.mjs agauth <off|on>; native twin: node nat.mjs agauth <off|on>
// The walk is by words only, so the same lines drive both sides (agWalk is imported by nat.mjs).
export async function agWalk(page, out) {
  const W = (ms) => page.waitForTimeout(ms);
  const tall = async (n, h = 1500) => { const v = page.viewportSize(); await page.setViewportSize({ width: v.width, height: h }); await W(600); await page.screenshot({ path: out(n) }); await page.setViewportSize(v); await W(300); };
  await tall('ag-choose');
  await page.getByText('Work as a Dispatcher', { exact: true }).first().click(); await W(600);
  await tall('ag-create', 1700);
  await page.getByText('Create account', { exact: true }).last().click(); await W(500);
  await tall('ag-create-err', 1700);
  await page.getByText('Sign in', { exact: true }).last().click(); await W(500); // the toggle line's link
  await tall('ag-signin');
  await page.getByPlaceholder('you@company.com').fill('dana@ironhide.com'); await page.getByPlaceholder('Password').fill('secret-123');
  await page.getByText('Sign in', { exact: true }).last().click(); await W(1500);
  await tall('ag-signin-unconf');
  await page.getByText('Create your account', { exact: true }).last().click(); await W(500);
  await page.getByPlaceholder('you@company.com').fill('dana@ironhide.com'); await page.getByPlaceholder('Password').fill('secret-123');
  await page.getByPlaceholder('Your full name').fill('Dana Price'); await page.getByPlaceholder('Mobile number').last().fill('8155550142');
  await page.getByText('Create account', { exact: true }).last().click(); await W(1500);
  await tall('ag-created');
  await page.getByText('‹ Change track', { exact: true }).first().click().catch(() => {}); await W(500);
  await page.getByText('Do both — Dispatch & refer', { exact: true }).first().click().catch(() => {}); await W(500);
  await tall('ag-both', 1700);
}
export default async function (page, mode, theme) { await agWalk(page, (n) => `ref/${n}-${theme}.png`); }
