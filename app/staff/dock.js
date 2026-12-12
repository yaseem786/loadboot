// LoadBoot — Call Support Portal: the card popup (bl_sp_0665; owner 12 Dec 2026).
// Every detail card (a Riley call, one of my own calls, a callback) opens as ONE popup, centred over a dimmed page.
// Only one card is open at a time: opening another replaces it. ✕, Esc or a click on the dimmed page closes it.
// Nothing stays behind on the page once it is closed. The API keeps its old names so the callers did not change.
import { el, mount, clear } from '../shared/ui/dom.js';

let tabs = [];            // at most one: { id, title, sub, icon, nodes | render(box), live }
let node = null, panel = null, head = null, body = null, xBtn = null, lastFocus = null;
let listener = () => {};

function build() {
  if (node) return;
  head = el('div', { class: 'sp-dock-ht' });
  body = el('div', { class: 'sp-dock-b' });
  xBtn = el('button', { type: 'button', class: 'sp-dock-x', title: 'Close (Esc)', 'aria-label': 'Close', onClick: () => api.minimise() }, '✕');
  panel = el('section', { class: 'sp-dock', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Call card' }, [
    el('header', { class: 'sp-dock-h' }, [el('i', { class: 'sp-dock-i', 'aria-hidden': 'true' }), head, xBtn]),
    body,
  ]);
  node = el('div', { class: 'sp-modal' }, [el('div', { class: 'sp-modal-bg', onClick: () => api.minimise() }), panel]);
  document.body.appendChild(node);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !tabs.length) return;
    const t = e.target && e.target.tagName;
    if ((t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') && !node.contains(e.target)) return;
    api.minimise();
  });
}

function paint() {
  build();
  const cur = tabs[0] || null;
  const wasOpen = node.classList.contains('on');
  node.className = 'sp-modal' + (cur ? ' on' : '');
  document.body.classList.toggle('sp-modal-open', !!cur);
  if (!cur) { clear(head); clear(body); if (wasOpen && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (_) {} } return; }
  panel.querySelector('.sp-dock-i').textContent = cur.icon || '•';
  panel.setAttribute('aria-label', cur.title);
  mount(head, [el('h2', { title: cur.title }, cur.title), cur.sub ? el('p', null, cur.sub) : null]);
  if (cur.render) { clear(body); const box = el('div', { class: 'sp-dock-box' }); body.appendChild(box); try { cur.render(box); } catch (_) {} }
  else mount(body, el('div', { class: 'sp-dock-box' }, cur.nodes || []));
  body.scrollTop = 0;
  if (!wasOpen) { lastFocus = document.activeElement; try { xBtn.focus({ preventScroll: true }); } catch (_) {} }
}

const api = {
  onChange(fn) { listener = fn || (() => {}); },
  get count() { return tabs.length; },
  get minimised() { return false; },
  get activeId() { return tabs[0] ? tabs[0].id : null; },
  has(id) { return tabs.some(t => t.id === id); },
  // Open a card. It replaces the one on screen. opts.front === false leaves the card on screen alone.
  open(tab, opts) {
    if (opts && opts.front === false && tabs.length && tabs[0].id !== tab.id) return;
    tabs = [Object.assign({}, tab)];
    paint(); listener();
  },
  activate(id) { if (tabs.some(t => t.id === id)) paint(); },
  close(id) { if (!tabs.some(t => t.id === id)) return; tabs = []; paint(); listener(); },
  closeWhere(fn) { const n = tabs.length; tabs = tabs.filter(t => !fn(t)); if (tabs.length !== n) { paint(); listener(); } },
  refresh(id) { if (tabs.some(t => t.id === id)) paint(); },
  minimise() { if (tabs.length) api.closeWhere(() => true); },
  restore() {},
  toggle() { api.minimise(); },
};
export const dock = api;
