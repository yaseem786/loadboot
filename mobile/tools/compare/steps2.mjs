export default async function (page, mode, theme) {
  const b = page.getByText('Maybe later', { exact: true }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(400); }
  const r = await page.evaluate(() => {
    const host = document.querySelector('.cp-dash'); const out = {};
    const mk = (tag, cls, key) => { const e = document.createElement(tag); e.className = cls; e.textContent = 'x'; host.appendChild(e); const cs = getComputedStyle(e);
      out[key || cls] = [cs.backgroundColor, cs.backgroundImage.slice(0, 90), cs.color, cs.border, cs.borderLeft, cs.padding, cs.fontSize, cs.fontWeight, cs.borderRadius, cs.boxShadow.slice(0,80)].join(' | '); };
    ['gray','blue','green','amber','red'].forEach((t) => mk('span', 'cp-pill ' + t));
    mk('div', 'cp-card'); mk('div', 'cp-muted'); mk('button', 'cp-btn'); mk('button', 'cp-btn ghost'); mk('button', 'cpx-banner red'); mk('button','cp-btn-ghost cp-btn-sm');
    ['info','warning','emergency','promo'].forEach((t) => mk('div', 'cp-ann ' + t));
    ['blue','violet','green','amber'].forEach((t) => { const e = document.createElement('div'); e.className = 'cp-stat ' + t; const i = document.createElement('div'); i.className = 'cp-stat-ic'; e.appendChild(i); host.appendChild(e); const cs = getComputedStyle(i); out['stat-ic ' + t] = cs.backgroundColor + ' | ' + cs.color; });
    const i = document.createElement('input'); i.className = 'cp-in'; i.placeholder = 'p'; host.appendChild(i); const cs = getComputedStyle(i); out['cp-in'] = [cs.backgroundColor, cs.color, cs.border, getComputedStyle(i, '::placeholder').color, cs.fontSize].join(' | ');
    const vars = getComputedStyle(host); ['ink','ink2','ink3','ok','gold','danger','warn','link','violet','panel','line','field','hero','onfill'].forEach((k) => out['--lbc-x-' + k] = vars.getPropertyValue('--lbc-x-' + k));
    return out; });
  for (const [k, v] of Object.entries(r)) console.log(theme, k, '=>', v);
}
