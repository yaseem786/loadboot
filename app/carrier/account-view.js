// lb-cdn-bump 2026-08-15: force fresh Netlify blob upload (corrupt-deploy recovery) — no code changes.
// Premium Account & Settings — the LOCKED design ported into the live carrier app.
// Renders hero + metric strip + sub-tab nav + rich section cards, wired to real data.
import { openSignModal, printExecutedAgreement } from './dispatch-agreement.js';
import { printExecutedW9 } from './w9-form.js';
import { lockPage, unlockPage } from '../shared/ui/scrollLock.js';   // bl_ui_0413: page lock behind every sheet/drawer
import { attachAddressSuggest } from '../shared/addr-suggest.js';
import { uploadDocument } from '../shared/storage.js';
import { accountHealth, pocketCompliance, getDispatchPrefs, setDispatchPrefs, pocketGetPreferences, pocketSavePreferences, myPaymentProfile, setMyPaymentProfile, myTrustProfile, myHazmatReadiness, carrierRequestReverify, carrierAgreementSignature, setMyAvatar, myAvatar, requestAccountAction } from '../shared/api.js';
import { payAutopayStatus, payAutopayDisable, payAutopayStart } from '../shared/api.js';
import { pocketFieldSuggestions, pocketFieldSuggestionDecide, pocketFieldSources } from '../shared/api.js';   // bl_fill_0534 · bl_pref_0536
import { prefsCard, prefsSourcesMap, PREF_LABELS } from '../shared/ui/prefs-card.js';   // bl_pref_0536 — the shared Dispatch preferences card
import { getClient } from '../shared/supabaseClient.js';
import { mountMatchProfile } from './prefs-strength.js';
import { carrierDispatcherDesk } from '../shared/api.js';

function sic(n) {
  var P = {
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M8 10h.01M16 10h.01M12 6h.01M12 10h.01M8 14h.01M16 14h.01M12 14h.01"/>',
    truck: '<path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    card: '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
    headset: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><path d="M2 10h20"/>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
  };
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || P.file) + '</svg>';
}
function lbConfirm(title, body, okLabel) {
  return new Promise((res) => {
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:4000;background:rgba(4,9,18,.72);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:20px';
    ov.innerHTML = '<div style="background:var(--lbc-x-hero,linear-gradient(180deg,#131f36,#101a2e));border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-radius:18px;max-width:460px;width:100%;padding:22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.85)">'
      + '<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:10px"><span style="width:34px;height:34px;border-radius:10px;flex:none;background:rgba(217,119,6,.16);color:var(--lbc-x-gold,#fbbf24);display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:16px">!</span>'
      + '<div style="font-weight:800;font-size:1.02rem;color:var(--lbc-x-ink,#eaf1fb);line-height:1.35;padding-top:5px">' + title + '</div></div>'
      + '<div style="font-size:.86rem;color:var(--lbc-x-ink2,#b9c6db);line-height:1.65;white-space:pre-line;margin-bottom:16px">' + body + '</div>'
      + '<div style="display:flex;gap:9px;justify-content:flex-end"><button id="lbc-no" style="background:var(--lbc-x-panel,rgba(255,255,255,.07));border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));color:var(--lbc-x-ink,#eaf1fb);border-radius:11px;padding:10px 16px;font-weight:700;cursor:pointer;font-family:inherit">Cancel</button>'
      + '<button id="lbc-ok" style="background:linear-gradient(135deg,#d97706,#f59e0b);border:0;color:#fff;border-radius:11px;padding:10px 16px;font-weight:800;cursor:pointer;font-family:inherit">' + (okLabel || 'Continue') + '</button></div></div>';
    document.body.appendChild(ov); lockPage(ov);
    const done = (v) => { ov.remove(); res(v); };
    ov.querySelector('#lbc-ok').onclick = () => done(true);
    ov.querySelector('#lbc-no').onclick = () => done(false);
    ov.addEventListener('click', (e) => { if (e.target === ov) done(false); });
  });
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function renderPremiumAccount(host, ctx) {
  ctx = ctx || {};
  const ov = ctx.ov || {};
  const user = ctx.user || {};
  host.innerHTML = '<div class="acx"><div style="padding:40px;text-align:center;color:var(--lbc-x-ink3,#9aa7bd)">Loading your account…</div></div>';

  const [health, comp, prefs, pay, autopay, trust, prof] = await Promise.all([
    accountHealth().catch(() => null),
    pocketCompliance().catch(() => ({ requirements: [] })),
    pocketGetPreferences().catch(() => ({})),
    myPaymentProfile().catch(() => null),
    payAutopayStatus().catch(() => null),
    myTrustProfile().catch(() => null),
    (await import('../shared/api.js')).pocketGetProfile().catch(() => ({})),
  ]);
  // bl_acct_0624: entity type + business address now have a home (before, Save dropped them)
  const biz = await acxRpc('cc_my_business').catch(() => ({})) || {};

  const reqs = (comp && comp.requirements) || [];
  const totalDocs = reqs.length || 0;
  const okDocs = reqs.filter((r) => String(r.status || '').toLowerCase() === 'valid').length;
  const revDocs = reqs.filter((r) => ['pending', 'in_review', 'review', 'submitted'].indexOf(String(r.status || '').toLowerCase()) >= 0).length;
  const needDocs = Math.max(0, totalDocs - okDocs - revDocs);
  const agrReq = reqs.find((r) => /dispatch service agreement|dispatch_agreement/i.test(r.name || '')) || null;
  const agrStatus = agrReq ? String(agrReq.status || 'missing').toLowerCase() : 'missing';
  const healthScore = health && health.score != null ? String(health.score) : '—';
  // A number in this tile is an opinion other people formed about you. Until
  // enough of them have, there is no opinion to report — so say "New", the way
  // Uber says "No rating yet" and Amazon shows no stars rather than zero stars.
  // The old code printed 1.0★ here, because the server derived the stars from
  // the paperwork score. One star does not read as "no data" to anyone.
  const _rated = trust && trust.rating != null && trust.rating_state !== 'new';
  const rating = _rated ? (Number(trust.rating).toFixed(1) + '★') : 'New';
  const ratingLabel = _rated ? 'Rating' : 'Rating · after ' + ((trust && trust.ratings_needed) || 3) + ' loads';
  const name = (prof && prof.company) || ov.carrier || (comp && comp.carrier) || 'Your company';
  // 'docs_review' is the stage the Command Center actually sets after submit; it was missing
  // from this list, so a carrier in document review saw the pre-submit wording.
  const _stageRev = ['submitted', 'docs_review', 'in_review', 'review', 'compliance_check', 'changes_requested'].indexOf(String(ov.onboarding_stage || '').toLowerCase()) >= 0;
  const email = user.email || '';
  const um = (user && user.user_metadata) || {};
  const contactName = (prof && prof.contact_name) || um.name || user.name || '';
  const phoneVal = (prof && prof.phone) || um.phone || ov.phone || '';
  const initials = (name.trim().replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || 'C').toUpperCase();
  const compliant = !!ov.compliance_ok;
  const mc = (prof && prof.mc) || ov.mc_number || ov.mc || '';
  const dot = (prof && prof.dot) || ov.dot_number || ov.usdot || ov.dot || '';
  const wknet = ov.week_net != null ? ('$' + Number(ov.week_net).toLocaleString()) : '—';
  // "Owner-operator" used to be hardcoded here, so a three-truck fleet was told it was an
  // owner-operator and a carrier who had never said what they run was told it too. Derive
  // it from the carrier's own answer — it is a statement about their business, not ours —
  // and when they have not answered, claim nothing and just show the dockets.
  const _fleetN = Number(String((prof && prof.truck_count) || '').replace(/[^0-9]/g, ''));
  const _drives = (prof && prof.owner_drives) || null;
  // One truck is not enough to call someone an owner-operator — that word means they
  // drive it themselves. One truck with a hired driver is a fleet owner, and it changes
  // what suits them. Onboarding asks; until it is answered we stay vague on purpose.
  const roleLabel = !isFinite(_fleetN) || _fleetN < 1 ? null
    : _fleetN === 1
      ? (_drives === 'employed' ? 'Fleet owner · 1 truck'
         : _drives ? 'Owner-operator' : 'Carrier · 1 truck')
    : _fleetN < 10
      ? ((_drives === 'owner' || _drives === 'both' ? 'Driving owner · ' : 'Small fleet · ') + _fleetN + ' trucks')
      : ('Fleet · ' + _fleetN + ' trucks');
  const sub = [roleLabel, mc ? ('MC ' + mc) : null, dot ? ('DOT ' + dot) : null].filter(Boolean).join(' · ');

  const docHtml = reqs.filter((r) => { const _st = String(r.status || '').toLowerCase(); return _st !== 'valid' && (r.mandatory || _st === 'pending' || _st === 'in_review' || _st === 'review' || _st === 'submitted'); }).map((r) => {
    const st = String(r.status || '').toLowerCase();
    let di, pill, rs;
    if (st === 'valid') { di = '<div class="di ok">&#10003;</div>'; pill = '<span class="pill p-green">Approved</span>'; rs = r.expiry_date ? ('Verified · valid to ' + esc(r.expiry_date)) : 'Verified'; }
    else if (st === 'pending' || st === 'in_review' || st === 'review' || st === 'submitted') { di = '<div class="di rev">&#9200;</div>'; pill = '<span class="pill p-blue">In review</span>'; rs = 'Submitted · Command Center reviewing'; }
    else if (!r.mandatory) { di = '<div class="di req" style="background:#f1f5fb;color:#64748b">&ndash;</div>'; pill = '<span class="pill p-gray">Optional</span>'; rs = 'Recommended'; }
    else { di = '<div class="di req">!</div>'; pill = '<span class="pill p-red">Action</span>'; rs = st === 'expired' ? 'Expired — please re-upload' : 'Required — not on file'; }
    return '<div class="doc">' + di + '<div style="flex:1"><div class="rt">' + esc(r.name) + '</div><div class="rs">' + rs + '</div></div>' + pill + '</div>';
  }).join('') || '<div class="mini" style="margin:6px 0">&#10003; Everything on file is verified.</div>';

  const w9Req = reqs.find((r) => /w-?9/i.test(r.name || '')) || {};
  const w9Status = String(w9Req.status || '').toLowerCase();
  const ringOff = totalDocs ? (100 - (okDocs / totalDocs * 100)) : 100;
  const _stageApproved = ['approved', 'active', 'completed'].indexOf(String(ov.onboarding_stage || '').toLowerCase()) >= 0;
  const _stageRejected = String(ov.onboarding_stage || '').toLowerCase() === 'rejected';
  // No onboarding row exists until the carrier submits, so an empty stage means they have
  // not started. Saying "PENDING VERIFICATION" to that person is a lie about our side of
  // the deal: nobody is verifying anything, because nothing was ever sent to us.
  const _stageNone = ['', 'not_started'].indexOf(String(ov.onboarding_stage || '').toLowerCase()) >= 0 && !compliant;
  const _isPaused = String(ov.account_status || '') === 'paused';
  const _poaReq = !_isPaused && ov.poa_required;
  const vpill = _stageRejected && !_isPaused
    ? '<div class="vpill" style="background:linear-gradient(90deg,rgba(239,68,68,.3),rgba(239,68,68,.12));color:var(--lbc-x-danger,#fca5a5);border-color:rgba(239,68,68,.45)"><span class="gdot" style="background:#ef4444;box-shadow:0 0 0 4px rgba(239,68,68,.25)"></span> ACCESS REVOKED — CONTACT SUPPORT</div>'
    : _isPaused
    ? '<div class="vpill" style="background:linear-gradient(90deg,rgba(239,68,68,.3),rgba(239,68,68,.12));color:var(--lbc-x-danger,#fca5a5);border-color:rgba(239,68,68,.45)"><span class="gdot" style="background:#ef4444;box-shadow:0 0 0 4px rgba(239,68,68,.25)"></span> PAUSED' + (ov.pause_reason ? ' — ' + String(ov.pause_reason).replace(/</g,'&lt;').toUpperCase().slice(0,60) : '') + '</div>'
    : _poaReq
    ? '<div class="vpill" style="background:linear-gradient(90deg,rgba(217,119,6,.3),rgba(217,119,6,.12));color:var(--lbc-x-gold,#fcd34d);border-color:rgba(217,119,6,.45)"><span class="gdot" style="background:#fbbf24;box-shadow:0 0 0 4px rgba(251,191,36,.25)"></span> ACTION REQUIRED — PLAN OF ACTION' + (ov.poa_required.factor ? ': ' + String(ov.poa_required.factor).replace(/</g,'&lt;').toUpperCase().slice(0,40) : '') + '</div>'
    : (compliant && _stageApproved)
    ? '<div class="vpill"><span class="gdot"></span> VERIFIED — BOOKING OPEN</div>'
    : compliant
      ? '<div class="vpill" style="background:linear-gradient(90deg,rgba(8,131,247,.28),rgba(8,131,247,.12));color:var(--lbc-x-link,#9cc5f4);border-color:rgba(8,131,247,.4)"><span class="gdot" style="background:#0883F7;box-shadow:0 0 0 4px rgba(8,131,247,.25)"></span> DOCS VERIFIED — FINAL APPROVAL PENDING</div>'
      : _stageNone
      ? '<div class="vpill" style="background:linear-gradient(90deg,rgba(148,163,184,.22),rgba(148,163,184,.08));color:var(--lbc-x-ink2,#cbd5e1);border-color:rgba(148,163,184,.35)"><span class="gdot" style="background:#94a3b8;box-shadow:0 0 0 4px rgba(148,163,184,.2)"></span> NOT SUBMITTED \u2014 START ONBOARDING</div>'
      : '<div class="vpill" style="background:linear-gradient(90deg,rgba(217,119,6,.28),rgba(217,119,6,.12));color:var(--lbc-x-gold,#fcd34d);border-color:rgba(217,119,6,.4)"><span class="gdot" style="background:#fbbf24;box-shadow:0 0 0 4px rgba(251,191,36,.25)"></span> PENDING VERIFICATION</div>';

  const dp = (await getDispatchPrefs().catch(() => ({}))) || {};
  const EQ_IC = { 'Dry Van': '🚚', 'Reefer': '❄️', 'Flatbed': '🛻', 'Power Only': '🔌', 'Step Deck': '📐', 'Box Truck': '📦', 'Hotshot': '⚡', 'Cargo Van': '🚐', 'Sprinter Van': '🚐' };   // bl_ux_0509
  const eqSel = () => ['Dry Van', 'Reefer', 'Flatbed', 'Power Only', 'Step Deck', 'Box Truck', 'Hotshot', 'Cargo Van', 'Sprinter Van'].map((o) => {
    const on = (dp.preferred_equipment || []).indexOf(o) >= 0;
    const tip = o === 'Hotshot' ? 'Hotshot = a pickup truck pulling a gooseneck or flatbed trailer. A van is not a hotshot.' : o === 'Sprinter Van' ? 'High-roof cargo van (Sprinter / ProMaster / Transit)' : o === 'Cargo Van' ? 'Standard cargo van' : '';   // bl_pref_0533
    return '<label class="acx-eqp' + (on ? ' on' : '') + '"' + (tip ? ' title="' + tip + '"' : '') + '><input type="checkbox" class="acx-eqc" value="' + o + '"' + (on ? ' checked' : '') + ' style="position:absolute;opacity:0;pointer-events:none"><span class="ic">' + (EQ_IC[o] || '🚛') + '</span>' + o + '<span class="ck">✓</span></label>';
  }).join('');

  // 6 Sep 2026 (owner request): how the carrier RUNS, asked directly instead of inferred from
  // home time and trip miles. Bands are LoadBoot's own and are printed on the chip, so the carrier
  // knows exactly what they are agreeing to. Empty selection = no filter (we show everything).
  const HAULS = [['local', '🏠 Local', 'up to 250 mi'], ['regional', '🗺️ Regional', '250–800 mi'], ['otr', '🛣️ OTR', '800+ mi']];
  const haulSel = () => HAULS.map((o) => {
    const on = (dp.haul_types || []).indexOf(o[0]) >= 0;
    return '<label class="acx-eqp' + (on ? ' on' : '') + '"><input type="checkbox" class="acx-hlc" value="' + o[0] + '"' + (on ? ' checked' : '')
      + ' style="position:absolute;opacity:0;pointer-events:none"><span>' + o[1] + '</span><span style="opacity:.65;font-weight:600">' + o[2] + '</span></label>';
  }).join('');

  host.innerHTML = ''
    + '<div class="acx">'
    + '<div class="hero"><div class="glow g1"></div><div class="glow g2"></div>'
    +   '<div class="brandrow"><img src="/logo-full-dark.png" alt="LoadBoot" style="height:24px;filter:drop-shadow(0 3px 8px rgba(0,0,0,.35))"><div class="glass"><span class="gdot"></span> Online</div></div>'
    +   '<div class="profrow"><div class="ava" id="acx-ava">' + esc(initials) + '<div class="cam" id="acx-cam">&#9998;</div></div>'
    +     '<div><div class="pname">' + esc(name) + '</div><div class="psub">' + esc(sub || 'Carrier') + '</div>' + vpill + '</div></div>'
    + '</div>'
    + '<div class="mstrip">'
    +   '<div class="m"><div class="v">' + esc(healthScore) + '</div><div class="l">Health</div></div>'
    +   '<div class="m"><div class="v">' + esc(rating) + '</div><div class="l">' + esc(ratingLabel) + '</div></div>'
    +   '<div class="m"><div class="v">' + okDocs + '/' + totalDocs + '</div><div class="l">Docs</div></div>'
    +   '<div class="m"><div class="v">' + esc(wknet) + '</div><div class="l">Wk net</div></div>'
    + '</div>'
    + '<div class="nav" id="acx-nav">'
    +   ['Profile:s-profile', 'Verification:s-verify', 'Business:s-biz', 'Dispatch:s-disp', 'Security:s-sec', 'Alerts:s-notif', 'Payments:s-pay', 'Support:s-support'].map((p, i) => { const a = p.split(':'); return '<div class="chip' + (i === 0 ? ' on' : '') + '" data-t="' + a[1] + '">' + a[0] + '</div>'; }).join('')
    + '</div>'
    + '<div class="body">'
    + '<div class="card" id="s-profile"><div class="sec-h" style="align-items:center"><div class="sec-ico ic-blue">' + sic('user') + '</div><div class="sec-t">Profile</div>' + (contactName ? '<span class="cpa-autopill">&#10003; from sign-up</span>' : '') + '</div><div class="sec-s">Auto-filled from your sign-up \u2014 change anytime.</div>'
    +   '<div class="field"><label>Display name</label><input id="acx-dname" value="' + esc(name) + '"></div>'
    +   '<div class="grid2"><div class="field"><label>Contact name</label><input id="acx-cname" value="' + esc(contactName) + '"></div><div class="field"><label>Phone' + (phoneVal ? '' : ' <span style=\"color:#d97706;font-size:.66rem;font-weight:800\">\u00b7 recommended</span>') + '</label><input id="acx-phone" value="' + esc(phoneVal) + '" placeholder="(555) 000-0000"></div></div>'
    +   '<div style="margin-top:13px;display:flex;gap:8px"><button class="btn sm" id="acx-profsave">Save changes</button><button class="btn sec sm" id="acx-photo">Change photo</button></div>'
    +   '<input type="file" id="acx-avafile" accept="image/*" hidden></div>'
    + '<div class="card" id="s-verify"><div class="sec-h"><div class="sec-ico ic-green">' + sic('shield') + '</div><div class="sec-t">Verification &amp; documents</div></div><div class="sec-s">Same live status as the Documents tab — one source of truth.</div>'
    +   '<div class="ringwrap"><svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#e3ecf6" stroke-width="3.6"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="#12a150" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="100" stroke-dashoffset="' + ringOff.toFixed(1) + '" transform="rotate(-90 18 18)"/><text x="18" y="17" text-anchor="middle" font-size="8" font-weight="800" fill="#0b1b33">' + okDocs + '/' + totalDocs + '</text><text x="18" y="24" text-anchor="middle" font-size="3.4" fill="#9aa7bd" style="fill:var(--lbc-x-ink3,#9aa7bd)">verified</text></svg>'
    +     '<div><div style="font-weight:800;font-size:.98rem">Compliance packet</div><div class="mini">' + ([needDocs ? needDocs + ' still needed' : '', revDocs ? revDocs + ' in review' : ''].filter(Boolean).join(' \u00b7 ') || 'All required documents verified \u2713') + '</div></div></div>'
    +   '<div>' + docHtml + '</div>'
    +   '<div class="cp-ac-stack">' + (compliant ? '<button class="btn block cp-ac-big" data-go="documents">' + sic('folder') + 'Open documents</button>' : '<button class="btn block cp-ac-big" data-go="onboarding">' + sic('clipboard') + 'Finish onboarding</button><button class="btn ghost block cp-ac-big" data-go="documents">' + sic('folder') + 'Open documents</button>') + '</div>'
    +   '<div class="hint">Uploading moves an item to <b>In review</b>; the Command Center approves it and every screen updates together.</div></div>'
    + '<div class="card" id="s-biz"><div class="sec-h" style="align-items:center"><div class="sec-ico ic-navy">' + sic('building') + '</div><div class="sec-t">Business profile</div>' + (compliant ? '<span class="cpa-autopill">&#10003; verified</span>' : (_stageRev ? '<span class="cpa-autopill" style="background:var(--ice);color:var(--blue);border-color:#9cc5f4">&#9203; In review</span>' : '')) + '</div><div class="sec-s">Legal identity from your approved authority &amp; W-9. Changing a verified detail re-opens review.</div>'
    +   '<div class="grid2"><div class="field"><label>Legal entity</label><input class="acx-cred" id="acx-entity" value="' + esc(name) + '" readonly></div><div class="field"><label>Entity type</label><select id="acx-etype">' + [['', 'Choose\u2026'], ['llc', 'LLC'], ['sole_prop', 'Sole proprietor'], ['corporation', 'Corporation']].map((o) => '<option value="' + o[0] + '"' + ((biz.entity_type || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div>'
    +   '<div class="field"><label>MC number</label><input class="acx-cred" id="acx-mc" value="' + esc(mc) + '" placeholder="MC-000000" readonly></div><div class="field"><label>USDOT</label><input class="acx-cred" id="acx-dot" value="' + esc(dot) + '" placeholder="0000000" readonly></div></div>'
    +   '<div class="field"><label>Business address <span style="color:var(--lbc-x-ink3,#94a3b8);font-size:.66rem">&middot; freely editable</span></label><input id="acx-addr" value="' + esc(biz.business_address || ov.address || '') + '" placeholder="Street, City, ST ZIP"></div>'
    +   '<div id="acx-bizmsg" class="cp-row-s" style="margin-top:8px"></div>'
    +   '<div style="margin-top:10px;display:flex;gap:8px">' + (!compliant && _stageRev ? '<button class="btn ghost sm" disabled style="opacity:.55;cursor:default">&#9203; In review \u2014 editing locked</button>' : '<button class="btn ghost sm" id="acx-bizchange">Change verified details</button>') + '<button class="btn sm" id="acx-bizsave">Save</button></div></div>'
    + '<div class="card" id="s-disp"><div class="sec-h"><div class="sec-ico ic-orange">' + sic('truck') + '</div><div class="sec-t">Dispatch preferences</div></div><div class="sec-s">Drives the load-matching engine — better in, better loads.</div>'
    +   '<div id="acx-match" style="margin:8px 0 12px"></div><div id="acx-prefscard" style="margin:6px 0 12px"></div><div id="acx-prefsform" hidden>'
    +   '<style>.acx .field label.acx-eqp,.acx-eqp{position:relative;display:inline-flex;margin:0;font-size:.82rem;color:inherit;align-items:center;gap:7px;padding:9px 15px;border-radius:999px;border:1.5px solid var(--border,#334155);cursor:pointer;font-size:.82rem;font-weight:800;transition:all .15s;user-select:none}.acx-eqp .ic{font-size:.95rem}.acx-eqp .ck{display:none;color:var(--lbc-x-link,#0883F7);font-weight:900}.acx-eqp.on{border-color:#0883F7;background:rgba(8,131,247,.16);box-shadow:0 4px 14px -6px rgba(8,131,247,.5)}.acx-eqp.on .ck{display:inline}.acx-sub{display:flex;align-items:center;gap:7px;font-size:.68rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--lbc-x-ink3,#7f92b3);margin:16px 0 8px}.acx-sub::after{content:"";flex:1;height:1px;background:var(--border,#33415566)}</style>'
    +   '<div class="acx-sub">🚛 Equipment — select all you run</div>'
    +   '<div id="acx-eq" style="display:flex;flex-wrap:wrap;gap:8px">' + eqSel() + '</div>'
    +   '<div class="rs" style="margin-top:6px">Tick only what you physically run \u2014 brokers and your dispatcher book from this list. \u201cHotshot\u201d means a pickup pulling a gooseneck / flatbed trailer; a Sprinter is \u201cSprinter Van\u201d.</div>'
    +   '<div class="acx-sub">📍 Lanes & distance</div>'
    +   '<div class="field"><label>How do you run? (pick all that apply)</label>'
    +     '<div id="acx-haul" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">' + haulSel() + '</div>'
    +     '<div class="rs" style="margin-top:6px">Tick only the ranges you actually want. Leave all three unticked and we show you everything; ticking all three means the same thing \u2014 so tick fewer, not more.</div></div>'
    +   '<div class="grid2"><div class="field"><label>Home base</label><input id="acx-home" value="' + esc(dp.home_base || '') + '"></div><div class="field"><label>Max deadhead (mi)</label><input id="acx-dead" value="' + esc(dp.max_deadhead_miles || '') + '"></div>'
    +   '<div class="field"><label>Shortest trip (mi)</label><input id="acx-tripmin" value="' + esc(dp.min_trip_miles || '') + '"></div><div class="field"><label>Longest trip (mi)</label><input id="acx-tripmax" value="' + esc(dp.max_trip_miles || '') + '"></div></div>'
    +   '<div class="field"><label>Preferred lanes</label><input id="acx-lanes" placeholder="e.g. GA → FL, Southeast" value="' + esc((dp.preferred_lanes || []).join(', ')) + '"></div>'
    +   '<div class="field"><label>Avoid states</label><input id="acx-avoid" placeholder="e.g. NY, CA" value="' + esc((dp.avoid_states || []).join(', ')) + '"></div>'
    // bl_pref_0536 — home time + round trips: the table's own codes (cdp_home_time_chk / cdp_round_trip_pref_ck), human labels
    +   '<div class="grid2"><div class="field"><label>Home time</label><select id="acx-hometime"><option value="">Not set</option>' + [['weekly', 'Home weekly'], ['2_weeks', 'Every 2 weeks'], ['biweekly', 'Every 2 weeks (biweekly)'], ['flexible', 'Flexible'], ['daily', 'Home daily'], ['local', 'Local \u2014 home every night'], ['regional_daily', 'Regional, home daily'], ['weekends', 'Home on weekends'], ['otr', 'OTR \u2014 out as long as it pays']].map(function (o) { return '<option value="' + o[0] + '"' + (dp.home_time === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>'
    +   '<div class="field"><label>Round trips</label><select id="acx-roundtrip"><option value="">Not set</option>' + [['any', 'One-way is fine'], ['prefer', 'Round trips preferred'], ['only', 'Round trips only']].map(function (o) { return '<option value="' + o[0] + '"' + (dp.round_trip_pref === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>'
    +   '<div class="acx-sub">💰 Money & load limits</div>'
    +   '<div class="field"><label>Your cost per mile ($/mi) \u2014 fuel, insurance, truck, you</label><input id="acx-cpm" type="number" step="0.01" inputmode="decimal" placeholder="e.g. 1.85" value="' + esc(dp.cost_per_mile || '') + '"><div class="rs">Only you and your dispatcher see this. A rate floor below it loses money.</div></div>'
    +   '<div class="grid2"><div class="field"><label>Min rate ($/mi)</label><input id="acx-minrpm" value="' + esc(dp.min_rpm || '') + '"></div><div class="field"><label>Target rate ($/mi)</label><input id="acx-target" value="' + esc(dp.target_rpm || '') + '"></div>'
    +   '<div class="field"><label>Max weight capacity (lbs)</label><input id="acx-weight" type="number" placeholder="e.g. 12000" value="' + esc(dp.max_weight_lbs || '') + '"></div><div class="field"><label>Min notice (hrs)</label><input id="acx-notice" value="' + esc(dp.min_notice_hours || '') + '"></div></div>'
    +   '<div class="grid2"><div class="field"><label>Your min rate counts…</label><select id="acx-rpmbasis"><option value="">Not set</option><option value="loaded"' + (dp.min_rpm_basis === 'loaded' ? ' selected' : '') + '>Loaded miles only</option><option value="all"' + (dp.min_rpm_basis === 'all' ? ' selected' : '') + '>All miles (deadhead included)</option></select></div>'
    +   '<div class="field"><label>Can your dispatcher use a DAT seat for you?</label><select id="acx-datseat"><option value="">Not set</option><option value="yes"' + (dp.dat_seat === 'yes' ? ' selected' : '') + '>Yes</option><option value="paid"' + (dp.dat_seat === 'paid' ? ' selected' : '') + '>Yes — the seat has a cost</option><option value="no"' + (dp.dat_seat === 'no' ? ' selected' : '') + '>No</option></select></div></div>'
    +   '<div class="acx-sub">⚙ Operations</div>'
    +   '<div class="row"><div><div class="rt">Haul hazmat</div><div class="rs">Requires endorsement on file</div></div><div class="tg' + (dp.hazmat ? ' on' : '') + '" id="acx-haz"></div></div>'
    +   '<div class="row"><div><div class="rt">Team drivers</div><div class="rs">Two drivers, longer runs</div></div><div class="tg' + (dp.team_drivers ? ' on' : '') + '" id="acx-team"></div></div>'
    // Three states, not two. Whether someone works Saturdays is a fact about their life,
    // and a toggle cannot say "not answered" — it silently said yes for every carrier who
    // had never been asked, while brokers saw no Weekends OK chip and the profile-strength
    // meter went on asking. Three surfaces, three different beliefs. Now: unanswered stays
    // unanswered and is shown as such (bl_pref_0242).
    +   '<div class="row"><div style="min-width:0;flex:1"><div class="rt">Available weekends</div>'
    +     '<div class="rs">Should we offer you Saturday and Sunday pickups?</div>'
    +     '<div id="acx-wkwrap" style="display:flex;gap:7px;flex-wrap:wrap;margin-top:9px">'
    +       '<button type="button" class="acx-wk" data-v="true">Yes, weekends are fine</button>'
    +       '<button type="button" class="acx-wk" data-v="false">Keep my weekends free</button>'
    +     '</div>'
    +     '<div id="acx-wkhint" class="rs" style="margin-top:7px"></div>'
    +   '</div></div>'
    +   '<div class="hint" style="margin-top:10px;background:#f0f7ff;border:1px solid #d6e8ff;color:#2b5f93;border-radius:11px;padding:9px 12px;font-size:.75rem">More detail = sharper, better-paying matches. Blank fields never hurt your account \u2014 they just mean broader matching.</div>'
    +   '<div style="margin-top:12px"><button class="btn sm" id="acx-savedisp">Save preferences</button></div></div></div>'
    + '<div class="card" id="s-sec"><div class="sec-h"><div class="sec-ico ic-violet">' + sic('lock') + '</div><div class="sec-t">Security &amp; sign-in</div></div><div class="sec-s">Protect your account and your money.</div>'
    +   '<div class="row"><div style="min-width:0;flex:1"><div class="rt">Email address</div><div class="rs" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(email) + '</div></div><button class="btn ghost sm" style="flex:none" data-toast="To change your sign-in email, contact support — it protects your payouts">Change</button></div>'
    +   '<div class="row"><div><div class="rt">Password</div><div class="rs">Keep it strong and private</div></div><button class="btn ghost sm" id="acx-pw">Reset</button></div>'
    +   '<div class="row"><div><div class="rt">Active sessions</div><div class="rs">Sign out everywhere</div></div><button class="btn ghost sm" id="acx-signout">Sign out</button></div></div>'
    + '<div class="card" id="s-notif"><div class="sec-h"><div class="sec-ico ic-blue">' + sic('bell') + '</div><div class="sec-t">Notifications</div></div><div class="sec-s">Operational alerts always reach you; the rest are optional.</div>'
    +   '<div class="row"><div><div class="rt">Load offers</div><div class="rs">Matching loads on your lanes</div></div><div class="tg' + (prefs.load_offers !== false ? ' on' : '') + '" data-pref="load_offers"></div></div>'
    +   '<div class="row"><div><div class="rt">Weekly summary</div><div class="rs">Your earnings digest</div></div><div class="tg' + (prefs.weekly_summaries !== false ? ' on' : '') + '" data-pref="weekly_summaries"></div></div>'
    +   '<div class="row"><div><div class="rt">SMS text alerts</div><div class="rs">Carrier rates may apply</div></div><div class="tg' + (prefs.sms ? ' on' : '') + '" data-pref="sms"></div></div>'
    +   '<div class="row"><div><div class="rt">Push on this device</div><div class="rs">Trips, payments &amp; announcements</div></div><button class="btn ghost sm" id="acx-push">Turn on</button></div>'
    +   '<div class="row"><div><div class="rt">Marketing emails</div><div class="rs">Offers, news and tips</div></div><div class="tg' + (prefs.marketing_email !== false ? ' on' : '') + '" data-pref="marketing_email"></div></div>'
    +   '<div class="row"><div><div class="rt">Product announcements</div><div class="rs">New features &amp; important changes</div></div><div class="tg' + (prefs.product_announcements !== false ? ' on' : '') + '" data-pref="product_announcements"></div></div>'
    +   '<div class="row"><div><div class="rt">Pause all optional emails</div><div class="rs">Operational alerts (trips, payments, compliance) still reach you</div></div><div class="tg' + (prefs.unsubscribed_all ? ' on' : '') + '" data-pref="unsubscribed_all"></div></div></div>'
    + '<div class="card" id="s-pay"><div class="sec-h"><div class="sec-ico ic-green">' + sic('card') + '</div><div class="sec-t">Payments &amp; payouts</div></div><div class="sec-s">How settlements reach you. A person verifies bank details before payout.</div>'
    +   (pay && pay.exists
        ? '<div class="row"><div><div class="rt">Payout method</div><div class="rs">' + esc([pay.bank_name, (pay.account_type || '') + ' ···' + (pay.account_last4 || '')].filter(Boolean).join(' · ')) + '</div></div><span class="pill ' + (pay.verified ? 'p-green">Verified' : 'p-blue">Pending') + '</span></div>'
        : '<div class="row"><div><div class="rt">Payout method</div><div class="rs">Not set — add your bank so settlements reach you</div></div><span class="pill p-red">Add</span></div>')
    +   (autopay && autopay.enabled
        ? '<div class="row"><div><div class="rt">Auto-pay dispatch fees</div><div class="rs">On \u2014 ' + esc([autopay.bank_name, autopay.bank_last4 ? '\u00b7\u00b7\u00b7' + autopay.bank_last4 : ''].filter(Boolean).join(' ')) + ' is charged on each invoice due date</div></div><span class="pill p-green">On</span></div>'
        : '<div class="row"><div><div class="rt">Auto-pay dispatch fees</div><div class="rs">Off \u2014 authorise your bank once and each invoice settles itself on its due date</div></div><span class="pill p-blue">Off</span></div>')
    +   '<div style="margin-top:9px"><button class="btn sec sm block" id="acx-autopay">' + (autopay && autopay.enabled ? 'Turn auto-pay off' : 'Set up auto-pay') + '</button></div>'
    +   '<div style="margin-top:11px;display:flex;flex-direction:column;gap:8px"><button class="btn sm block" id="acx-addpay">' + (pay && pay.exists ? 'Update payout details' : 'Add payout details') + '</button><button class="btn sec sm block" data-go="finance">Open finance &amp; statements</button></div></div>'
    + '<div class="card" id="s-support"><div class="sec-h"><div class="sec-ico ic-slate">' + sic('headset') + '</div><div class="sec-t">Support</div></div><div class="sec-s">Real people, fast replies.</div>'
    +   '<a class="btn block" style="text-decoration:none;margin-bottom:9px" href="https://wa.me/18153651168" target="_blank" rel="noopener">&#128172; WhatsApp us</a>'
    +   '<div class="cp-ac-mails">' + [['Email support', 'hello@loadboot.com'], ['Dispatch desk', 'dispatch@loadboot.com']].map(function (m) { return '<a class="cp-ac-mail" href="mailto:' + m[1] + '" aria-label="' + m[0] + ', ' + m[1] + '"><b>' + m[0] + '</b><span>' + m[1] + '</span></a>'; }).join('') + '</div></div>'
    + '<div class="card" id="s-legal"><div class="sec-h"><div class="sec-ico ic-navy">' + sic('file') + '</div><div class="sec-t">Legal &amp; policies</div></div>'
    +   '<a class="pol" href="/privacy.html" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><span class="rt">Privacy Policy</span><span class="go">&rsaquo;</span></a>'
    +   '<a class="pol" href="/terms.html" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><span class="rt">Terms of Service</span><span class="go">&rsaquo;</span></a>'
    +   '<div class="pol" style="cursor:default"><span class="rt">W-9 Tax Form</span>' + (w9Status === 'valid' ? '<span style="display:flex;gap:8px;align-items:center"><span class="pill p-green">Approved</span><button class="btn ghost sm" id="acx-w9-dl">Download</button></span>' : (w9Status === 'pending' || w9Status === 'in_review' || w9Status === 'review' || w9Status === 'submitted' ? '<span style="display:flex;gap:8px;align-items:center"><span class="pill p-blue">In review</span><button class="btn ghost sm" id="acx-w9-dl">Download</button></span>' : '<span class="pill p-gray">Not on file</span>')) + '</div>'
    +   '<div class="pol" style="cursor:default"><span class="rt">Dispatch Service Agreement</span>' + (agrStatus === 'valid' ? '<span style="display:flex;gap:8px;align-items:center"><span class="pill p-green">Approved</span><button class="btn ghost sm" id="acx-agr-dl">Download</button></span>' : (agrStatus === 'pending' || agrStatus === 'in_review' || agrStatus === 'review' ? '<span style="display:flex;gap:8px;align-items:center"><span class="pill p-blue">In review</span><button class="btn ghost sm" id="acx-agr-dl">Download</button></span>' : '<button class="btn sm" id="acx-agr-sign">Sign agreement</button>')) + '</div></div>'
    + '<div class="card dangerc" id="s-danger"><div class="sec-h"><div class="sec-ico ic-red">' + sic('alert') + '</div><div class="sec-t">Danger zone</div></div><div class="sec-s">Pause new load offers or close your account. A person handles every request — nothing happens automatically.</div>'
    // Both of these were mailto: links. If the carrier had no mail client wired up — most
    // people on a phone — tapping them did nothing at all and the request never existed.
    // They now record a real request, tell the carrier we have it, and raise it in the
    // Command Center. Still nothing deactivates automatically (bl_acc_0243).
    +   '<div class="row"><div style="min-width:0;flex:1"><div class="rt">Pause activation</div><div class="rs">Stop new offers temporarily — your data stays safe</div></div><button class="btn danger sm" style="flex:none" id="acx-pause">Request pause</button></div>'
    +   '<div class="row"><div style="min-width:0;flex:1"><div class="rt">Close account</div><div class="rs">Permanently deactivate — we confirm with you first</div></div><button class="btn danger sm" style="flex:none" id="acx-close">Request closure</button></div>'
    +   '<div class="rs" id="acx-dangermsg" style="margin-top:10px"></div></div>'
    + '</div>'
    + '<div class="acx-toast" id="acx-toast"></div>'
    + '</div>';

  // ---- wiring ----
  const root = host.querySelector('.acx');
  const toast = (m) => { const t = root.querySelector('#acx-toast'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout(root._tt); root._tt = setTimeout(() => t.classList.remove('show'), 1900); };
  root.querySelectorAll('[data-toast]').forEach((b) => b.addEventListener('click', () => toast(b.getAttribute('data-toast'))));
  root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { if (ctx.go) ctx.go(b.getAttribute('data-go')); }));
  try { const _ad = root.querySelector('#acx-addr'); if (_ad) attachAddressSuggest(_ad); } catch (_) {}
  // Dispatch Service Agreement: sign -> record (compliance pending) -> CC approves; download executed PDF
  (function () {
    const contact = contactName || name;
    const signBtn = root.querySelector('#acx-agr-sign');
    if (signBtn) signBtn.addEventListener('click', () => {
      openSignModal({ openModal: ctx.openModal, toast: toast }, { carrier: name, mc: mc, dot: dot }, (res) => {
        const pol = signBtn.closest('.pol');
        if (pol) { pol.innerHTML = '<span class="rt">Dispatch Service Agreement</span><span class="pill p-blue">In review</span>'; }
      });
    });
    const w9dl = root.querySelector('#acx-w9-dl');
    if (w9dl) w9dl.addEventListener('click', async () => { let w9 = {}; try { w9 = (await import('../shared/api.js').then((m) => m.carrierW9())) || {}; } catch (_) {} printExecutedW9(w9); });
    const dl = root.querySelector('#acx-agr-dl');
    if (dl) dl.addEventListener('click', async () => { let sig = {}; try { sig = (await carrierAgreementSignature()) || {}; } catch (_) {} printExecutedAgreement({ carrier: name, mc: mc, dot: dot, signer: (sig && sig.signer_name) || contact, date: (sig && sig.signed_date) || '', approved: (agrStatus === 'valid') }); });
  })();
  const addPay = root.querySelector('#acx-addpay');
  if (addPay) addPay.addEventListener('click', () => {
    if (!ctx.openModal) { if (ctx.go) ctx.go('finance'); return; }
    const mk = (ph, val) => { const i = document.createElement('input'); i.placeholder = ph; i.style.cssText = 'width:100%;border:1px solid #eaf0f7;border-radius:11px;padding:10px 11px;font-size:.9rem;margin-top:8px;box-sizing:border-box'; if (val) i.value = val; return i; };
    const abaValid = (r) => { r = (r || '').replace(/\D/g, ''); if (r.length !== 9) return false; const d = r.split('').map(Number); return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + 1 * (d[2] + d[5] + d[8])) % 10 === 0; };
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const bank = mk('Bank name *', pay && pay.bank_name), holder = mk('Account holder name * (must match your company)', pay && pay.account_title), acct = mk('Account number *'), routing = mk('Routing / ABA number *'), baddr = mk('Bank address (for wires)'), phone = mk('Bank / accounting phone');
    const rfb = document.createElement('div'); rfb.style.cssText = 'font-size:.72rem;font-weight:700;margin-top:2px';
    const nfb = document.createElement('div'); nfb.style.cssText = 'font-size:.72rem;font-weight:700;margin-top:2px';
    routing.addEventListener('input', () => { const r = routing.value; if (!r) { rfb.textContent = ''; return; } if (abaValid(r)) { rfb.style.color = '#12a150'; rfb.textContent = '\u2713 Routing valid (auto-checked, free)'; } else { rfb.style.color = '#e0304a'; rfb.textContent = '\u2717 Routing number invalid'; } });
    holder.addEventListener('input', () => { const h = holder.value.trim(); if (!h) { nfb.textContent = ''; return; } if (norm(h) === norm(name)) { nfb.style.color = '#12a150'; nfb.textContent = '\u2713 Matches your company name'; } else { nfb.style.color = '#d97706'; nfb.textContent = '\u26a0 Does not match \u201C' + name + '\u201D \u2014 use a factoring NOA / DBA proof, or the Command Center will review'; } });
    const msg = document.createElement('div'); msg.style.cssText = 'color:#e0304a;font-size:.8rem;margin-top:6px';
    const note = document.createElement('p'); note.style.cssText = 'font-size:.8rem;color:#64748b;margin:0'; note.textContent = 'A person verifies bank details before any payout. Numbers are masked once saved.';
    const save = document.createElement('button'); save.textContent = 'Save payout details'; save.style.cssText = 'margin-top:12px;width:100%;background:linear-gradient(135deg,#0883F7,#0a6fd6);color:#fff;border:0;border-radius:12px;padding:11px;font-weight:700;cursor:pointer';
    let close;
    save.addEventListener('click', async () => { msg.textContent = ''; if (!bank.value.trim() || !holder.value.trim() || !acct.value.trim() || !routing.value.trim()) { msg.textContent = 'Please complete all required fields.'; return; } if (!abaValid(routing.value)) { msg.textContent = 'Routing number is invalid \u2014 please re-check it.'; return; } save.disabled = true; save.textContent = 'Saving…'; try { await setMyPaymentProfile({ bank_name: bank.value.trim(), account_title: holder.value.trim(), account_number: acct.value.trim(), routing_number: routing.value.trim(), bank_address: baddr.value.trim(), bank_phone: phone.value.trim(), payment_method: 'ach' }); if (close) close(); toast('Payout details saved — pending verification'); } catch (e) { save.disabled = false; save.textContent = 'Save payout details'; msg.textContent = (e && e.message) || 'Could not save.'; } });
    close = ctx.openModal('Payout & bank details', [note, holder, nfb, bank, acct, routing, rfb, baddr, phone, msg, save]);
  });
  // nav chips
  const chips = [].slice.call(root.querySelectorAll('.chip'));
  chips.forEach((c) => c.addEventListener('click', () => { const el = root.querySelector('#' + c.dataset.t); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); chips.forEach((x) => x.classList.toggle('on', x === c)); }));
  try {
    const secs = chips.map((c) => root.querySelector('#' + c.dataset.t)).filter(Boolean);
    const obs = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) chips.forEach((c) => c.classList.toggle('on', c.dataset.t === e.target.id)); }); }, { rootMargin: '-40% 0px -55% 0px' });
    secs.forEach((s) => obs.observe(s));
  } catch (_) {}
  // Desktop masonry: pack cards into balanced shortest-height columns (no dead gaps). Mobile = single column.
  (function () {
    const bodyEl = root.querySelector('.body'); if (!bodyEl) return;
    const cards = [].slice.call(bodyEl.querySelectorAll('.card'));
    let lastN = -1;
    const layout = () => {
      const w = window.innerWidth; const n = w >= 860 ? 2 : 1;
      if (n === lastN) return; lastN = n;
      bodyEl.innerHTML = '';
      if (n === 1) { bodyEl.classList.remove('masonry'); cards.forEach((c) => bodyEl.appendChild(c)); return; }
      bodyEl.classList.add('masonry');
      const cols = []; for (let i = 0; i < n; i++) { const d = document.createElement('div'); d.className = 'mcol'; cols.push(d); bodyEl.appendChild(d); }
      // FIXED logical grouping (no height-packing — deterministic, organized):
      // col 0 = identity & money · col 1 = operations & help
      const COL1 = ['s-profile', 's-verify', 's-biz', 's-pay', 's-support', 's-legal', 's-danger'];
      const hdr = (t) => { const d = document.createElement('div'); d.style.cssText = 'font-size:.66rem;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--lbc-x-ink3,#7f92b3);padding:4px 6px 2px'; d.textContent = t; return d; };
      cols[0].appendChild(hdr('Account & payments'));
      cols[1].appendChild(hdr('Operations & support'));
      cards.forEach((card) => { const ci = (card.id && COL1.indexOf(card.id) >= 0) ? 0 : 1; cols[ci].appendChild(card); });
    };
    layout(); let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { lastN = -1; layout(); }, 180); });
  })();
  // Auto-pay: authorise once on Stripe's hosted page, revoke instantly from here.
  (function () {
    const b = root.querySelector('#acx-autopay'); if (!b) return;
    const isOn = !!(autopay && autopay.enabled);
    b.addEventListener('click', async () => {
      if (isOn) {
        const ok = await lbConfirm('Turn auto-pay off?', 'Your dispatch-fee invoices will stop paying themselves. You will still get each invoice by email and can pay it by bank transfer or card.\n\nYour bank authorisation is withdrawn immediately.', 'Turn it off');
        if (!ok) return;
        b.disabled = true; b.textContent = 'Turning off…';
        try { await payAutopayDisable(); toast('Auto-pay is off — your bank authorisation was withdrawn'); setTimeout(() => location.reload(), 900); }
        catch (e) { b.disabled = false; b.textContent = 'Turn auto-pay off'; toast((e && e.message) || 'Could not turn it off — please contact support'); }
        return;
      }
      const ok = await lbConfirm('Set up auto-pay?', 'You will authorise your bank on a secure Stripe page — LoadBoot never sees your account number.\n\nAfter that, each dispatch-fee invoice is charged on its due date (30 days after it is issued). You can cancel the authorisation here at any time.', 'Continue to Stripe');
      if (!ok) return;
      b.disabled = true; b.textContent = 'Opening Stripe…';
      try { const url = await payAutopayStart(); location.href = url; }
      catch (e) { b.disabled = false; b.textContent = 'Set up auto-pay'; toast((e && e.message) || 'Could not open the authorisation page'); }
    });
    // coming back from Stripe
    try {
      const h = String(location.hash || '');
      if (h.indexOf('autopay=ok') >= 0) toast('Bank authorised — auto-pay is on from your next invoice');
      else if (h.indexOf('autopay=cancelled') >= 0) toast('Authorisation cancelled — nothing changed');
    } catch (_) {}
  })();

  // Business profile: credibility fields locked; Change -> disclaimer -> editable; Save -> re-verify if changed
  (function () {
    const credIds = ['acx-entity', 'acx-mc', 'acx-dot'];
    const orig = {}; credIds.forEach((id) => { const e = root.querySelector('#' + id); if (e) orig[id] = e.value; });
    const changeBtn = root.querySelector('#acx-bizchange');
    const saveBtn = root.querySelector('#acx-bizsave');
    if (changeBtn) changeBtn.addEventListener('click', async () => {
      const okc = await lbConfirm('Change a verified detail?', 'MC / USDOT / legal entity were verified against your official documents.\n\nChanging one sends your account back to PENDING and pauses booking until the Command Center re-verifies the new value.\n\nOnly change it if your real authority or entity actually changed.', 'Yes, unlock & change'); if (!okc) return;
      credIds.forEach((id) => { const e = root.querySelector('#' + id); if (e) { e.readOnly = false; e.style.background = '#0c1628'; e.style.color = 'var(--lbc-x-ink,#eaf1fb)'; e.style.borderColor = 'var(--lbc-x-link,#3b9dff)'; e.style.boxShadow = '0 0 0 3px rgba(8,131,247,.18)'; } });
      changeBtn.style.display = 'none';
      const m = root.querySelector('#acx-bizmsg'); if (m) { m.style.color = '#d97706'; m.textContent = 'Editing verified details — saving will send your account for re-verification.'; }
    });
    // bl_acct_0624: entity type + address always save (freely editable); a changed MC / USDOT / legal name is now SAVED
    // and then sent for re-verification (before, only the request went and the new values were dropped).
    if (saveBtn) saveBtn.addEventListener('click', async () => {
      const val = (id) => { const e = root.querySelector('#' + id); return e ? e.value.trim() : ''; };
      const changed = credIds.some((id) => { const e = root.querySelector('#' + id); return e && e.value.trim() !== String(orig[id] || '').trim(); });
      const m = root.querySelector('#acx-bizmsg');
      if (changed && !val('acx-entity')) { if (m) { m.style.color = '#e0304a'; m.textContent = 'Legal entity cannot be empty.'; } return; }
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try {
        if (changed) {
          await acxSaveProfileKeeping(prof, { company: val('acx-entity'), mc: val('acx-mc'), dot: val('acx-dot') });
          await carrierRequestReverify('mc_authority', 'Business detail changed (MC/DOT/entity)');
          await acxRpc('cc_set_my_business', { p_entity_type: val('acx-etype') || null, p_address: val('acx-addr') || null }).catch(() => null);
          if (m) { m.style.color = '#b45309'; m.innerHTML = '\u2709 Saved and sent to the Command Center for re-verification. Your account is now <b>pending</b> and booking is paused until approved.'; }
          credIds.forEach((id) => { const e = root.querySelector('#' + id); if (e) e.readOnly = true; });
          saveBtn.textContent = 'Sent for review';
        } else {
          await acxRpc('cc_set_my_business', { p_entity_type: val('acx-etype') || null, p_address: val('acx-addr') || null });
          if (m) { m.style.color = '#12a150'; m.textContent = '\u2713 Saved \u2014 entity type and business address updated.'; }
          saveBtn.disabled = false; saveBtn.textContent = 'Save';
        }
      } catch (e) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; if (m) { m.style.color = '#e0304a'; m.textContent = (e && e.message) || 'Could not save.'; } }
    });
  })();
  // Profile → Save changes (bl_acct_0624): contact name + phone save; the display name IS the verified legal name, so a
  // new one goes through the same confirm + re-verification as the Business card. Before, the button only toasted.
  (function () {
    const btn = root.querySelector('#acx-profsave');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const v = (id) => { const e = root.querySelector('#' + id); return e ? e.value.trim() : ''; };
      const nm = v('acx-dname');
      if (!nm) { toast('Display name cannot be empty'); return; }
      const renamed = nm !== String(name || '').trim();
      if (renamed && !(await lbConfirm('Change a verified detail?', 'Your display name is your legal entity name, verified against your official documents.\n\nChanging it sends your account back to PENDING and pauses booking until the Command Center re-verifies the new name.\n\nOnly change it if your real entity name actually changed.', 'Yes, change & re-verify'))) return;
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        await acxSaveProfileKeeping(prof, { company: renamed ? nm : (prof && prof.company), contact_name: v('acx-cname'), phone: v('acx-phone') });
        if (renamed) { await carrierRequestReverify('mc_authority', 'Legal entity name changed (Account \u2192 Profile)'); toast('Saved \u2014 sent to the Command Center for re-verification'); }
        else toast('Profile saved \u2713');
      } catch (e) { toast((e && e.message) || 'Could not save your profile'); }
      btn.disabled = false; btn.textContent = 'Save changes';
    });
  })();
  // avatar
  const avafile = root.querySelector('#acx-avafile'); const ava = root.querySelector('#acx-ava');
  const pick = () => avafile && avafile.click();
  const camEl = root.querySelector('#acx-cam'); if (camEl) camEl.addEventListener('click', pick);
  const photoBtn = root.querySelector('#acx-photo'); if (photoBtn) photoBtn.addEventListener('click', pick);
  if (avafile) avafile.addEventListener('change', async () => { const f = avafile.files && avafile.files[0]; if (!f) return;
    if (!/^image\//.test(f.type || '')) { toast('Please choose an image file'); return; }
    const u = URL.createObjectURL(f); ava.innerHTML = '<img src="' + u + '" alt=""><div class="cam" id="acx-cam">&#9998;</div>'; ava.querySelector('#acx-cam').addEventListener('click', pick);
    try { const m = await uploadDocument(f, 'avatar'); await setMyAvatar(m.path); toast('Photo saved \u2713'); }
    catch (e) { toast((e && e.message) || 'Could not save the photo'); } });
  (async () => { try { const a0 = await myAvatar(); const p0 = a0 && a0.avatar_path; if (p0 && ava) {
    const { getClient } = await import('../shared/supabaseClient.js'); const sb = await getClient();
    const { data } = await sb.storage.from('documents').createSignedUrl(p0, 3600);
    if (data && data.signedUrl) { ava.innerHTML = '<img src="' + data.signedUrl + '" alt=""><div class="cam" id="acx-cam">&#9998;</div>'; const c2 = ava.querySelector('#acx-cam'); if (c2) c2.addEventListener('click', pick); }
  } } catch (_) {} })();
  // toggles that persist to preferences
  root.querySelectorAll('[data-pref]').forEach((t) => t.addEventListener('click', async () => { t.classList.toggle('on'); const state = Object.assign({}, prefs); state[t.getAttribute('data-pref')] = t.classList.contains('on'); Object.assign(prefs, state); try { await pocketSavePreferences(state); toast('Preference saved'); } catch (e) { toast((e && e.message) || 'Could not save'); } }));
  // dispatch toggles (local) + save
  root.querySelectorAll('.acx-eqc').forEach((c9) => c9.addEventListener('change', () => { const p9 = c9.closest('.acx-eqp'); if (p9) p9.classList.toggle('on', c9.checked); }));
  root.querySelectorAll('.acx-hlc').forEach((c9) => c9.addEventListener('change', () => { const p9 = c9.closest('.acx-eqp'); if (p9) p9.classList.toggle('on', c9.checked); }));
  const hazEl = root.querySelector('#acx-haz');
  if (hazEl && hazEl.classList.contains('on')) (async () => { try { const r = await myHazmatReadiness(); if (!(r && r.ready)) {
    hazEl.style.background = 'linear-gradient(135deg,#d97706,#f59e0b)';
    const rowEl = hazEl.closest('.row'); const sub = rowEl && rowEl.querySelector('.rs');
    if (sub) { sub.textContent = 'Documents in review \u2014 hazmat loads unlock after Command Center approval'; sub.style.color = '#d97706'; }
  } } catch (_) {} })();
  if (hazEl) hazEl.addEventListener('click', async () => {
    if (hazEl.classList.contains('on')) { hazEl.classList.remove('on'); return; }
    hazEl.style.opacity = '.5';
    let ready = false, items = [];
    try { const r = await myHazmatReadiness(); ready = !!(r && r.ready); items = (r && r.items) || []; } catch (_) {}
    hazEl.style.opacity = '';
    if (!ready) {
      const missing = items.filter((i) => String(i.status || '').toLowerCase() !== 'valid').map((i) => i.name + ' (' + (String(i.status || 'missing').replace('_', ' ')) + ')');
      toast('Hazmat locked \u2014 3 approved documents required first: ' + (missing.join(' \u00b7 ') || 'PHMSA Registration \u00b7 CDL-H Endorsement \u00b7 Hazmat COI') + '. Upload them in the Documents tab.');
      return; // toggle stays OFF — hard requirement
    }
    hazEl.classList.add('on');
  });
  // null = never answered. We keep it null rather than guessing on the carrier's behalf.
  let wkVal = (dp.weekend_ok === true) ? 'true' : (dp.weekend_ok === false ? 'false' : null);
  const wkBtns = Array.from(root.querySelectorAll('.acx-wk'));
  const wkHint = root.querySelector('#acx-wkhint');
  const paintWk = () => {
    wkBtns.forEach((b) => {
      const on = wkVal !== null && b.getAttribute('data-v') === wkVal;
      b.style.cssText = 'cursor:pointer;border-radius:999px;padding:8px 15px;font:700 .8rem inherit;'
        + (on ? 'background:#0883F7;color:#fff;border:1px solid #0883F7'
              : 'background:transparent;color:var(--lbc-x-ink3,#93a4bd);border:1px solid rgba(148,163,184,.4)');
    });
    if (wkHint) {
      wkHint.textContent = wkVal === null
        ? 'Not answered yet \u2014 until you pick one we will not assume either way.'
        : (wkVal === 'true' ? 'Brokers will see you as available at weekends.'
                            : 'We will keep Saturday and Sunday pickups away from you.');
      wkHint.style.color = wkVal === null ? '#eab308' : '';
    }
  };
  wkBtns.forEach((b) => b.addEventListener('click', () => { wkVal = b.getAttribute('data-v'); paintWk(); }));
  paintWk();
  const teamEl = root.querySelector('#acx-team'); if (teamEl) teamEl.addEventListener('click', () => teamEl.classList.toggle('on'));
  // Danger zone — ask once, plainly, then record it.
  const dangerMsg = root.querySelector('#acx-dangermsg');
  const askAction = (btn, action, question, ok) => {
    if (!btn) return;
    btn.addEventListener('click', async () => {
      if (!confirm(question)) return;
      const label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const r = await requestAccountAction(action, null);
        if (dangerMsg) {
          dangerMsg.style.color = '#12a150';
          dangerMsg.textContent = (r && r.already_open)
            ? 'You already have this request open — a person is on it. Nothing further needed.'
            : ok;
        }
        toast(ok);
        btn.textContent = 'Requested ✓';
      } catch (e) {
        btn.disabled = false; btn.textContent = label;
        if (dangerMsg) { dangerMsg.style.color = '#e0304a'; dangerMsg.textContent = (e && e.message) || 'Could not send that.'; }
      }
    });
  };
  askAction(root.querySelector('#acx-pause'), 'pause',
    'Pause new load offers?\n\nYou keep your account, documents and history — we simply stop sending you new offers until you tell us to start again. A person handles this; nothing changes automatically.',
    'Pause requested — a person will confirm with you shortly.');
  askAction(root.querySelector('#acx-close'), 'close',
    'Request to close your account?\n\nBefore anything is closed we check two things with you: that any load in progress is finished or handed over, and that you have been paid everything you are owed. Nothing is deactivated until you confirm.',
    'Closure requested — we will confirm with you before anything is deactivated.');

  const saveDisp = root.querySelector('#acx-savedisp');
  if (saveDisp) saveDisp.addEventListener('click', async () => {
    saveDisp.disabled = true; saveDisp.textContent = 'Saving…';
    try {
      await setDispatchPrefs({
        min_rpm: (root.querySelector('#acx-minrpm').value || '').trim() || null,
        preferred_equipment: (function () { const v9 = Array.from(root.querySelectorAll('.acx-eqc:checked')).map(c9 => c9.value); if (!v9.length) { alert('Equipment type is REQUIRED \u2014 brokers match and offer loads by equipment. Select ALL you run.'); throw new Error('equipment required'); } return v9; })(),
        preferred_lanes: (root.querySelector('#acx-lanes').value || '').split(',').map((x) => x.trim()).filter(Boolean),
        home_base: (root.querySelector('#acx-home').value || '').trim() || null,
        max_deadhead_miles: (root.querySelector('#acx-dead').value || '').trim() || null,
        target_rpm: (root.querySelector('#acx-target').value || '').trim() || null,
        max_weight_lbs: (root.querySelector('#acx-weight').value || '').trim() || null,
        min_trip_miles: (root.querySelector('#acx-tripmin').value || '').trim() || null,
        max_trip_miles: (root.querySelector('#acx-tripmax').value || '').trim() || null,
        min_notice_hours: (root.querySelector('#acx-notice').value || '').trim() || null,
        home_time: (root.querySelector('#acx-hometime') && root.querySelector('#acx-hometime').value) || null,              // bl_pref_0536
        round_trip_pref: (root.querySelector('#acx-roundtrip') && root.querySelector('#acx-roundtrip').value) || null,
        cost_per_mile: (root.querySelector('#acx-cpm') && (root.querySelector('#acx-cpm').value || '').trim()) || null,
        avoid_states: (root.querySelector('#acx-avoid').value || '').split(',').map((x) => x.trim()).filter(Boolean),
        haul_types: Array.from(root.querySelectorAll('.acx-hlc:checked')).map((c9) => c9.value),
        hazmat: hazEl ? hazEl.classList.contains('on') : false,
        team_drivers: teamEl ? teamEl.classList.contains('on') : false,
        weekend_ok: wkVal === null ? null : wkVal === 'true',
      });
      // bl_disp_0360: rate-floor basis + DAT seat ('' clears back to not set)
      try { const b9 = root.querySelector('#acx-rpmbasis'), d9 = root.querySelector('#acx-datseat'); if (b9 && d9) { const sb = await getClient(); const r9 = await sb.rpc('cc_set_dispatch_terms', { p_min_rpm_basis: b9.value, p_dat_seat: d9.value }); if (r9.error || (r9.data && r9.data.error)) throw new Error((r9.data && r9.data.error) || r9.error.message); } } catch (e9) { toast((e9 && e9.message) || 'Could not save the rate basis / DAT seat'); }
      try { window.dispatchEvent(new CustomEvent('lb:dispatch-prefs-saved')); } catch (_) {}   // the Online switch and cost cards re-read before they write back
      saveDisp.textContent = 'Saved ✓'; toast('Dispatch preferences saved'); setTimeout(() => { saveDisp.disabled = false; saveDisp.textContent = 'Save preferences'; }, 1400);
    } catch (e) { saveDisp.disabled = false; saveDisp.textContent = 'Save preferences'; toast((e && e.message) || 'Could not save'); }
  });
  // push
  const pushBtn = root.querySelector('#acx-push');
  if (pushBtn) {
    if (ctx.pushSupported && !ctx.pushSupported()) { pushBtn.textContent = 'Not supported'; pushBtn.disabled = true; }
    else {
      if (ctx.isPushEnabled) ctx.isPushEnabled().then((on) => { if (on) { pushBtn.textContent = 'On ✓'; pushBtn.disabled = true; } }).catch(() => {});
      pushBtn.addEventListener('click', async () => { pushBtn.disabled = true; pushBtn.textContent = 'Enabling…'; try { if (ctx.enablePush) await ctx.enablePush('Carrier portal'); pushBtn.textContent = 'On ✓'; toast('Push notifications enabled'); } catch (e) { pushBtn.disabled = false; pushBtn.textContent = 'Turn on'; toast((e && e.message) || 'Could not enable'); } });
    }
  }
  // password + signout
  const pwBtn = root.querySelector('#acx-pw'); if (pwBtn) pwBtn.addEventListener('click', () => { if (ctx.go) ctx.go('account'); toast('Use “Forgot password” on the sign-in screen to reset securely'); });
  const soBtn = root.querySelector('#acx-signout'); if (soBtn) soBtn.addEventListener('click', async () => { soBtn.disabled = true; soBtn.textContent = 'Signing out…'; try { if (ctx.signOut) await ctx.signOut(); location.reload(); } catch (_) { location.reload(); } });

  // Uber-style account footer: a muted Sign out at the very BOTTOM of the Account
  // page (below every sub-tab) + app build — where mobile users expect to find it.
  (function acxFooter() {
    if (root.querySelector('#acx-foot-signout')) return;
    var v = '';
    try { v = (window.__LB_ENV && window.__LB_ENV.buildId) ? String(window.__LB_ENV.buildId) : ''; } catch (_) {}
    var f = document.createElement('div');
    f.style.cssText = 'margin:34px 0 10px;padding:0 4px;text-align:center';
    f.innerHTML = '<button id="acx-foot-signout" style="background:none;border:0;cursor:pointer;color:var(--lbc-x-ink3,#8ea2c3);font-weight:700;font-size:.92rem;padding:12px 26px;border-radius:12px">Sign out</button>'
      + '<div style="margin-top:6px;color:#5a6e8f;font-size:.72rem;font-weight:600">LoadBoot · The Operating System for Trucking' + (v ? ' · ' + v : '') + '</div>';
    root.appendChild(f);
    var fb = f.querySelector('#acx-foot-signout');
    fb.addEventListener('click', async function () { fb.disabled = true; fb.textContent = 'Signing out…'; try { if (ctx.signOut) await ctx.signOut(); location.reload(); } catch (_) { location.reload(); } });
  })();
  // bl_pref_0536 — the shared Dispatch preferences card on top of Account → Dispatch (read view, provenance line,
  // pending dispatcher suggestions with Accept / Keep mine); "Edit" reveals the existing form, whose save path is unchanged.
  (async function () {
    var cardHost = root.querySelector('#acx-prefscard'); var form = root.querySelector('#acx-prefsform'); if (!cardHost || !form) return;
    var srcRows = [], sugRows = [];
    try { var s9 = await pocketFieldSources(); srcRows = (s9 && s9.rows) || []; } catch (_) {}
    try { var g9 = await pocketFieldSuggestions(); sugRows = (g9 && g9.rows) || []; } catch (_) {}
    var openForm = function () { form.hidden = false; try { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} };
    // 8 Dec 2026 — the match profile on top (ring, next answer, what an assigned dispatcher needs, one row per section);
    // the full answers card and the form stay below as "All answers".
    try {
      var mHost = root.querySelector('#acx-match');
      if (mHost) mountMatchProfile(mHost, { dp: dp, loadDesk: carrierDispatcherDesk,
        pending: sugRows.filter(function (x) { return x && x.status === 'pending' && (x.tbl === 'prefs' || !x.tbl); }).length,
        onReview: function () { try { cardHost.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} },
        // the form below was filled from the old row and saves every field: draw the page again from the fresh one
        onSaved: function () { renderPremiumAccount(host, ctx).then(function () { var c = host.querySelector('#s-disp'); try { if (c) c.scrollIntoView({ block: 'start' }); } catch (_) {} }); } });
    } catch (_) {}
    var card = prefsCard(dp, { fold: true, title: 'All answers', viewer: 'carrier', sources: prefsSourcesMap(srcRows), suggestions: sugRows,
      sub: (dp.updated_at ? 'Last saved ' + new Date(dp.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' \u00b7 ' : '') + 'what dispatch and brokers match on',
      onEdit: openForm,
      onDecide: async function (x, ok) { var r2 = await pocketFieldSuggestionDecide(x.id, ok); if (!r2 || r2.error) throw new Error((r2 && (r2.message || r2.error)) || 'failed'); toast(ok ? (x.label || x.field) + ' is now ' + x.new_text : 'Kept your value'); if (ok) setTimeout(function () { try { renderPremiumAccount(host, ctx); } catch (_) { location.reload(); } }, 900); } });
    cardHost.innerHTML = ''; cardHost.appendChild(card);
    // nothing set yet, or a deep link into the form (#account/<field>) → the form is what they came for
    var answered = Object.keys(dp || {}).some(function (k) { var v = dp[k]; return ['min_rpm', 'preferred_equipment', 'home_base', 'haul_types', 'preferred_lanes', 'target_rpm'].indexOf(k) >= 0 && v != null && v !== '' && !(Array.isArray(v) && !v.length); });
    if (!answered || /#account\/./.test(location.hash || '')) form.hidden = false;
  })();
}

export default renderPremiumAccount;

// bl_acct_0624 — one RPC call that throws the server's own message
async function acxRpc(fn, args) {
  const sb = await getClient();
  const r = await sb.rpc(fn, args || {});
  if (r.error) {
    if (/could not find the function|does not exist/i.test(r.error.message || '')) throw new Error('This part of your profile cannot be saved just yet \u2014 please try again later.');
    throw new Error(r.error.message);
  }
  if (r.data && r.data.error) throw new Error(r.data.error);
  return r.data;
}
// update_my_carrier_profile writes all of its columns at once: send back every value already held, change only `change`
function acxSaveProfileKeeping(prof, change) {
  const p = Object.assign({}, prof || {}, change || {});
  const v = (k) => (p[k] === undefined || p[k] === '' ? null : p[k]);
  return acxRpc('update_my_carrier_profile', {
    p_company: v('company'), p_contact_name: v('contact_name'), p_phone: v('phone'), p_mc: v('mc'), p_dot: v('dot'), p_truck_count: v('truck_count'),
    p_home_base: v('home_base'), p_radius_miles: v('radius_miles'), p_equipment_types: v('equipment_types'), p_min_rpm: v('min_rpm'),
    p_max_deadhead: v('max_deadhead'), p_avoid_states: v('avoid_states'), p_weekend_ok: p.weekend_ok === true || p.weekend_ok === false ? p.weekend_ok : null,
    p_hazmat: !!p.hazmat, p_contact_method: v('contact_method'), p_whatsapp: v('whatsapp'), p_factoring_status: v('factoring_status'),
    p_factoring_company: v('factoring_company'), p_owner_drives: null,
  });
}
