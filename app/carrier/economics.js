// economics.js — "Know your number".
//
// Carriers think in dollars per week; matching thinks in dollars per mile. This card
// is the translator, and it exists because a carrier told us $3,900 a week over
// WhatsApp and nobody could do anything with it. Now he types it once and sees the
// miles that clear it, on his own dashboard, before a dispatcher has to explain it.
//
// The weekly figure is volunteered, never required. It is his business, not ours —
// so the copy says so, and the number never leaves his account.
// Backend: cc_breakeven() / cc_set_cost_and_lanes() — bl_pref_0229/0230/0231.
import { breakeven, setCostAndLanes, getDispatchPrefs, setDispatchPrefs } from '../shared/api.js';

const money = (n) => '$' + Math.round(Math.abs(Number(n) || 0)).toLocaleString();
// Per-mile rates keep their cents: money() rounds to whole dollars, which showed a $1.50 floor as $2.00.
const perMile = (n) => '$' + Math.abs(Number(n) || 0).toFixed(2);
const signed = (n) => (Number(n) >= 0 ? '+' : '−') + money(n);
const num = (n) => Number(n).toLocaleString('en-US');

const RT = [
  ['only', 'Round trip only', 'Never send me out without a load back'],
  ['prefer', 'Prefer round trips', 'Pair it where you can, one-way is OK sometimes'],
  ['any', 'One-way is fine', 'Send me the best rate, I will find my own reload'],
];

// Premium pass (7 Dec 2026): the same card as the native app's (mobile/src/screens/dash/economics.tsx) — icon badge +
// small-caps eyebrow + title, three tiles, a full-height orange button, a "private" foot. Layout and wording only;
// the RPCs are untouched. Colours that differ between themes hang off html[data-lbtheme="dark"].
const ICON = {
  chart: 'M3 3v18h18M7 15l3-4 3 2 4-6',
  trips: 'M3 11l19-9-9 19-2-8-8-2z',
  finance: 'M12 1v22M5 5h11a3 3 0 010 6H8a3 3 0 000 6h11',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-5M12 8h.01',
};
const ic = (name, size, sw) => '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2)
  + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;flex:none"><path d="' + ICON[name] + '"/></svg>';

const CSS = '<style>'
  + '.lbe-card{position:relative;overflow:hidden;background:var(--lbc-x-field,#111c31);background-image:linear-gradient(135deg,rgba(252,83,5,.09),rgba(252,83,5,0) 70%);border:1px solid var(--lbc-x-line,rgba(255,255,255,.09));border-radius:18px;padding:16px;margin-bottom:14px;box-shadow:0 10px 26px -18px rgba(15,23,42,.35);'
  + '--lbe-orange:#E04A04;--lbe-tile:#FFFFFF;--lbe-in:#FFFFFF;--lbe-chip:#FFFFFF;--lbe-chip-line:#CBD5E1;--lbe-chip-ink:#334155}'
  + 'html[data-lbtheme="dark"] .lbe-card{--lbe-orange:#FF8A4C;--lbe-tile:rgba(255,255,255,.03);--lbe-in:#0b1424;--lbe-chip:rgba(255,255,255,.05);--lbe-chip-line:rgba(255,255,255,.18);--lbe-chip-ink:#C7D3E6}'
  + '.lbe-head{display:flex;align-items:center;gap:12px}'
  + '.lbe-badge{width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:rgba(252,83,5,.15);color:var(--lbe-orange);flex:none}'
  + '.lbe-eyebrow{font-weight:800;font-size:10.5px;letter-spacing:1.1px;color:var(--lbe-orange);text-transform:uppercase}'
  + '.lbe-title{font-weight:800;font-size:16.5px;line-height:23px;color:var(--lbc-x-ink,#eaf1fb)}'
  + '.lbe-sub{font-size:13.76px;line-height:22px;color:var(--lbc-x-ink3,#8ea2c3)}'
  + '.lbe-tiles{display:flex;gap:8px}'
  + '.lbe-tile{flex:1;min-width:0;border:1px solid var(--lbc-x-line,rgba(255,255,255,.09));border-radius:12px;padding:9px 10px;background:var(--lbe-tile)}'
  + '.lbe-tile b{display:block;font-weight:700;font-size:12.8px;line-height:17.5px;color:var(--lbc-x-ink,#eaf1fb);margin-top:5px}'
  + '.lbe-tile.v b{font-weight:800;font-size:15.5px;line-height:21px;margin-top:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.lbe-tile span{display:block;font-size:11.52px;line-height:16px;color:var(--lbc-x-ink3,#8ea2c3)}'
  + '.lbe-tile svg{color:var(--lbe-orange)}'
  + '.lbe-lbl{font-weight:700;font-size:12.8px;line-height:19px;color:var(--lbc-x-ink2,#c9d8ee);margin-bottom:6px}'
  + '.lbe-row{display:flex;align-items:stretch;gap:8px}'
  + '.lbe-inwrap{position:relative;flex:1;min-width:0;display:flex;align-items:center}'
  + '.lbe-inwrap>span{position:absolute;pointer-events:none;color:var(--lbc-x-ink3,#8ea2c3)}'
  + '.lbe-card .lbe-cost{width:100%;height:48px;box-sizing:border-box;background:var(--lbe-in);border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));border-radius:12px;padding:0 58px 0 28px;color:var(--lbc-x-ink,#eaf1fb);font:inherit;font-size:17px;font-weight:700;-moz-appearance:textfield;appearance:textfield}'
  + '.lbe-cost::-webkit-outer-spin-button,.lbe-cost::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}'
  + '.lbe-cost::placeholder{color:var(--lbc-x-ink3,#8ea2c3);opacity:1}'
  + '.lbe-go{height:48px;min-width:112px;background:#FC5305;border:0;border-radius:12px;padding:0 18px;color:#fff;font:inherit;font-weight:800;font-size:14.72px;cursor:pointer;box-shadow:0 8px 18px -10px rgba(252,83,5,.8)}'
  + '.lbe-go:active{opacity:.9}.lbe-go:disabled{opacity:.7;cursor:default}'
  + '.lbe-check{position:relative;display:flex;align-items:center;gap:9px;margin-top:12px;cursor:pointer;font-size:13.12px;line-height:19px;color:var(--lbc-x-ink2,#c9d8ee)}'
  + '.lbe-check input{position:absolute;opacity:0;width:1px;height:1px}'
  + '.lbe-box{width:18px;height:18px;border-radius:5px;box-sizing:border-box;border:1.5px solid var(--lbc-x-ink3,#8ea2c3);display:flex;align-items:center;justify-content:center;flex:none;color:transparent}'
  + '.lbe-check input:checked+.lbe-box{background:#0883F7;border-color:#0883F7;color:#fff}'
  + '.lbe-check input:focus-visible+.lbe-box{outline:2px solid #0883F7;outline-offset:2px}'
  + '.lbe-foot{display:flex;align-items:center;gap:7px;margin-top:12px;padding-top:11px;border-top:1px solid var(--lbc-x-line,rgba(255,255,255,.09));font-size:12.16px;line-height:17.5px;color:var(--lbc-x-ink3,#8ea2c3)}'
  + '.lbe-edit{display:flex;align-items:center;gap:5px;background:none;border:1px solid var(--lbc-x-line,rgba(255,255,255,.09));border-radius:10px;padding:6px 10px;color:var(--lbc-x-link,#7cc0ff);font:inherit;font-weight:700;font-size:12.8px;cursor:pointer;flex:none}'
  + '.lbe-cap{font-weight:700;font-size:10.2px;letter-spacing:.5px;color:var(--lbc-x-ink3,#8ea2c3)}'
  + '.lbe-note{display:flex;gap:9px;margin-top:12px;border-radius:12px;padding:10px 12px;background:rgba(8,131,247,.09);border:1px solid rgba(8,131,247,.22);font-size:12.8px;line-height:19.2px;color:var(--lbc-x-ink2,#c9d8ee)}'
  + '.lbe-note svg{color:var(--lbc-x-link,#7cc0ff);margin-top:2px}'
  + '.lbe-rt{min-height:40px;border-radius:999px;padding:8px 15px;border:1.5px solid var(--lbe-chip-line);background:var(--lbe-chip);color:var(--lbe-chip-ink);font:inherit;font-weight:700;font-size:13px;line-height:19.8px;cursor:pointer}'
  + '.lbe-rt:hover{background:rgba(8,131,247,.14)}'
  + '.lbe-rt.on,.lbe-rt.on:hover{background:#0883F7;border-color:#0883F7;color:#fff;box-shadow:0 8px 18px -10px rgba(8,131,247,.9)}'
  + '</style>';

/** icon badge + small caps eyebrow + title — the same head as the Account status card */
const head = (eyebrow, title, right) => '<div class="lbe-head"><div class="lbe-badge">' + ic('chart', 21, 2.1) + '</div>'
  + '<div style="flex:1;min-width:0"><div class="lbe-eyebrow">' + eyebrow + '</div><div class="lbe-title">' + title + '</div></div>' + (right || '') + '</div>';

let _data = null;

function invite(host) {
  host.innerHTML = CSS + '<div class="lbe-card" data-lbe="card">'
    + head('Know your number', 'What does one week cost you?')
    + '<div class="lbe-sub" style="margin-top:10px">Truck, fuel, insurance, wages — all of it. One figure, and we show you:</div>'
    + '<div class="lbe-tiles" style="margin:10px 0 14px">'
    + [['trips', 'Break-even', 'miles a week'], ['finance', 'Cost', 'per mile'], ['clock', 'Miles', 'per day']]
      .map(([i, a1, a2]) => '<div class="lbe-tile">' + ic(i, 15, 2) + '<b>' + a1 + '</b><span>' + a2 + '</span></div>').join('')
    + '</div>'
    + '<div class="lbe-lbl">Weekly cost to run</div>'
    + '<div class="lbe-row">'
    + '<div class="lbe-inwrap">'
    + '<input class="lbe-cost" type="number" min="1" step="50" inputmode="numeric" placeholder="3,900" aria-label="What one week costs you to run, in dollars">'
    + '<span style="left:13px;font-weight:700;font-size:17px">$</span>'
    + '<span style="right:12px;font-size:12.5px">/ week</span>'
    + '</div>'
    + '<button type="button" class="lbe-go">Show me</button>'
    + '</div>'
    + '<label class="lbe-check"><input class="lbe-pay" type="checkbox" checked><span class="lbe-box">'
    + '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>'
    + '</span><span style="flex:1">That figure includes what I pay myself and my drivers</span></label>'
    + '<div class="lbe-err" style="color:var(--lbc-x-danger,#f87171);font-size:13.12px;line-height:20.3px;font-weight:600;margin-top:8px;display:none"></div>'
    + '<div class="lbe-foot">' + ic('lock', 13, 2) + '<span style="flex:1">Private — it stays on your account and is only ever shown to you.</span></div>'
    + '</div>';

  const go = host.querySelector('.lbe-go');
  const inp = host.querySelector('.lbe-cost');
  const err = host.querySelector('.lbe-err');
  const save = async () => {
    const v = Number(String(inp.value).replace(/[^0-9.]/g, ''));
    if (!v || v <= 0) { err.textContent = 'Enter what one week costs you to run.'; err.style.display = ''; inp.focus(); return; }
    go.disabled = true; go.textContent = 'Working…'; err.style.display = 'none';
    try {
      _data = await setCostAndLanes(v, host.querySelector('.lbe-pay').checked, null);
      render(host);
    } catch (e) {
      go.disabled = false; go.textContent = 'Show me';
      err.textContent = (e && e.message) || 'Could not save that.'; err.style.display = '';
    }
  };
  go.addEventListener('click', save);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
}

function answer(host, d) {
  const rows = d.scenarios || [];
  const best = rows.reduce((m, r) => Math.max(m, Math.abs(Number(r.over_cost) || 0)), 1);

  const bars = rows.map((r) => {
    const over = Number(r.over_cost) || 0;
    const pct = Math.max(4, Math.round((Math.abs(over) / best) * 100));
    const col = over >= 0 ? 'var(--lbc-x-ok,#34d399)' : 'var(--lbc-x-danger,#f87171)';
    const soft = over >= 0 ? 'rgba(52,211,153,.16)' : 'rgba(248,113,113,.16)';
    return '<div style="display:flex;align-items:center;gap:10px;margin:5px 0">'
      + '<div style="width:52px;color:var(--lbc-x-ink3,#8ea2c3);font-size:12.8px;font-weight:700;text-align:right">' + num(r.miles) + '</div>'
      + '<div style="flex:1;height:8px;background:' + soft + ';border-radius:99px;overflow:hidden">'
      + '<div style="width:' + pct + '%;height:100%;background:' + col + ';border-radius:99px"></div></div>'
      + '<div style="width:62px;text-align:right;color:' + col + ';font-size:13.12px;font-weight:800">' + signed(over) + '</div>'
      + '<div style="width:52px;text-align:right;color:var(--lbc-x-ink3,#8ea2c3);font-size:12.16px">' + perMile(r.cost_per_mile) + '</div>'
      + '</div>';
  }).join('');

  const chips = RT.map(([v, label, sub]) => {
    const on = d.round_trip_pref === v;
    return '<button type="button" class="lbe-rt' + (on ? ' on' : '') + '" data-v="' + v + '" title="' + sub + '" aria-pressed="' + on + '">'
      + (on ? '✓ ' : '') + label + '</button>';
  }).join('');

  host.innerHTML = CSS + '<div class="lbe-card" data-lbe="card">'
    + head('Your break-even', 'Miles that cover your week',
      '<button type="button" class="lbe-edit" aria-label="Edit your weekly cost">' + ic('pen', 13, 2) + 'Edit</button>')

    + '<div style="display:flex;align-items:baseline;gap:9px;margin-top:14px">'
    + '<div style="font-size:40px;line-height:42px;letter-spacing:-.8px;font-weight:800;color:var(--lbc-x-ink,#eaf1fb)">' + num(d.breakeven_miles) + '</div>'
    + '<div style="flex:1;color:var(--lbc-x-ink3,#8ea2c3);font-size:14.4px;font-weight:700">loaded miles a week</div></div>'
    + '<div class="lbe-tiles" style="margin-top:12px">'
    + [['Weekly cost', money(d.weekly_cost)], ['Your floor', perMile(d.rpm) + '/mi'], ['Per day', num(d.miles_per_day) + ' mi']]
      .map(([l, v]) => '<div class="lbe-tile v"><b>' + v + '</b><span>' + l + '</span></div>').join('')
    + '</div>'
    + '<div class="lbe-sub" style="font-size:12.48px;line-height:18.6px;margin:8px 0 14px">After our ' + d.fee_pct + '% fee, over ' + d.driving_days + ' driving days.</div>'

    + '<div style="font-weight:800;font-size:12.8px;line-height:19px;color:var(--lbc-x-ink,#eaf1fb);margin-bottom:2px">What each week leaves you</div>'
    + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:2px">'
    + '<div class="lbe-cap" style="width:52px;text-align:right">MILES</div><div class="lbe-cap" style="flex:1">AFTER COSTS</div><div class="lbe-cap" style="width:52px;text-align:right">COST/MI</div></div>'

    + bars

    + '<div class="lbe-note">' + ic('info', 15, 2) + '<span style="flex:1">Your cost per mile falls as the miles rise — which is why miles move your margin more than rate does.</span></div>'

    + '<div style="margin-top:14px">'
    + '<div style="font-weight:800;font-size:12.8px;line-height:19.8px;color:var(--lbc-x-ink,#eaf1fb);margin-bottom:8px">How should we pair your lanes?</div>'
    + '<div style="display:flex;gap:7px;flex-wrap:wrap">' + chips + '</div></div>'
    + '</div>';

  host.querySelector('.lbe-edit').addEventListener('click', () => invite(host));
  host.querySelectorAll('.lbe-rt').forEach((b) => b.addEventListener('click', async () => {
    const prev = d.round_trip_pref;
    d.round_trip_pref = b.dataset.v;
    answer(host, d);
    try { _data = await setCostAndLanes(null, null, b.dataset.v); }
    catch (_) { d.round_trip_pref = prev; answer(host, d); }
  }));
}

// The second question: the cost is saved, but there is no rate floor to divide it by (cc_breakeven answers
// ready:false, need:'min_rpm'). Without this the card went back to the first question after "Show me", as if
// nothing had been saved.
function askRate(host, d) {
  host.innerHTML = CSS + '<div class="lbe-card" data-lbe="card">'
    + head('Know your number', 'One more number: your rate floor')
    + '<div class="lbe-sub" style="margin:10px 0 14px">Saved: ' + money(d.weekly_cost) + ' a week. Now the lowest rate per mile you take a load for — your break-even is that cost divided by this rate.</div>'
    + '<div class="lbe-lbl">Lowest rate per mile</div>'
    + '<div class="lbe-row">'
    + '<div class="lbe-inwrap">'
    + '<input class="lbe-cost" type="number" min="0.1" step="0.05" inputmode="decimal" placeholder="2.25" aria-label="The lowest rate per mile you take, in dollars">'
    + '<span style="left:13px;font-weight:700;font-size:17px">$</span>'
    + '<span style="right:12px;font-size:12.5px">/ mile</span>'
    + '</div>'
    + '<button type="button" class="lbe-go">Show me</button>'
    + '</div>'
    + '<div class="lbe-err" style="color:var(--lbc-x-danger,#f87171);font-size:13.12px;line-height:20.3px;font-weight:600;margin-top:8px;display:none"></div>'
    + '<button type="button" class="lbe-back" style="background:none;border:0;padding:0;margin-top:12px;color:var(--lbc-x-link,#7cc0ff);font:inherit;font-weight:700;font-size:12.8px;cursor:pointer">Change the weekly cost</button>'
    + '<div class="lbe-foot">' + ic('lock', 13, 2) + '<span style="flex:1">This is also the floor we use when we match loads to you. Change it any time in Account.</span></div>'
    + '</div>';

  const go = host.querySelector('.lbe-go');
  const inp = host.querySelector('.lbe-cost');
  const err = host.querySelector('.lbe-err');
  const save = async () => {
    const v = Number(String(inp.value).replace(',', '.'));
    if (!v || v <= 0 || v > 25) { err.textContent = 'Enter the lowest rate per mile you take, for example 2.25.'; err.style.display = ''; inp.focus(); return; }
    go.disabled = true; go.textContent = 'Working…'; err.style.display = 'none';
    try {
      // cc_set_dispatch_prefs overwrites these six fields, so the saved ones go back with the new floor
      const dp = (await getDispatchPrefs()) || {};
      await setDispatchPrefs({ min_rpm: v, preferred_equipment: dp.preferred_equipment || [], preferred_lanes: dp.preferred_lanes || [],
        home_base: dp.home_base || null, max_deadhead_miles: dp.max_deadhead_miles || null, notes: dp.notes || null });
      // the portal keeps its own copy of the preferences (availability switch): tell it to read them again
      try { window.dispatchEvent(new CustomEvent('lb:dispatch-prefs-saved')); } catch (_) {}
      _data = await breakeven();
      render(host);
    } catch (e) {
      go.disabled = false; go.textContent = 'Show me';
      err.textContent = (e && e.message) || 'Could not save that.'; err.style.display = '';
    }
  };
  go.addEventListener('click', save);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  host.querySelector('.lbe-back').addEventListener('click', () => invite(host));
}

function render(host) {
  if (_data && _data.ready) answer(host, _data);
  else if (_data && _data.need === 'min_rpm') askRate(host, _data);
  else invite(host);
}

export async function mountBreakevenCard(host) {
  if (!host) return;
  try { _data = await breakeven(); } catch (_) { host.innerHTML = ''; return; }
  render(host);
}

// Small inline chip for a truck's derived loading capability. Same three fields the
// carrier already gave us — liftgate, dock height, pallet jack — turned into the one
// sentence a broker actually needs.
export function loadingChip(profile) {
  if (!profile) return '';
  const tone = profile.code === 'ground_capable' ? ['var(--lbc-x-ok,#34d399)', 'rgba(52,211,153,.14)']
    : profile.code === 'dock_or_forklift' ? ['var(--lbc-x-link,#7cc0ff)', 'rgba(8,131,247,.14)']
    : profile.code === 'forklift_or_leveler' ? ['var(--lbc-x-gold,#fbbf24)', 'rgba(251,191,36,.14)']
    : ['var(--lbc-x-ink3,#8ea2c3)', 'rgba(255,255,255,.07)'];
  return '<span title="' + String(profile.detail || '').replace(/"/g, '&quot;') + '" '
    + 'style="background:' + tone[1] + ';border:1px solid color-mix(in srgb,' + tone[0] + ' 33%,transparent);color:' + tone[0]
    + ';border-radius:999px;padding:3px 10px;font-size:.74rem;font-weight:800;white-space:nowrap">'
    + (profile.code === 'unknown' ? '? ' : '') + profile.label + '</span>';
}
