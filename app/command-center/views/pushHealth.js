// pushHealth.js — Command Center → CRM & outreach → Push health (bl_comm_0632).
// Does a LoadBoot push really reach the phone? Three sources, one screen:
//   1. Our own delivery receipts: the native Android app (LbPush v3+) tells the server the moment a push arrives — app
//      open or closed — and when it is tapped (push-ack edge function → app_private.push_deliveries).
//   2. Phone health per maker: every app open reports maker / model / Android version / notifications allowed /
//      background-restricted / standby bucket / battery optimisation (cc_app_device_checkin → app_private.app_devices).
//   3. Google's own daily numbers (FCM Data API, fcm-data-pull cron): delivered / dropped because the app was
//      force-stopped / device inactive / delayed by Doze… per kind of notice. Up to 5 days late; small volumes hidden.
// Read-only. Staff-gated in the database by cc_push_report (content.manage OR settings.manage).
import { el, mount } from '../../shared/ui/dom.js';
import { showLoading, showError } from '../../shared/loading.js';
import { sectionHead, statCard, fmtDateTime } from '../../shared/ui/components.js';
import { pushReport } from '../../shared/api.js';
import { humanizeError } from '../../shared/errors.js';

const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) + '%' : '—');
const n = (v) => Number(v || 0);
const BUCKET = { 10: 'active', 20: 'working set', 30: 'frequent', 40: 'rare', 45: 'RESTRICTED', 50: 'never' };
const REASON = { missed: 'Push missed (app closed)', restricted: 'Background-restricted', bucket: 'Restricted standby bucket' };
const yes = (v, good) => v == null ? el('span', { class: 'cc-sub' }, '—')
  : el('span', { class: 'cc-pill cc-pill-' + ((v === good) ? 'green' : 'red') }, v ? 'yes' : 'no');

// FCM Data API field names (Google's docs, read 6 Dec 2026) → words for the table
const OUTCOME = [
  ['delivered', 'Delivered'], ['pending', 'Pending'], ['collapsed', 'Collapsed'],
  ['droppedAppForceStopped', 'Dropped: app force-stopped'], ['droppedDeviceInactive', 'Dropped: device inactive'],
  ['droppedTooManyPendingMessages', 'Dropped: too many pending'], ['droppedTtlExpired', 'Dropped: expired'],
];
const PERF = [
  ['deliveredNoDelay', 'No delay'], ['delayedDeviceOffline', 'Delayed: offline'], ['delayedDeviceDoze', 'Delayed: Doze'],
  ['delayedMessageThrottled', 'Delayed: throttled'], ['delayedUserStopped', 'Delayed: user stopped app'],
];

export function renderPushHealth(host) {
  let days = 30;
  const kpis = el('div', { class: 'cc-kpi-grid', style: 'margin-bottom:22px' });
  const makers = el('div', { class: 'cc-table-wrap', style: 'margin-bottom:22px' });
  const phones = el('div', { class: 'cc-table-wrap', style: 'margin-bottom:22px' });
  const google = el('div', { class: 'cc-table-wrap' });
  const range = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:10px 0' },
    [7, 30, 90].map((d) => el('button', { class: 'cc-chip-btn' + (d === days ? ' on' : ''), onClick: () => { days = d; [...range.children].forEach((b, i) => b.classList.toggle('on', [7, 30, 90][i] === d)); load(); } }, 'Last ' + d + ' days')));

  mount(host, el('div', null, [
    sectionHead('Push health', 'Did each push really reach the phone? Receipts come from the native Android app (new builds only), phone health from every app open, and Google\'s own daily numbers from the FCM Data API.'),
    range, kpis,
    sectionHead('By phone maker', 'Each maker kills background apps its own way. "Missed" = Google accepted the push 15+ minutes ago and the phone never confirmed it. "Closed" = receipts that arrived while LoadBoot was not open — the real proof.'),
    makers,
    sectionHead('Phones', 'Most recent first (200 max). "Needs fix" phones see the Auto-start card in the app until a push reaches them with the app closed.'),
    phones,
    sectionHead('Google delivery data (FCM Data API)', 'Daily, per kind of notice. Google publishes it up to 5 days late and leaves out small volumes, so new or quiet days stay empty.'),
    google,
  ]));
  load();

  async function load() {
    [kpis, makers, phones, google].forEach((b) => showLoading(b, 'Loading…'));
    let r;
    try { r = await pushReport(days); } catch (e) { [kpis, makers, phones, google].forEach((b) => showError(b, humanizeError(e), load)); return; }
    r = r || {};
    const t = r.totals || {};
    mount(kpis, [
      statCard({ icon: 'send', label: 'Pushes to devices', value: String(n(t.deliveries)), sub: 'accepted by Google/Apple: ' + n(t.accepted) + (n(t.refused) ? ' · refused ' + n(t.refused) : '') }),
      statCard({ icon: 'check', label: 'Confirmed on the phone', value: pct(n(t.received), n(t.receipt_capable)), sub: n(t.received) + ' of ' + n(t.receipt_capable) + ' from receipt-capable phones', accent: n(t.missed) ? 'amber' : undefined }),
      statCard({ icon: 'bell', label: 'Arrived with app closed', value: String(n(t.received_closed)), sub: 'missed: ' + n(t.missed) }),
      statCard({ icon: 'clock', label: 'Time to phone', value: t.p50_s != null ? t.p50_s + ' s' : '—', sub: t.p90_s != null ? '90% within ' + t.p90_s + ' s' : 'no receipts yet' }),
      statCard({ icon: 'eye', label: 'Opened (tapped)', value: String(n(t.opened)) }),
    ]);

    const ms = r.makers || [];
    if (!ms.length) mount(makers, el('div', { class: 'lb-state' }, 'No phone has checked in yet. Phones appear here after they open an app build that reports its health.'));
    else mount(makers, el('table', { class: 'cc-table' }, [
      el('thead', null, el('tr', null, ['Maker', 'Phones', 'Receipt builds', 'Notifications off', 'Bg-restricted', 'Restricted bucket', 'Battery unrestricted', 'Sent', 'Confirmed', 'Closed', 'Missed', 'Needs fix', 'Models'].map((h) => el('th', null, h)))),
      el('tbody', null, ms.map((m) => el('tr', { class: 'cc-row' }, [
        el('td', null, el('b', null, (m.maker || '?') + (m.platform === 'ios' ? ' (iOS)' : ''))),
        el('td', null, String(n(m.devices))),
        el('td', null, String(n(m.can_ack))),
        el('td', null, String(n(m.notif_off))),
        el('td', null, String(n(m.bg_restricted))),
        el('td', null, String(n(m.bucket_restricted))),
        el('td', null, String(n(m.battery_unrestricted))),
        el('td', null, String(n(m.sent))),
        el('td', null, pct(n(m.received), n(m.sent))),
        el('td', null, String(n(m.received_closed))),
        el('td', null, n(m.missed) ? el('span', { class: 'cc-pill cc-pill-red' }, String(n(m.missed))) : '0'),
        el('td', null, n(m.needs_fix) ? el('span', { class: 'cc-pill cc-pill-amber' }, String(n(m.needs_fix))) : '0'),
        el('td', null, el('span', { class: 'cc-sub' }, (m.models || []).slice(0, 6).join(', '))),
      ]))),
    ]));

    const ps = r.phones || [];
    if (!ps.length) mount(phones, el('div', { class: 'lb-state' }, 'No phones yet.'));
    else mount(phones, el('table', { class: 'cc-table' }, [
      el('thead', null, el('tr', null, ['Who', 'Phone', 'Android', 'App', 'Receipts', 'Notifications', 'Bg-restricted', 'Bucket', 'Battery unrestricted', 'Last seen', 'Last closed receipt', 'State'].map((h) => el('th', null, h)))),
      el('tbody', null, ps.map((p) => {
        const s = p.state || {};
        return el('tr', { class: 'cc-row' }, [
          el('td', null, [el('b', null, p.who || '—'), p.company ? el('div', { class: 'cc-sub' }, p.company) : '']),
          el('td', null, [(p.maker || '?') + ' ' + (p.model || ''), el('div', { class: 'cc-sub' }, p.install)]),
          el('td', null, (p.os || '—') + (p.sdk ? ' (API ' + p.sdk + ')' : '')),
          el('td', null, el('span', { class: 'cc-sub' }, p.app || '—')),
          el('td', null, yes(p.can_ack, true)),
          el('td', null, yes(p.notif, true)),
          el('td', null, yes(p.bg_restricted, false)),
          el('td', null, p.bucket != null ? el('span', { class: 'cc-pill cc-pill-' + (p.bucket >= 45 ? 'red' : p.bucket >= 40 ? 'amber' : 'gray') }, BUCKET[p.bucket] || String(p.bucket)) : '—'),
          el('td', null, yes(p.battery_unrestricted, true)),
          el('td', null, el('span', { class: 'cc-sub' }, fmtDateTime(p.last_seen))),
          el('td', null, el('span', { class: 'cc-sub' }, p.last_closed_receipt_at ? fmtDateTime(p.last_closed_receipt_at) : '—')),
          el('td', null, s.needs_fix
            ? el('span', { class: 'cc-pill cc-pill-amber', title: s.missed_7d ? s.missed_7d + ' missed in 7 days' : '' }, 'Needs fix · ' + (REASON[s.reason] || s.reason || ''))
            : el('span', { class: 'cc-pill cc-pill-green' }, 'OK')),
        ]);
      })),
    ]));

    const fd = r.fcm_days || [];
    const run = r.fcm_last_run;
    const runLine = run ? el('div', { class: 'cc-sub', style: 'margin:6px 0' }, [
      'Last pull: ' + fmtDateTime(run.at) + ' · ' + n(run.rows) + ' rows',
      run.errors ? el('div', { style: 'color:#b45309;margin-top:4px' }, 'Google answered: ' + Object.values(run.errors)[0]) : '',
    ]) : el('div', { class: 'cc-sub' }, 'Not pulled yet (runs daily at 09:17 UTC).');
    if (!fd.length) { mount(google, el('div', null, [runLine, el('div', { class: 'lb-state' }, 'No data from Google for this period yet.')])); return; }
    mount(google, el('div', null, [runLine, el('table', { class: 'cc-table' }, [
      el('thead', null, el('tr', null, ['Day', 'App', 'Notice', 'Accepted', ...OUTCOME.map((o) => o[1]), ...PERF.map((o) => o[1])].map((h) => el('th', null, h)))),
      el('tbody', null, fd.map((d) => {
        const x = d.data || {}; const o = x.messageOutcomePercents || {}; const pf = x.deliveryPerformancePercents || {};
        const cell = (v) => el('td', null, v == null ? '—' : (Math.round(Number(v) * 10) / 10) + '%');
        const head = [el('td', null, d.day), el('td', null, el('span', { class: 'cc-sub' }, d.package || d.app)), el('td', null, d.label || '(all)')];
        // Google answers every day but leaves `data` empty when too few messages were sent (privacy threshold)
        if (!Object.keys(x).length) return el('tr', { class: 'cc-row' }, [...head, el('td', { colspan: String(1 + OUTCOME.length + PERF.length), class: 'cc-sub' }, 'No numbers — too few messages that day (Google hides small volumes).')]);
        return el('tr', { class: 'cc-row' }, [
          ...head,
          el('td', null, String(x.countMessagesAccepted ?? '—')),
          ...OUTCOME.map((k) => cell(o[k[0]])), ...PERF.map((k) => cell(pf[k[0]])),
        ]);
      })),
    ])]));
  }
}

export default renderPushHealth;
