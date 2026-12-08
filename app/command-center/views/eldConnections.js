// eldConnections.js — Command Center → Carriers → ELD connections (bl_eld_0638), and the same rows inside Carrier 360.
// Which carriers have an ELD / telematics feed, and is it working? Read-only: public.cc_eld_connections(p_org)
// (gate: carriers.view). The database never sends a token here — only whether one is on file.
// States use the carrier card's own words (app/carrier/eld-connect.js): Live · Waiting · Failing · Off, plus
// "Stale" = no error, but the last good poll is over 30 minutes old (the poller runs every 5 minutes).
import { el, mount } from '../../shared/ui/dom.js';
import { showLoading, showError } from '../../shared/loading.js';
import { sectionHead, statCard, fmtDateTime } from '../../shared/ui/components.js';
import { ccEldConnections } from '../../shared/api.js';
import { humanizeError } from '../../shared/errors.js';

const n = (v) => Number(v || 0);
const NAME = { samsara: 'Samsara', motive: 'Motive', generic: 'Webhook (other ELD)' };
const ago = (v) => { if (!v) return ''; const m = Math.round((Date.now() - new Date(v).getTime()) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const hh = Math.round(m / 60); if (hh < 48) return hh + ' h ago'; return Math.round(hh / 24) + ' d ago'; };
const when = (v) => (v ? el('span', { title: fmtDateTime(v) }, ago(v)) : el('span', { class: 'cc-sub' }, '—'));
const stateOf = (r) => (r.stale ? 'stale' : r.state);
const PILL = { live: ['green', 'Live'], stale: ['amber', 'Stale'], wait: ['amber', 'Waiting'], fail: ['red', 'Failing'], off: ['gray', 'Off'] };
const pill = (r) => { const p = PILL[stateOf(r)] || PILL.off; return el('span', { class: 'cc-pill cc-pill-' + p[0] }, p[1]); };
// one sentence staff can act on
const meaning = (r) => {
  if (r.state === 'fail') return (r.last_error || 'The provider refused the token.') + (r.last_error_at ? ' (' + ago(r.last_error_at) + ')' : '') + ' — the carrier must reconnect with a fresh token.';
  if (r.stale) return 'No error on file, but the last good poll was ' + ago(r.last_ok_at) + '. The poller runs every 5 minutes — check eld-poll.';
  if (r.state === 'wait') return r.provider === 'generic' ? 'Webhook address created, but no position has ever arrived — nothing is tracking.' : 'Token saved, waiting for the first 5-minute poll.';
  if (r.state === 'off') return r.status === 'active' ? 'No token on file.' : 'Disconnected by the carrier.';
  return r.provider === 'generic' ? 'Receiving positions.' : 'Polling every 5 minutes.';
};

function table(rows, withCarrier) {
  const heads = (withCarrier ? ['Carrier'] : []).concat(['Provider', 'State', 'Last data', 'GPS points (24 h)', 'Trucks with hours (24 h)', 'What it means', 'Connected']);
  return el('table', { class: 'cc-table' }, [
    el('thead', null, el('tr', null, heads.map((h) => el('th', null, h)))),
    el('tbody', null, rows.map((r) => el('tr', { class: 'cc-row' }, [
      withCarrier ? el('td', null, [el('a', { href: '#/carrier?id=' + r.carrier_id, style: 'font-weight:700' }, r.carrier || 'Unknown carrier'), r.is_demo ? el('span', { class: 'cc-pill cc-pill-gray', style: 'margin-left:6px' }, 'demo') : null]) : null,
      el('td', null, [el('b', null, NAME[r.provider] || r.provider), r.org_name ? el('div', { class: 'cc-sub' }, r.org_name) : null]),
      el('td', null, pill(r)),
      el('td', null, when(r.last_ok_at || r.last_ping_at)),
      el('td', null, String(n(r.positions_24h))),
      el('td', null, r.provider === 'generic' ? el('span', { class: 'cc-sub' }, 'n/a') : String(n(r.hos_trucks_24h))),
      el('td', { style: 'max-width:420px;white-space:normal;line-height:1.45' + (r.state === 'fail' ? ';color:#b91c1c' : '') }, meaning(r)),
      el('td', null, when(r.created_at)),
    ]))),
  ]);
}

export function renderEldConnections(host) {
  let show = 'on';
  const kpis = el('div', { class: 'cc-kpi-grid', style: 'margin-bottom:22px' });
  const list = el('div', { class: 'cc-table-wrap' });
  const chips = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:10px 0' });
  let data = null;
  const paint = () => {
    const rows = (data.rows || []).filter((r) => show === 'all' || (show === 'problem' ? (r.state === 'fail' || r.stale || r.state === 'wait') : r.state !== 'off'));
    mount(chips, [['on', 'Connected'], ['problem', 'Needs attention'], ['all', 'All, with disconnected']].map(([k, t]) => el('button', { class: 'cc-chip-btn' + (k === show ? ' on' : ''), onClick: () => { show = k; paint(); } }, t)));
    if (!rows.length) mount(list, el('div', { class: 'lb-state' }, show === 'problem' ? 'Nothing needs attention.' : 'No carrier has connected an ELD yet. Carriers connect it themselves from Fleet → ELD & telematics.'));
    else mount(list, table(rows, true));
  };
  mount(host, el('div', null, [
    sectionHead('ELD connections', 'Every carrier ELD / telematics feed and whether it is working. Failing ones come first. Read-only — the carrier connects and disconnects from their own Fleet page; tokens are never shown here.'),
    kpis, chips, list,
  ]));
  load();

  async function load() {
    [kpis, list].forEach((b) => showLoading(b, 'Loading…'));
    try { data = (await ccEldConnections(null)) || {}; } catch (e) { [kpis, list].forEach((b) => showError(b, humanizeError(e), load)); return; }
    const t = data.totals || {};
    mount(kpis, [
      statCard({ icon: 'gps', label: 'Connections', value: String(n(t.connections)), sub: n(t.carriers) + ' carrier' + (n(t.carriers) === 1 ? '' : 's') }),
      statCard({ icon: 'check', label: 'Live', value: String(n(t.live)) }),
      statCard({ icon: 'alert', label: 'Failing', value: String(n(t.failing)), sub: 'token refused by the provider', accent: n(t.failing) ? 'red' : undefined }),
      statCard({ icon: 'clock', label: 'Stale', value: String(n(t.stale)), sub: 'no good poll for 30+ min', accent: n(t.stale) ? 'amber' : undefined }),
      statCard({ icon: 'clock', label: 'Waiting', value: String(n(t.waiting)), sub: 'no data received yet', accent: n(t.waiting) ? 'amber' : undefined }),
    ]);
    paint();
  }
}

// Carrier 360 → Fleet: this carrier's connections. Loads itself, like fieldSourcesPanel.
export function eldPanel(orgId) {
  const host = el('div', { style: 'margin-top:12px' }, el('div', { class: 'cc-sub' }, 'Loading ELD connections…'));
  (async () => {
    const title = el('div', { style: 'font-size:.66rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#94a3b8;margin-bottom:4px' }, 'ELD & telematics');
    try {
      const r = (await ccEldConnections(orgId)) || {}; const rows = r.rows || [];
      const on = rows.filter((x) => x.state !== 'off');
      if (!rows.length) { mount(host, [title, el('div', { class: 'cc-sub' }, 'No ELD connected. The carrier connects it from Fleet → ELD & telematics; it is optional.')]); return; }
      mount(host, [title,
        on.length ? null : el('div', { class: 'cc-sub', style: 'margin-bottom:4px' }, 'Nothing connected now — earlier connections below.'),
        el('div', { class: 'cc-table-wrap' }, table(rows, false)),
        el('a', { href: '#/eld-connections', class: 'cc-sub', style: 'display:inline-block;margin-top:4px' }, 'All ELD connections →')]);
    } catch (e) {
      // the RPC reaches staging before prod: where it is not there yet, show nothing instead of an error line
      if (/PGRST202|could not find the function/i.test(String((e && (e.code + ' ' + e.message)) || e))) { mount(host, []); return; }
      mount(host, [title, el('div', { class: 'cc-sub' }, 'ELD connections unavailable: ' + humanizeError(e))]);
    }
  })();
  return host;
}

export default renderEldConnections;
