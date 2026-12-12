// bl_agent_0403 — remember a #tab/<deep> hash before any router normalises it (referral-home reads lb_deep_hash).
try { if (/^#[a-z_-]+\/.+/i.test(location.hash || '')) sessionStorage.setItem('lb_deep_hash', location.hash); } catch (_) {}
import { validSharedResponse } from '../shared/share-inbox.js';
// lb-cdn-bump 2026-08-15: force fresh Netlify blob upload (corrupt-deploy recovery) — no code changes.
// app.js — LoadBoot Carrier Portal. A full, responsive carrier-facing web app:
// desktop shows a sidebar dashboard; mobile collapses to a bottom tab bar. Carriers
// sign in / self-register, then see ONLY their own data via self-scoping cc_pocket_*
// RPCs (the server resolves the carrier org from the session — no carrier-id param,
// so cross-carrier access is impossible). Admin/staff use the Command Center.
import ENV from '../shared/env.js';
import { US_CITIES } from './us-cities.js';
import { getSession, getUser, signInWithPassword, signUp, signOut, onAuthChange, resetPassword, updatePassword, mfaListFactors, mfaEnrollTotp, mfaVerify, mfaUnenroll, mfaRequired, signOutEverywhere } from '../shared/session.js';
import {
  requestAccountDeletion, cancelAccountDeletion, myAccountDeletionStatus,
  myCarrierOrg, pocketOverview, pocketTrips, pocketInvoices, tripPnl, tripFinanceAdd, tripFinanceRemove, carrierEarnings, getCostModel, setCostModel, pocketCompliance, pocketConfirmTrip,
  pocketSetConsent, pocketPostLocation, tripSetDriving, pocketRaiseIssue, pocketMyIssues, pocketAnnouncements,
  pocketReportIssue, pocketDisputeInvoice, publicLoadOpportunities, pocketUploadPod, pocketTripPods, pocketTripDocs, requestPacketCopies,
  prefsSaveSection, pocketDrivers, pocketUpsertDriver, pocketTrucks, pocketUpsertTruck, pocketTruckDrivers, pocketSetTruckDriver, coiVehicles, vinCoverage, fleetFmcsaCheck, setLegalOwner, truckLoadingProfiles, pocketTeam, pocketSetMember, carrierInviteDriver, myCapacity,
  pocketFleetAlerts, pocketStatement, pocketTripTimeline, pocketMyExceptions, pocketAssignTrip, pocketAdvanceTrip,
  carrierUploadDocument, carrierListDocuments, fmcsaVerify, carrierAgreementSignature, carrierW9,
  emergencyContacts, emergencyContactAdd, emergencyContactDelete, driverEmergencyContacts, reportTripIncident, myTripIncidents,
  pocketGetProfile, pocketSaveProfile, pocketSubmitOnboarding,
  pocketGetPreferences, pocketSavePreferences,
  pocketAvailableLoads, pocketBookLoad, requestBookLoad as _requestBookLoad, carrierBestLoads, getDispatchPrefs, setDispatchPrefs, tripArrive, tripArriveGps, tripDepart, carrierOffers, offerRespond as _offerRespond, carrierShipperTerms, carrierShipperTermsSign,
  isFlagEnabled, myReferral, claimReferral, claimPendingReferral, agentReferralOptIn, agentSetIntent, myReferralEarnings, referralRequestPayout, myPayoutRequests, agentChainStatus, agentReferralActivity, agentCarrierDirectory, partnerPostLoad, offerSend, partnerUpdatePickup, partnerCarrierReviews, agentFeed, agentOnboardingStatus, agentSaveOnboarding, agentPayoutCenter, agentRequestPayout, agentConfirmPayoutReceived, agentSendInvite, agentMsgSend, agentMsgList, agentClaimUpline, dispatcherApply, dispatcherMyStatus, dispatcherReapply, dispatcherSubmitId,
  setMyPaymentProfile, myPaymentProfile, carrierViewPoster, accountHealth, myTrustProfile, myApprovedPartners, setMyServices, myServices, dispatchSheet, myRateConfirmation, acknowledgeRC, deliveryDocPack, prebookCheck, myOnboardingPacket, onboardingSubmitItem, carrierRequestAccessorial, tripAccessorials,
  carrierExpenses, carrierDeleteExpense,
  pocketNotifications, pocketMarkNotificationRead, carrierFactoringSet, carrierFactoringRemitUpdate, carrierFactoringPacket, carrierFactoringBrokers, carrierFactoringBrokerSet,
  carrierEldSetup, carrierAccountingExport, carrierFuelImport, carrierFleetOptimization, qboAuthUrl, qboStatus,
  submitReinstatement, myReinstatements, poaThread, myStrikes, claimEscalate, pocketUploadTripDoc, pocketCancelTrip, cancelPreview, tripPickupStatus,
  carrierDashboard, myNotifications, markMyNotification, carrierLoadDetail, carrierDispatcherLoadDecide, carrierDispatcherPostSeen,
  tripEmergencyRequest, tripMyEmergencies,
  rateCounterparty, myRating, carrierRateableTrips, pocketMarkAllNotificationsRead,
  postTruck, myTruckPostings, truckPostingMatches, updateTruckPosting, scanTruckMatches, confirmTruckPosting, myAvailabilityStatus, updateTruckPostingPlace, setTruckPostingAvailable,
  expenseAdd, expenseList, expenseDelete,
  iftaSet, iftaSummary, truckSetMaintenance, fleetMaintenance,
  fleetServiceAdd, fleetServiceList, fleetServiceDelete,
  payrollAdd, payrollList, payrollMarkPaid, payrollDelete,
  laneRate, fuelPricesGet, deviceSeen, myDevices, facilityReviewSubmit, facilityRatings,
} from '../shared/api.js';
import { uploadDocument, uploadPodDocument, uploadTripDoc, signedDocumentUrl } from '../shared/storage.js';
import { setPostingHos } from '../shared/api.js'
import { carrierAvailabilityGate } from '../shared/api.js';
import { carrierMyDispatcherBookings, payFeeInvoiceLink } from '../shared/api.js';   // 22 Oct 2026 — booked-but-not-approved dispatcher loads on My Loads   // bl_disp_0555 — availability gate (dispatcher assigned + no fresh post of your own);
import { formProgressPing, formProgressDone } from '../shared/api.js';
import { pocketFieldSuggestions, pocketFieldSuggestionDecide } from '../shared/api.js';   // bl_fill_0534 — dispatcher suggestions on locked fields
import { sessionDemoState } from '../shared/api.js';   // bl_train_0548 — demo / training banner
import { setTrainingBanner } from '../shared/training-banner.js';
// bl_dial_0390 — lifts the signup SMS checkbox into the dispatcher-side consent registry, so a
// dispatcher can text a carrier who already agreed without logging anything by hand. Idempotent.
import { smsConsentSelfSync } from '../shared/api.js';
import { phoneVerifyCard } from './phone-verify.js';   // bl_onb_0490
import { phoneVerifyBox } from '../shared/ui/dispatcherPhoneVerify.js';   // bl_disp_0610
import { CC_LIST, dialPicker } from '../shared/ui/dialCodes.js';   // one dial-code list for signup + dispatcher phone
import { payInstructions, payMarkSent, payConfirmReceived, payMyTransfers, payDueItems, payDispute, payRequestReminder, ccLoadStops } from '../shared/api.js';
import { enablePush, isPushEnabled, pushSupported, ensurePushHealthy } from '../shared/push.js';
import { imagesToPdf, downloadBlob } from '../shared/ui/scanner.js';
import { docTrustBadge, mountDocTrust } from '../shared/ui/docTrust.js';
import { attachDraft, attachDraftToContainer, draftBanner } from '../shared/ui/formDraft.js';

// ---- abandoned-form telemetry (bl_rem_0330) --------------------------------
// The reminder decision tree needs to tell "never started" apart from "started and
// walked away", because those two deserve different emails. The draft in
// localStorage only lives on this device, so the fact that a form was OPENED is
// pinged to the server as well. Deliberately fire-and-forget and rate limited:
// telemetry must never slow down, block or break a form the carrier is filling in.
const _fpSeen = Object.create(null);
function fpPing(formKey, fields) {
  const now = Date.now();
  if (_fpSeen[formKey] && now - _fpSeen[formKey] < 30000) return;   // at most once every 30s
  _fpSeen[formKey] = now;
  try { formProgressPing(formKey, fields || 0).catch(() => {}); } catch (_) {}
}
function fpDone(formKey) {
  _fpSeen[formKey] = 0;
  try { formProgressDone(formKey).catch(() => {}); } catch (_) {}
}
// Counts only fields the carrier actually put something in, so "fields_filled" means
// how far they got rather than how big the form is.
function fpFilled(nodes) {
  let n = 0;
  nodes.forEach((node) => {
    if (!node || !node.tagName) return;
    if (node.type === 'checkbox' || node.type === 'radio') { if (node.checked) n++; return; }
    if (typeof node.value === 'string' && node.value.trim() !== '') n++;
  });
  return n;
}
// Watch a set of form controls (or one container) and ping on first real input.
function fpWatch(formKey, target) {
  let nodes = [];
  if (target && target.tagName) nodes = Array.prototype.slice.call(target.querySelectorAll('input,select,textarea'));
  else if (target && typeof target === 'object') nodes = Object.keys(target).map((k) => target[k]).filter((v) => v && v.tagName);
  if (!nodes.length) return;
  const onEdit = () => fpPing(formKey, fpFilled(nodes));
  if (target && target.tagName) {
    target.addEventListener('input', onEdit, true);
    target.addEventListener('change', onEdit, true);
  } else {
    nodes.forEach((node) => { node.addEventListener('input', onEdit); node.addEventListener('change', onEdit); });
  }
}
import { brandLogo } from '../shared/ui/components.js';
import { mdToNodes } from '../shared/ui/mdLite.js';  // bl_ship_0499
import { mountSideRail } from '../shared/ui/sideRail.js';  // bl_ux_0320 collapsible sidebar
import { geo, roadMiles, isStateFallback, tollEstimate } from '../shared/usGeo.js';
import { geocodePlace } from '../shared/addr-suggest.js';
import { printDispatchSheet, openPrintable, openInvoicePdf } from '../shared/ui/printDoc.js';
import { mountAvatarEditor } from '../shared/ui/avatar.js';
import '../shared/ui/chatWidget.js';
import '../shared/ui/waSupport.js';
import { lockPage, unlockPage } from '../shared/ui/scrollLock.js';   // bl_ui_0413: page lock behind every sheet/drawer   // bl_wa_0411: WhatsApp support button in the premium header (official line, via lb_contact_channel)
import { registerAppSW } from '../shared/sw-register.js';
import { mountStrengthCard, maybeShowMicroAsk } from './prefs-strength.js';
import { mountOfflineBanner } from '../shared/connectivity.js';
import { initTelemetry } from '../shared/telemetry.js';
import { initBackNav, pushLayer, popLayer } from '../shared/backnav.js';
import { haptic, showSkeleton, attachPullToRefresh, setAppBadge, countUp, attachSwipeAction } from '../shared/ux.js';
// 5 Sep 2026 — daily truck availability card (Dashboard + Load Board) and the dispatcher rule copy.
import { renderAvailabilityCard, onboardingDone, goFleet, expiryLine, fleetGateBody, buildPlacePicker, buildDestPicker, AVAIL_RULE } from './availability.js';
import { showWhatsNew } from '../shared/whatsnew.js';
import { glyph } from './glyphs.js';   // the native app's icons (drawer tiles)
import { initInstallPrompt } from '../shared/installprompt.js';
import { renderFaq, CARRIER_FAQ } from '../shared/faq.js';
import { myDriverContext } from '../shared/api.js';   // bl_drv_0344 driver mode
import { createTour, mountHelp } from '../shared/ui/tour.js';   // guided tour + floating "?" help (24 Sep 2026)
import { CARRIER_TOUR } from './tour-content.js';
import { geoFetch } from '../shared/geo-api.js';   // board audit #9: OSRM/Photon via our geo edge function
initTelemetry();  // real-user error + Core Web Vitals capture

// Agent portal runs the SAME bundle as the carrier app, told apart only by URL path.
// agent/index.html sets an inline window.__LB_AGENT flag, but the site CSP (script-src
// without 'unsafe-inline'/nonce) can block that inline script, leaving the flag unset and
// the agent URL rendering the carrier portal. Derive it here from the path instead —
// this runs inside app.js (an allowed 'self' script), so it is CSP-proof and reliable.
if (location.pathname.indexOf('/app/agent/') === 0) window.__LB_AGENT = 1;

// PWA real-app behaviour: remember this portal so the installed app opens here next launch.
try { localStorage.setItem('lb_last_portal', window.__LB_AGENT ? '/app/agent/' : '/app/carrier/'); } catch (_) {}

// inDrive-style theme system — Off (light) / On (dark) / System. Official palette only.
// bl_disp_0302: '?ack=<assignment>' from the "meet your dispatcher" e-mail survives the in-app login → dispatcher-card.js acknowledges it.
// bl_agent_0402: partners share portal links directly (/app/carrier/?ref=CODE, /app/agent/?join=referral) —
// capture ?ref= like the marketing site does, and remember the track picked from careers / agents.html.
try { const _q0 = new URLSearchParams(location.search); const _r0 = (_q0.get('ref') || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(); if (_r0) localStorage.setItem('lb_ref', _r0);
  const _j0 = _q0.get('join'); if (_j0 === 'dispatcher' || _j0 === 'referral') localStorage.setItem('lb_join', _j0); } catch (_) {}
try { const _ack0 = new URLSearchParams(location.search).get('ack'); if (_ack0) { sessionStorage.setItem('lb_disp_ack', _ack0); if (!location.hash) history.replaceState(null, '', location.pathname + '#dispatcher'); } } catch (_) {}   // bl_disp_0409: the intro e-mail's "Got it" link lands on the Dispatcher tab (no confirm step any more)
// bl_ui_theme (15 Oct 2026): both portals can be light or dark; carrier-dark.css (<link id="lb-dark-css">) is switched on
// only in dark. Dispatcher portal: key lb_theme_agent, default 'off' (light).
// Carrier portal (bl_ui_theme carrier, 15 Oct 2026): key lb_theme. Step 1 shipped with default 'on' (dark) so no screen
// changed; after every screen was checked in both themes (desktop + phone) the default is 'off' (light-first) too.
// A carrier who already picked Light / Dark / System keeps that choice.
const THEME_KEY = window.__LB_AGENT ? 'lb_theme_agent' : 'lb_theme';
const THEME_DEFAULT = 'off';
function themeMode() { try { return localStorage.getItem(THEME_KEY) || THEME_DEFAULT; } catch (_) { return THEME_DEFAULT; } }
function setThemeMode(m) { try { localStorage.setItem(THEME_KEY, m); } catch (_) {} applyTheme(); }
function isDarkTheme() { return document.documentElement.getAttribute('data-lbtheme') === 'dark'; }
function paintThemeBtns() {
  const d = isDarkTheme();
  document.querySelectorAll('.lb-theme-btn').forEach((b) => { b.textContent = d ? '\u2600\ufe0f' : '\ud83c\udf19'; b.title = d ? 'Switch to light mode' : 'Switch to dark mode'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', d ? 'true' : 'false'); });
  document.querySelectorAll('.lb-theme-seg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === themeMode()));
}
function applyTheme() {
  const m = themeMode();
  const dark = m === 'on' || (m === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-lbtheme', dark ? 'dark' : 'light');
  const darkCss = document.getElementById('lb-dark-css');
  if (darkCss) darkCss.media = dark ? 'all' : 'not all';
  const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.setAttribute('content', dark ? '#0F172A' : '#10223B');
  paintThemeBtns();
}
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themeMode() === 'system') applyTheme(); }); } catch (_) {}
applyTheme();
// ☀️ / 🌙 in the top bar (one tap) + Settings → Appearance (Light / Dark / System). Both portals.
function themeToggleBtn() {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'cp-iconbtn lb-theme-btn';
  b.addEventListener('click', () => setThemeMode(isDarkTheme() ? 'off' : 'on'));
  setTimeout(paintThemeBtns, 0); return b;
}
function themeSeg() {
  return h('div', { class: 'cpx-seg lb-theme-seg' }, [['off', 'Light'], ['on', 'Dark'], ['system', 'System']].map(([v, l]) =>
    h('button', { 'data-mode': v, class: v === themeMode() ? 'on' : '', onClick: () => setThemeMode(v) }, l)));
}

registerAppSW(); // /app/sw.js — includes Web Push handlers
const root = document.getElementById('lb-app');

/* ---------- tiny DOM helper ---------- */
const _notDriving = new Set();   // trips where the server told this device: the assigned driver's phone reports the truck
async function postLoc(trip, lat, lng, label) {
  if (_notDriving.has(trip)) return false;
  try { await pocketPostLocation(trip, lat, lng, label); return true; }   // bl_drv_0344 typo: called itself → infinite recursion, no ping ever reached the server (fixed 23 Sep 2026)
  catch (e) {
    const m = (e && e.message) || '';
    if (/their phone reports the truck|owner marked this load as driven by them/i.test(m)) {
      _notDriving.add(trip);
      try { if (window.__lbStopLive) window.__lbStopLive(trip); } catch (_) {}
      try { lbToast(m, 'action', /owner marked/i.test(m) ? 'Owner is driving this load' : 'Tracking is on the driver’s phone'); } catch (_) {}
    }
    return false;
  }
}
// 22 Oct 2026: async click handlers read ev.currentTarget AFTER an await — the browser has nulled it by then, so the
// catch crashed ("Cannot set properties of null") and the real error never reached the carrier. Pin it to the element.
const lbKeepTarget = (fn, el) => function (ev) {
  if (!ev || typeof Proxy === 'undefined') return fn.call(this, ev);
  const px = new Proxy(ev, { get(t, k) { if (k === 'currentTarget') return el; const v = Reflect.get(t, k, t); return typeof v === 'function' ? v.bind(t) : v; } });
  return fn.call(this, px);
};
const lbNode = (c) => (c == null || c === false || c === true || (typeof c === 'object' && typeof c.then === 'function')) ? null
  : (typeof c === 'object' && typeof c.nodeType === 'number') ? c : document.createTextNode(String(c));
const h = (tag, attrs, kids) => {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'html') e.innerHTML = attrs[k];
    else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') e[k.toLowerCase()] = lbKeepTarget(attrs[k], e);
    else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k]);
  }
  (Array.isArray(kids) ? kids : kids != null ? [kids] : []).forEach(c => { const n = lbNode(c); if (n) e.appendChild(n); });
  return e;
};
// Onboarding v2: Review opens Add truck / Add driver already filled from the wizard's answers (a row with no id).
function lbTakeFleetPrefill(k) { try { const p = window.__lbFleetPrefill; if (p && p.k === k) { window.__lbFleetPrefill = null; return p.row || null; } } catch (_) {} return null; }
const mount = (el, kids) => { el.innerHTML = ''; (Array.isArray(kids) ? kids : [kids]).forEach(c => { const n = lbNode(c); if (n) el.appendChild(n); }); };

// ── DEEP LINKS  #tab/target ───────────────────────────────────────────────────
// An email or a push says "add your truck"; the link should land on the Add-truck button, not on
// a tab the carrier then has to read. app.js already splits "#fleet/add-truck" into
// window.__lbDeepEnt = {tab,id}; this map turns the id into a real element. Anything not in the
// map is ignored, so an old link — or a typo — still lands correctly on the tab. A trailing "!"
// means click it too, and is only ever used on buttons that open a modal, never on a file picker,
// which a browser blocks without a real user gesture.
const LB_DEEP = {
  account: {
    profile: '#s-profile', verification: '#s-verify', verify: '#s-verify',
    business: '#s-biz', biz: '#s-biz', dispatch: '#s-disp', prefs: '#s-disp',
    preferences: '#s-disp', security: '#s-sec', alerts: '#s-notif',
    payments: '#s-pay', pay: '#s-pay', bank: '#s-pay', support: '#s-support',
  },
  fleet: {
    'add-truck': '[data-lb="add-truck"]!', truck: '[data-lb="trucks-card"]', trucks: '[data-lb="trucks-card"]',
    'add-driver': '[data-lb="add-driver"]!', driver: '[data-lb="drivers-card"]', drivers: '[data-lb="drivers-card"]',
  },
  dashboard: { availability: '[data-lb="avail-card"]', avail: '[data-lb="avail-card"]', 'post-availability': '[data-lb="avail-post"]!' },   // 'post-availability' (10 Dec 2026): the Dispatcher desk's "Fix now" also opens the post form   // bl_disp_0409 — Dispatcher-tab blockers land on the availability card
  loads: { availability: '[data-lb="avail-card"]' },
  documents: {
    checklist: '[data-lb="doc-checklist"]', upload: '[data-lb="doc-upload"]',
    w9: '[data-lb="docbtn-w9"]!', agreement: '[data-lb="docbtn-dispatch_agreement"]!',
    insurance: '[data-lb="doc-insurance"]', coi: '[data-lb="doc-insurance"]',
    authority: '[data-lb="doc-authority"]', mc: '[data-lb="doc-authority"]',
    bank: '[data-lb="doc-bank_check"]', mcs150: '[data-lb="doc-mcs150"]',
    // bl_ob_0532 — Home gaps name the doc_type straight from compliance_requirements
    bank_check: '[data-lb="doc-bank_check"]', dispatch_agreement: '[data-lb="doc-dispatch_agreement"]', safety: '[data-lb="doc-safety"]', noa: '[data-lb="doc-noa"]',
    hazmat_reg: '[data-lb="doc-hazmat_reg"]', hazmat_h: '[data-lb="doc-hazmat_h"]', hazmat_coi: '[data-lb="doc-hazmat_coi"]', cargo_insurance: '[data-lb="doc-cargo_insurance"]',
  },
};
LB_DEEP.onboarding = LB_DEEP.documents;   // bl_ob_0532 — the onboarding Documents step prints the same data-lb="doc-<type>" rows
function lbRunDeepLink(tab) {
  let de; try { de = window.__lbDeepEnt; } catch (_) { return; }
  if (!de || !de.id || de.tab !== tab) return;
  const map = LB_DEEP[tab]; if (!map) return;                    // loads/trips keep their own handlers
  const spec = map[String(de.id).toLowerCase()]; if (!spec) return;
  window.__lbDeepEnt = null;
  const doClick = spec.slice(-1) === '!';
  const sel = doClick ? spec.slice(0, -1) : spec;
  let n = 0;                                                      // views mount async — wait for the node
  const iv = setInterval(() => {
    n++;
    let el = null; try { el = document.querySelector(sel); } catch (_) {}
    if (!el) { if (n > 40) clearInterval(iv); return; }            // 40 x 200ms = 8s, then give up quietly
    clearInterval(iv);
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
    if (sel.charAt(0) === '#') {                                  // account page: light the matching chip
      try { document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', '#' + c.dataset.t === sel)); } catch (_) {}
    }
    try { el.style.outline = '2px solid #0883F7'; el.style.outlineOffset = '3px';
          setTimeout(() => { el.style.outline = ''; }, 3500); } catch (_) {}
    if (doClick) setTimeout(() => { try { el.click(); } catch (_) {} }, 500);
  }, 200);
}
// GLOBAL notification / status tone tokens — defined ONCE, reused everywhere (dashboard gaps, notification feed,
// Command Center pushes). Command Center controls a notification's severity via payload.tone.
const TONE = {
  urgent:  { c: 'var(--lbc-x-danger,#f87171)', bg: 'rgba(220,38,38,.14)', label: 'Urgent' },
  warning: { c: 'var(--lbc-x-gold,#fbbf24)', bg: 'rgba(217,119,6,.14)', label: 'Attention' },
  action:  { c: 'var(--lbc-x-link,#3b9dff)', bg: 'rgba(8,131,247,.14)', label: 'Action' },
  success: { c: 'var(--lbc-x-ok,#34d399)', bg: 'rgba(22,163,74,.14)', label: 'Done' },
  info:    { c: 'var(--lbc-x-ink3,#9fb0ca)', bg: 'rgba(148,163,184,.10)', label: 'Info' },
};
const toneOf = (t) => TONE[t] || TONE.info;
// Premium toast notifications (top-center slide-in card; replaces browser alert()).
let _lbToastHost = null;
function lbTeamOf(txt) {
  const m = /FROM:\s*([A-Z][A-Z &]*TEAM)/i.exec(txt || '');
  if (!m) return null;
  const t = m[1].toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function lbFutureDate(inputEl, label) {
  const v = inputEl && inputEl.value;
  if (!v) return true; // optional fields stay optional
  const d = new Date(v + 'T23:59:59');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (!(d.getTime() > 0)) { lbToast(label + ': that is not a valid date.', 'urgent', 'Invalid date'); return false; }
  if (d <= new Date(today.getTime() + 86399000)) { lbToast(label + ' must be a FUTURE date — an expired or same-day document cannot be saved. Renew it first.', 'urgent', 'Expired date'); return false; }
  if (d.getFullYear() > new Date().getFullYear() + 30) { lbToast(label + ': that year looks wrong (' + d.getFullYear() + ') — check the date.', 'urgent', 'Invalid date'); return false; }
  return true;
}
function lbNotifDest(n, p) {
  const TABS9 = ['dashboard', 'health', 'loads', 'trips', 'profile', 'fleet', 'finance', 'documents', 'rates', 'notifications', 'account', 'reinstate', 'onboarding', 'support'];
  const key9 = String((n && n.template_key) || '').toLowerCase();
  // trip/tracking alerts ALWAYS belong on My Loads, whatever the stored url says
  if (/^trip\.|^tracking/.test(key9)) return 'trips';
  if (/^dispatcher\.load\./.test(key9)) return 'loads';   // bl_disp_0549: a load your dispatcher posted / updated / withdrew lives on the board
  // a deep link is "#tab/target" — take the tab, the target is handled by lbRunDeepLink
  if (p && p.url && p.url.indexOf('#') >= 0) { const t = p.url.split('#')[1]; if (t) { const t0 = t.replace(/^\//, '').split('/')[0]; if (TABS9.indexOf(t0) >= 0) return t0; } }
  const txt = (((p && p.title) || '') + ' ' + ((n && n.template_key) || '')).toLowerCase();
  if (/reinstat|plan of action|poa|paused|more information/.test(txt)) return 'reinstate';
  if (/document|coi|insurance|w-?9|agreement|authority|upload/.test(txt)) return 'documents';
  if (/offer|load board|request to book/.test(txt)) return 'loads';
  if (/trip|pickup|delivery|detention|pod/.test(txt)) return 'trips';
  if (/invoice|payment|settle|payout|bank/.test(txt)) return 'finance';
  if (/health|warning|violation|strike|score/.test(txt)) return 'health';
  if (/approved|welcome|booking/.test(txt)) return 'dashboard';
  return 'notifications';
}
/* ---- Lane-rate context at the negotiation moment (2026-08 audit: DAT pattern) ---- */
function _lbSt(x) { const m = String(x || '').match(/,\s*([A-Za-z]{2})(?:\s|$)/); return m ? m[1].toUpperCase() : null; }
function lbLaneRateCard(l) {
  const host = h('div');
  (async () => {
    try {
      const o = _lbSt(l.origin), d = _lbSt(l.destination);
      if (!o || !d) return;
      const r = await laneRate(o, d, l.equipment || null, l.miles || null);
      if (!r || (!r.avg_rpm && !r.avg && !r.low)) return;
      const f = (v) => (v == null ? null : '$' + Number(v).toFixed(2));
      const low = f(r.low_rpm ?? r.low), avg = f(r.avg_rpm ?? r.avg), high = f(r.high_rpm ?? r.high);
      const myRpm = (l.rate && Number(l.miles) > 0) ? Number(l.rate) / Number(l.miles) : null;
      const rows = [low ? 'low ' + low : null, avg ? 'avg ' + avg : null, high ? 'high ' + high : null].filter(Boolean).join(' · ');
      if (!rows) return;
      host.appendChild(h('div', { style: 'background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.3);border-radius:12px;padding:10px 13px;font-size:.8rem;margin-bottom:12px' }, [
        h('b', { style: 'display:block;margin-bottom:2px' }, '📊 ' + o + ' → ' + d + ' market ($/mi): ' + rows),
        myRpm && (r.avg_rpm ?? r.avg) ? h('span', { style: 'color:' + (myRpm >= Number(r.avg_rpm ?? r.avg) ? '#16a34a' : '#d97706') + ';font-weight:700' },
          'This load pays $' + myRpm.toFixed(2) + '/mi — ' + (myRpm >= Number(r.avg_rpm ?? r.avg) ? 'at or above' : 'below') + ' the lane average.') : null,
      ].filter(Boolean)));
    } catch (_) {}
  })();
  return host;
}
/* ---- Store-review ask (Play In-App-Review has no TWA web API — deep-link the listing) ---- */
function lbMaybeAskStoreReview() {
  try {
    if (Date.now() - Number(localStorage.getItem('lb_store_rev') || 0) < 90 * 864e5) return;
    localStorage.setItem('lb_store_rev', String(Date.now()));
    const isAndroid = /android/i.test(navigator.userAgent);
    const card = h('div', { class: 'lbc-dark', style: 'position:fixed;left:12px;right:12px;bottom:calc(74px + env(safe-area-inset-bottom));z-index:9998;background:#10223B;color:#eaf1fb;border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));border-radius:16px;padding:14px 16px;box-shadow:0 18px 44px -12px rgba(0,0,0,.65);max-width:480px;margin:0 auto' }, [
      h('div', { style: 'display:flex;align-items:center;gap:8px' }, [h('b', { style: 'font-size:14px' }, '⭐ Enjoying LoadBoot?'), h('button', { style: 'margin-left:auto;background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-size:18px;cursor:pointer', onClick: () => card.remove() }, '×')]),
      h('div', { style: 'font-size:.84rem;color:var(--lbc-x-ink2,#b9c6db);margin-top:4px' }, 'A quick rating helps more carriers find verified freight.'),
      isAndroid ? h('a', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px;display:inline-block;text-decoration:none', href: 'https://play.google.com/store/apps/details?id=com.loadboot.app', target: '_blank', rel: 'noopener' }, 'Rate on Google Play') : null,
    ].filter(Boolean));
    document.body.appendChild(card);
    setTimeout(() => { try { card.remove(); } catch (_) {} }, 25000);
  } catch (_) {}
}
/* ---- 2026-08 audit: blocking alert() → premium toast (57 call sites upgraded at once).
   Module-scope shadow: every alert(...) in this file now renders the branded toast.
   Verified: no call site depends on alert's blocking behaviour or return value. ---- */
function alert(msg) { try { lbToast(String(msg == null ? 'Something went wrong.' : msg)); } catch (_) { try { window.alert(msg); } catch (__) {} } }
/* ---- Saved loads (favorites) — 2026-08 audit: DAT/Truckstop table-stakes ---- */
function _lbFavs() { try { return new Set(JSON.parse(localStorage.getItem('lb_fav_loads') || '[]')); } catch (_) { return new Set(); } }
function lbFavToggle(id) { const s9 = _lbFavs(); const k9 = String(id); const on9 = !s9.has(k9); if (on9) s9.add(k9); else s9.delete(k9); try { localStorage.setItem('lb_fav_loads', JSON.stringify(Array.from(s9).slice(-200))); } catch (_) {} return on9; }
function lbToast(msg, tone, title) {
  const t = toneOf(tone || 'urgent');
  try { haptic(tone === 'success' ? 'success' : tone === 'action' ? 'tap' : 'warn'); } catch (_) {}
  if (!_lbToastHost) { _lbToastHost = h('div', { style: 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:3000;display:flex;flex-direction:column;gap:10px;width:min(480px,92vw)' }); document.body.appendChild(_lbToastHost); }
  const icon = tone === 'success' ? '\u2713' : tone === 'action' ? '\u2139' : '!';
  const card = h('div', { style: 'display:flex;gap:12px;align-items:flex-start;background:var(--lbc-x-field,#111c31);border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-left:4px solid ' + t.c + ';border-radius:14px;padding:13px 14px;box-shadow:0 18px 44px -14px rgba(0,0,0,.7);transform:translateY(-8px);opacity:0;transition:.25s' }, [
    h('span', { style: 'width:26px;height:26px;border-radius:50%;flex:none;background:' + t.bg + ';color:' + t.c + ';display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:14px' }, icon),
    h('div', { style: 'flex:1;min-width:0' }, [h('div', { style: 'font-weight:800;font-size:.92rem;color:var(--lbc-x-ink,#eaf1fb)' }, title || (tone === 'success' ? 'Done' : 'Action needed')), h('div', { style: 'font-size:.84rem;color:var(--lbc-x-ink2,#b9c6db);margin-top:2px;line-height:1.45' }, msg)]),
    h('button', { style: 'background:none;border:0;color:var(--lbc-x-ink3,#8ea2c3);font-size:18px;cursor:pointer;line-height:1;padding:0 2px', onClick: () => card.remove() }, '\u00d7'),
  ]);
  _lbToastHost.appendChild(card);
  requestAnimationFrame(() => { card.style.transform = 'none'; card.style.opacity = '1'; });
  setTimeout(() => { card.style.opacity = '0'; card.style.transform = 'translateY(-8px)'; setTimeout(() => card.remove(), 250); }, 7000);
}
// Lightweight modal used by self-service forms (fleet, etc.). Closes on backdrop click or ✕.
// bl_ui_0411 (23 Sep 2026): iOS scrolls the PAGE behind a fixed sheet once the sheet's own scroll reaches its end
// (scroll chaining), and rubber-bands the whole thing — the "drawer shakes / page underneath scrolls" report. The
// fix is the standard one: while any modal is open the body is position:fixed at its current scroll offset, and
// the offset is restored on close. Ref-counted so nested dialogs (confirm inside a form) unlock only at the end.
// bl_ui_0413: the lock now lives in app/shared/ui/scrollLock.js (lockPage/unlockPage) and is shared by every sheet in every portal.
function openModal(title, children, opts = {}) {
  let closed = false;
  const realClose = () => { if (closed) return; closed = true; ov.remove(); document.removeEventListener('keydown', onEsc); unlockPage(ov); if (opts.onClose) opts.onClose(); };
  const guard = () => realClose();                              // back gesture → just close
  const close = () => { if (closed) return; realClose(); popLayer(guard); };  // ✕/backdrop/Esc/after-save → close + unwind history
  const onEsc = (e) => { if (e.key === 'Escape') close(); };
  const card = h('div', { class: 'cp-modal-card', onClick: (e) => e.stopPropagation() }, [
    h('div', { class: 'cp-modal-head' }, [h('h3', null, title), h('button', { class: 'cp-modal-x', 'aria-label': 'Close', onClick: close }, '×')]),
    h('div', { class: 'cp-modal-body' }, Array.isArray(children) ? children : [children]),
  ]);
  const ov = h('div', { class: 'cp-modal', onClick: close }, card);
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', title || 'Dialog');
  // Focus trap (2026-08 audit): Tab cycles inside the dialog instead of escaping behind the scrim.
  const onTrap = (e) => {
    if (e.key !== 'Tab') return;
    const els = card.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  card.addEventListener('keydown', onTrap);
  document.body.appendChild(ov);
  document.addEventListener('keydown', onEsc);
  pushLayer(guard);
  lockPage(ov);   // after pushLayer: history.back() on close restores the scroll saved at pushState time, which reads 0 while locked
  // bl_ui_0532 — Android/TWA: a touch-drag on the dim area, or on a card that has nothing to scroll, chained into
  // the page and moved the app behind the sheet. Only the card's own scroll area may move a finger.
  ov.addEventListener('touchmove', (e) => { try { const card = e.target.closest('.cp-modal-card'); if (!card || card.scrollHeight <= card.clientHeight + 1) e.preventDefault(); } catch (_) {} }, { passive: false });
  const first = card.querySelector('input,select,textarea'); if (first) first.focus();
  return close;
}
const money = (v) => '$' + (Number(v) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

// bl_ship_0498: a shipper's own load needs the carrier to accept the Master Shipper–Carrier Terms once (owner/office
// user only — a dispatcher or driver cannot sign for the carrier). The server refuses with "SHIPPER_TERMS: …"; we show
// the Terms, and after signing retry the same request. LoadBoot is not a party to these Terms.
function openShipperTerms() {
  return new Promise(async (resolve) => {
    let ag; try { ag = await carrierShipperTerms(); } catch (e) { lbToast((e && e.message) || 'Could not load the Terms.', 'urgent', 'Terms'); resolve(false); return; }
    let signed = false;
    const done = () => resolve(signed);
    if (!ag || !ag.available) { openModal('Shipper–Carrier Terms', [h('p', null, (ag && ag.message) || 'These Terms are being finalised.')], { onClose: done }); return; }
    const body = h('div', { style: 'max-height:45vh;overflow:auto;font-size:.85rem;line-height:1.55;border:1px solid rgba(148,163,184,.35);border-radius:10px;padding:12px;margin:10px 0' }, mdToNodes(ag.body_md));
    const intro = h('p', { style: 'font-size:.9rem;line-height:1.5;margin:0' }, 'This load is posted by the shipper itself. Your contract for it is with the shipper, under these standard Terms — you accept them once for every shipper load. LoadBoot is not a party.');
    if (!ag.can_sign) {
      openModal(ag.title + ' (v' + ag.version + ')', [intro, body, h('p', { style: 'font-weight:700;margin:8px 0 0' }, 'Only the carrier’s owner or office staff can accept these Terms. Ask them to open any shipper load in their app and accept once.')], { onClose: done });
      return;
    }
    const nm = h('input', { class: 'cp-in', placeholder: 'Your full name (this is your signature)', style: 'width:100%;margin-top:6px' });
    const tt = h('input', { class: 'cp-in', placeholder: 'Your title (e.g. Owner)', style: 'width:100%;margin-top:6px' });
    const cb = h('input', { type: 'checkbox', id: 'sct-consent' });
    const cons = h('label', { for: 'sct-consent', style: 'display:flex;gap:8px;align-items:flex-start;font-size:.85rem;margin-top:10px' }, [cb, h('span', null, 'I agree to sign electronically, I have authority to bind my company, and my typed name is my signature.')]);
    const msg = h('div', { style: 'color:var(--lbc-x-danger,#f87171);font-size:.85rem;margin-top:6px' });
    const go = h('button', { class: 'cp-btn', style: 'width:100%;margin-top:12px' }, 'Accept the Terms');
    const close = openModal(ag.title + ' (v' + ag.version + ')', [intro, body, nm, tt, cons, msg, go], { onClose: done });
    go.onclick = async () => {
      go.disabled = true; msg.textContent = '';
      try { await carrierShipperTermsSign(ag.version, ag.body_sha256, nm.value.trim(), tt.value.trim(), cb.checked); signed = true; lbToast('Terms accepted ✓ — a copy stays in your account.', 'success', 'Signed'); close(); return; }
      catch (e) { msg.textContent = (e && e.message) || 'Could not sign.'; }
      go.disabled = false;
    };
  });
}
async function withShipperTerms(run) {
  try { return await run(); }
  catch (e) {
    const m = (e && e.message) || '';
    if (!/^SHIPPER_TERMS:/.test(m)) throw e;
    if (!(await openShipperTerms())) throw new Error(m.replace(/^SHIPPER_TERMS:\s*/, ''));
    return run();
  }
}
const requestBookLoad = (load, note) => withShipperTerms(() => _requestBookLoad(load, note));
const offerRespond = (id, action, o) => action === 'accept' ? withShipperTerms(() => _offerRespond(id, action, o)) : _offerRespond(id, action, o);
const havMi = (a, b, c, d) => { const R = 3959, t = Math.PI / 180, dLat = (c - a) * t, dLng = (d - b) * t;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * t) * Math.cos(c * t) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.min(1, Math.sqrt(x))); };
const STATUS_TONE = { planned: 'gray', dispatched: 'blue', in_transit: 'amber', delivered: 'green', invoiced: 'green', draft: 'gray', sent: 'amber', paid: 'green', valid: 'green', missing: 'gray', pending: 'amber', expired: 'red', rejected: 'red', open: 'amber', resolved: 'green', closed: 'gray', active: 'green' };
const FRIENDLY_STATUS = { planned: 'Booked — ready to start', dispatched: 'At pickup', in_transit: 'On the road', delivered: 'Delivered', invoiced: 'Invoiced', cancelled: 'Cancelled' };
// A load whose pickup DAY has already passed is EXPIRED — it stays visible but cannot be booked
// until the broker updates its schedule.
function lbExpired(l) { if (!l || !l.pickup_date) return false; const d = new Date(String(l.pickup_date) + 'T23:59:59'); return !isNaN(d.getTime()) && d.getTime() < Date.now(); }
// A load that reached us through a syndication partner (LoadBoard Network,
// AscendTMS PostEverywhere, ...) carries details.source_notice written by
// app_private.label_syndicated_load(). bookable:false means the posting
// brokerage has not finished LoadBoot verification, so the server will refuse
// the booking (bl_soft_0279/0280). We show the load honestly rather than hide
// it, but we say so on the card — the carrier should never discover this by
// tapping Book and getting an error.
function lbSourceNotice(l) { const n = l && l.details && l.details.source_notice; return (n && typeof n === 'object') ? n : null; }
function lbSourceBlocked(l) { const n = lbSourceNotice(l); return !!(n && n.bookable === false); }
// bl_board_0457d (board audit #7): alternate equipment ("Van OR Reefer"), the trailer length the load
// needs, and open-deck freight dimensions, as posted in the broker wizard. They live in details
// (copied whole by cc_decide_partner_load) and are absent on older loads, so all of them are optional.
function lbAltEq(l) { const a = l && l.details && l.details.alt_equipment; const p = String((l && l.equipment) || '').trim().toLowerCase(); return Array.isArray(a) ? a.map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== p) : []; }
// bl_board_0458 (audit #1): when the load reached the board (DAT's Age column). null on old API rows.
function lbAgeMin(l) { const t = Date.parse((l && l.posted_at) || ''); return isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 60000)) : null; }
function lbAgeTxt(m) { return m == null ? '' : m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 48 * 60 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago'; }
function lbTrailerFt(l) { const n = Number(l && l.details && l.details.trailer_length_ft); return isFinite(n) && n > 0 ? n : null; }
function lbFtIn(ft) { const n = Number(ft); if (!isFinite(n) || n <= 0) return ''; let f = Math.floor(n), i = Math.round((n - f) * 12); if (i === 12) { f += 1; i = 0; } return i ? f + '\'' + i + '"' : f + '\''; }
function lbDimsTxt(l) { const d = l && l.details && l.details.dims_ft; return (d && typeof d === 'object') ? [['L', d.l], ['W', d.w], ['H', d.h]].filter(([, v]) => Number(v) > 0).map(([k, v]) => k + ' ' + lbFtIn(v)).join(' × ') : ''; }
function lbSourceProvider(l) { const n = lbSourceNotice(l); return (n && n.provider) ? String(n.provider) : 'a partner network'; }
// bl_disp_0549: a load the carrier's OWN dispatcher posted from a 3rd-party board (DAT/Truckstop/…) — details.dispatcher_post
// on board rows, dispatcher_post on cc_load_detail. Only this carrier ever receives it (server-side), so the badge is a fact.
function lbDispPost(l) { const d = l && (l.dispatcher_post || (l.details && l.details.dispatcher_post)); return (d && typeof d === 'object') ? d : null; }
// bl_disp_0551: tell the dispatcher (and LoadBoot) the post reached the carrier — 'board' once per session when the card
// renders, 'detail' every time it is opened. Server ignores staff / the poster / non-members; failures never surface.
const _lbDispSeen = new Set();
function lbDispSeen(id, kind) { if (!id) return; const k = id + ':' + kind; if (kind === 'board' && _lbDispSeen.has(k)) return; _lbDispSeen.add(k); try { carrierDispatcherPostSeen(id, kind).catch(() => {}); } catch (_) {} }
function lbDispName(dp) { const n = String((dp && dp.dispatcher_name) || '').trim(); return n ? n.split(/\s+/)[0] : 'your dispatcher'; }
function lbDispCountdown(iso) {
  const cd = h('span', { style: 'font-variant-numeric:tabular-nums' }, '—');
  const exp = iso ? new Date(iso).getTime() : null; if (!exp || isNaN(exp)) { cd.textContent = 'no expiry'; return cd; }
  let _wc = false;
  const tick = () => {
    if (cd.isConnected) _wc = true; else { if (_wc) clearInterval(iv); return; }
    const s = Math.floor((exp - Date.now()) / 1000);
    if (s <= 0) { cd.textContent = 'expired'; cd.style.color = 'var(--lbc-x-danger,#f87171)'; clearInterval(iv); return; }
    const mm = Math.floor(s / 60);
    cd.textContent = (mm >= 60 ? Math.floor(mm / 60) + 'h ' : '') + (mm % 60) + 'm ' + String(s % 60).padStart(2, '0') + 's';
    cd.style.color = s < 600 ? 'var(--lbc-x-danger,#f87171)' : '#FC5305';
  };
  const iv = setInterval(tick, 1000); tick();
  return cd;
}
function lbDispBadge(dp, small) {
  return h('span', { class: 'cpx-chip', style: 'background:#10223B;color:var(--lbc-x-warn,#FC5305);border:1px solid #FC5305;font-weight:900;letter-spacing:.02em' + (small ? ';font-size:.72rem' : ''), title: 'Your dispatcher found this load for you and posted it here. Only you can see it.' }, '📋 Posted by your dispatcher ' + lbDispName(dp));
}
// shared decision UI (card + detail): "I'll take it" / Decline → carrier_dispatcher_load_decide
function lbDispActions(l, host, onDone) {
  const id9 = l.id || l.load_id;
  const take9 = h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#FC5305;border:0;font-weight:900;box-shadow:0 0 14px rgba(252,83,5,.25)', onClick: async (ev) => {
    const _b = ev.currentTarget; _b.disabled = true; _b.textContent = 'Taking it…';
    try {
      await carrierDispatcherLoadDecide(id9, 'accept');
      lbToast('Your dispatcher is getting the rate con — you’ll be notified when LoadBoot approves it.', 'ok', '✓ You took it');
      mount(host, h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:700' }, '✅ You took it — your dispatcher is getting the rate con; you’ll be notified when LoadBoot approves it.'));
      if (onDone) onDone('accepted');
    } catch (e) { _b.disabled = false; _b.textContent = '✅ I’ll take it'; lbToast((e && e.message) || 'Could not take this load.', 'urgent', 'Not taken'); }
  } }, '✅ I’ll take it');
  const decl9 = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
    const why9 = h('textarea', { class: 'cp-in', rows: 3, placeholder: 'e.g. rate too low for the deadhead / truck is already committed / wrong lane' });
    const err9 = h('div', { class: 'cp-err', style: 'min-height:1em' });
    const send9 = h('button', { class: 'cp-btn', style: 'flex:1', onClick: async (ev) => {
      const r9 = why9.value.trim(); if (!r9) { err9.textContent = 'Tell your dispatcher why — it goes to them so the next load fits better.'; return; }
      ev.currentTarget.disabled = true;
      try { await carrierDispatcherLoadDecide(id9, 'decline', r9); closeM9(); lbToast('Declined — your dispatcher has your reason.', 'info', 'Declined'); mount(host, h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ink3,#94a3b8);font-weight:700' }, '✕ Declined')); if (onDone) onDone('declined'); }
      catch (e) { ev.currentTarget.disabled = false; err9.textContent = (e && e.message) || 'Could not decline.'; }
    } }, 'Send to my dispatcher');
    const closeM9 = openModal('Decline this load', [h('div', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'Your dispatcher ' + lbDispName(lbDispPost(l)) + ' posted ' + (l.origin || '') + ' → ' + (l.destination || '') + ' for you. A reason is required — it helps them pick the next one.'), why9, err9, h('div', { style: 'display:flex;gap:10px;margin-top:10px' }, [send9, h('button', { class: 'cp-btn ghost', onClick: () => closeM9() }, 'Cancel')])]);
  } }, 'Decline');
  mount(host, [take9, decl9]);
  return host;
}
// Full-trip feasibility from the driver's live GPS: location -> pickup -> delivery, with HOS.
// Solo = 11h drive then 10h reset; Team = nonstop. Used for the board badges AND to block a
// booking the driver physically cannot deliver on time.
function lbFeas(l, dp) {
  const pos = window.__lbPos;
  let dh = (window.__lbDh && window.__lbDh[l.load_id || l.id] != null) ? Number(window.__lbDh[l.load_id || l.id]) : null;
  if (dh == null && pos && l.pickup_lat != null && l.pickup_lng != null) dh = havMi(pos.coords.latitude, pos.coords.longitude, l.pickup_lat, l.pickup_lng) * 1.2;
  if (dh == null) return { have: false };
  const team = !!((dp && dp.team_drivers) || (l.details && l.details.team_required));
  const hos = (mi) => { const d = mi / 52; return team ? d : (d + Math.floor(d / 11) * 10); };
  const isFcfs = !!(l.accessorials && (l.accessorials.fcfs === 'true' || l.accessorials.fcfs === true));
  const dl = (dateStr, timeStr, wnd, endOfWindow) => {
    if (!dateStr) return null;
    let tm = null;
    if (timeStr && /^\d{1,2}:\d{2}/.test(String(timeStr))) tm = String(timeStr).match(/^(\d{1,2}:\d{2})/)[1];
    else if (wnd) { const mm = String(wnd).match(/(\d{1,2}:\d{2})\s*[-\u2013]\s*(\d{1,2}:\d{2})/); if (mm) tm = endOfWindow ? mm[2] : mm[1]; }
    const d = new Date(String(dateStr) + 'T' + (tm || (endOfWindow ? '23:59' : '17:00')));
    return isNaN(d.getTime()) ? null : d;
  };
  const puDeadline = dl(l.pickup_date, l.pickup_time, l.pickup_window, isFcfs);
  const puHoursTo = puDeadline ? (puDeadline.getTime() - Date.now()) / 3600000 : null;
  const puEtaH = hos(dh);
  const transitMi = Number(l.miles) > 0 ? Number(l.miles) : ((l.pickup_lat != null && l.delivery_lat != null) ? havMi(l.pickup_lat, l.pickup_lng, l.delivery_lat, l.delivery_lng) * 1.2 : null);
  const DWELL = 2; // hours to load at pickup
  const delDeadline = dl(l.delivery_date, l.delivery_time, l.delivery_window, true);
  const delHoursTo = delDeadline ? (delDeadline.getTime() - Date.now()) / 3600000 : null;
  const delEtaH = (transitMi != null) ? (puEtaH + DWELL + hos(transitMi)) : null;
  const teamDelEtaH = (transitMi != null) ? ((dh / 52) + DWELL + (transitMi / 52)) : null;
  const puOk = (puHoursTo == null) ? true : (puEtaH <= puHoursTo);
  const delOk = (delEtaH == null || delHoursTo == null) ? true : (delEtaH <= delHoursTo);
  const teamDelOk = (teamDelEtaH == null || delHoursTo == null) ? true : (teamDelEtaH <= delHoursTo);
  return { have: true, team, dh, puEtaH, puHoursTo, puOk, transitMi, delEtaH, delHoursTo, delOk, teamDelOk };
}
function lbFeasChips(l, dp) {
  const out = [];
  const pos = window.__lbPos;
  let dh = (window.__lbDh && window.__lbDh[l.load_id || l.id] != null) ? Number(window.__lbDh[l.load_id || l.id]) : null;
  if (dh == null && pos && l.pickup_lat != null && l.pickup_lng != null) dh = Math.round(havMi(pos.coords.latitude, pos.coords.longitude, l.pickup_lat, l.pickup_lng) * 1.2);
  if (dh == null) return out;
  out.push(h('span', { class: 'cpx-chip', style: 'background:rgba(34,197,94,.16);color:var(--lbc-x-ok,#4ade80);font-weight:800' }, '\ud83d\udccd ' + Number(dh).toLocaleString() + ' mi deadhead \u2014 live from your GPS'));
  const f = lbFeas(l, dp);
  const rnd = (x) => x < 10 ? Math.round(x * 10) / 10 : Math.round(x);
  if (f.have && f.puEtaH != null && f.puHoursTo != null && f.puHoursTo > -24) {
    let bg, col, txt;
    if (f.puEtaH + 1 <= f.puHoursTo) { bg = 'rgba(34,197,94,.16)'; col = 'var(--lbc-x-ok,#4ade80)'; txt = '\u23f1 ~' + rnd(f.puEtaH) + 'h to pickup \u2014 you\u2019ll make it'; }
    else if (f.puEtaH <= f.puHoursTo) { bg = 'rgba(245,158,11,.18)'; col = 'var(--lbc-x-gold,#fbbf24)'; txt = '\u23f1 ~' + rnd(f.puEtaH) + 'h to pickup \u2014 tight, roll now'; }
    else { bg = 'rgba(239,68,68,.16)'; col = 'var(--lbc-x-danger,#fca5a5)'; txt = '\u26a0 ~' + rnd(f.puEtaH) + 'h to pickup, only ' + rnd(Math.max(f.puHoursTo, 0)) + 'h left \u2014 you\u2019d be LATE'; }
    out.push(h('span', { class: 'cpx-chip', style: 'background:' + bg + ';color:' + col + ';font-weight:800', title: (f.team ? 'Team (nonstop)' : 'Solo (incl. HOS breaks)') + ' estimate from your live position' }, txt));
  }
  if (f.have && f.delEtaH != null && f.delHoursTo != null) {
    let bg, col, txt;
    if (f.delEtaH + 2 <= f.delHoursTo) { bg = 'rgba(34,197,94,.16)'; col = 'var(--lbc-x-ok,#4ade80)'; txt = '\ud83c\udfc1 ~' + rnd(f.delEtaH) + 'h to deliver \u2014 on time'; }
    else if (f.delEtaH <= f.delHoursTo) { bg = 'rgba(245,158,11,.18)'; col = 'var(--lbc-x-gold,#fbbf24)'; txt = '\ud83c\udfc1 ~' + rnd(f.delEtaH) + 'h to deliver \u2014 tight'; }
    else { bg = 'rgba(239,68,68,.16)'; col = 'var(--lbc-x-danger,#fca5a5)'; txt = '\u26a0 can\u2019t deliver in time (~' + rnd(f.delEtaH) + 'h needed, ' + rnd(Math.max(f.delHoursTo, 0)) + 'h left)'; }
    out.push(h('span', { class: 'cpx-chip', style: 'background:' + bg + ';color:' + col + ';font-weight:800', title: (f.team ? 'Team (nonstop)' : 'Solo (incl. HOS breaks)') + ' \u2014 location\u2192pickup\u2192delivery vs the delivery schedule' }, txt));
  }
  return out;
}
const pill = (s) => h('span', { class: 'cp-pill ' + (STATUS_TONE[s] || 'gray') }, FRIENDLY_STATUS[s] || (s || '').replace(/_/g, ' '));
const ic = (name) => ({
  // bl_ui_0394 — five keys (support, user, idcard, pin, logout) were declared TWICE in this
  // map with different paths. JS keeps the LAST one, so the first of each pair was dead code
  // that silently swallowed any edit made to it. The dead halves are gone; every glyph on
  // screen is unchanged, because the surviving definition is the one that was already drawing.
  dash: 'M3 12l9-9 9 9M5 10v10h14V10',
  // Unique per-tab icons (owner: 'teeno takriban ek jaisi' — Loads/Trips/Fleet must be distinct):
  // Loads = freight package, Trips = navigation arrow (journey), Fleet = the truck itself.
  loads: 'M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16zM3.3 7l8.7 5 8.7-5M12 22V12',
  trips: 'M3 11l19-9-9 19-2-8-8-2z',
  truck: 'M3 7h13v10H3zM16 10h3l2 3v4h-5M6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z',
  finance: 'M12 1v22M5 5h11a3 3 0 010 6H8a3 3 0 000 6h11',
  docs: 'M6 2h9l5 5v15H6zM14 2v6h6', bell: 'M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0', shield: 'M12 2l8 3v6c0 5-3.4 8.4-8 11-4.6-2.6-8-6-8-11V5z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  sos: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  cog: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1', inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 6h13l3.5 6M2 12l3.5-6',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  alert: 'M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0zM12 9v4M12 17h.01',
  bank: 'M3 21h18M5 10h14M5 10l7-5 7 5M6 10v9M18 10v9M10 10v9M14 10v9',
  upload: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v13',
  building: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M15 9h.01M9 13h.01M15 13h.01',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  mail: 'M4 4h16v16H4zM4 6l8 6 8-6',
  receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  clipboard: 'M9 3h6v3H9zM7 4H5v18h14V4h-2M9 12h6M9 16h6',
  gps: 'M12 12a3 3 0 100-6 3 3 0 000 6zM5 5a9 9 0 000 14M19 5a9 9 0 010 14M8 8a5 5 0 000 8M16 8a5 5 0 010 8',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
  users: 'M17 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M17 3.1a4 4 0 010 7.8',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15',
  eye: 'M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7zM12 15a3 3 0 100-6 3 3 0 000 6',
  check: 'M20 6L9 17l-5-5',
  card: 'M2 5h20v14H2zM2 10h20',
  phone: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3 19.5 19.5 0 01-6-6A19.8 19.8 0 012 4.2 2 2 0 014 2h3a2 2 0 012 1.7c.1.9.3 1.8.6 2.6a2 2 0 01-.5 2.1L8 9.6a16 16 0 006 6l1.2-1.2a2 2 0 012.1-.5c.8.3 1.7.5 2.6.6A2 2 0 0122 16.9z',
  zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
  tools: 'M14.7 6.3a4 4 0 01-5 5L3 18l3 3 6.7-6.7a4 4 0 005-5l-2.1 2.1-2.9-.8-.8-2.9 2.1-2.1z',
  chart: 'M3 3v18h18M7 15l3-4 3 2 4-6',
  // bl_ui_0386 — these five were referenced by NAV/AGNAV but had no path, so they drew an
  // EMPTY <path> (a blank gap in the bar). The shared set app/shared/ui/icons.js has richer
  // versions; these are the portal-local equivalents, same 24-box stroke style.
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8M4.5 20.5a7.5 7.5 0 0115 0',
  idcard: 'M3 5h18v14H3zM8.5 12a2 2 0 100-4 2 2 0 000 4M5.5 16.5a3.2 3.2 0 016 0M14.5 9.5h4M14.5 13h4',
  support: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9',
  wallet: 'M3 7a2 2 0 012-2h12v4M3 7v10a2 2 0 002 2h14a2 2 0 002-2v-6a2 2 0 00-2-2H5a2 2 0 01-2-2M17 13h.01',
  tag: 'M12.6 2.6l8.8 8.8a2 2 0 010 2.8l-6.2 6.2a2 2 0 01-2.8 0L3.6 11.6V3.6a1 1 0 011-1zM8 8h.01',
  // bl_ui_0388 — four more names called by icon() with no path behind them, so they drew
  // nothing: Sign out, the numbered stop pins, every 'Post a load' / 'Create a key' /
  // 'Request a shipment' card head, and the shipper's My shipments card.
  logout: 'M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 17l-5-5 5-5M5 12h11',
  pin: 'M12 21s6.5-6 6.5-10.5a6.5 6.5 0 10-13 0C5.5 15 12 21 12 21zM12 12.6a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8',
  plus: 'M12 5v14M5 12h14',
  // Finance (11 Dec 2026): inbox and bell were asked for by name and drew an empty gap; same paths as the native app (cp.tsx)
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 6h13l3.5 6M2 12l3.5-6',
  bell: 'M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  download: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3',
  file: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h6M9 17h4',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-5M12 8h.01',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5V8zM3.3 7.8L12 13l8.7-5.2M12 22V13',
  chevR: 'M9 18l6-6-6-6',
  chevD: 'M6 9l6 6 6-6',
  x: 'M18 6L6 18M6 6l12 12',
  shield: 'M12 2l8 3v6c0 5-3.4 8.4-8 11-4.6-2.6-8-6-8-11V5z',
  nav: 'M3 11l19-9-9 19-2-8-8-2z',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z',
  ship: 'M4 7h16v13H4zM4 7l2-3h12l2 3M9.5 11h5',
  // the Dispatcher menu item called icon('handshake') with no path behind it and drew an empty gap (3 Dec 2026);
  // same glyph as app/shared/ui/icons.js.
  handshake: 'M11 17l2 2a2 2 0 0 0 3-3l-4-4M14 14l2.5 2.5a2 2 0 0 0 3-3L15 9l-2-2-3 1-3-1-5 5 3 3 2-2 3 3',
}[name] || '');
const icon = (name, size = 20) => h('span', { class: 'cp-ic', html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + ic(name) + '"/></svg>' });
// Official LoadBoot mark (the "L" + orange arrow), same as the marketing site.
// A7 live chat (owner decision 2026-07-02): WhatsApp deep-link. Set the business number
// in E.164 digits (e.g. '15551234567') — the chat button stays HIDDEN until it is set,
// so no fake/unreachable contact is ever shown.
// Carrier support WhatsApp. Digits only — wa.me rejects punctuation.
const WHATSAPP_NUMBER = '18153651168';
const LOGO_SVG = '<img src="/icon-512.png" width="34" height="34" alt="LoadBoot" style="border-radius:22%;display:block">';
const TAGLINE = 'The Operating System for Trucking';
const brandMark = (dark) => h('span', { class: 'cp-logo', html: '<img src="' + (dark ? '/logo-icon-dark.png' : '/icon-512.png') + '" width="34" height="34" alt="LoadBoot" style="display:block">' });

// horizontal/line-ish bar chart from [{label,value}]
function miniBars(data, opts = {}) {
  const d = data || []; const max = Math.max(1, ...d.map(p => Number(p.value) || 0));
  const W = 100, H = 40, n = d.length || 1, gap = 1.6, bw = (W - gap * (n - 1)) / n;
  let bars = '';
  d.forEach((p, i) => { const hh = (Number(p.value) || 0) / max * (H - 4); bars += '<rect x="' + (i * (bw + gap)).toFixed(2) + '" y="' + (H - hh).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + Math.max(hh, 0.8).toFixed(2) + '" rx="1" fill="url(#cpg)"/>'; });
  return h('div', { class: 'cp-chart', html: '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" width="100%" height="' + (opts.height || 64) + '"><defs><linearGradient id="cpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0883F7"/><stop offset="1" stop-color="#93c5fd" style="stop-color:var(--lbc-x-link,#93c5fd)"/></linearGradient></defs>' + bars + '</svg>' });
}
function donut(parts) {
  // parts: [{label,value,color}]
  const total = parts.reduce((a, p) => a + (Number(p.value) || 0), 0) || 1;
  let acc = 0; const R = 16, C = 2 * Math.PI * R; let segs = '';
  parts.forEach(p => { const frac = (Number(p.value) || 0) / total; const len = frac * C; segs += '<circle r="' + R + '" cx="21" cy="21" fill="none" style="stroke:' + p.color + '" stroke-width="6" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-acc).toFixed(2) + '" transform="rotate(-90 21 21)"/>'; acc += len; });
  return h('div', { class: 'cp-donut', html: '<svg viewBox="0 0 42 42" width="92" height="92">' + segs + '</svg>' });
}

/* ---------- auth screens ---------- */
function recoveryScreen() {
  const p1 = h('input', { class: 'cp-in', type: 'password', placeholder: 'New password (min 8 characters)' });
  const p2 = h('input', { class: 'cp-in', type: 'password', placeholder: 'Repeat new password' });
  const err = h('div', { class: 'cp-err' });
  const btn = h('button', { class: 'cp-btn cp-btn-lg', onClick: async () => {
    if ((p1.value || '').length < 8) { err.textContent = 'Password must be at least 8 characters.'; return; }
    if (p1.value !== p2.value) { err.textContent = 'Passwords do not match.'; return; }
    btn.disabled = true; btn.textContent = 'Saving…';
    try { const { error } = await updatePassword(p1.value); if (error) throw error;
      history.replaceState(null, '', location.pathname); boot(); }
    catch (e) { err.textContent = (e && e.message) || 'Could not update password.'; btn.disabled = false; btn.textContent = 'Set new password'; }
  } }, 'Set new password');
  mount(root, h('div', { class: 'cp-auth' }, h('div', { class: 'cp-auth-card' }, [
    h('div', { class: 'cp-auth-brand', style: 'display:flex;align-items:flex-start;gap:4px;margin-bottom:18px' }, [h('img', { src: '/logo-full.png', alt: 'LoadBoot', class: 'lb-logo-on-light', style: 'height:34px;width:auto' }), h('img', { src: '/logo-full-dark.png', alt: '', 'aria-hidden': 'true', class: 'lb-logo-on-dark', style: 'height:34px;width:auto' }), h('span', { style: "font-family:'Manrope',sans-serif;font-size:12px;font-weight:600;color:var(--lbc-x-warn,#FB923C);line-height:1;margin-top:7px" }, window.__LB_AGENT ? 'Dispatcher' : 'Carrier')]),
    h('h1', null, 'Set a new password'),
    h('p', { class: 'cp-auth-sub' }, 'You followed a reset link — choose a new password for your account.'),
    p1, p2, err, btn,
  ])));
  root.setAttribute('aria-busy', 'false');
}
function authScreen() {
  let signup = false;
  const email = h('input', { class: 'cp-in', type: 'email', placeholder: 'you@company.com', autocomplete: 'username' });
  const pass = h('input', { class: 'cp-in', type: 'password', placeholder: 'Password', autocomplete: 'current-password', style: 'margin:0;padding-right:46px' });
  const eye = h('button', { type: 'button', 'aria-label': 'Show password', style: 'position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:0;cursor:pointer;font-size:18px;opacity:.6', onClick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; eye.textContent = pass.type === 'password' ? '👁' : '🙈'; } }, [icon('eye',15), '']);
  const passWrap = h('div', { style: 'position:relative' }, [pass, eye]);
  const company = h('input', { class: 'cp-in', type: 'text', placeholder: 'Company / carrier name', autocomplete: 'organization' });
  const name = h('input', { class: 'cp-in', type: 'text', placeholder: 'Your full name', autocomplete: 'name' });
  const ccSel = h('select', { class: 'cp-in', style: 'width:112px;flex:none' }, CC_LIST.map(([n9, c9]) => h('option', { value: c9, title: n9 }, c9 + '  ' + n9.split(' ')[0])));
  ccSel.value = '+1';
  // bl_dial_0581: join the country select + typed number WITHOUT doubling the code.
  // "+1 +1 919…" / "+1 1919…" used to become "+11919…" (not a real number).
  const joinPhone = () => {
    const raw = phone.value.trim(); let d = raw.replace(/\D/g, ''); const cc = ccSel.value.replace(/\D/g, '');
    if (!d) return '';
    if (/^\s*(\+|00)/.test(raw)) { d = d.replace(/^00/, ''); return '+' + d; }      // typed a full international number
    if (cc === '1' && d.length === 11 && d[0] === '1') d = d.slice(1);               // US/CA: leading 1 typed again
    return '+' + cc + d;
  };
  const phone = h('input', { class: 'cp-in', type: 'tel', placeholder: 'Mobile number', autocomplete: 'tel' });
  // 10DLC / TCR: SMS consent is a SEPARATE, OPTIONAL, UNCHECKED box. The mobile number itself is used for
  // voice dispatch and is required; texting only ever happens if the carrier ticks this box themselves.
  const smsOk = h('input', { type: 'checkbox', style: 'margin:2px 0 0;flex:none;width:16px;height:16px;accent-color:#0883F7' });
  const extra = h('div', { style: 'display:none' }, [h('label', { class: 'cp-lbl' }, window.__LB_AGENT ? 'Agency / company (optional)' : 'Company'), company, h('label', { class: 'cp-lbl' }, 'Your name'), name, h('label', { class: 'cp-lbl' }, 'Mobile number'), h('div', { style: 'display:flex;gap:8px' }, [ccSel, phone]),
    // 10DLC opt-in: an OPTIONAL, unchecked checkbox sits next to the disclosure (Telnyx/TCR requirement).
    // Leaving it unticked does not block account creation and we never text that number.
    h('label', { style: 'display:flex;gap:9px;align-items:flex-start;margin:9px 0 0;cursor:pointer' }, [smsOk,
      h('span', { style: 'font-size:11.5px;line-height:1.45;opacity:.8' }, ['Optional \u2014 tick to agree to receive text messages from LoadBoot at the mobile number above about your loads and account (dispatch updates, check calls, paperwork requests). Consent is not a condition of creating an account or of purchasing anything. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help. See our ', h('a', { href: '/terms.html#s11', target: '_blank', rel: 'noopener' }, 'Terms'), ' and ', h('a', { href: '/privacy.html#sms', target: '_blank', rel: 'noopener' }, 'Privacy Policy'), '.'])])]);
  const err = h('div', { class: 'cp-err' });
  // premium pass (7 Dec 2026, same as the native app): an account whose email is not confirmed yet gets a card that
  // says what to do and can send the link again, instead of the bare "Email not confirmed". Same card after sign-up.
  // conf = { email, fresh (a brand-new account), state: idle|busy|sent, wait (seconds until "send again" is allowed), err }
  const confBox = h('div', { class: 'cp-pa-conf', role: 'alert', style: 'display:none' });
  let conf = null, confTick = null;
  const PA_IC = (d, sw) => '<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const PA_MAIL = PA_IC('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'), PA_CHECK = PA_IC('<path d="M20 6 9 17l-5-5"/>', 2.8), PA_SEND = PA_IC('<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>');
  // the link is emailed again through the same Supabase call the driver-invite page uses (kept here, not imported from
  // session.js, so an older cached session.js can never break this page's imports)
  const resendConfirm = async (em9) => { const { getClient } = await import('../shared/supabaseClient.js'); const sb9 = await getClient(); const { error } = await sb9.auth.resend({ type: 'signup', email: String(em9 || '').trim().toLowerCase() }); return error ? (error.message || 'failed') : null; };
  const paintConf = () => {
    if (!conf) { confBox.style.display = 'none'; err.style.display = ''; mount(confBox, []); return; }
    err.style.display = 'none'; confBox.style.display = '';
    const busy9 = conf.state === 'busy', hold9 = conf.wait > 0;
    mount(confBox, [
      h('div', { class: 'cp-pa-conf-h' }, [h('span', { class: 'cp-pa-conf-ic', html: PA_MAIL }), h('div', null, [h('div', { class: 'cp-pa-eyebrow' }, conf.fresh ? 'ACCOUNT CREATED' : 'ONE STEP LEFT'), h('div', { class: 'cp-pa-conf-t' }, 'Confirm your email to sign in')])]),
      h('p', { class: 'cp-pa-conf-p' }, ['We sent a confirmation link to ', h('b', null, conf.email), '. Open that email and tap the link, then sign in here.']),
      ...['Check your inbox — and the Spam or Junk folder.', 'The email comes from LoadBoot. It can take a minute or two.', 'Open the link, then come back to this page and sign in.'].map((t9) => h('div', { class: 'cp-pa-tip' }, [h('span', { class: 'cp-pa-tip-ic', html: PA_CHECK }), h('span', null, t9)])),
      conf.state === 'sent' ? h('div', { class: 'cp-pa-note ok' }, '✓ Sent again to ' + conf.email) : conf.err ? h('div', { class: 'cp-pa-note warn' }, conf.err) : null,
      h('button', { type: 'button', class: 'cp-btn cp-pa-send', disabled: busy9 || hold9, onClick: sendAgain }, [h('span', { class: 'cp-pa-send-ic', html: PA_SEND }), busy9 ? 'Sending…' : hold9 ? 'Send again in ' + conf.wait + ' s' : 'Send confirmation link again']),
      h('p', { class: 'cp-pa-wrong' }, ['Wrong address? ', h('a', { onClick: () => setMode(true) }, 'Create the account again'), ' with the right one.']),
    ]);
  };
  // "Send again" is held for 60 s after each send (Supabase refuses a second one inside a minute)
  const setConf = (c9) => {
    conf = c9; if (confTick) { clearInterval(confTick); confTick = null; }
    if (conf && conf.wait > 0) confTick = setInterval(() => {
      if (!conf || !document.body.contains(confBox)) { clearInterval(confTick); confTick = null; return; }
      conf.wait -= 1; if (conf.wait <= 0) { conf.wait = 0; clearInterval(confTick); confTick = null; }
      paintConf();
    }, 1000);
    paintConf();
  };
  async function sendAgain() {
    if (!conf || conf.state === 'busy' || conf.wait > 0) return;
    const em9 = conf.email;
    setConf(Object.assign({}, conf, { state: 'busy', err: null }));
    const e9 = await resendConfirm(em9).catch((x9) => (x9 && x9.message) || 'failed');
    const slow9 = !!e9 && /rate|security purposes|seconds|too many/i.test(e9);
    if (conf && conf.email === em9) setConf(Object.assign({}, conf, { state: e9 ? 'idle' : 'sent', wait: e9 && !slow9 ? 0 : 60, err: !e9 ? null : slow9 ? 'We just sent one. Give it a minute to arrive, then you can send another.' : 'We could not send it just now. Check your connection and try again.' }));
  }
  // bl_drv_0344f: the same login serves drivers (invited by a carrier, role=driver). A driver arrives with ?role=driver
  // (Driver App links, welcome email, sign-out) or with the hint we store once they have joined. In driver mode the
  // screen says Driver, explains the invite rule, and hides "Create an account" — a driver must never mint a carrier org.
  const _roleHint = (function () { try { return localStorage.getItem('lb_role_hint') || ''; } catch (_) { return ''; } })();
  let ROLE = window.__LB_AGENT ? 'carrier' : (/[?&#]role=driver\b|#driver\b/.test(location.href) ? 'driver' : /[?&#]role=oo\b/.test(location.href) ? 'oo' : (_roleHint === 'driver' || _roleHint === 'oo') ? _roleHint : 'carrier');
  let DRVH = ROLE === 'driver';
  const ROLE_COPY = {
    carrier: 'Sign in to your carrier portal.',
    driver: 'Driver sign-in — use the email and password you set when your carrier invited you.',
    oo: 'Owner-operator — sign in with your carrier login. It already covers the driving side (trips, GPS check-in, POD); never create a separate driver account for yourself.',
  };
  let AGINTENT = (function () { try { return localStorage.getItem('lb_join') || ''; } catch (_) { return ''; } })();
  const _agFresh = /[?&]join=(dispatcher|referral|both)\b/.test(location.search);
  const descr = h('span', { style: "font-family:'Manrope',sans-serif;font-size:12px;font-weight:600;color:var(--lbc-x-warn,#FB923C);line-height:1;margin-top:7px" }, window.__LB_AGENT ? (AGINTENT === 'referral' ? 'Referral Partner' : AGINTENT === 'dispatcher' ? 'Dispatcher' : 'Partner portal') : ROLE === 'driver' ? 'Driver' : ROLE === 'oo' ? 'Owner-operator' : 'Carrier');
  const _urlRole = /[?&#]role=(driver|oo|carrier)\b/.exec(location.href);
  // bl_agent_0402 — AGENT PORTAL TRACK: one login, one explicit choice. 'dispatcher' = apply for the
  // salaried/commission dispatcher role; 'referral' = the 1% Referral Partner program. The choice
  // rides along on signup (intent) so the server creates ONLY that track — no more auto-created
  // referral rows for dispatcher applicants. ?join=… from careers / agents.html pre-selects it.
  let roleChosen = window.__LB_AGENT ? !!AGINTENT : (!!_urlRole || /#signup\b/.test(location.hash));
  const chooser = h('div', { class: 'cp-rolechoose' });
  const changeRole = h('button', { type: 'button', class: 'cp-rolechange' }, window.__LB_AGENT ? '‹ Change track' : '‹ Change role');
  const title = h('h1', null, 'Welcome back');
  const AG_COPY = {
    dispatcher: ['Apply as a LoadBoot Dispatcher', 'Create your account, then apply to dispatch for US carriers — commission trial first, then a written package.', 'Sign in to your dispatcher portal — your application, assigned carriers and loads.'],
    both: ['Join as a Dispatcher + Referral Partner', 'Create your account — apply to dispatch for US carriers AND get your personal 1% referral link. Both on one login.', 'Sign in to your LoadBoot partner portal — dispatching and referrals on one account.'],
    referral: ['Join as a Referral Partner', 'Create your account and get your personal link — earn 1% of every delivered load from the carriers, brokers and shippers you bring in. Forever.', 'Sign in to your Referral Partner portal — your link, referrals and earnings.'],
    '': ['Create your account', 'Pick a track above first.', 'Sign in to your LoadBoot partner portal — dispatchers and referral partners.'],
  };
  const sub = h('p', { class: 'cp-auth-sub' }, window.__LB_AGENT ? AG_COPY[AGINTENT][2] : ROLE_COPY[ROLE]);
  const btn = h('button', { class: 'cp-btn cp-btn-lg' }, 'Sign in');
  const toggle = h('p', { class: 'cp-auth-toggle' });
  const forgot = h('p', { class: 'cp-auth-toggle', style: 'margin-top:8px' },
    h('a', { onClick: async () => {
      const em = email.value.trim();
      if (!em) { err.textContent = 'Enter your email above first, then tap Forgot password.'; return; }
      err.textContent = ''; err.className = 'cp-err';
      try { const { error } = await resetPassword(em); if (error) throw error;
        err.className = 'cp-err ok'; err.textContent = '✓ Reset link sent to ' + em + ' — check your inbox (and spam).'; }
      catch (e) { err.textContent = (e && e.message) || 'Could not send reset link.'; }
    } }, 'Forgot password?'));
  // System back while in create-account mode returns to sign-in (instead of
  // leaving the page) — same layer mechanism the modals use.
  let sgOn = false;
  const sgGuard = () => { sgOn = false; if (document.body.contains(email)) setMode(false); };
  const setMode = (s) => {
    signup = s;
    if (s && !sgOn) { sgOn = true; pushLayer(sgGuard); }
    else if (!s && sgOn) { sgOn = false; popLayer(sgGuard); }
    const AG = !!window.__LB_AGENT;
    const agc = AG_COPY[AGINTENT] || AG_COPY[''];
    title.textContent = s ? (AG ? agc[0] : 'Create your account') : 'Welcome back';
    sub.textContent = s ? (AG ? agc[1] : 'Set up your carrier profile — it’s free.')
                        : (AG ? agc[2] : ROLE_COPY[ROLE]);
    extra.style.display = s ? 'block' : 'none';
    btn.textContent = s ? 'Create account' : 'Sign in';
    err.textContent = ''; err.className = 'cp-err'; setConf(null);
    mount(toggle, s ? [document.createTextNode('Already have an account? '), h('a', { onClick: () => setMode(false) }, 'Sign in')]
      : DRVH ? [document.createTextNode('New driver? Your carrier invites you from their Fleet page — the invite email sets up your login. Not a driver? Pick your role above.')]
      : [document.createTextNode(AG ? 'New here? ' : 'New carrier? '), h('a', { onClick: () => setMode(true) }, AG ? 'Create your account' : 'Create an account')]);
  };
  // bl_drv_0344f: explicit role picker — Carrier owner / Driver / I own & drive. The choice is remembered per device.
  const ROLES = [
    ['carrier', 'Carrier owner', 'Run the company — loads, trips, fleet, documents & finance', 'rgba(252,83,5,.16)', '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FC5305" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/></svg>'],
    ['driver', 'Driver', 'Invited by a carrier — your loads, GPS check-in, POD', 'rgba(8,131,247,.16)', '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" style="stroke:var(--lbc-x-link,#60a5fa)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.6-1.6 1.7-2.3 3-2.3s2.4.7 3 2.3M14 10h4M14 13h4"/></svg>'],
    ['oo', 'I own & drive', 'Owner-operator — same carrier login, no separate driver account needed', 'rgba(34,197,94,.14)', '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4ade80" style="stroke:var(--lbc-x-ok,#4ade80)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M4 14l5.8-1.5M20 14l-5.8-1.5"/></svg>'],
  ];
  const AGROLES = [
    ['dispatcher', 'Work as a Dispatcher', 'Book loads for US carriers under LoadBoot — commission trial, then a written package. Own load-board access required.', 'rgba(8,131,247,.16)', '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" style="stroke:var(--lbc-x-link,#60a5fa)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 9h5M7 12h8"/></svg>'],
    ['referral', 'Earn 1% as a Referral Partner', 'Share your link. Every carrier, broker or shipper you bring in pays you 1% of every delivered load — for as long as they move freight.', 'rgba(252,83,5,.16)', '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FC5305" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h7l-1 8 10-12h-7z"/></svg>'],
    ['both', 'Do both — Dispatch & refer', 'Apply as a dispatcher AND get your personal 1% referral link — two ways to earn, one login.', 'rgba(34,197,94,.14)', '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4ade80" style="stroke:var(--lbc-x-ok,#4ade80)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M12 4v16"/><circle cx="12" cy="12" r="9"/></svg>'],
  ];
  const showStep = () => { if (!chooser) return; chooser.style.display = roleChosen ? 'none' : ''; formWrap.style.display = roleChosen ? '' : 'none'; descr.style.visibility = roleChosen ? '' : 'hidden'; };
  const paintRoles = () => { if (!chooser) return; const AG9 = !!window.__LB_AGENT; mount(chooser, [
    h('h1', null, AG9 ? 'Welcome to LoadBoot' : 'Sign in'), h('p', { class: 'cp-auth-sub' }, AG9 ? 'What brings you here? One account — you can add the other track any time.' : 'Who are you signing in as?'),
    ...(AG9 ? AGROLES : ROLES).map(([k, l, s, bg, svg]) => h('button', { type: 'button', class: 'cp-rolecard' + (_roleHint === k ? ' last' : ''), onClick: () => setRole(k) }, [
      h('span', { class: 'ic', style: 'background:' + bg, html: svg }), h('span', { class: 'tx' }, [h('b', null, l), h('span', null, s)]), (!AG9 && _roleHint === k) ? h('em', null, 'Last time') : null, h('span', { class: 'chev', html: '›' }),
    ].filter(Boolean))),
    null,  // bl_agent_0405: no sign-in until a track is chosen — the account is locked to that track
  ].filter(Boolean)); };
  const setRole = (k) => {
    if (window.__LB_AGENT) {
      AGINTENT = k; roleChosen = true; try { localStorage.setItem('lb_join', k); } catch (_) {}
      descr.textContent = k === 'referral' ? 'Referral Partner' : k === 'both' ? 'Dispatcher · Partner' : 'Dispatcher';
      setMode(true); showStep(); try { name.focus({ preventScroll: true }); } catch (_) {}
      return;
    }
    ROLE = k; DRVH = k === 'driver'; roleChosen = true;
    try { localStorage.setItem('lb_role_hint', k); } catch (_) {}
    descr.textContent = k === 'driver' ? 'Driver' : k === 'oo' ? 'Owner-operator' : 'Carrier';
    setMode(false); showStep(); try { email.focus({ preventScroll: true }); } catch (_) {}
  };
  btn.onclick = async () => {
    err.textContent = ''; err.className = 'cp-err'; setConf(null);
    const em = email.value.trim(), pw = pass.value;
    if (!em || !pw) { err.textContent = 'Enter your email and password.'; return; }
    if (signup && !name.value.trim()) { err.textContent = 'Enter your name.'; return; }
    if (signup && !window.__LB_AGENT && !company.value.trim()) { err.textContent = 'Enter your company.'; return; }
    if (signup && phone.value.replace(/\D/g, '').length < 7) { err.textContent = 'Enter a valid mobile number.'; return; }
    btn.disabled = true; btn.textContent = signup ? 'Creating…' : 'Signing in…';
    try {
      if (signup) {
        const { data, error } = await signUp(em, pw, Object.assign({ company: company.value.trim(), name: name.value.trim(), phone: joinPhone(), sms_consent: !!smsOk.checked, sms_consent_at: (smsOk.checked ? new Date().toISOString() : null), sms_consent_source: 'carrier_portal_signup_checkbox' }, window.__LB_AGENT ? { role: 'agent', intent: (AGINTENT || null), ref: (function () { try { return localStorage.getItem('lb_ref') || null; } catch (_) { return null; } })() } : { ref: (function () { try { return localStorage.getItem('lb_ref') || null; } catch (_) { return null; } })() }));
        if (error) throw error;
        // Supabase returns success with an empty identities array when the address is
        // already registered — it will not error, and no email is sent. Without this the
        // user is told a confirmation link is on the way and waits for mail that never comes.
        if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setMode(false);
          err.className = 'cp-err';
          err.textContent = 'That email already has a LoadBoot account. Sign in below — or tap “Forgot password?” if you do not remember it.';
          btn.disabled = false;
          return;
        }
        if (!data || !data.session) { setMode(false); setConf({ email: em, fresh: true, state: 'idle', wait: 60 }); btn.disabled = false; return; }
        // bl_disp_0610: the old Supabase-Auth SMS code (window.prompt) is gone - it never had a provider. Dispatchers
        // verify their number by a WhatsApp code in the application form; carriers by the voice-code card (bl_onb_0490).
        boot(); return;
      }
      // bl_ux_0606: never hang on "Signing in…" — 30s ceiling, then a plain sentence.
      const { error } = await Promise.race([signInWithPassword(em, pw), new Promise((_, rej) => setTimeout(() => rej(new Error('__lb_slow__')), 30000))]); if (error) throw error; boot(); return;
    } catch (e) {
      // bl_ux_0606: a slow or unreachable server used to leave a blank error ("{}", "Failed to fetch", empty).
      const raw9 = String((e && e.message) || '').trim();
      if (/not confirmed/i.test(raw9)) { setConf({ email: em, fresh: false, state: 'idle', wait: 0 }); btn.disabled = false; btn.textContent = signup ? 'Create account' : 'Sign in'; return; }
      const net9 = !raw9 || raw9 === '{}' || raw9 === '__lb_slow__' || /failed to fetch|networkerror|load failed|fetch|timeout|timed out|50[234]|gateway/i.test(raw9);
      err.textContent = net9 ? 'We could not reach LoadBoot just now. Your password was not rejected — please wait a minute and try again.' : raw9;
      btn.disabled = false; btn.textContent = signup ? 'Create account' : 'Sign in';
    }
  };
  const AGENT_BRAND = '<svg viewBox="0 0 300 74" style="width:100%;max-width:300px;overflow:visible" aria-hidden="true">'
    + '<line x1="30" y1="37" x2="270" y2="37" stroke="rgba(148,163,184,.3)" stroke-width="2.5" stroke-dasharray="1 8" stroke-linecap="round"/>'
    + '<circle cx="30" cy="37" r="15" fill="rgba(8,131,247,.15)" stroke="#0883F7" stroke-width="2.5"/><text x="30" y="42" font-size="13" text-anchor="middle">🏢</text>'
    + '<circle cx="150" cy="37" r="17" fill="rgba(252,83,5,.15)" stroke="#FC5305" stroke-width="2.5"/><text x="150" y="42" font-size="13" text-anchor="middle">⚡</text>'
    + '<circle cx="270" cy="37" r="15" fill="rgba(34,197,94,.12)" stroke="#16a34a" stroke-width="2.5"/><text x="270" y="42" font-size="13" text-anchor="middle">🚛</text>'
    + '<text x="150" y="70" font-size="11" font-weight="700" fill="#64748B" text-anchor="middle" font-family="Manrope,sans-serif">your carrier · LoadBoot dispatcher · verified brokers</text></svg>'
    + '<div style="margin-top:18px;font-size:25px;font-weight:800;color:var(--lbc-x-ink,#fff);line-height:1.22;letter-spacing:-.02em">Dispatch for US carriers.<br>The software does the ops.<br><span style="color:var(--lbc-x-ok,#4ade80)">Earn a salary + bonus.</span></div>'
    + '<div class="cpx-mockstack">'
    +   '<div class="cpx-mockcard"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:16px">🚛 Ironhide Freight <span style="font-weight:600;color:#64748b;font-size:12px">— your carrier</span></b><span class="cpx-mockchip green">assigned ✓</span></div>'
    +     '<div class="cpx-mockroute"><span class="d o"></span>booked: Dallas, TX → Atlanta, GA · $2,850</div></div>'
    +   '<div class="cpx-mockcard"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:16px">📦 6 trucks loaded <span style="font-weight:600;color:#64748b;font-size:12px">— on-time 98%</span></b><span class="cpx-mockchip green">booked ★</span></div>'
    +     '<div class="cpx-mockroute"><span class="d g"></span>delivered · GPS-verified POD</div></div>'
    +   '<div class="cpx-mocktoast ok">💰 salary + per-truck + performance bonus</div>'
    + '</div>'
    + '<div style="display:flex;align-items:center;gap:10px;margin-top:22px;flex-wrap:wrap">'
    +   '<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:var(--lbc-x-ink2,#cdd7ea)"><i style="width:20px;height:20px;border-radius:50%;background:rgba(8,131,247,.18);color:var(--lbc-x-link,#3b9dff);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:800">1</i>Create your account</span>'
    +   '<span style="color:#3b4f75;font-weight:800">›</span>'
    +   '<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:var(--lbc-x-ink2,#cdd7ea)"><i style="width:20px;height:20px;border-radius:50%;background:rgba(8,131,247,.18);color:var(--lbc-x-link,#3b9dff);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:800">2</i>Apply as a dispatcher</span>'
    +   '<span style="color:#3b4f75;font-weight:800">›</span>'
    +   '<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:var(--lbc-x-ink2,#cdd7ea)"><i style="width:20px;height:20px;border-radius:50%;background:rgba(52,211,153,.16);color:var(--lbc-x-ok,#34d399);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:800">3</i>Get hired &amp; assigned</span>'
    + '</div>'
    + '<div style="margin-top:12px;font-size:12px;font-weight:600;color:var(--lbc-x-ink3,#8ea2c3);letter-spacing:.01em">Salaried &nbsp;·&nbsp; per-truck &nbsp;·&nbsp; performance bonus &nbsp;·&nbsp; or refer &amp; earn 1%</div>'
    + '<div style="margin-top:20px;color:var(--lbc-x-ink3,#94a3b8);font-weight:500;font-size:13px;letter-spacing:.02em">The Operating System for Trucking</div>';
  const formWrap = h('div', null, [changeRole, title, sub, h('label', { class: 'cp-lbl' }, 'Email'), email, h('label', { class: 'cp-lbl' }, 'Password'), passWrap, extra, err, confBox, btn, toggle, forgot,
    h('div', { class: 'cp-staff' }, [document.createTextNode('Staff member? '), h('a', { href: '/app/command-center/' }, 'Open the Command Center →')])].filter(Boolean));
  if (changeRole) changeRole.onclick = () => { roleChosen = false; paintRoles(); showStep(); };
  paintRoles(); showStep();
  if (window.__LB_AGENT && _agFresh && AGINTENT) setMode(true);  // straight from careers / agents.html → create-account form
  const brandPanel = window.__LB_AGENT ? h('div', { class: 'cpx-auth-brand', html: AGENT_BRAND }) : h('div', { class: 'cpx-auth-brand', html:
    '<svg viewBox="0 0 300 90" style="width:100%;max-width:300px;overflow:visible" aria-hidden="true">'
    + '<path d="M8 74 C 80 74, 90 18, 170 18 S 282 52, 292 30" fill="none" stroke="rgba(148,163,184,.35)" stroke-width="2.5" stroke-dasharray="1 9" stroke-linecap="round"/>'
    + '<circle cx="8" cy="74" r="6" fill="none" stroke="#0883F7" stroke-width="3.5"/>'
    + '<circle cx="292" cy="30" r="6" fill="none" stroke="#16a34a" stroke-width="3.5"/>'
    + '<text x="150" y="82" font-size="11" font-weight="700" fill="#64748B" text-anchor="middle" font-family="Manrope,sans-serif">781 mi · booked in one tap</text></svg>'
    + '<div style="margin-top:18px;font-size:25px;font-weight:800;color:var(--lbc-x-ink,#fff);line-height:1.22;letter-spacing:-.02em">Higher-paying loads.<br>Paperwork that handles itself.</div>'
    + '<div class="cpx-mockstack">'
    +   '<div class="cpx-mockcard">'
    +     '<div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:19px">$2,850</b><span class="cpx-mockchip green">≈ +$540 profit</span></div>'
    +     '<div class="cpx-mockroute"><span class="d o"></span>Dallas, TX</div>'
    +     '<div class="cpx-mockroute"><span class="d g"></span>Atlanta, GA <span style="color:var(--lbc-x-ink3,#94a3b8);font-weight:500">· 781 mi · $3.65/mi</span></div>'
    +   '</div>'
    +   '<div class="cpx-mocktoast">📍 Arrived 14:02 — detention clock running</div>'
    +   '<div class="cpx-mocktoast ok">✓ POD approved — invoice ready</div>'
    + '</div>'
    + '<div style="display:flex;align-items:center;gap:10px;margin-top:22px;flex-wrap:wrap">'
    +   '<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:var(--lbc-x-ink2,#cdd7ea)"><i style="width:20px;height:20px;border-radius:50%;background:rgba(8,131,247,.18);color:var(--lbc-x-link,#3b9dff);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:800">1</i>Create your profile</span>'
    +   '<span style="color:#3b4f75;font-weight:800">›</span>'
    +   '<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:var(--lbc-x-ink2,#cdd7ea)"><i style="width:20px;height:20px;border-radius:50%;background:rgba(8,131,247,.18);color:var(--lbc-x-link,#3b9dff);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:800">2</i>Get FMCSA-verified</span>'
    +   '<span style="color:#3b4f75;font-weight:800">›</span>'
    +   '<span style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;color:var(--lbc-x-ink2,#cdd7ea)"><i style="width:20px;height:20px;border-radius:50%;background:rgba(52,211,153,.16);color:var(--lbc-x-ok,#34d399);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11px;font-weight:800">3</i>Start receiving broker loads</span>'
    + '</div>'
    + '<div style="margin-top:12px;font-size:12px;font-weight:600;color:var(--lbc-x-ink3,#8ea2c3);letter-spacing:.01em">No forced dispatch &nbsp;·&nbsp; No contracts &nbsp;·&nbsp; You approve every load</div>'
    + '<div style="margin-top:20px;color:var(--lbc-x-ink3,#94a3b8);font-weight:500;font-size:13px;letter-spacing:.02em">The Operating System for Trucking</div>' });
  mount(root, h('div', { class: 'cp-auth' }, [
    h('div', { class: 'cpx-auth-split' }, [brandPanel,
    h('div', { class: 'cp-auth-card' }, [
      h('a', { href: '/app/?choose=1', style: 'display:inline-flex;align-items:center;gap:6px;color:var(--lbc-x-ink3,#8ea2c3);font-weight:700;font-size:.82rem;text-decoration:none;margin:-4px 0 12px;padding:4px 0', html: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M19 12H5M11 18l-6-6 6-6"/></svg><span>All portals</span>' }),
      h('div', { class: 'cp-auth-brand', style: 'display:flex;align-items:flex-start;gap:4px;margin-bottom:18px' }, [h('img', { src: '/logo-full.png', alt: 'LoadBoot', class: 'lb-logo-on-light', style: 'height:34px;width:auto' }), h('img', { src: '/logo-full-dark.png', alt: '', 'aria-hidden': 'true', class: 'lb-logo-on-dark', style: 'height:34px;width:auto' }), descr]),
      chooser,
      formWrap,
    ]),
    ]),
  ]));
  // Deep link: /app/carrier/#signup (and /app/agent/#signup) opens straight in
  // create-account mode — used by the in-app signup page so new users sign
  // up INSIDE the app instead of being bounced to the marketing site.
  // bl_agent_0402: ?join=dispatcher|referral also lands in create-account mode (this line used to undo line ~719).
  setMode(location.hash === '#signup' || !!(window.__LB_AGENT && _agFresh && AGINTENT));
  if (location.hash === '#signup') { try { history.replaceState(null, '', location.pathname); } catch (_) {} }
  root.setAttribute('aria-busy', 'false');
}

/* ---------- referral panel helpers (shared: carrier Account card + affiliate partner view) ---------- */
function buildReferralStats(r) {
  const money2 = (v) => '$' + Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
  const copyBtn = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
    try { const _ct427 = ev.currentTarget; await navigator.clipboard.writeText(r.link); _ct427.textContent = 'Copied ✓'; } catch (_) { alert(r.link); }
  } }, 'Copy my link');
  return h('div', null, [
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Your code'), h('b', null, r.code)]),
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Unique link'), h('span', { class: 'cp-row-s', style: 'word-break:break-all' }, r.link)]),
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Referrals'), h('span', null, String(r.referrals || 0))]),
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Accrued (15-day hold)'), h('span', null, money2(r.accrued))]),
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Payable'), h('b', { style: 'color:var(--lb-green)' }, money2(r.payable))]),
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Paid out'), h('span', null, money2(r.paid))]),
    h('div', { style: 'margin-top:8px' }, copyBtn),
  ]);
}
function referralPayoutUI(wrap, r) {
  const hist = h('div');
  const reqBtn = h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => {
    const bank = h('input', { class: 'cp-in', placeholder: 'Bank name' });
    const title = h('input', { class: 'cp-in', placeholder: 'Account title (must match your name / company)' });
    const acct = h('input', { class: 'cp-in', placeholder: 'Account number / IBAN' });
    const err = h('div', { class: 'cp-err' });
    const close = openModal('Request payout', [
      h('p', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'Your full payable balance is requested at once. A person reviews every payout; money is sent through our normal payment rail to this account — nothing moves automatically.'),
      bank, title, acct, err,
      h('button', { class: 'cp-btn', style: 'margin-top:10px', onClick: async (ev) => {
        err.textContent = ''; ev.currentTarget.disabled = true;
        try {
          await referralRequestPayout({ bank_name: bank.value.trim(), account_title: title.value.trim(), account_number: acct.value.trim() });
          close(); loadHist();
        } catch (e) { ev.currentTarget.disabled = false; err.textContent = (e && e.message) || 'Could not request.'; }
      } }, 'Request payout'),
    ]);
  } }, 'Request payout');
  mount(wrap, [
    (Number(r.payable) > 0 ? reqBtn : h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'Payout requests unlock once you have a payable balance (commissions clear a 15-day hold first).')),
    h('div', { class: 'cp-row-t', style: 'margin-top:12px' }, 'Payout requests'),
    hist,
  ]);
  async function loadHist() {
    mount(hist, h('div', { class: 'cp-muted' }, 'Loading…'));
    let rows; try { rows = await myPayoutRequests(); } catch (_) { mount(hist, h('div', { class: 'cp-muted' }, 'Could not load.')); return; }
    mount(hist, (rows && rows.length) ? h('div', null, rows.map(p => h('div', { class: 'cp-row' }, [
      h('div', null, [
        h('div', { class: 'cp-row-t' }, '$' + Number(p.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })),
        h('div', { class: 'cp-row-s' }, (p.bank_name || '') + ' ···' + (p.account_last4 || '') + ' · ' + new Date(p.requested_at).toLocaleDateString() + (p.note ? ' · ' + p.note : '')),
      ]),
      pill(p.status),
    ]))) : h('div', { class: 'cp-muted' }, 'No payout requests yet.'));
  }
  loadHist();
}

// ---------- AGENT PORTAL — its own organized shell (sidebar nav + header + pages) ----------
async function agentPortal(user) {
  // agent recruited by another agent: claim the upline from the stored ?ref code (levels 2–5)
  try { const up9 = localStorage.getItem('lb_ref'); if (up9) { await agentClaimUpline(up9); localStorage.removeItem('lb_ref'); } } catch (_) {}
  let feed = null; try { feed = await agentFeed(); } catch (_) {}
  if (!feed || typeof feed !== 'object') feed = {};
  let r0 = null; try { r0 = await myReferral(); } catch (_) {}
  if (!feed || !feed.has_code) { notCarrier(); return; }
  const money9 = (v) => '$' + Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // ux-audit A4: "Jul 18, 6:16 AM" instead of "7/18/2026, 6:16:30 AM" (year only when it is not this year)
  const fmtWhen9 = (v) => { const d = new Date(v); if (isNaN(d)) return ''; const o = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; return d.toLocaleString(undefined, o); };
  // Phone camera photos are 5-15MB and blow past the storage bucket's object-size limit
  // ("The object exceeded the maximum allowed size"). Shrink large images client-side
  // (max 1800px, JPEG q0.82) before upload — invisible to the user, PDFs pass through.
  const lbShrink9 = (f9) => new Promise((res9) => {
    try {
      if (!f9 || !/^image\//.test(f9.type || '') || f9.size < 1200000) { res9(f9); return; }
      const url9 = URL.createObjectURL(f9); const im9 = new Image();
      im9.onload = () => {
        try {
          const mx9 = 1800; const sc9 = Math.min(1, mx9 / Math.max(im9.width, im9.height));
          const cv9 = document.createElement('canvas');
          cv9.width = Math.round(im9.width * sc9); cv9.height = Math.round(im9.height * sc9);
          cv9.getContext('2d').drawImage(im9, 0, 0, cv9.width, cv9.height);
          cv9.toBlob((b9) => { URL.revokeObjectURL(url9);
            if (b9 && b9.size < f9.size) res9(new File([b9], (f9.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }));
            else res9(f9);
          }, 'image/jpeg', 0.82);
        } catch (_) { URL.revokeObjectURL(url9); res9(f9); }
      };
      im9.onerror = () => { URL.revokeObjectURL(url9); res9(f9); };
      im9.src = url9;
    } catch (_) { res9(f9); }
  });
  let ob = null; try { ob = await agentOnboardingStatus(); } catch (_) {}
  const obProfile = (ob && ob.profile) || null;
  const obStatus = (obProfile && obProfile.status) || 'draft';
  const isVerified = obStatus === 'approved'; // profile approval is the ONLY verification truth (legacy referrer flags don't count)
  // bl_agent_0402 — TRACKS. optedIn = chose the referral program (row has opted_in_at); the
  // dispatcher track = has an application or said so at signup. Referral tabs exist only for
  // people who opted in; the dashboard is whichever home fits; nobody sees a track they never chose.
  // bl_agent_0405 — LOCK: an account with no recorded track (pre-0402 signups) takes the track it
  // picked at sign-in; if its data already spans both tracks, it is 'both'. Written once via
  // agent_set_intent (which also opts the referral row in); CC shows the same value.
  if (feed && !feed.intent) {
    let pick9 = ''; try { pick9 = localStorage.getItem('lb_join') || ''; } catch (_) {}
    if (pick9 && pick9 !== 'dispatcher' && pick9 !== 'referral' && pick9 !== 'both') pick9 = '';
    if (feed.has_dispatcher && feed.opted_in) pick9 = 'both';
    else if (pick9 === 'dispatcher' && feed.opted_in) pick9 = 'both';
    else if (pick9 === 'referral' && feed.has_dispatcher) pick9 = 'both';
    if (pick9) { try { await agentSetIntent(pick9); const f9 = await agentFeed(); if (f9 && typeof f9 === 'object') Object.assign(feed, f9); } catch (_) {} }
  }
  const optedIn = !!feed.opted_in;
  const hasDisp = !!feed.has_dispatcher;
  const intent9 = feed.intent || '';
  const refOnly = optedIn && !hasDisp && intent9 !== 'dispatcher' && intent9 !== 'both';
  const noTrack = !optedIn && !hasDisp && !intent9;
  const trackLabel9 = refOnly ? 'Referral Partner' : noTrack ? 'Partner portal' : (optedIn ? 'Dispatcher · Partner' : 'Dispatcher');
  const AGNAV_ALL = [['dashboard', 'Dashboard', 'dash'], ['referral', 'Referral (1%)', 'zap'], ['chain', 'My Referrals', 'users'], ['earnings', 'Earnings', 'finance'], ['payouts', 'Payouts', 'wallet'], ['verify', 'Verification', 'shield'], ['settings', 'Settings', 'cog']];
  const AGNAV = optedIn ? AGNAV_ALL : AGNAV_ALL.filter((n) => n[0] === 'dashboard' || n[0] === 'settings');
  let tab = (location.hash || '').replace('#', '') || 'dashboard';
  if (tab.indexOf('/') > 0) { const _dl9 = tab.split('/'); tab = _dl9[0]; if (_dl9[1]) window.__lbDeepEnt = { tab: _dl9[0], id: _dl9.slice(1).join('/') }; }  // bl_agent_0403: #referral/activity/<org>
  if (!AGNAV.some((n) => n[0] === tab)) tab = 'dashboard';
  const titleEl = h('h1', { class: 'cp-title' }, 'Dashboard');
  const content = h('div', { class: 'cp-content' });
  const links = {};
  const nav = h('nav', { class: 'cp-nav' }, AGNAV.map(([id, label, ic]) => {
    const a = h('a', { class: 'cp-navlink', href: '#' + id, onClick: (e) => { e.preventDefault(); go(id); } }, [icon(ic, 20), h('span', null, label)]);
    links[id] = a; return a;
  }));
  // Mobile bottom tab bar — same pattern as the carrier shell (.cp-tabbar shows <=900px,
  // sidebar hides). Without this the agent portal had NO navigation on phones.
  const tabLinks = {};
  const MOBTABS = optedIn ? [['dashboard', 'Home', 'dash'], ['chain', 'Referrals', 'users'], ['earnings', 'Earnings', 'finance'], ['payouts', 'Payouts', 'wallet'], ['verify', 'Verify', 'shield']]
    : [['dashboard', 'Home', 'dash'], ['settings', 'Settings', 'cog']];
  const tabbar = h('nav', { class: 'cp-tabbar' }, MOBTABS.map(([id, label, ic]) => {
    const a = h('a', { class: 'cp-navlink', href: '#' + id, onClick: (e) => { e.preventDefault(); go(id); } }, [icon(ic, 20), h('span', null, label)]);
    tabLinks[id] = a; return a;
  }));
  const SIDE9 = { carrier: ['🚛', 'Carrier'], broker: ['🏢', 'Broker'], shipper: ['🏭', 'Shipper'] };
  const sideIc9 = (k9) => (SIDE9[k9] || ['🏢', k9 || ''])[0];
  const sideLb9 = (k9) => (SIDE9[k9] || ['🏢', String(k9 || '')])[1];
  const tourTag = (el9, n9) => { try { if (el9 && el9.setAttribute) el9.setAttribute('data-tour', n9); } catch (_) {} return el9; };   // guided-tour hook (25 Sep 2026)
  const agCard = (t9, kids9, tour9) => h('div', { class: 'cp-card', 'data-tour': tour9 || null }, [h('div', { class: 'cp-cardhead' }, [h('h3', null, t9)]), ...(Array.isArray(kids9) ? kids9 : [kids9])].filter(Boolean));
  const tile9 = (lbl, val, hi) => h('div', { style: 'flex:1;min-width:120px;background:var(--lbc-x-panel,rgba(255,255,255,.05));border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-radius:13px;padding:14px;text-align:center' }, [
    h('div', { style: 'font-size:.6rem;letter-spacing:.09em;font-weight:800;color:var(--lbc-x-ink3,#7f92b3);text-transform:uppercase' }, lbl),
    h('div', { style: 'font-size:1.45rem;font-weight:900;margin-top:3px;color:' + (hi ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-ink,#fff)') }, val)]);
  const taxPdf9 = () => {
    const W9d = (window.__agw && window.__agw.d) || {};
    const nm9 = W9d.full_name || (obProfile && obProfile.full_name) || feed.name || '';
    const isW9 = (W9d.tax_form || (obProfile && obProfile.tax_form)) === 'w9';
    const dt9 = (obProfile && obProfile.agreement_signed_at) ? new Date(obProfile.agreement_signed_at).toLocaleString() : new Date().toLocaleString();
    const addr9 = [W9d.street || (obProfile && obProfile.street), W9d.city || (obProfile && obProfile.city), W9d.state || (obProfile && obProfile.state), W9d.zip || (obProfile && obProfile.zip), W9d.country || (obProfile && obProfile.country)].filter(Boolean).join(', ');
    openPrintable((isW9 ? 'Form W-9 (Substitute)' : 'Form W-8BEN (Substitute)') + ' — ' + nm9, isW9 ? 'W-9 SUBSTITUTE' : 'W-8BEN SUBSTITUTE', [
      { rows: [['Name (as shown on tax return)', nm9], isW9 ? ['Business name', W9d.tax_biz || '—'] : ['Country of citizenship', W9d.tax_citizen || '—'], ['Address', addr9 || '—'], isW9 ? ['Federal tax classification', W9d.tax_class || '—'] : ['Date of birth', W9d.tax_dob || '—'], ['Taxpayer ID', W9d.tax_tin ? ('•••' + String(W9d.tax_tin).replace(/\D/g, '').slice(-4)) : ((obProfile && obProfile.tax_id_last4) ? '•••' + obProfile.tax_id_last4 : '—')]] },
      { h: 'Certification', rows: [['', isW9
        ? 'Under penalties of perjury, I certify that: (1) the TIN shown is correct; (2) I am not subject to backup withholding; (3) I am a U.S. citizen or other U.S. person; (4) any FATCA code entered is correct.'
        : 'I certify that I am the beneficial owner of the income to which this form relates, I am not a U.S. person, and the information on this form is true, correct and complete.']] },
      { h: 'Electronic signature', rows: [['Signed (typed full legal name)', (obProfile && obProfile.agreement_name) || nm9], ['Signed at', dt9], ['Method', 'E-signature captured in the LoadBoot Agent portal (U.S. E-SIGN Act)']] },
      { note: 'Substitute form generated by LoadBoot from the executed onboarding record — retained for payout compliance (1099/withholding). Requestor: LoadBoot, hello@loadboot.com' },
    ]);
  };
  const agreementPdf9 = () => {
    const nm9 = (obProfile && obProfile.agreement_name) || feed.name || '';
    const dt9 = (obProfile && obProfile.agreement_signed_at) ? new Date(obProfile.agreement_signed_at).toLocaleString() : new Date().toLocaleString();
    openPrintable('LoadBoot Agent Agreement — ' + nm9, 'AGENT AGREEMENT', [
      { rows: [['Agent (independent contractor)', nm9], ['Agent code', feed.code || ''], ['Company', 'LoadBoot — The Operating System for Trucking (loadboot.com)'], ['Effective date', dt9]] },
      { h: '1. Relationship', rows: [['', 'The Agent is an INDEPENDENT CONTRACTOR, not an employee, partner or franchisee of LoadBoot. The Agent is solely responsible for their own taxes (Form 1099 will be issued to US persons where required).']] },
      { h: '2. Commission', rows: [['Rate', '1% of gross load value, level-1 (direct clients); overrides on recruited agents: L2 0.50%, L3 0.25%, L4 0.15%, L5 0.10%'], ['Trigger', 'GPS-verified DELIVERED loads only — a completed transaction is mandatory; nothing accrues on cancelled or disputed loads'], ['Activation', 'No pairing requirement — you earn on every delivered load your referred clients move'], ['Clearing', '15 days from accrual, then payable'], ['Payout', 'Monthly, minimum balance $100, to the verified payout account'], ['Funding', 'Commissions are paid from LoadBoot\u2019s own service fee — the Agent\u2019s clients never pay extra']] },
      { h: '3. Conduct', rows: [['Anti-fraud', 'Self-referrals, fake companies, incentive-splitting or circumvention cause immediate termination and forfeiture of unpaid balances'], ['Non-circumvention', 'The Agent will not move chain clients off-platform'], ['Authority', 'The Agent has NO authority to bind LoadBoot and may describe themselves only as an independent LoadBoot agent'], ['Marketing', 'No spam (CAN-SPAM/TCPA); truthful claims only; brand guidelines apply'], ['Confidentiality', 'Chain data is confidential and may be used only for program activity'], ['Agent-posted loads', 'Every load the Agent posts must carry accurate SOURCE documentation (real paying party, their rate confirmation, billing contact) within the required timelines']] },
      { h: '4. Term', rows: [['Termination', 'Either side may terminate with 15-day notice; fraud terminates immediately'], ['Balance', 'On clean exit, the earned payable balance is paid out'], ['Policies', 'LoadBoot Terms of Service, Privacy Policy and Referral Program Terms are incorporated by reference']] },
      { h: 'Electronic signature', rows: [['Signed (typed full legal name)', nm9], ['Signed at', dt9], ['Method', 'E-signature captured in the LoadBoot Agent portal (equivalent to a handwritten signature under the U.S. E-SIGN Act)']] },
      { note: 'Generated by LoadBoot from the executed onboarding record. Full program details: loadboot.com/agents.html · Questions: hello@loadboot.com' },
    ]);
  };
  const rulesModal9 = () => {
    const P9 = (t9) => [document.createTextNode(t9), h('br')];
    const H9 = (t9) => h('b', { style: 'color:var(--lbc-x-ink,#fff);display:block;margin:13px 0 3px' }, t9);
    return openModal('\ud83d\udcd6 Referral Partner Program \u2014 Rules, Policies & Terms', [
      h('div', { style: 'font-size:.86rem;line-height:1.7;color:var(--lbc-x-ink2,#cbd5e1)' }, [
        H9('1. Eligibility & your referral link'),
        ...P9('\u2022 Open to individuals 18+ who complete verification (identity, payout method and tax form). One account per person; duplicate or fake accounts are removed.'),
        ...P9('\u2022 Anyone \u2014 a broker, shipper or carrier \u2014 who signs up through your link is tied to you permanently and automatically. There is NO pairing or \u201cactive chain\u201d requirement.'),
        H9('2. How you earn (the 1% rule)'),
        ...P9('\u2022 You earn 1% of the GROSS load value on GPS-verified DELIVERED loads only. A completed, delivered transaction is mandatory \u2014 booked-but-not-delivered, cancelled or disputed loads pay nothing.'),
        ...P9('\u2022 A load counts whenever a client you referred is on it (broker, shipper or carrier).'),
        ...P9('\u2022 Multi-level overrides on partners you recruit: Level 2 = 0.50%, Level 3 = 0.25%, Level 4 = 0.15%, Level 5 = 0.10%.'),
        H9('3. Clearing & payouts'),
        ...P9('\u2022 Commissions accrue on delivery, then pass a 15-day clearing window (protecting against reversals, claims and disputes) before becoming payable.'),
        ...P9('\u2022 Payouts run monthly once your payable balance reaches $100, to your verified payout account. Your commission is paid out of LoadBoot\u2019s own service fee \u2014 your referred clients never pay anything extra.'),
        H9('4. Taxes'),
        ...P9('\u2022 You are an independent contractor and are solely responsible for your own taxes. A W-9 (US persons) or W-8BEN (non-US) is required before payout; a 1099 is issued to US persons where required.'),
        H9('5. Your status \u2014 what you are NOT'),
        ...P9('\u2022 You are an independent Referral Partner. You are NOT a LoadBoot employee, dispatcher, freight broker, or an agent with authority to bind LoadBoot.'),
        ...P9('\u2022 You do NOT post or offer freight, negotiate rates, dispatch trucks, or handle any freight payment. You introduce people; LoadBoot\u2019s platform does the rest.'),
        H9('6. Prohibited conduct'),
        ...P9('\u2022 No self-referrals, fake or duplicate companies, or any circumvention or gaming of the program.'),
        ...P9('\u2022 No spam or unlawful outreach (CAN-SPAM, TCPA and applicable privacy laws). Truthful claims only \u2014 never misrepresent LoadBoot, its fees, or your role.'),
        ...P9('\u2022 Any fraud, misrepresentation or circumvention results in immediate termination, forfeiture of unpaid commissions, and possible legal action.'),
        H9('7. Termination & forfeiture'),
        ...P9('\u2022 Either you or LoadBoot may end your participation at any time. On termination for cause (fraud, abuse or circumvention), all unpaid and un-cleared commissions are forfeited.'),
        ...P9('\u2022 Commissions already cleared and payable are paid on the normal schedule unless fraud is involved.'),
        H9('8. Confidentiality & data'),
        ...P9('\u2022 Handle any client or LoadBoot information lawfully and confidentially. Do not share, sell or misuse data. Comply with all applicable privacy laws.'),
        H9('9. Changes to the program \u2014 subject to change without notice'),
        ...P9('\u2022 LoadBoot may change, pause or discontinue the program, commission rates, clearing windows, payout thresholds, eligibility rules or these terms AT ANY TIME, with or without prior notice.'),
        ...P9('\u2022 Commissions are not guaranteed and create no ownership, equity or vested right. Continued participation after any change means you accept the updated terms.'),
        H9('10. Governing terms'),
        ...P9('\u2022 These rules supplement the Referral Partner Agreement you e-sign. If they conflict, the signed agreement controls. Questions: hello@loadboot.com \u00b7 program page: loadboot.com/agents.html.'),
        h('div', { class: 'cp-row-s', style: 'margin-top:13px;opacity:.85' }, 'These terms are subject to change without notice.'),
      ]),
    ]);
  };
  const banner9 = () => h('div', {
    style: 'background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.4);color:var(--lbc-x-ok,#4ade80);font-weight:800;border-radius:12px;padding:11px 14px;cursor:pointer', onClick: rulesModal9,
  }, [
    h('div', null, '✅ You earn 1% on every GPS-verified delivered load your referred clients move.'),
    h('div', { style: 'font-size:.72rem;font-weight:700;opacity:.75;margin-top:3px' }, [icon('docs',15),' Tap to read the program rules & policies']),
  ]);
  const inviteModal9 = () => {
    const sideSel = h('select', { class: 'cp-in' }, [['broker', '🏢 Broker'], ['shipper', '🏭 Shipper'], ['carrier', '🚛 Carrier']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
    const nameIn = h('input', { class: 'cp-in', placeholder: 'Their first name (personalises the email)' });
    const emailIn = h('input', { class: 'cp-in', type: 'email', placeholder: 'their@company.com *' });
    const err9 = h('div', { class: 'cp-err' });
    const close = openModal('✉ Send a premium invite — with YOUR link inside', [
      h('p', { class: 'cp-row-s', style: 'margin-bottom:10px' }, 'A branded LoadBoot email goes out instantly — hero pitch for their side, your name as the personal inviter, and your referral link on the button. The join credits to you automatically. (Max 25/day.)'),
      h('label', { class: 'cp-lbl' }, 'Who are they? *'), sideSel,
      h('label', { class: 'cp-lbl' }, 'Their name'), nameIn,
      h('label', { class: 'cp-lbl' }, 'Their email *'), emailIn, err9,
      h('button', { class: 'cp-btn', style: 'margin-top:10px;background:#FC5305', onClick: async (ev9) => {
        err9.textContent = '';
        if (!/.+@.+\..+/.test(emailIn.value || '')) { err9.textContent = 'Enter a valid email.'; return; }
        const b9 = ev9.currentTarget; b9.disabled = true; b9.textContent = 'Sending…';
        try { const r9 = await agentSendInvite(sideSel.value, emailIn.value.trim(), nameIn.value.trim() || null);
          close(); lbToast((r9 && r9.note) || 'Invite sent.', 'success', '✉ Invite sent');
        } catch (e9) { b9.disabled = false; b9.textContent = '🚀 Send invite'; err9.textContent = (e9 && e9.message) || 'Failed.'; }
      } }, [icon('send',15),' Send invite']),
      h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:8px', onClick: async (ev9) => {
        const nm9 = nameIn.value.trim(); const hi9 = nm9 ? nm9 + '! ' : '';
        const MSG9 = {
          broker: hi9 + 'I moved my freight ops to LoadBoot — post a load and verified carriers book it in one tap, GPS-tracked with automatic paperwork. Join free with my link: ',
          shipper: hi9 + 'Your freight on a verified truck within hours — live GPS door to door, documented settlement. Free to start, join with my link: ',
          carrier: hi9 + 'Real loads, zero ghost posts — booked loads vanish from the board instantly, GPS proof gets your detention PAID. Free verified account: ',
        };
        const t9 = (MSG9[sideSel.value] || '') + feed.link;
        try { const _ct617 = ev9.currentTarget; await navigator.clipboard.writeText(t9); _ct617.textContent = 'Copied ✓ — paste in WhatsApp/SMS'; setTimeout(() => { _ct617.textContent = '📋 Copy as message instead (WhatsApp/SMS)'; }, 1800); } catch (_) { alert(t9); }
      } }, [icon('clipboard',15),' Copy as message instead (WhatsApp/SMS)']),
    ]);
  };
  const linkCard = () => agCard('🔗 Your referral link', [
    h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Code'), h('b', null, feed.code)]),
    h('div', { class: 'cp-row-s', style: 'word-break:break-all;margin:4px 0 8px' }, feed.link),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
      h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#FC5305', onClick: inviteModal9 }, [icon('mail',15),' Invite by email']),
      h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => { try { const _ct626 = ev.currentTarget; await navigator.clipboard.writeText(feed.link); _ct626.textContent = 'Copied ✓'; } catch (_) { alert(feed.link); } } }, 'Copy link'),

    ]),
  ]);
  const chainRows = () => (Array.isArray(feed.chain) && feed.chain.length) ? feed.chain.map((x) => h('div', { class: 'cp-row', style: 'flex-wrap:wrap' }, [
      h('div', { style: 'flex:1;min-width:190px' }, [
        h('div', { class: 'cp-row-t' }, sideIc9(x.side) + ' ' + (x.org || '')),
        h('div', { class: 'cp-row-s' }, sideLb9(x.side) + ' · joined ' + (x.joined_at ? new Date(x.joined_at).toLocaleDateString() : '') + ' · ' + (x.loads_posted || 0) + ' posted · ' + (x.trips_delivered || 0) + ' delivered'),
      ]), h('b', { style: 'color:var(--lbc-x-ok,#4ade80)' }, money9(x.your_earnings)),
    ])) : [h('div', { class: 'cp-muted' }, 'Nobody yet — copy an invite from your link card and send it to the broker or carrier you already know.')];
  const loadRows = () => {
    const loads = Array.isArray(feed.loads) ? feed.loads : [];
    if (!loads.length) return [h('div', { class: 'cp-muted' }, 'Loads your clients post or haul appear here live: POSTED → BOOKED → DELIVERED (+ your cut).')];
    return loads.map((x) => h('div', { class: 'cp-row', style: 'flex-wrap:wrap' }, [
      h('div', { style: 'flex:1;min-width:200px' }, [
        h('div', { class: 'cp-row-t' }, (x.lane || '') + (x.rate ? ' · $' + Number(x.rate).toLocaleString() : '')),
        h('div', { class: 'cp-row-s' }, 'broker: ' + (x.broker || '—') + (x.broker_yours ? ' ★yours' : '') + (x.booked_by ? ' · carrier: ' + x.booked_by + (x.booked_by_yours ? ' ★YOURS — double chain ✓' : '') : '') + (Number(x.your_commission) ? ' · your cut ' + money9(x.your_commission) : '')),
      ]),
      x.delivered_at ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, '✓ DELIVERED')
        : x.trip_status ? h('span', { class: 'cp-pill', style: 'background:rgba(8,131,247,.15);color:var(--lbc-x-link,#3b9dff)' }, [icon('truck',15),' BOOKED'])
        : h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.15);color:var(--lbc-x-gold,#fbbf24)' }, [icon('loads',15),' POSTED']),
    ]));
  };
  // ---- DISPATCHER HOME: application → status → (once hired) the Dispatcher Workspace module
  //      (../agent/dispatcher-workspace.js). The referral / chain / earnings / payouts tabs in AGNAV
  //      are the Referral Partner program and stay live. The old duplicate 'dispatch' console and
  //      the unreachable 'post' / 'carriers' / 'resources' tabs were removed 28 Aug 2026. ----
  async function renderDispatcherHome(host) {
    mount(host, h('div', { class: 'cp-muted' }, 'Loading…'));
    let d = null; try { d = await dispatcherMyStatus(); } catch (_) {}
    const prof = d && d.profile;
    const stMsg = {
      applied: ['var(--lbc-x-ink3,#94a3b8)', '📝 Draft — finish and submit to apply'],
      screening: ['var(--lbc-x-gold,#fbbf24)', '⏳ In screening — the team is reviewing your application'],
      skills_test: ['var(--lbc-x-gold,#fbbf24)', '📝 Skills test — check your email / messages'],
      trial: ['var(--lbc-x-ok,#4ade80)', '🚀 Working trial in progress — your workspace is open below'],
      verified: ['var(--lbc-x-ok,#4ade80)', '✅ Verified — you’ll be assigned a carrier soon'],
      active: ['var(--lbc-x-ok,#4ade80)', '✅ Active dispatcher'],
      suspended: ['var(--lbc-x-danger,#f87171)', '⏸ Suspended — contact the team'],
      rejected: ['var(--lbc-x-danger,#f87171)', '✕ Not approved at this time'],
    };
    // bl_disp_0378 — display labels for the reason codes staff tick in the CC reject dialog.
    // Kept in sync with REASONS in app/agent/dispatcher-gaps.js (that module owns the gate itself).
    const REJ_LABEL = { no_own_board: 'How you find loads + loads booked yourself', board_unknown: 'How you find loads yourself', no_booking_proof: 'Loads booked independently', experience: 'US dispatch experience', english: 'English for broker calls', availability: 'Hours / US overlap', no_cv: 'CV / résumé', no_id: 'Government photo ID', inconsistent: 'Contradictory answers', other: 'See the note above' };
    const inp = (ph, type) => h('input', { class: 'cp-in', placeholder: ph, type: type || 'text' });
    const sel = (opts) => h('select', { class: 'cp-in' }, opts.map(([v9, l9]) => h('option', { value: v9 }, l9)));
    // bl_disp_0305: `exclusive` marks an option that cannot be true together with the others —
    // "No own access" ticked alongside "DAT (own login)" made three of the first five applications
    // self-contradictory, and every one of them cost an e-mail to resolve.
    const checks = (arr, exclusive) => { const map = {}; const box = h('div', { style: 'display:flex;gap:9px;flex-wrap:wrap;margin:4px 0 8px' }, arr.map((b9) => { const c9 = h('input', { type: 'checkbox', onChange: () => {
      if (!exclusive || !c9.checked) return;
      if (b9 === exclusive) { arr.forEach((o9) => { if (o9 !== exclusive) map[o9].checked = false; }); }
      else if (map[exclusive]) { map[exclusive].checked = false; }
    } }); map[b9] = c9; return h('label', { style: 'display:flex;gap:5px;align-items:center;font-size:.85rem;color:var(--lbc-x-ink2,#cbd5e1)' }, [c9, b9]); })); return { box, map, values: () => arr.filter((x9) => map[x9].checked) }; };
    // ---- premium / educational blocks (keep the dispatcher engaged) ----
    const dHero = () => h('div', { style: 'border-radius:18px;padding:22px 22px;margin-bottom:14px;background:var(--lbc-x-hero,linear-gradient(135deg,#10223B 0%,#0d2a4d 55%,#0b1f3d 100%));border:1px solid rgba(8,131,247,.35);position:relative;overflow:hidden' }, [
      h('div', { style: 'font-size:.72rem;font-weight:900;letter-spacing:.12em;color:var(--lbc-x-link,#7cc0ff)' }, 'LOADBOOT DISPATCH ACADEMY'),
      h('div', { style: 'font-size:1.5rem;font-weight:900;color:var(--lbc-x-ink,#fff);margin:6px 0 4px;line-height:1.15' }, 'Your salaried dispatch career starts here'),
      h('div', { class: 'cp-row-s', style: 'max-width:640px;line-height:1.6' }, 'Dispatch for US carriers on a real salary — base + per-truck + performance bonus. Learn the craft below while your application is reviewed.'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [['💵 Salary + bonus'], ['🚚 Dedicated carrier'], ['🌍 Remote worldwide'], ['📈 Grows with your book']].map((c9) => h('span', { class: 'cp-pill', style: 'background:var(--lbc-x-panel,rgba(255,255,255,.07));color:var(--lbc-x-ink2,#cbd5e1);font-weight:700' }, c9[0]))),
    ]);
    const stepPill = (n9, t9, s9, done9) => h('div', { style: 'flex:1;min-width:150px;border-radius:12px;padding:12px;border:1px solid ' + (done9 ? 'rgba(34,197,94,.4)' : 'var(--lbc-x-line,rgba(148,163,184,.18))') + ';background:' + (done9 ? 'rgba(34,197,94,.07)' : 'var(--lbc-x-panel,rgba(255,255,255,.02))') }, [
      h('div', { style: 'font-weight:900;color:' + (done9 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-link,#7cc0ff)') }, (done9 ? '✓ ' : n9 + '. ') + t9), h('div', { class: 'cp-row-s', style: 'margin-top:3px;line-height:1.5' }, s9)]);
    const dSteps = (status) => { const order = ['screening', 'skills_test', 'trial', 'verified', 'active']; const idx = order.indexOf(status); return agCard('🧭 Your path to a salaried seat', [
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        stepPill(1, 'Apply', 'Submit your detailed application + CV.', idx >= 0),
        stepPill(2, 'Screening', 'We review experience, English and load-board skill.', idx >= 1),
        stepPill(3, 'Skills test', 'A short test + mock broker call.', idx >= 2),
        stepPill(4, 'Paid trial', 'Real loads, real coaching.', idx >= 3),
        stepPill(5, 'Hired & assigned', 'Get your carrier + SOP — salary starts.', idx >= 4),
      ])]); };
    const dSalary = () => agCard('💵 Your salary package', [
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        ['Base salary', 'A fixed monthly base that starts the day a carrier is assigned to you.'],
        ['Per-active-truck', 'Extra for every truck you keep loaded — your pay grows as your book grows (5–8 → 10–15 trucks).'],
        ['Performance bonus', 'Paid monthly on your KPIs: utilization, on-time, gross/truck, retention.'],
      ].map((c9) => h('div', { style: 'flex:1;min-width:180px;border-radius:12px;padding:12px;background:rgba(8,131,247,.06);border:1px solid rgba(8,131,247,.2)' }, [
        h('div', { style: 'font-weight:800;color:var(--lbc-x-link,#7cc0ff)' }, c9[0]), h('div', { class: 'cp-row-s', style: 'margin-top:3px;line-height:1.5' }, c9[1])]))),
      h('div', { class: 'cp-row-s', style: 'margin-top:8px;opacity:.85' }, 'Exact figures for your tier are in your written offer and scale with your book and results.'),
    ]);
    const det = (ic9, t9, body9) => h('details', { style: 'border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:11px;margin-top:8px;background:var(--lbc-x-panel,rgba(255,255,255,.03));overflow:hidden' }, [
      h('summary', { style: 'cursor:pointer;padding:11px 13px;font-weight:800;font-size:.9rem;list-style:none;display:flex;gap:9px;align-items:center' }, [h('span', null, ic9), h('span', { style: 'flex:1' }, t9), h('span', { style: 'color:var(--lbc-x-ink3,#7f92b3);font-weight:900' }, '▾')]),
      h('div', { style: 'padding:0 13px 12px;color:var(--lbc-x-ink2,#b9c6da);font-size:.85rem;line-height:1.75' }, body9)]);
    const dAcademy = () => agCard('🎓 Dispatcher Academy — learn the craft', [
      h('div', { class: 'cp-row-s', style: 'margin-bottom:4px' }, 'Tap each lesson. Knowing these cold is what separates a hired dispatcher from an applicant.'),
      det('🔎', 'Load boards 101 (DAT & Truckstop)', 'You book on the CARRIER’s own DAT/Truckstop seat under their MC. Learn to filter by lane, equipment and rate-per-mile, spot ghost/duplicate postings, verify the broker’s MC and authority, and read a rate confirmation before you commit a truck.'),
      det('⚖️', 'FMCSA & Hours-of-Service (HOS)', 'A driver has 11 driving / 14 on-duty hours and a 70-hour/8-day limit. Never book a load the driver legally can’t finish on time. Know the 30-minute break and the 34-hour reset — it protects the carrier and your on-time score.'),
      det('💬', 'Rate negotiation', 'Know the carrier’s cost per mile and minimum. Anchor high, cite the lane’s market rate, bundle detention/TONU terms in writing, and never haul below cost. A confident, informed dispatcher wins better rates.'),
      det('🗺️', 'US geography & lanes', 'Learn the strong outbound markets, backhaul-poor regions and produce seasons. Plan reloads off the drop point to cut deadhead — high utilization is the metric that pays you and the carrier.'),
      det('🛡️', 'Compliance — you are the carrier’s agent', 'You dispatch as a bona fide agent (FMCSA 88 FR 39368): book under the carrier’s authority, source each load for one assigned carrier (no allocation), never touch freight money, never re-broker. This keeps you — and LoadBoot — legal.'),
      det('📄', 'Paperwork that pays', 'Rate confirmation → BOL → POD. Capture detention and TONU with timestamps. Clean, on-time documents are how the carrier gets paid fast — and how you keep the account.'),
    ]);
    const dWhat = () => agCard('📋 What the job actually is', [h('div', { class: 'cp-row-s', style: 'line-height:1.85' }, 'Hunt and book loads for your assigned carriers · negotiate rates to their minimum · keep every truck loaded with low deadhead · manage pickups, docs, HOS and detention · communicate daily with your carrier and the Command Center · hit your KPIs. One carrier at a time, booked under their authority.')]);

    if (!prof || prof.status === 'applied') {
      // ===== DETAILED APPLICATION (max hiring detail) =====
      const p = (prof && prof) || {};
      const f = {
        full_name: inp('Full name'), phone: inp('WhatsApp / phone'), country: inp('Country'), city: inp('City'),
        // bl_disp_0608: one person, one application — the government ID number is what identifies the person, not the e-mail
        id_type: sel([['', 'Type of ID…'], ['national_id', 'National ID card (CNIC / NIN / Aadhaar / PhilSys …)'], ['passport', 'Passport'], ['driver_licence', 'Driver’s licence']]), id_number: inp('ID number, exactly as printed'),
        timezone: inp('Your timezone (e.g. PKT / GMT+5)'),
        hours: sel([['', 'Hours available / week *'], ['20-30', '20–30'], ['30-40', '30–40'], ['40-50', '40–50'], ['50+', '50+']]),
        us_overlap: h('input', { type: 'checkbox' }),
        years: inp('Years of US dispatch experience', 'number'),
        trucks: inp('Trucks you’ve managed (most at once)', 'number'),
        english: sel([['', 'English level *'], ['fluent', 'Fluent'], ['professional', 'Professional'], ['conversational', 'Conversational'], ['basic', 'Basic']]),
        negotiation: sel([['', 'Rate negotiation'], ['expert', 'Expert'], ['good', 'Good'], ['basic', 'Basic']]),
        fmcsa: sel([['', 'FMCSA / HOS rules'], ['expert', 'Expert'], ['good', 'Good'], ['basic', 'Basic']]),
        geography: sel([['', 'US geography / lanes'], ['expert', 'Expert'], ['good', 'Good'], ['basic', 'Basic']]),
        tools: inp('Tools you know (TMS, ELD, etc.)'),
        // bl_disp_0319: ONE single-choice answer. The old pair ("can you source" + "own access" ticks) could
        // contradict each other and said nothing about WHOSE login it was; the legacy fields are now derived.
        can_source: sel([['', 'How do you get load-board access today? *'], ['own_paid', 'My OWN paid subscription, in my name (DAT / Truckstop / 123Loadboard…)'], ['employer', 'Through an employer’s or a carrier’s login — I can log in and book myself'], ['none_willing', 'None right now — I will buy my own subscription before a trial starts'], ['none', 'None — I would need LoadBoot to provide access'], ['learning', 'I have not sourced loads yet — still learning']]),
        network: h('textarea', { class: 'cp-in', style: 'min-height:56px', placeholder: 'Existing freight network — brokers/shippers you already work with (names or "none")' }),
        payout: sel([['', 'How to pay your salary *'], ['payoneer', 'Payoneer'], ['wise', 'Wise'], ['bank', 'Local bank'], ['other', 'Other']]),
        refs: h('textarea', { class: 'cp-in', style: 'min-height:60px', placeholder: 'References — name + contact (one per line)' }),
        note: h('textarea', { class: 'cp-in', style: 'min-height:80px', placeholder: 'Why should we hire you? Carriers/lanes you’ve run, brokers you know, results.' }),
        linkedin: inp('LinkedIn or résumé link'),
      };
      const boards = checks(['DAT', 'Truckstop', 'Amazon Relay', 'Newtrul', '123Loadboard', 'Other']);
      const ownBoards = checks(['DAT', 'Truckstop', '123Loadboard', 'Other board']);
      const ownWrap = h('div', { hidden: true }, [h('div', { class: 'cp-row-s', style: 'margin:6px 0 2px' }, 'Which board(s) can you log into and book on? *'), ownBoards.box]);
      const boardAck = h('input', { type: 'checkbox' });
      const boardWarn = h('div', { hidden: true, role: 'note', style: 'margin-top:8px;padding:10px 12px;border-radius:10px;border:1px solid rgba(252,83,5,.5);background:rgba(252,83,5,.08);font-size:.85rem;line-height:1.6;color:var(--lbc-x-warn,#fdba74)' }, [
        h('div', null, 'This role requires working load-board access from week one and loads you find and book yourself. The subscription does not have to be in your name — an employer’s or a carrier’s login is fine — but you must be able to log in today. Applications with no board access are not being moved forward right now. If that changes, pick one of the first two options — otherwise you can still submit and we will keep your details.'),
        h('label', { style: 'display:flex;gap:6px;align-items:center;margin-top:8px;color:var(--lbc-x-ink,#e2e8f0)' }, [boardAck, 'I understand and want to submit anyway'])]);
      // Owner rule 21 Sep 2026: own_paid AND employer both pass — the subscription need not be in
      // the candidate's own name. none_willing / none / learning are the gap.
      const boardOk9 = (v9) => v9 === 'own_paid' || v9 === 'employer';
      const boardSync = () => { const v9 = f.can_source.value; ownWrap.hidden = !boardOk9(v9); boardWarn.hidden = !v9 || boardOk9(v9); if (!boardOk9(v9)) Object.values(ownBoards.map).forEach((c9) => { c9.checked = false; }); };
      f.can_source.addEventListener('change', boardSync);
      const boardLegacy = () => { const v9 = f.can_source.value; return { can: boardOk9(v9) ? 'yes_independent' : v9 === 'learning' ? 'learning' : 'yes_with_board', own: boardOk9(v9) ? ownBoards.values().map((b9) => b9 + (v9 === 'own_paid' ? ' (own login)' : ' (employer login)')) : ['No own access'] }; };
      // bl_disp_0381 — the real question is not whose name the load-board login is in, it is HOW the
      // candidate finds loads. A board is one route; Facebook/WhatsApp freight groups, brokers they
      // already know, direct shippers and broker e-mail blasts are all real routes too.
      const SRC_NONE = 'Not yet — I have not sourced a load myself';
      const sources = checks(['Load board (DAT / Truckstop / 123Loadboard / Relay)', 'Facebook or WhatsApp freight groups',
        'Brokers I already know (my own network)', 'Direct shipper contacts', 'Broker e-mail blasts', SRC_NONE], SRC_NONE);
      const srcOk9 = () => { const v9 = sources.values(); return v9.length > 0 && !v9.includes(SRC_NONE); };
      const equip = checks(['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Power Only', 'Hotshot', 'Box Truck', 'Cargo Van', 'Sprinter Van']);   // bl_ux_0511: vans
      // ---- CV / résumé + optional ID document upload ----
      const ps9 = (prof && prof.skills) || {};
      const docState = { cv: ps9.cv_doc || null, cvName: ps9.cv_name || null, idd: ps9.id_doc || null, iddName: ps9.id_name || null };
      const mkUpload = (type9, key9, nameKey9) => {
        const on9 = docState[nameKey9];
        const st9 = h('div', { class: 'cp-row-s', style: 'margin-top:3px;color:' + (on9 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-ink3,#94a3b8)') }, on9 ? '✓ ' + on9 + ' — already on file (upload again to replace)' : 'PDF, JPG or PNG · up to 15 MB');
        const inp9 = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', class: 'cp-in', onChange: async (e9) => {
          const file9 = e9.target.files && e9.target.files[0]; if (!file9) return;
          st9.style.color = 'var(--lbc-x-ink3,#94a3b8)'; st9.textContent = 'Uploading…';
          try {
            if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file9.type)) {
              throw new Error('Choose a PDF, JPG or PNG file. Save Word documents as PDF first.');
            }
            if (!file9.size || file9.size > 15 * 1024 * 1024) throw new Error('Choose a file between 1 byte and 15 MB.');
            const m9 = await uploadDocument(file9, type9); docState[key9] = m9.path; docState[nameKey9] = m9.fileName;
            // bl_disp_0460 — the ID used to live only in docState until Submit; a submit blocked by validation
            // threw it away while the green tick said "saved". Persist it on select when a profile exists
            // (dispatcher_submit_id merges into skills server-side), and never show green before a write succeeded.
            if (type9 === 'dispatcher_id' && prof) {
              const r9 = await dispatcherSubmitId(m9.path, m9.fileName);
              if (r9 && r9.error) throw new Error(r9.error);
              prof.skills = Object.assign({}, prof.skills || {}, { id_doc: m9.path, id_name: m9.fileName });
              st9.style.color = 'var(--lbc-x-ok,#4ade80)'; st9.textContent = '✓ ' + m9.fileName + ' — saved to your profile.';
            } else { st9.style.color = 'var(--lbc-x-gold,#fbbf24)'; st9.textContent = '✓ ' + m9.fileName + ' — attached, not yet saved. Submit the form to store it.'; }
          }
          catch (e10) { st9.style.color = 'var(--lbc-x-danger,#f87171)'; st9.textContent = 'Upload failed — ' + ((e10 && e10.message) || 'try again'); }
        } });
        return h('div', null, [inp9, st9]);
      };
      const cvUp = mkUpload('dispatcher_cv', 'cv', 'cvName');
      const idUp = mkUpload('dispatcher_id', 'idd', 'iddName');
      // bl_disp_0318 told re-applicants "your previous answers are kept", but nothing ever read them
      // back — the form opened blank. bl_disp_0378 fills it from the profile the server returns.
      const ph9 = dialPicker(f.phone, { selClass: 'cp-in' });   // country code chosen from a list, never typed
      f.phone.type = 'tel'; f.phone.placeholder = 'Number without the country code';
      // Pakistan (owner, 1 Dec 2026): LoadBoot hires on-site dispatchers for its Lahore office, and the application is the
      // candidate pool. So for Pakistan the city is required and chosen from a list, and we ask about on-site work.
      const PK_CITIES9 = ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Gujranwala', 'Sialkot', 'Peshawar', 'Quetta', 'Hyderabad', 'Bahawalpur', 'Sargodha', 'Sukkur', 'Abbottabad', 'Gujrat', 'Sheikhupura', 'Kasur', 'Sahiwal', 'Okara', 'Jhang', 'Rahim Yar Khan', 'Mardan', 'Larkana', 'Mirpur (AJK)', 'Muzaffarabad', 'Dera Ghazi Khan', 'Mingora (Swat)', 'Wah Cantt', 'Jhelum', 'Chiniot', 'Nawabshah', 'Kohat', 'Dera Ismail Khan', 'Attock', 'Mianwali', 'Hafizabad', 'Mandi Bahauddin', 'Vehari', 'Burewala', 'Khanewal', 'Muzaffargarh', 'Bahawalnagar', 'Pakpattan', 'Toba Tek Singh', 'Narowal', 'Chakwal', 'Khushab', 'Layyah', 'Lodhran', 'Gilgit', 'Skardu', 'Turbat', 'Gwadar', 'Mirpur Khas', 'Jacobabad', 'Shikarpur', 'Khairpur', 'Nowshera', 'Swabi', 'Charsadda', 'Mansehra', 'Haripur', 'Bannu'];
      const isPk9 = () => /pakistan/i.test(f.country.value);
      const citySel9 = h('select', { class: 'cp-in', style: 'display:none' }, [h('option', { value: '' }, 'Choose your city *')].concat(PK_CITIES9.map((c9) => h('option', { value: c9 }, c9))).concat([h('option', { value: '__other' }, 'Other city (type it)')]));
      const cityLbl9 = h('label', { class: 'cp-row-s', style: 'display:block;margin:8px 0 2px' }, 'City');
      const cityGrp9 = h('div', { style: 'margin-bottom:2px' }, [cityLbl9, citySel9, f.city]);
      const onsite9 = sel([['', 'Choose one *'], ['yes', 'Yes — I can work on-site at the Lahore office'], ['relocate', 'Yes — I would relocate to Lahore for it'], ['no', 'No — remote only']]);
      const onsiteCard9 = h('div', { style: 'display:none;margin:12px 0 6px;padding:16px 18px;border-radius:16px;border:1.5px solid rgba(8,131,247,.35);background:linear-gradient(135deg,rgba(8,131,247,.10),rgba(255,122,26,.09));box-shadow:0 6px 20px rgba(8,131,247,.08)' }, [
        h('div', { style: 'font-weight:800;font-size:15.5px;line-height:1.35' }, '🏢 LoadBoot Lahore office — on-site dispatcher roles'),
        h('div', { class: 'cp-row-s', style: 'margin:5px 0 10px;line-height:1.65' }, 'We are building an on-site dispatch team in Lahore: you work from our office, with the team lead beside you. Would you be available to work on-site? Your answer does not affect a remote application.'),
        onsite9]);
      const syncPk9 = () => {
        const pk9 = isPk9();
        cityLbl9.textContent = pk9 ? 'City *' : 'City'; citySel9.style.display = pk9 ? '' : 'none'; onsiteCard9.style.display = pk9 ? '' : 'none';
        if (!pk9) { f.city.style.display = ''; f.city.placeholder = 'City'; return; }
        const typed9 = f.city.value.trim(); const known9 = PK_CITIES9.find((c9) => c9.toLowerCase() === typed9.toLowerCase());
        if (known9) f.city.value = known9;
        citySel9.value = known9 || (typed9 ? '__other' : '');
        f.city.placeholder = 'Type your city'; f.city.style.display = citySel9.value === '__other' ? '' : 'none';
      };
      citySel9.addEventListener('change', () => {
        if (citySel9.value === '__other') { f.city.value = ''; f.city.style.display = ''; f.city.focus(); }
        else { f.city.value = citySel9.value; f.city.style.display = 'none'; }
      });
      f.country.addEventListener('input', syncPk9); f.country.addEventListener('change', syncPk9);
      setTimeout(syncPk9, 0);   // after the prefill below
      (function prefill9() {
        if (!prof) return;
        const set9 = (el9, v9) => { if (el9 && v9 !== null && v9 !== undefined && v9 !== '') el9.value = String(v9); };
        set9(f.full_name, prof.full_name); if (prof.phone) ph9.set(prof.phone); set9(f.country, prof.country); ph9.suggest(f.country.value); set9(onsite9, ps9.onsite_lahore); set9(f.city, prof.city);
        set9(f.english, prof.english_level); set9(f.years, prof.years_exp); set9(f.trucks, ps9.trucks_handled);
        set9(f.timezone, ps9.timezone); set9(f.hours, ps9.availability_hours); set9(f.negotiation, ps9.negotiation);
        set9(f.fmcsa, ps9.fmcsa_hos); set9(f.geography, ps9.us_geography); set9(f.tools, ps9.tools);
        set9(f.network, ps9.network_desc); set9(f.payout, ps9.payout_pref); set9(f.note, ps9.note); set9(f.linkedin, ps9.linkedin);
        f.us_overlap.checked = !!ps9.us_hours_overlap;
        if (ps9.board_status) set9(f.can_source, ps9.board_status);
        (Array.isArray(prof.load_boards) ? prof.load_boards : []).forEach((b9) => { if (boards.map[b9]) boards.map[b9].checked = true; });
        (Array.isArray(ps9.equipment) ? ps9.equipment : []).forEach((e9) => { if (equip.map[e9]) equip.map[e9].checked = true; });
        (Array.isArray(ps9.sourcing_channels) ? ps9.sourcing_channels : []).forEach((c9) => { if (sources.map[c9]) sources.map[c9].checked = true; });
        (Array.isArray(ps9.own_board_access) ? ps9.own_board_access : []).forEach((o9) => { const k9 = String(o9).replace(' (own login)', ''); if (ownBoards.map[k9]) ownBoards.map[k9].checked = true; });
        if (Array.isArray(prof.refs) && prof.refs.length) f.refs.value = prof.refs.join('\n');
        boardSync();
      })();
      // bl_disp_0378 — THE RE-APPLICATION GATE. A candidate who was rejected and re-opened their
      // application (dispatcher_reapply) must close the reason they were closed for before Submit
      // fires. Reasons come from dispatcher_profiles.reject_reasons (ticked by staff in CC), or are
      // derived from the closed application when the file carries none.
      const reapplying9 = !!(prof && prof.status === 'applied' && Number(prof.reapply_count || 0) > 0);
      let gate9 = null;
      if (reapplying9) {
        try {
          const gm9 = await import('../agent/dispatcher-gaps.js');
          gate9 = gm9.reapplyGate({ h, prof, form: {
            board: () => f.can_source.value, ownBoards: () => ownBoards.values(), english: () => f.english.value,
            years: () => f.years.value, trucks: () => f.trucks.value, hours: () => f.hours.value,
            overlap: () => f.us_overlap.checked, note: () => f.note.value, cv: () => docState.cv, id: () => docState.idd,
            channels: () => sources.values(), channelsOk: () => srcOk9(), focusChannels: () => { try { sources.box.scrollIntoView({ block: 'center' }); } catch (_) {} } } });
        } catch (e9) { try { console.warn('[dispatcher-gaps] failed to load', e9); } catch (_) {} gate9 = null; }
      }
      const msg = h('div', { class: 'cp-err' });
      const grp = (label, node) => h('div', { style: 'margin-bottom:2px' }, [h('label', { class: 'cp-row-s', style: 'display:block;margin:8px 0 2px' }, label), node]);
      const fsec = (title, open, kids) => h('details', Object.assign({ style: 'border:1px solid var(--lbc-x-line,rgba(130,165,225,.16));border-radius:13px;margin-top:10px;background:var(--lbc-x-panel,rgba(255,255,255,.02));overflow:hidden' }, open ? { open: '' } : {}), [
        h('summary', { style: 'cursor:pointer;padding:13px 15px;font-weight:800;font-size:.95rem;color:var(--lbc-x-ink,#fff);list-style:none;display:flex;align-items:center;gap:9px' }, [h('span', { style: 'flex:1' }, title), h('span', { style: 'color:var(--lbc-x-ink3,#7f92b3);font-weight:900' }, '▾')]),
        h('div', { style: 'padding:2px 15px 15px' }, kids)]);
      const submit = h('button', { class: 'cp-btn cp-btn-lg', onClick: async (ev) => {
        const b9 = ev.currentTarget;
        // bl_disp_0460 — name the one missing field, open its (collapsed) section and scroll to it; the old
        // single line listed six fields and returned without scrolling, so a hidden Section-2 field looked like a dead button.
        const focus9 = (el9, text9) => { msg.textContent = text9; try { const d9 = el9 && el9.closest ? el9.closest('details') : null; if (d9) d9.open = true; if (el9 && el9.scrollIntoView) el9.scrollIntoView({ block: 'center' }); if (el9 && el9.focus) el9.focus({ preventScroll: true }); } catch (_) {} };
        const req9 = [[f.full_name, !f.full_name.value.trim(), 'your full name'], [f.country, !f.country.value.trim(), 'your country'],
          [isPk9() && citySel9.value !== '__other' ? citySel9 : f.city, isPk9() && !f.city.value.trim(), 'your city (required for applicants in Pakistan)'],
          [onsite9, isPk9() && !onsite9.value, 'whether you can work on-site at our Lahore office'],
          [f.phone, f.phone.value.replace(/\D/g, '').length < 6, 'your phone / WhatsApp number'],
          [ph9.sel, !ph9.hasCode(), 'your country code (choose it from the list next to your number)'],
          [f.phone, pv9.required() && !pv9.isVerified(), 'the WhatsApp code for your number (tap “Verify on WhatsApp” under the phone field)'],   // bl_disp_0610
          [f.id_type, !f.id_type.value, 'the type of your government ID'], [f.id_number, f.id_number.value.replace(/[^A-Za-z0-9]/g, '').length < 5, 'your government ID number'], [f.hours, !f.hours.value, 'hours available per week'],
          [f.english, !f.english.value, 'your English level'], [f.can_source, !f.can_source.value, 'how you get load-board access today'], [f.payout, !f.payout.value, 'how you want to be paid']];
        const miss9 = req9.find((x9) => x9[1]);
        if (miss9) { focus9(miss9[0], 'Required (*): ' + miss9[2] + '.'); return; }
        if (gate9) { const g9 = gate9.check(); if (g9) { msg.textContent = g9.msg; return; } }
        if (boardOk9(f.can_source.value) && !ownBoards.values().length) { focus9(ownWrap, 'Please tick which load board(s) you can log into.'); return; }
        if (!sources.values().length) { focus9(sources.box, 'Section 2: tick how you find loads yourself.'); return; }
        if (!boardWarn.hidden && !boardAck.checked) { focus9(boardWarn, 'Please confirm the load-board notice (section 2) before submitting.'); return; }
        if (!docState.cv) { msg.textContent = 'Please upload your CV / résumé before submitting.'; return; }
        b9.disabled = true; b9.textContent = 'Submitting…';
        const skills = { onsite_lahore: isPk9() ? (onsite9.value || null) : null, availability_hours: f.hours.value, timezone: f.timezone.value.trim(), us_hours_overlap: f.us_overlap.checked, trucks_handled: f.trucks.value || null, equipment: equip.values(), negotiation: f.negotiation.value, fmcsa_hos: f.fmcsa.value, us_geography: f.geography.value, tools: f.tools.value.trim(), can_source_loads: boardLegacy().can, own_board_access: boardLegacy().own, board_status: f.can_source.value, board_ack: boardAck.checked, sourcing_channels: sources.values(), network_desc: f.network.value.trim(), payout_pref: f.payout.value, note: f.note.value.trim(), linkedin: f.linkedin.value.trim(), cv_doc: docState.cv, cv_name: docState.cvName, id_doc: docState.idd, id_name: docState.iddName };
        if (gate9) skills.reapply_gap = gate9.answers();
        const refs = f.refs.value.split('\n').map((x9) => x9.trim()).filter(Boolean);
        const payload = { full_name: f.full_name.value.trim(), phone: ph9.value(), country: f.country.value.trim(), city: f.city.value.trim(), english_level: f.english.value, years_exp: f.years.value || null, load_boards: boards.values(), skills: skills, refs: refs, id_type: f.id_type.value, id_number: f.id_number.value.trim() };
        const r = await dispatcherApply(payload, true).catch((e9) => ({ error: (e9 && e9.message) || 'error' }));
        if (r && r.error) { msg.textContent = r.error; b9.disabled = false; b9.textContent = 'Submit application'; return; }
        go('dashboard');
      } }, reapplying9 ? 'Submit my re-application' : 'Submit application');
      const pv9 = phoneVerifyBox(() => ph9.value());   // bl_disp_0610: WhatsApp code under the phone field
      f.phone.addEventListener('change', () => pv9.phoneChanged());
      ph9.sel.addEventListener('change', () => pv9.phoneChanged());
      f.country.addEventListener('change', () => { if (ph9.suggest(f.country.value)) pv9.phoneChanged(); });
      const card9 = agCard(reapplying9 ? '🧑‍✈️ Your re-application' : '🧑‍✈️ Apply to become a LoadBoot Dispatcher', [
          h('div', { class: 'cp-row-s', style: 'line-height:1.8;margin-bottom:4px' }, reapplying9
            ? 'Your previous answers are already filled in below — update what has changed, close the points at the top, then submit. Re-application ' + (Number(prof.reapply_count || 1)) + ' of 3.'
            : 'This is a SALARIED role dispatching for assigned US carriers — base + per-active-truck + performance bonus, starting when a carrier is assigned. Strict screening (skills test + paid trial) before hiring. Fill each section below.'),
          fsec('1 · About you', true, [
            grp('Full name *', f.full_name), h('div', { style: 'display:flex;gap:8px' }, [grp('Country *', f.country), cityGrp9]), onsiteCard9, grp('Phone / WhatsApp * (choose your country code, then type the number)', ph9.el), pv9.el,
            h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [grp('Government ID *', f.id_type), grp('ID number *', f.id_number)]),
            h('div', { class: 'cp-row-s', style: 'margin:-2px 0 6px;line-height:1.6' }, 'One application per person. Your ID number and phone are checked against earlier applications — a new e-mail address does not start a new record. The number is kept private and never shown to carriers.'),
            grp('Timezone', f.timezone), grp('Hours available per week *', f.hours),
            h('label', { style: 'display:flex;gap:6px;align-items:center;font-size:.85rem;color:var(--lbc-x-ink2,#cbd5e1);margin:6px 0' }, [f.us_overlap, 'I can overlap with US business hours']),
          ]),
          fsec('2 · Experience & skills', false, [
            grp('Years of US dispatch experience', f.years), grp('Most trucks managed at once', f.trucks),
            grp('Your load-board access *', h('div', null, [f.can_source, ownWrap, boardWarn])),
            grp('How do you find loads yourself? Tick every route you actually use *', sources.box),
            grp('Load boards you can operate', boards.box),
            grp('Existing freight network (brokers/shippers)', f.network),
            grp('Equipment you know', equip.box),
            grp('English level *', f.english),
            grp('Rate negotiation', f.negotiation), grp('FMCSA / HOS knowledge', f.fmcsa), grp('US geography / lanes', f.geography),
            grp('Tools you know', f.tools),
          ]),
          fsec('3 · References, pay & documents', false, [
            grp('References', f.refs),
            grp('How should we pay your salary? *', f.payout),
            grp('Why should we hire you?', f.note),
            grp('LinkedIn / résumé link', f.linkedin),
            grp('Upload your CV / résumé *', cvUp),
            grp('Government ID (optional — speeds up hiring)', idUp),
          ]),
          msg, submit,
        ]);
      const wrap9 = h('div', null, [
        gate9 ? gate9.node : dHero(),
        tourTag(card9, 'disp-apply'),
        tourTag(dSteps(null), 'disp-steps'),
        dSalary(),
        dWhat(),
        dAcademy(),
      ]);
      if (gate9) { wrap9.addEventListener('input', gate9.refresh); wrap9.addEventListener('change', gate9.refresh); }
      mount(host, wrap9);
      return;
    }

    // ===== STATUS + HIRED CONSOLE =====
    const st9 = stMsg[prof.status] || stMsg.applied;
    // Post-application premium banner: candidate-list assurance (owner request) — the applicant
    // knows exactly where they stand, and is cross-sold into the Referral (1%) program while waiting.
    const waitBanner = ['screening', 'skills_test'].includes(prof.status) ? h('div', { style: 'border-radius:18px;padding:20px 22px;margin-bottom:14px;background:linear-gradient(135deg,rgba(34,197,94,.14),rgba(8,131,247,.10));border:1.5px solid rgba(74,222,128,.45)' }, [
      h('div', { style: 'font-weight:900;color:var(--lbc-x-ok,#4ade80);font-size:1.05rem' }, '✅ Application received — you\u2019re on the candidate list'),
      h('div', { class: 'cp-row-s', style: 'margin-top:6px;line-height:1.7' }, 'Your dispatcher application is submitted and saved on LoadBoot\u2019s dispatcher candidate list. Whenever LoadBoot hires, we select directly from this list \u2014 you don\u2019t need to do anything else. If you\u2019re shortlisted, we\u2019ll reach out by email or phone for the next step (skills test \u2192 paid trial). Keep your phone reachable.'),
    ]) : null;
    const referralUpsell = ['screening', 'skills_test', 'trial'].includes(prof.status) ? h('div', { style: 'border-radius:18px;padding:20px 22px;margin-bottom:14px;background:var(--lbc-x-hero,linear-gradient(135deg,#0d1f3a,#153055));border:1.5px solid rgba(252,83,5,.5)' }, [
      h('div', { style: 'font-size:.72rem;font-weight:900;letter-spacing:.12em;color:var(--lbc-x-warn,#ff9c66)' }, 'WHILE YOU WAIT \u2014 START EARNING TODAY'),
      h('div', { style: 'font-size:1.25rem;font-weight:900;color:var(--lbc-x-ink,#fff);margin:6px 0 4px' }, 'Your trucking network is worth 1% of every load \u2014 forever'),
      h('div', { class: 'cp-row-s', style: 'line-height:1.7' }, 'You clearly know trucking \u2014 that network is money. Refer carriers or brokers with your personal link: every load they run on LoadBoot pays you 1% of gross, for as long as they keep running. No cap, no cost to them, paid monthly. Many of our dispatcher candidates earn from referrals before their first shift.'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [
        h('button', { class: 'cp-btn', onClick: async (e9) => { if (optedIn) { go('referral'); return; } e9.currentTarget.disabled = true; e9.currentTarget.textContent = 'Activating…'; try { await agentReferralOptIn(); location.hash = '#referral'; location.reload(); } catch (_) { e9.currentTarget.disabled = false; e9.currentTarget.textContent = 'Try again'; } } }, '\ud83d\ude80 Activate my referral link \u2192'),
        h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => go('earnings') }, 'See how earnings work'),
      ]),
    ]) : null;
    // bl_disp_0304 — IDENTITY VERIFICATION AFTER SUBMISSION.
    // The application form's ID upload is optional and most candidates skip it; once the profile
    // leaves status 'applied' the form is gone, so there was no way to supply it later. LoadBoot
    // verifies the candidate's country and identity so someone who fails the skills test cannot
    // simply re-apply from a fresh account. Writes through dispatcher_submit_id(), which merges
    // into skills server-side — nothing else on the profile is touched.
    const idOnFile = !!((prof.skills || {}).id_doc);
    // bl_disp_0460 — the card used to vanish the moment ANY id_doc existed, so a candidate with a stale, wrong or
    // rejected file had nothing to click on any screen. Now it always renders: orange "action needed" when no ID is on
    // file (bl_disp_0304 unchanged), a calm "on file — upload a different file" variant when one is.
    const idVerifyCard = (function () {
      const sk0 = prof.skills || {};
      const when0 = (function () { try { return sk0.id_uploaded_at ? new Date(sk0.id_uploaded_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; } catch (_) { return ''; } })();
      const st = h('div', { class: 'cp-row-s', style: 'margin-top:8px;color:var(--lbc-x-ink3,#94a3b8);line-height:1.6' }, idOnFile
        ? 'On file: ' + (sk0.id_name || 'your ID') + (when0 ? ', uploaded ' + when0 : '') + '. Choosing a new file replaces it \u00b7 PDF or photo \u00b7 up to 25 MB \u00b7 stored privately.'
        : 'Passport, national ID or driver\u2019s licence \u00b7 PDF or photo \u00b7 up to 25 MB. Stored privately \u2014 only LoadBoot staff can open it.');
      const file = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', class: 'cp-in', style: 'margin-top:10px', onChange: async (e9) => {
        const f9 = e9.target.files && e9.target.files[0]; if (!f9) return;
        file.disabled = true; st.style.color = 'var(--lbc-x-ink3,#94a3b8)'; st.textContent = 'Uploading\u2026';
        try {
          const up = await uploadDocument(f9, 'dispatcher_id');
          const r9 = await dispatcherSubmitId(up.path, up.fileName);
          if (r9 && r9.error) throw new Error(r9.error);
          prof.skills = Object.assign({}, prof.skills || {}, { id_doc: up.path, id_name: up.fileName, id_uploaded_at: new Date().toISOString() });
          st.style.color = 'var(--lbc-x-ok,#4ade80)';
          st.textContent = '\u2713 ' + up.fileName + (idOnFile ? ' received \u2014 it replaces the previous file.' : ' received.') + ' Verification usually completes within one business day.';
        } catch (e10) {
          file.disabled = false; st.style.color = 'var(--lbc-x-danger,#f87171)';
          st.textContent = 'Upload failed \u2014 ' + ((e10 && e10.message) || 'please try again') + '.';
        }
      } });
      // ux-audit A1 (24 Sep 2026): a verified / trial / active dispatcher is past the skills test, so the
      // card says what the ID still gates (the carrier hand-over); on phone it folds to one line so the
      // workspace tabs are not 560px down on every screen.
      const past9 = ['trial', 'verified', 'active'].includes(prof.status);
      const card9 = h('div', { style: 'border-radius:18px;padding:20px 22px;margin-bottom:14px;' + (idOnFile ? 'background:var(--lbc-x-panel,rgba(255,255,255,.03));border:1.5px solid var(--lbc-x-line,rgba(130,165,225,.22))' : 'background:linear-gradient(135deg,rgba(251,146,60,.14),rgba(239,68,68,.08));border:1.5px solid rgba(251,146,60,.5)') }, [
        h('div', { style: 'font-size:.72rem;font-weight:900;letter-spacing:.12em;color:' + (idOnFile ? 'var(--lbc-x-ink3,#94a3b8)' : 'var(--lbc-x-warn,#fdba74)') }, idOnFile ? 'IDENTITY DOCUMENT \u2014 ON FILE' : 'ACTION NEEDED \u2014 IDENTITY VERIFICATION'),
        h('div', { style: 'font-size:1.1rem;font-weight:900;color:var(--lbc-x-ink,#fff);margin:6px 0 4px' }, idOnFile ? 'Your government ID is on file' : past9 ? 'Upload a government ID before your first carrier hand-over' : 'Upload a government ID to continue'),
        h('div', { class: 'cp-row-s', style: 'line-height:1.7' }, idOnFile ? 'Wrong file, unreadable, expired, or LoadBoot asked for a new one? Upload a different file below \u2014 the new upload replaces the current one.' : 'Every LoadBoot dispatcher is verified before a carrier account is handed over \u2014 you will hold that carrier\u2019s authority documents and speak to brokers in their name. We check that the name and country on your application match your ID.' + (past9 ? '' : ' Applications without a verified ID are not moved to the skills test.')),
        idOnFile ? h('div', { style: 'margin-top:10px;font-size:.84rem;font-weight:800;color:var(--lbc-x-ink2,#cbd5e1)' }, 'Upload a different file') : null,
        file, st,
      ]);
      if (idOnFile) return card9;   // calm state never folds into the orange summary
      let phone9 = false; try { phone9 = window.matchMedia('(max-width: 900px)').matches; } catch (_) {}
      if (!(past9 && phone9)) return card9;
      card9.style.marginBottom = '0'; card9.style.borderTopLeftRadius = '0'; card9.style.borderTopRightRadius = '0'; card9.style.borderTop = '0';
      return h('details', { style: 'margin-bottom:12px' }, [
        h('summary', { style: 'list-style:none;cursor:pointer;border-radius:14px;padding:11px 14px;background:linear-gradient(135deg,rgba(251,146,60,.14),rgba(239,68,68,.08));border:1.5px solid rgba(251,146,60,.5);font-weight:800;color:var(--lbc-x-warn,#fdba74);font-size:.84rem;display:flex;align-items:center;gap:8px' }, [h('span', null, '\u26a0'), h('span', { style: 'flex:1' }, 'Government ID still needed \u2014 tap to upload'), h('span', { style: 'opacity:.7' }, '\u25be')]),
        card9,
      ]);
    })();
    // bl_disp_0378 — a rejected applicant gets a premium panel, not a flat status card: the decision,
    // the team's own note, and the named points to close, in that order.
    const rejPanel9 = () => {
      const rr9 = (Array.isArray(prof.reject_reasons) ? prof.reject_reasons : []).filter(Boolean);
      return h('div', { style: 'border-radius:20px;padding:20px 20px 18px;margin-bottom:14px;background:var(--lbc-x-hero,linear-gradient(150deg,#22100c 0%,#152236 58%,#0b1f3d 100%));border:1.5px solid rgba(248,113,113,.45);box-shadow:0 18px 40px -26px rgba(248,113,113,.6)' }, [
        h('div', { style: 'font-size:.7rem;font-weight:900;letter-spacing:.14em;color:var(--lbc-x-danger,#fca5a5)' }, 'LOADBOOT DISPATCH · APPLICATION STATUS'),
        h('div', { style: 'font-size:1.32rem;font-weight:900;color:var(--lbc-x-ink,#fff);margin:7px 0 4px;line-height:1.18' }, 'Not approved at this time'),
        h('div', { class: 'cp-row-s', style: 'line-height:1.65' }, 'Your account stays open and every answer you gave is saved. This is not the end of the road — close the points below, then apply again.'),
        prof.review_note ? h('div', { style: 'margin-top:12px;border-radius:12px;padding:12px 14px;background:var(--lbc-x-field,rgba(2,8,20,.45));border-left:3px solid rgba(248,113,113,.8);font-size:.87rem;color:var(--lbc-x-ink,#e6edf9);line-height:1.7;white-space:pre-wrap' }, [
          h('div', { style: 'font-size:.66rem;font-weight:900;letter-spacing:.12em;color:var(--lbc-x-danger,#fca5a5);margin-bottom:5px' }, 'NOTE FROM THE TEAM'), prof.review_note]) : '',
        rr9.length ? h('div', { style: 'margin-top:13px' }, [
          h('div', { style: 'font-size:.66rem;font-weight:900;letter-spacing:.12em;color:var(--lbc-x-warn,#fdba74);margin-bottom:7px' }, 'WHAT TO CLOSE BEFORE YOU APPLY AGAIN'),
          h('div', { style: 'display:flex;gap:7px;flex-wrap:wrap' }, rr9.map((c9) => h('span', { class: 'cp-pill', style: 'background:rgba(252,83,5,.12);border:1px solid rgba(252,83,5,.45);color:var(--lbc-x-warn,#fdba74);font-weight:700' }, REJ_LABEL[c9] || c9))),
        ]) : '',
      ]);
    };
    const cards = prof.status === 'rejected' ? [rejPanel9()] : [agCard('🧑‍✈️ Your dispatcher status', [
      h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, [h('span', { class: 'cp-pill', style: 'font-weight:800;color:' + st9[0] }, st9[1])]),
      prof.review_note ? h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'Note from the team: ' + prof.review_note) : '',
      prof.base_salary ? h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'Salary terms: base ' + (prof.currency || 'PKR') + ' ' + Number(prof.base_salary).toLocaleString() + ' + ' + (prof.currency || 'PKR') + ' ' + Number(prof.per_truck || 0).toLocaleString() + ' per active truck + performance bonus.') : '',
    ])];
    const statusCard = tourTag(cards[0], 'disp-status'); // keep a stable handle: the unshifts below change cards[0]
    // bl_disp_0318: a rejected applicant gets a real, server-gated way back in (14-day cooldown, max 3).
    if (prof.status === 'rejected') {
      const slot9 = h('div', null, []); cards.push(slot9); // synchronous slot: no dependence on mount timing
      import('../agent/dispatcher-reapply.js').then((m9) => {
        const rc9 = m9.reapplyCard({ h, api: { dispatcherReapply }, prof: prof, onReopened: () => location.reload() });
        slot9.replaceChildren(rc9);
      }).catch(() => {});
    }
    if (referralUpsell) cards.unshift(referralUpsell);
    if (waitBanner) cards.unshift(waitBanner);
    if (idVerifyCard) cards.unshift(idVerifyCard);
    const asg = (d.assignments || []).filter((a9) => a9.status !== 'ended');
    // Dispatcher Workspace (bl_disp_0288): once hired (trial/verified/active) the dashboard IS the
    // workspace — trucks, availability, bookings + RC, commission, thread, packet. Loaded as its own
    // module so the application form / referral code above stays untouched. Falls back to the
    // read-only cards below if the module fails to load (old SW cache, offline).
    // bl_disp_0306: a candidate at skills_test gets the TEST itself here, not a status pill. The
    // e-mail we send is only a button into this screen; the clock and the questions live on the server.
    if (prof.status === 'skills_test') {
      const tHost = h('div', { id: 'dw-test' }, h('div', { class: 'cp-muted' }, 'Opening your test\u2026'));
      mount(host, h('div', null, [idVerifyCard || '', tHost]));
      // bl_disp_0442: once the PASS is released, "Choose your carrier" (the Carrier Fleet Book) comes first
      // and the test result moves one tab over. The server decides eligibility; false = not passed yet.
      try {
        const cyc = await import('../agent/choose-carrier.js');
        const shown = await cyc.mountChooseCarrier(tHost, { testTab: async (h9) => { const m9 = await import('../agent/skills-test.js'); await m9.mountSkillsTest(h9); } });
        if (shown) return;
      } catch (e9) { try { console.warn('[choose-carrier] failed to load', e9); } catch (_) {} }
      try {
        const mod = await import('../agent/skills-test.js');
        await mod.mountSkillsTest(tHost);
        return;
      } catch (e9) {
        try { console.warn('[skills-test] failed to load', e9); } catch (_) {}
        mount(host, h('div', null, [idVerifyCard || '', statusCard,
          agCard('\ud83d\udcdd Skills test', [h('div', { class: 'cp-row-s' }, 'Your test could not be opened here (' + ((e9 && e9.message) || 'load error') + '). Refresh the page, or clear the app cache and sign in again \u2014 your answers are saved on our side.')])]));
        return;
      }
    }
    if (['trial', 'verified', 'active'].includes(prof.status)) {
      const wsHost = h('div', { id: 'dw-host' }, h('div', { class: 'cp-muted' }, 'Opening your workspace…'));
      const cycHost = h('div', { id: 'dw-choose' });
      mount(host, h('div', null, [idVerifyCard || '', statusCard, cycHost, wsHost]));
      // bl_disp_0442: on trial / verified with no carrier yet, the chooser sits above the workspace.
      if (!asg.length && prof.status !== 'active') { import('../agent/choose-carrier.js').then((cyc) => cyc.mountChooseCarrier(cycHost, {})).catch(() => {}); }
      try {
        const mod = await import('../agent/dispatcher-workspace.js');
        await mod.mountDispatcherWorkspace(wsHost, {});
        return;
      } catch (e9) {
        try { console.warn('[dispatcher-workspace] failed to load', e9); } catch (_) {}
        mount(wsHost, h('div', { class: 'cp-card' }, [h('div', { class: 'cp-cardhead' }, h('h3', null, 'Workspace unavailable')), h('div', { class: 'cp-row-s' }, 'Could not open the dispatcher workspace (' + ((e9 && e9.message) || 'load error') + '). Pull to refresh, or clear the app cache and sign in again.')]));
        return;
      }
    }
    if (asg.length) {
      cards.push(agCard('🚚 Your assigned carriers (' + asg.length + ')', asg.map((a9) => {
        const s9 = a9.sop || {};
        return h('div', { style: 'padding:10px 0;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.06))' }, [
          h('div', { style: 'display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap' }, [h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, a9.carrier || 'Carrier'), h('span', { class: 'cp-pill', style: 'color:var(--lbc-x-ok,#4ade80)' }, (a9.trucks || 0) + ' trucks · ' + a9.status)]),
          h('div', { class: 'cp-row-s', style: 'margin-top:6px;line-height:1.7' }, [
            s9.scope_value ? h('div', { style: 'color:var(--lbc-x-link,#7cc0ff)' }, '⚖️ Your scope: ' + s9.scope_value + ' — only source loads that fit this scope.') : '',
            s9.lanes ? h('div', null, 'Lanes: ' + s9.lanes) : '',
            s9.min_rate ? h('div', null, 'Min rate/mile: ' + s9.min_rate) : '',
            s9.equipment ? h('div', null, 'Equipment: ' + s9.equipment) : '',
            s9.home_time ? h('div', null, 'Home-time: ' + s9.home_time) : '',
            s9.rules ? h('div', null, 'Rules: ' + s9.rules) : '',
            !s9.lanes && !s9.rules && !s9.scope_value ? h('div', { class: 'cp-muted' }, 'SOP will appear here once the Command Center sets it.') : '',
          ]),
        ]);
      })));
      if (d.salary) cards.push(agCard('💵 Latest salary', [h('div', { class: 'cp-row-s' }, (d.salary.currency || 'PKR') + ' ' + Number(d.salary.total || 0).toLocaleString() + ' · ' + (d.salary.active_trucks || 0) + ' trucks · ' + d.salary.status)]));
    } else if (prof.status === 'active' || prof.status === 'verified') {
      cards.push(agCard('🚚 Assigned carriers', [h('div', { class: 'cp-muted' }, 'No carrier assigned yet — you’ll be notified the moment the Command Center assigns one.')]));
    }
    if (prof.status !== 'rejected') cards.push(agCard('⚖️ Compliance rules — never break these', [h('div', { class: 'cp-row-s', style: 'line-height:1.9' }, [
      h('div', null, '✓ Book every load under the CARRIER’s own authority (rate con names the carrier, not you or LoadBoot).'),
      h('div', null, '✓ Source loads only within your assigned SCOPE for each carrier — never take a load two of your carriers could both haul.'),
      h('div', null, '✓ Go through a broker for freight — never solicit shippers directly.'),
      h('div', null, '✕ Never touch or route freight money — the broker pays the carrier/factor; LoadBoot bills its fee to the carrier.'),
      h('div', null, '✕ Never re-broker or re-assign a booked load to another carrier.'),
      h('div', null, '✕ Never accept a load first and then hunt for a truck.'),
      h('div', { class: 'cp-muted', style: 'margin-top:4px' }, 'These keep you a bona fide agent of the carrier (FMCSA 88 FR 39368), not an unlicensed broker. Questions: hello@loadboot.com'),
    ])], 'disp-rules'));
    if (['screening', 'skills_test', 'trial', 'verified'].includes(prof.status)) cards.splice(1, 0, tourTag(dSteps(prof.status), 'disp-steps'));
    cards.push(tourTag(dAcademy(), 'disp-academy'));
    mount(host, h('div', null, cards));
  }

  // bl_agent_0402 — Referral Partner home (../agent/referral-home.js) and the first-visit track chooser.
  async function renderReferralHome(host) {
    try {
      const mod = await import('../agent/referral-home.js');
      await mod.mountReferralHome(host, { h, mount, icon, feed, go, isVerified, api: { agentChainStatus, agentPayoutCenter, agentSetIntent, agentReferralOptIn, agentReferralActivity } });
    } catch (e9) { try { console.warn('[referral-home] failed to load', e9); } catch (_) {} mount(host, h('div', { class: 'cp-card' }, [h('div', { class: 'cp-cardhead' }, h('h3', null, 'Referral home unavailable')), h('div', { class: 'cp-row-s' }, 'Could not open the referral home. Reload the page; if it persists, write to hello@loadboot.com.')])); }
  }
  function renderTrackChooser(host) {
    const card9 = (ic9, t9, s9, b9, cls9, on9) => h('div', { class: 'cp-card', style: 'padding:22px' }, [
      h('div', { style: 'font-size:2rem' }, ic9), h('div', { style: 'font-size:1.15rem;font-weight:900;color:var(--lbc-x-ink,#fff);margin:6px 0 4px' }, t9), h('div', { class: 'cp-row-s', style: 'line-height:1.6' }, s9),
      h('button', { class: 'cp-btn' + cls9, style: 'margin-top:14px', onClick: on9 }, b9)]);
    mount(host, h('div', null, [
      h('div', { style: 'margin:4px 0 14px' }, [h('div', { style: 'font-size:1.35rem;font-weight:900;color:var(--lbc-x-ink,#fff)' }, 'Welcome — pick your track'), h('div', { class: 'cp-row-s' }, 'One account, two ways to work with LoadBoot. Choose one now; you can add the other any time from your dashboard.')]),
      h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px' }, [
        card9('🧑‍✈️', 'Work as a Dispatcher', 'Book loads for US carriers under LoadBoot. Commission trial first, then a written package. Own load-board access required.', 'Start my application →', '', async (e9) => { e9.currentTarget.disabled = true; try { await agentSetIntent('dispatcher'); } catch (_) {} location.reload(); }),
        card9('⚡', 'Earn 1% as a Referral Partner', 'Share your personal link. Every carrier, broker or shipper you bring in pays you 1% of every delivered load — for as long as they move freight.', 'Activate my referral link →', ' ghost', async (e9) => { e9.currentTarget.disabled = true; try { await agentReferralOptIn(); location.hash = '#dashboard'; } catch (_) {} location.reload(); }),
        card9('🤝', 'Do both', 'Apply as a dispatcher and activate your 1% referral link on the same account — two ways to earn.', 'Start both →', ' ghost', async (e9) => { e9.currentTarget.disabled = true; try { await agentSetIntent('both'); } catch (_) {} location.reload(); }),
      ]),
    ]));
  }
  async function render() {
    const k = feed.kpis || {}; const tt = feed.totals || {};
    if (tab === 'dashboard') {
      if (refOnly) await renderReferralHome(content);
      else if (noTrack) renderTrackChooser(content);
      else await renderDispatcherHome(content);
    } else if (tab === 'referral') {
      // dispatcher + referral partner: the live money home sits on top of the program tab
      const refHome9 = h('div'); if (!refOnly) { refHome9.style.marginBottom = '14px'; renderReferralHome(refHome9); }
      const notices = (Array.isArray(feed.notices) ? feed.notices : []).slice(0, 8);
      // ---- verification status card — front and centre until fully approved ----
      const obDone = {
        identity: !!(obProfile && (obProfile.full_name || '').trim() && (obProfile.phone || '').trim()),
        network: !!(obProfile && obProfile.network && Object.keys(obProfile.network).length),
        payout: !!(obProfile && (obProfile.payout_method || '').trim() && (obProfile.tax_form || '').trim()),
        signed: !!(obProfile && obProfile.agreement_signed_at),
      };
      const obCount = Object.values(obDone).filter(Boolean).length;
      const obStep = (lbl9, ok9) => h('span', { style: 'display:inline-flex;align-items:center;gap:6px;font-size:.8rem;font-weight:700;color:' + (ok9 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-ink3,#94a3b8)') }, (ok9 ? '✓ ' : '○ ') + lbl9);
      const verifyCard =
        obStatus === 'approved' ? h('div', { style: 'background:rgba(34,197,94,.1);border:1px solid rgba(34,197,94,.35);border-radius:12px;padding:10px 14px;font-weight:800;color:var(--lbc-x-ok,#4ade80);margin-bottom:12px' }, [icon('shield',15),' Verified partner — payouts unlocked.'])
        : obStatus === 'under_review' ? h('div', { style: 'background:rgba(8,131,247,.1);border:1px solid rgba(8,131,247,.4);border-radius:14px;padding:14px 16px;margin-bottom:12px' }, [
            h('div', { style: 'font-weight:800;color:var(--lbc-x-link,#7cc0ff)' }, '⏳ Verification UNDER REVIEW'),
            h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, 'LoadBoot dispatch is reviewing your application — usually under 24 hours. Your link works; earnings switch on at approval.')])
        : obStatus === 'info_needed' ? h('div', { style: 'background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.45);border-radius:14px;padding:14px 16px;margin-bottom:12px' }, [
            h('div', { style: 'font-weight:800;color:var(--lbc-x-gold,#fbbf24)' }, [icon('alert',15),' Verification — more info needed']),
            h('div', { class: 'cp-row-s', style: 'margin:4px 0 8px' }, (obProfile && obProfile.review_note) || ''),
            h('button', { class: 'cp-btn cp-btn-sm', onClick: () => go('verify') }, 'Update & resubmit →')])
        : obStatus === 'rejected' ? h('div', { style: 'background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.45);border-radius:14px;padding:14px 16px;margin-bottom:12px;color:var(--lbc-x-danger,#fca5a5);font-weight:700' }, '✕ Application not approved — ' + ((obProfile && obProfile.review_note) || 'contact support.'))
        : h('div', { style: 'background:linear-gradient(120deg,rgba(252,83,5,.14),rgba(8,131,247,.1));border:1.5px solid rgba(252,83,5,.5);border-radius:14px;padding:16px 18px;margin-bottom:12px' }, [
            h('div', { style: 'display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center' }, [
              h('div', null, [
                h('div', { style: 'font-weight:900;font-size:1.02rem;color:var(--lbc-x-ink,#fff)' }, [icon('shield',15), ' Complete your verification — ' + obCount + ' of 4 steps done']),
                h('div', { style: 'display:flex;gap:14px;flex-wrap:wrap;margin-top:8px' }, [
                  obStep('Identity', obDone.identity), obStep('Network', obDone.network), obStep('Payout & tax', obDone.payout), obStep('Agreement signed', obDone.signed)]),
                h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'Earnings stay locked until LoadBoot approves you. Your link works meanwhile — joins are recorded.'),
              ]),
              h('button', { class: 'cp-btn', style: 'background:#FC5305;flex:none', onClick: () => go('verify') }, obCount ? 'Continue verification →' : 'Start verification →'),
            ]),
            h('div', { style: 'height:6px;border-radius:99px;background:var(--lbc-x-panel,rgba(255,255,255,.08));margin-top:12px;overflow:hidden' },
              h('div', { style: 'height:100%;width:' + (obCount * 25) + '%;border-radius:99px;background:linear-gradient(90deg,#FC5305,#4ade80)' })),
          ]);
      const refKids9 = [refHome9,
        verifyCard,
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px' }, [
          tile9('Referred', String(k.referred || 0)), tile9('Brokers', String(k.brokers || 0)), tile9('Shippers', String(k.shippers || 0)), tile9('Carriers', String(k.carriers || 0)),
          tile9('Clearing', money9(tt.accrued)), tile9('Payable', money9(tt.payable), true), tile9('Paid', money9(tt.paid), true)]),
        banner9(),
        h('div', { style: 'height:12px' }),
        linkCard(),
        agCard('📈 How your money works — tap any line to open it', [
          (() => {
            const det9 = (icon9, title9, body9) => {
              const d9 = h('details', { style: 'border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:11px;margin-top:6px;background:var(--lbc-x-panel,rgba(255,255,255,.03));overflow:hidden' }, [
                h('summary', { style: 'cursor:pointer;padding:10px 13px;font-weight:800;font-size:.88rem;list-style:none;display:flex;gap:9px;align-items:center' }, [h('span', null, icon9), h('span', { style: 'flex:1' }, title9), h('span', { style: 'color:var(--lbc-x-ink3,#7f92b3);font-weight:900' }, '▾')]),
                h('div', { style: 'padding:0 13px 12px;color:var(--lbc-x-ink2,#b9c6da);font-size:.84rem;line-height:1.75' }, body9),
              ]);
              return d9;
            };
            return h('div', null, [
              det9('🔗', 'STEP 1 — Share your link (client becomes YOURS, permanently)',
                'Your link (loadboot.com/?ref=' + (feed.code || 'YOURCODE') + ') is your ownership record. The moment a broker, shipper or carrier signs up through it, the system ties them to you FOREVER — no paperwork, no claims later. They cannot be "taken" by another agent, and it costs them nothing.'),
              det9('🤝', 'STEP 2 — Your clients start moving freight',
                'As soon as a client you referred moves freight on LoadBoot, you’re earning — carrier, broker or shipper, any side you brought counts. No pairing to complete, no switch to flip.'),
              det9('🚚', 'STEP 3 — A load DELIVERS → commission is born',
                'Only a COMPLETED transaction pays: GPS-verified delivery with POD. Booked-but-cancelled = $0. It counts when ANY side is yours — your broker\u2019s load delivered by any carrier ✓, your carrier delivering anyone\u2019s load ✓, your own posted load ✓. The instant delivery is verified, your 1% is calculated on the GROSS load value and appears in Earnings with an in-app alert + email.'),
              det9('⏳', 'STEP 4 — 15-day clearing (why the wait?)',
                'Freight has disputes, claims and reversals. The 15-day window lets every load settle cleanly — it protects YOU too: once cleared, that money is firmly yours. Ledger shows it as "Accrued" during clearing, then it flips to PAYABLE automatically.'),
              det9('🏦', 'STEP 5 — Monthly payout to your VERIFIED account',
                'Payable balance ≥ $100 → request payout from the Payouts tab (or it goes out on the monthly run). Money goes only to the account you verified in onboarding (that\u2019s why we take the ID + bank proof — nobody can redirect your money). W-9/W-8BEN keeps you tax-clean; US persons get a 1099.'),
              h('div', { style: 'margin:14px 0 4px;font-weight:900;font-size:.8rem;letter-spacing:.08em;color:var(--lbc-x-ink3,#7f92b3)' }, 'THE 5 LEVELS — TAP EACH TO SEE THE MATH'),
              det9('🥇', 'LEVEL 1 — your direct clients · 1.00%',
                'Every delivered load your OWN referrals (or your own posted loads) touch. Example: your broker moves 20 loads/month averaging $2,400 → $48,000 moved → YOU earn $480 every month from that one relationship. This is your bread and butter.'),
              det9('🥈', 'LEVEL 2 — agents YOU recruit · 0.50%',
                'Share the SAME link with other dispatchers — when they become agents, they are your Level-2 team. You earn 0.50% on everything their chains deliver, without touching their work. Example: your recruit\u2019s chain moves $50,000/month → you earn $250/month extra, forever.'),
              det9('🥉', 'LEVEL 3 — your recruits\u2019 recruits · 0.25%',
                'When YOUR agents build their own teams, you earn on that too. Example: 3 level-3 agents each moving $40,000/month → $120,000 × 0.25% = $300/month — from people you may have never met.'),
              det9('4️⃣', 'LEVEL 4 · 0.15%  —  and  5️⃣ LEVEL 5 · 0.10%',
                'The tree keeps paying five levels deep. Individually small, but a healthy tree compounds: 10 agents at L4–L5 moving $30,000 each = $300,000 × ~0.12% ≈ $375/month of pure override. Build the network once — it pays while you sleep.'),
              h('div', { class: 'cp-row-s', style: 'margin-top:10px;background:rgba(34,197,94,.08);border:1px solid rgba(34,197,94,.25);border-radius:10px;padding:9px 12px' },
                '💡 The whole engine is automatic: joins, tracking, commission math, clearing, notifications, emails — the software does it. Your only job: bring good people and keep them winning.'),
            ]);
          })(),
        ]),
                agCard('🔔 Latest activity', notices.length ? notices.map((n) => h('div', { class: 'cp-row-s', style: 'padding:5px 0;border-bottom:1px dashed var(--lbc-x-line,rgba(148,163,184,.2))' }, (n.at ? fmtWhen9(n.at) + ' — ' : '') + (n.title || '') + (n.body ? ' · ' + n.body : ''))) : [h('div', { class: 'cp-muted' }, 'Joins, posted loads, bookings and deliveries land here the moment they happen.')]),
      ];
      // ux-audit A3 (24 Sep 2026): with the live referral home on top (dispatcher + partner), the legacy
      // block below it repeated the link card, the seven tiles and the activity list — 4,969px on a phone.
      // Keep what the home does not have: the pending-verification card, Invite by email, the explainer.
      const refShown9 = refOnly ? refKids9 : [refKids9[0], obStatus === 'approved' ? null : refKids9[1],
        h('div', { style: 'margin:0 0 12px' }, h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#FC5305', onClick: inviteModal9 }, [icon('mail', 15), ' Invite by email'])),
        refKids9[6]];
      mount(content, h('div', null, refShown9.filter(Boolean)));
    } else if (tab === 'verify') {
      // ---- VERIFICATION CENTER shared widgets (tracker + CC thread) ----
      const obDocs9 = (ob && ob.docs) || {};
      const itemRow9 = (lbl9, ok9, hint9) => h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, lbl9), hint9 ? h('div', { class: 'cp-row-s' }, hint9) : null].filter(Boolean)),
        ok9 ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, '✓ on file') : h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171)' }, '✕ missing'),
      ]);
      const trackerCard9 = () => agCard('📋 Submission tracker — what CC sees', [
        itemRow9('Identity (name + mobile)', !!(obProfile && (obProfile.full_name || '').trim() && (obProfile.phone || '').trim())),
        itemRow9('Full address + country', !!(obProfile && (obProfile.country || '').trim() && (obProfile.street || '').trim() && (obProfile.city || '').trim())),
        itemRow9('Network profile', !!(obProfile && obProfile.network && Object.keys(obProfile.network).length), 'lanes/equipment — matching engine seed'),
        itemRow9('Payout method + tax form', !!(obProfile && (obProfile.payout_method || '').trim() && (obProfile.tax_form || '').trim())),
        (() => { const st9 = obDocs9.id_doc_status || 'pending';
          return h('div', { class: 'cp-row' }, [
            h('div', null, [h('div', { class: 'cp-row-t' }, 'Government photo ID'), st9 === 'rejected' && obDocs9.id_doc_reason ? h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#f87171)' }, '✕ ' + obDocs9.id_doc_reason + ' — re-upload in step 3') : null].filter(Boolean)),
            !obDocs9.id_doc ? h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171)' }, '✕ missing')
              : st9 === 'accepted' ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, '✓ accepted')
              : st9 === 'rejected' ? h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171)' }, '✕ rejected')
              : h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.15);color:var(--lbc-x-gold,#fbbf24)' }, '⏳ pending review')]); })(),
        (() => { const st9 = obDocs9.bank_doc_status || 'pending';
          return h('div', { class: 'cp-row' }, [
            h('div', null, [h('div', { class: 'cp-row-t' }, 'Bank proof document'), st9 === 'rejected' && obDocs9.bank_doc_reason ? h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#f87171)' }, '✕ ' + obDocs9.bank_doc_reason + ' — re-upload in step 3') : null].filter(Boolean)),
            !obDocs9.bank_doc ? h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171)' }, '✕ missing')
              : st9 === 'accepted' ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, '✓ accepted')
              : st9 === 'rejected' ? h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171)' }, '✕ rejected')
              : h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.15);color:var(--lbc-x-gold,#fbbf24)' }, '⏳ pending review')]); })(),
        itemRow9('Agent Agreement e-signed', !!(obProfile && obProfile.agreement_signed_at), obProfile && obProfile.agreement_name ? 'signed: ' + obProfile.agreement_name : null),
      ]);
      const tl9 = () => { const steps9 = [['Submitted', ['under_review','info_needed','approved','rejected'].includes(obStatus)], ['Under review', ['under_review','info_needed'].includes(obStatus) || obStatus === 'approved' || obStatus === 'rejected'], ['Decision', obStatus === 'approved' || obStatus === 'rejected' || obStatus === 'info_needed'], ['Active', obStatus === 'approved']];
        return h('div', { style: 'display:flex;gap:6px;margin-bottom:12px' }, steps9.map(([nm9, on9], i9) => h('div', { style: 'flex:1;text-align:center;font-size:.68rem;font-weight:800;padding:7px 4px;border-radius:9px;background:' + (on9 ? (nm9 === 'Active' ? 'rgba(34,197,94,.2)' : 'rgba(8,131,247,.2)') : 'var(--lbc-x-panel,rgba(255,255,255,.05))') + ';color:' + (on9 ? (nm9 === 'Active' ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-link,#7cc0ff)') : 'var(--lbc-x-ink3,#64748b)') }, (i9 + 1) + '. ' + nm9))); };
      const threadCard9 = () => { const host9 = agCard('💬 Talk to LoadBoot dispatch — about YOUR verification', [h('div', { class: 'cp-muted' }, 'Loading…')]);
        (async () => {
          let msgs9 = []; try { msgs9 = (await agentMsgList()) || []; } catch (_) {}
          const list9 = h('div', { style: 'max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:6px;padding:4px 0' },
            msgs9.length ? msgs9.map((m9) => h('div', { style: 'max-width:85%;padding:8px 12px;border-radius:12px;font-size:.85rem;line-height:1.55;' + (m9.sender === 'agent' ? 'align-self:flex-end;background:rgba(8,131,247,.2);color:var(--lbc-x-ink,#dbeafe)' : 'align-self:flex-start;background:var(--lbc-x-panel,rgba(255,255,255,.07));color:var(--lbc-x-ink,#e6edf8)') }, [
              h('div', null, m9.body), h('div', { style: 'font-size:.62rem;opacity:.6;margin-top:3px' }, (m9.sender === 'agent' ? 'You' : 'LoadBoot dispatch') + ' · ' + (m9.at ? fmtWhen9(m9.at) : ''))]))
            : [h('div', { class: 'cp-muted' }, 'No messages yet — ask anything about your verification, documents or the program. Dispatch replies here and you get a notification.')]);
          const inp9 = h('input', { class: 'cp-in', placeholder: 'Type a message to dispatch…', style: 'flex:1;margin:0' });
          const send9 = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev9) => {
            if (!inp9.value.trim()) return; const b9 = ev9.currentTarget; b9.disabled = true;
            try { await agentMsgSend(inp9.value.trim()); inp9.value = ''; render(); } catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
          } }, 'Send');
          mount(host9, [h('div', { class: 'cp-cardhead' }, [h('h3', null, '💬 Talk to LoadBoot dispatch')]), list9, h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, [inp9, send9])]);
        })();
        return host9; };
      // Seed the wizard from the saved profile. payout_details is a nested jsonb, so
      // flatten it back onto the flat payout_* keys the fields bind to — otherwise an
      // agent re-opening the form sees empty boxes and re-types (or loses) their details.
      const pdSeed9 = (obProfile && obProfile.payout_details) || {};
      const W = window.__agw = window.__agw || { step: 0, d: Object.assign({ full_name: feed.name || '', network: {} }, obProfile || {}, {
        payout_title: pdSeed9.account_title || '', payout_bank: pdSeed9.bank_name || '', payout_email: pdSeed9.email || '',
        payout_routing: pdSeed9.routing || '', payout_account: pdSeed9.account || '', payout_wallet: pdSeed9.wallet || '',
        payout_iban: pdSeed9.iban || '', payout_swift: pdSeed9.swift || '', payout_bank_addr: pdSeed9.bank_address || '',
        payout_ben_addr: pdSeed9.beneficiary_address || '', payout_other: pdSeed9.other || '',
        id_doc: pdSeed9.id_doc || null, id_doc_name: pdSeed9.id_doc_name || null,
        bank_doc: pdSeed9.bank_doc || null, bank_doc_name: pdSeed9.bank_doc_name || null,
        tax_class: (pdSeed9.tax || {}).classification || '', tax_tin: (pdSeed9.tax || {}).tin || '',
        tax_biz: (pdSeed9.tax || {}).business_name || '', tax_citizen: (pdSeed9.tax || {}).citizenship || '',
        tax_dob: (pdSeed9.tax || {}).dob || '',
      }) };
      const d = W.d;
      // Staff asked this agent for missing receiving details. Without this branch the
      // under-review screen below would lock them out of the very form they must fix.
      const req9 = pdSeed9.details_requested || null;
      const needsFix9 = pdSeed9.payout_status === 'info_requested' || pdSeed9.payout_status === 'rejected';
      const stEl = (st9, note9, tone9) => h('div', { style: 'background:' + (tone9 === 'ok' ? 'rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.4)' : tone9 === 'warn' ? 'rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.4)' : 'rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4)') + ';border-radius:12px;padding:12px 14px;font-weight:700;color:var(--lbc-x-ink,#e6edf8)' }, [h('b', null, st9), note9 ? h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, note9) : null]);
      if (obStatus === 'under_review' && needsFix9 && !W.editPayout) {
        const fields9 = (req9 && Array.isArray(req9.fields)) ? req9.fields : [];
        mount(content, h('div', null, [tl9(), agCard('🛡 Verification status', [
          stEl('📋 ACTION NEEDED — payout details', 'Your application is with us, but we cannot approve your payout method until the details below are on file. Everything else is done.', 'warn'),
          fields9.length ? h('div', { style: 'margin-top:10px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.35);border-radius:12px;padding:12px 14px;color:var(--lbc-x-gold,#fcd9a2)' }, [
            h('b', null, 'We still need:'),
            h('ul', { style: 'margin:6px 0 0;padding-left:20px;line-height:1.7' }, fields9.map((f9) => h('li', null, String(f9)))),
            (req9 && req9.note) ? h('div', { style: 'margin-top:8px;font-style:italic' }, String(req9.note)) : null,
          ].filter(Boolean)) : null,
          h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:12px;background:#0883F7', onClick: () => { W.editPayout = true; W.step = 2; render(); } }, '✏️ Add my payout details'),
        ].filter(Boolean)), trackerCard9(), threadCard9()])); return;
      }
      if (obStatus === 'under_review' && !W.editPayout) { mount(content, h('div', null, [tl9(), agCard('🛡 Verification status', [stEl('⏳ UNDER REVIEW', 'LoadBoot dispatch is reviewing your application — usually under 24 hours. You will get an in-app + email decision. Your link works meanwhile; earnings switch on at approval.', 'warn'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px;background:#0883F7', onClick: agreementPdf9 }, '⬇ Signed agreement (PDF)'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px;margin-left:8px;background:#0883F7', onClick: taxPdf9 }, '⬇ Signed tax form (PDF)')]), trackerCard9(), threadCard9()])); return; }
      if (obStatus === 'approved') { mount(content, h('div', null, [tl9(), agCard('🛡 Verification status', [stEl('✅ VERIFIED', 'You earn 1% on every delivered load your referred clients move.', 'ok'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px;background:#0883F7', onClick: agreementPdf9 }, '⬇ Signed agreement (PDF)'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px;margin-left:8px;background:#0883F7', onClick: taxPdf9 }, '⬇ Signed tax form (PDF)')]), trackerCard9(), threadCard9()])); return; }
      if (obStatus === 'rejected') { mount(content, h('div', null, [tl9(), agCard('🛡 Verification status', [stEl('✕ NOT APPROVED', (obProfile && obProfile.review_note) || 'Contact support for details.', 'bad')]), threadCard9()])); return; }
      const fld = (lbl9, key9, ph9, type9) => { const i9 = h('input', { class: 'cp-in', type: type9 || 'text', placeholder: ph9 || '' }); i9.value = d[key9] || ''; i9.oninput = () => { d[key9] = i9.value; }; return h('div', { style: 'flex:1;min-width:200px' }, [h('label', { class: 'cp-lbl' }, lbl9), i9]); };
      const steps9 = ['Identity', 'Your network', 'Payout & agreement'];
      const bar9 = h('div', { style: 'display:flex;gap:8px;margin-bottom:14px' }, steps9.map((nm9, i9) => h('div', { style: 'flex:1;text-align:center;font-size:.72rem;font-weight:800;padding:7px;border-radius:9px;background:' + (i9 === W.step ? '#0883F7' : 'var(--lbc-x-panel,rgba(255,255,255,.06))') + ';color:' + (i9 === W.step ? '#fff' : 'var(--lbc-x-ink3,#7f92b3)') }, (i9 + 1) + '. ' + nm9)));
      const err9 = h('div', { class: 'cp-err' });
      let body9;
      if (W.step === 0) {
        const COUNTRIES9 = ['United States','Canada','Mexico','Pakistan','India','Bangladesh','Philippines','United Kingdom','Ireland','Germany','France','Spain','Portugal','Italy','Netherlands','Poland','Ukraine','Romania','Turkey','Russia','Georgia','Armenia','UAE','Saudi Arabia','Qatar','Egypt','Morocco','Nigeria','Ghana','Kenya','South Africa','Brazil','Argentina','Colombia','Peru','Chile','Venezuela','Indonesia','Malaysia','Vietnam','Thailand','China','Japan','South Korea','Sri Lanka','Nepal','Australia','New Zealand','Other'];
        const cSel9 = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'Country *')].concat(COUNTRIES9.map((c9) => h('option', { value: c9 }, c9))));
        cSel9.value = d.country || ''; cSel9.onchange = () => { d.country = cSel9.value; };
        body9 = h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap' }, [
          fld('Full name *', 'full_name', 'Your legal name'), fld('Mobile (with country code) *', 'phone', '+92 300 1234567'),
          h('div', { style: 'flex:1;min-width:200px' }, [h('label', { class: 'cp-lbl' }, 'Country *'), cSel9]),
          fld('Street address *', 'street', 'house/street'), fld('City *', 'city', ''), fld('State / Region', 'state', ''), fld('ZIP / Postal code', 'zip', ''),
          fld('Agency / company (optional)', 'agency', ''), fld('Website / LinkedIn (optional)', 'website', '')]);
      }
      else if (W.step === 1) {
        if (!d.network) d.network = {};
        const chk9 = (lbl9, key9) => { const c9 = h('input', { type: 'checkbox' }); c9.checked = !!d.network[key9]; c9.onchange = () => { d.network[key9] = c9.checked; }; return h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:.9rem;font-weight:700' }, [c9, lbl9]); };
        const nfld9 = (lbl9, key9, ph9) => { const i9 = h('input', { class: 'cp-in', placeholder: ph9 || '' }); i9.value = d.network[key9] || ''; i9.oninput = () => { d.network[key9] = i9.value; }; return h('div', { style: 'flex:1;min-width:200px' }, [h('label', { class: 'cp-lbl' }, lbl9), i9]); };
        body9 = h('div', null, [
          fld('Years in dispatch / freight', 'years_exp', 'e.g. 3', 'number'),
          h('div', { class: 'cp-lbl', style: 'margin-top:10px' }, 'Who do you already know? (matching engine uses this)'),
          h('div', { style: 'display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 10px' }, [chk9('Brokers', 'has_brokers'), chk9('Carriers', 'has_carriers'), chk9('Shippers', 'has_shippers')]),
          h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap' }, [nfld9('Lanes you know', 'lanes', 'e.g. TX → Southeast, Midwest reefer'), nfld9('Equipment', 'equipment', 'e.g. dry van, reefer, flatbed')]),
        ]);
      } else {
        const sel9 = h('select', { class: 'cp-in' }, [['', 'Choose payout method *'], ['payoneer', '\u2b50 Payoneer account \u2014 fastest, recommended'], ['local_bank', '\U0001f3e6 My local bank \u2014 paid via Payoneer'], ['ach', '\U0001f3e6 US bank account (ACH) \u2014 US agents'], ['crypto', 'USDT (TRC-20) \u2014 network fee applies'], ['other', 'Request another method \u2014 reviewed by our team']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
        sel9.value = d.payout_method || ''; sel9.onchange = () => { d.payout_method = sel9.value; render(); };
        const tax9 = h('select', { class: 'cp-in' }, [['', 'Tax form *'], ['w9', 'W-9 (US person)'], ['w8ben', 'W-8BEN (non-US)']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
        tax9.value = d.tax_form || ''; tax9.onchange = () => { d.tax_form = tax9.value; render(); };
        const signI = h('input', { class: 'cp-in', placeholder: 'Type your FULL LEGAL NAME to sign' }); signI.value = d.agreement_name || ''; signI.oninput = () => { d.agreement_name = signI.value; };
        body9 = h('div', null, [
          h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap' }, [
            h('div', { style: 'flex:1;min-width:200px' }, [h('label', { class: 'cp-lbl' }, 'Payout method *'), sel9]),
            d.payout_method ? fld('Account title \u2014 must match your legal name & ID *', 'payout_title', 'exact name on the account') : null,
            // PAYONEER (default for non-US): we pay the Payoneer account; the agent withdraws to their own
            // local bank INSIDE Payoneer. We never hold a foreign IBAN — that is what fails on US wires.
            d.payout_method === 'payoneer' ? fld('Payoneer account email *', 'payout_email', 'the email your Payoneer account is registered with') : null,
            d.payout_method === 'payoneer' ? fld('Payoneer customer ID (optional)', 'payout_account', 'from Payoneer \u2192 Settings') : null,
            // LOCAL BANK — allowed, because Payoneer delivers a local bank transfer in 190+ countries.
            d.payout_method === 'local_bank' ? fld('Bank name *', 'payout_bank', 'e.g. Bank Alfalah, HBL, Meezan') : null,
            d.payout_method === 'local_bank' ? fld('IBAN / account number *', 'payout_iban', 'as printed on your statement') : null,
            d.payout_method === 'local_bank' ? fld('SWIFT / BIC (optional)', 'payout_swift', 'we look it up from the bank name if you leave it blank') : null,
            d.payout_method === 'local_bank' ? fld('Bank branch address *', 'payout_bank_addr', 'city, country') : null,
            d.payout_method === 'ach' ? fld('Bank name *', 'payout_bank', 'e.g. Chase') : null,
            d.payout_method === 'ach' ? fld('Routing # *', 'payout_routing', '9 digits') : null,
            d.payout_method === 'ach' ? fld('Account # *', 'payout_account', '') : null,
            d.payout_method === 'crypto' ? fld('USDT TRC-20 wallet address *', 'payout_wallet', 'starts with T\u2026 (Tron network only)') : null,
            d.payout_method === 'other' ? fld('Which method, and why? *', 'payout_other', 'e.g. Wise account in my legal name \u2014 Payoneer is unavailable in my country') : null,
            // OTHER \u2014 the reason alone is not payable. A reviewer can only approve an
            // alternative rail if the actual receiving coordinates are here; without them
            // the payout run fails silently weeks later. Same fields a US bank asks for on
            // an international wire.
            d.payout_method === 'other' ? fld('Provider / bank name *', 'payout_bank', 'e.g. Revolut Bank UAB, Wise, Bank of Georgia') : null,
            d.payout_method === 'other' ? fld('IBAN / account number *', 'payout_iban', 'exactly as your provider shows it') : null,
            d.payout_method === 'other' ? fld('SWIFT / BIC *', 'payout_swift', 'e.g. REVOLT21 \u2014 your provider lists this under \u201creceive internationally\u201d') : null,
            d.payout_method === 'other' ? fld('Provider / bank address *', 'payout_bank_addr', 'street, city, country of the provider') : null,
            d.payout_method === 'other' ? fld('Your address (as registered with the provider) *', 'payout_ben_addr', 'street, city, postcode, country') : null,
            h('div', { style: 'flex:1;min-width:200px' }, [h('label', { class: 'cp-lbl' }, 'Tax form *'), tax9]),
          ].filter(Boolean)),
          // PAYOUT GUIDANCE — honest about what actually works cross-border, and what it costs.
          d.payout_method ? h('div', { style: 'margin-top:10px;background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.28);border-radius:12px;padding:11px 14px;font-size:.84rem;line-height:1.65;color:var(--lbc-x-ink2,#cbd5e1)' },
            d.payout_method === 'payoneer' ? [h('b', null, '\u2b50 Why Payoneer'), ' \u2014 we send USD to your Payoneer account, then you withdraw to your own local bank in your own currency. Payoneer\u2019s standard withdrawal fee is a small fixed amount (about US$1.50 per withdrawal on USD accounts; currency conversion is charged separately by Payoneer). ', h('b', null, 'LoadBoot adds no fee.'), ' Open a free account at payoneer.com first, then paste that email here \u2014 it must be in the same legal name as your ID.']
            : d.payout_method === 'local_bank' ? [h('b', null, '\U0001f3e6 Your own local bank, paid through Payoneer'), ' \u2014 we send the payout through Payoneer\u2019s local transfer rail, so it lands in your normal bank account in your own currency, usually in 1\u20133 business days. Payoneer\u2019s standard fee applies (about US$1.50 fixed on USD withdrawals; currency conversion charged separately). ', h('b', null, 'The account must be a real bank account in your own legal name'), ' \u2014 mobile wallets are not banks and cannot receive it.']
            : d.payout_method === 'ach' ? [h('b', null, 'US bank (ACH)'), ' \u2014 free, arrives in 1\u20133 business days. Only for accounts held at a US bank in your legal name.']
            : d.payout_method === 'crypto' ? [h('b', null, 'USDT on the Tron (TRC-20) network only'), ' \u2014 the network fee (typically US$1\u20133) is deducted from your payout, and the exact amount is shown on the payout receipt. Send-to-wrong-network losses cannot be recovered, so the address is verified with a small test transfer before your first full payout.']
            : [h('b', null, 'Requesting another method'), ' \u2014 tell us the method and the reason. Our team reviews it and enables it only if it can legally and reliably receive an international USD payment in your name.']) : null,
          // What we cannot pay to — stated plainly so nobody wastes a payout cycle.
          d.payout_method ? h('div', { style: 'margin-top:8px;background:rgba(245,158,11,.09);border:1px solid rgba(245,158,11,.3);border-radius:12px;padding:11px 14px;font-size:.83rem;line-height:1.6;color:var(--lbc-x-gold,#fcd9a2)' },
            [h('b', null, '\u26a0 We cannot pay to mobile wallets.'), ' JazzCash, EasyPaisa, bKash, M-Pesa, GCash and similar local wallets cannot receive an international USD payment directly \u2014 a payout sent there is rejected or lost. Use Payoneer (it pays into your local bank for you), a US bank account, or ask us about another method. The receiving account must be in ', h('b', null, 'your own legal name'), ' \u2014 third-party accounts are refused for anti-fraud reasons.']) : null,
          // ---- substitute tax-form fields (signed by the same e-signature below) ----
          d.tax_form === 'w9' ? h('div', { style: 'margin-top:12px;background:var(--lbc-x-panel,rgba(255,255,255,.04));border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-radius:12px;padding:12px 14px' }, [
            h('div', { style: 'font-weight:800;font-size:.88rem' }, [icon('receipt',15),' W-9 (substitute) — US person']),
            h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin-top:8px' }, [
              (() => { const c9 = h('select', { class: 'cp-in' }, [['', 'Federal tax classification *'], ['individual', 'Individual / sole proprietor'], ['single_llc', 'Single-member LLC'], ['c_corp', 'C corporation'], ['s_corp', 'S corporation'], ['partnership', 'Partnership'], ['llc', 'LLC (C/S/P)']].map(([v9, l9]) => h('option', { value: v9 }, l9))); c9.value = d.tax_class || ''; c9.onchange = () => { d.tax_class = c9.value; }; return h('div', { style: 'flex:1;min-width:220px' }, [h('label', { class: 'cp-lbl' }, 'Tax classification *'), c9]); })(),
              fld('SSN or EIN *', 'tax_tin', 'XXX-XX-XXXX / XX-XXXXXXX'),
              fld('Business name (if different)', 'tax_biz', ''),
            ]),
            h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'Your Step-1 address is used on the form. Your e-signature below also signs this W-9 (substitute) — certification included (backup withholding & TIN correctness).'),
          ]) : null,
          d.tax_form === 'w8ben' ? h('div', { style: 'margin-top:12px;background:var(--lbc-x-panel,rgba(255,255,255,.04));border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-radius:12px;padding:12px 14px' }, [
            h('div', { style: 'font-weight:800;font-size:.88rem' }, [icon('receipt',15),' W-8BEN (substitute) — non-US person']),
            h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin-top:8px' }, [
              fld('Country of citizenship *', 'tax_citizen', 'e.g. Pakistan'),
              fld('Foreign tax ID (CNIC/NTN etc.)', 'tax_tin', ''),
              fld('Date of birth *', 'tax_dob', 'YYYY-MM-DD'),
            ]),
            h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'Your e-signature below also signs this W-8BEN (substitute) — certification of foreign status included.'),
          ]) : null,
          // ---- verification documents: govt ID + bank proof ----
          h('div', { style: 'margin-top:12px;background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.3);border-radius:12px;padding:12px 14px' }, [
            h('div', { style: 'font-weight:800;font-size:.88rem' }, '📎 Verification documents (required)'),
            h('div', { class: 'cp-row-s', style: 'margin:3px 0 8px' }, 'Payouts only go to a verified identity — this protects everyone from fraud.'),
            h('div', { style: 'display:flex;gap:14px;flex-wrap:wrap' }, [
              (() => { const i9 = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp', style: 'font-size:.8rem' });
                const st9 = h('span', { class: 'cp-row-s' }, d.id_doc ? '✓ uploaded' : '');
                i9.onchange = async () => { let f9 = i9.files && i9.files[0]; if (!f9) return; st9.textContent = 'uploading…'; f9 = await lbShrink9(f9);
                  const try9 = async () => { const m9 = await uploadDocument(f9, 'agent_id'); d.id_doc = m9.path; d.id_doc_name = m9.fileName; st9.textContent = '✓ ' + m9.fileName; };
                  try { await try9(); } catch (e9) { await new Promise((r9) => setTimeout(r9, 1500)); try { await try9(); } catch (e8) { console.error('ID upload failed', e8); st9.textContent = '✕ ' + ((e8 && e8.message) || 'upload failed') + ' — if this mentions size, retake at lower resolution or use a screenshot; otherwise check internet and retry'; } } };
                return h('div', { style: 'flex:1;min-width:220px' }, [h('label', { class: 'cp-lbl' }, 'Government photo ID * (passport / CNIC / licence)'), i9, st9, docTrustBadge('agent_id', { compact: true })]); })(),
              (() => { const i9 = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp', style: 'font-size:.8rem' });
                const st9 = h('span', { class: 'cp-row-s' }, d.bank_doc ? '✓ uploaded' : '');
                i9.onchange = async () => { let f9 = i9.files && i9.files[0]; if (!f9) return; st9.textContent = 'uploading…'; f9 = await lbShrink9(f9);
                  const try9 = async () => { const m9 = await uploadDocument(f9, 'agent_bank'); d.bank_doc = m9.path; d.bank_doc_name = m9.fileName; st9.textContent = '✓ ' + m9.fileName; };
                  try { await try9(); } catch (e9) { await new Promise((r9) => setTimeout(r9, 1500)); try { await try9(); } catch (e8) { console.error('bank-proof upload failed', e8); st9.textContent = '✕ ' + ((e8 && e8.message) || 'upload failed') + ' — if this mentions size, retake at lower resolution or use a screenshot; otherwise check internet and retry'; } } };
                return h('div', { style: 'flex:1;min-width:220px' }, [h('label', { class: 'cp-lbl' }, 'Bank proof * (voided check / statement header / Payoneer screenshot)'), i9, st9, docTrustBadge('agent_bank', { compact: true })]); })(),
            ]),
          ]),
          h('div', { style: 'margin-top:14px;background:var(--lbc-x-panel,rgba(255,255,255,.04));border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-radius:12px;padding:12px 14px;max-height:190px;overflow:auto;font-size:.82rem;line-height:1.7;color:var(--lbc-x-ink2,#b9c6da)' }, [
            h('b', { style: 'color:var(--lbc-x-ink,#fff)' }, 'LoadBoot Agent Agreement — summary (full text on loadboot.com/agents.html)'), h('br'),
            '1. Independent contractor — not an employee; you handle your own taxes (1099). ',
            '2. Commission: 1% of gross on GPS-verified DELIVERED loads only; pair-activation required; 15-day clearing; monthly payout from $100; paid from LoadBoot\u2019s own fee; nothing on cancelled/disputed loads. ',
            '3. Anti-fraud: self-referrals, fake companies or circumvention = immediate termination + forfeiture. ',
            '4. Non-circumvention: don\u2019t move chain clients off-platform. ',
            '5. No authority to bind LoadBoot; you may describe yourself only as an independent LoadBoot agent. ',
            '6. Marketing: no spam (CAN-SPAM/TCPA), truthful claims only. ',
            '7. Confidentiality of chain data. 8. Platform ToS & Privacy Policy apply. 9. Either side may end with 15-day notice; earned balance paid out.',
          ]),
          h('div', { style: 'margin-top:10px' }, [h('label', { class: 'cp-lbl' }, '✍ E-sign — type your full legal name *'), signI]),
        ]);
      }
      const backB = W.step > 0 ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { W.step--; render(); } }, '← Back') : null;
      const nextB = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev9) => {
        err9.textContent = '';
        if (W.step === 0 && (!String(d.full_name || '').trim() || String(d.phone || '').replace(/\D/g, '').length < 7 || !d.country || !String(d.street || '').trim() || !String(d.city || '').trim())) { err9.textContent = 'Name, mobile, country, street address and city are all required.'; return; }
        if (W.step < 2) { try { await agentSaveOnboarding(d, false); } catch (_) {} W.step++; render(); return; }
        if (!d.payout_method || !d.tax_form || !String(d.agreement_name || '').trim()) { err9.textContent = 'Payout method, tax form and your typed signature are required.'; return; }
        if (!String(d.payout_title || '').trim()) { err9.textContent = 'Account title is required (must match your legal name).'; return; }
        if (!d.id_doc || !d.bank_doc) { err9.textContent = 'Upload both documents — government ID and bank proof.'; return; }
        if (d.payout_method === 'ach' && (!String(d.payout_routing || '').trim() || !String(d.payout_account || '').trim() || !String(d.payout_bank || '').trim())) { err9.textContent = 'Bank name, routing and account number are required.'; return; }
        if (d.payout_method === 'payoneer' && !/.+@.+\..+/.test(String(d.payout_email || '').trim())) { err9.textContent = 'Enter the email address your Payoneer account is registered with.'; return; }
        if (d.payout_method === 'local_bank' && (!String(d.payout_bank || '').trim() || !String(d.payout_iban || '').trim() || !String(d.payout_bank_addr || '').trim())) { err9.textContent = 'Bank name, IBAN / account number and branch address are required.'; return; }
        if (d.payout_method === 'crypto') {
          const w9x = String(d.payout_wallet || '').trim();
          if (!/^T[1-9A-HJ-NP-Za-km-z]{25,40}$/.test(w9x)) { err9.textContent = 'Enter a valid USDT TRC-20 (Tron) address — it starts with T. Other networks cannot be paid.'; return; }
        }
        // Local mobile wallets cannot receive an international USD payment — catch it before it costs someone a payout cycle.
        {
          const blob9 = [d.payout_title, d.payout_bank, d.payout_other, d.payout_email].join(' ').toLowerCase();
          if (/(jazz ?cash|easy ?paisa|easypaisa|bkash|nagad|m-?pesa|mpesa|gcash|paymaya|upaisa|sadapay|nayapay|telebirr|vodafone cash)/.test(blob9)) {
            err9.textContent = 'Mobile wallets (JazzCash, EasyPaisa, bKash, M-Pesa, GCash…) cannot receive international USD payouts. Use Payoneer — it deposits into your own local bank for you.'; return;
          }
        }
        if (d.payout_method === 'other') {
          if (!String(d.payout_other || '').trim()) { err9.textContent = 'Describe your payout method.'; return; }
          if (!String(d.payout_bank || '').trim() || !String(d.payout_iban || '').trim() || !String(d.payout_swift || '').trim()) {
            err9.textContent = 'Provider name, IBAN / account number and SWIFT / BIC are required — we cannot send an international payment without them.'; return;
          }
          if (!String(d.payout_bank_addr || '').trim() || !String(d.payout_ben_addr || '').trim()) {
            err9.textContent = 'Provider address and your own address are required on international transfers.'; return;
          }
        }
        if (d.tax_form === 'w9' && (!d.tax_class || !String(d.tax_tin || '').trim())) { err9.textContent = 'W-9: tax classification and SSN/EIN are required.'; return; }
        if (d.tax_form === 'w8ben' && (!String(d.tax_citizen || '').trim() || !String(d.tax_dob || '').trim())) { err9.textContent = 'W-8BEN: country of citizenship and date of birth are required.'; return; }
        const b9 = ev9.currentTarget; b9.disabled = true; b9.textContent = 'Submitting…';
        try {
          d.payout_details = { account_title: d.payout_title || null, bank_name: d.payout_bank || null, email: d.payout_email || null, routing: d.payout_routing || null, account: d.payout_account || null, wallet: d.payout_wallet || null, wallet_network: d.payout_method === 'crypto' ? 'TRC-20' : null, iban: d.payout_iban || null, swift: d.payout_swift || null, bank_address: d.payout_bank_addr2 || d.payout_bank_addr || null, beneficiary_address: d.payout_ben_addr || null, other: d.payout_other || null, id_doc: d.id_doc || null, id_doc_name: d.id_doc_name || null, bank_doc: d.bank_doc || null, bank_doc_name: d.bank_doc_name || null, tax: { form: d.tax_form || null, classification: d.tax_class || null, tin: d.tax_tin || null, business_name: d.tax_biz || null, citizenship: d.tax_citizen || null, dob: d.tax_dob || null } };
          d.tax_id_last4 = String(d.tax_tin || '').replace(/\D/g, '').slice(-4) || null;
          await agentSaveOnboarding(d, true);
          location.reload();
        } catch (e9) { b9.disabled = false; b9.textContent = 'Submit for review'; err9.textContent = (e9 && e9.message) || 'Failed.'; }
      } }, W.step < 2 ? 'Next →' : 'Submit for review');
      mount(content, h('div', null, [agCard('🛡 Verification Center — 3 steps, 5 minutes', [
        h('div', { class: 'cp-row-s', style: 'margin-bottom:10px' }, 'Verification unlocks earnings: LoadBoot dispatch approves every agent (usually <24h). Your link already works — joins are recorded; commissions release at approval.'),
        obStatus === 'info_needed' ? stEl('⚠ MORE INFO NEEDED', (obProfile && obProfile.review_note) || '', 'warn') : null,
        bar9, body9, err9,
        h('div', { style: 'display:flex;gap:8px;margin-top:14px' }, [backB, nextB].filter(Boolean)),
      ].filter(Boolean)), trackerCard9(), threadCard9()]));
    } else if (tab === 'chain') {
      const CH = window.__agch = window.__agch || { q: '', side: 'all', sort: 'newest', show: 30 };
      const all9 = Array.isArray(feed.chain) ? feed.chain.slice() : [];
      const now9 = Date.now();
      const days9 = (x9) => x9.last_activity ? Math.round((now9 - new Date(x9.last_activity).getTime()) / 86400000) : 999;
      const health9 = (x9) => { const dd9 = days9(x9); const nn9 = (now9 - new Date(x9.joined_at || 0).getTime()) / 86400000;
        return nn9 < 7 && !(x9.trips_delivered || 0) ? ['🆕 NEW', 'rgba(8,131,247,.15)', 'var(--lbc-x-link,#3b9dff)']
          : dd9 <= 7 ? ['🔥 ACTIVE', 'rgba(34,197,94,.15)', 'var(--lbc-x-ok,#4ade80)']
          : dd9 <= 30 ? ['🌤 QUIET ' + dd9 + 'd', 'rgba(245,158,11,.15)', 'var(--lbc-x-gold,#fbbf24)']
          : ['😴 IDLE ' + dd9 + 'd', 'rgba(239,68,68,.15)', 'var(--lbc-x-danger,#f87171)']; };
      // KPI strip
      const act9 = all9.filter((x9) => days9(x9) <= 7).length, idle9 = all9.filter((x9) => days9(x9) > 30).length;
      const earnTot9 = all9.reduce((a9, x9) => a9 + Number(x9.your_earnings || 0), 0);
      // filter/sort
      let list9 = all9.filter((x9) => (CH.side === 'all' || x9.side === CH.side)
        && (!CH.q || String(x9.org || '').toLowerCase().includes(CH.q.toLowerCase())));
      if (CH.sort === 'newest') list9.sort((a9, b9) => new Date(b9.joined_at || 0) - new Date(a9.joined_at || 0));
      else if (CH.sort === 'earnings') list9.sort((a9, b9) => Number(b9.your_earnings || 0) - Number(a9.your_earnings || 0));
      else if (CH.sort === 'delivered') list9.sort((a9, b9) => (b9.trips_delivered || 0) - (a9.trips_delivered || 0));
      else if (CH.sort === 'idle') list9.sort((a9, b9) => days9(b9) - days9(a9));
      const qIn9 = h('input', { class: 'cp-in', placeholder: '🔍 Search your clients…', style: 'margin:0;flex:1;min-width:180px' });
      qIn9.value = CH.q; qIn9.oninput = () => { CH.q = qIn9.value; render(); };
      const mkSel9 = (val9, opts9, on9, w9) => { const e9 = h('select', { class: 'cp-in', style: 'margin:0;flex:none;width:' + (w9 || '150px') }, opts9.map(([v9, l9]) => h('option', { value: v9 }, l9))); e9.value = val9; e9.onchange = () => on9(e9.value); return e9; };
      const nudge9 = (x9) => x9.side === 'shipper'
        ? 'Hi! Your freight can be on a verified truck within hours — request a shipment on LoadBoot and brokers quote it with GPS tracking + documented settlement built in: loadboot.com/app/partner/ — I\u2019ll watch it personally.'
        : x9.side === 'carrier'
        ? 'Salaam! Quick one — the board has fresh ' + '(your lanes)' + ' loads today, zero ghost posts, detention auto-paid with GPS proof. Jump in: loadboot.com/app/carrier/ — I\u2019m here if you need anything.'
        : 'Hi! Reminder — posting on LoadBoot takes 2 minutes and verified carriers book in one tap (GPS tracking + auto paperwork included). Post one today: loadboot.com/app/partner/ — I\u2019ll personally watch it get covered.';
      const row9x = (x9) => { const hb9 = health9(x9); return h('div', { style: 'border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:13px;padding:12px 14px;margin-top:8px;background:var(--lbc-x-panel,rgba(255,255,255,.03))' }, [
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, [
          h('div', { style: 'flex:1;min-width:200px' }, [
            h('div', { style: 'font-weight:800;font-size:.95rem' }, sideIc9(x9.side) + ' ' + (x9.org || '')),
            h('div', { class: 'cp-row-s' }, sideLb9(x9.side) + ' · joined ' + (x9.joined_at ? new Date(x9.joined_at).toLocaleDateString() : '') + ' · last activity ' + (days9(x9) >= 999 ? '—' : days9(x9) === 0 ? 'today' : days9(x9) + 'd ago')),
          ]),
          h('span', { class: 'cp-pill', style: 'background:' + hb9[1] + ';color:' + hb9[2] + ';font-weight:800' }, hb9[0]),
          h('b', { style: 'color:var(--lbc-x-ok,#4ade80);font-size:1.02rem' }, money9(x9.your_earnings)),
        ]),
        h('div', { style: 'display:flex;gap:14px;flex-wrap:wrap;margin-top:8px' }, [
          h('span', { class: 'cp-row-s' }, [icon('loads',15), ' ' + (x9.loads_posted || 0) + ' posted']),
          h('span', { class: 'cp-row-s' }, '✓ ' + (x9.trips_delivered || 0) + ' delivered'),
          h('span', { style: 'flex:1' }),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { window.__agLoadFilter = x9.org; go('loads'); } }, [icon('loads',15),' View loads']),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev9) => { try { const _ct989 = ev9.currentTarget; await navigator.clipboard.writeText(nudge9(x9)); _ct989.textContent = 'Copied ✓'; setTimeout(() => { _ct989.textContent = '👋 Nudge'; }, 1400); } catch (_) { alert(nudge9(x9)); } } }, '👋 Nudge'),
        ]),
      ]); };
      mount(content, h('div', null, [
        banner9(), h('div', { style: 'height:12px' }),
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px' }, [
          tile9('Clients', String(all9.length)), tile9('Active 7d', String(act9), true), tile9('Idle 30d+', String(idle9)), tile9('Earned total', money9(earnTot9), true)]),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px' }, [
          qIn9,
          mkSel9(CH.side, [['all', 'All sides'], ['carrier', '🚛 Carriers'], ['broker', '🏢 Brokers'], ['shipper', '🏭 Shippers']], (v9) => { CH.side = v9; render(); }),
          mkSel9(CH.sort, [['newest', 'Newest first'], ['earnings', '💰 Top earnings'], ['delivered', '✓ Most delivered'], ['idle', '😴 Idle first']], (v9) => { CH.sort = v9; render(); }, '170px'),
        ]),
        list9.length ? h('div', null, list9.slice(0, CH.show).map(row9x)) : h('div', { class: 'cp-muted', style: 'margin-top:10px' }, all9.length ? 'No client matches that search/filter.' : 'Nobody yet — copy an invite from the Dashboard link card and send it to the broker or carrier you already know.'),
        list9.length > CH.show ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:10px', onClick: () => { CH.show += 50; render(); } }, '↓ Show ' + Math.min(50, list9.length - CH.show) + ' more (' + (list9.length - CH.show) + ' left)') : null,
        h('div', { class: 'cp-row-s', style: 'margin-top:12px;background:rgba(8,131,247,.07);border-radius:10px;padding:9px 12px' }, '💡 Pro move: sort by 😴 Idle first once a week and Nudge everyone quiet for 14+ days — reactivated clients are the cheapest money in this business.'),
      ].filter(Boolean)));
    } else if (tab === 'loads') {
      const LD = window.__agld = window.__agld || { q: '', st: 'all', side: 'all', sort: 'newest', show: 30 };
      if (window.__agLoadFilter) { LD.q = window.__agLoadFilter; window.__agLoadFilter = ''; }
      const all9 = Array.isArray(feed.loads) ? feed.loads.slice() : [];
      const stOf9 = (x9) => x9.delivered_at ? 'delivered' : x9.trip_status ? 'booked' : 'posted';
      let list9 = all9.filter((x9) =>
        (LD.st === 'all' || stOf9(x9) === LD.st)
        && (LD.side === 'all'
          || (LD.side === 'own' && x9.own_post)
          || (LD.side === 'broker' && x9.broker_yours && !x9.own_post)
          || (LD.side === 'carrier' && x9.booked_by_yours)
          || (LD.side === 'double' && x9.broker_yours && x9.booked_by_yours))
        && (!LD.q || ((x9.lane || '') + ' ' + (x9.broker || '') + ' ' + (x9.booked_by || '')).toLowerCase().includes(LD.q.toLowerCase())));
      if (LD.sort === 'newest') list9.sort((a9, b9) => new Date(b9.posted_at || 0) - new Date(a9.posted_at || 0));
      else if (LD.sort === 'rate') list9.sort((a9, b9) => Number(b9.rate || 0) - Number(a9.rate || 0));
      else if (LD.sort === 'cut') list9.sort((a9, b9) => Number(b9.your_commission || 0) - Number(a9.your_commission || 0));
      const cnt9 = { posted: 0, booked: 0, delivered: 0 }; let cutT9 = 0;
      all9.forEach((x9) => { cnt9[stOf9(x9)]++; cutT9 += Number(x9.your_commission || 0); });
      const qIn9 = h('input', { class: 'cp-in', placeholder: '🔍 Search lane or company…', style: 'margin:0;flex:1;min-width:170px' });
      qIn9.value = LD.q; qIn9.oninput = () => { LD.q = qIn9.value; render(); };
      const mkSel9 = (val9, opts9, on9, w9) => { const e9 = h('select', { class: 'cp-in', style: 'margin:0;flex:none;width:' + (w9 || '150px') }, opts9.map(([v9, l9]) => h('option', { value: v9 }, l9))); e9.value = val9; e9.onchange = () => on9(e9.value); return e9; };
      const fmtD9 = (x9) => x9 ? new Date(x9).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
      const row9 = (x9) => {
        const st9 = stOf9(x9);
        const clearBy9 = x9.delivered_at ? new Date(new Date(x9.delivered_at).getTime() + 15 * 86400000) : null;
        return h('div', { style: 'border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:13px;padding:12px 14px;margin-top:8px;background:var(--lbc-x-panel,rgba(255,255,255,.03))' }, [
          h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, [
            h('div', { style: 'flex:1;min-width:210px' }, [
              h('div', { style: 'font-weight:800;font-size:.95rem' }, (x9.lane || '') + (x9.rate ? ' · $' + Number(x9.rate).toLocaleString() : '')),
              h('div', { class: 'cp-row-s' }, [
                x9.own_post ? '📝 YOUR post' : ('🏢 ' + (x9.broker || '—') + (x9.broker_yours ? ' ★yours' : '')),
                x9.booked_by ? ' · 🚛 ' + x9.booked_by + (x9.booked_by_yours ? ' ★YOURS' : '') : '',
                (x9.broker_yours || x9.own_post) && x9.booked_by_yours ? ' · ⚡ double chain' : '',
              ].join('')),
            ]),
            st9 === 'delivered' ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80);font-weight:800' }, '✓ DELIVERED')
              : st9 === 'booked' ? h('span', { class: 'cp-pill', style: 'background:rgba(8,131,247,.15);color:var(--lbc-x-link,#3b9dff);font-weight:800' }, [icon('truck',15),' MOVING'])
              : h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.15);color:var(--lbc-x-gold,#fbbf24);font-weight:800' }, [icon('loads',15),' ON BOARD']),
          ]),
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;font-size:.74rem;color:var(--lbc-x-ink3,#8fa3bf);font-weight:700' }, [
            h('span', null, [icon('loads',15), ' posted ' + fmtD9(x9.posted_at)]),
            x9.booked_at ? h('span', null, '→ 🚛 booked ' + fmtD9(x9.booked_at)) : null,
            x9.delivered_at ? h('span', null, '→ ✓ delivered ' + fmtD9(x9.delivered_at)) : null,
            h('span', { style: 'flex:1' }),
            Number(x9.your_commission) ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.14);color:var(--lbc-x-ok,#4ade80);font-weight:800' }, [icon('finance',15), ' your 1% = ' + money9(x9.your_commission) + (clearBy9 && clearBy9 > new Date() ? ' · clears ~' + fmtD9(clearBy9) : ' · cleared')])
              : st9 === 'delivered' ? h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.14);color:var(--lbc-x-gold,#fbbf24)' }, '⏳ 1% crediting…') : null,
          ].filter(Boolean)),
        ]);
      };
      mount(content, h('div', null, [
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px' }, [
          tile9('Loads', String(all9.length)), tile9('On board', String(cnt9.posted)), tile9('Moving', String(cnt9.booked)), tile9('Delivered', String(cnt9.delivered), true), tile9('Your cut (these)', money9(cutT9), true)]),
        h('div', { class: 'cp-row-s', style: 'background:rgba(34,197,94,.07);border:1px solid rgba(34,197,94,.22);border-radius:11px;padding:9px 12px;margin-bottom:8px;font-weight:700' },
          '💰 Money flow: ✓ DELIVERED → 1% auto-credits your account → 15-day clearing → PAYABLE → payout request unlocks at $100 (Payouts tab). Fully automatic — you do nothing.'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px' }, [
          qIn9,
          mkSel9(LD.st, [['all', 'All statuses'], ['posted', '📦 On board'], ['booked', '🚛 Moving'], ['delivered', '✓ Delivered']], (v9) => { LD.st = v9; render(); }),
          mkSel9(LD.side, [['all', 'All involvement'], ['own', '📝 My posts'], ['broker', '🏢 My brokers'], ['carrier', '🚛 My carriers'], ['double', '⚡ Double chain']], (v9) => { LD.side = v9; render(); }, '170px'),
          mkSel9(LD.sort, [['newest', 'Newest'], ['rate', '$ Rate'], ['cut', '💰 My cut']], (v9) => { LD.sort = v9; render(); }, '120px'),
        ]),
        list9.length ? h('div', null, list9.slice(0, LD.show).map(row9)) : h('div', { class: 'cp-muted', style: 'margin-top:10px' }, all9.length ? 'No loads match this filter.' : 'Loads your clients post or haul appear here live: ON BOARD → MOVING → DELIVERED (+ your cut).'),
        list9.length > LD.show ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:10px', onClick: () => { LD.show += 50; render(); } }, '↓ Show ' + Math.min(50, list9.length - LD.show) + ' more (' + (list9.length - LD.show) + ' left)') : null,
      ].filter(Boolean)));
    } else if (tab === 'earnings') {
      const hostE = agCard('💰 Commission ledger', [h('div', { class: 'cp-muted' }, 'Loading…')], 'earnings');
      mount(content, h('div', null, [
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px' }, [tile9('Clearing', money9(tt.accrued)), tile9('Payable', money9(tt.payable), true), tile9('Paid', money9(tt.paid), true)]),
        hostE]));
      try {
        const rows = (await myReferralEarnings(100)) || [];
        mount(hostE, [h('div', { class: 'cp-cardhead' }, [h('h3', null, [icon('finance',15),' Commission ledger'])]),
          rows.length ? h('div', null, rows.map((x) => h('div', { class: 'cp-row' }, [
            h('div', null, [h('div', { class: 'cp-row-t' }, money9(x.amount) + ' · ' + ((x.level || 1) === 1 ? 'direct client (1%)' : 'level ' + x.level + ' override — recruited agent\u2019s chain')), h('div', { class: 'cp-row-s' }, (x.source || x.source_org || '') + ' · ' + (x.accrued_at ? new Date(x.accrued_at).toLocaleDateString() : ''))]),
            pill(x.status)]))) : h('div', { class: 'cp-muted' }, 'Commissions appear here per delivered load — 1% of gross, 15-day clearing, then payable.')]);
      } catch (_) { mount(hostE, [h('div', { class: 'cp-cardhead' }, [h('h3', null, [icon('finance',15),' Commission ledger'])]), h('div', { class: 'cp-muted' }, 'Could not load.')]); }
    } else if (tab === 'payouts') {
      const hostP = h('div', { 'data-tour': 'payouts' });
      mount(content, hostP);
      (async () => {
        let pc; try { pc = await agentPayoutCenter(); } catch (e9) { mount(hostP, agCard('🏦 Payout Center', [h('div', { class: 'cp-muted' }, (e9 && e9.message) || 'Could not load.')])); return; }
        if (!pc || !pc.has_code) { mount(hostP, agCard('🏦 Payout Center', [h('div', { class: 'cp-muted' }, 'No agent account.')])); return; }
        const pct9 = Math.min(100, Math.round(Number(pc.payable || 0) / Number(pc.min_required || 100) * 100));
        const reqBtn = pc.eligible ? h('button', { class: 'cp-btn', style: 'background:#16a34a;font-size:1.02rem;padding:14px 26px', onClick: async (ev9) => {
          if (!confirm('Request payout of ' + money9(pc.payable) + ' to your verified account on file?')) return;
          const b9 = ev9.currentTarget; b9.disabled = true; b9.textContent = 'Requesting…';
          try { const r9 = await agentRequestPayout(); lbToast((r9 && r9.note) || 'Requested.', 'success', '💸 Payout requested'); render(); }
          catch (e9) { b9.disabled = false; b9.textContent = '💸 Request payout — ' + money9(pc.payable); lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
        } }, [icon('finance',15), ' Request payout — ' + money9(pc.payable)]) : null;
        const stMap9 = { requested: ['🕐 REQUESTED — under review', 'rgba(245,158,11,.15)', 'var(--lbc-x-gold,#fbbf24)'], approved: ['✅ APPROVED — transfer being prepared', 'rgba(8,131,247,.15)', 'var(--lbc-x-link,#3b9dff)'], sent: ['💸 SENT — 3–5 business days to your bank', 'rgba(8,131,247,.18)', 'var(--lbc-x-link,#7cc0ff)'], paid: ['💸 SENT — 3–5 business days to your bank', 'rgba(8,131,247,.18)', 'var(--lbc-x-link,#7cc0ff)'], received: ['✓ RECEIVED', 'rgba(34,197,94,.15)', 'var(--lbc-x-ok,#4ade80)'], rejected: ['✕ REJECTED', 'rgba(239,68,68,.15)', 'var(--lbc-x-danger,#f87171)'] };
        const reqRows9 = (Array.isArray(pc.requests) ? pc.requests : []).map((r9) => { const m9 = stMap9[r9.status] || [r9.status, 'rgba(148,163,184,.15)', 'var(--lbc-x-ink3,#94a3b8)'];
          return h('div', { style: 'border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:12px;padding:11px 13px;margin-top:8px;background:var(--lbc-x-panel,rgba(255,255,255,.03))' }, [
            h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, [
              h('div', { style: 'flex:1;min-width:170px' }, [
                h('div', { style: 'font-weight:900;font-size:1.05rem' }, money9(r9.amount)),
                h('div', { class: 'cp-row-s' }, (r9.bank_name || '') + ' ···' + (r9.last4 || '') + ' · requested ' + (r9.requested_at ? new Date(r9.requested_at).toLocaleDateString() : '') + (r9.note ? ' · ' + r9.note : '')),
              ]),
              h('span', { class: 'cp-pill', style: 'background:' + m9[1] + ';color:' + m9[2] + ';font-weight:800' }, m9[0]),
              (r9.status === 'paid' || r9.status === 'sent' || r9.status === 'approved') ? h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#16a34a', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
                try { await agentConfirmPayoutReceived(r9.id); lbToast('Confirmed — thank you!', 'success', '✓ Received'); render(); } catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
              } }, '✓ I received it') : null,
            ].filter(Boolean)),
          ]); });
        mount(hostP, h('div', null, [
          h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px' }, [
            tile9('Available for payout', money9(pc.payable), true), tile9('In clearing (15d)', money9(pc.accrued)), tile9('Paid out — lifetime', money9(pc.paid), true),
            pc.next_clearing ? tile9('Next release', new Date(pc.next_clearing).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) : null].filter(Boolean)),
          pc.eligible
            ? h('div', { style: 'background:rgba(34,197,94,.1);border:1.5px solid rgba(34,197,94,.45);border-radius:14px;padding:16px 18px;margin-bottom:12px;text-align:center' }, [
                h('div', { style: 'font-weight:900;font-size:1.05rem;color:var(--lbc-x-ok,#4ade80);margin-bottom:10px' }, [icon('check',15),' You are ELIGIBLE — money is ready to move']), reqBtn,
                h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'Goes to your verified account on file · reviewed by a person · bank transfers land in 3–5 business days after SENT.')])
            : h('div', { style: 'background:rgba(245,158,11,.09);border:1.5px solid rgba(245,158,11,.4);border-radius:14px;padding:14px 16px;margin-bottom:12px' }, [
                h('div', { style: 'font-weight:900;color:var(--lbc-x-gold,#fbbf24)' }, '⏳ Not eligible yet — here is exactly why:'),
                ...(Array.isArray(pc.reasons) ? pc.reasons : []).map((x9) => h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, (x9.icon || '•') + ' ' + (x9.text || ''))),
                h('div', { style: 'height:7px;border-radius:99px;background:var(--lbc-x-panel,rgba(255,255,255,.08));margin-top:12px;overflow:hidden' },
                  h('div', { style: 'height:100%;width:' + pct9 + '%;border-radius:99px;background:linear-gradient(90deg,#FC5305,#4ade80)' })),
                h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, money9(pc.payable) + ' of ' + money9(pc.min_required) + ' minimum (' + pct9 + '%)')]),
          pc.bank ? agCard('🏦 Payout account on file', [
            h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Method'), h('b', null, (pc.bank.method || '—').toUpperCase())]),
            pc.bank.title ? h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Account title'), h('span', null, pc.bank.title)]) : null,
            pc.bank.bank_name ? h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Bank'), h('span', null, pc.bank.bank_name)]) : null,
            h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Account'), h('span', null, '···' + (pc.bank.last4 || '——'))]),
            h('div', { style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' }, [
              pc.bank.verified ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, '✓ Verified by LoadBoot') : h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.15);color:var(--lbc-x-gold,#fbbf24)' }, '⏳ pending verification'),
              pc.bank.docs_ok ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, '📎 ID + bank proof on file') : h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171)' }, '📎 documents missing'),
              h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => go('verify') }, '✎ Update account'),
            ].filter(Boolean)),
            h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, [icon('lock',15),' Payouts only ever go to this verified account — nobody can redirect your money.']),
          ].filter(Boolean)) : agCard('🏦 Payout account', [h('div', { class: 'cp-row-s' }, 'No account on file yet — add it in Get Verified step 3.'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => go('verify') }, [icon('shield',15),' Add payout account →'])]),
          agCard('📜 Payout history & tracking', reqRows9.length ? reqRows9 : [h('div', { class: 'cp-muted' }, 'No payouts yet. Flow: REQUESTED → APPROVED → 💸 SENT (3–5 business days) → ✓ you confirm RECEIVED.')]),
        ]));
      })();
    } else if (tab === 'settings') {
      const kv9 = (k9, v9) => h('div', { style: 'display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.06));font-size:.86rem' }, [h('span', { class: 'cp-row-s' }, k9), h('b', { style: 'text-align:right;word-break:break-word' }, v9 || '—')]);
      const stMap9 = { approved: ['var(--lbc-x-ok,#4ade80)', '✅ Verified'], under_review: ['var(--lbc-x-gold,#fbbf24)', '⏳ Under review'], info_needed: ['var(--lbc-x-gold,#fbbf24)', '✋ Info needed'], rejected: ['var(--lbc-x-danger,#f87171)', '✕ Not approved'], draft: ['var(--lbc-x-ink3,#94a3b8)', '📝 Not submitted'] };
      const st9 = stMap9[obStatus] || stMap9.draft;
      const themeSeg9 = themeSeg();
      mount(content, h('div', null, [
        agCard('🌗 Appearance', [
          h('div', { class: 'cpx-set-row' }, [h('div', null, [h('div', { class: 'cpx-set-t' }, 'Theme'), h('div', { class: 'cpx-set-s' }, 'Light is the default. System follows your device. Saved on this device.')]), themeSeg9]),
        ]),
        agCard('👤 Account', [
          kv9('Name', (obProfile && obProfile.full_name) || feed.name),
          kv9('Email', (user && user.email) || ''),
          kv9('Agent code', feed.code || ''),
          kv9('Referral link', 'loadboot.com/?ref=' + (feed.code || '')),
          kv9('Phone', obProfile && obProfile.phone),
          kv9('Location', [obProfile && obProfile.city, obProfile && obProfile.state, obProfile && obProfile.country].filter(Boolean).join(', ')),
          kv9('Agent since', (obProfile && obProfile.created_at) ? new Date(obProfile.created_at).toLocaleDateString() : ''),
        ]),
        agCard('🛡 Verification & payout account', [
          h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, [
            h('span', { class: 'cp-pill', style: 'font-weight:800;color:' + st9[0] }, st9[1]),
            h('button', { class: 'cp-btn', onClick: () => go('verify') }, isVerified ? 'View / update details' : 'Open Verification Center'),
          ]),
          h('div', { class: 'cp-row-s', style: 'margin-top:9px;line-height:1.6' }, 'Your payout method, bank details, tax form and verification documents all live in the Verification Center. Any change to bank details goes through a quick review so payouts stay safe.'),
        ]),
        agCard('📄 My signed documents', [
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
            h('button', { class: 'cp-btn ghost', onClick: agreementPdf9 }, '⬇ Agent Agreement (signed PDF)'),
            h('button', { class: 'cp-btn ghost', onClick: taxPdf9 }, '⬇ Tax form (signed PDF)'),
            h('button', { class: 'cp-btn ghost', onClick: rulesModal9 }, [icon('docs',15),' Program rules & policies']),
          ]),
        ]),
        agCard('🔒 Security', [
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, [
            h('button', { class: 'cp-btn ghost', onClick: async (ev) => { const b9 = ev.currentTarget; b9.disabled = true; try { const r9 = await resetPassword((user && user.email) || ''); if (r9 && r9.error) throw r9.error; b9.textContent = '✓ Reset link sent to your email'; } catch (_) { b9.textContent = 'Could not send — try again later'; b9.disabled = false; } } }, 'Send password-reset email'),
            h('button', { class: 'cp-btn ghost', onClick: async (ev) => { ev.currentTarget.disabled = true; await signOut(); location.reload(); } }, 'Sign out'),
          ]),
          h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'We never ask for your password by email or phone. Payout bank changes always require re-verification.'),
        ]),
        agCard('💬 Support', [
          h('div', { class: 'cp-row-s', style: 'line-height:1.7' }, 'Program or account questions: hello@loadboot.com — or message the review team any time from the Verification Center thread. Full program details: loadboot.com/agents.html'),
        ]),
      ]));
    }
  }
  let agTour = null, agHelp = null;   // guided tour + floating "?" (25 Sep 2026); set after the shell mounts below
  function go(id) { tab = id; if (location.hash !== '#' + id && location.hash.indexOf('#' + id + '/') !== 0) history.replaceState(null, '', '#' + id);  // keep #tab/<deep> (bl_agent_0403)
    Object.entries(links).forEach(([k9, a9]) => a9.classList.toggle('active', k9 === tab));
    Object.entries(tabLinks).forEach(([k9, a9]) => a9.classList.toggle('active', k9 === tab));
    const it = AGNAV.find((n) => n[0] === tab); titleEl.textContent = it ? it[1] : 'Dashboard';
    (async () => { try { feed = (await agentFeed()) || feed; } catch (_) {} render(); })();
    if (agHelp) { try { agHelp.onRoute(tab); } catch (_) {} }
  }
  // Big-brand Android back for the agent shell too: back → Dashboard first, then exit.
  initBackNav({ goHome: () => { if (tab !== 'dashboard') { go('dashboard'); return true; } return false; } });
  // ---- 🔔 notification bell (top-right): commissions, chain joins, payout + doc updates ----
  const agBellBadge = h('span', { class: 'cp-bell-badge', hidden: true });
  const agBellList = h('div', { style: 'max-height:380px;overflow:auto' });
  const agBellPanel = h('div', { hidden: true, style: 'position:absolute;top:44px;right:0;width:min(360px,86vw);background:#0f1b30;border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.55);z-index:60;overflow:hidden;text-align:left' }, [
    h('div', { style: 'display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.09))' }, [
      h('b', { style: 'font-size:.85rem' }, [icon('bell',15),' Notifications']),
      h('button', { class: 'cp-btn ghost', style: 'font-size:.72rem;padding:4px 8px', onClick: async () => { try { await pocketMarkAllNotificationsRead(); } catch (_) {} agLoadBell(); } }, 'Mark all read'),
    ]),
    agBellList,
  ]);
  async function agLoadBell() {
    let ns9 = []; try { ns9 = (await pocketNotifications(30)) || []; } catch (_) {}
    const un9 = ns9.filter((n) => !n.read_at).length;
    agBellBadge.hidden = un9 === 0; agBellBadge.textContent = un9 > 9 ? '9+' : String(un9);
    mount(agBellList, ns9.length ? h('div', null, ns9.map((n) => {
      const p9 = n.payload || {};
      return h('button', { style: 'display:block;width:100%;text-align:left;background:' + (n.read_at ? 'transparent' : 'rgba(8,131,247,.09)') + ';border:0;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.06));padding:10px 14px;cursor:pointer;color:inherit;font:inherit', onClick: async () => { try { await pocketMarkNotificationRead(n.id); } catch (_) {} agLoadBell(); } }, [
        h('div', { style: 'font-weight:800;font-size:.82rem' }, p9.title || n.template_key || 'Update'),
        p9.body ? h('div', { class: 'cp-row-s', style: 'margin-top:2px;line-height:1.5' }, String(p9.body).slice(0, 160)) : null,
        h('div', { class: 'cp-row-s', style: 'margin-top:3px;opacity:.7;font-size:.68rem' }, fmtWhen9(n.created_at)),
      ].filter(Boolean));
    })) : h('div', { class: 'cp-row-s', style: 'padding:18px 14px;text-align:center' }, 'Nothing yet — commissions, chain joins, payout and verification updates land here.'));
  }
  const agBell = h('button', { class: 'cp-iconbtn cp-bell', title: 'Notifications', style: 'position:relative', onClick: () => { agBellPanel.hidden = !agBellPanel.hidden; if (!agBellPanel.hidden) agLoadBell(); } }, [icon('bell', 20), agBellBadge]);
  const agBellWrap = h('div', { style: 'position:relative;display:inline-flex' }, [agBell, agBellPanel]);
  agLoadBell(); try { setInterval(agLoadBell, 60000); } catch (_) {}
  document.addEventListener('click', (e9) => { if (!agBellWrap.contains(e9.target)) agBellPanel.hidden = true; });
  // ⏳/✅ PAIR EXPLAINER — tap the header pill: what the pair is, YOUR live status, how it links to earnings
  async function pairModal9() {
    let cs9 = null; try { cs9 = await agentChainStatus(); } catch (_) {}
    const refs9 = (cs9 && cs9.referred) || [];
    const car9 = refs9.filter((r9) => r9.side === 'carrier');
    const dem9 = refs9.filter((r9) => r9.side !== 'carrier');
    const ownPosts9 = Number((feed && (feed.my_loads_posted || feed.loads_posted)) || 0);
    const demandOk9 = dem9.length > 0 || ownPosts9 > 0;
    const active9 = !!(cs9 ? cs9.pair_active : feed.pair_active);
    let close9 = null;
    const sideBox9 = (ok9, ic9, t9, lines9) => h('div', { style: 'flex:1;min-width:220px;border-radius:14px;padding:14px;border:1.5px solid ' + (ok9 ? 'rgba(34,197,94,.4)' : 'rgba(245,158,11,.4)') + ';background:' + (ok9 ? 'rgba(34,197,94,.07)' : 'rgba(245,158,11,.06)') }, [
      h('div', { style: 'font-size:1.3rem' }, ic9 + (ok9 ? ' ✅' : ' ⏳')),
      h('div', { style: 'font-weight:900;margin-top:4px;color:var(--lbc-x-ink,#fff)' }, t9),
      h('div', { class: 'cp-row-s', style: 'margin-top:5px;line-height:1.65' }, lines9),
    ]);
    close9 = openModal(active9 ? '✅ Your chain is ACTIVE — earning is ON' : '⏳ Pair pending — one step from earning', [
      h('div', { class: 'cp-row-s', style: 'line-height:1.7;margin-bottom:12px' },
        'Think of it like a marketplace stall: you need SUPPLY (a truck) and DEMAND (freight). The moment you have BOTH, every GPS-verified delivered load your people touch pays you 1% of the gross — automatically, from LoadBoot\u2019s own fee. One side alone earns nothing yet, but nothing is lost: joins are recorded and your link keeps working.'),
      h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
        sideBox9(car9.length > 0, '🚛', 'Side 1 — a CARRIER (the truck)', car9.length
          ? 'You have ' + car9.length + ': ' + car9.map((r9) => r9.org).slice(0, 3).join(', ') + (car9.length > 3 ? '…' : '')
          : 'No carrier yet — share your link with any trucking company. The moment one signs up through it, this box turns green.'),
        sideBox9(demandOk9, '🏢', 'Side 2 — DEMAND (the freight)', demandOk9
          ? (dem9.length ? 'You have ' + dem9.length + ' broker/shipper: ' + dem9.map((r9) => r9.org).slice(0, 3).join(', ') + (dem9.length > 3 ? '…' : '') : 'Every delivered load your referred clients move earns you 1%.')
          : 'No freight side yet — refer a broker or shipper with your link, OR post a load yourself from the Post a Load tab. Either one turns this green.'),
      ]),
      h('div', { style: 'margin-top:12px;border-radius:12px;padding:12px 14px;background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.3)' }, [
        h('div', { style: 'font-weight:800;color:var(--lbc-x-link,#93c5fd)' }, active9 ? '💰 What happens now' : '💰 What happens the moment both are green'),
        h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.7' },
          '1) A load is GPS-verified DELIVERED where any side is yours → 2) 1% of the gross lands in Earnings within the half hour (🔔 + email) → 3) it clears in 15 days → 4) from $100 you request a payout in the Payouts tab. Your clients never pay extra — your cut comes out of LoadBoot\u2019s own 5% fee.'),
      ]),
      // bl_agent_0307 (29 Aug 2026): money the pair rule is holding is the strongest reason
      // to finish the pair — show it, with the exact side that unlocks it.
      (!active9 && cs9 && Number(cs9.held_on_pair) > 0) ? h('div', { style: 'margin-top:10px;border-radius:12px;padding:12px 14px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.35)' }, [
        h('div', { style: 'font-weight:900;color:var(--lbc-x-gold,#fcd34d)' }, '💰 $' + Number(cs9.held_on_pair).toFixed(2) + ' already earned — waiting on your pair'),
        h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.65' },
          'This is real commission from delivered loads, held only because your chain isn’t paired yet. '
          + (cs9.pair_missing === 'carrier' ? 'Bring ONE carrier through your link and it releases.' : 'Bring ONE broker or shipper through your link — or post a load yourself — and it releases.')
          + ' Nothing you earned is ever lost.'),
      ]) : null,
      h('div', { style: 'display:flex;gap:8px;margin-top:12px;flex-wrap:wrap' }, [
        h('button', { class: 'cp-btn', onClick: () => { try { navigator.clipboard.writeText((cs9 && cs9.link) || ('https://loadboot.com/?ref=' + (feed.code || ''))); } catch (_) {} } }, '🔗 Copy my link — one link for every side'),
        h('button', { class: 'cp-btn ghost', onClick: () => { if (close9) close9(); go('chain'); } }, 'Open My Chain'),
        h('button', { class: 'cp-btn ghost', onClick: rulesModal9 }, [icon('docs',15),' Full rules']),
      ]),
    ]);
  }
  // ---- Mobile side drawer (same inDrive pattern as the carrier shell): profile + FULL menu + sign out ----
  function openAgDrawer() {
    const scrim9 = h('div', { class: 'cpx-scrim' });
    const k9 = feed.kpis || {}; const tt9 = feed.totals || {};
    const dStat9 = (label9, val9, goto9) => h('button', { class: 'cpx-d-stat', onClick: () => { close9(); go(goto9); } }, [h('b', null, val9), h('span', null, label9)]);
    const items9 = AGNAV.map(([id9, label9, ic9]) => h('button', { class: 'cpx-d-item' + (tab === id9 ? ' active' : ''), onClick: () => { close9(); go(id9); } }, [
      icon(ic9, 20), h('span', null, label9),
    ]));
    const drawer9 = h('aside', { class: 'cpx-drawer' }, [
      h('div', { class: 'cpx-d-head', onClick: () => { close9(); go('settings'); } }, [
        h('div', { class: 'cpx-d-ava' }, (feed.name || 'A').trim().charAt(0).toUpperCase()),
        h('div', { style: 'min-width:0;flex:1' }, [
          h('div', { class: 'cpx-d-name' }, feed.name || trackLabel9),
          h('div', { class: 'cpx-d-rating' }, refOnly ? (isVerified ? '\u2713 Verified partner' : 'Verification pending') : noTrack ? 'Pick your track' : (isVerified ? '\u2713 Dispatcher' : 'Application pending')),
          h('div', { class: 'cpx-d-sub', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, (user && user.email) || ''),
        ]),
        h('div', { class: 'cpx-d-chev' }, '\u203a'),
      ]),
      h('div', { class: 'cpx-d-stats' }, [
        dStat9('Referred', String(k9.referred || 0), 'chain'),
        dStat9('Carriers', String(k9.carriers || 0), 'chain'),
        dStat9('Clearing', money9(tt9.accrued || 0), 'earnings'),
      ]),
      h('div', { class: 'cpx-d-items' }, items9),
      h('div', { class: 'cpx-d-foot' }, [
        h('button', { class: 'cpx-d-item', onClick: async () => { await signOut(); location.reload(); } }, [icon('logout', 20), h('span', null, 'Sign out')]),
        h('div', { class: 'cpx-d-site' }, 'loadboot.com \u00b7 The Operating System for Trucking'),
      ]),
    ]);
    function close9() { scrim9.classList.remove('show'); drawer9.classList.remove('show'); setTimeout(() => { scrim9.remove(); drawer9.remove(); }, 220); }
    scrim9.onclick = close9;
    document.body.appendChild(scrim9); document.body.appendChild(drawer9);
    requestAnimationFrame(() => { scrim9.classList.add('show'); drawer9.classList.add('show'); });
  }

  const shell = h('div', { class: 'cp-shell' }, [
    h('aside', { class: 'cp-side' }, [
      h('div', { class: 'cp-brandrow' }, brandLogo({ dark: true, sub: refOnly ? 'Partner' : 'Dispatcher' })),   // ux-audit A7: the full track label sits in the side foot; the brand row has ~180px
      nav,
      h('div', { class: 'cp-side-foot' }, [
        h('div', { class: 'cp-carrier' }, [h('div', { class: 'cp-carrier-name' }, feed.name || trackLabel9), h('div', { class: 'cp-carrier-mail' }, (user && user.email) || '')]),
        h('button', { class: 'cp-side-out', onClick: async (ev) => { ev.currentTarget.disabled = true; await signOut(); location.reload(); } }, [icon('logout', 16), h('span', null, 'Sign out')]),
      ]),
    ]),
    h('main', { class: 'cp-main' }, [
      h('header', { class: 'cp-top' }, [
        h('div', { class: 'cp-top-left' }, [
          h('button', { class: 'cpx-burger', 'aria-label': 'Menu', onClick: (e) => { e.stopPropagation(); openAgDrawer(); } }, icon('menu', 24)),
          titleEl,
        ]),
        h('div', { class: 'cp-top-right' }, [
          themeToggleBtn(),   // bl_ui_theme: light-first, one tap to dark (also in Settings → Appearance)
          agBellWrap,
        ]),
      ]),
      content,
    ]),
    tabbar,
  ]);
  mount(root, shell);
  mountSideRail(shell, { key: 'dispatcher' });  // bl_ux_0320
  Object.entries(links).forEach(([k9, a9]) => a9.classList.toggle('active', k9 === tab));
  Object.entries(tabLinks).forEach(([k9, a9]) => a9.classList.toggle('active', k9 === tab));
  const it0 = AGNAV.find((n) => n[0] === tab); titleEl.textContent = it0 ? it0[1] : 'Dashboard';
  render();
  root.setAttribute('aria-busy', 'false');
  // Guided tour + floating "?" help (25 Sep 2026). Engine: ../shared/ui/tour.js, copy: ../agent/tour-content.js
  // (loaded on demand so the carrier portal never fetches it). Flow follows the track: referral-only, dispatcher,
  // or both. Someone who has not picked a track yet sees the chooser instead; the tour waits for the next visit.
  // Progress is localStorage only (lb_tour.agent.v1).
  if (!noTrack) {
    import('../agent/tour-content.js').then((m9) => {
      const AGENT_TOUR = m9.AGENT_TOUR || m9.default;
      const tourNav = (r) => { const t9 = String(r || '').replace(/^#/, '').split('/')[0] || 'dashboard'; go(AGNAV.some((n) => n[0] === t9) ? t9 : 'dashboard'); };
      const tourRole = refOnly ? 'referral' : (optedIn ? 'both' : 'dispatcher');
      agTour = createTour({ key: 'agent', version: 1, role: tourRole, flows: AGENT_TOUR.flows, screens: AGENT_TOUR.screens, navigate: tourNav, currentRoute: () => tab });
      agHelp = mountHelp(agTour, { supportRoute: '#settings', navigate: tourNav });
      window.__lbTour = agTour;   // replay hook; nothing depends on it
      agHelp.onRoute(tab);
      setTimeout(() => { try { agTour.autoStart(); } catch (_) {} }, 500);
    }).catch((e9) => { try { console.warn('[tour] agent content failed to load', e9); } catch (_) {} });
  }
}

// 🟣 multi-stop route modal from a board card — shows the redacted route (City, ST + purpose);
// exact street addresses & pins unlock after booking (they go on the rate confirmation).
function lbStopsModal9(l9) {
  const st9 = (l9.details && l9.details.stops) || [];
  const row9 = (ic9, t9, s9, hot9) => h('div', { style: 'display:flex;gap:12px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.07))' }, [
    h('span', { style: 'font-size:1.15rem;flex:none' }, ic9),
    h('div', null, [
      h('div', { style: 'font-weight:800;color:' + (hot9 ? 'var(--lbc-x-violet,#c4b5fd)' : 'var(--lbc-x-ink,#fff)') }, t9),
      s9 ? h('div', { class: 'cp-row-s', style: 'margin-top:1px' }, s9) : null,
    ].filter(Boolean)),
  ]);
  openModal('🟣 Route — ' + (st9.length + 2) + ' stops total', [
    h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;line-height:1.6' }, 'Run order as the broker posted it. Exact street addresses + GPS pins unlock the moment you BOOK — they print on your rate confirmation and light up the Trip Map.'),
    row9('🔵', '1 · PICKUP — ' + (l9.origin || ''), l9.pickup_date ? 'Pickup: ' + l9.pickup_date : null, false),
    ...st9.map((s9, i9) => row9(String(s9.kind || '') === 'pickup' ? '🟣' : '🟪',
      (i9 + 2) + ' · EXTRA ' + String(s9.kind || 'stop').toUpperCase() + ' — ' + (s9.city || '?') + (s9.state ? ', ' + s9.state : ''),
      (s9.purpose ? s9.purpose + ' · ' : '') + 'address unlocks on booking', true)),
    row9('🟢', (st9.length + 2) + ' · DELIVERY — ' + (l9.destination || ''), l9.delivery_date ? 'DEL ' + l9.delivery_date : null, false),
    h('div', { style: 'margin-top:10px;background:rgba(139,92,246,.1);border:1px solid rgba(139,92,246,.3);border-radius:11px;padding:9px 12px' },
      h('div', { class: 'cp-row-s', style: 'line-height:1.65' }, [icon('finance',15),' Every extra stop carries stop-off pay on the rate card, and each stop gets its own GPS check-in — detention protection applies at EVERY stop, not just pickup and delivery.'])),
  ]);
}
// bl_fleet_0595: a driver login that no carrier has linked yet (usually signed up on an old invite link). If the newest invite
// was sent to this confirmed email, one tap joins; the invite page and cc_accept_driver_invite do the rest.
function unlinkedDriver(ctx) {
  const inv = ctx && ctx.invite; const who = (ctx && ctx.email) || 'this login';
  const out = async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Signing out…'; await signOut(); location.reload(); };
  mount(root, h('div', { class: 'cp-auth' }, [h('div', { class: 'cp-auth-card' }, inv ? [
    h('h1', null, 'Join ' + (inv.carrier || 'your carrier')),
    h('p', { class: 'cp-auth-sub' }, (inv.carrier || 'Your carrier') + ' invited ' + who + ' to drive on LoadBoot. Tap below to finish joining. There is nothing else to fill in.'),
    h('button', { class: 'cp-btn cp-btn-lg', onClick: () => { location.href = '/app/carrier/driver-invite.html?t=' + encodeURIComponent(inv.token); } }, 'Join now'),
    h('button', { class: 'cp-btn cp-btn-lg ghost', style: 'margin-top:10px', onClick: out }, 'Sign out'),
  ] : [
    h('h1', null, 'Your login isn’t linked to a carrier yet'),
    h('p', { class: 'cp-auth-sub' }, 'You’re signed in as ' + who + ', but no carrier has an open invite for it. Open the newest invite email from your carrier and tap its button. Older links stop working when a new invite is sent. No email? Ask your carrier to send a new invite from their Fleet page, to this address.'),
    h('button', { class: 'cp-btn cp-btn-lg', onClick: out }, 'Sign out'),
  ])]));
  root.setAttribute('aria-busy', 'false');
}
function notCarrier() {
  const card = h('div', { class: 'cp-auth-card' }, [
    h('h1', null, 'No carrier account'),
    h('p', { class: 'cp-auth-sub' }, 'This sign-in isn’t linked to a carrier. Contact your dispatcher if you think this is an error.'),
    h('button', { class: 'cp-btn cp-btn-lg', onClick: async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Signing out…'; await signOut(); location.reload(); } }, 'Sign out'),
  ]);
  const shell = h('div', { class: 'cp-auth' }, [card]);
  mount(root, shell);
  root.setAttribute('aria-busy', 'false');
  // Referral partners (agencies / creators / influencers) have no carrier org but DO have a referral
  // account — give them their full tracking + payout dashboard right here instead of a dead end.
  (async () => {
    let on = false; try { on = await isFlagEnabled('referral_program'); } catch (_) { on = false; }
    if (!on) return;
    let r; try { r = await myReferral(); } catch (_) { return; }
    if (!r || !r.code) return;
    card.querySelector('h1').textContent = '🤝 Referral Partner dashboard';
    card.querySelector('.cp-auth-sub').textContent = 'You are a LoadBoot Referral Partner — refer brokers, shippers and carriers, and earn 1% of every delivered load they move. Everything below is live.';
    const panel = h('div', { class: 'cp-auth-card', style: 'margin-top:14px;text-align:left' }, [
      h('h2', { style: 'margin:0 0 4px' }, 'Your referral program'),
      h('p', { class: 'cp-auth-sub', style: 'margin-bottom:10px' }, 'Share your link — every broker, carrier or shipper who joins through it is yours, permanently. Your 1% comes out of LoadBoot’s own fee: your clients never pay extra.'),
    ]);
    panel.appendChild(buildReferralStats(r));
    // ---- AGENT DASHBOARD v2: one feed, everything live ----
    const chainW = h('div', { style: 'margin-top:14px' });
    panel.appendChild(chainW);
    (async () => {
      let cs; try { cs = await agentFeed(); } catch (_) { return; }
      if (!cs || !cs.has_code) return;
      const money9 = (v) => '$' + Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
      const k = cs.kpis || {}; const tt = cs.totals || {};
      const tile = (lbl, val, hi) => h('div', { style: 'flex:1;min-width:110px;background:var(--lbc-x-panel,rgba(255,255,255,.05));border:1px solid var(--lbc-x-line,rgba(255,255,255,.12));border-radius:13px;padding:12px;text-align:center' }, [
        h('div', { style: 'font-size:.6rem;letter-spacing:.09em;font-weight:800;color:var(--lbc-x-ink3,#7f92b3);text-transform:uppercase' }, lbl),
        h('div', { style: 'font-size:1.35rem;font-weight:900;margin-top:3px;color:' + (hi ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-ink,#fff)') }, val)]);
      const kpis = h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
        tile('Referred', String(k.referred || 0)), tile('Brokers', String(k.brokers || 0)), tile('Carriers', String(k.carriers || 0)),
        tile('Clearing', money9(tt.accrued)), tile('Payable', money9(tt.payable), true), tile('Paid', money9(tt.paid), true)]);
      const banner = h('div', { style: 'margin-top:10px;background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.4);border-radius:12px;padding:10px 14px;font-weight:800;color:var(--lbc-x-ok,#4ade80)' }, [icon('check',15),' You earn 1% on every GPS-verified delivered load your referred clients move.']);
      // invite templates — one-tap copy
      const invite = (label9, txt9) => h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev9) => { try { const _ct1387 = ev9.currentTarget; await navigator.clipboard.writeText(txt9); _ct1387.textContent = 'Copied ✓'; setTimeout(() => { _ct1387.textContent = label9; }, 1500); } catch (_) { alert(txt9); } } }, label9);
      const inviteRow = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, [
        invite('📋 Broker invite', 'I moved my freight ops to LoadBoot — post a load and verified carriers book it in one tap, GPS-tracked with automatic paperwork. Join free with my link: ' + cs.link),
        invite('📋 Carrier invite', 'Real loads, zero ghost posts — booked loads vanish from the board instantly. GPS proof gets your detention PAID. Free verified account, join with my link: ' + cs.link),
      ]);
      // live loads of the chain
      const loads = Array.isArray(cs.loads) ? cs.loads : [];
      const badge9 = (txt9, bg9, cl9) => h('span', { class: 'cp-pill', style: 'background:' + bg9 + ';color:' + cl9 }, txt9);
      const loadRows = loads.map((x) => {
        const st9 = x.delivered_at ? badge9('✓ DELIVERED', 'rgba(34,197,94,.15)', 'var(--lbc-x-ok,#4ade80)')
          : x.trip_status ? badge9('🚛 BOOKED', 'rgba(8,131,247,.15)', 'var(--lbc-x-link,#3b9dff)')
          : badge9('📦 POSTED', 'rgba(245,158,11,.15)', 'var(--lbc-x-gold,#fbbf24)');
        return h('div', { class: 'cp-row', style: 'flex-wrap:wrap' }, [
          h('div', { style: 'flex:1;min-width:190px' }, [
            h('div', { class: 'cp-row-t' }, (x.lane || '') + (x.rate ? ' · $' + Number(x.rate).toLocaleString() : '')),
            h('div', { class: 'cp-row-s' }, 'broker: ' + (x.broker || '—') + (x.broker_yours ? ' ★yours' : '')
              + (x.booked_by ? ' · carrier: ' + x.booked_by + (x.booked_by_yours ? ' ★YOURS — double chain ✓' : '') : '')
              + (Number(x.your_commission) ? ' · your cut ' + money9(x.your_commission) : '')),
          ]), st9,
        ]);
      });
      // notices feed
      const notices = Array.isArray(cs.notices) ? cs.notices : [];
      const noticeRows = notices.slice(0, 8).map((n) => h('div', { class: 'cp-row-s', style: 'padding:4px 0;border-bottom:1px dashed rgba(148,163,184,.2)' },
        (n.at ? new Date(n.at).toLocaleString() + ' — ' : '') + (n.title || '') + (n.body ? ' · ' + n.body : '')));
      mount(chainW, h('div', null, [
        kpis, banner, inviteRow,
        h('div', { class: 'cp-row-t', style: 'margin:14px 0 4px' }, '🔗 Your referrals'),
        (Array.isArray(cs.chain) && cs.chain.length) ? h('div', null, cs.chain.map((x) => h('div', { class: 'cp-row', style: 'flex-wrap:wrap' }, [
          h('div', { style: 'flex:1;min-width:190px' }, [
            h('div', { class: 'cp-row-t' }, (x.side === 'carrier' ? '🚛 ' : '🏢 ') + (x.org || '')),
            h('div', { class: 'cp-row-s' }, x.side + ' · joined ' + (x.joined_at ? new Date(x.joined_at).toLocaleDateString() : '') + ' · ' + (x.loads_posted || 0) + ' posted · ' + (x.trips_delivered || 0) + ' delivered'),
          ]), h('b', { style: 'color:var(--lbc-x-ok,#4ade80)' }, money9(x.your_earnings)),
        ]))) : h('div', { class: 'cp-row-s' }, 'Nobody yet — copy an invite above and send it to that broker or carrier you already know.'),
        h('div', { class: 'cp-row-t', style: 'margin:14px 0 4px' }, [icon('loads',15),' Chain loads — live']),
        loadRows.length ? h('div', null, loadRows) : h('div', { class: 'cp-row-s' }, 'Loads your clients post or haul appear here the moment they happen: POSTED → BOOKED → DELIVERED (+ your cut).'),
        noticeRows.length ? h('div', null, [h('div', { class: 'cp-row-t', style: 'margin:14px 0 4px' }, [icon('bell',15),' Latest activity']), ...noticeRows]) : null,
      ].filter(Boolean)));
    })();
    const pw = h('div'); panel.appendChild(pw); referralPayoutUI(pw, r);
    shell.appendChild(panel);
  })();
}

/* ---------- main app ---------- */
let NAV = [
  ['dashboard', 'Dashboard', 'dash'], ['health', 'Ratings', 'shield'], ['loads', 'Load Board', 'loads'], ['trips', 'My Loads', 'trips'],
  ['dispatcher', 'Dispatcher', 'handshake'], ['profile', 'My Profile', 'idcard'], ['fleet', 'Fleet', 'truck'], ['finance', 'Finance', 'finance'], ['documents', 'Documents', 'docs'],
  ['rates', 'Market Rates', 'tag'],
  ['notifications', 'Alerts', 'bell'],
  ['support', 'Support', 'support'], ['safety', 'Safety', 'sos'], ['account', 'Account', 'user'],
];

async function appView(user) {
  // C4a — auto-claim referral: the marketing site stores ?ref=CODE in localStorage; claim it
  // once, silently, on first portal entry (server enforces one-referrer-per-org + no self-claim).
  (async () => {
    let code = null; try { code = localStorage.getItem('lb_ref'); } catch (_) {}
    // bl_agent_0402 — profiles.signup_ref (captured at signup, maybe on another device) is claimed
    // server-side first; the localStorage code is the fallback. Both are silent and idempotent.
    try { await claimPendingReferral(code); } catch (_) {}
    if (!code) return;
    try { await claimReferral(code); } catch (_) {}
    try { localStorage.removeItem('lb_ref'); } catch (_) {}
  })();
  // bl_drv_0344 — DRIVER MODE. A driver member never calls cc_pocket_overview (owner-only); the shell is
  // built from cc_my_driver_context() + the owner's permissions. Everything below that is owner-only is
  // guarded with `if (DRV)`; the server denies it anyway.
  let DRV = null; let DM = null;
  // bl_perf_0415: the overview request leaves at the same time as the driver-context one (they never depended on each
  // other) — one round trip fewer before the shell can draw. A driver's overview result is simply ignored.
  const ovP9 = pocketOverview().then((v) => ({ v }), (e) => ({ e }));
  try { const dctx = await myDriverContext(); if (dctx && dctx.role === 'driver') DRV = dctx; if (dctx && dctx.role === 'unlinked') { unlinkedDriver(dctx); return; } } catch (_) {}
  window.__lbDriver = DRV;
  try { if (DRV) localStorage.setItem('lb_role_hint', 'driver'); } catch (_) {}
  window.__lbUI = { h, mount, openModal, lbToast, icon, cardHead };
  let ov;
  if (DRV) {
    try { DM = await import('./driver-mode.js'); } catch (e) { mount(root, h('div', { class: 'cp-auth' }, h('div', { class: 'cp-auth-card' }, [h('h1', null, 'Could not load'), h('p', { class: 'cp-auth-sub' }, 'Please refresh and try again.')]))); return; }
    if (DRV.membership_status === 'suspended' || !DRV.fleet_driver) { DM.renderBlocked(root, DRV, user); root.setAttribute('aria-busy', 'false'); return; }
    if (DM.installGate(root, DRV, user)) { root.setAttribute('aria-busy', 'false'); return; }
    NAV = DM.driverNav(DRV);
    ov = { carrier: DRV.carrier, compliance_ok: true, driver_mode: true, org_id: DRV.org_id };
    DM.startHeartbeat(DRV);
    DM.subscribe(DRV, () => location.reload());
  } else {
  try { const r9 = await ovP9; if (r9.e) throw r9.e; ov = r9.v; }
  catch (e) { if (/carrier account/i.test((e && e.message) || '')) { notCarrier(); return; } mount(root, h('div', { class: 'cp-auth' }, h('div', { class: 'cp-auth-card' }, [h('h1', null, 'Could not load'), h('p', { class: 'cp-auth-sub' }, 'Please refresh and try again.'), h('button', { class: 'cp-btn cp-btn-lg', onClick: () => boot() }, 'Retry')]))); return; }
  }

  const EXTRA_TABS = ['onboarding', 'notifications', 'settings', 'reinstate'];
  let tab = (location.hash || '').replace('#', '') || 'dashboard';
  if (tab.indexOf('/') > 0) { const _dl9 = tab.split('/'); tab = _dl9[0]; if (_dl9[1]) window.__lbDeepEnt = { tab: _dl9[0], id: _dl9.slice(1).join('/') }; }  // entity deep links: #loads/<id>, #trips/<id>
  if (!NAV.some(n => n[0] === tab) && !EXTRA_TABS.includes(tab)) tab = 'dashboard';
  const content = h('div', { class: 'cp-content' });
  const navLinks = {};

  // ---- Customizable bottom tab bar: the carrier picks their own 5 shortcuts (Settings → Customize).
  // bl_ui_0392 — variant C. The owner's bar is 4 destinations + the raised centre action, so
  // the shortcut list is 4 (was 5) and a carrier who already saved 5 keeps the first four.
  // The driver has no availability to post, so driver mode keeps its own 5-tab bar.
  const FAB_ON = !DRV;
  const TAB_MAX = FAB_ON ? 4 : 5;
  const TABBAR_DEFAULT = DRV ? DM.DRIVER_TABBAR : ['dashboard', 'loads', 'trips', 'fleet'];
  function tabPrefs() {
    try { const v = JSON.parse(localStorage.getItem('lb_tabs') || 'null'); if (Array.isArray(v) && v.length) { const ok = v.filter(id => NAV.some(n => n[0] === id)).slice(0, TAB_MAX); if (ok.length) return ok; } } catch (_) {}
    return TABBAR_DEFAULT;
  }
  // bl_avail_0394 — the centre button opens the availability form where the carrier already is.
  // It does not change tabs and it does not wait for a view: openPostingForm is defined in this
  // same scope, above, and fetches its own trucks and drivers.
  function openAvailFromBar() { openQuickPost('empty'); }   // bl_avail_0538 — the quick screen; More details = the full form
  // bl_ui_0393 — one short haptic on the centre action (Android/Chrome; iOS Safari has no
  // Vibration API and simply does nothing, which is why it is wrapped and never awaited).
  function tapBuzz() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (_) {} }
  const fabEl = () => h('button', { class: 'cp-fab', type: 'button', 'aria-label': 'Post your truck availability', onClick: () => { tapBuzz(); openAvailFromBar(); } }, [
    h('span', { class: 'cp-fab-in' }, icon('plus', 24)), h('span', null, 'Post'),
  ]);
  const sideNav = (mobile) => {
    const kids = (mobile ? tabPrefs().map(id => NAV.find(n => n[0] === id)).filter(Boolean) : NAV).map(([id, label, iconName]) => {
      const a = h('a', { class: 'cp-navlink', href: '#' + id, onClick: () => go(id) }, [icon(iconName, mobile ? 22 : 20), h('span', null, label)]);
      (navLinks[id] = navLinks[id] || []).push(a); return a;
    });
    if (mobile && FAB_ON) kids.splice(Math.ceil(kids.length / 2), 0, fabEl());
    return h('nav', { class: mobile ? 'cp-tabbar' : 'cp-nav' }, kids);
  };
  let mobileBar = null;
  function refreshTabbar() {
    if (!mobileBar) return;
    const nu = sideNav(true); mobileBar.replaceWith(nu); mobileBar = nu;
    Object.keys(navLinks).forEach(k => navLinks[k].forEach(a => a.classList.toggle('active', k === tab)));
    try { refreshOfferBadge(); refreshUnread(); } catch (_) {}   // bl_ui_0392 — the new links carry no badge yet
  }

  const titleEl = h('h1', { class: 'cp-top-title' }, 'Dashboard');
  const bellBadge = h('span', { class: 'cp-bell-badge', hidden: true });
  const bell = h('button', { class: 'cp-iconbtn cp-bell', title: 'Notifications', onClick: () => go('notifications') }, [icon('bell', 20), bellBadge]);
  async function refreshUnread() { try { const ns = await pocketNotifications(50); const u = (ns || []).filter(n => !n.read_at).length; if (u > 0) { bellBadge.textContent = String(u > 9 ? '9+' : u); bellBadge.hidden = false; } else bellBadge.hidden = true;
    setAppBadge(u);
    (navLinks['notifications'] || []).forEach(a9 => { let b9 = a9.querySelector('.cp-tab-badge'); if (u > 0) { if (!b9) { b9 = h('span', { class: 'cp-tab-badge' }); a9.appendChild(b9); } b9.textContent = String(u > 9 ? '9+' : u); } else if (b9) b9.remove(); });
  } catch (_) {} }
  // bl_ui_0392 — the ONE real count the carrier bar can carry: direct booking requests a broker
  // sent to this carrier and that are still open. Same source and same filter the Load Board's
  // "📨 Requests" tab counts with (cc_carrier_offers, status sent/viewed, not past expiry) — the
  // number on the tab and the number inside the tab can never disagree. No other carrier tab has
  // a real "needs you" count, so no other tab gets a badge.
  function paintTabBadge(tabId, n9, noun9) {
    (navLinks[tabId] || []).forEach(a9 => {
      let b9 = a9.querySelector('.cp-tab-badge');
      // bl_ui_0393 — the badge is REUSED, never re-created, so its pop animation fires once
      // when the count appears and not again on every two-minute refresh. A screen reader
      // hears "3 open requests", not a bare "3".
      if (n9 > 0) {
        if (!b9) { b9 = h('span', { class: 'cp-tab-badge' }); a9.appendChild(b9); }
        b9.textContent = String(n9 > 9 ? '9+' : n9);
        b9.setAttribute('aria-label', n9 + ' ' + (noun9 || 'waiting'));
      } else if (b9) b9.remove();
    });
  }
  async function refreshOfferBadge() {
    if (DRV) return;                       // a driver never receives offers
    try {
      const os9 = (await carrierOffers(50)) || [];
      const now9 = new Date();
      paintTabBadge('loads', os9.filter(o9 => (o9.status === 'sent' || o9.status === 'viewed') && (!o9.expiry_at || new Date(o9.expiry_at) > now9)).length, 'open booking requests');
    } catch (_) { /* leave the badge as it is — never guess a number */ }
  }
  refreshOfferBadge(); setInterval(refreshOfferBadge, 120000);
  // ---- Availability (Online/Offline) — REAL state stored in dispatch preferences ----
  const availPill = h('button', { class: 'cpx-avail on cpx-desktop', title: 'Your availability for new loads', onClick: () => toggleAvail() }, '…');
  let _dp = null, _dashK = null;
  function setAvailUI(on) { availPill.textContent = on ? 'Online' : 'Offline'; availPill.classList.toggle('on', !!on); availPill.classList.toggle('off', !on); }
  // NOTE: even if prefs fail to load, the toggle must stay ALIVE — previous version left _dp null
  // on error which made the Online button permanently dead. Default to { available: true }.
  // the break-even card saved a rate floor: this copy is written back whole by the availability switch, so read it again
  window.addEventListener('lb:dispatch-prefs-saved', async () => { if (DRV) return; try { _dp = (await getDispatchPrefs()) || _dp; } catch (_) {} });
  (async () => { if (DRV) { _dp = { available: true }; return; } try { _dp = (await getDispatchPrefs()) || {}; } catch (_) { _dp = { available: true }; } setAvailUI(_dp.available !== false); })();
  async function toggleAvail() {
    if (!_dp) _dp = { available: true };
    const next = !(_dp.available !== false);
    availPill.disabled = true; const was = availPill.textContent; availPill.textContent = '…';
    try {
      await setDispatchPrefs({ min_rpm: _dp.min_rpm || null, preferred_equipment: _dp.preferred_equipment || [],
        preferred_lanes: _dp.preferred_lanes || [], home_base: _dp.home_base || null,
        max_deadhead_miles: _dp.max_deadhead_miles || null, notes: _dp.notes || null, available: next });
      _dp.available = next; setAvailUI(next);
    } catch (e) { availPill.textContent = was; alert((e && e.message) || 'Could not update availability.'); }
    availPill.disabled = false;
  }

  // ---- Side drawer (inDrive pattern): profile + full menu + sign out ----
  function openDrawer() {
    const scrim = h('div', { class: 'cpx-scrim' });
    // Rating line — real data from party_ratings; honest "New" state until reviews exist.
    const dStars = h('div', { class: 'cpx-d-rating' }, 'New — no ratings yet');
    (async () => { try { const r = await myRating(); if (r && r.avg != null) dStars.textContent = '★ ' + r.avg + '  (' + (r.count || 0) + ')'; } catch (_) {} })();
    const items = NAV.map(([id, label, iconName]) => h('button', { class: 'cpx-d-item' + (tab === id ? ' active' : ''), onClick: () => { close(); go(id); } }, [
      icon(iconName, 20), h('span', null, label),
      (id === 'documents' && !ov.compliance_ok) ? h('span', { class: 'cpx-d-pill' }, 'Action needed') : '',
    ]));
    const notifItem = h('button', { class: 'cpx-d-item' + (tab === 'notifications' ? ' active' : ''), onClick: () => { close(); go('notifications'); } }, [icon('bell', 20), h('span', null, 'Notifications'), bellBadge.hidden ? '' : h('span', { class: 'cpx-d-badge' }, bellBadge.textContent)]);
    const setItem = h('button', { class: 'cpx-d-item' + (tab === 'settings' ? ' active' : ''), onClick: () => { close(); go('settings'); } }, [icon('cog', 20), h('span', null, 'Settings')]);
    // Big availability CTA — inDrive's bottom-mode-button position, LoadBoot brand orange. REAL state.
    const cta = h('button', { class: 'cpx-d-cta' }, '');
    function paintCta() {
      const on = !(_dp && _dp.available === false);
      cta.textContent = on ? '● Online — receiving load offers' : 'Go online — start receiving loads';
      cta.classList.toggle('on', on); cta.classList.toggle('off', !on);
    }
    paintCta();
    cta.onclick = async () => { cta.disabled = true; cta.textContent = 'Updating…'; await toggleAvail(); paintCta(); paintDot(); cta.disabled = false; };
    // Live week-stats strip — REAL numbers from the same dashboard aggregate (no dummy data).
    // four tiles, two by two - same as the native app's drawer (10 Dec 2026: three tiles used to wrap and leave one alone)
    const dStat = (ic, tint, label, goto) => h('button', { class: 'cpx-d-stat q', 'aria-label': label, onClick: () => { close(); go(goto); } }, [
      h('i', { style: 'background:' + tint + '26' }, glyph(ic, 16, tint, 2)), h('div', null, [h('b', null, '—'), h('span', null, label)])]);
    const sTrips = dStat('route', '#60A5FA', 'Active trips', 'trips'), sOff = dStat('bolt', '#FB923C', 'New offers', 'loads'),
      sDeliv = dStat('check', '#A78BFA', 'Delivered 7d', 'trips'), sRev = dStat('wallet', '#4ADE80', 'Revenue 7d', 'finance');
    const dNum = (b, v) => { b.querySelector('b').textContent = v; };
    (async () => { try {
      if (DRV) return;
      if (!_dashK) _dashK = await carrierDashboard();
      const k = (_dashK && _dashK.kpis) || {};
      dNum(sTrips, String(k.active_trips ?? 0)); dNum(sOff, String(k.open_offers ?? 0));
      dNum(sDeliv, String(k.delivered_this_week ?? 0)); dNum(sRev, money(k.revenue_this_week ?? 0));
    } catch (_) {} })();
    // Availability dot on the avatar (green = online, grey = offline) — mirrors the real toggle.
    const avaDot = h('span', { class: 'cpx-d-avadot' });
    function paintDot() { avaDot.style.background = !(_dp && _dp.available === false) ? 'var(--lbc-x-ok,#22c55e)' : '#64748b'; }
    paintDot();
    const drawer = h('aside', { class: 'cpx-drawer' }, [
      h('div', { class: 'cpx-d-head', onClick: () => { close(); go('account'); } }, [
        h('div', { class: 'cpx-d-ava', style: 'position:relative' }, [document.createTextNode((ov.carrier || 'C').trim().charAt(0).toUpperCase()), avaDot]),
        h('div', { style: 'min-width:0;flex:1' }, [
          h('div', { class: 'cpx-d-name' }, ov.carrier || 'Carrier'),
          dStars,
          h('div', { class: 'cpx-d-sub', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, (user && user.email) || ''),
        ]),
        h('div', { class: 'cpx-d-chev' }, '›'),
      ]),
      h('div', { class: 'cpx-d-stats q4' }, [sTrips, sOff, sDeliv, sRev]),
      h('div', { class: 'cpx-d-items' }, [...items, notifItem, setItem]),
      h('div', { class: 'cpx-d-foot' }, [
        h('button', { class: 'cpx-d-item', onClick: async () => { await signOut(); location.reload(); } }, [icon('logout', 20), h('span', null, 'Sign out')]),
        cta,
        h('div', { class: 'cpx-d-site' }, 'loadboot.com · The Operating System for Trucking'),
      ]),
    ]);
    function close() { scrim.classList.remove('show'); drawer.classList.remove('show'); setTimeout(() => { scrim.remove(); drawer.remove(); }, 220); }
    scrim.onclick = close;
    scrim.addEventListener('touchmove', (e) => { e.preventDefault(); }, { passive: false });   // bl_ui_0532 — the dim area never scrolls the page
    document.body.appendChild(scrim); lockPage(scrim); document.body.appendChild(drawer);
    requestAnimationFrame(() => { scrim.classList.add('show'); drawer.classList.add('show'); });
  }

  const shell = h('div', { class: 'cp-shell' }, [
    h('aside', { class: 'cp-side' }, [
      h('div', { class: 'cp-brandrow' }, brandLogo({ dark: true, sub: DRV ? 'Driver' : window.__LB_AGENT ? 'Agent' : 'Carrier' })),
      sideNav(false),
      h('div', { class: 'cp-side-foot' }, [
        h('div', { class: 'cp-carrier' }, [h('div', { class: 'cp-carrier-name' }, ov.carrier || 'Carrier'), h('div', { class: 'cp-carrier-mail' }, (user && user.email) || '')]),
        h('button', { class: 'cp-side-out', onClick: async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.lastChild.textContent = 'Signing out…'; await signOut(); location.reload(); } }, [icon('logout', 16), h('span', null, 'Sign out')]),
      ]),
    ]),
    h('main', { class: 'cp-main' }, [
      h('header', { class: 'cp-top' }, [
        h('div', { class: 'cp-top-left' }, [
          h('button', { class: 'cpx-burger', 'aria-label': 'Menu', onClick: (e) => { e.stopPropagation(); openDrawer(); } }, icon('menu', 24)),
          titleEl,
        ]),
        h('div', { class: 'cp-top-right' }, [
          availPill,
          themeToggleBtn(),   // bl_ui_theme carrier: one tap Light ↔ Dark (also Settings → Appearance)
          h('button', { class: 'cp-iconbtn cpx-desktop', title: 'Settings', onClick: () => go('settings') }, icon('cog', 20)),
          h('button', { class: 'cp-chip cp-chip-btn cpx-desktop ' + (ov.compliance_ok ? 'ok' : 'warn'), title: ov.compliance_ok ? 'Account compliant' : 'Action needed \u2014 finish your setup', onClick: () => go(ov.compliance_ok ? 'account' : 'documents') }, ov.compliance_ok ? 'Compliant' : 'Action needed'),
          bell,
          (() => {
            // Account menu — modern avatar dropdown: identity + Settings + Sign out.
            const menu = h('div', { class: 'cp-menu', hidden: true }, [
              h('div', { class: 'cp-menu-id' }, [
                h('div', { class: 'cp-menu-name' }, ov.carrier || 'Carrier account'),
                h('div', { class: 'cp-menu-mail' }, (user && user.email) || ''),
              ]),
              h('button', { class: 'cp-menu-item', onClick: () => { menu.hidden = true; go('account'); } }, [icon('user', 16), h('span', null, 'Account & settings')]),
              h('button', { class: 'cp-menu-item', onClick: () => { menu.hidden = true; go('documents'); } }, [icon('docs', 16), h('span', null, 'Documents')]),
              h('button', { class: 'cp-menu-item cp-menu-out', onClick: async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.lastChild.textContent = 'Signing out…'; await signOut(); location.reload(); } }, [icon('logout', 16), h('span', null, 'Sign out')]),
            ]);
            const btn = h('button', { class: 'cp-avatar', 'aria-haspopup': 'menu', 'aria-label': 'Account menu', title: (user && user.email) || '', onClick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; }, html: '<span style="width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#0883F7,#1d4ed8);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:15px">' + (((user && user.email) || '?').trim().charAt(0).toUpperCase()) + '</span>' });
            document.addEventListener('click', () => { menu.hidden = true; });
            return h('div', { class: 'cp-menuwrap' }, [btn, menu]);
          })(),
        ]),
      ]),
      content,
    ]),
    (mobileBar = sideNav(true)),
  ]);
  mount(root, shell);
  // bl_train_0548: a demo / training carrier always carries the "nothing here is real" strip, and its trip map
  // offers the test-drive simulator (a trainee is never at the pickup, so GPS check-ins could not happen).
  sessionDemoState().then((st) => {
    if (!st || !st.is_demo) return;
    window.__LB_TRAINING = !!st.training;
    setTrainingBanner(true, st.training
      ? { title: 'TRAINING ACCOUNT — nothing here is real', sub: 'Practice carrier' + (st.label ? ' · ' + st.label : '') + ' — emails, SMS, calls and payments are switched off' }
      : { title: 'DEMO ACCOUNT — nothing here is real', sub: 'Demonstration data only' });
  }).catch(() => {});
  if (DRV) { try { availPill.hidden = true; shell.querySelectorAll('.cp-top-right .cp-chip-btn, .cp-top-right [title="Settings"]').forEach((x) => { x.hidden = true; }); } catch (_) {} }
  // bl_ux_0320: pin/collapse sidebar. Labels stay while the account is still being set up; once
  // compliant the rail collapses by default (the carrier can pin it open any time).
  mountSideRail(shell, { key: window.__LB_AGENT ? 'agent' : 'carrier', defaultCollapsed: false });   // owner 23 Sep 2026: always open wide; the carrier's own toggle is remembered
  root.setAttribute('aria-busy', 'false');
  // Pull-to-refresh (big-brand standard): re-runs the current view + unread count.
  try { attachPullToRefresh(content, async () => { render(); refreshUnread(); }); } catch (_) {}
  // Guided tour + floating "?" help (24 Sep 2026). Engine: ../shared/ui/tour.js, copy: ./tour-content.js.
  // The flow follows the person: owner, driver, or a driver who can see the board (in-house dispatcher).
  // Progress is localStorage only (lb_tour.carrier.v1). The agent portal has its own shell (agentPortal) and
  // its own tour (../agent/tour-content.js), so it is skipped here. autoStart() runs after the first go(tab) below.
  let tour = null, help = null;
  if (!window.__LB_AGENT) {
    try {
      const tourNav = (r) => go(String(r || '').replace(/^#/, '').split('/')[0] || 'dashboard');   // routes come as '#loads'
      // Every driver login gets the DRIVER flow (4 Dec 2026). It used to be the DISPATCHER flow for a driver with
      // loads.view_board ("Driver + book loads"): that flow is written for a fleet owner — "Assign a driver and a truck",
      // "Post an empty truck", "Add your trucks and drivers" on #fleet, "Add a driver" — none of which a driver can do,
      // and it skipped Safety / check-in / POD. No carrier login is an in-house dispatcher, so that flow has no user here.
      const tourRole = DRV ? 'driver' : 'owner';
      tour = createTour({ key: 'carrier', version: 1, role: tourRole, flows: CARRIER_TOUR.flows, screens: CARRIER_TOUR.screens, navigate: tourNav, currentRoute: () => tab });
      help = mountHelp(tour, { supportRoute: '#support', navigate: tourNav });
      window.__lbTour = tour;   // replay hook for Settings / support; nothing depends on it
    } catch (_) { tour = null; help = null; }
  }

  function go(id) {
    tab = id; if (location.hash !== '#' + id && location.hash.indexOf('#' + id + '/') !== 0) history.replaceState(null, '', '#' + id);  // keep #tab/<deep> (bl_agent_0403); replace, not push — keeps Back working / no hash pile-up
    Object.keys(navLinks).forEach(k => navLinks[k].forEach(a => {
      const on9 = (k === tab); a.classList.toggle('active', on9);
      if (on9) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');   // bl_ui_0393
    }));
    const item = NAV.find(n => n[0] === tab);
    titleEl.textContent = item ? item[1] : ({ notifications: 'Notifications', onboarding: 'Onboarding', settings: 'Settings', reinstate: 'Account reinstatement' }[tab] || 'Dashboard');
    render();
    if (help) { try { help.onRoute(tab); } catch (_) {} }
  }
  window.addEventListener('hashchange', () => { let t = (location.hash || '').replace('#', ''); if (t.indexOf('/') > 0) { const p9 = t.split('/'); t = p9[0]; if (p9[1]) window.__lbDeepEnt = { tab: t, id: p9.slice(1).join('/') }; }
    if (t && t !== tab && (NAV.some(n => n[0] === t) || EXTRA_TABS.includes(t))) go(t); else if (t === tab && window.__lbDeepEnt) render(); });
  // Big-brand Android back: from any non-home tab, back returns to Dashboard first;
  // only from Dashboard does it leave the app. Open modals are handled in backnav.js.
  initBackNav({ goHome: () => { if (tab !== 'dashboard') { go('dashboard'); return true; } return false; } });

  function render() {
    if (DRV) {   // bl_drv_0344: driver views replace the owner ones; the rest (trips, loads, alerts, safety, support, rates) are shared and server-scoped
      const api = { go };
      if (tab === 'dashboard' || tab === 'onboarding' || tab === 'reinstate' || tab === 'health') { DM.renderToday(content, DRV, api); return; }
      if (tab === 'account' || tab === 'settings' || tab === 'profile') { DM.renderMe(content, DRV, api); return; }
      if (tab === 'finance') { DM.renderEarnings(content, DRV); return; }
      if (tab === 'documents') { DM.renderDocsStatus(content, DRV); return; }
      if (tab === 'fleet') { DM.renderFleetReadOnly(content, DRV); return; }
    }
    if (tab === 'settings') { loadSettings(); return; }
    if (tab === 'loads') loadLoads();
    else if (tab === 'trips') loadTrips();
    else if (tab === 'fleet') loadFleet();
    else if (tab === 'finance') loadFinance();
    else if (tab === 'documents') loadDocuments();
    else if (tab === 'support') loadSupport();
    else if (tab === 'account') loadAccount();
    else if (tab === 'onboarding') loadOnboarding();
    else if (tab === 'profile') import('./profile-view.js').then(function (m) { m.renderMyProfile(content); }).catch(function () { mount(content, h('div', { class: 'cp-muted' }, 'Could not load your profile.')); });
    else if (tab === 'dispatcher') import('./dispatcher-desk.js').then(function (m) { m.renderDispatcherDesk(content); }).catch(function (e9) { mount(content, h('div', { class: 'cp-card' }, h('div', { class: 'cp-err' }, 'Could not open the Dispatcher tab (' + ((e9 && e9.message) || 'load error') + '). Clear the app cache and sign in again.'))); });   // bl_disp_0408
    else if (tab === 'notifications') loadNotifications();
    else if (tab === 'health') loadHealth();
    else if (tab === 'reinstate') loadReinstate();
    else if (tab === 'safety') loadSafety();
    else if (tab === 'rates') import('../shared/market-widget.js').then(function (m) { const hst = h('div'); const fuelHost9 = h('div'); mount(content, h('div', null, [hst, fuelHost9]));
      m.renderMarketWidget(hst, { sub: 'What lanes PAY the truck right now \u2014 real LoadBoot bookings + national benchmarks. Never haul below your cost per mile.' });
      // 2026-08 audit + owner request: fuel finder — DOE/EIA weekly diesel by region (auto-refreshed weekly).
      (async function () { try {
        const fp9 = await fuelPricesGet(); if (!Array.isArray(fp9) || !fp9.length) return;
        const us9 = fp9.find(function (x9) { return x9.region === 'US average'; });
        fuelHost9.appendChild(h('div', { class: 'cp-card', style: 'margin-top:12px' }, [
          cardHead('\u26fd Diesel prices \u2014 DOE weekly survey', us9 ? 'US average $' + Number(us9.diesel).toFixed(3) + '/gal \u00b7 week of ' + us9.as_of : ''),
          h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px' }, fp9.filter(function (x9) { return x9.region !== 'US average'; }).map(function (x9) {
            const hot9 = us9 && Number(x9.diesel) > Number(us9.diesel);
            return h('div', { style: 'border:1px solid rgba(148,163,184,.25);border-radius:12px;padding:10px 12px' }, [
              h('div', { class: 'cp-row-s', style: 'font-weight:700' }, x9.region),
              h('div', { style: 'font-weight:800;font-size:1.05rem;color:' + (hot9 ? 'var(--lbc-x-gold,#fbbf24)' : 'var(--lbc-x-ok,#4ade80)') }, '$' + Number(x9.diesel).toFixed(3) + '/gal'),
            ]);
          })),
          h('div', { class: 'cp-row-s', style: 'margin-top:8px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Fuel your profit engine uses this data \u2014 set your MPG in Settings. Green = at/below national average, amber = above.'),
        ]));
      } catch (_) {} })(); }).catch(function () { mount(content, h('div', { class: 'cp-muted' }, 'Could not load market rates.')); });
    else loadDashboard();
    try { const de9 = window.__lbDeepEnt; if (de9 && de9.tab === 'trips' && de9.id && tab === 'trips') { window.__lbDeepEnt = null; let n9 = 0; const iv9 = setInterval(() => { n9++; const el9 = content.querySelector('[data-trip="' + de9.id + '"]'); if (el9) { clearInterval(iv9); el9.scrollIntoView({ behavior: 'smooth', block: 'start' }); el9.style.outline = '2px solid #0883F7'; el9.style.outlineOffset = '3px'; setTimeout(() => { el9.style.outline = ''; }, 3500); } else if (n9 > 25) clearInterval(iv9); }, 200); } } catch (_) {}
    try { lbRunDeepLink(tab); } catch (_) {}   // #fleet/add-truck, #account/payments, #documents/w9 …
  }

  /* ----- on-open prompts: notifications + location ----- */
  function openPrompts() {
    promptHost.innerHTML = '';   // clear first — otherwise prompts stack on every dashboard visit
    if (pushSupported()) {
      isPushEnabled().then(on => {
        if (on) return;
        try { if (Date.now() - Number(localStorage.getItem('lb_hide_push') || 0) < 14 * 864e5) return; } catch (_) {}
        if (Notification.permission === 'denied') {
          const dcard = h('div', { class: 'cp-prompt' }, [
            icon('bell', 22),
            h('div', { class: 'cp-prompt-txt' }, [h('b', null, 'Notifications are blocked'), h('span', null, 'Turn them on in your phone Settings \u2192 Apps \u2192 LoadBoot \u2192 Notifications to get load offers and payment alerts.')]),
            h('button', { class: 'cp-prompt-x', onClick: () => { try { localStorage.setItem('lb_hide_push', String(Date.now())); } catch (_) {} dcard.remove(); } }, '\u00d7'),
          ]);
          promptHost.appendChild(dcard);
          return;
        }
        const card = h('div', { class: 'cp-prompt' }, [
          icon('bell', 22),
          h('div', { class: 'cp-prompt-txt' }, [h('b', null, 'Turn on notifications'), h('span', null, 'Get alerts for new loads, payments and dispatcher messages.')]),
          h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = '…'; try { const _ct1638 = ev.currentTarget; await enablePush('Carrier portal'); card.remove(); } catch (e) { _ct1638.disabled = false; _ct1638.textContent = 'Enable'; alert((e && e.message) || 'Could not enable.'); } } }, 'Enable'),
          h('button', { class: 'cp-prompt-x', onClick: () => { try { localStorage.setItem('lb_hide_push', String(Date.now())); } catch (_) {} card.remove(); } }, '×'),
        ]);
        promptHost.appendChild(card);
      });
    }
    if (navigator.geolocation && !(function () { try { return Date.now() - Number(localStorage.getItem('lb_hide_geo') || 0) < 14 * 864e5; } catch (_) { return false; } })()) {
      const card = h('div', { class: 'cp-prompt' }, [
        icon('pin', 22),
        h('div', { class: 'cp-prompt-txt' }, [h('b', null, 'Share your location'), h('span', null, 'Let dispatch see your position while a load is active. You stay in control.')]),
        h('button', { class: 'cp-btn cp-btn-sm', onClick: (ev) => { ev.currentTarget.disabled = true; navigator.geolocation.getCurrentPosition(() => { ev.currentTarget.textContent = 'Allowed ✓'; card.remove(); }, () => { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Allow'; }); } }, 'Allow'),
        h('button', { class: 'cp-prompt-x', onClick: () => { try { localStorage.setItem('lb_hide_geo', String(Date.now())); } catch (_) {} card.remove(); } }, '×'),
      ]);
      promptHost.appendChild(card);
    }
  }
  const promptHost = h('div', { class: 'cp-prompts' });

  /* ----- Dashboard ----- */
  // Star row helper (official palette: orange stars like the brand accent)
  const starsRow = (avg, size) => {
    const full = Math.round(Number(avg) || 0);
    return h('span', { style: 'color:var(--lbc-x-warn,#F97316);font-size:' + (size || 16) + 'px;letter-spacing:2px' }, '★'.repeat(full) + '☆'.repeat(5 - full));
  };
  /* ----- Amazon-style appeal: reinstatement request / health plan of action ----- */
  async function loadReinstate() {
    mount(content, h('div', { class: 'cp-muted' }, 'Loading\u2026'));
    let ov = {}; try { ov = (await pocketOverview()) || {}; } catch (_) {}
    let hist = []; try { hist = (await myReinstatements()) || []; } catch (_) {}
    const paused = ov.account_status === 'paused';
    const kind = paused ? 'reinstate' : 'health_poa';
    const open = hist.find((r) => (r.status === 'submitted' || r.status === 'in_review') && r.kind === kind);
    const reason = String(ov.pause_reason || '');

    // Predefined requirements per pause-reason category
    const REQ = (() => {
      if (/insur|coi/i.test(reason)) return [
        { t: 'New Certificate of Insurance (COI)', d: 'Active policy showing $1M auto liability + $100k cargo, with LoadBoot LLC, 30 N Gould St, Ste N, Sheridan, WY 82801 listed as certificate holder. Ask your insurance agent \u2014 they issue it the same day, free.', type: 'insurance' }];
      if (/fmcsa|authority|oos/i.test(reason)) return [
        { t: 'FMCSA authority proof', d: 'Your authority must show ACTIVE again. Upload the FMCSA reinstatement letter or your updated MCS-150 confirmation.', type: 'authority' }];
      if (/safety/i.test(reason)) return [
        { t: 'Written explanation + supporting documents', d: 'Explain the incident, what you changed (driver, equipment, process), and attach anything that proves it (inspection report, training record).', type: 'other' }];
      if (/payment|settlement/i.test(reason)) return [
        { t: 'Proof the dispute is resolved', d: 'Upload the settlement confirmation, payment receipt, or written agreement that closes the dispute.', type: 'other' }];
      if (/fraud|spoof/i.test(reason)) return [
        { t: 'Written explanation + device/ELD evidence', d: 'Explain the GPS anomaly and attach ELD logs or device records covering the trip(s) in question.', type: 'other' }];
      if (/claim/i.test(reason)) return [
        { t: 'Plan of action for claims', d: 'What caused the claims, what you fixed, and how you will prevent the next one. Attach any repair/insurance paperwork.', type: 'other' }];
      if (/hold/i.test(reason)) return [];
      return paused ? [{ t: 'Supporting document (if any)', d: 'Attach anything that shows the issue is fixed.', type: 'other' }] : [];
    })();

    // Health mode: requirements come from the exact factors that dropped
    let poaCtx = null;
    if (!paused) {
      try { poaCtx = JSON.parse(sessionStorage.getItem('lb:poa:ctx') || 'null'); } catch (_) {}
      const F = (poaCtx && poaCtx.factors) || [];
      const seen = {};
      F.forEach((f) => {
        const t = String(f.label || '').toLowerCase();
        let item = null;
        if (/on-?time|deliver|late|pickup|trip|dwell|pod/.test(t)) item = { t: 'Delivery performance \u2014 explain every late trip', d: 'What caused the late pickup/delivery (breakdown, traffic, planning?), what you changed, and your prevention plan \u2014 departure buffers, route check, backup truck.', type: 'other', k: 'perf' };
        else if (/insur|coi/.test(t)) item = { t: 'Updated Certificate of Insurance', d: 'Fresh COI from your agent \u2014 the score recovers as soon as it verifies.', type: 'insurance', k: 'coi' };
        else if (/authorit|fmcsa|mcs/.test(t)) item = { t: 'FMCSA authority proof', d: 'Reinstatement letter or updated MCS-150 confirmation.', type: 'authority', k: 'auth' };
        else if (/doc|complian|w-?9|agreement|expir/.test(t)) item = { t: 'Expired / missing document', d: 'Re-upload the document flagged in your health breakdown \u2014 that factor heals immediately after approval.', type: 'other', k: 'doc' };
        else if (/claim|damage|cargo/.test(t)) item = { t: 'Claims \u2014 plan of action', d: 'Root cause of the claim(s), repair/insurance paperwork, and how you prevent the next one.', type: 'other', k: 'claim' };
        else if (/dispute|payment|invoice|settle/.test(t)) item = { t: 'Payment dispute resolution proof', d: 'Settlement confirmation or written agreement.', type: 'other', k: 'pay' };
        else item = { t: (f.label || 'Factor') + ' \u2014 explain and fix', d: 'Describe what dropped this factor and the concrete step you took.', type: 'other', k: 'gen' + t.slice(0, 8) };
        if (item && !seen[item.k]) { seen[item.k] = 1; REQ.push(item); }
      });
    }

    const demand = (!paused && ov.poa_required) ? ov.poa_required : null;
    const lastKind = hist.find((r) => r.kind === kind);
    const needMore = lastKind && lastKind.status === 'more_info' ? lastKind : null;
    const helpBtn9 = (small) => h('button', { class: 'cp-btn cp-btn-sm ghost', style: small ? 'margin:0' : 'margin-top:10px', title: 'Talk to LoadBoot support / live chat', onClick: () => go('support') }, '\ud83c\udfa7 Need help?');
    const mkDl = (note9, fromIso) => {
      const m9 = /DEADLINE:\s*respond within\s*(\d+)\s*(hour|day)/i.exec(note9 || '');
      if (!m9 || !fromIso) return null;
      const dl9 = new Date(fromIso).getTime() + Number(m9[1]) * (m9[2].toLowerCase() === 'hour' ? 36e5 : 864e5);
      const tEl = h('span', { style: 'font-weight:800' }, '');
      let wasConn = false; const tick = () => {
        if (tEl.isConnected) wasConn = true; else if (wasConn) { clearInterval(iv9); return; }
        const left = dl9 - Date.now();
        if (left <= 0) { tEl.textContent = '\u23f0 DEADLINE PASSED \u2014 answer immediately to avoid the consequence'; tEl.style.color = 'var(--lbc-x-danger,#f87171)'; return; }
        const hh = Math.floor(left / 36e5), mm = Math.floor((left % 36e5) / 6e4);
        tEl.textContent = '\u23f3 ' + (hh >= 48 ? Math.floor(hh / 24) + 'd ' + (hh % 24) + 'h' : hh + 'h ' + mm + 'm') + ' left to respond';
        tEl.style.color = left < 3 * 36e5 ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-gold,#fbbf24)';
      }; const iv9 = setInterval(tick, 30e3); tick();
      return tEl;
    };
    const buildUnifiedCard = () => {
    // ONE card: every issue (kind) as its own dated section, View details opens the full dated thread
      const unifiedCard = h('div', { class: 'cp-card' }, [h('div', { class: 'cp-row-t' }, '\ud83d\udcac Requests & conversation \u2014 issue-wise'), h('div', { class: 'cp-row-s' }, 'Loading\u2026')]);
      (async () => {
      const KINDS9 = [['health_poa', '\ud83d\udccb Account health \u2014 plan of action'], ['reinstate', '\u25b6 Account reinstatement']];
      const secs = [];
      for (const [k9, label9] of KINDS9) {
        let ev = []; try { ev = (await poaThread(k9)) || []; } catch (_) { ev = []; }
        if (!ev.length) continue;
        const reqsK = hist.filter((r) => r.kind === k9);
        const latest = reqsK[0] || null;
        const stPill = latest ? (() => { const pl = (latest.status === 'approved') ? ['\u2713 Approved', 'rgba(22,163,74,.15)', 'var(--lbc-x-ok,#4ade80)'] : latest.status === 'rejected' ? ['\u2715 Declined', 'rgba(239,68,68,.15)', 'var(--lbc-x-danger,#f87171)'] : latest.status === 'in_review' ? ['\u23f3 In review', 'rgba(8,131,247,.15)', 'var(--lbc-x-link,#3b9dff)'] : latest.status === 'more_info' ? ['\u21a9 More info needed', 'rgba(217,119,6,.15)', 'var(--lbc-x-gold,#fbbf24)'] : ['\u2022 Submitted', 'rgba(217,119,6,.15)', 'var(--lbc-x-gold,#fbbf24)']; return h('span', { class: 'cp-pill', style: 'background:' + pl[1] + ';color:' + pl[2] }, pl[0]); })() : null;
        const d0 = ev[0] && ev[0].at ? new Date(ev[0].at).toLocaleDateString() : '';
        const d1 = ev[ev.length - 1] && ev[ev.length - 1].at ? new Date(ev[ev.length - 1].at).toLocaleDateString() : '';
        const body9 = h('div', { style: 'display:none;margin-top:8px;border-top:1px dashed rgba(148,163,184,.25);padding-top:6px' });
        let lastDay = '';
        ev.forEach((e9) => {
          const day9 = e9.at ? new Date(e9.at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
          if (day9 && day9 !== lastDay) { lastDay = day9; body9.appendChild(h('div', { style: 'text-align:center;margin:8px 0 2px' }, h('span', { class: 'cp-pill', style: 'background:rgba(148,163,184,.15);color:var(--lbc-x-ink3,#94a3b8);font-size:.7rem' }, day9))); }
          const you = e9.who === 'you';
          const tone9 = e9.type === 'accepted' ? ['rgba(22,163,74,.12)', 'var(--lbc-x-ok,#4ade80)', '\u2713 Accepted'] :
                        e9.type === 'declined' ? ['rgba(239,68,68,.12)', 'var(--lbc-x-danger,#f87171)', '\u2715 Declined'] :
                        e9.type === 'more_info' ? ['rgba(217,119,6,.12)', 'var(--lbc-x-gold,#fbbf24)', '\u21a9 More info requested'] :
                        e9.type === 'demand' ? ['rgba(217,119,6,.12)', 'var(--lbc-x-gold,#fbbf24)', '\ud83d\udccb Demand' + (e9.factor ? ' \u2014 ' + e9.factor : '')] :
                        e9.type === 'pause' ? ['rgba(239,68,68,.12)', 'var(--lbc-x-danger,#f87171)', '\u23f8 Account paused' + (e9.factor ? ' (' + e9.factor + ')' : '')] :
                        you ? ['rgba(8,131,247,.12)', 'var(--lbc-x-link,#3b9dff)', '\ud83d\udce4 Your answer'] : ['rgba(148,163,184,.12)', 'var(--lbc-x-ink3,#94a3b8)', 'Reply'];
          body9.appendChild(h('div', { style: 'display:flex;justify-content:' + (you ? 'flex-end' : 'flex-start') + ';margin:5px 0' },
            h('div', { style: 'max-width:88%;background:' + tone9[0] + ';border:1px solid rgba(148,163,184,.18);border-radius:12px;padding:9px 12px' }, [
              h('div', { style: 'display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap' }, [
                h('span', { style: 'font-weight:800;font-size:.78rem;color:' + tone9[1] }, (you ? 'YOU' : ('LOADBOOT ' + (lbTeamOf(e9.text) || 'REVIEW').toUpperCase())) + ' \u00b7 ' + tone9[2]),
                h('span', { class: 'cp-row-s', style: 'font-size:.72rem' }, e9.at ? new Date(e9.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''),
              ]),
              h('div', { class: 'cp-row-s', style: 'white-space:pre-wrap;margin-top:4px' }, e9.text || ''),
              (Array.isArray(e9.attachments) && e9.attachments.length) ? h('div', { class: 'cp-row-s', style: 'margin-top:4px;color:var(--lbc-x-link,#3b9dff);cursor:pointer', onClick: (x9) => { x9.stopPropagation(); go('documents'); } }, '\ud83d\udcce ' + e9.attachments.map((a9) => a9.file_name).join(' \u00b7 ') + ' \u2014 view in Documents \u2192') : null,
            ].filter(Boolean))));
        });
        const caret9 = h('span', { style: 'color:var(--lbc-x-link,#3b9dff);font-weight:700;font-size:.85rem' }, '\u25be View details');
        secs.push(h('div', { style: 'border:1px solid rgba(148,163,184,.2);border-radius:12px;padding:10px 12px;margin-top:8px' }, [
          h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer', onClick: () => { const on = body9.style.display !== 'none'; body9.style.display = on ? 'none' : 'block'; caret9.textContent = on ? '\u25be View details' : '\u25b4 Hide'; } }, [
            h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [h('span', { style: 'font-weight:700;font-size:.92rem' }, label9), stPill].filter(Boolean)),
            h('div', { style: 'display:flex;gap:8px;align-items:center' }, [h('span', { class: 'cp-row-s', style: 'font-size:.75rem' }, d0 === d1 ? d0 : d0 + ' \u2192 ' + d1), caret9]),
          ]),
          body9,
        ]));
      }
      mount(unifiedCard, h('div', null, [
        h('div', { class: 'cp-row-t' }, '\ud83d\udcac Requests & conversation \u2014 issue-wise'),
        secs.length ? h('div', null, secs) : h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'No conversation yet.'),
        h('div', { style: 'display:flex;justify-content:center' }, helpBtn9(false)),
      ]));
      })();
      return unifiedCard;
    };
    const head = h('div', { class: 'cp-card', style: paused ? 'border-color:rgba(239,68,68,.45)' : 'border-color:rgba(217,119,6,.4)' }, [
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap' }, [
        h('div', { class: 'cp-row-t', style: 'font-size:1.05rem;color:' + (paused ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-gold,#fbbf24)') }, paused ? '\u23f8 Account paused \u2014 ' + (ov.pause_scope === 'booking' ? 'booking blocked' : 'all services blocked') : '\ud83d\udccb Plan of action \u2014 account health'),
        helpBtn9(true),
      ]),
      paused && reason ? h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Reason on file: ' + reason) : null,
      h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, paused
        ? 'Complete the requirements below and submit \u2014 our team reviews every request within 24 hours. Approval reinstates your account instantly.'
        : 'Your health score dropped. Per LoadBoot policy, explain what caused it, what you fixed, and how you\u2019ll prevent it. This answer stays on your record and is reviewed within 24 hours.'),
      (!paused && poaCtx && poaCtx.factors && poaCtx.factors.length) ? h('div', { style: 'margin-top:8px;display:flex;gap:6px;flex-wrap:wrap' },
        poaCtx.factors.map((f) => h('span', { class: 'cp-pill', style: 'background:rgba(217,119,6,.15);color:var(--lbc-x-gold,#fbbf24)' }, (f.label || '') + (f.lost ? ' \u2212' + f.lost : '')))) : null,
      demand ? (() => {
        const tEl = needMore ? null : mkDl(demand.note, demand.at);
        return h('div', { style: 'margin-top:10px;background:rgba(217,119,6,.1);border:1px solid rgba(217,119,6,.35);border-radius:10px;padding:10px 12px' }, [
          h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center' }, [
            h('div', { style: 'font-weight:800;font-size:.85rem;color:var(--lbc-x-gold,#fbbf24)' }, '\ud83d\udccb What the ' + (lbTeamOf(demand.note) || 'LoadBoot review') + ' demanded (' + new Date(demand.at).toLocaleDateString() + '):'),
            tEl,
          ].filter(Boolean)),
          h('div', { class: 'cp-row-s', style: 'white-space:pre-wrap;margin-top:4px' }, demand.note || ('Answer for: ' + (demand.factor || ''))),
        ].filter(Boolean));
      })() : null,
      needMore ? (() => {
        const tEl = mkDl(needMore.staff_note, needMore.decided_at || needMore.created_at);
        return h('div', { style: 'margin-top:10px;background:rgba(217,119,6,.1);border:1px solid rgba(217,119,6,.35);border-radius:10px;padding:10px 12px' }, [
          h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center' }, [
            h('div', { style: 'font-weight:800;font-size:.85rem;color:var(--lbc-x-gold,#fbbf24)' }, '\u21a9 ' + (lbTeamOf(needMore.staff_note) || 'Reviewer') + ' needs MORE information on your last answer' + (needMore.decided_at ? ' (' + new Date(needMore.decided_at).toLocaleString() + ')' : '') + ':'),
            tEl,
          ].filter(Boolean)),
          h('div', { class: 'cp-row-s', style: 'white-space:pre-wrap;margin-top:4px' }, needMore.staff_note || ''),
          h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Submit again below with the missing details \u2014 your previous answer stays on record.'),
        ].filter(Boolean));
      })() : null,
    ].filter(Boolean));

    // Amazon-style status tracker when a request is already open
    const demandNewer = !!(demand && open && new Date(demand.at).getTime() > new Date(open.created_at).getTime());
    if (open && !demandNewer) {
      const step = (label, on, done) => h('div', { style: 'display:flex;align-items:center;gap:10px;padding:8px 0' }, [
        h('div', { style: 'width:26px;height:26px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;' + (done ? 'background:#16a34a;color:#fff' : on ? 'background:#0883F7;color:#fff' : 'background:rgba(148,163,184,.25);color:var(--lbc-x-ink3,#94a3b8)') }, done ? '\u2713' : on ? '\u25cf' : ''),
        h('div', null, [h('div', { style: 'font-weight:700;font-size:.92rem' }, label), on && !done ? h('div', { class: 'cp-row-s' }, 'Current stage') : null]),
      ]);
      const inRev = open.status === 'in_review';
      mount(content, h('div', null, [head,
        h('div', { class: 'cp-card' }, [
          h('div', { class: 'cp-row-t' }, 'Your request is with our team'),
          h('div', { class: 'cp-row-s', style: 'margin-top:2px' }, 'Submitted ' + new Date(open.created_at).toLocaleString() + ' \u00b7 you\u2019ll be notified here and by email.'),
          h('div', { style: 'margin-top:10px' }, [step('Submitted', true, true), step('In review', true, inRev), step('Decision \u2014 approve / decline / more info', !inRev ? false : true, false)]),
          h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Whatever the decision \u2014 accepted, declined with a note, or a request for more information \u2014 it appears RIGHT HERE and as a notification + email.'),
          h('div', { class: 'cp-row-s', style: 'margin-top:6px;background:rgba(8,131,247,.08);border-radius:10px;padding:10px 12px' }, '\u201c' + open.message + '\u201d'),
        ]),
        buildUnifiedCard(),
      ].filter(Boolean)));
      return;
    }

    // Requirements checklist
    const attached = [];
    const attHost = h('div', null);
    const drawAtt = () => { attHost.innerHTML = ''; attached.forEach((a, i9) => attHost.appendChild(h('div', { class: 'cp-row-s', style: 'padding:4px 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
      h('span', null, '\ud83d\udcce ' + a.file_name + ' (' + a.type + ') \u2713'),
      h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'padding:2px 10px;font-size:.75rem', title: 'Remove from this request (the copy in document review stays)', onClick: () => { attached.splice(i9, 1); drawAtt(); upMsg.textContent = attached.length ? '\u2713 Attached (' + attached.length + ')' : 'Attachment removed \u2014 add the correct file above.'; if (!attached.length) upBtn.textContent = 'Attach'; } }, '\u2715 Remove'),
    ]))); };
    const reqCard = REQ.length ? h('div', { class: 'cp-card' }, [
      h('div', { class: 'cp-row-t' }, 'What we need from you'),
      ...REQ.map((r, i) => h('div', { style: 'display:flex;gap:12px;padding:10px 0;border-bottom:1px solid rgba(148,163,184,.15)' }, [
        h('div', { style: 'width:26px;height:26px;border-radius:50%;flex:none;background:rgba(8,131,247,.15);color:var(--lbc-x-link,#3b9dff);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px' }, String(i + 1)),
        h('div', null, [h('div', { style: 'font-weight:700;font-size:.92rem' }, r.t), h('div', { class: 'cp-row-s' }, r.d)]),
      ])),
    ]) : null;

    // Upload block (documents also land in your Documents page + CC review)
    const fileIn = h('input', { type: 'file', style: 'font-size:.85rem' });
    const typeSel = h('select', { class: 'cp-input', style: 'max-width:220px' }, [
      ...(REQ.length ? REQ.map((r) => h('option', { value: r.type }, r.t.length > 34 ? r.t.slice(0, 34) + '\u2026' : r.t)) : []),
      h('option', { value: 'other' }, 'Other supporting document'),
    ]);
    const fmtHint = h('div', { class: 'cp-row-s', style: 'margin-top:4px' });
    const applyFmt9 = () => { const r = docFmt(typeSel.value); fileIn.accept = r.exts.map((e) => '.' + e).join(','); fmtHint.textContent = '\ud83d\udccc Required format: ' + r.label; };
    // A paused carrier is the one who can least afford a second rejection, and an insurance
    // pause is by far the commonest reason to be here. Show the same requirements card the
    // Documents step shows \u2014 above the file picker, so it is read before a file is chosen.
    const guideHostR = h('div');
    const renderGuideR = () => { guideHostR.innerHTML = ''; const g9 = lbDocGuideCard(typeSel.value); if (g9) guideHostR.appendChild(g9); };
    typeSel.addEventListener('change', () => { applyFmt9(); renderGuideR(); }); applyFmt9(); renderGuideR();
    const upMsg = h('div', { class: 'cp-row-s' });
    const upBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev) => {
      const btn9 = ev.currentTarget;
      const f = fileIn.files && fileIn.files[0]; if (!f) { upMsg.textContent = 'Choose a file first.'; return; }
      { const rule = docFmt(typeSel.value); const ex = extOf(f);
        if (rule.exts.indexOf(ex) < 0) {
          const _m = 'This document must be ' + (rule.exts.length === 1 ? rule.exts[0].toUpperCase() : rule.exts.map((e) => e.toUpperCase()).join('/')) + ' \u2014 ' + rule.label + '.';
          upMsg.textContent = _m; lbToast(_m, 'urgent', 'Wrong file format'); fileIn.value = ''; return;
        } }
      btn9.disabled = true; btn9.textContent = 'Checking\u2026';
      // bl_doc_0539 (O.1): this path skipped the AI pre-check entirely — the reviewer saw "—" and could not tell why.
      const pv9 = await lbCheckUpload(f, typeSel);
      if (pv9 === false) { btn9.disabled = false; btn9.textContent = 'Attach'; upMsg.textContent = 'Nothing was submitted — fix it first, then attach the corrected file.'; return; }
      btn9.textContent = 'Uploading\u2026';
      try {
        const m = await uploadDocument(f, typeSel.value);
        await carrierUploadDocument({ type: typeSel.value, fileName: m.fileName, filePath: m.path, aiVerdict: pv9 });
        attached.push({ file_name: m.fileName, type: typeSel.value, path: m.path });
        drawAtt(); fileIn.value = '';
        upMsg.textContent = '\u2713 Attached (' + attached.length + ') \u2014 also sent to document review. You can add more.';
        btn9.textContent = '+ Add another document';
      } catch (e) { upMsg.textContent = (e && e.message) || 'Upload failed.'; btn9.textContent = 'Attach'; }
      btn9.disabled = false;
    } }, 'Attach');
    const msgIn = h('textarea', { class: 'cp-input', rows: '5', placeholder: paused
      ? '1) What caused it: \u2026\n2) What I fixed: \u2026\n3) How I\u2019ll prevent it: \u2026'
      : 'Root cause of the score drop: \u2026\nWhat I changed: \u2026\nHow I\u2019ll keep it from happening again: \u2026' });
    const subMsg = h('div', { class: 'cp-err' });
    const formCard = h('div', { class: 'cp-card' }, [
      h('div', { class: 'cp-row-t' }, paused ? 'Submit your reinstatement request' : 'Submit your plan of action'),
      h('div', { style: 'margin-top:10px' }, typeSel),
      guideHostR,
      h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px' }, [fileIn, upBtn]),
      fmtHint, upMsg, attHost,
      h('div', { class: 'cp-row-s', style: 'margin:10px 0 4px;font-weight:700' }, 'Describe it (required)'),
      msgIn, subMsg,
      h('button', { class: 'cp-btn', style: 'margin-top:10px', onClick: async (ev) => {
        const btn9 = ev.currentTarget;
        const txt = (msgIn.value || '').trim();
        if (txt.length < 20) { subMsg.textContent = 'Please write at least a couple of sentences \u2014 what caused it, what you fixed, how you\u2019ll prevent it.'; return; }
        if (REQ.length && !attached.length && /insur|coi|fmcsa|authority/i.test(reason)) { subMsg.textContent = 'This pause requires a document \u2014 attach it above before submitting.'; return; }
        const _wantsDoc = (demand && /REQUIRED DOCUMENTS/i.test(demand.note || '')) || (needMore && /ATTACH THIS TIME/i.test(needMore.staff_note || ''));
        if (_wantsDoc && !attached.length) { const _m = 'The reviewer required a document with this answer \u2014 attach it above before submitting.'; subMsg.textContent = _m; lbToast(_m, 'urgent', 'Document required'); return; }
        btn9.disabled = true; btn9.textContent = 'Submitting\u2026';
        const finalTxt = (!paused && poaCtx && poaCtx.factors && poaCtx.factors.length) ? ('[Health ' + (poaCtx.tier || '') + ' ' + (poaCtx.score != null ? poaCtx.score + '/100' : '') + ' \u2014 factors: ' + poaCtx.factors.map((f) => f.label).join(', ') + ']\n' + txt) : txt;
        try { await submitReinstatement(finalTxt, attached, kind); try { sessionStorage.removeItem('lb:poa:ctx'); } catch (_) {} lbToast('Request submitted \u2014 review within 24 hours. Track it on this page.', 'success', 'Submitted \u2713'); loadReinstate(); }
        catch (e) { subMsg.textContent = (e && e.message) || 'Could not submit.'; btn9.disabled = false; btn9.textContent = paused ? 'Submit request' : 'Submit plan'; }
      } }, paused ? 'Submit request' : 'Submit plan'),
    ]);

    function histCard(list) {
      const past = (list || []).filter((r) => !(r.status === 'submitted' || r.status === 'in_review') || r.kind !== kind);
      if (!past.length && !(list || []).length) return null;
      const pillOf = (st) => st === 'approved' ? ['\u2713 Approved', 'rgba(22,163,74,.15)', 'var(--lbc-x-ok,#4ade80)'] : st === 'rejected' ? ['\u2715 Declined', 'rgba(239,68,68,.15)', 'var(--lbc-x-danger,#f87171)'] : st === 'in_review' ? ['\u23f3 In review', 'rgba(8,131,247,.15)', 'var(--lbc-x-link,#3b9dff)'] : st === 'more_info' ? ['\u21a9 More info needed', 'rgba(217,119,6,.15)', 'var(--lbc-x-gold,#fbbf24)'] : ['\u2022 Submitted', 'rgba(217,119,6,.15)', 'var(--lbc-x-gold,#fbbf24)'];
      return h('div', { class: 'cp-card' }, [
        h('div', { class: 'cp-row-t' }, 'Previous requests'),
        ...(list || []).map((r) => { const pl = pillOf(r.status);
          const det = h('div', { style: 'display:none;margin-top:8px;background:rgba(8,131,247,.06);border:1px solid rgba(148,163,184,.2);border-radius:10px;padding:10px 12px' }, [
            h('div', { class: 'cp-row-s' }, 'Submitted: ' + new Date(r.created_at).toLocaleString() + (r.decided_at ? ' \u00b7 Decided: ' + new Date(r.decided_at).toLocaleString() : ' \u00b7 Decision pending')),
            r.pause_reason ? h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Account was paused for: ' + r.pause_reason) : null,
            h('div', { style: 'font-weight:700;font-size:.82rem;margin-top:8px' }, 'Your full answer:'),
            h('div', { class: 'cp-row-s', style: 'white-space:pre-wrap;margin-top:2px' }, r.message || ''),
            (Array.isArray(r.attachments) && r.attachments.length) ? h('div', { style: 'margin-top:8px' }, [
              h('div', { style: 'font-weight:700;font-size:.82rem' }, 'Documents you attached (' + r.attachments.length + '):'),
              ...r.attachments.map((a9) => h('div', { class: 'cp-row-s', style: 'padding:2px 0;cursor:pointer;color:var(--lbc-x-link,#3b9dff)', title: 'Open Documents to view/download it', onClick: (e9) => { e9.stopPropagation(); go('documents'); } }, '\ud83d\udcce ' + (a9.file_name || '') + ' (' + (a9.type || '') + ') \u2014 view in Documents \u2192')),
            ]) : h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, [
              'No documents were attached to this answer. ',
              h('span', { style: 'color:var(--lbc-x-link,#3b9dff);cursor:pointer', onClick: (e9) => { e9.stopPropagation(); go('documents'); } }, 'Your uploads still live in Documents \u2192'),
            ]),
            r.staff_note ? h('div', { class: 'cp-row-s', style: 'margin-top:8px;background:' + (r.status === 'approved' ? 'rgba(22,163,74,.1)' : 'rgba(217,119,6,.1)') + ';border-radius:8px;padding:8px 10px' }, [h('b', null, 'Reviewer\u2019s note: '), r.staff_note]) : null,
            r.status === 'more_info' ? h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, '\u21a9 Submit again above with the missing information \u2014 this answer stays on record.') : null,
            r.status === 'rejected' ? h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'You can address the note and submit a fresh request above.') : null,
          ].filter(Boolean));
          const caret = h('span', { style: 'color:var(--lbc-x-link,#3b9dff);font-weight:700;font-size:.8rem' }, '\u25be Details');
          const rowEl = h('div', { style: 'padding:10px 0;border-bottom:1px solid rgba(148,163,184,.15)' }, [
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer', onClick: () => { const on = det.style.display !== 'none'; det.style.display = on ? 'none' : 'block'; caret.textContent = on ? '\u25be Details' : '\u25b4 Hide'; } }, [
              h('span', { style: 'font-weight:700;font-size:.9rem' }, (r.kind === 'health_poa' ? 'Plan of action' : 'Reinstatement') + ' \u00b7 ' + new Date(r.created_at).toLocaleDateString()),
              h('span', { style: 'display:flex;gap:8px;align-items:center' }, [h('span', { class: 'cp-pill', style: 'background:' + pl[1] + ';color:' + pl[2] }, pl[0]), caret]),
            ]),
            h('div', { class: 'cp-row-s', style: 'margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, r.message),
            det,
          ]);
          return rowEl; }),
      ]);
    }

    if (!paused && kind === 'health_poa') { /* still allowed \u2014 POA any time health page sends them here */ }

    void histCard;
    mount(content, h('div', null, [head, reqCard, formCard, buildUnifiedCard()].filter(Boolean)));
  }

  async function loadHealth() {
    mount(content, h('div', { class: 'cp-muted' }, 'Calculating your rating…'));
    let mr = null; try { mr = await myRating(); } catch (_) { mr = null; }
    let ah; try { ah = await accountHealth(); } catch (e) { mount(content, h('div', { class: 'cp-card' }, [h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load account health.'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => loadHealth() }, 'Retry')])); return; }
    // 2026-08 audit: visible status tier from REAL delivered/on-time stats (Uber Pro pattern, honest copy).
    const tierCard9 = h('div');
    (async () => {
      try {
        const [tr9, tp9] = await Promise.all([pocketTrips(200).catch(() => []), myTrustProfile().catch(() => null)]);
        const done9 = (tr9 || []).filter(t9 => t9.status === 'delivered' || t9.status === 'invoiced').length;
        const ot9 = tp9 && tp9.on_time_pct != null ? Number(tp9.on_time_pct) : null;
        const TIERS9 = [['Bronze', 0, '#b45309'], ['Silver', 5, 'var(--lbc-x-ink3,#94a3b8)'], ['Gold', 20, 'var(--lbc-x-gold,#f59e0b)'], ['Platinum', 50, 'var(--lbc-x-link,#7cc0ff)']];
        let ti9 = 0; TIERS9.forEach((t9, i9) => { if (done9 >= t9[1] && (i9 < 2 || (ot9 == null || ot9 >= (i9 === 2 ? 90 : 95)))) ti9 = i9; });
        const cur9 = TIERS9[ti9], nxt9 = TIERS9[ti9 + 1] || null;
        const pct9 = nxt9 ? Math.min(100, Math.round(done9 / nxt9[1] * 100)) : 100;
        tierCard9.appendChild(h('div', { class: 'cp-card', style: 'border-color:color-mix(in srgb,' + cur9[2] + ' 33%,transparent)' }, [
          h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, [
            h('span', { style: 'font-size:26px;line-height:1' }, ti9 >= 3 ? '💎' : ti9 === 2 ? '🥇' : ti9 === 1 ? '🥈' : '🥉'),
            h('div', { style: 'flex:1;min-width:160px' }, [
              h('div', { class: 'cp-row-t' }, 'LoadBoot Status: ' + cur9[0]),
              h('div', { class: 'cp-row-s' }, done9 + ' delivered' + (ot9 != null ? ' · ' + ot9 + '% on-time' : '') + (nxt9 ? ' — ' + Math.max(0, nxt9[1] - done9) + ' more to ' + nxt9[0] : ' — top tier')),
            ]),
          ]),
          nxt9 ? h('div', { style: 'height:6px;border-radius:99px;background:rgba(148,163,184,.2);margin-top:10px;overflow:hidden' }, h('i', { style: 'display:block;height:6px;border-radius:99px;width:' + pct9 + '%;background:' + cur9[2] })) : null,
          h('div', { class: 'cp-row-s', style: 'margin-top:8px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Higher tiers rank you higher in broker matching and direct-offer targeting — built purely from your real delivered record.'),
        ].filter(Boolean)));
      } catch (_) {}
    })();
    ah = ah || {}; const score = Number(ah.score || 0);
    const tone = toneOf(ah.tier === 'healthy' ? 'success' : ah.tier === 'building' ? 'info' : ah.tier === 'at_risk' ? 'warning' : 'urgent');
    const ded = Array.isArray(ah.deductions) ? ah.deductions : [];
    const lost = ded.reduce((a, x) => a + (Number(x.deducted) || 0), 0);
    const fixDest = (label) => { const t = (label || '').toLowerCase();
      if (/doc|insur|authorit|complian|coi|w-?9|agreement|bond|expir/.test(t)) return ['documents', 'Fix documents'];
      if (/dispute|invoice|fee|payment|settle|bank|payout/.test(t)) return ['finance', 'Open finance'];
      if (/on-?time|deliver|trip|dwell|late|pod/.test(t)) return ['trips', 'View trips'];
      if (/prefer|match|engage|profile|rate/.test(t)) return ['account', 'Update account'];
      return ['documents', 'Resolve']; };
    const gauge = h('div', { style: 'width:150px;height:150px;border-radius:50%;background:conic-gradient(' + tone.c + ' ' + score + '%, #e2e8f0 0);display:flex;align-items:center;justify-content:center;flex:none' },
      h('div', { style: 'width:116px;height:116px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center' }, [
        h('div', { style: 'font-size:2.6rem;font-weight:800;line-height:1;color:' + tone.c }, String(score)),
        h('div', { class: 'cp-row-s' }, 'of 100'),
      ]));
    const heroCard = h('div', { class: 'cp-card', style: 'border-top:4px solid ' + tone.c }, [
      cardHead('Account health', 'Live — recalculated every time you open this'),
      h('div', { style: 'display:flex;align-items:center;gap:20px;flex-wrap:wrap' }, [gauge,
        h('div', { style: 'flex:1;min-width:220px' }, [
          h('span', { class: 'cp-pill', style: 'background:' + tone.bg + ';color:' + tone.c + ';font-size:.95rem;font-weight:800' }, (ah.tier || 'unknown').replace(/_/g, ' ').toUpperCase()),
          h('div', { class: 'cp-row-t', style: 'margin-top:10px;font-size:1.05rem' }, ah.grace ? 'You are in the new-carrier Building period — we watch performance but nothing counts against you yet. Complete your documents to start strong.' : ded.length ? (ded.length + ' item(s) need attention — fixing them raises your score and your load offers.') : 'Perfect standing — you get first pick of the best-paying loads. Keep it up!'),
          h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, ah.basis || 'Score = 100 minus deductions for compliance gaps, late deliveries, disputes and missing documents.'),
        ])]),
    ]);
    const tiles = h('div', { class: 'cp-kpis' }, [
      statTile('Health score', String(score), 'shield', tone.name || (ah.tier === 'healthy' ? 'green' : ah.tier === 'at_risk' ? 'amber' : 'red')),
      statTile('Standing', (ah.tier || '—').replace(/_/g, ' '), 'dash', 'blue'),
      statTile('Points lost', '-' + lost, 'finance', lost ? 'amber' : 'green'),
      statTile('Open issues', String(ded.length), 'docs', ded.length ? 'red' : 'green', () => { const el2 = document.getElementById('cp-health-actions'); if (el2) el2.scrollIntoView({ behavior: 'smooth' }); }),
    ]);
    const grpsArr = Array.isArray(ah.groups) ? ah.groups : [];
    const GMETA = {
      reliability:   { ic: 'trips',   blurb: 'On-time deliveries (20) and cancellations (15)' },
      communication: { ic: 'bell',    blurb: 'Tracking, check-ins and responsiveness' },
      compliance:    { ic: 'docs',    blurb: 'Documents, authority and insurance' },
      conduct:       { ic: 'shield',  blurb: 'Warnings issued by LoadBoot staff' },
      financial:     { ic: 'finance', blurb: 'Dispatch fees and platform dues' },
    };
    const groupsCard = grpsArr.length ? h('div', { class: 'cp-card' }, [
      h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap' }, [
        cardHead('Performance breakdown', 'Tap any area to see each metric — like it appears to our dispatch team'),
        h('span', { class: 'cp-pill', style: 'background:rgba(8,131,247,.12);color:var(--lbc-x-link,#60A5FA);font-weight:800;flex:none' }, (ah.window_days || 180) + '-day rolling window'),
      ]),
      ah.grace ? h('div', { style: 'margin:2px 0 12px;padding:10px 14px;border-radius:12px;background:rgba(8,131,247,.10);border:1px solid rgba(8,131,247,.25);color:var(--lbc-x-link,#93c5fd);font-size:.85rem;font-weight:600' },
        '\ud83d\udee1 Building period — you are new here. We watch these numbers but nothing counts against you until 5 delivered loads or 30 days. Use this time to learn the targets below.') : null,
      h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px' }, grpsArr.map(gp => {
        const w = Number(gp.weight) || 0, earned = Number(gp.earned) || 0;
        const pctW = w ? Math.round(earned / w * 100) : 100;
        const gc = pctW >= 100 ? 'var(--lbc-x-ok,#22c55e)' : pctW >= 60 ? 'var(--lbc-x-gold,#f59e0b)' : 'var(--lbc-x-danger,#ef4444)';
        const gbg = pctW >= 100 ? 'rgba(34,197,94,.12)' : pctW >= 60 ? 'rgba(245,158,11,.12)' : 'rgba(239,68,68,.12)';
        const meta = GMETA[gp.key] || { ic: 'dash', blurb: '' };
        const items = Array.isArray(gp.items) ? gp.items : [];
        const detail = h('div', { style: 'display:none;flex-direction:column;gap:10px;margin-top:12px' }, [
          ...items.map(it => {
            const dd = Number(it.deducted) || 0;
            const ic2 = dd > 0 ? 'var(--lbc-x-danger,#ef4444)' : it.state === 'review' ? 'var(--lbc-x-gold,#fbbf24)' : 'var(--lbc-x-ok,#22c55e)';
            return h('div', { style: 'border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:12px;padding:11px 13px;background:var(--lbc-x-panel,rgba(255,255,255,.02))' }, [
              h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, [
                h('b', { style: 'font-size:.88rem' }, it.label || ''),
                dd > 0 ? h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.14);color:var(--lbc-x-danger,#f87171);font-weight:800;flex:none' }, '\u2212' + dd + ' pts')
                       : it.state === 'review' ? h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.14);color:var(--lbc-x-gold,#fbbf24);font-weight:800;flex:none' }, '\u23f3 in review \u00b7 no penalty')
                       : h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.14);color:var(--lbc-x-ok,#4ade80);font-weight:800;flex:none' }, '\u2713 on target'),
              ]),
              h('div', { style: 'display:flex;align-items:baseline;gap:10px;margin-top:8px;flex-wrap:wrap' }, [
                h('span', { style: 'font-size:1.35rem;font-weight:800;color:' + ic2 }, String(it.value ?? '\u2014')),
                h('span', { class: 'cp-row-s', style: 'font-weight:700' }, 'target ' + (it.target || '\u2014')),
              ]),
              h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, it.basis || ''),
              it.improve ? h('div', { class: 'cp-row-s', style: 'margin-top:5px;color:var(--lbc-x-link,#60A5FA)' }, '\u21b3 ' + it.improve) : null,
            ].filter(Boolean));
          }),
          Number(gp.expiring_soon) > 0 ? h('div', { style: 'border:1px solid rgba(245,158,11,.35);border-radius:12px;padding:10px 13px;background:rgba(245,158,11,.10);color:var(--lbc-x-gold,#fbbf24);font-size:.83rem;font-weight:700' },
            '\u26a0 ' + gp.expiring_soon + ' document(s) expiring within 30 days \u2014 replace them early so no points are lost.') : null,
        ].filter(Boolean));
        const chev = h('span', { style: 'font-size:.8rem;color:var(--lb-muted,#8ea2c3);transition:transform .15s;display:inline-block' }, '\u25be');
        const gcard = h('div', { style: 'border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:14px;padding:14px 15px;cursor:pointer;transition:border-color .15s', onClick: () => {
          const open = detail.style.display !== 'none';
          detail.style.display = open ? 'none' : 'flex';
          chev.style.transform = open ? '' : 'rotate(180deg)';
          gcard.style.borderColor = open ? '' : gc;
        } }, [
          h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, [
            h('div', { style: 'display:flex;align-items:center;gap:9px' }, [
              h('span', { style: 'width:34px;height:34px;border-radius:10px;background:' + gbg + ';display:inline-flex;align-items:center;justify-content:center;color:' + gc + ';flex:none' }, icon(meta.ic, 18)),
              h('div', null, [h('b', { style: 'font-size:.93rem;display:block' }, gp.label || gp.key), h('span', { class: 'cp-row-s' }, meta.blurb)]),
            ]),
            chev,
          ]),
          h('div', { style: 'display:flex;align-items:baseline;gap:6px;margin-top:12px' }, [
            h('span', { style: 'font-size:1.7rem;font-weight:800;color:' + gc }, String(earned)),
            h('span', { class: 'cp-row-s', style: 'font-weight:700' }, '/ ' + w + ' pts'),
            h('span', { class: 'cp-pill', style: 'margin-left:auto;background:' + gbg + ';color:' + gc + ';font-weight:800;flex:none' }, pctW >= 100 ? 'Excellent' : pctW >= 60 ? 'Attention' : 'At risk'),
          ]),
          h('div', { style: 'height:7px;border-radius:99px;background:rgba(148,163,184,.18);overflow:hidden;margin-top:9px' },
            h('div', { style: 'height:100%;width:' + Math.max(3, pctW) + '%;border-radius:99px;background:' + gc })),
          detail,
        ]);
        return gcard;
      })),
    ].filter(Boolean)) : null;
    const actions = h('div', { class: 'cp-card', id: 'cp-health-actions' }, [
      cardHead('What to fix today', ded.length ? ('Do these and you get ' + lost + ' points back') : 'Nothing to fix \u2014 you are all good'),
      ded.length ? h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, ded.map(x => {
        const dest = fixDest(x.label);
        return h('div', { class: 'cp-row', style: 'border-left:4px solid ' + tone.c + ';padding-left:12px;border-radius:8px' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, x.label), h('div', { class: 'cp-row-s' }, x.basis || ''), x.improve ? h('div', { class: 'cp-row-s', style: 'margin-top:3px;color:var(--lb-blue,#0883F7)' }, '\u21b3 ' + x.improve) : null].filter(Boolean)),
          h('div', { style: 'display:flex;gap:12px;align-items:center' }, [h('b', { style: 'color:' + tone.c }, '-' + x.deducted), h('button', { class: 'cp-btn cp-btn-sm', onClick: () => go(dest[0]) }, dest[1])]),
        ]);
      })) : h('div', { class: 'cp-row-s' }, 'No deductions. Every requirement is met — keep documents current and deliveries on time to stay here.'),
    ]);
    const explain = h('div', { class: 'cp-card' }, [cardHead('How your score works'),
      h('div', { class: 'cp-row-s', style: 'line-height:1.6' }, 'Your account starts at 100. Points come off for expired or missing compliance documents, late deliveries, open disputes, and incomplete dispatch preferences. A higher score means our AI Pilot and dispatchers surface the best-paying loads to you first — the same way a top-rated seller gets more buyers. Fix the items above to climb back to Healthy.')]);
    const trustCard = h('div', { class: 'cp-card' }, [cardHead('Trust profile', 'What brokers & shippers see about you'), h('div', { class: 'cp-muted' }, 'Loading…')]);
    (async () => {
      let tp; try { tp = await myTrustProfile(); } catch (_) { trustCard.remove(); return; }
      if (!tp || !tp.exists) { trustCard.remove(); return; }
      const vtone = tp.verified ? toneOf('success') : toneOf('warning');
      // This card is titled "What brokers & shippers see about you", so whatever it
      // prints had better be true. It used to print one filled star and "1.0 / 5" for
      // a carrier on their first day, because the server built the stars out of the
      // paperwork score instead of anyone's actual rating. Nobody reads one star as
      // "not rated yet". Show the New state until there are real ratings behind it.
      const _rated = tp.rating != null && tp.rating_state !== 'new';
      const rating = Number(tp.rating || 0);
      const stars = _rated ? ('\u2605'.repeat(Math.round(rating)) + '\u2606'.repeat(5 - Math.round(rating))) : '';
      const docsOk = tp.docs_required > 0 && tp.docs_verified === tp.docs_required;
      mount(trustCard, [cardHead('Trust profile', 'What brokers & shippers see about you'),
        h('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' }, [
          h('span', { class: 'cp-pill', style: 'background:' + vtone.bg + ';color:' + vtone.c + ';font-weight:800' }, tp.verified ? '\u2713 ' + tp.verified_label : 'Not yet verified'),
          _rated ? h('div', { style: 'font-size:1.35rem;color:var(--lbc-x-gold,#f59e0b);letter-spacing:3px' }, stars) : null,
          _rated
            ? h('b', null, rating.toFixed(1) + ' / 5 \u00b7 ' + (tp.ratings_count || 0) + ' rating' + ((tp.ratings_count === 1) ? '' : 's'))
            : h('span', { class: 'cp-pill', style: 'background:#eef2ff;color:#3730a3;font-weight:800' }, 'New \u00b7 no rating yet'),
        ].filter(Boolean)),
        _rated ? null : h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'Brokers see "New", not a low score. Your star rating appears once ' + ((tp.ratings_needed) || 3) + ' more delivered load' + (((tp.ratings_needed) || 3) === 1 ? ' has' : 's have') + ' been rated \u2014 until then nothing here counts against you.'),
        h('div', { class: 'cp-kpis', style: 'margin-top:12px' }, [
          // 25 of the 100 points come from delivery performance, which an account
          // with no deliveries has not earned rather than failed. Show the ceiling
          // it can actually reach today so a 60 does not look like a 60/100.
          statTile('Trust score', String(tp.trust_score || 0) + '/' + (tp.score_max || 100), 'shield', 'blue'),
          statTile('Docs verified', (tp.docs_verified || 0) + '/' + (tp.docs_required || 0), 'docs', docsOk ? 'green' : 'amber'),
          tp.on_time_pct != null ? statTile('On-time', tp.on_time_pct + '%', 'trips', tp.on_time_pct >= 90 ? 'green' : 'amber') : statTile('Deliveries', String(tp.deliveries || 0), 'trips', 'blue'),
          statTile('Member', (tp.tenure_months || 0) + ' mo', 'user', 'violet'),
        ]),
        h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, tp.verified ? 'You carry a verified badge \u2014 brokers can trust and book you faster.' : 'Get verified by completing your documents (see actions above). Verified accounts win more, better-paying loads.'),
      ]);
    })();
    const networkCard = h('div', { class: 'cp-card' }, [cardHead('Approved brokers', 'Your network'), h('div', { class: 'cp-muted' }, 'Loading…')]);
    (async () => {
      let np; try { np = await myApprovedPartners(); } catch (_) { networkCard.remove(); return; }
      const ps = (np && np.partners) || [];
      if (!ps.length) { mount(networkCard, [cardHead('Approved brokers', 'Your network'), h('div', { class: 'cp-row-s' }, 'No approved brokers yet. When a broker approves your booking request they appear here \u2014 keep working with trusted partners through LoadBoot. Identities stay private.')]); return; }
      mount(networkCard, [cardHead('Approved brokers', ps.length + ' in your network'), h('div', null, ps.map(pp => {
        const vt = toneOf(pp.verified ? 'success' : 'info');
        const stars = (pp.rating != null && pp.rating_state !== 'new') ? ('\u2605'.repeat(Math.round(pp.rating)) + '\u2606'.repeat(5 - Math.round(pp.rating))) : 'New';
        return h('div', { class: 'cp-row', style: 'border-left:4px solid ' + vt.c + ';padding-left:10px;border-radius:8px' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, 'Broker ' + (pp.ref || '\u2014') + (pp.verified ? ' \u2713' : '')), h('div', { class: 'cp-row-s' }, [pp.deals + ' approved load(s)', pp.trust_score != null ? 'Trust ' + pp.trust_score + '/100' : null, stars].filter(Boolean).join(' \u00b7 '))]),
          h('span', { class: 'cp-pill', style: 'background:' + vt.bg + ';color:' + vt.c }, pp.verified ? 'Verified' : 'Unverified'),
        ]);
      }))]);
    })();
    const _bar = (label, valueTxt, pct, color) => h('div', { style: 'margin:10px 0' }, [
      h('div', { style: 'height:10px;border-radius:99px;background:#e2e8f0;overflow:hidden' },
        h('div', { style: 'height:100%;width:' + Math.max(3, Math.min(100, pct)) + '%;border-radius:99px;background:' + color })),
      h('div', { style: 'font-weight:800;font-size:14px;margin-top:6px' }, [label + ': ', h('span', { style: 'font-weight:700' }, valueTxt)]),
    ]);
    const _avg = mr && mr.avg != null ? Number(mr.avg) : null;
    const ratingCard = mr ? h('div', { class: 'cp-card' }, [
      h('div', { style: 'text-align:center;padding:6px 0 2px' }, [
        h('div', { style: 'font-size:1.35rem;font-weight:800' }, _avg == null ? 'No ratings yet' : (_avg >= 4.7 ? 'Excellent' : _avg >= 4.2 ? 'Great' : _avg >= 3.5 ? 'Good' : 'Needs work')),
        _avg != null ? h('div', { style: 'margin-top:4px' }, [starsRow(_avg, 20), h('b', { style: 'margin-left:8px;font-size:1.1rem' }, String(_avg))]) : h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Ratings come from brokers and shippers after delivered trips.'),
      ]),
      _avg != null ? _bar('Average rating', String(_avg) + ' / 5', _avg / 5 * 100, '#F97316') : null,
      _bar('Trips completed', String(mr.trips_completed || 0), Math.min(100, (mr.trips_completed || 0) * 4), '#0883F7'),
      mr.on_time_pct != null ? _bar('On-time delivery', mr.on_time_pct + '%', Number(mr.on_time_pct), '#16a34a') : null,
      h('div', { class: 'cp-kpis', style: 'margin-top:10px' }, [
        h('div', { class: 'cp-kpi' }, [h('div', { class: 'cp-stat-v', style: 'font-weight:800;font-size:1.3rem' }, String(mr.count || 0)), h('div', { class: 'cp-row-s' }, 'reviews')]),
        h('div', { class: 'cp-kpi' }, [h('div', { class: 'cp-stat-v', style: 'font-weight:800;font-size:1.3rem' }, String(mr.trips_completed || 0)), h('div', { class: 'cp-row-s' }, 'trips')]),
        h('div', { class: 'cp-kpi' }, [h('div', { class: 'cp-stat-v', style: 'font-weight:800;font-size:1.3rem' }, String(mr.to_rate || 0)), h('div', { class: 'cp-row-s' }, 'to rate')]),
      ]),
      (mr.to_rate || 0) > 0 ? h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => go('trips') }, 'Rate your recent trips →') : null,
    ].filter(Boolean)) : null;
    const reviewsCard = (mr && mr.reviews && mr.reviews.length) ? h('div', { class: 'cp-card' }, [
      cardHead(String(mr.count || mr.reviews.length) + ' reviews', 'From brokers & shippers on your delivered trips'),
      h('div', null, mr.reviews.map(r => h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, [starsRow(r.stars, 13), h('span', { style: 'margin-left:8px' }, r.comment || '')]), h('div', { class: 'cp-row-s' }, 'by ' + (r.by || '') + ' · ' + String(r.at || '').slice(0, 10))]),
      ]))),
    ]) : null;
    const poaCard = (ah.tier === 'at_risk' || ah.tier === 'critical') ? h('div', { class: 'cp-card', style: 'border-color:rgba(217,119,6,.4)' }, [
      h('div', { class: 'cp-row-t' }, '\ud83d\udccb Answer for this drop \u2014 submit a plan of action'),
      h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Your score is in the ' + (ah.tier === 'critical' ? 'critical' : 'at-risk') + ' zone. Per LoadBoot policy, tell us what caused it, what you fixed, and how you\u2019ll prevent it \u2014 our team reviews it within 24 hours and it is kept on your record.'),
      h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px', onClick: () => {
        try { sessionStorage.setItem('lb:poa:ctx', JSON.stringify({ tier: ah.tier, score: score, factors: ded.slice().sort((a, b) => (Number(b.deducted) || 0) - (Number(a.deducted) || 0)).slice(0, 4).map((x) => ({ label: x.label || x.key || '', lost: Number(x.deducted) || 0 })) })); } catch (_) {}
        go('reinstate');
      } }, 'Submit plan of action \u2192'),
    ]) : null;
    const strikesCard = h('div', { class: 'cp-card' }, [h('div', { class: 'cp-row-t' }, '\u26a1 What exactly is hitting your score'), h('div', { class: 'cp-row-s' }, 'Loading\u2026')]);
    (async () => {
      let ms = null; try { ms = await myStrikes(); } catch (_) { strikesCard.remove(); return; }
      const sts = (ms && ms.strikes) || []; const adjs = (ms && ms.adjustments) || [];
      if (!sts.length && !adjs.length) { strikesCard.remove(); return; }
      const dleft = (iso) => { const dd = Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5); return dd > 0 ? dd + ' days left' : 'expiring'; };
      mount(strikesCard, [
        h('div', { class: 'cp-row-t' }, '\u26a1 What exactly is hitting your score'),
        h('div', { class: 'cp-row-s', style: 'margin-top:2px' }, 'Every strike and staff adjustment, item by item \u2014 with its exact points, expiry and the way out.'),
        ...sts.map((v9) => {
          const sv = String(v9.severity || 'warning');
          const col = v9.resolved ? 'var(--lbc-x-ok,#4ade80)' : sv === 'critical' ? 'var(--lbc-x-danger,#f87171)' : sv === 'violation' ? 'var(--lbc-x-warn,#fb923c)' : 'var(--lbc-x-gold,#fbbf24)';
          return h('div', { style: 'border:1px solid rgba(148,163,184,.2);border-left:4px solid ' + col + ';border-radius:10px;padding:9px 12px;margin-top:8px' }, [
            h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center' }, [
              h('span', { style: 'font-weight:800;font-size:.85rem;color:' + col }, (v9.resolved ? '\u2713 RESOLVED \u2014 ' : '') + sv.toUpperCase() + ' \u00b7 \u2212' + v9.points + ' points'),
              h('span', { class: 'cp-row-s', style: 'font-size:.75rem' }, new Date(v9.at).toLocaleDateString() + (v9.resolved ? '' : ' \u00b7 auto-expires ' + new Date(v9.expires).toLocaleDateString() + ' (' + dleft(v9.expires) + ')')),
            ]),
            h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, v9.note || ''),
            v9.resolved ? null : h('div', { class: 'cp-row-s', style: 'margin-top:3px;color:var(--lbc-x-link,#3b9dff)' }, '\u21b3 Way out: fix the cited issue and keep clean \u2014 it auto-expires on the date above, or LoadBoot resolves it early once corrected.'),
          ].filter(Boolean));
        }),
        ...adjs.map((a9) => h('div', { style: 'border:1px solid rgba(148,163,184,.2);border-left:4px solid ' + (a9.points > 0 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-danger,#f87171)') + ';border-radius:10px;padding:9px 12px;margin-top:8px' }, [
          h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center' }, [
            h('span', { style: 'font-weight:800;font-size:.85rem;color:' + (a9.points > 0 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-danger,#f87171)') }, 'STAFF ADJUSTMENT \u00b7 ' + (a9.points > 0 ? '+' : '') + a9.points + ' points \u2014 ' + (a9.factor || 'account')),
            h('span', { class: 'cp-row-s', style: 'font-size:.75rem' }, new Date(a9.at).toLocaleDateString() + (a9.expires ? ' \u00b7 expires ' + new Date(a9.expires).toLocaleDateString() : '')),
          ]),
          h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, a9.reason || ''),
          a9.fix ? h('div', { class: 'cp-row-s', style: 'margin-top:3px;color:var(--lbc-x-link,#3b9dff)' }, '\u21b3 How to fix: ' + a9.fix) : null,
        ].filter(Boolean))),
      ].filter(Boolean));
    })();
    mount(content, h('div', null, [tierCard9, tiles, heroCard, poaCard, strikesCard, actions, groupsCard, ratingCard, reviewsCard, trustCard, networkCard, explain].filter(Boolean)));
  }
  /* ----- Settings (inDrive pattern): appearance, notifications, availability ----- */
  function loadSettings() {
    const themeCard = h('div', { class: 'cp-card' }, [
      h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Appearance'),
      h('div', { class: 'cpx-set-row' }, [
        h('div', null, [h('div', { class: 'cpx-set-t' }, '🌗 Theme'), h('div', { class: 'cpx-set-s' }, 'Light or Dark. System follows your device. Saved on this device.')]),
        themeSeg(),
      ]),
    ]);
    let pushCard = null;
    if (pushSupported()) {
      const st = h('span', { class: 'cp-pill gray' }, 'checking…');
      const btn = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Enabling…';
        try { const _ct2184 = ev.currentTarget; await enablePush('Carrier portal'); st.textContent = 'on'; st.className = 'cp-pill green'; _ct2184.textContent = 'On ✓'; }
        catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Turn on'; alert((e && e.message) || 'Could not enable notifications.'); }
      } }, 'Turn on');
      isPushEnabled().then(on => { st.textContent = on ? 'on' : 'off'; st.className = 'cp-pill ' + (on ? 'green' : 'gray'); if (on) { btn.textContent = 'On ✓'; btn.disabled = true; } }).catch(() => {});
      pushCard = h('div', { class: 'cp-card' }, [
        h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Notifications'),
        h('div', { class: 'cpx-set-row' }, [
          h('div', null, [h('div', { class: 'cpx-set-t' }, [icon('bell',15),' Push notifications']), h('div', { class: 'cpx-set-s' }, 'Trips, payments and announcements on this device')]),
          h('div', { style: 'margin-left:auto;display:flex;gap:8px;align-items:center' }, [st, btn]),
        ]),
      ]);
    }
    const availBtn = h('button', { class: 'cpx-avail ' + (_dp && _dp.available === false ? 'off' : 'on'), onClick: async () => { await toggleAvail(); availBtn.textContent = availPill.textContent; availBtn.className = availPill.className; }, style: 'margin-left:auto' }, (_dp && _dp.available === false) ? 'Offline' : 'Online');
    const availCard = h('div', { class: 'cp-card' }, [
      h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Availability'),
      h('div', { class: 'cpx-set-row' }, [
        h('div', null, [h('div', { class: 'cpx-set-t' }, [icon('truck',15),' Available for loads']), h('div', { class: 'cpx-set-s' }, 'Offline = dispatch pauses new load matches for you')]),
        availBtn,
      ]),
    ]);
    const cpmIn = h('input', { class: 'cp-in', type: 'number', step: '0.01', placeholder: 'e.g. 1.85', value: (_dp && _dp.cost_per_mile) || '', style: 'max-width:130px;margin:0' });
    const cpmSave = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
      ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Saving…';
      try {
        await setDispatchPrefs({ min_rpm: (_dp && _dp.min_rpm) || null, preferred_equipment: (_dp && _dp.preferred_equipment) || [],
          preferred_lanes: (_dp && _dp.preferred_lanes) || [], home_base: (_dp && _dp.home_base) || null,
          max_deadhead_miles: (_dp && _dp.max_deadhead_miles) || null, notes: (_dp && _dp.notes) || null, cost_per_mile: cpmIn.value || null });
        if (_dp) _dp.cost_per_mile = cpmIn.value || null;
        ev.currentTarget.textContent = 'Saved ✓';
      } catch (e) { ev.currentTarget.textContent = 'Save'; alert((e && e.message) || 'Could not save.'); }
      ev.currentTarget.disabled = false;
    } }, 'Save');
    const cpmCard = h('div', { class: 'cp-card' }, [
      h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Profit engine'),
      h('div', { class: 'cpx-set-row' }, [
        h('div', null, [h('div', { class: 'cpx-set-t' }, [icon('finance',15),' My all-in cost per mile']), h('div', { class: 'cpx-set-s' }, 'Fuel + truck + insurance + fees per mile. Every load card then shows your estimated profit.')]),
        h('div', { style: 'margin-left:auto;display:flex;gap:8px;align-items:center' }, [cpmIn, cpmSave]),
      ]),
    ]);
    // Customize — the carrier picks their own bottom-bar shortcuts. Persisted, applies instantly.
    // bl_ui_0392: 4, not 5 — the fifth slot is the raised Post button.
    const tabsCard = (() => {
      const sel = tabPrefs().slice();
      const hint = h('div', { class: 'cpx-set-s', style: 'margin-top:6px' }, sel.length + '/' + TAB_MAX + ' selected — tap to change, applies instantly.');
      const wrap = h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px' }, NAV.map(([id, label]) => {
        const b = h('button', { class: 'cpx-tabpick' + (sel.includes(id) ? ' on' : ''), onClick: () => {
          const i = sel.indexOf(id);
          if (i >= 0) { if (sel.length <= 1) { hint.textContent = 'Keep at least 1 shortcut.'; return; } sel.splice(i, 1); b.classList.remove('on'); }
          else { if (sel.length >= TAB_MAX) { hint.textContent = 'Max ' + TAB_MAX + ' — unselect one first.'; return; } sel.push(id); b.classList.add('on'); }
          hint.textContent = sel.length + '/' + TAB_MAX + ' selected — saved ✓';
          try { localStorage.setItem('lb_tabs', JSON.stringify(sel)); } catch (_) {}
          refreshTabbar();
        } }, label);
        return b;
      }));
      return h('div', { class: 'cp-card' }, [
        h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Customize'),
        h('div', null, [h('div', { class: 'cpx-set-t' }, '📱 Bottom tab bar — your shortcuts'), hint, wrap]),
      ]);
    })();
    // 2026-08 audit (owner-approved): real security controls — TOTP 2FA, global sign-out, data export.
    const secCard = h('div', { class: 'cp-card' }, [h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, '🔐 Security')]);
    (function () {
      const st9 = h('div', { class: 'cp-err' });
      const host9 = h('div');
      let pend9 = null;   // a two-factor set-up that was started but not finished yet — reopening the dialog shows the same key
      async function draw9() {
        host9.innerHTML = '';
        let fs9 = { totp: [] }; try { fs9 = await mfaListFactors(); } catch (_) {}
        const f9 = (fs9.totp || []).find((x9) => x9.status === 'verified');
        if (f9) {
          host9.appendChild(h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, ['Two-factor authentication ', h('span', { class: 'cp-pill green' }, 'ON')]),
            h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:auto', onClick: async (e9) => {
              if (!confirm('Turn OFF two-factor authentication? Your account becomes password-only.')) return;
              const b9 = e9.currentTarget; b9.disabled = true; st9.textContent = '';
              try { await mfaUnenroll(f9.id); await draw9(); }
              catch (er9) { st9.textContent = (er9 && er9.message) || 'Could not turn off 2FA — sign out and back in, then retry.'; b9.disabled = false; }
            } }, 'Turn off')]));
        } else {
          host9.appendChild(h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, 'Two-factor authentication (authenticator app)'),
            h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-left:auto', onClick: async (e9) => {
              const b9 = e9.currentTarget; b9.disabled = true; st9.textContent = '';
              try {
                // premium pass (7 Dec 2026, same as the native app): closing and reopening this dialog keeps the SAME key.
                // It used to enrol again on every "Enable" — a new key each time, so the codes from the key the carrier
                // had already added to their authenticator app were all "wrong".
                const en9 = pend9 || (pend9 = await mfaEnrollTotp());
                const sec9 = (en9.totp && en9.totp.secret) || '';
                const code9 = h('input', { class: 'cp-in cp-pa-code', inputmode: 'numeric', maxlength: '6', placeholder: '000000', autocomplete: 'one-time-code', 'aria-label': '6-digit code from the app' });
                const em9 = h('div', { class: 'cp-err', style: 'margin-top:8px' });
                const step9 = (n9, t9, s9) => h('div', { class: 'cp-pa-step' }, [h('span', { class: 'cp-pa-step-n' }, String(n9)), h('div', null, [h('div', { class: 'cp-pa-step-t' }, t9), h('div', { class: 'cp-pa-step-s' }, s9)])]);
                // Supabase sends the QR as `data:image/svg+xml;utf-8,<svg…>` with the SVG written raw; a "#" in it (a colour)
                // would cut the image short in the browser, so the SVG part is encoded before it goes into <img src>
                const qrSrc9 = (q9) => { if (!/^data:image\/svg\+xml/i.test(q9)) return q9; let x9 = q9.slice(q9.indexOf(',') + 1); try { x9 = decodeURIComponent(x9); } catch (_) {} return /^\s*</.test(x9) ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x9) : q9; };
                // "copied" is said on the button itself: a toast would sit behind this dialog
                let ct9 = null;
                const key9 = h('div', { class: 'cp-pa-key' }, (sec9.match(/.{1,4}/g) || []).join(' '));
                const copy9 = h('button', { type: 'button', class: 'cp-btn ghost cp-pa-copy', onClick: async () => {
                  let ok9 = false;
                  try { await navigator.clipboard.writeText(sec9); ok9 = true; }
                  catch (_) { try { const r9 = document.createRange(); r9.selectNodeContents(key9); const g9 = window.getSelection(); g9.removeAllRanges(); g9.addRange(r9); ok9 = document.execCommand('copy'); g9.removeAllRanges(); } catch (_2) {} }
                  if (!ok9) return;
                  haptic('light'); copy9.textContent = '✓ Copied — paste it in the app'; copy9.classList.add('done');
                  clearTimeout(ct9); ct9 = setTimeout(() => { copy9.textContent = 'Copy the key'; copy9.classList.remove('done'); }, 4000);
                } }, 'Copy the key');
                const go9 = h('button', { class: 'cp-btn cp-pa-on', disabled: true, onClick: async () => {
                  go9.disabled = true; go9.textContent = 'Checking…'; em9.textContent = '';
                  try { await mfaVerify(en9.id, code9.value.replace(/\D/g, '')); pend9 = null; close9(); haptic('success'); lbToast('Two-factor authentication is ON — you’ll be asked for a code at sign-in.', 'success'); await draw9(); }
                  catch (er9) {
                    const m9 = String((er9 && er9.message) || '');
                    em9.textContent = /invalid totp|invalid.*code|verification/i.test(m9)
                      ? 'That code did not match. Use the newest code for “LoadBoot” in your authenticator app, and check your phone’s date & time is set to automatic.'
                      : /not found|expired/i.test(m9) ? 'This set-up expired. Close this, tap Enable again and add the new key to your authenticator app.'
                      : m9 || 'Wrong code — try again.';
                    if (/not found|expired/i.test(m9)) pend9 = null;   // that key is gone on the server: the next Enable makes a fresh one
                    go9.textContent = 'Turn on two-factor'; go9.disabled = code9.value.length !== 6;
                  }
                } }, 'Turn on two-factor');
                code9.addEventListener('input', () => { const v9 = code9.value.replace(/\D/g, '').slice(0, 6); if (v9 !== code9.value) code9.value = v9; em9.textContent = ''; go9.disabled = v9.length !== 6; });
                code9.addEventListener('keydown', (k9) => { if (k9.key === 'Enter' && !go9.disabled) go9.click(); });
                const close9 = openModal('Set up two-factor', h('div', { class: 'cp-pa-mfa' }, [
                  step9(1, 'Add LoadBoot to your authenticator app', 'Google Authenticator, Microsoft Authenticator, Authy — any of them works. Scan this code with the app.'),
                  en9.totp && en9.totp.qr_code ? h('div', { class: 'cp-pa-qr' }, /^data:/i.test(en9.totp.qr_code) ? h('img', { src: qrSrc9(en9.totp.qr_code), alt: 'Scan with your authenticator app', width: 200, height: 200 }) : h('div', { html: en9.totp.qr_code })) : null,  // ux-audit 2026-09-24: Supabase sends a data: URI; injecting it as HTML printed the prefix beside the code
                  h('div', { class: 'cp-pa-keybox' }, [h('div', { class: 'cp-pa-eyebrow' }, 'SETUP KEY · TIME-BASED'), key9, h('div', { class: 'cp-pa-step-s' }, 'Can’t scan? Add this key by hand in the app (“Enter a setup key”).'), copy9]),
                  step9(2, 'Type the 6-digit code the app shows', 'The code changes every 30 seconds — use the newest one.'),
                  code9, em9, go9,
                ]));
                // the dialog focuses its first field (the code box, at the bottom): start at step 1 instead
                [0, 80, 250].forEach((d9) => setTimeout(() => { const mc9 = code9.closest('.cp-modal-card'); if (mc9 && !code9.value) mc9.scrollTop = 0; }, d9));
              } catch (er9) { st9.textContent = (er9 && er9.message) || 'Could not start 2FA setup.'; }
              b9.disabled = false;
            } }, 'Enable')]));
        }
        host9.appendChild(h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, 'Sign out on every device (revokes all sessions)'),
          h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:auto', onClick: async (e9) => {
            if (!confirm('Sign out of LoadBoot on ALL devices, including this one?')) return;
            e9.currentTarget.disabled = true;
            await signOutEverywhere(); location.reload();
          } }, 'Sign out everywhere')]));
        host9.appendChild(h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, 'Download my data (JSON copy of your account)'),
          h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:auto', onClick: async (e9) => {
            const b9 = e9.currentTarget; b9.disabled = true; b9.textContent = 'Preparing…';
            try {
              const grab9 = async (fn9) => { try { return await fn9(); } catch (_) { return null; } };
              const data9 = {
                exported_at: new Date().toISOString(),
                profile: await grab9(() => pocketGetProfile()),
                overview: await grab9(() => pocketOverview()),
                dispatch_preferences: await grab9(() => getDispatchPrefs()),
                notification_preferences: await grab9(() => pocketGetPreferences()),
                trips: await grab9(() => pocketTrips(500)),
                invoices: await grab9(() => pocketInvoices(500)),
                documents: await grab9(() => carrierListDocuments()),
                emergency_contacts: await grab9(() => emergencyContacts()),
                rating: await grab9(() => myRating()),
              };
              downloadBlob(new Blob([JSON.stringify(data9, null, 2)], { type: 'application/json' }), 'loadboot-my-data.json');
              haptic('success');
            } catch (er9) { st9.textContent = (er9 && er9.message) || 'Export failed.'; }
            b9.disabled = false; b9.textContent = 'Download';
          } }, 'Download')]));
        // Device list (informational; per-device revoke = the global sign-out above)
        try {
          const devs9 = await myDevices();
          if (Array.isArray(devs9) && devs9.length) {
            const myKey9 = localStorage.getItem('lb_device_key');
            host9.appendChild(h('div', { class: 'cp-row-s', style: 'margin-top:12px;font-weight:800;color:var(--lbc-x-ink3,#94a3b8);text-transform:uppercase;font-size:.68rem;letter-spacing:.06em' }, 'Devices signed in (last 10)'));
            devs9.slice(0, 10).forEach((d9) => {
              host9.appendChild(h('div', { class: 'cpx-set-row' }, [
                h('div', { class: 'cpx-set-t' }, [
                  (d9.label || 'Device') + (d9.device_key === myKey9 ? ' — this device' : ''),
                  h('div', { class: 'cp-row-s', style: 'font-size:.7rem;opacity:.7' }, 'last active ' + new Date(d9.last_seen).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })),
                ]),
                d9.device_key === myKey9 ? h('span', { class: 'cp-pill green', style: 'margin-left:auto' }, 'current') : null,
              ].filter(Boolean)));
            });
          }
        } catch (_) {}
      }
      draw9();
      secCard.appendChild(host9); secCard.appendChild(st9);
    })();
    // 2026-08 audit: referral program was unreachable for carriers — surface it here.
    const refCard = h('div', { class: 'cp-card' }, [h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, '🎁 Invite & earn'), h('div', { class: 'cp-row-s', style: 'margin-bottom:6px' }, 'Refer carriers, brokers or agents — you earn a share of the dispatch fee on every load they run.')]);
    (async () => { try { const r9 = await myReferral(); if (!r9 || !r9.code) { refCard.style.display = 'none'; return; }
      refCard.appendChild(buildReferralStats(r9));
      if (navigator.share) refCard.appendChild(h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => { navigator.share({ title: 'Join me on LoadBoot', text: 'Verified loads, real dispatch, 5% only when you book. Sign up with my link:', url: r9.link }).catch(() => {}); } }, '📤 Share my link'));
    } catch (_) { refCard.style.display = 'none'; } })();
    const acctCard = h('div', { class: 'cp-card' }, [
      h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Account'),
      h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, 'Profile, preferences & compliance'), h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:auto', onClick: () => go('account') }, 'Open')]),
      h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, 'Documents'), h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:auto', onClick: () => go('documents') }, 'Open')]),
      h('div', { class: 'cpx-set-row' }, [h('div', { class: 'cpx-set-t' }, 'Sign out'), h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:auto', onClick: async () => { await signOut(); location.reload(); } }, 'Sign out')]),
    ]);
    // Account deletion. Google Play requires an in-app route to request deletion of the
    // account and personal data — an email address alone is not accepted. Honest about
    // what survives: freight and tax records carry legal retention we cannot waive.
    const delCard = (() => {
      const host = h('div', { class: 'cp-card' }, [h('div', { class: 'cp-muted' }, 'Loading…')]);
      const paint = (st) => {
        const open = st && st.status === 'requested';
        mount(host, [
          h('h3', { class: 'cp-row-t', style: 'margin:0 0 4px' }, 'Delete account'),
          open
            ? h('div', null, [
                h('div', { style: 'background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.4);border-radius:12px;padding:12px 14px;color:var(--lbc-x-gold,#fcd9a2);font-weight:600' },
                  '⏳ Deletion requested — we complete it within 30 days. You can still cancel.'),
                h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:10px', onClick: async (ev) => {
                  const b = ev.currentTarget; b.disabled = true;
                  try { await cancelAccountDeletion(); lbToast('Deletion request cancelled', 'ok'); load(); }
                  catch (e) { b.disabled = false; lbToast((e && e.message) || 'Failed.', 'urgent'); }
                } }, 'Cancel my deletion request'),
              ])
            : h('div', null, [
                h('div', { class: 'cpx-set-s', style: 'line-height:1.6' },
                  'Permanently deletes your profile, contact details, uploaded documents, banking details and location history. Delivered load paperwork and settlement records are kept where US law requires (3 years for load documents, 7 for tax records), with your personal details removed from them. '),
                h('a', { href: 'https://loadboot.com/delete-account.html', target: '_blank', rel: 'noopener', style: 'color:var(--lbc-x-link,#0883F7);font-size:.86rem;display:inline-block;margin:12px 14px 0 0' }, 'Read the full policy →'),
                // ux-audit C11 (24 Sep 2026): was a native confirm() — same pattern as broker O11. In-app sheet:
                // says what happens, the destructive button is the only red thing, and the request fires only from it.
                h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:12px;background:#b91c1c;border-color:#b91c1c', onClick: () => {
                  const goBtn = h('button', { class: 'cp-btn', style: 'background:#b91c1c;border-color:#b91c1c;flex:1', onClick: async (ev) => {
                    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Sending…';
                    try { await requestAccountDeletion(null); closeD(); lbToast('Request received — check your email', 'ok'); load(); }
                    catch (e) { b.disabled = false; b.textContent = 'Yes, delete my account'; lbToast((e && e.message) || 'Failed.', 'urgent'); }
                  } }, 'Yes, delete my account');
                  const closeD = openModal('Delete your account?', [
                    h('div', { class: 'cp-row-s', style: 'line-height:1.65' }, 'This asks LoadBoot to delete your account and personal data. A person completes it within 30 days, and you can cancel any time before then from this screen.'),
                    h('div', { class: 'cp-row-s', style: 'line-height:1.65;margin-top:8px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Delivered load paperwork and settlement records stay for the period US law requires; everything else goes.'),
                    h('div', { style: 'display:flex;gap:8px;margin-top:14px' }, [h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'flex:1', onClick: () => closeD() }, 'Keep my account'), goBtn]),
                  ]);
                } }, 'Delete my account'),
              ]),
        ]);
      };
      const load = async () => { let st = null; try { st = await myAccountDeletionStatus(); } catch (_) {} paint(st); };
      load();
      return host;
    })();
    mount(content, h('div', null, [themeCard, cpmCard, pushCard, availCard, tabsCard, secCard, refCard, acctCard, delCard].filter(Boolean)));
  }

  async function loadDashboard() {
    showSkeleton(content, 'cards');
    let dash = null, comp, anns, invs, notes9 = null;
    try {
      let trips9 = [], rate9 = [];
      [dash, comp, anns, invs, trips9, rate9, notes9] = await Promise.all([
        carrierDashboard().catch(() => null),
        pocketCompliance().catch(() => ({ requirements: [], mandatory_ok: ov.compliance_ok })),
        pocketAnnouncements().catch(() => []),
        pocketInvoices(50).catch(() => []),
        pocketTrips(10).catch(() => []),
        carrierRateableTrips(5).catch(() => []),
        // the Notifications card draws the Alerts row, which needs template_key (glyph, collapsing repeats); the dashboard RPC's recent[] has none
        pocketNotifications(20).catch(() => null),
      ]);
      window.__dashTrips = trips9 || [];
      window.__dashRateables = (rate9 || []).filter(r9 => { try { return !localStorage.getItem('lb:rated:' + r9.trip_id); } catch (_) { return true; } });
    } catch (_) {}
    const d = dash || {}; const k = d.kpis || {}; const acct = d.account || {};

    // 1) "Complete your setup" — gaps coloured by the GLOBAL tone tokens, each linking to the exact step.
    const gapsAll = Array.isArray(d.setup_gaps) ? d.setup_gaps : [];
    // bl_ob_0532b — "expires in N days" is a REMINDER, not a setup gap: a banner the carrier can × away (hidden for
    // 2 days, then back until the renewal is approved — the server stops sending it the moment the new COI is valid).
    const _dismissed = (g) => { try { const t = Number(localStorage.getItem('lb:dismiss:' + g.key) || 0); return t > 0 && Date.now() - t < 2 * 86400000; } catch (_) { return false; } };
    const expGaps = gapsAll.filter((g) => /^doc_expiring:/.test(String(g.key || '')) && !_dismissed(g));
    // Premium pass (7 Dec 2026, same as the native app): onboarding and document gaps are the Account status card's
    // job; what is left (and the "expires in N days" reminders) shows inside that card as "Also needs you".
    const _ownedByStatus = (g) => g.key === 'compliance' || /^doc:/.test(String(g.key || '')) || /^\/?documents/.test(String(g.route || '')) || /onboard/i.test(String(g.label || '') + String(g.key || ''));
    const gaps = gapsAll.filter((g) => !/^doc_expiring:/.test(String(g.key || '')) && !_ownedByStatus(g));
    const gapGo = (g) => {
          const _r = (g.route || '/account').replace(/^\//, '').split('/')[0];
          const _isDocs = _r === 'documents' || g.key === 'compliance' || /^doc(_expiring)?:/.test(String(g.key || ''));
          const _isOnb = /onboard/i.test(String(g.label || '') + String(g.key || ''));
          // bl_ob_0532: the server names the exact requirement (doc_type) — land on THAT row. An approved
          // carrier goes to the Documents tab; one still in onboarding goes to its Documents step (same anchors).
          if (_isDocs) {
            const _dt = g.doc_type || ((g.route || '').split('/')[2]) || null;
            if (_dt) window.__lbDeepEnt = { tab: _obDone ? 'documents' : 'onboarding', id: String(_dt) };
            if (_obDone) { go('documents'); return; }
            try { sessionStorage.setItem('lb:onb:jump', '4'); } catch (_) {} go('onboarding'); return;
          }
          if (_isOnb) {
            try { const _rej3 = ((comp && comp.requirements) || []).some(r => ['rejected', 'expired'].indexOf(String(r.status || '').toLowerCase()) >= 0); if (_rej3) sessionStorage.setItem('lb:onb:jump', '4'); } catch (_) {}
            go('onboarding'); return;
          }
          go(_r);
    };

    // bl_fill_0534 — the dispatcher may SUGGEST a value for a field the carrier set (weekends, haul type, equipment…).
    // Accept writes it as the carrier's own answer (stamped carrier · 'accepted suggestion #id'); Keep mine closes it.
    const sugHost = h('div', { 'data-lb': 'suggestions' });
    (async () => { try {
      const r = await pocketFieldSuggestions(); const rows = (r && r.rows) || []; if (!rows.length) return;
      const decide = async (x, ok, btn) => { btn.disabled = true; try { const r2 = await pocketFieldSuggestionDecide(x.id, ok); if (!r2 || r2.error) throw new Error((r2 && (r2.message || r2.error)) || 'failed'); x.status = ok ? 'accepted' : 'rejected'; lbToast(ok ? (x.label || x.field) + ' is now ' + x.new_text : 'Kept your value for ' + (x.label || x.field), ok ? 'success' : 'info', 'Dispatcher suggestion'); paint(); } catch (e) { btn.disabled = false; lbToast((e && e.message) || 'Could not save.', 'urgent', 'Not saved'); } };
      const paint = () => { const left = rows.filter((x) => x.status === 'pending'); if (!left.length) { sugHost.innerHTML = ''; return; }
        mount(sugHost, h('div', { class: 'cp-card' }, [cardHead('Your dispatcher suggests', left.length + ' change' + (left.length > 1 ? 's' : '') + ' waiting for your OK \u2014 nothing changes until you accept'),
          h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, left.map((x) => h('div', { class: 'cp-row cp-row-col', style: 'border-left:4px solid #3b9dff;padding-left:10px;border-radius:8px;flex-direction:column;align-items:stretch;gap:6px' }, [
            h('div', { class: 'cp-row-t' }, (x.label || x.field) + (x.unit_no ? ' (unit ' + x.unit_no + ')' : '') + ': ' + x.old_text + ' \u2192 ' + x.new_text),
            h('div', { class: 'cp-row-s' }, (x.reason ? '\u201c' + x.reason + '\u201d' : '') + (x.suggested_by_name ? ' \u2014 ' + x.suggested_by_name : '') + (x.source === 'call_ai' ? ' \u00b7 from your call' : '')),
            h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
              h('button', { class: 'cp-btn cp-btn-sm', style: 'margin:0', onClick: (ev) => decide(x, true, ev.currentTarget) }, 'Accept'),
              h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin:0', onClick: (ev) => decide(x, false, ev.currentTarget) }, 'Keep mine')])])))])); };
      paint();
    } catch (_) {} })();

    // 2) Notifications from Command Center — global tone colours, unread markers, mark-read.
    // 4 Dec 2026 (owner): the rows are the Alerts page's rows (lbNotifRow) — icon, tone, action button, swipe to mark read.
    const nd = d.notifications || {}; const unread = nd.unread || 0;
    const notes = lbNotifCollapse((Array.isArray(notes9) ? notes9 : (Array.isArray(nd.recent) ? nd.recent : [])).filter(n => !n.read_at));
    const notifCard = h('div', { class: 'cp-card' }, [
      cardHead('Notifications', unread ? unread + ' unread' : 'All caught up', () => go('notifications')),
      notes.length ? h('div', null, [...notes.slice(0, 3).map(n => lbNotifRow(n, (row9) => row9.remove())),
        notes.length > 3 ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:8px', onClick: () => go('notifications') }, (Math.max(unread || 0, notes.length) - 3) + ' more unread \u2192 Alerts') : null].filter(Boolean))
        : h('div', { class: 'cp-muted' }, 'All caught up \u2014 older notifications are under \u201cView all\u201d.'),
    ]);

    // 3) KPI strip from the aggregate (falls back to overview).
    const kpis = h('div', { class: 'cp-kpis', 'data-tour': 'dash-kpis' }, [
      statTile('Active trips', String(k.active_trips ?? ov.trips_active ?? 0), 'trips', 'blue', () => go('trips')),
      statTile('Offers for you', String(k.open_offers ?? 0), 'docs', 'violet', () => go('loads')),
      statTile('Delivered this week', String(k.delivered_this_week ?? 0), 'dash', 'green', () => go('trips')),
      statTile('Revenue this week', money(k.revenue_this_week ?? 0), 'finance', 'amber', () => go('finance')),
    ]);

    // 4) Active trips.
    const trips = Array.isArray(d.active_trips) ? d.active_trips : [];
    const tripsCard = h('div', { class: 'cp-card cp-col2' }, [
      cardHead('Active trips', trips.length ? trips.length + ' moving' : 'None active', () => go('trips')),
      trips.length ? h('div', null, trips.slice(0, 6).map(t => h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, (t.origin || '—') + ' → ' + (t.destination || '—')),
          h('div', { class: 'cp-row-s' }, [t.miles ? t.miles + ' mi' : null, t.rate ? money(t.rate) : null].filter(Boolean).join(' · '))]),
        pill(t.status)])))
        : h('div', { class: 'cp-muted' }, 'No active trips. Browse available loads to book.'),
    ]);

    // finance mini-chart from recent invoices (kept).
    const feeSeries = (invs || []).slice(0, 12).reverse().map((i, kk) => ({ label: String(kk), value: Number(i.fee) || 0 }));
    const due = (invs || []).filter(i => i.status === 'sent').reduce((a, i) => a + (Number(i.fee) || 0), 0);
    const paid = (invs || []).filter(i => i.status === 'paid').reduce((a, i) => a + (Number(i.fee) || 0), 0);
    const financeCard = h('div', { class: 'cp-card' }, [
      cardHead('Dispatch fees', 'Recent invoices', () => go('finance')),
      feeSeries.length ? miniBars(feeSeries, { height: 70 }) : h('div', { class: 'cp-muted' }, 'No invoices yet.'),
      h('div', { class: 'cp-legend' }, [h('span', null, ['Due ', h('b', null, money(due))]), h('span', null, ['Paid ', h('b', null, money(paid))])]),
    ]);
    const annCards = (anns || []).map(a => h('div', { class: 'cp-ann ' + (a.kind || 'info') }, [h('div', { class: 'cp-ann-t' }, a.title), a.body ? h('div', { class: 'cp-ann-b' }, a.body) : null].filter(Boolean)));

    // Premium onboarding strip (prototype design) — % = real profile completeness.
    const _obDone = !!acct.onboarding_complete;
    const _obStage = String(acct.onboarding_stage || ov.onboarding_stage || '').toLowerCase();
    const _obSubmitted = ['submitted', 'in_review', 'review', 'compliance_check', 'changes_requested'].indexOf(_obStage) >= 0;
    const _rejReqs = ((comp && comp.requirements) || []).filter(r => r.mandatory && ['rejected', 'expired'].indexOf(String(r.status || '').toLowerCase()) >= 0);   // bl_ob_0532b — optional never counts
    const _compOk = (comp && typeof comp.mandatory_ok === 'boolean') ? comp.mandatory_ok : ov.compliance_ok;
    const _pausedHero = (ov.account_status === 'paused') ? h('div', { class: 'cp-card', style: 'display:flex;align-items:center;gap:18px;flex-wrap:wrap;border-color:rgba(239,68,68,.45);margin-bottom:14px' }, [
      h('div', { style: 'width:64px;height:64px;border-radius:50%;flex:none;background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px' }, '\u23f8'),
      h('div', { style: 'flex:1;min-width:220px' }, [
        h('div', { class: 'cp-row-t', style: 'font-size:1.08rem;color:var(--lbc-x-danger,#f87171)' }, 'Account paused \u2014 ' + (ov.pause_scope === 'booking' ? 'booking is blocked' : 'all services blocked')),
        h('div', { class: 'cp-row-s' }, ov.pause_reason ? ('Reason: ' + ov.pause_reason) : 'LoadBoot has paused your account.'),
        h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Resolve the issue above and contact dispatch \u2014 accounts are reinstated the moment the issue is fixed.'),
      ]),
      h('button', { class: 'cp-btn', style: 'margin:0', onClick: () => go('reinstate') }, 'Request reinstatement \u2192'),
    ]) : null;
    const _poaHero = (!_pausedHero && ov.poa_required) ? h('div', { class: 'cp-card', style: 'display:flex;align-items:center;gap:18px;flex-wrap:wrap;border-color:rgba(217,119,6,.45);margin-bottom:14px' }, [
      h('div', { style: 'width:64px;height:64px;border-radius:50%;flex:none;background:rgba(217,119,6,.15);color:var(--lbc-x-gold,#fbbf24);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px' }, '\ud83d\udccb'),
      h('div', { style: 'flex:1;min-width:220px' }, [
        h('div', { class: 'cp-row-t', style: 'font-size:1.08rem;color:var(--lbc-x-gold,#fbbf24)' }, 'Plan of action required \u2014 ' + (ov.poa_required.factor || 'account health')),
        h('div', { class: 'cp-row-s' }, 'LoadBoot review has demanded a written answer. Your account stays flagged until you respond.'),
      ]),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        h('button', { class: 'cp-btn', style: 'margin:0', onClick: () => go('reinstate') }, 'Answer now \u2192'),
        (ov.appeal_open && (ov.appeal_open.status === 'submitted' || ov.appeal_open.status === 'in_review')) ? h('button', { class: 'cp-btn ghost', style: 'margin:0', onClick: () => go('reinstate') }, '\u23f3 Track submitted request') : null,
      ].filter(Boolean)),
    ]) : null;
    const _ap = ov.appeal_open || null;
    const _moreInfoHero = (!_pausedHero && _ap && _ap.status === 'more_info') ? h('div', { class: 'cp-card', style: 'display:flex;align-items:center;gap:18px;flex-wrap:wrap;border-color:rgba(217,119,6,.45);margin-bottom:14px' }, [
      h('div', { style: 'width:64px;height:64px;border-radius:50%;flex:none;background:rgba(217,119,6,.15);color:var(--lbc-x-gold,#fbbf24);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px' }, '\u21a9'),
      h('div', { style: 'flex:1;min-width:220px' }, [
        h('div', { class: 'cp-row-t', style: 'font-size:1.08rem;color:var(--lbc-x-gold,#fbbf24)' }, (lbTeamOf(_ap.staff_note) || 'Reviewer') + ' replied \u2014 more information required'),
        h('div', { class: 'cp-row-s' }, _ap.staff_note ? ('\u201c' + String(_ap.staff_note).slice(0, 120) + '\u201d') : 'Open your request to see exactly what is missing, then submit again.'),
      ]),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        h('button', { class: 'cp-btn', style: 'margin:0', onClick: () => go('reinstate') }, 'Reply now \u2192'),
        h('button', { class: 'cp-btn ghost', style: 'margin:0', onClick: () => go('reinstate') }, '\ud83d\udcac Conversation & status'),
      ]),
    ]) : null;
    const _reviewHero = (!_pausedHero && !_moreInfoHero && _ap && (_ap.status === 'submitted' || _ap.status === 'in_review')) ? h('div', { class: 'cp-card', style: 'display:flex;align-items:center;gap:18px;flex-wrap:wrap;border-color:rgba(8,131,247,.4);margin-bottom:14px' }, [
      h('div', { style: 'width:64px;height:64px;border-radius:50%;flex:none;background:rgba(8,131,247,.14);color:var(--lbc-x-link,#3b9dff);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px' }, '\u23f3'),
      h('div', { style: 'flex:1;min-width:220px' }, [
        h('div', { class: 'cp-row-t', style: 'font-size:1.08rem' }, (_ap.kind === 'health_poa' ? 'Plan of action' : 'Reinstatement request') + ' \u2014 ' + (_ap.status === 'in_review' ? 'being reviewed right now' : 'submitted, under review')),
        h('div', { class: 'cp-row-s' }, 'Sent ' + new Date(_ap.at).toLocaleString() + ' \u00b7 decision within 24 hours \u00b7 you\u2019ll be notified here + by email.'),
      ]),
      h('button', { class: 'cp-btn ghost', style: 'margin:0', onClick: () => go('reinstate') }, 'Track request \u2192'),
    ]) : null;
    const _revokedHero = (_obStage === 'rejected' && !_rejReqs.length) ? h('div', { class: 'cp-card', style: 'display:flex;align-items:center;gap:18px;flex-wrap:wrap;border-color:rgba(239,68,68,.45);margin-bottom:14px' }, [
      h('div', { style: 'width:64px;height:64px;border-radius:50%;flex:none;background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:26px' }, '\u26d4'),
      h('div', { style: 'flex:1;min-width:220px' }, [
        h('div', { class: 'cp-row-t', style: 'font-size:1.08rem;color:var(--lbc-x-danger,#f87171)' }, 'Account access revoked \u2014 booking is locked'),
        h('div', { class: 'cp-row-s' }, 'LoadBoot review has revoked your approval. Check your notifications for the reason \u2014 fix what was cited, or talk to support to get reinstated.'),
      ]),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
        h('button', { class: 'cp-btn', style: 'margin:0', onClick: () => go('support') }, '\ud83c\udfa7 Contact support'),
        h('button', { class: 'cp-btn ghost', style: 'margin:0', onClick: () => go('account') }, 'Review my account'),
      ]),
    ]) : null;
    // Enforcement only. Everything about getting set up and approved (profile, documents, review, approved) is said
    // once, by the Account status card below (owner's ask, 7 Dec 2026: no second card for the same purpose).
    const onbHero = _pausedHero ? _pausedHero : _revokedHero ? _revokedHero : _moreInfoHero ? _moreInfoHero : _poaHero ? _poaHero : _reviewHero ? _reviewHero : null;

    // ---- Account status (premium pass, 7 Dec 2026 — the web twin of mobile/src/screens/dash/account-status.tsx) ----
    // "What stands between me and booking loads?" as four checkpoints and one next step. Nothing new is read from the
    // server: the dashboard's own answers plus the payment profile the NOA card already reads.
    const _payProm = myPaymentProfile();
    const statusCard = h('div', { class: 'cp-card cp-as', 'data-tour': 'dash-setup' });
    (() => {
      const svg = (body, size, sw) => h('span', { class: 'cp-as-ic', html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>' });
      const IC = {
        shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>', check: '<polyline points="20 6 9 17 4 12"/>',
        alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
        clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>', chev: '<path d="m9 6 6 6-6 6"/>',
        building: '<path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-3"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/>',
        docs: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
        bank: '<path d="M3 21h18M5 10h14M5 10l7-5 7 5M6 10v9M18 10v9M10 10v9M14 10v9"/>',
      };
      const paused = ov.account_status === 'paused';
      const reqs = (comp && comp.requirements) || [];
      const mand = reqs.filter((r) => r.mandatory);
      const st = (r) => String(r.status || '').toLowerCase();
      const valid = mand.filter((r) => st(r) === 'valid').length;
      const review = mand.filter((r) => st(r) === 'pending').length;
      const bad = mand.filter((r) => ['rejected', 'expired'].indexOf(st(r)) >= 0).length;
      const badDoc = mand.find((r) => ['rejected', 'expired'].indexOf(st(r)) >= 0);
      const compOk = !!_compOk;
      const approved = _obDone && compOk;
      const profileIn = _obDone || _obSubmitted;
      const phase = approved ? 'ok' : 'setup';
      const openDocs = () => { if (_obDone) { go('documents'); return; } try { sessionStorage.setItem('lb:onb:jump', '4'); } catch (_) {} go('onboarding'); };
      const openOnb = () => { try { if (reqs.some((r) => ['rejected', 'expired'].indexOf(st(r)) >= 0)) sessionStorage.setItem('lb:onb:jump', '4'); } catch (_) {} go('onboarding'); };
      const openAcct = () => go('account');
      // what used to be the amber "expires in N days" banners and the "Complete your setup" card
      let extras = [
        ...expGaps.map((g) => ({ key: String(g.key), label: String(g.label || ''), color: 'var(--lbc-x-gold,#fbbf24)', dismiss: true,
          go: () => { window.__lbDeepEnt = { tab: _obDone ? 'documents' : 'onboarding', id: String(g.doc_type || '') }; openDocs(); } })),
        ...gaps.map((g, i) => ({ key: String(g.key || 'g' + i), tag: toneOf(g.tone).label, label: String(g.label || ''), color: toneOf(g.tone).c, go: () => gapGo(g) })),
      ];
      let pay; let prog = { pct: _obDone ? 100 : 0, started: false };
      // Open while there is setup to do; folded once approved. The carrier's own click wins, and is remembered per phase
      // (so the card folds again by itself on the day the account is approved).
      let tap = null; try { const v = localStorage.getItem('lb:acctstatus:' + phase); if (v === '1' || v === '0') tap = v === '1'; } catch (_) {}
      const paint = () => {
        const payOn = !!pay && !!(pay.exists || pay.factoring_noa);
        const payWait = payOn && pay.exists && pay.verified === false;
        const steps = [
          { key: 'profile', icon: 'building', title: 'Company profile', state: profileIn ? 'done' : 'todo', go: openOnb,
            sub: profileIn ? 'Submitted' : prog.started ? prog.pct + '% filled in — pick up where you left off' : 'DOT, equipment and home base — about 5 minutes' },
          { key: 'docs', icon: 'docs', title: 'Documents', state: compOk ? 'done' : review && !bad && valid + review === mand.length ? 'wait' : 'todo', go: openDocs,
            sub: compOk ? 'All required documents verified' : !mand.length ? 'Insurance, authority, W-9 and agreement'
              : valid + ' of ' + mand.length + ' verified' + (bad ? ' · ' + bad + ' need' + (bad === 1 ? 's' : '') + ' your action' : review ? ' · ' + review + ' in review' : '') },
          { key: 'approval', icon: 'shield', title: 'LoadBoot approval', state: approved ? 'done' : profileIn ? 'wait' : 'todo', go: openAcct,
            sub: approved ? 'Approved — booking is unlocked' : profileIn ? (compOk ? 'Final sign-off in progress' : 'Our team is reviewing your details') : 'Starts when your profile and documents are in' },
          { key: 'payout', icon: 'bank', title: 'Payout account', state: payOn ? (payWait ? 'wait' : 'done') : 'todo', go: openAcct,
            sub: pay === undefined ? 'Checking…' : payOn ? (pay.factoring_noa ? 'Paid through your factoring company' : (pay.bank_name || 'Bank account') + (pay.account_last4 ? ' ••' + pay.account_last4 : '') + (payWait ? ' · being verified' : ' · verified')) : 'Where your settlements are sent' },
        ];
        const done = steps.filter((x) => x.state === 'done').length;
        const next = steps.find((x) => x.state === 'todo');
        const alarm = paused || (!!bad && !approved);
        const head = paused ? 'Account paused' : approved ? (done === 4 ? 'Approved — all set' : 'Approved — booking open') : bad ? (bad === 1 ? '1 document needs you' : bad + ' documents need you') : profileIn ? (compOk ? 'Final approval in progress' : 'Under review') : 'Finish your setup';
        const cta = paused ? null
          : next && next.key === 'profile' ? (prog.started ? 'Resume onboarding' : 'Start onboarding')
          : next && next.key === 'docs' ? (bad ? 'Fix documents' : 'Upload documents')
          : next && next.key === 'payout' ? 'Add payout account' : null;
        const open = tap === null ? !approved : tap;
        const left = steps.length - done + extras.length;
        const fold = paused ? 'Tap to see your account steps' : left === 0 ? 'All complete · tap to open' : cta ? 'Next: ' + cta + (left > 1 ? ' · ' + (left - 1) + ' more' : '') : left + (left === 1 ? ' item' : ' items') + ' left · tap to open';
        const RING = 2 * Math.PI * 20;
        const note = !open ? null : (badDoc && !approved) ? h('div', { class: 'cp-as-note' }, [h('b', null, badDoc.name),
            badDoc.note ? ' — ' + (String(badDoc.note).length > 110 ? String(badDoc.note).slice(0, 110).replace(/\s+\S*$/, '') + '…' : String(badDoc.note)) : st(badDoc) === 'expired' ? ' has expired — upload the new one.' : ' was not accepted — upload it again.'])
          : (profileIn && !approved && !paused) ? h('div', { class: 'cp-as-note soft' }, (compOk ? 'Every document passed review. Our team gives the final sign-off.' : 'Our team is checking your details and documents.') + ' You get a notification the moment booking unlocks.')
          : null;
        statusCard.className = 'cp-card cp-as' + (alarm ? ' alarm' : approved ? ' ok' : '') + (open ? ' open' : '');
        mount(statusCard, [
          h('button', { type: 'button', class: 'cp-as-head', 'aria-expanded': open ? 'true' : 'false', 'aria-label': 'Account status — ' + head + (open ? ', collapse' : ', expand'),
            onClick: () => { tap = !open; try { localStorage.setItem('lb:acctstatus:' + phase, tap ? '1' : '0'); } catch (_) {} paint(); } }, [
            h('div', { class: 'cp-as-headrow' }, [
              h('span', { class: 'cp-as-badge' }, svg(IC[alarm ? 'alert' : approved ? 'check' : 'shield'], open ? 22 : 18, 2.2)),
              h('span', { class: 'cp-as-tt' }, [
                h('span', { class: 'cp-as-eyebrow' }, 'ACCOUNT STATUS'),
                h('span', { class: 'cp-as-title' }, head),
                open ? null : h('span', { class: 'cp-as-fold' }, fold),
              ].filter(Boolean)),
              h('span', { class: 'cp-as-ring', role: 'progressbar', 'aria-label': done + ' of 4 complete', 'aria-valuemin': '0', 'aria-valuemax': '4', 'aria-valuenow': String(done),
                html: '<svg width="48" height="48" aria-hidden="true"><circle class="cp-as-ring-bg" cx="24" cy="24" r="20" fill="none" stroke-width="5"/><circle cx="24" cy="24" r="20" fill="none" stroke="' + (paused ? 'var(--lbc-x-danger,#f87171)' : done === 4 ? 'var(--lbc-x-ok,#34d399)' : '#0883F7') + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + ((done / 4) * RING) + ' ' + RING + '" transform="rotate(-90 24 24)"/></svg><b>' + done + '/4</b>' }),
              h('span', { class: 'cp-as-chev' }, svg(IC.chev, 14, 2.4)),
            ]),
            note,
          ].filter(Boolean)),
          open ? h('div', { class: 'cp-as-body' }, [
            h('div', { class: 'cp-as-steps' }, steps.map((x, i) => {
              const isNext = !!next && next.key === x.key && !paused;
              return h('button', { type: 'button', class: 'cp-as-step ' + x.state + (isNext ? ' next' : ''), 'aria-label': x.title + ' — ' + x.sub, onClick: x.go }, [
                // the rail: a dot and the line down to the next step
                h('span', { class: 'cp-as-rail' }, [
                  h('i', { class: 'cp-as-line' + (i ? (steps[i - 1].state === 'done' ? ' on' : '') : ' none') }),
                  h('span', { class: 'cp-as-dot' }, x.state === 'done' ? svg(IC.check, 16, 3) : x.state === 'wait' ? svg(IC.clock, 16, 2) : svg(IC[x.icon], 16, 1.9)),
                  h('i', { class: 'cp-as-line grow' + (i < steps.length - 1 ? (x.state === 'done' ? ' on' : '') : ' none') }),
                ]),
                h('span', { class: 'cp-as-steptx' }, [
                  h('span', { class: 'cp-as-st' }, x.title),
                  h('span', { class: 'cp-as-ss' + (x.state === 'todo' && x.key === 'docs' && bad ? ' bad' : '') }, x.sub),
                ]),
                h('span', { class: 'cp-as-chip' }, x.state === 'done' ? 'DONE' : x.state === 'wait' ? 'IN REVIEW' : isNext ? 'NEXT' : 'TO DO'),
                h('span', { class: 'cp-as-go' }, svg(IC.chev, 15, 2.2)),
              ]);
            })),
            extras.length ? h('div', { class: 'cp-as-extras' }, [
              h('div', { class: 'cp-as-extras-h' }, 'ALSO NEEDS YOU · ' + extras.length),
              ...extras.map((e) => h('div', { class: 'cp-as-extra' }, [
                h('button', { type: 'button', class: 'cp-as-extra-b', onClick: e.go }, [
                  h('i', { class: 'cp-as-bullet', style: 'background:' + e.color }),
                  h('span', { class: 'cp-as-extra-t' }, [e.tag ? h('b', { style: 'color:' + e.color }, e.tag + ' ') : null, e.label].filter(Boolean)),
                  e.dismiss ? null : h('span', { class: 'cp-as-go' }, svg(IC.chev, 15, 2.2)),
                ].filter(Boolean)),
                e.dismiss ? h('button', { type: 'button', class: 'cp-as-x', 'aria-label': 'Hide this reminder for 2 days', title: 'Hide for 2 days',
                  onClick: () => { try { localStorage.setItem('lb:dismiss:' + e.key, String(Date.now())); } catch (_) {} extras = extras.filter((y) => y !== e); paint(); } }, '×') : null,
              ].filter(Boolean))),
            ]) : null,
            h('div', { class: 'cp-as-cta' }, (cta && next)
              ? h('button', { type: 'button', class: 'cp-btn cp-as-btn' + (bad && next.key === 'docs' ? ' red' : ''), onClick: next.go }, cta + ' →')
              : h('button', { type: 'button', class: 'cp-btn ghost cp-as-btn', onClick: openAcct }, 'Review account')),
          ].filter(Boolean)) : null,
        ].filter(Boolean));
      };
      paint();
      _payProm.then((v) => { pay = v || null; paint(); }, () => { pay = null; paint(); });
      // Name and company are real answers the carrier typed at signup, so they count; the mandatory documents are in
      // the denominator. "Resume" has to mean resume: only what the wizard itself collects counts as having started.
      if (!profileIn) (async () => { try { prog = lbOnboardingPct((await pocketGetProfile()) || {}, comp); paint(); } catch (_) {} })();
    })();
    const _dueAmt = (invs || []).filter(i => i.status === 'sent').reduce((a, i) => a + (Number(i.fee) || 0), 0);
    const topBanners = [
      _dueAmt > 0 ? h('button', { class: 'cpx-banner amber', onClick: () => go('finance') }, [h('span', null, 'ℹ'), h('span', null, money(_dueAmt) + ' in dispatch fees due — pays off in Finance, clears when LoadBoot confirms your receipt'), h('span', { class: 'cpx-b-go' }, '›')]) : null,
    ].filter(Boolean);
    // 📥 money OWED TO YOU by brokers (direct-pay) — live banner, disappears once everything is confirmed received
    (async () => {
      try {
        const d9 = await payDueItems();
        const recv9 = (d9 && d9.receivables) || [];
        const owed9 = recv9.filter((x9) => x9.transfer_status !== 'received' && x9.kind !== 'platform_fee');
        const amt9 = owed9.filter((x9) => !x9.transfer_status).reduce((a9, x9) => a9 + (Number(x9.amount) || 0), 0);
        const fly9 = owed9.filter((x9) => x9.transfer_status === 'sent').reduce((a9, x9) => a9 + (Number(x9.amount) || 0), 0);
        if (amt9 <= 0 && fly9 <= 0) return;
        const host9 = document.getElementById('lb-recv-banner'); if (!host9) return;
        host9.appendChild(h('button', { class: 'cpx-banner', style: 'background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.35);color:var(--lbc-x-ok,#4ade80)', onClick: () => { window.__finSec9 = 'in'; go('finance'); } }, [
          h('span', null, [icon('inbox',15), '']),
          h('span', null, (amt9 > 0 ? money(amt9) + ' owed to you by brokers' : '') + (amt9 > 0 && fly9 > 0 ? ' · ' : '') + (fly9 > 0 ? money(fly9) + ' on the way — tap ✓ Received when it lands' : '')),
          h('span', { class: 'cpx-b-go' }, '›'),
        ]));
      } catch (_) {}
    })();
    topBanners.push(h('div', { id: 'lb-recv-banner' }));
    if (!DRV) topBanners.push(phoneVerifyCard(h, mount));   // bl_onb_0490: owner-only; hides itself when verified or not applicable
    const activeTrip9 = (window.__dashTrips || []).find(t9 => ['planned', 'dispatched', 'in_transit'].indexOf(String(t9.status || '')) >= 0);
    if (activeTrip9) { try { ensureLiveLoc(activeTrip9.id); } catch (_) {} }
    const tripHero9 = activeTrip9 ? (() => {
      const t9 = activeTrip9;
      const inTr9 = t9.status === 'in_transit';
      const stTxt9 = inTr9 ? '\ud83d\udef0 ON THE ROAD \u2014 tracking live' : (t9.status === 'dispatched' ? '\ud83d\udced At pickup \u2014 check in / load' : '\u25b6 Booked \u2014 ready to start');
      const cnt9 = h('b', { style: 'font-variant-numeric:tabular-nums' }, '');
      if (t9.status === 'planned' && t9.scheduled_pickup) {
        // drive-time hint from live GPS -> "leave by" / "ROLL NOW"
        let leave9 = '';
        try {
          const pos9 = window.__lbPos;
          if (pos9 && t9.pickup_lat != null && t9.pickup_lng != null) {
            const dh9 = havMi(pos9.coords.latitude, pos9.coords.longitude, t9.pickup_lat, t9.pickup_lng) * 1.2;
            const driveMs9 = (dh9 / 52) * 3600000;
            const leaveAt9 = new Date(t9.scheduled_pickup).getTime() - driveMs9 - 20 * 60000; // 20 min buffer
            leave9 = { at: leaveAt9, dh: Math.round(dh9), h: Math.round((dh9 / 52) * 10) / 10 };
          }
        } catch (_) {}
        const tick9 = () => {
          if (cnt9.__t && !cnt9.isConnected) { clearInterval(cnt9.__t); return; }
          const ms9 = new Date(t9.scheduled_pickup).getTime() - Date.now();
          if (ms9 <= 0) { cnt9.textContent = '\u26a0 PICKUP OVERDUE \u2014 roll now'; cnt9.style.color = 'var(--lbc-x-danger,#fecaca)'; return; }
          const hh9 = Math.floor(ms9 / 3600000), mm9 = Math.floor((ms9 % 3600000) / 60000);
          let txt9 = '\u23f1 Pickup in ' + (hh9 > 0 ? hh9 + 'h ' : '') + mm9 + 'm \u00b7 due ' + new Date(t9.scheduled_pickup).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
          if (leave9) {
            if (Date.now() >= leave9.at) { txt9 += '  \u00b7  \ud83d\udd34 ROLL NOW \u2014 ~' + leave9.h + 'h drive (' + leave9.dh + ' mi), leave immediately to make it'; cnt9.style.color = 'var(--lbc-x-danger,#fecaca)'; }
            else { txt9 += '  \u00b7  \ud83d\ude9b leave by ' + new Date(leave9.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ' (~' + leave9.h + 'h drive \u00b7 ' + leave9.dh + ' mi)'; }
          }
          cnt9.textContent = txt9;
        };
        tick9(); cnt9.__t = setInterval(tick9, 30000);
      } else cnt9.textContent = '';
      return h('div', { class: 'lbc-dark',   // bl_ui_theme carrier: brand hero stays navy→blue in Light too
        style: 'position:relative;overflow:hidden;border-radius:18px;padding:18px 20px;margin-bottom:14px;cursor:pointer;background:linear-gradient(120deg,#0b1a33,#10305e 55%,#0883F7);border:1.5px solid rgba(8,131,247,.55);box-shadow:0 18px 44px -18px rgba(8,131,247,.5)',
        onClick: () => go('loads'),
      }, [
        h('div', { style: 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(600px 200px at 85% -20%,rgba(252,83,5,.25),transparent 60%)' }),
        h('div', { style: 'display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;position:relative' }, [
          h('div', null, [
            h('div', { style: 'display:inline-flex;align-items:center;gap:8px;background:var(--lbc-x-panel,rgba(255,255,255,.1));border:1px solid var(--lbc-x-line,rgba(255,255,255,.2));border-radius:999px;padding:4px 12px;font-size:.7rem;font-weight:800;color:var(--lbc-x-ink,#fff);letter-spacing:.06em' }, [
              h('span', { style: 'width:8px;height:8px;border-radius:50%;background:' + (inTr9 ? 'var(--lbc-x-ok,#22c55e)' : '#FC5305') + ';box-shadow:0 0 0 4px ' + (inTr9 ? 'rgba(34,197,94,.25)' : 'rgba(252,83,5,.25)') + ';animation:pulse 1.6s infinite' }),
              'ACTIVE TRIP \u00b7 ' + stTxt9,
            ]),
            h('div', { style: 'font-weight:800;font-size:1.12rem;color:var(--lbc-x-ink,#fff);margin-top:9px' }, (t9.origin || '\u2014') + ' \u2192 ' + (t9.destination || '\u2014')),
            h('div', { style: 'color:var(--lbc-x-ink2,#bcd3f2);font-size:.8rem;margin-top:3px' }, [(t9.rate ? '$' + Number(t9.rate).toLocaleString() : null), (t9.miles ? Number(t9.miles).toLocaleString() + ' mi' : null)].filter(Boolean).join(' \u00b7 ')),
            h('div', { style: 'color:var(--lbc-x-warn,#ffd7c2);font-size:.86rem;font-weight:800;margin-top:6px' }, cnt9),
            (t9.status === 'planned') ? h('div', { style: 'margin-top:8px;background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.38);border-radius:10px;padding:8px 12px;font-size:.76rem;line-height:1.5;color:var(--lbc-x-ok,#bbf7d0);font-weight:700;max-width:480px' },
              '\ud83d\udef0 Tracking is ON since booking \u2014 your GPS proof records automatically (keep the app open while working this load). Tap \u201cStart your trip\u201d when you roll: it opens turn-by-turn navigation and the status then updates on its own from your movement.') : null,
            inTr9 ? h('div', { style: 'margin-top:8px;background:rgba(34,197,94,.13);border:1px solid rgba(34,197,94,.4);border-radius:10px;padding:7px 12px;font-size:.76rem;font-weight:800;color:var(--lbc-x-ok,#86efac);max-width:480px' },
              '\ud83d\udef0 Tracking LIVE \u2014 locked on until delivery. Your GPS is your evidence.') : null,
          ]),
          h('button', { class: 'cp-btn', style: 'background:#FC5305;border:0;font-weight:800;box-shadow:0 10px 26px -10px rgba(252,83,5,.8)', onClick: (e9) => { e9.stopPropagation(); go('loads'); } },
            inTr9 ? '\ud83d\uddfa Open trip map' : '\u25b6 ' + (t9.status === 'planned' ? 'Start your trip' : 'Continue trip')),
        ]),
      ]);
    })() : null;
    const rateCard9 = (window.__dashRateables && window.__dashRateables.length) ? (() => {
      const r9 = window.__dashRateables[0];
      const card9 = h('div', { class: 'cp-card', style: 'position:relative;border:1.5px solid rgba(245,158,11,.45);background:var(--lbc-x-hero,linear-gradient(120deg,rgba(245,158,11,.07),transparent 60%))' });
      const dismiss9 = h('button', { title: 'Not now', style: 'position:absolute;top:10px;right:12px;border:0;background:transparent;color:var(--lbc-x-ink3,#94a3b8);font-size:1.05rem;cursor:pointer;font-weight:800', onClick: () => { try { localStorage.setItem('lb:rated:' + r9.trip_id, 'skip'); } catch (_) {} card9.remove(); } }, '\u2715');
      let stars9 = 0; const starBtns9 = [];
      const paint9 = () => starBtns9.forEach((b9, i9) => { b9.textContent = i9 < stars9 ? '\u2b50' : '\u2606'; b9.style.filter = i9 < stars9 ? 'none' : 'grayscale(1)'; b9.style.transform = i9 < stars9 ? 'scale(1.12)' : 'scale(1)'; });
      for (let i9 = 0; i9 < 5; i9++) starBtns9.push(h('button', { style: 'border:0;background:transparent;font-size:1.9rem;cursor:pointer;transition:transform .12s;padding:2px 4px;color:var(--lbc-x-gold,#fbbf24);text-shadow:0 0 1px #fbbf24', onClick: () => { stars9 = i9 + 1; paint9(); } }, '\u2606'));
      const cm9 = h('input', { class: 'cp-in', placeholder: 'Optional \u2014 one line about this broker (payment, dock, communication)', style: 'margin:8px 0 0' });
      const send9 = h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px', onClick: async () => {
        if (!stars9) { lbToast('Tap the stars first \u2014 1 to 5.', 'action', 'Pick a rating'); return; }
        send9.disabled = true; send9.textContent = 'Sending\u2026';
        try {
          await rateCounterparty(r9.trip_id, stars9, cm9.value.trim() || null);
          if (stars9 >= 5) lbMaybeAskStoreReview();
          try { localStorage.setItem('lb:rated:' + r9.trip_id, String(stars9)); } catch (_) {}
          card9.replaceChildren(h('div', { style: 'text-align:center;padding:8px 0' }, [
            h('div', { style: 'font-size:1.6rem' }, '\u2705'),
            h('div', { class: 'cp-row-t' }, 'Thanks \u2014 rated ' + stars9 + '\u2605'),
            h('div', { class: 'cp-row-s' }, 'Your rating updates ' + (r9.broker || 'the broker') + '\u2019s live score for every carrier.'),
          ]));
          setTimeout(() => { try { card9.remove(); } catch (_) {} }, 3500);
        } catch (e9) { send9.disabled = false; send9.textContent = 'Submit rating'; lbToast((e9 && e9.message) || 'Could not submit.', 'urgent', 'Rating failed'); }
      } }, 'Submit rating');
      card9.append(dismiss9,
        h('div', { class: 'cp-row-t', style: 'font-size:1.02rem' }, '\u2b50 Rate this broker \u2014 ' + (r9.broker || 'your broker')),
        h('div', { class: 'cp-row-s', style: 'margin-top:2px' }, 'Trip-verified: ' + (r9.origin || '') + ' \u2192 ' + (r9.destination || '') + ' \u00b7 your stars go on the broker\u2019s public score \u2014 payment speed, dock experience, communication'),
        h('div', { style: 'margin-top:6px' }, starBtns9), cm9, send9);
      return card9;
    })() : null;
    const noaDash9 = h('div');
    (async () => {
      try {
        const pp9 = await _payProm;
        if (!(pp9 && pp9.factoring_noa)) return;
        let docs9 = []; try { docs9 = await carrierListDocuments(); } catch (_) {}
        if ((docs9 || []).some((d9) => d9.type === 'noa')) return;
        const bIn9 = h('input', { type: 'file', accept: '.pdf', style: 'font-size:.85rem' });
        const bSt9 = h('span', { style: 'font-size:.8rem;color:var(--lbc-x-danger,#f87171);font-weight:700' });
        mount(noaDash9, h('div', { class: 'cp-card', style: 'border:1.5px solid rgba(139,92,246,.5);background:rgba(139,92,246,.08)' }, [
          h('div', { style: 'font-weight:900' }, [icon('bank',15),' One step left on factoring — upload your NOA letter']),
          h('div', { class: 'cp-row-s', style: 'margin:4px 0 8px;line-height:1.6' }, 'You activated factoring with ' + (pp9.factoring_company || 'your factor') + ' but the Notice of Assignment letter (PDF from your factor) is not on file. Upload it right here — LoadBoot verifies it and brokers see “verified” on every pay panel.'),
          h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [
            bIn9,
            h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev9) => { const b9 = ev9.currentTarget;
              const f9 = bIn9.files && bIn9.files[0]; if (!f9) { bSt9.textContent = 'Choose the NOA PDF first.'; return; }
              b9.disabled = true; b9.textContent = 'Checking\u2026';
              // bl_doc_0539 (O.1): the dashboard NOA card skipped the pre-check (prod 9 Oct 19:54 — no call at all).
              const pv9 = await lbCheckUpload(f9, 'noa');
              if (pv9 === false) { b9.disabled = false; b9.textContent = 'Upload NOA'; bSt9.textContent = 'Nothing was submitted — fix it with your factor first.'; return; }
              b9.textContent = 'Uploading\u2026';
              try {
                const m9 = await uploadDocument(f9, 'noa');
                await carrierUploadDocument({ type: 'noa', fileName: m9.fileName, filePath: m9.path, aiVerdict: pv9 });
                mount(noaDash9, h('div', { class: 'cp-card', style: 'border:1.5px solid rgba(34,197,94,.45);background:rgba(34,197,94,.08)' }, [
                  h('div', { style: 'font-weight:900;color:var(--lbc-x-ok,#4ade80)' }, '✓ NOA letter uploaded — in review'),
                  h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, 'LoadBoot verifies it against your remit-to details (usually a few hours). Track it in Documents — this card disappears on your next visit.'),
                ]));
              } catch (e9) { b9.disabled = false; b9.textContent = 'Upload NOA'; bSt9.textContent = (e9 && e9.message) || 'Upload failed.'; }
            } }, 'Upload NOA'),
            h('button', { class: 'cp-btn ghost cp-btn-sm', onClick: () => go('documents') }, 'Open Documents'),
            bSt9,
          ]),
        ]));
      } catch (_) {}
    })();
    const prefsHost = h('div', null);
    // 5 Sep 2026 — daily availability verdict (dispatcher working / paused / fleet needed) right under the KPIs.
    const availHostD = h('div');
    (async () => {
      let st9 = null; try { st9 = await myAvailabilityStatus(); } catch (_) { st9 = null; }
      if (!st9) return;
      renderAvailabilityCard(availHostD, { h, status: st9, variant: 'dashboard', onboardingDone: onboardingDone(ov),
        onPost: (k9) => openPostingForm(null, k9 || 'empty'),   // bl_avail_0394 — opens here, no trip to the board
        onReactivate: () => { try { sessionStorage.setItem('lb:avail:kind', '__reactivate__'); } catch (_) {} go('loads'); },
        onConfirm: async () => {
          try { const ps9 = await myTruckPostings(); const live9 = (ps9 || []).filter(p9 => p9.is_live && p9.status !== 'paused');
            if (!live9.length) { go('loads'); return; }
            for (const p9 of live9) await confirmTruckPosting(p9.id);
            lbToast('Confirmed for today \u2014 your dispatcher is working it.', 'ok', '\u2713 Still available'); loadDashboard();
          } catch (e9) { lbToast((e9 && e9.message) || 'Could not confirm.', 'urgent', 'Not confirmed'); }
        } });
    })();
    // bl_ui_0411 (23 Sep 2026): the dashboard is a flex column with one gap. Cards that live inside async host divs
    // (availability, NOA, dispatcher, break-even) never matched the `.cp-card + .cp-card` sibling rule, so on phones
    // three cards sat flush with their rounded corners touching — read as overlapping. Empty hosts collapse to no gap.
    // bl_comp_0504: "Insurance approved → post the trucks on your certificate" (server decides show/hide).
    const coiHost9 = h('div');
    import('./coi-trucks-banner.js').then((m9) => m9.mountCoiTrucksBanner(coiHost9, { h, go, openAvail: (typeof openAvailFromBar === 'function') ? openAvailFromBar : null })).catch(() => {});
    // bl_disp_0549: "N loads from your dispatcher waiting" — one strip, straight to the board (server already sorts them first)
    const dispStrip9 = h('div');
    (async () => { try {
      const rows9 = await pocketAvailableLoads(12, 0); const dl9 = (rows9 || []).filter(lbDispPost); if (!dl9.length) return;
      const nm9 = lbDispName(lbDispPost(dl9[0]));
      mount(dispStrip9, h('div', { class: 'cp-card cp-row-click', style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;cursor:pointer;border-left:4px solid #FC5305', onClick: () => go('loads') }, [
        h('div', { style: 'min-width:200px;flex:1' }, [h('div', { class: 'cp-row-t' }, '📋 ' + dl9.length + ' load' + (dl9.length === 1 ? '' : 's') + ' from your dispatcher ' + nm9 + ' waiting'),
          h('div', { class: 'cp-row-s' }, dl9.slice(0, 2).map((l9) => (l9.origin || '') + ' → ' + (l9.destination || '') + ' · ' + money(l9.rate)).join('  |  ') + (dl9.length > 2 ? '  |  +' + (dl9.length - 2) + ' more' : '') + ' — decide before they expire.')]),
        h('button', { class: 'cp-btn cp-btn-sm', style: 'flex:none;background:#FC5305;border:0;font-weight:800', onClick: (e9) => { e9.stopPropagation(); go('loads'); } }, 'Open the board →'),
      ]));
    } catch (_) {} })();
    mount(content, h('div', { class: 'cp-dash' }, [tripHero9, rateCard9, onbHero, statusCard, noaDash9, coiHost9, ...topBanners, dispStrip9, kpis, availHostD, sugHost, prefsHost, promptHost, ...annCards, h('div', { class: 'cp-grid' }, [notifCard, tripsCard, financeCard])].filter(Boolean)));
    const econHost = h('div', null); prefsHost.parentNode.insertBefore(econHost, prefsHost.nextSibling);
    try { import('./economics.js').then((m) => m.mountBreakevenCard(econHost)).catch(() => {}); } catch (_) {}
    // Dispatcher card (bl_disp_0409): compact "Meet your dispatcher" + status; the full desk is the Dispatcher tab.
    const dispHost = h('div', null); econHost.parentNode.insertBefore(dispHost, econHost.nextSibling);
    try { import('./dispatcher-card.js').then((m) => m.mountDispatcherCard(dispHost)).catch(() => { try { dispHost.remove(); } catch (_) {} }); } catch (_) {}
    // The "favorite lanes" micro-ask sheet waits while the guided tour is running or not yet seen: both at once put the
    // sheet under the tour's veil and its page lock moved the dashboard under the coach card (owner phone, 25 Sep 2026).
    try { mountStrengthCard(prefsHost); setTimeout(function () { try { const t9 = window.__lbTour; if (t9 && (t9.active || !t9.isDone())) return; maybeShowMicroAsk(); } catch (_) {} }, 1600); } catch (_) {}
    openPrompts();
  }

  /* ----- Available loads (Phase 2B — real, race-safe booking) ----- */
  function openBrokerPacketPreview() {
    openModal('\ud83c\udfe2 Broker packet \u2014 what YOU get', [h('div', { style: 'text-align:center;padding:6px 4px 2px' }, [
      h('div', { style: 'width:74px;height:74px;border-radius:22px;margin:6px auto 12px;display:flex;align-items:center;justify-content:center;font-size:2rem;background:var(--lbc-x-hero,linear-gradient(135deg,#0b1830,#14335c));color:var(--lbc-x-ink,#fff);box-shadow:0 16px 34px -16px rgba(2,12,30,.55)' }, '\ud83d\udd12'),
      h('div', { style: 'font-weight:800;font-size:1.08rem' }, 'Locked \u2014 unlocks the moment your request is accepted / you book'),
      h('div', { class: 'cp-muted', style: 'max-width:470px;margin:6px auto 14px' }, 'On the board the broker stays anonymous \u2014 but every broker here is already LoadBoot-verified. The second you book, the full packet lands in your Dispatch pack:'),
      h('div', { style: 'text-align:left;max-width:440px;margin:0 auto;background:rgba(8,131,247,.07);border:1px solid rgba(8,131,247,.25);border-radius:14px;padding:14px 16px' }, [
        h('div', { style: 'font-weight:800;font-size:.74rem;letter-spacing:.08em;margin-bottom:8px;opacity:.75' }, 'WHAT YOU GET ONCE YOUR REQUEST IS ACCEPTED'),
        ...[['\ud83d\udccd', 'Exact facility street addresses (pickup & delivery)'],
            ['\ud83d\udce6', 'Pickup / release number + delivery number + appointment confirmation'],
            ['\ud83e\uddfe', 'Executed rate confirmation \u2014 signed by the broker + LoadBoot'],
            ['\ud83d\udcdc', 'Broker\u2019s MC authority \u2014 LoadBoot-verified \u2713'],
            ['\ud83d\udcb0', '$75,000 BMC-84 surety bond \u2014 on file \u2713'],
            ['\ud83d\udcc4', 'Broker W-9 + signed broker agreement \u2713'],
            ['\ud83d\udcb3', 'Documented settlement through LoadBoot \u2014 you never chase an invoice']].map(([i9, t9]) =>
          h('div', { style: 'display:flex;gap:9px;padding:5px 0;font-size:.86rem' }, [h('span', null, i9), h('span', null, t9)])),
      ]),
      h('div', { class: 'cp-muted', style: 'margin-top:12px;font-size:.78rem' }, 'Find it after booking: My Loads \u2192 open the trip \u2192 \ud83d\udd13 Dispatch pack.'),
    ])]);
  }
  // bl_avail_0394 — posting availability is the ONE thing a carrier has to be able to do from
  // wherever they are, and until now the form lived INSIDE the Load Board view: every entry
  // point had to navigate there first and wait for the view to mount. The form is defined here,
  // in the shell, so the bar's centre button, the Dashboard card and the board all call the same
  // function and it opens over whatever screen is on the phone. Nothing navigates.
  function afterPostRefresh() { try { if (tab === 'loads') loadLoads(); else render(); } catch (_) {} }
  // bl_board_0459: preset = the board's filters ({ origin, radius, dest, equipment, min_rpm }) from
  // "🔔 Alert me". Load alerts ARE truck postings (tp_match_new_load emails + notifies on every new
  // matching load), so the button opens this form pre-filled instead of a second saved-search engine.
  // ------------------------------------------------------------ bl_avail_0538 — quick post (owner, 8 Oct 2026)
  // "Post truck has too many sections" (SPRINT SHIFT LOGISTICS). Of the 12 inputs on the full form only three are real
  // questions — WHERE is the truck, from WHEN, until WHEN. Everything else is already on file (truck → equipment,
  // radius, floor; prefs; the last post) or ranking-only. This screen asks the three, shows the rest as one line, and
  // "More details" opens the full form (openPostingForm) prefilled with whatever was typed here. Same RPC, same row,
  // same gates (fleet, VIN, LB001-LB005) — this is a different front on the same posting engine, nothing new stored.
  async function openQuickPost(kindPreset) {
    if (kindPreset === 'backhaul') { openPostingForm(null, 'backhaul'); return; }   // a backhaul needs the delivery city + direction: full form
    let fleet9 = [], drivers9 = [], posts9 = [];
    try { [fleet9, drivers9, posts9] = await Promise.all([pocketTrucks().catch(() => []), pocketDrivers().catch(() => []), myTruckPostings().catch(() => [])]); } catch (_) {}
    fleet9 = (fleet9 || []).filter(t9 => String(t9.status || 'active') !== 'inactive');
    drivers9 = (drivers9 || []).filter(d9 => String(d9.status || 'active') !== 'inactive');
    if (!fleet9.length || !drivers9.length) {
      const closeGate = openModal('Post your truck', [fleetGateBody({ h, status: { has_truck: fleet9.length > 0, has_driver: drivers9.length > 0 } })]);
      window.addEventListener('hashchange', () => { try { closeGate(); } catch (_) {} }, { once: true });
      return;
    }
    posts9 = Array.isArray(posts9) ? posts9 : ((posts9 && posts9.rows) || []);
    // Owner rule (8 Oct 2026): the FIRST post ever asks everything once (the full form), so the carrier's answers are
    // saved; from then on the daily post is the quick screen, and "More details" is how a saved answer gets changed.
    if (!posts9.length) { lbToast('First post: tell us everything once \u2014 from tomorrow it is three taps.', 'action', 'Post your truck'); openPostingForm(null, 'empty'); return; }
    const lastOf = (tid) => posts9.filter(p9 => !tid || p9.truck_id === tid).sort((a9, b9) => String(b9.created_at || '').localeCompare(String(a9.created_at || '')))[0] || null;
    let truck = fleet9.length === 1 ? fleet9[0] : (lastOf(null) && fleet9.find(t9 => t9.id === lastOf(null).truck_id)) || null;
    const todayISO = new Date().toISOString().slice(0, 10);
    const plus = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
    const lbl = (txt) => h('div', { class: 'cp-row-t', style: 'margin:12px 0 6px' }, txt);

    // 1. the truck (hidden with one unit)
    const truckHost = h('div');
    // 2. where — state → city (the one real question); prefilled from the last post, else the truck's parking spot
    const place = buildPlacePicker({ h, cities: US_CITIES, withZip: false, value: {} });
    // 3. when — chips; "Pick dates" reveals the two date inputs
    const from = h('input', { class: 'cp-in', type: 'date', min: todayISO, value: todayISO });
    const to = h('input', { class: 'cp-in', type: 'date', min: todayISO, value: plus(1) });
    const dateWrap = h('div', { style: 'display:none;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px' }, [from, to]);
    let when = 'today';
    const chip = (v, txt, sub) => h('button', { type: 'button', class: 'cp-chip2' + (when === v ? ' on' : ''), 'data-when': v, onClick: (ev) => {
      when = v; ev.currentTarget.parentNode.querySelectorAll('.cp-chip2').forEach(x => x.classList.toggle('on', x.getAttribute('data-when') === v));
      if (v === 'today') { from.value = todayISO; to.value = plus(1); dateWrap.style.display = 'none'; }
      else if (v === 'tomorrow') { from.value = plus(1); to.value = plus(2); dateWrap.style.display = 'none'; }
      else { dateWrap.style.display = 'grid'; from.focus(); }
    } }, [txt, sub ? h('span', { style: 'display:block;font-size:.7rem;opacity:.75;font-weight:600' }, sub) : null].filter(Boolean));
    const whenRow = h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, [chip('today', 'Today', 'until tomorrow'), chip('tomorrow', 'Tomorrow'), chip('pick', 'Pick dates…')]);
    // what rides along (from the truck / prefs / last post) — one line, tap = full form
    const spec = h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.6' });
    const msg = h('div', { class: 'cp-err', style: 'margin-top:8px' });
    let _close = null;
    const vals = () => {
      const t9 = truck || {}; const last = lastOf(t9.id) || lastOf(null) || {};
      const radius = t9.max_radius_miles || (_dp && _dp.operating_radius_miles) || last.radius || last.radius_miles || 150;
      const minRpm = t9.min_rpm || (_dp && _dp.min_rpm) || last.min_rpm || null;
      const equipment = t9.equipment ? [t9.equipment] : (Array.isArray(last.equipment) && last.equipment.length ? last.equipment : ((_dp && _dp.preferred_equipment) || []));
      return { radius, minRpm, equipment, dest: last.dest_pref || null };
    };
    const paint = () => {
      const v = vals(); const t9 = truck;
      mount(truckHost, fleet9.length > 1 ? [lbl('Which truck?'), h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, fleet9.map(x9 => h('button', { type: 'button', class: 'cp-chip2' + (truck && truck.id === x9.id ? ' on' : ''), onClick: () => { truck = x9; prefillPlace(); paint(); } }, 'Unit ' + (x9.unit_no || '?') + (x9.equipment ? ' · ' + x9.equipment : ''))))] : null);
      mount(spec, [
        h('span', { style: 'color:var(--lbc-x-ink,#e2e8f0);font-weight:700' }, (t9 ? '🚛 Unit ' + (t9.unit_no || '?') : 'Truck') + (v.equipment.length ? ' · ' + v.equipment.join(', ') : '')),
        ' · ' + v.radius + ' mi radius' + (v.minRpm ? ' · $' + Number(v.minRpm).toFixed(2) + '/mi floor' : '') + (v.dest ? ' · toward ' + v.dest : ' · anywhere'),
        ' — ', h('button', { type: 'button', class: 'cp-btn cp-btn-sm ghost', style: 'margin:0;padding:3px 9px;font-size:.78rem', onClick: more }, 'More details'),
      ]);
    };
    const prefillPlace = () => {
      const last = lastOf(truck && truck.id) || lastOf(null);
      if (last && (last.origin_city || last.origin_state)) place.set({ city: last.origin_city || '', state: last.origin_state || '', zip: '', text: last.origin || '' });
      else if (truck && truck.domicile_city) place.set({ city: truck.domicile_city, state: truck.domicile_state || '', zip: '' });
    };
    // "More details" = the full form, prefilled with everything typed here (preset is what openPostingForm already takes)
    function more() {
      const pl = place.get(); const v = vals();
      try { _close && _close(); } catch (_) {}
      openPostingForm(null, 'empty', { origin: pl.text || [pl.city, pl.state].filter(Boolean).join(', '), radius: v.radius, dest: v.dest || '', equipment: v.equipment[0] || '', min_rpm: v.minRpm || '' });
    }
    const post = h('button', { class: 'cp-btn', style: 'width:100%;margin-top:14px', onClick: async (ev) => {
      msg.textContent = '';
      const pl = place.get();
      if (!truck) { msg.textContent = 'Pick which truck you are posting.'; return; }
      if (!pl.state) { msg.textContent = 'Pick the state first, then the city.'; place.focusState(); return; }
      if (!pl.city) { msg.textContent = 'Pick the city (or choose "Other city" and type it).'; return; }
      if (!from.value || !to.value) { msg.textContent = 'Pick the dates.'; return; }
      if (to.value < from.value) { msg.textContent = 'The end date cannot be before the start date.'; return; }
      if (to.value < todayISO) { msg.textContent = 'That window has already passed — pick today or later.'; return; }
      const v = vals(); const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Posting…';
      try {
        const r = await postTruck({ origin: pl.text || [pl.city, pl.state].filter(Boolean).join(', '), origin_city: pl.city, origin_state: pl.state, origin_zip: null,
          post_kind: 'empty', dest_pref: v.dest, truck_id: truck.id, radius_miles: v.radius, available_from: from.value, available_to: to.value,
          equipment: v.equipment, min_rpm: v.minRpm, notes: null, auto_request: false });
        fpDone('availability');
        try { _close && _close(); } catch (_) {}
        lbToast((r && r.matches || 0) + ' matching load(s) on the board right now. Your dispatcher is working this post — it expires in 24h, confirm it again tomorrow.', 'ok', '🚛 Availability posted');
        afterPostRefresh();
      } catch (e) {
        btn.disabled = false; btn.textContent = 'Post availability';
        if (e && e.code === 'LB001') { lbToast('This truck is not on your certificate of insurance, so it cannot be posted for dispatch. Add the VIN to your policy schedule and upload the updated certificate — we verify it the same day.', 'urgent', 'Not on your insurance'); return; }
        if (e && e.code === 'LB002') { lbToast('This truck has no valid VIN on file. Add it under Fleet first — brokers check the VIN before they release a load.', 'urgent', 'VIN required'); return; }
        if (e && e.code === 'LB006') { lbToast(e.message || 'Upload your insurance ID card or vehicle schedule under Documents so we can match this truck\'s VIN.', 'urgent', 'VIN needed from your insurance'); return; }   // bl_comp_0545
        if (e && (e.code === 'LB003' || e.code === 'LB004')) { try { _close && _close(); } catch (_) {} lbToast(e.message || 'Add your truck and driver under Fleet first.', 'urgent', 'Fleet needed'); setTimeout(() => goFleet(e.code === 'LB003' ? 'truck' : 'driver'), 900); return; }
        msg.textContent = (e && e.message) || 'Could not post.';
      }
    } }, 'Post availability');
    prefillPlace(); paint();
    _close = openModal('Post your truck', [
      spec,
      truckHost,
      lbl('Where is the truck?'), place.el || place.root || place,
      lbl('Available'), whenRow, dateWrap,
      msg, post,
      h('div', { class: 'cp-row-s', style: 'margin-top:10px;text-align:center' }, ['Posted trucks expire after 24 h — tap “Still available” tomorrow to keep it live. ',
        h('button', { type: 'button', class: 'cp-btn cp-btn-sm ghost', style: 'margin:6px 0 0;padding:3px 9px;font-size:.78rem', onClick: () => { try { _close && _close(); } catch (_) {} openPostingForm(null, 'backhaul'); } }, 'Booked? Post a backhaul →')]),
    ]);
  }

  async function openPostingForm(existing, kindPreset, preset) {
    preset = existing ? null : (preset || null);
    // v2 (5 Sep 2026): availability is posted per TRUCK. Hard fleet gate (truck + driver on file,
    // checked client-side from the fleet itself so it works even before the status RPC exists),
    // State→City dropdowns + optional ZIP (ZIP = exact deadhead point for the matcher),
    // destination chooser, EMPTY vs BACKHAUL, 24h expiry. Edits go through the same form.
        let fleet9 = [], drivers9 = [];
        try { [fleet9, drivers9] = await Promise.all([pocketTrucks().catch(() => []), pocketDrivers().catch(() => [])]); } catch (_) {}
        fleet9 = (fleet9 || []).filter(t9 => String(t9.status || 'active') !== 'inactive');
        drivers9 = (drivers9 || []).filter(d9 => String(d9.status || 'active') !== 'inactive');
        if (!fleet9.length || !drivers9.length) {
          const gateSt = { has_truck: fleet9.length > 0, has_driver: drivers9.length > 0 };
          const closeGate = openModal('Post your availability', [fleetGateBody({ h, status: gateSt })]);
          // the gate buttons navigate away — close the modal when the hash changes
          window.addEventListener('hashchange', () => { try { closeGate(); } catch (_) {} }, { once: true });
          return;
        }

        const kind = h('select', { class: 'cp-in' }, [
          h('option', { value: 'empty' }, 'Truck is EMPTY — post where it sits now'),
          h('option', { value: 'backhaul' }, 'Truck is BOOKED — post where it delivers, I need a backhaul'),
        ]);
        kind.value = (existing && existing.post_kind) || kindPreset || 'empty';

        // Truck is required — no "posting without one".
        const pick = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'Which truck? *')]
          .concat(fleet9.map(t9 => h('option', { value: t9.id }, 'Unit ' + (t9.unit_no || '?') + (t9.equipment ? ' · ' + t9.equipment : '') + (t9.vin ? ' · VIN …' + String(t9.vin).slice(-6) : ' · no VIN')))));
        if (existing && existing.truck_id) pick.value = existing.truck_id;
        else if (fleet9.length === 1) pick.value = fleet9[0].id;

        const place = buildPlacePicker({ h, cities: US_CITIES, withZip: true,
          value: existing ? { city: existing.origin_city, state: existing.origin_state, zip: existing.origin_zip, text: existing.origin } : (preset && preset.origin ? { text: preset.origin } : {}) });
        const rad = h('input', { class: 'cp-in', type: 'number', min: '25', step: '25', placeholder: 'Miles I will drive to pick up', value: (existing && existing.radius) || (preset && preset.radius) || '150' });
        const destPick = buildDestPicker({ h, cities: US_CITIES, value: (existing && existing.dest_pref) || (preset && preset.dest) || '', allowAnywhere: true });
        // Owner rule (5 Sep 2026): reopening an existing post NEVER shows the dates it was saved
        // with — a stale window is how a truck stays "posted" for a day it is already gone. Every
        // other field is prefilled so the carrier only restates what actually changed.
        const todayISO = new Date().toISOString().slice(0, 10);
        const from = h('input', { class: 'cp-in', type: 'date', min: todayISO, value: existing ? '' : todayISO });
        const to = h('input', { class: 'cp-in', type: 'date', min: todayISO, value: existing ? '' : new Date(Date.now() + 1 * 864e5).toISOString().slice(0, 10) });
        const dateHint = existing ? h('div', { class: 'cp-row-s', style: 'margin-top:6px;color:var(--lbc-x-gold,#fbbf24);font-size:.8rem;line-height:1.5' },
          'Dates start blank on purpose — tell us today’s window, not the one you saved last time.') : null;
        const eq = h('input', { class: 'cp-in', placeholder: 'Equipment (e.g. Van, Reefer)', value: ((existing && existing.equipment) || (preset && preset.equipment ? [preset.equipment] : null) || (_dp && _dp.preferred_equipment) || []).join(', ') });
        const rpm = h('input', { class: 'cp-in', type: 'number', step: '0.05', placeholder: 'Min $/mi (optional)', value: (existing && existing.min_rpm) || (preset && preset.min_rpm) || (_dp && _dp.min_rpm) || '' });
        const notes = h('textarea', { class: 'cp-in', rows: '2', placeholder: 'Anything else a dispatcher should know (optional)' }); notes.value = (existing && existing.notes) || '';
        // Drive hours left. This is the number a dispatcher plans the NEXT load from — a truck
        // in Dallas with 9 hours and one with 1 hour are not the same truck. FMCSA 395.3(a)(3)
        // caps driving at 11h after 10 consecutive off-duty, so the input is capped there.
        const hos = h('input', { class: 'cp-in', type: 'number', min: '0', max: '11', step: '0.5',
          placeholder: 'Drive hours left today (0–11)', value: (existing && existing.hos_drive_left_h != null) ? existing.hos_drive_left_h : '' });
        const hosNote = h('div', { class: 'cp-row-s', style: 'margin-top:4px;font-size:.8rem;line-height:1.5' },
          (existing && existing.hos_source === 'eld')
            ? 'Filled from your connected ELD — edit it if the clock has moved since.'
            : 'Optional, but it is the first thing a dispatcher checks before offering you a long run.');
        const specHost = h('div');
        const auto = h('input', { type: 'checkbox' }); auto.checked = !!(existing && existing.auto_request);

        const lbl = (txt) => h('label', { class: 'cp-row-s', style: 'display:block;margin:8px 0 -2px' }, txt);
        const lblOrg = lbl('Where the truck is / frees up *');
        const lblDest = lbl('Where I want to end up');
        const lblAvail = lbl('Available *');
        const paintKind = () => {
          const bh = kind.value === 'backhaul';
          lblOrg.textContent = bh ? 'Where the truck DELIVERS * (state → city, ZIP if you know it)' : 'Where the truck is / frees up * (state → city, ZIP if you know it)';
          lblDest.textContent = bh ? 'Backhaul toward * — home base or a market' : 'Where I want to end up (optional)';
          lblAvail.textContent = bh ? 'Delivery date → how long you can wait for the reload *' : 'Available from → until * · every post expires 24h after you last confirm it';
          destPick.setAllowAnywhere(!bh);
        };
        kind.addEventListener('change', paintKind);

        // What the truck already tells us — shown so the carrier can see the posting
        // is complete, and so gaps are obvious while they can still fix them.
        const paintSpec = async () => {
          specHost.innerHTML = '';
          const t9 = fleet9.find(x => x.id === pick.value);
          if (!t9) return;
          if (!existing) {
            const cur = place.get();
            if (!cur.city && t9.domicile_city) place.set({ city: t9.domicile_city, state: t9.domicile_state || '', zip: t9.domicile_zip || '' });
            if (t9.equipment) eq.value = t9.equipment;
            if (t9.min_rpm && !rpm.value) rpm.value = t9.min_rpm;
            if (t9.max_radius_miles) rad.value = t9.max_radius_miles;
          }
          const bits = [];
          if (t9.payload_lbs) bits.push(Number(t9.payload_lbs).toLocaleString() + ' lb');
          if (t9.cargo_len_in && t9.cargo_width_in && t9.cargo_height_in) bits.push(t9.cargo_len_in + '×' + t9.cargo_width_in + '×' + t9.cargo_height_in + ' in');
          if (t9.pallet_positions) bits.push(t9.pallet_positions + ' pallets');
          if (t9.liftgate) bits.push('liftgate' + (t9.liftgate_cap_lbs ? ' ' + Number(t9.liftgate_cap_lbs).toLocaleString() + ' lb' : ''));
          if (t9.dock_high) bits.push('dock high');
          if (t9.has_side_door) bits.push('side door');   // bl_fleet_0511
          if (t9.has_pallet_jack) bits.push('pallet jack');
          if (t9.has_ramp) bits.push('ramp');
          if (t9.temp_control && t9.temp_control !== 'none') bits.push(t9.temp_control);
          if (t9.hazmat_placarded) bits.push('hazmat');
          if (t9.twic) bits.push('TWIC');
          if (t9.team_driven) bits.push('team');
          specHost.appendChild(h('div', { style: 'border:1px solid rgba(74,222,128,.22);background:rgba(74,222,128,.05);border-radius:11px;padding:9px 12px;margin:2px 0 4px;font-size:.83rem;line-height:1.6' }, [
            h('div', { style: 'font-weight:800;color:var(--lbc-x-ok,#4ade80);margin-bottom:2px' }, 'Your dispatcher and brokers will see'),
            h('div', { style: 'color:var(--lbc-x-ink3,#94a3b8)' }, bits.length ? bits.join(' · ') : 'No capacity details on this truck yet — add them and you will match far more loads.'),
            bits.length ? null : h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:6px', onClick: () => { try { _closePT(); } catch (_) {} truckForm(t9); } }, 'Add them now'),
          ]));
          if (!t9.vin || String(t9.vin).length !== 17) {
            specHost.appendChild(h('div', { style: 'border:1px solid rgba(248,113,113,.35);background:rgba(248,113,113,.07);border-radius:11px;padding:9px 12px;font-size:.83rem;line-height:1.6;color:var(--lbc-x-danger,#fca5a5)' }, [
              'This truck has no valid VIN on file — it cannot be posted until it does. ',
              h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-left:6px', onClick: () => { try { _closePT(); } catch (_) {} truckForm(t9); } }, 'Add VIN'),
            ]));
            return;
          }
          // The certificate decides what we can dispatch, so say it before they post.
          try {
            const cv = await vinCoverage(t9.vin);
            if (cv && cv.state === 'not_covered') specHost.appendChild(h('div', { style: 'border:1px solid rgba(248,113,113,.35);background:rgba(248,113,113,.07);border-radius:11px;padding:9px 12px;font-size:.83rem;line-height:1.6;color:var(--lbc-x-danger,#fca5a5)' },
              'This truck is not listed on your certificate of insurance, so we cannot dispatch it. Ask your agent to add the VIN and upload the updated certificate — then post it.'));
            else if (cv && cv.state === 'coi_vins_pending') specHost.appendChild(h('div', { style: 'border:1px solid rgba(251,191,36,.35);background:rgba(251,191,36,.07);border-radius:11px;padding:9px 12px;font-size:.83rem;line-height:1.6;color:var(--lbc-x-gold,#fcd34d)' },
              'Your insurance is approved, but it does not list this truck\'s VIN yet. Upload your insurance ID card or vehicle schedule under Documents — this truck can be posted as soon as we match it.'));   // bl_comp_0545
            else if (cv && cv.state === 'no_coi') specHost.appendChild(h('div', { style: 'border:1px solid rgba(251,191,36,.35);background:rgba(251,191,36,.07);border-radius:11px;padding:9px 12px;font-size:.83rem;line-height:1.6;color:var(--lbc-x-gold,#fcd34d)' },
              'We do not have your certificate of insurance yet. You can post, but nothing can be dispatched until it is on file.'));
          } catch (_) {}
        };
        pick.addEventListener('change', paintSpec);

        const save = h('button', { class: 'cp-btn', onClick: async (ev) => {
          const pl = place.get(); const bh = kind.value === 'backhaul';
          if (!pick.value) { lbToast('Pick which truck you are posting.', 'urgent', 'Truck required'); pick.focus(); return; }
          if (!pl.state) { lbToast('Pick the state first, then the city.', 'urgent', 'Where is the truck?'); place.focusState(); return; }
          if (!pl.city) { lbToast('Pick the city (or choose "Other city" and type it).', 'urgent', 'City required'); return; }
          if (pl.zip && !/^\d{5}$/.test(pl.zip)) { lbToast('ZIP must be 5 digits — or leave it blank.', 'urgent', 'ZIP'); return; }
          if (!destPick.isValid() || (bh && !destPick.get())) { lbToast(bh ? 'Where do you want the backhaul to go? Pick a state or a city.' : 'Finish the destination, or choose Anywhere.', 'urgent', 'Destination'); return; }
          if (!from.value || !to.value) { lbToast(bh ? 'Enter the delivery date and how long you can wait for the reload.' : 'Enter the dates this truck is available — we never reuse an old window.', 'urgent', 'Dates needed'); (from.value ? to : from).focus(); return; }
          if (to.value < from.value) { lbToast('The end date cannot be before the start date.', 'urgent', 'Dates'); return; }
          if (to.value < new Date().toISOString().slice(0, 10)) { lbToast('That window has already passed — pick today or later.', 'urgent', 'Dates'); return; }
          const hosV = String(hos.value).trim();
          if (hosV !== '' && (isNaN(Number(hosV)) || Number(hosV) < 0 || Number(hosV) > 11)) {
            lbToast('Drive hours left must be between 0 and 11 — FMCSA caps driving at 11 hours after 10 off duty.', 'urgent', 'Hours look wrong'); hos.focus(); return;
          }
          const btn = ev.currentTarget; btn.disabled = true; btn.textContent = existing ? 'Saving…' : 'Posting…';
          const common = { truck_id: pick.value, radius_miles: rad.value || null,
            available_from: from.value, available_to: to.value,
            equipment: eq.value.split(',').map(x => x.trim()).filter(Boolean),
            min_rpm: rpm.value || null, notes: notes.value.trim() || null, auto_request: auto.checked };
          try {
            if (existing) {
              // ONE call — place, kind, destination, the fresh dates and every truck/rate field —
              // and it re-activates + re-confirms the post, so "Available" again IS this save.
              const r2 = await updateTruckPostingPlace(existing.id, Object.assign({
                origin_city: pl.city, origin_state: pl.state, origin_zip: pl.zip || null,
                post_kind: kind.value, dest_pref: destPick.get() || '' }, common));
              try { await setPostingHos(existing.id, hosV === '' ? null : Number(hosV), 'carrier'); } catch (_) {}
              draft9.clear(); fpDone('availability');
              _closePT();
              lbToast((r2 && r2.matches ? r2.matches + ' matching load(s) on the board right now.' : 'Posted for today — your dispatcher is working it again.'), 'ok',
                existing.status === 'paused' ? '🚛 Available again' : '🚛 Availability updated');
              afterPostRefresh();
              return;
            }
            const r = await postTruck(Object.assign({ origin: pl.text, origin_city: pl.city, origin_state: pl.state, origin_zip: pl.zip || null,
              post_kind: kind.value, dest_pref: destPick.get() || null }, common));
            // The posting engine does not take this field (see bl_avail_0329) — set it after.
            if (hosV !== '' && r && r.id) { try { await setPostingHos(r.id, Number(hosV), 'carrier'); } catch (_) {} }
            draft9.clear(); fpDone('availability');
            _closePT();
            lbToast((r.matches || 0) + ' matching load(s) on the board right now. Your dispatcher is working this post — it expires in 24h, confirm it again tomorrow.' + (r.geocoded === false ? ' (Pinpointing your location — a minute.)' : ''), 'ok', bh ? '🚛 Backhaul posted' : '🚛 Availability posted');
            afterPostRefresh();
          } catch (e) {
            btn.disabled = false; btn.textContent = existing ? (existing.status === 'paused' ? 'Post availability' : 'Save changes') : (bh ? 'Post backhaul' : 'Post availability');
            if (e && e.code === 'LB001') { lbToast('This truck is not on your certificate of insurance, so it cannot be posted for dispatch. Add the VIN to your policy schedule and upload the updated certificate — we verify it the same day.', 'urgent', 'Not on your insurance'); return; }
            if (e && e.code === 'LB002') { lbToast('This truck has no valid VIN on file. Add it under Fleet first — brokers check the VIN before they release a load.', 'urgent', 'VIN required'); return; }
            if (e && e.code === 'LB006') { lbToast(e.message || 'Upload your insurance ID card or vehicle schedule under Documents so we can match this truck\'s VIN.', 'urgent', 'VIN needed from your insurance'); return; }   // bl_comp_0545
            if (e && (e.code === 'LB003' || e.code === 'LB004')) { _closePT(); lbToast(e.message || 'Add your truck and driver under Fleet first.', 'urgent', 'Fleet needed'); setTimeout(() => goFleet(e.code === 'LB003' ? 'truck' : 'driver'), 900); return; }
            if (e && e.code === 'LB005') { lbToast('Pick which truck you are posting.', 'urgent', 'Truck required'); return; }
            lbToast((e && e.message) || 'Could not post.', 'urgent', 'Not posted');
          }
        } }, existing ? (existing.status === 'paused' ? 'Post availability' : 'Save changes') : 'Post availability');
        const reqNoteP9 = h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;font-size:.8rem;color:var(--lbc-x-ink3,#94a3b8)' }, 'Fields marked * are required — we will not post a truck a dispatcher cannot act on.');
        // Unfinished-post recovery. 60 minutes only: this form describes where the truck is
        // RIGHT NOW, and restoring an hours-old answer would quietly reintroduce exactly the
        // stale window bl_avail_0322 exists to prevent.
        const draftHost9 = h('div');
        const dkey9 = 'avail:' + (existing ? existing.id : 'new');
        const draft9 = attachDraft(dkey9, {
          kind: kind, truck: pick, radius: rad, from: from, to: to, eq: eq, rpm: rpm,
          hos: hos, notes: notes, auto: auto,
          place: { get: () => place.get(), set: (v) => { try { place.set(v); } catch (_) {} } },
          dest: { get: () => destPick.get(), set: (v) => { try { destPick.set(v); } catch (_) {} } },
        }, { ttlMinutes: 60 });
        fpWatch('availability', { kind: kind, truck: pick, radius: rad, from: from, to: to, eq: eq, rpm: rpm, hos: hos, notes: notes, auto: auto });
        const _closePT = openModal(existing ? (existing.status === 'paused' ? 'Available again — check and post' : 'Edit availability') : 'Post your availability', [
          reqNoteP9, draftHost9,
          preset ? h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;padding:9px 11px;border-radius:10px;background:rgba(8,131,247,.1);border:1px solid rgba(8,131,247,.35);font-size:.84rem;line-height:1.5' },
            '🔔 Filled in from your board filters. Pick the truck and the dates, then post. Every new load that fits this post reaches you in the app and by email.') : null,
          lbl('Situation'), kind,
          lbl('Which truck *'), pick, specHost,
          lblOrg, place.el,
          lbl('How far I will drive to pick up (miles)'), rad,
          lblDest, destPick.el,
          lblAvail, h('div', { class: 'cp-formrow2' }, [from, to]), dateHint,
          lbl('Equipment and floor rate'), eq, rpm,
          lbl('Drive hours left'), hos, hosNote,
          lbl('Notes'), notes,
          h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:10px;font-size:.88rem' }, [auto, 'Auto-request matching loads (broker still approves every booking)']),
          h('div', { class: 'cp-row-s', style: 'margin-top:10px;padding:8px 10px;border-radius:10px;background:rgba(252,83,5,.08);border:1px solid rgba(252,83,5,.25);font-size:.8rem;line-height:1.5;color:var(--lbc-x-ink2,#cbd5e1)' }, AVAIL_RULE),
          h('div', { style: 'height:8px' }), save]);
        paintKind();
        paintSpec();
        // Restore last, so paintSpec()'s truck defaults do not overwrite what they typed.
        setTimeout(() => {
          const m9 = draft9.restore();
          if (m9) { paintKind(); draftHost9.appendChild(draftBanner(m9, () => {
            draft9.clear(); try { _closePT(); } catch (_) {} openPostingForm(existing, kindPreset, preset);
          })); }
        }, 60);
  }
  // Always live, from the first render of the shell — no hook to wait for, nothing to clear.
  window.__lbOpenAvail = (kind9) => openPostingForm(null, kind9 || 'empty');

  async function loadLoads() {
    // \ud83d\udd12 LOCATION IS MANDATORY for the Load Board — real deadhead, geofenced check-ins,
    // anti-fraud. No GPS permission = the tab stays locked.
    // bl_perf_0415: the board used to wait up to 10 s for a GPS fix before drawing anything. Now it waits 1.2 s at
    // most; a fix that lands later still fills the deadhead badges in place (enrichDh9 re-runs, renderList repaints).
    let enrichDh9 = null;
    const geoP9 = new Promise((res9) => {
      if (!navigator.geolocation) return res9(null);
      navigator.geolocation.getCurrentPosition((p9) => res9(p9), () => res9(null), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    });
    const pos9 = await Promise.race([geoP9, new Promise((res9) => setTimeout(() => res9(undefined), 1200))]);
    if (pos9 === undefined) geoP9.then((p9) => { if (p9 && !window.__lbPos) { window.__lbPos = p9; try { if (enrichDh9) enrichDh9(); } catch (_) {} } });
    // \ud83d\udccd BOARD-FIRST: location is now OPTIONAL for BROWSING (soft banner below) and
    // REQUIRED at BOOKING time (see lbEnsurePos in the book flow) \u2014 anti-fraud stays intact:
    // no booking request leaves without live GPS, geofenced check-ins unchanged.
    window.__lbPos = pos9 || null;
    const gpsBanner = (pos9 || pos9 === undefined) ? null : h('div', { class: 'cp-card', style: 'border-left:4px solid #0883F7;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap' }, [
      h('div', { style: 'min-width:200px;flex:1' }, [
        h('div', { class: 'cp-row-t' }, '\ud83d\udccd Turn on location to see your real deadhead'),
        h('div', { class: 'cp-row-s' }, 'Browse freely \u2014 with location ON, every load shows true road miles from your truck to pickup. GPS is required when you book (it powers your detention pay proof).'),
      ]),
      h('button', { class: 'cp-btn cp-btn-sm', style: 'flex:none', onClick: () => loadLoads() }, 'Enable location'),
    ]);
    // Dispatch preferences drive matching — nudge (action tone) until they are set.
    (async () => {
      try {
        const dp = await getDispatchPrefs();
        if (dp && (dp.min_rpm || (dp.preferred_equipment && dp.preferred_equipment.length) || (dp.preferred_lanes && dp.preferred_lanes.length))) return;
        const tone = toneOf('action');
        const bn = h('div', { class: 'cp-card', style: 'border-left:4px solid ' + tone.c + ';background:' + tone.bg + ';display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, 'Set your dispatch preferences'), h('div', { class: 'cp-row-s' }, 'Minimum rate, equipment and lanes are required for best-match loads — the AI Pilot and your dispatcher match with these.')]),
          h('button', { class: 'cp-btn cp-btn-sm', onClick: () => go('account') }, 'Set now'),
        ]);
        if (content.firstChild) content.insertBefore(bn, content.firstChild); else content.appendChild(bn);
      } catch (_) {}
    })();
    showSkeleton(content, 'cards', 5);
    let __cap9 = null; try { __cap9 = await myCapacity(); } catch (_) {}
    const capNudge = (__cap9 && __cap9.at_capacity) ? h('div', { class: 'cp-card', style: 'border-left:4px solid #f59e0b;margin-bottom:12px' }, [
      h('div', { class: 'cp-row-t' }, '\ud83d\ude9a All your trucks are booked (' + __cap9.active_trips + '/' + __cap9.capacity + ')'),
      h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'You can book another load only when a truck frees up. Add another truck to book more loads at the same time \u2014 each truck runs its own load with its own driver.'),
      h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => go('fleet') }, '+ Add a truck to book more'),
    ]) : null;
    // DIRECT REQUESTS — loads a broker posted straight onto THIS carrier's profile (load_offers).
    // Broker side is already collected/approved; the carrier only has to accept before expiry.
    const reqHost = h('div');
    const availWrap = h('div');
    const tabBtn = (label) => h('button', { style: 'flex:1;border:0;border-radius:12px;padding:12px;font-weight:800;font-size:.92rem;cursor:pointer;font-family:Manrope,sans-serif;background:transparent;color:var(--lb-muted,#8ea2c3);transition:all .15s' }, label);
    const tbReq = tabBtn('\ud83d\udce8 Requests'), tbAv = tabBtn('\ud83c\udf10 Available loads');
    const tabsBar = h('div', { style: 'display:flex;gap:6px;background:var(--lbc-x-panel,rgba(255,255,255,.04));border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:14px;padding:5px;margin-bottom:12px' }, [tbReq, tbAv]);
    const setTab = (which) => {
      const on = 'background:#0883F7;color:#fff;box-shadow:0 4px 14px rgba(8,131,247,.35)';
      const off = 'background:transparent;color:var(--lb-muted,#8ea2c3);box-shadow:none';
      tbReq.style.cssText += ';' + (which === 'req' ? on : off);
      tbAv.style.cssText += ';' + (which === 'av' ? on : off);
      reqHost.style.display = which === 'req' ? '' : 'none';
      availWrap.style.display = which === 'av' ? '' : 'none';
    };
    tbReq.onclick = () => setTab('req'); tbAv.onclick = () => setTab('av');
    setTab('av');
    reqHost.appendChild(h('div', { class: 'cp-card' }, h('div', { class: 'cp-muted' }, 'Checking for direct requests\u2026')));
    (async () => {
      let offers = []; try { offers = await carrierOffers(50) || []; } catch (_) { offers = []; }
      offers = offers.filter(o => (o.status === 'sent' || o.status === 'viewed') && (!o.expiry_at || new Date(o.expiry_at) > new Date()));
      reqHost.innerHTML = '';
      tbReq.textContent = '\ud83d\udce8 Requests' + (offers.length ? ' (' + offers.length + ')' : '');
      if (!offers.length) {
        reqHost.appendChild(h('div', { class: 'cp-card' }, [h('div', { class: 'cp-row-t' }, 'No direct requests right now'), h('div', { class: 'cp-row-s' }, 'When a verified broker posts a load straight to your profile it lands here with an expiry timer. Browse Available loads meanwhile.')]));
        return;
      }
      setTab('req');
      const abRow2 = (color, letter, txt) => h('div', { style: 'display:flex;align-items:center;gap:9px;padding:2px 0' }, [
        h('span', { style: 'width:18px;height:18px;border-radius:50%;background:' + color + ';color:#ffffff;font-weight:900;font-size:10.5px;display:inline-flex;align-items:center;justify-content:center;flex:none' }, letter),
        h('span', { style: 'font-weight:700;font-size:.9rem' }, txt || '—'),
      ]);
      const cardR = h('div', { class: 'cp-card', style: 'border:1px solid rgba(252,83,5,.4);box-shadow:0 0 22px rgba(252,83,5,.08)' }, [
        h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px' }, [
          h('b', { style: 'font-size:1.02rem' }, '\ud83d\udce8 Requests for you'),
          h('span', { class: 'cp-pill', style: 'background:rgba(252,83,5,.14);color:var(--lbc-x-warn,#FC5305);font-weight:800' }, offers.length + ' direct from brokers'),
        ]),
        h('div', { class: 'cp-row-s', style: 'margin-bottom:10px' }, 'A verified broker posted these straight to your profile. Everything is already vetted on the broker side — you just accept before the timer runs out.'),
        h('div', null, offers.map(o => {
          const box = h('div', { style: 'border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:14px;padding:13px 14px;margin-bottom:10px' });
          const exp = o.expiry_at ? new Date(o.expiry_at).getTime() : null;
          const cd = h('b', { style: 'color:var(--lbc-x-warn,#FC5305);font-variant-numeric:tabular-nums;font-size:1.02rem' }, '\u2014');
          box.appendChild(h('div', { style: 'margin:2px 0 6px' }, h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'font-size:.72rem;padding:4px 11px', onClick: () => openBrokerPacketPreview() }, '\ud83c\udfe2 Broker packet \ud83d\udd12 \u2014 what you get once accepted')));
          box.appendChild(h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 6px' }, [
            (o.details && Array.isArray(o.details.stops) && o.details.stops.length) ? h('button', { class: 'cpx-chip', style: 'background:rgba(139,92,246,.16);color:var(--lbc-x-violet,#c4b5fd);font-weight:800;border:1px solid rgba(139,92,246,.35);cursor:pointer;font:inherit', title: 'Tap for the stop-by-stop route', onClick: (e9) => { e9.stopPropagation(); lbStopsModal9(o); } }, '\ud83d\udfe3 +' + o.details.stops.length + ' STOP' + (o.details.stops.length > 1 ? 'S' : '') + ' \u00b7 ' + o.details.stops.map((s9) => s9.city || '?').join(' \u2192 ') + ' \u203a') : null,
          (o.details && o.details.team_required) ? h('span', { class: 'cpx-chip', style: 'background:rgba(245,158,11,.18);color:var(--lbc-x-gold,#fbbf24);font-weight:800;border:1px solid rgba(245,158,11,.35)' }, '\u26a0 \ud83d\udc65 TEAM DRIVERS REQUIRED') : h('span', { class: 'cpx-chip', style: 'background:rgba(148,163,184,.12);color:var(--lbc-x-ink3,#94a3b8);font-weight:700' }, '\ud83d\udc64 Solo OK'),
            (o.details && o.details.driver_assist_required) ? h('span', { class: 'cpx-chip', style: 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24);font-weight:800' }, '\u26a0 DRIVER ASSIST REQUIRED') : null,
            o.hazmat ? h('span', { class: 'cpx-chip', style: 'background:rgba(239,68,68,.15);color:var(--lbc-x-danger,#f87171);font-weight:800' }, '\u2622 HAZMAT') : null,
            (o.details && o.details.temperature) ? h('span', { class: 'cpx-chip' }, '\u2744 ' + o.details.temperature + '\u00b0F') : null,
            ...lbFeasChips(o),
          ].filter(Boolean)));
          if (exp) {
            let _wc = false;
            const tick = () => {
              if (cd.isConnected) _wc = true;
              else { if (_wc) clearInterval(iv); return; }
              let d2 = Math.floor((exp - Date.now()) / 1000);
              if (d2 <= 0) { cd.textContent = 'expired'; cd.style.color = 'var(--lbc-x-danger,#f87171)'; clearInterval(iv); box.style.opacity = '.5'; return; }
              const mm = Math.floor(d2 / 60), ss = d2 % 60;
              cd.textContent = (mm >= 60 ? Math.floor(mm / 60) + 'h ' : '') + (mm % 60) + 'm ' + String(ss).padStart(2, '0') + 's';
              if (d2 < 300) cd.style.color = 'var(--lbc-x-danger,#f87171)';
            };
            const iv = setInterval(tick, 1000); tick();
          } else cd.textContent = 'no expiry';
          const acc = h('button', { style: 'flex:1;border:0;border-radius:12px;padding:12px;font-weight:900;font-size:.95rem;cursor:pointer;background:#FC5305;color:#ffffff;font-family:Manrope,sans-serif;box-shadow:0 0 14px rgba(252,83,5,.25)', onClick: async (ev) => {
            const _b = ev.currentTarget; _b.disabled = true; _b.textContent = 'Booking…';
            try {
              await offerRespond(o.id, 'accept');
              lbToast('Load booked — it is now in My Loads. Your pickup countdown has started.', 'success', 'Request accepted \u2713');
              go('trips');
            } catch (e) { _b.disabled = false; _b.textContent = 'Accept \u00b7 ' + money(o.offered_rate || 0); lbToast((e && e.message) || 'Could not accept.', 'urgent', 'Accept failed'); }
          } }, 'Accept \u00b7 ' + money(o.offered_rate || 0));
          const dec = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'flex:none', onClick: async (ev) => {
            const why = prompt('Decline this request — reason (goes to the broker):'); if (!why) return;
            ev.currentTarget.disabled = true;
            try { await offerRespond(o.id, 'decline', { reason: why }); box.remove(); lbToast('Request declined.', 'info', 'Declined'); }
            catch (e) { ev.currentTarget.disabled = false; lbToast((e && e.message) || 'Could not decline.', 'urgent', 'Failed'); }
          } }, 'Decline');
          const _gr = Number(o.offered_rate || o.load_rate || 0), _net2 = Math.round(_gr * 0.95 * 100) / 100;
          const fmtD = (d2) => d2 ? new Date(d2 + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null;
          const chip2 = (txt, urgent2) => txt ? h('span', { style: 'background:' + (urgent2 ? 'rgba(239,68,68,.15)' : 'rgba(8,131,247,.12)') + ';color:' + (urgent2 ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-link,#60A5FA)') + ';font-size:.74rem;font-weight:800;padding:5px 10px;border-radius:9px;white-space:nowrap' }, txt) : null;
          const dRow = (label2, val2) => val2 ? h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:3px 0' }, [h('span', { class: 'cp-row-s', style: 'flex:none' }, label2), h('span', { style: 'font-size:.85rem;font-weight:700;text-align:right' }, val2)]) : null;
          box.append(
            h('div', { style: 'display:flex;justify-content:space-between;gap:10px;align-items:flex-start' }, [
              h('div', { style: 'min-width:0' }, [
                h('div', { class: 'cp-row-s', style: 'font-weight:800;margin-bottom:4px' }, '\ud83c\udfe2 ' + (o.broker || 'Verified broker')),
                abRow2('#0883F7', 'A', (o.origin || '\u2014') + (fmtD(o.pickup_date) ? '  \u00b7 ' + fmtD(o.pickup_date) : '') + (o.pickup_time ? ' ' + o.pickup_time : '')),
                abRow2('#FC5305', 'B', (o.destination || '\u2014') + (fmtD(o.delivery_date) ? '  \u00b7 ' + fmtD(o.delivery_date) : '') + (o.delivery_time ? ' ' + o.delivery_time : '')),
              ]),
              h('div', { style: 'text-align:right;flex:none' }, [
                h('div', { style: 'font-size:1.35rem;font-weight:900' }, money(_gr)),
                o.rpm ? h('div', { class: 'cp-row-s', style: 'font-weight:700' }, '$' + Number(o.rpm).toFixed(2) + '/mi' + (o.miles ? ' \u00b7 ' + o.miles + ' mi' : '')) : null,
                h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:800' }, 'Net ' + money(_net2) + ' after 5%'),
              ].filter(Boolean)),
            ]),
            h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:9px 0 4px' }, [
              chip2(o.equipment), chip2(o.commodity), chip2(o.weight),
              o.deadhead != null ? chip2(o.deadhead + ' mi deadhead') : null,
              o.hazmat ? chip2('\u2622 HAZMAT', true) : null,
            ].filter(Boolean)),
            h('div', { style: 'margin:4px 0 6px' }, [
              dRow('Requirements', o.requirements),
              dRow('Load notes', o.notes),
              o.message ? h('div', { style: 'margin-top:7px;padding:9px 12px;border-radius:11px;background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.2);font-size:.84rem;font-weight:600;color:var(--lbc-x-link,#9fc3f5)' }, '\ud83d\udcac ' + o.message) : null,
            ].filter(Boolean)),
            (() => {
              // Your protections — the load's REAL accessorial rate card (detention, TONU, layover, lumper)
              const protHost = h('div', { style: 'margin:6px 0 4px' }, h('div', { class: 'cp-row-s' }, 'Loading rate card\u2026'));
              (async () => {
                let det2 = null; try { det2 = await carrierLoadDetail(o.load_id); } catch (_) {}
                const a2 = (det2 && det2.terms && det2.terms.accessorials) || {};
                const pr = (label2, val2) => h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:3px 0' }, [
                  h('span', { class: 'cp-row-s' }, label2),
                  h('span', { style: 'font-size:.84rem;font-weight:800;color:' + (val2 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-gold,#f59e0b)') }, val2 || 'not set \u2014 platform standard applies'),
                ]);
                mount(protHost, h('div', { style: 'border:1px solid rgba(74,222,128,.25);background:rgba(74,222,128,.05);border-radius:12px;padding:10px 13px' }, [
                  h('div', { style: 'font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--lbc-x-ok,#4ade80);margin-bottom:4px' }, '\ud83d\udee1 Your protections on this load'),
                  pr('Detention', a2.detention_per_hr ? ('$' + a2.detention_per_hr + '/hr after ' + (a2.detention_free_hours || 2) + 'h free') : null),
                  pr('TONU (truck ordered, not used)', a2.tonu ? ('$' + a2.tonu) : null),
                  pr('Layover', a2.layover_per_day ? ('$' + a2.layover_per_day + '/day') : null),
                  pr('Lumper', a2.lumper_policy || null),
                  h('div', { class: 'cp-row-s', style: 'margin-top:5px' }, 'All of these are auto-tracked from your GPS Arrive/Depart stamps \u2014 claims file themselves with proof.'),
                ]));
              })();
              return protHost;
            })(),
            h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'width:100%;margin:2px 0 8px', onClick: () => showLoadDetail(o.load_id) }, '\ud83d\udd0d View full load details \u2014 windows, stops, instructions, poster record'),
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin:2px 0 10px' }, [
              h('span', { class: 'cp-row-s', style: 'font-weight:800' }, '\u23f3 Expires in'), cd,
            ]),
            h('div', { style: 'display:flex;gap:8px' }, [acc, dec]),
            h('div', { class: 'cp-row-s', style: 'margin-top:8px;text-align:center' }, 'Accepting books this load instantly \u2014 rate confirmation and dispatch sheet are issued to your Documents automatically.'),
          );
          try { offerRespond(o.id, 'view').catch(() => {}); } catch (_) {}
          return box;
        })),
      ]);
      reqHost.appendChild(cardR);
    })();
    // Post-a-Truck: silent background scan picks up new matches for active postings.
    (async () => { try { await scanTruckMatches(); refreshUnread(); } catch (_) {} })();
    let postings = []; try { postings = await myTruckPostings(); } catch (_) { postings = []; }
    let _pk = null; try { _pk = await myOnboardingPacket(); } catch (_) {}
    const hazItems9 = (((_pk && _pk.items) || []).filter(x => /^hazmat/i.test(String(x.key || ''))));
    const hazVerified = hazItems9.length > 0 && hazItems9.every(x => ['verified', 'valid', 'approved'].indexOf(String(x.status || '').toLowerCase()) >= 0);
    // One form for both "post a truck" and "edit this posting". Until now the only
    // controls on an existing posting were pause and delete, so a carrier whose truck
    // was still sitting in the same place for another two days had exactly one way to
    // say so: post it again. That is how a single-truck carrier ended up with 18 rows.

    // 5 Sep 2026 — the availability status card sits above the postings list on the board too,
    // so the carrier reads the same "dispatcher working / paused" verdict here as on the Dashboard.
    const availHostL = h('div');
    const paintAvailL = async () => {
      let st9 = null; try { st9 = await myAvailabilityStatus(); } catch (_) { st9 = null; }
      if (!st9) { availHostL.innerHTML = ''; return; }
      renderAvailabilityCard(availHostL, { h, status: st9, variant: 'board', onboardingDone: onboardingDone(ov),
        onPost: (k9) => openPostingForm(null, k9),
        onReactivate: () => { const p9 = (postings || []).find(x9 => x9.status === 'paused'); if (p9) openPostingForm(p9); else openPostingForm(null, 'empty'); },
        onConfirm: async () => {
          const live9 = (postings || []).filter(p9 => p9.is_live && p9.status !== 'paused');
          if (!live9.length) { openPostingForm(null, 'empty'); return; }
          try { for (const p9 of live9) await confirmTruckPosting(p9.id); lbToast('Confirmed for today — your dispatcher is working it.', 'ok', '✓ Still available'); loadLoads(); }
          catch (e9) { lbToast((e9 && e9.message) || 'Could not confirm.', 'urgent', 'Not confirmed'); }
        } });
    };
    paintAvailL();
    // bl_disp_0555 — a carrier WITH a dispatcher and no fresh availability post of their own: warn = banner, enforce = the board is
    // empty (server side) and this card says why. One button → the quick post. Carriers without a dispatcher never see it.
    const gateHostL = h('div');
    const paintGateL = async () => {
      let g = null; try { g = await carrierAvailabilityGate(); } catch (_) { g = null; }
      if (!g || !g.assigned || g.fresh) { gateHostL.innerHTML = ''; return; }
      // bl_comm_0557 — no active truck yet: posting availability is impossible, so ask for the truck first.
      if (g.reason === 'no_trucks') {
        mount(gateHostL, h('div', { class: 'cp-card', style: 'margin-bottom:12px;border:1px solid #f59e0b;background:rgba(245,158,11,.08)' }, [
          h('div', { class: 'cp-row-t' }, [icon('truck', 15), ' Add your truck first']),
          h('div', { class: 'cp-row-s', style: 'margin:4px 0 10px' }, 'Your dispatcher works only trucks you have marked available, and there is no truck on your account yet. Add it once — then post its availability.'),
          h('button', { class: 'cp-btn', onClick: () => { try { location.hash = '#fleet/add-truck'; } catch (_) {} } }, '+ Add a truck'),
        ]));
        return;
      }
      const last =g.last_label === 'never' ? 'You have not posted availability yet' : 'Your last post was ' + g.last_label + ' — older than ' + (g.days || 7) + ' days';
      mount(gateHostL, h('div', { class: 'cp-card', style: 'margin-bottom:12px;border:1px solid ' + (g.blocked ? '#ef4444' : '#f59e0b') + ';background:' + (g.blocked ? 'rgba(239,68,68,.08)' : 'rgba(245,158,11,.08)') }, [
        h('div', { class: 'cp-row-t' }, [icon('truck', 15), g.blocked ? ' You can’t see loads until you post your availability' : ' Your dispatcher hunts loads by your availability — post today’s']),
        h('div', { class: 'cp-row-s', style: 'margin:4px 0 10px' }, last + '. Your dispatcher works only trucks you have marked available' + (g.blocked ? '; the board opens the moment you post.' : '.') + ' It takes 30 seconds.'),
        h('button', { class: 'cp-btn', onClick: () => openQuickPost('empty') }, '+ Post availability'),
      ]));
    };
    paintGateL();
    try { const k9 = sessionStorage.getItem('lb:avail:kind'); if (k9) { sessionStorage.removeItem('lb:avail:kind');
      if (k9 === '__reactivate__') { const p9 = (postings || []).find(x9 => x9.status === 'paused'); setTimeout(() => openPostingForm(p9 || null, p9 ? undefined : 'empty'), 300); }
      else setTimeout(() => openPostingForm(null, k9), 300); } } catch (_) {}
    // with nothing posted, the availability card above already asks for the post: one card, not two
    const truckCard = !(postings && postings.length) ? null : h('div', { class: 'cp-card', style: 'margin-bottom:12px', 'data-tour': 'loads-post' }, [
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, [icon('truck',15),' Post your availability']), h('div', { class: 'cp-row-s' }, 'Where is the truck today — empty, or booked and needing a backhaul? Post it daily; your dispatcher only works posted trucks.')]),
        h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, [
          h('button', { class: 'cp-btn cp-btn-sm', onClick: () => openQuickPost('empty') }, '+ Post availability'),   // bl_avail_0538
          h('button', { class: 'cp-btn cp-btn-sm ghost', title: 'Booked — tell us where you deliver and where you want the reload', onClick: () => openPostingForm(null, 'backhaul') }, 'Need a backhaul'),
        ]),
      ]),
      (postings && postings.length) ? h('div', { style: 'margin-top:10px' }, postings.map(p => {
        const mWrap = h('div');
        return h('div', null, [h('div', { class: 'cp-row', style: 'flex-wrap:wrap' }, [   // bl_ui_0411: on phones the action row wraps under the text instead of pushing 'Not available' out of the card
          h('div', { style: 'flex:1 1 220px;min-width:0' }, [
            h('div', { class: 'cp-row-t' }, [p.post_kind === 'backhaul' ? h('span', { class: 'cp-pill amber', style: 'margin-right:6px' }, 'BACKHAUL') : null, (p.post_kind === 'backhaul' ? 'Delivers ' : '') + p.origin + (p.dest_pref ? ' → ' + p.dest_pref : ' → anywhere')].filter(Boolean)),
            h('div', { class: 'cp-row-s' }, (p.unit_no ? 'Unit ' + p.unit_no + ' · ' : '') + (p.origin_zip ? 'ZIP ' + p.origin_zip + ' · ' : '') + String(p.from) + ' – ' + String(p.to) + ((p.equipment || []).length ? ' · ' + p.equipment.join('/') : '') + (p.min_rpm ? ' · min $' + p.min_rpm + '/mi' : '') + (p.auto_request ? ' · auto-request ON' : '') + (p.status === 'paused' ? ' · NOT AVAILABLE' : p.status === 'expired' ? ' · EXPIRED' : '')),
            // A posting past its end date is off the board even though nothing on screen
            // used to say so. Say it, and put the one-tap fix right next to it.
            (p.is_live === false && p.status !== 'paused')
              ? h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#fca5a5);font-weight:700;margin-top:2px' },
                  '\u26a0 Not on the board' + (p.days_ago ? ' — ended ' + p.days_ago + ' day' + (p.days_ago === 1 ? '' : 's') + ' ago' : '') + '. Extend it to go live again.')
              : (expiryLine(h, p) || (p.is_live ? h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ok,#4ade80);font-weight:700;margin-top:2px' }, '\u25cf Live on the board') : null)),
          ]),
          h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;max-width:100%;justify-content:flex-end' }, [
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
              if (mWrap.firstChild) { mWrap.innerHTML = ''; return; }
              mWrap.appendChild(h('div', { class: 'cp-muted' }, 'Loading matches…'));
              let ms; try { ms = await truckPostingMatches(p.id); } catch (_) { ms = []; }
              mWrap.innerHTML = '';
              if (!ms.length) { mWrap.appendChild(h('div', { class: 'cp-row-s', style: 'padding:6px 0' }, 'No matches yet — you will be notified.')); return; }
              ms.forEach(m => mWrap.appendChild(h('div', { class: 'cp-row' }, [
                h('div', null, [h('div', { class: 'cp-row-t' }, (m.origin || '—') + ' → ' + (m.destination || '—')),
                  h('div', { class: 'cp-row-s' }, money(m.rate) + (m.miles ? ' · ' + m.miles + ' mi' : '') + (m.pickup_date ? ' · PU ' + m.pickup_date : '') + (m.still_available ? '' : ' · no longer available'))]),
                m.requested ? h('span', { class: 'cp-pill amber' }, 'requested') : (m.still_available ? h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
                  ev.currentTarget.disabled = true; ev.currentTarget.textContent = '…';
                  try { const _ct2852 = ev.currentTarget; await requestBookLoad(m.load_id); _ct2852.replaceWith(h('span', { class: 'cp-pill amber' }, 'requested')); }
                  catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Request'; alert((e && e.message) || 'Could not request.'); }
                } }, 'Request') : h('span', { class: 'cp-pill gray' }, 'gone')),
              ])));
            } }, p.matches + ' matches'),
            (p.status !== 'paused' && !p.is_fresh) ? h('button', { class: 'cp-btn cp-btn-sm', title: p.status === 'expired' ? 'Repost this truck for today' : 'Confirm this truck is still available today', onClick: async (ev) => {
              const b = ev.currentTarget; b.disabled = true; b.textContent = '\u2026';
              try { await confirmTruckPosting(p.id); lbToast('Confirmed for today \u2014 your dispatcher is working it.', 'ok', '\u2713 Still available'); loadLoads(); }
              catch (e) { b.disabled = false; b.textContent = p.status === 'expired' ? 'Repost' : '\u2713 Today'; alert((e && e.message) || 'Failed'); }
            } }, p.status === 'expired' ? 'Repost' : '\u2713 Today') : null,
            h('button', { class: 'cp-btn cp-btn-sm ghost', title: 'Keep this truck on the board for 3 more days', onClick: async (ev) => {
              const b = ev.currentTarget; b.disabled = true; const was = b.textContent; b.textContent = '…';
              try { const r = await updateTruckPosting(p.id, 'extend', { days: 3 });
                lbToast((r && r.matches ? r.matches + ' matching load(s) on the board right now.' : 'Three more days added.'), 'ok', '🚛 Still available');
                loadLoads();
              } catch (e) { b.disabled = false; b.textContent = was; alert((e && e.message) || 'Failed'); }
            } }, '+3 days'),
            h('button', { class: 'cp-btn cp-btn-sm ghost', title: 'Edit this posting', onClick: () => openPostingForm(p) }, '✎'),
            // Owner rule (5 Sep 2026): an explicit availability switch, not a cryptic pause icon.
            // OFF keeps every value; turning it back ON reopens the whole card (dates blank) so the
            // carrier restates today's window before the truck goes back in front of a dispatcher.
            p.status === 'paused'
              ? h('button', { class: 'cp-btn cp-btn-sm', title: 'Put this truck back on the board', onClick: () => openPostingForm(p) }, 'Available')
              : h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'color:var(--lbc-x-gold,#fbbf24);border-color:rgba(251,191,36,.45)', title: 'Take this truck off the board — your dispatcher stops on it', onClick: async (ev) => {
                  const b = ev.currentTarget; b.disabled = true; const was = b.textContent; b.textContent = '…';
                  try { await setTruckPostingAvailable(p.id, false); lbToast('Truck is off the board. Your dispatcher has stopped on it — tap Available when it frees up.', 'ok', 'Not available'); loadLoads(); }
                  catch (e) { b.disabled = false; b.textContent = was; alert((e && e.message) || 'Failed'); }
                } }, 'Not available'),
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => { if (!confirm('Delete this truck posting?')) return; try { await updateTruckPosting(p.id, 'delete'); loadLoads(); } catch (e) { alert((e && e.message) || 'Failed'); } } }, '✕'),
          ]),
        ]), mWrap]);
      })) : null,
    ].filter(Boolean));
    // Board audit #2 (bl_board_0458): the server pages 50 at a time; "Load more" asks for the next page.
    const LB_PAGE9 = 50;
    let rows; try { rows = await pocketAvailableLoads(LB_PAGE9, 0); } catch (e) { rows = []; }
    rows = rows || [];
    let _lbOff9 = rows.length, _lbMore9 = rows.length >= LB_PAGE9;
    // \ud83d\udccd REAL deadhead: one OSRM table call (live GPS \u2192 every pickup pin, road miles)
    window.__lbDh = window.__lbDh || {};
    enrichDh9 = async (onlyNew9) => {
      const p9 = window.__lbPos; if (!p9 || !rows.length) return;
      const pts9 = rows.filter(r9 => r9.pickup_lat != null && r9.pickup_lng != null && !(onlyNew9 && window.__lbDh[r9.id] != null)).slice(0, 45);
      if (!pts9.length) return;
      // Road miles via OSRM; if OSRM has no route (e.g. testing from another continent) or is
      // unreachable, fall back to straight-line x1.2 so the deadhead badge always shows something.
      let ds9 = null;
      try {
        const coords9 = p9.coords.longitude + ',' + p9.coords.latitude + ';' + pts9.map(r9 => r9.pickup_lng + ',' + r9.pickup_lat).join(';');
        const j9 = await (await geoFetch('https://router.project-osrm.org/table/v1/driving/' + coords9 + '?sources=0&annotations=distance')).json();
        ds9 = j9 && j9.distances && j9.distances[0];
      } catch (_) {}
      let any9 = false;
      pts9.forEach((r9, i9) => {
        let mi9 = (ds9 && ds9[i9 + 1] != null) ? Math.round(ds9[i9 + 1] / 1609.34) : null;
        if (mi9 == null) mi9 = Math.round(havMi(p9.coords.latitude, p9.coords.longitude, r9.pickup_lat, r9.pickup_lng) * 1.2);
        if (mi9 != null) { window.__lbDh[r9.id] = mi9; any9 = true; }
      });
      if (any9 && typeof renderList === 'function') renderList();
    };
    enrichDh9();
    // Advanced filters (client-side, instant — DAT-style)
    const fOrigin = h('input', { class: 'cp-in', placeholder: 'Origin (city, ST or ZIP)', style: 'margin:0' });
    const fDest = h('input', { class: 'cp-in', placeholder: 'Destination', style: 'margin:0' });
    // Board audit #3 (DAT parity): "within N mi of <place>" for origin and destination; 'Exact text'
    // keeps the old substring match. Straight-line miles, like DAT's DH-O/DH-D. The typed place
    // resolves offline (usGeo city table) first, then Photon. A load's pickup uses its board pin
    // (rounded to ~7 mi by bl_stops_0090) or else its origin city; the drop uses its delivery
    // pin (bl_board_0458, rounded like the pickup) or else its destination city. Unknown locations
    // are hidden while a radius is on, and the hint line says how many.
    const radSel9 = (t9) => h('select', { class: 'cp-in', title: t9, style: 'margin:0;max-width:125px' }, [['', 'Exact text'], ['25', 'Within 25 mi'], ['50', 'Within 50 mi'], ['100', 'Within 100 mi'], ['150', 'Within 150 mi'], ['250', 'Within 250 mi']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
    const fORad = radSel9('Search around the origin'), fDRad = radSel9('Search around the destination');
    const fRadHint = h('div', { class: 'cp-muted', style: 'flex-basis:100%;font-size:.8rem;display:none' });
    const _pt9 = {}; let _ptT9 = 0; // place text -> [lat,lng] | null | 'wait'
    const placePt9 = (raw9) => {
      const t9 = String(raw9 || '').trim(); const k9 = t9.toLowerCase().replace(/\s+/g, ' ');
      if (!k9) return null;
      if (k9 in _pt9) return _pt9[k9];
      const c9 = t9.replace(/\s+\d{5}(-\d{4})?$/, '').trim(); // "Dallas, TX 75201" -> "Dallas, TX"
      const g9 = !isStateFallback(c9) && geo(c9);
      if (g9) return (_pt9[k9] = g9);
      _pt9[k9] = 'wait';
      geocodePlace(t9).then((p9) => { _pt9[k9] = p9 ? [p9.lat, p9.lng] : null; clearTimeout(_ptT9); _ptT9 = setTimeout(() => renderList(), 120); });
      return 'wait';
    };
    const radCtr9 = (inp9, sel9) => { const r9 = Number(sel9.value) || 0, t9 = inp9.value.trim(); return (r9 && t9) ? { t: t9, r: r9, c: placePt9(t9) } : null; };
    const pinPt9 = (la9, ln9) => (la9 != null && ln9 != null && isFinite(la9) && isFinite(ln9)) ? [Number(la9), Number(ln9)] : null;
    let _radMiss9 = new Set(), _radWait9 = new Set();
    const inRad9 = (C9, p9, id9) => {
      if (p9 === 'wait') { _radWait9.add(id9); return false; }
      if (!p9) { _radMiss9.add(id9); return false; }
      return havMi(C9.c[0], C9.c[1], p9[0], p9[1]) <= C9.r;
    };
    const radHint9 = (oC9, dC9) => {
      const bits9 = [[oC9, 'Pickup'], [dC9, 'Drop']].filter(([c9]) => c9).map(([c9, n9]) => c9.c === 'wait' ? 'Finding \u201c' + c9.t + '\u201d\u2026'
        : !c9.c ? '\u201c' + c9.t + '\u201d not found \u2014 matching the text instead'
        : n9 + ' within ' + c9.r + ' mi of ' + c9.t);
      if (_radWait9.size) bits9.push('locating ' + _radWait9.size + ' load' + (_radWait9.size === 1 ? '' : 's') + '\u2026');
      if (_radMiss9.size) bits9.push(_radMiss9.size + ' load' + (_radMiss9.size === 1 ? '' : 's') + ' with no known location hidden');
      fRadHint.textContent = bits9.length ? '\ud83d\udccd ' + bits9.join(' \u00b7 ') + ' (straight-line)' : '';
      fRadHint.style.display = bits9.length ? 'block' : 'none';
    };
    const fEq = h('input', { class: 'cp-in', placeholder: 'Equipment', style: 'margin:0' });
    // Board audit #7: trailer length (DAT's Length). A load that posted "48 ft or longer" shows for a 48 or 53.
    const fLen = h('select', { class: 'cp-in', title: 'Hide loads that need a longer trailer than yours. Loads with no length posted always show.', style: 'margin:0;max-width:150px' }, [['', 'Trailer: any'], ['53', 'My trailer 53 ft'], ['48', 'My trailer 48 ft'], ['40', 'My trailer 40 ft'], ['35', 'My trailer 35 ft'], ['30', 'My trailer 30 ft'], ['26', 'My truck 26 ft'], ['24', 'My truck 24 ft'], ['20', 'My truck 20 ft'], ['16', 'My truck 16 ft'], ['14', 'My van 14 ft'], ['12', 'My van 12 ft'], ['10', 'My van 10 ft']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
    const fRpm = h('input', { class: 'cp-in', type: 'number', step: '0.05', placeholder: 'Min $/mi', style: 'margin:0;max-width:110px' });
    const fRate = h('input', { class: 'cp-in', type: 'number', placeholder: 'Min $', style: 'margin:0;max-width:110px' });
    const fSize = h('select', { class: 'cp-in', style: 'margin:0;max-width:150px' }, [['', 'Size: all'], ['full', 'Full (FTL)'], ['partial', 'Partial (LTL)']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
    // DAT/Relay parity (board audit 2026-09-26): the board had no sort at all. Direct offers to this
    // carrier stay pinned on top in every sort (they are time-limited); 'Newest' is the server order.
    const fSort = h('select', { class: 'cp-in', title: 'Sort the board', style: 'margin:0;max-width:170px' }, [['newest', 'Sort: newest'], ['rate', 'Highest pay'], ['rpm', 'Highest $/mi'], ['deadhead', 'Shortest deadhead'], ['pickup', 'Earliest pickup']].map(([v9, l9]) => h('option', { value: v9 }, l9)));
    try { const s9 = localStorage.getItem('lb_lb_sort'); if (s9) fSort.value = s9; if (!fSort.value) fSort.value = 'newest'; } catch (_) {}
    fSort.addEventListener('change', () => { try { localStorage.setItem('lb_lb_sort', fSort.value); } catch (_) {} renderList(); });
    const sortRows = (list) => {
      const k9 = fSort.value || 'newest';
      const num9 = (v9) => (v9 == null || v9 === '' || !isFinite(Number(v9))) ? null : Number(v9);
      const dh9 = (l) => num9(window.__lbDh && window.__lbDh[l.id] != null ? window.__lbDh[l.id] : l.deadhead);
      const rpm9 = (l) => num9(l.rpm) != null ? num9(l.rpm) : (num9(l.rate) && num9(l.miles) ? Number(l.rate) / Number(l.miles) : null);
      const key9 = k9 === 'newest' ? (l) => { const t9 = Date.parse(l.posted_at || ''); return isFinite(t9) ? t9 : null; } : k9 === 'rate' ? (l) => num9(l.rate) : k9 === 'rpm' ? rpm9 : k9 === 'deadhead' ? dh9 : k9 === 'pickup' ? (l) => (l.pickup_date ? Date.parse(l.pickup_date) : null) : null;
      const asc9 = k9 === 'deadhead' || k9 === 'pickup';
      return list.map((l, i) => ({ l, i })).sort((x, y) => {
        const p9 = (lbDispPost(y.l) ? 1 : 0) - (lbDispPost(x.l) ? 1 : 0);   // bl_disp_0549: your dispatcher's posts always lead
        if (p9) return p9;
        const d9 = (y.l.direct_to_you ? 1 : 0) - (x.l.direct_to_you ? 1 : 0);
        if (d9 || !key9) return d9 || x.i - y.i;
        const a9 = key9(x.l), b9 = key9(y.l);
        if (a9 == null || b9 == null) return (a9 == null) - (b9 == null) || x.i - y.i; // unknowns sink
        return (asc9 ? a9 - b9 : b9 - a9) || x.i - y.i;
      }).map((z) => z.l);
    };
    // 2026-08 audit + owner request: multi-leg TRIP BUILDER — chain 2 loads into one tour.
    function lbTripBuilder9(list9) {
      const L9 = (list9 || []).filter(l9 => l9 && l9.rate && l9.origin && l9.destination && !lbExpired(l9));
      const combos9 = [];
      for (const A9 of L9) {
        for (const B9 of L9) {
          if (A9.id === B9.id) continue;
          const stA9 = _lbSt(A9.destination), stB9 = _lbSt(B9.origin);
          if (!stA9 || !stB9 || stA9 !== stB9) continue;
          let dh9 = null;
          if (A9.delivery_lat != null && A9.delivery_lng != null && B9.pickup_lat != null && B9.pickup_lng != null) {
            dh9 = Math.round(havMi(Number(A9.delivery_lat), Number(A9.delivery_lng), Number(B9.pickup_lat), Number(B9.pickup_lng)) * 1.2);
            if (dh9 > 200) continue;
          }
          if (A9.delivery_date && B9.pickup_date && String(B9.pickup_date) < String(A9.delivery_date)) continue;
          const rate9 = Number(A9.rate || 0) + Number(B9.rate || 0);
          const mi9 = Number(A9.miles || 0) + Number(B9.miles || 0) + (dh9 == null ? 60 : dh9);
          combos9.push({ a: A9, b: B9, dh: dh9, rate: rate9, mi: mi9, rpm: mi9 > 0 ? rate9 / mi9 : 0 });
        }
      }
      combos9.sort((x9, y9) => y9.rate - x9.rate);
      const top9 = combos9.slice(0, 6);
      openModal('🔗 Trip Builder — 2-leg tours', [
        h('div', { class: 'cp-row-s', style: 'margin-bottom:10px' }, 'Loads on the board chained into round-style tours: leg 2 starts in the state where leg 1 delivers. Ranked by total revenue — book each leg normally.'),
        top9.length ? h('div', null, top9.map(c9 => h('div', { style: 'border:1px solid rgba(148,163,184,.25);border-radius:14px;padding:12px 14px;margin-bottom:10px' }, [
          h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline' }, [
            h('b', { style: 'font-size:.95rem' }, (c9.a.origin || '') + ' → ' + (c9.a.destination || '') + '  ⇒  ' + (c9.b.origin || '') + ' → ' + (c9.b.destination || '')),
            h('b', { style: 'color:var(--lbc-x-ok,#4ade80);font-size:1.05rem' }, money(c9.rate)),
          ]),
          h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, [
            Math.round(c9.mi).toLocaleString() + ' total mi',
            '$' + c9.rpm.toFixed(2) + '/mi combined',
            c9.dh != null ? c9.dh + ' mi connect deadhead' : 'same-state reload',
            c9.a.pickup_date ? 'PU ' + c9.a.pickup_date : null,
          ].filter(Boolean).join(' · ')),
          h('div', { style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' }, [
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => showLoadDetail(c9.a.id) }, 'Leg 1 details'),
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => showLoadDetail(c9.b.id) }, 'Leg 2 details'),
          ]),
        ]))) : h('div', { class: 'cp-muted', style: 'padding:14px 0' }, 'No chainable pairs on the current board — more loads unlock tours automatically. Try widening your filters.'),
      ].filter(Boolean));
    }
    const tbBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', title: 'Chain two loads into one revenue-ranked tour', onClick: () => lbTripBuilder9(rows || []) }, '🔗 Trip Builder');
    // bl_board_0459: the filters become a truck posting, and truck postings are what alert carriers
    // (app + email) on each new matching load. Only 'City, ST' / 'ST' text carries over as a place.
    const alertBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', title: 'Get an app + email alert when a new load like this is posted', onClick: () => {
      const cityRe9 = /^[^,]+,\s*[A-Za-z]{2}$/, o9 = fOrigin.value.trim(), d9 = fDest.value.trim();
      openPostingForm(null, 'empty', {
        origin: cityRe9.test(o9) ? o9 : '',
        radius: fORad.value || '',
        dest: cityRe9.test(d9) || /^[A-Za-z]{2}$/.test(d9) ? d9 : '',
        equipment: fEq.value.trim(),
        min_rpm: fRpm.value || '',
      });
    } }, '🔔 Alert me');
    let _favOnly = false;
    const favBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', title: 'Show only loads you saved with the star', onClick: (e9) => { _favOnly = !_favOnly; e9.currentTarget.style.color = _favOnly ? 'var(--lbc-x-gold,#f59e0b)' : ''; e9.currentTarget.style.borderColor = _favOnly ? 'var(--lbc-x-gold,#f59e0b)' : ''; renderList(); } }, '★ Saved');
    // bl_disp_0549: "From my dispatcher" chip — only shown when the board has at least one dispatcher-posted load
    let _dispOnly = false;
    const dispN9 = rows.filter(lbDispPost).length;
    const dispBtn = dispN9 ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'color:var(--lbc-x-warn,#FC5305);border-color:rgba(252,83,5,.6);font-weight:800', title: 'Loads your dispatcher found and posted for you', onClick: (e9) => { _dispOnly = !_dispOnly; e9.currentTarget.style.background = _dispOnly ? 'rgba(252,83,5,.18)' : ''; renderList(); } }, '📋 From my dispatcher (' + dispN9 + ')') : null;
    const applyFilters = (list) => { const oC9 = radCtr9(fOrigin, fORad), dC9 = radCtr9(fDest, fDRad); _radMiss9 = new Set(); _radWait9 = new Set();
      const oR9 = oC9 && Array.isArray(oC9.c) ? oC9 : null, dR9 = dC9 && Array.isArray(dC9.c) ? dC9 : null; // 'wait' / not found -> text match
      const out9 = (list || []).filter(l => {
      const okO = oR9 ? inRad9(oR9, pinPt9(l.pickup_lat, l.pickup_lng) || placePt9(l.origin), l.id) : (!fOrigin.value.trim() || String(l.origin || '').toLowerCase().includes(fOrigin.value.trim().toLowerCase()));
      const okD = dR9 ? inRad9(dR9, pinPt9(l.delivery_lat, l.delivery_lng) || placePt9(l.destination), l.id) : (!fDest.value.trim() || String(l.destination || '').toLowerCase().includes(fDest.value.trim().toLowerCase()));
      const eqQ9 = fEq.value.trim().toLowerCase();
      const okE = !eqQ9 || [l.equipment].concat(lbAltEq(l)).some((e9) => String(e9 || '').toLowerCase().includes(eqQ9));
      // "My trailer": hide loads that need a longer trailer; loads with no posted length stay (most loads)
      const okL = !fLen.value || !lbTrailerFt(l) || lbTrailerFt(l) <= Number(fLen.value);
      const okR = !fRpm.value || (l.rate && Number(l.miles) > 0 && (Number(l.rate) / Number(l.miles)) >= Number(fRpm.value));
      const okM = !fRate.value || Number(l.rate || 0) >= Number(fRate.value);
      const sz = String(((l.details || {}).load_size) || '').toLowerCase();
      const okS = !fSize.value || (fSize.value === 'partial' ? /partial|ltl/.test(sz) : (!!sz && !/partial|ltl/.test(sz)));
      const okF = !_favOnly || _lbFavs().has(String(l.id));
      return okF && okO && okD && okE && okL && okR && okM && okS;
    }); radHint9(oC9, dC9); return out9; };
    // Collapsed by default — tap "Filters" to open (inDrive pattern)
    const fBody = h('div', { style: 'display:none;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px' },
      [fOrigin, fORad, fDest, fDRad, fEq, fLen, fSize, fRpm, fRate, h('button', { class: 'cp-btn cp-btn-sm', onClick: () => renderList() }, 'Apply'),
       h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { fOrigin.value = fDest.value = fEq.value = fRpm.value = fRate.value = ''; fSize.value = fORad.value = fDRad.value = fLen.value = ''; try { localStorage.removeItem('lb_lb_filters'); } catch (_) {} renderList(); fCount(); } }, 'Clear'), fRadHint]);
    const fChip = h('span', { class: 'cpx-chip', style: 'display:none' }, '');
    const fCount = () => { const n = [fOrigin, fDest, fEq, fLen, fRpm, fRate, fSize].filter(x => (x.value || '').trim()).length; fChip.style.display = n ? 'inline-block' : 'none'; fChip.textContent = n + ' active'; };
    [fOrigin, fDest, fEq, fRpm, fRate].forEach(x => x.addEventListener('input', fCount)); [fSize, fLen].forEach((x9) => x9.addEventListener('change', () => { fCount(); renderList(); }));
    const fToggle = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { const open = fBody.style.display !== 'none'; fBody.style.display = open ? 'none' : 'flex'; fToggle.firstChild.textContent = open ? '⚙ Filters ▾' : '⚙ Filters ▴'; } }, [h('span', null, '⚙ Filters ▾'), fChip]);
    const filterBar = h('div', { class: 'cp-card', style: 'margin-bottom:12px;padding:10px 14px', 'data-tour': 'loads-filters' }, [
      h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [fToggle, favBtn, dispBtn, tbBtn, alertBtn, fSort].filter(Boolean)),
      fBody,
    ]);
    [fOrigin, fDest, fEq, fRpm, fRate].forEach(inp => { inp.onkeydown = (e) => { if (e.key === 'Enter') renderList(); }; });
    // Smart defaults (2026-08 audit): filters remember themselves across visits.
    const _fSave = () => { try { localStorage.setItem('lb_lb_filters', JSON.stringify({ o: fOrigin.value, d: fDest.value, e: fEq.value, r: fRpm.value, m: fRate.value, s: fSize.value, or: fORad.value, dr: fDRad.value, tl: fLen.value })); } catch (_) {} };
    [fOrigin, fDest, fEq, fRpm, fRate].forEach(x9 => x9.addEventListener('input', _fSave)); [fSize, fORad, fDRad, fLen].forEach(x9 => x9.addEventListener('change', _fSave));
    [fORad, fDRad].forEach(x9 => x9.addEventListener('change', () => renderList()));
    try { const _fs9 = JSON.parse(localStorage.getItem('lb_lb_filters') || 'null'); if (_fs9 && [_fs9.o, _fs9.d, _fs9.e, _fs9.r, _fs9.m, _fs9.s, _fs9.tl].some(x9 => x9)) { fOrigin.value = _fs9.o || ''; fDest.value = _fs9.d || ''; fEq.value = _fs9.e || ''; fRpm.value = _fs9.r || ''; fRate.value = _fs9.m || ''; fSize.value = _fs9.s || ''; fORad.value = _fs9.or || ''; fDRad.value = _fs9.dr || ''; fLen.value = _fs9.tl || ''; fCount(); fBody.style.display = 'flex'; fToggle.firstChild.textContent = '⚙ Filters ▴'; } } catch (_) {}
    let renderList = () => {};
    const bestCard = null; // AI Pilot removed — its deadhead/score estimates were unreliable

    let setupBanner = null;
    try {
      const dp0 = await getDispatchPrefs();
      const prefsOk = !!(dp0 && dp0.min_rpm && (dp0.preferred_equipment || []).length && (dp0.preferred_lanes || []).length && dp0.home_base);
      let fleetOk = true;
      try { const fm0 = await fleetMaintenance(); const tr0 = (fm0 && (fm0.trucks || fm0.rows)) || fm0 || []; fleetOk = Array.isArray(tr0) ? tr0.length > 0 : true;
        window.__fleetEq = Array.isArray(tr0) ? tr0.map(t0 => String(t0.equipment || '').trim().toLowerCase()).filter(Boolean) : [];
      } catch (_) {}
      let compOk = true;
      try { const ah0 = await accountHealth(); compOk = !((ah0.deductions || []).some(x => /mandatory compliance/i.test(x.label || ''))); } catch (_) {}
      if (!prefsOk || !compOk || !fleetOk) {
        // a checklist, not a warning: what is done, what is next and why each step matters; one button — the next step
        const steps9 = [
          { ok: prefsOk, ic: 'cog', t: 'Dispatch preferences', s: 'Minimum rate, equipment, lanes and home base — so you only get loads you would take.' },
          { ok: compOk, ic: 'shield', t: 'Compliance documents', s: 'Authority, insurance and required documents, verified — brokers only book verified carriers.' },
          { ok: fleetOk, ic: 'truck', t: 'Truck and driver', s: 'One truck and one driver with a current license and medical, under Fleet — offers go only to a bookable fleet.' },
        ];
        const done9 = steps9.filter(x9 => x9.ok).length, next9 = steps9.find(x9 => !x9.ok);
        const G9 = 'var(--lbc-x-ok,#16a34a)', A9 = '#d97706';
        const cta9 = !prefsOk ? ['Complete account setup', 'account'] : !compOk ? ['Finish onboarding', 'onboarding'] : null;
        setupBanner = h('div', { class: 'cp-card', style: 'margin-bottom:12px' }, [
          h('div', { style: 'font-weight:800;font-size:.7rem;letter-spacing:.06em;color:' + A9 }, 'SETUP · ' + done9 + ' OF ' + steps9.length + ' DONE'),
          h('div', { class: 'cp-row-t', style: 'font-size:1.05rem;margin-top:4px' }, 'Finish setup to start booking loads'),
          h('div', { style: 'display:flex;gap:5px;margin:10px 0 4px' }, steps9.map(x9 => h('div', { style: 'flex:1;height:4px;border-radius:2px;background:' + (x9.ok ? G9 : 'rgba(128,140,160,.25)') }))),
          ...steps9.map((x9, i9) => h('div', { style: 'display:flex;align-items:flex-start;gap:12px;padding:11px 0;' + (i9 ? 'border-top:1px solid var(--lbc-x-line,rgba(128,140,160,.2))' : '') }, [
            h('div', { style: 'flex:none;width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:' + (x9.ok ? G9 : A9) + ';background:' + (x9.ok ? 'rgba(22,163,74,.14)' : 'rgba(217,119,6,.14)') }, [icon(x9.ok ? 'check' : x9.ic, 17)]),
            h('div', { style: 'flex:1;min-width:0' }, [
              h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
                h('span', { style: 'font-weight:700;font-size:.88rem' }, x9.t),
                x9.ok ? h('span', { style: 'font-weight:800;font-size:.65rem;letter-spacing:.04em;color:' + G9 }, 'DONE')
                  : x9 === next9 ? h('span', { style: 'font-weight:800;font-size:.65rem;letter-spacing:.04em;border-radius:99px;padding:2px 8px;color:' + A9 + ';background:rgba(217,119,6,.14)' }, 'NEXT') : null,
              ].filter(Boolean)),
              x9.ok ? null : h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, x9.s),
            ].filter(Boolean)),
          ])),
          cta9 ? h('button', { class: 'cp-btn', style: 'width:100%;margin-top:6px', onClick: () => go(cta9[1]) }, cta9[0] + '  →') : null,
        ].filter(Boolean));
      }
    } catch (_) {}
    if (!rows || !rows.length) { mount(availWrap, h('div', null, [gateHostL, availHostL, truckCard, setupBanner, bestCard, (function () {
      const dp9 = _dp || {};
      const prefsSet9 = !!(dp9.min_rpm || (dp9.preferred_equipment || []).length || (dp9.preferred_lanes || []).length);
      return h('div', { class: 'cp-card', style: 'text-align:center;padding:34px 22px', 'data-tour': 'loads-empty' }, [
        h('div', { style: 'font-size:46px;line-height:1' }, '\ud83d\udef0'),
        h('div', { class: 'cp-row-t', style: 'font-size:1.15rem;margin:12px 0 6px' }, 'Your dispatcher is out hunting freight for you'),
        h('div', { class: 'cp-muted', style: 'max-width:540px;margin:0 auto;line-height:1.7' }, 'LoadBoot is not a wall of 10,000 stale reposts \u2014 every load that appears here is real, verified, and gone the second it books. Freight lands from broker partners and direct shippers; the moment one matches your lanes and equipment you get an instant alert.'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:16px' }, [
          h('button', { class: 'cp-btn cp-btn-sm', onClick: () => go('account') }, prefsSet9 ? '\ud83c\udfaf Tune your lanes & rate' : '\ud83c\udfaf Tell us your lanes & rate'),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => go('rates') }, '\ud83d\udcc8 Market rates'),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => go('fleet') }, '\ud83d\ude9b Add your truck'),
        ]),
        h('div', { class: 'cp-row-s', style: 'margin-top:14px;color:var(--lbc-x-ink3,#94a3b8)' }, '\u2b06 Post your truck above \u2014 matching loads auto-alert you, and your dispatcher sees exactly where you free up next.'),
      ]);
    })()].filter(Boolean))); mount(content, h('div', null, [gpsBanner, capNudge, tabsBar, reqHost, availWrap].filter(Boolean))); return; }
    renderList = () => {
      const shown = sortRows(applyFilters(rows)).filter((l) => !_dispOnly || lbDispPost(l));
      const grid = document.getElementById('cp-loadgrid-host');
      if (grid) { grid.innerHTML = ''; shown.forEach(l => grid.appendChild(loadCard(l))); if (!shown.length) grid.appendChild(h('div', { class: 'cp-muted' }, 'No loads match your filters.')); }
    };
    // \ud83d\udd12 GPS gate moved from browse-time to BOOK-time: a booking request never leaves
    // without a live position \u2014 asks for permission right here if the carrier skipped it.
    async function lbEnsurePos() {
      if (window.__lbPos) return true;
      const p9b = await new Promise((res9) => {
        if (!navigator.geolocation) return res9(null);
        navigator.geolocation.getCurrentPosition((p9) => res9(p9), () => res9(null), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
      });
      if (p9b) { window.__lbPos = p9b; try { loadLoads(); } catch (_) {} return true; }
      openModal('\ud83d\udccd Location required to book', [
        h('div', { style: 'text-align:center;padding:6px 0' }, [
          h('div', { style: 'font-size:44px;line-height:1' }, '\ud83d\udccd'),
          h('div', { class: 'cp-row-t', style: 'margin:10px 0 6px;font-size:1.05rem' }, 'Turn on location to send a booking request'),
          h('div', { class: 'cp-row-s', style: 'max-width:340px;margin:0 auto' }, 'Brokers see your live deadhead with every request, and your GPS arrive/depart stamps are the proof that gets detention PAID. Blocked it by mistake? Tap the \ud83d\udd12/\u24d8 icon in the address bar \u2192 Site settings \u2192 Location \u2192 Allow, then try again.'),
        ]),
      ]);
      return false;
    }
    const loadCard = (l) => (function () {
      const rpm = l.rpm ? '$' + Number(l.rpm).toFixed(2) + '/mi' : '';
      const bookWrap = h('div', { class: 'cpx-req-bw' });
      const book = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        if (!(await lbEnsurePos())) return;
        if (!ov.compliance_ok) {
          const closeV = openModal('Verify your account first', [
            h('div', { style: 'text-align:center;padding:6px 0' }, [
              h('div', { style: 'font-size:44px;line-height:1' }, [icon('shield',15), '']),
              h('div', { class: 'cp-row-t', style: 'margin:10px 0 6px;font-size:1.05rem' }, 'One step before you can book'),
              h('div', { class: 'cp-row-s', style: 'max-width:340px;margin:0 auto' }, 'Brokers only see booking requests from verified carriers. Upload your MC/DOT authority, insurance (COI) and W-9 — our team verifies fast.'),
              h('button', { class: 'cp-btn', style: 'margin-top:16px', onClick: () => { closeV(); go('onboarding'); } }, 'Finish onboarding →'),
              h('div', { class: 'cp-row-s', style: 'margin-top:10px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Already uploaded? Verification is usually quick — check back soon.'),
            ]),
          ]);
          return;
        }
        if (l.hazmat && !hazVerified) {
          const closeH = openModal('Hazmat certificate required', [
            h('div', { style: 'text-align:center;padding:6px 0' }, [
              h('div', { style: 'font-size:44px;line-height:1' }, '☣️'),
              h('div', { class: 'cp-row-t', style: 'margin:10px 0 6px;font-size:1.05rem' }, 'This is a HAZMAT load'),
              h('div', { class: 'cp-row-s', style: 'max-width:340px;margin:0 auto' }, 'Your hazmat certificate is not verified yet. If you want to haul hazmat freight, upload your hazmat certificate / permit — once verified, hazmat loads unlock automatically.'),
              h('button', { class: 'cp-btn', style: 'margin-top:16px', onClick: () => { closeH(); go('account'); } }, 'Upload hazmat certificate →'),
              h('div', { class: 'cp-row-s', style: 'margin-top:10px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Non-hazmat loads are not affected.'),
            ]),
          ]);
          return;
        }
        const eqNeed9 = [String(l.equipment || '').trim()].concat(lbAltEq(l)).filter(Boolean).join(' or ');
        if (eqNeed9 && Array.isArray(window.__fleetEq) && window.__fleetEq.length && ![l.equipment].concat(lbAltEq(l)).some((e9) => e9 && window.__fleetEq.indexOf(String(e9).trim().toLowerCase()) >= 0)) {
          const closeE9 = openModal('\ud83d\ude9b ' + eqNeed9 + ' equipment required', [
            h('div', { style: 'text-align:center;padding:6px 0' }, [
              h('div', { style: 'font-size:44px;line-height:1' }, '\ud83d\ude9b'),
              h('div', { class: 'cp-row-t', style: 'margin:10px 0 6px;font-size:1.05rem' }, 'This load is for ' + eqNeed9 + ' equipment'),
              h('div', { class: 'cp-row-s', style: 'max-width:360px;margin:0 auto' }, 'Your fleet doesn\u2019t have a ' + eqNeed9 + ' on file \u2014 brokers match and pay by equipment, so this one can\u2019t be requested. If you run a ' + eqNeed9 + ', add the truck and loads like this unlock automatically.'),
              h('button', { class: 'cp-btn', style: 'margin-top:16px', onClick: () => { closeE9(); go('fleet'); } }, '\u2795 Add your ' + eqNeed9 + ' truck \u2192 Fleet'),
              h('div', { class: 'cp-row-s', style: 'margin-top:10px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Your fleet today: ' + (window.__fleetEq.map(e9 => e9.replace(/\b\w/g, c9 => c9.toUpperCase())).join(', ') || '\u2014')),
            ]),
          ]);
          return;
        }
        if (lbSourceBlocked(l)) {
          openModal('\u26a0 Not bookable yet', [
            h('div', { style: 'text-align:center;padding:6px 0' }, [
              h('div', { style: 'font-size:44px;line-height:1' }, '\u23f3'),
              h('div', { class: 'cp-row-t', style: 'margin:10px 0 6px;font-size:1.05rem' }, 'This load came from ' + lbSourceProvider(l)),
              h('div', { class: 'cp-row-s', style: 'max-width:380px;margin:0 auto;line-height:1.7' }, 'The brokerage that posted it has not completed LoadBoot verification yet \u2014 we have not confirmed their authority, insurance or bond. We will not let you commit a truck to freight we cannot stand behind.'),
              h('div', { class: 'cp-row-s', style: 'max-width:380px;margin:10px auto 0;line-height:1.7;color:var(--lbc-x-ink3,#94a3b8)' }, 'We are chasing their paperwork. The moment it clears, this load becomes bookable on its own and you will see it here \u2014 nothing for you to do.'),
            ]),
          ]);
          return;
        }
        if (lbExpired(l)) { openModal('\u23f0 This load has expired', [h('div', { class: 'cp-row-s' }, 'Its pickup time has already passed. The broker must update the pickup schedule before it can be booked \u2014 it stays on the board as EXPIRED until they do. You can\u2019t request it right now.')]); return; }
        const _f = lbFeas(l, _dp);
        if (_f.have && (!_f.delOk || !_f.puOk)) {
          const rnd = (x) => x == null ? '?' : (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
          openModal(!_f.delOk ? '\u26a0 You can\u2019t deliver this on time' : '\u26a0 You can\u2019t reach pickup in time', [
            h('div', { class: 'cp-row-s' }, !_f.delOk
              ? ('From where you are now, running ' + (_f.team ? 'team (nonstop)' : 'solo (with HOS breaks)') + ' it takes ~' + rnd(_f.delEtaH) + 'h to reach pickup and deliver \u2014 but only ~' + rnd(Math.max(_f.delHoursTo || 0, 0)) + 'h remain before the delivery appointment. You would deliver LATE.')
              : ('It takes ~' + rnd(_f.puEtaH) + 'h to reach pickup but only ~' + rnd(Math.max(_f.puHoursTo || 0, 0)) + 'h remain before the pickup window \u2014 you\u2019d be late to pickup.')),
            (!_f.team && !_f.delOk && _f.teamDelOk) ? h('div', { class: 'cp-row-s', style: 'margin-top:6px;color:var(--lbc-x-ok,#4ade80);font-weight:700' }, 'A TEAM (nonstop) could make it \u2014 solo cannot. Run this only if you have a co-driver.') : null,
            h('div', { class: 'cp-row-s', style: 'margin-top:8px;color:var(--lbc-x-ink3,#94a3b8)' }, 'Booking is blocked to protect your on-time score. Pick a load you can run on time.'),
          ].filter(Boolean));
          return;
        }
        const err9 = h('div', { class: 'cp-err', style: 'min-height:1em' });
        const go9 = h('button', { class: 'cp-btn', style: 'flex:1;background:linear-gradient(120deg,#0883F7,#0967d2);font-weight:800' }, '\ud83c\udfaf Send booking request');
        const closeB9 = openModal('\ud83c\udfaf Request to book', [
          h('div', { style: 'background:var(--lbc-x-hero,linear-gradient(120deg,#0b1830,#14335c));border-radius:16px;padding:16px 18px;color:var(--lbc-x-ink,#fff);margin-bottom:12px' }, [
            h('div', { style: 'display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline' }, [
              h('div', { style: 'font-weight:800;font-size:1.05rem' }, (l.origin || '') + ' → ' + (l.destination || '')),
              h('div', { style: 'font-weight:800;font-size:1.25rem;color:var(--lbc-x-link,#7cc0ff)' }, money(l.rate)),
            ]),
            h('div', { style: 'font-size:.8rem;opacity:.8;margin-top:4px' }, [rpm || null, l.equipment || null, l.miles ? Number(l.miles).toLocaleString() + ' mi' : null, l.pickup_date ? 'PU ' + l.pickup_date : null].filter(Boolean).join(' · ')),
            h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:10px' }, lbFeasChips(l, _dp)),
          ]),
          (l.accessorials && (l.accessorials.detention_per_hr || l.accessorials.tonu)) ? h('div', { style: 'background:rgba(34,197,94,.08);border:1px solid rgba(34,197,94,.3);border-radius:12px;padding:10px 13px;font-size:.8rem;color:#0f766e;font-weight:700;margin-bottom:12px' },
            '\ud83d\udee1 Protected in writing: detention $' + (l.accessorials.detention_per_hr || '60') + '/hr after ' + (l.accessorials.detention_free_hours || '2') + 'h · TONU $' + (l.accessorials.tonu || '250') + ' · layover $' + (l.accessorials.layover_per_day || '250') + '/day') : null,
          lbLaneRateCard(l),
          h('div', { class: 'cp-row-s', style: 'margin-bottom:12px' }, 'The shipper or broker who posted it reviews your verified trust profile and approves or declines. Nothing moves and you\u2019re not committed until approved — first acceptance wins the load.'),
          err9,
          h('div', { style: 'display:flex;gap:10px' }, [go9, h('button', { class: 'cp-btn ghost', style: 'flex:0 0 auto', onClick: () => closeB9() }, 'Cancel')]),
        ]);
        go9.onclick = async () => {
          go9.disabled = true; go9.textContent = 'Sending request…';
          try {
            await requestBookLoad(l.id);
            closeB9();
            lbToast('Request sent — pending broker approval. You\u2019ll be notified the moment they respond.', 'ok', '\ud83c\udfaf Requested');
            mount(bookWrap, [h('div', { class: 'cp-row-s', style: 'color:#d97706;font-weight:700;margin-bottom:4px' }, '\u23f3 Requested — pending broker approval'), h('div', { class: 'cp-row-s' }, 'You will be notified when the broker responds. Once approved it appears in My trips.')]);
          } catch (e) { go9.disabled = false; go9.textContent = '\ud83c\udfaf Send booking request'; err9.textContent = (e && e.message) || 'Could not send your request.'; }
        };
        return;
      } }, 'Request to book');
      bookWrap.appendChild(book);
      const counter = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        if (!(await lbEnsurePos())) return;
        if (!ov.compliance_ok || (l.hazmat && !hazVerified)) { book.click(); return; }
        const rateIn = h('input', { class: 'cp-in', type: 'number', placeholder: 'Your all-in rate ($)' });
        const noteIn = h('input', { class: 'cp-in', placeholder: 'Optional note to the broker' });
        const emsg = h('div', { class: 'cp-err' });
        const send = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
          const amt = Number(rateIn.value); if (!amt || amt <= 0) { emsg.textContent = 'Enter your proposed rate.'; return; }
          ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Sending\u2026';
          const note = 'Rate counter: $' + amt.toLocaleString() + ' all-in' + (noteIn.value.trim() ? ' \u2014 ' + noteIn.value.trim() : '');
          try { await requestBookLoad(l.id, note); closeC(); mount(bookWrap, [h('div', { class: 'cp-row-s', style: 'color:#d97706;font-weight:700;margin-bottom:4px' }, '\u21a9 Counter sent \u2014 pending broker approval'), h('div', { class: 'cp-row-s' }, 'The broker sees your proposed rate and approves or declines. Nothing is committed until approved.')]); }
          catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Send counter'; emsg.textContent = (e && e.message) || 'Could not send.'; }
        } }, 'Send counter');
        const closeC = openModal('Propose your rate', [
          lbLaneRateCard(l),
          h('p', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'Posted: ' + money(l.rate) + (rpm ? ' \u00b7 ' + rpm : '') + '. Propose your all-in rate \u2014 it goes to the broker with your booking request.'),
          rateIn, noteIn, emsg, send,
        ]);
      } }, 'Propose rate');
      bookWrap.appendChild(counter);
      // bl_disp_0549: a load posted by the carrier's own dispatcher — the broker is off-platform, so "Book" means
      // "I'll take it": the dispatcher gets the RC and LoadBoot approves it, same pipeline as every dispatcher booking.
      const dp9 = lbDispPost(l);
      if (dp9) lbDispSeen(l.id, 'board');
      if (dp9) { bookWrap.innerHTML = ''; lbDispActions(l, bookWrap, (what9) => { if (what9 === 'declined') setTimeout(() => { try { const i9 = rows.indexOf(l); if (i9 >= 0) rows.splice(i9, 1); renderList(); } catch (_) {} }, 1200); }); }
      const detailsBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => showLoadDetail(l.id) }, 'Details');
      const meta = [];
      if (l.commodity) meta.push('Commodity: ' + l.commodity);
      if (l.weight) meta.push('Weight: ' + l.weight);
      if (l.deadhead) meta.push(l.deadhead + ' mi deadhead');
      const dx = l.details || {};
      if (dx.load_size) meta.unshift(/partial|ltl/i.test(dx.load_size) ? '🟨 PARTIAL (LTL)' : '🟦 FULL (FTL)');
      if (dx.pallets) meta.push(dx.pallets + ' plt');
      if (dx.temperature) meta.push('Reefer ' + dx.temperature + '\u00b0F');
      if (dx.tarps) meta.push(dx.tarps);
      if (lbAltEq(l).length) meta.push('Also: ' + lbAltEq(l).join(', '));
      if (lbTrailerFt(l)) meta.push(lbTrailerFt(l) + ' ft+ trailer');
      if (lbDimsTxt(l)) meta.push((dx.oversize ? '\u26a0 OVERSIZE ' : '') + lbDimsTxt(l));
      if (dx.load_method_pickup) meta.push('PU: ' + dx.load_method_pickup);
      if (dx.load_method_delivery) meta.push('DEL: ' + dx.load_method_delivery);
      if (dx.dock_hours_pickup) meta.push('PU hours ' + dx.dock_hours_pickup);
      if (dx.dock_hours_delivery) meta.push('DEL hours ' + dx.dock_hours_delivery);
      if (dx.driver_assist_required) meta.push('\u26a0 driver assist required');
      if (dx.team_required) meta.push('\u26a0 TEAM drivers required');
      if (dx.cargo_value) meta.push('cargo value $' + Number(dx.cargo_value).toLocaleString());
      const advW = h('div');
      function buildAdvisor(pos) {
        advW.innerHTML = '';
        // ---- AUTO INPUTS (nothing re-typed): saved cost/mile, saved expense template,
        //      GPS or home-base deadhead, offline city-geo verification of posted miles ----
        let tpl = [{ label: 'Tolls', amt: 0 }];
        try { const t0 = JSON.parse(localStorage.getItem('lb_exp_tpl') || 'null'); if (Array.isArray(t0) && t0.length) tpl = t0; } catch (_) {}
        const oGeo = geo(l.origin), dGeo = geo(l.destination);
        const laneRoad = (oGeo && dGeo) ? roadMiles(oGeo, dGeo) : null;   // verified lane miles (est.)
        const postedMi = Number(l.miles) || 0;
        const milesSuspicious = laneRoad != null && postedMi > 0 && (postedMi < laneRoad * 0.75 || postedMi > laneRoad * 1.6);
        const tollAuto = tollEstimate(oGeo, dGeo);
        const st = {
          fuel: _dp && Number(_dp.fuel_price) > 0 ? Number(_dp.fuel_price) : 3.85,
          mpg: _dp && Number(_dp.truck_mpg) > 0 ? Number(_dp.truck_mpg) : 6.5,
          tolls: tollAuto.total || 0,
          cpm: _dp && Number(_dp.cost_per_mile) > 0 ? Number(_dp.cost_per_mile) : 0.65,
          ex: tpl.map(x => ({ label: x.label, amt: Number(x.amt) || 0 })),
          useVerified: milesSuspicious && laneRoad != null,
          dh: 0, dhBasis: 'unknown — set below', dhKnown: false,
        };
        const pickupPt = (l.pickup_lat != null && l.pickup_lng != null) ? [l.pickup_lat, l.pickup_lng] : oGeo;
        if (pos && pickupPt) {
          const gps = [pos.coords.latitude, pos.coords.longitude];
          const d0 = roadMiles(gps, pickupPt);
          if (d0 != null && d0 <= 1200) { st.dh = d0; st.dhBasis = 'LIVE GPS → pickup (road est.)'; st.dhKnown = true; }
          else if (d0 != null) {
            // GPS is far (planning from home/office/abroad) — be honest, use home base instead
            const hb = geo(_dp && _dp.home_base);
            if (hb) { st.dh = roadMiles(hb, pickupPt) || 0; st.dhBasis = 'home base (' + _dp.home_base + ') → pickup — you appear ' + d0.toLocaleString() + ' mi from pickup (planning mode)'; st.dhKnown = true; }
            else { st.dhBasis = 'GPS ' + d0.toLocaleString() + ' mi away (planning mode) — set home base in Account, or type deadhead'; }
          }
        } else if (pickupPt) {
          const hb = geo(_dp && _dp.home_base);
          if (hb) { st.dh = roadMiles(hb, pickupPt) || 0; st.dhBasis = 'home base → pickup (road est.)'; st.dhKnown = true; }
        }
        if (!st.dhKnown && l.deadhead != null) { st.dh = Number(l.deadhead); st.dhBasis = 'posting estimate'; st.dhKnown = true; }
        const saveTpl = () => { try { localStorage.setItem('lb_exp_tpl', JSON.stringify(st.ex.filter(x => x.label || x.amt))); } catch (_) {} };
        let cpmTimer = null;
        const persistCpm = () => { clearTimeout(cpmTimer); cpmTimer = setTimeout(async () => { try {
          await setDispatchPrefs({ min_rpm: (_dp && _dp.min_rpm) || null, preferred_equipment: (_dp && _dp.preferred_equipment) || [], preferred_lanes: (_dp && _dp.preferred_lanes) || [], home_base: (_dp && _dp.home_base) || null, max_deadhead_miles: (_dp && _dp.max_deadhead_miles) || null, notes: (_dp && _dp.notes) || null, cost_per_mile: st.cpm, fuel_price: st.fuel, truck_mpg: st.mpg });
          if (_dp) { _dp.cost_per_mile = st.cpm; _dp.fuel_price = st.fuel; _dp.truck_mpg = st.mpg; }
        } catch (_) {} }, 900); };
        const host = h('div', { class: 'cpx-adv' });
        // Broker matrix — REAL from our platform (verified authority/bond, trip-verified
        // ratings, delivered/on-time history). Loaded async once per open.
        const brokerHost = h('div');
        let _prot = null; // protection score from the load's real accessorial terms
        let _hist = null; // the carrier's OWN delivered-trip track record (real benchmark)
        (async () => {
          try {
            const ts = await pocketTrips(50);
            const done = (ts || []).filter(t2 => (t2.status === 'delivered' || t2.status === 'invoiced') && Number(t2.rate) > 0 && Number(t2.miles) > 0);
            if (done.length >= 3) { _hist = { n: done.length, rpm: done.reduce((a2, t2) => a2 + Number(t2.rate) / Number(t2.miles), 0) / done.length }; render(); }
          } catch (_) {}
        })();
        (async () => {
          try {
            const det = await carrierLoadDetail(l.id);
            const acc2 = (det && det.terms && det.terms.accessorials) || {};
            const have = ['detention_per_hr', 'detention_free_hours', 'tonu', 'layover_per_day', 'lumper_policy'].filter(k2 => acc2[k2] !== undefined && acc2[k2] !== null && acc2[k2] !== '');
            _prot = { n: have.length, total: 5 };
            render();
          } catch (_) {}
        })();
        (async () => {
          let ps = null; try { ps = await carrierViewPoster(l.id); } catch (_) {}
          if (!ps) { brokerHost.innerHTML = ''; return; }
          const isDirect = ps.broker_trust_score == null && /loadboot/i.test(String(ps.posted_by || ''));
          if (isDirect) {
            st.direct = true;
            if (!_prot) _prot = { n: 5, total: 5, enforced: true }; // LoadBoot standards apply BY POLICY on direct posts
            mount(brokerHost, h('div', { style: 'margin-top:10px;border-radius:12px;padding:12px;background:#0F172A;color:#fff' }, [
              h('div', { style: 'display:flex;align-items:center;gap:10px' }, [
                h('span', { html: '<svg width="24" height="26" viewBox="16 14 68 72"><path d="M16 14 H34 V68 H84 V86 H16 Z" fill="#FFFFFF"/><path d="M34 14 H58 Q76 14 76 24 Q76 34 58 34 H34 Z" fill="#F97316"/><path d="M34 40 H64 Q84 40 84 51 Q84 62 64 62 H34 Z" fill="#FFFFFF"/></svg>', style: 'line-height:0' }),
                h('div', null, [h('b', { style: 'font-size:13.5px' }, 'LoadBoot Dispatch — platform post'), h('div', { style: 'font-size:11px;color:var(--lbc-x-ink3,#94a3b8)' }, 'The marketplace itself is the posting party')]),
                h('span', { class: 'cp-pill green', style: 'margin-left:auto' }, '✓ Platform'),
              ]),
              h('div', { style: 'font-size:11.5px;color:var(--lbc-x-ink2,#cbd5e1);margin-top:8px;line-height:1.7' },
                '✓ All marketplace standards ENFORCED at post time (detention $60/2h · TONU $250 · layover $250 · lumper receipt · assist $75)' +
                ' — not negotiable, it is policy.'),
              h('div', { style: 'font-size:10.5px;color:var(--lbc-x-ink3,#94a3b8);margin-top:4px' }, 'Carrier ratings of LoadBoot posts build from trip-verified reviews — same rules as brokers, no self-exemption.'),
            ]));
            render();
            return;
          }
          st.brokerVerified = ps.broker_verified === true; st.brokerRating = Number(ps.broker_rating || 0); st.brokerTrust = Number(ps.broker_trust_score || 0);
          const br = Number(ps.broker_rating || 0);
          const stars = br ? '★'.repeat(Math.round(br)) + '☆'.repeat(5 - Math.round(br)) : '';
          mount(brokerHost, h('div', { style: 'margin-top:10px;border:1px solid var(--lb-border,#e6ebf3);border-radius:12px;padding:11px;background:#fff' }, [
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px' }, [
              h('b', { style: 'font-size:13px' }, [icon('building',15), ' ' + (ps.posted_by || 'Posting party')]),
              h('span', null, [
                ps.broker_verified != null ? h('span', { class: 'cp-pill ' + (ps.broker_verified ? 'green' : 'amber'), style: 'margin-right:6px' }, ps.broker_verified ? '✓ Verified (bond + authority on file)' : 'Unverified') : null,
                stars ? h('span', { style: 'color:var(--lbc-x-gold,#f59e0b);font-weight:800' }, stars + ' ' + br.toFixed(1)) : null,
              ].filter(Boolean)),
            ]),
            h('div', { class: 'cp-row-s', style: 'margin-top:5px' }, [
              ps.broker_trust_score != null ? 'Trust ' + ps.broker_trust_score + '/100' : null,
              ps.loads_delivered != null ? ps.loads_delivered + ' delivered on LoadBoot' : null,
              ps.on_time_pct != null ? ps.on_time_pct + '% on-time' : null,
              (ps.pay && ps.pay.eligible === true) ? '\ud83d\udcb0 pays in ~' + ps.pay.median_days + ' days (median of ' + ps.pay.paid_n + ' carrier-confirmed payments from ' + ps.pay.carriers_n + ' carriers, last 12 months' + (ps.pay.within_30_pct != null ? ' \u00b7 ' + ps.pay.within_30_pct + '% within 30 days' : '') + ')' : null,
            ].filter(Boolean).join(' · ') || (ps.signal || '')),
            (ps.pay && ps.pay.eligible === true) ? null : h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-ink3,#94a3b8)' }, 'No payment history on LoadBoot yet' + (ps.broker_verified ? ' \u2014 bond on file, authority FMCSA-verified' : '') + '. Builds automatically as carriers confirm payments here. Ratings are trip-verified only.'),
          ].filter(Boolean)));
        })();
        const render = () => {
          const rate = Number(l.rate) || 0;
          const loadedMi = st.useVerified && laneRoad ? laneRoad : postedMi;
          const totalMi = loadedMi + (st.dh || 0);
          const fuelLoaded = Math.round((loadedMi / Math.max(st.mpg, 1)) * st.fuel);
          const fuelDead = Math.round(((st.dh || 0) / Math.max(st.mpg, 1)) * st.fuel);
          const otherCost = Math.round(totalMi * st.cpm);
          const cost = fuelLoaded + fuelDead + otherCost + Math.round(st.tolls || 0);
          const fee = Math.round(rate * 0.05);
          const exSum = st.ex.reduce((a, x) => a + (Number(x.amt) || 0), 0);
          const net = rate - cost - fee - exSum;
          const allInRpm = totalMi > 0 ? rate / totalMi : 0;
          const days = Math.max(1, Math.ceil(totalMi / 550));           // ~550 practical mi/day
          const perDay = Math.round(net / days);
          // reload market at destination — REAL: count loads on OUR board originating near destination state
          const dstST = String(l.destination || '').trim().slice(-2).toLowerCase();
          const reloads = (rows || []).filter(r2 => r2.id !== l.id && String(r2.origin || '').trim().slice(-2).toLowerCase() === dstST).length;
          const pct = (v) => rate > 0 ? Math.max(0, Math.min(100, v / rate * 100)) : 0;
          const flags = [];
          if (milesSuspicious) flags.push(['red', '⚠ Posted ' + postedMi.toLocaleString() + ' mi, but ' + (l.origin||'') + ' → ' + (l.destination||'') + ' is ~' + laneRoad.toLocaleString() + ' mi by road. Real rate ≈ $' + (laneRoad ? (rate/laneRoad).toFixed(2) : '?') + '/mi — verify with the broker before booking.' + (st.useVerified ? ' (Math below uses corrected miles.)' : '')]);
          if (!st.dhKnown) flags.push(['amber', 'Deadhead unknown — no live GPS and no home base on file. Enter it below.']);
          if ((oGeo && isStateFallback(l.origin)) || (dGeo && isStateFallback(l.destination))) flags.push(['amber', 'City not in offline map — state-center estimate used for verification.']);
          const checks = [];
          if (_dp && _dp.max_deadhead_miles && st.dhKnown) checks.push([st.dh <= Number(_dp.max_deadhead_miles), 'Deadhead ' + st.dh + '/' + _dp.max_deadhead_miles + ' mi']);
          if (_dp && _dp.min_rpm) checks.push([allInRpm >= Number(_dp.min_rpm), 'All-in $' + allInRpm.toFixed(2) + ' vs your min $' + _dp.min_rpm]);
          checks.push([net > 0, 'Net ' + (net >= 0 ? '+$' : '−$') + Math.abs(net).toLocaleString()]);
          checks.push([reloads > 0, reloads + ' reload' + (reloads === 1 ? '' : 's') + ' on our board out of ' + (l.destination || 'destination')]);
          // ---- LoadBoot Score (0-100): every REAL factor weighted; breakdown visible ----
          const homePt = geo(_dp && _dp.home_base);
          const homeReturn = (homePt && dGeo) ? roadMiles(dGeo, homePt) : null;
          const delDate = l.delivery_date ? new Date(l.delivery_date) : null;
          const weekendDel = delDate ? (delDate.getDay() === 0 || delDate.getDay() === 6) : false;
          const marginPct = rate > 0 ? net / rate : 0;
          const SC = [];
          const TAG = { M: ['MEASURED', '#16a34a'], V: ['VERIFIED', '#0883F7'], E: ['ESTIMATE', '#d97706'], U: ['YOU SET', '#64748b'] };
          SC.push(['Profit margin', Math.max(0, Math.min(25, Math.round(marginPct * 100))), 25, (marginPct * 100).toFixed(0) + '% of rate stays with you', 'U']);
          SC.push(['Rate vs your minimum', _dp && _dp.min_rpm ? (allInRpm >= _dp.min_rpm * 1.2 ? 15 : allInRpm >= _dp.min_rpm ? 10 : 0) : 8, 15, '$' + allInRpm.toFixed(2) + '/mi all-in' + (_hist ? ' · your last ' + _hist.n + ' delivered avg $' + _hist.rpm.toFixed(2) + '/mi' : ''), _hist ? 'M' : 'U']);
          SC.push(['Deadhead', st.dhKnown ? (st.dh <= 50 ? 10 : st.dh <= 150 ? 7 : st.dh <= 300 ? 3 : 0) : 5, 10, st.dh + ' mi to pickup', st.dhBasis.indexOf('LIVE') === 0 ? 'M' : 'E']);
          SC.push(['Miles verified', milesSuspicious ? 0 : laneRoad ? 10 : 5, 10, milesSuspicious ? 'posted miles look WRONG' : laneRoad ? 'matches city-map distance' : 'not verifiable', 'E']);
          SC.push(['Your protections', _prot ? Math.round(_prot.n / _prot.total * 15) : 7, 15, _prot ? (_prot.enforced ? '5/5 — LoadBoot standards enforced on platform posts' : _prot.n + '/' + _prot.total + ' accessorial terms set on this load') : 'checking rate card…', 'V']);
          SC.push(['Posting party', st.direct ? 15 : (st.brokerVerified != null ? Math.round(((st.brokerVerified ? 8 : 0) + Math.min(7, (st.brokerRating || 0) / 5 * 7))) : 7), 15, st.direct ? 'LoadBoot Dispatch — platform post, standards enforced by policy' : (st.brokerVerified != null ? ((st.brokerVerified ? 'verified broker' : 'UNVERIFIED broker') + (st.brokerRating ? ' · ★' + st.brokerRating.toFixed(1) : '')) : 'checking…'), 'V']);
          SC.push(['Reload market', Math.min(5, reloads * 2), 5, reloads + ' loads out of destination on our board', 'M']);
          SC.push(['Home return', homeReturn == null ? 2 : homeReturn <= 100 ? 5 : homeReturn <= 400 ? 3 : 1, 5, homeReturn == null ? 'set home base' : homeReturn.toLocaleString() + ' mi back to ' + (_dp.home_base || 'base') + ' after delivery', 'E']);
          if (weekendDel) SC.push(['Weekend delivery risk', 0, 0, 'delivers ' + (delDate.getDay() === 0 ? 'Sunday' : 'Saturday') + ' — receiver hours / detention risk, confirm before booking', 'M']);
          const lbScore = Math.max(0, Math.min(100, SC.reduce((a2, x2) => a2 + x2[1], 0)));
          const hardFails = checks.slice(0, 3).filter(c => !c[0]).length + (milesSuspicious ? 1 : 0);
          const V = hardFails === 0 ? ['✓', 'Best match', 'the top factors line up with your profile', '#16a34a', 'rgba(22,163,74,.12)']
            : hardFails === 1 ? ['≈', 'Partial match', 'one issue below — resolve it, then book', '#d97706', 'rgba(217,119,6,.12)']
            : ['✕', 'Poor match', 'the numbers work against you on this one', '#dc2626', 'rgba(220,38,38,.12)'];
          const numIn = (val, step2, onch, w) => { const i2 = h('input', { class: 'cp-in', type: 'number', step: step2, value: val, style: 'margin:0;max-width:' + (w || 96) + 'px;padding:7px 9px;font-size:14px;font-weight:700;text-align:right' }); i2.oninput = () => onch(Number(i2.value) || 0); return i2; };
          mount(host, [
            (() => {
              // LOCKED v8 hero: ring dial + verdict + NET/PER-DAY/TRIP + ranked why-rows + watch strip.
              const C2 = 2 * Math.PI * 40, off2 = C2 * (1 - lbScore / 100);
              const dcol = lbScore >= 70 ? 'var(--lbc-x-ok,#22c55e)' : lbScore >= 45 ? 'var(--lbc-x-gold,#f59e0b)' : 'var(--lbc-x-danger,#ef4444)';
              const rank = SC.filter(x2 => x2[2] > 0).slice().sort((a2, b2) => (b2[1] / b2[2]) - (a2[1] / a2[2]));
              const tops = rank.slice(0, 3), worst = rank[rank.length - 1];
              const medals = ['#F97316', '#0883F7', '#475569'];
              return h('div', { class: 'cpx-mhero' }, [
                h('div', { class: 'mh-lock' }, [
                  h('span', { html: '<svg width="19" height="20" viewBox="16 14 68 72"><path d="M16 14 H34 V68 H84 V86 H16 Z" fill="#FFFFFF"/><path d="M34 14 H58 Q76 14 76 24 Q76 34 58 34 H34 Z" fill="#F97316"/><path d="M34 40 H64 Q84 40 84 51 Q84 62 64 62 H34 Z" fill="#FFFFFF"/></svg>', style: 'line-height:0' }),
                  h('span', { style: 'display:inline-flex;align-items:flex-start;gap:4px' }, [h('b', { html: 'Load<span style="color:var(--lbc-x-warn,#F97316)">Boot</span>', style: 'font-size:15px;letter-spacing:-.02em;line-height:1;color:var(--lbc-x-ink,#fff)' }), h('span', { style: 'font-size:11px;font-weight:600;color:var(--lbc-x-warn,#FB923C);line-height:1' }, 'Match')]),
                  h('span', { class: 'mh-eng' }, 'DECISION ENGINE'),
                ]),
                h('div', { style: 'display:flex;align-items:center;gap:14px' }, [
                  h('div', { style: 'position:relative;width:92px;height:92px;flex:none' }, [
                    h('span', { html: '<svg width="92" height="92" viewBox="0 0 92 92" style="transform:rotate(-90deg)"><circle cx="46" cy="46" r="40" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="8"/><circle cx="46" cy="46" r="40" fill="none" stroke="' + dcol + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + C2.toFixed(1) + '" stroke-dashoffset="' + off2.toFixed(1) + '"/></svg>', style: 'line-height:0;display:block' }),
                    h('span', { style: 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center' }, [h('b', { style: 'font-size:26px;line-height:1;color:var(--lbc-x-ink,#fff)' }, String(lbScore)), h('span', { style: 'font-size:8.5px;color:var(--lbc-x-ink3,#94a3b8);font-weight:800;letter-spacing:.08em;margin-top:2px' }, 'OF 100')]),
                  ]),
                  h('div', null, [h('div', { style: 'font-size:17px;font-weight:800;color:' + dcol }, V[0] + ' ' + V[1]), h('div', { style: 'font-size:12px;color:var(--lbc-x-ink3,#94a3b8);margin-top:2px;line-height:1.5' }, V[2])]),
                ]),
                h('div', { class: 'mh-boxes' }, [
                  h('div', { class: 'bx hl' }, [h('span', null, 'NET PROFIT'), h('b', null, (net >= 0 ? '+$' : '−$') + Math.abs(net).toLocaleString())]),
                  h('div', { class: 'bx' }, [h('span', null, 'PER DAY'), h('b', null, '$' + perDay.toLocaleString())]),
                  h('div', { class: 'bx' }, [h('span', null, 'TRIP'), h('b', null, days + ' day' + (days > 1 ? 's' : ''))]),
                ]),
                h('div', { class: 'mh-sect' }, 'WHY IT MATCHES YOU'),
                ...tops.map((t2, i2) => { const pc2 = Math.round(t2[1] / t2[2] * 100); return h('div', { class: 'mh-wrow' }, [
                  h('span', { class: 'mh-medal', style: 'background:' + medals[i2] }, String(i2 + 1)),
                  h('span', { style: 'min-width:0;flex:1' }, [h('div', { style: 'font-weight:800;font-size:13px;color:var(--lbc-x-ink,#fff)' }, t2[0]), h('div', { style: 'font-size:11.5px;color:var(--lbc-x-ink3,#94a3b8);margin-top:1px;line-height:1.45' }, t2[3]), h('div', { class: 'mh-bar' }, h('i', { style: 'width:' + pc2 + '%' }))]),
                  h('b', { style: 'color:var(--lbc-x-ok,#4ade80);font-size:12px;flex:none' }, t2[1] + '/' + t2[2]),
                ]); }),
                (worst && (worst[1] / worst[2]) < 0.6) ? h('div', { class: 'mh-watch' }, [icon('alert',15), ' Watch — ' + worst[0] + ': ' + worst[3]]) : null,
              ].filter(Boolean));
            })(),
            ...flags.map(f => h('div', { style: 'margin-top:8px;border-radius:11px;padding:9px 12px;font-size:12px;font-weight:700;' + (f[0] === 'red' ? 'background:rgba(220,38,38,.1);color:#b91c1c' : 'background:rgba(217,119,6,.12);color:#92400e') }, f[1])),
            milesSuspicious ? h('label', { style: 'display:flex;gap:7px;align-items:center;margin-top:6px;font-size:12px;font-weight:700;color:#334155' }, [
              (() => { const cb = h('input', { type: 'checkbox' }); cb.checked = st.useVerified; cb.onchange = () => { st.useVerified = cb.checked; render(); }; return cb; })(),
              'Use corrected miles (' + laneRoad.toLocaleString() + ') in the math']) : null,
            h('div', { class: 'cpx-adv-bar' }, [
              h('span', { style: 'width:' + pct(cost) + '%;background:#0F172A' }),
              h('span', { style: 'width:' + pct(fee) + '%;background:#F97316' }),
              h('span', { style: 'width:' + pct(exSum) + '%;background:#94a3b8' }),
              h('span', { style: 'width:' + pct(Math.max(net, 0)) + '%;background:#16a34a' }),
            ]),
            h('div', { class: 'cpx-adv-legend' }, [
              h('span', null, [h('i', { style: 'background:#0F172A' }), 'Cost $' + cost.toLocaleString() + ' (fuel $' + (fuelLoaded + fuelDead).toLocaleString() + ' + tolls $' + Math.round(st.tolls || 0) + ' + other $' + otherCost.toLocaleString() + ')']),
              h('span', null, [h('i', { style: 'background:#F97316' }), 'Fee $' + fee.toLocaleString()]),
              exSum ? h('span', null, [h('i', { style: 'background:#94a3b8' }), 'Extras $' + exSum.toLocaleString()]) : null,
              h('span', null, [h('i', { style: 'background:#16a34a' }), 'Net ' + (net >= 0 ? '$' + net.toLocaleString() : '−$' + Math.abs(net).toLocaleString())]),
            ].filter(Boolean)),
            h('div', { style: 'margin-top:10px;border-radius:11px;padding:9px 12px;background:rgba(8,131,247,.07);font-size:12px;font-weight:700;color:#1e3a8a' },
              '⛽ Deadhead fuel: ' + (st.dh || 0) + ' mi ÷ ' + st.mpg + ' mpg × $' + st.fuel + ' = $' + fuelDead.toLocaleString() + ' just to reach pickup · Loaded-leg fuel: $' + fuelLoaded.toLocaleString()),
            h('div', { class: 'cpx-adv-grid' }, [
              h('div', { class: 'cell' }, [h('label', null, [icon('pin',15),' DEADHEAD (MI)']), numIn(st.dh, 1, (v) => { st.dh = v; st.dhKnown = true; st.dhBasis = 'entered by you'; render(); }), h('span', { style: 'font-size:9.5px;color:var(--lbc-x-ink3,#94a3b8);font-weight:600' }, st.dhBasis)]),
              h('div', { class: 'cell' }, [h('label', null, '⛽ FUEL $/GAL (auto-saved)'), numIn(st.fuel, 0.05, (v) => { st.fuel = v; persistCpm(); render(); })]),
              h('div', { class: 'cell' }, [h('label', null, [icon('truck',15),' TRUCK MPG (auto-saved)']), numIn(st.mpg, 0.1, (v) => { st.mpg = v; persistCpm(); render(); })]),
              h('div', { class: 'cell' }, [h('label', null, [icon('tools',15),' OTHER COST/MI (maint+ins)']), numIn(st.cpm, 0.05, (v) => { st.cpm = v; persistCpm(); render(); })]),
              h('div', { class: 'cell' }, [h('label', null, '🛣 TOLLS (auto-estimated)'), numIn(Math.round(st.tolls), 1, (v) => { st.tolls = v; render(); }), h('span', { style: 'font-size:9.5px;color:var(--lbc-x-ink3,#94a3b8);font-weight:600' }, tollAuto.parts.length ? tollAuto.parts.map(p2 => p2[1]).join(' + ') : tollAuto.basis)]),
              h('div', { class: 'cell' }, [h('label', null, 'LOADED MI' + (st.useVerified ? ' (CORRECTED)' : '') + ' · ALL-IN'), h('b', null, loadedMi.toLocaleString() + ' mi · $' + allInRpm.toFixed(2) + '/mi')]),
            ]),
            h('div', { style: 'margin-top:8px' }, [
              h('div', { style: 'font-weight:800;font-size:12px;color:#64748b;margin-bottom:4px' }, 'MY USUAL EXPENSES (saved — auto-fills every load)'),
              ...st.ex.map((x, idx) => h('div', { style: 'display:flex;gap:8px;align-items:center;margin-bottom:6px' }, [
                (() => { const li = h('input', { class: 'cp-in', value: x.label, placeholder: 'Label', style: 'margin:0;flex:1;padding:7px 9px;font-size:13px' }); li.oninput = () => { x.label = li.value; saveTpl(); }; return li; })(),
                numIn(x.amt, 1, (v) => { x.amt = v; saveTpl(); render(); }),
                h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'padding:5px 10px', onClick: () => { st.ex.splice(idx, 1); saveTpl(); render(); } }, '✕'),
              ])),
              h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { st.ex.push({ label: '', amt: 0 }); render(); } }, '+ Add expense (saved for next time)'),
            ]),
            h('div', { class: 'cpx-adv-checks' }, checks.map(c => h('span', { class: 'chk ' + (c[0] ? 'ok' : 'bad') }, (c[0] ? '✓ ' : '✕ ') + c[1]))),
            h('div', { style: 'margin-top:12px;border:1px solid var(--lb-border,#e6ebf3);border-radius:13px;padding:12px;background:#fff' }, [
              h('div', { style: 'font-weight:800;font-size:11px;letter-spacing:.08em;color:#64748b;margin-bottom:6px' }, 'FULL BREAKDOWN — NOTHING HIDDEN'),
              ...SC.map(x2 => {
                const tg = TAG[x2[4]] || TAG.E;
                const pc3 = x2[2] > 0 ? Math.round(x2[1] / x2[2] * 100) : 0;
                const bc3 = pc3 >= 70 ? '#16a34a' : pc3 >= 40 ? '#d97706' : '#dc2626';
                return h('div', { style: 'padding:8px 0;border-bottom:1px solid #f1f5f9' }, [
                  h('div', { style: 'display:flex;align-items:center;gap:8px' }, [
                    h('b', { style: 'font-size:12.5px;color:#0F172A' }, x2[0]),
                    h('span', { style: 'font-size:8.5px;font-weight:800;letter-spacing:.05em;padding:1px 7px;border-radius:99px;background:' + tg[1] + '1f;color:' + tg[1] }, tg[0]),
                    h('b', { style: 'margin-left:auto;font-size:12px;color:' + bc3 }, x2[1] + '/' + x2[2]),
                  ]),
                  x2[2] > 0 ? h('div', { style: 'height:4px;border-radius:99px;background:#e9eef5;margin:6px 0 5px;overflow:hidden' }, h('i', { style: 'display:block;height:4px;border-radius:99px;width:' + pc3 + '%;background:' + bc3 })) : null,
                  h('div', { style: 'font-size:11.5px;color:#64748b;line-height:1.5' }, x2[3]),
                ].filter(Boolean));
              }),
              h('div', { style: 'font-size:9.5px;color:var(--lbc-x-ink3,#94a3b8);margin-top:5px' }, 'MEASURED = read from GPS / our board · VERIFIED = documents & trip records · ESTIMATE = labeled approximation · YOU SET = your own saved numbers. Anything unknown is asked — never invented. Dispatch fee (5%) is always auto-deducted before Net.'),
            ]),
            brokerHost,
            h('div', { class: 'cp-row-s', style: 'margin-top:8px;color:var(--lbc-x-ink3,#94a3b8)' }, 'City-map road + corridor-toll estimates (±) + your saved numbers — everything auto, everything editable. Not financial advice.'),
          ].filter(Boolean));
        };
        render();
        advW.appendChild(host);
      }
      const _cpm = _dp && Number(_dp.cost_per_mile) > 0 ? Number(_dp.cost_per_mile) : null;
      const _profit = (_cpm && l.rate && Number(l.miles) > 0) ? Math.round(Number(l.rate) - Number(l.miles) * _cpm) : null;
      const profitEl = (_profit != null)
        ? h('span', { class: 'cpx-chip', style: _profit >= 0 ? 'background:rgba(22,163,74,.14);color:#15803d' : 'background:rgba(220,38,38,.12);color:#b91c1c', title: 'Estimate: rate − (miles × your $' + _cpm + '/mi cost). Set cost/mi in Settings.' },
            (_profit >= 0 ? '≈ +' : '≈ −') + money(Math.abs(_profit)).replace('$', '$') + ' est. profit')
        : null;
      return h('article', { class: 'cp-load cpx-req' }, [
        h('div', { class: 'cpx-req-rate' }, [h('span', { class: 'v' }, money(l.rate)), rpm ? h('span', { class: 'rpm' }, rpm) : null, profitEl,
          (function () { const k9 = String(l.id); const on9 = _lbFavs().has(k9); const b9 = h('button', { class: 'cpx-fav' + (on9 ? ' on' : ''), title: 'Save this load', 'aria-label': 'Save this load', onClick: (e9) => { e9.stopPropagation(); const now9 = lbFavToggle(k9); e9.currentTarget.classList.toggle('on', now9); e9.currentTarget.textContent = now9 ? '★' : '☆'; haptic('tap'); if (_favOnly) renderList(); } }, on9 ? '★' : '☆'); return b9; })()].filter(Boolean)),
        h('div', { class: 'cpx-req-chips' }, [
          dp9 ? lbDispBadge(dp9) : null,
          dp9 ? h('span', { class: 'cpx-chip', style: 'background:rgba(8,131,247,.14);color:var(--lbc-x-link,#7cc0ff);font-weight:800', title: 'The board your dispatcher found it on' + (l.details && l.details.board_ref ? ' · ref ' + l.details.board_ref : '') }, '🔎 Found on ' + (dp9.board_label || 'a load board')) : null,
          dp9 ? h('span', { class: 'cpx-chip', style: 'background:rgba(252,83,5,.12);color:var(--lbc-x-warn,#FC5305);font-weight:800', title: 'Decide before it expires — your dispatcher is holding the broker' }, ['⏳ ', lbDispCountdown(dp9.expires_at)]) : null,
          dp9 && l.details && l.details.below_min ? h('span', { class: 'cpx-chip', style: 'background:rgba(245,158,11,.18);color:var(--lbc-x-gold,#fbbf24);font-weight:800;border:1px solid rgba(245,158,11,.35)', title: String(l.details.below_min_reason || '') }, '⚠ BELOW YOUR MINIMUM — see why') : null,
          h('span', { class: 'cpx-chip eq', title: lbAltEq(l).length ? 'The broker accepts any of these' : null }, [icon('truck',15), ' ' + [l.equipment || 'Van'].concat(lbAltEq(l)).join(' or ')]),
          lbTrailerFt(l) ? h('span', { class: 'cpx-chip', title: 'Trailer length this load needs' }, '\ud83d\udccf ' + lbTrailerFt(l) + ' ft+') : null,
          lbDimsTxt(l) ? h('span', { class: 'cpx-chip', style: (l.details && l.details.oversize) ? 'background:rgba(245,158,11,.18);color:var(--lbc-x-gold,#fbbf24);font-weight:800;border:1px solid rgba(245,158,11,.35)' : '', title: 'Freight dimensions (L \u00d7 W \u00d7 H)' }, ((l.details && l.details.oversize) ? '\u26a0 OVERSIZE \u00b7 ' : '\ud83d\udcd0 ') + lbDimsTxt(l)) : null,
          l.hazmat ? h('span', { class: 'cpx-chip', style: 'background:rgba(220,38,38,.14);color:#b91c1c;font-weight:800' }, '☣ HAZMAT') : null,
          l.pickup_date ? h('span', { class: 'cpx-chip' }, '🕐 Pickup: ' + l.pickup_date) : null,
          lbAgeMin(l) != null ? h('span', { class: 'cpx-chip', style: lbAgeMin(l) < 60 ? 'background:rgba(34,197,94,.16);color:var(--lbc-x-ok,#4ade80);font-weight:800' : '', title: 'Posted ' + new Date(l.posted_at).toLocaleString() }, (lbAgeMin(l) < 60 ? '\ud83c\udd95 Posted ' : 'Posted ') + lbAgeTxt(lbAgeMin(l))) : null,
          l.direct_to_you ? (l.direct_offer_expired
            ? h('span', { class: 'cpx-chip', style: 'background:rgba(148,163,184,.18);color:var(--lbc-x-ink3,#94a3b8);font-weight:800', title: 'The broker\u2019s direct request window ran out unanswered \u2014 the load is still yours to book from the board at the posted rate.' }, '\ud83c\udfaf DIRECT REQUEST \u2014 expired \u00b7 still bookable')
            : h('span', { class: 'cpx-chip', style: 'background:rgba(139,92,246,.2);color:var(--lbc-x-violet,#c4b5fd);font-weight:800' }, '\ud83c\udfaf DIRECT REQUEST \u2014 reserved for you')) : null,
          (l.details && Array.isArray(l.details.stops) && l.details.stops.length) ? h('button', { class: 'cpx-chip', style: 'background:rgba(139,92,246,.16);color:var(--lbc-x-violet,#c4b5fd);font-weight:800;border:1px solid rgba(139,92,246,.35);cursor:pointer;font:inherit', title: 'Tap for the stop-by-stop route', onClick: (e9) => { e9.stopPropagation(); lbStopsModal9(l); } }, '\ud83d\udfe3 +' + l.details.stops.length + ' STOP' + (l.details.stops.length > 1 ? 'S' : '') + ' \u00b7 ' + l.details.stops.map((s9) => s9.city || '?').join(' \u2192 ') + ' \u203a') : null,
          (l.details && l.details.team_required) ? h('span', { class: 'cpx-chip', style: 'background:rgba(245,158,11,.18);color:var(--lbc-x-gold,#fbbf24);font-weight:800;border:1px solid rgba(245,158,11,.35)' }, '\u26a0 \ud83d\udc65 TEAM DRIVERS REQUIRED') : h('span', { class: 'cpx-chip', style: 'background:rgba(148,163,184,.12);color:var(--lbc-x-ink3,#94a3b8);font-weight:700' }, '\ud83d\udc64 Solo OK'),
          (l.details && l.details.driver_assist_required) ? h('span', { class: 'cpx-chip', style: 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24);font-weight:800' }, '\u26a0 DRIVER ASSIST REQUIRED') : null,
          lbExpired(l) ? h('span', { class: 'cpx-chip', style: 'background:rgba(239,68,68,.2);color:var(--lbc-x-danger,#fca5a5);font-weight:800;border:1px solid rgba(239,68,68,.45)' }, '\u23f0 EXPIRED \u2014 pickup date passed, waiting on broker') : null,
          lbSourceBlocked(l) ? h('span', { class: 'cpx-chip', style: 'background:rgba(245,158,11,.18);color:var(--lbc-x-gold,#fbbf24);font-weight:800;border:1px solid rgba(245,158,11,.45)' }, '\u26a0 VIA ' + lbSourceProvider(l).toUpperCase() + ' \u2014 broker not LoadBoot-verified yet, not bookable') : ((lbSourceNotice(l) && lbSourceNotice(l).request_only) ? h('span', { class: 'cpx-chip', title: String(lbSourceNotice(l).label || ''), style: 'background:rgba(8,131,247,.16);color:var(--lbc-x-link,#7cc0ff);font-weight:800;border:1px solid rgba(8,131,247,.4)' }, '\ud83d\udee1 ' + (lbSourceNotice(l).tier === 'agent_confirmed' ? 'Agent-posted \u00b7 brokerage confirmed' : 'New brokerage \u00b7 FMCSA-verified') + ' \u00b7 broker approves your request') : (lbSourceNotice(l) ? h('span', { class: 'cpx-chip', style: 'background:rgba(148,163,184,.12);color:var(--lbc-x-ink3,#94a3b8);font-weight:700' }, '\u21aa Posted via ' + lbSourceProvider(l)) : null)),
          // bl_bp_0450: broker pay-behaviour from LoadBoot's own settlement records (details.broker_pay).
          // Shown only when eligible (>=3 carrier-confirmed payments to >=2 carriers, 12 months); a new brokerage shows nothing, not a warning.
          (function () { const bp = l.details && l.details.broker_pay; if (!bp || bp.eligible !== true) return null;
            return h('span', { class: 'cpx-chip', style: 'background:rgba(34,197,94,.16);color:var(--lbc-x-ok,#4ade80);font-weight:800;border:1px solid rgba(34,197,94,.35)',
              title: 'Median days from delivery to carrier-confirmed payment on LoadBoot \u2014 ' + bp.paid_n + ' payments to ' + bp.carriers_n + ' carriers in the last 12 months' + (bp.within_30_pct != null ? ', ' + bp.within_30_pct + '% within 30 days' : '') },
              '\ud83d\udcb0 Pays ~' + Math.round(Number(bp.median_days)) + 'd \u00b7 ' + bp.paid_n + ' paid'); })(),
          (window.__lbDh && window.__lbDh[l.id] != null) ? h('span', { class: 'cpx-chip', style: 'background:rgba(34,197,94,.16);color:var(--lbc-x-ok,#4ade80);font-weight:800' }, '\ud83d\udccd ' + window.__lbDh[l.id].toLocaleString() + ' mi deadhead \u2014 live from your GPS') : null,
          (function () {
            const dh = (window.__lbDh && window.__lbDh[l.id] != null) ? Number(window.__lbDh[l.id]) : null;
            if (dh == null || !l.pickup_date) return null;
            const isFcfs = !!(l.accessorials && (l.accessorials.fcfs === 'true' || l.accessorials.fcfs === true));
            let tm = null;
            if (l.pickup_time && /^\d{1,2}:\d{2}/.test(String(l.pickup_time))) tm = String(l.pickup_time).match(/^(\d{1,2}:\d{2})/)[1];
            else if (l.pickup_window) { const mm = String(l.pickup_window).match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/); if (mm) tm = isFcfs ? mm[2] : mm[1]; }
            const deadline = new Date(String(l.pickup_date) + 'T' + (tm || (isFcfs ? '23:59' : '17:00')));
            if (isNaN(deadline.getTime())) return null;
            const hoursTo = (deadline.getTime() - Date.now()) / 3600000;
            if (hoursTo <= -24) return null;
            const team = !!((_dp && _dp.team_drivers) || (l.details && l.details.team_required));
            const driveH = dh / 52;
            const etaH = team ? driveH : (driveH + Math.floor(driveH / 11) * 10);
            const rnd = (x) => x < 10 ? Math.round(x * 10) / 10 : Math.round(x);
            let bg, col, txt;
            if (etaH + 1 <= hoursTo) { bg = 'rgba(34,197,94,.16)'; col = 'var(--lbc-x-ok,#4ade80)'; txt = '⏱ ~' + rnd(etaH) + 'h to pickup — you’ll make it'; }
            else if (etaH <= hoursTo) { bg = 'rgba(245,158,11,.18)'; col = 'var(--lbc-x-gold,#fbbf24)'; txt = '⏱ ~' + rnd(etaH) + 'h to pickup — tight, roll now'; }
            else { bg = 'rgba(239,68,68,.16)'; col = 'var(--lbc-x-danger,#fca5a5)'; txt = '⚠ ~' + rnd(etaH) + 'h to pickup, only ' + rnd(Math.max(hoursTo, 0)) + 'h left — you’d be LATE'; }
            return h('span', { class: 'cpx-chip', style: 'background:' + bg + ';color:' + col + ';font-weight:800', title: (team ? 'Team (nonstop)' : 'Solo (incl. HOS breaks)') + ' estimate from your live deadhead — leave in time or skip the load' }, txt);
          })(),
          (function () {
            const _f = lbFeas(l, _dp);
            if (!_f.have || _f.delEtaH == null || _f.delHoursTo == null) return null;
            const rnd = (x) => x < 10 ? Math.round(x * 10) / 10 : Math.round(x);
            let bg, col, txt;
            if (_f.delEtaH + 2 <= _f.delHoursTo) { bg = 'rgba(34,197,94,.16)'; col = 'var(--lbc-x-ok,#4ade80)'; txt = '\ud83c\udfc1 ~' + rnd(_f.delEtaH) + 'h to deliver \u2014 on time'; }
            else if (_f.delEtaH <= _f.delHoursTo) { bg = 'rgba(245,158,11,.18)'; col = 'var(--lbc-x-gold,#fbbf24)'; txt = '\ud83c\udfc1 ~' + rnd(_f.delEtaH) + 'h to deliver \u2014 tight'; }
            else { bg = 'rgba(239,68,68,.16)'; col = 'var(--lbc-x-danger,#fca5a5)'; txt = '\u26a0 can\u2019t deliver in time (~' + rnd(_f.delEtaH) + 'h needed, ' + rnd(Math.max(_f.delHoursTo, 0)) + 'h left)'; }
            return h('span', { class: 'cpx-chip', style: 'background:' + bg + ';color:' + col + ';font-weight:800', title: (_f.team ? 'Team (nonstop)' : 'Solo (incl. HOS breaks)') + ' \u2014 location\u2192pickup\u2192delivery vs the delivery appointment' }, txt);
          })(),
          l.delivery_date ? h('span', { class: 'cpx-chip' }, 'DEL ' + l.delivery_date) : null,
        ].filter(Boolean)),
        h('div', { class: 'cpx-route' }, [
          h('div', { class: 'cpx-pt' }, [h('span', { class: 'cpx-dot' }), h('span', null, l.origin || '—')]),
          h('div', { class: 'cpx-pt to' }, [h('span', { class: 'cpx-dot' }), h('span', null, [String(l.destination || '—'), l.miles ? h('span', { class: 'sub' }, '  ·  ' + Number(l.miles).toLocaleString() + ' mi') : null].filter(Boolean))]),
        ]),
        meta.length ? h('div', { class: 'cp-load-meta' }, meta.join(' · ')) : null,
        l.requirements ? h('div', { class: 'cp-row-s' }, l.requirements) : null,
        dp9 ? h('div', { class: 'cp-row-s', style: 'margin-top:4px;padding:8px 11px;border-left:3px solid #FC5305;background:rgba(252,83,5,.07);border-radius:0 10px 10px 0' }, [
          h('div', null, [h('b', null, '🏢 ' + (l.broker || 'Broker')), (l.details && l.details.broker_mc) ? ' · MC ' + l.details.broker_mc : '', (l.details && l.details.broker_rep) ? ' · ' + l.details.broker_rep : '',
            (l.details && l.details.broker_screen && l.details.broker_screen.authority) ? h('span', { style: 'margin-left:6px;font-weight:800;color:' + (l.details.broker_screen.authority === 'active' ? 'var(--lbc-x-ok,#4ade80)' : l.details.broker_screen.authority === 'flagged' ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-gold,#fbbf24)') }, l.details.broker_screen.authority === 'active' ? '✓ authority active' : l.details.broker_screen.authority === 'flagged' ? '🚩 authority NOT active' : '◐ authority unconfirmed') : null].filter(Boolean)),
          dp9.note ? h('div', { style: 'margin-top:3px;font-style:italic' }, '💬 “' + dp9.note + '” — ' + lbDispName(dp9)) : null,
        ]) : null,
        h('div', { style: 'margin:4px 0' }, h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'font-size:.74rem;padding:5px 12px', onClick: (ev9) => { ev9.stopPropagation(); openBrokerPacketPreview(); } }, (l.details && l.details.poster_kind === 'shipper' ? '\ud83d\udce6 Shipper\u2019s own load \u2014 you contract with the shipper \ud83d\udd12 what you get on booking' : '\ud83c\udfe2 Broker packet \ud83d\udd12 \u2014 what you get on booking'))),
        (l.accessorials && (l.accessorials.detention_per_hr || l.accessorials.tonu)) ? h('div', { class: 'cp-row-s', style: 'color:#0f766e' },
          '\ud83e\uddfe Rate card: ' + ['detention $' + (l.accessorials.detention_per_hr || '60') + '/hr after ' + (l.accessorials.detention_free_hours || '2') + 'h',
            'layover $' + (l.accessorials.layover_per_day || '250') + '/day', 'TONU $' + (l.accessorials.tonu || '250'),
            l.accessorials.lumper_policy ? ('lumper: ' + l.accessorials.lumper_policy) : null,
            (l.accessorials.fcfs === 'true' || l.accessorials.fcfs === true) ? 'FCFS' : null].filter(Boolean).join(' \u00b7 ')) : null,
        h('div', { class: 'cpx-req-actions' }, [bookWrap, detailsBtn]),

      ].filter(Boolean));
    })();
    const gridHost = h('div', { class: 'cp-loadgrid', id: 'cp-loadgrid-host', 'data-tour': 'loads-list' });
    // Offset paging: a load posted between pages shifts the next page by one, so rows are de-duplicated by id.
    const moreBtn9 = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'display:' + (_lbMore9 ? 'block' : 'none') + ';margin:14px auto 0' }, 'Load more loads');
    moreBtn9.addEventListener('click', async () => {
      moreBtn9.disabled = true; moreBtn9.textContent = 'Loading\u2026';
      let nx9 = null; try { nx9 = await pocketAvailableLoads(LB_PAGE9, _lbOff9); } catch (_) {}
      moreBtn9.disabled = false;
      if (!Array.isArray(nx9)) { moreBtn9.textContent = 'Could not load more \u2014 tap to retry'; return; }
      moreBtn9.textContent = 'Load more loads';
      _lbOff9 += nx9.length; _lbMore9 = nx9.length >= LB_PAGE9;
      const seen9 = new Set(rows.map((r9) => String(r9.id)));
      nx9.forEach((r9) => { if (!seen9.has(String(r9.id))) { seen9.add(String(r9.id)); rows.push(r9); } });
      moreBtn9.style.display = _lbMore9 ? 'block' : 'none';
      renderList(); enrichDh9(true);
    });
    mount(availWrap, h('div', null, [gateHostL, availHostL, truckCard, filterBar, setupBanner, bestCard, gridHost, moreBtn9].filter(Boolean)));
    mount(content, h('div', null, [gpsBanner, capNudge, tabsBar, reqHost, availWrap].filter(Boolean)));
    renderList();
    try { const de9 = window.__lbDeepEnt; if (de9 && de9.tab === 'loads' && de9.id) { window.__lbDeepEnt = null; showLoadDetail(de9.id); } } catch (_) {}
  }

  /* Decision-complete load overview (A2): everything a carrier needs BEFORE booking — accessorial rate card,
     windows / FCFS, stops, instructions, and the mandatory-tracking notice. Broker identity is never shown. */
  async function showLoadDetail(loadId) {
    const bodyEl = h('div', null, h('div', { class: 'cp-muted' }, 'Loading load details…'));
    const closeD9 = openModal('Load overview', [bodyEl]);
    let d; try { d = await carrierLoadDetail(loadId); } catch (e) { mount(bodyEl, h('div', { class: 'cp-err' }, (e && e.message) || 'Could not load details.')); return; }
    // bl_disp_0549: a load the carrier's own dispatcher posted — every field, the broker screen, the terms, the
    // countdown and the two decisions sit at the top; the standard overview follows underneath.
    const dpD9 = lbDispPost(d);
    if (dpD9) lbDispSeen(d.load_id || d.id || loadId, 'detail');
    const dispBlock9 = dpD9 ? (function () {
      const dx = (d.terms && d.terms.details) || {}; const acc = (d.terms && d.terms.accessorials) || {}; const bs = dx.broker_screen || {};
      const row9 = (k, v) => (v == null || v === '') ? null : h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, k), h('span', { style: 'text-align:right' }, String(v))]);
      const st9 = String(d.load_status || 'available');
      const act9 = h('div', { class: 'cpx-req-bw', style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' });
      if (st9 === 'available') lbDispActions({ id: d.load_id, origin: d.origin, destination: d.destination, dispatcher_post: dpD9 }, act9, () => { try { if (tab === 'loads') setTimeout(loadLoads, 1500); } catch (_) {} });
      else mount(act9, h('div', { class: 'cp-row-s', style: 'font-weight:700;color:' + (st9 === 'carrier_accepted' || st9 === 'booked' ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-ink3,#94a3b8)') }, st9 === 'carrier_accepted' ? '✅ You took it — your dispatcher is getting the rate con; you’ll be notified when LoadBoot approves it.' : st9 === 'booked' ? '✅ Approved by LoadBoot — see My Loads.' : st9 === 'declined' ? '✕ You declined this one.' : st9 === 'expired' ? '⏰ This post expired.' : st9 === 'withdrawn' ? '↩ Your dispatcher withdrew this post.' : st9));
      const bsLine = bs.authority ? (bs.authority === 'active' ? '✓ Authority active' : bs.authority === 'flagged' ? '🚩 Authority NOT active (' + String(bs.authority_raw || '').replace(/_/g, ' ') + ')' : '◐ Authority not confirmed live') + (bs.legal_name ? ' · ' + bs.legal_name : '') + (bs.authority_age ? ' · ' + bs.authority_age + ' old' : '') + (bs.broker_authority === true ? ' · broker authority on file' : '') : 'Not screened — ask your dispatcher';
      return h('div', { style: 'margin:0 0 12px;border:1px solid rgba(252,83,5,.45);border-radius:14px;padding:12px 14px;background:rgba(252,83,5,.06)' }, [
        h('div', { style: 'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center' }, [lbDispBadge(dpD9), h('span', { class: 'cp-row-s', style: 'font-weight:800' }, ['⏳ expires in ', lbDispCountdown(dpD9.expires_at)])]),
        h('div', { class: 'cp-row-s', style: 'margin:8px 0 2px' }, '🔎 Found on ' + (dpD9.board_label || 'a load board') + (d.source_reference ? ' · ref ' + d.source_reference : '') + (dx.source_link ? ' · ' : '')),
        dpD9.note ? h('div', { class: 'cp-row-s', style: 'font-style:italic;margin:4px 0 6px' }, '💬 “' + dpD9.note + '” — ' + lbDispName(dpD9)) : null,
        row9('Broker', [d.broker, dx.broker_mc ? 'MC ' + dx.broker_mc : null].filter(Boolean).join(' · ')),
        row9('Broker rep', [dx.broker_rep, dx.broker_phone, dx.broker_email].filter(Boolean).join(' · ')),
        // bl_disp_0552 (dispatch agreement Art. 10.2): rep, phone, e-mail and the board load ID / link are redacted by
        // cc_load_detail until the carrier accepts; name + MC + the screen stay so the broker can still be judged.
        d.contact_locked ? h('div', { class: 'cp-row-s', style: 'margin:4px 0 2px;color:var(--lbc-x-ink3,#94a3b8)' }, '🔒 Broker contact and the board load ID open after you accept — your dispatcher handles the broker until then.') : null,
        h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, 'Broker screen'), h('span', { style: 'text-align:right;font-weight:800;color:' + (bs.authority === 'active' ? 'var(--lbc-x-ok,#4ade80)' : bs.authority === 'flagged' ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-gold,#fbbf24)') }, bsLine)]),
        row9('Load type', dx.load_type || dx.load_size), row9('Pieces / pallets', dx.pieces), row9('Dims (in)', (dx.dims && (dx.dims.l || dx.dims.w || dx.dims.h)) ? [dx.dims.l, dx.dims.w, dx.dims.h].map((v) => v || '?').join(' × ') : null), row9('Reefer temp', dx.temperature), dx.hazmat ? row9('Hazmat', '☢ YES') : null,
        row9('Requirements', Array.isArray(dx.requirements) && dx.requirements.length ? dx.requirements.join(', ') : null),
        row9('Deadhead (from your truck)', d.deadhead ? d.deadhead + ' mi' : null),
        row9('Payment terms', [acc.payment_terms, acc.quick_pay ? 'quick pay ' + acc.quick_pay : null, acc.factoring_ok ? 'factoring OK' : null].filter(Boolean).join(' · ')),
        row9('Accessorials offered', [acc.detention_per_hr ? 'detention $' + acc.detention_per_hr + '/hr after ' + (acc.detention_free_hours || '2') + 'h' : null, acc.tonu ? 'TONU $' + acc.tonu : null, acc.layover_per_day ? 'layover $' + acc.layover_per_day + '/day' : null, acc.lumper_policy ? 'lumper: ' + acc.lumper_policy : null].filter(Boolean).join(' · ')),
        dx.below_min ? h('div', { class: 'cp-row-s', style: 'margin-top:6px;padding:8px 10px;border-radius:10px;background:rgba(245,158,11,.12);color:var(--lbc-x-gold,#fbbf24);font-weight:700' }, '⚠ Below your minimum rate. ' + lbDispName(dpD9) + ' says: ' + (dx.below_min_reason || '—')) : null,
        act9,
      ].filter(Boolean));
    })() : null;
    // 2026-08 audit: facility ratings (carriers rate pickup/delivery facilities after delivery).
    (async function () { try {
      const o9 = d && (d.origin || (d.load && d.load.origin)), de9 = d && (d.destination || (d.load && d.load.destination));
      if (!o9 && !de9) return;
      const fr9 = await facilityRatings([o9, de9].filter(Boolean));
      const pk9 = fr9 && fr9[String(o9 || '').toLowerCase().trim()], dl9 = fr9 && fr9[String(de9 || '').toLowerCase().trim()];
      if (!pk9 && !dl9) return;
      bodyEl.appendChild(h('div', { class: 'cp-row-s', style: 'margin-top:10px;padding:9px 12px;border:1px solid rgba(245,158,11,.35);border-radius:10px;background:rgba(245,158,11,.07)' },
        '\ud83c\udfed Facility ratings from carriers: ' + [pk9 ? 'pickup ' + pk9.avg + '\u2605 (' + pk9.n + ')' : null, dl9 ? 'delivery ' + dl9.avg + '\u2605 (' + dl9.n + ')' : null].filter(Boolean).join(' \u00b7 ')));
    } catch (_) {} })();
    // C3 — posting party's REAL track record (identity stays hidden) appended to the decision set.
    (async () => {
      let ps; try { ps = await carrierViewPoster(loadId); } catch (_) { return; }
      if (!ps) return;
      const bverified = ps.broker_verified === true;
      const btone = toneOf(bverified ? 'success' : 'info');
      const brate = Number(ps.broker_rating || 0);
      const bstars = brate ? '\u2605'.repeat(Math.round(brate)) + '\u2606'.repeat(5 - Math.round(brate)) : '';
      bodyEl.appendChild(h('div', { class: 'cp-row', style: 'margin-top:10px;border-left:4px solid ' + btone.c + ';padding-left:10px;border-radius:8px;flex-wrap:wrap' }, [
        h('div', null, [
          h('div', { class: 'cp-row-t', style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, ['Posting party: ' + (ps.posted_by || '—'),
            ps.broker_trust_score != null ? h('span', { class: 'cp-pill', style: 'background:' + btone.bg + ';color:' + btone.c + ';font-weight:800' }, bverified ? '\u2713 Verified broker' : 'Unverified broker') : null,
            bstars ? h('span', { style: 'color:var(--lbc-x-gold,#f59e0b);font-weight:700' }, bstars + ' ' + brate.toFixed(1)) : null].filter(Boolean)),
          h('div', { class: 'cp-row-s' }, [ps.broker_trust_score != null ? 'Trust ' + ps.broker_trust_score + '/100' : null, ps.loads_delivered != null ? ps.loads_delivered + ' loads delivered' : null, ps.on_time_pct != null ? ps.on_time_pct + '% on-time' : null, ps.loads_submitted != null ? ps.loads_submitted + ' submitted' : null].filter(Boolean).join(' \u00b7 ') || ps.signal || '—'),
          h('div', { class: 'cp-row-s' }, ps.basis || '')]),
      ]));
    })();
    const t = d.terms || {}; const acc = t.accessorials || {};
    const line = (k, v) => v == null || v === '' ? null : h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, k), h('span', null, String(v))]);
    const rpm = d.rpm != null ? '$' + Number(d.rpm).toFixed(2) + '/mi' : null;
    const accEntries = Object.entries(acc);
    mount(bodyEl, h('div', null, [
      dispBlock9,
      h('div', { style: 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px' }, [
        h('b', { style: 'font-size:1.05rem' }, (d.origin || '—') + ' → ' + (d.destination || '—')),
        h('b', { style: 'color:var(--lb-green,#16a34a)' }, [money(d.rate), rpm ? h('span', { class: 'cp-muted', style: 'font-weight:400;margin-left:6px' }, rpm) : null].filter(Boolean)),
      ]),
      h('div', { class: 'cp-load-tags', style: 'margin-bottom:8px' }, [
        h('span', { class: 'cp-tag' }, d.equipment || 'Van'),
        d.miles ? h('span', { class: 'cp-tag' }, Number(d.miles).toLocaleString() + ' mi') : null,
        d.deadhead ? h('span', { class: 'cp-tag' }, d.deadhead + ' mi deadhead') : null,
        h('span', { class: 'cp-tag' }, d.posted_by || 'LoadBoot dispatch'),
      ].filter(Boolean)),
      line('Commodity', d.commodity), line('Weight', d.weight),
      line('Scheduling', t.scheduling),
      line('Pickup', [d.pickup_date, t.pickup_window].filter(Boolean).join(' · ')),
      line('Delivery', [d.delivery_date, t.delivery_window].filter(Boolean).join(' · ')),
      line('Reference', t.reference),
      h('div', { style: 'margin:10px 0;border:1.5px dashed #94a3b8;border-radius:14px;padding:12px 14px;background:rgba(148,163,184,.06)' }, [
        h('div', { style: 'font-weight:800;font-size:.88rem;display:flex;gap:8px;align-items:center' }, ['\ud83d\udd12', ' You get this the moment you ACCEPT the load']),
        h('div', { class: 'cp-row-s', style: 'margin-top:6px;line-height:1.8' }, [
          '\ud83d\udccd Exact facility street addresses (pickup & delivery)', h('br'),
          '\ud83d\udce6 Pickup / release number for the gate', h('br'),
          '\ud83c\udfc1 Delivery confirmation number', h('br'),
          '\ud83d\udcc5 Appointment confirmation', h('br'),
          '\ud83e\uddfe Executed rate confirmation (signed by the broker + LoadBoot)', h('br'),
          '\ud83d\udef0 Turn-by-turn trip map with geofenced check-ins',
        ]),
      ]),
      t.instructions ? h('div', { style: 'margin:8px 0' }, [h('div', { class: 'cp-row-t' }, 'Instructions'), h('div', { class: 'cp-row-s' }, t.instructions)]) : null,
      (() => {
        const dx = t.details || {};
        const DL = [['load_size', 'Load size'], ['pallets', 'Pallets / pieces'], ['temperature', 'Reefer temperature (\u00b0F)'], ['tarps', 'Tarps'],
          ['load_method_pickup', 'Pickup loading'], ['load_method_delivery', 'Delivery unloading'],
          ['dock_hours_pickup', 'Pickup facility hours'], ['dock_hours_delivery', 'Delivery facility hours'],
          ['facility_contact_pickup', '\ud83d\udcde Pickup dock contact'], ['facility_contact_delivery', '\ud83d\udcde Delivery dock contact'],
          ['cargo_value', 'Cargo value (check your cargo insurance)']];
        const rows2 = DL.map(([k2, lb2]) => dx[k2] != null && dx[k2] !== '' ? line(lb2, k2 === 'cargo_value' ? '$' + Number(dx[k2]).toLocaleString() : dx[k2]) : null).filter(Boolean);
        if (dx.driver_assist_required) rows2.push(line('Driver assist', '\u26a0 REQUIRED \u2014 driver loads/unloads (paid per the rate card)'));
        if (dx.team_required) rows2.push(line('Drivers', '\u26a0 TEAM required'));
        if (lbAltEq(t).length) rows2.push(line('Also OK with', lbAltEq(t).join(', ')));
        if (lbTrailerFt(t)) rows2.push(line('Trailer length', lbTrailerFt(t) + ' ft or longer'));
        if (lbDimsTxt(t)) rows2.push(line('Freight dimensions', lbDimsTxt(t) + (dx.oversize ? ' \u00b7 \u26a0 OVERSIZE \u2014 permits may be needed' : '')));
        if (!rows2.length) return null;
        return h('div', { style: 'margin:8px 0' }, [h('div', { class: 'cp-row-t', style: 'margin-bottom:4px' }, 'Load details'), ...rows2]);
      })(),
      (() => {
        // Always show the FULL standard rate card. Posting values win; otherwise the
        // LoadBoot marketplace standard applies (and is labeled as such — no blanks, no raw values).
        const money2 = (v) => '$' + Number(v).toLocaleString();
        const STD = [
          ['detention_per_hr', 'Detention (per hour)', '/detention-pay-policy.html', (v) => money2(v) + '/hr', '$60/hr'],
          ['detention_free_hours', 'Detention free time', '/detention-pay-policy.html', (v) => v + ' hours', '2 hours'],
          ['layover_per_day', 'Layover (per day)', '/layover-policy.html', (v) => money2(v) + '/day', '$250/day'],
          ['tonu', 'TONU (Truck Ordered, Not Used)', '/tonu-policy.html', (v) => money2(v), '$250'],
          ['lumper_policy', 'Lumper policy', '/lumper-policy.html', (v) => String(v), 'Reimbursed with receipt'],
          ['driver_assist', 'Driver assist', '/driver-assist-policy.html', (v) => money2(v) + '/stop', '$75/stop'],
          ['extra_stop', 'Extra stop', '/driver-assist-policy.html', (v) => money2(v) + '/stop', '$50/stop'],
          ['fcfs', 'Scheduling', '/fcfs-policy.html', (v) => (v === true || v === 'true') ? 'FCFS — first come, first served' : 'Appointment / window', 'Appointment / window'],
        ];
        const rows = STD.map(([k, label, href, fmt, std]) => {
          const raw = acc[k];
          const hasVal = raw !== undefined && raw !== null && raw !== '';
          const val = hasVal ? fmt(raw) : std;
          return h('div', { class: 'cp-row' }, [
            h('div', { class: 'cp-row-t', style: 'font-size:.88rem' },
              h('a', { href: href, target: '_blank', rel: 'noopener', style: 'font-weight:800;color:inherit;text-decoration:underline;text-decoration-color:rgba(8,131,247,.4);text-underline-offset:3px' }, label)),
            h('span', null, [h('b', null, val), hasVal ? null : h('span', { class: 'cp-muted', style: 'font-size:11px' }, '  · LoadBoot standard')].filter(Boolean)),
          ]);
        });
        return h('div', { style: 'margin-top:8px' }, [
          h('div', { class: 'cp-row-t' }, 'Accessorial rate card'),
          h('div', { class: 'cp-row-s', style: 'margin-bottom:4px' }, 'Every item is clickable — full policy opens. Posted rates are bold; anything not customized uses the LoadBoot marketplace standard.'),
          ...rows,
        ]);
      })(),
      h('div', { class: 'cp-payinfo', style: 'margin-top:10px' }, [h('div', { class: 'cp-payinfo-h' }, [icon('pin',15),' Tracking']), h('div', { class: 'cp-payinfo-b' }, t.tracking_note || 'Location tracking is on from booking until delivery.')]),
    ].filter(Boolean)));
  }

  /* ----- My trips ----- */
function tripStepper(status) {
  const st = (status || '').toLowerCase();
  if (st === 'canceled' || st === 'cancelled') return h('div', { class: 'cp-row-s', style: 'color:#dc2626;font-weight:700;margin:10px 2px' }, 'Trip canceled');
  const STEPS = ['Booked', 'Dispatched', 'In transit', 'Delivered'];
  let cur = 0;
  if (st === 'dispatched') cur = 1; else if (st === 'in_transit') cur = 2; else if (st === 'delivered' || st === 'invoiced' || st === 'paid') cur = 3;
  const nodes = [];
  STEPS.forEach((label, i) => {
    if (i > 0) nodes.push(h('div', { class: 'cp-step-line' + (i <= cur ? ' done' : '') }));
    const cls = i < cur ? ' done' : (i === cur ? ' current' : '');
    nodes.push(h('div', { class: 'cp-step' + cls }, [h('div', { class: 'cp-step-dot' }, i < cur ? '\u2713' : String(i + 1)), h('div', { class: 'cp-step-lbl' }, label)]));
  });
  return h('div', { class: 'cp-steps' }, nodes);
}
  async function loadTrips() {
    showSkeleton(content, 'cards');
    let rows; try { rows = await pocketTrips(80); } catch (e) { mount(content, h('div', { class: 'cp-card' }, [h('div', { class: 'cp-muted' }, 'Could not load your trips — check your connection.'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => loadTrips() }, 'Retry')])); return; }
    try {
      const act9 = (rows || []).find(r9 => /planned|dispatched|in_transit/.test(String(r9.status || '')));
      if (act9) ensureLiveLoc(act9.id);
      else if (_liveWatch != null) { stopLiveLoc(); }
    } catch (_) {}
    // 22 Oct 2026: a dispatcher load the carrier accepted is NOT a trip until LoadBoot approves the rate confirmation —
    // it vanished from the board and was nowhere on My Loads. Show it here, with what it is waiting for.
    let pend9 = [];
    try { pend9 = ((await carrierMyDispatcherBookings(20)) || []).filter(b => !b.trip_id && ['carrier_accepted', 'pending_rc', 'rc_received'].includes(String(b.status || ''))); } catch (_) { pend9 = []; }
    const pendCard9 = pend9.length ? h('div', { class: 'cp-card', style: 'border:1px solid #f59e0b' }, [
      cardHead('⏳ Booked — waiting for approval', pend9.length + (pend9.length === 1 ? ' load' : ' loads')),
      ...pend9.map(b => h('div', { class: 'cp-row', style: 'display:block;padding:10px 0;border-top:1px solid rgba(148,163,184,.18)' }, [
        h('div', { class: 'cp-row-t' }, (b.origin || '—') + ' → ' + (b.destination || '—')),
        h('div', { class: 'cp-row-s' }, ['$' + Number(b.gross || 0).toLocaleString(), b.miles ? b.miles + ' mi' : null, b.equipment, b.truck ? 'truck ' + b.truck : null,
          b.pickup_at ? 'pickup ' + new Date(b.pickup_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null].filter(Boolean).join(' · ')),
        h('div', { class: 'cp-row-s', style: 'margin-top:4px;font-weight:700;color:#f59e0b' }, String(b.status) === 'rc_received'
          ? 'Rate confirmation received — LoadBoot is approving it. It moves to My trips the moment it is approved.'
          : 'Your dispatcher is getting the broker’s rate confirmation. Do not roll until it is approved here.'),
      ])),
    ]) : null;
    const mountT9 = (x) => mount(content, [pendCard9, x]);
    if (!rows || !rows.length) { mountT9(h('div', { class: 'cp-card', style: 'text-align:center;padding:26px 16px', 'data-tour': 'trips-empty' }, [h('div', { style: 'font-size:40px;line-height:1' }, '🚛'), h('div', { class: 'cp-row-t', style: 'margin:10px 0 4px' }, 'No trips yet'), h('div', { class: 'cp-muted' }, 'Book a load and it appears here with live tracking, documents and settlement.'), h('button', { class: 'cp-btn', style: 'margin-top:12px', onClick: () => go('loads') }, '🔎 Browse the Load Board')])); return; }
    const PHONE9 = window.innerWidth <= 560; let doneSeen9 = 0;
    mountT9(h('div', { class: 'cp-card', 'data-tour': 'trips-list' }, [cardHead('My trips', rows.length + ' total'), ...rows.map(t => { const cardOf = () => {
      const active = t.status === 'planned' || t.status === 'dispatched' || t.status === 'in_transit';
      const confirm = (t.status === 'dispatched') ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev) => { const _ct3516 = ev.currentTarget; _ct3516.disabled = true; try { await pocketConfirmTrip(t.id); _ct3516.textContent = 'Confirmed ✓'; } catch (x) { _ct3516.disabled = false; _ct3516.textContent = 'Error — try again'; } } }, 'Confirm') : null;
      const share = active ? h('button', { class: 'cp-btn cp-btn-sm', onClick: (ev) => shareLoc(ev, t.id) }, [icon('pin',15),' Share location']) : null;
      const nav = (active && t.destination) ? h('button', { class: 'cp-btn cp-btn-sm', onClick: () => window.open('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(t.destination), '_blank', 'noopener') }, '🧭 Navigate') : null;
      const _locked = active && /dispatched|in_transit/.test(String(t.status || ''));
      const live = active ? (
        (_locked && _liveWatch != null && _liveTrip === t.id)
          ? h('span', { class: 'cp-btn cp-btn-sm', style: 'background:#16a34a;cursor:default', title: 'Live tracking is REQUIRED on the rate confirmation from pickup to delivery. It stops automatically at delivery. On-road emergency? Use the Emergency button \u2014 verified emergencies never penalize you.' }, '\ud83d\udef0 Tracking LOCKED ON until delivery')
          : h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: (ev) => {
              if (_locked && _liveWatch != null && _liveTrip === t.id) { lbToast('Tracking is required until delivery \u2014 it stops automatically when you deliver. For a verified on-road emergency, use the Emergency button.', 'warning', 'Tracking locked'); return; }
              toggleLiveLoc(ev, t.id);
            } }, (_liveWatch != null && _liveTrip === t.id) ? '\ud83d\udef0 Tracking ON \u2014 tap to stop' : '\ud83d\udef0 Live tracking')
      ) : null;
      const fw = h('div');
      const issue = active ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
        if (fw.firstChild) { fw.innerHTML = ''; return; }
        const kind = h('select', { class: 'cp-in' }, ['detention', 'layover', 'lumper', 'tonu', 'breakdown', 'accident', 'weather', 'missed_appointment', 'other'].map(k => h('option', { value: k }, k === 'tonu' ? 'TONU' : k.replace('_', ' '))));
        const note = h('input', { class: 'cp-in', placeholder: 'Details (optional)' });
        const send = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Sending…'; try { const _ct3533 = ev.currentTarget; await pocketReportIssue(t.id, kind.value, note.value.trim()); fw.innerHTML = ''; fw.appendChild(h('div', { class: 'cp-row-s', style: 'color:var(--lb-green)' }, '✓ Reported to dispatch')); } catch (e) { _ct3533.disabled = false; _ct3533.textContent = 'Send'; alert((e && e.message) || 'Could not report.'); } } }, 'Send');
        fw.appendChild(h('div', { class: 'cp-inlineform' }, [kind, note, send]));
      } }, [icon('alert',15),' Report issue']) : null;
      const emergency = active ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'border-color:#dc2626;color:var(--lbc-x-danger,#dc2626)', onClick: () => openEmergency(t) }, '🚨 Emergency') : null;
      const podW = h('div');
      const canPod = t.status === 'delivered' || t.status === 'invoiced';
      // Suggested Reloads (Relay-style): loads picking up near this trip's destination
      const reloadW = h('div');
      const reloadBtn = (t.destination && (t.status === 'in_transit' || t.status === 'delivered' || t.status === 'dispatched')) ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        if (reloadW.firstChild) { reloadW.innerHTML = ''; return; }
        reloadW.appendChild(h('div', { class: 'cp-muted' }, 'Finding reloads near ' + t.destination + '…'));
        let all; try { all = await pocketAvailableLoads(60); } catch (_) { all = []; }
        const dst = String(t.destination || '').toLowerCase(); const dstST = dst.trim().slice(-2);
        const near = (all || []).filter(l => {
          const o = String(l.origin || '').toLowerCase();
          return o && (o.includes(dst.split(',')[0]) || (dstST.match(/[a-z]{2}/) && o.trim().slice(-2) === dstST));
        }).slice(0, 5);
        reloadW.innerHTML = '';
        if (!near.length) { reloadW.appendChild(h('div', { class: 'cp-row-s', style: 'padding:6px 0' }, 'No reloads near ' + t.destination + ' right now — post your truck there and get alerted.')); return; }
        near.forEach(l => reloadW.appendChild(h('div', { class: 'cp-row' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, (l.origin || '—') + ' → ' + (l.destination || '—')),
            h('div', { class: 'cp-row-s' }, money(l.rate) + (l.miles ? ' · ' + l.miles + ' mi' : '') + (l.rate && Number(l.miles) > 0 ? ' · $' + (Number(l.rate) / Number(l.miles)).toFixed(2) + '/mi' : '') + (l.pickup_date ? ' · PU ' + l.pickup_date : ''))]),
          h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
            ev.currentTarget.disabled = true; ev.currentTarget.textContent = '…';
            try { const _ct3557 = ev.currentTarget; await requestBookLoad(l.id); _ct3557.replaceWith(h('span', { class: 'cp-pill amber' }, 'requested')); }
            catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Request'; alert((e && e.message) || 'Could not request.'); }
          } }, 'Request'),
        ])));
      } }, [icon('refresh',15),' Reloads']) : null;
      const rateW = h('div');
      const rateBtn = canPod ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
        if (rateW.firstChild) { rateW.innerHTML = ''; return; }
        let sel = 0; const starEls = [];
        const paint = () => starEls.forEach((el2, i) => { el2.textContent = i < sel ? '★' : '☆'; el2.style.color = i < sel ? '#F97316' : 'var(--lbc-x-ink3,#94a3b8)'; });
        const starsBar = h('div', { style: 'display:flex;gap:6px;font-size:26px;cursor:pointer;user-select:none' }, [1, 2, 3, 4, 5].map((n) => { const el2 = h('span', { onClick: () => { sel = n; paint(); } }, '☆'); starEls.push(el2); return el2; }));
        const cmt = h('input', { class: 'cp-in', placeholder: 'Comment (optional)' });
        const send = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
          if (!sel) { alert('Choose 1–5 stars.'); return; }
          ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Sending…';
          try { await rateCounterparty(t.id, sel, cmt.value.trim() || null); rateW.innerHTML = ''; rateW.appendChild(h('div', { class: 'cp-row-s', style: 'color:var(--lb-green, #16a34a)' }, '✓ Rating submitted — thank you')); if (sel >= 5) lbMaybeAskStoreReview();
            // 2026-08 audit: also rate the facilities (one tap per stop) — builds the crowd-sourced facility data.
            [['pickup', '\ud83d\udce6 Rate pickup facility'], ['delivery', '\ud83d\udce4 Rate delivery facility']].forEach(function (fk9) {
              const frow9 = h('div', { class: 'cp-row-s', style: 'margin-top:6px;display:flex;gap:6px;align-items:center;flex-wrap:wrap' }, [h('span', null, fk9[1] + ':')]);
              for (let st9 = 1; st9 <= 5; st9++) {
                frow9.appendChild(h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'padding:2px 8px', onClick: async function (ev9) {
                  const b9 = ev9.currentTarget; try { await facilityReviewSubmit(t.id, fk9[0], st9, null); frow9.innerHTML = ''; frow9.appendChild(h('span', { style: 'color:var(--lb-green, #16a34a)' }, '\u2713 ' + fk9[1].replace('Rate ', '') + ' rated ' + st9 + '\u2605')); haptic('tap'); } catch (e9) { b9.textContent = '!'; }
                } }, st9 + '\u2605'));
              }
              rateW.appendChild(frow9);
            }); }
          catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Submit rating'; alert((e && e.message) || 'Could not rate.'); }
        } }, 'Submit rating');
        rateW.appendChild(h('div', { class: 'cp-inlineform' }, [h('div', { class: 'cp-row-s' }, 'Rate the posting party for this trip:'), starsBar, cmt, send]));
      } }, '⭐ Rate') : null;
      const pod = canPod ? h('button', { class: 'cp-btn cp-btn-sm ghost', 'data-tour': 'trip-pod', onClick: () => {
        if (podW.firstChild) { podW.innerHTML = ''; return; }
        showCarrierPod(t, podW);
      } }, [icon('docs',15),' Proof of delivery']) : null;
      const assign = active ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => assignTrip(t) }, [icon('user',15),' Assign driver/truck']) : null;
      const advBtn = (label, next) => h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Saving…';
        try { await pocketAdvanceTrip(t.id, next); loadTrips(); }
        catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = label; alert((e && e.message) || 'Could not update.'); }
      } }, label);
      const _openInApp = async () => {
        try { const m = await import('./trip-map.js'); await m.openTripMap(t, { docs: () => { moreW.style.display = 'block'; moreT.textContent = '\ud83d\udcc1 Documents & tools \u25b4'; moreT.scrollIntoView({ behavior: 'smooth' }); }, pod: () => { if (!podW.firstChild) showCarrierPod(t, podW); setTimeout(() => { try { podW.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} }, 150); }, emergency: () => openEmergency(t) }); } catch (e) { alert((e && e.message) || 'Could not open the map.'); }
      };
      const liveMap = active ? h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#0883F7;color:#fff', onClick: () => {
        const goingToPickup = (t.status === 'planned');
        const dest = goingToPickup
          ? ((t.pickup_lat != null && t.pickup_lng != null) ? t.pickup_lat + ',' + t.pickup_lng : (t.origin || ''))
          : ((t.delivery_lat != null && t.delivery_lng != null) ? t.delivery_lat + ',' + t.delivery_lng : (t.destination || ''));
        const destTxt = goingToPickup ? (t.origin || 'pickup') : (t.destination || 'delivery');
        const big = (bg2, fg2, label2, sub2, on2) => h('button', { style: 'width:100%;border:0;border-radius:14px;padding:15px;margin-bottom:9px;cursor:pointer;text-align:left;background:' + bg2 + ';color:' + fg2 + ';font-family:Manrope,sans-serif', onClick: on2 }, [
          h('div', { style: 'font-weight:900;font-size:1rem' }, label2),
          h('div', { style: 'font-size:.8rem;opacity:.8;margin-top:2px' }, sub2),
        ]);
        let closeM;
        closeM = openModal(goingToPickup ? '\u25b6 Start your trip' : '\ud83d\uddfa Continue your trip', [
          h('div', { class: 'cp-row-s', style: 'margin-bottom:10px' }, 'Heading to: ' + destTxt + '. Your check-ins (arrive/depart) always happen in the LoadBoot map \u2014 they are your proof for on-time and detention pay.'),
          big('#FC5305', '#fff', '\ud83d\uddfa LoadBoot live map', 'In-app navigation with GPS check-in buttons, route and ETA', () => { if (closeM) closeM(); _openInApp(); }),
          big('rgba(8,131,247,.15)', 'var(--lbc-x-link,#60A5FA)', '\ud83e\udded Google Maps', 'Opens your phone\u2019s Google Maps \u2014 destination is pre-filled, just drive', () => { window.open('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(dest), '_blank'); }),
          big('rgba(255,255,255,.07)', 'var(--lb-ink,#dbe6f5)', '\ud83d\udcf1 Other map apps', 'Apple Maps / Waze / HERE \u2014 device chooser', () => {
            const q2 = dest.includes(',') && !/[a-z]/i.test(dest) ? dest : encodeURIComponent(dest);
            if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) window.open('https://maps.apple.com/?daddr=' + q2 + '&dirflg=d', '_blank');
            else location.href = 'geo:' + (dest.includes(',') && !/[a-z]/i.test(dest) ? dest : '0,0?q=' + q2);
          }),
        ]);
      } }, t.status === 'planned' ? '\u25b6 Start your trip' : '\ud83d\uddfa Live trip') : null;
      const start = null; // status is earned by GPS check-in at the pickup — no manual Start-status button
      const cancelBtn = (t.status === 'planned' || t.status === 'dispatched') ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'color:var(--lbc-x-danger,#f87171)', onClick: async () => {
        let prev; try { prev = await cancelPreview(t.id); } catch (_) { prev = { tier: 'standard', penalty: false, hours_to_pickup: null, message: 'The load goes back on the board.' }; }
        const tone = !prev.penalty ? { c: 'var(--lbc-x-ok,#4ade80)', bd: 'var(--lbc-x-ok,#22c55e)', bg: 'rgba(34,197,94,.1)' } : (prev.tier === 'very_late' ? { c: 'var(--lbc-x-danger,#fca5a5)', bd: 'var(--lbc-x-danger,#ef4444)', bg: 'rgba(239,68,68,.12)' } : { c: 'var(--lbc-x-gold,#fcd34d)', bd: 'var(--lbc-x-gold,#f59e0b)', bg: 'rgba(245,158,11,.12)' });
        const reason = h('input', { class: 'cp-in', placeholder: 'Reason (required \u2014 broker & dispatch see this)' });
        const emsg = h('div', { class: 'cp-row-s' });
        let closeM;
        const doBtn = h('button', { class: 'cp-btn', style: 'flex:1;background:' + tone.bd, onClick: async (ev) => {
          if (!reason.value.trim()) { emsg.textContent = 'A written reason is required.'; emsg.style.color = 'var(--lbc-x-danger,#f87171)'; return; }
          ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Cancelling\u2026';
          try { const r9 = await pocketCancelTrip(t.id, reason.value.trim()); if (closeM) closeM(); lbToast(r9.note || 'Cancelled.', r9.penalty ? 'urgent' : 'warning', 'Load cancelled'); loadTrips(); }
          catch (e9) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Cancel this load'; emsg.textContent = (e9 && e9.message) || 'Could not cancel.'; emsg.style.color = 'var(--lbc-x-danger,#f87171)'; }
        } }, 'Cancel this load');
        const keepBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { if (closeM) closeM(); } }, 'Keep it');
        closeM = openModal('Cancel this load?', [
          h('div', { style: 'border-left:4px solid ' + tone.bd + ';background:' + tone.bg + ';border-radius:10px;padding:11px 13px;color:' + tone.c + ';font-size:.9rem;line-height:1.55' }, (prev.hours_to_pickup != null ? '\u23f1 ~' + prev.hours_to_pickup + 'h to pickup \u2014 ' : '') + prev.message),
          h('div', { class: 'cp-row-s', style: 'margin-top:10px' }, 'Verified breakdown / emergency? Use \u201c\u26a0 Report issue \u2192 Emergency\u201d instead \u2014 it reschedules with NO penalty.'),
          reason, emsg,
          h('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [keepBtn, doBtn]),
        ]);
      } }, '\u2715 Cancel load') : null;
      const deliver = (t.status === 'in_transit') ? advBtn('✓ Mark delivered', 'delivered') : null;
      // Detention protection: record REAL arrive/depart times at each stop. If a facility holds you past
      // the free window, dispatch sees it automatically and a detention draft is created for review.
      const dwellW = h('div');
      const dwell = active ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
        if (dwellW.firstChild) { dwellW.innerHTML = ''; return; }
        const mk = (label, fn) => h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
          ev.currentTarget.disabled = true;
          try { const _ct3641 = ev.currentTarget; const r = await fn(); _ct3641.textContent = '✓'; if (r && r.detention_minutes > 0) alert('Detention recorded: ' + r.detention_minutes + ' min past free time. Dispatch has been notified.'); }
          catch (e) { ev.currentTarget.disabled = false; alert((e && e.message) || 'Could not record.'); }
        } }, label);
        const gpsArrive = (stop) => new Promise((res, rej) => {
          if (!navigator.geolocation) return rej(new Error('This device has no GPS — arrivals must be GPS-verified.'));
          navigator.geolocation.getCurrentPosition(
            (p2) => tripArriveGps(t.id, stop, p2.coords.latitude, p2.coords.longitude).then(res, rej),
            () => rej(new Error('Enable location first — arrival check-ins are GPS-verified proof.')),
            { enableHighAccuracy: true, timeout: 12000 });
        });
        dwellW.appendChild(h('div', { class: 'cp-inlineform' }, [
          mk('At pickup', () => gpsArrive('pickup')),
          mk('Left pickup', () => tripDepart(t.id, 'pickup')),
          mk('At delivery', () => gpsArrive('delivery')),
          mk('Left delivery', () => tripDepart(t.id, 'delivery')),
        ]));
        dwellW.appendChild(h('div', { class: 'cp-row-s' }, 'Times are recorded when you tap — this is what protects your detention pay.'));
      } }, [icon('clock',15),' Arrive / depart']) : null;
      // Pay claims — detention / layover / TONU / lumper with automatic GPS+time evidence
      const accW = h('div');
      const KLBL = { detention: 'Detention', layover: 'Layover', tonu: 'TONU', lumper: 'Lumper', driver_assist: 'Driver assist', stop_off: 'Extra stop', other: 'Other' };
      const accBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        if (accW.firstChild) { accW.innerHTML = ''; return; }
        accW.appendChild(h('div', { class: 'cp-muted' }, 'Loading claims…'));
        let list = []; try { list = await tripAccessorials(t.id) || []; } catch (_) {}
        let trs9 = []; try { trs9 = await payMyTransfers() || []; } catch (_) {}
        const trMap9 = {}; (Array.isArray(trs9) ? trs9 : []).forEach((x9) => { if (x9.kind === 'claim') trMap9[x9.ref_id] = x9; });
        accW.innerHTML = '';
        const rows = h('div', null, list.map(a => {
          const tone2 = a.status === 'approved' ? ['rgba(34,197,94,.14)', 'var(--lbc-x-ok,#4ade80)'] : a.status === 'rejected' ? ['rgba(239,68,68,.14)', 'var(--lbc-x-danger,#f87171)'] : ['rgba(245,158,11,.14)', 'var(--lbc-x-gold,#fbbf24)'];
          const bs = a.broker_status; const ss = a.support_status;
          return h('div', { class: 'cp-row', style: 'flex-wrap:wrap' }, [
            h('div', { style: 'min-width:200px;flex:1' }, [h('div', { class: 'cp-row-t' }, (KLBL[a.kind] || a.kind) + (a.amount != null ? ' · ' + money(a.amount) : '')),
              h('div', { class: 'cp-row-s' }, (a.note || '') + (a.decision_note ? ' — ' + a.decision_note : '')),
              (a.evidence && a.evidence.calc) ? h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-link,#7cc0ff)' }, '🧮 ' + a.evidence.calc) : null,
              h('div', { style: 'display:flex;gap:6px;margin-top:3px;flex-wrap:wrap' }, [
                bs === 'approved' ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.14);color:var(--lbc-x-ok,#4ade80)' }, '✓ Broker approved') : bs === 'disputed' ? h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.14);color:var(--lbc-x-danger,#f87171)', title: a.broker_note || '' }, '✕ Broker rejected') : bs ? h('span', { class: 'cp-pill', style: 'background:rgba(148,163,184,.15);color:var(--lbc-x-ink3,#94a3b8)' }, 'Broker reviewing') : null,
                ss === 'open' ? h('span', { class: 'cp-pill', style: 'background:rgba(8,131,247,.14);color:var(--lbc-x-link,#3b9dff)' }, '🎧 With support') : null,
                ss === 'decided' ? h('span', { class: 'cp-pill', style: 'background:' + (a.support_verdict === 'carrier' ? 'rgba(34,197,94,.14);color:var(--lbc-x-ok,#4ade80)' : 'rgba(239,68,68,.14);color:var(--lbc-x-danger,#f87171)') }, '⚖ ' + (a.support_verdict === 'carrier' ? 'Ruled FOR you' : 'Ruled against you')) : null,
                (trMap9[a.id] && trMap9[a.id].status === 'sent') ? h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24)' }, '\u{1F4B8} Payment on the way \u00b7 by ' + (trMap9[a.id].expected_by ? new Date(trMap9[a.id].expected_by).toLocaleDateString() : 'soon')) : null,
                (trMap9[a.id] && trMap9[a.id].status === 'received') ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.14);color:var(--lbc-x-ok,#4ade80)' }, '\u2713 Payment received') : null,
              ].filter(Boolean)),
              ss === 'decided' && a.support_note ? h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, 'Verdict: ' + a.support_note) : null,
              bs === 'disputed' && ss === 'none' ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:5px', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
                try { await claimEscalate(a.id); b9.textContent = '🎧 Escalated ✓'; lbToast('LoadBoot support will investigate your GPS evidence and decide — the verdict binds both sides.', 'success', 'Escalated'); } catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
              } }, '🎧 Ask support to decide') : null,
              (trMap9[a.id] && trMap9[a.id].status === 'sent') ? h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:5px;background:#16a34a', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
                try { await payConfirmReceived(trMap9[a.id].id); b9.textContent = '\u2713 Confirmed'; lbToast('Marked received \u2014 the broker sees this claim as settled now.', 'success', 'Payment received'); } catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
              } }, '\u2713 I received this payment') : null,
            ].filter(Boolean)),
            h('span', { class: 'cp-pill', style: 'background:' + tone2[0] + ';color:' + tone2[1] + ';font-weight:800' }, a.status === 'requested' ? 'in review' : a.status),
          ]);
        }));
        const pk = h('select', { class: 'cp-in', style: 'max-width:230px' }, [
          ['bol_signed', '\ud83d\udcdd Facility-SIGNED BOL (in/out times)'],
          ['pod_signed', '\ud83d\udcdd Facility-SIGNED POD'],
          ['lumper_receipt', '\ud83e\uddfe Lumper receipt'],
          ['gate_ticket', '\ud83c\udfab Gate ticket'],
          ['stop_photo', '\ud83d\udcf7 Dock / stop photo'],
        ].map(([v2, l2]) => h('option', { value: v2 }, l2)));
        const pf = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp', style: 'font-size:.85rem' });
        const pMsg = h('div', { class: 'cp-row-s' });
        const pUp = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev) => { const b9 = ev.currentTarget;
          const f = pf.files && pf.files[0]; if (!f) { pMsg.textContent = 'Choose a photo/PDF first.'; return; }
          b9.disabled = true; b9.textContent = 'Uploading\u2026';
          try {
            const m = await uploadTripDoc(f, t.id, pk.value);
            await pocketUploadTripDoc({ trip: t.id, kind: pk.value, path: m.path, fileName: m.fileName, contentType: m.contentType, size: m.size });
            pf.value = ''; pMsg.textContent = '\u2713 Attached to this trip \u2014 it goes into any claim\u2019s evidence automatically.';
            lbToast('Stop proof saved. Ask the facility to WRITE the in/out times and SIGN \u2014 their own paper is the strongest proof.', 'success', 'Proof attached \u2713');
          } catch (e) { pMsg.textContent = (e && e.message) || 'Upload failed.'; }
          b9.disabled = false; b9.textContent = 'Attach proof';
        } }, 'Attach proof');
        const packHost = h('div');
        (async () => {
          let pk9; try { pk9 = await pocketTripDocs(t.id); } catch (_) { return; }
          if (!pk9) return;
          const r9 = (k9, v9, miss9) => h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px dashed rgba(148,163,184,.25);font-size:.82rem' }, [
            h('span', { style: 'opacity:.75' }, k9), v9 ? h('b', { style: 'text-align:right' }, v9) : h('span', { style: 'color:#d97706;font-weight:700' }, miss9 || 'pending from broker')]);
          mount(packHost, h('div', { style: 'margin:8px 0;padding:10px 12px;background:rgba(34,197,94,.08);border:1px solid rgba(34,197,94,.25);border-radius:12px' }, [
            h('div', { style: 'font-weight:800;font-size:.88rem' }, '\ud83d\udd13 Dispatch pack \u2014 unlocked because this load is YOURS'),
            r9('\ud83d\udccd Pickup address', pk9.origin_full),
            ...(await (async () => { try {
              if (!t.load_id) return [];
              const st9 = await ccLoadStops(t.load_id);
              if (!st9 || !st9.count) return [];
              return (st9.stops || []).map((sp9, i9) => r9((sp9.kind === 'pickup' ? '\u{1F4E6} Extra PICKUP ' : '\u{1F4E4} Extra DELIVERY ') + (i9 + 1),
                (st9.full ? (sp9.address || '') : ((sp9.city || '') + ', ' + (sp9.state || '')))
                + (sp9.purpose ? ' \u2014 ' + sp9.purpose : '')
                + (sp9.date ? ' \u00b7 ' + sp9.date : '')
                + (sp9.sched === 'Appointment' ? (sp9.time ? ' @ ' + sp9.time : ' (appointment)') : (sp9.window ? ' \u00b7 FCFS ' + sp9.window : ''))
                + (sp9.doc_number ? ' \u00b7 #' + sp9.doc_number : '')));
            } catch (_) { return []; } })()),
            r9('\ud83d\udccd Delivery address', pk9.destination_full),
            r9('\ud83d\udce6 Pickup / PU number', pk9.pickup_number),
            r9('\ud83c\udfc1 Delivery number', pk9.delivery_number),
            r9('\ud83d\udcc5 Appointment', pk9.appointment),
            r9('\ud83e\uddfe Rate confirmation', pk9.rate_con_executed ? ('Executed \u2713' + (pk9.rate_con_ref ? ' \u00b7 ' + String(pk9.rate_con_ref).slice(0, 40) : '')) : null, 'being executed'),
            pk9.reference ? r9('Reference', pk9.reference) : null,
            (pk9.broker_name && pk9.broker_packet && pk9.broker_packet.length) ? h('div', { style: 'margin-top:8px;padding-top:8px;border-top:1px dashed rgba(148,163,184,.3)' }, [
              h('div', { style: 'font-weight:800;font-size:.82rem;margin-bottom:4px' }, '\ud83c\udfe2 Broker packet \u2014 ' + (pk9.broker_name || 'broker') + ' (LoadBoot-verified)'),
              ...pk9.broker_packet.map(bp9 => h('div', { style: 'display:flex;justify-content:space-between;font-size:.78rem;padding:2.5px 0' }, [
                h('span', { style: 'opacity:.75' }, bp9.label),
                h('b', { style: 'color:' + (bp9.status === 'verified' ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-gold,#fbbf24)') }, bp9.status === 'verified' ? '\u2713 verified' : bp9.status),
              ])),
              h('div', { style: 'font-size:.7rem;opacity:.7;margin-top:4px' }, pk9.payments_note || ''),
            ]) : null,
          ].filter(Boolean)));
        })();
        const proofRow = h('div', { style: 'margin:8px 0;padding:8px 10px;background:rgba(8,131,247,.07);border-radius:10px' }, [
          h('div', { style: 'font-weight:700;font-size:.85rem' }, '\ud83d\udcce Stop proof \u2014 collect it AT the dock'),
          h('div', { class: 'cp-row-s' }, 'Get the facility to write IN/OUT times on the BOL and sign it, keep lumper receipts and gate tickets \u2014 photo them here. Paper + your GPS = a claim brokers can\u2019t argue with.'),
          h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px' }, [pk, pf, pUp]), pMsg,
        ]);
        const sel = h('select', { class: 'cp-in' }, ['detention', 'layover', 'tonu', 'lumper', 'driver_assist', 'stop_off', 'other'].map(k2 => h('option', { value: k2 }, KLBL[k2])));
        const amtIn = h('input', { class: 'cp-in', type: 'number', step: '0.01', placeholder: 'Receipt total $', style: 'display:none;max-width:150px' });
        const rateHint = h('div', { class: 'cp-row-s' }, '');
        const HINTS = { detention: 'Auto-computed from your GPS dwell: minutes past free time × the agreed $/hr.', layover: 'Agreed per-day layover rate × days held.', tonu: 'Flat TONU rate from the rate card agreed at posting.', lumper: 'Enter the receipt total and ATTACH the lumper receipt above — reimbursed in full.', driver_assist: 'Flat driver-assist rate from the agreed rate card.', stop_off: 'Flat extra-stop rate from the agreed rate card.', other: 'Enter the amount and attach proof above — dispatch verifies.' };
        const syncKind = () => { const need$ = sel.value === 'lumper' || sel.value === 'other'; amtIn.style.display = need$ ? '' : 'none'; rateHint.textContent = HINTS[sel.value] || ''; };
        sel.onchange = syncKind; syncKind();
        const send = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
          const _b = ev.currentTarget; _b.disabled = true; _b.textContent = 'Filing…';
          try {
            const r0 = await carrierRequestAccessorial(t.id, sel.value, note.value.trim() || null, amtIn.value ? Number(amtIn.value) : null);
            lbToast((r0 && r0.note) || 'Claim filed with your recorded arrive/depart times and GPS attached as proof. Dispatch will review it.', 'success', 'Claim submitted ✓');
            accW.innerHTML = ''; accBtn.click();
          } catch (e) { _b.disabled = false; _b.textContent = 'File claim'; lbToast((e && e.message) || 'Could not file the claim.', 'urgent', 'Claim failed'); }
        } }, 'File claim');
        const note = h('input', { class: 'cp-in', placeholder: 'What happened? (e.g. held 3 hours at dock)' });
        accW.appendChild(h('div', { class: 'cp-inlineform' }, [
          list.length ? rows : h('div', { class: 'cp-row-s' }, 'No pay claims on this trip yet.'),
          h('div', { class: 'cp-row-s', style: 'margin-top:6px;font-weight:700' }, 'File a new claim — your Arrive/Depart stamps and GPS go with it automatically:'),
          packHost, proofRow, sel, amtIn, note, send, rateHint,
          h('div', { class: 'cp-row-s' }, 'Detention is auto-detected when you leave a stop past free time. TONU is auto-filed if a load is cancelled after your truck was committed.'),
        ]));
      } }, [icon('finance',15),' Pay claims']);
      // D-screens — generic renderer: any jsonb payload -> readable rows (objects/arrays flattened one level)
      const jr = (v) => {
        if (v === null || v === undefined || v === '') return '—';
        if (typeof v !== 'object') return String(v);
        if (Array.isArray(v)) return v.map(x => (typeof x === 'object' ? Object.entries(x).map(([k2, v2]) => k2 + ': ' + jr(v2)).join(' · ') : String(x))).join('  |  ') || '—';
        return Object.entries(v).map(([k2, v2]) => k2.replace(/_/g, ' ') + ': ' + jr(v2)).join(' · ');
      };
      const jsonCard = (obj, skip) => h('div', null, Object.entries(obj || {}).filter(([k2]) => !(skip || []).includes(k2)).map(([k2, v2]) =>
        h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t', style: 'text-transform:capitalize;min-width:140px' }, k2.replace(/_/g, ' ')), h('div', { class: 'cp-row-s', style: 'text-align:right' }, jr(v2))])));
      // D5 — properly formatted dispatch sheet (grouped) instead of a raw key/value dump.
      const dsRow = (label, val) => h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t', style: 'min-width:132px' }, label), h('div', { class: 'cp-row-s', style: 'text-align:right' }, (val === null || val === undefined || val === '') ? '—' : String(val))]);
      const dsSection = (title, rows) => h('div', { style: 'margin-top:14px' }, [h('div', { style: 'text-transform:uppercase;font-size:.7rem;letter-spacing:.09em;color:#64748b;font-weight:700;margin-bottom:4px' }, title)].concat(rows.filter(Boolean)));
      const dispatchSheetCard = (d) => {
        d = d || {}; const pk = d.pickup || {}, dl = d.delivery || {}, dr = d.driver || {}, det = d.detention || {};
        return h('div', null, [
          h('div', { style: 'background:var(--lbc-x-hero,linear-gradient(135deg,#0b1220,#12304f));color:var(--lbc-x-ink,#fff);border-radius:14px;padding:16px 18px' }, [
            h('div', { style: 'font-size:.7rem;letter-spacing:.11em;text-transform:uppercase;opacity:.7' }, (d.issued_by || 'LoadBoot Dispatch') + ' · dispatch sheet'),
            h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-top:5px' }, [
              h('div', { style: 'font-size:1.7rem;font-weight:800' }, money(d.agreed_rate || 0)),
              h('div', { style: 'text-align:right;font-size:.85rem;opacity:.9' }, [h('div', null, (d.loaded_miles ? String(d.loaded_miles) + ' mi loaded' : '— mi')), d.loaded_rpm ? h('div', null, '$' + d.loaded_rpm + '/mi') : '']),
            ]),
            h('div', { style: 'font-size:.75rem;opacity:.7;margin-top:4px' }, 'Deadhead: ' + (d.deadhead_note || '—') + '  ·  Load ' + (d.load_number ? String(d.load_number).slice(0, 8) : '—')),
          ]),
          dsSection('Pickup', [dsRow('Address', pk.address), dsRow('Date', pk.date), dsRow('Window', pk.window), dsRow('Appointment', pk.appointment_required ? 'Required' : 'FCFS / window'), dsRow('Reference', pk.reference)]),
          dsSection('Delivery', [dsRow('Address', dl.address), dsRow('Date', dl.date), dsRow('Window', dl.window)]),
          dsSection('Freight', [dsRow('Commodity', d.commodity), dsRow('Weight', d.weight), dsRow('Equipment', d.equipment)]),
          dsSection('Truck & driver', [dsRow('Driver', dr.name), dsRow('Phone', dr.phone), dsRow('Truck #', d.truck_no), dsRow('Trailer #', d.trailer_no)]),
          dsSection('Accessorial rates', [dsRow('Detention', (det.rate_per_hr ? '$' + det.rate_per_hr + '/hr' : '—') + (det.free_hours ? ' after ' + det.free_hours + 'h free' : '')), dsRow('How', det.how), dsRow('Layover', d.layover ? '$' + d.layover + '/day' : '—'), dsRow('TONU', d.tonu ? '$' + d.tonu : '—'), dsRow('Lumper', d.lumper_process)]),
          dsSection('Documents to collect', (d.documents_to_collect || []).map(x => h('div', { class: 'cp-row-s', style: 'padding:2px 0' }, '• ' + x))),
          dsSection('Tracking & POD', [h('div', { class: 'cp-row-s' }, d.tracking_instructions || ''), h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, d.pod_instructions || '')]),
          d.special_instructions ? dsSection('Special instructions', [h('div', { class: 'cp-row-s' }, d.special_instructions)]) : null,
          h('div', { style: 'margin-top:12px;display:flex;gap:8px;flex-wrap:wrap' }, [d.rate_confirmation_attached ? h('span', { class: 'cp-pill green' }, 'RC attached') : h('span', { class: 'cp-pill gray' }, 'No RC'), d.rc_acknowledged ? h('span', { class: 'cp-pill green' }, 'RC acknowledged') : '']),
        ].filter(Boolean));
      };
      const sheetBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        const host = h('div', { class: 'cp-muted' }, 'Loading…'); openModal('Dispatch sheet', [host]);
        try { const d0 = await dispatchSheet(t.id); mount(host, h('div', null, [h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-bottom:10px;background:#0883F7', onClick: () => printDispatchSheet(d0) }, '⬇ Download PDF'), dispatchSheetCard(d0)])); } catch (e) { mount(host, h('div', { class: 'cp-err' }, (e && e.message) || 'Could not load.')); }
      } }, [icon('clipboard',15),' Dispatch sheet']);
      const rcBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        const host = h('div', { class: 'cp-muted' }, 'Loading…'); openModal('Rate confirmation (immutable)', [host]);
        try {
          const d0 = await myRateConfirmation(t.id);
          const ackB = d0.acknowledged ? h('span', { class: 'cp-pill green' }, 'Acknowledged ✓') : h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
            ev.currentTarget.disabled = true;
            try { const _ct3821 = ev.currentTarget; await acknowledgeRC(t.id); _ct3821.textContent = 'Acknowledged ✓'; } catch (e) { _ct3821.disabled = false; alert((e && e.message) || 'Failed'); }
          } }, 'Acknowledge RC');
          mount(host, h('div', null, [h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-bottom:10px;background:#0883F7', onClick: () => openPrintable('Rate Confirmation', 'RATE CONFIRMATION', [{ rows: Object.entries(d0.rc || {}).map(([k, v]) => [k.replace(/_/g, ' '), jr(v)]) }, { note: d0.note || '' }]) }, '⬇ Download PDF'), jsonCard(d0.rc, []), h('div', { style: 'margin-top:10px' }, ackB), h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, d0.note || '')]));
        } catch (e) { mount(host, h('div', { class: 'cp-err' }, (e && e.message) || 'Could not load.')); }
      } }, [icon('receipt',15),' Rate con']);
      const packBtn = (t.status === 'delivered' || t.status === 'invoiced') ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        const host = h('div', { class: 'cp-muted' }, 'Loading…'); openModal('Delivery document pack', [host]);
        try {
          const d0 = await deliveryDocPack(t.id);
          mount(host, h('div', null, [
            h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-bottom:10px;background:#0883F7', onClick: () => openPrintable('Delivery Documents', 'DELIVERY PACK', [{ h: 'Required', rows: Object.entries(d0.required || {}).map(([k, v]) => [k.replace(/_/g, ' '), jr(v)]) }, { h: 'Conditional', rows: Object.entries(d0.conditional || {}).map(([k, v]) => [k.replace(/_/g, ' '), jr(v)]) }, { note: d0.retention_note || '' }]) }, '⬇ Download PDF'),
            h('div', { class: 'cp-row' }, [h('b', null, 'Invoice packet'), h('span', { class: 'cp-pill ' + ((d0.packet_ready) ? 'green' : 'amber') }, d0.packet_ready ? 'READY' : 'INCOMPLETE')]),
            h('h4', { style: 'margin:10px 0 4px' }, 'Required'), jsonCard(d0.required, []),
            h('h4', { style: 'margin:10px 0 4px' }, 'Conditional'), jsonCard(d0.conditional, []),
            h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, d0.retention_note || ''),
          ]));
        } catch (e) { mount(host, h('div', { class: 'cp-err' }, (e && e.message) || 'Could not load.')); }
      } }, [icon('loads',15),' Delivery docs']) : null;
      const history = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
        const host = h('div', { class: 'cp-muted' }, 'Loading…');
        openModal('Trip history', [host]);
        try {
          const ev = await pocketTripTimeline(t.id);
          mount(host, (ev && ev.length) ? h('div', null, ev.map(e => h('div', { class: 'cp-row' }, [
            h('div', null, [h('div', { class: 'cp-row-t', style: 'text-transform:capitalize' }, e.to_status ? (e.from_status || '?') + ' → ' + e.to_status : (e.kind || 'event')), e.note ? h('div', { class: 'cp-row-s' }, e.note) : null].filter(Boolean)),
            h('span', { class: 'cp-row-s' }, new Date(e.created_at).toLocaleString()),
          ]))) : h('div', { class: 'cp-muted' }, 'No history yet.'));
        } catch (e) { mount(host, h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load history.')); }
      } }, '🕑 History');
      const _g = Number(t.rate || 0), _fee = Math.round(_g * 0.05 * 100) / 100, _net = Math.round((_g - _fee) * 100) / 100, _rpm = t.miles ? (_g / Number(t.miles)) : null;
      const settleBtn = h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#f97316;color:#0b1b33', onClick: () => {
        openModal('Trip settlement \u2014 ' + (t.origin || '') + ' \u2192 ' + (t.destination || ''), [
          h('div', { class: 'cp-row' }, [h('span', null, 'Gross (linehaul)'), h('b', null, money(_g))]),
          h('div', { class: 'cp-row' }, [h('span', null, 'LoadBoot fee (5%)'), h('span', null, '-' + money(_fee))]),
          h('div', { class: 'cp-row' }, [h('b', null, 'Net to you'), h('b', { style: 'color:#16a34a' }, money(_net))]),
          t.miles ? h('div', { class: 'cp-row' }, [h('span', null, 'Miles / RPM'), h('span', null, t.miles + ' mi \u00b7 $' + _rpm.toFixed(2) + '/mi')]) : null,
          h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:10px;background:#0883F7', onClick: () => openPrintable('Trip Settlement', 'SETTLEMENT', [{ rows: [['Lane', (t.origin || '') + ' \u2192 ' + (t.destination || '')], ['Status', t.status || ''], ['Gross', money(_g)], ['Dispatch fee (5%)', '-' + money(_fee)], ['Net to carrier', money(_net)], ['Miles', t.miles ? String(t.miles) : '\u2014'], ['RPM', _rpm ? ('$' + _rpm.toFixed(2) + '/mi') : '\u2014']] }, { note: 'Add fuel/tolls/other expenses in Finance for the full trip P&L.' }]) }, '\u2b07 Download PDF'),
          h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:6px', onClick: () => go('finance') }, 'Full P&L in Finance \u2192'),
        ].filter(Boolean));
      } }, '\ud83d\udcb0 Settlement');
      // ---- PREMIUM CARD: hero strip (route, rate, countdown, big map button) + collapsed tools ----
      const abRow = (color, letter, txt) => h('div', { style: 'display:flex;align-items:center;gap:9px;padding:3px 0' }, [
        h('span', { style: 'width:19px;height:19px;border-radius:50%;background:' + color + ';color:#ffffff;font-weight:900;font-size:11px;display:inline-flex;align-items:center;justify-content:center;flex:none' }, letter),
        h('span', { style: 'font-weight:700;font-size:.92rem;color:var(--lbc-x-ink,#eef3fb)' }, txt || '—'),
      ]);
      let cdEl = null;
      if (active && t.pickup_mode !== 'fcfs' && (t.scheduled_pickup || t.scheduled_delivery)) {
        const toPickup = t.status === 'planned' || t.status === 'dispatched';
        const tgt = new Date(toPickup ? t.scheduled_pickup : (t.scheduled_delivery || t.scheduled_pickup)).getTime();
        cdEl = h('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding:10px 13px;border-radius:12px;background:rgba(252,83,5,.08);border:1px solid rgba(252,83,5,.25)' });
        const lbl = h('span', { style: 'color:var(--lbc-x-ink3,#8ea2c3);font-size:.78rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase' }, toPickup ? '\u23f1 Pickup in' : '\u23f1 Delivery in');
        const val = h('b', { style: 'font-size:1.15rem;color:var(--lbc-x-warn,#FC5305);font-variant-numeric:tabular-nums' }, '\u2014');
        cdEl.append(lbl, val);
        let _wasConn = false;
        const tick = () => {
          if (cdEl.isConnected) _wasConn = true;
          else { if (_wasConn) clearInterval(iv); return; }
          let d2 = Math.floor((tgt - Date.now()) / 1000);
          const late = d2 < 0; if (late) d2 = -d2;
          const hh = Math.floor(d2 / 3600), mm = Math.floor((d2 % 3600) / 60), ss = d2 % 60;
          val.textContent = hh >= 48 ? Math.floor(hh / 24) + ' d ' + (hh % 24) + ' h' : String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');  // ux-audit C9: "-130:26:25" read as a negative clock; the label already says overdue
          if (late) { val.style.color = 'var(--lbc-x-danger,#f87171)'; lbl.textContent = toPickup ? '\u26a0 Pickup overdue by' : '\u26a0 Delivery overdue by'; cdEl.style.background = 'rgba(239,68,68,.10)'; cdEl.style.borderColor = 'rgba(239,68,68,.35)'; }
        };
        const iv = setInterval(tick, 1000); tick();
      }
      const riskEl = h('div');
      if (active && (t.status === 'planned' || t.status === 'dispatched')) {
        (async () => {
          let a; try { a = await tripPickupStatus(t.id); } catch (_) { return; }
          if (!a || (a.risk !== 'at_risk' && a.risk !== 'late')) return;
          const isLate = a.risk === 'late';
          const bd = isLate ? 'var(--lbc-x-danger,#ef4444)' : 'var(--lbc-x-gold,#f59e0b)', bg = isLate ? 'rgba(239,68,68,.12)' : 'rgba(245,158,11,.12)', col = isLate ? 'var(--lbc-x-danger,#fca5a5)' : 'var(--lbc-x-gold,#fcd34d)';
          mount(riskEl, h('div', { style: 'margin-top:10px;padding:11px 13px;border-radius:12px;background:' + bg + ';border:1px solid ' + bd + ';color:' + col }, [
            h('div', { style: 'font-weight:800;font-size:.95rem' }, isLate ? '\ud83d\udd34 You are LATE to pickup' : '\u23f1 Roll now \u2014 pickup at risk'),
            h('div', { style: 'font-size:.82rem;margin-top:3px;line-height:1.5' }, (a.distance_mi ? '~' + a.distance_mi + ' mi to pickup \u00b7 ~' + a.eta_h + 'h drive. ' : '') + (isLate ? 'You have not moved toward pickup in time \u2014 move now, or tap \u201c\u26a0 Report issue \u2192 Emergency\u201d if you broke down. The broker may cancel (no TONU if you never moved).' : 'Depart now to make the pickup window.')),
          ]));
        })();
      }
      if (liveMap) {
        liveMap.className = '';
        liveMap.style.cssText = 'width:100%;border:0;border-radius:14px;padding:14px;margin-top:10px;font-size:1rem;font-weight:900;cursor:pointer;background:#FC5305;color:#ffffff;box-shadow:0 0 18px rgba(252,83,5,.3);font-family:Manrope,sans-serif';
        liveMap.textContent = t.status === 'planned' ? '\u25b6  Start your trip' : '\ud83d\uddfa  Continue live trip';
      }
      const hero = h('div', { style: 'background:var(--lbc-x-hero,linear-gradient(135deg,#0b1220,#13253f));border-radius:16px;padding:15px 16px 14px' }, [
        h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:10px' }, [
          h('div', { style: 'min-width:0' }, [abRow('#0883F7', 'A', t.origin), abRow('#FC5305', 'B', t.destination)]),
          h('div', { style: 'text-align:right;flex:none' }, [
            h('div', { style: 'font-size:1.35rem;font-weight:900;color:var(--lbc-x-ink,#fff)' }, money(t.rate || 0)),
            pill(t.status),
          ]),
        ]),
        t.pickup_mode === 'fcfs' && active ? h('div', { style: 'margin-top:10px;padding:9px 13px;border-radius:12px;background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.3);color:var(--lbc-x-gold,#fbbf24);font-size:.82rem;font-weight:800' }, '\u26a1 FCFS \u2014 first come, first served \u00b7 no appointment clock, arrive within the window') : null,
        riskEl, cdEl, liveMap,
      ].filter(Boolean));
      const loadDetBtn = t.load_id ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => showLoadDetail(t.load_id) }, '\ud83d\udd0d Load details') : null;
      const dpackBtn = h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#16a34a', onClick: async () => {
        const host9 = h('div', null, h('div', { class: 'cp-muted' }, 'Opening your dispatch pack\u2026'));
        openModal('\ud83d\udd13 Dispatch pack \u2014 unlocked for this booking', [host9]);
        let pk9; try { pk9 = await pocketTripDocs(t.id); } catch (e9) { mount(host9, h('div', { class: 'cp-muted' }, (e9 && e9.message) || 'Could not load.')); return; }
        const r9 = (k9, v9, miss9) => h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed rgba(148,163,184,.25);font-size:.86rem;flex-wrap:wrap' }, [
          h('span', { style: 'opacity:.75' }, k9), v9 ? h('b', { style: 'text-align:right' }, v9) : h('span', { style: 'color:var(--lbc-x-gold,#fbbf24);font-weight:700' }, miss9 || 'pending from broker')]);
        mount(host9, h('div', null, [
          r9('\ud83d\udccd Pickup address', pk9.origin_full), r9('\ud83d\udccd Delivery address', pk9.destination_full),
          r9('\ud83d\udce6 Pickup / PU number', pk9.pickup_number), r9('\ud83c\udfc1 Delivery number', pk9.delivery_number),
          r9('\ud83d\udcc5 Appointment', pk9.appointment),
          r9('\ud83e\uddfe Rate confirmation', pk9.rate_con_executed ? 'Executed \u2713 (open Rate con in Documents & tools to view/acknowledge)' : null, 'being executed'),
          pk9.reference ? r9('Reference', pk9.reference) : null,
          (pk9.broker_name && pk9.broker_packet && pk9.broker_packet.length) ? h('div', { style: 'margin-top:12px;padding-top:10px;border-top:1px solid rgba(148,163,184,.3)' }, [
            h('div', { style: 'font-weight:800;margin-bottom:6px' }, '\ud83c\udfe2 Broker packet \u2014 ' + pk9.broker_name + ' (LoadBoot-verified)'),
            ...pk9.broker_packet.map(bp9 => h('div', { style: 'display:flex;justify-content:space-between;font-size:.82rem;padding:3px 0' }, [
              h('span', { style: 'opacity:.75' }, bp9.label),
              h('b', { style: 'color:' + (bp9.status === 'verified' ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-gold,#fbbf24)') }, bp9.status === 'verified' ? '\u2713 verified' : bp9.status),
            ])),
            h('div', { class: 'cp-muted', style: 'font-size:.74rem;margin-top:6px' }, (pk9.payments_note || '') + ' Original broker files are held & verified by LoadBoot.'),
            h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px;width:100%', onClick: async (ev9) => {
              const b9 = ev9.currentTarget; b9.disabled = true; b9.textContent = 'Requesting\u2026';
              try { const r9 = await requestPacketCopies(t.id); lbToast(r9.note || 'We will send a copy of the broker packet to your email shortly.', 'success', '\ud83d\udcec Request received'); b9.textContent = '\u2713 Requested \u2014 check your email'; }
              catch (e9) { b9.disabled = false; b9.textContent = '\ud83d\udcec Request copies by email'; lbToast((e9 && e9.message) || 'Could not request.', 'urgent', 'Failed'); }
            } }, '\ud83d\udcec Request copies by email'),
          ]) : null,
        ].filter(Boolean)));
      } }, '\ud83d\udce6 Dispatch pack');
      // 2026-08 audit: Uber-pattern contact action right on the trip card.
      const contactBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
        let close9 = null;
        close9 = openModal('Contact dispatch', [
          h('div', { class: 'cp-row-s', style: 'margin-bottom:10px' }, 'A person answers — dispatch is on call for active loads.'),
          h('a', { class: 'cp-btn', style: 'display:block;text-align:center;margin-bottom:8px;text-decoration:none', href: 'tel:+18153651168' }, '📞💬 Call or WhatsApp dispatch'),
          document.querySelector('.lbc-fab') ? h('button', { class: 'cp-btn ghost', style: 'width:100%', onClick: () => { if (close9) close9(); const f9 = document.querySelector('.lbc-fab'); if (f9) f9.click(); } }, '💬 Live chat') : null,
          h('button', { class: 'cp-btn ghost', style: 'width:100%;margin-top:8px', onClick: () => { if (close9) close9(); go('support'); } }, '🎫 Open a support ticket'),
        ].filter(Boolean));
      } }, '📞 Contact');
      const chips = h('div', { class: 'cp-trip-actions', style: 'margin-top:10px', 'data-tour': 'trip-actions' }, [confirm, start, deliver, loadDetBtn, dpackBtn, dwell, accBtn, pod, issue, emergency, contactBtn, cancelBtn].filter(Boolean));
      const moreW = h('div', { style: 'display:none' }, [h('div', { class: 'cp-trip-actions' }, [settleBtn, sheetBtn, rcBtn, packBtn, history, nav, share, live, assign, reloadBtn, rateBtn].filter(Boolean))]);
      const moreT = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'width:100%;margin-top:8px', onClick: (ev) => {
        const open = moreW.style.display !== 'none';
        moreW.style.display = open ? 'none' : 'block';
        ev.currentTarget.textContent = open ? '\ud83d\udcc1 Documents & tools \u25be' : '\ud83d\udcc1 Documents & tools \u25b4';
      } }, '\ud83d\udcc1 Documents & tools \u25be');
      const _fmtT = (x) => x ? new Date(x).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
      const _late = (act, sch) => {
        if (!act || !sch || t.pickup_mode === 'fcfs') return '';
        const m2 = Math.round((new Date(act) - new Date(sch)) / 60000);
        return m2 > 5 ? ' \u00b7 ' + (m2 >= 60 ? Math.floor(m2 / 60) + 'h ' + (m2 % 60) + 'm' : m2 + 'm') + ' late' : ' \u00b7 on time';
      };
      const _tRow = (label2, sch, act) => (sch || act) ? h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:2px 0' }, [
        h('span', { class: 'cp-row-s', style: 'font-weight:800' }, label2),
        h('span', { class: 'cp-row-s', style: 'text-align:right' }, [act ? '\u2713 ' + _fmtT(act) : (sch ? 'due ' + _fmtT(sch) : '\u2014'),
          h('span', { style: (_late(act, sch).includes('late') ? 'color:var(--lbc-x-danger,#f87171)' : 'color:var(--lbc-x-ok,#4ade80)') + ';font-weight:800' }, _late(act, sch))]),
      ]) : null;
      const timesEl = (t.started_at || t.delivered_at || t.scheduled_pickup) ? h('div', { style: 'margin:6px 0 2px;padding:8px 12px;border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:12px' }, [
        _tRow('Pickup' + (t.pickup_mode === 'fcfs' ? ' (FCFS)' : ''), t.scheduled_pickup, t.started_at),
        _tRow('Delivery', t.scheduled_delivery, t.delivered_at),
      ].filter(Boolean)) : null;
      const _cancelled = /cancel/.test(String(t.status || '').toLowerCase());
      const _ev = t.cancel_evidence || {};
      const _faultCarrier = t.cancel_fault === 'carrier';
      const _stale = t.cancel_fault === 'stale_load' || (t.cancel_evidence && t.cancel_evidence.stale);
      const _fmtEv = (v) => { try { return new Date(v).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (_) { return v; } };
      const tonuEvidence = (_cancelled && t.cancel_fault && t.cancelled_by === 'broker') ? (_faultCarrier
        ? h('div', { style: 'margin-top:9px;padding:11px 13px;border-radius:11px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4)' }, [
            h('div', { style: 'font-weight:800;color:var(--lbc-x-danger,#fca5a5);font-size:.9rem' }, '⛔ No TONU — you cannot claim this load'),
            h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'It was cancelled because your truck did not move toward pickup in time. Under the signed rate confirmation, a late / no-show carrier does NOT qualify for TONU — this is decided from your GPS, not opinion.'),
            h('div', { style: 'margin-top:8px;padding:9px 11px;border-radius:9px;background:rgba(0,0,0,.25)' }, [
              h('div', { style: 'font-weight:700;font-size:.78rem;color:var(--lbc-x-ink,#e5edf8);margin-bottom:3px' }, [icon('pin',15),' GPS evidence recorded at cancellation']),
              _ev.distance_mi != null ? h('div', { class: 'cp-row-s' }, '• Truck was ~' + _ev.distance_mi + ' mi from pickup and ' + (_ev.moving ? 'moving' : 'NOT moving toward it')) : null,
              _ev.must_depart_by ? h('div', { class: 'cp-row-s' }, '• You had to depart by ' + _fmtEv(_ev.must_depart_by) + ' to make the appointment') : null,
              (_ev.hours_to_pickup != null) ? h('div', { class: 'cp-row-s' }, '• Pickup was ' + (Number(_ev.hours_to_pickup) < 0 ? Math.abs(Math.round(_ev.hours_to_pickup)) + 'h overdue' : 'in ' + Math.round(_ev.hours_to_pickup) + 'h') + ' when the load was cancelled') : null,
              (_ev.eta_h != null) ? h('div', { class: 'cp-row-s' }, '• Your ETA to pickup was ~' + _ev.eta_h + 'h — too late for the window') : null,
            ].filter(Boolean)),
            h('div', { class: 'cp-row-s', style: 'margin-top:7px' }, 'Was this a verified breakdown or emergency? Use “⚠ Report issue → Emergency” to appeal — a proven emergency is never penalised.'),
          ].filter(Boolean))
        : h('div', { style: 'margin-top:9px;padding:11px 13px;border-radius:11px;background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.4)' }, [
            h('div', { style: 'font-weight:800;color:var(--lbc-x-ok,#4ade80);font-size:.9rem' }, _stale ? '✓ TONU owed — this load was already stale' : '✓ TONU filed for you — you were on track'),
            h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, _stale ? 'This load’s pickup time had ALREADY passed when you booked it — the lateness isn’t yours, it was a stale listing. So a TONU is owed and it does NOT count against your reliability. A claim was auto-filed; dispatch reviews it.' : 'Your GPS showed you were moving toward pickup and on time, so the broker cancelling means a TONU is owed. A claim was auto-filed with your evidence — dispatch will review it. This does NOT count against your health. Open “💰 Pay claims” below to track it.'),
          ].filter(Boolean))
      ) : null;
      const cancelInfo = _cancelled ? h('div', { style: 'margin:8px 2px 2px;padding:11px 13px;border-radius:12px;background:rgba(239,68,68,.08);border:1px solid rgba(239,68,68,.28)' }, [
        h('div', { style: 'font-weight:800;color:var(--lbc-x-danger,#f87171);font-size:.92rem' }, t.cancelled_by === 'broker' ? '✕ Cancelled by the broker' : '✕ Trip cancelled'),
        t.cancel_reason ? h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, 'Reason: ' + t.cancel_reason) : null,
        tonuEvidence,
        h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'This load is no longer assigned to you. Pick up a replacement on the Load Board.'),
        h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#0883F7;color:#fff;margin-top:9px', onClick: () => { location.hash = '#loads'; } }, '🔎 Browse Load Board'),
      ].filter(Boolean)) : null;
      return h('div', { class: 'cp-trip', 'data-trip': String(t.id || '') }, [
        hero,
        tripStepper(t.status),
        cancelInfo,
        timesEl,
        chips, moreT, moreW, fw, podW, dwellW, accW, reloadW, rateW,
      ].filter(Boolean));
    };
      // ux-audit 2026-09 C2 — on a phone a finished trip (delivered / cancelled) after the first two is one slim
      // row: lane · rate · status · date. "Details" swaps in the full card (POD, docs & tools, claims) — nothing removed.
      const done9 = !/planned|dispatched|in_transit/.test(String(t.status || ''));
      if (!(PHONE9 && done9 && ++doneSeen9 > 2)) return cardOf();
      const when9 = t.delivered_at || t.updated_at || t.created_at; const d9 = when9 ? new Date(when9).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
      const slim9 = h('div', { class: 'cp-trip cp-trip-slim', 'data-trip': String(t.id || '') }, [
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px' }, [
          h('div', { style: 'min-width:0' }, [
            h('div', { class: 'cp-row-t', style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, (t.origin || '') + ' \u2192 ' + (t.destination || '')),
            h('div', { class: 'cp-row-s' }, [pill(t.status), d9 ? ' \u00b7 ' + d9 : '']),
          ]),
          h('div', { style: 'text-align:right;flex:none' }, [
            h('div', { style: 'font-weight:900' }, money(t.rate || 0)),
            h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:4px', onClick: () => { try { slim9.replaceWith(cardOf()); } catch (_) {} } }, 'Details \u25be'),
          ]),
        ]),
      ]);
      return slim9;
    })]));

    // Emergency / delivery-reschedule request — REQUIRES a defined category, a detailed reason and proof.
    // Goes to Command Center for review (urgent, red). Emergencies are for genuine, evidenced situations only.
    function openEmergency(t) {
      const CATS = [['breakdown', 'Truck breakdown'], ['accident', 'Accident'], ['weather', 'Severe weather'], ['medical', 'Medical emergency'], ['road_closure', 'Road closure'], ['hours_of_service', 'Out of hours (HOS)'], ['mechanical', 'Mechanical failure'], ['theft', 'Theft'], ['other', 'Other (explain)']];
      const cat = h('select', { class: 'cp-in' }, CATS.map(([v, l]) => h('option', { value: v }, l)));
      const reason = h('textarea', { class: 'cp-in', rows: '3', placeholder: 'Exactly what happened, where, and what you need (min 10 characters).' });
      const proof = h('input', { class: 'cp-in', placeholder: 'Or paste a proof link — tow receipt or police report, if no photo' });
      const photo = h('input', { class: 'cp-in', type: 'file', accept: 'image/*', capture: 'environment' });
      const resched = h('input', { class: 'cp-in', type: 'datetime-local' });
      const msg = h('div', { class: 'cp-err' });
      let closeModal;
      const send = h('button', { class: 'cp-btn', onClick: async () => {
        msg.textContent = ''; msg.className = 'cp-err';
        if (reason.value.trim().length < 10) { msg.textContent = 'Please give a detailed reason (min 10 characters).'; return; }
        const pf = photo.files && photo.files[0];
        if (!pf && !proof.value.trim()) { msg.textContent = 'Attach a photo of the situation, or paste a proof link.'; return; }
        send.disabled = true; send.textContent = 'Submitting…';
        try {
          let ref = proof.value.trim();
          if (pf) { const m = await uploadPodDocument(pf, t.id); ref = m.path; }
          await tripEmergencyRequest({ trip: t.id, category: cat.value, reason: reason.value.trim(), proof_ref: ref, reschedule_to: resched.value || null });
          if (closeModal) closeModal();
          alert('Emergency submitted to dispatch. You will be notified once it is reviewed.');
        } catch (e) { send.disabled = false; send.textContent = 'Submit emergency'; msg.textContent = (e && e.message) || 'Could not submit.'; }
      } }, 'Submit emergency');
      closeModal = openModal('🚨 Report an emergency', [
        h('p', { class: 'cp-row-s' }, 'Only for genuine, evidenced emergencies. Every request needs a category, a detailed reason and proof, and is reviewed by dispatch.'),
        h('label', { class: 'cp-row-t' }, 'Category'), cat,
        h('label', { class: 'cp-row-t', style: 'margin-top:8px;display:block' }, 'What happened'), reason,
        h('label', { class: 'cp-row-t', style: 'margin-top:8px;display:block' }, '📷 Photo proof (opens camera on phone)'), photo,
        h('label', { class: 'cp-row-t', style: 'margin-top:8px;display:block' }, 'Proof link (if no photo)'), proof,
        h('label', { class: 'cp-row-t', style: 'margin-top:8px;display:block' }, 'Requested new delivery time (optional)'), resched,
        msg, h('div', { style: 'margin-top:10px' }, send),
      ]);
    }

    async function assignTrip(t) {
      let drivers = [], trucks = [];
      try { [drivers, trucks] = await Promise.all([pocketDrivers(), pocketTrucks()]); } catch (_) {}
      if (!drivers.length && !trucks.length) {
        openModal('Assign driver / truck', [h('p', { class: 'cp-row-s' }, 'Add a driver or truck in the Fleet tab first, then come back to assign one to this trip.'), h('button', { class: 'cp-btn cp-btn-sm', onClick: () => go('fleet') }, 'Go to Fleet')]);
        return;
      }
      let _tripTruckDrivers = {}; pocketTruckDrivers().then((m) => { _tripTruckDrivers = m || {}; }).catch(() => {});
      const dSel = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'No change / unassigned')].concat(drivers.map(d => h('option', { value: d.id }, d.name))));
      const tSel = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'No change / unassigned')].concat(trucks.map(tr => h('option', { value: tr.id }, 'Unit ' + tr.unit_no + (tr.equipment ? ' · ' + tr.equipment : '')))));
      tSel.onchange = () => { const dv = _tripTruckDrivers[tSel.value]; if (dv && !dSel.value && [...dSel.options].some((o) => o.value === dv)) dSel.value = dv; };   // bl_fleet_0592: the truck's own driver is the default
      // bl_drv_0345a: who is at the wheel decides whose phone reports the truck (owner phone is refused otherwise).
      const whoMe = h('input', { type: 'radio', name: 'lb-who', value: 'me' }), whoDrv = h('input', { type: 'radio', name: 'lb-who', value: 'driver' });
      (t.driven_by_owner ? whoMe : whoDrv).checked = true;
      const who = h('div', { class: 'cp-who' }, [
        h('label', null, [whoDrv, h('span', null, [h('b', null, 'A driver from my fleet'), h('small', null, 'Their phone reports the truck; the owner portal does not track this load')])]),
        h('label', null, [whoMe, h('span', null, [h('b', null, 'Me — I’m driving this load myself'), h('small', null, 'Your phone reports the truck (owner-operator)')])]),
      ]);
      const save = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Saving…';
        try { await pocketAssignTrip({ trip: t.id, driver: dSel.value || null, truck: tSel.value || null }); try { await tripSetDriving(t.id, whoMe.checked); } catch (_) {} _notDriving.delete(t.id); loadTrips(); }
        catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Save'; alert((e && e.message) || 'Could not assign.'); }
      } }, 'Save');
      openModal('Assign driver / truck', [h('label', { class: 'cp-row-s' }, 'Who is driving?'), who, h('label', { class: 'cp-row-s' }, 'Driver'), dSel, h('label', { class: 'cp-row-s' }, 'Truck'), tSel, save]);
    }
  }
  let _liveWatch = null, _liveTrip = null;
  window.__lbStopLive = (trip) => { if (_liveWatch != null && (_liveTrip === trip || trip == null)) { try { navigator.geolocation.clearWatch(_liveWatch); } catch (_) {} _liveWatch = null; _liveTrip = null; } };
  function ensureLiveLoc(tripId) {
    // bl_drv_0345a: the server refuses an owner phone for a trip whose linked driver is at the wheel (OWNER_NOT_DRIVING).
    // Remember it per trip, stop the watcher, tell the owner once — instead of retrying every few seconds.
    // MANDATORY tracking: auto-starts with the trip, survives reloads, stops only at delivery.
    if (!navigator.geolocation) return;
    if (_liveWatch != null && _liveTrip === tripId) return;
    if (_liveWatch != null) { try { navigator.geolocation.clearWatch(_liveWatch); } catch (_) {} _liveWatch = null; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try { await pocketSetConsent(tripId, true); } catch (_) {}
      if (!window.__lbSimOn) { try { await postLoc(tripId, pos.coords.latitude, pos.coords.longitude, 'portal'); } catch (_) {} }
      if (_notDriving.has(tripId)) return;
      _liveTrip = tripId;
      _liveWatch = navigator.geolocation.watchPosition(async (p9) => {
        if (window.__lbSimOn) return; // simulator owns the trip position while running
        try { await postLoc(tripId, p9.coords.latitude, p9.coords.longitude, 'portal'); } catch (_) {}
      }, () => {}, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
      try { lbToast('Live tracking started automatically \u2014 it stays on until delivery (required by the rate confirmation).', 'success', '\ud83d\udef0 Tracking ON'); } catch (_) {}
    }, () => {}, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  }
  function stopLiveLoc() {
    if (_liveWatch != null) { try { navigator.geolocation.clearWatch(_liveWatch); } catch (_) {} }
    _liveWatch = null; _liveTrip = null;
  }
  // BACKGROUND-PROOF tracking: start on ANY portal entry (not just dashboard/trips render),
  // and the moment the driver returns from Google Maps / another app, push a fresh fix instantly.
  (async () => {
    try {
      const tr9 = await pocketTrips(10);
      const a9 = (tr9 || []).find((r9) => /planned|dispatched|in_transit/.test(String(r9.status || '')));
      if (a9) ensureLiveLoc(a9.id);
    } catch (_) {}
  })();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !_liveTrip || window.__lbSimOn) return;
    try {
      navigator.geolocation.getCurrentPosition((p9) => {
        try { postLoc(_liveTrip, p9.coords.latitude, p9.coords.longitude, 'portal-resume'); } catch (_) {}
      }, () => {}, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    } catch (_) {}
  });
  function toggleLiveLoc(ev, tripId) {
    // Continuous GPS trail while driving (ported from Carrier Pocket). One trip at a time;
    // consent is recorded server-side before the first ping; tap again to stop.
    const btn = ev.currentTarget;
    if (_liveWatch != null && _liveTrip === tripId) {
      try { navigator.geolocation.clearWatch(_liveWatch); } catch (_) {}
      _liveWatch = null; _liveTrip = null;
      btn.textContent = '🛰 Live tracking'; btn.classList.remove('on'); return;
    }
    if (!navigator.geolocation) { btn.textContent = 'GPS not available'; return; }
    if (_liveWatch != null) { try { navigator.geolocation.clearWatch(_liveWatch); } catch (_) {} _liveWatch = null; }
    btn.disabled = true; btn.textContent = 'Starting…';
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try { await pocketSetConsent(tripId, true); } catch (_) {}
      try { await postLoc(tripId, pos.coords.latitude, pos.coords.longitude, 'portal'); } catch (_) {}
      _liveTrip = tripId;
      _liveWatch = navigator.geolocation.watchPosition(async (p) => {
        try { await postLoc(tripId, p.coords.latitude, p.coords.longitude, 'portal'); } catch (_) {}
      }, () => {}, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
      btn.disabled = false; btn.textContent = '🛰 Tracking ON — tap to stop'; btn.classList.add('on');
    }, () => { btn.disabled = false; btn.textContent = 'Permission denied'; }, { enableHighAccuracy: true, timeout: 10000 });
  }
  function shareLoc(ev, tripId) {
    const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Locating…';
    if (!navigator.geolocation) { btn.textContent = 'GPS not available'; return; }
    navigator.geolocation.getCurrentPosition(async (pos) => { try { await pocketSetConsent(tripId, true); await postLoc(tripId, pos.coords.latitude, pos.coords.longitude, 'portal'); btn.textContent = '📍 Shared ✓'; } catch (x) { btn.textContent = 'Could not share'; btn.disabled = false; } }, () => { btn.textContent = 'Permission denied'; btn.disabled = false; }, { enableHighAccuracy: true, timeout: 10000 });
  }

  /* ----- Proof of delivery (desktop: drag-and-drop; mobile: file/camera picker) ----- */
  const POD_OK = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  const podBytes = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  async function showCarrierPod(t, host) {
    const box = h('div', { class: 'cp-pod' });
    mount(host, box);
    await renderPod();

    async function renderPod() {
      mount(box, h('div', { class: 'cp-muted' }, 'Loading proof of delivery…'));
      let pods; try { pods = await pocketTripPods(t.id); }
      catch (e) { mount(box, h('div', { class: 'cp-row-s', style: 'color:var(--lb-red)' }, (e && e.message) || 'Could not load proof of delivery.')); return; }
      pods = pods || [];
      const rows = pods.map((p, i) => h('div', { class: 'cp-row' }, [
        h('div', null, [
          h('div', { class: 'cp-row-t' }, (p.file_name || 'POD') + (i === 0 && pods.length > 1 ? ' · latest' : '')),
          h('div', { class: 'cp-row-s' }, 'Uploaded ' + new Date(p.created_at).toLocaleDateString()),
          (p.status === 'rejected' && p.review_note) ? h('div', { class: 'cp-row-s', style: 'color:var(--lb-red)' }, '✕ Rejected: ' + p.review_note) : null,
          (p.status === 'approved') ? h('div', { class: 'cp-row-s', style: 'color:var(--lb-green)' }, '✓ Approved by dispatch') : null,
        ].filter(Boolean)),
        pill(p.status || 'pending'),
      ]));
      const hasPending = pods.some(p => (p.status || 'pending') === 'pending');
      const hasApproved = pods.some(p => p.status === 'approved');
      const resubmit = pods[0] && pods[0].status === 'rejected';
      mount(box, h('div', null, [
        h('div', { class: 'cp-row-t', style: 'margin-bottom:6px' }, 'Proof of delivery'),
        rows.length ? h('div', null, rows) : h('div', { class: 'cp-muted' }, 'No POD uploaded yet for this trip.'),
        hasApproved
          ? h('div', { class: 'cp-row-s', style: 'color:var(--lb-green);padding-top:6px' }, 'An approved POD is on file — nothing more to do.')
          : podUploader({ hasPending, resubmit }),
      ].filter(Boolean)));
    }

    function podUploader(state) {
      let file = null, url = null;
      const wrap = h('div', { class: 'cp-podup' });
      const err = h('div', { class: 'cp-row-s', style: 'color:var(--lb-red)' });
      const prog = h('div', { class: 'cp-row-s' });
      const prev = h('div', { class: 'cp-podprev' });
      const input = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', style: 'display:none' });
      input.onchange = () => pick(input.files && input.files[0]);
      const up = h('button', { class: 'cp-btn cp-btn-sm', onClick: doUpload }, state.resubmit ? 'Re-upload POD' : 'Upload POD'); up.disabled = true;

      function clearPrev() { if (url) { URL.revokeObjectURL(url); url = null; } prev.innerHTML = ''; }
      function pick(f) {
        err.textContent = ''; prog.textContent = ''; clearPrev(); file = null; up.disabled = true;
        if (!f) return;
        if (!POD_OK.includes(f.type)) { err.textContent = 'Unsupported file type. Allowed: PDF, JPG, PNG, WEBP.'; return; }
        if (f.size <= 0) { err.textContent = 'That file is empty.'; return; }
        if (f.size > 10 * 1024 * 1024) { err.textContent = 'File is too large (' + podBytes(f.size) + '). Maximum is 10 MB.'; return; }
        file = f;
        const meta = h('div', { class: 'cp-row-s' }, f.name + ' · ' + podBytes(f.size));
        const rm = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { file = null; up.disabled = true; clearPrev(); } }, 'Remove');
        if (f.type.startsWith('image/')) { url = URL.createObjectURL(f); mount(prev, h('div', null, [h('img', { src: url, alt: 'POD preview', style: 'max-width:100%;max-height:240px;border-radius:8px;display:block' }), meta, rm])); }
        else mount(prev, h('div', null, [h('div', { class: 'cp-podpdf' }, [icon('docs',15),' PDF ready to upload']), meta, rm]));
        up.disabled = false;
      }
      const zone = h('div', { class: 'cp-podzone', onClick: () => input.click() }, [
        h('div', { class: 'cp-podzone-t' }, '⬆ Drag & drop, or click to choose'),
        h('div', { class: 'cp-row-s' }, 'Accepted: PDF, JPG, PNG, WEBP · Max 10 MB'),
      ]);
      zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('drag'); };
      zone.ondragleave = () => zone.classList.remove('drag');
      zone.ondrop = (e) => { e.preventDefault(); zone.classList.remove('drag'); pick(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); };
      // 2026-08 audit: scan the paper POD with the camera — photos become one PDF, straight into the picker.
      const camIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', multiple: true, style: 'display:none' });
      camIn.onchange = async () => {
        const fs9 = Array.from(camIn.files || []); if (!fs9.length) return;
        err.textContent = ''; prog.textContent = 'Building PDF from ' + fs9.length + ' photo' + (fs9.length > 1 ? 's' : '') + '…';
        try { const blob9 = await imagesToPdf(fs9); prog.textContent = ''; pick(new File([blob9], 'POD-scan-' + Date.now() + '.pdf', { type: 'application/pdf' })); haptic('success'); }
        catch (_) { prog.textContent = ''; err.textContent = 'Could not build the PDF — try again or pick a file instead.'; }
        camIn.value = '';
      };
      const camBtn9 = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'width:100%;margin-top:8px', onClick: () => camIn.click() }, '📷 Scan paper POD with camera');

      async function doUpload() {
        if (!file) return;
        err.textContent = ''; up.disabled = true; prog.textContent = 'Uploading…';
        try {
          const m = await uploadPodDocument(file, t.id);
          await pocketUploadPod({ trip: t.id, path: m.path, fileName: m.fileName, contentType: m.contentType, size: m.size });
          clearPrev();
          mount(box, h('div', null, [
            h('div', { class: 'cp-row-t', style: 'color:var(--lb-green)' }, '✓ POD uploaded'),
            h('div', { class: 'cp-row-s' }, 'Dispatch will review it. The status will appear here.'),
            h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:8px', onClick: renderPod }, 'Done'),
          ]));
        } catch (e) {
          const msg = (e && (e.message || e.error)) || 'Upload failed.';
          err.textContent = /fetch|network|timeout/i.test(String(msg)) ? 'Network problem — check your connection and retry.' : String(msg);
          prog.textContent = ''; up.disabled = false; up.textContent = 'Retry upload';
        }
      }

      mount(wrap, [
        state.hasPending ? h('div', { class: 'cp-row-s', style: 'color:#b45309' }, 'A POD is already awaiting review — uploading again adds a new version.') : null,
        zone, camBtn9, camIn, input, prev, err, prog,
        h('div', { class: 'cp-trip-actions' }, [up]),
      ].filter(Boolean));
      return wrap;
    }
  }

  /* ----- Fleet: carrier self-service drivers & trucks (own org only, server-scoped) ----- */
  async function loadFleet() {
    showSkeleton(content, 'cards');
    let drivers, trucks;
    try { [drivers, trucks] = await Promise.all([pocketDrivers(), pocketTrucks()]); }
    catch (e) { mount(content, h('div', { class: 'cp-card' }, h('div', { class: 'cp-muted' }, (e && e.message) || 'Failed to load.'))); return; }
    drivers = drivers || []; trucks = trucks || [];

    // premium pass (7 Dec 2026), same as the native Fleet page: an icon with its own stroke (three glyphs icon() has no
    // path for), and one left-aligned empty state — icon badge, what is missing, what to do.
    const FL_XIC = { info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-5M12 8h.01' };
    const flIc = (name, size, sw) => {
      const el = FL_XIC[name] ? h('span', { class: 'cp-ic', html: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + FL_XIC[name] + '"/></svg>' }) : icon(name, size);
      if (sw) { const svg = el.querySelector('svg'); if (svg) svg.setAttribute('stroke-width', String(sw)); }
      return el;
    };
    const flEmpty = (ic9, title, sub) => h('div', { class: 'cp-fl-empty' }, [h('span', { class: 'cp-fl-empty-ic' }, [flIc(ic9, 18, 2)]), h('div', null, [h('b', null, title), h('span', null, sub)])]);
    const driverList = h('div');
    const truckList = h('div');
    const readyHost = h('div');
    // bl_drv_0344: invite / permissions / live status live in driver-access.js; the legacy list below is only the fallback if the module fails to load.
    let _daMounted = false;
    const renderDrivers = () => { if (_daMounted) return; _daMounted = true; import('./driver-access.js').then((m) => m.mountDriverAccess(driverList, { drivers, onEdit: driverForm, carrier: ov.carrier, orgId: ov.org_id || null })).catch(() => { _daMounted = false; renderDriversLegacy(); }); };
    const renderDriversLegacy = () => mount(driverList, drivers.length ? h('div', null, drivers.map(d => h('div', { class: 'cp-trip' }, [
      h('div', { class: 'cp-trip-head' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, d.name), h('div', { class: 'cp-row-s' }, [d.phone, d.license_no ? 'Lic ' + d.license_no + (d.license_state ? ' (' + d.license_state + ')' : '') : null].filter(Boolean).join(' · ') || '—')]),
        h('div', { style: 'display:flex;gap:6px' }, [
          d.id ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => inviteDriverToApp(d) }, d.user_id ? '\u2713 In app' : 'Invite & set permissions') : null,
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => driverForm(d) }, 'Edit'),
        ].filter(Boolean)),
      ]),
      d.license_exp ? h('div', { class: 'cp-row-s' }, 'License expires ' + d.license_exp + (d.medical_exp ? ' · Medical ' + d.medical_exp : '')) : null,
    ].filter(Boolean)))) : flEmpty('users', 'No drivers yet', 'Add your first driver, then invite them \u2014 their phone tracks the truck and proves each delivery.'));
    // Loading capability is derived from liftgate + dock height + pallet jack. It rides on
    // the truck card because it is the first thing that decides whether a load is even
    // possible — and because an unanswered one costs the carrier the freight that pays best.
    let _loadProfiles = {};
    // bl_fleet_0592: who drives this truck. One driver per truck; choosing a driver already on another truck moves them.
    let _truckDrivers = {};
    const truckDriverRow = (t) => {
      const usable = drivers.filter((d) => (d.status || 'active') === 'active');
      if (!usable.length) return h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, ['No driver on this truck yet. ', h('button', { class: 'cp-link', style: 'background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit', onClick: () => driverForm(null) }, 'Add a driver')]);
      const sel = h('select', { class: 'cp-in', 'aria-label': 'Driver on Unit ' + t.unit_no, 'data-lb': 'truck-driver', style: 'margin-top:4px;max-width:320px', onChange: async () => {
        const was = _truckDrivers[t.id] || ''; const now = sel.value; sel.disabled = true;
        try {
          const r = await pocketSetTruckDriver(t.id, now || null);
          Object.keys(_truckDrivers).forEach((k) => { if (now && _truckDrivers[k] === now) delete _truckDrivers[k]; });
          if (now) _truckDrivers[t.id] = now; else delete _truckDrivers[t.id];
          lbToast(now ? ((r && r.driver_name) || 'Driver') + ' is now on Unit ' + t.unit_no + '.' : 'Unit ' + t.unit_no + ' has no driver set.', 'success', 'Fleet updated');
          renderTrucks(); renderReady();
        } catch (e) { sel.value = was; sel.disabled = false; lbToast((e && e.message) || 'Could not save the driver.', 'urgent', 'Not saved'); }
      } }, [h('option', { value: '' }, 'No driver set')].concat(usable.map((d) => h('option', { value: d.id }, d.name || 'Driver'))));
      sel.value = _truckDrivers[t.id] || '';
      return h('div', { style: 'margin-top:8px' }, [h('label', { class: 'cp-row-s' }, 'Driver on this truck'), sel]);
    };
    const renderTrucks = () => mount(truckList, trucks.length ? h('div', null, trucks.map(t => {
      const prof = _loadProfiles[t.id];
      const chipHost = h('span');
      if (prof) { try { import('./economics.js').then((m) => { chipHost.innerHTML = m.loadingChip(prof); }).catch(() => {}); } catch (_) {} }
      return h('div', { class: 'cp-trip' }, [
        h('div', { class: 'cp-trip-head' }, [
          h('div', null, [
            h('div', { class: 'cp-row-t' }, 'Unit ' + t.unit_no),
            h('div', { class: 'cp-row-s' }, [t.equipment, t.plate ? 'Plate ' + t.plate : null].filter(Boolean).join(' · ') || '—'),
            h('div', { style: 'margin-top:6px' }, [chipHost]),
          ]),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => truckForm(t) }, 'Edit'),
        ]),
        truckDriverRow(t),
        (prof && prof.code === 'unknown') ? h('button', { class: 'cpx-banner amber', style: 'margin-top:8px', onClick: () => truckForm(t) },
          [h('span', null, [icon('alert', 15), '']), h('span', null, 'Tell us about the ' + prof.ask + ' — until we know, we cannot promise a shipper how this truck loads'), h('span', { class: 'cpx-b-go' }, '\u203a')]) : null,
      ].filter(Boolean));
    })) : flEmpty('truck', 'No trucks yet', 'Add your first truck \u2014 loads are matched to its equipment, size and home base.'));
    // Fleet readiness (was the "Capacity" line). That line always said "1 load at a time" — even with no truck and no
    // driver, when nothing can be booked at all. This card says what is true for the fleet as it stands, and the one next step.
    const renderReady = () => {
      const T = trucks.length;
      const D = drivers.filter((d) => (d.status || 'active') === 'active').length;
      const crewed = trucks.filter((t) => _truckDrivers[t.id]).length;   // trucks with a driver set on them
      const ready = T > 0 && D > 0;
      const cap = Math.min(T, Math.max(D, 0));   // one load per truck, and a truck needs a driver to be dispatched
      const title = !T && !D ? 'Not ready to book yet' : !T ? 'Add a truck to start booking' : !D ? 'Add a driver to start booking'
        : cap === 1 ? 'You can run 1 load at a time' : 'You can run ' + cap + ' loads at a time';
      const sub = !T && !D ? 'A load is booked to a truck with a driver on it. Add both and you are ready \u2014 it takes a couple of minutes.'
        : !T ? 'Your driver is in. Now add the truck they drive \u2014 loads are matched to its equipment and size.'
        : !D ? 'Your truck is in. Now add who drives it \u2014 if you own and drive, add yourself.'
        : D < T ? T + ' trucks but ' + D + ' driver' + (D === 1 ? '' : 's') + ' \u2014 a truck with no driver cannot be dispatched. Add ' + (T - D === 1 ? 'a driver' : (T - D) + ' drivers') + ' to run ' + T + ' loads at once.'
        : T === 1 ? 'One truck carries one load. Add a second truck and driver, and a second load can be booked while the first is still rolling.'
        : 'Each truck carries its own load at the same time. Invite every driver to the app so each truck is tracked separately.';
      const steps = [
        [T > 0, T ? T + ' truck' + (T === 1 ? '' : 's') + ' added' : 'Add your first truck', 'Add truck', T ? null : () => truckForm(null)],
        [D > 0, D ? D + ' driver' + (D === 1 ? '' : 's') + ' added' : 'Add your first driver', 'Add driver', D ? null : () => driverForm(null)],
        [T > 0 && crewed >= T, !T || !D ? 'Set a driver on each truck' : crewed >= T ? 'Every truck has its driver' : crewed + ' of ' + T + ' trucks have a driver set', '', null],
      ];
      const tile = (n, label, cls) => h('div', { class: 'cp-fl-tile' + (cls ? ' ' + cls : '') }, [h('b', null, String(n)), h('span', null, label)]);
      mount(readyHost, h('div', { class: 'cp-card cp-fl-ready ' + (ready ? 'ok' : 'setup'), 'data-lb': 'fleet-ready' }, [
        h('div', { class: 'cp-fl-head' }, [
          h('span', { class: 'cp-fl-head-ic' }, [flIc('truck', 22, 2)]),
          h('div', null, [h('div', { class: 'cp-fl-eyebrow' }, ready ? 'FLEET CAPACITY' : 'FLEET SETUP'), h('div', { class: 'cp-fl-title' }, title)]),
        ]),
        h('p', { class: 'cp-fl-sub' }, sub),
        h('div', { class: 'cp-fl-tiles' }, [tile(T, 'Trucks'), tile(D, 'Drivers'), tile(cap, 'Loads at once', ready ? 'ok' : '')]),
        steps.every((x) => x[0]) ? null : h('div', { class: 'cp-fl-steps' }, steps.map((x, i) => h('div', { class: 'cp-fl-step' + (x[0] ? ' done' : '') }, [
          h('span', { class: 'cp-fl-step-n' }, x[0] ? [flIc('check', 13, 3)] : String(i + 1)),
          h('span', { class: 'cp-fl-step-t' }, x[1]),
          x[3] ? h('button', { type: 'button', class: 'cp-fl-step-btn', onClick: x[3] }, '+ ' + x[2]) : null,
        ].filter(Boolean)))),
      ].filter(Boolean)));
    };
    (async () => {
      try {
        const rows = await truckLoadingProfiles();
        (rows || []).forEach((r) => { if (r && r.id) _loadProfiles[r.id] = r.profile; });
        if (Object.keys(_loadProfiles).length) renderTrucks();
      } catch (_) {}
    })();
    (async () => { try { _truckDrivers = (await pocketTruckDrivers()) || {}; if (Object.keys(_truckDrivers).length) { renderTrucks(); renderReady(); } } catch (_) {} })();

    async function inviteDriverToApp(d) {
      try {
        const r = await carrierInviteDriver(d.id, d.email || null, d.phone || null);
        const link = r && r.link ? r.link : '';
        const inp = h('input', { class: 'cp-in', value: link, readonly: 'readonly', onClick: (e) => e.currentTarget.select() });
        openModal('Invite ' + (d.name || 'driver') + ' to the app', [
          (r && r.emailed) ? h('div', { class: 'cp-row-s', style: 'color:#16a34a;font-weight:700' }, '\u2713 Invite emailed to ' + (r.email || d.email)) : (d.email ? null : h('div', { class: 'cp-row-s', style: 'color:#d97706' }, 'No email on file \u2014 add the driver\u2019s email (Edit) to email invites automatically. For now, share the link:')),
          h('p', { class: 'cp-row-s' }, 'Send this link to the driver. They sign up, and their phone becomes the truck\u2019s tracker \u2014 only their assigned loads, with GPS arrive/depart, POD and issue reporting.'),
          inp,
          h('button', { class: 'cp-btn cp-btn-sm', onClick: () => { try { navigator.clipboard.writeText(link); lbToast('Invite link copied.', 'success', 'Copied'); } catch (_) {} } }, 'Copy link'),
          h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'Link expires in 14 days. One login per driver record.'),
        ]);
      } catch (e) { alert((e && e.message) || 'Could not create invite.'); }
    }
    function driverForm(d) {
      const name = h('input', { class: 'cp-in', placeholder: 'Driver name *', value: (d && d.name) || '' });
      const phone = h('input', { class: 'cp-in', placeholder: 'Phone', value: (d && d.phone) || '' });
      const email = h('input', { class: 'cp-in', placeholder: 'Email', value: (d && d.email) || '' });
      const lic = h('input', { class: 'cp-in', placeholder: 'License #', value: (d && d.license_no) || '' });
      const st = h('input', { class: 'cp-in', placeholder: 'State', maxlength: '2', value: (d && d.license_state) || '' });
      const lexp = h('input', { class: 'cp-in', type: 'date', value: (d && d.license_exp) || '' });
      const mexp = h('input', { class: 'cp-in', type: 'date', value: (d && d.medical_exp) || '' });
      const save = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        if (!name.value.trim()) { lbToast('A driver needs a name — it is what the broker packet and the HOS clock are matched on.', 'urgent', 'Driver name required'); name.focus(); return; }
        if (!lbFutureDate(lexp, 'License expiry') || !lbFutureDate(mexp, 'Medical expiry')) return;
        // FMCSA sanity — catches typos and fake entries at the door:
        const licV9 = lic.value.trim();
        if (licV9 && !/^[A-Za-z0-9-]{4,20}$/.test(licV9)) { lbToast('License # looks wrong \u2014 CDL numbers are 4\u201320 letters/digits. Copy it exactly from the card.', 'urgent', 'Check the license #'); lic.focus(); return; }
        if (licV9 && !/^[A-Za-z]{2}$/.test(st.value.trim())) { lbToast('License STATE is required with the license # (2 letters, e.g. TX) \u2014 CDLs are state-issued and verified against the issuing state.', 'urgent', 'State required'); st.focus(); return; }
        if (mexp.value) { const mx9 = new Date(mexp.value); const max9 = new Date(); max9.setMonth(max9.getMonth() + 24);
          if (mx9 > max9) { alert('DOT medical certificates are valid for a MAXIMUM of 24 months (FMCSA rule) \u2014 an expiry more than 2 years out cannot be real. Check the med card date.'); return; } }
        if (lexp.value) { const lx9 = new Date(lexp.value); const lmax9 = new Date(); lmax9.setFullYear(lmax9.getFullYear() + 10);
          if (lx9 > lmax9) { alert('License expiry more than 10 years out looks like a typo \u2014 check the card.'); return; } }
        ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Saving…';
        try {
          await pocketUpsertDriver({ id: d && d.id, name: name.value.trim(), phone: phone.value.trim(), email: email.value.trim(), licenseNo: lic.value.trim(), licenseState: st.value.trim().toUpperCase(), licenseExp: lexp.value || null, medicalExp: mexp.value || null });
          drivers = await pocketDrivers(); _daMounted = false; renderDrivers(); renderTrucks();
          try { draftD9.clear(); } catch (_) {}
          fpDone('driver');
          try { closeD9(); } catch (_) {}
          lbToast('\ud83d\udc64 Driver saved \u2014 valid license & medical unlock booking.', 'ok', 'Fleet updated');
        } catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Save'; alert((e && e.message) || 'Could not save.'); }
      } }, 'Save');
      const reqNote9 = h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;font-size:.8rem;color:var(--lbc-x-ink3,#94a3b8)' }, 'Fields marked * are required.');
      const draftHostD9 = h('div');
      const closeD9 = openModal((d && d.id ? 'Edit driver' : 'Add driver'), [reqNote9, draftHostD9, name, phone, email, h('div', { class: 'cp-formrow2' }, [lic, st]), h('label', { class: 'cp-row-s' }, 'License expiry'), lexp, h('label', { class: 'cp-row-s' }, 'Medical expiry'), mexp, save]);
      const dkeyD9 = 'driver:' + ((d && d.id) || 'new');
      const draftD9 = attachDraft(dkeyD9, { name: name, phone: phone, email: email, lic: lic, st: st, lexp: lexp, mexp: mexp },
        { ttlMinutes: 60 * 24 * 7 });
      fpWatch('driver', { name: name, phone: phone, email: email, lic: lic, st: st, lexp: lexp, mexp: mexp });
      setTimeout(() => {
        const mD9 = draftD9.restore();
        if (mD9) draftHostD9.appendChild(draftBanner(mD9, () => { draftD9.clear(); closeD9(); driverForm(d); }));
      }, 60);
    }
    // ---- Add / edit a truck -------------------------------------------------
    // Everything a dispatcher would otherwise have to chase over WhatsApp is asked
    // once, here, while the carrier is already thinking about the vehicle. The VIN
    // is matched LIVE against the certificate of insurance as they type, so nobody
    // fills in a whole form only to be refused at Save.
    // 29 Aug 2026 — every call site of truckForm (+ Add truck, Edit, the two maintenance
    // banners, the unknown-profile prompt) called it bare from an onClick. If building the
    // form threw, the modal simply never opened: no dialog, no toast, no console entry, and
    // nothing sent to the server — indistinguishable from a dead button. This wrapper makes
    // that failure speak. _truckFormInner is the original function, untouched.
    function truckForm(t) {
      try { return _truckFormInner(t); }
      catch (eForm9) {
        try { console.error('[fleet] could not build the truck form', eForm9); } catch (_) {}
        lbToast('The truck form could not open' + ((eForm9 && eForm9.message) ? ' (' + eForm9.message + ')' : '')
          + '. Nothing was lost — tell your dispatcher and we will fix it.', 'urgent', 'Form did not open');
        return null;
      }
    }
    function _truckFormInner(t) {
      const secStyle = 'font-size:.72rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--lbc-x-ink3,#94a3b8);margin:16px 0 7px;padding-top:12px;border-top:1px solid rgba(148,163,184,.16)';
      const sec = (txt, sub) => h('div', null, [
        h('div', { style: secStyle }, txt),
        sub ? h('div', { class: 'cp-row-s', style: 'margin:-3px 0 7px' }, sub) : null,
      ]);
      const row2 = (a, b) => h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:8px' }, [a, b]);
      const row3 = (a, b, c) => h('div', { style: 'display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px' }, [a, b, c]);
      const check = (label2, on) => {
        const box = h('input', { type: 'checkbox' });
        if (on) box.checked = true;
        const el = h('label', { style: 'display:flex;gap:7px;align-items:center;font-size:.86rem;padding:5px 0;cursor:pointer' }, [box, label2]);
        el._box = box;
        return el;
      };
      const numIn = (ph, val) => h('input', { class: 'cp-in', type: 'number', min: '0', placeholder: ph, value: (val === 0 || val) ? val : '' });
      const numOf = (el) => (String(el.value).trim() === '' ? null : Number(el.value));

      // --- identity ---
      const unit = h('input', { class: 'cp-in', placeholder: 'Unit number *', value: (t && t.unit_no) || '' });
      const plate = h('input', { class: 'cp-in', placeholder: 'Plate', value: (t && t.plate) || '' });
      const vin = h('input', { class: 'cp-in', placeholder: 'VIN (17 characters)', value: (t && t.vin) || '' });
      const eq = h('select', { class: 'cp-in' }, ['', 'Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Hotshot', 'Power Only', 'Box Truck', 'Cargo Van', 'Sprinter Van'].map(o => h('option', { value: o, selected: t && t.equipment === o ? 'selected' : null }, o || 'Equipment…')));
      const vinInfo = h('div', { class: 'cp-row-s', style: 'min-height:1.1em;margin:-4px 0 4px' });
      const coiInfo = h('div', { style: 'min-height:1.1em;margin:2px 0 4px;font-size:.83rem;line-height:1.55' });

      // --- capacity ---
      const payload = numIn('Payload (lb) — from your door sticker', t && t.payload_lbs);
      const cLen = numIn('Cargo length (in)', t && t.cargo_len_in);
      const cWid = numIn('Cargo width (in)', t && t.cargo_width_in);
      const cHgt = numIn('Cargo height (in)', t && t.cargo_height_in);
      const wWell = numIn('Between wheel wells (in) — blank if none', t && t.wheel_well_width_in);
      const pallets = numIn('Pallet positions (48×40)', t && t.pallet_positions);
      const capHint = h('div', { class: 'cp-row-s', style: 'min-height:1.1em;margin:-4px 0 4px' });

      // --- doors & deck ---
      const doorType = h('select', { class: 'cp-in' }, [['', 'Door type…'], ['roll_up', 'Roll-up'], ['swing', 'Swing / barn'], ['side', 'Side door'], ['curtain', 'Curtain side'], ['none', 'Open deck — no doors']].map(o => h('option', { value: o[0], selected: t && t.door_type === o[0] ? 'selected' : null }, o[1])));
      const doorW = numIn('Door opening width (in)', t && t.door_width_in);
      const doorH = numIn('Door opening height (in)', t && t.door_height_in);
      const deckH = numIn('Deck height off ground (in)', t && t.deck_height_in);
      const dockHigh = check('Dock high — backs straight up to a standard dock', t && t.dock_high);
      // bl_fleet_0511: vans load from the rear (swing doors) AND a sliding side door — door_type holds one,
      // so the second door is its own box. Dock high does not exist on a van, so it is hidden for vans.
      const sideDoor = check('Side door too — sliding / side-loading door', t && t.has_side_door);
      const VAN9 = ['Cargo Van', 'Sprinter Van'];
      const syncDoors9 = () => {
        const van9 = VAN9.indexOf(eq.value) >= 0;
        if (van9 && !doorType.value) doorType.value = 'swing';
        sideDoor.style.display = ['side', 'none', 'curtain'].indexOf(doorType.value) >= 0 ? 'none' : '';
        dockHigh.style.display = van9 ? 'none' : '';
        if (van9) dockHigh._box.checked = false;
      };
      eq.addEventListener('change', syncDoors9); doorType.addEventListener('change', syncDoors9); syncDoors9();

      // --- loading equipment ---
      const liftgate = check('Liftgate', t && t.liftgate);
      const lgCap = numIn('Liftgate capacity (lb)', t && t.liftgate_cap_lbs);
      const palletJack = check('Pallet jack on board', t && t.has_pallet_jack);
      const ramp = check('Ramp', t && t.has_ramp);
      const etrack = check('E-track', t && t.has_etrack);
      const loadBars = check('Load bars', t && t.has_load_bars);
      const straps = check('Straps', t && t.has_straps);
      const blankets = check('Moving blankets', t && t.has_blankets);

      // --- the trailer (open-deck combos) ---
      // A hotshot's capacity IS the trailer: the F-250 tows it, the Big Tex carries
      // the freight. Until now the form knew everything about the truck and nothing
      // about the trailer — which is why posting Munster's unit on a load board
      // meant asking the carrier on WhatsApp for deck length and payload. These show
      // only for open-deck equipment; a dry van keeps its uncluttered form.
      const trType = h('select', { class: 'cp-in' }, [['', 'Trailer type…'], ['gooseneck', 'Gooseneck'], ['bumper_pull', 'Bumper pull'], ['deckover', 'Deckover'], ['lowboy', 'Lowboy'], ['none', 'No trailer — deck on chassis']].map(o => h('option', { value: o[0], selected: t && t.trailer_type === o[0] ? 'selected' : null }, o[1])));
      const trLen = numIn('Deck length (ft) — from the trailer plate', t && t.trailer_len_ft);
      const trVin = h('input', { class: 'cp-in', placeholder: 'Trailer VIN (17 characters) — it is on your COI schedule', value: (t && t.trailer_vin) || '' });
      const tarps = check('Tarps on board', t && t.has_tarps);
      const chains = check('Chains & binders', t && t.has_chains);
      const OPEN_DECK = ['Hotshot', 'Flatbed', 'Step Deck', 'Power Only', 'Conestoga'];
      const trailerSec = h('div', { style: 'display:none' }, [
        sec('The trailer', 'For open-deck work the trailer IS the capacity — every load board asks for this before your truck can be posted.'),
        trType, row2(trLen, trVin),
        h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0 12px' }, [tarps, chains]),
      ]);
      const syncTrailer = () => { trailerSec.style.display = OPEN_DECK.indexOf(eq.value) >= 0 ? '' : 'none'; };
      eq.addEventListener('change', syncTrailer); syncTrailer();

      // Posting readiness — the fields a dispatcher must have before this unit can go
      // on ANY load board. Advisory, never blocking: the save still works, but the
      // gaps are named while the carrier is right here with the form open.
      const postReady = h('div', { class: 'cp-row-s', style: 'min-height:1.1em;margin:2px 0 4px' });
      // 29 Aug 2026 — MOVED UP. These three were declared ~20 lines BELOW, yet
      // readyCheck's listener wiring on the next few lines puts dZip/dCity/dState in an
      // array at build time. `const` is not hoisted into scope like `var`: touching it
      // before its declaration is a temporal-dead-zone ReferenceError, thrown while the
      // form was still being built. openModal was never reached, so no dialog appeared,
      // no toast fired and nothing was sent — the "+ Add truck" button looked dead.
      // Confirmed by running the real portal headless against a stubbed client:
      //   ReferenceError: Cannot access 'dZip' before initialization
      // Declaring them before first use is the whole fix; nothing else changes.
      const dCity = h('input', { class: 'cp-in', placeholder: 'Home city', value: (t && t.domicile_city) || '' });
      const dState = h('input', { class: 'cp-in', placeholder: 'ST', maxlength: '2', value: (t && t.domicile_state) || '' });
      const dZip = h('input', { class: 'cp-in', placeholder: 'ZIP', value: (t && t.domicile_zip) || '' });

      const readyCheck = () => {
        const missing = [];
        if (!numOf(payload)) missing.push('payload');
        if (!numOf(cLen) && !numOf(trLen)) missing.push('deck/cargo length');
        if (!(dZip.value.trim() || (dCity.value.trim() && dState.value.trim()))) missing.push('home base');
        if (OPEN_DECK.indexOf(eq.value) >= 0 && !trType.value) missing.push('trailer type');
        if (missing.length) { postReady.textContent = '\u26a0 Not posting-ready \u2014 load boards will ask for: ' + missing.join(', '); postReady.style.color = 'var(--lbc-x-gold,#fbbf24)'; }
        else { postReady.textContent = '\u2713 Posting-ready \u2014 this unit can go on a load board as-is.'; postReady.style.color = 'var(--lbc-x-ok,#4ade80)'; }
      };
      [payload, cLen, trLen, dZip, dCity, dState].forEach((el2) => el2.addEventListener('input', readyCheck));
      [eq, trType].forEach((el2) => el2.addEventListener('change', readyCheck));

      // --- temperature ---
      const tempCtl = h('select', { class: 'cp-in' }, [['none', 'No temperature control'], ['chilled', 'Chilled / fresh'], ['frozen', 'Frozen'], ['multi', 'Multi-temp']].map(o => h('option', { value: o[0], selected: (t && t.temp_control ? t.temp_control : 'none') === o[0] ? 'selected' : null }, o[1])));
      const tMin = h('input', { class: 'cp-in', type: 'number', placeholder: 'Coldest °F it holds', value: (t && (t.temp_min_f === 0 || t.temp_min_f)) ? t.temp_min_f : '' });
      const tMax = h('input', { class: 'cp-in', type: 'number', placeholder: 'Warmest °F it holds', value: (t && (t.temp_max_f === 0 || t.temp_max_f)) ? t.temp_max_f : '' });
      const tempWrap = h('div', { style: 'display:none' }, [row2(tMin, tMax)]);
      const syncTemp = () => { tempWrap.style.display = tempCtl.value === 'none' ? 'none' : ''; };
      tempCtl.addEventListener('change', syncTemp); syncTemp();

      // --- certifications ---
      const hazmat = check('Hazmat placarded', t && t.hazmat_placarded);
      const twic = check('TWIC card (ports)', t && t.twic);
      const tsa = check('TSA / STA approved (air freight)', t && t.tsa_sta);
      const bonded = check('Customs bonded', t && t.bonded);
      const team = check('Team driven', t && t.team_driven);

      // --- where it runs ---
      const radius = numIn('Max miles from home', t && t.max_radius_miles);
      const minRpm = h('input', { class: 'cp-in', type: 'number', step: '0.05', min: '0', placeholder: 'Floor rate $/mi', value: (t && t.min_rpm) || '' });
      const homeTime = h('select', { class: 'cp-in' }, [['', 'Home time…'], ['otr', 'OTR — out as long as it pays'], ['2_weeks', 'Home every 2 weeks'], ['weekly', 'Home weekly'], ['weekends', 'Home on weekends'], ['regional_daily', 'Regional — home most nights'], ['local', 'Local only — home daily']].map(o => h('option', { value: o[0], selected: t && t.home_time === o[0] ? 'selected' : null }, o[1])));
      const specNote = h('textarea', { class: 'cp-in', rows: '2', placeholder: 'Anything a broker should know about this truck' }, (t && t.spec_note) || '');

      // --- maintenance ---
      const svc = h('input', { class: 'cp-in', type: 'date', value: (t && t.next_service_date) || '' });
      const insp = h('input', { class: 'cp-in', type: 'date', value: (t && t.inspection_exp) || '' });

      let vinFacts = {};
      let coiState = null;
      // GVWR is the whole loaded weight, so payload is always a good deal less.
      // Well past half is usually a misread door sticker — warn, never block.
      const GVWR_CEIL = { 'class 1': 6000, 'class 2a': 8500, 'class 2b': 10000, 'class 2h': 10000, 'class 2': 10000, 'class 3': 14000, 'class 4': 16000, 'class 5': 19500, 'class 6': 26000, 'class 7': 33000, 'class 8': 80000 };
      const capCheck = () => {
        capHint.textContent = ''; capHint.style.color = '';
        const lb = Number(payload.value || 0); if (!lb) return;
        const g = String(vinFacts.gvwr || '').toLowerCase();
        const key = Object.keys(GVWR_CEIL).sort((a, b) => b.length - a.length).find(k => g.indexOf(k) >= 0);
        if (!key) return;
        const ceil = GVWR_CEIL[key];
        if (lb >= ceil) {
          capHint.textContent = '✕ ' + lb.toLocaleString() + ' lb is more than this chassis weighs in total when loaded (' + ceil.toLocaleString() + ' lb gross). Payload is what you carry on top of the empty vehicle.';
          capHint.style.color = 'var(--lbc-x-danger,#f87171)';
        } else if (lb > ceil * 0.55) {
          capHint.textContent = '⚠ ' + lb.toLocaleString() + ' lb looks high for a ' + ceil.toLocaleString() + ' lb gross chassis — worth double-checking the door sticker before a scale does it for you.';
          capHint.style.color = 'var(--lbc-x-gold,#fbbf24)';
        } else {
          capHint.textContent = '✓ Sits comfortably inside the ' + ceil.toLocaleString() + ' lb gross rating.';
          capHint.style.color = 'var(--lbc-x-ok,#4ade80)';
        }
      };
      payload.addEventListener('input', capCheck);

      // Live insurance match. The certificate decides what we may dispatch, so the
      // carrier learns it here, not after filling in the whole form.
      const paintCoi = (r) => {
        coiState = r && r.state;
        coiInfo.innerHTML = '';
        if (!r) return;
        const box = (color, bg, title, body) => h('div', { style: 'border:1px solid color-mix(in srgb,' + color + ' 33%,transparent);background:' + bg + ';border-radius:10px;padding:9px 12px' }, [
          h('div', { style: 'font-weight:800;color:' + color + ';margin-bottom:2px' }, title),
          body ? h('div', { style: 'color:var(--lbc-x-ink3,#94a3b8)' }, body) : null,
        ]);
        if (r.state === 'covered') {
          coiInfo.appendChild(box('var(--lbc-x-ok,#4ade80)', 'rgba(74,222,128,.07)', '✓ This VIN is on your certificate of insurance',
            r.mode === 'any_auto' ? 'Your policy covers any auto, so every truck you add is dispatchable.' : 'Cleared for dispatch.'));
        } else if (r.state === 'not_covered') {
          const vins = ((r.covered_vins || []).map(v => v.vin).filter(Boolean));
          coiInfo.appendChild(box('var(--lbc-x-danger,#f87171)', 'rgba(248,113,113,.07)', '✕ Not on your certificate of insurance',
            (vins.length ? 'It currently lists ' + (vins.length === 1 ? 'one truck: ' : vins.length + ' trucks: ') + vins.join(', ') + '. ' : '')
            + 'Ask your agent to add this VIN to the policy schedule — it is free — then upload the updated certificate under Documents. We verify it the same day.'));
        } else if (r.state === 'coi_vins_pending') {
          // bl_comp_0545 (O.6 c): the COI IS approved — it just does not list VINs. The truck saves; posting
          // waits until we match this VIN (LB006). Never say "we need your COI first" here.
          const upBtn = h('button', { type: 'button', class: 'cp-btn cp-btn-sm', style: 'margin-top:8px',
            onClick: () => { try { closeT9(); } catch (_) {} if (typeof go === 'function') go('documents'); else location.hash = '#documents'; } },
            'Upload your insurance ID cards or vehicle schedule');
          coiInfo.appendChild(box('var(--lbc-x-link,#38bdf8)', 'rgba(56,189,248,.07)', '✓ Your insurance is approved',
            'Send your insurance ID card or vehicle schedule so we can match this truck\'s VIN. You can save the truck now — it can be posted for loads as soon as the VIN is matched, usually the same working day.'));
          coiInfo.appendChild(upBtn);
        } else if (r.state === 'no_coi') {
          // 29 Aug 2026: this used to say 'You can save the truck now'. It cannot —
          // the fleet_truck_coi_gate trigger refuses the insert with LB004 until a
          // verified COI is on file. Saying so here stops the carrier filling in a
          // whole form for nothing.
          coiInfo.appendChild(box('var(--lbc-x-gold,#fbbf24)', 'rgba(251,191,36,.07)', '⚠ We need your certificate of insurance first',
            'A truck cannot be added until we have your COI on file and verified. Upload it on the Documents page — we review it the same working day, then this truck saves in one tap.'));
        }
        if (r.expired) {
          coiInfo.appendChild(h('div', { style: 'color:var(--lbc-x-danger,#f87171);font-weight:700;margin-top:5px' }, '⚠ The certificate we hold expired on ' + r.expiry_date + ' — send the renewal so nothing stops mid-load.'));
        }
      };
      const checkCoi = async (v) => {
        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) { coiInfo.innerHTML = ''; coiState = null; return; }
        try { paintCoi(await vinCoverage(v)); } catch (_) { coiInfo.innerHTML = ''; }
      };
      vin.addEventListener('blur', () => checkCoi(vin.value.trim().toUpperCase()));
      if (t && t.vin) checkCoi(String(t.vin).toUpperCase());

      // bl_fleet_0610 — REQUIRED vs OPTIONAL, by equipment. Required = what every load board (DAT, Truckstop)
      // asks before a truck can be posted (equipment, where it starts, weight it carries, length), plus what
      // LoadBoot needs to match loads and check the insurance schedule (unit no., VIN). Everything else is optional
      // and only widens the loads we can match. Labels update live as the equipment changes.
      const F9 = [[unit, 'Unit number', 'unit_no'], [plate, 'Plate', 'plate'], [vin, 'VIN', 'vin'], [payload, 'Payload (lb)', 'payload_lbs'],
        [cLen, 'Cargo length (in)', 'cargo_len_in'], [cWid, 'Cargo width (in)', 'cargo_width_in'], [cHgt, 'Cargo height (in)', 'cargo_height_in'],
        [wWell, 'Between wheel wells (in)', 'wheel_well_width_in'], [pallets, 'Pallet positions', 'pallet_positions'],
        [doorW, 'Door width (in)', 'door_width_in'], [doorH, 'Door height (in)', 'door_height_in'], [deckH, 'Deck height (in)', 'deck_height_in'],
        [lgCap, 'Liftgate capacity (lb)', 'liftgate_cap_lbs'], [trLen, 'Deck length (ft)', 'trailer_len_ft'], [trVin, 'Trailer VIN', 'trailer_vin'],
        [tMin, 'Coldest °F', 'temp_min_f'], [tMax, 'Warmest °F', 'temp_max_f'], [radius, 'Max miles from home', 'max_radius_miles'],
        [minRpm, 'Floor rate $/mi', 'min_rpm'], [dCity, 'Home city', 'domicile_city'], [dState, 'State', 'domicile_state'], [dZip, 'ZIP', 'domicile_zip'],
        [eq, 'Equipment type', 'equipment'], [trType, 'Trailer type', 'trailer_type']];
      const VANBOX9 = ['Dry Van', 'Reefer', 'Box Truck', 'Cargo Van', 'Sprinter Van'];
      const reqEls9 = () => {
        // radius: a load-board search is origin + radius + equipment + length + weight; without the radius the dispatcher has no search to run
        const r = [unit, eq, vin, payload, radius];
        if (OPEN_DECK.indexOf(eq.value) >= 0) r.push(trType, trLen);
        else if (VANBOX9.indexOf(eq.value) >= 0) r.push(cLen, cWid, cHgt);
        if (tempCtl.value !== 'none') r.push(tMin, tMax);
        if (liftgate._box.checked) r.push(lgCap);
        return r;
      };
      const homeOk9 = () => !!(dZip.value.trim() || (dCity.value.trim() && dState.value.trim()));
      const paintReq9 = () => {
        const req = reqEls9();
        F9.forEach(([el]) => {
          if (el.tagName !== 'INPUT') return;
          if (el._ph0 === undefined) el._ph0 = String(el.placeholder || '').replace(/\s*\*$/, '').replace(/\s*\(optional\)$/, '');
          if (el === dCity || el === dState || el === dZip) return;
          el.placeholder = el._ph0 + (req.indexOf(el) >= 0 ? ' *' : ' (optional)');
        });
        dCity.placeholder = dCity._ph0 + ' *'; dState.placeholder = dState._ph0 + ' *'; dZip.placeholder = dZip._ph0 + ' (or city + ST)';
      };
      const flag9 = (el) => { try { el.style.borderColor = 'var(--lbc-x-danger,#f87171)'; el.style.boxShadow = '0 0 0 2px rgba(248,113,113,.25)';
        const clr = () => { el.style.borderColor = ''; el.style.boxShadow = ''; }; el.addEventListener('input', clr, { once: true }); el.addEventListener('change', clr, { once: true }); } catch (_) {} };
      const label9 = (el) => { const f = F9.find((x) => x[0] === el); return f ? f[1] : 'a field'; };
      const reqMissing9 = () => {
        const miss = reqEls9().filter((el) => !String(el.value || '').trim());
        const out = miss.map((el) => [el, label9(el)]);
        if (!homeOk9()) out.push([dCity.value.trim() ? dState : dCity, 'Home base (city + state, or ZIP)']);
        if (eq.value === 'Reefer' && tempCtl.value === 'none') out.push([tempCtl, 'Temperature (a reefer needs the range it holds)']);
        F9.forEach(([el, lab]) => { if (el.tagName === 'INPUT' && el.type === 'number' && String(el.value).trim() !== '' && Number(el.value) < 0) out.push([el, lab + ' (cannot be negative)']); });
        return out;
      };
      // Turns a raw database error into the field and the fix, so the carrier never sees "22P02".
      const friendlyErr9 = (e) => {
        const m = String((e && e.message) || ''), c = e && e.code;
        const byCol = (col) => (F9.find((x) => x[2] === col) || [])[0];
        if (c === '22P02') {
          const v = (m.match(/:\s*"([^"]*)"/) || [])[1];
          const el = F9.map((x) => x[0]).find((x) => x.tagName === 'INPUT' && v !== undefined && String(x.value).trim() === v);
          return { el, title: 'Check ' + (el ? label9(el) : 'the numbers'), msg: (el ? label9(el) : 'One of the number fields') + ' has "' + (v || '?') + '", which this field does not accept. Use whole numbers only (for example 5 instead of 5.1), with no units or commas, then press Save again.' };
        }
        if (c === '22003') return { title: 'A number is too large', msg: 'One of the numbers is bigger than any real truck would have — check payload (lb), sizes (inches) and deck length (ft), then press Save again.' };
        if (c === '23505') return { el: unit, title: 'Unit number already used', msg: 'You already have a truck with unit number "' + unit.value.trim() + '". Give this truck its own unit number, or edit the existing truck instead.' };
        if (c === '23502') { const col = (m.match(/column "([a-z_]+)"/) || [])[1]; const el = byCol(col); return { el, title: 'Missing: ' + (el ? label9(el) : col || 'a required field'), msg: (el ? label9(el) : 'A required field') + ' is required. Fill it in and press Save again.' }; }
        if (c === '23514') { const col = F9.map((x) => x[2]).find((k) => m.indexOf(k) >= 0); const el = byCol(col); return { el, title: 'Check ' + (el ? label9(el) : 'the values'), msg: (el ? label9(el) + ' has a value that is not allowed.' : 'One of the values is outside what a real truck can have.') + ' Please check it and press Save again.' }; }
        return null;
      };
      paintReq9();
      [eq, trType, tempCtl].forEach((el2) => el2.addEventListener('change', paintReq9));
      liftgate._box.addEventListener('change', paintReq9);

      const save = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        const btn9 = ev.currentTarget;
        // 29 Aug 2026 — OUTER GUARD. Everything below used to run unguarded: the field
        // validation, the NHTSA VIN decode and the certificate-of-insurance lookup all sit
        // BEFORE the try that wraps the save call. A throw in any of them — one undefined
        // field, one changed shape — killed the handler with no toast, no console entry and
        // no request, so the button looked dead while the server had never been asked
        // anything. Production audit confirms it: on the account being tested there is not a
        // single carrier.truck.upsert entry, so the click was never reaching the database.
        // Nothing in this form is allowed to fail in silence again.
        try {
        if (!unit.value.trim()) { lbToast('Every truck needs a unit number — it is how you, your dispatcher and the broker all refer to this truck.', 'urgent', 'Unit number required'); unit.focus(); return; }
        { const miss9 = reqMissing9(); if (miss9.length) { miss9.forEach(([el]) => flag9(el)); try { miss9[0][0].focus(); } catch (_) {}   // bl_fleet_0610
            lbToast('Please fill in: ' + miss9.map((x) => x[1]).join(', ') + '. These are what load boards and LoadBoot need before this truck can get loads.', 'urgent', miss9.length === 1 ? 'One field needed' : miss9.length + ' fields needed'); return; } }
        if (!lbFutureDate(insp, 'Inspection expiry')) return;
        const ww = numOf(wWell), cw = numOf(cWid);
        if (ww !== null && cw !== null && ww > cw) {
          lbToast('The gap between the wheel wells (' + ww + ' in) cannot be wider than the cargo box itself (' + cw + ' in). On a box truck there are no wheel wells — leave that field blank.', 'urgent', 'Check the measurements');
          return;
        }
        // REAL-truck check: valid 17-char VIN, decoded LIVE against U.S. DOT (NHTSA).
        const vin9 = vin.value.trim().toUpperCase();
        if (vin9) {
          if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin9) || /^\d{17}$/.test(vin9)) {
            vinInfo.textContent = '✕ Not a real VIN — 17 characters, letters AND digits (no I, O, Q). Copy it from the door-jamb sticker or registration.';
            vinInfo.style.color = 'var(--lbc-x-danger,#f87171)';
            alert('⚠ “' + vin9 + '” is not a valid VIN.\n\nA real VIN is exactly 17 characters and mixes letters and digits (never I, O or Q). It’s on the door-jamb sticker, dash plate, title and registration. Fake VINs fail verification and can pause your account.');
            return;
          }
          btn9.disabled = true; btn9.textContent = 'Verifying VIN…';
          try {
            const ctl9 = new AbortController(); const tm9 = setTimeout(() => ctl9.abort(), 7000);
            const rV = await fetch('https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/' + encodeURIComponent(vin9) + '?format=json', { signal: ctl9.signal });
            clearTimeout(tm9);
            const jV = await rV.json(); const dV = jV && jV.Results && jV.Results[0];
            if (dV && dV.Make) {
              vinFacts = { make: dV.Make || null, model: dV.Model || null, year: dV.ModelYear || null, gvwr: dV.GVWR || null, body: dV.BodyClass || null };
              vinInfo.textContent = '✓ VIN verified with U.S. DOT: ' + [dV.ModelYear, dV.Make, dV.Model].filter(Boolean).join(' ') + (dV.BodyClass ? ' · ' + dV.BodyClass : '') + (dV.GVWR ? ' · ' + dV.GVWR : '');
              vinInfo.style.color = 'var(--lbc-x-ok,#4ade80)';
              capCheck();
            } else {
              vinInfo.textContent = '⚠ U.S. DOT registry could not identify this VIN — double-check it against the truck. Saving anyway; verification may flag it.';
              vinInfo.style.color = 'var(--lbc-x-gold,#fbbf24)';
            }
          } catch (_) { vinInfo.textContent = '⚠ VIN registry unreachable — format OK, saving. It will be verified later.'; vinInfo.style.color = 'var(--lbc-x-gold,#fbbf24)'; }
          await checkCoi(vin9);
        }
        btn9.disabled = true; btn9.textContent = 'Saving…';
        try {
          await pocketUpsertTruck({
            id: t && t.id, unitNo: unit.value.trim(), plate: plate.value.trim(), vin: vin9 || vin.value.trim(), equipment: eq.value || null,
            payloadLbs: numOf(payload), cargoLenIn: numOf(cLen), cargoWidthIn: cw, cargoHeightIn: numOf(cHgt),
            vinMake: vinFacts.make, vinModel: vinFacts.model, vinYear: vinFacts.year, vinGvwr: vinFacts.gvwr, vinBody: vinFacts.body,
            domicileCity: dCity.value.trim() || null, domicileState: dState.value.trim().toUpperCase() || null, domicileZip: dZip.value.trim() || null,
            doorType: doorType.value || null, doorWidthIn: numOf(doorW), doorHeightIn: numOf(doorH),
            deckHeightIn: numOf(deckH), dockHigh: dockHigh._box.checked,
            hasSideDoor: sideDoor.style.display === 'none' ? (doorType.value === 'side') : sideDoor._box.checked,   // bl_fleet_0511
            liftgate: liftgate._box.checked, liftgateCapLbs: numOf(lgCap),
            hasPalletJack: palletJack._box.checked, hasRamp: ramp._box.checked, hasEtrack: etrack._box.checked,
            hasLoadBars: loadBars._box.checked, hasStraps: straps._box.checked, hasBlankets: blankets._box.checked,
            palletPositions: numOf(pallets), wheelWellWidthIn: ww,
            tempControl: tempCtl.value || 'none', tempMinF: tempCtl.value === 'none' ? null : numOf(tMin), tempMaxF: tempCtl.value === 'none' ? null : numOf(tMax),
            hazmatPlacarded: hazmat._box.checked, twic: twic._box.checked, tsaSta: tsa._box.checked, bonded: bonded._box.checked,
            teamDriven: team._box.checked, minRpm: minRpm.value ? Number(minRpm.value) : null,
            maxRadiusMiles: numOf(radius), homeTime: homeTime.value || null, specNote: specNote.value.trim() || null,
            trailerType: trType.value || null, trailerLenFt: numOf(trLen), trailerVin: trVin.value.trim().toUpperCase() || null,
            hasTarps: tarps._box.checked, hasChains: chains._box.checked,
          });
          trucks = await pocketTrucks();
          const saved = t && t.id ? t : trucks.find(x => x.unit_no === unit.value.trim());
          if (saved && saved.id && (svc.value || insp.value)) { try { await truckSetMaintenance(saved.id, svc.value || null, insp.value || null); } catch (_) {} }
          renderTrucks();
          try { draftT9.clear(); } catch (_) {}
          fpDone('truck');
          try { closeT9(); } catch (_) {}
          lbToast('🚛 Truck saved' + (vinInfo.textContent.indexOf('✓') === 0 ? ' — VIN verified with U.S. DOT' : '')
            + (coiState === 'covered' ? ' and matched to your certificate of insurance' : '')
            + (coiState === 'coi_vins_pending'   // bl_comp_0545: saved, but not postable until the VIN is matched
                ? '. Upload your insurance ID card or vehicle schedule under Documents — the truck can be posted once we match its VIN.'
                : '. Matching loads unlock on the board.'), 'success', 'Fleet updated');
        }
        catch (e) {
          // 29 Aug 2026 — Add truck used to look like it did nothing. Every code the
          // server can raise on this path is now named and shown:
          //   LB001 truck VIN not on the COI  (or a bad TRAILER vin - different message)
          //   LB002 no usable VIN given
          //   LB003 payload above the chassis GVWR
          //   LB004 no verified COI on file at all - the fleet_truck_coi_gate trigger
          //   22023 a value the RPC rejects (unit number, wheel wells, trailer length)
          //   42501 not a carrier account / not your truck
          // Anything else still shows its own sentence rather than being swallowed.
          try { console.error('[fleet] save truck failed', e && e.code, e && e.message); } catch (_) {}
          if (e && e.code === 'LB002') {
            lbToast('Every truck needs its full 17-character VIN — that is what your insurance certificate lists, and what brokers check before they release a load.', 'urgent', 'VIN required');
            return;
          }
          if (e && e.code === 'LB001') {
            // The same code also guards the TRAILER vin; that message is about the
            // trailer plate, not the insurance schedule, so pass it through as-is.
            if (/trailer/i.test((e && e.message) || '')) {
              lbToast(e.message, 'urgent', 'Check the trailer VIN');
              return;
            }
            let listed = '';
            try {
              const cov9 = await coiVehicles();
              const vins9 = ((cov9 && cov9.vins) || []).map(v => v.vin).filter(Boolean);
              if (vins9.length) listed = ' Right now it covers ' + (vins9.length === 1 ? 'one truck: ' : vins9.length + ' trucks: ') + vins9.join(', ') + '.';
            } catch (_) {}
            lbToast('Your certificate of insurance does not list this VIN, so this truck cannot be dispatched.' + listed
              + ' Ask your insurance agent to add it to the policy schedule — it is free — then upload the updated certificate under Documents. We verify it the same day and the truck goes live.',
              'urgent', 'Not on your insurance');
            return;
          }
          if (e && e.code === 'LB003') { lbToast((e && e.message) || 'That payload does not fit this chassis.', 'urgent', 'Check the payload'); return; }
          if (e && e.code === 'LB004') {
            lbToast((e && e.message)
              || 'We need your certificate of insurance on file and verified before a truck can be added. Upload the COI on your Documents page and we will review it, usually the same working day.',
              'urgent', 'Certificate of insurance needed first');
            return;
          }
          if (e && e.code === '22023') { lbToast((e && e.message) || 'One of the values on this form is not allowed.', 'urgent', 'Check what you typed'); return; }
          if (e && e.code === '42501') { lbToast('This account is not allowed to change that truck. If you think that is wrong, tell your dispatcher.', 'urgent', 'Not allowed on this account'); return; }
          const net9 = /failed to fetch|networkerror|load failed/i.test((e && e.message) || '');
          if (net9) { lbToast('The truck was NOT saved — the app could not reach the server. Check your signal and press Save again.', 'urgent', 'No connection'); return; }
          { const fe9 = friendlyErr9(e); if (fe9) { if (fe9.el) { flag9(fe9.el); try { fe9.el.focus(); } catch (_) {} } lbToast(fe9.msg, 'urgent', fe9.title); return; } }   // bl_fleet_0610
          lbToast(((e && e.message) || 'Could not save.') + (e && e.code ? ' (code ' + e.code + ')' : ''), 'urgent', 'Truck not saved');
        }
        finally {
          // Whatever happened above — a handled code, an unhandled one, or a throw
          // inside the catch itself — the carrier gets a live button back. A stuck
          // 'Saving…' button is what made this look broken rather than blocked.
          btn9.disabled = false; btn9.textContent = 'Save truck';
        }
        } catch (eFatal9) {
          // The outer guard. If we land here the save never even reached the server.
          try { console.error('[fleet] truck form crashed before the save', eFatal9); } catch (_) {}
          lbToast('The form hit a problem before it could save, so nothing was sent. '
            + ((eFatal9 && eFatal9.message) ? '(' + eFatal9.message + ') ' : '')
            + 'Please tell your dispatcher what you had typed and we will sort it out.',
            'urgent', 'Nothing was saved');
        } finally {
          btn9.disabled = false; btn9.textContent = 'Save truck';
        }
      } }, 'Save truck');

      const reqNoteT9 = h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;font-size:.8rem;color:var(--lbc-x-ink3,#94a3b8)' }, 'Fields marked * are required: they are what load boards like DAT and Truckstop ask before a truck can be posted, plus what LoadBoot needs to match loads and check your insurance. Fields marked (optional) help you match more loads. The required fields change with the equipment you pick.');
      // ~30 fields. Losing them to a phone call is the fastest way to make someone give up on
      // the fleet tab, so the whole modal is drafted to this device for 7 days.
      const draftHostT9 = h('div');
      const bodyT9 = h('div', null, [reqNoteT9, draftHostT9,
        sec('The truck', 'Unit number is how we call it out on a dispatch sheet.'),
        row2(unit, plate), eq,
        sec('VIN and insurance', 'We check the VIN against U.S. DOT and against your certificate of insurance as you type.'),
        vin, vinInfo, coiInfo,
        sec('Capacity', 'This is what decides which loads we can offer you — and whether two loads fit on one run.'),
        payload, capHint, row3(cLen, cWid, cHgt), row2(wWell, pallets),
        sec('Doors and deck', 'Shippers filter on this. A truck without it gets skipped.'),
        doorType, sideDoor, row3(doorW, doorH, deckH), dockHigh,
        sec('On-board loading equipment', 'Every box ticked here is a load someone else cannot take.'),
        h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0 12px' }, [liftgate, palletJack, ramp, etrack, loadBars, straps, blankets]),
        lgCap,
        trailerSec,
        sec('Temperature'), tempCtl, tempWrap,
        sec('Certifications and crew'),
        h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:0 12px' }, [hazmat, twic, tsa, bonded, team]),
        sec('Where this truck runs', 'The truck’s own home base — often not the company address on your MCS-150.'),
        h('div', { style: 'display:grid;grid-template-columns:2fr .7fr 1fr;gap:8px' }, [dCity, dState, dZip]),
        row3(radius, minRpm, homeTime),
        sec('Notes'), specNote,
        sec('Maintenance'),
        h('label', { class: 'cp-row-s' }, 'Next service due'), svc,
        h('label', { class: 'cp-row-s' }, 'Annual inspection expires'), insp,
        h('div', { style: 'height:10px' }), postReady, save,
      ]);
      const closeT9 = openModal((t && t.id ? 'Edit truck' : 'Add truck'), [bodyT9]);
      const dkeyT9 = 'truck:' + ((t && t.id) || 'new');
      const draftT9 = attachDraftToContainer(dkeyT9, bodyT9, { ttlMinutes: 60 * 24 * 7 });
      fpWatch('truck', bodyT9);
      setTimeout(() => {
        const mT9 = draftT9.restore();
        if (mT9) { draftHostT9.appendChild(draftBanner(mT9, () => { draftT9.clear(); closeT9(); truckForm(t); }));
          try { readyCheck(); } catch (_) {} }
      }, 60);
      readyCheck();
    }

    const alertHost = h('div');
    // FMCSA cross-match. Brokers and insurers compare the fleet on file against the
    // power units on the MCS-150; the carrier should see that comparison here first,
    // not in a denied claim. Silent when everything lines up.
    (async () => {
      let ck; try { ck = await fleetFmcsaCheck(); } catch (_) { return; }
      const f9 = ((ck && ck.findings) || []).filter(x => x && x.code !== 'no_fmcsa');
      if (!f9.length) return;
      const tone = (lv) => lv === 'block' ? 'red' : lv === 'warn' ? 'amber' : 'blue';
      f9.forEach(x => alertHost.appendChild(h('button', { class: 'cpx-banner ' + tone(x.level), onClick: () =>
        lbToast(x.detail + (ck.safer_url ? '\n\nYour SAFER snapshot: ' + ck.safer_url : ''), x.level === 'block' ? 'urgent' : 'info', x.title) },
        [h('span', null, [icon('alert', 15), '']), h('span', null, x.title), h('span', { class: 'cpx-b-go' }, '\u203a')])));
    })();
    // Maintenance reminders: service due (14d) / inspection due (30d) banners
    (async () => {
      let mt; try { mt = await fleetMaintenance(); } catch (_) { return; }
      (mt || []).forEach(x => {
        if (x.service_due) alertHost.appendChild(h('button', { class: 'cpx-banner amber', onClick: () => truckForm(trucks.find(tt => tt.id === x.id) || null) },
          [h('span', null, [icon('tools',15), '']), h('span', null, 'Unit ' + (x.unit_no || '?') + ' — service due ' + String(x.next_service_date)), h('span', { class: 'cpx-b-go' }, '›')]));
        if (x.inspection_due) alertHost.appendChild(h('button', { class: 'cpx-banner red', onClick: () => truckForm(trucks.find(tt => tt.id === x.id) || null) },
          [h('span', null, [icon('alert',15), '']), h('span', null, 'Unit ' + (x.unit_no || '?') + ' — annual inspection expires ' + String(x.inspection_exp)), h('span', { class: 'cpx-b-go' }, '›')]));
      });
    })();
    (async () => {
      let alerts = []; try { alerts = await pocketFleetAlerts(); } catch (_) { alerts = []; }
      if (!alerts || !alerts.length) return;
      mount(alertHost, h('div', { class: 'cp-card', style: 'border-left:4px solid #f59e0b' }, [
        cardHead('Compliance alerts', alerts.length + ' item' + (alerts.length === 1 ? '' : 's')),
        ...alerts.map(a => h('div', { class: 'cp-row' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, a.name + ' · ' + a.kind), h('div', { class: 'cp-row-s' }, (a.days_left < 0 ? 'Expired ' + Math.abs(a.days_left) + ' days ago' : 'Expires in ' + a.days_left + ' days') + ' (' + a.expires_on + ')')]),
          h('span', { class: 'cp-pill ' + (a.days_left < 0 ? 'red' : 'amber') }, a.days_left < 0 ? 'expired' : 'soon'),
        ])),
      ]));
    })();
    // Service & maintenance log — run equipment upkeep here (no other software needed).
    const serviceHost = h('div');
    const SVC_KINDS = [['oil_change', 'Oil change'], ['tires', 'Tires'], ['brakes', 'Brakes'], ['inspection', 'Inspection'], ['dot_inspection', 'DOT inspection'], ['pm_service', 'PM service'], ['repair', 'Repair'], ['registration', 'Registration'], ['permit', 'Permit'], ['other', 'Other']];
    async function loadService() {
      let recs; try { recs = await fleetServiceList(null, 100); } catch (_) { recs = []; }
      recs = recs || [];
      mount(serviceHost, recs.length ? h('div', null, recs.map(r => h('div', { class: 'cp-trip' }, [
        h('div', { class: 'cp-trip-head' }, [
          h('div', null, [h('div', { class: 'cp-row-t', style: 'text-transform:capitalize' }, (r.kind || '').replace(/_/g, ' ') + (r.truck_unit ? ' · Unit ' + r.truck_unit : '')),
            h('div', { class: 'cp-row-s' }, [r.service_date, r.cost != null ? money(r.cost) : null, r.vendor].filter(Boolean).join(' · '))]),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => { if (!confirm('Delete this service record?')) return; try { await fleetServiceDelete(r.id); loadService(); } catch (e) { alert((e && e.message) || 'Could not delete.'); } } }, 'Delete'),
        ]),
        r.next_due_date ? h('div', { class: 'cp-row-s', style: r.due_soon ? 'color:#d97706' : '' }, (r.due_soon ? '⏰ ' : '') + 'Next due ' + r.next_due_date) : null,
      ].filter(Boolean)))) : flEmpty('tools', 'No service records yet', 'Log oil changes, tires and inspections \u2014 we remind you before the next one is due.'));
    }
    function serviceForm() {
      const truck = h('select', { class: 'cp-in' }, [h('option', { value: '' }, 'No specific truck')].concat(trucks.map(t => h('option', { value: t.id }, 'Unit ' + t.unit_no))));
      const kind = h('select', { class: 'cp-in' }, SVC_KINDS.map(([v, l]) => h('option', { value: v }, l)));
      const date = h('input', { class: 'cp-in', type: 'date' });
      const odo = h('input', { class: 'cp-in', type: 'number', placeholder: 'Odometer (optional)' });
      const cost = h('input', { class: 'cp-in', type: 'number', placeholder: 'Cost (optional)' });
      const vendor = h('input', { class: 'cp-in', placeholder: 'Vendor / shop (optional)' });
      const notes = h('input', { class: 'cp-in', placeholder: 'Notes (optional)' });
      const nextDue = h('input', { class: 'cp-in', type: 'date' });
      let closeM;
      const save = h('button', { class: 'cp-btn', onClick: async (ev) => {
        ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Saving…';
        try { await fleetServiceAdd({ truck_id: truck.value || null, kind: kind.value, service_date: date.value || null, odometer: odo.value || null, cost: cost.value || null, vendor: vendor.value.trim() || null, notes: notes.value.trim() || null, next_due_date: nextDue.value || null }); if (closeM) closeM(); loadService(); }
        catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Save'; alert((e && e.message) || 'Could not save.'); }
      } }, 'Save');
      closeM = openModal('Log service', [h('label', { class: 'cp-row-s' }, 'Truck'), truck, h('label', { class: 'cp-row-s' }, 'Type'), kind, h('label', { class: 'cp-row-s' }, 'Service date'), date, odo, cost, vendor, notes, h('label', { class: 'cp-row-s' }, 'Next due date'), nextDue, save]);
    }
    // 📈 FLEET OPTIMIZATION — real per-truck utilization + top lanes from delivered trips
    const optCard9 = (() => {
      const host9 = h('div', { class: 'cp-card' }, [cardHead([icon('chart',15),' Fleet optimization'], 'last 90 days'), h('div', { class: 'cp-muted' }, 'Loading…')]);
      (async () => {
        let d9; try { d9 = await carrierFleetOptimization(90); } catch (_) { mount(host9, h('span')); return; }
        try { const m9 = await import('./assign-optimizer.js'); m9.renderFleetOptimization(host9, d9 || {}); } catch (_) { mount(host9, h('span')); }
      })();
      return host9;
    })();
    // ELD / TELEMATICS — card lives in ./eld-connect.js (29 Aug 2026): read-only status, vendor-published
    // connect steps, LIVE token test (edge fn eld-test) before save, poller errors surfaced (bl_eld_0297).
    const eldCard9 = h('div', { class: 'cp-card' }, [cardHead([icon('gps',15),' ELD & telematics'], 'device GPS feeds your trips'), h('div', { class: 'cp-muted' }, 'Loading…')]);
    (async () => { try { const m9 = await import('./eld-connect.js'); await m9.mountEldCard(eldCard9, { toast: lbToast }); } catch (_) { mount(eldCard9, h('span')); } })();
    const assignCard9 = h('div', { class: 'cp-card' }, [cardHead('Fleet plan'), h('div', { class: 'cp-muted' }, 'Loading\u2026')]);
    (async () => { try { const m9 = await import('./assign-optimizer.js'); await m9.renderAssignOptimizer(assignCard9, { goBoard: () => go('loads'), addTruck: () => truckForm(null), postTruck: () => openPostingForm(null, 'empty') }); } catch (_) { assignCard9.style.display = 'none'; } })();
    mount(content, h('div', null, [
      alertHost,
      assignCard9,
      optCard9,
      eldCard9,
      readyHost,
      h('div', { class: 'cp-card', 'data-lb': 'drivers-card', 'data-tour': 'fleet-list' }, [
        cardHead('Drivers', drivers.length + ' total'),
        h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-bottom:12px', 'data-lb': 'add-driver', onClick: () => driverForm(lbTakeFleetPrefill('driver')) }, '+ Add driver'),
        driverList,
      ]),
      h('div', { class: 'cp-card', 'data-lb': 'trucks-card' }, [
        cardHead('Trucks & equipment', trucks.length + ' total'),
        h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-bottom:12px', 'data-lb': 'add-truck', onClick: () => truckForm(lbTakeFleetPrefill('truck')) }, '+ Add truck'),
        truckList,
      ]),
      (() => {
      // cxj — Services you offer: LIVE input to the matching engine (read on every automated run).
      // what the carrier offers, and what each one means to a shipper (name = the value the matching engine stores)
      const OPTS = [['Hazmat', 'alert', 'Placarded freight'], ['Team drivers', 'users', 'Two drivers, non-stop'], ['Liftgate', 'upload', 'Deliver with no dock'], ['Tarping', 'shield', 'Covered flatbed loads'], ['TWIC', 'idcard', 'Ports & secure sites'],
        ['Drop and hook', 'refresh', 'Swap trailers, no wait'], ['Expedited', 'zap', 'Time-critical runs'], ['White glove', 'handshake', 'Inside delivery'], ['Multi-stop', 'pin', 'Several picks or drops'], ['Pallet jack', 'tools', 'Unload it yourself']];
      const count = h('span', { class: 'cp-fl-count', style: 'display:none' }, '');
      const head = h('div', { class: 'cp-fl-head' }, [
        h('span', { class: 'cp-fl-head-ic blue' }, [flIc('tag', 21, 2.1)]),
        h('div', null, [h('div', { class: 'cp-fl-title' }, 'Services you offer'), h('div', { class: 'cp-fl-head-sub' }, 'Tick everything your trucks can run')]),
        count,
      ]);
      const body = h('div', null, h('div', { class: 'cp-muted' }, 'Loading…'));
      const card = h('div', { class: 'cp-card cp-fl-svc-card' }, [head, body]);
      (async () => {
        let cur = []; try { cur = ((await myServices()) || {}).services || []; } catch (_) {}
        const state = new Set(cur);
        const saveMsg = h('div', { class: 'cp-fl-saved', 'aria-live': 'polite' });
        let msgT = null;
        const say = (t, bad) => { clearTimeout(msgT); mount(saveMsg, t ? [bad ? null : flIc('check', 13, 2.8), h('span', null, t)].filter(Boolean) : []); saveMsg.classList.toggle('bad', !!bad); };
        const paintCount = () => { const n = OPTS.filter((o) => state.has(o[0])).length; count.textContent = n + ' of ' + OPTS.length; count.classList.toggle('on', n > 0); count.style.display = ''; };
        const tiles = h('div', { class: 'cp-fl-svcs' }, OPTS.map((o) => {
          const icHost = h('span', { class: 'cp-fl-svc-ic' });
          const b = h('button', { type: 'button', class: 'cp-fl-svc', role: 'checkbox', 'aria-label': o[0] + ' — ' + o[2] }, [icHost, h('span', { class: 'cp-fl-svc-tx' }, [h('b', null, o[0]), h('span', null, o[2])])]);
          const paintTile = () => { const on = state.has(o[0]); b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); mount(icHost, on ? flIc('check', 15, 2.8) : flIc(o[1], 15, 1.9)); };
          b.onclick = async () => {
            const was = state.has(o[0]);
            if (was) state.delete(o[0]); else state.add(o[0]);
            paintTile(); paintCount();
            try { await setMyServices([...state]); say('Saved — live on the next matching run'); msgT = setTimeout(() => say(''), 1800); }
            catch (e) { if (was) state.add(o[0]); else state.delete(o[0]); paintTile(); paintCount(); say((e && e.message) || 'Could not save.', true); }   // the tile must not stay lit when the server did not take it
          };
          paintTile();
          return b;
        }));
        paintCount();
        mount(body, [tiles, saveMsg, h('div', { class: 'cp-fl-note' }, [flIc('info', 15, 2), h('span', null, 'A load that needs a service you have not ticked is never pushed to you. Tick it and the very next matching run includes you — it saves the moment you tap.')])]);
      })();
      return card;
    })(),
    h('div', { class: 'cp-card' }, [
        cardHead('Service & maintenance', 'Log & track upkeep'),
        h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-bottom:12px', onClick: () => serviceForm() }, '+ Log service'),
        serviceHost,
      ]),
    ]));
    renderDrivers(); renderTrucks(); renderReady(); loadService();
  }

  /* ----- Finance ----- */
  // 11 Dec 2026 — the page has ONE job: "your money — earned, coming in, to pay". Three numbers on top, seven tabs that
  // each answer one question, and every card says what it is for. Same design as the native app
  // (mobile/src/screens/finance.tsx + finance/*): card head = icon chip + title + its question; button = icon + words.
  const FT = { blue: '#0883F7', ok: '#16A34A', orange: '#FC5305', violet: '#7C3AED' };
  function finHead(ic9, tone, title, sub, right) {
    return h('div', { class: 'fin-head' }, [
      h('span', { class: 'fin-chip', style: 'background:' + tone + '1F;color:' + tone }, icon(ic9, 18)),
      h('div', { class: 'fin-head-t' }, [h('h3', null, title), sub ? h('span', null, sub) : null].filter(Boolean)),
      right || null,
    ].filter(Boolean));
  }
  const ib = (ic9, label, size) => [icon(ic9, size || 15), ' ' + label];
  const finTrack = (at) => h('div', { class: 'fin-track' }, [
    h('span', { class: at === 0 ? 'on' : at === 2 ? 'ok' : 'on' }, 'Due'), h('i', { class: at >= 1 ? (at === 2 ? 'ok' : 'on') : '' }),
    h('span', { class: at >= 1 ? (at === 2 ? 'ok' : 'on') : '' }, 'Sent'), h('i', { class: at === 2 ? 'ok' : '' }),
    h('span', { class: at === 2 ? 'ok' : '' }, 'Received'),
  ]);
  function finCss() {
    if (document.getElementById('lb-fin-css')) return;
    const LN = 'var(--lb-line,var(--lbc-x-line,#22314e))';
    const st = document.createElement('style'); st.id = 'lb-fin-css';
    st.textContent = '.finnav{display:flex;flex-wrap:nowrap;gap:8px;margin-bottom:0;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:2px 0 6px;scrollbar-width:none;scroll-snap-type:x proximity}.finnav::-webkit-scrollbar{display:none}'
      + '.finnav button{flex:none;white-space:nowrap;display:inline-flex;align-items:center;gap:7px;margin-top:0;scroll-snap-align:start;border-radius:999px}'
      + '.finnav .fin-dot{width:7px;height:7px;border-radius:50%;background:#FC5305;display:inline-block}'
      + '.fin-why{display:flex;align-items:center;gap:7px;font-size:.84rem;font-weight:600;color:var(--lbc-x-ink2,#9fb0cc);margin:4px 2px 12px}.fin-why .cp-ic{color:#0883F7}'
      + '.finsum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}'
      + '.finsum .cp-card{position:relative;display:block;width:100%;min-width:0;margin:0!important;padding:11px 12px 11px 16px;text-align:left;font:inherit;color:inherit;cursor:pointer;border-radius:16px}'
      + '.finsum .cp-card.on{border-color:var(--fs-tone);box-shadow:0 0 0 1px var(--fs-tone) inset}'
      + '.finsum .fs-bar{position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--fs-tone)}'
      + '.finsum .fs-k{display:flex;align-items:center;gap:5px;font-size:.62rem;font-weight:800;letter-spacing:.07em;color:var(--lbc-x-ink3,#7f92b3);white-space:nowrap;overflow:hidden}.finsum .fs-k .cp-ic{color:var(--fs-tone)}'
      + '.finsum .fs-v{font-size:1.3rem;font-weight:900;letter-spacing:-.02em;margin-top:2px;line-height:1.25}'
      + '.finsum .fs-s{display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:.74rem;color:var(--lbc-x-ink2,#9fb0cc)}'
      + '.fin-head{display:flex;align-items:center;gap:11px;margin-bottom:12px}.fin-chip{flex:none;width:36px;height:36px;border-radius:11px;display:inline-flex;align-items:center;justify-content:center}'
      + '.fin-head-t{flex:1;min-width:0}.fin-head-t h3{margin:0;font-size:1rem;font-weight:800;letter-spacing:-.01em;line-height:1.2}.fin-head-t>span{display:block;font-size:.8rem;color:var(--lbc-x-ink2,#9fb0cc);margin-top:2px;line-height:1.35}'
      + '.fin-seg{display:inline-flex;flex:none;padding:3px;border-radius:11px;background:rgba(148,163,184,.16);gap:2px}'
      + '.fin-seg button{border:0;background:transparent;font:inherit;font-size:.78rem;font-weight:800;padding:5px 11px;border-radius:8px;cursor:pointer;color:var(--lbc-x-ink3,#7f92b3)}'
      + '.fin-seg button.on{background:var(--lbc-x-field,rgba(255,255,255,.14));color:var(--lbc-x-ink,#fff);box-shadow:0 1px 3px rgba(2,12,30,.18)}'
      + '.fin-track{display:flex;align-items:center;gap:7px;font-size:.68rem;font-weight:800;color:var(--lbc-x-ink3,#94a3b8);margin-top:9px;max-width:420px}.fin-track i{flex:1;height:3px;border-radius:2px;background:rgba(148,163,184,.3)}'
      + '.fin-track .on{color:#0883F7}.fin-track i.on{background:#0883F7}.fin-track .ok{color:#16a34a}.fin-track i.ok{background:#16a34a}'
      + '.fin-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.fin-acts .cp-btn{margin:0}.fin-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}.fin-tags .cp-pill{display:inline-flex;align-items:center;gap:5px;font-weight:800}'
      + '.fin-tags .cp-pill,.fin-head .cp-pill,.cp-pill.fin-nocap{text-transform:none}'
      + '.fin-rowbtn{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer;margin-top:12px;padding:10px 12px;min-height:48px;border-radius:12px;border:1px solid ' + LN + ';background:transparent}'
      + '.fin-item{border:1px solid ' + LN + ';border-radius:14px;padding:13px 15px;margin:0 0 10px}.fin-item-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}'
      + '.fin-amt{font-weight:900;font-size:1.08rem;flex:none}'
      + '.fin-ib{width:40px;height:40px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;flex:none;cursor:pointer;border:1px solid ' + LN + ';background:transparent;color:inherit}'
      + '.fin-x{width:32px;height:32px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;flex:none;cursor:pointer;border:1px solid ' + LN + ';background:transparent;color:inherit}'
      + '.fin-add{margin-top:10px;padding:12px;border-radius:12px;background:rgba(148,163,184,.08)}.fin-add-r{display:flex;gap:8px;align-items:center;margin-bottom:8px}.fin-add .cp-in{margin:0;min-width:0}.fin-add .cp-btn{margin:0;width:100%}'
      + '.fin-form{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-top:10px;max-width:560px}.fin-form .r{display:flex;gap:8px;align-items:flex-end}.fin-form .r>*{flex:1;min-width:0}.fin-form .cp-in{margin:0;width:100%;min-width:0;max-width:none;box-sizing:border-box}.fin-form input[type=date].cp-in{padding-left:10px;padding-right:6px}.fin-form .cp-btn{margin:0;width:100%}.fin-form label{display:block;font-size:.78rem;font-weight:700;margin-bottom:4px;color:var(--lbc-x-ink2,#9fb0cc)}'
      + '.fin-bars{display:flex;align-items:flex-end;gap:3px;height:38px;width:130px}.fin-bars i{flex:1;background:#0883F7;border-radius:2px 2px 0 0;min-height:3px}'
      + '@media(max-width:640px){.cp-kpis{grid-template-columns:repeat(2,1fr)!important}.cp-grid{display:block!important}.cp-grid>*{margin-bottom:12px}'
      + '.fin-acts .cp-btn{flex:1 1 46%}.fin-stack .cp-btn{flex:1 1 100%}.fin-inv3 .cp-btn{flex:1 1 0;min-width:0;padding-left:6px;padding-right:6px}.fin-inv3 .fin-pay{flex:1 1 100%}.fin-form{max-width:none}.fin-wide{width:100%}.finsum{gap:8px}.finsum .cp-card{padding:9px 8px 9px 13px}.finsum .fs-v{font-size:1.08rem}.finsum .fs-k{font-size:.58rem;letter-spacing:.04em}.finsum .fs-s{font-size:.68rem}}';
    document.head.appendChild(st);
  }
  // ---------- 🧾 TAX CENTER — per diem, deadlines, Schedule C (the pieces owner-ops always miss) ----------
  function taxCenter() {
    const card = h('div', { class: 'cp-card' }, h('div', { class: 'cp-muted' }, 'Loading tax centre…'));
    (async () => {
      const yr = new Date().getFullYear();
      const y0 = yr + '-01-01';
      let d = { trips: [], totals: {} }; try { d = (await carrierEarnings(y0, null)) || d; } catch (_) {}
      let ex = []; try { ex = (await carrierExpenses(y0, null, 500)) || []; } catch (_) {}
      // PER DIEM — $80/day, 80% deductible (worth $5k+/yr to an OTR owner-op)
      let nights = 0;
      (d.trips || []).forEach(p => {
        const t = p.trip || {};
        if (t.started_at && t.delivered_at) nights += Math.max(0, Math.round((new Date(t.delivered_at) - new Date(t.started_at)) / 864e5));
      });
      const PD_RATE = 80, PD_PCT = 0.8;
      const pdDeduct = Math.round(nights * PD_RATE * PD_PCT);
      // SCHEDULE C — expense rollup by category
      const byCat = {};
      (ex || []).forEach(e => { const c = String(e.category || 'other'); byCat[c] = (byCat[c] || 0) + (Number(e.amount) || 0); });
      const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
      const exTotal = cats.reduce((a, c) => a + byCat[c], 0);
      // DEADLINES
      const DL = [['Apr 15', 'Q1 estimated tax + Form 1040'], ['Jun 16', 'Q2 estimated tax'],
                  ['Aug 31', 'Form 2290 (HVUT, 55,000+ lb)'], ['Sep 15', 'Q3 estimated tax'], ['Jan 15', 'Q4 estimated tax']];
      const mIdx = { 'Apr': 3, 'Jun': 5, 'Aug': 7, 'Sep': 8, 'Jan': 0 };
      const now = new Date();
      const nextI = DL.findIndex(([dt]) => { const [mo, dy] = dt.split(' '); const dd = new Date(yr + (mo === 'Jan' ? 1 : 0), mIdx[mo], Number(dy)); return dd >= now; });
      const row = (k, v, sub, col) => h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px dashed rgba(148,163,184,.18)' }, [
        h('div', { style: 'min-width:0' }, [h('div', { class: 'cp-row-s', style: 'font-weight:700;color:var(--lbc-x-ink,#dbe6f5)' }, k), sub ? h('div', { class: 'cp-row-s' }, sub) : null].filter(Boolean)),
        h('div', { style: 'font-weight:800;flex:none;color:' + (col || 'var(--lbc-x-ink,#dbe6f5)') }, v),
      ]);
      mount(card, h('div', null, [
        finHead('clipboard', FT.blue, 'Tax centre — ' + yr, 'What to set aside and what to deduct · estimates, not tax advice'),
        h('div', { style: 'background:rgba(34,197,94,.1);border:1px solid rgba(34,197,94,.3);border-radius:12px;padding:12px 14px;margin-bottom:10px' }, [
          h('div', { style: 'font-weight:800;color:var(--lbc-x-ok,#4ade80)' }, 'Per diem — ' + nights + ' nights away'),
          h('div', { style: 'font-size:1.6rem;font-weight:900;color:var(--lbc-x-ok,#4ade80);margin:2px 0' }, '$' + pdDeduct.toLocaleString()),
          h('div', { class: 'cp-row-s' }, nights + ' nights × $' + PD_RATE + '/day × 80% deductible. Most owner-ops leave this on the table — your GPS trip records ARE the proof.'),
        ]),
        h('div', { class: 'cp-row-s', style: 'font-weight:800;margin:10px 0 2px' }, ib('clock', 'Deadlines')),
        ...DL.map(([dt, what], i) => row(dt, i === nextI ? 'NEXT UP' : '', what, i === nextI ? 'var(--lbc-x-gold,#fbbf24)' : 'var(--lbc-x-ink3,#7f92b3)')),
        h('div', { class: 'cp-row-s', style: 'font-weight:800;margin:12px 0 2px' }, ib('chart', 'Schedule C — deductible expenses logged')),
        cats.length ? h('div', null, [...cats.map(c => row(c, '$' + Math.round(byCat[c]).toLocaleString())), row('TOTAL LOGGED', '$' + Math.round(exTotal).toLocaleString(), null, 'var(--lbc-x-ok,#4ade80)')])
          : h('div', { class: 'cp-muted', style: 'padding:6px 0' }, 'No expenses logged yet — log fuel, tolls, scales, repairs under Costs and they roll up here for Schedule C.'),
        h('div', { class: 'cp-row-s', style: 'margin-top:10px;color:var(--lbc-x-ink3,#7f92b3)' }, 'Deduct: fuel · per diem · truck payment interest · insurance · maintenance · tolls · scales · parking · permits. Principal on the truck loan is NOT deductible. This is a worksheet, not tax advice.'),
      ]));
    })();
    return card;
  }

  // ---------- EARNINGS — "what did I keep?": the period's net profit, then every trip's own statement ----------
  function earningsHub() {
    const wrap = h('div');
    let days = 30;
    const M = (v) => { const n = Math.round(Number(v) || 0); return (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString(); };
    const M2 = (v) => (v == null ? '—' : (Number(v) < 0 ? '−' : '') + '$' + Math.abs(Number(v)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const HC = { good: ['rgba(34,197,94,.16)', 'var(--lbc-x-ok,#4ade80)'], ok: ['rgba(245,158,11,.16)', 'var(--lbc-x-gold,#fbbf24)'], risky: ['rgba(239,68,68,.16)', 'var(--lbc-x-danger,#f87171)'], unknown: ['rgba(148,163,184,.14)', 'var(--lbc-x-ink3,#94a3b8)'] };

    const openCostModel = async () => {
      let cm = {}; try { cm = (await getCostModel()) || {}; } catch (_) {}
      const f = (lbl, key, ph) => { const i = h('input', { class: 'cp-in', type: 'number', step: '0.01', placeholder: ph, value: cm[key] != null ? cm[key] : '' }); i.dataset.k = key; return h('div', null, [h('div', { class: 'cp-row-s', style: 'font-weight:700' }, lbl), i]); };
      const fields = [f('Truck MPG', 'truck_mpg', '6.5'), f('Fuel $/gal', 'fuel_price', '3.85'), f('Driver pay $/mi', 'driver_pay_per_mile', '0.65'), f('Maintenance $/mi', 'maint_per_mile', '0.18'), f('Fixed overhead $/mi', 'fixed_per_mile', '0.35'), f('Factoring %', 'factoring_pct', '3')];
      let close9 = null;
      const save = h('button', { class: 'cp-btn', style: 'margin-top:12px;width:100%', onClick: async (ev) => {
        const b = ev.currentTarget; b.disabled = true;
        const o = {}; fields.forEach(fd => { const i = fd.querySelector('input'); const v = i.value.trim(); if (v !== '') o[i.dataset.k] = Number(v); });
        try { await setCostModel(o); if (close9) close9(); lbToast('Saved — every trip is now priced with these numbers.', 'success', 'Cost model'); render(); }
        catch (e) { b.disabled = false; lbToast((e && e.message) || 'Failed.', 'urgent'); }
      } }, ib('check', 'Save cost model'));
      close9 = openModal('My cost model', [
        h('div', { class: 'cp-row-s', style: 'margin-bottom:10px;line-height:1.6' }, 'These numbers drive every automatic cost line below. Set them once — every trip is priced with YOUR real costs.'),
        h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px' }, fields),
        save,
      ]);
    };

    const tripRow = (p) => {
      const tr = p.trip || {}, rev = p.revenue || {}, cst = p.costs || {}, mt = p.metrics || {};
      const hc = HC[mt.health || 'unknown'] || HC.unknown;
      const body = h('div', { style: 'display:none' });
      const head = h('div', { style: 'display:flex;justify-content:space-between;gap:10px;align-items:center;cursor:pointer;padding:10px 0', onClick: () => {
        const open = body.style.display !== 'none';
        body.style.display = open ? 'none' : 'block';
        if (!open) drawBody();
      } }, [
        h('div', { style: 'min-width:0' }, [
          h('div', { class: 'cp-row-t' }, (tr.origin || '—') + ' → ' + (tr.destination || '—')),
          h('div', { class: 'cp-row-s' }, [tr.delivered_at ? new Date(tr.delivered_at).toLocaleDateString() : (tr.status || ''), (tr.miles_total ? Math.round(tr.miles_total) + ' mi' : null), (mt.rpm != null ? '$' + mt.rpm + '/mi' : null)].filter(Boolean).join(' · ')),
        ]),
        h('div', { style: 'text-align:right;flex:none' }, [
          h('div', { style: 'font-weight:900;font-size:1.05rem;color:' + (Number(p.net) >= 0 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-danger,#f87171)') }, M(p.net)),
          h('span', { class: 'cp-pill', style: 'background:' + hc[0] + ';color:' + hc[1] + ';font-weight:800' }, (mt.margin_pct != null ? mt.margin_pct + '% margin' : 'n/a')),
        ]),
      ]);
      const drawBody = () => {
        const ln = (lbl, amt, sub, col, onDel) => h('div', { style: 'display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed rgba(148,163,184,.18)' }, [
          h('div', { style: 'min-width:0' }, [h('div', { class: 'cp-row-s', style: 'font-weight:700;color:var(--lbc-x-ink,#dbe6f5)' }, lbl), sub ? h('div', { class: 'cp-row-s' }, sub) : null].filter(Boolean)),
          h('div', { style: 'display:flex;gap:8px;align-items:center;flex:none' }, [
            h('span', { style: 'font-weight:800;color:' + (col || 'var(--lbc-x-ink,#dbe6f5)') }, amt),
            onDel ? h('button', { class: 'fin-x', 'aria-label': 'Remove', title: 'Remove', onClick: onDel }, icon('x', 14)) : null,
          ].filter(Boolean)),
        ]);
        const rows = [];
        rows.push(h('div', { class: 'cp-row-s', style: 'font-weight:800;color:var(--lbc-x-ok,#4ade80);margin-top:6px' }, 'MONEY IN'));
        rows.push(ln('Linehaul', M2(rev.linehaul), null, 'var(--lbc-x-ok,#4ade80)'));
        (rev.accessorials || []).forEach(a => rows.push(ln(String(a.kind || '').toUpperCase(), M2(a.amount), a.status === 'approved' ? 'approved' : a.status, a.status === 'approved' ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-ink3,#94a3b8)')));
        (rev.custom || []).forEach(c => rows.push(ln(c.label, M2(c.amount), c.category, 'var(--lbc-x-ok,#4ade80)', async () => { try { await tripFinanceRemove(c.id); render(); } catch (_) {} })));
        rows.push(ln('GROSS', M2(rev.gross), null, 'var(--lbc-x-ok,#4ade80)'));
        rows.push(h('div', { class: 'cp-row-s', style: 'font-weight:800;color:var(--lbc-x-danger,#f87171);margin-top:10px' }, 'MONEY OUT'));
        (cst.auto || []).forEach(c => rows.push(ln(c.label, '−' + M2(c.amount).slice(1), 'auto', 'var(--lbc-x-danger,#f87171)')));
        (cst.custom || []).forEach(c => rows.push(ln(c.label, '−' + M2(c.amount).slice(1), c.category, 'var(--lbc-x-danger,#f87171)', async () => { try { await tripFinanceRemove(c.id); render(); } catch (_) {} })));
        rows.push(ln('TOTAL COST', '−' + M2(cst.total).slice(1), null, 'var(--lbc-x-danger,#f87171)'));
        rows.push(h('div', { style: 'display:flex;justify-content:space-between;padding:10px 0 4px;border-top:2px solid rgba(148,163,184,.25);margin-top:6px' }, [
          h('div', { style: 'font-weight:900;font-size:1rem' }, 'NET PROFIT'),
          h('div', { style: 'font-weight:900;font-size:1.15rem;color:' + (Number(p.net) >= 0 ? 'var(--lbc-x-ok,#4ade80)' : 'var(--lbc-x-danger,#f87171)') }, M2(p.net)),
        ]));
        const mtile = (k, v) => h('div', { style: 'flex:1;min-width:88px;text-align:center;padding:7px 4px;border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:10px' }, [
          h('div', { style: 'font-size:.62rem;letter-spacing:.08em;color:var(--lbc-x-ink3,#7f92b3);font-weight:800' }, k),
          h('div', { style: 'font-weight:800;margin-top:2px' }, v),
        ]);
        rows.push(h('div', { style: 'display:flex;gap:7px;flex-wrap:wrap;margin-top:10px' }, [
          mtile('RPM', mt.rpm != null ? '$' + mt.rpm : '—'),
          mtile('COST/MI', mt.cpm != null ? '$' + mt.cpm : '—'),
          mtile('NET/MI', mt.net_per_mile != null ? '$' + mt.net_per_mile : '—'),
          mtile('NET/HR', mt.net_per_hour != null ? '$' + mt.net_per_hour : '—'),
          mtile('BREAK-EVEN', mt.breakeven_rpm != null ? '$' + mt.breakeven_rpm + '/mi' : '—'),
        ]));
        // add a custom line to THIS trip: [Cost | Earning] [category] / [what] [$] / button
        let dir = 'cost';
        const dirSeg = h('div', { class: 'fin-seg' });
        const drawDir = () => mount(dirSeg, [['cost', 'Cost'], ['earning', 'Earning']].map(([v, l]) => h('button', { class: dir === v ? 'on' : '', onClick: () => { dir = v; drawDir(); } }, l)));
        drawDir();
        const catI = h('select', { class: 'cp-in', 'aria-label': 'Category', style: 'flex:1' }, ['tolls', 'fuel', 'lumper', 'scale', 'parking', 'repair', 'bonus', 'other'].map(c => h('option', { value: c }, c.charAt(0).toUpperCase() + c.slice(1))));
        const labI = h('input', { class: 'cp-in', placeholder: 'What was it?', style: 'flex:1' });
        const amtI = h('input', { class: 'cp-in', type: 'number', step: '0.01', placeholder: '$ 0.00', style: 'width:110px;flex:none' });
        const addB = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
          const b = ev.currentTarget;
          if (!labI.value.trim() || !(Number(amtI.value) > 0)) { lbToast('Add a label and an amount.', 'warning'); return; }
          b.disabled = true;
          try { await tripFinanceAdd(tr.id, dir, catI.value, labI.value.trim(), Number(amtI.value)); render(); }
          catch (e) { b.disabled = false; lbToast((e && e.message) || 'Failed.', 'urgent'); }
        } }, ib('plus', 'Add to this trip'));
        rows.push(h('div', { style: 'margin-top:10px' }, [
          h('div', { class: 'cp-row-s', style: 'font-weight:700;margin-bottom:6px' }, 'Add a cost or an earning to this trip'),
          h('div', { class: 'fin-add', style: 'margin-top:0' }, [h('div', { class: 'fin-add-r' }, [dirSeg, catI]), h('div', { class: 'fin-add-r' }, [labI, amtI]), addB]),
        ]));
        mount(body, h('div', { style: 'padding:4px 2px 10px' }, rows));
      };
      return h('div', { style: 'border-bottom:1px solid rgba(148,163,184,.14)' }, [head, body]);
    };

    async function render() {
      finCss();
      const head = (right) => finHead('finance', FT.ok, 'Net profit', 'Did this period pay?', right);
      mount(wrap, h('div', { class: 'cp-card' }, [head(), h('div', { class: 'cp-muted' }, 'Loading earnings…')]));
      const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
      let d; try { d = await carrierEarnings(from, null); }
      catch (e) { mount(wrap, h('div', { class: 'cp-card' }, [head(), h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load.')])); return; }
      let cm = null; try { cm = await getCostModel(); } catch (_) {}
      const t = d.totals || {}, trips = d.trips || [];
      const seg9 = h('div', { class: 'fin-seg' }, [[7, '7d'], [30, '30d'], [90, '90d']].map(([n, l]) => h('button', { class: days === n ? 'on' : '', onClick: () => { days = n; render(); } }, l)));
      const okC = 'var(--lbc-x-ok,#4ade80)', badC = 'var(--lbc-x-danger,#f87171)', inkC = 'var(--lbc-x-ink,#dbe6f5)';
      const gross = Math.max(0, Number(t.gross) || 0), net = Number(t.net) || 0;
      const kept = gross > 0 ? Math.max(0, Math.min(1, net / gross)) : 0;
      const kt = (k, v, col) => h('div', { style: 'flex:1;min-width:90px;text-align:center;padding:9px 5px;border:1px solid var(--lb-line,var(--lbc-x-line,#22314e));border-radius:12px' }, [
        h('div', { style: 'font-size:.6rem;letter-spacing:.09em;color:var(--lbc-x-ink3,#7f92b3);font-weight:800' }, k),
        h('div', { style: 'font-weight:900;margin-top:2px;color:' + (col || inkC) }, v),
      ]);
      // what the automatic cost lines are priced with — shown on the row, so the card says what its numbers rest on
      const cmLine = cm ? [cm.truck_mpg != null ? cm.truck_mpg + ' mpg' : null, cm.fuel_price != null ? '$' + cm.fuel_price + '/gal' : null, cm.driver_pay_per_mile != null ? '$' + cm.driver_pay_per_mile + '/mi driver' : null].filter(Boolean).join(' · ') : '';
      mount(wrap, [
        h('div', { class: 'cp-card' }, [
          head(seg9),
          h('div', { style: 'text-align:center;padding:0 0 4px' }, [
            h('div', { style: 'font-size:2.5rem;font-weight:900;letter-spacing:-.03em;line-height:1.2;color:' + (net >= 0 ? okC : badC) }, M(t.net)),
            h('div', { class: 'cp-row-s' }, (t.trip_count || 0) + ' trips · ' + Math.round(t.miles || 0).toLocaleString() + ' mi'),
          ]),
          h('div', { style: 'display:flex;height:8px;border-radius:5px;overflow:hidden;margin-top:10px;background:' + (gross > 0 ? 'rgba(252,83,5,.38)' : 'rgba(148,163,184,.2)') }, h('div', { style: 'width:' + (kept * 100) + '%;background:' + okC })),
          h('div', { style: 'display:flex;justify-content:space-between;gap:8px;margin-top:5px;font-size:.74rem;color:var(--lbc-x-ink3,#7f92b3)' }, [
            h('span', null, [h('b', { style: 'color:' + inkC }, M(net)), ' kept']),
            h('span', { style: 'text-align:right' }, [h('b', { style: 'color:' + inkC }, M(t.costs)), ' costs of ', h('b', { style: 'color:' + inkC }, M(t.gross)), ' gross']),
          ]),
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [
            kt('REV/MI', t.rpm != null ? '$' + t.rpm : '—'),
            kt('COST/MI', t.cpm != null ? '$' + t.cpm : '—'),
            kt('NET/MI', t.net_per_mile != null ? '$' + t.net_per_mile : '—', Number(t.net_per_mile) >= 0 ? okC : badC),
            kt('NET/HR', t.net_per_hour != null ? '$' + t.net_per_hour : '—'),
            kt('MARGIN', t.margin_pct != null ? t.margin_pct + '%' : '—', (t.margin_pct >= 30 ? okC : t.margin_pct >= 15 ? 'var(--lbc-x-gold,#fbbf24)' : badC)),
          ]),
          h('button', { class: 'fin-rowbtn', 'aria-label': 'My cost model', onClick: openCostModel }, [icon('cog', 18),
            h('span', { style: 'flex:1;min-width:0' }, [h('b', { style: 'display:block;font-size:.86rem' }, 'My cost model'), h('span', { class: 'cp-row-s', style: 'display:block' }, cmLine || 'Set your MPG, fuel price and driver pay — every trip is priced with them')]),
            icon('chevR', 16)]),
        ]),
        h('div', { class: 'cp-card' }, [
          finHead('trips', FT.blue, 'Trip by trip', 'Which loads were worth it? Tap one for its full statement'),
          trips.length ? h('div', null, trips.map(tripRow))
            : h('div', { class: 'cp-muted', style: 'text-align:center;padding:16px' }, 'No trips in this period yet. Once you deliver, each trip gets its own full statement here.'),
        ]),
      ]);
    }
    render();
    return wrap;
  }

  async function loadFinance() {
    showSkeleton(content, 'cards');
    let rows; try { rows = await pocketInvoices(100); } catch (e) { mount(content, h('div', { class: 'cp-card' }, [h('div', { class: 'cp-muted' }, 'Could not load your finance data — check your connection.'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => loadFinance() }, 'Retry')])); return; }
    rows = rows || [];
    const dueRows9 = rows.filter(i => i.status === 'sent');
    const due = dueRows9.reduce((a, i) => a + (Number(i.fee) || 0), 0);
    let sec = 'earn';
    try { if (window.__finSec9) { sec = window.__finSec9; window.__finSec9 = null; } } catch (_) {}
    let finClose9 = null;   // the open Finance popup, if any
    // after a change: close the popup, come back to the SAME tab
    const reload9 = () => { try { if (finClose9) finClose9(); } catch (_) {} finClose9 = null; try { window.__finSec9 = sec; } catch (_) {} loadFinance(); };
    finCss();

    // ---- 🏦 FACTORING (NOA) — org-level by design: an NOA legally binds ALL your invoices (UCC 9-406);
    // there is no per-load bank/factor toggle. Switching back needs the factor's signed RELEASE letter.
    // (11 Dec 2026: the forms live in a popup opened from the compact "Where brokers pay" card on Money in.)
    const factoringBody9 = () => {
      const host9 = h('div', null, h('div', { class: 'cp-muted' }, 'Loading…'));
      (async () => {
        let pp9 = null; try { pp9 = await myPaymentProfile(); } catch (_) {}
        const st9 = (pp9 && pp9.noa_status) || 'none';
        const on9 = !!(pp9 && pp9.factoring_noa);
        const chip9 = { pending: ['var(--lbc-x-gold,#fbbf24)', 'NOA under LoadBoot review — brokers already see the factor\u2019s details with a “verification pending” note'], verified: ['var(--lbc-x-ok,#4ade80)', 'NOA verified — every broker payment panel shows your FACTOR\u2019s remit-to, never your bank'], rejected: ['var(--lbc-x-danger,#f87171)', 'NOA rejected — fix and resubmit'], released: ['var(--lbc-x-ink3,#94a3b8)', 'Factoring released — brokers pay your own bank again'], none: ['var(--lbc-x-ink3,#94a3b8)', 'Not using factoring — brokers pay your bank on file directly'] }[st9] || ['var(--lbc-x-ink3,#94a3b8)', ''];
        const f9 = { factoring_company: (pp9 && pp9.factoring_company) || '', account_title: '', bank_name: '', account_number: '', routing_number: '', remittance_email: '', payment_method: 'ACH', advance_pct: '', fee_pct: '', terms_days_broker: '30' };
        const inp9 = (k9, lbl9, ph9) => { const i9 = h('input', { class: 'cp-in', placeholder: ph9 || '', value: f9[k9] || '' }); i9.oninput = () => { f9[k9] = i9.value; }; return h('div', { style: 'flex:1;min-width:190px' }, [h('label', { class: 'cp-lbl' }, lbl9), i9]); };
        const msg9 = h('div', { style: 'margin-top:6px;min-height:1em;color:var(--lbc-x-danger,#f87171);font-weight:700;font-size:.82rem' });
        const form9 = h('div', { style: on9 ? 'display:none' : '' }, [
          h('div', { class: 'cp-row-s', style: 'line-height:1.7;margin:8px 0' }, 'Use a factoring company? Declare it here ONCE — it applies to ALL your loads (a Notice of Assignment legally covers every invoice — that\u2019s why there is no per-trip choice). Brokers then automatically see your factor\u2019s remit-to details instead of your bank, with the NOA warning. First upload the factor\u2019s NOA letter under Documents → Factoring NOA.'),
          h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
            inp9('factoring_company', 'Factoring company *', 'e.g. OTR Capital'),
            inp9('account_title', 'Remit-to payee name *', 'exactly as the factor wrote it'),
            inp9('bank_name', 'Factor\u2019s bank *', ''),
            inp9('account_number', 'Factor account #', ''),
            inp9('routing_number', 'Factor routing (ACH)', ''),
            inp9('remittance_email', 'Factor remittance email', 'payments@factor.com'),
            inp9('advance_pct', 'Advance % they pay you', 'e.g. 95'),
            inp9('fee_pct', 'Factor fee %', 'e.g. 3'),
            inp9('terms_days_broker', 'Days the broker gets to pay the factor', '30'),
          ]),
          h('button', { class: 'cp-btn', style: 'margin-top:10px', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
            try { await carrierFactoringSet({ action: 'activate', factoring_company: f9.factoring_company, remit: { account_title: f9.account_title, bank_name: f9.bank_name, account_number: f9.account_number, routing_number: f9.routing_number, remittance_email: f9.remittance_email, payment_method: f9.payment_method, advance_pct: f9.advance_pct || null, fee_pct: f9.fee_pct || null, terms_days_broker: f9.terms_days_broker || '30' } }); lbToast('Factoring submitted — LoadBoot verifies the NOA, brokers with open loads are being notified.', 'ok', 'NOA filed'); reload9(); }
            catch (e9) { b9.disabled = false; msg9.textContent = (e9 && e9.message) || 'Failed.'; } } }, ib('check', 'Activate factoring — file the NOA')),
          msg9,
        ]);
        // bl_fin_0299 (29 Aug 2026): factoring ON but the factor's ACH details missing (NOA letters often carry
        // only a P.O. box) — let the carrier complete them here without re-filing the NOA. Staff verify before
        // the first settlement (remit_verified flag).
        const fr9 = (pp9 && pp9.factor_remit) || {};
        const remitRow9 = on9 ? (() => {
          const g9 = { account_title: fr9.account_title || (pp9 && pp9.factoring_company) || '', bank_name: fr9.bank_name || '', account_number: '', routing_number: '', remittance_email: fr9.remittance_email || '', source: '' };
          const gi9 = (k9, lbl9, ph9) => { const i9 = h('input', { class: 'cp-in', placeholder: ph9 || '', value: g9[k9] || '', autocomplete: 'off' }); i9.oninput = () => { g9[k9] = i9.value; }; return h('div', { style: 'flex:1;min-width:190px' }, [h('label', { class: 'cp-lbl' }, lbl9), i9]); };
          const gmsg9 = h('div', { style: 'margin-top:6px;min-height:1em;color:var(--lbc-x-danger,#f87171);font-weight:700;font-size:.82rem' });
          const open9 = !fr9.has_ach;
          const formHost9 = h('div', { style: open9 ? '' : 'display:none' }, [
            h('div', { class: 'cp-row-s', style: 'line-height:1.7;margin:8px 0' }, 'These are the details your FACTORING COMPANY gave you for receiving payments — from their welcome packet, remittance-instructions letter, or their portal. Not your own bank. Brokers and LoadBoot pay the factor here; the factor pays you.'),
            h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, [
              gi9('account_title', 'Payee name (exactly as the factor wrote it) *', ''),
              gi9('bank_name', 'Factor’s bank *', ''),
              gi9('account_number', 'Factor’s account number *', 'full number'),
              gi9('routing_number', 'Factor’s ACH routing number *', '9 digits'),
              gi9('remittance_email', 'Factor’s remittance / AR email', 'e.g. invoice@factor.com'),
              gi9('source', 'Where did you get these? ', 'e.g. Flat Rate welcome packet, page 2'),
            ]),
            h('button', { class: 'cp-btn', style: 'margin-top:10px', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true; gmsg9.textContent = '';
              try { const r9 = await carrierFactoringRemitUpdate(g9); if (r9 && r9.error) throw new Error(r9.error); lbToast('Saved — LoadBoot confirms these with ' + ((pp9 && pp9.factoring_company) || 'your factor') + ' before the first settlement.', 'success', 'Remit-to saved'); reload9(); }
              catch (e9) { b9.disabled = false; gmsg9.textContent = (e9 && e9.message) || 'Failed.'; } } }, ib('check', 'Save factor remit-to details')),
            gmsg9,
          ]);
          return h('div', { style: 'margin-top:12px;padding-top:10px;border-top:1px solid var(--lbc-x-line,rgba(255,255,255,.08))' }, [
            h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap' }, [
              h('div', null, [h('div', { style: 'font-weight:800' }, 'Factor’s remit-to (where brokers and LoadBoot send the money)'),
                h('div', { class: 'cp-row-s' }, fr9.has_ach ? ((fr9.account_title || '') + ' · ' + (fr9.bank_name || '') + ' ····' + (fr9.account_last4 || '') + (fr9.remit_verified === false ? ' · LoadBoot is confirming these with the factor' : fr9.remit_verified ? ' · confirmed' : '')) : (fr9.remit_to ? 'On file: ' + fr9.remit_to + ' (mailing address only — no ACH yet)' : 'Not on file yet'))]),
              !open9 ? h('button', { class: 'cp-btn ghost cp-btn-sm', onClick: () => { formHost9.style.display = formHost9.style.display === 'none' ? '' : 'none'; } }, ib('pen', 'Update')) : null,
            ].filter(Boolean)),
            !fr9.has_ach ? h('div', { style: 'margin-top:6px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);border-radius:11px;padding:9px 12px;color:var(--lbc-x-gold,#fcd9a2);line-height:1.5;font-size:.86rem' }, 'Action needed: your factor’s ACH details are missing, so settlements cannot be paid electronically. Fill them in below (2 minutes).') : null,
            formHost9,
          ].filter(Boolean));
        })() : null;
        const releaseRow9 = on9 ? h('div', { style: 'margin-top:10px' }, [
          h('div', { class: 'cp-row-s', style: 'line-height:1.65' }, 'Leaving your factor? Upload their signed RELEASE LETTER under Documents → Factoring NOA, then tap below — until the release, brokers must keep paying the factor.'),
          h('button', { class: 'cp-btn ghost', style: 'margin-top:7px', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
            try { await carrierFactoringSet({ action: 'release', release_doc: 'documents:noa-release' }); lbToast('Release filed — after LoadBoot verifies it, brokers pay your own bank again.', 'ok', 'Release filed'); reload9(); }
            catch (e9) { b9.disabled = false; msg9.textContent = (e9 && e9.message) || 'Failed.'; } } }, ib('logout', 'I left my factor — file the release')),
          msg9,
        ]) : null;
        // PER-BROKER control: choose which brokers pay your factor and which pay you directly
        const brokerList9 = on9 ? (() => {
          const w9 = h('div', { style: 'margin-top:12px' }, h('div', { class: 'cp-muted' }, 'Loading your brokers…'));
          (async () => {
            let bl9; try { bl9 = await carrierFactoringBrokers(); } catch (_) { mount(w9, h('span')); return; }
            const bs9 = (bl9 && bl9.brokers) || [];
            if (!bs9.length) { mount(w9, h('div', { class: 'cp-row-s' }, 'No brokers hauled for yet — as soon as you book a load, the broker appears here with a factor/direct switch.')); return; }
            mount(w9, h('div', null, [
              h('div', { style: 'font-weight:800;margin-bottom:4px' }, 'Per-broker control'),
              h('div', { class: 'cp-row-s', style: 'line-height:1.6;margin-bottom:8px' }, 'Choose which brokers pay your FACTOR and which pay YOU directly. Use “direct” only if your factoring contract is non-exclusive AND that broker never got an NOA from your factor — otherwise keep them on factor.'),
              ...bs9.map((b9) => {
                const isDirect9 = b9.mode === 'direct';
                const btn9 = h('button', { class: 'cp-btn ghost cp-btn-sm', style: 'font-size:.74rem', onClick: async (ev9) => { const x9 = ev9.currentTarget; x9.disabled = true;
                  try { await carrierFactoringBrokerSet(b9.org_id, !isDirect9); lbToast((b9.name || 'Broker') + ' → ' + (!isDirect9 ? 'DIRECT to your bank' : 'via ' + ((bl9 && bl9.factoring_company) || 'factor')) + ' — the broker was notified.', 'ok', 'Switched'); reload9(); }
                  catch (e9) { x9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent', 'Switch'); } } }, ib('refresh', isDirect9 ? 'Switch to factor' : 'Switch to direct'));
                return h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--lbc-x-line,rgba(255,255,255,.07));flex-wrap:wrap' }, [
                  h('div', null, [h('b', { style: 'font-size:.86rem' }, b9.name || 'Broker'), h('div', { class: 'cp-row-s' }, (b9.trips || 0) + ' trips')]),
                  h('div', { style: 'display:flex;align-items:center;gap:8px' }, [
                    h('span', { class: 'cp-pill fin-nocap', style: 'font-weight:800;' + (isDirect9 ? 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' : 'background:rgba(139,92,246,.18);color:var(--lbc-x-violet,#c4b5fd)') }, ib('bank', isDirect9 ? 'pays you directly' : 'pays your factor', 13)),
                    btn9,
                  ]),
                ]);
              }),
            ]));
          })();
          return w9;
        })() : null;
        mount(host9, h('div', null, [
          h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
            h('span', { class: 'cp-pill', style: 'font-weight:800;color:' + chip9[0] }, (on9 ? ((pp9 && pp9.factoring_company) || 'Factoring') + ' · ' : '') + st9.toUpperCase()),
          ]),
          h('div', { class: 'cp-row-s', style: 'margin-top:6px;line-height:1.65' }, chip9[1]),
          form9, remitRow9, brokerList9, releaseRow9,
        ].filter(Boolean)));
      })();
      return host9;
    };

    // Money in: where broker money lands (your bank, or your factor). One compact card; the long forms open as a popup.
    const brokersHead9 = (right) => finHead('bank', FT.violet, 'Where brokers pay', 'Your bank or your factor', right);
    const brokersPayCard9 = h('div', { class: 'cp-card' }, [brokersHead9(), h('div', { class: 'cp-muted' }, 'Loading…')]);
    (async () => {
      let pp9 = null; try { pp9 = await myPaymentProfile(); } catch (_) {}
      const st9 = (pp9 && pp9.noa_status) || 'none', on9 = !!(pp9 && pp9.factoring_noa), fr9 = (pp9 && pp9.factor_remit) || {};
      const tone9 = st9 === 'verified' ? ['rgba(139,92,246,.18)', 'var(--lbc-x-violet,#c4b5fd)'] : st9 === 'pending' ? ['rgba(245,158,11,.16)', 'var(--lbc-x-gold,#fbbf24)'] : st9 === 'rejected' ? ['rgba(239,68,68,.14)', 'var(--lbc-x-danger,#f87171)'] : ['rgba(34,197,94,.14)', 'var(--lbc-x-ok,#4ade80)'];
      const line9 = { pending: 'NOA under LoadBoot review — brokers already see your factor’s details, marked “verification pending”', verified: 'NOA verified — every broker pays your factor, never your bank', rejected: 'NOA rejected — fix it and resubmit', released: 'Factoring released — brokers pay your own bank again', none: 'Not using factoring — brokers pay your bank on file directly' };
      mount(brokersPayCard9, [
        brokersHead9(h('span', { class: 'cp-pill', style: 'font-weight:800;flex:none;background:' + tone9[0] + ';color:' + tone9[1] }, on9 ? st9.charAt(0).toUpperCase() + st9.slice(1) : 'Direct')),
        h('div', { class: 'cp-row-t' }, on9 ? ((pp9 && pp9.factoring_company) || 'Your factor') : 'Your bank on file'),
        h('div', { class: 'cp-row-s', style: 'line-height:1.6' }, line9[st9] || line9.none),
        (on9 && !fr9.has_ach) ? h('div', { style: 'margin-top:8px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);border-radius:11px;padding:9px 12px;color:var(--lbc-x-gold,#fcd9a2);line-height:1.5;font-size:.86rem' }, 'Action needed: your factor’s ACH details are missing, so settlements cannot be paid electronically.') : null,
        h('div', { class: 'fin-acts' }, h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { finClose9 = openModal('Factoring — how brokers pay you', [factoringBody9()]); } }, ib(on9 ? 'cog' : 'handshake', on9 ? 'Manage factoring' : 'Set up factoring'))),
      ].filter(Boolean));
    })();

    // the account statement: a popup behind the "Statement" button on the Fees tab
    const openStatement9 = async () => {
      let s; try { s = await pocketStatement(); } catch (e) { lbToast((e && e.message) || 'Could not load.', 'urgent', 'Statement'); return; }
      s = s || {};
      const settlements = Array.isArray(s.settlements) ? s.settlements : [];
      const line = (k, v) => h('div', { class: 'cp-row' }, [h('div', { class: 'cp-row-t' }, k), h('span', null, v)]);
      const download = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
        const rowsTxt = [
          'LoadBoot — Account Statement',
          'Carrier: ' + (s.carrier || '—'),
          'Generated: ' + new Date().toLocaleString(),
          '',
          'Invoices total,' + (s.invoices_total || 0),
          'Fees outstanding,' + (s.fees_outstanding || 0),
          'Fees paid,' + (s.fees_paid || 0),
          'Adjustments,' + (s.adjustments || 0),
          'Open disputes,' + (s.open_disputes || 0),
          '',
          'Settlement,Net,Status',
          ...settlements.map(x => [x.no, x.net, x.status].join(',')),
        ].join('\n');
        const blob = new Blob([rowsTxt], { type: 'text/csv' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = 'loadboot-statement-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a); a.click(); a.remove();
      } }, ib('download', 'CSV'));
      const downloadPdf = h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#0883F7', onClick: () => openPrintable('Account Statement', 'STATEMENT', [
        { rows: [['Carrier', s.carrier || '—'], ['Generated', new Date().toLocaleString()], ['Invoices', String(s.invoices_total || 0)], ['Fees outstanding', money(s.fees_outstanding || 0)], ['Fees paid', money(s.fees_paid || 0)], ['Adjustments', money(s.adjustments || 0)], ['Open disputes', String(s.open_disputes || 0)]] },
        { h: 'Invoices', rows: rows.map(i => [i.invoice_no || '—', money(i.gross || 0) + ' gross · ' + money(i.fee || 0) + ' fee · ' + (i.status || '')]) },
        { h: 'Settlements', rows: settlements.map(x => [String(x.no || '—'), money(x.net || 0) + ' · ' + (x.status || '—')]) },
      ]) }, ib('download', 'PDF'));
      const settleList = settlements.length ? h('div', { style: 'margin-top:10px' }, [h('b', { class: 'cp-row-s' }, 'Settlements'), ...settlements.map(x => h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, 'Settlement ' + (x.no || '—')), h('div', { class: 'cp-row-s' }, x.status || '—')]),
        h('div', { style: 'display:flex;gap:8px;align-items:center' }, [h('b', null, money(x.net || 0)), h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#0883F7', onClick: () => openPrintable('Settlement ' + (x.no || ''), 'SETTLEMENT', [
          { rows: [['Settlement #', String(x.no || '—')], ['Status', x.status || '—'], ['Net paid', money(x.net || 0)], ['Gross', money(x.gross || x.net || 0)], ['Fees', money(x.fees || 0)], ['Date', x.date ? new Date(x.date).toLocaleDateString() : (x.paid_at ? new Date(x.paid_at).toLocaleDateString() : '—')]] },
          { note: 'LoadBoot settlement statement — flat 5% dispatch, no contracts.' },
        ]) }, ib('download', 'PDF'))]),
      ]))]) : null;
      finClose9 = openModal('Account statement', [
        line('Invoices', String(s.invoices_total || 0)),
        line('Fees outstanding', money(s.fees_outstanding || 0)),
        line('Fees paid', money(s.fees_paid || 0)),
        line('Open disputes', String(s.open_disputes || 0)),
        settleList || line('Settlements', '0'),
        h('div', { class: 'fin-acts', style: 'margin-top:12px' }, [download, downloadPdf]),
      ]);
    };

    // A5 — Payroll / employee salary management (manually entered; self-scoped).
    const payrollCard = h('div', { class: 'cp-card' }, [finHead('users', FT.violet, 'Payroll', 'Owed to drivers, and paid'), h('div', { class: 'cp-muted' }, 'Loading…')]);
    async function renderPayroll() {
      let pr; try { pr = await payrollList(); } catch (e) { mount(payrollCard, [finHead('users', FT.violet, 'Payroll', 'Owed to drivers, and paid'), h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load.')]); return; }
      pr = pr || {}; const entries = Array.isArray(pr.entries) ? pr.entries : [];
      const name = h('input', { class: 'cp-in', placeholder: 'Employee name' });
      const role = h('input', { class: 'cp-in', placeholder: 'Role' });
      const type = h('select', { class: 'cp-in' }, [['salary', 'Salary'], ['hourly', 'Hourly'], ['per_mile', 'Per mile'], ['percentage', 'Percentage'], ['bonus', 'Bonus'], ['reimbursement', 'Reimbursement']].map(([v, l]) => h('option', { value: v }, l)));
      const amt = h('input', { class: 'cp-in', type: 'number', placeholder: 'Amount $' });
      const pend = h('input', { class: 'cp-in', type: 'date' });
      const add = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        if (!name.value.trim() || !amt.value) { lbToast('Enter an employee name and amount.', 'warning'); return; }
        ev.currentTarget.disabled = true;
        try { await payrollAdd({ employee_name: name.value.trim(), role: role.value.trim() || null, pay_type: type.value, amount: amt.value, period_end: pend.value || null }); renderPayroll(); }
        catch (e) { add.disabled = false; lbToast((e && e.message) || 'Could not add.', 'urgent'); }
      } }, ib('plus', 'Add pay entry'));
      mount(payrollCard, [
        finHead('users', FT.violet, 'Payroll', 'Owed to drivers, and paid', h('span', { class: 'cp-pill', style: 'font-weight:800;flex:none;' + (Number(pr.unpaid) > 0 ? 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24)' : 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)') }, money(pr.unpaid) + ' unpaid')),
        h('div', { class: 'cp-row-s' }, 'Total ' + money(pr.total) + ' · paid ' + money(pr.paid) + ' · unpaid ' + money(pr.unpaid) + ' — ' + (pr.basis || '')),
        entries.length ? h('div', null, entries.map(e => h('div', { class: 'cp-row', style: 'display:block' }, [
          h('div', { class: 'fin-item-top' }, [
            h('div', { style: 'min-width:0' }, [h('div', { class: 'cp-row-t' }, e.employee_name + (e.role ? ' · ' + e.role : '')), h('div', { class: 'cp-row-s', style: 'text-transform:capitalize' }, [(e.pay_type || '').replace(/_/g, ' '), e.period_end].filter(Boolean).join(' · '))]),
            h('b', { class: 'fin-amt', style: e.paid ? 'color:var(--lb-green,#16a34a)' : '' }, money(e.amount)),
          ]),
          h('div', { class: 'fin-acts', style: 'align-items:center;flex-wrap:nowrap' }, [
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => { try { await payrollMarkPaid(e.id, !e.paid); renderPayroll(); } catch (x) {} } }, e.paid ? ib('check', 'Paid') : 'Mark paid'),
            h('button', { class: 'fin-x', 'aria-label': 'Delete', title: 'Delete', onClick: async () => { if (!confirm('Delete this payroll entry?')) return; try { await payrollDelete(e.id); renderPayroll(); } catch (x) {} } }, icon('x', 14)),
          ]),
        ]))) : h('div', { class: 'cp-muted' }, 'No payroll entries yet. Add your team’s pay below.'),
        h('div', { class: 'fin-form fin-add' }, [h('div', { class: 'r' }, [name, role]), h('div', { class: 'r' }, [type, amt]), pend, add]),
      ]);
    }
    renderPayroll();
    // ---- Expense tracker (tax/IFTA prep + feeds cost-per-mile awareness) ----
    const CATS = [['fuel', 'Fuel'], ['tolls', 'Tolls'], ['maintenance', 'Maintenance'], ['insurance', 'Insurance'], ['lumper', 'Lumper'], ['parking', 'Parking'], ['permits', 'Permits'], ['other', 'Other']];
    const expCard = h('div', { class: 'cp-card' });
    const expMonth = h('input', { class: 'cp-in', type: 'month', value: new Date().toISOString().slice(0, 7), style: 'max-width:160px;margin:0' });
    async function renderExpenses() {
      let d; try { d = await expenseList(expMonth.value || null); } catch (e) { mount(expCard, [finHead('card', FT.orange, 'Expenses', 'Log a cost in 30 seconds'), h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load expenses.')]); return; }
      const cat = h('select', { class: 'cp-in', 'aria-label': 'Category' }, CATS.map(([v, l]) => h('option', { value: v }, l)));
      const amt = h('input', { class: 'cp-in', type: 'number', step: '0.01', placeholder: '$ 0.00' });
      const nt = h('input', { class: 'cp-in', placeholder: 'Note (optional)' });
      const add = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        if (!amt.value || Number(amt.value) <= 0) { lbToast('Enter an amount.', 'warning'); return; }
        ev.currentTarget.disabled = true;
        try { await expenseAdd({ category: cat.value, amount: amt.value, note: nt.value.trim() || null }); renderExpenses(); }
        catch (e) { add.disabled = false; lbToast((e && e.message) || 'Could not add.', 'urgent'); }
      } }, ib('plus', 'Add expense'));
      const byCat = d.by_category || {};
      const catChips = Object.keys(byCat).length ? h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 2px' },
        CATS.filter(([v]) => byCat[v]).map(([v, l]) => h('span', { class: 'cpx-chip' }, l + ' ' + money(byCat[v])))) : null;
      mount(expCard, [
        finHead('card', FT.orange, 'Expenses', 'Log a cost in 30 seconds', h('button', { class: 'fin-ib', 'aria-label': 'Import a fuel-card statement', title: 'Import a fuel-card statement', onClick: () => openFuelImport9() }, icon('upload', 18))),
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px' }, [expMonth, h('b', { style: 'font-size:1.25rem' }, money(d.total || 0))]),
        catChips,
        h('div', { class: 'fin-form' }, [h('div', { class: 'r' }, [cat, h('div', { style: 'flex:none;width:120px' }, amt)]), nt, add]),
        (d.rows && d.rows.length) ? h('div', { style: 'margin-top:6px' }, d.rows.slice(0, 20).map(x => h('div', { class: 'cp-row' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, (CATS.find(c => c[0] === x.category) || ['', x.category])[1] + ' · ' + money(x.amount)),
            h('div', { class: 'cp-row-s' }, String(x.incurred_on) + (x.note ? ' · ' + x.note : ''))]),
          h('button', { class: 'fin-x', 'aria-label': 'Delete', title: 'Delete', onClick: async () => { if (!confirm('Delete this expense?')) return; try { await expenseDelete(x.id); renderExpenses(); } catch (e) { lbToast('Could not delete.', 'urgent'); } } }, icon('x', 14)),
        ]))) : h('div', { class: 'cp-muted' }, 'No expenses logged this month yet.'),
        h('div', { class: 'fin-acts' }, h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'flex:1', onClick: () => openFuelImport9() }, ib('upload', 'Import a fuel-card statement (CSV)'))),
      ].filter(Boolean));
    }
    expMonth.onchange = renderExpenses;
    renderExpenses();
    // ---- IFTA state-miles (manual quarterly log; totals + avg MPG) ----
    const q0 = (() => { const d = new Date(); return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1); })();
    const iftaCard = h('div', { class: 'cp-card' });
    const qSel = h('select', { class: 'cp-in', style: 'margin:0;max-width:130px' }, (() => {
      const y = new Date().getFullYear(); const out = [];
      [y, y - 1].forEach(yy => { for (let q = 4; q >= 1; q--) out.push(h('option', { value: yy + '-Q' + q }, yy + ' Q' + q)); });
      return out;
    })());
    qSel.value = q0;
    async function renderIfta() {
      let d; try { d = await iftaSummary(qSel.value); } catch (e) { mount(iftaCard, h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load IFTA.')); return; }
      const stIn = h('input', { class: 'cp-in', placeholder: 'State', maxlength: '2', style: 'text-transform:uppercase' });
      const miIn = h('input', { class: 'cp-in', type: 'number', placeholder: 'Miles' });
      const gaIn = h('input', { class: 'cp-in', type: 'number', step: '0.1', placeholder: 'Gallons' });
      const add = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => {
        const st = stIn.value.trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(st)) { lbToast('2-letter state code (e.g. TX).', 'warning'); return; }
        if (!miIn.value) { lbToast('Enter miles.', 'warning'); return; }
        ev.currentTarget.disabled = true;
        try { await iftaSet(qSel.value, st, Number(miIn.value), gaIn.value ? Number(gaIn.value) : null); renderIfta(); }
        catch (e) { add.disabled = false; lbToast((e && e.message) || 'Could not save.', 'urgent'); }
      } }, ib('check', 'Save state'));
      mount(iftaCard, [
        finHead('pin', FT.blue, 'IFTA — state miles', 'Is my quarter ready to file?'),
        h('div', { class: 'cp-row-s', style: 'margin-bottom:10px;line-height:1.55' }, 'Log miles per state each quarter. Setting a state to 0 removes it. This is your filing worksheet — not tax advice.'),
        h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [qSel,
          h('b', null, Number(d.total_miles || 0).toLocaleString() + ' mi'),
          d.avg_mpg ? h('span', { class: 'cpx-chip' }, d.avg_mpg + ' avg MPG') : null].filter(Boolean)),
        h('div', { class: 'fin-form' }, [h('div', { class: 'r' }, [h('div', { style: 'flex:none;width:84px' }, stIn), miIn, gaIn]), add]),
        (d.rows && d.rows.length) ? h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:8px' },
          d.rows.map(r => h('span', { class: 'cpx-chip', title: 'Tap Save with 0 miles to remove', style: 'cursor:pointer', onClick: () => { stIn.value = r.state; miIn.value = r.miles; gaIn.value = r.gallons || ''; } },
            r.state + ' · ' + Number(r.miles).toLocaleString() + ' mi' + (r.gallons ? ' · ' + r.gallons + ' gal' : '')))) : h('div', { class: 'cp-muted' }, 'No states logged for this quarter yet.'),
      ].filter(Boolean));
    }
    qSel.onchange = renderIfta;
    renderIfta();
    // ---- Money in — "who owes me, and when does it land?": owed (not sent yet) → on the way → received ----
    const flightHead9 = () => finHead('inbox', FT.blue, 'Owed & on the way', 'Chase what is late, confirm what arrived');
    const payFlightCard = h('div', { class: 'cp-card' }, [flightHead9(), h('div', { class: 'cp-muted' }, 'Loading…')]);
    (async () => {
      let trs; try { trs = await payMyTransfers(); } catch (e) { mount(payFlightCard, [flightHead9(), h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load.')]); return; }
      // where each payment lands: your factor (NOA) or your own bank, per-broker aware
      let fb9 = null; try { fb9 = await carrierFactoringBrokers(); } catch (_) {}
      const dirMap9 = {}; ((fb9 && fb9.brokers) || []).forEach((b9) => { dirMap9[b9.name] = b9.mode; });
      const routeChip9 = (x9) => {
        if (x9.kind === 'platform_fee' || x9.direction === 'outgoing') return null;
        const factOn9 = !!(fb9 && fb9.factoring_on);
        const direct9 = !factOn9 || dirMap9[x9.counterparty] === 'direct';
        return direct9
          ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.13);color:var(--lbc-x-ok,#4ade80)' }, ib('bank', 'lands in your bank', 13))
          : h('span', { class: 'cp-pill', style: 'background:rgba(139,92,246,.18);color:var(--lbc-x-violet,#c4b5fd)' }, ib('bank', 'goes to ' + ((fb9 && fb9.factoring_company) || 'your factor') + ' (NOA)', 13));
      };
      trs = Array.isArray(trs) ? trs : [];
      // money OWED to you that the broker has not even sent yet (no transfer row)
      let owed9 = []; try { const d9 = await payDueItems(); owed9 = ((d9 && d9.receivables) || []).filter((x9) => !x9.transfer_status); } catch (_) {}
      const open9 = trs.filter((x) => x.status === 'sent');
      const done9 = trs.filter((x) => x.status === 'received').slice(0, 5);
      const ds9 = (v) => (v ? new Date(v).toLocaleDateString() : '');
      const disputeBox9 = (x9) => {
        const nt9 = h('textarea', { class: 'cp-in', rows: '3', placeholder: 'What happened? This goes to the broker AND LoadBoot support.' });
        const send9 = h('button', { class: 'cp-btn', style: 'width:100%;margin-top:10px', onClick: async (ev9) => { const b9 = ev9.currentTarget;
          if (!nt9.value.trim()) { lbToast('Say what happened first.', 'warning'); return; }
          b9.disabled = true;
          try { const r9 = await payDispute(x9.kind, x9.ref_id, nt9.value.trim()); if (finClose9) finClose9(); finClose9 = null; lbToast((r9 && r9.note) || 'Dispute filed.', 'success', 'Dispute filed'); }
          catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
        } }, ib('alert', 'File the dispute'));
        finClose9 = openModal('Dispute non-payment', [h('div', { class: 'cp-row-s', style: 'margin-bottom:8px' }, (x9.label || x9.kind) + ' · ' + money(x9.amount) + ' · ' + (x9.counterparty || 'broker')), nt9, send9]);
      };
      const owedRow9 = (x9) => {
        const age9 = x9.due_since ? Math.max(0, Math.round((Date.now() - new Date(x9.due_since).getTime()) / 86400000)) : null;
        const chase9 = x9.kind === 'claim' || x9.kind === 'freight';
        return h('div', { class: 'fin-item' }, [
          h('div', { class: 'fin-item-top' }, [
            h('div', { style: 'min-width:0' }, [
              h('div', { class: 'cp-row-t' }, x9.label || x9.kind),
              h('div', { class: 'cp-row-s' }, (x9.counterparty || 'broker') + (x9.due_since ? ' · due since ' + ds9(x9.due_since) + (age9 != null ? ' (' + age9 + 'd)' : '') : '') + ' · memo ' + (x9.memo || '')),
            ]),
            h('div', { class: 'fin-amt' }, money(x9.amount)),
          ]),
          finTrack(0),
          h('div', { class: 'fin-tags' }, [h('span', { class: 'cp-pill', style: 'background:rgba(239,68,68,.14);color:var(--lbc-x-danger,#f87171)' }, ib('clock', 'awaiting broker payment', 13)), routeChip9(x9)].filter(Boolean)),
          chase9 ? h('div', { class: 'fin-acts fin-stack' }, [
            h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#0883F7', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
              try { await payRequestReminder(x9.kind, x9.ref_id); mount(b9, ib('check', 'Requested')); lbToast('Payment request sent — the broker got a notification and an email with the pay panel link.', 'success', 'Requested'); }
              catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent', 'Request'); }
            } }, ib('bell', 'Request payment')),
            (age9 != null && age9 >= 3) ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => disputeBox9(x9) }, ib('alert', 'Dispute non-payment')) : null,
          ].filter(Boolean)) : null,
        ].filter(Boolean));
      };
      const row9 = (x) => {
        const dl9 = (x.status === 'sent' && x.expected_by) ? Math.ceil((new Date(x.expected_by).getTime() - Date.now()) / 86400000) : null;
        const late9 = dl9 != null && dl9 <= 0;
        const eta9 = dl9 == null ? '' : dl9 > 0 ? ('lands in ~' + dl9 + ' day' + (dl9 > 1 ? 's' : '') + ' (by ' + ds9(x.expected_by) + ')') : 'past the expected date — check your bank';
        const got9 = x.status === 'received';
        const inc9 = x.direction === 'incoming';
        return h('div', { class: 'fin-item' }, [
          h('div', { class: 'fin-item-top' }, [
            h('div', { style: 'min-width:0' }, [
              h('div', { class: 'cp-row-t' }, ib(inc9 ? 'download' : 'upload', x.label || x.kind, 14)),
              h('div', { class: 'cp-row-s' }, (inc9 ? 'From ' : 'To ') + (x.counterparty || '') + ' · sent ' + ds9(x.sent_at) + (x.payment_ref ? ' · ref ' + x.payment_ref : '')),
            ]),
            h('div', { class: 'fin-amt' }, money(x.amount)),
          ]),
          finTrack(got9 ? 2 : 1),
          h('div', { class: 'fin-tags' }, [
            got9 ? h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.14);color:var(--lbc-x-ok,#4ade80)' }, ib('check', 'received' + (x.received_at ? ' ' + ds9(x.received_at) : ''), 13))
              : eta9 ? h('span', { class: 'cp-pill', style: late9 ? 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24)' : 'background:rgba(8,131,247,.12);color:var(--lbc-x-link,#60a5fa)' }, ib(late9 ? 'alert' : 'clock', eta9, 13)) : null,
            (!got9 && !inc9) ? h('span', { class: 'cp-pill', style: 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24)' }, ib('clock', x.kind === 'platform_fee' ? 'LoadBoot verifying' : 'awaiting their confirmation', 13)) : null,
            routeChip9(Object.assign({ direction: x.direction }, x)),
          ].filter(Boolean)),
          (!got9 && (x.receipt_path || inc9)) ? h('div', { class: 'fin-acts' }, [
            x.receipt_path ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => {
              try { const u9 = await signedDocumentUrl(x.receipt_path); window.open(u9, '_blank', 'noopener'); } catch (_) { lbToast('Could not open the receipt.', 'urgent'); }
            } }, ib('file', 'Receipt')) : null,
            inc9 ? h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#16a34a', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
              try { await payConfirmReceived(x.id); lbToast('Marked received — the payer sees this as settled.', 'success', 'Payment received'); reload9(); } catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Failed.', 'urgent'); }
            } }, ib('check', 'I received it')) : null,
          ].filter(Boolean)) : null,
        ].filter(Boolean));
      };
      const owedTotal9 = owed9.reduce((a9, x9) => a9 + (Number(x9.amount) || 0), 0);
      mount(payFlightCard, [flightHead9(),
        owedTotal9 ? h('div', { class: 'cp-row-s', style: 'margin-bottom:10px;line-height:1.55' }, money(owedTotal9) + ' owed to you — brokers see these as DUE with your bank details and pay through the same receipt procedure.') : null,
        (owed9.length || open9.length || done9.length) ? h('div', null, [...owed9.map(owedRow9), ...open9.map(row9), ...done9.map(row9)])
          : h('div', { class: 'cp-muted' }, 'Nothing owed or on the way. Delivered loads and approved claims appear here the moment money is due.')].filter(Boolean));
    })();

    // 📤 QuickBooks / accounting export — CSVs QuickBooks and any bookkeeper can import
    const acctExportCard9 = (() => {
      const from9 = h('input', { class: 'cp-in', type: 'date', 'aria-label': 'From' });
      const to9 = h('input', { class: 'cp-in', type: 'date', 'aria-label': 'To' });
      const msg9 = h('div', { class: 'cp-row-s', style: 'margin-top:6px' });
      const dl9 = (name9, header9, rows9) => {
        const csv9 = [header9.join(',')].concat(rows9.map((r9) => header9.map((h9) => '"' + String(r9[h9.toLowerCase().replace(/ /g, '_')] ?? '').replace(/"/g, '""') + '"').join(','))).join('\n');
        const a9 = document.createElement('a'); a9.href = URL.createObjectURL(new Blob([csv9], { type: 'text/csv' })); a9.download = name9; a9.click();
      };
      return h('div', { class: 'cp-card' }, [finHead('download', FT.blue, 'Export for your accountant', 'Three clean CSVs: invoices, expenses, payments'),
        h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;line-height:1.6' }, 'Revenue (invoices with gross, fee and net), every expense, and confirmed payments. Import into QuickBooks (File → Import), Wave or Xero, or hand them to your accountant.'),
        h('div', { class: 'fin-form' }, [h('div', { class: 'r' }, [h('div', null, [h('label', null, 'From'), from9]), h('div', null, [h('label', null, 'To'), to9])]),
          h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
            try {
              const d9 = await carrierAccountingExport(from9.value || null, to9.value || null);
              dl9('loadboot-invoices.csv', ['Date','Invoice_No','Lane','Gross','Fee','Net','Status','Paid_Date'], d9.invoices || []);
              dl9('loadboot-expenses.csv', ['Date','Category','Amount','Note'], d9.expenses || []);
              dl9('loadboot-payments.csv', ['Date','Kind','Direction','Amount','Ref'], d9.payments || []);
              msg9.textContent = '✓ 3 CSVs downloaded — invoices, expenses, payments.';
            } catch (e9) { msg9.textContent = (e9 && e9.message) || 'Export failed.'; }
            b9.disabled = false;
          } }, ib('download', 'Export CSVs')), msg9]),
      ]);
    })();
    // Fuel-card statement import (EFS / Comdata / WEX CSV): a popup behind the upload button on Expenses
    const openFuelImport9 = () => {
      const fIn9 = h('input', { type: 'file', accept: '.csv', style: 'font-size:.85rem' });
      const msg9 = h('div', { class: 'cp-row-s', style: 'margin-top:6px' });
      finClose9 = openModal('Import a fuel-card statement', [
        h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;line-height:1.6' }, 'EFS · Comdata · WEX. Export the transactions CSV from your fuel-card portal and choose it here — each purchase lands as a fuel expense (feeds your P&L and cost-per-mile). Columns auto-detected: date, amount, location.'),
        h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [fIn9,
          h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev9) => { const b9 = ev9.currentTarget;
            const f9 = fIn9.files && fIn9.files[0]; if (!f9) { msg9.textContent = 'Choose the CSV first.'; return; }
            b9.disabled = true;
            try {
              const txt9 = await f9.text();
              const lines9 = txt9.split(/\r?\n/).filter((l9) => l9.trim());
              const head9 = lines9[0].toLowerCase().split(',').map((x9) => x9.replace(/"/g, '').trim());
              const di9 = head9.findIndex((h9) => /date/.test(h9));
              const ai9 = head9.findIndex((h9) => /amount|total|cost/.test(h9));
              const li9 = head9.findIndex((h9) => /location|merchant|site|city|stop/.test(h9));
              if (di9 < 0 || ai9 < 0) throw new Error('Could not find date/amount columns — export the standard transactions CSV from your fuel-card portal.');
              const rows9 = lines9.slice(1).map((l9) => { const c9 = l9.split(','); const d9 = new Date((c9[di9] || '').replace(/"/g, ''));
                return { date: isNaN(d9.getTime()) ? null : d9.toISOString().slice(0, 10), amount: parseFloat(String(c9[ai9] || '').replace(/[^0-9.\-]/g, '')) || null, location: li9 >= 0 ? String(c9[li9] || '').replace(/"/g, '').trim() : null };
              }).filter((r9) => r9.date && r9.amount);
              if (!rows9.length) throw new Error('No usable rows found in that CSV.');
              const r9 = await carrierFuelImport(rows9);
              msg9.textContent = '✓ Imported ' + (r9.imported || 0) + ' fuel purchases — $' + Number(r9.total || 0).toLocaleString() + ' added to expenses.';
              lbToast('Fuel statement imported — your P&L and cost-per-mile just got sharper.', 'success', 'Imported'); reload9();
            } catch (e9) { msg9.textContent = (e9 && e9.message) || 'Import failed.'; }
            b9.disabled = false;
          } }, ib('upload', 'Import statement')), msg9]),
      ]);
    };

    // 🟢 QUICKBOOKS ONLINE — OAuth two-way sync (invoices out, paid-status back)
    function qboCard9() {
      const host9 = h('div', { class: 'cp-card' }, [finHead('refresh', '#2CA01C', 'QuickBooks Online', 'Books that keep themselves'), h('div', { class: 'cp-muted' }, 'Loading…')]);
      (async () => {
        let st9 = null; try { st9 = await qboStatus(); } catch (_) { mount(host9, h('span')); return; }
        const syncBtn9 = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true; b9.textContent = 'Syncing…';
          try {
            const { getClient } = await import('../shared/supabaseClient.js');
            const sb9 = await getClient(); const { data: { session } } = await sb9.auth.getSession();
            const env9 = window.__LB_ENV;
            const r9 = await fetch(env9.supabaseUrl + '/functions/v1/qbo-sync', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: env9.supabaseAnonKey, Authorization: 'Bearer ' + session.access_token }, body: '{}' });
            const j9 = await r9.json();
            if (!j9.ok) throw new Error(j9.error || 'Sync failed');
            lbToast('Synced — ' + (j9.note || (j9.invoices + ' invoices, ' + j9.expenses + ' expenses')), 'success', 'QuickBooks'); reload9();
          } catch (e9) { lbToast((e9 && e9.message) || 'Sync failed.', 'urgent', 'QuickBooks'); b9.disabled = false; mount(b9, ib('refresh', 'Sync now')); }
        } }, [icon('refresh',15),' Sync now']);
        if (st9 && st9.connected) {
          mount(host9, [finHead('refresh', '#2CA01C', 'QuickBooks', 'Books that keep themselves', h('span', { class: 'cp-pill', style: 'flex:none;background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80);font-weight:800' }, ib('check', 'Connected', 13))),
            h('div', { class: 'cp-row-t' }, st9.company || 'Connected'),
            h('div', { class: 'cp-row-s', style: 'margin-top:6px;line-height:1.6' }, 'Pushes your delivered-freight invoices (customer = broker) and every expense into QuickBooks, and pulls back which invoices got PAID there. ' + (st9.synced || 0) + ' records synced' + (st9.paid_in_qbo ? ' · ' + st9.paid_in_qbo + ' marked paid in QBO' : '') + (st9.last_sync_note ? ' · last sync: ' + st9.last_sync_note : '') + '.'),
            h('div', { class: 'fin-acts', style: 'margin-top:12px' }, syncBtn9),
          ]);
        } else {
          const tg9 = (t9) => h('span', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80)' }, ib('check', t9, 13));
          mount(host9, [finHead('refresh', '#2CA01C', 'QuickBooks Online', 'Books that keep themselves'),
            h('div', { class: 'cp-row-s', style: 'line-height:1.65' }, 'Connect once. Every delivered load becomes an invoice in YOUR QuickBooks, every expense lands as a purchase, and when the broker pays, the paid status flows back. No CSVs, no double entry.'),
            h('div', { class: 'fin-tags', style: 'margin-bottom:6px' }, [tg9('Invoices auto-push'), tg9('Expenses auto-push'), tg9('Paid status pulls back')]),
            h('button', { class: 'cp-btn fin-wide', style: 'background:#2CA01C', onClick: async (ev9) => { const b9 = ev9.currentTarget; b9.disabled = true;
              try { const u9 = await qboAuthUrl(location.origin + '/app/qbo.html'); location.href = u9.url; }
              catch (e9) { b9.disabled = false; lbToast((e9 && e9.message) || 'Could not start.', 'urgent', 'QuickBooks'); }
            } }, ib('refresh', 'Connect QuickBooks')),
          ]);
        }
      })();
      return host9;
    }
    // ---- Fees — "what do I owe LoadBoot?": the open amount with one Pay button, then every fee invoice ----
    const payFns9 = {};   // invoice id → open that invoice's own pay flow (the card's Pay button uses the oldest one)
    const invList9 = rows.length ? (() => { const rowOf9 = (i) => {
        const dw = h('div');
        const packetBtn9 = i.trip_id ? h('button', { class: 'cp-btn ghost cp-btn-sm', onClick: async () => {
          let pk9; try { pk9 = await carrierFactoringPacket(i.trip_id); } catch (e9) { lbToast((e9 && e9.message) || 'Could not load the packet.', 'urgent', 'Packet'); return; }
          const li9 = (t9) => h('div', { class: 'cp-row-s', style: 'padding:3px 0;line-height:1.6' }, t9);
          openModal('Factoring packet — ' + ((pk9.trip && pk9.trip.origin) || '') + ' → ' + ((pk9.trip && pk9.trip.destination) || ''), [
            pk9.factor ? h('div', { style: 'background:rgba(139,92,246,.12);border:1px solid rgba(139,92,246,.35);border-radius:11px;padding:10px 13px;margin-bottom:10px' }, [
              h('b', null, [icon('bank',15), ' ' + (pk9.factor.company || 'Your factor') + (pk9.factor.noa_status === 'verified' ? ' · NOA verified' : ' · NOA ' + (pk9.factor.noa_status || ''))]),
              li9('Send the bundle to: ' + (pk9.factor.remittance_email || 'your factor') + (pk9.factor.advance_pct ? ' · advance ~' + pk9.factor.advance_pct + '%' : '') + ' · broker pays them in ' + (pk9.factor.terms_days_broker || '30') + ' days'),
            ]) : h('div', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'No factoring on file — this packet works for direct billing too.'),
            (pk9.missing && pk9.missing.length) ? h('div', { style: 'background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.35);border-radius:11px;padding:10px 13px;margin-bottom:10px' },
              [h('b', { style: 'color:var(--lbc-x-gold,#fbbf24)' }, [icon('alert',15),' Still needed for funding']), ...pk9.missing.map((m9) => li9('• ' + m9))]) : h('div', { class: 'cp-pill', style: 'background:rgba(34,197,94,.15);color:var(--lbc-x-ok,#4ade80);font-weight:800;margin-bottom:10px' }, [icon('check',15),' Packet complete — fund-ready']),
            h('b', null, 'In this packet (collected automatically during the trip):'),
            li9('Invoice ' + ((pk9.invoice && pk9.invoice.invoice_no) || '—') + (pk9.invoice ? ' · $' + Number(pk9.invoice.gross || 0).toLocaleString() : '')),
            li9('Executed rate confirmation: ' + (pk9.rate_confirmation ? 'on file (signed by the broker' + (pk9.rate_confirmation.submitted_at ? ' ' + new Date(pk9.rate_confirmation.submitted_at).toLocaleDateString() : '') + ')' : 'not yet')),
            ...(((pk9.documents || []).length ? pk9.documents : []).map((d9) => li9((d9.kind || '').replace(/_/g, ' ').toUpperCase() + ' — ' + (d9.file_name || '') + ' · ' + new Date(d9.uploaded_at).toLocaleDateString() + ' (open it from the trip\u2019s documents)'))),
            li9('GPS proof: ' + ((pk9.gps_proof && pk9.gps_proof.note) || '')),
            h('div', { class: 'cp-row-s', style: 'margin-top:10px;background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.3);border-radius:10px;padding:9px 12px;line-height:1.65' }, pk9.how_to_fund || ''),
          ]);
        } }, ib('box', 'Packet')) : null;
        const dispute = (i.status === 'sent' || i.status === 'paid') ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => {
          if (dw.firstChild) { dw.innerHTML = ''; return; }
          const reason = h('input', { class: 'cp-in', placeholder: 'Reason for dispute' });
          const send = h('button', { class: 'cp-btn cp-btn-sm', onClick: async (ev) => { if (!reason.value.trim()) { lbToast('Enter a reason.', 'warning'); return; } ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Sending…'; try { const _ct5253 = ev.currentTarget; await pocketDisputeInvoice(i.id, reason.value.trim()); dw.innerHTML = ''; dw.appendChild(h('div', { class: 'cp-row-s', style: 'color:var(--lb-green)' }, 'Dispute opened')); } catch (e) { _ct5253.disabled = false; _ct5253.textContent = 'Send'; lbToast((e && e.message) || 'Could not dispute.', 'urgent'); } } }, 'Send');
          dw.appendChild(h('div', { class: 'cp-inlineform' }, [reason, send]));
        } }, ib('alert', 'Dispute')) : null;
        const invPdf = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => openInvoicePdf(Object.assign({}, i, { __carrier: window.__lbOrgName || 'Your company', __email: (typeof user !== 'undefined' && user && user.email) || '' })) }, ib('download', 'PDF'));
        const payNow9 = async () => {
          if (dw.firstChild) { dw.innerHTML = ''; return; }
          dw.appendChild(h('div', { class: 'cp-muted' }, 'Loading payment instructions…'));
          // bl_stripe_0350: when the invoice has a Stripe pay page (card or bank), send the carrier straight there
          try { const lk9 = await payFeeInvoiceLink(i.id); if (lk9 && lk9.url) { window.open(lk9.url, '_blank', 'noopener'); lbToast('Opening the secure Stripe page — pay by card or bank account. It marks PAID automatically.', 'info', 'Pay invoice'); return; } } catch (_) {}
          let pi; try { pi = await payInstructions('platform_fee', i.id); } catch (e9) { dw.innerHTML = ''; dw.appendChild(h('div', { class: 'cp-row-s' }, (e9 && e9.message) || 'Failed.')); return; }
          dw.innerHTML = '';
          const tr9 = pi && pi.transfer;
          if (tr9 && tr9.status === 'sent') { dw.appendChild(h('div', { class: 'cp-pill', style: 'background:rgba(245,158,11,.16);color:var(--lbc-x-gold,#fbbf24);margin-top:6px' }, 'Receipt uploaded — LoadBoot is verifying. This invoice flips to PAID once confirmed.')); return; }
          const refIn = h('input', { class: 'cp-in', placeholder: 'Transfer reference / confirmation #' });
          const fIn = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp', style: 'font-size:.85rem;margin-top:6px' });
          const msg9 = h('div', { class: 'cp-row-s', style: 'margin-top:4px' });
          const sendB = h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:6px', onClick: async (ev9) => { const b9 = ev9.currentTarget;
            const f9 = fIn.files && fIn.files[0]; if (!f9) { msg9.textContent = 'Attach the payment receipt/screenshot first — that is what LoadBoot verifies.'; return; }
            b9.disabled = true;
            try {
              const m9 = await uploadDocument(f9, 'payment_receipt');
              await payMarkSent({ kind: 'platform_fee', ref: i.id, receiptPath: m9.path, receiptName: m9.fileName, paymentRef: refIn.value.trim() || null, method: 'bank_transfer' });
              lbToast('Receipt sent — LoadBoot verifies it and marks the invoice paid.', 'success', 'Payment submitted'); reload9();
            } catch (e9) { b9.disabled = false; mount(b9, ib('upload', 'I have paid — submit receipt')); msg9.textContent = (e9 && e9.message) || 'Failed.'; }
          } }, ib('upload', 'I have paid — submit receipt'));
          // PREMIUM pay panel: remit card + copyable memo pill + 1-2-3 steps
          const insTxt9 = (pi.payee_bank && pi.payee_bank.instructions) || '';
          const parts9 = insTxt9.split(/\n\s*RULES\s*\n/i);
          const remit9 = (parts9[0] || '').trim(); const rules9 = (parts9[1] || '').trim();
          const memoPill9 = h('button', { class: 'cp-pill', style: 'background:#FC5305;color:#fff;font-weight:900;letter-spacing:.04em;cursor:pointer;border:0;font-size:.9rem;padding:7px 16px', title: 'Tap to copy', onClick: (ev9) => { try { navigator.clipboard.writeText(i.invoice_no || ''); ev9.currentTarget.textContent = 'Copied — ' + (i.invoice_no || ''); } catch (_) {} } }, i.invoice_no || '');
          const step9 = (n9, t9, s9) => h('div', { style: 'flex:1;min-width:140px;background:var(--lbc-x-panel,rgba(255,255,255,.04));border:1px solid var(--lbc-x-line,rgba(255,255,255,.1));border-radius:11px;padding:9px 11px' }, [
            h('div', { style: 'font-weight:900;color:var(--lbc-x-link,#60a5fa);font-size:.78rem' }, n9 + ' · ' + t9),
            h('div', { class: 'cp-row-s', style: 'margin-top:2px;line-height:1.5' }, s9)]);
          dw.appendChild(h('div', { style: 'margin-top:8px;border:1px solid var(--lbc-x-line,rgba(255,255,255,.14));border-radius:16px;overflow:hidden' }, [
            h('div', { style: 'background:var(--lbc-x-hero,linear-gradient(120deg,#10223B,#0d2f56));padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap' }, [
              h('div', null, [h('div', { style: 'font-weight:900;color:var(--lbc-x-ink,#fff)' }, [icon('card',15),' Pay LoadBoot']), h('div', { style: 'font-size:.72rem;color:var(--lbc-x-ink2,#9fb0cc)' }, 'flat 5% dispatch fee · net 30')]),
              h('div', { style: 'font-size:1.5rem;font-weight:900;color:var(--lbc-x-ink,#fff)' }, money(pi.amount || i.fee || 0)),
            ]),
            h('div', { style: 'padding:12px 16px' }, [
              h('div', { style: 'background:rgba(8,131,247,.08);border:1px solid rgba(8,131,247,.3);border-radius:12px;padding:10px 13px' }, [
                h('div', { style: 'font-weight:800;font-size:.78rem;letter-spacing:.06em;color:var(--lbc-x-link,#93c5fd);margin-bottom:4px' }, [icon('bank',15),' REMIT-TO']),
                h('div', { class: 'cp-row-s', style: 'white-space:pre-wrap;line-height:1.8;font-family:ui-monospace,Menlo,monospace;font-size:.8rem;user-select:all' }, remit9 || 'Payment instructions are being finalised — contact billing@loadboot.com.'),
              ]),
              h('div', { style: 'display:flex;align-items:center;gap:10px;margin:10px 0;flex-wrap:wrap' }, [
                h('span', { class: 'cp-row-s', style: 'font-weight:800' }, 'Transfer memo (required — tap to copy):'), memoPill9,
              ]),
              h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px' }, [
                step9('1', 'Transfer', 'ACH 1–3 business days · wires same day'),
                step9('2', 'Receipt', 'attach the screenshot/PDF below'),
                step9('3', 'PAID', 'LoadBoot verifies — usually same business day'),
              ]),
              rules9 ? h('details', { style: 'margin-bottom:8px' }, [h('summary', { class: 'cp-row-s', style: 'cursor:pointer;font-weight:700' }, [icon('docs',15),' Payment rules']), h('div', { class: 'cp-row-s', style: 'white-space:pre-wrap;line-height:1.7;margin-top:4px' }, rules9)]) : null,
              h('div', { class: 'cp-inlineform' }, [refIn]), fIn, sendB, msg9,
            ].filter(Boolean)),
          ]));
        };
        const payFee = i.status === 'sent' ? h('button', { class: 'cp-btn cp-btn-sm fin-pay', style: 'background:#16a34a', onClick: payNow9 }, ib('card', 'Pay now')) : null;
        if (i.status === 'sent') payFns9[i.id] = () => { try { rowEl9.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {} if (!dw.firstChild) payNow9(); };
        const rowEl9 = h('div', { class: 'cp-trip' }, [h('div', { class: 'cp-trip-head' }, [h('div', null, [h('div', { class: 'cp-row-t' }, i.invoice_no + (i.lane ? ' · ' + i.lane : '')), h('div', { class: 'cp-row-s' }, 'Fee ' + money(i.fee) + ' · on ' + money(i.gross) + ' gross' + (i.status === 'sent' && i.due_at ? ' · due ' + new Date(i.due_at).toLocaleDateString() : ''))]), pill(i.status)]), h('div', { class: 'fin-acts fin-inv3' }, [payFee, invPdf, packetBtn9, dispute].filter(Boolean)), dw].filter(Boolean));
        return rowEl9;
      }; const PH9 = window.innerWidth <= 560; const vis9 = PH9 ? rows.filter((i, k) => i.status === 'sent' || k < 3) : rows; const hid9 = rows.length - vis9.length; const wrap9 = h('div', null, vis9.map(rowOf9)); if (hid9 > 0) wrap9.appendChild(h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:8px', onClick: (ev9) => { ev9.currentTarget.remove(); rows.filter(i => vis9.indexOf(i) < 0).forEach(i => wrap9.appendChild(rowOf9(i))); } }, ib('chevD', 'Show ' + hid9 + ' older invoice' + (hid9 === 1 ? '' : 's')))); return wrap9; })() : h('div', { class: 'cp-muted' }, 'No invoices yet. The first one appears when your first load delivers.');
    const first9 = dueRows9.length ? dueRows9.slice().sort((a, b) => String(a.due_at || a.created_at || '').localeCompare(String(b.due_at || b.created_at || '')))[0] : null;
    const bars9 = rows.slice(0, 10).reverse().map(i => Number(i.fee) || 0);
    const barMax9 = Math.max(1, ...bars9);
    const dueCard9 = h('div', { class: 'cp-card' }, [
      finHead('receipt', FT.orange, 'Due to LoadBoot', 'What is open right now'),
      h('div', { style: 'display:flex;align-items:flex-end;gap:12px' }, [
        h('div', { style: 'flex:1;min-width:0' }, [
          h('div', { style: 'font-size:1.9rem;font-weight:900;letter-spacing:-.03em;line-height:1.15;color:' + (due > 0 ? 'var(--lbc-x-gold,#fbbf24)' : 'var(--lbc-x-ok,#4ade80)') }, money(due)),
          h('div', { class: 'cp-row-s' }, dueRows9.length ? dueRows9.length + ' invoice' + (dueRows9.length === 1 ? '' : 's') + (first9 && first9.due_at ? ' · oldest due ' + new Date(first9.due_at).toLocaleDateString() : '') : 'Nothing to pay — you are all settled'),
        ]),
        rows.length ? h('div', { style: 'flex:none' }, [h('div', { class: 'fin-bars', 'aria-hidden': 'true' }, bars9.map(v => h('i', { style: 'height:' + Math.max(8, Math.round(v / barMax9 * 100)) + '%' }))), h('div', { class: 'cp-row-s', style: 'text-align:right;font-size:.7rem' }, 'last ' + bars9.length + ' fees')]) : null,
      ].filter(Boolean)),
      h('div', { class: 'fin-acts', style: 'margin-top:12px' }, [
        first9 ? h('button', { class: 'cp-btn cp-btn-sm', style: 'background:#16a34a;flex:1.4', onClick: () => { const f9 = payFns9[first9.id]; if (f9) f9(); } }, ib('card', dueRows9.length === 1 ? 'Pay ' + money(first9.fee) + ' now' : 'Pay oldest · ' + money(first9.fee))) : null,
        h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'flex:1', onClick: () => openStatement9() }, ib('file', 'Statement')),
      ].filter(Boolean)),
      h('div', { class: 'cp-row-s', style: 'margin-top:10px;line-height:1.6' }, 'Each delivered load gets one invoice for the flat 5% (e.g. $1,175 gross → $59). Broker freight money is separate — see Money in. Factored carriers: this fee comes from your account, not your factor.'),
    ]);
    const invCard9 = h('div', { class: 'cp-card' }, [finHead('docs', FT.blue, 'Fee invoices', 'One per delivered load — pay, download or dispute'), invList9]);

    // ---- the page: three numbers → seven tabs → the tab's one question → its cards ----
    const SECS = [
      ['earn', 'Earnings', 'chart',     'What you kept on every trip, after every cost', () => [earningsHub()]],
      ['in',   'Money in', 'inbox',     'Who owes you, and when it lands',               () => [payFlightCard, brokersPayCard9]],
      ['fees', 'Fees',     'receipt',   'The flat 5% — all you ever pay LoadBoot',       () => [dueCard9, invCard9]],
      ['cost', 'Costs',    'card',      'Where your money goes',                         () => [expCard]],
      ['tax',  'Taxes',    'clipboard', 'What to set aside, and what you can deduct',    () => [taxCenter(), iftaCard]],
      ['pay',  'Payroll',  'users',     'What you owe your drivers',                     () => [payrollCard]],
      ['acct', 'Books',    'folder',    'Hand clean books to your accountant',           () => [qboCard9(), acctExportCard9]],
    ];
    if (!SECS.some(x => x[0] === sec)) sec = 'earn';
    const secHost = h('div', { 'data-tour': 'fin-summary' });
    const nav = h('div', { class: 'finnav', role: 'tablist' });
    const why = h('div', { class: 'fin-why' });
    const sum = h('div', { class: 'finsum' });
    let net9, owed9s;   // undefined = loading, null = could not load
    const paintSum = () => {
      const val = (v) => (v === undefined ? '…' : v === null ? '—' : money(v));
      const tiles = [
        ['earn', 'chart', 'NET PROFIT', val(net9), 'last 30 days', FT.ok, net9 != null && net9 < 0 ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-ok,#4ade80)'],
        ['in', 'inbox', 'OWED YOU', val(owed9s === undefined ? undefined : owed9s === null ? null : owed9s.amt), owed9s ? owed9s.n + ' payment' + (owed9s.n === 1 ? '' : 's') : 'from brokers', FT.blue, 'var(--lbc-x-ink,#fff)'],
        ['fees', 'receipt', 'YOU OWE', money(due), dueRows9.length + ' invoice' + (dueRows9.length === 1 ? '' : 's'), FT.orange, due > 0 ? 'var(--lbc-x-gold,#fbbf24)' : 'var(--lbc-x-ink,#fff)'],
      ];
      mount(sum, tiles.map(([k, ic9, lbl, v, sub, tone, ink]) => h('button', { class: 'cp-card' + (sec === k ? ' on' : ''), style: '--fs-tone:' + tone, 'aria-label': lbl.toLowerCase() + ' ' + v + ', ' + sub + '. Opens that tab.', onClick: () => { sec = k; paint(); } }, [
        h('span', { class: 'fs-bar' }),
        h('div', { class: 'fs-k' }, [icon(ic9, 12), lbl]),
        h('div', { class: 'fs-v', style: 'color:' + ink }, v),
        h('div', { class: 'fs-s' }, [h('span', null, sub), icon('chevR', 12)]),
      ])));
    };
    const paint = () => {
      mount(nav, SECS.map(([k, lbl, ic9]) => h('button', { class: 'cp-btn cp-btn-sm ' + (sec === k ? '' : 'ghost'), role: 'tab', 'aria-selected': sec === k ? 'true' : 'false', 'data-sec': k, onClick: () => { sec = k; paint(); } },
        [icon(ic9, 15), lbl, (k === 'fees' && dueRows9.length) ? h('span', { class: 'fin-dot', title: 'An invoice is due' }) : null].filter(Boolean))));
      const f = SECS.find(x => x[0] === sec);
      mount(why, [icon('info', 14), f[3]]);
      mount(secHost, h('div', null, f[4]()));
      paintSum();
      try { const on9 = nav.querySelector('[data-sec="' + sec + '"]'); if (on9 && on9.scrollIntoView) on9.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (_) {}
    };
    // swipe left / right on the section to move one tab (same as the native app)
    let sx9 = null, sy9 = 0;
    secHost.addEventListener('touchstart', (e) => { const t9 = e.touches[0]; sx9 = t9.clientX; sy9 = t9.clientY; }, { passive: true });
    secHost.addEventListener('touchend', (e) => {
      if (sx9 == null) return; const t9 = e.changedTouches[0]; const dx = t9.clientX - sx9, dy = t9.clientY - sy9; sx9 = null;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 2.2) return;
      const tg9 = e.target; if (tg9 && tg9.closest && tg9.closest('input,select,textarea,.finnav')) return;
      const i9 = SECS.findIndex(x => x[0] === sec) + (dx < 0 ? 1 : -1);
      if (i9 >= 0 && i9 < SECS.length) { sec = SECS[i9][0]; paint(); }
    }, { passive: true });
    mount(content, h('div', null, [sum, nav, why, secHost]));
    paint();
    (async () => { try { const d9 = await carrierEarnings(new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), null); net9 = d9 && d9.totals ? Number(d9.totals.net) || 0 : 0; } catch (_) { net9 = null; } paintSum(); })();
    (async () => { try { const d9 = await payDueItems(); const l9 = ((d9 && d9.receivables) || []).filter(x9 => !x9.transfer_status); owed9s = { amt: l9.reduce((a, x9) => a + (Number(x9.amount) || 0), 0), n: l9.length }; } catch (_) { owed9s = null; } paintSum(); })();
  }

  /* ----- Documents & compliance ----- */
  const DOC_TYPES = [['insurance', 'Insurance / COI'], ['authority', 'Operating authority'], ['w9', 'W-9'], ['noa', '🏦 Factoring NOA (Notice of assignment)'], ['agreement', 'Signed agreement'], ['hazmat_reg', 'PHMSA Hazmat Registration'], ['hazmat_h', 'CDL Hazmat (H) Endorsement'], ['hazmat_coi', 'Hazmat Insurance COI'], ['rate_con', 'Rate confirmation'], ['bol', 'Bill of lading'], ['pod', 'Proof of delivery'], ['bank_check', 'Bank verification (voided check / letter)'], ['other', 'Other']];
  // Format enforcement: agent/IRS-issued documents MUST be the original PDF —
  // screenshots get rejected by brokers and factoring. Field paperwork may be a clear photo.
  const DOC_FMT = {
    insurance: { exts: ['pdf'], label: 'PDF only — the certificate your agent emails you (screenshots are rejected)' },
    w9:        { exts: ['pdf'], label: 'PDF only — the signed IRS form (not a photo of the screen)' },
    agreement: { exts: ['pdf'], label: 'PDF only — the signed agreement document' },
    noa:       { exts: ['pdf'], label: 'PDF only — factoring company letter' },
    rate_con:  { exts: ['pdf'], label: 'PDF only' },
    authority: { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'PDF preferred, or a CLEAR photo of the authority letter' },
    bol:       { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'PDF or clear photo' },
    pod:       { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'PDF or clear photo' },
    hazmat_reg: { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'PDF preferred \u2014 your PHMSA registration certificate (a CLEAR photo of the printed certificate is accepted)' },
    hazmat_h:   { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'CLEAR photo of the CDL showing the H endorsement (PDF scan also accepted)' },
    hazmat_coi: { exts: ['pdf'], label: 'PDF only \u2014 the hazmat-level COI your insurance agent emails you (screenshots are rejected)' },
    bank_check: { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'Voided check or bank letter \u2014 PDF or a CLEAR photo' },
    mcs150: { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'MCS-150 filing copy \u2014 PDF or clear photo' },
    safety: { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'FMCSA safety rating letter \u2014 PDF or clear photo' },
    other:     { exts: ['pdf', 'jpg', 'jpeg', 'png', 'webp'], label: 'PDF or clear photo' },
  };
  const docFmt = (t) => DOC_FMT[t] || DOC_FMT.other;
  const extOf = (f) => (f && f.name.includes('.') ? f.name.split('.').pop().toLowerCase() : '');
  /* ---------- 📋 Doc pre-flight (advisory): requirement guide + instant AI pre-check ----------
     Prevention-first onboarding: the carrier learns what a document must contain BEFORE uploading,
     and gets an instant AI verdict at upload time (doc-precheck edge fn). Staff review stays final;
     any pre-check failure silently falls through to the normal manual-review path — never blocks. */
  // One definition of the certificate holder. "Name LoadBoot" is not enough for an
  // insurance agent — they need the legal entity and the registered office, or the
  // certificate comes back wrong a second time.
  const LB_COI_HOLDER = 'LoadBoot LLC, 30 N Gould St, Ste N, Sheridan, WY 82801, United States';
  // The finished block, line for line. Agents type what they are handed, so we hand
  // them the whole holder box and never a summary of it.
  const LB_COI_HOLDER_BLOCK = 'LoadBoot LLC\n30 N Gould St, Ste N\nSheridan, WY 82801\nUnited States';
  const LB_DOC_GUIDE = {
    insurance: { title: '📋 Your COI must show all 4 — most rejections happen here:', items: [
      '① CERTIFICATE HOLDER = ' + LB_COI_HOLDER + ' (No. 1 rejection reason — your agent adds it free. Holder only; we do not need to be an additional insured, so no endorsement and no extra cost)',
      '② Commercial AUTO liability $1,000,000 (general liability alone never counts)',
      '③ MOTOR TRUCK CARGO listed (typically $100,000)',
      '④ Every truck you will run, scheduled with its VIN — we can only dispatch a truck the policy actually covers',
    ], script: (nm) => 'Hi — please issue a fresh Certificate of Insurance (ACORD 25) for ' + (nm || 'my company') + ' with:\n\n(1) CERTIFICATE HOLDER \u2014 it must read exactly:\n' + LB_COI_HOLDER_BLOCK + '\nCertificate holder only — not additional insured.\n(2) $1,000,000 commercial auto liability.\n(3) Motor truck cargo coverage listed.\n(4) All trucks scheduled with their VINs.\n\nNothing else on the policy changes. Please email it back as a PDF. Thank you!' },
    authority: { title: '📋 Upload the FMCSA document itself:', items: [
      'The MC certificate / operating-authority letter FMCSA issued to YOU \u2014 the one addressed to your company at its registered address (not a UCR receipt or BOC-3)',
      'Your legal name and MC/DOT numbers must be clearly readable',
      'A SAFER Company Snapshot printout is a stopgap, not the document. Anyone can print one for any USDOT, so it shows the authority exists but not that it is yours \u2014 we may accept it to keep you moving and then ask for the certificate anyway. Send the certificate first if you have it; it is in your FMCSA/Motus account under registration documents',
    ] },
    // The screen says W-9 and the agreement need no file, and then the upload dropdown
    // offers both anyway. A carrier who takes the dropdown at its word skips every guard
    // in cc_carrier_submit_w9 — bl_w9_0235/0236 validate the in-app form and cannot see a
    // PDF at all. Marshall Patterson's uploaded W-9 was unsigned with both an SSN and an
    // EIN filled in, and nothing caught it except a human reading the file. So: steer.
    agreement: { title: '↩ You do not need to upload this one', items: [
      'Tap Sign on the Dispatch Service Agreement in the checklist above — it signs electronically in about a minute and is countersigned instantly.',
      'Only upload a file here if you have a signed copy from us that you need to put back on record.',
    ] },
    w9: { title: '↩ Quicker to fill in than to upload', items: [
      'Tap Start W-9 in the checklist above. It asks who the IRS treats as the taxpayer and fills Line 1, Line 2 and the tax box in for you — the part that gets most W-9s rejected — then you e-sign it. About two minutes.',
      'If you would rather upload one your accountant prepared that is fine, but check these two first, because they are what send W-9s back:',
      '① It must be SIGNED AND DATED. The certification is made under penalties of perjury, so an unsigned W-9 is not a valid one however correct the rest of it is.',
      '② Only ONE taxpayer number. Filling in both the SSN box and the EIN box is ambiguous — use the number the income is reported under, which is your SSN if your own name is on Line 1.',
      'Line 1 must match the tax box either way. Single-member LLC on your SSN → YOUR legal name on Line 1, the LLC on Line 2. LLC with its own EIN → LLC name on Line 1 and tick Limited liability company.',
    ] },
    _w9_legacy: { title: '📋 W-9 quick check before you upload:', items: [
      'Line 1 must match the tax box you tick. Single-member LLC on your SSN → put YOUR legal name on Line 1 and the LLC on Line 2. LLC with its own EIN → LLC name on Line 1 and tick "Limited liability company". Company name on Line 1 with "Individual/sole proprietor" ticked is the most common rejection we see',
      'Use the name of the person or entity on the LLC\u2019s tax records — not whoever happens to be filling the form in',
      'SIGNED and DATED — unsigned W-9s are always rejected',
    ] },
    noa: { title: '📋 NOA letter check:', items: [
      'The official Notice of Assignment issued by your factoring company (PDF)',
      'It must name your company and show the factor\u2019s remit-to details',
      'Remit-to needs the FULL account and routing numbers. Most NOA letters print only the last four digits — ask your factor for the complete ACH details, we cannot set up payment without them',
      'It must be from the SAME factor you named on your Payment page. If you have switched factors, update the remit-to first and send the old factor\u2019s release letter — a broker who pays the wrong factor can be made to pay the invoice twice, so we cannot release freight while the two disagree',
    ] },
  };
  function lbDocGuideCard(t9) {
    const g9 = LB_DOC_GUIDE[t9]; if (!g9) return null;
    const kids9 = [h('div', { class: 'cp-row-t', style: 'font-size:.92rem' }, g9.title)];
    g9.items.forEach((it9) => kids9.push(h('div', { class: 'cp-row-s', style: 'margin-top:3px' }, it9)));
    if (g9.script) kids9.push(h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:8px', onClick: async (ev9) => {
      const b9 = ev9.currentTarget;
      try { await navigator.clipboard.writeText(g9.script(ov.carrier)); b9.textContent = '✓ Copied — paste it in a text or email to your insurance agent'; }
      catch (_) { alert(g9.script(ov.carrier)); }
      setTimeout(() => { b9.textContent = '📋 Copy ready-made message for your insurance agent'; }, 3000);
    } }, '📋 Copy ready-made message for your insurance agent'));
    return h('div', { class: 'cp-card', style: 'border-left:4px solid #0883F7;margin:10px 0;background:rgba(8,131,247,.05)' }, kids9);
  }

  // ── The one box that sends most certificates back ────────────────────────────
  // 29 Aug 2026 audit: 7 of the 11 open carrier blockers were the same thing — an ACORD 25 whose
  // CERTIFICATE HOLDER named the carrier itself, or DAT, or a policy monitoring service, never
  // LoadBoot. The coverage was almost always already right. The guide card that explains this only
  // appears once the carrier opens the upload dropdown — which is AFTER he has phoned his agent and
  // been sent the wrong certificate. So the holder box now sits on the requirement row itself,
  // copy-ready, at the moment he first reads that a COI is needed.
  function lbCoiHolderBlock(nm9) {
    const copyBtn9 = (label9, text9, done9) => h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin:0 8px 6px 0', onClick: async (ev9) => {
      const b9 = ev9.currentTarget;
      try { await navigator.clipboard.writeText(text9()); b9.textContent = done9; } catch (_) { alert(text9()); }
      setTimeout(() => { b9.textContent = label9; }, 3000);
    } }, label9);
    return h('div', { class: 'cp-card', 'data-lb': 'coi-holder', style: 'border-left:4px solid #FC5305;margin:8px 0 14px;background:rgba(252,83,5,.06)' }, [
      h('div', { class: 'cp-row-t', style: 'font-size:.92rem' }, '⚠ Before you call your agent — the box that sends most certificates back'),
      h('div', { class: 'cp-row-s', style: 'margin-top:4px' }, 'Your coverage is usually already right. What gets a certificate rejected is the CERTIFICATE HOLDER box naming your own company, your factor, or a monitoring service. It has to read exactly this:'),
      h('div', { style: 'margin:9px 0;padding:11px 13px;border:1px dashed rgba(252,83,5,.55);border-radius:10px;font-weight:800;line-height:1.6;white-space:pre-line;font-size:.9rem' }, LB_COI_HOLDER_BLOCK),
      h('div', { class: 'cp-row-s', style: 'margin-bottom:9px' }, 'Certificate holder ONLY — not additional insured. That means no endorsement and no extra premium, and it takes an agent about two minutes. While they have the file open, ask for $1,000,000 commercial auto liability, $100,000 motor truck cargo, and every truck scheduled with its VIN — we can only dispatch a truck the policy actually names.'),
      h('div', null, [
        copyBtn9('📋 Copy the holder address', () => LB_COI_HOLDER_BLOCK, '✓ Copied'),
        copyBtn9('✉ Copy the whole message for your agent', () => LB_DOC_GUIDE.insurance.script(nm9), '✓ Copied — paste it into a text or email'),
      ]),
    ]);
  }
  // bl_doc_0539 (item O.1): a check that did not run is now RECORDED as one — verdict 'unchecked' + ai_status
  // (timeout / http_401 / network / too_large / unsupported_type / no_session / …) — instead of returning null and
  // saving nothing. Prod had 4 real verdicts on ~28 eligible uploads since 30 Sep: the 45 s abort fired while Gemini
  // was still thinking, and the upload went through looking exactly like "never checked". The server now answers in
  // ≤ 38 s, so 50 s here is only a backstop. Returns null only for slots we never check.
  // bl_doc_0539 (item O.1): a check that did not run is now RECORDED as one — verdict 'unchecked' + ai_status
  // (timeout / http_401 / network / too_large / unsupported_type / no_session / …) — instead of returning null and
  // saving nothing. Prod had 4 real verdicts on ~28 eligible uploads since 30 Sep: the 45 s abort fired while Gemini
  // was still thinking, and the upload went through looking exactly like "never checked". The server now answers in
  // ≤ 38 s, so 50 s here is only a backstop.
  // O.2: slots without a checklist (bank_check, mcs150, hazmat…) get a detect-only call ("what is this file?") so a COI
  // dropped into the bank-check slot is caught too; a detect-only failure records nothing — there was no check to fail.
  // Returns null only for slots we never look at.
  async function lbAiPrecheck(f9, t9) {
    const full9 = ['insurance', 'authority', 'w9', 'noa'].includes(t9);
    if (!full9 && ['other', 'rate_con', 'bol', 'pod', 'agreement'].includes(t9)) return null;
    const t09 = Date.now();
    const failed9 = (st9) => full9 ? ({ verdict: 'unchecked', ai_failed: true, ai_status: st9, ai_ms: Date.now() - t09, doc_label: String(t9).toUpperCase(), issues: [], fields: {},
      summary: 'The instant AI check could not run (' + st9 + ') — our compliance team will review this document manually.' }) : null;
    try {
      if (!f9) return failed9('no_file');
      if (f9.size > 8 * 1024 * 1024) return failed9('too_large');
      const mime9 = f9.type || 'application/pdf';
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime9)) return failed9('unsupported_type');
      const b64 = await new Promise((res9, rej9) => { const r9 = new FileReader(); r9.onload = () => res9(String(r9.result).split(',')[1] || ''); r9.onerror = rej9; r9.readAsDataURL(f9); });
      if (!b64) return failed9('empty_file');
      const { getClient } = await import('../shared/supabaseClient.js');
      const sb9 = await getClient(); const { data: { session: ss9 } } = await sb9.auth.getSession();
      if (!ss9) return failed9('no_session');
      const env9 = window.__LB_ENV || {};
      const ctrl9 = new AbortController(); const tm9 = setTimeout(() => ctrl9.abort(), full9 ? 50000 : 30000);
      let r9;
      try {
        r9 = await fetch(env9.supabaseUrl + '/functions/v1/doc-precheck', {
          method: 'POST', signal: ctrl9.signal,
          headers: { 'Content-Type': 'application/json', apikey: env9.supabaseAnonKey, Authorization: 'Bearer ' + ss9.access_token },
          body: JSON.stringify({ doc_type: full9 ? t9 : 'other', slot: t9, detect_only: !full9, mime: mime9, data_b64: b64, context: { legal_name: ov.carrier || null } }),
        });
      } catch (e9) { return failed9(ctrl9.signal.aborted ? 'timeout' : 'network'); }
      finally { clearTimeout(tm9); }
      if (!r9.ok) return failed9('http_' + r9.status);
      const j9 = await r9.json().catch(() => null);
      if (j9 && j9.verdict && typeof j9.verdict === 'object') {
        if (j9.ok && j9.ai) return j9.verdict;
        return full9 ? Object.assign(failed9(j9.verdict.ai_status || 'ai_down'), { fields: j9.verdict.fields || {}, issues: j9.verdict.issues || [] }, j9.verdict.ai_error ? { ai_error: String(j9.verdict.ai_error).slice(0, 400) } : {}) : null;
      }
      return failed9('bad_response');
    } catch (_) { return failed9('client_error'); }
  }
  const lbSlotName = (t9) => String((DOC_TYPES.find((x9) => x9[0] === t9) || [null, ({ mcs150: 'MCS-150', boc3: 'BOC-3' })[t9] || t9])[1]).replace(/^[^A-Za-z]+/, '');
  const lbArticle = (w9) => (/^[aeiou]/i.test(w9) ? 'an ' : 'a ') + w9;
  // O.2: the AI says the file is a different document than the slot it is going into. One tap moves it to the right
  // slot (the check is re-run against THAT slot's checklist); "it's correct" keeps it here and flags it for the reviewer.
  // Resolves { type, verdict } to continue, or null when the carrier cancels (nothing submitted).
  function lbSlotGate(v9, slot9, f9, canMove9) {
    return new Promise((resolve9) => {
      if (!v9 || !v9.wrong_slot || !v9.detected_type || v9.detected_type === slot9) { resolve9({ type: slot9, verdict: v9 }); return; }
      const to9 = v9.detected_type;
      // only offer the move when the file's format is allowed in the target slot (a JPG cannot go to the PDF-only COI slot)
      const movable9 = canMove9 && DOC_TYPES.some((x9) => x9[0] === to9) && docFmt(to9).exts.includes(extOf(f9));
      let done9 = false;
      const probe9 = h('div', { class: 'cp-row-s', style: 'margin-bottom:10px;line-height:1.6' },
        'This looks like your ' + lbSlotName(to9) + (v9.doc_label ? ' (' + v9.doc_label + ')' : '') + ', not ' + lbArticle(lbSlotName(slot9)) + '.'
        + (movable9 ? ' Upload it to ' + lbSlotName(to9) + ' instead?' : ''));
      const finish9 = async (how9) => {
        if (done9) return; done9 = true; try { close9(); } catch (_) {} clearInterval(iv9);
        if (how9 === 'cancel') { resolve9(null); return; }
        if (how9 === 'keep') { resolve9({ type: slot9, verdict: Object.assign({}, v9, { carrier_kept_slot: true }) }); return; }
        lbToast('Checking it as ' + lbSlotName(to9) + '…', 'info', 'Moving');
        const nv9 = await lbAiPrecheck(f9, to9);
        resolve9({ type: to9, verdict: nv9 ? Object.assign({}, nv9, { moved_from: slot9 }) : { verdict: 'detected', detected_type: to9, moved_from: slot9, issues: [], fields: {} } });
      };
      const close9 = openModal('🤖 Wrong slot?', [
        probe9,
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:4px' }, [
          movable9 ? h('button', { class: 'cp-btn', style: 'flex:1;min-width:190px', onClick: () => finish9('move') }, '↪ Upload to ' + lbSlotName(to9)) : null,
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => finish9('keep') }, 'No — it is ' + lbArticle(lbSlotName(slot9))),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => finish9('cancel') }, 'Cancel'),
        ].filter(Boolean)),
      ]);
      const iv9 = setInterval(() => { if (!document.body.contains(probe9)) finish9('cancel'); }, 400);
    });
  }
  // O.3: the cheap pre-AI check — the file NAME often says what it is ("MC_Authority.pdf" picked for the COI slot).
  // Only an unambiguous name counts: exactly one kind may match, otherwise no hint. Runs before the AI, so it still
  // catches the mistake when the AI is down.
  const LB_NAME_KINDS = [
    ['mcs150', /\bmcs ?150\b/], ['boc3', /\bboc ?3\b/], ['w9', /\bw ?9\b/],
    ['noa', /\bnoa\b|notice of assignment|factoring/],
    ['bank_check', /\bvoid(ed)?\b|bank (letter|verif\w*|statement)|direct deposit|\bcheque\b|\bcheck\b/],
    ['insurance', /\bcoi\b|\binsurance\b|\bacord( ?25)?\b|certificate of (liability )?insurance|\bliability\b/],
    ['authority', /\bauthority\b|\bmc ?\d{4,8}\b|\bmc (cert\w*|letter)\b|operating authority|\bfmcsa\b/],
  ];
  const LB_SAME_SLOT = { hazmat_coi: ['insurance'], agreement: [], other: [] };
  function lbNameSlot(name9) {
    const n9 = ' ' + String(name9 || '').toLowerCase().replace(/\.[a-z0-9]{2,5}$/, '').replace(/[_\-.()\[\]+]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    const hits9 = LB_NAME_KINDS.filter(([, re9]) => re9.test(n9)).map(([k9]) => k9);
    return hits9.length === 1 ? hits9[0] : null;
  }
  // One entry point for every upload: file-name hint → AI pre-check → wrong-slot gate → reject gate. sel9 is the slot
  // <select> (the carrier may be moved to another slot — the select is switched so the caller uploads to the new one)
  // or a fixed slot string (NOA flows: no move, only "it is correct" / cancel). Returns the verdict to store (may be
  // null), or false when nothing should be submitted.
  async function lbCheckUpload(f9, sel9) {
    const fixed9 = typeof sel9 === 'string';
    let slot9 = fixed9 ? sel9 : sel9.value;
    const switchTo9 = (t9) => {
      if (fixed9 || t9 === slot9) return;
      if (![...sel9.options].some((o9) => o9.value === t9)) sel9.appendChild(h('option', { value: t9 }, lbSlotName(t9)));
      sel9.value = t9; slot9 = t9; try { sel9.dispatchEvent(new Event('change')); } catch (_) {}
    };
    let pv9; let ran9 = false; let nameKept9 = null;
    const nm9 = lbNameSlot(f9 && f9.name);
    if (nm9 && nm9 !== slot9 && !(LB_SAME_SLOT[slot9] || []).includes(nm9)) {
      const g09 = await lbSlotGate({ wrong_slot: true, detected_type: nm9, doc_label: 'the file is named \u201c' + f9.name + '\u201d' }, slot9, f9, !fixed9);
      if (!g09) return false;
      if (g09.type !== slot9) { switchTo9(g09.type); pv9 = g09.verdict && Object.assign({}, g09.verdict, { moved_by: 'file_name' }); ran9 = true; }
      else nameKept9 = nm9;
    }
    if (!ran9) pv9 = await lbAiPrecheck(f9, slot9);
    // the carrier already answered the file-name question for this same kind — do not ask twice
    const g9 = (nameKept9 && pv9 && pv9.detected_type === nameKept9) ? { type: slot9, verdict: Object.assign({}, pv9, { carrier_kept_slot: true }) } : await lbSlotGate(pv9, slot9, f9, !fixed9);
    if (!g9) return false;
    switchTo9(g9.type);
    let v9 = g9.verdict;
    if (nameKept9) v9 = Object.assign({ verdict: 'detected', issues: [], fields: {} }, v9 || {}, { name_hint: nameKept9, name_kept: true });
    // O.4: replacing an APPROVED document is never silent. The server keeps the approved one active until the new one
    // is approved (bl_doc_0539b) — say so, and let the carrier back out.
    try {
      const ap9 = ((await carrierListDocuments()) || []).find((d9) => d9.type === slot9 && d9.status === 'approved');
      if (ap9 && !confirm('Your ' + lbSlotName(slot9) + ' is already APPROVED (' + (ap9.file_name || 'on file') + ').\n\nA new upload does NOT replace it straight away \u2014 the approved one stays active until our team approves the new one.\n\nUpload this as a replacement?')) return false;
    } catch (_) {}
    if (!(await lbPrecheckGate(v9))) return false;
    return v9;
  }
  function lbPrecheckGate(v9) {
    // reject → modal listing problems+fixes; resolves TRUE = upload anyway, FALSE = fix first.
    return new Promise((resolve9) => {
      if (!v9 || v9.verdict !== 'reject') {
        if (v9 && v9.verdict === 'warning' && v9.summary) lbToast(v9.summary, 'action', '⚠ Heads up — check this');
        if (v9 && v9.verdict === 'unchecked') lbToast('Instant check unavailable right now — your document still goes to our team for review.', 'info', 'Uploading');
        resolve9(true); return;
      }
      let done9 = false;
      const probe9 = h('div', { class: 'cp-row-s', style: 'margin-bottom:10px;line-height:1.6' }, v9.summary || 'This document will very likely be rejected in review.');
      const finish9 = (ok9) => { if (done9) return; done9 = true; try { closeG9(); } catch (_) {} clearInterval(iv9); resolve9(ok9); };
      const closeG9 = openModal('🤖 Instant check found a problem', [
        probe9,
        h('div', null, (v9.issues || []).slice(0, 5).map((i9) => h('div', { style: 'border-left:3px solid ' + (i9.severity === 'reject' ? 'var(--lbc-x-danger,#ef4444)' : 'var(--lbc-x-gold,#f59e0b)') + ';padding:7px 11px;margin:6px 0;background:rgba(239,68,68,.06);border-radius:0 9px 9px 0' }, [
          h('div', { style: 'font-weight:800;font-size:.85rem' }, i9.problem || ''),
          i9.fix ? h('div', { class: 'cp-row-s', style: 'margin-top:2px;color:#16a34a;font-weight:700' }, '✔ Fix: ' + i9.fix) : null,
        ].filter(Boolean)))),
        h('div', { class: 'cp-row-s', style: 'margin:10px 0;color:var(--lbc-x-ink3,#94a3b8)' }, 'Fixing it first saves you a rejection and a re-upload — or send it anyway and our team reviews it manually.'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:4px' }, [
          h('button', { class: 'cp-btn', style: 'flex:1;min-width:190px', onClick: () => finish9(false) }, "✋ I'll fix it first (recommended)"),
          h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'flex:0 0 auto', onClick: () => finish9(true) }, 'Upload anyway'),
        ]),
      ]);
      // if the carrier closes the modal with ✕/Esc, treat it as "fix first" (nothing submitted)
      const iv9 = setInterval(() => { if (!document.body.contains(probe9)) finish9(false); }, 400);
    });
  }

  async function loadDocuments() {
    showSkeleton(content, 'cards');
    let c; try { c = await pocketCompliance(); } catch (e) { c = { requirements: [] }; }
    const reqs = (c && c.requirements) || [];
    let allDocs = []; try { allDocs = await carrierListDocuments(); } catch (_) { allDocs = []; }
    const latestDoc = (t) => (allDocs || []).find(d => d.type === t) || null; // list is newest-first
    // 2026-08 audit: Web Share Target inbox — a file shared from the phone's gallery/apps
    // lands in the 'lb-share-inbox' cache (see sw.js); offer to upload it here.
    const shareBanner9 = h('div');
    if (new URLSearchParams(location.search).get('share') === 'retry') shareBanner9.textContent = 'The shared file was not saved. Open LoadBoot while signed in, then share the file again (maximum 25 MB).';
    (async () => {
      try {
        if (!('caches' in window)) return;
        const c9 = await caches.open('lb-share-inbox');
        const keys9 = await c9.keys();
        if (!keys9.length) return;
        const res9 = await c9.match(keys9[keys9.length - 1]);
        if (!res9) return;
        const owner9 = (await getSession())?.user?.id;
        if (!(await validSharedResponse(res9, owner9))) { await Promise.all(keys9.map(k => c9.delete(k))); return; }
        const name9 = decodeURIComponent(res9.headers.get('x-name') || 'shared-file');
        const type9 = res9.headers.get('content-type') || 'application/octet-stream';
        const blob9 = await res9.blob();
        const file9 = new File([blob9], name9, { type: type9 });
        const st9 = h('div', { class: 'cp-row-s' });
        shareBanner9.appendChild(h('div', { class: 'cp-card', style: 'border-color:rgba(8,131,247,.5)' }, [
          h('div', { class: 'cp-row-t' }, '📥 File shared to LoadBoot'),
          h('div', { class: 'cp-row-s', style: 'margin:4px 0 8px' }, name9 + ' · ' + Math.round(blob9.size / 1024) + ' KB — temporary copy, expires within 15 minutes and is removed on sign out. Upload it to your documents?'),
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
            h('button', { class: 'cp-btn cp-btn-sm', onClick: async (e9) => {
              const b9 = e9.currentTarget; b9.disabled = true; b9.textContent = 'Uploading…';
              try { const current9 = (await getSession())?.user?.id; if (current9 !== owner9 || !(await validSharedResponse(res9, current9))) { await Promise.all(keys9.map(k => c9.delete(k))); shareBanner9.innerHTML = ''; throw new Error('This shared file expired or the account changed. Share it again while signed in.'); } const m9 = await uploadDocument(file9, 'other', owner9); if ((await getSession())?.user?.id !== owner9) throw new Error('The account changed during upload.'); await carrierUploadDocument({ type: 'other', fileName: m9.fileName, filePath: m9.path }); await Promise.all(keys9.map(k9 => c9.delete(k9))); haptic('success'); lbToast('Shared file uploaded — dispatch will review it.', 'success'); loadDocuments(); }
              catch (er9) { st9.textContent = (er9 && er9.message) || 'Upload failed.'; b9.disabled = false; b9.textContent = 'Upload to Documents'; }
            } }, 'Upload to Documents'),
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => { try { await Promise.all(keys9.map(k9 => c9.delete(k9))); } catch (_) {} shareBanner9.innerHTML = ''; } }, 'Dismiss'),
          ]),
          st9,
        ]));
      } catch (_) {}
    })();
    const listWrap = h('div');
    // 🏦 factoring active but NOA letter not uploaded yet → loud reminder at the top
    let noaBanner9 = null;
    try {
      const pp9 = await myPaymentProfile();
      if (pp9 && pp9.factoring_noa && !latestDoc('noa')) {
        noaBanner9 = h('div', { class: 'cp-card', style: 'border:1.5px solid rgba(139,92,246,.5);background:rgba(139,92,246,.08);margin-bottom:12px' }, [
          h('div', { style: 'font-weight:900' }, [icon('bank',15),' Upload your factor\u2019s NOA letter']),
          h('div', { class: 'cp-row-s', style: 'margin-top:4px;line-height:1.65' }, 'You activated factoring with ' + (pp9.factoring_company || 'your factor') + ' but the Notice of Assignment letter is not on file yet. Get the PDF from your factoring company, then upload it below with type \u201C🏦 Factoring NOA\u201D \u2014 LoadBoot verifies it against your remit-to details and brokers see \u201Cverified\u201D on every pay panel.'),
        ]);
      }
    } catch (_) {}
    // 📷 Scan to PDF — camera pages -> one PDF, fully offline, no external service.
    // 6 Dec 2026 (owner): once built, the PDF goes straight into a document row or onto a trip (BOL / POD) through the
    // same dialogs those places already use (uploadFor below; the trip's POD / stop-proof RPCs), or is downloaded as before.
    let scanPages = [];
    let scanPdf = null, scanPdfPages = 0;   // the built PDF waiting for a destination
    const scanPrev = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:8px' });
    const scanIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: 'display:none' });
    const scanStatus = h('div', { class: 'cp-row-s' });
    const scanReady = h('div');
    const renderScan = () => {
      scanPrev.innerHTML = '';
      scanPages.forEach((f, i) => {
        const u = URL.createObjectURL(f);
        scanPrev.appendChild(h('div', { style: 'position:relative' }, [
          h('img', { src: u, style: 'width:74px;height:98px;object-fit:cover;border-radius:8px;border:1px solid var(--lb-border, #e2e8f0)' }),
          h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'position:absolute;top:-8px;right:-8px;padding:1px 7px;border-radius:99px', onClick: () => { scanPages.splice(i, 1); renderScan(); } }, '✕'),
        ]));
      });
      scanStatus.textContent = scanPages.length ? (scanPages.length + ' page(s) ready') : '';
    };
    scanIn.onchange = () => { if (scanIn.files && scanIn.files[0]) { scanPages.push(scanIn.files[0]); scanIn.value = ''; renderScan(); } };
    const scanDone = (txt) => { scanPdf = null; scanPdfPages = 0; scanReady.innerHTML = ''; scanStatus.textContent = txt || ''; };
    const scanDay = (x) => x ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
    const scanSec = (t) => h('div', { class: 'cp-row-s', style: 'font-weight:800;text-transform:uppercase;letter-spacing:.05em;font-size:11px;margin:14px 0 4px' }, t);
    const scanPick = (title, sub, chip, onClick) => h('div', { class: 'cp-row', role: 'button', tabindex: '0', style: 'cursor:pointer;gap:10px;align-items:center', onClick, onKeydown: (e) => { if (e.key === 'Enter') onClick(); } }, [
      h('div', { style: 'flex:1;min-width:0' }, [h('div', { class: 'cp-row-t' }, title), sub ? h('div', { class: 'cp-row-s' }, sub) : null].filter(Boolean)),
      chip ? h('span', { class: 'cp-pill', style: 'background:' + chip[1] + ';color:' + chip[2] + ';font-weight:800' }, chip[0]) : null,
      h('span', { style: 'font-weight:800;opacity:.5' }, '›'),
    ].filter(Boolean));
    // "Attach to my documents" — every requirement row that takes an upload (the W-9 and the agreement are signed in
    // the app, so they are not here); the pick opens that row's own "Submit — …" dialog with the PDF already in it.
    const scanToDocs = () => {
      const f = scanPdf; if (!f) return;
      const signedHere = (r) => r.doc_type === 'dispatch_agreement' || /dispatch service agreement/i.test(r.name || '') || r.doc_type === 'w9' || r.requirement_key === 'w9' || /\bw-?9\b/i.test(r.name || '');
      const st = (r) => {
        const d = latestDoc(r.doc_type || reqDocType(r.name));
        const si = r.status === 'valid' ? 3 : r.status === 'rejected' ? 2 : (r.status === 'pending' || d) ? 2 : 0;
        const rej = r.status === 'rejected' || !!(d && d.status === 'rejected');
        return { valid: r.status === 'valid', inReview: si >= 2 && !rej && r.status !== 'valid', rej };
      };
      const rows = reqs.filter((r) => !signedHere(r));
      const need = rows.filter((r) => { const s = st(r); return !s.valid && !s.inReview; }).sort((x, y) => (y.mandatory ? 1 : 0) - (x.mandatory ? 1 : 0));
      const onFile = rows.filter((r) => st(r).valid);
      const locked = rows.filter((r) => st(r).inReview);
      let close9 = () => {};
      const go = (fn) => () => { close9(); fn(); };
      close9 = openModal('Where does this PDF go?', [
        h('p', { class: 'cp-row-s', style: 'margin-bottom:4px' }, 'Pick the document this scan is. The next screen shows the PDF before anything is sent.'),
        need.length ? scanSec('Needed now') : null,
        ...need.map((r, i) => scanPick(r.name, (r.mandatory ? 'Required' : 'Optional') + ' · ' + (st(r).rej ? 'rejected — send a new one' : (r.status || 'missing')),
          i === 0 ? ['Suggested', 'rgba(8,131,247,.14)', 'var(--lbc-x-link,#0883F7)'] : null, go(() => uploadFor(r, f)))),
        onFile.length ? scanSec('Replace one on file') : null,
        ...onFile.map((r) => scanPick(r.name, 'On file — this replaces it', ['Approved ✓', 'rgba(34,197,94,.14)', 'var(--lbc-x-ok,#16a34a)'], go(() => changeDoc(r, f)))),
        locked.length ? h('div', { class: 'cp-row-s', style: 'margin-top:10px' }, 'In review, locked until a decision: ' + locked.map((r) => r.name).join(', ') + '.') : null,
        scanSec('Something else'),
        scanPick('Another document', 'NOA, cargo insurance, rate confirmation… — you pick the type', null, go(() => uploadFor({ name: 'Another document', doc_type: 'other' }, f))),
      ].filter(Boolean));
    };
    // "Attach to a trip (BOL / POD)" — the trip's own two doors: "Proof of delivery" (cc_pocket_upload_pod, delivered /
    // invoiced only; dispatch reviews it) and "Attach proof" (cc_pocket_upload_trip_doc: signed BOL / POD, lumper receipt…).
    const TRIP_KINDS = [['bol_signed', '📝 Facility-SIGNED BOL (in/out times)'], ['pod_signed', '📝 Facility-SIGNED POD'], ['lumper_receipt', '🧾 Lumper receipt'], ['gate_ticket', '🎫 Gate ticket'], ['stop_photo', '📷 Dock / stop photo']];
    const scanToTrip = async () => {
      const f = scanPdf; if (!f) return;
      const body9 = h('div', null, h('div', { class: 'cp-muted' }, 'Loading your trips…'));
      const close9 = openModal('Attach to a trip (BOL / POD)', [body9]);
      let all9 = [];
      try { all9 = (await pocketTrips(50)) || []; } catch (e9) { mount(body9, h('div', { class: 'cp-err' }, (e9 && e9.message) || 'Could not load your trips.')); return; }
      const since9 = Date.now() - 30 * 86400000;
      const act = (t) => ['planned', 'dispatched', 'in_transit'].includes(t.status);
      const done = (t) => ['delivered', 'invoiced'].includes(t.status) && (!t.delivered_at || new Date(t.delivered_at).getTime() >= since9);
      const list9 = all9.filter((t) => act(t) || done(t)).sort((x, y) => (act(y) ? 1 : 0) - (act(x) ? 1 : 0));
      const route = (t) => (t.origin || '—') + ' → ' + (t.destination || '—');
      const when = (t) => act(t) ? ({ planned: 'Planned', dispatched: 'Dispatched', in_transit: 'In transit' }[t.status] + (t.scheduled_pickup ? ' · pickup ' + scanDay(t.scheduled_pickup) : '')) : ('Delivered' + (t.delivered_at ? ' ' + scanDay(t.delivered_at) : ''));
      const showList = () => mount(body9, list9.length ? h('div', null, [
        h('p', { class: 'cp-row-s', style: 'margin-bottom:4px' }, 'Which load is this paper for?'),
        ...list9.map((t) => scanPick(route(t), when(t), null, () => pickTrip(t))),
      ]) : h('div', { class: 'cp-muted' }, 'No active or recently delivered trips. A trip shows here from booking until 30 days after delivery.'));
      const pickTrip = async (t) => {
        mount(body9, h('div', { class: 'cp-muted' }, 'Loading…'));
        let podDone = false;
        if (done(t)) { try { podDone = ((await pocketTripPods(t.id)) || []).some((x) => x.status === 'approved'); } catch (_) {} }
        const kinds = (done(t) && !podDone ? [['pod', '✅ Proof of delivery (POD) — dispatch reviews it']] : []).concat(TRIP_KINDS);
        let kind = kinds[0][0];
        const msg9 = h('div', { class: 'cp-row-s' });
        const opts9 = h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin:6px 0 10px' }, kinds.map(([v, l]) => h('label', { style: 'display:flex;gap:8px;align-items:center;cursor:pointer;font-size:.9rem' }, [
          h('input', { type: 'radio', name: 'lbScanKind', value: v, checked: v === kind ? 'checked' : null, onChange: () => { kind = v; } }), h('span', null, l)])));
        const btn = h('button', { class: 'cp-btn', style: 'width:100%', onClick: async () => {
          btn.disabled = true; btn.textContent = 'Attaching…'; msg9.className = 'cp-row-s'; msg9.textContent = '';
          try {
            if (kind === 'pod') {
              const m = await uploadPodDocument(f, t.id);
              await pocketUploadPod({ trip: t.id, path: m.path, fileName: m.fileName, contentType: m.contentType, size: m.size });
            } else {
              const m = await uploadTripDoc(f, t.id, kind);
              await pocketUploadTripDoc({ trip: t.id, kind, path: m.path, fileName: m.fileName, contentType: m.contentType, size: m.size });
            }
            close9();
            scanDone('✓ Attached to the trip ' + route(t) + '.');
            lbToast(kind === 'pod' ? 'Dispatch will review it — the status shows on the trip under Proof of delivery.' : 'Saved on the trip — it goes into any claim’s evidence automatically.', 'success', 'Attached to the trip ✓');
          } catch (e) { msg9.className = 'cp-err'; msg9.textContent = (e && e.message) || 'Upload failed.'; btn.disabled = false; btn.textContent = 'Attach to this trip'; }
        } }, 'Attach to this trip');
        mount(body9, h('div', null, [
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: showList }, '‹ All trips'),
          h('div', { class: 'cp-row-t', style: 'margin-top:10px' }, route(t)),
          h('div', { class: 'cp-row-s' }, when(t)),
          podDone ? h('div', { class: 'cp-row-s', style: 'color:var(--lb-green);margin-top:6px' }, 'An approved POD is already on file for this trip.') : null,
          h('div', { class: 'cp-row-s', style: 'font-weight:800;margin-top:10px' }, 'What is this paper?'),
          opts9, msg9, btn,
        ].filter(Boolean)));
      };
      showList();
    };
    const renderReady = () => {
      if (!scanPdf) { scanReady.innerHTML = ''; return; }
      mount(scanReady, h('div', { style: 'margin-top:10px;border:1px solid rgba(34,197,94,.35);background:rgba(34,197,94,.07);border-radius:12px;padding:10px 12px' }, [
        h('div', { class: 'cp-row-t' }, '✓ PDF ready'),
        h('div', { class: 'cp-row-s' }, scanPdfPages + ' page' + (scanPdfPages > 1 ? 's' : '') + ' · ' + scanPdf.name + ' · ' + Math.max(1, Math.round(scanPdf.size / 1024)) + ' KB'),
        h('div', { style: 'display:flex;flex-direction:column;gap:8px;margin-top:10px' }, [
          h('button', { class: 'cp-btn', 'data-lb': 'scan-to-docs', onClick: scanToDocs }, 'Attach to my documents'),
          h('button', { class: 'cp-btn', 'data-lb': 'scan-to-trip', onClick: scanToTrip }, 'Attach to a trip (BOL / POD)'),
          h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, [
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => { downloadBlob(scanPdf, scanPdf.name); scanStatus.textContent = '✓ PDF saved to your downloads.'; } }, 'Download PDF'),
            h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => scanDone('') }, 'Discard'),
          ]),
        ]),
      ]));
    };
    const scanCard = h('div', { class: 'cp-card', style: 'margin-bottom:12px' }, [
      h('div', { class: 'cp-row-t' }, '📷 Scan to PDF'),
      h('div', { class: 'cp-row-s' }, 'Photograph BOL / receipts / permits page by page — get one clean PDF to upload anywhere. Works offline.'),
      h('div', { style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' }, [
        h('button', { class: 'cp-btn cp-btn-sm', onClick: () => scanIn.click() }, '+ Add page (camera)'),
        h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev) => {
          if (!scanPages.length) { alert('Add at least one page first.'); return; }
          const b9 = ev.currentTarget; b9.disabled = true; b9.textContent = 'Building…';
          try {
            const blob = await imagesToPdf(scanPages);
            scanPdf = new File([blob], 'loadboot-scan-' + new Date().toISOString().slice(0, 10) + '.pdf', { type: 'application/pdf' });
            scanPdfPages = scanPages.length;
            scanPages = []; renderScan(); renderReady();
          } catch (e) { alert((e && e.message) || 'Could not build PDF.'); }
          b9.disabled = false; b9.textContent = 'Make PDF';
        } }, 'Make PDF'),
        scanIn,
      ]),
      scanPrev, scanStatus, scanReady,
    ]);
    // upload form
    const typeSel = h('select', { class: 'cp-in' }, DOC_TYPES.map(([v, l]) => h('option', { value: v }, l)));
    const fmtLine = h('div', { class: 'cp-row-s', style: 'font-weight:700;color:#b45309' });
    const fileIn = h('input', { class: 'cp-in', type: 'file' });
    const applyFmt = () => { const r = docFmt(typeSel.value); fileIn.accept = r.exts.map(e => '.' + e).join(','); fmtLine.textContent = '📌 Required format: ' + r.label; };
    const guideHost = h('div');
    // Who-can-open-this badge, swapped with the document type. People do not read a privacy
    // policy before an upload; they read the line next to the button. See shared/ui/docTrust.js.
    const trustHost = h('div');
    const renderGuide = () => { guideHost.innerHTML = ''; const g9 = lbDocGuideCard(typeSel.value); if (g9) guideHost.appendChild(g9); mountDocTrust(trustHost, typeSel.value); };
    typeSel.onchange = () => { applyFmt(); renderGuide(); }; applyFmt(); renderGuide();
    const msg = h('div', { class: 'cp-err' });
    const up = h('button', { class: 'cp-btn', onClick: async () => {
      const f = fileIn.files && fileIn.files[0];
      msg.textContent = ''; msg.className = 'cp-err';
      if (!f) { msg.textContent = 'Choose a file first.'; return; }
      // DUPLICATE GUARD: same type already pending review → stop the re-upload spiral
      const dup9 = (allDocs || []).find((d9) => d9.type === typeSel.value && d9.status === 'pending');
      if (dup9 && !confirm('A ' + (DOC_TYPES.find((t9) => t9[0] === typeSel.value) || ['', typeSel.value])[1] + ' is ALREADY uploaded and in review (' + (dup9.file_name || '') + ') — you do NOT need to send it again.\n\nUpload another copy anyway?')) {
        msg.className = 'cp-err ok'; msg.textContent = '✓ Already in review — no need to re-upload. LoadBoot verifies it, usually within a few hours.';
        return;
      }
      up.disabled = true; up.textContent = 'Uploading…';
      try {
        const rule = docFmt(typeSel.value);
        if (!rule.exts.includes(extOf(f))) {
          msg.className = 'cp-err';
          msg.textContent = 'This document must be ' + (rule.exts.length === 1 ? rule.exts[0].toUpperCase() : rule.exts.map(e => e.toUpperCase()).join('/')) + ' — ' + rule.label + '. Tip: use 📷 Scan to PDF above to turn photos into a proper PDF.';
          up.disabled = false; up.textContent = 'Upload';
          return;
        }
        // 🤖 instant advisory AI pre-check — catches holder/limits/name problems BEFORE submission
        up.textContent = '🤖 Checking your document…';
        const pv9 = await lbCheckUpload(f, typeSel);
        if (pv9 === false) {
          up.disabled = false; up.textContent = 'Upload document';
          msg.className = 'cp-err ok'; msg.textContent = 'Nothing was submitted — fix it with your agent, then upload the corrected file here.';
          return;
        }
        up.textContent = 'Uploading…';
        const meta = await uploadDocument(f, typeSel.value);
        await carrierUploadDocument({ type: typeSel.value, fileName: meta.fileName, filePath: meta.path, aiVerdict: pv9 });
        fileIn.value = ''; msg.className = 'cp-err ok'; msg.textContent = '✓ Uploaded — in review. You will NOT be asked again; track it right here.';
        lbToast('✓ Document received — status is IN REVIEW. No need to upload it again.', 'success', 'Uploaded');
        // factored-but-not-set-up: NOA letter without a factoring profile can't route broker payments
        if (typeSel.value === 'noa') {
          try { const pp9 = await myPaymentProfile(); if (!(pp9 && pp9.factoring_noa)) lbToast('You uploaded a factoring NOA but factoring is NOT set up yet — go to Finance → 🏦 Factoring and add your factor\u2019s remit-to details, otherwise brokers still see your own bank.', 'action', '🏦 One more step'); } catch (_) {}
        }
        try { loadDocuments(); return; } catch (_) {}
        await loadList();
      } catch (e) { msg.className = 'cp-err'; msg.textContent = (e && e.message) || 'Upload failed.'; }
      up.disabled = false; up.textContent = 'Upload document';
    } }, 'Upload document');
    // A6 — urgency-highlighted needs: every requirement carries a tone from the GLOBAL colour tokens
    // (urgent = red: required + missing/expired/rejected; action = blue: required + under review;
    // warning = amber: expiring within 30 days or optional gap; success = green: valid).
    const reqTone = (r) => {
      const st = (r.status || '').toLowerCase();
      const days = r.expiry_date ? Math.floor((new Date(r.expiry_date) - Date.now()) / 86400000) : null;
      if (st === 'valid' && days !== null && days <= 30) return { t: 'warning', why: days < 0 ? 'expired ' + (-days) + 'd ago' : 'expires in ' + days + 'd' };
      if (st === 'valid') return { t: 'success', why: r.expiry_date ? 'valid until ' + r.expiry_date : 'on file' };
      if (r.mandatory && (st === 'missing' || st === 'expired' || st === 'rejected')) return { t: 'urgent', why: st === 'missing' ? 'required — not on file' : 'required — ' + st };
      if (r.mandatory) return { t: 'action', why: 'under review' };
      if (st === 'missing' || !st) return { t: 'info', why: 'optional' };   // bl_ob_0532b — optional + not on file is not a warning
      return { t: 'warning', why: st };
    };
    // bl_ob_0532b — what an OPTIONAL requirement means, in the carrier's words (owner text for the MCS-150)
    const optionalHelp = (r) => {
      const k = String(r.requirement_key || r.doc_type || '').toLowerCase(); const n = String(r.name || '').toLowerCase();
      if (k === 'mcs150' || /mcs-?150/.test(n)) return 'Optional \u2014 your latest MCS-150 (biennial update). Not required to get loads.';
      return 'Optional \u2014 not required to get loads.';
    };
    const needAttention = reqs.filter(r => reqTone(r).t === 'urgent').length;
    // Clicking a requirement opens the upload dialog with the right document type pre-selected.
    const reqDocType = (name) => {
      const n = (name || '').toLowerCase();
      if (n.includes('insurance') || n.includes('liability') || n.includes('coi')) return 'insurance';
      if (n.includes('mcs-150') || n.includes('mcs150')) return 'mcs150';   // bl_ob_0532b — was filed as 'authority'
      if (n.includes('authority') || n.includes('mc/dot')) return 'authority';
      if (n.includes('w-9') || n.includes('w9')) return 'w9';
      if (n.includes('assignment') || n.includes('noa')) return 'noa';
      if (n.includes('agreement')) return 'agreement';
      return 'other';
    };
    const uploadFor = (r, preset) => {
      // Two-phase submit (owner spec): choose file → SEE it on the spot → 'Submit for review'.
      // While it is in review the requirement is LOCKED (no replace) until a decision comes back.
      // `preset` = the PDF from Scan to PDF: it is shown as the chosen file; picking another file replaces it.
      let preset2 = preset || null;
      const t = r.doc_type || reqDocType(r.name);
      const typeSel2 = h('select', { class: 'cp-in' }, DOC_TYPES.map(([v, l]) => h('option', { value: v, selected: v === t ? 'selected' : null }, l)));
      const fileIn2 = h('input', { class: 'cp-in', type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx' });
      const prev2 = h('div', { style: 'margin:8px 0;display:none' });
      const msg2 = h('div', { class: 'cp-err' });
      const upBtn = h('button', { class: 'cp-btn', style: 'margin-top:10px', disabled: true, onClick: async (ev) => {
        const file = (fileIn2.files && fileIn2.files[0]) || preset2;
        msg2.textContent = ''; msg2.className = 'cp-err';
        if (!file) { msg2.textContent = 'Choose a file first.'; return; }
        ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Submitting…';
        try {
          upBtn.textContent = '🤖 Checking your document…';
          const pv9 = await lbCheckUpload(file, typeSel2);
          if (pv9 === false) {
            upBtn.disabled = false; upBtn.textContent = 'Submit for review';
            msg2.className = 'cp-err ok'; msg2.textContent = 'Nothing was submitted — fix it first, then come back and submit the corrected file.';
            return;
          }
          upBtn.textContent = 'Submitting…';
          const meta = await uploadDocument(file, typeSel2.value);
          await carrierUploadDocument({ type: typeSel2.value, fileName: meta.fileName, filePath: meta.path, aiVerdict: pv9 });
          msg2.className = 'cp-err ok'; msg2.textContent = '✓ Submitted — status is now IN REVIEW. You cannot change it until the review decision.';
          setTimeout(() => {
            close2();
            // from Scan to PDF: land on the row it went to (the same ring a #documents/<type> link draws)
            const spec9 = preset && LB_DEEP.documents[String(typeSel2.value).toLowerCase()];
            if (spec9 && spec9.slice(-1) !== '!') window.__lbDeepEnt = { tab: 'documents', id: typeSel2.value };
            loadDocuments();
            if (spec9) lbRunDeepLink('documents');
          }, 900);
        } catch (e) { ev.currentTarget.disabled = false; ev.currentTarget.textContent = 'Submit for review'; msg2.className = 'cp-err'; msg2.textContent = (e && e.message) || 'Upload failed.'; }
      } }, 'Submit for review');
      const showPrev2 = (f) => {
        prev2.innerHTML = ''; upBtn.disabled = true;
        if (!f) { prev2.style.display = 'none'; return; }
        prev2.style.display = 'block';
        const kb = Math.max(1, Math.round(f.size / 1024));
        if (/^image\//.test(f.type)) {
          prev2.appendChild(h('img', { src: URL.createObjectURL(f), style: 'max-width:100%;max-height:220px;border-radius:12px;border:1px solid var(--lb-border, #e2e8f0);display:block' }));
        } else {
          prev2.appendChild(h('div', { style: 'display:flex;align-items:center;gap:10px;border:1px solid var(--lb-border, #e2e8f0);border-radius:12px;padding:10px 12px' }, [
            h('span', { html: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0883F7" stroke-width="1.8"><path d="M6 2h9l5 5v15H6zM14 2v6h6"/></svg>', style: 'line-height:0' }),
            h('div', null, [h('div', { style: 'font-weight:800;font-size:13px' }, f.name), h('div', { class: 'cp-row-s' }, (f.type || 'file') + ' · ' + kb + ' KB')]),
          ]));
        }
        prev2.appendChild(h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'Check the preview — this exact file goes to review.'));
        upBtn.disabled = false;
      };
      fileIn2.onchange = () => { preset2 = null; showPrev2(fileIn2.files && fileIn2.files[0]); };
      const guideHost2 = h('div');
      const renderGuide2 = () => { guideHost2.innerHTML = ''; const g9 = lbDocGuideCard(typeSel2.value); if (g9) guideHost2.appendChild(g9); };
      typeSel2.onchange = renderGuide2; renderGuide2();
      const close2 = openModal('Submit — ' + r.name, [
        h('p', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'PDF or photo, up to 25 MB. Choose the file, check the preview, then submit. While in review it is locked — you can change it again only after a decision.'),
        typeSel2, guideHost2, fileIn2, prev2, msg2, upBtn,
      ]);
      if (preset2) showPrev2(preset2);
    };
    const verifyAuthority = (r) => {
      const mcIn = h('input', { class: 'cp-in', placeholder: 'MC number \u2014 6, 7 or 8 digits' });
      const dotIn = h('input', { class: 'cp-in', placeholder: 'USDOT number (e.g. 3456789)' });
      const res = h('div', { style: 'margin-top:10px' });
      const msg = h('div', { class: 'cp-err' });
      const vbtn = h('button', { class: 'cp-btn', style: 'background:linear-gradient(135deg,#0e7490,#06b6d4)', onClick: async (ev) => {
        // _vb was never declared in this handler - the only `const _vb` in the file belongs to the
        // signup wizard's button (different closure). So this line threw a ReferenceError on every
        // click and the button did nothing at all: no request, no message. Found 23 Aug.
        const _vb = ev.currentTarget;
        const mc = mcIn.value.trim(), dot = dotIn.value.trim();
        if (!mc && !dot) { msg.className = 'cp-err'; msg.textContent = 'Enter your MC or DOT number.'; return; }
        _vb.disabled = true; _vb.textContent = 'Verifying with FMCSA\u2026'; msg.textContent = '';
        try {
          // 23 Aug: this dialog used to (a) pass no carrierOrg, so the edge function's save block
          // never ran and NOTHING reached the dispatcher, and (b) print a green "FMCSA verified"
          // tick even when authority came back "unknown". Both fixed: we send carrierOrg so the
          // result is persisted to carrier_safety, and the same lbFmcsaScreen() the signup wizard
          // uses decides what the carrier is told.
          const _org = await myCarrierOrg().catch(() => null);
          const d = await fmcsaVerify({ carrierOrg: _org || null, mc: mc || null, dot: dot || null });
          const g = (k) => { const cc = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()); for (const src of [d, d && d.result, d && d.carrier]) { if (src && src[k] != null) return src[k]; if (src && src[cc] != null) return src[cc]; } return null; };
          const scr = lbFmcsaScreen(d);
          const verified = g('authority_verified') === true;
          const authTxt = verified ? String(g('authority') || 'checked') : 'could not be confirmed';
          mount(res, h('div', { class: 'cp-card', style: 'margin-top:8px' }, [
            h('div', { class: 'cp-row' }, [h('span', null, 'Authority'), h('b', null, authTxt)]),
            h('div', { class: 'cp-row' }, [h('span', null, 'Safety rating'), h('span', null, String(g('safety_rating') || 'none'))]),
            h('div', { class: 'cp-row' }, [h('span', null, 'Out of service'), h('span', null, String(g('out_of_service') != null ? g('out_of_service') : 'No'))]),
            scr && (scr.block || scr.flag)
              ? h('div', { class: 'cp-ann ' + (scr.block ? 'emergency' : 'warning'), style: 'margin-top:8px' },
                  [h('div', { class: 'cp-ann-t' }, scr.title), h('div', { class: 'cp-ann-b' }, scr.msg)])
              : null,
            h('div', { class: 'cp-row-s' }, 'Live from FMCSA (SAFER/QCMobile) via MC/DOT \u2014 nothing to upload for this verification.'),
          ].filter(Boolean)));
          if (scr && scr.block) {
            msg.className = 'cp-err'; msg.textContent = scr.title + ' \u2014 this cannot be accepted as your authority record.';
            _vb.disabled = false; _vb.textContent = 'Verify with FMCSA';
          } else if (!verified) {
            msg.className = 'cp-err'; msg.textContent = 'FMCSA has not published authority records for this number yet. Nothing was recorded \u2014 upload your authority letter (PDF) instead, or try again later.';
            _vb.disabled = false; _vb.textContent = 'Verify with FMCSA';
          } else if (d && d.saved === false) {
            msg.className = 'cp-err'; msg.textContent = 'FMCSA confirmed your authority, but we could not save it to your file. Please try again.';
            _vb.disabled = false; _vb.textContent = 'Verify with FMCSA';
          } else {
            msg.className = 'cp-err ok'; msg.textContent = '\u2713 FMCSA verified \u2014 sent to your dispatcher for approval.';
          }
        // Native events null out currentTarget once dispatch finishes, and this handler awaits -
        // so ev.currentTarget is null by the time an error lands here and the old line threw a
        // TypeError of its own, leaving the button stuck on "Verifying with FMCSA...". Use _vb.
        } catch (e) { _vb.disabled = false; _vb.textContent = 'Verify with FMCSA'; msg.className = 'cp-err'; msg.textContent = (e && e.message) || 'FMCSA verification failed \u2014 try again or upload the authority letter instead.'; }
      } }, 'Verify with FMCSA');
      const upl = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin-top:8px', onClick: () => uploadFor(r) }, 'Or upload authority letter (PDF) instead');
      openModal('Operating authority \u2014 verify with FMCSA', [
        h('p', { class: 'cp-row-s', style: 'margin-bottom:8px' }, 'Enter EITHER your MC or your USDOT \u2014 one is enough. We verify it live from FMCSA; nothing to upload for this verification step.'),
        mcIn, dotIn, vbtn, msg, res, upl,
      ]);
    };
    const changeDoc = (r, preset) => {
      const critical = r.mandatory && /authorit|insur|coi|mc\/dot|mcs-?150/i.test(r.name || '');
      const impact = critical
        ? 'This is a REQUIRED document. Changing it sends your account back to PENDING and pauses booking until the Command Center re-approves the new file.'
        : (r.mandatory ? 'This document will go back to In review. Keep it current to avoid a booking pause.' : 'This optional document will go back to In review \u2014 your booking stays open.');
      if (!confirm('Change \u201C' + r.name + '\u201D?\n\n' + impact + '\n\nContinue?')) return;
      if (preset) uploadFor(r, preset);                  // a scanned PDF goes to the upload dialog, even for the authority
      else if ((r.doc_type === 'authority') || /authorit|mc\/dot/i.test(r.name || '')) verifyAuthority(r); else uploadFor(r);
    };
    const reqRow = (r) => {
      const k = reqTone(r); const tone = toneOf(k.t);
      // FIX: requirements often carry no doc_type — resolve via the same name→type map the
      // upload dialog uses, so a fresh upload immediately shows as Uploaded → In review.
      const d = latestDoc(r.doc_type || reqDocType(r.name)) || null;
      const fdate = (x) => x ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + new Date(x).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : null;
      // Amazon-style verification tracker: Uploaded → In review → Approved (or Rejected w/ reason)
      const stateIdx = r.status === 'valid' ? 3 : r.status === 'rejected' ? 2 : (r.status === 'pending' || d) ? 2 : 0;
      const rejected = r.status === 'rejected' || (d && d.status === 'rejected');
      const STEPS = [['Uploaded', d ? fdate(d.created_at) : null], ['In review', stateIdx >= 2 && !rejected && r.status !== 'valid' ? 'dispatch team — usually a few hours' : (rejected ? fdate(d && d.reviewed_at) : null)], [rejected ? 'Rejected' : 'Approved', r.status === 'valid' ? fdate(d && d.reviewed_at) || '✓' : null]];
      const stepper = stateIdx > 0 ? h('div', { style: 'display:flex;gap:6px;margin:9px 0 2px' }, STEPS.map(([lbl, sub], si) => {
        const on = si < stateIdx; const isLast = si === 2;
        const colr = isLast && rejected && on ? '#dc2626' : on ? (isLast && r.status === 'valid' ? '#16a34a' : '#0883F7') : 'var(--lbc-x-ink,#e2e8f0)';
        return h('div', { style: 'flex:1;text-align:center' }, [
          h('div', { style: 'height:5px;border-radius:99px;background:' + colr }),
          h('div', { style: 'font-size:10px;margin-top:4px;font-weight:' + (on ? '800' : '500') + ';color:' + (on ? colr : 'var(--lbc-x-ink3,#94a3b8)') }, lbl),
          sub ? h('div', { style: 'font-size:9px;color:var(--lbc-x-ink3,#94a3b8)' }, sub) : null,
        ].filter(Boolean));
      })) : null;
      // The reason used to come only off the document row, so a requirement with no file
      // behind it — the W-9, the agreement — showed "Rejected" and nothing else. Fall back
      // to the requirement's own note, which cc_pocket_compliance now returns (bl_ob_0233).
      const whyTxt = (rejected && ((d && d.review_note) || r.note)) || '';
      const note = whyTxt ? h('div', { style: 'margin-top:6px;border-radius:9px;padding:8px 11px;background:rgba(220,38,38,.08);color:#b91c1c;font-size:12px;font-weight:700;line-height:1.6;white-space:pre-wrap' }, '\u2715 Reason: ' + whyTxt) : null;
      // Owner spec: LOCKED while in review — no replace until a decision comes back.
      const inReview = stateIdx >= 2 && !rejected && r.status !== 'valid';
      const actionable = r.status !== 'valid' && !inReview;
      const btnLabel = rejected ? 'Resubmit' : 'Upload';
      const isAgr = (r.doc_type === 'dispatch_agreement') || /dispatch service agreement/i.test(r.name || '');
      const _agrCarrier = (c && c.carrier) || '';
      const signAgr = () => import('./dispatch-agreement.js').then((m) => m.openSignModal({ openModal: openModal, toast: (msg) => lbToast(msg, 'success', 'Agreement') }, { carrier: _agrCarrier }, () => loadDocuments()));
      const dlAgr = async () => { let sig = {}; try { sig = (await carrierAgreementSignature()) || {}; } catch (_) {} const m = await import('./dispatch-agreement.js'); m.printExecutedAgreement({ carrier: _agrCarrier, signer: (sig && sig.signer_name) || '', date: (sig && sig.signed_date) || '', approved: r.status === 'valid' }); };
      const isW9 = (r.doc_type === 'w9') || r.requirement_key === 'w9' || /\bw-?9\b/i.test(r.name || '');
      const startW9 = () => import('./w9-form.js').then((m) => m.openW9Wizard({ openModal: openModal, toast: (msg) => lbToast(msg, 'success', 'W-9') }, { carrier: _agrCarrier }, () => loadDocuments()));
      const dlW9 = async () => { let w = {}; try { w = (await carrierW9()) || {}; } catch (_) {} const m = await import('./w9-form.js'); m.printExecutedW9(Object.assign({}, w, { approved: r.status === 'valid' })); };
      // #documents/w9 and #documents/agreement (sent by CC live chat: "Sign your W-9 in the portal") land on the Start / Sign
      // button below via data-lb="docbtn-*" — before 3 Dec 2026 only the onboarding step carried it, so on this tab the link did nothing.
      return h('div', { class: 'cp-row cp-row-col', 'data-lb': 'doc-' + (r.doc_type || reqDocType(r.name) || r.requirement_key || 'other'), style: 'border-left:4px solid ' + (rejected ? '#dc2626' : tone.c) + ';padding-left:10px;border-radius:8px;flex-direction:column;align-items:stretch;gap:0' }, [
        h('div', { style: 'display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, r.name), h('div', { class: 'cp-row-s' }, r.mandatory ? ('Required' + (d ? ' · ' + (d.file_name || '') : ' · ' + k.why)) : (d ? 'Optional · ' + (d.file_name || '') : optionalHelp(r)))]),
          h('div', { style: 'display:flex;align-items:center;gap:8px' }, [
            h('span', { class: 'cp-pill', style: 'background:' + (rejected ? 'rgba(220,38,38,.1)' : tone.bg) + ';color:' + (rejected ? '#b91c1c' : tone.c) }, rejected ? 'Rejected' : r.status === 'valid' ? 'Approved ✓' : stateIdx >= 2 ? 'In review' : tone.label),
            isAgr
              ? (r.status === 'valid' ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: dlAgr }, 'Download') : (inReview ? null : h('button', { class: 'cp-btn cp-btn-sm', 'data-lb': 'docbtn-dispatch_agreement', onClick: signAgr }, 'Sign')))
              : isW9
              ? (r.status === 'valid' ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: dlW9 }, 'Download') : (inReview ? null : h('button', { class: 'cp-btn cp-btn-sm', 'data-lb': 'docbtn-w9', onClick: startW9 }, 'Start your W-9')))
              : (actionable ? h('button', { class: 'cp-btn cp-btn-sm', onClick: () => uploadFor(r) }, btnLabel) : (r.status === 'valid' ? h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: () => changeDoc(r) }, 'Change') : null)),
          ].filter(Boolean)),
        ]),
        stepper, note,
      ].filter(Boolean));
    };
    // 🏦 factoring active → NOA becomes a FIRST-CLASS requirement card (tracker + Upload/Resubmit)
    try {
      const ppN9 = await myPaymentProfile();
      if (ppN9 && ppN9.factoring_noa && !reqs.some((r9) => r9.doc_type === 'noa' || /assignment/i.test(r9.name || ''))) {
        const nd9 = latestDoc('noa');
        reqs.push({ name: '🏦 Factoring NOA (Notice of Assignment) — ' + (ppN9.factoring_company || 'your factor'), doc_type: 'noa', mandatory: true,
          status: nd9 ? (nd9.status === 'approved' ? 'valid' : nd9.status === 'rejected' ? 'rejected' : 'pending') : 'missing' });
      }
    } catch (_) {}
    const sorted = reqs.slice().sort((a, b) => ({ urgent: 0, action: 1, warning: 2, success: 3, info: 4 }[reqTone(a).t] - { urgent: 0, action: 1, warning: 2, success: 3, info: 4 }[reqTone(b).t]));
    mount(content, h('div', null, [shareBanner9, noaBanner9, scanCard, 
      h('div', { class: 'cp-card', 'data-tour': 'docs-list' }, [cardHead('What LoadBoot needs from you',
          c && c.mandatory_ok && !needAttention ? 'All required documents are in ✓'
            : (needAttention ? needAttention + ' required item' + (needAttention > 1 ? 's' : '') + ' need' + (needAttention > 1 ? '' : 's') + ' attention' : 'Some documents still needed')),
        sorted.length ? h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, sorted.map(reqRow)) : h('div', { class: 'cp-muted' }, 'No requirements listed.')]),
      h('div', { class: 'cp-card' }, [cardHead('Upload an extra document', 'Anything not listed above \u2014 permits, lease agreements, references'), h('p', { class: 'cp-row-s', style: 'margin-bottom:6px' }, 'PDF or photo, up to 25 MB. Stored privately; only you and LoadBoot staff can see it.'), typeSel, fmtLine, guideHost, trustHost, fileIn, msg, up]),
      h('details', { class: 'cp-card', open: window.innerWidth > 560 }, [h('summary', { style: 'cursor:pointer;list-style:none' }, cardHead('My uploads \u2014 review status', 'Every file you sent, incl. plan-of-action attachments \u00b7 tap to open')), listWrap]),
    ]));
    async function loadList() {
      mount(listWrap, h('div', { class: 'cp-muted' }, 'Loading…'));
      let docs; try { docs = await carrierListDocuments(); } catch (e) { mount(listWrap, h('div', { class: 'cp-muted' }, 'Could not load.')); return; }
      const label = (t) => (DOC_TYPES.find(d => d[0] === t) || [t, t])[1];
      docs = (docs || []).filter(d => String(d.status || '') !== 'superseded');
      mount(listWrap, (docs && docs.length) ? h('div', null, docs.map(d => h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, label(d.type)), h('div', { class: 'cp-row-s' },
          d.file_name + (d.created_at ? ' · submitted ' + new Date(d.created_at).toLocaleDateString() : '') + ((d.status || 'pending') === 'pending' ? ' · awaiting review' : ''))]),
        pill(d.status || 'pending'),
      ]))) : h('div', { class: 'cp-muted' }, 'No documents uploaded yet.'));
    }
    loadList();
  }

  /* ----- Support ----- */
  async function loadSupport() {
    const subj = h('input', { class: 'cp-in', placeholder: 'Subject (e.g. detention not applied)' });
    const body = h('textarea', { class: 'cp-in', rows: '3', placeholder: 'Describe the issue…' });
    const msg = h('div', { class: 'cp-err' });
    const list = h('div');
    const send = h('button', { class: 'cp-btn', onClick: async () => { msg.textContent = ''; if (!subj.value.trim()) { msg.textContent = 'Subject is required.'; return; } send.disabled = true; send.textContent = 'Sending…'; try { const _a9 = (send._getAtts ? send._getAtts() : []); const _bodyF = body.value.trim() + (_a9.length ? '\n\nATTACHED DOCUMENTS (' + _a9.length + '): ' + _a9.map((x) => x.file_name).join(' \u00b7 ') + ' \u2014 files are in document review.' : ''); await pocketRaiseIssue(subj.value.trim(), _bodyF); subj.value = ''; body.value = ''; msg.className = 'cp-err ok'; msg.textContent = 'Sent — we’ll get back to you.'; await loadIssues(); } catch (e) {
      const m9 = String((e && e.message) || '');
      if (!navigator.onLine || /fetch|network|timeout/i.test(m9)) {
        // 2026-08 audit: offline outbox — the ticket is queued and auto-sent on reconnect.
        try { const q9 = JSON.parse(localStorage.getItem('lb_ticket_outbox') || '[]'); q9.push({ s: subj.value.trim(), b: _bodyF, t: Date.now() }); localStorage.setItem('lb_ticket_outbox', JSON.stringify(q9.slice(-10))); subj.value = ''; body.value = ''; msg.className = 'cp-err ok'; msg.textContent = '📮 You appear offline — the ticket is saved and will send automatically when you reconnect.'; } catch (_) { msg.className = 'cp-err'; msg.textContent = m9 || 'Could not send.'; }
      } else { msg.className = 'cp-err'; msg.textContent = m9 || 'Could not send.'; }
    } send.disabled = false; send.textContent = 'Send to dispatch'; } }, 'Send to dispatch');
    const exList = h('div');
    // A7 — the carrier's direct line to Command Center, always visible on top.
    const deskCard = h('div', { class: 'cp-card' }, [cardHead('Your dispatch desk', 'Message us any time — a person answers'),
      h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, 'Email dispatch'), h('div', { class: 'cp-row-s' }, 'dispatch@loadboot.com — loads, trips, appointments, documents')]),
        h('a', { class: 'cp-btn cp-btn-sm', href: 'mailto:dispatch@loadboot.com' }, 'Email'),
      ]),
      h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, 'Billing questions'), h('div', { class: 'cp-row-s' }, 'billing@loadboot.com — invoices, settlements, disputes')]),
        h('a', { class: 'cp-btn cp-btn-sm ghost', href: 'mailto:billing@loadboot.com' }, 'Email'),
      ]),
      (WHATSAPP_NUMBER ? h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, 'Live chat on WhatsApp'), h('div', { class: 'cp-row-s' }, 'Chat with your dispatch desk — fastest for on-the-road questions')]),
        h('a', { class: 'cp-btn cp-btn-sm', style: 'background:#25D366', href: 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent('Hi LoadBoot dispatch — carrier support needed'), target: '_blank', rel: 'noopener noreferrer' }, 'Open WhatsApp'),
      ]) : null),
      h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, 'On the road right now?'), h('div', { class: 'cp-row-s' }, 'Breakdown, accident or reschedule — use the 🚨 Emergency button on your active trip so it reaches dispatch with priority.')]),
        h('button', { class: 'cp-btn cp-btn-sm', style: 'background:' + toneOf('urgent').c, onClick: () => go('trips') }, 'My trips'),
      ]),
      h('div', { class: 'cp-row-s', style: 'margin-top:6px' }, 'Replies within business hours; dispatch is on call for active loads.'),
    ].filter(Boolean));
    // 2026-08 audit: in-app searchable Help Center (Uber/DoorDash pattern) — FAQ tier before the ticket tier.
    const faqCard9 = h('div', { class: 'cp-card' }, [cardHead('Help center', 'Instant answers — search before you wait on a reply')]);
    try { renderFaq(faqCard9, CARRIER_FAQ); } catch (_) {}
    mount(content, h('div', null, [deskCard, faqCard9, h('div', { class: 'cp-grid' }, [
      h('div', { class: 'cp-card' }, [cardHead('Raise an issue'), subj, body, (() => {
        const att9 = [];
        const fIn = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp', style: 'font-size:.85rem' });
        const aMsg = h('div', { class: 'cp-row-s' });
        const aHost = h('div');
        const drawA = () => { aHost.innerHTML = ''; att9.forEach((a, i) => aHost.appendChild(h('div', { class: 'cp-row-s', style: 'padding:3px 0;display:flex;gap:8px;align-items:center' }, [h('span', null, '\ud83d\udcce ' + a.file_name + ' \u2713'), h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'padding:1px 8px;font-size:.72rem', onClick: () => { att9.splice(i, 1); drawA(); } }, '\u2715')]))); };
        const aBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev) => { const b9 = ev.currentTarget;
          const f = fIn.files && fIn.files[0]; if (!f) { aMsg.textContent = 'Choose a file first.'; return; }
          b9.disabled = true; b9.textContent = 'Uploading\u2026';
          try { const m = await uploadDocument(f, 'other'); await carrierUploadDocument({ type: 'other', fileName: m.fileName, filePath: m.path }); att9.push({ file_name: m.fileName, path: m.path }); drawA(); fIn.value = ''; aMsg.textContent = '\u2713 Attached (' + att9.length + ') \u2014 you can add more.'; }
          catch (e) { aMsg.textContent = (e && e.message) || 'Upload failed.'; }
          b9.disabled = false; b9.textContent = att9.length ? '+ Add another' : 'Attach';
        } }, 'Attach');
        send._getAtts = () => att9;
        return h('div', { style: 'margin:8px 0' }, [h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [fIn, aBtn]), aMsg, aHost]);
      })(), msg, send]),
      h('div', { class: 'cp-card' }, [cardHead('Your tickets'), list]),
      h('div', { class: 'cp-card' }, [cardHead('Reported trip issues'), exList]),
    ])]));
    async function loadIssues() { mount(list, h('div', { class: 'cp-muted' }, 'Loading…')); let rows; try { rows = await pocketMyIssues(40); } catch (_) { mount(list, h('div', { class: 'cp-muted' }, 'Failed to load.')); return; } mount(list, (rows && rows.length) ? h('div', null, rows.map(t => h('div', { class: 'cp-row' }, [h('div', null, [h('div', { class: 'cp-row-t' }, t.subject), h('div', { class: 'cp-row-s' }, t.ref)]), pill(t.status)]))) : h('div', { class: 'cp-muted' }, 'No tickets yet.')); }
    async function loadExceptions() {
      mount(exList, h('div', { class: 'cp-muted' }, 'Loading…'));
      let rows; try { rows = await pocketMyExceptions(50); } catch (_) { mount(exList, h('div', { class: 'cp-muted' }, 'Failed to load.')); return; }
      mount(exList, (rows && rows.length) ? h('div', null, rows.map(e => h('div', { class: 'cp-row' }, [
        h('div', null, [
          h('div', { class: 'cp-row-t', style: 'text-transform:capitalize' }, (e.kind === 'tonu' ? 'TONU' : (e.kind || 'issue').replace('_', ' ')) + ((e.origin || e.destination) ? ' · ' + (e.origin || '—') + ' → ' + (e.destination || '—') : '')),
          h('div', { class: 'cp-row-s' }, new Date(e.created_at).toLocaleDateString() + (e.description ? ' · ' + e.description : '')),
        ]),
        pill(e.status),
      ]))) : h('div', { class: 'cp-muted' }, 'No trip issues reported. Report detention, TONU, breakdown and more from a trip.'));
    }
    loadIssues(); loadExceptions();
  }

  /* ----- Account ----- */
  async function loadAccount() {
    try {
      const m = await import('./account-view.js');
      await m.renderPremiumAccount(content, { ov, user, go, signOut, enablePush, isPushEnabled, pushSupported, openModal });
    } catch (e) {
      mount(content, h('div', { class: 'cp-card' }, h('div', { class: 'cp-muted' }, (e && e.message) || 'Could not load account.')));
    }
  }

  // One definition of "how far along am I", shared by the dashboard ring and the wizard's
  // own progress bar. They used to disagree: the ring counted fields and approved
  // documents, the bar counted which step you happened to be standing on. So a carrier
  // with their company and name already filled saw a number on the dashboard and 0% on
  // step 1 of the wizard — same question, two answers. Position is already stated in
  // words ("Step 1 of 6"); the bar should say completion.
  function lbOnboardingPct(p, comp) {
    p = p || {};
    const signup = [p.company, p.contact_name];
    const wizard = [p.phone, (p.mc || p.dot), p.home_base,
      ((p.equipment_types || []).length ? '1' : ''), p.truck_count, p.factoring_status];
    const mand = (((comp && comp.requirements) || []).filter((r) => r.mandatory));
    const filled = (a) => a.filter((x) => x != null && String(x).trim() !== '').length;
    const wizardDone = filled(wizard);
    const docsDone = mand.filter((r) => String(r.status || '').toLowerCase() === 'valid').length;
    const steps = signup.length + wizard.length + mand.length;
    return {
      pct: steps ? Math.round(((filled(signup) + wizardDone + docsDone) / steps) * 100) : 0,
      started: (wizardDone + docsDone) > 0,
    };
  }

  // ----- FMCSA screen -------------------------------------------------------
  // This used to be one boolean:
  //     __disq = authority === 'inactive' || allowedToOperate === 'N' || outOfService
  // which got three separate things wrong.
  //
  // 1. It never looked at brokerOnly, even though the edge function reads FMCSA
  //    Licensing & Insurance and returns it. A freight broker holds broker
  //    authority and no carrier authority, so the function reports authority as
  //    "inactive" — and a broker did get stopped, but by accident, and was then
  //    told "your authority is inactive / out of service". That is false. Their
  //    authority is perfectly active; it is broker authority. We dispatch
  //    carriers, and a broker signing up as a carrier is how double-brokering
  //    starts, so this needs its own verdict and its own sentence.
  // 2. It failed open on "unknown". FMCSA's L&I endpoint returns nothing for a
  //    freshly granted docket, and for at least one path it returns nothing for
  //    a large broker too — Total Quality Logistics entered by DOT is stopped,
  //    the same company entered by MC walks straight through. Unknown is not a
  //    pass. We let them continue (an unreadable federal API is not the
  //    carrier's fault) but the account is flagged so review sees it.
  // 3. It said nothing about an entity holding BOTH authorities. That is legal
  //    and common, and not a block — but review should know.
  //
  // Returns a verdict, never a bare boolean, so every caller says the true thing.
  function lbFmcsaScreen(res) {
    const cr = (res && (res.carrier || res.result)) || null;
    if (!cr) {
      return { block: false, code: 'unreadable', flag: true,
        title: 'FMCSA did not answer',
        msg: 'We could not reach FMCSA to check this authority. You can continue — but your account goes to our compliance team for a manual check before you can book.' };
    }
    if (cr.brokerOnly === true) {
      return { block: true, code: 'broker_only', flag: true,
        title: 'This is a broker authority, not a carrier authority',
        msg: 'FMCSA Licensing & Insurance shows ' + (cr.legalName || 'this entity') + ' holding ACTIVE broker authority and no motor carrier authority'
             + (cr.mcNumber ? ' (docket ' + cr.mcNumber + ')' : '') + '. Nothing is wrong with your registration — but LoadBoot dispatches carriers, and a broker cannot be onboarded as one. If you also hold motor carrier authority under a different USDOT, enter that number instead. If you want to post freight to our carriers, that is a broker account, not this one.' };
    }
    if (cr.outOfService === true) {
      return { block: true, code: 'out_of_service', flag: true,
        title: 'Out of service',
        msg: 'FMCSA shows this USDOT under an out-of-service order' + (cr.oosDate ? ' dated ' + cr.oosDate : '') + '. We cannot onboard while that stands — resolve it with FMCSA first.' };
    }
    if (cr.allowedToOperate === 'N') {
      return { block: true, code: 'not_allowed', flag: true,
        title: 'Not allowed to operate',
        msg: 'FMCSA lists this USDOT as not allowed to operate. Onboarding is blocked until that clears.' };
    }
    // An INACTIVE USDOT cannot haul interstate freight. Before 10 Dec 2026 this screen never looked at
    // registrationStatus, so a census/SAFER "inactive" USDOT walked through when L&I gave no answer.
    // allowedToOperate 'Y' is FMCSA's own live yes and wins over a lagging census row.
    if (cr.registrationStatus === 'inactive' && cr.allowedToOperate !== 'Y') {
      return { block: true, code: 'usdot_inactive', flag: true,
        title: 'USDOT number is inactive',
        msg: 'FMCSA shows USDOT ' + (cr.dotNumber || 'this number') + (cr.legalName ? ' (' + cr.legalName + ')' : '') + ' as INACTIVE. An inactive USDOT cannot run interstate freight, so onboarding is blocked. If you have just reactivated it with an MCS-150 update, FMCSA can take a few days to show it — try again then, or enter the USDOT you operate under now.' };
    }
    if (cr.authority === 'inactive' && cr.authorityVerified === true) {
      return { block: true, code: 'authority_inactive', flag: true,
        title: 'Operating authority is not active',
        msg: 'FMCSA Licensing & Insurance shows no active motor carrier authority on this USDOT. Onboarding is blocked until FMCSA shows it active again.' };
    }
    if (cr.brokerAuthority === true && cr.carrierAuthority === true) {
      return { block: false, code: 'dual_authority', flag: true,
        title: 'Carrier and broker authority',
        msg: 'You hold both motor carrier and broker authority. That is fine — you are onboarding as a carrier, and loads we dispatch to you must be run on your own authority, not re-brokered.' };
    }
    if (cr.authorityVerified !== true || cr.authority === 'unknown') {
      return { block: false, code: 'authority_unverified', flag: true,
        title: 'Authority could not be confirmed',
        msg: 'FMCSA has not published authority records for this number yet — normal for a docket granted in the last few weeks. You can continue; our compliance team confirms it from your authority letter before you book.' };
    }
    if (cr.brokerHint === 'no_power_units') {
      return { block: false, code: 'no_power_units', flag: true,
        title: 'No trucks on file with FMCSA',
        msg: 'Your MCS-150 reports no power units. Continue, but compliance will ask about it — we can only dispatch equipment that exists on the federal record.' };
    }
    return { block: false, code: 'ok', flag: false };
  }

  /* ----- Onboarding wizard (Phase 2A) ----- */
  async function loadOnboarding() {
    showSkeleton(content, 'cards');
    const EQUIP = ['Dry Van', 'Reefer', 'Flatbed', 'Step Deck', 'Hotshot', 'Power Only', 'Box Truck', 'Cargo Van', 'Sprinter Van', 'Conestoga', 'Tanker', 'Car Hauler'];
    const STEPS = ['Company & authority', 'Operation & equipment', 'Factoring & payment', 'Dispatch preferences', 'Documents', 'Review & submit'];
    let prof = {}; try { prof = await pocketGetProfile(); } catch (_) { prof = {}; }
    const f = Object.assign({ company: '', contact_name: '', phone: '', mc: '', dot: '', home_base: '', radius_miles: '', equipment_types: [], truck_count: '', owner_drives: '', hazmat: false, weekend_ok: null, factoring_status: '', factoring_company: '', contact_method: '', whatsapp: '', bank_name: '', account_title: '', account_number: '', routing_number: '', fr_title: '', fr_bank: '', fr_account: '', fr_routing: '', fr_email: '', fr_advance: '', fr_fee: '', fr_days: '30' }, prof || {});
    if (!Array.isArray(f.equipment_types)) f.equipment_types = [];
    let st = 0; let fmcsaRes = null;
    // Compliance drives part of the progress figure, so the wizard needs it too — and it
    // refreshes after the Documents step so approving a file moves the bar.
    let _obComp = null;
    const refreshComp = async () => { try { _obComp = await pocketCompliance(); } catch (_) {} };
    refreshComp().then(() => { try { draw(); } catch (_) {} });
    try { const _j = sessionStorage.getItem('lb:onb:jump'); if (_j != null) { st = Math.max(0, Math.min(5, Number(_j) || 0)); sessionStorage.removeItem('lb:onb:jump'); } } catch (_) {}
    // Dispatch preferences are REQUIRED at onboarding (drive best-match loads + CC AI matching);
    // the carrier can change them any time later in Account.
    const dpf = { min_rpm: '', preferred_equipment: '', preferred_lanes: '', max_deadhead_miles: '', home_base: '', haul_types: [] };
    (async () => { try { const dp = await getDispatchPrefs(); if (dp) { dpf.min_rpm = dp.min_rpm || ''; dpf.haul_types = (dp.haul_types || []).slice(); dpf.preferred_equipment = (dp.preferred_equipment || []).join(', '); dpf.preferred_lanes = (dp.preferred_lanes || []).join(', '); dpf.max_deadhead_miles = dp.max_deadhead_miles || ''; dpf.home_base = dp.home_base || ''; if (st === 1) draw(); } } catch (_) {} })();
    function prefsStep() {
      const listOf = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
      const flip = (key, v) => { const cur = listOf(dpf[key]); const i = cur.indexOf(v); if (i >= 0) cur.splice(i, 1); else cur.push(v); dpf[key] = cur.join(', '); delete AUTO[key]; };
      if (!listOf(dpf.preferred_equipment).length && (f.equipment_types || []).length) { dpf.preferred_equipment = f.equipment_types.join(', '); AUTO.preferred_equipment = 'From your earlier answers'; }
      const rpm = h('input', { class: 'cp-in', type: 'number', step: '0.05', min: '0', inputmode: 'decimal', placeholder: '2.25', 'aria-label': 'Minimum rate, dollars per mile', value: dpf.min_rpm == null ? '' : dpf.min_rpm });
      const rpmChips = chips(RPM_QUICK.map((r) => [r, '$' + r]), (v) => Number(dpf.min_rpm) === Number(v), (v) => { dpf.min_rpm = v; rpm.value = v; });
      rpm.oninput = () => { dpf.min_rpm = rpm.value; rpmChips.__sync(); };
      const laneHost = h('div');
      const drawLanes = () => { const ln = listOf(dpf.preferred_lanes); mount(laneHost, chips(REGIONS.concat(ln.filter((l) => REGIONS.indexOf(l) < 0)).map((r) => [r, r]), (v) => listOf(dpf.preferred_lanes).indexOf(v) >= 0, (v) => flip('preferred_lanes', v))); };
      drawLanes();
      const lane = h('input', { class: 'cp-in', placeholder: 'Add your own: TX, Atlanta, Dallas → Chicago', 'aria-label': 'Add a city, state or lane', enterkeyhint: 'done' });
      const addLane = () => { const v = lane.value.trim(); if (v && listOf(dpf.preferred_lanes).indexOf(v) < 0) dpf.preferred_lanes = listOf(dpf.preferred_lanes).concat([v]).join(', '); lane.value = ''; drawLanes(); };
      lane.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addLane(); } };
      return h('div', null, [
        sec('tag', 'Your rate floor *', 'We never offer you a load that pays less per mile than this.', [
          h('div', { class: 'ob2-rate' }, [h('b', null, '$'), rpm, h('span', null, 'per mile')]), rpmChips]),
        sec('nav', 'Where you like to run *', 'Pick regions, or add your own city, state or lane.', [
          laneHost,
          h('div', { class: 'ob2-addrow' }, [lane, h('button', { type: 'button', class: 'cp-btn cp-btn-sm ghost', onClick: addLane }, '+ Add')]),
          lbl('Max deadhead', null, chips(DEADHEAD.map((r) => [r, r + ' mi']), (v) => String(dpf.max_deadhead_miles || '') === v, (v) => { dpf.max_deadhead_miles = String(dpf.max_deadhead_miles || '') === v ? '' : v; }), 'Empty miles you accept to reach a pickup.'),
        ]),
        h('div', { class: 'ob2-note' }, [icon('pin', 16), h('span', null, ['Home base ', h('b', null, f.home_base || '—'), (f.radius_miles ? ' · ' + f.radius_miles + ' mi' : ''), ' · equipment ', h('b', null, (f.equipment_types || []).join(', ') || '—'), ' — already saved from step 2.']), h('button', { type: 'button', class: 'cp-link', onClick: () => { st = 1; draw(true); } }, 'Edit')]),
      ]);
    }
    async function savePrefsStep() {
      const missing = [];
      if (!dpf.min_rpm || isNaN(Number(dpf.min_rpm)) || Number(dpf.min_rpm) <= 0) missing.push('minimum rate ($/mi)');
      // equipment is asked once, in step 2; dispatch prefs take the same list
      const eq = (f.equipment_types && f.equipment_types.length) ? f.equipment_types.slice() : String(dpf.preferred_equipment || '').split(',').map(x => x.trim()).filter(Boolean);
      const ln = String(dpf.preferred_lanes || '').split(',').map(x => x.trim()).filter(Boolean);
      if (!eq.length) missing.push('preferred equipment');
      if (!ln.length) missing.push('preferred lanes / regions');
      if (missing.length) throw new Error('Required: ' + missing.join(', ') + '.');
      if (!eq || !eq.length) { alert('Equipment type is REQUIRED \u2014 brokers match and offer loads by your equipment. Select at least one.'); return; }
      await setDispatchPrefs({ min_rpm: dpf.min_rpm, preferred_equipment: eq, preferred_lanes: ln,
        max_deadhead_miles: dpf.max_deadhead_miles || null, home_base: (f.home_base || dpf.home_base || '').trim() || null,
        haul_types: dpf.haul_types || [] });
    }
    async function saveBankStep() {
      const factoring = String(f.factoring_status || '') === 'yes';
      if (factoring && !String(f.factoring_company || '').trim()) throw new Error('Please enter your factoring company name.');
      const allBank = f.bank_name && f.account_title && f.account_number && f.routing_number;
      const someBank = f.bank_name || f.account_title || f.account_number || f.routing_number;
      if (factoring) {
        if (!String(f.fr_title || '').trim() || !String(f.fr_bank || '').trim()) throw new Error('Add your factor\u2019s remit-to payee name and bank \u2014 that is what every broker pays.');
        try {
          await carrierFactoringSet({ action: 'activate', factoring_company: f.factoring_company, noa_doc: f.noa_path || null, remit: { account_title: f.fr_title, bank_name: f.fr_bank, account_number: f.fr_account || null, routing_number: f.fr_routing || null, remittance_email: f.fr_email || null, payment_method: 'ACH', advance_pct: f.fr_advance || null, fee_pct: f.fr_fee || null, terms_days_broker: f.fr_days || '30' } });
          lbToast('Factoring filed \u2014 LoadBoot verifies your NOA (upload the letter at the Documents step, type: Notice of assignment). Brokers will pay your factor automatically.', 'action', '🏦 NOA filed');
        } catch (e9) { lbToast((e9 && e9.message) || 'Factoring setup failed \u2014 you can redo it any time in Finance.', 'urgent', 'Factoring'); }
      }
      if (factoring && !allBank) { if (someBank) lbToast('Bank details were incomplete, so they were skipped \u2014 factored loads pay via your factor either way. Tip: adding a full bank account lets direct-pay / quick-pay brokers and fee settlement use it. You can add it any time (here or in Account).', 'action', 'Bank skipped \u2014 optional for you'); return; }
      if (!factoring && !someBank) throw new Error('Add your bank account for payouts (or select factoring above).');
      if (!allBank) throw new Error('Please complete all bank fields.');
      const aba = String(f.routing_number).replace(/[\s-]/g, ''); // a typed "110 000 000" or "110-000-000" is still 9 digits
      if (!/^\d{9}$/.test(aba)) throw new Error('Routing number must be 9 digits (you typed ' + aba.replace(/\D/g, '').length + ').');
      if (!String(f.legal_owner_name || '').trim()) throw new Error('Add the legal owner name \u2014 the person or entity the IRS has on file. On your W-9 that is Line 1, and it is usually the owner rather than the company. We ask now so your W-9 is not rejected later.');
      try { await setLegalOwner(String(f.legal_owner_name).trim()); } catch (_) {}
      await setMyPaymentProfile({ bank_name: String(f.bank_name).trim(), account_title: String(f.account_title).trim(), account_number: String(f.account_number).trim(), routing_number: aba, payment_method: 'ach' });
      lbToast('Bank account added \u2014 one more document is now required: Bank Verification (voided check or bank letter). It has been added to your Documents checklist.', 'action', 'Bank verification required');
    }
    const host = h('div', { class: 'ob2' });
    // ---- Onboarding v2 (owner's ask, 10 Dec 2026): premium wizard, and ASK ONCE — every answer is written to each
    // place that needs it and a later step starts from the earlier answers. Native twin: mobile/src/screens/onboarding.tsx.
    const STEP_SUB = ['Type your MC or DOT — we pull your company details from FMCSA.', 'Tell us once. It fills your profile, your load matching and your truck posts.', 'Where the money goes after every delivered load.', 'Your dispatcher and the AI Pilot only send loads that fit these.', 'Upload once — reused in every broker packet.', 'One last look. Everything here is already saved.'];
    const STEP_ICON = ['shield', 'truck', 'wallet', 'nav', 'docs', 'check'];
    const HAUL = [['local', 'Local', 'up to 250 mi'], ['regional', 'Regional', '250–800 mi'], ['otr', 'OTR', '800+ mi']];
    const haulRadius = (ht) => (ht || []).indexOf('otr') >= 0 ? '' : (ht || []).indexOf('regional') >= 0 ? '800' : (ht || []).indexOf('local') >= 0 ? '250' : '';
    const RPM_QUICK = ['1.75', '2.00', '2.25', '2.50', '3.00'], DEADHEAD = ['50', '100', '150', '250'];
    const REGIONS = ['Texas', 'Southeast', 'Midwest', 'Northeast', 'Southwest', 'West Coast', 'All 48 states'];
    const AUTO = {};   // field -> where we filled it from; dropped the moment the carrier edits it
    const lbl = (label, key, ctl, sub) => {
      const tagHost = h('span');
      if (key && AUTO[key]) tagHost.appendChild(h('span', { class: 'ob2-auto' }, [icon('zap', 11), AUTO[key]]));
      if (key && ctl && ctl.addEventListener) { const off = () => { delete AUTO[key]; tagHost.innerHTML = ''; }; ctl.addEventListener('input', off); ctl.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('button')) off(); }); }
      return h('div', { class: 'ob2-fld' }, [h('div', { class: 'ob2-lbl' }, [h('span', null, label), tagHost]), sub ? h('div', { class: 'ob2-sub' }, sub) : null, ctl].filter(Boolean));
    };
    const inp = (label, key, ph, type, extra) => { const i = h('input', Object.assign({ class: 'cp-in', type: type || 'text', placeholder: ph || '', 'aria-label': label, value: f[key] == null ? '' : f[key] }, extra || {})); if (key === 'home_base') i.setAttribute('list', 'lb-uscities'); if (key === 'factoring_company' && String(f.factoring_status || '') === 'interested') i.setAttribute('list', 'lb-factors'); i.oninput = () => { f[key] = i.value; }; return i; };
    const fl = (label, key, ph, type, sub, extra) => lbl(label, key, inp(label, key, ph, type, extra), sub);
    const sec = (ic9, title, sub, kids) => h('section', { class: 'ob2-sec' }, [h('div', { class: 'ob2-sec-h' }, [h('span', { class: 'ob2-sec-ic' }, icon(ic9, 18)), h('div', null, [h('div', { class: 'ob2-sec-t' }, title), sub ? h('div', { class: 'ob2-sub' }, sub) : null].filter(Boolean))])].concat((kids || []).filter(Boolean)));
    // chips: [value, label, small line]; they repaint themselves, so a tap never redraws (or scrolls) the page
    const chips = (opts, isOn, onTap) => { const btns = []; const sync = () => btns.forEach((b, i) => { const on = !!isOn(opts[i][0]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const row = h('div', { class: 'ob2-chips' }, opts.map((o) => { const b = h('button', { type: 'button', class: 'cp-chip2' + (o[2] ? ' two' : ''), onClick: () => { onTap(o[0]); sync(); } }, o[2] ? [h('span', null, o[1]), h('small', null, o[2])] : o[1]); btns.push(b); return b; }));
      sync(); row.__sync = sync; return row; };
    const choices = (opts, cur, set) => { const btns = []; const sync = () => btns.forEach((b, i) => { const on = cur() === opts[i][0]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
      const g = h('div', { class: 'ob2-choices', role: 'radiogroup' }, opts.map((o) => { const b = h('button', { type: 'button', class: 'ob2-choice', role: 'radio', onClick: () => { set(o[0]); sync(); } }, [h('span', { class: 'ob2-choice-ic' }, icon(o[1], 18)), h('span', { class: 'ob2-choice-b' }, [h('b', null, o[2]), h('small', null, o[3])]), h('span', { class: 'ob2-radio' }, icon('check', 13))]); btns.push(b); return b; }));
      sync(); return g; };
    const titleCase = (t) => String(t).toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
    const cityFromAddress = (addr) => { const m = String(addr || '').match(/([A-Za-z .'-]+),\s*([A-Za-z]{2})\s*\d{5}(-\d{4})?\s*$/); if (!m) return ''; const c = m[1].split(',').pop().trim(); return c ? titleCase(c) + ', ' + m[2].toUpperCase() : ''; };
    // what an FMCSA answer fills in (never over something already typed, except the legal name and the dockets)
    const applyFmcsa = (dd) => { const cr = (dd && (dd.carrier || dd.result)) || dd || {}; const tag = (k) => { AUTO[k] = 'From FMCSA'; };
      const nm = cr.legalName || cr.legal_name || cr.dbaName || cr.name; if (nm) { f.company = nm; tag('company'); }
      if (cr.phone && !String(f.phone || '').trim()) { f.phone = String(cr.phone); tag('phone'); }
      if (cr.mcNumber) f.mc = String(cr.mcNumber).replace(/\D/g, ''); if (cr.dotNumber) f.dot = String(cr.dotNumber);
      const city = cityFromAddress(cr.physicalAddress); if (city && !String(f.home_base || '').trim()) { f.home_base = city; tag('home_base'); }
      const pu = Number(cr.powerUnits); if (pu > 0 && !String(f.truck_count || '').trim()) { f.truck_count = String(pu); tag('truck_count'); } };
    // one step's answers start the next: WhatsApp = phone, account title = company
    const carryForward = () => { const tag = (k) => { AUTO[k] = 'From your earlier answers'; };
      if (!String(f.whatsapp || '').trim() && String(f.phone || '').trim()) { f.whatsapp = String(f.phone).trim(); tag('whatsapp'); }
      if (!String(f.account_title || '').trim() && String(f.company || '').trim()) { f.account_title = String(f.company).trim(); tag('account_title'); } };
    // step 2's answers -> the dispatch match profile, so the dashboard's match card does not ask them again
    const syncMatching = async () => { const soft = (pr) => pr.catch(() => {});
      const hb = { home_base: String(f.home_base || '').trim() }; if (f.radius_miles && Number(f.radius_miles) > 0) hb.operating_radius_miles = Number(f.radius_miles);
      await soft(prefsSaveSection('home_base', hb));
      if ((f.equipment_types || []).length) await soft(prefsSaveSection('equipment', { preferred_equipment: f.equipment_types }));
      if (f.weekend_ok === true || f.weekend_ok === false) await soft(prefsSaveSection('weekends', { weekend_ok: f.weekend_ok })); };
    if (!document.getElementById('lb-uscities')) document.body.appendChild(h('datalist', { id: 'lb-uscities', html: US_CITIES.map((c) => '<option value="' + c + '"></option>').join('') }));
    const FACTORS = ['RTS Financial', 'Triumph Business Capital', 'OTR Solutions', 'Apex Capital', 'TAFS (Transport Alliance Funding)', 'eCapital Freight Factoring', 'Riviera Finance', 'TCI Business Capital', 'Porter Freight Funding', 'Thunder Funding', 'Phoenix Capital Group', 'Compass Funding Solutions', 'Great Plains Transportation Services', 'England Carrier Services', 'Love\u2019s Financial', 'WEX Fleet One Factoring', 'Bobtail', 'Denim', 'CoreFund Capital', 'Steelhead Finance', 'Saint John Capital', 'FreightWaves Ratings partner \u2014 other'];
    if (!document.getElementById('lb-factors')) document.body.appendChild(h('datalist', { id: 'lb-factors', html: FACTORS.map((c) => '<option value="' + c + '"></option>').join('') }));
    function save() {
      return pocketSaveProfile({ company: f.company, contactName: f.contact_name, phone: f.phone, mc: f.mc, dot: f.dot, homeBase: f.home_base, radiusMiles: f.radius_miles ? Number(f.radius_miles) : null, equipmentTypes: (f.equipment_types && f.equipment_types.length) ? f.equipment_types : null, truckCount: f.truck_count, ownerDrives: f.owner_drives || null, hazmat: !!f.hazmat, weekendOk: (f.weekend_ok === true || f.weekend_ok === false) ? f.weekend_ok : null, minRpm: (Number(dpf.min_rpm) > 0 ? Number(dpf.min_rpm) : null), maxDeadhead: (Number(dpf.max_deadhead_miles) > 0 ? Number(dpf.max_deadhead_miles) : null), factoringStatus: f.factoring_status, factoringCompany: f.factoring_company, contactMethod: f.contact_method, whatsapp: f.whatsapp });
    }
    function docStep() {
      const types = [['w9', 'W-9'], ['authority', 'Operating authority'], ['insurance', 'Insurance / COI'], ['mcs150', 'MCS-150 (Biennial Update)'], ['safety', 'FMCSA Safety Rating'], ['noa', 'Notice of assignment (factoring)'], ['agreement', 'Signed agreement']].concat(f.hazmat ? [['hazmat_reg', 'PHMSA Hazmat Registration'], ['hazmat_h', 'CDL Hazmat (H) Endorsement'], ['hazmat_coi', 'Hazmat Insurance COI']] : []).concat([['bank_check', 'Bank verification (voided check / letter)'], ['other', 'Other']]);
      const typeSel = h('select', { class: 'cp-in' }, types.map(([v, l]) => h('option', { value: v, selected: v === 'insurance' ? 'selected' : null }, l)));
      const fileIn = h('input', { class: 'cp-in', type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx' });
      const msg = h('div', { class: 'cp-err' });
      let autoUp = false;
      const guideHostW = h('div');
      const trustHostW = h('div');
      const renderGuideW = () => { guideHostW.innerHTML = ''; const g9 = lbDocGuideCard(typeSel.value); if (g9) guideHostW.appendChild(g9); mountDocTrust(trustHostW, typeSel.value); };
      typeSel.onchange = renderGuideW; renderGuideW();
      const reqHost = h('div');
      const hazHost = h('div');
      const loadReqs = async () => { try { const c = await pocketCompliance(); const rs = ((c && c.requirements) || []).slice().sort((a, b) => (b.mandatory ? 1 : 0) - (a.mandatory ? 1 : 0));   // bl_ob_0532b — required first, optional last
        const optHelp = (r) => (/mcs-?150/i.test(String(r.requirement_key || r.doc_type || r.name || '')) ? 'Optional \u2014 your latest MCS-150 (biennial update). Not required to get loads.' : 'Optional \u2014 not required to get loads.');
        mount(reqHost, h('div', { style: 'margin-bottom:10px', 'data-lb': 'doc-checklist' }, [h('div', { class: 'cp-row-t', style: 'margin-bottom:4px' }, 'Documents checklist'), h('div', { class: 'cp-row-s', style: 'margin-bottom:6px' }, 'Required ones first. Optional items are marked \u201cOptional\u201d and never hold up your approval.'), ...rs.map((r) => { const st = String(r.status || 'missing').toLowerCase(); const okd = st === 'valid'; const rev = st === 'pending' || st === 'in_review' || st === 'review' || st === 'submitted'; const bad = st === 'rejected' || st === 'expired'; const col = okd ? 'var(--lbc-x-ok,#34d399)' : rev ? 'var(--lbc-x-link,#3b9dff)' : (bad && r.mandatory) ? 'var(--lbc-x-danger,#f87171)' : r.mandatory ? 'var(--lbc-x-danger,#f87171)' : 'var(--lbc-x-ink3,#94a3b8)';
          let dt0 = r.doc_type || (/w-?9/i.test(r.name || '') ? 'w9' : /agreement/i.test(r.name || '') ? 'agreement' : ''); if (/agreement/i.test(dt0)) dt0 = 'agreement'; if (/^w-?9$/i.test(dt0)) dt0 = 'w9';
          const goUp = () => {
            if (dt0 === 'w9') { w9Btn.click(); return; }
            if (dt0 === 'agreement') { agrBtn.click(); return; }
            if (dt0) { try { typeSel.value = dt0; if (typeSel.value !== dt0) typeSel.value = 'other'; } catch (_) {} }
            try { renderGuideW(); } catch (_) {}
            // A rejected document is not a re-upload, it is a fix. Throwing the file picker
            // open on top of the requirements card is how a carrier sends the same wrong
            // certificate twice — so here we show him the checklist first and let him choose
            // the moment he is actually ready.
            if (bad) {
              try { guideHostW.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
              lbToast('Read the checklist above first \u2014 it lists exactly what this document has to show. Pick your file when you have the corrected one.', 'action', 'Before you re-upload');
              return;
            }
            autoUp = true; fileIn.click();
          };
          const act = okd ? h('div', { style: 'display:flex;gap:8px;align-items:center' }, [h('span', { class: 'cp-pill green' }, 'Approved'), h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin:0', onClick: () => { if (!confirm('Replace \u201C' + r.name + '\u201D?\n\n' + (r.mandatory ? 'This is a required document. The new file goes back to In review and new bookings pause until it is approved \u2014 loads you have already booked are not affected.' : 'The new file goes back to In review. Your booking stays open.') + '\n\nContinue?')) return; goUp(); } }, dt0 === 'w9' ? 'Redo W-9' : dt0 === 'agreement' ? 'Re-sign' : 'Update')])
            : rev ? h('div', { style: 'display:flex;gap:8px;align-items:center' }, [h('span', { class: 'cp-pill blue' }, 'Uploaded \u2713 In review'), h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin:0', onClick: goUp }, dt0 === 'w9' ? 'Redo W-9' : dt0 === 'agreement' ? 'Re-sign' : 'Change')].filter(Boolean))
            : h('button', { class: 'cp-btn cp-btn-sm', style: 'margin:0' + (bad ? ';background:linear-gradient(135deg,#dc2626,#f87171)' : ''), onClick: goUp }, bad ? (dt0 === 'w9' ? 'Redo W-9' : dt0 === 'agreement' ? 'Re-sign' : 'Upload the corrected one') : dt0 === 'w9' ? 'Start W-9' : dt0 === 'agreement' ? 'Sign' : 'Upload');
          // deep-link anchor: #documents/w9, /agreement, /insurance, /authority, /bank land on THIS row.
          try { const _b9 = (act && act.tagName === 'BUTTON') ? act : (act && act.querySelector ? act.querySelector('button') : null); const _k9 = r.doc_type || dt0; if (_b9 && _k9) _b9.setAttribute('data-lb', 'docbtn-' + _k9); } catch (_) {}
          const why = bad && r.note ? h('div', { style: 'margin-top:6px;border-radius:10px;padding:9px 12px;background:rgba(239,68,68,.09);border:1px solid rgba(239,68,68,.28)' }, [h('div', { style: 'font-size:.68rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--lbc-x-danger,#f87171);margin-bottom:3px' }, 'Why it was ' + (st === 'expired' ? 'expired' : 'rejected') + (r.reviewed_at ? ' \u00b7 ' + new Date(r.reviewed_at).toLocaleDateString() : '')), h('div', { class: 'cp-row-s', style: 'color:var(--lbc-x-danger,#fca5a5);white-space:pre-wrap' }, r.note)]) : null;
          const row9 = h('div', { class: 'cp-row', 'data-lb': (r.doc_type || dt0) ? 'doc-' + (r.doc_type || dt0) : null, style: 'border-left:3px solid ' + col + ';padding-left:10px' }, [h('div', { style: 'min-width:0;flex:1' }, [h('div', { class: 'cp-row-t', style: 'font-size:.88rem' }, r.name), h('div', { class: 'cp-row-s' }, okd ? 'Approved \u2713' + (r.mandatory ? '' : ' \u00b7 Optional') : rev ? 'Submitted \u00b7 in review' : bad ? (st === 'expired' ? '\u2715 Expired \u2014 send a current one' : '\u2715 Rejected \u2014 fix it and re-upload') + (r.mandatory ? '' : ' (optional)') : (r.mandatory ? 'Required \u2014 not on file' : optHelp(r))), why].filter(Boolean)), act]);
          // The holder block rides with the row while the item is still open — not once it is
          // approved or already in review, where it would only be noise.
          const isCoi9 = (r.doc_type === 'insurance' || r.doc_type === 'hazmat_coi' || /certificate of insurance/i.test(r.name || ''));
          return (isCoi9 && !okd && !rev) ? h('div', null, [row9, lbCoiHolderBlock(ov && ov.carrier)]) : row9; })]));
        const hazLeft = rs.filter((r) => /hazmat|phmsa/i.test(r.name || '') && ['missing', 'expired', 'rejected'].indexOf(String(r.status || 'missing').toLowerCase()) >= 0);
        mount(hazHost, (f.hazmat && hazLeft.length) ? h('div', { class: 'cp-ann warning', style: 'margin:8px 0' }, [h('div', { class: 'cp-ann-t' }, 'Hazmat \u2014 ' + hazLeft.length + ' document(s) still needed'), h('div', { class: 'cp-ann-b' }, hazLeft.map((r) => r.name).join(' \u00b7 ') + ' \u2014 mandatory before hazmat loads can be booked.')]) : h('span'));
      } catch (_) {} }; loadReqs();
      const list = h('div'); const refresh = async () => { try { const ds = await carrierListDocuments(); mount(list, (ds && ds.length) ? h('div', null, ds.map(d => h('div', { class: 'cp-row' }, [h('div', { style: 'min-width:0;flex:1' }, [h('div', { class: 'cp-row-t' }, d.file_name), h('div', { class: 'cp-row-s' }, (d.type || 'document') + ' \u00b7 uploaded')]), h('div', { style: 'display:flex;gap:8px;align-items:center' }, [pill(d.status || 'pending'), (String(d.status || 'pending').toLowerCase() === 'pending' ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin:0', onClick: () => { try { typeSel.value = d.type || 'other'; } catch (_) {} autoUp = true; fileIn.click(); } }, 'Change') : null)].filter(Boolean))]))) : h('div', { class: 'cp-muted' }, 'No documents yet.')); } catch (_) {} };
      const up = h('button', { class: 'cp-btn cp-btn-sm', onClick: async () => { const file = fileIn.files && fileIn.files[0]; msg.textContent = ''; msg.className = 'cp-err'; if (!file) { msg.textContent = 'Choose a file.'; return; } { const rule = docFmt(typeSel.value); const ex = extOf(file); if (rule.exts.indexOf(ex) < 0) { const _m = 'This document must be ' + (rule.exts.length === 1 ? rule.exts[0].toUpperCase() : rule.exts.map((e) => e.toUpperCase()).join('/')) + ' \u2014 ' + rule.label + '.'; msg.textContent = _m; lbToast(_m, 'urgent', 'Wrong file format'); fileIn.value = ''; return; } } up.disabled = true; up.textContent = '🤖 Checking…';
        const pv9 = await lbCheckUpload(file, typeSel);
        if (pv9 === false) { up.disabled = false; up.textContent = 'Upload'; fileIn.value = ''; msg.className = 'cp-err ok'; msg.textContent = 'Nothing submitted — fix it first, then upload the corrected file.'; return; }
        up.textContent = 'Uploading…'; try { const m = await uploadDocument(file, typeSel.value); await carrierUploadDocument({ type: typeSel.value, fileName: m.fileName, filePath: m.path, aiVerdict: pv9 }); fileIn.value = ''; msg.className = 'cp-err ok'; msg.textContent = '✓ Uploaded.'; lbToast('Document uploaded \u2014 sent for review. The checklist above now shows \u201cIn review\u201d.', 'success', 'Uploaded \u2713'); await refresh(); try { loadReqs(); } catch (_) {} } catch (e) { const _um = (e && e.message) || 'Upload failed.'; msg.className = 'cp-err'; msg.textContent = _um; lbToast(_um, 'urgent', 'Upload failed'); } up.disabled = false; up.textContent = 'Upload'; } }, 'Upload');
      fileIn.addEventListener('change', () => { if (autoUp && fileIn.files && fileIn.files[0]) { autoUp = false; up.click(); } });
      refresh();
      const w9Btn = h('button', { class: 'cp-btn cp-btn-sm', onClick: () => import('./w9-form.js').then((m) => m.openW9Wizard({ openModal: openModal, toast: (msg) => lbToast(msg, 'success', 'W-9') }, { carrier: f.company }, () => { refresh(); try { loadReqs(); } catch (_) {} })) }, 'Complete W-9 in-app');
      const agrBtn = h('button', { class: 'cp-btn cp-btn-sm', onClick: () => import('./dispatch-agreement.js').then((m) => m.openSignModal({ openModal: openModal, toast: (msg) => lbToast(msg, 'success', 'Agreement') }, { carrier: f.company }, () => { refresh(); try { loadReqs(); } catch (_) {} })) }, 'Sign dispatch agreement');
      return h('div', null, [reqHost, h('p', { class: 'cp-row-s' }, 'W-9 and the Dispatch Agreement are the only two you complete right here (tap Start W-9 / Sign \u2014 no file needed for these two). Every other document \u2014 insurance, authority, certificates \u2014 is a file upload from the checklist above, and agent-issued ones must be original PDFs.'), hazHost, h('p', { class: 'cp-row-s' }, 'Manual upload \u2014 pick the document type, then the file (up to 25 MB). Agent-issued documents must be the original PDF; photos are OK where noted.'), typeSel, guideHostW, trustHostW, h('div', { class: 'cp-inlineform', 'data-lb': 'doc-upload' }, [fileIn, up, msg]), h('div', { style: 'margin-top:10px' }, list)]);
    }
    function reviewStep() {
      const card = (ic9, title, n, rows, kids) => h('section', { class: 'ob2-sec ob2-rev' }, [h('div', { class: 'ob2-sec-h' }, [h('span', { class: 'ob2-sec-ic' }, icon(ic9, 16)), h('div', { class: 'ob2-sec-t', style: 'flex:1' }, title), n != null ? h('button', { type: 'button', class: 'cp-link', 'aria-label': 'Edit ' + title, onClick: () => { st = n; draw(true); } }, 'Edit') : null].filter(Boolean))].concat((rows || []).map((r) => h('div', { class: 'ob2-kv' }, [h('span', null, r[0]), h('b', { class: r[1] ? '' : 'miss' }, r[1] || 'Missing')])), kids || []));
      const fs = String(f.factoring_status || '');
      const readyHost = h('div');
      const need = (ok, title, sub, cta, fn9) => h('div', { class: 'ob2-need' }, [h('span', { class: 'ob2-need-ic' + (ok ? ' ok' : '') }, icon(ok ? 'check' : 'alert', 13)), h('div', { style: 'flex:1;min-width:0' }, [h('div', { class: 'ob2-need-t' }, title), h('div', { class: 'ob2-sub' }, sub)]), ok ? null : h('button', { type: 'button', class: 'cp-btn cp-btn-sm', style: 'margin:0', onClick: fn9 }, cta)].filter(Boolean));
      const openFleet = (k, row) => { try { window.__lbFleetPrefill = { k: k, row: row }; sessionStorage.setItem('lb:onb:jump', '5'); } catch (_) {} location.hash = '#fleet/add-' + k; };
      (async () => {
        let trucks = [], drivers = []; try { [trucks, drivers] = await Promise.all([pocketTrucks().catch(() => []), pocketDrivers().catch(() => [])]); } catch (_) {}
        const today = new Date().toISOString().slice(0, 10); const live = (r) => String(r.status || 'active') !== 'inactive';
        const truck = (trucks || []).find(live); const driver = (drivers || []).find((r) => live(r) && String(r.license_exp || '') > today && String(r.medical_exp || '') > today);
        const mand = ((_obComp && _obComp.requirements) || []).filter((r) => r.mandatory); const sent = mand.filter((r) => ['missing', 'expired', 'rejected'].indexOf(String(r.status || 'missing').toLowerCase()) < 0).length;
        const hb = String(f.home_base || '').split(',').map((x) => x.trim());
        mount(readyHost, [
          need(!!truck, truck ? 'Truck ' + (truck.unit_no || '') + ' on file' : 'Add your first truck', truck ? [truck.equipment, truck.vin].filter(Boolean).join(' · ') : 'Unit number, VIN and payload — equipment and home base are filled in.', 'Add truck', () => openFleet('truck', { equipment: (f.equipment_types || [])[0] || '', domicile_city: hb[0] || '', domicile_state: (hb[1] || '').slice(0, 2).toUpperCase(), max_radius_miles: f.radius_miles || '', min_rpm: dpf.min_rpm || '', hazmat_placarded: !!f.hazmat })),
          need(!!driver, driver ? 'Driver ' + (driver.name || '') + ' on file' : 'Add your first driver', driver ? 'Licence and medical card are current' : f.owner_drives === 'employed' ? 'Name, licence expiry and medical card expiry.' : 'Your name and phone are filled in — add licence and medical card expiry.', 'Add driver', () => openFleet('driver', f.owner_drives === 'employed' ? null : { name: f.contact_name, phone: f.phone })),
          mand.length ? need(sent === mand.length, 'Required documents', sent + ' of ' + mand.length + ' sent', 'Open', () => { st = 4; draw(true); }) : null,
        ].filter(Boolean));
      })();
      return h('div', null, [
        card('truck', 'Ready to dispatch', null, [], [h('p', { class: 'ob2-sub', style: 'margin:0 0 6px' }, 'A truck and a legal driver must be on file before we can offer you loads. The forms open already filled from your answers.'), readyHost]),
        card('building', 'Company & authority', 0, [['Company', f.company], ['Contact', [f.contact_name, f.phone].filter(Boolean).join(' · ')], ['MC / DOT', (f.mc || '—') + ' / ' + (f.dot || '—')]]),
        card('pin', 'Operation & equipment', 1, [['Home base', (f.home_base || '') + (f.home_base && f.radius_miles ? ' · ' + f.radius_miles + ' mi' : '')], ['How far', (dpf.haul_types || []).map((k) => ({ local: 'Local', regional: 'Regional', otr: 'OTR' })[k] || k).join(', ') || (f.radius_miles ? f.radius_miles + ' mi' : '')], ['Equipment', (f.equipment_types || []).join(', ')], ['Trucks', f.truck_count], ['Who drives', ({ owner: 'I drive', employed: 'My drivers', both: 'Both' })[f.owner_drives] || 'Not answered']]),
        card('wallet', 'Factoring & payment', 2, [['Factoring', [fs === 'yes' ? 'Yes' : fs === 'no' ? 'No — direct pay' : fs === 'interested' ? 'Wants a recommendation' : '', f.factoring_company].filter(Boolean).join(' · ')], ['Payout', fs === 'yes' ? ('Via ' + (f.factoring_company || 'factor') + (f.fr_title ? ' — remit-to ' + f.fr_title : '') + (f.fr_days ? ' · broker pays in ' + f.fr_days + 'd' : '')) : (f.bank_name ? (f.bank_name + ' ····' + String(f.account_number || '').slice(-4)) : 'Not entered in this visit')]]),
        card('nav', 'Dispatch preferences', 3, [['Rate floor', dpf.min_rpm ? '$' + dpf.min_rpm + ' / mile' : ''], ['Lanes', dpf.preferred_lanes], ['Max deadhead', dpf.max_deadhead_miles ? dpf.max_deadhead_miles + ' mi' : '']]),
      ]);
    }
    function doneCard() { return [h('div', { class: 'cp-card cp-wiz-done' }, [h('div', { class: 'ob2-donemark' }, icon('check', 34)), h('h3', null, 'Submitted for review'), h('p', { class: 'cp-row-s' }, 'Thanks! Our team is reviewing your onboarding. You’ll get a notification when it’s approved.'), h('button', { class: 'cp-btn cp-btn-sm', onClick: () => go('dashboard') }, 'Back to dashboard')])]; }
    function draw(top) {
      const pct = lbOnboardingPct(f, _obComp).pct;
      // a redraw inside a step (FMCSA answer, factoring choice) keeps the page where it was; a step change starts at the top
      const _sc = content.scrollTop, _wy = window.scrollY;
      let body;
      if (st === 0) {
        const vmsg = h('div', { class: 'cp-err' });
        const g = (k) => { if (!fmcsaRes) return null; const cc = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()); for (const src of [fmcsaRes, fmcsaRes.result, fmcsaRes.carrier]) { if (src && src[k] != null) return src[k]; if (src && src[cc] != null) return src[cc]; } return null; };
        const scr = fmcsaRes && fmcsaRes.__screen; const ann = scr && (scr.block || scr.flag) ? scr : null; const answered = !!(fmcsaRes && (fmcsaRes.carrier || fmcsaRes.result)); const ok = answered && !ann;
        const filled = Object.keys(AUTO).filter((k) => AUTO[k] === 'From FMCSA').map((k) => ({ company: 'company name', phone: 'phone', home_base: 'home base', truck_count: 'number of trucks' })[k]).filter(Boolean);
        const resCard = answered ? h('div', { class: 'ob2-fm' + (ok ? ' ok' : '') }, [
          h('div', { class: 'ob2-fm-h' }, [h('span', { class: 'ob2-need-ic' + (ok ? ' ok' : '') }, icon(ok ? 'check' : 'alert', 14)), h('b', null, ok ? 'Verified with FMCSA' : 'FMCSA answered — please read')]),
          h('div', { class: 'ob2-kv' }, [h('span', null, 'Legal name'), h('b', null, String(g('legal_name') || g('name') || f.company || '—'))]),
          h('div', { class: 'ob2-kv' }, [h('span', null, 'Authority'), h('b', null, String(g('authority_status') || g('authority') || g('operating_status') || g('allowed_to_operate') || 'checked'))]),
          h('div', { class: 'ob2-kv' }, [h('span', null, 'Safety rating'), h('b', null, String(g('safety_rating') || 'none'))]),
          ann ? h('div', { class: 'cp-ann ' + (ann.block ? 'emergency' : 'warning'), style: 'margin-top:8px' }, [h('div', { class: 'cp-ann-t' }, ann.title), h('div', { class: 'cp-ann-b' }, ann.msg)]) : null,
          filled.length ? h('div', { class: 'ob2-sub', style: 'margin-top:8px' }, 'Filled in for you: ' + filled.join(' · ') + '. Change anything that is not right.') : null,
        ].filter(Boolean)) : null;
        const vbtn = h('button', { type: 'button', class: 'cp-btn' + (fmcsaRes ? ' ghost' : ''), style: 'width:100%;margin:0', onClick: async (ev) => { const _vb = ev.currentTarget; const _lab = _vb.textContent;
          const mc = String(f.mc || '').trim(), dot = String(f.dot || '').trim();
          if (!mc && !dot) { vmsg.className = 'cp-err'; vmsg.textContent = 'Enter your MC or DOT number first.'; return; }
          _vb.disabled = true; _vb.textContent = 'Verifying with FMCSA…';
          try { let dd; try { dd = await fmcsaVerify({ mc: mc || null, dot: dot || null }); } catch (e1) { if (/not responding|taking too long|Could not reach/i.test((e1 && e1.message) || '')) { _vb.textContent = 'FMCSA slow — retrying…'; await new Promise((r) => setTimeout(r, 1500)); dd = await fmcsaVerify({ mc: mc || null, dot: dot || null }); } else { throw e1; } } fmcsaRes = dd || {}; applyFmcsa(fmcsaRes);
            fmcsaRes.__screen = lbFmcsaScreen(fmcsaRes);
            fmcsaRes.__disq = !!fmcsaRes.__screen.block;
            if (fmcsaRes.__screen.block || fmcsaRes.__screen.flag) lbToast(fmcsaRes.__screen.msg, fmcsaRes.__screen.block ? 'urgent' : 'action', fmcsaRes.__screen.title);
            draw(); }
          catch (e) { _vb.disabled = false; _vb.textContent = _lab; vmsg.className = 'cp-err'; vmsg.textContent = (e && e.message) || 'FMCSA verification failed — you can still continue and upload your authority letter.'; }
        } }, fmcsaRes ? 'Check again' : 'Verify with FMCSA');
        body = h('div', null, [
          sec('shield', 'Your authority', 'One number is enough — we check it live with FMCSA. Nothing to upload here.', [
            h('div', { class: 'ob2-two' }, [fl('MC number', 'mc', '6–8 digits', 'text', null, { inputmode: 'numeric' }), fl('USDOT number', 'dot', 'e.g. 1234567', 'text', null, { inputmode: 'numeric' })]),
            h('div', { class: 'ob2-sub' }, 'MC can be 6, 7 or 8 digits — enter it exactly as FMCSA shows it, without the “MC” prefix.'),
            vbtn, vmsg, resCard]),
          sec('building', 'Company & contact', 'Who we are dispatching for, and who we call.', [
            fl('Company / carrier name', 'company', 'Filled from FMCSA when you verify'),
            fl('Your name', 'contact_name', 'First and last name', 'text', null, { autocomplete: 'name' }),
            fl('Phone', 'phone', '(555) 123-4567', 'tel', 'Your dispatcher calls this number about loads.', { autocomplete: 'tel' })]),
        ]);
      }
      else if (st === 1) {
        // 10 Dec 2026 (owner: "koi cheez do dafa to nahi poochi ja rahi"): the radius chips here and "How do you run?" in
        // step 4 asked the same thing twice. Now ONE question: Local / Regional / OTR (the carrier's own words - the 6 Sep
        // rule "ask how they run, do not infer it" still holds) and the search radius follows from it, unless the carrier
        // types exact miles. Native twin: Step1 in mobile/src/screens/onboarding.tsx.
        if (!Array.isArray(dpf.haul_types)) dpf.haul_types = [];
        let custom = !!String(f.radius_miles || '') && String(f.radius_miles) !== haulRadius(dpf.haul_types);
        const radIn = inp('Exact radius (miles)', 'radius_miles', 'Miles from home, e.g. 300', 'number', { inputmode: 'numeric', style: custom ? '' : 'display:none' });
        const radChips = chips(HAUL.concat([['exact', 'Exact', 'type miles']]), (v) => v === 'exact' ? custom : dpf.haul_types.indexOf(v) >= 0, (v) => {
          if (v === 'exact') { custom = !custom; radIn.style.display = custom ? '' : 'none'; if (custom) { try { radIn.focus(); } catch (_) {} } else { f.radius_miles = haulRadius(dpf.haul_types); radIn.value = f.radius_miles; } return; }
          const i9 = dpf.haul_types.indexOf(v); if (i9 >= 0) dpf.haul_types.splice(i9, 1); else dpf.haul_types.push(v);
          if (!custom) { f.radius_miles = haulRadius(dpf.haul_types); radIn.value = f.radius_miles; } });
        const cnt = h('b', { class: 'ob2-count-n', 'aria-live': 'polite' });
        const paint = () => { const n = Math.max(0, Number(f.truck_count) || 0); cnt.textContent = n || '—'; };
        const step = (d9) => { const n = Math.max(0, Number(f.truck_count) || 0); f.truck_count = String(Math.max(1, n + d9)); paint(); };
        const counter = h('div', { class: 'ob2-count' }, [h('button', { type: 'button', 'aria-label': 'One less', onClick: () => step(-1) }, '−'), cnt, h('button', { type: 'button', 'aria-label': 'One more', onClick: () => step(1) }, '+')]); paint();
        const yn = (key, onYes) => chips([[true, 'Yes'], [false, 'No']], (v) => f[key] === v, (v) => { if (key === 'weekend_ok') f[key] = (f[key] === v ? null : v); else { const was = f[key]; f[key] = v; if (v && !was && onYes) onYes(); } });
        body = h('div', null, [
          sec('pin', 'Home base & reach', 'Where your truck starts, and how far you run from there.', [
            fl('Home base (city, ST)', 'home_base', 'Dallas, TX'),
            lbl('How far do you run?', null, h('div', { class: 'ob2-stack' }, [radChips, radIn]), 'Pick every one that fits — we search loads inside this range first.')]),
          sec('truck', 'Your trucks', 'Brokers match and offer loads by equipment.', [
            lbl('Number of trucks', 'truck_count', counter),
            lbl('Equipment types', null, chips(EQUIP.map((e) => [e, e]), (v) => (f.equipment_types || []).indexOf(v) >= 0, (v) => { const s9 = new Set(f.equipment_types || []); if (s9.has(v)) s9.delete(v); else s9.add(v); f.equipment_types = [...s9]; }), 'Pick every type you run.')]),
          sec('user', 'Who drives?', 'It decides which loads suit you, and whose licence we need.', [
            choices([['owner', 'user', 'I drive', 'Owner-operator — you drive your own truck'], ['employed', 'users', 'My drivers do', 'Fleet owner — hired drivers run the trucks'], ['both', 'handshake', 'Both', 'You drive, and you have drivers too']], () => f.owner_drives, (v) => { f.owner_drives = v; })]),
          sec('clock', 'Schedule & special freight', null, [
            // bl_pref_0533 — a yes/no the carrier has not answered stays UNANSWERED (null); tapping the chosen answer again clears it
            lbl('Available weekends?', null, yn('weekend_ok'), 'Saturday pickups / Sunday deliveries'),
            lbl('Do you haul hazmat?', null, yn('hazmat', () => lbToast('You will need 3 documents at the Documents step: PHMSA Hazmat Registration · Driver CDL Hazmat (H) Endorsement · Hazmat Liability Insurance COI. Hazmat loads unlock after the Command Center approves all three.', 'action', 'Hazmat — 3 documents required')), 'Yes adds 3 documents: PHMSA registration, CDL (H) endorsement, hazmat COI.')]),
        ]);
      }
      else if (st === 2) {
        const fs = String(f.factoring_status || '');
        body = h('div', null, [
          sec('wallet', 'How do you get paid?', 'We don’t manage your factoring — we only need to know where money flows, so your paperwork and your dispatch fee go the right way.', [
            choices([['yes', 'bank', 'I use factoring', 'Brokers pay my factoring company'], ['no', 'wallet', 'No factoring — pay me direct', 'Brokers pay my own bank account'], ['interested', 'star', 'Recommend me a factoring partner', 'We send you 2–3 trusted options']], () => String(f.factoring_status || ''), (v) => { f.factoring_status = v; draw(); }),
            fs === 'interested' ? h('div', { class: 'cp-ann' }, [h('div', { class: 'cp-ann-t' }, 'We’ll connect you ✓'), h('div', { class: 'cp-ann-b' }, 'After you submit, our team reaches out with 2–3 recommended factoring partners — you sign with them directly. Until your factoring is live, add your bank below so settlements can reach you.')]) : null,
            (fs === 'yes' || fs === 'interested') ? fl(fs === 'interested' ? 'Pick a recommended factoring partner' : 'Factoring company', 'factoring_company', fs === 'interested' ? 'Tap to see our recommended list' : 'Your factoring company’s name') : null]),
          (fs === 'yes' ? h('div', { class: 'ob2-remit' }, [
            h('div', { class: 'cp-row-t', style: 'margin-bottom:2px' }, [icon('bank',15),' Your factor’s REMIT-TO — exactly what brokers need to pay them']),
            h('div', { class: 'cp-row-s', style: 'margin-bottom:8px;line-height:1.6' }, 'Copy these from your factoring company’s NOA / remittance sheet. Once verified, every broker automatically sees THESE details (never your bank) on the pay panel of every load, with the NOA warning.'),
            fl('Remit-to payee name *', 'fr_title', 'exactly as the factor wrote it'),
            fl('Factor’s bank *', 'fr_bank', ''),
            fl('Factor account #', 'fr_account', '', 'text', null, { inputmode: 'numeric' }),
            fl('Factor routing (ACH)', 'fr_routing', '', 'text', null, { inputmode: 'numeric' }),
            fl('Factor remittance email', 'fr_email', 'payments@factor.com', 'email'),
            fl('Advance % they pay you', 'fr_advance', 'e.g. 95', 'text', null, { inputmode: 'decimal' }),
            fl('Factor fee %', 'fr_fee', 'e.g. 3', 'text', null, { inputmode: 'decimal' }),
            fl('Days the broker gets to pay the factor', 'fr_days', '30', 'text', null, { inputmode: 'numeric' }),
            (() => {
              const fIn9 = h('input', { type: 'file', accept: '.pdf', style: 'font-size:.85rem' });
              const st9 = h('span', { class: 'cp-row-s' }, f.noa_uploaded ? '✓ NOA letter attached' : '');
              const up9 = h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async (ev9) => { const b9 = ev9.currentTarget;
                const f9 = fIn9.files && fIn9.files[0]; if (!f9) { st9.textContent = 'Choose the factor’s NOA PDF first.'; st9.style.color = 'var(--lbc-x-danger,#f87171)'; return; }
                b9.disabled = true; b9.textContent = '🤖 Checking…';
                const pv9 = await lbCheckUpload(f9, 'noa');
                if (pv9 === false) { b9.disabled = false; b9.textContent = 'Upload NOA'; st9.style.color = 'var(--lbc-x-ink3,#94a3b8)'; st9.textContent = 'Nothing submitted — attach the corrected NOA when ready.'; return; }
                b9.textContent = 'Uploading…';
                try { const m9 = await uploadDocument(f9, 'noa'); await carrierUploadDocument({ type: 'noa', fileName: m9.fileName, filePath: m9.path, aiVerdict: pv9 }); f.noa_uploaded = true; f.noa_path = m9.path; st9.style.color = 'var(--lbc-x-ok,#4ade80)'; st9.textContent = '✓ NOA letter attached — LoadBoot verifies it against your remit-to'; b9.textContent = '✓ Uploaded'; }
                catch (e9) { b9.disabled = false; b9.textContent = 'Upload NOA'; st9.style.color = 'var(--lbc-x-danger,#f87171)'; st9.textContent = (e9 && e9.message) || 'Upload failed.'; }
              } }, 'Upload NOA');
              return h('div', { style: 'margin-top:10px' }, [
                h('div', { class: 'cp-row-t' }, [icon('docs',15),' The NOA letter itself (PDF from your factoring company)']),
                h('div', { class: 'cp-row-s', style: 'margin:3px 0 6px' }, 'Your factor emails you this letter when you sign with them — attach it here (or later under Documents).'),
                h('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, [fIn9, up9]), st9,
              ]);
            })(),
            h('div', { style: 'margin-top:10px;background:rgba(34,197,94,.08);border:1px solid rgba(34,197,94,.3);border-radius:11px;padding:10px 13px' }, [
              h('div', { style: 'font-weight:800;color:var(--lbc-x-ok,#4ade80)' }, [icon('shield', 15), ' Don’t worry — nothing gets locked']),
              h('div', { class: 'cp-row-s', style: 'margin-top:3px;line-height:1.65' }, 'Add your own bank below too (recommended): direct-pay / quick-pay brokers and fee settlements use it. Later you can switch ANY broker between factor and direct per-broker (Finance → Factoring), and if you ever leave your factor, one release letter flips everything back. You stay in control.'),
            ]),
          ]) : null),
          sec('bank', fs === 'yes' ? 'Your own bank (recommended)' : 'Payout bank account', fs === 'yes' ? 'Optional with factoring — direct-pay and quick-pay brokers settle here.' : 'Encrypted & tokenized. Settlements are paid to this account.', [
            fl('Bank name', 'bank_name', 'e.g. Chase'),
            fl('Account holder / title', 'account_title', 'Exactly as on your W-9 / authority', 'text', 'Must match your LEGAL company name (sole proprietors: the owner’s name on the W-9) — a different title fails verification.'),
            fl('Account number', 'account_number', '', 'text', null, { inputmode: 'numeric', autocomplete: 'off' }),
            fl('Routing number (ABA)', 'routing_number', '9 digits', 'text', null, { inputmode: 'numeric', autocomplete: 'off' })]),
          sec('idcard', 'Name on your tax records', 'This is Line 1 of your W-9. We ask once here and fill your W-9 with it.', [
            fl('Legal owner name', 'legal_owner_name', 'e.g. Rosa Linda Gonzalez', 'text', 'For most owner-operators it is a person, not the company. Single-member LLC filing on your SSN: put YOUR name; the LLC goes on Line 2.')]),
          sec('phone', 'How should we reach you?', 'Load offers and updates come this way.', [
            chips([['phone', 'Phone call'], ['sms', 'SMS'], ['whatsapp', 'WhatsApp'], ['email', 'Email']], (v) => f.contact_method === v, (v) => { f.contact_method = (f.contact_method === v ? '' : v); }),
            fl('WhatsApp number', 'whatsapp', '', 'tel')]),
        ].filter(Boolean));
      }
      else if (st === 3) body = prefsStep();
      else if (st === 4) body = h('div', { class: 'cp-card' }, [docStep()]);
      else body = reviewStep();
      const back = st > 0 ? h('button', { type: 'button', class: 'cp-btn ghost', style: 'margin:0', onClick: () => { st--; draw(true); } }, '← Back') : null;
      const nextLabel = (st === 0 && !fmcsaRes) ? 'Verify & continue' : 'Save & continue';
      const next = st < STEPS.length - 1
        ? h('button', { type: 'button', class: 'cp-btn', style: 'margin:0;flex:1', onClick: async (ev) => { const _btn = ev.currentTarget; _btn.disabled = true; _btn.textContent = 'Saving…'; try { if (st === 0 && !String(f.mc || '').trim() && !String(f.dot || '').trim()) { throw new Error('Enter your MC or DOT number to continue.'); } if (st === 0 && !fmcsaRes) {
            // Carrier skipped the Verify button — run the FMCSA screen silently before allowing continue.
            _btn.textContent = 'Checking FMCSA…';
            try { const dd0 = await fmcsaVerify({ mc: String(f.mc || '').trim() || null, dot: String(f.dot || '').trim() || null }); fmcsaRes = dd0 || {}; applyFmcsa(fmcsaRes); fmcsaRes.__screen = lbFmcsaScreen(fmcsaRes); fmcsaRes.__disq = !!fmcsaRes.__screen.block; } catch (_) { /* FMCSA unreachable — recorded as a review flag below, not treated as a pass */ fmcsaRes = { __screen: lbFmcsaScreen(null), __disq: false }; }
          }
          if (st === 0 && fmcsaRes && fmcsaRes.__disq) { throw new Error((fmcsaRes.__screen && fmcsaRes.__screen.msg) || 'FMCSA shows this authority as INACTIVE or out of service — onboarding is blocked until your authority is active again.'); }
          if (st === 0 && (!String(f.company || '').trim() || !String(f.contact_name || '').trim())) { draw(); throw new Error('Company name and your name are required to continue.'); }
          if (st === 1) {
            const miss1 = [];
            if (!String(f.home_base || '').trim()) miss1.push('home base (city, ST)');
            if (!(f.equipment_types && f.equipment_types.length)) miss1.push('at least one equipment type');
            if (!String(f.truck_count || '').trim() || Number(f.truck_count) < 1) miss1.push('number of trucks');
            if (miss1.length) throw new Error('Required before continuing: ' + miss1.join(' · ') + '. These drive your load matching.');
          } if (st === 2) await saveBankStep(); if (st === 3) await savePrefsStep();
          if (st === 4) { let _c = null; try { _c = await pocketCompliance(); } catch (_) {}
            if (_c) _obComp = _c;
            const _rs = (_c && _c.requirements) || [];
            const _bad = _rs.filter((r) => r.mandatory && ['missing', 'expired', 'rejected'].indexOf(String(r.status || 'missing').toLowerCase()) >= 0).map((r) => r.name);
            if (_bad.length) throw new Error('Required documents still missing: ' + _bad.join(' · ') + '. Upload each one (“In review” is enough) before continuing.');
          }
          carryForward();
          await save(); if (st === 1) await syncMatching(); st++; draw(true); } catch (e) { _btn.disabled = false; _btn.textContent = nextLabel; lbToast((e && e.message) || 'Could not save.', 'urgent', 'Cannot continue yet'); } } }, nextLabel)
        : h('button', { type: 'button', class: 'cp-btn', style: 'margin:0;flex:1', onClick: async (ev) => { const _sb = ev.currentTarget; _sb.disabled = true; _sb.textContent = 'Submitting…'; try { await save(); await pocketSubmitOnboarding(); mount(host, doneCard()); lbToast('Onboarding submitted — our team is reviewing it now. You’ll get a notification on approval.', 'success', 'Submitted ✓'); } catch (e) { _sb.disabled = false; _sb.textContent = 'Submit for review'; lbToast((e && e.message) || 'Could not submit.', 'urgent', 'Submit failed'); } } }, [icon('send', 16), ' Submit for review']);
      const hero = h('div', { class: 'ob2-hero' }, [
        h('div', { class: 'ob2-hero-top' }, [h('span', { class: 'ob2-step' }, 'STEP ' + (st + 1) + ' OF ' + STEPS.length), h('span', { class: 'ob2-pct' }, pct + '% complete')]),
        h('h3', null, STEPS[st]), h('p', null, STEP_SUB[st]),
        h('div', { class: 'ob2-rail' }, STEPS.reduce((acc, nm, i) => { if (i) acc.push(h('span', { class: 'ob2-line' + (i <= st ? ' on' : '') })); acc.push(h('button', { type: 'button', class: 'ob2-dot' + (i < st ? ' done' : i === st ? ' cur' : ''), disabled: i < st ? null : 'disabled', 'aria-label': 'Step ' + (i + 1) + ': ' + nm, 'aria-current': i === st ? 'step' : null, onClick: () => { st = i; draw(true); } }, icon(i < st ? 'check' : STEP_ICON[i], 15))); return acc; }, [])),
      ]);
      mount(host, [hero, h('div', { class: 'ob2-body' }, body), h('div', { class: 'ob2-actions' }, [back, next].filter(Boolean)), h('div', { class: 'ob2-foot' }, [icon('lock', 12), ' Saved as you go — you can leave and come back any time.'])]);
      if (top) { try { content.scrollTop = 0; window.scrollTo(0, 0); } catch (_) {} } else { try { content.scrollTop = _sc; window.scrollTo(0, _wy); } catch (_) {} }
    }
    mount(content, host); draw();
  }

  function statTile(label, value, iconName, accent, onClick) {
    const vEl = h('div', { class: 'cp-stat-v' }, value);
    try { countUp(vEl, value); } catch (_) {}
    return h('button', { class: 'cp-stat ' + (accent || '') + (onClick ? ' clickable' : ''), onClick: onClick || null }, [
      h('div', { class: 'cp-stat-ic' }, icon(iconName, 20)),
      h('div', null, [vEl, h('div', { class: 'cp-stat-l' }, label)]),
    ]);
  }
  function cardHead(title, sub, onClick) { return h('div', { class: 'cp-cardhead' }, [h('div', null, [h('h3', null, title), sub ? h('span', { class: 'cp-cardhead-sub' }, sub) : null].filter(Boolean)), onClick ? h('button', { class: 'cp-link', onClick }, 'View all →') : null].filter(Boolean)); }

  /* ----- Notifications inbox (Phase 5) ----- */

  /* ===== SAFETY v2 (locked design): hub + trip emergency reporting =====
     Live location REQUIRED (UI gate + server rejects without lat/lng). Proof rules per type.
     Carrier never sees the word 'CC' — it is '24/7 Dispatch support'. */
  const INCIDENT_TYPES = [
    ['accident', 'Accident / collision', 'Proof required: scene + vehicle photos.', true],
    ['breakdown', 'Breakdown / tire', 'Proof required: photo of the truck where it sits.', true],
    ['medical', 'Medical emergency', 'Call 911 first. Proof optional.', false],
    ['security', 'Theft / security threat', 'Proof required: photos; add police report # in the note.', true],
    ['unsafe_facility', 'Unsafe facility', 'Proof required: facility/condition photos.', true],
    ['other', 'Other urgent issue', 'Proof recommended.', false],
  ];
  function openIncidentSheet(trip, onDone) {
    let TYPE = null, PROOFREQ = false, NEED = null, LOC = null, PROOFPATH = null;
    const locOk = h('div', { style: 'display:none;align-items:center;gap:7px;background:#e8f8ee;border:1px solid #bbe7c9;border-radius:10px;padding:9px 11px;font-size:12px;font-weight:700;color:#15803d;margin:8px 0' });
    const locBtn = h('button', { class: 'cp-btn', style: 'width:100%;background:#F97316', onClick: () => {
      locBtn.disabled = true; locBtn.textContent = 'Getting live location…';
      if (!navigator.geolocation) { alert('Location is not available on this device/browser.'); locBtn.disabled = false; locBtn.textContent = 'Enable live location'; return; }
      navigator.geolocation.getCurrentPosition((pos) => {
        LOC = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy || 0) };
        locBtn.style.display = 'none'; locOk.style.display = 'flex';
        locOk.textContent = '✓ Live location ON — ' + LOC.lat.toFixed(4) + ', ' + LOC.lng.toFixed(4) + ' · accuracy ' + LOC.accuracy + ' m';
        upd();
      }, () => { alert('Live location is required to report an emergency — please allow location access.'); locBtn.disabled = false; locBtn.textContent = 'Enable live location'; }, { enableHighAccuracy: true, timeout: 15000 });
    } }, 'Enable live location (required)');
    const typeHost = h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:8px 0' });
    INCIDENT_TYPES.forEach(([key, label, proofNote, req]) => {
      const b = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'text-align:left;padding:9px;line-height:1.35', onClick: () => {
        TYPE = key; PROOFREQ = req;
        Array.from(typeHost.children).forEach(x => { x.style.borderColor = ''; x.style.background = ''; });
        b.style.borderColor = '#dc2626'; b.style.background = 'rgba(220,38,38,.08)'; upd();
      } }, [h('div', { style: 'font-weight:800;font-size:12px' }, label), h('div', { style: 'font-size:10px;color:#64748b;margin-top:3px' }, proofNote)]);
      typeHost.appendChild(b);
    });
    const needHost = h('div', { style: 'display:flex;gap:7px;margin:8px 0' }, [['reschedule', 'Reschedule delivery'], ['help', 'Immediate help'], ['both', 'Both']].map(([v, l]) => {
      const b = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'flex:1', onClick: () => { NEED = v; Array.from(needHost.children).forEach(x => { x.style.borderColor = ''; x.style.background = ''; }); b.style.borderColor = '#0883F7'; b.style.background = 'rgba(8,131,247,.08)'; upd(); } }, l);
      return b;
    }));
    const note = h('textarea', { class: 'cp-in', rows: 2, placeholder: 'Short note — e.g. blown tire, on shoulder, no injuries' });
    const proofIn = h('input', { type: 'file', accept: 'image/*,.pdf', style: 'display:none' });
    const proofBtn = h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'width:100%', onClick: () => proofIn.click() }, 'Add photo proof');
    proofIn.onchange = async () => {
      const f = proofIn.files && proofIn.files[0]; if (!f) return;
      proofBtn.disabled = true; proofBtn.textContent = 'Uploading proof…';
      try { const m = await uploadDocument(f, 'other'); PROOFPATH = m.path; proofBtn.textContent = '✓ ' + (m.fileName || 'proof attached'); proofBtn.style.color = '#15803d'; }
      catch (e) { proofBtn.textContent = 'Add photo proof'; alert((e && e.message) || 'Upload failed.'); }
      proofBtn.disabled = false; upd();
    };
    const err = h('div', { class: 'cp-err' });
    const send = h('button', { class: 'cp-btn', style: 'width:100%;background:#dc2626', disabled: true, onClick: async () => {
      send.disabled = true; send.textContent = 'Sending to Dispatch…';
      try {
        await reportTripIncident({ trip: trip.id, type: TYPE, need: NEED, note: note.value || null,
          lat: LOC.lat, lng: LOC.lng, accuracy: LOC.accuracy, location: null, proofs: PROOFPATH ? [PROOFPATH] : [] });
        err.className = 'cp-err ok';
        err.textContent = '✓ Sent — 24/7 Dispatch support has your live location and is verifying now. You will get a notification the moment they respond.';
        setTimeout(() => { close(); if (onDone) onDone(); }, 1400);
      } catch (e) { send.disabled = false; send.textContent = 'Send to 24/7 Dispatch support'; err.className = 'cp-err'; err.textContent = (e && e.message) || 'Could not send.'; }
    } }, 'Send to 24/7 Dispatch support');
    function upd() { const proofOk = PROOFREQ ? !!PROOFPATH : true; send.disabled = !(TYPE && NEED && LOC && proofOk); }
    const close = openModal('Report a problem — this trip', [
      h('p', { class: 'cp-row-s' }, (trip.origin || '—') + ' → ' + (trip.destination || '—') + ' · your report goes straight to 24/7 Dispatch support with proof and live GPS.'),
      locBtn, locOk,
      h('div', { class: 'cp-row-s', style: 'font-weight:800;color:#64748b;margin-top:4px' }, 'WHAT HAPPENED?'),
      typeHost,
      h('div', { class: 'cp-row-s', style: 'font-weight:800;color:#64748b' }, 'WHAT DO YOU NEED?'),
      needHost, note, proofIn, proofBtn, err, send,
      h('div', { class: 'cp-row-s', style: 'margin-top:8px' }, 'Genuine emergencies are protected: verified reports never hurt your on-time score and carry no penalty under the Emergency Rescheduling Policy. False reports are detected (GPS trail, photo checks) and damage your account.'),
    ]);
  }
  async function loadSafety() {
    showSkeleton(content, 'cards');
    let trips = []; try { trips = (await pocketTrips(30)) || []; } catch (_) {}
    const active = (trips || []).filter(t => ['dispatched', 'in_transit', 'at_pickup', 'loaded'].includes(String(t.status || '').toLowerCase()));
    let incidents = []; try { incidents = (await myTripIncidents()) || []; } catch (_) {}
    let contacts = []; try { contacts = (await emergencyContacts()) || []; } catch (_) {}
    // bl_drv_0635: contacts are per person; the owner also reads (never edits) what his drivers added
    let drvContacts = []; if (!DRV) { try { drvContacts = (await driverEmergencyContacts()) || []; } catch (_) {} }
    const stTxt = { open: ['⏳ Sent — Dispatch verifying', '#92400e', 'rgba(217,119,6,.12)'],
      acknowledged: ['✓ Dispatch responding', '#1e40af', 'rgba(8,131,247,.1)'],
      reschedule_approved: ['✓ Rescheduled — no penalty', '#15803d', 'rgba(22,163,74,.12)'],
      resolved: ['✓ Resolved', '#475569', 'rgba(100,116,139,.12)'] };
    const callRow = h('div', { style: 'display:flex;gap:8px;margin-bottom:12px' }, [
      h('a', { class: 'cp-btn', href: 'tel:911', style: 'flex:1;text-align:center;background:#dc2626;text-decoration:none' }, [icon('phone',15),' Call 911']),
      h('a', { class: 'cp-btn ghost', href: '/contact.html', style: 'flex:1;text-align:center;text-decoration:none' }, '24/7 Dispatch support'),
    ]);
    const trip = active[0] || null;
    const sosCard = h('div', { class: 'cp-card', style: 'background:var(--lbc-x-hero,linear-gradient(150deg,#101d3a,#0b1220 70%));color:var(--lbc-x-ink,#fff);border:0' }, [
      h('div', { style: 'font-weight:800;font-size:15px' }, 'Emergency on a trip?'),
      h('div', { style: 'font-size:12.5px;color:var(--lbc-x-ink3,#94a3b8);margin-top:4px;line-height:1.6' }, 'Report with proof — 24/7 Dispatch support is notified the same second, with your live GPS pin. Live location is required.'),
      trip
        ? h('div', null, [
            h('div', { style: 'display:flex;align-items:center;gap:8px;background:var(--lbc-x-panel,rgba(255,255,255,.07));border-radius:11px;padding:9px 11px;margin-top:10px;font-size:12px;font-weight:700' }, [
              h('span', { style: 'width:8px;height:8px;border-radius:50%;background:#22c55e;flex:none' }),
              'ACTIVE TRIP — ' + (trip.origin || '—') + ' → ' + (trip.destination || '—'),
            ]),
            h('button', { class: 'cp-btn', style: 'width:100%;margin-top:10px;background:#dc2626', onClick: () => openIncidentSheet(trip, loadSafety) }, 'Report a problem on this trip'),
          ])
        : h('div', { style: 'font-size:12px;color:var(--lbc-x-ink3,#94a3b8);margin-top:10px' }, 'No active trip right now — emergency reporting is tied to a live trip so proof and rescheduling attach to the right delivery.'),
    ]);
    const repCard = incidents.length ? h('div', { class: 'cp-card' }, [cardHead('My reports'),
      ...incidents.slice(0, 6).map(i => { const t = stTxt[i.status] || stTxt.open; return h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, (i.itype || '').replace('_', ' ') + ' · needs ' + i.need),
          h('div', { class: 'cp-row-s' }, new Date(i.created_at).toLocaleString() + (i.resolution_note ? ' · ' + i.resolution_note : ''))]),
        h('span', { class: 'cp-pill', style: 'background:' + t[2] + ';color:' + t[1] }, t[0]),
      ]); })]) : null;
    const cName = h('input', { class: 'cp-in', placeholder: 'Name' });
    const cRel = h('input', { class: 'cp-in', placeholder: 'Relation (optional)' });
    const cPhone = h('input', { class: 'cp-in', placeholder: 'Phone', type: 'tel' });
    const cErr = h('div', { class: 'cp-err' });
    const contactsCard = h('div', { class: 'cp-card' }, [cardHead('My emergency contacts'),
      ...contacts.map(c => h('div', { class: 'cp-row' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, c.name), h('div', { class: 'cp-row-s' }, (c.relation ? c.relation + ' · ' : '') + c.phone)]),
        h('div', { style: 'display:flex;gap:6px' }, [
          h('a', { class: 'cp-btn cp-btn-sm', href: 'tel:' + c.phone, style: 'text-decoration:none' }, 'Call'),
          h('button', { class: 'cp-btn cp-btn-sm ghost', onClick: async () => { if (!confirm('Remove ' + c.name + ' from your emergency contacts?')) return; try { await emergencyContactDelete(c.id); haptic('warn'); loadSafety(); } catch (_) {} } }, '✕'),
        ]),
      ])),
      h('div', { class: 'cp-formrow2', style: 'margin-top:8px' }, [cName, cRel]),
      cPhone, cErr,
      h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: async () => {
        cErr.textContent = ''; cErr.className = 'cp-err';
        try { await emergencyContactAdd(cName.value, cRel.value, cPhone.value); loadSafety(); }
        catch (e) { cErr.textContent = (e && e.message) || 'Could not save.'; }
      } }, '+ Add contact'),
    ]);
    const drvContactsCard = drvContacts.length ? h('div', { class: 'cp-card' }, [cardHead("Your drivers' emergency contacts", 'added by each driver · read only'),
      ...drvContacts.map(d => h('div', null, [
        h('div', { class: 'cp-row-s', style: 'margin-top:8px;font-weight:700' }, d.driver),
        ...(d.contacts || []).map(c => h('div', { class: 'cp-row' }, [
          h('div', null, [h('div', { class: 'cp-row-t' }, c.name), h('div', { class: 'cp-row-s' }, (c.relation ? c.relation + ' · ' : '') + c.phone)]),
          h('a', { class: 'cp-btn cp-btn-sm', href: 'tel:' + c.phone, style: 'text-decoration:none' }, 'Call'),
        ])),
      ])),
    ]) : null;
    const LINKS = [
      ['Emergency & Rescheduling Policy', 'Verified emergency = reschedule with zero penalty — the full process', '/emergency-rescheduling-policy.html'],
      ['Detention, TONU & Layover pay', 'Your accessorial rights — enforced from the signed rate con', '/detention-pay-policy.html'],
      ['How to read a rate confirmation', 'Every clause explained in plain language', '/how-to-read-a-rate-confirmation.html'],
      ['Carrier guides & resources', 'Practical guides for running safe and getting paid', '/resources.html'],
    ];
    const centre = h('div', { class: 'cp-card' }, [cardHead('Safety centre', 'policies & guides'),
      ...LINKS.map(([t, sub, url]) => h('a', { class: 'cp-row', href: url, target: '_blank', style: 'text-decoration:none;color:inherit' }, [
        h('div', null, [h('div', { class: 'cp-row-t' }, t), h('div', { class: 'cp-row-s' }, sub)]),
        h('span', { style: 'color:var(--lbc-x-ink3,#94a3b8);font-size:19px;font-weight:600' }, '›'),
      ])),

    ]);
    mount(content, h('div', null, [callRow, sosCard, repCard, contactsCard, drvContactsCard, centre].filter(Boolean)));
  }

  // ── NOTIFICATION CENTRE ──────────────────────────────────────────────────────
  // 29 Aug 2026 audit: onboarding nudges were read at 4% (158 sent, 7 read); one carrier carried
  // ten unread notifications describing one missing certificate; 166 rows had no tone at all and
  // rendered neutral grey. The list also coloured only urgent/success/"everything else blue",
  // throwing away four of the five tones the app already defines in TONE. This rebuild uses all
  // five, groups by day, collapses repeats, shows relative time, and puts a real action button on
  // anything that needs the carrier — pointed at the exact card via the #tab/target deep links.
  let _lbNotifFilter = 'all';
  function lbNotifGlyph(k) {
    k = String(k || '').toLowerCase();
    if (/pay|invoice|settle|payout|factoring|bank|fee|remit/.test(k)) return '💰';
    if (/trip|tracking|pod|detention|pickup|delivery/.test(k)) return '🗺';
    if (/posting|fleet|truck|driver/.test(k)) return '🚛';
    if (/offer|load|book|match/.test(k)) return '📦';
    if (/document|compliance|onboarding|packet|w9|coi|insurance|authority/.test(k)) return '📄';
    if (/health|violation|strike|rating|safety/.test(k)) return '🛡';
    if (/account|profile|email|deletion/.test(k)) return '👤';
    return '🔔';
  }
  function lbRelTime(iso) {
    try {
      const d = new Date(iso), ms = Date.now() - d.getTime();
      if (!isFinite(ms)) return '';
      const m = Math.round(ms / 60000);
      if (m < 1) return 'just now';
      if (m < 60) return m + ' min ago';
      const hrs = Math.round(m / 60);
      if (hrs < 24) return hrs + ' h ago';
      const days = Math.round(hrs / 24);
      if (days === 1) return 'Yesterday ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      if (days < 7) return days + ' days ago';
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch (_) { return ''; }
  }
  function lbNotifBucket(iso) {
    try {
      const d = new Date(iso), n = new Date(), same = (a, b) => a.toDateString() === b.toDateString();
      if (same(d, n)) return 'Today';
      const y = new Date(n); y.setDate(y.getDate() - 1);
      if (same(d, y)) return 'Yesterday';
      return 'Earlier';
    } catch (_) { return 'Earlier'; }
  }
  function lbNotifSubject(n) { const p = n.payload || {}; return String(p.subject || p.doc || n.template_key || ''); }
  // One notification row — the Alerts page and the Dashboard card draw the same row (owner, 4 Dec 2026): LoadBoot icon with a
  // tone ring + topic glyph, tone label, time, title, body, the coloured action button for urgent/warning/action, "new" pill,
  // swipe left to mark read. `onRead` runs after this row was marked read (by a swipe), so the caller can redraw.
  function lbNotifRow(n, onRead) {
      const p = n.payload || {}, tone = toneOf(p.tone);
      const dest = lbNotifDest(n, p), navItem = NAV.find((x) => x[0] === dest);
      const open9 = async () => {
        if (!n.read_at) { try { await pocketMarkNotificationRead(n.id); n.read_at = new Date().toISOString(); refreshUnread(); } catch (_) {} }
        // a notification that carries a deep target ("#documents/insurance") sets the hash so the
        // resolver runs and lands on the exact card; a plain tab just navigates.
        const hash9 = (p.url && p.url.indexOf('#') >= 0) ? p.url.split('#')[1].replace(/^\//, '') : '';
        if (hash9.indexOf('/') > 0) { try { location.hash = '#' + hash9; return; } catch (_) {} }
        go(dest);
      };
      const act = (['urgent', 'warning', 'action'].indexOf(p.tone) >= 0 && !n.read_at)
        ? h('div', { style: 'margin-top:9px;display:flex;align-items:center;gap:11px;flex-wrap:wrap' }, [
            h('button', { class: 'cp-btn cp-btn-sm', style: 'margin:0;background:' + tone.c + ';color:var(--lbc-x-onfill,#07101d);font-weight:800', onClick: (e9) => { e9.stopPropagation(); open9(); } },
              (p.cta || (p.tone === 'urgent' ? 'Fix it' : 'Open')) + ' →'),
            navItem ? h('span', { style: 'font-size:.68rem;color:var(--lbc-x-ink3,#94a3b8)' }, navItem[1]) : null,
          ].filter(Boolean))
        : null;
      // The icon is the real LoadBoot app icon with a tone ring; the small corner glyph is what
      // says at a glance whether this is a document, a truck or a payment.
      const mark = '<span style="position:relative;display:inline-block">'
        + '<img src="/icon-512.png" width="36" height="36" alt="LoadBoot" style="display:block;border-radius:11px;box-shadow:0 0 0 2px ' + tone.c + '">'
        + '<span style="position:absolute;right:-6px;bottom:-6px;width:19px;height:19px;border-radius:7px;background:var(--lbc-x-field,#0e1726);border:1.5px solid ' + tone.c + ';font-size:10px;line-height:16px;text-align:center">' + lbNotifGlyph(n.template_key) + '</span></span>';
      const row = h('div', { class: 'cp-row cp-notif' + (n.read_at ? '' : ' unread'),
        style: 'align-items:flex-start;gap:12px;border-left:3px solid ' + tone.c + ';padding-left:11px;border-radius:0 12px 12px 0'
               + (n.read_at ? ';opacity:.72' : ';background:' + tone.bg),
        onClick: open9, title: 'Open the page this notification is about' }, [
        h('span', { html: mark, style: 'flex:none;line-height:0;margin-top:2px' }),
        h('div', { style: 'min-width:0;flex:1' }, [
          h('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, [
            h('span', { style: 'font-size:.6rem;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:' + tone.c }, tone.label),
            n._dup ? h('span', { style: 'font-size:.62rem;font-weight:800;color:var(--lbc-x-ink3,#94a3b8);background:rgba(148,163,184,.16);border-radius:999px;padding:1px 7px' }, '×' + n._dup) : null,
            h('span', { style: 'margin-left:auto;font-size:.66rem;color:var(--lbc-x-ink3,#94a3b8);white-space:nowrap' }, lbRelTime(n.created_at)),
          ].filter(Boolean)),
          h('div', { class: 'cp-row-t', style: 'margin-top:1px' }, p.title || n.template_key || 'Notification'),
          p.body ? h('div', { class: 'cp-row-s' }, p.body) : null,
          act,
        ].filter(Boolean)),
        n.read_at ? null : h('span', { class: 'cp-pill blue' }, 'new'),
      ].filter(Boolean));
      // swipe a row left to mark it read (iOS Mail pattern) — kept from the previous build
      if (!n.read_at) attachSwipeAction(row, { onAction: async () => { try { await pocketMarkNotificationRead(n.id); n.read_at = new Date().toISOString(); refreshUnread(); if (onRead) onRead(row); } catch (_) {} } });
      return row;
  }
  function lbNotifCollapse(rows) {
    const seen = {}, list = [];
    rows.forEach((n) => {
      const k = (n.template_key || '') + '|' + lbNotifSubject(n);
      if (seen[k] !== undefined) { list[seen[k]]._dup = (list[seen[k]]._dup || 1) + 1; return; }
      seen[k] = list.length; list.push(n);
    });
    return list;
  }
  const lbNotifNeeds = (n) => !n.read_at && ['urgent', 'warning', 'action'].indexOf(((n.payload || {}).tone) || 'info') >= 0;

  async function loadNotifications() {
    showSkeleton(content, 'cards');
    let rows;
    try { rows = await pocketNotifications(60); }
    catch (e) { mount(content, h('div', { class: 'cp-card' }, [h('div', { class: 'cp-muted' }, 'Could not load notifications — check your connection.'), h('button', { class: 'cp-btn cp-btn-sm', style: 'margin-top:8px', onClick: () => loadNotifications() }, 'Retry')])); return; }
    rows = rows || [];
    if (!rows.length) { mount(content, h('div', { class: 'cp-card' }, h('div', { class: 'cp-muted' }, 'No notifications yet. Alerts about your loads, payments and onboarding will appear here.'))); refreshUnread(); return; }

    const unread9 = rows.filter((n) => !n.read_at).length;
    const needsN = rows.filter(lbNotifNeeds).length;

    // Collapse repeats of the same subject into one row with a count. Eight "Document received"
    // receipts are one fact, not eight.
    const list = lbNotifCollapse(rows);
    const shown = list.filter((n) => _lbNotifFilter === 'all' ? true : _lbNotifFilter === 'unread' ? !n.read_at : lbNotifNeeds(n));

    const chip = (id, label, count) => h('button', { class: 'cp-btn cp-btn-sm' + (_lbNotifFilter === id ? '' : ' ghost'), style: 'margin:0 7px 8px 0',
      onClick: () => { _lbNotifFilter = id; loadNotifications(); } }, label + (count != null ? ' · ' + count : ''));

    const kids = [
      cardHead('Notifications', unread9 ? unread9 + ' unread' : 'All caught up'),
      h('div', { style: 'margin:2px 0 6px' }, [
        chip('needs', 'Needs you', needsN), chip('unread', 'Unread', unread9), chip('all', 'All', list.length),
        unread9 ? h('button', { class: 'cp-btn cp-btn-sm ghost', style: 'margin:0 0 8px', onClick: async (e9) => {
          e9.currentTarget.disabled = true;
          try { await pocketMarkAllNotificationsRead(); } catch (_) {}
          refreshUnread(); loadNotifications();
        } }, '✓ Mark all read') : null,
      ].filter(Boolean)),
    ];
    if (!shown.length) kids.push(h('div', { class: 'cp-muted', style: 'padding:10px 0' }, _lbNotifFilter === 'needs' ? 'Nothing needs you right now.' : 'Nothing unread — you are up to date.'));

    let bucket = null;
    shown.forEach((n) => {
      const b = lbNotifBucket(n.created_at);
      if (b !== bucket) { bucket = b; kids.push(h('div', { style: 'font-size:.63rem;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:var(--lbc-x-ink3,#94a3b8);margin:15px 0 3px' }, b)); }
      kids.push(lbNotifRow(n, () => loadNotifications()));
    });
    mount(content, h('div', { class: 'cp-card' }, kids));
    refreshUnread();
  }
  go(tab);
  refreshUnread();
  if (tour) setTimeout(() => { try { tour.autoStart(); } catch (_) {} }, 500);
}

/* ---------- auth watch (only reload on real sign-out) ---------- */
let _hadSession = false, _watching = false;
function watchAuth() { if (_watching) return; _watching = true; onAuthChange((s) => { if (s) { _hadSession = true; return; } if (_hadSession) { _hadSession = false; location.reload(); } }); }

/* ---- 2FA login gate (2026-08 audit, owner-approved): aal1 session + enrolled factor -> ask for the code ---- */
function renderMfaGate(factorId) {
  const err9 = h('div', { class: 'cp-err' });
  const code9 = h('input', { class: 'cp-in', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '6-digit code', style: 'font-size:1.3rem;letter-spacing:.35em;text-align:center;font-weight:800' });
  const go9 = h('button', { class: 'cp-btn cp-btn-lg', style: 'width:100%;margin-top:10px' }, 'Verify');
  const submit9 = async () => {
    const c9 = code9.value.trim(); if (c9.length < 6) { err9.textContent = 'Enter the 6-digit code from your authenticator app.'; return; }
    go9.disabled = true; go9.textContent = 'Verifying…'; err9.textContent = '';
    try { await mfaVerify(factorId, c9); haptic('success'); boot(); }
    catch (e9) { err9.textContent = (e9 && e9.message) || 'Wrong code — try again.'; go9.disabled = false; go9.textContent = 'Verify'; code9.value = ''; code9.focus(); }
  };
  go9.onclick = submit9; code9.onkeydown = (e9) => { if (e9.key === 'Enter') submit9(); };
  mount(root, h('div', { class: 'cp-auth' }, h('div', { class: 'cp-auth-card' }, [
    h('h1', null, '🔐 Two-factor check'),
    h('p', { class: 'cp-auth-sub' }, 'This account is protected with 2FA. Enter the code from your authenticator app.'),
    code9, err9, go9,
    h('button', { class: 'cp-btn ghost', style: 'width:100%;margin-top:10px', onClick: async () => { await signOut(); location.reload(); } }, 'Use a different account'),
  ])));
  root.setAttribute('aria-busy', 'false');
  setTimeout(() => code9.focus(), 60);
}

async function boot() {
  if (/type=recovery/.test(location.hash || '')) { recoveryScreen(); return; }
  root.setAttribute('aria-busy', 'true');
  let session = null;
  try { session = await getSession(); } catch (_) {}
  if (!session) { authScreen(); return; }
  _hadSession = true; watchAuth();
  try { smsConsentSelfSync().catch(() => {}); } catch (_) {}
  // Carriers from before the signup checkbox never gave an answer — ask them once, in their own portal.
  try { import('./sms-optin.js').then((m) => m.maybeAskSmsOptIn()).catch(() => {}); } catch (_) {}
  try { mountOfflineBanner(); } catch (_) {}
  try { initInstallPrompt(); } catch (_) {}
  try { ensurePushHealthy('Carrier portal'); } catch (_) {}
  // Device list (2026-08 audit): register/refresh this device so Settings → Security can show it.
  // bl_ux_0486: the same ping every 2 minutes while the tab is visible, so CC → Carrier 360 can say "live now".
  const devPing9 = () => { try { let dk9 = localStorage.getItem('lb_device_key'); if (!dk9) { dk9 = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('lb_device_key', dk9); } deviceSeen(dk9, (/android/i.test(navigator.userAgent) ? 'Android' : /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone/iPad' : 'Computer') + ' \u00b7 ' + (/chrome/i.test(navigator.userAgent) ? 'Chrome' : /safari/i.test(navigator.userAgent) ? 'Safari' : 'Browser'), navigator.userAgent).catch(() => {}); } catch (_) {} };
  devPing9();
  try { setInterval(() => { if (document.visibilityState === 'visible') devPing9(); }, 120000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') devPing9(); }); } catch (_) {}
  // Flush any offline-queued support tickets (2026-08 audit outbox).
  async function flushTicketOutbox9() {
    let q9 = []; try { q9 = JSON.parse(localStorage.getItem('lb_ticket_outbox') || '[]'); } catch (_) {}
    if (!q9.length || !navigator.onLine) return;
    const rest9 = [];
    for (const t9 of q9) { try { await pocketRaiseIssue(t9.s, t9.b); } catch (_) { rest9.push(t9); } }
    try { localStorage.setItem('lb_ticket_outbox', JSON.stringify(rest9)); } catch (_) {}
    if (q9.length && !rest9.length) lbToast('Your queued support ticket' + (q9.length > 1 ? 's were' : ' was') + ' sent.', 'success');
  }
  try { flushTicketOutbox9(); window.addEventListener('online', () => setTimeout(flushTicketOutbox9, 1500)); } catch (_) {}
  try { showWhatsNew(['Saved loads (★) + filters that remember themselves on the Load Board', 'Pull down on any page to refresh', 'Scan paper PODs with your camera — straight to upload', 'New Help Center with instant answers in Support', 'Unread badges on Alerts and your app icon']); } catch (_) {}
  try { const f9 = await mfaRequired(); if (f9) { renderMfaGate(f9); return; } } catch (_) {}
  let user = null; try { user = await getUser(); } catch (_) {}
  // /app/agent/ is the AGENT product — never render the carrier portal here,
  // even if this login also owns a carrier org (agents are a separate persona).
  if (window.__LB_AGENT) { agentPortal(user); import('../agent/portal-hold.js').then((m) => m.checkPortalHold()).then((held) => held ? null : import('../shared/ui/dispatcherPhoneVerify.js').then((m) => m.checkPhoneGate())).catch(() => {}); return; }   // bl_disp_0604 portal hold
  appView(user);
}

// bl_ux_0606: boot watchdog. The static splash from index.html stayed up forever when the server was slow or
// unreachable (a skills-test candidate was locked out on 12 Nov 2026). Still on the splash after 20s → say so
// and offer Retry. If boot finishes later it simply replaces this card.
setTimeout(() => {
  try {
    const sp9 = root && root.querySelector('.lb-loading');
    if (!sp9 || sp9.parentNode !== root || sp9.style.zIndex !== '9999') return;
    const box9 = document.createElement('div');
    box9.setAttribute('role', 'alert');
    box9.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(28px + env(safe-area-inset-bottom,0px));z-index:10000;max-width:420px;margin:0 auto;padding:16px 18px;border-radius:14px;background:#10223B;border:1px solid rgba(255,255,255,.16);color:#e2e8f0;font:500 14px/1.5 Manrope,system-ui,sans-serif;text-align:center;box-shadow:0 18px 40px rgba(0,0,0,.45)';
    const t9 = document.createElement('div'); t9.textContent = 'This is taking longer than usual. Our server may be busy — your account is fine.';
    const b9 = document.createElement('button'); b9.type = 'button'; b9.textContent = 'Try again';
    b9.style.cssText = 'margin-top:12px;padding:10px 22px;border:0;border-radius:10px;background:#FC5305;color:#fff;font:700 14px Manrope,system-ui,sans-serif;cursor:pointer';
    b9.onclick = () => { try { location.reload(); } catch (_) {} };
    box9.appendChild(t9); box9.appendChild(b9); sp9.appendChild(box9);
  } catch (_) {}
}, 20000);

boot();
