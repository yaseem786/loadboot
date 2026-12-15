// accountRequests.js — the Account requests desk (bl_acct_0700, 14 Dec 2026).
//
// A carrier's "Request pause" / "Request closure" (carrier portal → Account → Danger zone) used to land only as a staff
// notification pointing at /carriers. No screen listed them, "done" changed nothing on the account, and no step ever
// closed one. This desk shows everything the carrier saved with the request and gives staff the real actions:
//   cc_account_requests_desk(view)           one read: rows (request + carrier + live blockers + duplicates + hold) and KPIs
//   cc_account_request_act(id, act, note)    pause | resume | close | decline | withdraw — all re-checked server side
// Close is refused while a load is running or a settlement is unpaid, puts the account in a 30-day reopen window,
// hides it from brokers and applies the exit hold (same machinery as deletion, bl_acct_0550).
import { el, mount } from '../../shared/ui/dom.js';
import { showLoading, showEmpty, showError } from '../../shared/loading.js';
import { sectionHead, statCard, openDrawer, fmtDate, fmtDateTime, ago, askReason, askConfirm, segmented } from '../../shared/ui/components.js';
import { ccAccountRequestsDesk, ccAccountRequestAct } from '../../shared/api.js';
import { humanizeError, toast } from '../../shared/errors.js';
import { orgHrefFor } from '../../shared/ui/entityLink.js';

const CSS = `
.ar-list{display:grid;gap:10px}
.ar-card{display:grid;grid-template-columns:minmax(0,2.2fr) minmax(0,1.1fr) minmax(0,1.3fr) auto;gap:14px;align-items:center;
  background:#fff;border:1px solid #e6ebf3;border-radius:14px;padding:14px 16px;cursor:pointer;
  box-shadow:0 10px 28px -24px rgba(16,34,59,.35);transition:border-color .15s,box-shadow .15s,transform .15s}
.ar-card:hover{border-color:#0883F7;box-shadow:0 14px 34px -22px rgba(16,34,59,.38);transform:translateY(-1px)}
.ar-card:focus-visible{outline:2px solid #0883F7;outline-offset:2px}
.ar-card.ar-close{border-left:4px solid #dc2626}
.ar-card.ar-pause{border-left:4px solid #d97706}
.ar-card.ar-window{border-left:4px solid #6366f1}
.ar-who{display:flex;gap:12px;align-items:center;min-width:0}
.ar-av{flex:0 0 40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:800;color:#fff;background:linear-gradient(135deg,#0883F7,#10223B)}
.ar-name{font-weight:700;color:#10223B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ar-sub{color:#6b7d99;font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ar-k{color:#6b7d99;font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:3px}
.ar-v{color:#10223B;font-size:.9rem;word-break:break-word}
.ar-go{color:#9aa9c0;font-size:1.4rem;padding-left:4px}
.ar-pill{text-transform:none!important}
.ar-sec{margin:18px 0 8px;font-size:.76rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#6b7d99}
.ar-box{background:#f8fafd;border:1px solid #e6ebf3;border-radius:12px;padding:12px 14px}
.ar-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px}
.ar-cmp{display:grid;grid-template-columns:minmax(0,1.4fr) 1fr 1fr;gap:6px 12px;font-size:.88rem;align-items:center}
.ar-cmp .h{font-size:.7rem;font-weight:800;color:#6b7d99;text-transform:uppercase;letter-spacing:.05em}
.ar-cmp .bad{color:#b91c1c;font-weight:700}
.ar-quote{border-left:3px solid #0883F7;padding:8px 12px;background:#eff6ff;border-radius:0 10px 10px 0;color:#1c2f4d;white-space:pre-wrap;line-height:1.55;word-break:break-word}
.ar-quote.empty{border-left-color:#9aa9c0;background:#f8fafd;color:#6b7d99;font-style:italic}
.ar-ul{margin:0;padding-left:18px;line-height:1.7;color:#1c2f4d;font-size:.9rem}
.ar-dup{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #e6ebf3}
.ar-dup:last-child{border-bottom:0}
.ar-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.ar-danger{background:#dc2626!important;border-color:#dc2626!important;color:#fff!important}
.ar-danger[disabled],.ar-actions button[disabled]{opacity:.45;cursor:not-allowed}
.ar-banner{border-radius:12px;padding:12px 14px;margin-bottom:12px;line-height:1.55;font-size:.9rem}
.ar-banner.red{background:#fef2f2;border:1px solid #fecaca;color:#991b1b}
.ar-banner.amber{background:#fffbeb;border:1px solid #fde68a;color:#92400e}
.ar-banner.green{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534}
.ar-banner.blue{background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a}
.ar-banner.violet{background:#eef2ff;border:1px solid #c7d2fe;color:#3730a3}
.ar-bar{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:14px 0 12px}
@media(max-width:860px){.ar-card{grid-template-columns:1fr 1fr;gap:10px}.ar-who{grid-column:1/-1}.ar-go{display:none}.ar-grid{grid-template-columns:1fr}.ar-cmp{grid-template-columns:1.2fr 1fr 1fr}}
`;

const pill = (text, tone) => el('span', { class: 'cc-pill ar-pill cc-pill-' + tone }, [el('i', { class: 'cc-pill-dot' }), text]);
const field = (k, v) => el('div', null, [el('div', { class: 'ar-k' }, k), el('div', { class: 'ar-v' }, v == null || v === '' ? '—' : v)]);
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const initialsOf = (r) => (String(r.carrier || r.email || '?').trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('') || '?').toUpperCase();
const whoOf = (r) => r.carrier || r.email || 'this carrier';
const actionLabel = (a) => (a === 'close' ? 'Close account' : 'Pause new offers');
const blockersOf = (live) => ({ trips: Number((live || {}).open_trips || 0), unpaid: Number((live || {}).unpaid_settlements || 0), amount: Number((live || {}).unpaid_amount || 0) });
const isBlocked = (r) => { const b = blockersOf(r.live); return r.action === 'close' && (b.trips > 0 || b.unpaid > 0); };
const statusLabel = (s) => ({ open: ['Waiting for a person', 'amber'], done: ['Done', 'green'], declined: ['Declined', 'gray'], withdrawn: ['Withdrawn', 'gray'],
  closed: ['Closed · reopen window', 'blue'], reopened: ['Reopened by carrier', 'green'], final: ['Closed for good', 'gray'] }[s] || [String(s || '—'), 'gray']);
const ageText = (h) => (h == null ? '' : h < 1 ? 'just now' : h < 24 ? plural(h, 'hour') + ' ago' : plural(Math.floor(h / 24), 'day') + ' ago');
const accountState = (s) => ({ active: 'Active', paused: 'Paused', closed: 'Closed', pending: 'Pending', suspended: 'Suspended' }[s] || s || '—');

export function renderAccountRequests(host) {
  let view = 'open';
  let rows = [];
  let summary = {};
  const kpiHost = el('div');
  const barHost = el('div');
  const listHost = el('div');
  const onChanged = () => { try { window.dispatchEvent(new CustomEvent('lb:account-requests-changed')); } catch (_) {} };

  function paintKpis() {
    const s = summary || {};
    mount(kpiHost, el('div', { class: 'cc-kpi-grid' }, [
      statCard({ icon: 'list', label: 'Open requests', value: String(s.open || 0), sub: s.open ? (s.open_close || 0) + ' close · ' + (s.open_pause || 0) + ' pause' : 'nothing waiting', accent: s.open ? 'blue' : 'green', onClick: () => setView('open') }),
      statCard({ icon: 'alert', label: 'Waiting over 24h', value: String(s.over_24h || 0), sub: s.oldest_open_hours != null ? 'oldest ' + ageText(s.oldest_open_hours) : 'none waiting', accent: s.over_24h ? 'red' : 'green', onClick: () => setView('open') }),
      statCard({ icon: 'clock', label: 'Blocked closes', value: String(s.blocked || 0), sub: s.blocked ? 'live load or money owed' : 'none blocked', accent: s.blocked ? 'amber' : 'green', onClick: () => setView('open') }),
      statCard({ icon: 'shield', label: 'In reopen window', value: String(s.closed_window || 0), sub: 'closed, can come back in 30 days', accent: 'blue', onClick: () => setView('closed') }),
    ]));
  }

  function setView(v) { if (v === view) return; view = v; paintBar(); load(); }
  function paintBar() {
    mount(barHost, el('div', { class: 'ar-bar' }, [
      segmented([
        { value: 'open', label: 'Open' },
        { value: 'closed', label: 'Closed · reopen window' },
        { value: 'history', label: 'History' },
        { value: 'all', label: 'All' },
      ], view, (v) => { view = v; load(); }),
      el('button', { class: 'lb-btn lb-btn-sm lb-btn-ghost', onClick: () => load() }, 'Refresh'),
    ]));
  }

  async function load() {
    showLoading(listHost, 'Loading account requests…');
    let res;
    try { res = await ccAccountRequestsDesk(view); }
    catch (e) { showError(listHost, humanizeError(e), load); return; }
    rows = (res && res.rows) || [];
    summary = (res && res.summary) || {};
    paintKpis();
    if (!rows.length) {
      showEmpty(listHost, view === 'open'
        ? 'No open requests. When a carrier asks to pause or close their account, it appears here straight away.'
        : 'Nothing in this view yet.');
      return;
    }
    // Open: close requests first (they switch an account off), then oldest first.
    if (view === 'open') rows.sort((a, b) => (a.action === b.action ? new Date(a.created_at) - new Date(b.created_at) : a.action === 'close' ? -1 : 1));
    mount(listHost, el('div', { class: 'ar-list' }, rows.map(card)));
  }

  function card(r) {
    const open = r.status === 'open';
    const [sl, st] = statusLabel(r.status);
    const b = blockersOf(r.live);
    const cls = 'ar-card' + (open ? (r.action === 'close' ? ' ar-close' : ' ar-pause') : r.status === 'closed' ? ' ar-window' : '');
    const state = r.status === 'closed'
      ? pill(plural(Number(r.days_left || 0), 'day') + ' left to reopen', 'blue')
      : open && r.action === 'close'
        ? (isBlocked(r) ? pill(plural(b.trips, 'live load') + ' · ' + plural(b.unpaid, 'unpaid settlement'), 'red') : pill('Nothing blocks the close', 'green'))
        : pill(sl, st);
    return el('div', { class: cls, role: 'button', tabindex: '0', 'aria-label': 'Open ' + actionLabel(r.action).toLowerCase() + ' request for ' + whoOf(r),
      onClick: () => openOne(r),
      onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openOne(r); } } }, [
      el('div', { class: 'ar-who' }, [
        el('div', { class: 'ar-av' }, initialsOf(r)),
        el('div', { style: 'min-width:0' }, [
          el('div', { class: 'ar-name' }, whoOf(r)),
          el('div', { class: 'ar-sub' }, (r.contact_name ? r.contact_name + ' · ' : '') + (r.email || '—')),
        ]),
      ]),
      el('div', null, [el('div', { class: 'ar-k' }, actionLabel(r.action)), el('div', { class: 'ar-v' }, fmtDate(r.created_at)), el('div', { class: 'ar-sub' }, ageText(r.age_hours))]),
      el('div', null, [
        el('div', { class: 'ar-k' }, open ? 'Where it stands' : 'Outcome'),
        state,
        el('div', { class: 'ar-sub', style: 'margin-top:4px' }, r.reason ? '“' + r.reason + '”' : 'No reason given'),
      ]),
      el('div', { class: 'ar-go' }, '›'),
    ]);
  }

  // ------------------------------------------------------------------ one request
  function openOne(r) {
    const body = el('div');
    const drawer = openDrawer(whoOf(r), body, { subtitle: actionLabel(r.action) + ' · requested ' + fmtDateTime(r.created_at) });
    paintOne(r, body, drawer);
  }

  function banner(r) {
    const b = blockersOf(r.live);
    if (r.status === 'open' && r.action === 'close') {
      return isBlocked(r)
        ? el('div', { class: 'ar-banner red' }, [el('b', null, 'Not yet. '), 'They have ' + plural(b.trips, 'load') + ' still running and ' + plural(b.unpaid, 'settlement') + ' unpaid (' + money(b.amount) + '). Settle both with them first; the close button unlocks on its own.'])
        : el('div', { class: 'ar-banner blue' }, [el('b', null, 'Ready to close. '), 'No load is running and nothing is owed. Speak to them first if you want to keep them; closing gives them 30 days to reopen on their own.']);
    }
    if (r.status === 'open') return el('div', { class: 'ar-banner amber' }, [el('b', null, 'They asked to stop new load offers. '), 'Pausing keeps their account, documents and history, and they get an email that says it was done at their request.']);
    if (r.status === 'closed') return el('div', { class: 'ar-banner violet' }, [el('b', null, 'Closed ' + fmtDateTime(r.effective_at) + '. '), 'They can reopen it themselves until ' + fmtDate(r.reversible_until) + ' (' + plural(Number(r.days_left || 0), 'day') + ' left). Hidden from brokers; exit hold on.']);
    const [sl, st] = statusLabel(r.status);
    return el('div', { class: 'ar-banner ' + (st === 'green' ? 'green' : 'blue') }, sl + (r.handled_at ? ' · ' + fmtDateTime(r.handled_at) : '') + (r.handled_by ? ' by ' + r.handled_by : '') + (r.reopened_at ? ' · reopened ' + fmtDateTime(r.reopened_at) : ''));
  }

  function paintOne(r, body, drawer) {
    const open = r.status === 'open';
    const orgHref = r.org_id ? orgHrefFor('carrier', r.org_id) : null;
    const mcdot = [r.mc_number ? 'MC ' + r.mc_number : '', r.dot_number ? 'DOT ' + r.dot_number : ''].filter(Boolean).join(' · ');

    const facts = el('div', { class: 'ar-box ar-grid' }, [
      field('Carrier', r.carrier),
      field('Asked for', actionLabel(r.action)),
      field('Requested by', r.contact_name),
      field('Email', r.email ? el('span', null, [el('a', { href: 'mailto:' + r.email, style: 'color:#0883F7;font-weight:600' }, r.email), r.email_confirmed_at ? '' : el('span', { class: 'ar-sub', style: 'display:block' }, 'email never confirmed')]) : null),
      field('Phone', r.phone),
      field('MC / DOT', mcdot || 'Not on file'),
      field('Account opened', r.org_created_at ? fmtDate(r.org_created_at) : null),
      field('Last sign-in', r.last_sign_in_at ? fmtDateTime(r.last_sign_in_at) : 'Never'),
      field('Requested', fmtDateTime(r.created_at) + ' · ' + ageText(r.age_hours)),
      field('Account now', accountState(r.org_status) + (r.broker_visible ? ' · visible to brokers' : ' · hidden from brokers')),
      field('Profile', orgHref ? el('a', { href: orgHref, style: 'color:#0883F7;font-weight:600' }, 'Open Carrier 360 →') : null),
      field('Earlier requests', Number(r.other_requests || 0) ? plural(Number(r.other_requests), 'other request') : 'None'),
    ]);

    const reason = [el('div', { class: 'ar-sec' }, 'What they wrote'),
      r.reason ? el('div', { class: 'ar-quote' }, r.reason) : el('div', { class: 'ar-quote empty' }, 'No reason given. Worth asking: it is the one thing that tells you whether they can be kept.')];

    // what the account looked like when they asked, against right now
    const snap = r.snapshot || {};
    const live = r.live || {};
    const row = (label, a, b, badWhen) => [el('div', null, label),
      el('div', { class: badWhen && badWhen(a) ? 'bad' : '' }, a == null ? '—' : String(a)),
      el('div', { class: badWhen && badWhen(b) ? 'bad' : '' }, b == null ? '—' : String(b))];
    const pos = (v) => Number(v || 0) > 0;
    const cmp = [el('div', { class: 'ar-sec' }, 'Their account: when they asked and now'), el('div', { class: 'ar-box ar-cmp' }, [
      el('div', { class: 'h' }, ''), el('div', { class: 'h' }, 'When they asked'), el('div', { class: 'h' }, 'Now'),
      ...row('Loads running', snap.open_trips, live.open_trips, pos),
      ...row('Unpaid settlements', snap.unpaid_settlements != null ? snap.unpaid_settlements + ' · ' + money(snap.unpaid_amount) : null, live.unpaid_settlements + ' · ' + money(live.unpaid_amount), (v) => v && !String(v).startsWith('0 ')),
      ...row('Dispatcher assigned', snap.dispatcher_assignments, live.dispatcher_assignments),
      ...row('Trips ever', snap.trips_total, live.trips_total),
      ...row('Settlements ever', snap.settlements_total, live.settlements_total),
      ...row('Onboarding stage', snap.onboarding_stage, live.onboarding_stage),
      ...row('Account status', snap.org_status ? accountState(snap.org_status) : null, accountState(live.org_status)),
    ]), (r.dispatchers || []).length ? el('div', { class: 'ar-sub', style: 'margin-top:6px;white-space:normal' }, 'Dispatcher now: ' + r.dispatchers.join(', ') + '. Closing ends the assignment and emails them.') : null];

    const dups = (r.same_name || []).length ? [el('div', { class: 'ar-sec' }, 'Other accounts with the same name or DOT'),
      el('div', { class: 'ar-banner amber', style: 'margin-bottom:8px' }, 'Check which account they actually use before you act. A duplicate sign-up is a common reason for a close request.'),
      el('div', { class: 'ar-box' }, r.same_name.map((d) => el('div', { class: 'ar-dup' }, [
        el('div', { style: 'min-width:0' }, [
          el('div', { class: 'ar-name', style: 'font-size:.9rem' }, d.name || '—'),
          el('div', { class: 'ar-sub' }, (d.email || 'no email') + ' · opened ' + fmtDate(d.created_at) + ' · ' + (d.email_confirmed ? 'email confirmed' : 'email not confirmed') + ' · ' + (d.last_sign_in_at ? 'signed in ' + ago(d.last_sign_in_at) : 'never signed in')),
        ]),
        el('a', { href: orgHrefFor('carrier', d.org_id), style: 'color:#0883F7;font-weight:600;font-size:.85rem' }, accountState(d.status) + ' →'),
      ])))] : null;

    const eh = r.exit_hold || {};
    const hold = eh.applied ? [el('div', { class: 'ar-sec' }, 'Exit hold'), el('div', { class: 'ar-box' }, [
      el('div', { style: 'font-size:.85rem;margin-bottom:6px' }, eh.live
        ? 'On since ' + fmtDateTime(eh.started_at) + ': no reminders, texts, WhatsApp, push or Riley calls reach this account. Account and billing notices still go.'
        : 'Lifted ' + fmtDateTime(eh.lifted_at) + (eh.lifted_note ? ' (' + eh.lifted_note + ')' : '') + '. Dispatcher assignments were not restored.'),
      el('ul', { class: 'ar-ul' }, (eh.holds || []).flatMap((h) => {
        const act = h.actions || {};
        const lines = (act.assignments || []).map((a) => el('li', null, 'Dispatcher ' + (a.dispatcher || '—') + ' released · ' + (a.posts_withdrawn || 0) + ' posts withdrawn · ' + (a.bookings_cancelled || 0) + ' pending bookings cancelled' + (a.moving_left ? ' · ' + a.moving_left + ' MOVING booking(s) left for a person' : '')));
        return [el('li', null, (h.emails || 0) + ' email(s), ' + (h.phones || 0) + ' phone(s) on hold' + (act.riley_cancelled ? ' · ' + act.riley_cancelled + ' Riley plan(s) cancelled' : ''))].concat(lines);
      })),
    ])] : null;

    const willDo = open && r.action === 'close' ? [el('div', { class: 'ar-sec' }, 'What closing does'), el('div', { class: 'ar-box' }, el('ul', { class: 'ar-ul' }, [
      el('li', null, 'Account closed and hidden from brokers; no new load offers'),
      el('li', null, 'Exit hold: reminders, texts, WhatsApp, push and Riley calls stop'),
      el('li', null, 'Any dispatcher assignment ends; the dispatcher is told by email'),
      el('li', null, 'They get a "your account is closed" email with the reopen date'),
      el('li', null, 'Nothing is erased. They can reopen it themselves for 30 days'),
    ]))] : null;

    const record = r.staff_note ? [el('div', { class: 'ar-sec' }, 'Record'), el('div', { class: 'ar-box', style: 'white-space:pre-wrap;font-size:.85rem;color:#1c2f4d;word-break:break-word' }, r.staff_note)] : null;

    let actions = null;
    if (open && r.action === 'close') {
      actions = el('div', { class: 'ar-actions' }, [
        el('button', { class: 'lb-btn lb-btn-primary ar-danger', disabled: isBlocked(r) ? true : null, onClick: () => { drawer.close(); doClose(r); } }, 'Close account…'),
        el('button', { class: 'lb-btn lb-btn-secondary', onClick: () => { drawer.close(); doDecline(r); } }, 'Decline with a reason'),
        el('button', { class: 'lb-btn lb-btn-ghost', onClick: () => { drawer.close(); doWithdraw(r); } }, 'They changed their mind'),
      ]);
    } else if (open) {
      actions = el('div', { class: 'ar-actions' }, [
        el('button', { class: 'lb-btn lb-btn-primary', disabled: r.org_status === 'closed' ? true : null, onClick: () => { drawer.close(); doPause(r); } }, 'Pause new offers'),
        el('button', { class: 'lb-btn lb-btn-secondary', onClick: () => { drawer.close(); doDecline(r); } }, 'Decline with a reason'),
        el('button', { class: 'lb-btn lb-btn-ghost', onClick: () => { drawer.close(); doWithdraw(r); } }, 'They changed their mind'),
      ]);
    } else if (r.action === 'pause' && r.status === 'done' && r.org_status === 'paused') {
      actions = el('div', { class: 'ar-actions' }, [
        el('button', { class: 'lb-btn lb-btn-primary', onClick: () => { drawer.close(); doResume(r); } }, 'Turn offers back on'),
      ]);
    }

    mount(body, [el('style', null, CSS), banner(r), facts, reason, cmp, dups, hold, willDo, record, actions]);
  }

  // ------------------------------------------------------------------ actions
  async function act(r, a, note, okText) {
    try {
      const res = await ccAccountRequestAct(r.id, a, note);
      toast(okText + (res && res.hold && res.hold.assignments_ended ? ' · ' + plural(res.hold.assignments_ended, 'dispatcher assignment') + ' ended' : ''), 'success');
      onChanged();
      await load();
      const fresh = rows.find((x) => x.id === r.id);
      if (fresh) openOne(fresh);
    } catch (e) { toast(humanizeError(e), 'error'); }
  }

  async function doClose(r) {
    const ok = await askConfirm('Close ' + whoOf(r) + '?', {
      body: 'Their account is closed and hidden from brokers, every non-essential message stops, any dispatcher assignment ends, and they get an email saying they can reopen it themselves until ' + fmtDate(new Date(Date.now() + 30 * 86400000)) + '. Nothing is erased.',
      confirmLabel: 'Close account', danger: true, subtitle: 'Close request · ' + (r.email || ''),
    });
    if (!ok) { openOne(r); return; }
    await act(r, 'close', 'Closed from the Account requests desk.', whoOf(r) + ' closed');
  }

  async function doPause(r) {
    const ok = await askConfirm('Pause new load offers for ' + whoOf(r) + '?', {
      body: 'They stop getting new load offers until a person turns them back on. They get an email saying it was paused at their request. Nothing else changes.',
      confirmLabel: 'Pause offers', subtitle: 'Pause request · ' + (r.email || ''),
    });
    if (!ok) { openOne(r); return; }
    await act(r, 'pause', null, whoOf(r) + ' paused');
  }

  async function doResume(r) {
    const ok = await askConfirm('Turn offers back on for ' + whoOf(r) + '?', { body: 'Their account becomes active again and they get the "account active again" email.', confirmLabel: 'Turn offers on' });
    if (!ok) { openOne(r); return; }
    await act(r, 'resume', null, whoOf(r) + ' active again');
  }

  async function doDecline(r) {
    const note = await askReason('Decline this request', {
      placeholder: 'Why it cannot be done as asked. This is kept on the record; tell the carrier yourself.',
      submitLabel: 'Decline request', subtitle: 'Kept on the record',
    });
    if (!note) { openOne(r); return; }
    await act(r, 'decline', note, 'Request declined');
  }

  async function doWithdraw(r) {
    const ok = await askConfirm('Mark this request withdrawn?', {
      body: 'Use this when ' + whoOf(r) + ' told you they no longer want it. Nothing on their account changes.',
      confirmLabel: 'Mark withdrawn', subtitle: 'Nothing on the account changes',
    });
    if (!ok) { openOne(r); return; }
    await act(r, 'withdraw', null, 'Marked withdrawn');
  }

  paintBar();
  mount(host, el('div', { class: 'cc-view' }, [
    el('style', null, CSS),
    sectionHead('Account requests', 'Carriers who asked to pause new offers or close their account, with everything they saved and where their account stands now.'),
    kpiHost, barHost, listHost,
  ]));
  load();
}

export default renderAccountRequests;
