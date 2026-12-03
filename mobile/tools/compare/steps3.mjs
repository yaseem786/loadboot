// Load Board reference: `STEPS=./steps3.mjs node web.mjs loads off '#tab/loads'`
import fs from 'fs';
const P = ['display','width','height','padding','margin','gap','background-color','background-image','color','font-size','font-weight','line-height','letter-spacing','border','border-left','border-radius','box-shadow','text-transform','flex-direction','flex-wrap','align-items','justify-content','grid-template-columns','position','top','right','opacity','font-variant-numeric','min-height'];
const SK = ['none','normal','auto','0px','static','rgba(0, 0, 0, 0)','start','1','stretch','row','nowrap'];
async function dump(page, sels, file) {
  const res = await page.evaluate(({ sels, P, SK }) => { const o = {};
    for (const s of sels) { const el = document.querySelector(s); if (!el) { o[s] = null; continue; } const cs = getComputedStyle(el); const r = {};
      for (const p of P) { const v = cs.getPropertyValue(p); if (v && !SK.includes(v) && !(p.startsWith('border') && v.startsWith('0px'))) r[p] = v; }
      const b = el.getBoundingClientRect(); r._box = [b.x, b.y, b.width, b.height].map(Math.round).join(','); o[s] = r; }
    return o; }, { sels, P, SK });
  let t = ''; for (const [s, r] of Object.entries(res)) t += s + '\n' + (r ? Object.entries(r).map(([k, v]) => '  ' + k + ': ' + v).join('\n') : '  (none)') + '\n';
  fs.writeFileSync(file, t);
}
export default async function (page, mode, theme) {
  const out = (n) => `ref/${n}-${theme}.png`;
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  await page.locator('.cp-tabbar').getByText('Load Board').click(); await page.waitForTimeout(3500);
  await page.screenshot({ path: out('loads-req'), fullPage: true });
  await page.getByText('Available loads').click(); await page.waitForTimeout(500);
  await page.getByText('⚙ Filters ▾').click(); await page.waitForTimeout(300);
  await page.screenshot({ path: out('loads-av'), fullPage: true });
  await dump(page, ['.cp-content','.cp-card','.cp-card + .cp-card','.cp-load','.cp-loadgrid','.cpx-req','.cpx-req-rate','.cpx-req-rate .v','.cpx-req-rate .rpm','.cpx-fav','.cpx-req-chips','.cpx-chip','.cpx-chip.eq','.cpx-route','.cpx-pt','.cpx-pt.to','.cpx-dot','.cpx-pt.to .cpx-dot','.cpx-pt .sub','.cp-load-meta','.cpx-req-actions','.cpx-req-bw','.cpx-req-bw .cp-btn','.cp-in','select.cp-in','.cp-row','.cp-row .cp-row-t','.cp-pill.amber','.cp-muted','.cp-btn.cp-btn-sm.ghost'], `ref/css-loads-${theme}.txt`);
  await page.getByText('Details', { exact: true }).first().click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('loads-detail') });
  await dump(page, ['.cp-modal','.cp-modal-card','.cp-modal-head','.cp-modal-head h3','.cp-modal-x','.cp-modal-body','.cp-load-tags','.cp-tag','.cp-payinfo','.cp-payinfo-h','.cp-payinfo-b','.cp-modal .cp-row','.cp-modal .cp-row span'], `ref/css-loads-modal-${theme}.txt`);
  await page.evaluate(() => { const c = document.querySelector('.cp-modal-card'); if (c) c.scrollTop = 600; }); await page.waitForTimeout(300);
  await page.screenshot({ path: out('loads-detail2') });
  await page.click('.cp-modal-x'); await page.waitForTimeout(400);
}
