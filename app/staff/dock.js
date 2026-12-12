// LoadBoot — Call Support Portal: the card drawer (bl_sp_0665, owner 12 Dec 2026).
// Every detail card (the caller, their account, what was already said, a Riley call, one of my own calls) opens
// as a TAB in one premium drawer on the right. Up to four stay open at the same time; the agent picks which one
// is in front, closes one, or closes the drawer (Esc or ✕), which closes every card. No bar stays behind on the page
// (owner 12 Dec 2026: the old minimised "cards open" bar is gone).
// The drawer never blocks the page: the script stays usable while the cards are open.
import { el, mount, clear } from '../shared/ui/dom.js';

const MAX = 4;
let tabs = [];            // { id, title, sub, icon, nodes | render(box), usedAt }
let active = null, min = false, wide = false, seq = 0;
let node = null, strip = null, head = null, body = null, bar = null;
let listener = () => {};

function build() {
  if (node) return;
  strip = el('div', { class: 'sp-dock-tabs', role: 'tablist', 'aria-label': 'Open cards' });
  head = el('div', { class: 'sp-dock-h' });
  body = el('div', { class: 'sp-dock-b', role: 'tabpanel' });
  bar = el('div', { class: 'sp-dock-bar' });
  node = el('aside', { class: 'sp-dock', 'aria-label': 'Cards' }, [
    el('div', { class: 'sp-dock-top' }, [
      strip,
      el('div', { class: 'sp-dock-tools' }, [
        el('button', { type: 'button', class: 'sp-dock-tool', title: 'Make the drawer wider or narrower', 'aria-label': 'Wider or narrower', onClick: () => { wide = !wide; paint(); } }, '⤢'),
        el('button', { type: 'button', class: 'sp-dock-tool', title: 'Close the cards (Esc)', 'aria-label': 'Close the cards', onClick: () => api.minimise() }, '✕'),
      ]),
    ]),
    head, body, bar,
  ]);
  document.body.appendChild(node);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !tabs.length || min) return;
    const t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    api.minimise();
  });
}

function paint() {
  build();
  const cur = tabs.find(t => t.id === active) || null;
  const open = tabs.length > 0;
  node.className = 'sp-dock' + (open ? ' on' : '') + (min ? ' min' : '') + (wide ? ' wide' : '');
  document.body.classList.toggle('sp-dock-open', open && !min);
  document.body.classList.toggle('sp-dock-wide', open && !min && wide);
  document.body.classList.toggle('sp-dock-min', open && min);

  mount(strip, tabs.map(t => el('div', { class: 'sp-dock-tab' + (t.id === active ? ' on' : ''), role: 'presentation' }, [
    el('button', { type: 'button', class: 'sp-dock-tab-b', role: 'tab', 'aria-selected': t.id === active ? 'true' : 'false', title: t.title, onClick: () => api.activate(t.id) },
      [el('i', { 'aria-hidden': 'true' }, t.icon || '•'), el('span', null, t.short || t.title)]),
    el('button', { type: 'button', class: 'sp-dock-tab-x', 'aria-label': 'Close ' + t.title, title: 'Close this card', onClick: () => api.close(t.id) }, '✕'),
  ])));

  // minimised: one small bar, one pill per open card
  mount(bar, [
    el('span', { class: 'sp-dock-bar-t' }, tabs.length + (tabs.length === 1 ? ' card open' : ' cards open')),
    ...tabs.map(t => el('button', { type: 'button', class: 'sp-dock-pill', title: 'Open ' + t.title, onClick: () => { min = false; api.activate(t.id); } },
      [el('i', { 'aria-hidden': 'true' }, t.icon || '•'), el('span', null, t.short || t.title)])),
    el('button', { type: 'button', class: 'sp-dock-pill x', title: 'Close all cards', 'aria-label': 'Close all cards', onClick: () => api.closeWhere(() => true) }, '✕'),
  ]);

  if (!cur || min) { clear(head); clear(body); return; }
  mount(head, [el('h2', null, cur.title), cur.sub ? el('p', null, cur.sub) : null]);
  if (cur.render) { clear(body); const box = el('div', { class: 'sp-dock-box' }); body.appendChild(box); try { cur.render(box); } catch (_) {} }
  else mount(body, el('div', { class: 'sp-dock-box' }, cur.nodes || []));
  body.scrollTop = 0;
}

const api = {
  onChange(fn) { listener = fn || (() => {}); },
  get count() { return tabs.length; },
  get minimised() { return min; },
  get activeId() { return active; },
  has(id) { return tabs.some(t => t.id === id); },
  // Open a card, or bring it to the front if it is already open. opts.front === false keeps the current one in front.
  open(tab, opts) {
    const front = !(opts && opts.front === false);
    const i = tabs.findIndex(t => t.id === tab.id);
    const t = Object.assign({}, tab, { usedAt: ++seq });
    if (i >= 0) tabs[i] = Object.assign(t, { usedAt: front ? t.usedAt : tabs[i].usedAt });
    else {
      if (tabs.length >= MAX) {                         // the card looked at longest ago makes room
        const old = tabs.filter(x => x.id !== active).sort((a, b) => a.usedAt - b.usedAt)[0] || tabs[0];
        tabs = tabs.filter(x => x !== old);
      }
      tabs.push(t);
    }
    if (front || !active || !tabs.some(x => x.id === active)) { active = tab.id; if (front) min = false; }
    paint(); listener();
  },
  activate(id) {
    const t = tabs.find(x => x.id === id); if (!t) return;
    t.usedAt = ++seq; active = id; min = false; paint(); listener();
  },
  close(id) {
    const i = tabs.findIndex(t => t.id === id); if (i < 0) return;
    tabs.splice(i, 1);
    if (active === id) active = tabs.length ? tabs.slice().sort((a, b) => b.usedAt - a.usedAt)[0].id : null;
    if (!tabs.length) min = false;
    paint(); listener();
  },
  closeWhere(fn) {
    const before = tabs.length;
    tabs = tabs.filter(t => !fn(t));
    if (tabs.length === before) return;
    if (!tabs.some(t => t.id === active)) active = tabs.length ? tabs.slice().sort((a, b) => b.usedAt - a.usedAt)[0].id : null;
    if (!tabs.length) min = false;
    paint(); listener();
  },
  // Draw the card again (its data changed). Only the card in front is on screen.
  refresh(id) { if (active === id && !min) paint(); },
  // Closing the drawer closes its cards: nothing is left floating on the page.
  minimise() { if (!tabs.length) return; api.closeWhere(() => true); },
  restore() { if (!tabs.length || !min) return; min = false; paint(); listener(); },
  toggle() { if (min) api.restore(); else api.minimise(); },
};
export const dock = api;
