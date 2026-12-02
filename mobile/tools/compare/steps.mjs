import fs from 'fs';
const PROPS = ['border-bottom','border-top','display','position','width','height','padding','margin','gap','background-color','background-image','color','font-size','font-weight','line-height','letter-spacing','border','border-left','border-radius','box-shadow','text-transform','flex-direction','align-items','justify-content','top','bottom','left','right','grid-template-columns','opacity','min-height','max-width'];
async function dump(page, sels, file) {
  const res = await page.evaluate(({ sels, PROPS }) => {
    const o = {};
    for (const s of sels) { const el = document.querySelector(s); if (!el) { o[s] = null; continue; } const cs = getComputedStyle(el); const r = {};
      for (const p of PROPS) { const v = cs.getPropertyValue(p); if (v && !['none','normal','auto','0px','static','rgba(0, 0, 0, 0)','start','1','stretch'].includes(v) && !(p==='border'&&v.startsWith('0px')) && !(p==='border-left'&&v.startsWith('0px'))) r[p] = v; }
      const b = el.getBoundingClientRect(); r._box = [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)].join(',');
      o[s] = r; }
    return o; }, { sels, PROPS });
  let t = ''; for (const [s, r] of Object.entries(res)) t += s + '\n' + (r ? Object.entries(r).map(([k, v]) => '  ' + k + ': ' + v).join('\n') : '  (none)') + '\n';
  fs.writeFileSync(file, t);
}
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  if (mode === 'auth') {
    await dump(page, ['body','.cp-auth','.cp-auth-card','.cp-auth-card > a','.cp-auth-brand img','.cp-rolechoose h1','.cp-rolechoose .cp-auth-sub','.cp-rolecard','.cp-rolecard .ic','.cp-rolecard .tx','.cp-rolecard .tx b','.cp-rolecard .tx span','.cp-rolecard em','.cp-rolecard .chev'], `ref/css-roles-${theme}.txt`);
    await page.click('.cp-rolecard'); await page.waitForTimeout(400);
    await page.click('.cp-auth-toggle a'); await page.waitForTimeout(300);
    await dump(page, ['.cp-auth-brand span','.cp-rolechange','.cp-auth-card h1','.cp-auth-card .cp-auth-sub','.cp-lbl','.cp-in','select.cp-in','.cp-err','.cp-btn.cp-btn-lg','.cp-auth-toggle','.cp-auth-toggle a','.cp-staff','.cp-staff a','label span'], `ref/css-form-${theme}.txt`);
  } else {
    for (const t of ['Maybe later']) { const b = page.getByText(t, { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(500); } }
    await page.screenshot({ path: out('dash-1') });
    await dump(page, ['body','.cp-top','.cp-top-left','.cpx-burger','.cp-top-title','.cp-top-right','.cp-iconbtn','.cp-bell-badge','.cp-avatar span','.cpx-avail','.cp-content','.cp-dash','.cp-tabbar','.cp-tabbar .cp-navlink','.cp-tabbar .cp-navlink:not(.active)','.cp-tabbar .cp-navlink:not(.active) span:last-child','.lb-theme-btn','.cp-bell','.cp-row .cp-btn','.cp-row + .cp-row','.cp-tabbar .cp-navlink span:last-child','.cp-tab-badge','.cp-fab','.cp-fab-in','.cp-fab > span:last-child',
      '.cp-card','.cp-row-t','.cp-row-s','.cp-btn.ghost','.cpx-banner','.cpx-banner.amber','.cpx-b-go','.cp-kpis','.cp-stat','.cp-stat *:nth-child(1)','.cp-stat *:nth-child(2)','.cp-stat *:nth-child(2) > *:nth-child(1)','.cp-stat *:nth-child(2) > *:nth-child(2)','.cp-pill','.cp-pill.amber','.cp-btn.cp-btn-sm','.cp-cardhead','.cp-cardhead h3','.cp-cardhead-sub','.cp-rowbtn','.cp-rowbtn .cp-go','.cp-ann','.cp-ann-t','.cp-ann-b','.cp-link','.cp-row','.cp-grid','.cp-legend','.cp-legend b','.cp-muted','.cp-chart'], `ref/css-dash-${theme}.txt`);
    console.log(await page.evaluate(() => document.querySelector('.cp-stat')?.outerHTML.slice(0, 900)));
    console.log(await page.evaluate(() => document.querySelector('.cp-tabbar')?.outerHTML.slice(0, 1500)));
    for (let i = 1; i <= 5; i++) { await page.evaluate((y) => window.scrollTo(0, y), i * 640); await page.waitForTimeout(250); await page.screenshot({ path: out('dash-' + (i + 1)) }); }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click('.cpx-burger'); await page.waitForTimeout(600);
    await page.screenshot({ path: out('drawer') });
    await dump(page, ['.cpx-scrim','.cpx-drawer','.cpx-d-head','.cpx-d-ava','.cpx-d-avadot','.cpx-d-name','.cpx-d-rating','.cpx-d-sub','.cpx-d-chev','.cpx-d-stats','.cpx-d-stat','.cpx-d-stat b','.cpx-d-stat span','.cpx-d-items','.cpx-d-item','.cpx-d-item.active','.cpx-d-item span','.cpx-d-pill','.cpx-d-badge','.cpx-d-foot','.cpx-d-cta','.cpx-d-cta.on','.cpx-d-site'], `ref/css-drawer-${theme}.txt`);
  }
}
