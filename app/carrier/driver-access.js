// driver-access.js — owner side of Driver Access (bl_drv_0344, 14 Sep 2026).
// Invite a fleet driver to the app, choose what they may do in plain words (presets + 30-key catalog,
// core keys always on, money/legal/team never), see live status (invited · joined · online · location),
// review the driver's own CDL/medical uploads, pause/resume/remove. Everything is enforced server-side
// (driver_gate); this file only shapes the choices and shows the truth the server returns.
// UI primitives (h, mount, openModal, lbToast, icon, cardHead) come from app.js via window.__lbUI.
// Premium pass (7 Dec 2026, same as the native app's fleet/access.tsx): one card per driver with the Edit pen in
// the corner, the facts in one panel and ONE action bar of equal-height buttons (two a row); the owner's own
// email/phone on a driver gets the "This looks like you — No invite needed" card. "Require the app on Android"
// was taken off this page at the owner's ask; the setting itself is untouched on the server.
import { myCarrierOrg, driverAccessList, driverPermissionCatalog, carrierInviteDriver, driverInviteResend, driverInviteRevoke,
  driverGrantsSet, driverSetStatus, driverDocsForOwner, driverDocReview } from '../shared/api.js';
import { signedDocumentUrl } from '../shared/storage.js';
import { getClient } from '../shared/supabaseClient.js';
import { getUser } from '../shared/session.js';

const UI = () => window.__lbUI;
// the three glyphs this page needs that app.js's icon() has no path for (same paths as the native app)
const XIC = { file: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h4', pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z', copy: 'M9 9h11v11H9zM5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1' };
const ic = (name, size, sw) => {
  const { h, icon } = UI();
  const el = XIC[name] ? h('span', { class: 'cp-ic', html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + XIC[name] + '"/></svg>' }) : icon(name, size);
  if (sw) { const svg = el.querySelector('svg'); if (svg) svg.setAttribute('stroke-width', String(sw)); }
  return el;
};
/** an empty list, said the same way everywhere on the Fleet page: icon badge, what is missing, what to do — left-aligned */
const emptyRow = (icon, title, sub) => { const { h } = UI(); return h('div', { class: 'cp-fl-empty' }, [h('span', { class: 'cp-fl-empty-ic' }, [ic(icon, 18, 2)]), h('div', null, [h('b', null, title), h('span', null, sub)])]); };
let _cat = null;                       // { catalog:[], presets:[] } — static, cached per page load
async function catalog() { if (!_cat) _cat = await driverPermissionCatalog(); return _cat; }

const STATUS = {
  not_invited: { label: 'Not invited', cls: 'bad' },
  invited:     { label: 'Invited · pending', cls: 'warn' },
  expired:     { label: 'Invite expired', cls: 'dim' },
  revoked:     { label: 'Invite revoked', cls: 'dim' },
  joined:      { label: 'Joined', cls: 'ok' },
  suspended:   { label: 'Paused', cls: 'bad' },
};
const pill = (h, st, online) => {
  const s = STATUS[st] || STATUS.not_invited;
  return h('span', { class: 'da-pill ' + s.cls }, [h('i'), (st === 'joined' && online) ? 'Joined · online' : s.label]);
};
const ago = (iso) => {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
  const hr = Math.round(m / 60); if (hr < 24) return hr + ' h ago';
  return Math.round(hr / 24) + ' d ago';
};
const daysLeft = (iso) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5));
const initials = (n) => String(n || '?').trim().split(/\s+/).map((x) => x.charAt(0)).join('').slice(0, 2).toUpperCase();
const waLink = (phone, text) => 'https://wa.me/' + String(phone || '').replace(/[^0-9]/g, '') + '?text=' + encodeURIComponent(text);
const inviteText = (carrier, link) => 'Hi — ' + carrier + ' added you as a driver on LoadBoot. Open this on your phone to set your password and join: ' + link + ' (you only see your own loads; link valid 14 days)';

// What the driver will actually see for a given permission set — mirrors driverNav() in driver-mode.js.
function whatTheySee(perms) {
  const has = (k) => perms.has(k);
  return [
    ['My loads · GPS check-in · POD · issues · SOS', true],
    ['Load board', has('loads.view_board')],
    ['Load rates & pay', has('loads.see_rates')],
    ['Book / request loads', has('loads.request_book')],
    ['Post truck available · go online', has('avail.post_truck') || has('avail.toggle_online')],
    ['Fleet & maintenance', has('fleet.view') || has('fleet.maintenance')],
    ['Carrier document status', has('docs.view_status')],
    ['Upload own CDL / medical', has('docs.upload_own')],
    ['Earnings · expenses · settlements', has('finance.view_earnings') || has('finance.add_expenses') || has('finance.view_settlements')],
    ['Other drivers', has('team.view_drivers')],
    ['Payments, agreements, team settings — never', false],
  ];
}

// ---- permission editor (shared by invite + manage) -------------------------------------------
function permEditor(cat, initialPerms, initialPreset) {
  const { h } = UI();
  const state = new Set(initialPerms || []);
  let preset = initialPreset || null;
  const groups = [];
  cat.catalog.forEach((c) => { let g = groups.find((x) => x.grp === c.grp); if (!g) { g = { grp: c.grp, label: c.grp_label, why: c.grp_why, items: [] }; groups.push(g); } g.items.push(c); if (c.grp_why && !g.why) g.why = c.grp_why; });
  const presetHost = h('div', { class: 'da-presets' });
  const listHost = h('div');
  const seesHost = h('ul', { class: 'da-sees' });
  const countEl = h('span', { class: 'da-pill blue' }, '');
  const optional = cat.catalog.filter((c) => c.kind === 'optional' && c.available);
  const core = cat.catalog.filter((c) => c.kind === 'core');
  function paint() {
    presetHost.innerHTML = '';
    cat.presets.forEach((p) => presetHost.appendChild(h('button', { class: 'da-preset' + (preset === p.key ? ' on' : ''), type: 'button', onClick: () => { preset = p.key; state.clear(); (p.perms || []).forEach((k) => state.add(k)); paint(); } },
      [h('b', null, p.label), h('span', null, p.description || '')])));
    listHost.innerHTML = '';
    groups.forEach((g) => {
      const on = g.items.filter((i) => i.kind === 'core' || state.has(i.key)).length;
      const box = h('div', { class: 'da-grp' }, [
        h('h4', null, [g.label, h('small', null, on + ' / ' + g.items.length + ' on')]),
        g.why ? h('p', { class: 'da-why' }, g.why) : null,
      ].filter(Boolean));
      g.items.forEach((i) => {
        const lock = i.kind === 'core'; const isOn = lock || state.has(i.key);
        const sw = h('button', { type: 'button', class: 'da-sw' + (lock ? ' lock' : isOn ? ' on' : '') + (!i.available ? ' off' : ''), 'aria-label': i.label, 'aria-pressed': isOn ? 'true' : 'false', disabled: (lock || !i.available) ? 'disabled' : null,
          onClick: () => { if (state.has(i.key)) state.delete(i.key); else state.add(i.key); preset = null; paint(); } });
        box.appendChild(h('div', { class: 'da-perm' }, [
          h('div', null, [h('div', { class: 'da-l' }, [i.label, lock ? h('span', { class: 'da-tag lock' }, 'always on') : !i.available ? h('span', { class: 'da-tag dim' }, 'coming soon') : null]), i.description ? h('div', { class: 'da-d' }, i.description) : null]),
          sw]));
      });
      listHost.appendChild(box);
    });
    listHost.appendChild(h('div', { class: 'da-grp' }, [
      h('h4', null, ['Owner only', h('small', null, 'locked')]),
      h('p', { class: 'da-why' }, 'Never available to a driver — payment profile, factoring, bank details, invoices, agreements, W-9, compliance uploads, inviting drivers, permissions, ELD, cost model, closing the account.'),
    ]));
    seesHost.innerHTML = '';
    whatTheySee(state).forEach((s) => seesHost.appendChild(h('li', { class: s[1] ? '' : 'no' }, s[0])));
    countEl.textContent = (core.length + state.size) + ' of ' + (core.length + optional.length) + ' permissions on';
  }
  paint();
  const el = h('div', { class: 'da-editor' }, [
    h('div', { class: 'da-ed-left' }, [h('div', { class: 'da-eyebrow' }, 'Start from a preset'), presetHost, listHost]),
    h('div', { class: 'da-ed-right' }, [h('div', { class: 'da-eyebrow' }, 'What they will see'), countEl, seesHost]),
  ]);
  return { el, perms: () => Array.from(state), preset: () => preset };
}

// ---- invite flow ------------------------------------------------------------------------------
async function inviteModal(d, ctx) {
  const { h, openModal, lbToast } = UI();
  const cat = await catalog();
  const ed = permEditor(cat, (cat.presets.find((p) => p.key === 'driver') || {}).perms || [], 'driver');
  const email = h('input', { class: 'cp-in', type: 'email', placeholder: 'Driver email (the invite is emailed here)', value: d.email || '', autocomplete: 'off' });
  const phone = h('input', { class: 'cp-in', type: 'tel', placeholder: 'Phone (for WhatsApp / link sharing)', value: d.phone || '' });
  const err = h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#f87171);min-height:1.2em' });
  const send = h('button', { class: 'cp-btn', style: 'background:#FC5305' }, 'Send invite');
  send.onclick = async () => {
    err.textContent = '';
    const em = email.value.trim();
    if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { err.textContent = 'That email does not look right.'; return; }
    if (em && ctx.meEmail && em.toLowerCase() === ctx.meEmail) { err.textContent = 'That is your own login email. An owner login can’t also be a driver login — if you drive yourself, your owner account already has the driver tools. Use the driver’s own email.'; return; }
    send.disabled = true; send.textContent = 'Sending…';
    try {
      const r = await carrierInviteDriver(d.id, em || null, phone.value.trim() || null, ed.perms(), ed.preset() || 'custom', em ? ['email'] : ['link']);
      close(); resultModal(d, r, ctx, phone.value.trim());
      lbToast(r.emailed ? 'Invite emailed to ' + r.email : 'Invite link ready — share it with ' + (d.name || 'the driver'), 'success', 'Invite sent');
      ctx.refresh();
    } catch (e) { send.disabled = false; send.textContent = 'Send invite'; err.textContent = (e && e.message) || 'Could not create the invite.'; }
  };
  const close = openModal('Invite ' + (d.name || 'driver') + ' to the LoadBoot app', [
    h('p', { class: 'cp-row-s', style: 'margin:0 0 10px' }, 'Choose what ' + (d.name || 'they') + ' can do. You can change this any time from Manage access — changes reach their phone in seconds.'),
    ed.el,
    h('div', { class: 'da-send' }, [email, phone]),
    h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'They get a link → pick a password → land in the app already joined to your account. No paperwork. Android drivers install the Play Store app; iPhone drivers add LoadBoot to their Home Screen.'),
    err,
    h('div', { class: 'cp-trip-actions', style: 'margin-top:10px' }, [send]),
  ]);
  { const card = ed.el.closest('.cp-modal-card'); if (card) card.scrollTop = 0; const fp = ed.el.querySelector('.da-preset'); if (fp) fp.focus({ preventScroll: true }); }
}

function resultModal(d, r, ctx, phone) {
  const { h, openModal, lbToast } = UI();
  const link = r.link || '';
  const inp = h('input', { class: 'cp-in', value: link, readonly: 'readonly', onClick: (e) => e.currentTarget.select() });
  const copy = h('button', { class: 'cp-btn cp-btn-sm', onClick: async () => { try { await navigator.clipboard.writeText(link); lbToast('Invite link copied.', 'success', 'Copied'); } catch (_) { inp.select(); } } }, 'Copy link');
  const wa = phone ? h('a', { class: 'cp-btn cp-btn-sm ghost', href: waLink(phone, inviteText(ctx.carrier, link)), target: '_blank', rel: 'noopener' }, 'Send on WhatsApp') : null;
  const share = (navigator.share) ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { try { navigator.share({ title: 'Join ' + ctx.carrier + ' on LoadBoot', text: inviteText(ctx.carrier, link), url: link }); } catch (_) {} } }, 'Share…') : null;
  openModal('Invite ready for ' + (d.name || 'driver'), [
    r.emailed ? h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:700' }, '✓ Emailed to ' + r.email) : h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-gold,#fbbf24)' }, 'No email on file — share the link below yourself.'),
    h('p', { class: 'cp-row-s' }, 'Preset: ' + (r.preset || 'custom') + ' · ' + ((r.perms || []).length) + ' optional permission' + ((r.perms || []).length === 1 ? '' : 's') + ' on top of the always-on trip tools. Expires in 14 days.'),
    inp,
    h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px' }, [copy, wa, share].filter(Boolean)),
    h('div', { class: 'da-steps' }, [
      h('b', null, 'What ' + (d.name || 'the driver') + ' does next (about a minute)'),
      h('span', null, '1 · Opens the link on their phone and sets a password'),
      h('span', null, '2 · Android: installs the LoadBoot app from Google Play (required) · iPhone: adds LoadBoot to the Home Screen'),
      h('span', null, '3 · Allows Location + Notifications — you get a “joined” alert and the card here turns green'),
    ]),
  ]);
}

// ---- manage access (joined / paused) ----------------------------------------------------------
async function manageModal(d, ctx) {
  const { h, openModal, lbToast } = UI();
  const cat = await catalog();
  const ed = permEditor(cat, d.perms || [], d.preset || null);
  const err = h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#f87171);min-height:1.2em' });
  const save = h('button', { class: 'cp-btn' }, 'Save access');
  save.onclick = async () => {
    save.disabled = true; save.textContent = 'Saving…'; err.textContent = '';
    try {
      const r = await driverGrantsSet(d.user_id, ed.perms(), ed.preset() || 'custom');
      const n = ((r.added || []).length + (r.removed || []).length);
      lbToast(n ? (r.added || []).length + ' turned on · ' + (r.removed || []).length + ' turned off — live on ' + (d.name || 'the driver') + '’s phone.' : 'No changes.', 'success', 'Access updated');
      close(); ctx.refresh();
    } catch (e) { save.disabled = false; save.textContent = 'Save access'; err.textContent = (e && e.message) || 'Could not save.'; }
  };
  const status = async (st, label) => {
    if (!confirm(label + ' ' + (d.name || 'this driver') + '?' + (st === 'removed' ? ' Their app access ends now; the driver record stays for history.' : ''))) return;
    try { await driverSetStatus(d.user_id, st); lbToast((d.name || 'Driver') + ' ' + (st === 'active' ? 'resumed' : st === 'suspended' ? 'paused — their app now shows “Access paused”' : 'removed from the app'), st === 'active' ? 'success' : 'warning', 'Driver access'); close(); ctx.refresh(); }
    catch (e) { err.textContent = (e && e.message) || 'Could not update.'; }
  };
  const close = openModal('Manage access — ' + (d.name || 'driver'), [
    h('div', { class: 'cp-row-s', style: 'margin:0 0 10px' }, [pill(h, d.app_status, d.online), ' · last seen ' + ago(d.last_seen_at) + (d.app_platform ? ' · ' + d.app_platform : '') + (d.location_on ? ' · location sharing on' : ' · location off')]),
    ed.el, err,
    h('div', { class: 'cp-trip-actions', style: 'margin-top:10px;flex-wrap:wrap;gap:6px' }, [
      save,
      d.app_status === 'suspended' ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => status('active', 'Resume') }, 'Resume') : h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => status('suspended', 'Pause') }, 'Pause access'),
      h('button', { class: 'cp-btn cp-btn-sm da-danger', onClick: () => status('removed', 'Remove') }, 'Remove from app'),
    ]),
  ]);
}

// ---- driver's own documents (CDL / medical) ---------------------------------------------------
async function docsModal(d, ctx) {
  const { h, openModal, lbToast } = UI();
  const host = h('div', { class: 'cp-muted' }, 'Loading…');
  const close = openModal((d.name || 'Driver') + ' — documents', [
    h('p', { class: 'cp-row-s', style: 'margin:0 0 8px' }, 'Uploaded by the driver from their phone. Approving a CDL or medical card with an expiry date updates the expiry reminders automatically.'), host]);
  async function load() {
    let rows = []; try { rows = await driverDocsForOwner(d.id); } catch (e) { host.textContent = (e && e.message) || 'Could not load.'; return; }
    host.innerHTML = '';
    if (!rows.length) { host.appendChild(h('div', { class: 'cp-muted' }, 'Nothing uploaded yet.')); return; }
    rows.forEach((r) => {
      const st = h('span', { class: 'da-pill ' + (r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'bad' : 'warn') }, [h('i'), r.status]);
      const open = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => { try { const u = await signedDocumentUrl(r.path, 300); window.open(u, '_blank', 'noopener'); } catch (e) { lbToast((e && e.message) || 'Could not open.', 'urgent'); } } }, 'Open');
      const act = r.status === 'pending' ? [
        h('button', { class: 'cp-btn cp-btn-sm', onClick: async () => { try { await driverDocReview(r.id, 'approved', null); lbToast('Approved.', 'success'); load(); ctx.refresh(); } catch (e) { lbToast((e && e.message) || 'Failed', 'urgent'); } } }, 'Approve'),
        h('button', { class: 'cp-btn cp-btn-sm da-danger', onClick: async () => { const note = prompt('Why is it rejected? (the driver sees this)'); if (note === null) return; try { await driverDocReview(r.id, 'rejected', note || null); lbToast('Rejected — driver notified.', 'warning'); load(); ctx.refresh(); } catch (e) { lbToast((e && e.message) || 'Failed', 'urgent'); } } }, 'Reject'),
      ] : [];
      host.appendChild(h('div', { class: 'cp-trip' }, [
        h('div', { class: 'cp-trip-head' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, [(r.kind === 'cdl' ? 'CDL' : r.kind === 'medical' ? 'Medical card' : 'Document') + ' ', st]),
            h('div', { class: 'cp-row-s' }, [r.file_name || r.path.split('/').pop(), r.expires_on ? ' · expires ' + r.expires_on : '', ' · ' + ago(r.created_at), r.note ? ' · “' + r.note + '”' : ''].join(''))]),
          h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, [open, ...act]),
        ]),
      ]));
    });
  }
  load();
  return close;
}

// ---- main mount -------------------------------------------------------------------------------
export async function mountDriverAccess(host, opts) {
  const { h, mount, lbToast } = UI();
  const ctx = { carrier: (opts && opts.carrier) || 'Your carrier', refresh: null };
  let rows = [];
  let channel = null; let refreshTimer = null;
  // Owner-operator detection: a fleet driver whose email or phone matches the OWNER's login is the owner themself.
  // They do not need a driver login (the owner account already has the driver tools), and the accept RPC would
  // refuse it anyway — so say it up front, with a one-tap override for a genuinely different person who shares a phone.
  const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);
  let me = null; try { me = await getUser(); } catch (_) {}
  const meEmail = String((me && me.email) || '').toLowerCase(), mePhone = digits(me && me.user_metadata && me.user_metadata.phone);
  const selfOverride = new Set();
  ctx.meEmail = meEmail;
  const isSelf = (x) => !selfOverride.has(x.id) && ((x.email && meEmail && x.email.toLowerCase() === meEmail) || (mePhone && mePhone.length === 10 && digits(x.phone) === mePhone));

  async function load() {
    try { rows = await driverAccessList(); }
    catch (e) { mount(host, h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load driver access.')); return; }
    paint();
    runDeepLink();
  }
  ctx.refresh = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(load, 250); };

  const sameEmail = (d) => !!(d.email && meEmail && d.email.toLowerCase() === meEmail);
  const openEdit = (d) => opts.onEdit && opts.onEdit(opts.drivers.find((x) => x.id === d.id) || d);
  const inviteLink = (d) => ((d.invite || {}).token ? 'https://loadboot.com/app/carrier/driver-invite.html?t=' + d.invite.token : '');

  // one action bar per driver: at most two buttons a row, all the same height — Edit lives in the card's corner
  function actions(d) {
    const st = d.app_status;
    if (st === 'joined') return [
      { key: 'manage', icon: 'shield', title: 'Access', kind: 'primary' },
      { key: 'docs', icon: 'file', title: 'Docs', kind: 'ghost', badge: d.docs_pending || 0 },
    ];
    if (st === 'suspended') return [
      { key: 'resume', icon: 'refresh', title: 'Resume', kind: 'primary' },
      { key: 'manage', icon: 'shield', title: 'Access', kind: 'ghost' },
    ];
    if (st === 'invited') {
      const link = inviteLink(d);
      const out = [{ key: 'resend', icon: 'send', title: 'Resend', kind: 'primary' }];
      if (link && ((d.invite || {}).phone || d.phone)) out.push({ key: 'wa', icon: 'phone', title: 'WhatsApp', kind: 'wa' });
      if (link) out.push({ key: 'copy', icon: 'copy', title: 'Copy link', kind: 'ghost' });
      out.push({ key: 'revoke', icon: 'lock', title: 'Revoke', kind: 'danger' });
      return out;
    }
    return [{ key: 'invite', icon: 'mail', title: st === 'expired' ? 'Send a fresh invite' : 'Invite & set permissions', kind: 'orange' }];
  }
  async function run(key, d) {
    const inv = d.invite || {};
    if (key === 'manage') return manageModal(d, ctx);
    if (key === 'docs') return docsModal(d, ctx);
    if (key === 'invite') return inviteModal(d, ctx);
    if (key === 'resume') { try { await driverSetStatus(d.user_id, 'active'); lbToast((d.name || 'Driver') + ' resumed.', 'success'); load(); } catch (e) { lbToast((e && e.message) || 'Failed', 'urgent'); } return; }
    if (key === 'copy') { const link = inviteLink(d); try { await navigator.clipboard.writeText(link); lbToast('Invite link copied.', 'success', 'Copied'); } catch (_) { prompt('Copy this link', link); } return; }
    if (key === 'revoke') { if (!confirm('Revoke this invite? The link stops working immediately.')) return; try { await driverInviteRevoke(inv.id); lbToast('Invite revoked.', 'warning'); load(); } catch (e) { lbToast((e && e.message) || 'Failed', 'urgent'); } return; }
    if (key === 'resend') { try { const r = await driverInviteResend(inv.id); lbToast(r.emailed ? 'Invite re-sent to ' + (inv.email || 'the driver') : 'Invite renewed — share the link.', 'success', 'Resent'); load(); } catch (e) { lbToast((e && e.message) || 'Failed', 'urgent'); } }
  }
  /** one button of a driver card's action bar — every kind is the same height and shares the row equally */
  function actBtn(a, d) {
    const inv = d.invite || {};
    const label = (a.title === 'Access' ? 'Manage access' : a.title === 'Docs' ? 'Documents' : a.title) + (a.badge ? ', ' + a.badge + ' to review' : '');
    const kids = [ic(a.icon, 15, 2.1), h('span', { class: 'cp-fl-act-t' }, a.title), a.badge ? h('span', { class: 'cp-fl-act-n' }, String(a.badge)) : null].filter(Boolean);
    const da = a.key === 'manage' ? 'access' : a.key;
    if (a.key === 'wa') return h('a', { class: 'cp-fl-act wa', 'data-da': da, 'aria-label': label, href: waLink(inv.phone || d.phone, inviteText(ctx.carrier, inviteLink(d))), target: '_blank', rel: 'noopener' }, kids);
    return h('button', { type: 'button', class: 'cp-fl-act ' + a.kind, 'data-da': da, 'aria-label': label, onClick: () => run(a.key, d) }, kids);
  }

  function card(d) {
    const st = d.app_status; const joined = st === 'joined';
    const meta = [d.phone, d.license_no ? 'Lic ' + d.license_no + (d.license_state ? ' (' + d.license_state + ')' : '') : null, d.last_unit ? 'Unit ' + d.last_unit : null].filter(Boolean).join(' · ') || 'No phone or license on file';
    const inv = d.invite || {};
    const self = isSelf(d) && ['not_invited', 'expired', 'revoked'].includes(st);
    const need = st === 'not_invited' && !self;
    // [icon, text, tone, full width]
    const facts = self ? [['user', 'You drive this unit yourself — sign in on your phone with your owner login for GPS check-in and POD.', '', true]]
      : joined ? [
        ['clock', 'Seen ' + ago(d.last_seen_at)],
        ['gps', d.location_on ? 'Location on' : 'Location off', d.location_on ? 'ok' : 'bad'],
        d.app_platform ? ['phone', d.app_platform === 'android' ? 'Android' + (d.installed_app ? ' · app' : ' · browser') : d.app_platform === 'ios' ? 'iPhone' + (d.installed_app ? ' · Home Screen' : ' · Safari') : String(d.app_platform)] : null,
        d.current_trip ? ['trips', 'On ' + (d.current_trip.origin || '?') + ' → ' + (d.current_trip.destination || '?'), 'link', true] : null,
      ].filter(Boolean)
      : st === 'invited' ? [
        ['send', 'Sent ' + ago(inv.last_sent_at) + (inv.email ? ' by email' : ' as a link') + (inv.resend_count ? ' · resent ' + inv.resend_count + '×' : '')],
        ['clock', 'Expires in ' + daysLeft(inv.expires_at) + ' days'],
      ]
      : st === 'expired' ? [['clock', 'The invite link expired — send a fresh one.', '', true]]
      : st === 'suspended' ? [['lock', 'Access paused by you · their app shows “Access paused”', '', true]]
      : [['alert', 'Not on the app: no GPS check-in, no live tracking — POD and detention proof stay manual.', 'bad', true]];
    const chips = [];
    if (joined || st === 'suspended') { const p = (d.perms || []).length; chips.push(h('span', { class: 'da-pill blue' }, d.preset ? ({ driver: 'Driver only', book: 'Driver + book loads', lead: 'Lead driver', full: 'Full trust' }[d.preset] || 'Custom') : 'Custom')); chips.push(h('span', { class: 'da-pill dim' }, (11 + p) + ' permissions')); if (d.docs_pending) chips.push(h('span', { class: 'da-pill warn' }, [h('i'), d.docs_pending + ' doc' + (d.docs_pending > 1 ? 's' : '') + ' to review'])); }
    else if (st === 'invited' && inv.preset) chips.push(h('span', { class: 'da-pill blue' }, ({ driver: 'Driver only', book: 'Driver + book loads', lead: 'Lead driver', full: 'Full trust' }[inv.preset] || 'Custom') + ' on join'));
    if (d.license_exp && new Date(d.license_exp) < new Date()) chips.push(h('span', { class: 'da-pill bad' }, [h('i'), 'License expired']));
    const acts = self ? [] : actions(d);
    const actRows = acts.length === 3 ? [acts] : acts.reduce((a, v, i) => { if (i % 2) a[a.length - 1].push(v); else a.push([v]); return a; }, []);
    const tone = need ? 'need' : joined ? (d.online ? 'online' : 'joined') : st === 'invited' ? 'invited' : self ? 'self' : 'idle';
    const what = sameEmail(d) ? 'email' : 'phone number';
    return h('div', { class: 'da-card cp-fl-drv ' + tone, 'data-driver': d.id }, [
      h('div', { class: 'cp-fl-drv-top' }, [
        h('div', { class: 'cp-fl-drv-head' }, [
          h('div', { class: 'cp-fl-av' }, initials(d.name)),
          h('div', { class: 'cp-fl-drv-id' }, [h('b', null, d.name || 'Driver'), h('span', null, meta)]),
          h('button', { type: 'button', class: 'cp-fl-pen', 'aria-label': 'Edit ' + (d.name || 'driver'), title: 'Edit', 'data-da': 'edit', onClick: () => openEdit(d) }, [ic('pen', 16, 2)]),
        ]),
        h('div', { class: 'da-chips cp-fl-chips' }, [self ? h('span', { class: 'da-pill blue' }, [h('i'), 'This is you']) : pill(h, st, d.online)].concat(chips)),
        h('div', { class: 'cp-fl-facts' }, facts.map((f) => h('div', { class: 'cp-fl-fact' + (f[3] ? ' full' : '') + (f[2] ? ' ' + f[2] : '') }, [ic(f[0], 14, 2), h('span', null, f[1])]))),
      ]),
      actRows.length ? h('div', { class: 'cp-fl-bar' }, [
        (need || st === 'expired' || st === 'revoked') ? h('div', { class: 'cp-fl-bar-hint' }, 'You choose exactly what this driver can see and do.') : null,
      ].concat(actRows.map((r) => h('div', { class: 'cp-fl-bar-row' }, r.map((a) => actBtn(a, d))))).filter(Boolean)) : null,
      self ? h('div', { class: 'cp-fl-self' }, [
        h('div', { class: 'cp-fl-self-head' }, [
          h('span', { class: 'cp-fl-self-ic' }, [ic('idcard', 22, 2)]),
          h('div', null, [h('div', { class: 'cp-fl-eyebrow' }, 'THIS LOOKS LIKE YOU'), h('div', { class: 'cp-fl-self-t' }, 'No invite needed')]),
        ]),
        h('p', { class: 'cp-fl-self-p' }, 'This driver has the same ' + what + ' as your owner login. Your own login already has the driver tools — GPS check-in, POD and trips.'),
        h('div', { class: 'cp-fl-self-why' }, [
          h('b', null, 'Why we did not send an invite'),
          h('span', null, sameEmail(d)
            ? 'An invite to this email would land in your own inbox — the driver would never get it. This stops you inviting yourself by mistake.'
            : 'An invite to this number would come to your own phone — the driver would never get it. This stops you inviting yourself by mistake.'),
        ]),
        h('div', { class: 'cp-fl-opt ok' }, [h('span', { class: 'cp-fl-opt-ic' }, [ic('check', 15, 2.3)]), h('div', null, [h('b', null, 'You drive this truck yourself'), h('span', null, 'Nothing to do — you are ready.')])]),
        h('div', { class: 'cp-fl-opt' }, [h('span', { class: 'cp-fl-opt-ic' }, [ic('users', 15, 2.3)]), h('div', null, [h('b', null, 'Someone else drives it'), h('span', null, 'Tap below and enter the driver’s own ' + what + ', not yours.')])]),
        // the invite form opens empty where it matched, so the owner's own address is not sent again by habit
        h('button', { type: 'button', class: 'cp-btn cp-fl-self-btn', onClick: () => { const dd = sameEmail(d) ? Object.assign({}, d, { email: '' }) : Object.assign({}, d, { phone: '' }); selfOverride.add(d.id); paint(); inviteModal(dd, ctx); } }, [ic('users', 16, 2), 'Driver is someone else']),
      ]) : null,
    ].filter(Boolean));
  }

  function paint() {
    const n = (s) => rows.filter((d) => d.app_status === s).length;
    const joined = n('joined'), pending = n('invited'), none = rows.length - joined - pending - n('suspended');
    const uninvited = rows.filter((d) => ['not_invited', 'expired', 'revoked'].includes(d.app_status) && d.email);
    const bulk = uninvited.length > 1 ? h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#FC5305', onClick: async () => {
      if (!confirm('Send the default “Driver only” invite to ' + uninvited.length + ' drivers by email?')) return;
      let ok = 0; for (const d of uninvited) { try { await carrierInviteDriver(d.id, d.email, d.phone || null, null, 'driver', ['email']); ok++; } catch (_) {} }
      lbToast(ok + ' of ' + uninvited.length + ' invites sent.', ok ? 'success' : 'urgent', 'Bulk invite'); load();
    } }, 'Invite all ' + uninvited.length + ' by email') : null;
    const kpi = (n, label, icon, tone) => h('div', { class: n && tone ? tone : '' }, [h('span', { class: 'cp-fl-kpi-ic' }, [ic(icon, 17, 2)]), h('div', null, [h('b', null, String(n)), h('span', null, label)])]);
    mount(host, [
      h('div', { class: 'da-kpis cp-fl-kpis' }, [kpi(rows.length, 'Drivers', 'users', ''), kpi(joined, 'On the app', 'check', 'ok'), kpi(pending, 'Invite pending', 'mail', 'gold'), kpi(none, 'Not on the app', 'phone', 'bad')]),
      bulk ? h('div', { style: 'margin:0 0 10px' }, bulk) : null,
      rows.length ? h('div', { class: 'cp-fl-drvs' }, rows.map(card)) : emptyRow('users', 'No drivers yet', 'Add your first driver, then invite them — their phone tracks the truck and proves each delivery.'),
    ].filter(Boolean));
  }

  // #fleet/driver/<id>[/access|/docs] · #fleet/invite/<id> — from notifications and CC deep links
  function runDeepLink() {
    let de; try { de = window.__lbDeepEnt; } catch (_) { return; }
    if (!de || de.tab !== 'fleet' || !de.id) return;
    const parts = String(de.id).split('/');
    if (parts[0] !== 'driver' && parts[0] !== 'invite') return;
    window.__lbDeepEnt = null;
    const d = parts[0] === 'driver' ? rows.find((x) => x.id === parts[1]) : rows.find((x) => x.invite && x.invite.id === parts[1]);
    if (!d) return;
    const el = host.querySelector('[data-driver="' + d.id + '"]');
    if (el) { try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} el.style.outline = '2px solid #0883F7'; el.style.outlineOffset = '3px'; setTimeout(() => { el.style.outline = ''; }, 3500); }
    const sub = parts[2];
    setTimeout(() => {
      if (sub === 'access' && d.user_id) manageModal(d, ctx);
      else if (sub === 'docs' && d.user_id) docsModal(d, ctx);
      else if (sub === 'invite' || (parts[0] === 'driver' && !d.user_id && d.app_status !== 'invited' && sub === 'invite')) inviteModal(d, ctx);
    }, 400);
  }

  // Realtime: the owner's card flips the moment a driver joins / comes online / shares location.
  async function subscribe() {
    try {
      const sb = await getClient();
      let orgId = opts && opts.orgId; if (!orgId) { try { orgId = await myCarrierOrg(); } catch (_) {} } if (!orgId) return;
      channel = sb.channel('drv-access-' + orgId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'driver_access_events', filter: 'org_id=eq.' + orgId }, (payload) => {
          const ev = payload && payload.new; if (!ev) return;
          const p = ev.payload || {};
          if (ev.kind === 'driver.joined') lbToast((p.name || 'A driver') + ' joined the app' + (p.platform ? ' on ' + p.platform : '') + '. Assign a truck to start tracking.', 'success', 'Driver joined');
          else if (ev.kind === 'driver.online') lbToast((p.name || 'Driver') + ' is online.', 'action', 'Live');
          else if (ev.kind === 'doc.uploaded') lbToast((p.name || 'Driver') + ' uploaded a ' + (p.kind === 'cdl' ? 'CDL' : p.kind === 'medical' ? 'medical card' : 'document') + ' — review it.', 'action', 'Document');
          ctx.refresh();
        }).subscribe();
    } catch (_) {}
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ctx.refresh(); });
  }

  await load();
  subscribe();
  return { refresh: load, destroy: () => { try { channel && channel.unsubscribe(); } catch (_) {} } };
}

export default mountDriverAccess;
