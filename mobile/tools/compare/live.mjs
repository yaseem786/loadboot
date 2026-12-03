// The native browser preview against the REAL staging server, signed in as a staging test account:
//   LB_EMAIL=carrier-owner@lb.test LB_PASS=… node live.mjs <finance|fleet|dash|docs|onb> <off|on>
// The browser here cannot reach Supabase itself, so every Supabase request is relayed through curl.
// Staging only (never a real customer account). Read-only walk: it opens pages and takes screenshots, it saves nothing —
// EXCEPT `onb`, which saves every onboarding step and SUBMITS for real (server functions only; table writes stay dropped).
// Snapshot the account's profile / carrier_onboarding / org_payment_profiles / carrier_dispatch_prefs first and put them back after.
import { chromium } from 'playwright';
import { execFileSync } from 'child_process';
import fs from 'fs';
const env = fs.readFileSync('../../src/lib/env.ts', 'utf8');
const REF = 'snslhvmkjusozgjelghi';
const KEY = (env.match(/snslhvmkjusozgjelghi[\s\S]*?(?:anonKey|supabaseKey|publishableKey|supabaseAnonKey):\s*'([^']+)'/) || [])[1];
if (!KEY || !process.env.LB_PASS) { console.log('need the staging key in env.ts and LB_PASS'); process.exit(1); }
const mode = process.argv[2] || 'finance'; const theme = process.argv[3] || 'off';
const curl = (method, url, headers, body) => {
  const a = ['-s', '-X', method, url, '-w', '\n%{http_code}', '--max-time', '40'];
  for (const [k, v] of Object.entries(headers)) a.push('-H', k + ': ' + v);
  if (body != null) a.push('--data-binary', '@-');
  const out = execFileSync('curl', a, { input: body ?? undefined, maxBuffer: 64e6 }).toString();
  const i = out.lastIndexOf('\n');
  return { status: Number(out.slice(i + 1)) || 502, body: out.slice(0, i) };
};
const login = curl('POST', `https://${REF}.supabase.co/auth/v1/token?grant_type=password`, { apikey: KEY, 'content-type': 'application/json' }, JSON.stringify({ email: process.env.LB_EMAIL || 'carrier-owner@lb.test', password: process.env.LB_PASS }));
if (login.status !== 200) { console.log('sign-in refused', login.status, login.body.slice(0, 200)); process.exit(1); }
const session = JSON.parse(login.body);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const bad = []; const calls = [];
await page.route('**/*', async (route) => {
  const rq = route.request(); const u = new URL(rq.url());
  if (!u.hostname.endsWith('supabase.co')) return route.continue();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (rq.method() !== 'GET' && !/\/rest\/v1\/rpc\/|\/auth\/v1\//.test(u.pathname)) return route.fulfill({ status: 204, headers: cors }); // no table writes from a walk
  const h = {}; const all = rq.headers();
  for (const k of ['apikey', 'authorization', 'content-type', 'accept', 'prefer', 'accept-profile', 'content-profile', 'x-client-info']) if (all[k]) h[k] = all[k];
  let r; try { r = curl(rq.method(), rq.url(), h, rq.postData()); } catch (e) { r = { status: 502, body: '{}' }; }
  // onb: an approved account has no way into the wizard on the dashboard — show it the "Resume onboarding" hero (display only)
  if (mode === 'onb' && u.pathname.endsWith('/rpc/cc_carrier_dashboard') && r.status === 200) { try { const j = JSON.parse(r.body); j.account = { ...(j.account || {}), onboarding_complete: false }; r.body = JSON.stringify(j); } catch (_) {} }
  if (/\/rpc\//.test(u.pathname) && rq.method() === 'POST') calls.push(r.status + ' ' + u.pathname.replace('/rest/v1/rpc/', ''));
  if (r.status >= 400) bad.push(r.status + ' ' + u.pathname.replace('/rest/v1/rpc/', '') + ' ' + r.body.slice(0, 160));
  return route.fulfill({ status: r.status, headers: cors, contentType: 'application/json', body: r.body });
});
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
await page.addInitScript(({ key, session, theme }) => { try { localStorage.setItem('lb_theme', theme); localStorage.setItem('lb_tour.carrier.v1', JSON.stringify({ status: 'done' })); localStorage.setItem(key, JSON.stringify(session)); } catch (_) {} }, { key: 'sb-' + REF + '-auth-token', session, theme });
await page.goto('http://localhost:8081/', { waitUntil: 'load', timeout: 180000 });
await page.waitForTimeout(9000);
fs.mkdirSync('live', { recursive: true });
const tall = async (n, h = 7000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: `live/${n}-${theme}.png` }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
if (mode !== 'onb') { await page.mouse.click(309, 745); await page.waitForTimeout(400); } // the dev-only error strip of the browser preview
const menu = async (name) => { await page.getByLabel('Menu').first().click(); await page.waitForTimeout(800); await page.getByText(name, { exact: true }).last().click(); await page.waitForTimeout(6000); };
if (mode === 'dash') await tall('dash');
if (mode === 'fleet') { await page.getByText('Fleet', { exact: true }).last().click(); await page.waitForTimeout(6000); await tall('fleet', 9000); }
if (mode === 'finance') {
  await menu('Finance');
  await tall('fin-earn');
  for (const [k, lbl] of [['in', 'Money in'], ['cost', 'Costs'], ['acct', 'Accounting'], ['tax', 'Taxes'], ['pay', 'Payroll']]) { await page.getByRole('tab', { name: lbl }).click(); await page.waitForTimeout(3500); await tall('fin-' + k); }
}
if (mode === 'docs') {
  // read-only walk: the page, My uploads, the W-9 wizard's first step and the agreement — nothing is submitted
  await menu('Documents');
  await tall('docs', 9000);
  const closeSheet = async () => { await page.getByLabel('Close').last().click().catch(() => {}); await page.waitForTimeout(800); };
  await page.getByText('My uploads — review status').click().catch(() => {}); await page.waitForTimeout(3500); await tall('docs-uploads', 9000);
  const open = async (lbl, n) => { const b = page.getByText(lbl, { exact: true }).first(); if (await b.count()) { await b.click(); await page.waitForTimeout(3000); await page.screenshot({ path: `live/${n}-${theme}.png` }); await closeSheet(); } else console.log('no "' + lbl + '" button on this account'); };
  await open('Start your W-9', 'docs-w9'); await open('Sign', 'docs-agr');
}
if (mode === 'onb') {
  // the whole wizard against the real server: every step saved, then a real submit
  const shot = async (n) => page.screenshot({ path: `live/${n}-${theme}.png` });
  const go = async (n) => { await page.getByText('Save & continue', { exact: true }).click(); await page.waitForTimeout(6000); await shot(n); };
  const fill = async (lbl, v) => { const f = page.getByLabel(lbl, { exact: true }); if (await f.count()) await f.fill(v); else console.log('no field ' + lbl); };
  await page.getByText('Resume onboarding →', { exact: true }).click(); await page.waitForTimeout(6000);
  await tall('onb-0', 1600);
  const nm = page.locator('input').nth(1); if (!(await nm.inputValue())) await nm.fill('Sam Carter');
  await page.getByText('Verify with FMCSA', { exact: true }).click(); await page.waitForTimeout(15000);
  await tall('onb-0v', 1800);
  await go('onb-1'); await tall('onb-1', 1800);
  await go('onb-2'); 
  await fill('Remit-to payee name *', 'OTR Capital LLC'); await fill('Factor’s bank *', 'JPMorgan Chase'); await fill('Factor account #', '7841002315'); await fill('Factor routing (ACH)', '021000021');
  await fill('Factor remittance email', 'funding@otrcapital.com'); await fill('Advance % they pay you', '95'); await fill('Factor fee %', '3'); await fill('Days the broker gets to pay the factor', '21');
  await tall('onb-2', 3600);
  await go('onb-2-saved'); await tall('onb-3', 1800);
  await go('onb-3-saved'); await tall('onb-4', 9000);
  await go('onb-4-saved'); await tall('onb-5', 1800);
  await page.getByText('Submit for review', { exact: true }).click(); await page.waitForTimeout(6000);
  await tall('onb-done', 1200);
  await page.locator('#error-toast').evaluate((e) => e.remove()).catch(() => {}); await page.getByText('Back to dashboard', { exact: true }).click({ force: true }); await page.waitForTimeout(6000); await shot('onb-dash-after');
  console.log('server calls:\n' + calls.join('\n'));
}
console.log(bad.length ? 'server errors:\n' + bad.join('\n') : 'no server errors');
await browser.close();
