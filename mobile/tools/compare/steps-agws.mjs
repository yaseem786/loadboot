// Dispatcher WORKSPACE (mode "agws"): STEPS=./steps-agws.mjs node web.mjs agws <off|on>; native twin: node nat.mjs agws <off|on>
// An active dispatcher (canned AGWS answers in web.mjs) lands on the workspace; the walk screenshots the landing view,
// then each tab. On a phone both sides show Today · Board · Log · Bookings · More in the bottom bar and keep the other
// tabs under More, so the walk goes through the bar / More by the tab's words. A tab that cannot be found is logged
// and skipped, never thrown. Web = the page is on lb.test (web.mjs); anything else is the Expo preview (nat.mjs).
const TABS = [['today', 'Today'], ['trucks', 'Trucks'], ['bookings', 'Bookings'], ['board', 'Board'], ['brokers', 'Brokers'], ['money', 'Money'], ['messages', 'Messages'], ['kpis', 'My KPIs'], ['packet', 'Packet']];
const MAIN = ['today', 'board', 'bookings'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function agwsWalk(page, out) {
  const W = (ms) => page.waitForTimeout(ms);
  const web = (() => { try { return new URL(page.url()).hostname === 'lb.test'; } catch (_) { return false; } })();
  // a tall viewport instead of fullPage: the native workspace scrolls inside its own ScrollView
  const tall = async (n, h = 3200) => { const v = page.viewportSize(); await page.setViewportSize({ width: v.width, height: h }); await W(800); await page.screenshot({ path: out(n) }); await page.setViewportSize(v); await W(300); };
  const first = async (loc) => ((await loc.count()) ? loc.first() : null);

  async function openWeb(id, label) {
    // desktop width: the tab strip is shown; phone width: the bar + More (the strip is hidden under 900 px)
    const strip = page.locator('.dw-tabs .dw-tab').filter({ hasText: new RegExp('^\\s*' + esc(label)) });
    if ((await strip.count()) && (await strip.first().isVisible())) return strip.first().click();
    if (MAIN.includes(id)) {
      const b = await first(page.locator('.cp-tabbar .cp-navlink').filter({ hasText: new RegExp('^\\s*' + esc(label)) }));
      if (!b) throw new Error('no bar item');
      return b.click();
    }
    const more = await first(page.locator('.cp-tabbar .cp-navlink').filter({ hasText: /^\s*More/ }));
    if (!more) throw new Error('no More');
    await more.click(); await W(700);
    const row = await first(page.locator('.dw-more-row').filter({ has: page.locator('.t', { hasText: new RegExp('^' + esc(label) + '$') }) }));
    if (!row) throw new Error('no More row');
    return row.click();
  }
  async function openNat(id, label) {
    // bottom bar items are role="tab", named "<label>" or "<label>, N items"
    const tab = await first(page.getByRole('tab', { name: new RegExp('^' + esc(label) + '(,|$)') }));
    if (tab) return tab.click();
    const more = await first(page.getByRole('tab', { name: /^More(,|$)/ }));
    if (!more) throw new Error('no More');
    await more.click(); await W(800);
    const row = page.getByText(label, { exact: true });
    if (!(await row.count())) throw new Error('no More row');
    return row.last().click(); // the More sheet is the last thing on the page
  }

  console.log('agws: landed on', page.url(), web ? '(web)' : '(native)');
  await tall('agws-landing');
  for (const [id, label] of TABS) {
    try {
      await (web ? openWeb : openNat)(id, label);
      await W(1500); // the Board, Trucks and Messages tabs make their own reads
      await tall('agws-' + id, id === 'board' || id === 'bookings' || id === 'trucks' ? 4500 : 3200);
    } catch (e) {
      console.log('agws: tab "' + label + '" not found — skipped (' + String((e && e.message) || e).slice(0, 120) + ')');
      try { await page.keyboard.press('Escape'); } catch (_) {}
    }
  }
}
export default async function (page, mode, theme) { await agwsWalk(page, (n) => `ref/${n}-${theme}.png`); }
