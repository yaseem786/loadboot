// LoadBoot — Call Support Portal: the card popup (bl_sp_0665; owner 12 Dec 2026).
// Works like the Command Center's cards: a big, open, centred card over a dimmed page (CC openDrawer size 'lg').
// The card can be minimised ( ▁ ): it then waits as a chip in a small bar, and a click on the chip opens it again.
// ✕, Esc or a click on the dimmed page closes it. The bar shows only while a card is minimised.
// Up to four cards stay at a time; opening another card minimises the one in front.
import { el, mount, clear } from '../shared/ui/dom.js';

const MAX = 11;              // owner 12 Dec 2026: up to ten cards wait minimised, plus the one in front
let tabs = [];            // { id, title, sub, short, icon, nodes | render(box), live, usedAt }
let active = null, seq = 0;
let node = null, panel = null, head = null, body = null, ico = null, xBtn = null, bar = null, lastFocus = null;
let listener = () => {};
// a fixed, centred icon (static markup, no data in it)
const ICON = { min: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>', x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>' };
const iconBtn = (kind, title, onClick) => { const b = el('button', { type: 'button', class: 'sp-dock-x ' + kind, title, 'aria-label': title, onClick }); b.innerHTML = ICON[kind]; return b; };

function build() {
  if (node) return;
  head = el('div', { class: 'sp-dock-ht' });
  body = el('div', { class: 'sp-dock-b' });
  ico = el('i', { class: 'sp-dock-i', 'aria-hidden': 'true' });
  xBtn = iconBtn('x', 'Close (Esc)', () => active && api.close(active));
  panel = el('section', { class: 'sp-dock', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Call card' }, [
    el('header', { class: 'sp-dock-h' }, [ico, head,
      el('button', { type: 'button', class: 'sp-dock-x', title: 'Minimise', 'aria-label': 'Minimise', onClick: () => api.minimise() }, '▁'),
      xBtn]),
    body,
  ]);
  node = el('div', { class: 'sp-modal' }, [el('div', { class: 'sp-modal-bg', onClick: () => active && api.close(active) }), panel]);
  bar = el('div', { class: 'sp-dock-bar', role: 'toolbar', 'aria-label': 'Minimised cards' });
  document.body.appendChild(node);
  document.body.appendChild(bar);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !active) return;
    const t = e.target && e.target.tagName;
    if ((t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') && !node.contains(e.target)) return;
    api.close(active);
  });
}

function paint() {
  build();
  const cur = tabs.find(t => t.id === active) || null;
  const wasOpen = node.classList.contains('on');
  node.className = 'sp-modal' + (cur ? ' on' : '');
  document.body.classList.toggle('sp-modal-open', !!cur);
  const waiting = tabs.filter(t => t.id !== active);
  bar.className = 'sp-dock-bar' + (waiting.length ? ' on' : '');
  document.body.classList.toggle('sp-dock-min', waiting.length > 0);
  mount(bar, waiting.length ? [
    el('span', { class: 'sp-dock-bar-t' }, waiting.length + (waiting.length === 1 ? ' card open' : ' cards open')),
    el('div', { class: 'sp-dock-chips' }, waiting.slice().sort((a, b) => b.usedAt - a.usedAt).map(t => el('span', { class: 'sp-dock-pill' }, [
      el('button', { type: 'button', class: 'sp-dock-pill-b', title: 'Open ' + t.title, onClick: () => api.activate(t.id) },
        [el('i', { 'aria-hidden': 'true' }, t.icon || '•'), el('span', null, t.short || t.title)]),
      el('button', { type: 'button', class: 'sp-dock-pill-x', title: 'Close this card', 'aria-label': 'Close ' + t.title, onClick: () => api.close(t.id) }, '✕'),
    ]))),
    el('button', { type: 'button', class: 'sp-dock-pill x', title: 'Close all cards', 'aria-label': 'Close all cards', onClick: () => api.closeWhere(() => true) }, '✕'),
  ] : []);
  if (!cur) { clear(head); clear(body); if (wasOpen && lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (_) {} } return; }
  ico.textContent = cur.icon || '•';
  panel.setAttribute('aria-label', cur.title);
  mount(head, [el('h2', { title: cur.title }, cur.title), cur.sub ? el('p', null, cur.sub) : null]);
  if (cur.render) { clear(body); const box = el('div', { class: 'sp-dock-box' }); body.appendChild(box); try { cur.render(box); } catch (_) {} }
  else mount(body, el('div', { class: 'sp-dock-box' }, cur.nodes || []));
  body.scrollTop = 0;
  if (!wasOpen) { lastFocus = document.activeElement; try { xBtn.focus({ preventScroll: true }); } catch (_) {} }
}

const newest = () => null;   // closing the card in front never pops another one open: the rest wait in the bar
const api = {
  onChange(fn) { listener = fn || (() => {}); },
  get count() { return tabs.length; },
  get minimised() { return tabs.length > 0 && !active; },
  get activeId() { return active; },
  has(id) { return tabs.some(t => t.id === id); },
  // Open a card in front (the one in front waits in the bar). opts.front === false only adds it to the bar.
  open(tab, opts) {
    const front = !(opts && opts.front === false);
    const i = tabs.findIndex(t => t.id === tab.id);
    const t = Object.assign({}, tab, { usedAt: ++seq });
    if (i >= 0) tabs[i] = t;
    else {
      if (tabs.length >= MAX) {
        const old = tabs.filter(x => x.id !== active).sort((a, b) => a.usedAt - b.usedAt)[0] || tabs[0];
        tabs = tabs.filter(x => x !== old);
      }
      tabs.push(t);
    }
    if (front) active = tab.id;
    paint(); listener();
  },
  activate(id) { const t = tabs.find(x => x.id === id); if (!t) return; t.usedAt = ++seq; active = id; paint(); listener(); },
  close(id) {
    const i = tabs.findIndex(t => t.id === id); if (i < 0) return;
    tabs.splice(i, 1); if (active === id) active = newest();
    paint(); listener();
  },
  closeWhere(fn) {
    const n = tabs.length; tabs = tabs.filter(t => !fn(t)); if (tabs.length === n) return;
    if (!tabs.some(t => t.id === active)) active = newest();
    paint(); listener();
  },
  refresh(id) { if (active === id) paint(); },
  minimise() { if (!active) return; active = null; paint(); listener(); },
  restore() { if (active || !tabs.length) return; active = tabs.slice().sort((a, b) => b.usedAt - a.usedAt)[0].id; paint(); listener(); },
  toggle() { if (active) api.minimise(); else api.restore(); },
};
export const dock = api;
