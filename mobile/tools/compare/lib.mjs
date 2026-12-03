// Shared helpers for the steps*.mjs files: tall screenshots and a computed-CSS dump of a subtree.
import fs from 'fs';
export const KS = ['display', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'gap', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'height', 'width', 'minWidth', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'backgroundColor', 'backgroundImage', 'borderTopWidth', 'borderTopColor', 'borderTopStyle', 'borderBottomWidth', 'borderBottomColor', 'borderBottomStyle', 'borderLeftWidth', 'borderLeftColor', 'borderRadius', 'gridTemplateColumns', 'textAlign', 'opacity', 'textTransform', 'whiteSpace', 'fontFamily'];
export const tools = (page, theme, dir = 'ref') => {
  const out = (n) => `${dir}/${n}-${theme}.png`;
  const tall = async (n, h = 6000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(700); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  const dump = async (n, sel) => {
    const c = await page.evaluate(({ KS, sel }) => {
      const g = (el) => { const c = getComputedStyle(el); const b = el.getBoundingClientRect(); return KS.map((k) => k + ':' + (k === 'fontFamily' ? c[k].slice(0, 14) : c[k])).filter((x) => !/:(0px|none|normal|auto|start|1|static|row|nowrap|stretch|solid|Manrope, system)$/.test(x)).join('; ') + ' @' + [b.x, b.y, b.width, b.height].map(Math.round).join(','); };
      const o = []; const walk = (el, d) => { if (!el || d > 9) return; [...el.children].forEach((k) => { if (k.tagName === 'svg' || k.tagName === 'OPTION' || k.tagName === 'STYLE') return; const own = [...k.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent.trim()).join(' ').slice(0, 60); o.push(' '.repeat(d * 2) + k.tagName + '.' + String(k.className).slice(0, 40) + ' | ' + g(k) + ' | ' + (own || k.placeholder || '')); walk(k, d + 1); }); };
      walk(document.querySelector(sel), 0); return o.join('\n');
    }, { KS, sel });
    fs.writeFileSync(`${dir}/css-${n}-${theme}.txt`, c);
  };
  return { out, tall, dump };
};
