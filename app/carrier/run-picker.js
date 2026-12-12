// "Where you like to run" + "A lane you run often" — one picker, used by onboarding step 4 (prefsStep() in app.js)
// and by Account → Dispatch → Your favorite lanes (prefs-strength.js). Styles: the .ob2-* rules in carrier.css /
// carrier-dark.css. Native twin: mobile/src/components/run-picker.tsx.
// A region is saved by its name and a state by its 2-letter code — that is what the matcher reads
// (app_private.match_lane_states). The old "Texas" chip saved the word, which the matcher did not read: it is TX now.
import { US_CITIES } from './us-cities.js';

export const RUN_ALL = 'All 48 states';
export const RUN_REGIONS = [['Southeast', ['VA', 'NC', 'SC', 'GA', 'FL', 'AL', 'MS', 'TN', 'KY']], ['Midwest', ['OH', 'MI', 'IN', 'IL', 'WI', 'MN', 'IA', 'MO', 'KS', 'NE', 'SD', 'ND']],
  ['Northeast', ['ME', 'NH', 'VT', 'MA', 'RI', 'CT', 'NY', 'NJ', 'PA']], ['Southwest', ['AZ', 'NM', 'TX', 'OK', 'NV']], ['West Coast', ['CA', 'OR', 'WA']]];
const ALL = RUN_ALL, RG = RUN_REGIONS;
const MORE = ['AR', 'LA', 'WV', 'DE', 'MD', 'CO', 'UT', 'ID', 'MT', 'WY'];
const CODES = RG.reduce((a, r) => a.concat(r[1]), []).concat(MORE);
const isRg = (v) => RG.some((r) => r[0] === v), isSt = (v) => CODES.indexOf(v) >= 0;
const stsOf = (rg) => { const r = RG.find((x) => x[0] === rg); return r ? r[1] : []; };
const rgOf = (st) => { const r = RG.find((x) => x[1].indexOf(st) >= 0); return r ? r[0] : ''; };

/** the saved list as the picker reads it: trimmed, no repeats, and the old "Texas" chip is the state TX */
export const runPicks = (saved) => { const out = []; (saved || []).forEach((l) => { let v = String(l == null ? '' : l).trim(); if (v === 'Texas') v = 'TX'; if (v && out.indexOf(v) < 0) out.push(v); }); return out; };

const PATH = { check: 'M20 6L9 17l-5-5', zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z', x: 'M18 6L6 18M6 6l12 12', nav: 'M3 11l19-9-9 19-2-8-8-2z',
  pin: 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8' };
const h = (tag, attrs, kids) => {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'html') e.innerHTML = attrs[k];
    else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') e.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
    else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k]);
  }
  (Array.isArray(kids) ? kids : kids != null ? [kids] : []).forEach((c) => { if (c != null && c !== false) e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
  return e;
};
const mount = (el, kids) => { el.innerHTML = ''; (Array.isArray(kids) ? kids : [kids]).forEach((c) => { if (c) el.appendChild(c); }); };
const icon = (name, size) => h('span', { class: 'cp-ic', html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + PATH[name] + '"/></svg>' });

/**
 * opts: { picks: string[] (the saved list), homeBase: 'City, ST', onChange(picks) }
 * returns { where: node, lane: node[], picks(): string[], summary(): string }
 * Every part repaints itself, so a tap never redraws (or scrolls) the page around it.
 */
export function buildRunPicker(opts) {
  opts = opts || {};
  let cur = runPicks(opts.picks);
  const homeBase = String(opts.homeBase || '');
  const picks = () => cur.slice();
  const has = (v) => cur.indexOf(v) >= 0;
  const lanesOf = () => cur.filter((v) => v !== ALL && !isRg(v) && !isSt(v));
  const covered = () => { if (has(ALL)) return CODES.slice(); const o = []; cur.forEach((v) => (isSt(v) ? [v] : stsOf(v)).forEach((x) => { if (o.indexOf(x) < 0) o.push(x); })); return o; };
  const save = (next) => { cur = next; drawWhere(); drawLanes(); if (opts.onChange) opts.onChange(picks()); };
  const toggle = (v) => save(has(v) ? cur.filter((c) => c !== v) : cur.filter((c) => c !== ALL).concat([v]));
  // a state inside a picked region: tapping it keeps the rest of that region, state by state
  const tapState = (x) => { const rg = rgOf(x); if (rg && has(rg)) return save(cur.filter((c) => c !== rg).concat(stsOf(rg).filter((y) => y !== x && !has(y)))); toggle(x); };
  const tapRegion = (rg) => (has(rg) ? save(cur.filter((c) => c !== rg)) : save(cur.filter((c) => c !== ALL && stsOf(rg).indexOf(c) < 0).concat([rg])));
  const homeM = homeBase.match(/,\s*([A-Za-z]{2})\b/);
  const home = homeM && isSt(homeM[1].toUpperCase()) ? homeM[1].toUpperCase() : '', homeRg = home ? rgOf(home) : '';
  const pills = (arr) => h('div', { class: 'ob2-pills' }, arr.map((v) => h('button', { type: 'button', class: 'ob2-pill', 'aria-label': 'Remove ' + v, onClick: () => save(cur.filter((c) => c !== v)) }, [h('span', null, v), h('i', null, icon('x', 11))])));

  // ---- where you like to run: a start from the home base, all 48, region cards, exact states, "Your picks"
  let openSt = false;
  const whereHost = h('div', { class: 'ob2-stack' });
  function drawWhere() {
    const all = has(ALL), cov = covered(), ln = lanesOf(), places = cur.filter((v) => ln.indexOf(v) < 0);
    const kids = [];
    if (home && !all && cov.indexOf(home) < 0) kids.push(h('div', { class: 'ob2-home' }, [
      h('span', { class: 'ob2-auto' }, [icon('zap', 11), 'From your home base']), h('b', null, 'Start around home'),
      h('p', null, 'You are based in ' + homeBase + '. ' + (homeRg ? 'That is the ' + homeRg + ' region (' + stsOf(homeRg).join(', ') + ').' : 'Start with ' + home + ' and add more below.')),
      h('div', { class: 'ob2-home-b' }, [
        h('button', { type: 'button', class: 'cp-btn cp-btn-sm', onClick: () => save(cur.filter((c) => c !== ALL && !(homeRg && stsOf(homeRg).indexOf(c) >= 0)).concat([homeRg || home])) }, 'Add ' + (homeRg || home)),
        homeRg ? h('button', { type: 'button', class: 'cp-btn cp-btn-sm ghost', onClick: () => toggle(home) }, 'Only ' + home) : null])]));
    kids.push(h('button', { type: 'button', class: 'ob2-all' + (all ? ' on' : ''), role: 'switch', 'aria-checked': all ? 'true' : 'false', onClick: () => save(all ? cur.filter((c) => c !== ALL) : [ALL].concat(lanesOf())) }, [
      h('span', { class: 'ob2-choice-ic' }, icon('nav', 18)),
      h('span', { class: 'ob2-choice-b' }, [h('b', null, 'All 48 states'), h('small', null, all ? 'You see loads everywhere. Tap to pick regions instead.' : 'I run anywhere — show me every load.')]),
      h('span', { class: 'ob2-sw' }, h('i'))]));
    if (!all) {
      kids.push(h('div', { class: 'ob2-cap' }, 'REGIONS'));
      kids.push(h('div', { class: 'ob2-rgs' }, RG.map((r) => { const on = has(r[0]); const some = on ? r[1].length : r[1].filter((x) => has(x)).length;
        return h('button', { type: 'button', class: 'ob2-rg' + (on ? ' on' : some ? ' some' : ''), role: 'checkbox', 'aria-checked': on ? 'true' : 'false', 'aria-label': r[0] + ', ' + r[1].length + ' states', onClick: () => tapRegion(r[0]) }, [
          h('span', { class: 'ob2-rg-h' }, [h('b', null, r[0]), h('span', { class: 'ob2-radio' }, icon('check', 13))]),
          h('em', null, on ? 'All ' + r[1].length + ' states' : some ? some + ' of ' + r[1].length + ' states' : r[1].length + ' states'),
          h('small', null, r[1].join(' · '))]); })));
      kids.push(h('button', { type: 'button', class: 'ob2-open' + (openSt ? ' on' : ''), 'aria-expanded': openSt ? 'true' : 'false', onClick: () => { openSt = !openSt; drawWhere(); } }, [
        icon('pin', 16), h('span', { class: 'ob2-choice-b' }, [h('b', null, 'Pick exact states'), h('small', null, cov.length ? cov.length + ' of 48 chosen' : 'Choose state by state')]), h('span', { class: 'ob2-open-a' }, openSt ? 'Done' : 'Open')]));
      if (openSt) kids.push(h('div', { class: 'ob2-states' }, RG.concat([['More states', MORE]]).map((r) => h('div', null, [h('div', { class: 'ob2-cap' }, r[0].toUpperCase()),
        h('div', { class: 'ob2-sts' }, r[1].map((x) => { const on = cov.indexOf(x) >= 0; return h('button', { type: 'button', class: 'ob2-st' + (on ? ' on' : ''), role: 'checkbox', 'aria-checked': on ? 'true' : 'false', 'aria-label': x, onClick: () => tapState(x) }, x); }))]))));
    }
    if (places.length) kids.push(h('div', { class: 'ob2-picks' }, [h('div', { class: 'ob2-picks-h' }, [h('b', null, 'Your picks · ' + places.length), h('button', { type: 'button', class: 'cp-link', onClick: () => save(lanesOf()) }, 'Clear all')]), pills(places)]));
    mount(whereHost, kids);
  }

  // ---- a lane you run often: From → To in one box; the open side lists 'City, ST' under it (typing filters it)
  const from = h('input', { class: 'cp-in', placeholder: 'From: Dallas, TX', 'aria-label': 'Lane from', enterkeyhint: 'next', autocomplete: 'off' });
  const to = h('input', { class: 'cp-in', placeholder: 'To: Chicago, IL', 'aria-label': 'Lane to', enterkeyhint: 'done', autocomplete: 'off' });
  const pair = h('div', { class: 'ob2-pair' }, [from, h('span', null, '→'), to]);
  const hitsHost = h('div'), laneHost = h('div');
  const clean = (v) => String(v || '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim(); // onboarding reads the saved list comma-separated, so a lane carries no comma
  const addLane = () => { const a = clean(from.value), b = clean(to.value); const v = a && b ? a + ' → ' + b : a || b; from.value = ''; to.value = ''; pairSync(); if (v && !has(v)) save(cur.filter((c) => c !== ALL).concat([v])); };
  const addBtn = h('button', { type: 'button', class: 'cp-btn cp-btn-sm ob2-addlane', onClick: addLane }, '+ Add lane');
  function pairSync() { const any = !!(from.value.trim() || to.value.trim()); pair.classList.toggle('on', any); addBtn.disabled = !any; }
  let side = '';
  const lc = (c) => c.toLowerCase();
  const drawHits = () => {
    const el9 = side === 'from' ? from : side === 'to' ? to : null;
    if (!el9) return mount(hitsHost, []);
    const q = el9.value.trim().toLowerCase();
    const list = (q ? US_CITIES.filter((c) => lc(c).indexOf(q) === 0).concat(US_CITIES.filter((c) => lc(c).indexOf(q) !== 0 && (lc(c).indexOf(q) >= 0 || lc(c.slice(-2)) === q)))
      : US_CITIES.filter((c) => c === homeBase).concat(US_CITIES.filter((c) => c !== homeBase && home && c.slice(-4) === ', ' + home), US_CITIES.filter((c) => !home || c.slice(-4) !== ', ' + home))
    ).filter((c) => lc(c) !== q).slice(0, 7);
    mount(hitsHost, list.length ? h('div', { class: 'ob2-hits' }, [h('div', { class: 'ob2-cap' }, side === 'from' ? 'FROM — PICK A CITY' : 'TO — PICK A CITY')].concat(list.map((c) =>
      h('button', { type: 'button', 'aria-label': c, onClick: () => { el9.value = c; side = ''; drawHits(); pairSync(); } }, [icon('pin', 14), h('b', null, c.split(', ')[0]), h('em', null, c.split(', ')[1])])))) : []);
  };
  [[from, 'from'], [to, 'to']].forEach((pr) => { const el9 = pr[0], k = pr[1];
    el9.addEventListener('focus', () => { side = k; drawHits(); });
    el9.addEventListener('input', () => { side = k; drawHits(); pairSync(); });
    el9.addEventListener('blur', () => setTimeout(() => { if (side === k) { side = ''; drawHits(); } }, 180)); });
  to.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLane(); } });
  function drawLanes() { const ln = lanesOf(); mount(laneHost, ln.length ? pills(ln) : []); }

  /** the picks in a few words: "all 48 states", "9 states + 1 lane", "2 lanes", or '' when nothing is picked */
  const summary = () => { const cv = covered().length, ln = lanesOf().length, lt = ln + (ln === 1 ? ' lane' : ' lanes');
    return has(ALL) ? 'all 48 states' : cv ? cv + (cv === 1 ? ' state' : ' states') + (ln ? ' + ' + lt : '') : ln ? lt : ''; };

  drawWhere(); drawLanes(); pairSync();
  return { where: whereHost, lane: [pair, hitsHost, addBtn, laneHost], picks, summary };
}
