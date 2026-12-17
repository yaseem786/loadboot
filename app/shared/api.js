// lb-cdn-bump 2026-08-15: force fresh Netlify blob upload (corrupt-deploy recovery) — no code changes.
// api.js — thin, typed wrappers over the server RPCs (migrations 0016–0019).
// Every call is authorized server-side; these wrappers only shape arguments and
// normalize errors. No business logic lives here.
import { getClient } from './supabaseClient.js';

async function rpc(name, args) {
  const sb = await getClient();
  const { data, error } = await sb.rpc(name, args || {});
  if (error) {
    const e = new Error(error.message || ('rpc ' + name + ' failed'));
    e.code = error.code; e.details = error.details; e.rpc = name; e.hint = error.hint;
    // bl_drv_0344: the server's driver gate answers 42501 with hint DRIVER_DENIED[:perm]. Tag the error so the
    // UI can show the owner-worded message, and report it (fire-and-forget) so the owner/CC can see what was tried.
    if (typeof error.hint === 'string' && error.hint.indexOf('DRIVER_DENIED') === 0) {
      e.driverDenied = true; e.perm = error.hint.split(':')[1] || null;
      try { if (name !== 'cc_driver_log_denial') sb.rpc('cc_driver_log_denial', { p_rpc: name, p_perm: e.perm }).then(() => {}, () => {}); } catch (_) {}
    }
    throw e;
  }
  return data;
}

// ---- staff context / permissions ----
export const getMyStaffContext = () => rpc('get_my_staff_context');

// ---- staff directory / roles catalog (read) ----
export const getStaffDirectory = () => rpc('get_staff_directory');
export const getRolesCatalog = () => rpc('get_roles_catalog');

// ---- audit ----
export const getAuditLogs = (opts = {}) => rpc('get_audit_logs', {
  p_limit: opts.limit ?? 50,
  p_before_id: opts.beforeId ?? null,
  p_action: opts.action ?? null,
  p_target_type: opts.targetType ?? null,
  p_target_org_id: opts.targetOrgId ?? null,
});

// ---- feature flags ----
// The Command Center checks ~28 flags while booting. Done one-by-one that is 28 serial
// round-trips and the splash screen sits there looking frozen. all_flags() returns the
// whole map in ONE call; the first isFlagEnabled() primes it and every later check is
// answered from memory. Falls back to the single-key RPC if all_flags is unavailable.
let _flagMap = null, _flagPromise = null;
export const primeFlags = () => {
  if (_flagMap) return Promise.resolve(_flagMap);
  if (!_flagPromise) {
    _flagPromise = rpc('all_flags')
      .then((m) => { _flagMap = (m && typeof m === 'object') ? m : {}; return _flagMap; })
      .catch(() => { _flagPromise = null; return null; });
  }
  return _flagPromise;
};
export const isFlagEnabled = async (key) => {
  const m = await primeFlags();
  if (m) return m[key] === true;
  return rpc('is_flag_enabled', { p_key: key });
};
export const getFeatureFlags = () => rpc('get_feature_flags');
export const setFeatureFlag = (key, enabled, opts = {}) =>
  rpc('set_feature_flag', {
    p_key: key, p_enabled: enabled,
    p_reason: opts.reason ?? null, p_expires_at: opts.expiresAt ?? null,
  });

// ---- typed settings ----
export const getSetting = (key) => rpc('get_setting', { p_key: key });
export const setSetting = (key, value) => rpc('set_setting', { p_key: key, p_value: value });

// bl_wa_0391 — how carriers reach LoadBoot. One setting drives the website, every automatic
// e-mail, the outreach drip and the signature; 'both' shows the WhatsApp number next to the phone.
export const getContactChannel = () => rpc('lb_contact_channel', {});
export const setContactChannel = (channel, note) => rpc('cc_set_contact_channel', { p_channel: channel, p_note: note || null });

// ---- Command Center V1 operator reads (migration cc_v1_0030_operator_surface) ----
// Reviewed, RBAC-gated, audited RPC surface. The deferred experimental modules
// (web analytics, content/blog, page builder, fleet, matching, settlements, messages,
// search insights) are intentionally NOT wired in V1 — see COMMAND-CENTER scope.
export const getOverviewStats = () => rpc('cc_get_overview');
export const setBrokerVisibility = (org, visible, note) => rpc('cc_set_broker_visibility', { p_org: org, p_visible: visible, p_note: note ?? null });
export const getBrokerVisibility = (org) => rpc('cc_get_broker_visibility', { p_org: org });
export const submitReinstatement = (message, attachments, kind) => rpc('cc_pocket_submit_reinstatement', { p_message: message, p_attachments: attachments ?? [], p_kind: kind ?? 'reinstate' });
export const poaThread = (kind) => rpc('cc_pocket_poa_thread', { p_kind: kind ?? 'health_poa' });
export const myReinstatements = () => rpc('cc_pocket_my_reinstatements', {});
export const reinstatementQueue = () => rpc('cc_reinstatement_queue', {});
export const healthAdjust = (org, factor, points, reason, fix, expiresDays) => rpc('cc_health_adjust', { p_org: org, p_factor: factor ?? null, p_points: points, p_reason: reason, p_fix: fix ?? null, p_expires_days: expiresDays ?? null });
export const healthResetFactor = (org, factorKey, reason) => rpc('cc_health_reset_factor', { p_org: org, p_factor_key: factorKey, p_reason: reason });
export const myStrikes = () => rpc('cc_pocket_my_strikes', {});
export const carrierPoaDemands = (org) => rpc('cc_carrier_poa_demands', { p_org: org });
export const requestPoa = (org, factor, note) => rpc('cc_request_poa', { p_org: org, p_factor: factor, p_note: note ?? null });
export const carrierReinstatements = (org) => rpc('cc_carrier_reinstatements', { p_org: org });
export const reviewReinstatement = (id, action, note) => rpc('cc_review_reinstatement', { p_id: id, p_action: action, p_note: note ?? null });
export const pauseCarrier = (org, action, scope, reason) => rpc('cc_pause_carrier', { p_org: org, p_action: action, p_scope: scope ?? 'all', p_reason: reason ?? null });
export const getCarriersDirectory = (o = {}) => rpc('cc_list_carriers', {
  p_search: o.search ?? null, p_status: o.status ?? null, p_limit: o.limit ?? 100,
});
export const getCarrierDetail = (id) => rpc('cc_get_carrier', { p_carrier: id });
export const getLoadsList = (o = {}) => rpc('cc_list_loads', {
  p_search: o.search ?? null, p_status: o.status ?? null, p_limit: o.limit ?? 200,
});
export const getLoadDetail = (id) => rpc('cc_get_load', { p_load: id });
export const getDocumentsQueue = (o = {}) => rpc('cc_list_documents', {
  p_status: o.status ?? 'pending', p_limit: o.limit ?? 100,
});
// bl_doc_0539 (item O.1): CC → Documents "Run AI check". Downloads the stored file with the reviewer's own signed URL,
// sends it to doc-precheck with the reviewer's session, and records the answer through doc_set_ai_verdict — which only
// lets it replace a missing / 'unchecked' / 'queued' verdict (a real one stays write-once). A failed re-run is recorded
// as 'unchecked' too, so the row never looks checked when it was not.
export const ccRerunDocPrecheck = async (d) => {
  const { signedDocumentUrl } = await import('./storage.js');
  const sb = await getClient();
  const kind = ['insurance', 'authority', 'w9', 'noa'].includes(d.type) ? d.type : 'other';
  const url = await signedDocumentUrl(d.file_path, 300);
  const blob = await (await fetch(url)).blob();
  if (blob.size > 8 * 1024 * 1024) throw new Error('File is over 8 MB — the AI check cannot read it.');
  const ext = String(d.file_name || d.file_path || '').split('.').pop().toLowerCase();
  const mime = blob.type && blob.type !== 'application/octet-stream' ? blob.type
    : ({ pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[ext] || '';
  const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  const { data, error } = await sb.functions.invoke('doc-precheck', { body: { doc_type: kind, mime, data_b64: b64, context: { legal_name: d.company || null } } });
  let verdict = data && data.verdict;
  if (error || !verdict) verdict = { verdict: 'unchecked', ai_failed: true, ai_status: error ? 'http_error' : 'bad_response', issues: [], fields: {},
    summary: 'Staff re-run of the AI check failed (' + ((error && error.message) || 'no answer') + ').' };
  else if (!(data.ok && data.ai)) verdict = { ...verdict, verdict: 'unchecked', ai_failed: true };
  const saved = await rpc('doc_set_ai_verdict', { p_doc: d.id, p_verdict: verdict, p_source: 'staff-rerun' });
  return { saved, verdict };
};
// bl_doc_0539c (item O.5): CC "Move to correct slot" / "Restore to pending". Same type on a superseded document
// = restore. The server hands the slot it leaves back to the file it had superseded and never knocks out an approved one.
export const ccReclassifyDocument = (id, type) => rpc('cc_reclassify_document', { p_doc: id, p_type: type });
export const setCarrierStatus = (carrierId, status, note) =>
  rpc('cc_set_carrier_status', { p_carrier: carrierId, p_status: status, p_note: note ?? null });
export const createLoad = (o = {}) => rpc('cc_create_load', {
  p_origin: o.origin, p_destination: o.destination, p_equipment: o.equipment ?? null,
  p_rate: o.rate ?? null, p_miles: o.miles ?? null, p_commodity: o.commodity ?? null,
  p_pickup_date: o.pickupDate ?? null,
});

// ---- Load Intake (Inc 43) — normalized source model ----
export const LOAD_SOURCE_TYPES = [['partner_portal','Partner portal'],['staff_entered','Staff entered'],['licensed_integration','Licensed integration'],['official_api','Official API'],['uploaded_document','Uploaded document'],['imported','Imported (CSV)'],['unverified_external','Unverified external'],['quote_converted','Quote converted'],['recurring_lane','Recurring lane'],['duplicated','Duplicated'],['api_client','API client']];
export const createLoadSourced = (o = {}) => rpc('cc_create_load_sourced', { p: o });
export const loadIntakeList = (o = {}) => rpc('cc_load_intake_list', { p_source: o.source ?? null, p_verification: o.verification ?? null, p_status: o.status ?? null, p_limit: o.limit ?? 200 });
export const loadSetVerification = (id, verification, confidence) => rpc('cc_load_set_verification', { p_load: id, p_verification: verification, p_confidence: confidence ?? null });
// Matching engine (Inc 45/46) — Stage A eligibility + Stage B explainable ranking.
export const matchEligibility = (loadId) => rpc('cc_match_eligibility', { p_load: loadId });
export const matchRank = (loadId) => rpc('cc_match_rank', { p_load: loadId });
// Offers (Inc 47) — waves, expiry, carrier response.
export const offerSend = (loadId, carriers, rate, expiryMinutes) => rpc('cc_offer_send', { p_load: loadId, p_carriers: carriers, p_rate: rate ?? null, p_expiry_minutes: expiryMinutes ?? 60 });
export const loadOffers = (loadId) => rpc('cc_load_offers', { p_load: loadId });
export const carrierOffers = (limit) => rpc('cc_carrier_offers', { p_limit: limit ?? 50 });
export const offerRespond = (offerId, action, o = {}) => rpc('cc_offer_respond', { p_offer: offerId, p_action: action, p_reason: o.reason ?? null, p_counter: o.counter ?? null, p_message: o.message ?? null });
export const offersExpire = () => rpc('cc_offers_expire');
// Transactional booking (Inc 48/49) — accept books atomically; booking status = trip + checklist in one read.
export const bookingStatus = (loadId) => rpc('cc_booking_status', { p_load: loadId });
// Tracking + Control Tower (Inc 50/51) — consent-first, source-labeled locations.
export const tripSetTracking = (tripId, method) => rpc('cc_trip_set_tracking', { p_trip: tripId, p_method: method });
export const tripCheckin = (tripId, o = {}) => rpc('cc_trip_checkin', { p_trip: tripId, p_lat: o.lat ?? null, p_lng: o.lng ?? null, p_note: o.note ?? null, p_source: o.source ?? 'manual_checkin' });
export const controlTower = (limit) => rpc('cc_control_tower', { p_limit: limit ?? 100 });
export const partnerLoadStatus = (partnerLoadId) => rpc('cc_partner_load_status', { p_partner_load: partnerLoadId });
// AI Load Pilot — explainable take/negotiate/skip + carrier push ranking (deadhead + preferences aware).
export const loadAdvisor = (loadId, overrides) => rpc('cc_load_advisor', { p_load: loadId, p_overrides: overrides ?? {} });
export const setDispatchPrefs = (o) => rpc('cc_set_dispatch_prefs', { p: o ?? {} });
export const getDispatchPrefs = () => rpc('cc_get_dispatch_prefs');
// AI Load Pilot — fleet level: reverse advisor (best open loads for one carrier) + one-click greedy dispatch plan.
export const carrierBestLoads = (carrierId, limit) => rpc('cc_carrier_best_loads', { p_carrier: carrierId ?? null, p_limit: limit ?? 10 });
export const dispatchPlan = (maxLoads) => rpc('cc_dispatch_plan', { p_max_loads: maxLoads ?? 20 });
// Detention / dwell automation (Inc 52-53): real arrive/depart stamps; scan auto-drafts detention for review.
// WEB-2 — multi-level referral engine (flag: referral_program; production OFF until owner+legal approve).
export const myReferral = () => rpc('cc_my_referral');
export const claimReferral = (code) => rpc('cc_claim_referral', { p_code: code });
export const myReferralEarnings = (limit) => rpc('cc_my_referral_earnings', { p_limit: limit ?? 100 });
export const referralAccrue = () => rpc('cc_referral_accrue');
export const referralOverview = () => rpc('cc_referral_overview');
export const referralMarkPaid = (code) => rpc('cc_referral_mark_paid', { p_referrer_code: code });
// cww — referral payout requests (self-service payout with bank details; staff decide; decision recorded only)
export const referralRequestPayout = (details) => rpc('cc_referral_request_payout', { p_details: details });
export const myPayoutRequests = () => rpc('cc_my_payout_requests');
export const referralPayoutQueue = (status) => rpc('cc_referral_payout_queue', { p_status: status || 'open' });
// cxa — canonical industry rate standards (versioned, staff-editable; agreements auto-recorded at post)
// cxd — bank payment profiles (default rail; staff-verified; masked reads; transfers recorded-only)
// cxj — carrier services list (LIVE input to the auto-matching engine)
export const setMyServices = (arr) => rpc('cc_set_my_services', { p_services: arr });
export const myServices = () => rpc('cc_my_services');
// cxh — Amazon-style account health (live, itemized; violations ledger staff-issued)
export const accountHealth = (org) => rpc('cc_account_health', { p_org: org ?? null });
// bl_health_0703: the new 0-1000 engine (staff; shadow until the policy is published)
export const healthEngine = (org) => rpc('cc_health_engine', { p_org: org });
export const myAccountHealth = (org) => rpc('cc_my_account_health', { p_org: org ?? null });
// Mutual rating engine — trip-verified ratings (carrier↔broker/shipper).
export const rateCounterparty = (trip, stars, comment) => rpc('cc_rate_counterparty', { p_trip: trip, p_stars: stars, p_comment: comment ?? null });
export const myRating = () => rpc('cc_my_rating');
export const carrierRateableTrips = (limit) => rpc('cc_carrier_rateable_trips', { p_limit: limit ?? 10 });
export const orgRating = (org) => rpc('cc_org_rating', { p_org: org });
export const partnerRateableTrips = (limit = 20) => rpc('cc_partner_rateable_trips', { p_limit: limit });
// Post-a-Truck / Auto-Match v1
export const postTruck = (o) => rpc('cc_post_truck', { p: o ?? {} });
export const myTruckPostings = () => rpc('cc_my_truck_postings');
export const truckPostingMatches = (id) => rpc('cc_truck_posting_matches', { p_posting: id });
export const updateTruckPosting = (id, action, patch = null) => rpc('cc_update_truck_posting', { p_id: id, p_action: action, p_patch: patch });
// bl_avail_0320 (5 Sep 2026) — daily availability: one-tap "still available today" + the status the dashboard/board cards read.
export const confirmTruckPosting = (id) => rpc('cc_confirm_truck_posting', { p_id: id });
export const myAvailabilityStatus = () => rpc('cc_my_availability_status');
// bl_disp_0720 (17 Dec 2026) — per truck: posted / paused / on a load / backhaul, insured VINs not in Fleet, booking hold.
export const myAvailabilityTrucks = () => rpc('cc_my_availability_trucks');
export const updateTruckPostingPlace = (id, p) => rpc('cc_update_truck_posting_place', { p_id: id, p: p ?? {} });
// bl_avail_0322 — carrier's own "Not available / Available" toggle on a posting.
export const setTruckPostingAvailable = (id, available) => rpc('cc_set_truck_posting_available', { p_id: id, p_available: !!available });
// bl_avail_0329 — hours-of-service left on an availability post. The posting engine
// (cc_post_truck) does not take this field, so the carrier app sets it in a second call
// right after the post is created. FMCSA caps driving at 11 hours after 10 off duty, and
// the server enforces the 0-11 range; '' and undefined both mean "they did not say",
// which must reach the server as NULL rather than 0 — 0 hours left is a real answer.
export const setPostingHos = (id, hours, source) => rpc('cc_set_posting_hos', {
  p_id: id,
  p_hours: (hours === '' || hours == null) ? null : Number(hours),
  p_source: source || 'carrier',
});
export const scanTruckMatches = () => rpc('cc_scan_truck_matches');
// Expense tracker v1
export const expenseAdd = (o) => rpc('cc_expense_add', { p: o ?? {} });
export const expenseList = (month) => rpc('cc_expense_list', { p_month: month ?? null });
export const expenseDelete = (id) => rpc('cc_expense_delete', { p_id: id });
// IFTA + maintenance v1
export const iftaSet = (q, st, mi, gal) => rpc('cc_ifta_set', { p_quarter: q, p_state: st, p_miles: mi, p_gallons: gal ?? null });
export const iftaSummary = (q) => rpc('cc_ifta_summary', { p_quarter: q });
export const truckSetMaintenance = (id, service, insp) => rpc('cc_truck_set_maintenance', { p_truck: id, p_service: service ?? null, p_inspection: insp ?? null });
export const fleetMaintenance = () => rpc('cc_fleet_maintenance');
// Staff-only: change a user's login email/password (edge fn re-verifies staff)
export async function adminUserUpdate(o) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('admin-user-update', { body: o });
  if (error) throw error;
  if (data && data.error) throw new Error(data.error);
  return data;
}
export const adminNote = (action, target, note) => rpc('cc_admin_note', { p_action: action, p_target: target, p_note: note ?? null });
export const bookRequestCarrierPacket = (id) => rpc('cc_book_request_carrier_packet', { p_request: id });
export const accountHealthBoard = (limit = 100) => rpc('cc_account_health_board', { p_limit: limit });
export const issueViolation = (org, kind, severity, note) => rpc('cc_issue_violation', { p_org: org, p_kind: kind, p_severity: severity, p_note: note });
// Carrier Account Health engine, Phase 4 (bl_health_0711): items come only from the policy; a person decides
export const healthIssue = (org, policyKey, trip, note, evidence) => rpc('cc_health_issue', { p_org: org, p_policy_key: policyKey, p_trip: trip ?? null, p_note: note, p_evidence: evidence ?? {} });
export const healthDispute = (violation, message, attachments) => rpc('cc_health_dispute', { p_violation: violation, p_message: message, p_attachments: attachments ?? [] });
export const healthRequestExclusion = (trip, reason, note, attachments, metric) => rpc('cc_health_request_exclusion', { p_trip: trip, p_reason: reason, p_note: note, p_attachments: attachments ?? [], p_metric: metric ?? 'all' });
export const healthDecide = (kind, id, decision, reason) => rpc('cc_health_decide', { p_kind: kind, p_id: id, p_decision: decision, p_reason: reason });
export const healthAction = (org, level, reason, scope) => rpc('cc_health_action', { p_org: org, p_level: level, p_reason: reason, p_scope: scope ?? null });
export const healthActionLift = (action, reason) => rpc('cc_health_action_lift', { p_action: action, p_reason: reason });
// bl_health_0713 identity watch: staff confirm (verified) or keep the hold (fraud) on one identity check
export const healthIdentityDecide = (event, decision, method, note) => rpc('cc_health_identity_decide', { p_event: event, p_decision: decision, p_method: method, p_note: note });
// bl_health_0715 - LoadBoot Protected: staff log the call; restriction/suspension/deactivation wait 72 hours after it
export const healthProtectedCall = (org, reached, note) => rpc('cc_health_protected_call', { p_org: org, p_reached: reached, p_note: note });
export const healthQueue = (org) => rpc('cc_health_queue', { p_org: org ?? null });
export const healthPolicyRows = () => rpc('cc_health_policy_rows', {});
export const documentFile = (id) => rpc('cc_document_file', { p_document: id });
export const resolveViolation = (id, note) => rpc('cc_resolve_violation', { p_id: id, p_note: note ?? null });
// cxf — shipper<->broker bridge pipeline (request -> assign -> quote; CC controls + sees all)
export const assignShipment = (id, broker) => rpc('cc_assign_shipment', { p_id: id, p_broker: broker });
export const brokerShipmentInbox = () => rpc('cc_broker_shipment_inbox');
export const brokerQuoteShipment = (id, amount, note) => rpc('cc_broker_quote_shipment', { p_id: id, p_amount: amount, p_note: note ?? null });
export const deliveryDocPack = (trip) => rpc('cc_delivery_doc_pack', { p_trip: trip });
export const prebookCheck = (load, carrier) => rpc('cc_prebook_check', { p_load: load, p_carrier: carrier ?? null });
export const dispatchSheet = (trip) => rpc('cc_dispatch_sheet', { p_trip: trip });
// cxp — D4 rate confirmations (auto on booking; immutable; carrier acknowledges once)
export const myRateConfirmation = (trip) => rpc('cc_my_rate_confirmation', { p_trip: trip });
export const acknowledgeRC = (trip) => rpc('cc_acknowledge_rate_confirmation', { p_trip: trip });
// cxo — D3 master agreements (versioned; publish needs legal confirmation; accept once)
export const currentAgreement = (kind) => rpc('cc_current_agreement', { p_kind: kind });
export const acceptAgreement = (kind) => rpc('cc_accept_agreement', { p_kind: kind });
export const publishAgreement = (kind, version, legalOk) => rpc('cc_publish_agreement', { p_kind: kind, p_version: version, p_legal_ok: legalOk });
// cxn — D2 onboarding packets (per-role LEGAL/REQUIRED templates; CC verification)
export const myOnboardingPacket = () => rpc('cc_my_onboarding_packet');
export const onboardingSubmitItem = (key, ref, note) => rpc('cc_onboarding_submit_item', { p_key: key, p_ref: ref, p_note: note ?? null });
export const onboardingReviewItem = (org, key, action, note) => rpc('cc_onboarding_review_item', { p_org: org, p_key: key, p_action: action, p_note: note ?? null });
export const partnerSetStatus = (org, action, reason) => rpc('cc_partner_set_status', { p_org: org, p_action: action, p_reason: reason ?? null });
export const partnersAccounts = () => rpc('cc_partners_accounts', {});
export const partner360 = (org) => rpc('cc_partner_360', { p_org: org });
export const onboardingBoard = (kind) => rpc('cc_onboarding_board', { p_kind: kind ?? null });
export const shipperPostLoad = (p) => rpc('cc_shipper_post_load', { p });
// bl_ship_0491 — shipper two-lane onboarding (sections A–G, lane gates, agreements, locations, codes, brokers)
export const shipperOnboarding = () => rpc('cc_shipper_onboarding');
export const shipperItemSave = (key, data, confirm) => rpc('cc_shipper_item_save', { p_key: key, p_data: data || {}, p_confirm: !!confirm });
export const shipperAgreement = (kind) => rpc('cc_shipper_agreement', { p_kind: kind });
export const shipperAgreementSign = (kind, version, sha, name, title, consent) => rpc('cc_shipper_agreement_sign', { p_kind: kind, p_version: version, p_body_sha256: sha, p_signer_name: name, p_signer_title: title, p_consent: !!consent });
export const shipperAgreementCopy = (kind, version, org) => rpc('cc_shipper_agreement_copy', { p_kind: kind, p_version: version ?? null, p_org: org ?? null });  // bl_ship_0508
// bl_ship_0498: carrier accepts the Master Shipper–Carrier Terms once (owner/office user only)
export const carrierShipperTerms = () => rpc('cc_carrier_shipper_terms', {});
export const carrierShipperTermsSign = (version, sha, name, title, consent) => rpc('cc_carrier_shipper_terms_sign', { p_version: version, p_body_sha256: sha, p_signer_name: name, p_signer_title: title, p_consent: !!consent });
export const shipperFacilities = () => rpc('cc_shipper_facilities');
export const shipperFacilitySave = (p) => rpc('cc_shipper_facility_save', { p });
export const shipperFacilityArchive = (id) => rpc('cc_shipper_facility_archive', { p_id: id });
export const shipperPhoneCodeSend = () => rpc('cc_shipper_phone_code_send');
export const shipperCodeVerify = (code) => rpc('cc_shipper_code_verify', { p_code: code });
export const shipperBrokers = () => rpc('cc_shipper_brokers');
// staff (Command Center → Shipper 360)
export const shipperVerification = (org) => rpc('cc_shipper_verification', { p_org: org });
export const shipperCallbackStart = (org, phone, source, url) => rpc('cc_shipper_callback_start', { p_org: org, p_phone: phone, p_source: source, p_source_url: url ?? null });
export const shipperCallbackFail = (org, note) => rpc('cc_shipper_callback_fail', { p_org: org, p_note: note });
export const shipperLimitsLift = (org, reason) => rpc('cc_shipper_limits_lift', { p_org: org, p_reason: reason });
// bl_ship_0502 — registry check (staff): save/verify the state record, verify EIN/address proof against it, SEC-name email domain
export const shipperRegistryCheck = (org, data, verify) => rpc('cc_shipper_registry_check', { p_org: org, p_data: data || {}, p_verify: !!verify });
export const shipperDocVerify = (org, key, nameOk, addressOk) => rpc('cc_shipper_doc_verify', { p_org: org, p_key: key, p_name_matches: !!nameOk, p_address_matches: !!addressOk });
// bl_ship_0503 — Google Places phone suggestion (edge function holds the key; the DB enforces staff + the free-tier cap)
export const shipperPlacesLookup = async (org) => {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('places-lookup', { body: { org_id: org } });
  if (error) throw new Error((error && error.message) || 'Google lookup failed');
  return data;
};
export const shipperEmailDomainApprove = (org, domain, source, url, note) => rpc('cc_shipper_email_domain_approve', { p_org: org, p_domain: domain ?? null, p_source: source ?? null, p_source_url: url ?? null, p_note: note ?? null });
export const brokerClaimShipment = (id) => rpc('cc_broker_claim_shipment', { p_id: id });
export const brokerTenderShipment = (id, rate, acc) => rpc('cc_broker_tender_shipment', { p_id: id, p_rate: rate, p_accessorials: acc });
export const shipperMyShipments = () => rpc('cc_shipper_my_shipments');
export const shipmentPipeline = () => rpc('cc_shipment_pipeline');
// cxe — bridge trust signals (identity-safe, entitlement-gated)
export const brokerViewCarrier = (carrier) => rpc('cc_broker_view_carrier', { p_carrier: carrier });
export const carrierViewPoster = (load) => rpc('cc_carrier_view_poster', { p_load: load });
export const setMyPaymentProfile = (p) => rpc('cc_set_my_payment_profile', { p });
export const myPaymentProfile = () => rpc('cc_my_payment_profile');
export const paymentProfilesQueue = (status) => rpc('cc_payment_profiles_queue', { p_status: status || 'unverified' });
export const verifyPaymentProfile = (org, ok, note) => rpc('cc_verify_payment_profile', { p_org: org, p_ok: ok, p_note: note ?? null });
export const carrierPaymentProfile = (org) => rpc('cc_carrier_payment_profile', { p_org: org });
export const carrierFactoringSet = (p) => rpc('carrier_factoring_set', { p });
// bl_fin_0299 — complete/update the FACTOR's remit-to (ACH) after the NOA is verified; keeps NOA status, flags for staff
export const carrierFactoringRemitUpdate = (p) => rpc('carrier_factoring_remit_update', { p });
// bl_pay_0669: a verify needs HOW it was checked (factor_call / factor_email / factor_portal); a reject or a release review may leave it null
export const ccFactoringVerify = (org, ok, note, method) => rpc('cc_factoring_verify', { p_org: org, p_ok: ok, p_note: note ?? null, p_method: method ?? null });
// bl_pay_0671: staff verify / reject a carrier's CHANGED factor bank (brokers keep the verified one until then)
export const ccFactoringRemitVerify = (org, ok, note, method) => rpc('cc_factoring_remit_verify', { p_org: org, p_ok: ok, p_note: note ?? null, p_method: method ?? null });
export const ccOnboardingRemind = (org, doc) => rpc('cc_onboarding_remind', { p_org: org, p_doc: doc ?? null });
export const ccOnboardingReminderStatus = (org) => rpc('cc_onboarding_reminder_status', { p_org: org });
export const ccFleetTruckRemind = (org) => rpc('cc_fleet_truck_remind', { p_org: org });
export const ccFleetTruckReminderStatus = (org) => rpc('cc_fleet_truck_reminder_status', { p_org: org });
export const carrierFactoringPacket = (trip) => rpc('carrier_factoring_packet', { p_trip: trip });
export const carrierFactoringBrokers = () => rpc('carrier_factoring_brokers');
export const carrierFactoringBrokerSet = (broker, direct) => rpc('carrier_factoring_broker_set', { p_broker: broker, p_direct: direct });
// bl_pay_0670: "some brokers factor, some direct" — must the carrier choose for this load's / offer's broker before booking?
export const carrierFactoringAsk = (o = {}) => rpc('carrier_factoring_ask', { p_load: o.load ?? null, p_offer: o.offer ?? null });
export const payTripMarkSent = (trip, receiptPath, receiptName, paymentRef) => rpc('pay_trip_mark_sent', { p_trip: trip, p_receipt_path: receiptPath, p_receipt_name: receiptName, p_payment_ref: paymentRef ?? null, p_method: 'bank_transfer' });
export const payRequestReminder = (kind, ref) => rpc('pay_request_reminder', { p_kind: kind, p_ref: ref });
export const carrierEldSetup = (provider, rotate, apiToken, orgName) => rpc('carrier_eld_setup', { p_provider: provider ?? 'generic', p_rotate: !!rotate, p_api_token: apiToken ?? null, p_org_name: orgName ?? null });
// bl_eld_0297 — read-only status for the card (no insert side-effect) + disconnect
export const carrierEldStatus = () => rpc('carrier_eld_status', {});
export const carrierEldDisconnect = (provider) => rpc('carrier_eld_disconnect', { p_provider: provider });
export const carrierAccountingExport = (from, to) => rpc('carrier_accounting_export', { p_from: from ?? null, p_to: to ?? null });
export const carrierFuelImport = (rows) => rpc('carrier_fuel_import', { p_rows: rows });
export const carrierAssignSuggestions = () => rpc('carrier_assignment_suggestions', {});
export const carrierFleetPlan = () => rpc('carrier_fleet_plan', {});
export const carrierFleetOptimization = (days) => rpc('carrier_fleet_optimization', { p_days: days ?? 90 });
export const qboAuthUrl = (redirect) => rpc('qbo_auth_url', { p_redirect: redirect ?? null });
export const qboStatus = () => rpc('qbo_status');
export const trustProfile = (org) => rpc('cc_trust_profile', { p_org: org });
export const myTrustProfile = () => rpc('cc_my_trust_profile');
export const myHazmatReadiness = () => rpc('cc_my_hazmat_readiness');
export const myApprovedPartners = () => rpc('cc_my_approved_partners');
export const marketingIntel = (days = 30) => rpc('cc_marketing_intel', { p_days: days });
export const rateStandards = () => rpc('cc_rate_standards');
export const setRateStandard = (k, v) => rpc('cc_set_rate_standard', { p_key: k, p_value: v });
export const rateStandardsList = () => rpc('cc_rate_standards');
export const ccCarrierBackoffice = (id, quarter) => rpc('cc_carrier_backoffice', { p_carrier: id, p_quarter: quarter ?? null });
export const referralPayoutDecide = (id, action, note) => rpc('cc_referral_payout_decide', { p_id: id, p_action: action, p_note: note ?? null });
// Inc 64 — Business Intelligence: staff-gated executive summary + trend series over real tables.
export const biExecutiveSummary = (from, to) => rpc('cc_bi_executive_summary', { p_from: from ?? null, p_to: to ?? null });
export const biTimeseries = (metric, days = 30) => rpc('cc_bi_timeseries', { p_metric: metric, p_days: days });
// Inc 66 — saved reports & snapshots (staff-only, self-scoped).
export const reportsList = () => rpc('cc_reports');
export const reportSave = (def) => rpc('cc_report_save', { p: def });
export const reportDelete = (id) => rpc('cc_report_delete', { p_id: id });
export const reportRun = (id) => rpc('cc_report_run', { p_id: id });
export const reportSnapshots = (id, limit = 20) => rpc('cc_report_snapshots', { p_id: id, p_limit: limit });
// Inc 67 — carrier performance scorecard (deterministic, explainable). Carrier self / staff any carrier.
export const carrierScorecard = (carrier, days = 90) => rpc('cc_carrier_scorecard', { p_carrier: carrier ?? null, p_days: days });
export const carrierScorecardRanking = (days = 90, limit = 25) => rpc('cc_carrier_scorecard_ranking', { p_days: days, p_limit: limit });
// Inc 68 — broker SLA & on-time analytics. Broker self / staff any broker.
export const brokerSla = (partner, days = 90) => rpc('cc_broker_sla', { p_partner: partner ?? null, p_days: days });
export const brokerSlaRanking = (days = 90, limit = 25) => rpc('cc_broker_sla_ranking', { p_days: days, p_limit: limit });
// Inc 70 — notification backbone: unified per-user in-app feed + staff broadcast.
export const myNotifications = (limit = 50) => rpc('cc_my_notifications', { p_limit: limit });
export const markMyNotification = (id) => rpc('cc_mark_my_notification', { p_id: id });
export const notifyBroadcast = (payload) => rpc('cc_notify_broadcast', { p: payload });
// Inc 71 — saved-report digest cadence (owner sets; service-role cron runs cc_digest_run_due).
export const reportSetSchedule = (id, schedule) => rpc('cc_report_set_schedule', { p_id: id, p_schedule: schedule });
// Carrier Portal A1 — dashboard aggregate (account status + setup gaps + notifications + KPIs + active trips).
export const carrierDashboard = () => rpc('cc_carrier_dashboard');
// Carrier Portal A2 — decision-complete load detail (accessorials/windows/terms; broker identity hidden).
export const carrierLoadDetail = (loadId) => rpc('cc_load_detail', { p_load: loadId });
// Carrier Portal A3 — emergency / delivery-reschedule request (proof + reason + defined category); staff review.
export const tripEmergencyRequest = (payload) => rpc('cc_trip_emergency_request', { p: payload });
export const tripMyEmergencies = (limit = 50) => rpc('cc_trip_my_emergencies', { p_limit: limit });
export const emergencyReview = (id, approve, note) => rpc('cc_emergency_review', { p_id: id, p_approve: approve, p_note: note ?? null });
export const emergencyQueue = (status = 'open', limit = 100) => rpc('cc_emergency_queue', { p_status: status, p_limit: limit });
// Carrier Portal A4 (Fleet) — equipment service / maintenance log (self-scoped).
export const fleetServiceAdd = (payload) => rpc('cc_fleet_service_add', { p: payload });
export const fleetServiceList = (truckId = null, limit = 100) => rpc('cc_fleet_service_list', { p_truck: truckId, p_limit: limit });
export const fleetServiceDelete = (id) => rpc('cc_fleet_service_delete', { p_id: id });
// Carrier Portal A5 (Finance) — employee payroll / salary management (self-scoped).
export const payrollAdd = (payload) => rpc('cc_payroll_add', { p: payload });
export const payrollList = (from = null, to = null) => rpc('cc_payroll_list', { p_from: from, p_to: to });
export const payrollMarkPaid = (id, paid = true) => rpc('cc_payroll_mark_paid', { p_id: id, p_paid: paid });
export const payrollDelete = (id) => rpc('cc_payroll_delete', { p_id: id });
// Inc 63 — workflow builder: validated step-graphs, versioned publish, simulation (no side effects) + guarded live runs.
export const workflowSave = (o) => rpc('cc_workflow_save', { p: o });
export const workflowSetStatus = (id, action) => rpc('cc_workflow_set_status', { p_id: id, p_action: action });
export const workflowsList = (status) => rpc('cc_workflows', { p_status: status ?? null });
export const workflowRun = (id, event, mode) => rpc('cc_workflow_run', { p_id: id, p_event: event ?? {}, p_mode: mode ?? 'simulation' });
export const workflowRuns = (id, limit) => rpc('cc_workflow_runs', { p_id: id, p_limit: limit ?? 30 });
// Inc 56 — finance lifecycle: receivables/payables aging, invoice-prep pipeline, reconciliation.
export const financeReceivables = () => rpc('cc_finance_receivables');
export const financePayables = () => rpc('cc_finance_payables');
export const invoicePrepQueue = (limit) => rpc('cc_invoice_prep_queue', { p_limit: limit ?? 50 });
export const financeReconcile = (from, to) => rpc('cc_finance_reconcile', { p_from: from ?? null, p_to: to ?? null });
// Inc 55 — carrier P&L + expenses (honest labels; est_profit is an ESTIMATE).
export const carrierPnl = (from, to, carrierId) => rpc('cc_carrier_pnl', { p_from: from ?? null, p_to: to ?? null, p_carrier: carrierId ?? null });
export const carrierAddExpense = (o) => rpc('cc_carrier_add_expense', { p: o });
export const carrierExpenses = (from, to, limit) => rpc('cc_carrier_expenses', { p_from: from ?? null, p_to: to ?? null, p_limit: limit ?? 200 });
export const carrierDeleteExpense = (id) => rpc('cc_carrier_delete_expense', { p_id: id });
// Inc 54 — broker documents + update-request workflows.
export const partnerChecklistSubmit = (itemId, ref, note) => rpc('cc_partner_checklist_submit', { p_item: itemId, p_ref: ref, p_note: note ?? null });
export const loadChecklistReview = (itemId, verdict, reason) => rpc('cc_load_checklist_review', { p_item: itemId, p_verdict: verdict, p_reason: reason ?? null });
export const requestUpdate = (subjectType, subjectId, partnerOrg, request, due) => rpc('cc_request_update', { p_subject_type: subjectType, p_subject_id: subjectId, p_partner: partnerOrg, p_request: request, p_due: due ?? null });
export const updateRequests = (status, limit) => rpc('cc_update_requests', { p_status: status ?? 'open', p_limit: limit ?? 100 });
export const partnerUpdateRequests = (status) => rpc('cc_partner_update_requests', { p_status: status ?? null });
export const partnerRespondUpdate = (id, response) => rpc('cc_partner_respond_update', { p_id: id, p_response: response });
export const resolveUpdateRequest = (id, action) => rpc('cc_resolve_update_request', { p_id: id, p_action: action ?? 'resolve' });
export const tripArrive = (tripId, stop, freeMinutes) => rpc('cc_trip_arrive', { p_trip: tripId, p_stop: stop, p_free_minutes: freeMinutes ?? 120 });
export const tripArriveGps = (tripId, stop, lat, lng, freeMinutes) => rpc('cc_trip_arrive_gps', { p_trip: tripId, p_stop: stop, p_lat: lat ?? null, p_lng: lng ?? null, p_free_minutes: freeMinutes ?? 120 });
export const tripSetStopCoords = (tripId, plat, plng, dlat, dlng) => rpc('cc_trip_set_stop_coords', { p_trip: tripId, p_plat: plat ?? null, p_plng: plng ?? null, p_dlat: dlat ?? null, p_dlng: dlng ?? null });
export const carrierRequestAccessorial = (trip, kind, note, amount) => rpc('cc_carrier_request_accessorial', { p_trip: trip, p_kind: kind, p_note: note ?? null, p_amount: amount ?? null });
export const tripAccessorials = (tripId) => rpc('cc_trip_accessorials', { p_trip: tripId });
export const pocketCancelTrip = (trip, reason) => rpc('cc_pocket_cancel_trip', { p_trip: trip, p_reason: reason });
export const cancelPreview = (trip) => rpc('cc_cancel_preview', { p_trip: trip });
export const tripPickupStatus = (trip) => rpc('cc_trip_pickup_status', { p_trip: trip });
export const myCancellationRate = () => rpc('cc_my_cancellation_rate');
export const partnerEligibleCarriers = (load) => rpc('cc_partner_eligible_carriers', { p_load: load });
export const partnerOfferSend = (load, carriers, rate, expiryMinutes) => rpc('cc_partner_offer_send', { p_load: load, p_carriers: carriers, p_rate: rate ?? null, p_expiry_minutes: expiryMinutes ?? 15 });
export const partnerCancelLoad = (load, reason, repost = true) => rpc('cc_partner_cancel_load', { p_load: load, p_reason: reason, p_repost: repost });
export const partnerLoadCancellations = (load) => rpc('cc_partner_load_cancellations', { p_load: load });
export const partnerCancellations = (limit) => rpc('cc_partner_cancellations', { p_limit: limit ?? 50 });
export const pocketUploadTripDoc = (o = {}) => rpc('cc_pocket_upload_trip_doc', { p_trip: o.trip, p_kind: o.kind, p_path: o.path, p_file_name: o.fileName ?? 'proof', p_content_type: o.contentType ?? null, p_size: o.size ?? null });
export const claimBundle = (id) => rpc('cc_claim_bundle', { p_id: id });
export const partnerClaims = () => rpc('cc_partner_claims', {});
export const partnerReviewClaim = (id, action, note) => rpc('cc_partner_review_claim', { p_id: id, p_action: action, p_note: note ?? null });
export const claimEscalate = (id) => rpc('cc_claim_escalate', { p_id: id });
export const supportDecideClaim = (id, verdict, amount, note) => rpc('cc_support_decide_claim', { p_id: id, p_verdict: verdict, p_amount: amount ?? null, p_note: note ?? null });
// ---- Manual payment rails (Phase 0 payment engine — bl_pay_0065) ----
export const payInstructions = (kind, ref) => rpc('pay_instructions', { p_kind: kind, p_ref: ref });
export const payFeeInvoiceLink = (id) => rpc('pay_fee_invoice_link', { p_invoice: id });   // bl_stripe_0350
export const payMarkSent = (o = {}) => rpc('pay_mark_sent', { p_kind: o.kind, p_ref: o.ref, p_receipt_path: o.receiptPath, p_receipt_name: o.receiptName ?? 'receipt', p_payment_ref: o.paymentRef ?? null, p_method: o.method ?? null });
export const payConfirmReceived = (id) => rpc('pay_confirm_received', { p_id: id });
export const payMyTransfers = () => rpc('pay_my_transfers', {});
export const ccPayPendingFees = () => rpc('cc_pay_pending_fees', {});
export const payDueItems = () => rpc('pay_due_items', {});
export const payDispute = (kind, ref, note) => rpc('pay_dispute', { p_kind: kind, p_ref: ref, p_note: note ?? null });
export const ccLoadStops = (load) => rpc('cc_load_stops', { p_load: load });
export const tripStopsProgress = (trip) => rpc('cc_trip_stops_progress', { p_trip: trip });
export const agentCarrierDirectory = () => rpc('cc_agent_carrier_directory');
export const agentChainStatus = () => rpc('agent_chain_status', {});
export const agentFeed = () => rpc('agent_feed', {});
export const agentReferralActivity = (limit) => rpc('agent_referral_activity', { p_limit: limit || 40 });  // bl_agent_0403
export const agentOnboardingStatus = () => rpc('agent_onboarding_status', {});
// bl_agent_0617: a refused save comes back as {ok:false,error} (not an exception, so the server can log the
// attempt). Turn it into the same thrown Error every caller already shows.
export const agentSaveOnboarding = async (p, submit) => {
  const r = await rpc('agent_save_onboarding', { p, p_submit: !!submit });
  if (r && r.ok === false) { const e = new Error(r.error || 'Could not save.'); e.code = r.code; e.rpc = 'agent_save_onboarding'; throw e; }
  return r;
};
export const ccAgentsQueue = () => rpc('cc_agents_queue', {});
export const ccAgentDecide = (user, action, note) => rpc('cc_agent_decide', { p_user: user, p_action: action, p_note: note ?? null });
export const isMyOrgAgent = () => rpc('is_my_org_agent', {});
export const agentPayoutCenter = () => rpc('agent_payout_center', {});
export const agentRequestPayout = () => rpc('agent_request_payout', {});
export const agentConfirmPayoutReceived = (id) => rpc('agent_confirm_payout_received', { p_id: id });
export const agentSendInvite = (side, email, name) => rpc('agent_send_invite', { p_side: side, p_email: email, p_name: name ?? null });
export const agentMsgSend = (body) => rpc('agent_msg_send', { p_body: body });
export const agentMsgList = () => rpc('agent_msg_list', {});
export const ccAgentMsgs = (user) => rpc('cc_agent_msgs', { p_user: user });
export const ccAgentMsgSend = (user, body) => rpc('cc_agent_msg_send', { p_user: user, p_body: body });
export const agentClaimUpline = (code) => rpc('agent_claim_upline', { p_code: code });
// bl_agent_0402 — referral track opt-in / intent, and the silent post-login claim of a signup ?ref code
export const agentReferralOptIn = () => rpc('agent_referral_opt_in', {});
export const agentSetIntent = (intent) => rpc('agent_set_intent', { p_intent: intent });
export const claimPendingReferral = (code) => rpc('claim_pending_referral', { p_code: code || null });
export const ccAgentsList = () => rpc('cc_agents_list', {});
export const ccAgent360 = (user) => rpc('cc_agent_360', { p_user: user });
export const ccAgentReferralActivity = (user, limit) => rpc('cc_agent_referral_activity', { p_user: user, p_limit: limit || 60 });  // bl_agent_0406
export const ccAgentNotifySend = (user, title, body, email) => rpc('cc_agent_notify_send', { p_user: user, p_title: title, p_body: body, p_email: !!email });
export const ccAgentDocReview = (user, doc, action, reason) => rpc('cc_agent_doc_review', { p_user: user, p_doc: doc, p_action: action, p_reason: reason ?? null });
// Per-item packet reminder from Broker 360 (in-app + branded email to every member).
export const partnerPacketRemind = (org, key) => rpc('cc_partner_packet_remind', { p_org: org, p_key: key });
export const prefsProfileStrength = () => rpc('cc_prefs_profile_strength');
export const prefsSaveSection = (section, payload) => rpc('cc_prefs_save_section', { p_section: section, p: payload ?? {} });
// Account deletion (Google Play requires an in-app route, not just an email address).
// Request + staff-completed erase — see migrations bl_priv_0211/0212 for why it is
// not an instant wipe (legal retention on freight and tax records).
export const requestAccountDeletion = (reason) => rpc('request_account_deletion', { p_reason: reason ?? null });
export const cancelAccountDeletion = () => rpc('cancel_account_deletion');
export const myAccountDeletionStatus = () => rpc('my_account_deletion_status');
export const ccAccountDeletionQueue = () => rpc('cc_account_deletion_queue');
export const ccAccountDeletionProcess = async (id, action, note) => {
  const result = await rpc('cc_account_deletion_process', { p_id: id, p_action: action, p_note: note ?? null });
  const expectedStatus = action === 'reject' ? 'rejected' : 'completed';
  if (!result || result.ok !== true || result.error || result.status !== expectedStatus) {
    const error = new Error(result?.error || 'Account deletion was not completed.');
    error.code = result?.code || 'ACCOUNT_DELETION_INCOMPLETE';
    throw error;
  }
  return result;
};
// bl_priv_0437 — Deletion desk (CC → Deletion requests). One enriched read + the per-file erasure review.
export const ccAccountDeletions = (view) => rpc('cc_account_deletions', { p_view: view || 'open' });
// bl_acct_0550 — carrier exit hold, for requests filed before it existed (new requests get it automatically).
export const ccAccountExitHoldApply = (requestId) => rpc('cc_account_exit_hold_apply', { p_request: requestId });
export const ccErasureItems = (requestId) => rpc('cc_erasure_items', { p_request_id: requestId });
export const ccErasureDecide = (requestId, itemKey, decision, retentionClass, retainUntil, note) =>
  rpc('cc_erasure_decide', { p_request_id: requestId, p_item_key: itemKey, p_decision: decision,
    p_retention_class: retentionClass ?? null, p_retain_until: retainUntil ?? null, p_note: note ?? null });
// erasure-purge removes the storage objects staff marked "remove". The server decides what; we only pass the request id.
export async function ccErasurePurge(requestId) {
  const sb = await getClient();
  const { data: { session } } = await sb.auth.getSession();
  let r;
  try {
    r = await fetch(sb.supabaseUrl + '/functions/v1/erasure-purge', { method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: sb.supabaseKey, Authorization: 'Bearer ' + ((session && session.access_token) || '') },
      body: JSON.stringify({ request_id: requestId, dry_run: false }) });
  } catch (_) { const e = new Error('File purge is not reachable.'); e.code = 'PURGE_NOT_LIVE'; throw e; }
  if (r.status === 404) { const e = new Error('File purge is not live on this environment.'); e.code = 'PURGE_NOT_LIVE'; throw e; }
  let body = null; try { body = await r.json(); } catch (_) {}
  if (!r.ok || !body || body.error) { const e = new Error((body && body.error) || 'File purge failed.'); e.code = (body && body.error) || 'PURGE_FAILED'; throw e; }
  return body;
}
export const ccAgentPayoutVerify = (user, ok, note) => rpc('cc_agent_payout_verify', { p_user: user, p_ok: ok, p_reason: note ?? null });
// Alternative ("Other") payout methods: ask the agent for the exact missing receiving
// fields, and record a reviewer's assessment of the rail itself (separate from verifying
// the account numbers, which stays ccAgentPayoutVerify).
export const ccAgentPayoutRequestDetails = (user, fields, note) => rpc('cc_agent_payout_request_details', { p_user: user, p_fields: fields, p_note: note ?? null });
export const ccAgentPayoutApproveMethod = (user, note) => rpc('cc_agent_payout_approve_method', { p_user: user, p_note: note ?? null });
// ---- Dispatcher (salaried) operational system ----
export const dispatcherApply = (p, submit) => rpc('dispatcher_apply', { p, p_submit: !!submit });
// bl_disp_0304: identity document supplied AFTER the application was submitted (the form is gone by then).
// Merges into skills server-side so nothing else on the profile is overwritten.
export const dispatcherSubmitId = (path, name) => rpc('dispatcher_submit_id', { p_path: path, p_name: name || null });
// bl_disp_0306 — the skills test is a timed, in-portal assessment. The clock, the single attempt and
// the answer key all live on the server; the client only renders and reports what the candidate did.
export const dispatcherTestMy = () => rpc('dispatcher_test_my', {});
export const dispatcherTestStart = () => rpc('dispatcher_test_start', {});
export const dispatcherTestSave = (q, answer, seconds, paste) => rpc('dispatcher_test_save', { p_question: q, p_answer: answer, p_seconds: seconds || 0, p_paste: paste || 0 });
export const dispatcherTestSubmit = (integrity) => rpc('dispatcher_test_submit', { p_integrity: integrity || {} });
export const ccDispatcherTestInvite = (user, minutes, startHours) => rpc('cc_dispatcher_test_invite', { p_user: user, ...(minutes ? { p_minutes: minutes } : {}), ...(startHours ? { p_start_hours: startHours } : {}) });   // bl_disp_0553: omitted = DB default (75 min; bl_disp_0602: 5 days to start)
// bl_disp_0602 — duplicate applications: the record behind an application + management's decision ('allow' | 'reactivate_original')
export const ccDispatcherIdentity = (user) => rpc('cc_dispatcher_identity', { p_user: user });
export const ccDispatcherDuplicateResolve = (user, action, note) => rpc('cc_dispatcher_duplicate_resolve', { p_user: user, p_action: action, p_note: note ?? null });
export const ccDispatcherTestReview = (user) => rpc('cc_dispatcher_test_review', { p_user: user });
export const ccDispatcherTestScore = (attempt, scores, decision, note) => rpc('cc_dispatcher_test_score', { p_attempt: attempt, p_scores: scores || {}, p_decision: decision || null, p_note: note || null });
export const ccDispatcherTestSendScore = (attempt) => rpc('cc_dispatcher_test_send_score', { p_attempt: attempt });
export const dispatcherMyStatus = () => rpc('dispatcher_my_status', {});
// bl_disp_0610 — dispatcher phone verification by a WhatsApp one-time code. The code is sent by the
// dispatcher-phone-otp edge function (it never reaches the browser); the person types it back through the RPC.
export const dispatcherPhoneStatus = (phone) => rpc('dispatcher_phone_status', { p_phone: phone || null });
export const dispatcherPhoneCode = (code) => rpc('dispatcher_phone_code', { p_code: String(code || '') });
export const dispatcherPhoneCall = (phone) => rpc('dispatcher_phone_call', { p_phone: phone || null });   // bl_disp_0611 — voice-call fallback
export async function dispatcherPhoneSend(phone) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('dispatcher-phone-otp', { body: { phone: phone || null } });
  if (error) return { ok: false, why: 'Could not send the code right now. Please try again in a minute.' };
  return data || { ok: false, why: 'Could not send the code right now. Please try again in a minute.' };
}
export const ccDispatcherPhone = (user) => rpc('cc_dispatcher_phone', { p_user: user });
export const ccDispatcherPhoneVerify = (user, note) => rpc('cc_dispatcher_phone_verify', { p_user: user, p_note: note || '' });
export const ccDispatcherPhoneConfig = (p) => rpc('cc_dispatcher_phone_config', { p: p || {} });
export const dispatcherReapply = (check) => rpc('dispatcher_reapply', { p_check: !!check }); // bl_disp_0318
export const ccDispatchersList = () => rpc('cc_dispatchers_list', {});
// bl_disp_0313 — roster at scale: server-side search / stage / keyset paging + one stats call.
export const ccDispatchersPage = (o = {}) => rpc('cc_dispatchers_page', { p_q: o.q || null, p_status: o.status || null, p_before: o.before || null, p_before_id: o.beforeId || null, p_limit: o.limit || 50, p_user: o.user || null });
export const ccDispatchersStats = () => rpc('cc_dispatchers_stats', {});
// bl_disp_0615 — who said they can work on-site at the Lahore office (read-only list)
export const ccDispatchersOnsiteLahore = () => rpc('cc_dispatchers_onsite_lahore', {});
// bl_disp_0621 — reject list in CC: the read, safe devices, lifting a wrong reject-list block
export const ccDispatcherRejectList = () => rpc('cc_dispatcher_reject_list', {});
export const ccDeviceSafelistSet = (key, note, remove) => rpc('cc_device_safelist_set', { p_key: key, p_note: note ?? null, p_remove: !!remove });
export const ccDispatcherUnblock = (user, note) => rpc('cc_dispatcher_unblock', { p_user: user, p_note: note });
// bl_disp_0622 — reject list: add / remove an ID number, phone or e-mail by hand
export const ccDispatcherBlocklistAdd = (kind, value, reason) => rpc('cc_dispatcher_blocklist_add', { p_kind: kind, p_value: value, p_reason: reason });
export const ccDispatcherBlocklistRemove = (id) => rpc('cc_dispatcher_blocklist_remove', { p_id: id });
// dispatchers-roster.js (15 Sep) needs these two; RPCs exist on staging + prod.
export const ccDispatchersBoard = (perStage) => rpc('cc_dispatchers_board', { p_per_stage: perStage || 14 });
export const ccDispatcherPayouts = (status, limit) => rpc('cc_dispatcher_payouts', { p_status: status ?? null, p_limit: limit || 200 });
export const ccDispatcherActivity = (user, limit) => rpc('cc_dispatcher_activity', { p_user: user, p_limit: limit || 40 });   // bl_disp_0317 — Dispatcher 360 timeline
export const ccDispatcher360 = (user) => rpc('cc_dispatcher_360', { p_user: user });
export const ccDispatcherDecide = (user, action, note) => rpc('cc_dispatcher_decide', { p_user: user, p_action: action, p_note: note ?? null });
// bl_disp_0378 — structured reject reasons. Called BEFORE decide('reject'): cc_dispatcher_decide
// keeps its 3-argument signature, so CC and the DB can be deployed in either order.
export const ccDispatcherSetRejectReasons = (user, reasons) => rpc('cc_dispatcher_set_reject_reasons', { p_user: user, p_reasons: Array.isArray(reasons) ? reasons : [] });
export const ccDispatcherAssign = (dispatcher, carrierOrg, sop) => rpc('cc_dispatcher_assign', { p_dispatcher: dispatcher, p_carrier_org: carrierOrg, p_sop: sop ?? {} });
export const ccDispatcherSop = (assignment, sop) => rpc('cc_dispatcher_sop', { p_assignment: assignment, p_sop: sop ?? {} });
// bl_disp_0555 — availability gate + call rule: desk config (modes), CC-editable call reasons, the carrier's own gate read
export const ccDispDeskConfig = () => rpc('cc_disp_desk_config');
export const ccDispDeskConfigSet = (key, value) => rpc('cc_disp_desk_config_set', { p_key: key, p_value: value ?? null });
export const ccDispCallReasons = () => rpc('cc_disp_call_reasons');
export const ccDispCallReasonSet = (p) => rpc('cc_disp_call_reason_set', { p: p ?? {} });
export const carrierAvailabilityGate = () => rpc('carrier_availability_gate');
export const ccDispatcherUnassign = (assignment, reason, pause) => rpc('cc_dispatcher_unassign', { p_assignment: assignment, p_reason: reason ?? null, p_pause: !!pause });
// bl_disp_0605 — dispatcher resigned: ends carriers, releases line/mailbox/WhatsApp, locks portal (hello@), emails, re-opens carriers
export const ccDispatcherResign = (user, note) => rpc('cc_dispatcher_resign', { p_user: user, p_note: note ?? null });
// bl_disp_0534 — staff clear the carrier-unreachable flag by hand (the carrier reached LoadBoot somewhere the rule cannot see)
export const ccDispatcherUnreachableClear = (assignment, note) => rpc('cc_dispatcher_unreachable_clear', { p_assignment: assignment, p_note: note ?? null });
export const ccDispatcherSalarySet = (user, base, perTruck, currency) => rpc('cc_dispatcher_salary_set', { p_user: user, p_base: base, p_per_truck: perTruck, p_currency: currency ?? 'PKR' });
export const ccDispatcherSalaryRun = (user, period, bonus, kpi, note) => rpc('cc_dispatcher_salary_run', { p_user: user, p_period: period, p_bonus: bonus ?? 0, p_kpi: kpi ?? {}, p_note: note ?? null });
export const ccDispatcherSalaryStatus = (id, status) => rpc('cc_dispatcher_salary_status', { p_id: id, p_status: status });
export const ccCarrierPrefs = (carrier) => rpc('cc_carrier_prefs', { p_carrier: carrier });
// bl_comp_0664: what FMCSA holds on file for the carrier's liability insurance, from the daily check.
export const ccCarrierInsuranceFiling = (carrier) => rpc('cc_carrier_insurance_filing', { p_carrier: carrier });
// bl_comp_0666 — insurance ID cards as VIN proof (Carrier 360 → VIN proof)
export const ccVinProofList = (carrier) => rpc('cc_vin_proof_list', { p_carrier: carrier });
export const ccVinProofAdd = (carrier, document, vins, note) => rpc('cc_vin_proof_add', { p_carrier: carrier, p_document: document, p_vins: vins ?? null, p_note: note ?? null });
export const ccVinProofAskAgain = (carrier, document, reason) => rpc('cc_vin_proof_ask_again', { p_carrier: carrier, p_document: document, p_reason: reason });
// ---- Dispatcher Workspace (bl_disp_0288) — assignment-scoped server-side ----
export const dispatcherWorkspaceFeed = () => rpc('dispatcher_workspace_feed', {});
export const dispatcherSetAvailability = (truck, p) => rpc('dispatcher_set_availability', { p_truck: truck, p: p ?? {} });
// bl_disp_0459 — dispatcher fills the carrier profile (blanks only; provenance stamped server-side)
export const dispatcherCarrierGaps = (assignment) => rpc('dispatcher_carrier_gaps', { p_assignment: assignment });
export const dispatcherCarrierFill = (assignment, tbl, field, value, truck) => rpc('dispatcher_carrier_fill', { p_assignment: assignment, p_tbl: tbl, p_field: field, p_value: value, p_truck: truck || null });
export const ccCarrierFieldSources = (orgId) => rpc('cc_carrier_field_sources', { p_org: orgId });
export const ccEldConnections = (orgId = null) => rpc('cc_eld_connections', { p_org: orgId });   // bl_eld_0638 — staff, read-only, never a token
// bl_disp_0501 — hold a carrier from the dispatcher "Choose your carrier" list (visible, locked). on: true/false, null = read
export const ccCarrierDispatchHold = (orgId, on, reason) => rpc('cc_carrier_dispatch_hold', { p_org: orgId, p_on: on === undefined ? null : on, p_reason: reason || null });
export const ccCarrierDispatchVisibility = (orgId, mode, reason) => rpc('cc_carrier_dispatch_visibility', { p_org: orgId, p_mode: mode || null, p_reason: reason || null });   // bl_disp_0525 open|hold|hidden
export const dispatcherLogBooking = (p) => rpc('dispatcher_log_booking', { p: p ?? {} });
export const dispatcherBookingUpdate = (id, p) => rpc('dispatcher_booking_update', { p_id: id, p: p ?? {} });
export const dispatcherBookingEvent = (booking, kind, note, location, eta) => rpc('dispatcher_booking_event', { p_booking: booking, p_kind: kind, p_note: note ?? null, p_location: location ?? null, p_eta: eta ?? null });
export const dispatcherBookingTimeline = (booking) => rpc('dispatcher_booking_timeline', { p_booking: booking });
export const dispatcherBrokerUpsert = (p) => rpc('dispatcher_broker_upsert', { p: p ?? {} });
export const dispatcherBrokerDelete = (id) => rpc('dispatcher_broker_delete', { p_id: id });
export const dispatcherThreadList = (assignment, limit) => rpc('dispatcher_thread_list', { p_assignment: assignment, p_limit: limit ?? 200 });
// bl_thread_0569: optional reply-to message id + staff department (support|dispatch_ops|compliance|billing|safety)
export const dispatcherThreadSend = (assignment, body, opts) => {
  const p = { p_assignment: assignment, p_body: body };
  if (opts && opts.replyTo) p.p_reply_to = opts.replyTo;
  if (opts && opts.dept) p.p_dept = opts.dept;
  if (opts && opts.attachments && opts.attachments.length) p.p_attachments = opts.attachments;   // bl_thread_0646: photos, files, voice notes
  // bl_disp_0572: the conduct guard refuses the insert (nothing is sent); log the attempt for staff review —
  // the server re-checks the text itself, so this can only record what the guard really blocked.
  return rpc('dispatcher_thread_send', p).catch((e) => {
    if (e && typeof e.message === 'string' && e.message.indexOf('BLOCKED —') === 0) {
      rpc('contact_guard_report', { p_channel: 'thread', p_body: body, p_target: assignment }).catch(() => {});
    }
    throw e;
  });
};
export const carrierMyDispatcher = () => rpc('carrier_my_dispatcher', {});
export const ccDispatcherSetTerms = (user, pct, trialStart, trialEnd) => rpc('cc_dispatcher_set_terms', { p_user: user, p_commission_pct: pct, p_trial_start: trialStart ?? null, p_trial_end: trialEnd ?? null });
export const ccDispatcherBookings = (o = {}) => rpc('cc_dispatcher_bookings', { p_user: o.user ?? null, p_status: o.status ?? null, p_limit: o.limit ?? 200 });
export const ccDispatcherBookingDecide = (id, action, note) => rpc('cc_dispatcher_booking_decide', { p_id: id, p_action: action, p_note: note ?? null });
export const ccDispatcherCommissionStatus = (id, status, note) => rpc('cc_dispatcher_commission_status', { p_id: id, p_status: status, p_note: note ?? null });
export const ccDispatcherCommissionList = (user) => rpc('cc_dispatcher_commission_list', { p_user: user ?? null });
// ---- bl_disp_0300 hardening — reads, acks, pause, queue, payout ----
export const dispatcherThreadMarkRead = (assignment) => rpc('dispatcher_thread_mark_read', { p_assignment: assignment });
// ---- bl_ui_0650 — translate a message in the dispatcher thread. msgLangGet throws where the server does not have
// the feature yet (the chat then shows no "Translate"); threadTranslate always answers { ok, text, src, same } | { ok:false, error }.
export const msgLangGet = () => rpc('msg_lang_get', {});
export const msgLangSet = (lang) => rpc('msg_lang_set', { p_lang: lang });
export async function threadTranslate(messageId, lang) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('thread-translate', { body: { message_id: messageId, lang } });
  if (error || !data) return { ok: false, error: 'Could not translate right now. Try again.' };
  return data;
}
export const ccDispatcherQueue = () => rpc('cc_dispatcher_queue', {});
export const ccDispatcherCommissionPay = (ids, p) => rpc('cc_dispatcher_commission_pay', { p_ids: ids, p: p ?? {} });
export const carrierMyDispatcherBookings = (limit) => rpc('carrier_my_dispatcher_bookings', { p_limit: limit ?? 100 });
export const carrierDispatcherAck = (assignment) => rpc('carrier_dispatcher_ack', { p_assignment: assignment });
export const carrierDispatcherPause = (assignment, pause, reason) => rpc('carrier_dispatcher_pause', { p_assignment: assignment, p_pause: !!pause, p_reason: reason ?? null });
// bl_disp_0408 — carrier Dispatcher tab (dedicated-dispatcher desk) + CC contact release
export const carrierDispatcherDesk = () => rpc('carrier_dispatcher_desk', {});
export const carrierDispatcherChangeRequest = (reason) => rpc('carrier_dispatcher_change_request', { p_reason: reason ?? null });
export const ccDispatcherContactRelease = (assignment, release, note) => rpc('cc_dispatcher_contact_release', { p_assignment: assignment, p_release: release !== false, p_note: note ?? null });
export const ccDispatcherDelaySet = (carrierOrg, reason, note, etaDays) => rpc('cc_dispatcher_delay_set', { p_carrier_org: carrierOrg, p_reason: reason ?? null, p_note: note ?? null, p_eta_days: etaDays ?? null });   // bl_disp_0410
export const ccDispatcherResendIntro = (assignment) => rpc('cc_dispatcher_resend_intro', { p_assignment: assignment });
// bl_disp_0442 — "Choose your carrier": the Carrier Fleet Book inside the dispatcher portal.
// Candidate side (eligibility is decided server-side: passed test released, or trial/verified with no carrier).
export const dispatcherCarrierOptions = () => rpc('dispatcher_carrier_options', {});
// bl_fill_0534 — "Suggest change" on a locked carrier field (dispatcher → carrier / staff confirms)
export const dispatcherFieldSuggest = (assignment, tbl, field, value, reason, truck) => rpc('dispatcher_field_suggest', { p_assignment: assignment, p_tbl: tbl, p_field: field, p_value: value, p_reason: reason, p_truck: truck ?? null });
export const dispatcherFieldSuggestions = (assignment) => rpc('dispatcher_field_suggestions', { p_assignment: assignment });
export const pocketFieldSuggestions = () => rpc('cc_pocket_field_suggestions', {});
export const pocketFieldSuggestionDecide = (id, accept) => rpc('cc_pocket_field_suggestion_decide', { p_id: id, p_accept: !!accept });
export const pocketFieldSources = () => rpc('cc_pocket_field_sources', {});   // bl_pref_0536 — who set my fields (role + date, dispatcher name)
export const ccFieldSuggestions = (orgId) => rpc('cc_field_suggestions', { p_org: orgId });
export const ccFieldSuggestionDecide = (id, accept, note) => rpc('cc_field_suggestion_decide', { p_id: id, p_accept: !!accept, p_note: note ?? null });
// bl_fill_0535 — field candidates extracted from a dialer call (nothing saves without a click)
export const dispatcherCallFieldsRequest = (callId) => rpc('dispatcher_call_fields_request', { p_call: callId });
export const dispatcherCallFields = (callId) => rpc('dispatcher_call_fields', { p_call: callId });
export const dispatcherCallFieldApply = (candidateId, action, value) => rpc('dispatcher_call_field_apply', { p_candidate: candidateId, p_action: action, p_value: value ?? null });
export const dispatcherChooseCarrier = (org, note) => rpc('dispatcher_choose_carrier', { p_org: org, p_note: note ?? null });
export const dispatcherWithdrawChoice = () => rpc('dispatcher_withdraw_choice', {});
// Staff side: the queue of choices and the one-step decision (accept = trial + assign; decline = candidate chooses again).
export const ccDispatcherChoices = (status, user) => rpc('cc_dispatcher_choices', { p_status: status ?? 'pending', p_user: user ?? null });
export const ccDispatcherChoiceDecide = (id, action, note, sop) => rpc('cc_dispatcher_choice_decide', { p_id: id, p_action: action, p_note: note ?? null, p_sop: sop ?? {} });
// The contact-conduct terms a candidate accepts before the first choice (server holds the text + version).
export const dispatcherAcceptConductTerms = () => rpc('dispatcher_accept_conduct_terms', {});
// bl_disp_0443 §11 — how many carriers this dispatcher may hold (policy + own numbers).
export const dispatcherCapacity = () => rpc('dispatcher_capacity', {});
// bl_disp_0443 — carrier report → permanent block. Carrier side + staff queue and decision.
export const carrierReportDispatcher = (kind, channel, contact, detail) => rpc('carrier_report_dispatcher', { p_kind: kind, p_channel: channel ?? null, p_contact: contact ?? null, p_detail: detail ?? null });
export const ccDispatcherReports = (status, user) => rpc('cc_dispatcher_reports', { p_status: status ?? 'open', p_user: user ?? null });
export const ccDispatcherReportDecide = (id, action, note) => rpc('cc_dispatcher_report_decide', { p_id: id, p_action: action, p_note: note ?? null });
export const carrierBookingAck = (booking, ok, note) => rpc('carrier_booking_ack', { p_booking: booking, p_ok: !!ok, p_note: note ?? null });
// ---- Dispatcher Workspace P1 (bl_disp_0289) — board / posting / KPIs, acting for an assigned carrier ----
export const dispatcherBoard = (org, limit) => rpc('dispatcher_board', { p_org: org, p_limit: limit ?? 20 });
export const dispatcherLoadDetail = (org, load) => rpc('dispatcher_load_detail', { p_org: org, p_load: load });
export const dispatcherRequestBook = (org, load, note) => rpc('dispatcher_request_book', { p_org: org, p_load: load, p_note: note ?? null });
export const dispatcherPostTruck = (org, p) => rpc('dispatcher_post_truck', { p_org: org, p: p ?? {} });
// bl_disp_0549 — dispatcher posts a 3rd-party load (DAT/Truckstop/…) ON his carrier's LoadBoot board; the carrier
// decides with "I'll take it" / Decline, acceptance opens a dispatcher_bookings row (pending_rc) for the RC flow.
export const dispatcherPostLoad = (org, p) => rpc('dispatcher_post_load', { p_org: org, p: p ?? {} });
export const dispatcherUpdateLoad = (load, p) => rpc('dispatcher_update_load', { p_load: load, p: p ?? {} });
export const dispatcherWithdrawLoad = (load, reason) => rpc('dispatcher_withdraw_load', { p_load: load, p_reason: reason ?? null });
export const dispatcherMyPosts = (org, limit) => rpc('dispatcher_my_posts', { p_org: org ?? null, p_limit: limit ?? 100 });
export const dispatcherBrokerScreen = (mc) => rpc('dispatcher_broker_screen', { p_mc: mc });
export const carrierDispatcherLoadDecide = (load, action, reason, truck) => rpc('carrier_dispatcher_load_decide', { p_load: load, p_action: action, p_reason: reason ?? null, p_truck: truck ?? null });
export const ccDispatcherPosts = (o = {}) => rpc('cc_dispatcher_posts', { p_org: o.org ?? null, p_user: o.user ?? null, p_limit: o.limit ?? 100 });
// bl_disp_0551 — "seen" ping from the carrier app (board | detail), staff hide/unhide/delete/restore, staff alert to the dispatcher
export const carrierDispatcherPostSeen = (load, kind) => rpc('carrier_dispatcher_post_seen', { p_load: load, p_kind: kind || 'board' });
export const ccDispatcherPostAction = (load, action, reason) => rpc('cc_dispatcher_post_action', { p_load: load, p_action: action, p_reason: reason ?? null });
export const ccDispatcherPostAlert = (load, message) => rpc('cc_dispatcher_post_alert', { p_load: load, p_message: message });
export const dispatcherUpdatePosting = (org, id, action) => rpc('dispatcher_update_posting', { p_org: org, p_id: id, p_action: action });
export const dispatcherPostingMatches = (org, id) => rpc('dispatcher_posting_matches', { p_org: org, p_id: id });
export const dispatcherMyKpis = (days) => rpc('dispatcher_my_kpis', { p_days: days ?? 30 });
// bl_disp_0484 — help / feedback / one-tap mood from the daily trial report (kind: help | feedback | mood)
export const dispatcherTrialFeedback = (kind, mood, note) => rpc('disp_trial_feedback', { p_kind: kind, p_mood: mood ?? null, p_note: note ?? null });
// bl_train_0548 — is this session (or the carrier a dispatcher has open) a demo / training account? Drives the banner.
export const sessionDemoState = (org) => rpc('cc_session_demo_state', { p_org: org ?? null });
export const ccDispatcherTrialReports = (user, limit) => rpc('cc_dispatcher_trial_reports', { p_user: user, p_limit: limit ?? 30 });   // bl_disp_0485
export const ccDispatcherTrialAck = (kind, id, undo) => rpc('cc_dispatcher_trial_ack', { p_kind: kind, p_id: id, p_undo: !!undo });
export const ccDispatcherKpis = (user, days) => rpc('cc_dispatcher_kpis', { p_user: user, p_days: days ?? 30 });
// ---- bl_disp_0290 — real-trip tools behind an approved booking ----
export const dispatcherTrip = (org, trip) => rpc('dispatcher_trip', { p_org: org, p_trip: trip });
export const dispatcherTripAction = (org, trip, action, p) => rpc('dispatcher_trip_action', { p_org: org, p_trip: trip, p_action: action, p: p ?? {} });
export const partnerUpdateLoad = (load, p) => rpc('partner_update_load', { p_load: load, p });
export const partnerLoadChangeRequest = (load, request) => rpc('partner_load_change_request', { p_load: load, p_request: request });
export const ccOutreachStats = (days) => rpc('cc_outreach_stats', { p_days: days ?? 30 });
export const ccOutreachCrm = (days) => rpc('cc_outreach_crm', { p_days: days ?? 30 });
export const ccOutreachControl = (action, value) => rpc('cc_outreach_control', { p_action: action, p_value: value ?? null });
export const ccOutreachToday = () => rpc('cc_outreach_today', {});
export const ccOutreachTemplates = () => rpc('cc_outreach_templates', {});
export const ccOutreachTemplatePreview = (id) => rpc('cc_outreach_template_preview', { p_id: id });
export const ccOutreachTemplateSave = (o) => rpc('cc_outreach_template_save', { p_audience: o.audience, p_day: o.day, p_subject: o.subject, p_html: o.html ?? null, p_active: o.active ?? true });
export const ccOutreachLog = (filter, limit) => rpc('cc_outreach_log', { p_filter: filter || 'all', p_limit: limit ?? 100 });
// Paged/filterable replacement for ccOutreachLog. The old RPC is hard-capped at 500 rows
// with no offset, so the CC delivery log could only ever show one truncated page of a
// 13,000-row table. Left in place so an un-deployed Command Center keeps working.
export const ccOutreachLogPage = (o) => rpc('cc_outreach_log_page', {
  p_filter: (o && o.filter) || 'all', p_kind: (o && o.kind) || null,
  p_days: (o && o.days) ?? 30, p_q: (o && o.q) || null,
  p_limit: (o && o.limit) ?? 50, p_offset: (o && o.offset) ?? 0 });
// Broker vs carrier side by side: list size, how much of it has ever been reached,
// where the drip stands, and the runway to finish the untouched remainder.
export const ccOutreachAudience = (days) => rpc('cc_outreach_audience', { p_days: days ?? 30 });
// ---- Live chat (CC inbox; bl_chat_0157/0158) ----
export const ccLcList = (status, search) => rpc('cc_lc_list', { p_status: status || 'open', p_search: search ?? null });
export const ccLcGet = (id) => rpc('cc_lc_get', { p_id: id });
export const ccLcReply = (id, body) => rpc('cc_lc_reply', { p_id: id, p_body: body });
export const ccLcSetStatus = (id, status) => rpc('cc_lc_set_status', { p_id: id, p_status: status });
export const ccLcStats = () => rpc('cc_lc_stats', {});
export const ccLcMisses = () => rpc('cc_lc_misses', {});
export const ccLcTeach = (missId, patterns, answer) => rpc('cc_lc_teach', { p_miss_id: missId ?? null, p_patterns: patterns, p_answer: answer });
export const ccLcMissDismiss = (missId) => rpc('cc_lc_miss_dismiss', { p_miss_id: missId });
export const ccLcAssign = (id, take) => rpc('cc_lc_assign', { p_id: id, p_take: take !== false });
export const ccLcCannedList = () => rpc('cc_lc_canned_list', {});
export const ccLcCannedSave = (title, body) => rpc('cc_lc_canned_save', { p_title: title, p_body: body });
export const ccLcCannedDelete = (id) => rpc('cc_lc_canned_delete', { p_id: id });
export const ccRetellCallback = (o) => rpc('cc_retell_callback', { p_to: o.to, p_name: o.name ?? null, p_topic: o.topic ?? null, p_role: o.role ?? null, p_context: o.context ?? null, p_when: o.when ?? null });
export const ccLcCalls = () => rpc('cc_lc_calls', {});
// Riley control plane (bl_voice_0458): CC → Riley. Reads are RPCs; anything that touches Retell goes through the
// staff-gated retell-admin edge function (pg_net cannot PATCH, and the Retell key must never reach the browser).
export const ccRileyCalls = (limit) => rpc('cc_riley_calls', { p_limit: limit ?? 120 });
export const ccRileySettingsGet = () => rpc('cc_riley_settings_get', {});
export const ccRileySettingsSet = (p) => rpc('cc_riley_settings_set', { p });
export const ccRileyPromptsGet = () => rpc('cc_riley_prompts_get', {});
export const ccRileyPromptSave = (key, beginMessage, generalPrompt) => rpc('cc_riley_prompt_save', { p_key: key, p_begin_message: beginMessage ?? null, p_general_prompt: generalPrompt });
export const ccRileyPromptRestore = (historyId) => rpc('cc_riley_prompt_restore', { p_history_id: historyId });
export const ccRileyCallbackDone = (id, note) => rpc('cc_riley_callback_done', { p_id: id, p_note: note ?? null });
// bl_voice_0530 — hand an open callback from the line to a dispatcher (their dialer → Callbacks, alert + e-mail)
export const ccRileyCallbackDispatchers = () => rpc('cc_riley_callback_dispatchers', {});
export const ccRileyCallbackAssign = (id, dispatcher, note) => rpc('cc_riley_callback_assign', { p_id: id, p_dispatcher: dispatcher, p_note: note ?? null });
export const ccRileyPlanCreate = (org, reason, note, lang) => rpc('cc_riley_plan_create', { p_org: org, p_reason: reason, p_note: note ?? null, p_lang: lang || 'en' });   // bl_voice_0483
// bl_voice_0555 — a call to someone else (for a carrier, or a custom call with no carrier) + the number pre-check
export const ccRileyPlanCreateTarget = (org, reason, note, lang, t) => rpc('cc_riley_plan_create_target', { p_org: org ?? null, p_reason: reason || 'custom', p_note: note ?? null, p_lang: lang || 'en',
  p_target_kind: 'third_party', p_to_number: t.number, p_target_name: t.name, p_target_org: t.org ?? null, p_target_role: t.role, p_target_tz: t.tz ?? null });
export const ccRileyNumberCheck = (number) => rpc('cc_riley_number_check', { p_number: number });
export const ccRileyPlans = (status, limit, org) => rpc('cc_riley_plans', { p_status: status ?? null, p_limit: limit ?? 100, p_org: org ?? null });
export const ccRileyPlan = (id) => rpc('cc_riley_plan', { p_id: id });
export const ccRileyPlanSet = (id, action, note) => rpc('cc_riley_plan_set', { p_id: id, p_action: action, p_note: note ?? null });
export const ccCarrierLoginStatus = (org) => rpc('cc_carrier_login_status', { p_org: org });   // bl_ux_0486 — Carrier 360 live / last seen
export const ccCarriersLoginStatus = (orgs) => rpc('cc_carriers_login_status', { p_orgs: orgs || [] });   // bl_ux_0504 — Carriers list presence, one call per page
// bl_onb_0490 — carrier phone verification by voice code (carrier app card + Carrier 360 pill)
export const carrierPhoneStatus = () => rpc('carrier_phone_status', {});
export const carrierPhoneCall = (phone) => rpc('carrier_phone_call', { p_phone: phone || null });
export const carrierPhoneCode = (code) => rpc('carrier_phone_code', { p_code: code });
export const carrierContactPrefsSet = (sms, whatsapp) => rpc('carrier_contact_prefs_set', { p_sms: !!sms, p_whatsapp: !!whatsapp });   // bl_onb_0598
export const ccCarrierPhoneStatus = (org) => rpc('cc_carrier_phone_status', { p_org: org });
export const ccRileyPlanBook = (id, when, force) => rpc('cc_riley_plan_book', { p_id: id, p_when: when ?? null, p_force: !!force });   // bl_voice_0485
export const ccRileyFollowupAct = (id, action, payload) => rpc('cc_riley_followup_act', { p_id: id, p_action: action, p_payload: payload || {} });
export const rileyAdmin = async (op, body = {}) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('retell-admin', { body: { op, ...body } });
  if (error) {
    // supabase-js hides the JSON body of a non-2xx response behind error.context
    let msg = (error && error.message) || 'Riley request failed';
    try { const j = error.context && (await error.context.json()); if (j && j.error) msg = j.error + (j.detail ? ' — ' + (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)).slice(0, 300) : ''); } catch (_) {}
    throw new Error(msg);
  }
  if (data && data.error) throw new Error(data.error);
  return data;
};
export const ccLcPresenceGet = () => rpc('cc_lc_presence_get', {});
export const ccLcPresenceSet = (available, name, designation, alertEmail) => rpc('cc_lc_presence_set', { p_available: available, p_name: name ?? null, p_designation: designation ?? null, p_alert_email: alertEmail ?? null });
// Live chat v2 (bl_lc_0312): presence heartbeat (45 s while the CC view is open), staff typing
// signal (throttle 3 s), and "hand back to AI" after a human takeover.
export const ccLcHeartbeat = () => rpc('cc_lc_heartbeat', {});
export const ccLcTyping = (id) => rpc('cc_lc_typing', { p_id: id });
export const ccLcBotResume = (id) => rpc('cc_lc_bot_resume', { p_id: id });
// bl_brain_0474: the Ops Brain on one live chat — ask for a staff-only draft, read what the brain did here.
export const ccLcAssist = (id) => rpc('cc_lc_assist', { p_id: id });
export const ccLcBrain = (id) => rpc('cc_lc_brain', { p_id: id });

// ---- AI Brain control plane (bl_brain_0472; CC screen bl_brain_0474). Every RPC re-checks settings.manage. ----
export const ccBrainOverview = () => rpc('cc_brain_overview', {});
export const ccBrainJobs = (limit, source, status) => rpc('cc_brain_jobs', { p_limit: limit ?? 60, p_source: source ?? null, p_status: status ?? null });
export const ccBrainJob = (id) => rpc('cc_brain_job', { p_id: id });
export const ccBrainChats = (limit) => rpc('cc_brain_chats', { p_limit: limit ?? 100 });   // bl_brain_0479: live-chat jobs joined to their conversation
export const ccBrainConfigSet = (patch) => rpc('cc_brain_config_set', { p_patch: patch || {} });
export const ccBrainCreditSet = (patch) => rpc('cc_brain_credit_set', { p: patch || {} });   // bl_ai_0531: Console balance, reserve, credit rows
export const ccBrainPermSet = (key, patch) => rpc('cc_brain_perm_set', { p_key: key, p_patch: patch || {} });
export const ccBrainPermAdd = (kind, name, label, description, patch) => rpc('cc_brain_perm_add', { p_kind: kind, p_name: name, p_label: label, p_description: description ?? null, p_patch: patch || {} });
export const ccBrainPermDelete = (key) => rpc('cc_brain_perm_delete', { p_key: key });
export const ccBrainPermLog = (limit) => rpc('cc_brain_perm_log', { p_limit: limit ?? 100 });
export const ccBrainFindings = (status, limit) => rpc('cc_brain_findings', { p_status: status ?? null, p_limit: limit ?? 100 });
export const ccBrainFindingSet = (id, status) => rpc('cc_brain_finding_set', { p_id: id, p_status: status });
export const ccBrainFacts = () => rpc('cc_brain_facts', {});
export const ccBrainFactSet = (key, value, note) => rpc('cc_brain_fact_set', { p_key: key, p_value: value, p_note: note ?? null });
export const ccBrainTest = (question, lang) => rpc('cc_brain_test', { p_question: question, p_lang: lang || 'en' });
export const reviewAccessorial = (id, action, amount, note) => rpc('cc_review_accessorial', { p_id: id, p_action: action, p_amount: amount ?? null, p_note: note ?? null });
export const accessorialQueue = (limit) => rpc('cc_accessorial_queue', { p_limit: limit ?? 100 });
export const tripDepart = (tripId, stop, lat, lng) => rpc('cc_trip_depart', { p_trip: tripId, p_stop: stop, p_lat: lat ?? null, p_lng: lng ?? null });
export const detentionScan = (ratePerHour) => rpc('cc_detention_scan', { p_rate_per_hour: ratePerHour ?? 50 });
export const exceptionCenter = (status, limit) => rpc('cc_exception_center', { p_status: status ?? 'open', p_limit: limit ?? 100 });

// ---- privileged actions ----
export const reviewDocument = (documentId, decision, note) =>
  rpc('admin_review_document', { p_document: documentId, p_decision: decision, p_note: note ?? null });
// What a certificate of insurance actually covers — read while reviewing it, recorded by
// the reviewer looking at the document. This is what feeds cc_vin_coverage, the truck
// form's green/red banner and the LB001 gate on posting (bl_coi_0234).
export const coiPanel = (documentId) => rpc('cc_coi_panel', { p_document: documentId });
// Documents that reach us by email rather than through the portal (bl_doc_0248).
export const staffUploadDocument = (o = {}) => rpc('cc_staff_upload_document', {
  p_carrier: o.carrier, p_type: o.type, p_path: o.path, p_file_name: o.fileName,
  p_source: o.source ?? 'email', p_source_note: o.sourceNote ?? null,
});
export const documentProvenance = (documentId) => rpc('cc_document_provenance', { p_document: documentId });
// Danger zone. Records the request and raises it with staff — nothing deactivates on its
// own, which is what the screen has always promised (bl_acc_0243).
export const requestAccountAction = (action, reason) =>
  rpc('cc_request_account_action', { p_action: action, p_reason: reason ?? null });
export const accountRequests = (status, limit) =>
  rpc('cc_account_requests', { p_status: status ?? 'open', p_limit: limit ?? 100 });
export const resolveAccountRequest = (id, status, note) =>
  rpc('cc_resolve_account_request', { p_id: id, p_status: status, p_note: note ?? null });
// bl_acct_0700 — Account requests desk (pause / close) and the carrier's own withdraw.
export const ccAccountRequestsDesk = (view) => rpc('cc_account_requests_desk', { p_view: view ?? 'open' });
export const ccAccountRequestAct = (id, act, note) =>
  rpc('cc_account_request_act', { p_id: id, p_act: act, p_note: note ?? null });
export const withdrawAccountRequest = (action) => rpc('cc_withdraw_account_request', { p_action: action });
export const accountCloseState = () => rpc('cc_account_close_state', {});
export const reopenAccount = () => rpc('cc_reopen_account', {});
export const setCoiCoverage = (o = {}) => rpc('cc_set_coi_coverage', {
  p_org: o.org, p_mode: o.mode, p_vins: o.vins ?? null,
  p_document: o.document ?? null, p_expiry: o.expiry ?? null, p_note: o.note ?? null,
});
// bl_comp_0545 — "Request VIN schedule from carrier" (catalog key document.coi_vins.request)
export const coiRequestVins = (org) => rpc('cc_coi_request_vins', { p_org: org });

export const assignRole = (o) => rpc('admin_assign_role', {
  p_user: o.userId, p_role_key: o.roleKey, p_scope_type: o.scopeType,
  p_org: o.org ?? null, p_carrier_org: o.carrierOrg ?? null, p_load: o.load ?? null,
});
export const revokeRole = (assignmentId) => rpc('admin_revoke_role', { p_assignment: assignmentId });
export const setStaffStatus = (userId, status) =>
  rpc('admin_set_staff_status', { p_user: userId, p_status: status });
export const revokeStaffSessions = (userId) =>
  rpc('admin_revoke_staff_sessions', { p_user: userId });

// ---- loads write control (V1 dispatch) ----
export const assignLoad = (loadId, carrierId) => rpc('cc_assign_load', { p_load: loadId, p_carrier: carrierId });
export const setLoadStatus = (loadId, status) => rpc('cc_set_load_status', { p_load: loadId, p_status: status });

// ---- Automation Core (ac_v1) — tasks board + operational health (flag: automation_core_enabled) ----
export const listTasks = (o = {}) => rpc('cc_list_tasks', { p_status: o.status ?? 'open', p_limit: o.limit ?? 100 });
export const completeTask = (taskId) => rpc('cc_complete_task', { p_task: taskId });
export const startTask = (taskId) => rpc('cc_task_start', { p_task: taskId });
// Reversal + recovery controls (audit 2026-07-21)
export const invoiceVoid = (id, reason) => rpc('cc_invoice_void', { p_invoice: id, p_reason: reason });
export const invoiceCredit = (id, amount, reason) => rpc('cc_invoice_credit', { p_invoice: id, p_amount: amount, p_reason: reason });
export const tripRevert = (id, toStatus, reason) => rpc('cc_trip_revert', { p_trip: id, p_to_status: toStatus, p_reason: reason });
export const agentSuspend = (userId, suspend, reason) => rpc('cc_agent_suspend', { p_user: userId, p_suspend: suspend, p_reason: reason });
export const invoiceSendReminder = (id, note) => rpc('cc_invoice_send_reminder', { p_invoice: id, p_note: note ?? null });
export const invoiceLookup = (no) => rpc('cc_invoice_lookup', { p_no: no });
// fee-invoice approval queue (bl_stripe_0346) — drafts wait here until the owner approves.
export const feeInvoiceQueue = () => rpc('cc_fee_invoice_queue');
export const feeInvoiceApprove = (id, note) => rpc('cc_fee_invoice_approve', { p_invoice: id, p_note: note ?? null });
export const feeInvoiceReject = (id, reason) => rpc('cc_fee_invoice_reject', { p_invoice: id, p_reason: reason });

// carrier auto-pay (bl_stripe_0348). The bank authorisation itself happens on a Stripe-hosted
// page — LoadBoot never handles the account numbers.
export const payAutopayStatus = () => rpc('pay_autopay_status');
export const payAutopayDisable = () => rpc('pay_autopay_disable');
export async function payAutopayStart() {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('stripe-autopay', { body: {} });
  if (error) throw new Error(error.message || 'Could not start bank authorisation');
  if (!data || !data.url) throw new Error((data && data.error) || 'Stripe did not return a setup link');
  return data.url;
}
export const tripNotifyParties = (tripId, target, note) => rpc('cc_trip_notify_parties', { p_trip: tripId, p_target: target ?? 'both', p_note: note ?? null });
export const automationHealth = () => rpc('cc_automation_health');

// ---- Wave 1 CRM (flag: crm_enabled) ----
export const crmOverview = () => rpc('cc_crm_overview');
export const crmListLeads = (o = {}) => rpc('cc_crm_list_leads', { p_stage: o.stage ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const crmGetLead = (id) => rpc('cc_crm_get_lead', { p_lead: id });
export const crmCreateLead = (o = {}) => rpc('cc_crm_create_lead', { p_title: o.title, p_company: o.company ?? null, p_source: o.source ?? null, p_value: o.value ?? null });
export const crmSetLeadStage = (id, stageKey) => rpc('cc_crm_set_lead_stage', { p_lead: id, p_stage_key: stageKey });
export const crmAddActivity = (id, kind, body) => rpc('cc_crm_add_activity', { p_lead: id, p_kind: kind, p_body: body, p_due_at: null });

// ---- Wave 2 Carrier Onboarding & Compliance (flag: compliance_enabled) ----
export const complianceOverview = () => rpc('cc_compliance_overview');
export const listOnboarding = (o = {}) => rpc('cc_list_onboarding', { p_stage: o.stage ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getCarrierCompliance = (carrierId) => rpc('cc_get_carrier_compliance', { p_carrier: carrierId });
export const ccDocSmsStatus = (org) => rpc('cc_doc_sms_status', { p_org: org });   // bl_dial_0540 (N): decision texts under each document
export const startOnboarding = (carrierId) => rpc('cc_start_onboarding', { p_carrier: carrierId });
export const setCompliance = (o = {}) => rpc('cc_set_compliance', { p_carrier: o.carrier, p_requirement_key: o.requirement, p_status: o.status, p_expiry: o.expiry ?? null, p_note: o.note ?? null });
export const decideOnboarding = (carrierId, decision, note) => rpc('cc_decide_onboarding', { p_carrier: carrierId, p_decision: decision, p_note: note ?? null });
export const scanExpiring = (days) => rpc('cc_scan_expiring', { p_days: days ?? 30 });

// ---- Wave 3 Loads / Dispatch / Trips (flag: dispatch_enabled) ----
export const dispatchOverview = () => rpc('cc_dispatch_overview');
export const listTrips = (o = {}) => rpc('cc_list_trips', { p_status: o.status ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getTrip = (tripId) => rpc('cc_get_trip', { p_trip: tripId });
export const createTrip = (o = {}) => rpc('cc_create_trip', {
  p_load: o.load, p_carrier: o.carrier ?? null, p_driver_name: o.driverName ?? null,
  p_driver_phone: o.driverPhone ?? null, p_truck: o.truck ?? null,
  p_scheduled_pickup: o.scheduledPickup ?? null, p_scheduled_delivery: o.scheduledDelivery ?? null,
});
export const advanceTrip = (tripId, status, note, location) => rpc('cc_advance_trip', { p_trip: tripId, p_status: status, p_note: note ?? null, p_location: location ?? null });
export const addTripNote = (tripId, note, location) => rpc('cc_add_trip_note', { p_trip: tripId, p_note: note, p_location: location ?? null });

// ---- Shared mailbox (bl_mail_0335) ----
// Inbound mail ingested by cc_mail_ingest, surfaced in the CC Mailbox (#mailbox).
// NOTE ON SENDING: mailDraftSave only ever writes a draft — it never puts mail on the wire.
// mailSend is the single call that does, and the server gates it on comm.manage. Do not
// "simplify" these two into one function.
export const mailStats = () => rpc('cc_mail_stats');
export const mailList = (o = {}) => rpc('cc_mail_list', {
  p_limit: o.limit ?? 50,
  p_mailbox: o.mailbox ?? null,
  p_search: o.search ?? null,
  p_before: o.before ?? null,
  p_folder: o.folder ?? 'inbox',          // inbox | system | all (bl_mail_0471)
  p_role: o.role ?? null,                 // carrier | broker | shipper | dispatcher | unknown … (bl_mail_0578)
  p_view: o.view ?? null,                 // needs_reply | mine | late | waiting | done (bl_mail_0578)
});
// bl_mail_0577 — phase 2: owner, status, reply deadline per conversation
export const mailWorkCounts = () => rpc('cc_mail_work_counts');
export const mailRoleCounts = (mailbox) => rpc('cc_mail_role_counts', { p_mailbox: mailbox ?? null });
export const mailOwners = () => rpc('cc_mail_owners');
export const mailAssign = (threads, owner) => rpc('cc_mail_assign', { p_threads: threads, p_owner: owner ?? null });
export const mailSetStatus = (threads, status) => rpc('cc_mail_set_status', { p_threads: threads, p_status: status });
export const mailViewing = (thread) => rpc('cc_mail_viewing', { p_thread: thread });
// Move a whole thread between Inbox and System (comm.manage, audited). System = auto-read, not counted.
export const mailSetFolder = (thread, folder) => rpc('cc_mail_set_folder', { p_thread: thread, p_folder: folder });
export const mailThread = (thread, markRead = true) => rpc('cc_mail_thread', { p_thread: thread, p_mark_read: markRead !== false });
// bl_mail_0582 — sender's LoadBoot record beside an open conversation (comm.view, read-only).
export const mailSenderCard = (thread) => rpc('cc_mail_sender_card', { p_thread: thread });
// bl_mail_0583 — attachments in this thread that can be fetched from the mail server (IMAP-connected mailboxes,
// today dispatch@) + the carrier owner's user id for "Attach to carrier" (documents.review).
export const mailAttachments = (thread, org) => rpc('cc_mail_attachments', { p_thread: thread, p_org: org ?? null });
export const mailMark = (thread, read = true) => rpc('cc_mail_mark', { p_thread: thread, p_read: read !== false });
export const mailDraftSave = (thread, bodyHtml) => rpc('cc_mail_draft_save', { p_thread: thread, p_body_html: bodyHtml });
export const mailDraftDiscard = (thread) => rpc('cc_mail_draft_discard', { p_thread: thread });
export const mailSend = (draftId) => rpc('cc_mail_send', { p_draft_id: draftId });
// bl_mail_0643 — queue a message that was not delivered (status 'failed') again; same gates as mailSend.
export const mailResend = (id) => rpc('cc_mail_resend', { p_id: id });
// bl_mail_0488 — Gmail-style mailbox. One RPC for every toolbar button, single or bulk:
// read | unread | star | unstar (comm.view) · archive | unarchive | snooze | unsnooze (comm.send) · trash | untrash (comm.manage).
export const mailThreadAction = (threads, action, until) => rpc('cc_mail_thread_action', {
  p_threads: Array.isArray(threads) ? threads : [threads], p_action: action, p_until: until ?? null,
});
// A NEW message (Compose). Saves a draft only — mailSend is still the one call that sends.
export const mailComposeSave = (o) => rpc('cc_mail_compose_save', {
  p_from: o.from, p_to: o.to, p_subject: o.subject ?? '', p_body_html: o.bodyHtml, p_draft_id: o.draftId ?? null,
  p_attachments: (o.attachments && o.attachments.length) ? o.attachments : null,
});
// bl_mail_0606 — attachments on a reply draft (the inline reply box). Same bucket and limits as Compose.
export const mailDraftAttach = (draftId, attachments) => rpc('cc_mail_draft_attach', {
  p_draft_id: draftId, p_attachments: (attachments && attachments.length) ? attachments : null,
});
// bl_mail_0605 — Compose attachments. Private bucket mail-attachments (staff only, 10 MB/file).
// Path = <own user id>/<random>/<safe name>. XHR (not sb.storage.upload) so the composer can show progress.
export const MAIL_ATTACH_MAX = 10 * 1024 * 1024;
export const MAIL_ATTACH_TYPES = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
export function mailAttachType(file) {
  const ext = String(file && file.name || '').split('.').pop().toLowerCase();
  const byExt = MAIL_ATTACH_TYPES[ext] || '';
  const t = String(file && file.type || '').toLowerCase();
  return Object.values(MAIL_ATTACH_TYPES).includes(t) ? t : byExt;
}
export async function mailAttachUpload(file, onProgress) {
  const mime = mailAttachType(file);
  if (!mime) throw new Error('Only PDF, JPG, PNG, DOCX and XLSX files can be attached.');
  if (!file.size) throw new Error('That file is empty.');
  if (file.size > MAIL_ATTACH_MAX) throw new Error('Each attachment must be 10 MB or smaller.');
  const sb = await getClient();
  const { data: { session } } = await sb.auth.getSession();
  if (!session || !session.user) throw new Error('Please sign in again.');
  const rand = (self.crypto && self.crypto.randomUUID) ? self.crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
  const safe = String(file.name || 'file').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+/, '').slice(-100) || 'file';
  const path = session.user.id + '/' + rand + '/' + safe;
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', sb.supabaseUrl + '/storage/v1/object/mail-attachments/' + path.split('/').map(encodeURIComponent).join('/'));
    x.setRequestHeader('Authorization', 'Bearer ' + session.access_token);
    x.setRequestHeader('apikey', sb.supabaseKey);
    x.setRequestHeader('Content-Type', mime);
    x.setRequestHeader('x-upsert', 'false');
    x.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) { try { onProgress(e.loaded / e.total); } catch (_) {} } };
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) return resolve();
      let m = ''; try { m = (JSON.parse(x.responseText) || {}).message || ''; } catch (_) {}
      reject(new Error(m || 'That file could not be uploaded (' + x.status + ').'));
    };
    x.onerror = () => reject(new Error('Upload failed — check your connection and try again.'));
    x.send(file);
  });
  return { path, filename: String(file.name || safe).slice(0, 150), size: file.size, content_type: mime };
}
export async function mailAttachRemove(paths) {
  const list = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
  if (!list.length) return;
  const sb = await getClient();
  try { await sb.storage.from('mail-attachments').remove(list); } catch (_) {}
}
export async function mailAttachUrl(path, seconds = 600) {
  const sb = await getClient();
  const { data, error } = await sb.storage.from('mail-attachments').createSignedUrl(path, seconds);
  if (error) throw error;
  return data.signedUrl;
}

// ---- Wave 4 Communications (flag: comms_enabled) ----
export const commOverview = () => rpc('cc_comm_overview');
export const listThreads = (o = {}) => rpc('cc_list_threads', { p_status: o.status ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getThread = (id) => rpc('cc_get_thread', { p_thread: id });
export const createThread = (o = {}) => rpc('cc_create_thread', { p_subject: o.subject, p_body: o.body ?? null, p_related_type: o.relatedType ?? 'none', p_related_id: o.relatedId ?? null, p_channel: o.channel ?? 'in_app' });
export const postMessage = (id, body, channel) => rpc('cc_post_message', { p_thread: id, p_body: body, p_channel: channel ?? null });
export const setThreadStatus = (id, status) => rpc('cc_set_thread_status', { p_thread: id, p_status: status });
export const listNotifications = (o = {}) => rpc('cc_list_notifications', { p_status: o.status ?? null, p_limit: o.limit ?? 100 });
export const markNotification = (id, status) => rpc('cc_mark_notification', { p_id: id, p_status: status });
export const listTemplates = () => rpc('cc_list_templates');

// ---- Wave 5 Finance (flag: finance_enabled) ----
export const financeOverview = () => rpc('cc_finance_overview');
export const financeAnalytics = () => rpc('cc_finance_analytics');
// Platform module registry (Phase 0 — module-factory foundation)
export const listModules = () => rpc('cc_list_modules');
export const moduleSummary = () => rpc('cc_module_summary');
// Observability / system health (Phase 1)
export const systemHealth = () => rpc('cc_system_health');
// Campaign Manager (Phase 3C)
export const cmpList = () => rpc('cc_cmp_list');
// `?? null` only replaces null/undefined, so an untouched Schedule or Audience field arrived as
// '' and Postgres refused to cast it (22007 / 22P02) before cc_cmp_save could run — a campaign
// could not be saved without a schedule. `|| null` sends a real null. The RPC now coerces empty
// strings server-side too (bl_camp_0326), so both ends are safe.
export const cmpSave = (o = {}) => rpc('cc_cmp_save', { p_id: o.id || null, p_name: o.name, p_objective: o.objective || null, p_audience: o.audienceId || null, p_template: o.templateKey || null, p_channels: o.channels ?? ['push'], p_subject: o.subject ?? null, p_body: o.body ?? null, p_scheduled_at: o.scheduledAt || null, p_status: o.status || 'draft' });
export const cmpSetStatus = (id, status) => rpc('cc_cmp_set_status', { p_id: id, p_status: status });
export const cmpMarkSent = (id, count) => rpc('cc_cmp_mark_sent', { p_id: id, p_count: count });
// ---- Carrier reminders (bl_rem_0330..0336) ----
// One server-side decision tree per carrier: no truck -> finish/add truck; truck not
// usable -> finish truck; usable truck but no driver -> add driver; fleet ready ->
// post or confirm availability. The truck branches are checked first, which is why a
// carrier who added a driver first and still has no truck never gets the driver email.
export const reminderTargets = () => rpc('cc_reminder_targets');
// keys: null = every reminder type. dryRun true returns who WOULD be mailed and sends nothing.
// ignoreCadence bypasses the 20h / 3-day gaps — reserve it for a deliberate one-off.
export const reminderSend = (keys = null, dryRun = true, ignoreCadence = false) =>
  rpc('cc_reminder_send', { p_keys: keys, p_dry_run: dryRun, p_ignore_cadence: ignoreCadence });
// Carrier-side telemetry: which multi-field forms were opened and abandoned.
// One carrier at a time, for the Carrier 360 record card. Same decision tree as the
// list screen and the nightly job — the engine is asked, not re-implemented.
export const reminderCarrier = (org) => rpc('cc_reminder_carrier', { p_org: org });
// ignoreCadence: a person looking at one carrier may have a reason to push again today.
export const reminderSendCarrier = (org, ignoreCadence = false) =>
  rpc('cc_reminder_send_carrier', { p_org: org, p_ignore_cadence: ignoreCadence });
export const formProgressPing = (form, fields = 0) => rpc('cc_form_progress_ping', { p_form: form, p_fields: fields });
export const formProgressDone = (form) => rpc('cc_form_progress_done', { p_form: form });

// ---- Unified Delivery Engine (cvb/cvc/cvd) — preview → confirm → enqueue → claim → mark ----
// Dry-run: returns { campaign, channel, audience_total, after_consent, suppressed, final_recipients, sample, excluded_no_consent }.
export const campaignAudiencePreview = (campaignId) => rpc('cc_campaign_audience_preview', { p_campaign: campaignId });
// Confirm-count guarded enqueue. confirmCount MUST equal the preview's final_recipients or the server refuses.
export const campaignEnqueue = (campaignId, confirmCount) => rpc('cc_campaign_enqueue', { p_campaign: campaignId, p_confirm_count: confirmCount });
// Maker-checker approval — approve (or revoke). The approver cannot be the campaign's creator.
export const campaignApprove = (campaignId, approve = true) => rpc('cc_campaign_approve', { p_campaign: campaignId, p_approve: approve });
// A/B testing — content variants with a deterministic weighted audience split.
export const campaignVariants = (campaignId) => rpc('cc_campaign_variants', { p_campaign: campaignId });
export const campaignSetVariant = (campaignId, o = {}) => rpc('cc_campaign_set_variant', { p_campaign: campaignId, p_label: o.label, p_subject: o.subject ?? null, p_body_html: o.bodyHtml ?? null, p_body_text: o.bodyText ?? null, p_weight: o.weight ?? 1 });
export const campaignDeleteVariant = (id) => rpc('cc_campaign_delete_variant', { p_id: id });
export const campaignVariantAnalytics = (campaignId) => rpc('cc_campaign_variant_analytics', { p_campaign: campaignId });
// Worker claim of due queued rows (atomic).
export const deliveryClaim = (o = {}) => rpc('cc_delivery_claim', { p_limit: o.limit ?? 50, p_channel: o.channel ?? 'email' });
// Record a provider outcome (sent|delivered|bounced|complained|failed|...); bounce/complaint auto-suppresses.
export const deliveryMark = (id, status, o = {}) => rpc('cc_delivery_mark', { p_id: id, p_status: status, p_reason: o.reason ?? null, p_provider: o.provider ?? null, p_dedupe: o.dedupe ?? null });
// Manual suppression (email|sms).
export const suppress = (channel, address, reason) => rpc('cc_suppress', { p_channel: channel, p_address: address, p_reason: reason ?? 'manual' });
// Dashboards.
export const deliveryHealth = () => rpc('cc_delivery_health');
// bl_comm_0632: push receipts + phone health per maker + FCM Data API (CC → CRM & outreach → Push health)
export const pushReport = (days = 30) => rpc('cc_push_report', { p_days: days });
// Reliability: backlog across message deliveries, webhook deliveries and the domain-event log.
export const pipelineHealth = () => rpc('cc_pipeline_health');
// Event-triggered automations (autoresponders): list + upsert.
export const commTriggers = () => rpc('cc_comm_triggers');
export const setCommTrigger = (o = {}) => rpc('cc_set_comm_trigger', { p_event: o.event, p_channel: o.channel ?? 'email', p_template_key: o.templateKey ?? null, p_subject: o.subject ?? null, p_active: o.active ?? false });
// Per-campaign delivery analytics (counts + rates).
export const campaignAnalytics = (campaignId) => rpc('cc_campaign_analytics', { p_campaign: campaignId });
// Attribution: web conversions (form submissions/leads) tied to this campaign via its utm_campaign tag.
export const campaignAttribution = (campaignId) => rpc('cc_campaign_attribution', { p_campaign: campaignId });
// Enqueue a single transactional message through the unified ledger (idempotent, suppression-checked).
export const enqueueTransactional = (o = {}) => rpc('cc_enqueue_transactional', { p_channel: o.channel ?? 'email', p_email: o.email, p_template_key: o.templateKey ?? null, p_subject: o.subject ?? null, p_idem: o.idem ?? null, p_meta: o.meta ?? {}, p_scheduled_at: o.scheduledAt ?? null });
// Promote due scheduled deliveries to queued (worker/operator tick).
export const deliveryReleaseDue = (channel) => rpc('cc_delivery_release_due', { p_channel: channel ?? null });
export const deliveryList = (o = {}) => rpc('cc_delivery_list', { p_status: o.status ?? null, p_limit: o.limit ?? 100 });
export const suppressionsList = (o = {}) => rpc('cc_suppressions_list', { p_channel: o.channel ?? null, p_limit: o.limit ?? 200 });
// Audience / Segment Builder (Phase 3B)
export const audienceEstimate = (type) => rpc('cc_audience_estimate', { p_type: type });
export const listAudiences = () => rpc('cc_list_audiences');
export const saveAudience = (o = {}) => rpc('cc_save_audience', { p_name: o.name, p_type: o.type, p_filters: o.filters ?? {} });
export const deleteAudience = (id) => rpc('cc_delete_audience', { p_id: id });
export const AUDIENCE_TYPES = [['all_carriers', 'All carriers'], ['active_carriers', 'Active carriers'], ['pending_carriers', 'Pending carriers'], ['onboarding_pending', 'Onboarding — awaiting review'], ['carrier_owners', 'Carrier owners'], ['drivers', 'Drivers'], ['leads', 'Website leads'], ['newsletter', 'Newsletter subscribers'], ['form_submitters', 'Website form leads'], ['all_staff', 'All staff'], ['manual_list', 'Manual list — paste addresses']];
// Template Studio (Phase 3A — marketing + transactional templates, variable allowlist)
export const studioListTemplates = () => rpc('cc_studio_list_templates');
export const studioSaveTemplate = (t = {}) => rpc('cc_studio_save_template', { p_key: t.key, p_name: t.name, p_category: t.category, p_channels: t.channels, p_subject: t.subject, p_preview: t.preview, p_body_html: t.bodyHtml, p_body_text: t.bodyText, p_status: t.status });
export const studioSetTemplateStatus = (key, status) => rpc('cc_studio_set_template_status', { p_key: key, p_status: status });
// Server-truth template render with {{variable}} substitution → { subject, html, text, unresolved }.
export const renderTemplate = (key, vars = {}) => rpc('cc_render_template', { p_key: key, p_vars: vars });
export const TEMPLATE_VARIABLES = ['first_name', 'company_name', 'carrier_name', 'load_reference', 'pickup_city', 'delivery_city', 'appointment_time', 'document_type', 'document_expiry', 'invoice_number', 'settlement_number', 'support_reference', 'action_url'];
// Outbound webhooks admin (Phase 1 — delivery visibility + dead-letter retry)
export const listWebhookEndpoints = () => rpc('cc_list_webhook_endpoints');
export const listWebhookDeliveries = (o = {}) => rpc('cc_list_webhook_deliveries', { p_status: o.status ?? null, p_limit: o.limit ?? 100 });
export const retryWebhookDelivery = (id) => rpc('cc_retry_webhook_delivery', { p_id: id });
// Push pending domain events into the webhook delivery queue now.
export const webhooksFlush = () => rpc('cc_webhooks_flush');
// Catalog of subscribable domain events (for endpoint editors + the developer portal).
export const eventCatalog = () => rpc('cc_event_catalog');
export const listInvoices = (o = {}) => rpc('cc_list_invoices', { p_status: o.status ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getInvoice = (id) => rpc('cc_get_invoice', { p_invoice: id });
export const createInvoice = (tripId, dueDays) => rpc('cc_create_invoice', { p_trip: tripId, p_due_days: dueDays ?? 15 });
export const setInvoiceStatus = (id, status) => rpc('cc_set_invoice_status', { p_invoice: id, p_status: status });
export const listSettlements = (o = {}) => rpc('cc_list_settlements', { p_status: o.status ?? null, p_limit: o.limit ?? 200 });
export const createSettlement = (o = {}) => rpc('cc_create_settlement', { p_carrier: o.carrier, p_period_start: o.periodStart ?? null, p_period_end: o.periodEnd ?? null });
export const decideSettlement = (id, decision) => rpc('cc_decide_settlement', { p_settlement: id, p_decision: decision });

// ---- Wave 6 Analytics (flag: analytics_enabled) ----
export const analyticsOverview = () => rpc('cc_analytics_overview');
export const analyticsRevenue = (days) => rpc('cc_analytics_revenue', { p_days: days ?? 14 });
export const analyticsOps = () => rpc('cc_analytics_ops');
export const analyticsCarriers = (limit) => rpc('cc_analytics_carriers', { p_limit: limit ?? 8 });

// ---- Wave 7 Content / Marketing (flag: content_enabled) ----
export const contentOverview = () => rpc('cc_content_overview');
export const listPosts = (o = {}) => rpc('cc_list_posts', { p_status: o.status ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getPost = (id) => rpc('cc_get_post', { p_id: id });
export const upsertPost = (o = {}) => rpc('cc_upsert_post', { p_id: o.id ?? null, p_title: o.title, p_slug: o.slug, p_excerpt: o.excerpt ?? null, p_body: o.body ?? null, p_tags: o.tags ?? [] });
export const setPostStatus = (id, status) => rpc('cc_set_post_status', { p_id: id, p_status: status });
export const listPages = () => rpc('cc_list_pages');
export const upsertPage = (key, title, body) => rpc('cc_upsert_page', { p_key: key, p_title: title, p_body: body });

// ---- Wave 8 Integrations / Webhooks (flag: integrations_enabled) ----
export const integrationsOverview = () => rpc('cc_integrations_overview');
export const listIntegrations = () => rpc('cc_list_integrations');
export const listEndpoints = () => rpc('cc_list_endpoints');
// Self-serve webhooks (any signed-in account owner — carrier, broker, shipper, agent)
export const myWebhooks = () => rpc('my_webhooks');
export const myWebhookCreate = (name, url, eventTypes) => rpc('my_webhook_create', { p_name: name, p_url: url, p_event_types: eventTypes ?? [] });
export const myWebhookDelete = (id) => rpc('my_webhook_delete', { p_id: id });
export const createEndpoint = (o = {}) => rpc('cc_create_endpoint', { p_name: o.name, p_url: o.url, p_event_types: o.eventTypes ?? [] });
export const setEndpointActive = (id, active) => rpc('cc_set_endpoint_active', { p_id: id, p_active: active });
export const testEndpoint = (id) => rpc('cc_test_endpoint', { p_id: id });
export const listDeliveries = (o = {}) => rpc('cc_list_deliveries', { p_status: o.status ?? null, p_limit: o.limit ?? 100 });

// ---- Wave 9 carrier self-service RPCs (cc_pocket_* server functions; used by the Carrier Portal) ----
export const pocketOverview = () => rpc('cc_pocket_overview');
// The carrier portal never holds its own org id (every carrier RPC resolves it server-side).
// fmcsa-verify's save block needs it explicitly, so this hands it to the signed-in carrier only.
export const myCarrierOrg = () => rpc('cc_my_carrier_org');
export const pocketTrips = (limit) => rpc('cc_pocket_trips', { p_limit: limit ?? 50 });
export const pocketInvoices = (limit) => rpc('cc_pocket_invoices', { p_limit: limit ?? 50 });
export const pocketCompliance = () => rpc('cc_pocket_compliance');
export const carrierRequestReverify = (requirement, reason) => rpc('cc_carrier_request_reverify', { p_requirement: requirement, p_reason: reason ?? null });
export const carrierSignAgreement = (name, date, ref) => rpc('cc_carrier_sign_agreement', { p_name: name, p_date: date ?? null, p_ref: ref ?? null });
export const carrierAgreementSignature = (org) => rpc('cc_carrier_agreement_signature', { p_org: org ?? null });
export const carrierSubmitW9 = (payload) => rpc('cc_carrier_submit_w9', { p: payload });
export const carrierW9 = (org) => rpc('cc_carrier_w9', { p_org: org ?? null });
export const pocketConfirmTrip = (tripId) => rpc('cc_pocket_confirm_trip', { p_trip: tripId });
export const pocketRaiseIssue = (subject, body) => rpc('cc_pocket_raise_issue', { p_subject: subject, p_body: body ?? null });
export const pocketMyIssues = (limit) => rpc('cc_pocket_my_issues', { p_limit: limit ?? 30 });
// Available loads for carriers to browse (public opportunities feed).
export const publicLoadOpportunities = (limit) => rpc('get_public_load_opportunities', { p_limit: limit ?? 18 });
// Phase 2B — carrier self-book a load (full detail + race-safe claim → trip).
// bl_board_0458: p_offset pages the board (server caps a page at 50); rows carry posted_at + delivery pin.
export const pocketAvailableLoads = (limit, offset) => rpc('cc_pocket_available_loads', { p_limit: limit ?? 24, p_offset: offset ?? 0 });
export const pocketBookLoad = (loadId) => rpc('cc_pocket_book_load', { p_load: loadId });
export const requestBookLoad = (load, note) => rpc('cc_request_book_load', { p_load: load, p_note: note ?? null });
// ---- Per-trip P&L engine (Uber-style earnings) ----
export const tripPnl = (trip) => rpc('cc_trip_pnl', { p_trip: trip });
export const tripFinanceAdd = (trip, direction, category, label, amount, note) => rpc('cc_trip_finance_add', { p_trip: trip, p_direction: direction, p_category: category ?? 'other', p_label: label, p_amount: amount, p_note: note ?? null });
export const tripFinanceRemove = (id) => rpc('cc_trip_finance_remove', { p_id: id });
export const carrierEarnings = (from, to) => rpc('cc_carrier_earnings', { p_from: from ?? null, p_to: to ?? null });
export const getCostModel = () => rpc('cc_get_cost_model');
export const setCostModel = (o = {}) => rpc('cc_set_cost_model', { p_truck_mpg: o.truck_mpg ?? null, p_fuel_price: o.fuel_price ?? null, p_driver_pay_per_mile: o.driver_pay_per_mile ?? null, p_maint_per_mile: o.maint_per_mile ?? null, p_fixed_per_mile: o.fixed_per_mile ?? null, p_factoring_pct: o.factoring_pct ?? null });
export const partnerUpdatePickup = (loadId, puDate, puTime, delDate, delTime, puMode, delMode, team) => rpc('cc_partner_update_pickup', { p_load: loadId, p_pickup_date: puDate, p_pickup_time: puTime ?? null, p_delivery_date: delDate ?? null, p_delivery_time: delTime ?? null, p_pickup_mode: puMode ?? null, p_delivery_mode: delMode ?? null, p_team: team ?? null });
export const myBookRequests = (limit) => rpc('cc_my_book_requests', { p_limit: limit ?? 50 });
export const bookRequestsQueue = (status) => rpc('cc_book_requests_queue', { p_status: status ?? 'pending' });
export const decideBookRequest = (id, action, note) => rpc('cc_decide_book_request', { p_id: id, p_action: action, p_note: note ?? null });
// Carrier notification inbox (Phase 5)
export const pocketNotifications = (limit) => rpc('cc_pocket_notifications', { p_limit: limit ?? 50 });
export const pocketMarkNotificationRead = (id) => rpc('cc_pocket_mark_notification_read', { p_id: id });
// Communication preferences / consent (Phase 3H)
export const pocketGetPreferences = () => rpc('cc_pocket_get_preferences');
export const pocketSavePreferences = (p) => rpc('cc_pocket_save_preferences', { p });
export const consentSummary = () => rpc('cc_consent_summary');
// Carrier onboarding wizard (Phase 2A) — save/resume profile + submit for review.
export const pocketGetProfile = () => rpc('cc_pocket_get_profile');
export const pocketSubmitOnboarding = () => rpc('cc_pocket_submit_onboarding');
export const pocketSaveProfile = (p = {}) => rpc('update_my_carrier_profile', {
  p_company: p.company ?? null, p_contact_name: p.contactName ?? null, p_phone: p.phone ?? null,
  p_mc: p.mc ?? null, p_dot: p.dot ?? null, p_truck_count: p.truckCount ?? null,
  p_home_base: p.homeBase ?? null, p_radius_miles: p.radiusMiles ?? null,
  p_equipment_types: p.equipmentTypes ?? null, p_min_rpm: p.minRpm ?? null,
  p_max_deadhead: p.maxDeadhead ?? null, p_avoid_states: p.avoidStates ?? null,
  p_weekend_ok: p.weekendOk ?? null, p_hazmat: p.hazmat ?? null,
  p_owner_drives: p.ownerDrives ?? null,
  p_contact_method: p.contactMethod ?? null, p_whatsapp: p.whatsapp ?? null,
  p_factoring_status: p.factoringStatus ?? null, p_factoring_company: p.factoringCompany ?? null,
});
// Carrier document self-service (legacy `documents` table; RLS-scoped to the carrier,
// trigger sets carrier_id=auth.uid() + status='pending' for staff review).
export const carrierUploadDocument = async ({ type, fileName, filePath, aiVerdict = null }) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { error } = await sb.from('documents').insert({ type, file_name: fileName, file_path: filePath, ...(aiVerdict && typeof aiVerdict === 'object' && !Array.isArray(aiVerdict) ? { ai_verdict: { ...aiVerdict, overridden: aiVerdict.verdict === 'reject' } } : {}) });
  if (error) {
    // bl_doc_0570: duplicate guard refused the row — remove the just-uploaded copy so no orphan file stays in storage
    if (/^Duplicate file/i.test(error.message || '')) { try { await sb.storage.from('documents').remove([filePath]); } catch (_) {} }
    throw new Error(error.message || 'Could not save the document.');
  }
  return true;
};
// "Change" on an uploaded file: once the NEW file is saved, the old pending one is retired (bl_doc_0656).
// A refusal or a server without the function changes nothing - the new file is in either way.
export const carrierReplaceDocument = async (oldId) => {
  try { const { getClient } = await import('./supabaseClient.js'); const sb = await getClient(); await sb.rpc('carrier_replace_document', { p_old: oldId }); } catch (_) {}
};
export const carrierListDocuments = async () => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.from('documents').select('id,type,file_name,file_path,status,created_at,review_note,reviewed_at').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message || 'Could not load documents.');
  return data || [];
};
// Phase 6 — carrier self-service
export const pocketReportIssue = (trip, kind, note) => rpc('cc_pocket_report_issue', { p_trip: trip, p_kind: kind, p_note: note ?? null });
export const pocketDisputeInvoice = (invoice, reason) => rpc('cc_pocket_dispute_invoice', { p_invoice: invoice, p_reason: reason });
export const pocketUploadPod = (o = {}) => rpc('cc_pocket_upload_pod', { p_trip: o.trip, p_path: o.path, p_file_name: o.fileName ?? 'POD', p_content_type: o.contentType ?? null, p_size: o.size ?? null });
// carrier-facing: list this carrier's own PODs for a trip (status, review note, versions) — migration cum_pocket_pod_status
export const pocketTripPods = (trip) => rpc('cc_pocket_trip_pods', { p_trip: trip });
// carrier-facing fleet self-service (own drivers + trucks) — migration cuq_carrier_self_fleet
export const pocketDrivers = () => rpc('cc_pocket_drivers');
export const carrierLinkDriver = (fleetDriver, user) => rpc('cc_carrier_link_driver', { p_fleet_driver: fleetDriver, p_user: user });
export const pocketUpsertDriver = (o = {}) => rpc('cc_pocket_upsert_driver', { p_id: o.id ?? null, p_name: o.name, p_phone: o.phone ?? null, p_email: o.email ?? null, p_license_no: o.licenseNo ?? null, p_license_state: o.licenseState ?? null, p_license_exp: o.licenseExp ?? null, p_medical_exp: o.medicalExp ?? null });
// bl_fleet_0511: has_side_door comes from its own small RPC (cc_pocket_trucks keeps its fixed shape) and is merged in.
export const pocketTrucks = async () => {
  const rows = await rpc('cc_pocket_trucks');
  try { const sd = await rpc('cc_pocket_truck_side_doors'); if (Array.isArray(rows) && sd) rows.forEach((r) => { if (r && sd[r.id] !== undefined) r.has_side_door = sd[r.id]; }); } catch (_) {}
  return rows;
};
// bl_fleet_0592: who drives each truck.
export const pocketTruckDrivers = () => rpc('cc_pocket_truck_drivers');
// bl_fleet_0710: take a truck / driver off the account (truck -> 'retired', driver -> archived; history stays)
export const pocketRemoveTruck = (id) => rpc('cc_pocket_remove_truck', { p_id: id });
export const pocketRemoveDriver = (id) => rpc('cc_pocket_remove_driver', { p_id: id });
export const pocketSetTruckDriver = (truck, driver) => rpc('cc_pocket_set_truck_driver', { p_truck: truck, p_driver: driver ?? null });
export const coiVehicles = () => rpc('cc_coi_vehicles');
// One jsonb payload instead of 40 positional params. The positional overload still
// exists server-side for tabs that were open during the deploy; its arg names do not
// collide with `p`, so PostgREST resolves both without ambiguity.
export const pocketUpsertTruck = (o = {}) => rpc('cc_pocket_upsert_truck', { p: {
  id: o.id ?? null, unit_no: o.unitNo, plate: o.plate ?? null, vin: o.vin ?? null, equipment: o.equipment ?? null,
  payload_lbs: o.payloadLbs ?? null, cargo_len_in: o.cargoLenIn ?? null, cargo_width_in: o.cargoWidthIn ?? null, cargo_height_in: o.cargoHeightIn ?? null,
  vin_make: o.vinMake ?? null, vin_model: o.vinModel ?? null, vin_year: o.vinYear ?? null, vin_gvwr: o.vinGvwr ?? null, vin_body: o.vinBody ?? null,
  domicile_city: o.domicileCity ?? null, domicile_state: o.domicileState ?? null, domicile_zip: o.domicileZip ?? null,
  door_type: o.doorType ?? null, door_width_in: o.doorWidthIn ?? null, door_height_in: o.doorHeightIn ?? null,
  deck_height_in: o.deckHeightIn ?? null, dock_high: o.dockHigh ?? null,
  liftgate: o.liftgate ?? null, liftgate_cap_lbs: o.liftgateCapLbs ?? null,
  has_pallet_jack: o.hasPalletJack ?? null, has_ramp: o.hasRamp ?? null, has_etrack: o.hasEtrack ?? null,
  has_load_bars: o.hasLoadBars ?? null, has_straps: o.hasStraps ?? null, has_blankets: o.hasBlankets ?? null,
  pallet_positions: o.palletPositions ?? null, wheel_well_width_in: o.wheelWellWidthIn ?? null,
  temp_control: o.tempControl ?? null, temp_min_f: o.tempMinF ?? null, temp_max_f: o.tempMaxF ?? null,
  hazmat_placarded: o.hazmatPlacarded ?? null, twic: o.twic ?? null, tsa_sta: o.tsaSta ?? null, bonded: o.bonded ?? null,
  team_driven: o.teamDriven ?? null, min_rpm: o.minRpm ?? null, max_radius_miles: o.maxRadiusMiles ?? null,
  home_time: o.homeTime ?? null, spec_note: o.specNote ?? null,
  trailer_type: o.trailerType ?? null, trailer_len_ft: o.trailerLenFt ?? null, trailer_vin: o.trailerVin ?? null,
  has_tarps: o.hasTarps ?? null, has_chains: o.hasChains ?? null,
  has_side_door: o.hasSideDoor ?? null,   // bl_fleet_0511
} });
// Live VIN <-> certificate-of-insurance match, so the carrier hears about it while
// they are still typing rather than after they press Save.
export const vinCoverage = (vin) => rpc('cc_vin_coverage', { p_vin: vin });
// Cross-matches the fleet against what the carrier filed on their MCS-150.
export const fleetFmcsaCheck = () => rpc('cc_fleet_fmcsa_check');
// The W-9 name. Two of two carriers had a different legal owner than the contact,
// and both W-9s came back rejected for it.
export const setLegalOwner = (name) => rpc('cc_set_legal_owner', { p_name: name });
// Derived loading capability per truck — liftgate + dock height + pallet jack turned
// into one sentence a broker can act on.
export const truckLoadingProfiles = () => rpc('cc_truck_loading_profiles');
// Carriers think in dollars per week; matching thinks in dollars per mile.
export const breakeven = (weeklyCost, rpm) => rpc('cc_breakeven', { p_weekly_cost: weeklyCost ?? null, p_rpm: rpm ?? null });
export const setCostAndLanes = (weeklyCost, includesPay, roundTrip) =>
  rpc('cc_set_cost_and_lanes', { p_weekly_cost: weeklyCost ?? null, p_includes_pay: includesPay ?? null, p_round_trip: roundTrip ?? null });
// carrier team (existing members) — migration cus_carrier_team
export const pocketTeam = () => rpc('cc_pocket_team');
export const pocketSetMember = (o = {}) => rpc('cc_pocket_set_member', { p_user: o.user, p_role: o.role ?? null, p_status: o.status ?? null });
// carrier assigns own driver/truck to own trip — migration cut_carrier_assign_trip
export const pocketAssignTrip = (o = {}) => rpc('cc_pocket_assign_trip', { p_trip: o.trip, p_driver: o.driver ?? null, p_truck: o.truck ?? null });
// carrier self-service account statement — migration cuv_carrier_self_statement
export const pocketStatement = () => rpc('cc_pocket_statement');
// carrier fleet compliance alerts (expiring license/medical) — migration cuw_carrier_fleet_alerts
export const pocketFleetAlerts = () => rpc('cc_pocket_fleet_alerts');
// carrier/driver advance own trip forward (in_transit / delivered) — migration cux_carrier_advance_trip
export const pocketAdvanceTrip = (trip, status) => rpc('cc_pocket_advance_trip', { p_trip: trip, p_status: status });
// carrier trip event history/timeline — migration cuz_carrier_trip_timeline
export const pocketTripTimeline = (trip) => rpc('cc_pocket_trip_timeline', { p_trip: trip });
// carrier's own reported exceptions with resolution status — migration cva_carrier_my_exceptions
export const pocketMyExceptions = (limit) => rpc('cc_pocket_my_exceptions', { p_limit: limit ?? 50 });
// Phase 5 — web push (any authenticated user)
export const savePushSubscription = (o = {}) => rpc('cc_save_push_subscription', { p_endpoint: o.endpoint, p_p256dh: o.p256dh, p_auth: o.auth, p_label: o.label ?? null, p_ua: o.ua ?? null });
export const revokePushSubscription = (endpoint) => rpc('cc_revoke_push_subscription', { p_endpoint: endpoint });
export const VAPID_PUBLIC_KEY = 'BMCVidsbziyvOFCZflK-uYgKxDR8DQizN6Z1ds2i1qGp2EqyT4M82wHoxiH5-hWIcQR6Sp3_P-Z20v5Yfp88x2c';
export const sendPush = async (o = {}) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('push-send', { body: { title: o.title, body: o.body, url: o.url ?? '/', audience: o.audience ?? null, user_ids: o.userIds ?? null, org: o.org ?? null } });
  if (error) throw new Error((error && error.message) || 'Push failed');
  if (data && data.error) throw new Error(data.error);
  return data;
};

// ---- Wave 10 Advanced Ops & Intelligence ----
export const opsRadar = () => rpc('cc_ops_radar');
export const matchCarriers = (loadId) => rpc('cc_match_carriers_for_load', { p_load: loadId });
export const globalSearch = (q, limit) => rpc('cc_global_search', { p_q: q, p_limit: limit ?? 20 });

// ---- Enterprise Completion: Fleet & execution (flag: fleet_enabled) ----
export const fleetOverview = () => rpc('cc_fleet_overview');
export const listDrivers = (o = {}) => rpc('cc_list_drivers', { p_carrier: o.carrier ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const fleetExpiryBoard = (days) => rpc('cc_fleet_expiry_board', { p_days: days ?? 45 });
// Ongoing broker/shipper compliance — what was verified once and has since gone stale.
export const partnerComplianceBoard = (days) => rpc('cc_partner_compliance_board', { p_days: days ?? 45 });
export const packetSetDates = (org, key, expires, recheck) => rpc('cc_packet_set_dates', { p_org: org, p_key: key, p_expires: expires ?? null, p_recheck: recheck ?? null });
// Daily FMCSA authority poll — what the machine knows, and the docket it reads it from.
export const authorityBoard = () => rpc('cc_authority_board');
export const orgSetDocket = (org, mc, dot) => rpc('cc_org_set_docket', { p_org: org, p_mc: mc ?? null, p_dot: dot ?? null });
export const contactsDirectory = (o = {}) => rpc('cc_contacts_directory', { p_search: o.search ?? null, p_kind: o.kind ?? null, p_limit: o.limit ?? 200 });
export const warnDriverExpiry = (driver, kind) => rpc('cc_warn_driver_expiry', { p_driver: driver, p_kind: kind });
export const listPermissionsFor = (userId) => rpc('cc_list_permissions_for', { p_user: userId });
export const setUserPermission = (userId, perm, effect) => rpc('cc_set_user_permission', { p_user: userId, p_perm: perm, p_effect: effect });
export const inviteStaff = (email, roleKey) => rpc('cc_invite_staff', { p_email: email, p_role_key: roleKey });
export const listStaffInvites = () => rpc('cc_list_staff_invites');
export const revokeStaffInvite = (id) => rpc('cc_revoke_staff_invite', { p_id: id });
export const claimStaffInvite = () => rpc('cc_claim_staff_invite');
export const upsertDriver = (o = {}) => rpc('cc_upsert_driver', { p_id: o.id ?? null, p_carrier: o.carrier, p_name: o.name, p_phone: o.phone ?? null, p_license_no: o.licenseNo ?? null, p_license_exp: o.licenseExp ?? null, p_medical_exp: o.medicalExp ?? null });
export const upsertTruck = (o = {}) => rpc('cc_upsert_truck', { p_id: o.id ?? null, p_carrier: o.carrier, p_unit: o.unit, p_plate: o.plate ?? null, p_vin: o.vin ?? null, p_equipment: o.equipment ?? null });
export const assignTripResources = (o = {}) => rpc('cc_assign_trip_resources', { p_trip: o.trip, p_driver: o.driver ?? null, p_truck: o.truck ?? null, p_trailer: o.trailer ?? null });
export const addAccessorial = (trip, kind, amount, note) => rpc('cc_add_accessorial', { p_trip: trip, p_kind: kind, p_amount: amount, p_note: note ?? null });
export const logException = (trip, kind, description) => rpc('cc_log_exception', { p_trip: trip, p_kind: kind, p_description: description });
// staff exception queue (carrier-reported trip exceptions) — migration cuu_staff_exception_queue
export const listExceptions = (o = {}) => rpc('cc_list_exceptions', { p_status: o.status ?? 'open', p_limit: o.limit ?? 100 });
export const resolveException = (o = {}) => rpc('cc_resolve_exception', { p_id: o.id, p_note: o.note ?? null });

// ---- EC: Compliance external data ----
export const upsertCarrierSafety = (o = {}) => rpc('cc_upsert_carrier_safety', { p_carrier: o.carrier, p_dot: o.dot ?? null, p_mc: o.mc ?? null, p_authority: o.authority ?? null, p_rating: o.rating ?? null, p_power_units: o.powerUnits ?? null, p_oos: o.oos ?? null });
export const safetyScorecard = (carrier) => rpc('cc_safety_scorecard', { p_carrier: carrier });

// ---- EC: Finance depth ----
export const addAdjustment = (o = {}) => rpc('cc_add_adjustment', { p_invoice: o.invoice ?? null, p_settlement: o.settlement ?? null, p_kind: o.kind, p_amount: o.amount, p_note: o.note ?? null });
export const openDispute = (invoice, reason) => rpc('cc_open_dispute', { p_invoice: invoice, p_reason: reason });
export const resolveDispute = (dispute, decision, resolution) => rpc('cc_resolve_dispute', { p_dispute: dispute, p_decision: decision, p_resolution: resolution ?? null });
export const exportFinance = (kind) => rpc('cc_export_finance', { p_kind: kind ?? 'invoices' });
export const carrierStatement = (carrier) => rpc('cc_carrier_statement', { p_carrier: carrier });

// ---- EC: Tracking ----
export const pocketSetConsent = (trip, consent) => rpc('cc_pocket_set_consent', { p_trip: trip, p_consent: consent });
export const pocketPostLocation = (trip, lat, lng, label) => rpc('cc_pocket_post_location', { p_trip: trip, p_lat: lat, p_lng: lng, p_label: label ?? null });
// bl_drv_0345a: owner/manager declares who is at the wheel — true = "I'm driving this myself" (owner phone reports), false = the assigned driver's phone reports.
export const tripSetDriving = (trip, ownerDriving) => rpc('cc_trip_set_driving', { p_trip: trip, p_owner_driving: !!ownerDriving });
export const tripLocations = (trip, limit) => rpc('cc_trip_locations', { p_trip: trip, p_limit: limit ?? 50 });

// ---- EC: Intelligence + Documents ----
export const laneHistory = (limit) => rpc('cc_lane_history', { p_limit: limit ?? 30 });
export const managementDashboard = () => rpc('cc_management_dashboard');
export const invoiceDocument = (invoice) => rpc('cc_invoice_document', { p_invoice: invoice });
export const rateconDocument = (trip) => rpc('cc_ratecon_document', { p_trip: trip });
export const listDocumentFiles = (ownerType, ownerId) => rpc('cc_list_document_files', { p_owner_type: ownerType, p_owner_id: ownerId });
export const recordDocumentFile = (o = {}) => rpc('cc_record_document_file', { p_owner_type: o.ownerType, p_owner_id: o.ownerId, p_kind: o.kind ?? null, p_path: o.path, p_file_name: o.fileName, p_content_type: o.contentType ?? null, p_size: o.size ?? null });

// ---- POD review workflow (migration cul_pod_review_workflow) ----
export const podReviewQueue = (o = {}) => rpc('cc_pod_review_queue', { p_status: o.status ?? 'pending', p_limit: o.limit ?? 100 });
export const podSignedRef = (docId) => rpc('cc_pod_signed_ref', { p_doc: docId });
export const reviewPod = (o = {}) => rpc('cc_review_pod', { p_doc: o.doc, p_decision: o.decision, p_reason: o.reason ?? null });

// ---- Control Tower Wave A: first-party Web Analytics (flag: web_analytics_enabled) ----
export const webLive = (minutes = 5) => rpc('cc_web_live', { p_minutes: minutes });
export const webOverview = (days = 7) => rpc('cc_web_overview', { p_days: days });
export const webPages = (days = 7, limit = 25) => rpc('cc_web_pages', { p_days: days, p_limit: limit });
export const webReferrers = (days = 7, limit = 25) => rpc('cc_web_referrers', { p_days: days, p_limit: limit });
export const webAiReferrals = (days = 30) => rpc('cc_web_ai_referrals', { p_days: days });

// ---- Wave A: Forms inbox -> leads (flag: forms_enabled) ----
export const formsOverview = () => rpc('cc_forms_overview');
export const listForms = (o = {}) => rpc('cc_list_forms', { p_status: o.status ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getForm = (id) => rpc('cc_get_form', { p_id: id });
export const convertFormToLead = (id) => rpc('cc_convert_form_to_lead', { p_id: id });
export const setFormStatus = (id, status, assignee) => rpc('cc_set_form_status', { p_id: id, p_status: status, p_assignee: assignee ?? null });

// ---- Wave A: SEO control center (flag: seo_enabled) ----
export const seoOverview = () => rpc('cc_seo_overview');
export const listKeywords = (o = {}) => rpc('cc_list_keywords', { p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const upsertKeyword = (o = {}) => rpc('cc_upsert_keyword', { p_id: o.id ?? null, p_keyword: o.keyword, p_target_page: o.targetPage ?? null, p_position: o.position ?? null, p_priority: o.priority ?? null, p_intent: o.intent ?? null, p_notes: o.notes ?? null });
export const listRedirects = (limit = 300) => rpc('cc_list_redirects', { p_limit: limit });
export const createRedirect = (o = {}) => rpc('cc_create_redirect', { p_source: o.source, p_destination: o.destination, p_type: o.type ?? 301, p_reason: o.reason ?? null });
export const toggleRedirect = (id, active) => rpc('cc_toggle_redirect', { p_id: id, p_active: active });

// ---- Wave A: integration status shells (GA4 / Search Console / Resend / Twilio / Maps / FMCSA) ----
export const integrationStatus = () => rpc('cc_integration_status');
export const setIntegrationStatus = (provider, status, config) => rpc('cc_set_integration_status', { p_provider: provider, p_status: status, p_config: config ?? null });

// ---- Control Tower Wave B: entity 360 (flag: entity360_enabled) ----
export const carrier360 = (org) => rpc('cc_carrier_360', { p_org: org });
export const entityAudit = (o = {}) => rpc('cc_entity_audit', { p_target_type: o.targetType ?? null, p_target_id: o.targetId ?? null, p_org: o.org ?? null, p_limit: o.limit ?? 60 });

// ---- Wave C: Brokers & Shippers (flag: partners_enabled) ----
export const partnersOverview = () => rpc('cc_partners_overview');
export const listPartners = (o = {}) => rpc('cc_list_partners', { p_kind: o.kind ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getPartner = (id) => rpc('cc_get_partner', { p_id: id });
export const upsertPartner = (o = {}) => rpc('cc_upsert_partner', { p_id: o.id ?? null, p_kind: o.kind, p_name: o.name, p_mc: o.mc ?? null, p_contact_name: o.contactName ?? null, p_email: o.email ?? null, p_phone: o.phone ?? null, p_billing_terms: o.billingTerms ?? null, p_credit_limit: o.creditLimit ?? null, p_notes: o.notes ?? null });
export const setPartnerStatus = (id, status) => rpc('cc_set_partner_status', { p_id: id, p_status: status });

// ---- Wave D: Support / tickets (flag: support_enabled) ----
export const supportOverview = () => rpc('cc_support_overview');
export const listTickets = (o = {}) => rpc('cc_list_tickets', { p_status: o.status ?? null, p_search: o.search ?? null, p_limit: o.limit ?? 200 });
export const getTicket = (id) => rpc('cc_get_ticket', { p_id: id });
export const createTicket = (o = {}) => rpc('cc_create_ticket', { p_subject: o.subject, p_body: o.body ?? null, p_requester_name: o.requesterName ?? null, p_requester_email: o.requesterEmail ?? null, p_priority: o.priority ?? 'normal', p_category: o.category ?? null, p_related_type: o.relatedType ?? null, p_related_id: o.relatedId ?? null });
export const setTicketStatus = (id, status, assignee) => rpc('cc_set_ticket_status', { p_id: id, p_status: status, p_assignee: assignee ?? null });

// ---- Wave E: Reports center (flag: reports_enabled) ----
export const report = (kind, days = 30) => rpc('cc_report', { p_kind: kind, p_days: days });

// ---- Wave F: Automations management (flag: automations_admin_enabled) ----
export const listRules = () => rpc('cc_list_rules');
export const setRuleEnabled = (key, enabled) => rpc('cc_set_rule_enabled', { p_key: key, p_enabled: enabled });

// ---- Wave I: Action Center (personalized prioritized home) ----
export const actionCenter = () => rpc('cc_action_center');

// ---- Wave J: Live operations map ----
export const opsMap = () => rpc('cc_ops_map');

// ---- Phase 3/4: real Google Analytics 4 + Search Console (edge functions) ----
export const ga4Insights = async (days = 28) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('ga4-insights', { body: { days } });
  if (error) throw new Error((error && error.message) || 'GA4 request failed');
  return data;
};
export const gscInsights = async (days = 28) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('gsc-insights', { body: { days } });
  if (error) throw new Error((error && error.message) || 'Search Console request failed');
  return data;
};

// ---- Email load ingestion (CC review) ----
export const ccEmailLoads = (status = null) => rpc('cc_email_loads', { p_status: status });
export const ccEmailBrokerVerify = (id, approve) => rpc('cc_email_broker_verify', { p_broker_id: id, p_approve: approve });

// ---- Wave L: Announcements & Broadcast (flag: announcements_enabled) ----
export const createAnnouncement = (o = {}) => rpc('cc_create_announcement', { p_title: o.title, p_body: o.body ?? null, p_kind: o.kind ?? 'info', p_audience: o.audience ?? 'all_carriers', p_target_org: o.targetOrg ?? null, p_expires_at: o.expiresAt ?? null });
export const listAnnouncements = (limit = 100) => rpc('cc_list_announcements', { p_limit: limit });
export const setAnnouncementActive = (id, active) => rpc('cc_set_announcement_active', { p_id: id, p_active: active });
export const pocketAnnouncements = () => rpc('cc_pocket_announcements');

// ---- Wave L: Campaign manager (flag: campaigns_enabled) ----
export const createCampaign = (o = {}) => rpc('cc_create_campaign', { p_name: o.name, p_source: o.source ?? null, p_medium: o.medium ?? null, p_campaign: o.campaign, p_landing: o.landing ?? '/' });
export const listCampaigns = (limit = 100) => rpc('cc_list_campaigns', { p_limit: limit });
export const setCampaignActive = (id, active) => rpc('cc_set_campaign_active', { p_id: id, p_active: active });

// ---- Live integration: AI assist (Gemini) + transactional email (Resend) ----
export const aiAssist = async (task, ctx = {}) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('ai-assist', { body: { task, ...ctx } });
  if (error) throw new Error((error && error.message) || 'AI request failed');
  if (data && data.error) throw new Error(data.error);
  return data;
};
export const sendEmail = async (o = {}) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('send-email', { body: { to: o.to, subject: o.subject, text: o.text, html: o.html ?? null } });
  if (error) throw new Error((error && error.message) || 'Email failed');
  if (data && data.error) throw new Error(data.error);
  return data;
};

// ---- Live integration: FMCSA carrier verification (edge function fmcsa-verify) ----
export const fmcsaVerify = async (o = {}) => {
  const { getClient } = await import('./supabaseClient.js');
  const sb = await getClient();
  // FMCSA (QCMobile, L&I and SAFER) answers 403 to servers outside the US. Supabase runs a function in the region nearest the caller, so a lookup made from Pakistan or Europe came back 'authority unknown' (10 Dec 2026). Pin it to a US region.
  const _invoke = sb.functions.invoke('fmcsa-verify', { headers: { 'x-region': 'us-east-1' }, body: { carrier_org: o.carrierOrg ?? null, dot: o.dot ?? null, mc: o.mc ?? null } });
  // 25s, not 15s. The edge function chains socrata/qcmobile -> SAFER lookup -> L&I -> SAFER
  // authority; its worst case when a source HANGS is ~15.3s (v34, after parallelising the first
  // two and dropping the L&I retry-on-timeout). At 15s the browser gave up first and showed
  // "taking too long" even though SAFER was about to answer. Keep this ABOVE the server budget.
  const _timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('FMCSA is taking too long. Please try again, or upload your authority letter (PDF) instead.')), 25000));
  const { data, error } = await Promise.race([_invoke, _timeout]);
  if (error) { const e = new Error((error && error.message) || 'FMCSA verification failed'); e.fn = 'fmcsa-verify'; throw e; }
  if (data && data.error) throw new Error(data.error);
  return data;
};

// ---- Wave G: staff scoped access (carrier-org selector for admin_assign_role) ----
export const listCarrierOrgs = () => rpc('cc_list_carrier_orgs');

// ---- Wave H: staff team chat (flag: team_chat_enabled) ----
export const postChat = (body, name) => rpc('cc_post_chat', { p_body: body, p_name: name ?? null });
export const listChat = (after = 0, limit = 100) => rpc('cc_list_chat', { p_after: after, p_limit: limit });

// ---- ct-waveBG: Partner Portal (broker / shipper / facility self-service) ----
// Self-scoping like the carrier pocket API: the server resolves the partner org from
// the session (my_partner_org), so a partner only ever sees/writes its own records.
export const partnerRegister = (kind, company, mc) => rpc('cc_partner_register', { p_kind: kind, p_company: company, p_mc: mc ?? null });
// bl_bp_0312 — broker tiered trust (screen in seconds, documents later)
export const partnerBrokerScreen = (mc, dot) => rpc('partner_broker_screen', { p_mc: mc ?? null, p_dot: dot ?? null });
export const partnerAgentDeclare = (parentMc, parentCompany, contactEmail) => rpc('partner_agent_declare', { p_parent_mc: parentMc, p_parent_company: parentCompany ?? null, p_contact_email: contactEmail ?? null });
export const partnerTrustStatus = () => rpc('partner_trust_status');
export const partnerAgentConfirmGet = (token) => rpc('partner_agent_confirm_get', { p_token: token });
export const partnerAgentConfirm = (token, decision, name, note) => rpc('partner_agent_confirm', { p_token: token, p_decision: decision, p_name: name ?? null, p_note: note ?? null });
export const ccBrokerTrustQueue = () => rpc('cc_broker_trust_queue');
export const ccBrokerTrustSet = (org, action, note) => rpc('cc_broker_trust_set', { p_org: org, p_action: action, p_note: note ?? null });
// bl_bp_0313 — identity claim (own-MC brokers), parent-side agent management, claim-confirm page
export const partnerIdentityResend = () => rpc('partner_identity_resend');
export const partnerIdentityRequestCall = (phone, note) => rpc('partner_identity_request_call', { p_phone: phone ?? null, p_note: note ?? null });
// bl_bp_0592 — FMCSA lists no email AND no phone: the broker asks to be confirmed through their company's main line
export const partnerIdentityCompanyRequest = (p) => rpc('partner_identity_company_request', { p });
export const partnerAgentsList = () => rpc('partner_agents_list');
export const partnerAgentDecide = (agentOrg, decision, note) => rpc('partner_agent_decide', { p_agent_org: agentOrg, p_decision: decision, p_note: note ?? null });
export const partnerAgentInvite = (email, name) => rpc('partner_agent_invite', { p_email: email, p_name: name ?? null });
export const partnerAgentInviteRevoke = (id) => rpc('partner_agent_invite_revoke', { p_id: id });
// bl_bp_0318 — an agent account holds several brokerages; each row confirmed by email code / link / LoadBoot owner
export const partnerAgentParentRemove = (id) => rpc('partner_agent_parent_remove', { p_id: id });
export const partnerAgentParentResend = (id) => rpc('partner_agent_parent_resend', { p_id: id });
// bl_bp_0319 — shipper business check (company email domain: MX + website), no documents to request a quote
export const partnerShipperStatus = () => rpc('partner_shipper_status');
export const partnerShipperVerify = () => rpc('partner_shipper_verify');
export const partnerShipperCompanyEmail = (email) => rpc('partner_shipper_company_email', { p_email: email });
export const ccShipperTrustQueue = () => rpc('cc_shipper_trust_queue');
export const ccShipperTrustSet = (org, action, note) => rpc('cc_shipper_trust_set', { p_org: org, p_action: action, p_note: note ?? null });
export const partnerClaimGet = (token) => rpc('partner_claim_get', { p_token: token });
export const partnerClaimConfirm = (token, decision, name, note) => rpc('partner_claim_confirm', { p_token: token, p_decision: decision, p_name: name ?? null, p_note: note ?? null });
// bl_bp_0314 — self-service voice OTP to the FMCSA-listed phone (identity for own-MC brokers, parent confirmation for agents)
export const partnerVerifyCall = (purpose) => rpc('partner_verify_call', { p_purpose: purpose });
export const partnerVerifyCode = (code) => rpc('partner_verify_code', { p_code: code });

export const partnerOverview = () => rpc('cc_partner_overview');
// broker
export const partnerPostLoad = (o = {}) => rpc('cc_partner_post_load', { p_origin: o.origin, p_destination: o.destination, p_equipment: o.equipment ?? null, p_rate: o.rate ?? null, p_miles: o.miles ?? null, p_pickup: o.pickup ?? null, p_weight: o.weight ?? null, p_commodity: o.commodity ?? null, p_notes: o.notes ?? null, p_idempotency_key: o.idempotencyKey ?? null, p_origin_full: o.originFull ?? null, p_destination_full: o.destinationFull ?? null, p_pickup_lat: o.pickupLat ?? null, p_pickup_lng: o.pickupLng ?? null, p_delivery_lat: o.deliveryLat ?? null, p_delivery_lng: o.deliveryLng ?? null });
export const partnerMyLoads = (limit) => rpc('cc_partner_my_loads', { p_limit: limit ?? 50 });
// Load Wizard (Inc 44) — richer broker submission with duplicate detection + document checklist.
export const partnerSubmitLoad = (o = {}) => rpc('cc_partner_submit_load', { p: o });
export const partnerCarrierDirectory = () => rpc('cc_partner_carrier_directory');
export const partnerCarrierCapacity = (ids) => rpc('cc_partner_carrier_capacity', { p_carriers: ids });
export const loadPickupStatus = (load) => rpc('cc_load_pickup_status', { p_load: load });
export const myCapacity = () => rpc('cc_my_capacity');
export const myFreeTrucks = () => rpc('cc_my_free_trucks');
export const partnerCarrierReviews = (org) => rpc('cc_partner_carrier_reviews', { p_org: org });
export const partnerLoadFull = (loadId) => rpc('cc_partner_load_full', { p_load: loadId });
export const partnerTrackLoad = (loadId) => rpc('cc_partner_track_load', { p_load: loadId });
export const pocketTripDocs = (tripId) => rpc('cc_pocket_trip_docs', { p_trip: tripId });
export const partnerEligibleDetail = (loadId) => rpc('cc_partner_eligible_detail', { p_load: loadId });
export const requestPacketCopies = (tripId) => rpc('cc_request_packet_copies', { p_trip: tripId });
export const partnerCarrierPacket = (loadId) => rpc('cc_partner_carrier_packet', { p_load: loadId });
export const ccAskReschedule = (id) => rpc('cc_ask_reschedule', { p_id: id });
export const partnerExtendOffer = (loadId, minutes) => rpc('cc_partner_extend_offer', { p_load: loadId, p_minutes: minutes ?? 15 });
export const partnerOfferWithdraw = (loadId) => rpc('cc_partner_offer_withdraw', { p_load: loadId });
export const marketRpm = () => rpc('cc_market_rpm');
export const laneRate = (o, d2, eq, miles) => rpc('cc_lane_rate', { p_o_state: o ?? null, p_d_state: d2 ?? null, p_equipment: eq, p_miles: miles ?? null });
export const publicMarketRates = () => rpc('get_public_market_rates');
export const setOrgLogo = (path) => rpc('cc_set_org_logo', { p_path: path });
export const loadChecklist = (subjectType, subjectId) => rpc('cc_load_checklist', { p_subject_type: subjectType, p_subject_id: subjectId });
export const loadChecklistSet = (id, status) => rpc('cc_load_checklist_set', { p_id: id, p_status: status });
// shipper
export const partnerRequestShipment = (o = {}) => rpc('cc_partner_request_shipment', { p_origin: o.origin, p_destination: o.destination, p_ready: o.ready ?? null, p_equipment: o.equipment ?? null, p_weight: o.weight ?? null, p_commodity: o.commodity ?? null, p_pieces: o.pieces ?? null, p_accessorials: o.accessorials ?? null, p_notes: o.notes ?? null, p_facility_notes: o.facility_notes ?? null, p_dock_hours: o.dock_hours ?? null, p_appointment_required: o.appointment_required ?? false });
export const partnerMyShipments = (limit) => rpc('cc_partner_my_shipments', { p_limit: limit ?? 50 });
// facility
export const partnerCreateAppointment = (o = {}) => rpc('cc_partner_create_appointment', { p_direction: o.direction ?? 'inbound', p_window_start: o.windowStart, p_window_end: o.windowEnd ?? null, p_dock: o.dock ?? null, p_carrier_name: o.carrierName ?? null, p_reference: o.reference ?? null, p_notes: o.notes ?? null });
export const partnerAppointments = (limit) => rpc('cc_partner_appointments', { p_limit: limit ?? 100 });
export const partnerSetAppointmentStatus = (id, status) => rpc('cc_partner_set_appointment_status', { p_id: id, p_status: status });

// ---- ct-waveBG: Partner Intake (staff side, Command Center) — RBAC: partners.view/manage ----
export const partnerIntakeOverview = () => rpc('cc_partner_intake_overview');
export const listPartnerLoads = (o = {}) => rpc('cc_list_partner_loads', { p_status: o.status ?? null, p_limit: o.limit ?? 100 });
export const decidePartnerLoad = (id, action) => rpc('cc_decide_partner_load', { p_id: id, p_action: action });
export const partnerLoadReview = (id) => rpc('cc_partner_load_review', { p_id: id });
export const listPartnerShipments = (o = {}) => rpc('cc_list_partner_shipments', { p_status: o.status ?? null, p_limit: o.limit ?? 100 });
export const decidePartnerShipment = (id, action) => rpc('cc_decide_partner_shipment', { p_id: id, p_action: action });
export const listPartnerAppointmentsAll = (limit) => rpc('cc_list_partner_appointments_all', { p_limit: limit ?? 200 });
// partner invoicing (cte)
export const createPartnerInvoice = (o = {}) => rpc('cc_create_partner_invoice', { p_partner_org: o.org, p_amount: o.amount, p_description: o.description ?? null, p_due: o.due ?? null });
export const listPartnerInvoicesAll = (o = {}) => rpc('cc_list_partner_invoices_all', { p_status: o.status ?? null, p_limit: o.limit ?? 200 });
export const setPartnerInvoiceStatus = (id, status) => rpc('cc_set_partner_invoice_status', { p_id: id, p_status: status });
export const partnerMyInvoices = (limit) => rpc('cc_partner_my_invoices', { p_limit: limit ?? 100 });
export const listPartnerOrgs = () => rpc('cc_list_partner_orgs');
export const partnerNotifications = (limit) => rpc('cc_partner_notifications', { p_limit: limit ?? 50 });
export const partnerMarkNotificationRead = (id) => rpc('cc_partner_mark_notification_read', { p_id: id });
export const partnerMarkAllNotificationsRead = () => rpc('cc_partner_mark_all_notifications_read');
export const pocketMarkAllNotificationsRead = () => rpc('cc_pocket_mark_all_notifications_read');
export const partnerGetProfile = () => rpc('cc_partner_get_profile');
export const partnerUpdateProfile = (o = {}) => rpc('cc_partner_update_profile', { p_company: o.company, p_contact_name: o.contactName ?? null, p_phone: o.phone ?? null, p_email: o.email ?? null, p_address: o.address ?? null });
// developer API keys (ctj)
export const createApiKey = (name, scopes) => rpc('cc_create_api_key', { p_name: name, p_scopes: scopes ?? ['read'] });
export const listApiKeys = () => rpc('cc_list_api_keys');
export const revokeApiKey = (id) => rpc('cc_revoke_api_key', { p_id: id });
// manual payments (ctn) — no gateway required
export const getPaymentInstructions = () => rpc('cc_get_payment_instructions');
export const setPaymentInstructions = (text) => rpc('cc_set_payment_instructions', { p_text: text });
export const partnerSubmitInvoicePayment = (id, proofPath, expectedDate, ref, note) => rpc('cc_partner_submit_invoice_payment', { p_id: id, p_proof_path: proofPath ?? null, p_expected_date: expectedDate ?? null, p_ref: ref ?? null, p_note: note ?? null });
// carrier verification center (cua) — real FMCSA-backed
export const recordCarrierVerification = (carrier, result) => rpc('cc_record_carrier_verification', { p_carrier: carrier, p_result: result });
export const listCarrierVerifications = (o = {}) => rpc('cc_list_carrier_verifications', { p_carrier: o.carrier ?? null, p_limit: o.limit ?? 100 });
export const verificationQueue = (limit) => rpc('cc_verification_queue', { p_limit: limit ?? 100 });
// marketing brand kit (cub)
export const getBrandKit = () => rpc('cc_get_brand_kit');
export const setBrandKit = (data) => rpc('cc_set_brand_kit', { p_data: data });
// plugin framework (cuc)
// form builder (cud)
export const saveCustomForm = (o = {}) => rpc('cc_save_custom_form', { p_key: o.key, p_title: o.title, p_description: o.description ?? null, p_fields: o.fields ?? [], p_thank_you: o.thankYou ?? null, p_redirect: o.redirect ?? null, p_status: o.status ?? 'draft' });
export const listCustomForms = () => rpc('cc_list_custom_forms');
export const listPlugins = () => rpc('cc_list_plugins');
export const listInstalledPlugins = () => rpc('cc_list_installed_plugins');
export const installPlugin = (id, config) => rpc('cc_install_plugin', { p_plugin: id, p_config: config ?? {} });
export const setPluginEnabled = (id, enabled) => rpc('cc_set_plugin_enabled', { p_id: id, p_enabled: enabled });
export const uninstallPlugin = (id) => rpc('cc_uninstall_plugin', { p_id: id });

// NOTE — deferred modules (NOT built yet, intentionally absent from the RPC surface):
// content/blog page builder, fleet live locations, smart matching UI, live ELD sync.
// They return one-by-one in later phases behind feature flags.

export default { rpc };

// #31 — self-scoped profile avatar
export const setMyAvatar = (path) => rpc('cc_set_my_avatar', { p_path: path });
export const myAvatar = () => rpc('cc_my_avatar');

// #54 — automation: sweep lapsing compliance docs and auto-warn carriers (idempotent)
export const runComplianceExpirySweep = (days) => rpc('cc_run_compliance_expiry_sweep', { p_days: days ?? 30 });

// #54 — automation: auto-expire stale (undecided) booking requests
export const runStaleBookreqSweep = (days) => rpc('cc_run_stale_bookreq_sweep', { p_days: days ?? 5 });

// ---- Safety v2 (design LOCKED 2026-07-04): emergency contacts + trip incident reporting ----
export const emergencyContacts = () => rpc('cc_emergency_contacts', {});
export const emergencyContactAdd = (name, relation, phone) => rpc('cc_emergency_contact_add', { p_name: name, p_relation: relation, p_phone: phone });
export const emergencyContactDelete = (id) => rpc('cc_emergency_contact_delete', { p_id: id });
// bl_drv_0635: owner only — each active driver's own emergency contacts, read-only
export const driverEmergencyContacts = () => rpc('cc_driver_emergency_contacts', {});
export const reportTripIncident = (o) => rpc('cc_report_trip_incident', { p_trip: o.trip, p_type: o.type, p_need: o.need, p_note: o.note ?? null, p_lat: o.lat, p_lng: o.lng, p_accuracy: o.accuracy ?? null, p_location: o.location ?? null, p_proofs: o.proofs ?? [] });
export const myTripIncidents = (trip) => rpc('cc_my_trip_incidents', { p_trip: trip ?? null });
export const safetyIncidents = (status) => rpc('cc_safety_incidents', { p_status: status ?? null });
export const ackIncident = (id) => rpc('cc_ack_incident', { p_id: id });
export const approveIncidentReschedule = (id, win, note) => rpc('cc_approve_incident_reschedule', { p_id: id, p_new_window: win, p_note: note ?? null });

/* ---- 2026-08 app-audit backend features (bl_ux_0192) ---- */
export const fuelPricesGet = () => rpc('fuel_prices_get');
export const deviceSeen = (key, label, ua) => rpc('device_seen', { p_key: key, p_label: label ?? null, p_ua: ua ?? null });
export const myDevices = () => rpc('my_devices');
export const facilityReviewSubmit = (trip, kind, stars, comment) => rpc('facility_review_submit', { p_trip: trip, p_kind: kind, p_stars: stars, p_comment: comment ?? null });
export const facilityRatings = (keys) => rpc('facility_ratings', { p_keys: keys });

// bl_cc_0237: staff-side live tracking feed for the CC Loads & trips tracker (loadTracker.js)
export const staffTrackLoad = (loadId) => rpc('cc_staff_track_load', { p_load: loadId });

// bl_fleet_0234: full fleet view for CC Carrier 360 (restored after a parallel-session merge dropped it)
export const ccCarrierFleet360 = (orgId) => rpc('cc_carrier_fleet_360', { p_org: orgId });

// ---- bl_drv_0344: driver access — invite, permissions, driver mode, CC visibility ----
export const driverPermissionCatalog = () => rpc('cc_driver_permission_catalog');
export const driverAccessList = () => rpc('cc_driver_access_list');
// replaces the 3-arg signature: perms null = preset's perms; via = ['email'] | ['link'] | ['email','whatsapp'] (email is the only server-sent channel)
export const carrierInviteDriver = (fleetDriver, email, phone, perms, preset, via) => rpc('cc_carrier_invite_driver', { p_fleet_driver: fleetDriver, p_email: email ?? null, p_phone: phone ?? null, p_perms: perms ?? null, p_preset: preset || 'driver', p_via: via || ['email'] });
export const driverInviteResend = (inviteId) => rpc('cc_driver_invite_resend', { p_invite: inviteId });
export const driverInviteRevoke = (inviteId) => rpc('cc_driver_invite_revoke', { p_invite: inviteId });
export const driverInvitePeek = (token) => rpc('cc_driver_invite_peek', { p_token: token });
export const acceptDriverInvite = (token, platform) => rpc('cc_accept_driver_invite', { p_token: token, p_platform: platform ?? null });
export const driverGrantsGet = (userId) => rpc('cc_driver_grants_get', { p_user: userId });
export const driverGrantsSet = (userId, perms, preset) => rpc('cc_driver_grants_set', { p_user: userId, p_perms: perms || [], p_preset: preset ?? null });
export const driverSetStatus = (userId, status) => rpc('cc_driver_set_status', { p_user: userId, p_status: status });
export const driverOrgSettings = (requireAndroidApp) => rpc('cc_driver_org_settings', { p_require_android_app: requireAndroidApp ?? null });
export const driverDocsForOwner = (fleetDriver) => rpc('cc_driver_docs_for_owner', { p_fleet_driver: fleetDriver ?? null });
export const driverDocReview = (docId, status, note) => rpc('cc_driver_doc_review', { p_doc: docId, p_status: status, p_note: note ?? null });
export const myDriverContext = () => rpc('cc_my_driver_context');
export const driverHeartbeat = (o = {}) => rpc('cc_driver_heartbeat', { p_platform: o.platform ?? null, p_standalone: o.standalone ?? null, p_device: o.device ?? null, p_location_on: o.locationOn ?? null });
export const driverUpdateMyProfile = (o = {}) => rpc('cc_driver_update_my_profile', { p_phone: o.phone ?? null, p_avatar_path: o.avatarPath ?? null });
export const driverMyDocs = () => rpc('cc_driver_my_docs');
export const driverDocUpload = (o = {}) => rpc('cc_driver_doc_upload', { p_kind: o.kind, p_path: o.path, p_file_name: o.fileName ?? null, p_content_type: o.contentType ?? null, p_size: o.size ?? null, p_expires_on: o.expiresOn ?? null });
export const driverMyEarnings = (days) => rpc('cc_driver_my_earnings', { p_days: days ?? 30 });
export const driverMySettlements = () => rpc('cc_driver_my_settlements');
export const ccCarrierDriverAccess = (orgId) => rpc('cc_carrier_driver_access', { p_org: orgId });
export const ccDriverAdoptionKpis = () => rpc('cc_driver_adoption_kpis');

// ---- Dispatcher Dialer (bl_dial_0351) — Telnyx WebRTC softphone. Access is decided server-side; the Telnyx key never reaches the browser.
export const dialerBootstrap = () => rpc('dialer_bootstrap', {});
export const dialerHeartbeat = () => rpc('dialer_heartbeat', {});
export const dialerForwardSet = (number) => rpc('dialer_forward_set', { p_number: number ?? '' });   // bl_dial_0351e — dispatcher's own US/CA forward mobile
export const dialerWaAlertSet = (number, on = true) => rpc('dialer_wa_alert_set', { p_number: number ?? '', p_on: on });   // bl_dial_0487 — dispatcher's WhatsApp call-alert number (any country) / off
export const dialerLookup = (number) => rpc('dialer_lookup', { p_number: number });
export const dialerCallStart = (p) => rpc('dialer_call_start', { p: p ?? {} });
export const dialerCallUpdate = (id, p) => rpc('dialer_call_update', { p_id: id, p: p ?? {} });
export const dialerCallTag = (id, p) => rpc('dialer_call_tag', { p_id: id, p: p ?? {} });
export const dialerCallbackSet = (id, status) => rpc('dialer_callback_set', { p_id: id, p_status: status });
export const dialerHistory = (limit, before, q) => rpc('dialer_history', { p_limit: limit ?? 50, p_before: before ?? null, p_q: q ?? null });
async function _fnError(error, fallback) {
  let msg = (error && error.message) || fallback;
  try { const j = error && error.context && typeof error.context.json === 'function' ? await error.context.json() : null; if (j && j.error) msg = j.error; } catch (_) {}
  return new Error(msg);
}
export async function dialerToken() {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-token', { body: {} });
  if (error) throw await _fnError(error, 'Could not reach the phone service');
  return data;
}
// bl_dial_0351c: the phone just registered — if a caller is still ringing for this dispatcher (they came from the push), take the call.
export async function dialerClaimWaiting() {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-token', { body: { claim: true } });
  if (error) return { claimed: false };
  return data || { claimed: false };
}
export async function dialerRecordingBlob(callId) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-recording', { body: { call_id: callId } });
  if (error) throw await _fnError(error, 'Recording not available');
  if (!(data instanceof Blob)) throw new Error((data && data.error) || 'Recording not available');
  return new Blob([data], { type: 'audio/mpeg' });
}
// bl_dial_0514 — call transcript (Telnyx speech-to-text). Start runs in the background; poll dialerTranscriptGet.
export async function dialerTranscribe(callId, force) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-transcribe', { body: { call_id: callId, force: !!force } });
  if (error) throw await _fnError(error, 'Transcript not available');
  if (data && data.error) throw new Error(data.error);
  return data || {};
}
export const dialerTranscriptGet = (callId) => rpc('dialer_transcript_get', { p_call: callId });
// 0458d — Riley (Retell) recording bytes through retell-admin; the CloudFront link itself does not play on iOS.
export async function rileyRecordingBlob(callId) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('retell-admin', { body: { op: 'recording', call_id: callId } });
  if (error) throw await _fnError(error, 'Recording not available');
  if (!(data instanceof Blob)) throw new Error((data && data.error) || 'Recording not available');
  return new Blob([data], { type: 'audio/wav' });
}
export const ccDialerOverview = () => rpc('cc_dialer_overview', {});
export const ccDialerCalls = (p) => rpc('cc_dialer_calls', { p: p ?? {} });
// bl_dial_0352 — dispatcher text messages (same line as their calls). Sending goes through the telnyx-sms edge function.
export const dialerSmsThreads = () => rpc('dialer_sms_threads', {});
export const dialerSmsThread = (number, before) => rpc('dialer_sms_thread', { p_number: number, p_before: before ?? null });
// bl_sms_0533 — the conversation has an owner: pass thread_id (and reply_to for a quoted reply). The server brands the
// text ("LoadBoot: " … "Reply STOP to opt out.") and picks the line + messaging profile; the browser never decides those.
export async function dialerSmsSend(to, body, opts) {
  const sb = await getClient();
  const o = opts || {};
  const { data, error } = await sb.functions.invoke('telnyx-sms', { body: { to, body, thread_id: o.thread_id || null, reply_to: o.reply_to || null } });
  if (error) throw await _fnError(error, 'Could not send that text');
  return data;
}
export const dialerSmsClaim = (id) => rpc('dialer_sms_claim', { p_id: id });
export const ccSmsThreads = (p) => rpc('cc_sms_threads', { p: p ?? {} });
export const ccSmsAssign = (id, userId) => rpc('cc_sms_assign', { p_id: id, p_user: userId ?? null });
export const ccDialerSms = (p) => rpc('cc_dialer_sms', { p: p ?? {} });
// bl_dial_0547 — CC Text messages: main line, test numbers, go-live switches, document-text feed.
export const ccSmsCenter = () => rpc('cc_sms_center');
export const ccDocSmsConfigSet = (p) => rpc('cc_doc_sms_config_set', { p: p ?? {} });
export const ccDocSmsTest = (number) => rpc('cc_doc_sms_test', { p_number: number });
// bl_dial_0390 — SMS consent registry. A number cannot be texted until it has a live consent row;
// the rule is a trigger on dialer_messages, so these RPCs are the UI's way to see and create one.
export const dialerSmsConsentState  = (number) => rpc('dialer_sms_consent_state',  { p: { number } });
export const dialerSmsConsentRecord = (p) => rpc('dialer_sms_consent_record', { p: p ?? {} });
export const dialerSmsConsentRevoke = (number) => rpc('dialer_sms_consent_revoke', { p: { number } });
// Carrier portal: lifts the signup checkbox into the same registry. Idempotent, safe to call on boot.
export const smsConsentSelfSync = () => rpc('sms_consent_self_sync', {});
// Carriers who signed up before the checkbox existed: the portal asks them once (app/carrier/sms-optin.js).
export const smsConsentSelfState = () => rpc('sms_consent_self_state', {});
export const smsConsentSetSelf = (consent) => rpc('sms_consent_set_self', { p: { consent: !!consent } });
// bl_wa_0367 — WhatsApp inbox. ONE shared WABA number, one OWNER per conversation; the 24-hour window and the
// approved-template rule are enforced server-side (wa_send_prepare). Sending goes through the telnyx-whatsapp edge function.
export const waInbox = () => rpc('wa_inbox', {});
export const waThread = (id, before) => rpc('wa_thread', { p_id: id, p_before: before ?? null });
export const waClaim = (id) => rpc('wa_claim', { p_id: id });
export const waStart = (number, name) => rpc('wa_start', { p_number: number, p_contact_name: name ?? null });
export async function waSend(body) {                       // { thread_id | to, body } or { thread_id | to, template: { name, vars } }; + reply_to (bl_wa_0532, any kind)
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-whatsapp', { body: body || {} });
  if (error) throw await _fnError(error, 'Could not send that WhatsApp message');
  return data;
}
export const ccWaOverview = (p) => rpc('cc_wa_overview', { p: p ?? {} });
export const ccWaAssign = (id, userId) => rpc('cc_wa_assign', { p_id: id, p_user: userId ?? null });
export const ccWaThreadSet = (p) => rpc('cc_wa_thread_set', { p: p ?? {} });
export const ccWaTemplateSet = (p) => rpc('cc_wa_template_set', { p: p ?? {} });
export const ccWaNotifyAssigned = (userId) => rpc('cc_wa_notify_assigned', { p_user: userId });
// bl_wa_0487 — staff hide a message from the dispatcher (Command Center only); false shows it again
export const ccWaMessageHide = (id, hidden) => rpc('cc_wa_message_hide', { p_id: id, p_hidden: hidden !== false });
// bl_wa_0489 — staff take an approved template out of every dispatcher's picker; false puts it back
export const ccWaTemplateHide = (name, hidden) => rpc('cc_wa_template_hide', { p_name: name, p_hidden: hidden !== false });
// bl_wa_0377 - the templates' REAL status, read from Meta through Telnyx (the account that owns the WABA).
// { action: 'sync' } reads them all and writes them into wa_templates; { action: 'submit', name } sends one
// drafted template off for Meta's approval. Staff only - the edge function calls the RPCs as the caller.
export async function ccWaTemplatesSync(body) {
  const sb = await getClient();
  const { data, error } = await sb.functions.invoke('telnyx-wa-templates', { body: body || { action: 'sync' } });
  if (error) throw await _fnError(error, 'Could not read the templates from Meta');
  // v3: the function reports every Telnyx call it tried and how many rows came back. When a sync finds nothing,
  // that list is the whole diagnosis, so it goes to the console instead of being thrown away.
  if (data && data.probe) { try { console.log('[wa templates probe]', JSON.stringify(data.probe)); } catch (_) {} }
  if (data && data.error) throw new Error(data.error);
  return data;
}
export const ccWaTemplateSubmit = (name) => ccWaTemplatesSync({ action: 'submit', name });
// bl_wa_0372 — one WhatsApp attachment, streamed through the edge function so the Telnyx URL never reaches the
// browser and only the conversation's owner (or staff) can open it. Binary: functions.invoke would corrupt it.
// bl_wa_0375 — a file on its way OUT: straight into the private wa-media bucket. The browser never makes a
// public link; telnyx-whatsapp signs a 15-minute one at send time.
export async function waUploadMedia(threadId, file) {
  const sb = await getClient();
  const mime = (file.type || 'application/octet-stream').split(';')[0];
  const fromName = (file.name || '').includes('.') ? (file.name.split('.').pop() || '').toLowerCase().slice(0, 8) : '';
  const ext = fromName || (mime.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '').slice(0, 8);
  const rand = (self.crypto && self.crypto.randomUUID) ? self.crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
  const path = 'wa/' + threadId + '/' + rand + '.' + ext;
  const { error } = await sb.storage.from('wa-media').upload(path, file, { contentType: mime, upsert: false });
  if (error) throw new Error((error && error.message) || 'That file could not be uploaded.');
  const kind = mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : 'document';
  return { path, mime, kind, file_name: file.name || '' };
}
export async function waMediaBlob(messageId) {
  const sb = await getClient();
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(sb.supabaseUrl + '/functions/v1/telnyx-wa-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: sb.supabaseKey, Authorization: 'Bearer ' + ((session && session.access_token) || '') },
    body: JSON.stringify({ message_id: messageId }),
  });
  const ct = r.headers.get('content-type') || '';
  if (!r.ok || ct.includes('application/json')) {
    let m = 'Attachment not available'; try { m = (await r.json()).error || m; } catch (_) {}
    throw new Error(m);
  }
  return await r.blob();
}
export const ccDialerLineUpsert = (p) => rpc('cc_dialer_line_upsert', { p: p ?? {} });
export const ccDialerLineRelease = (lineId) => rpc('cc_dialer_line_release', { p_line: lineId });
// bl_dial_0456 — number pool (every Telnyx number LoadBoot owns; assign to a dispatcher from here)
export const ccDialerNumbers = () => rpc('cc_dialer_numbers', {});
export const ccDialerNumberAdd = (p) => rpc('cc_dialer_number_add', { p: p ?? {} });
export const ccDialerNumberRemove = (id) => rpc('cc_dialer_number_remove', { p_id: id });
// bl_disp_0457 — carrier requests queue (pause / change-dispatcher requests from carriers)
export const ccDispatcherRequests = () => rpc('cc_dispatcher_requests', {});
export const ccDispatcherRequestResolve = (id, action, note) => rpc('cc_dispatcher_request_resolve', { p_id: id, p_action: action, p_note: note || null });
export const ccDialerConfigSet = (p) => rpc('cc_dialer_config_set', { p: p ?? {} });

// ---- Dispatcher Mailbox (bl_dmail_0356) — a real IMAP/SMTP mailbox inside the portal. The password lives in Vault; IMAP/SMTP work happens in the `dmail` edge function.
export const dmailBootstrap = (account) => rpc('dmail_bootstrap', { p_account: account ?? null });
export const dmailList = (p) => rpc('dmail_list', { p: p ?? {} });
export const dmailThread = (account, thread, folder) => rpc('dmail_thread', { p_account: account, p_thread: thread, p_folder: folder ?? null });
export const dmailDraftSave = (p) => rpc('dmail_draft_save', { p: p ?? {} });
export const dmailDraftDiscard = (id) => rpc('dmail_draft_discard', { p_id: id });
export const dmailPoll = (account) => rpc('dmail_poll', { p_account: account });
export const dmailContacts = (account, q) => rpc('dmail_contacts', { p_account: account, p_q: q ?? '' });
// action: sync | verify | send | mark | move | delete | attachment (attachment answers with a Blob)
export async function dmailAct(body) {
  const sb = await getClient();
  if (body && body.action === 'attachment') {   // binary: functions.invoke would decode a PDF as text and corrupt it, so fetch it raw
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(sb.supabaseUrl + '/functions/v1/dmail', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: sb.supabaseKey, Authorization: 'Bearer ' + ((session && session.access_token) || '') }, body: JSON.stringify(body) });
    if (!r.ok) { let m = 'Could not download that file'; try { m = (await r.json()).error || m; } catch (_) {} throw new Error(m); }
    return await r.blob();
  }
  const { data, error } = await sb.functions.invoke('dmail', { body });
  if (error) throw await _fnError(error, 'The mail service is unreachable');
  if (data && !(data instanceof Blob) && data.error) throw new Error(data.error);
  return data;
}
export const ccDmailOverview = () => rpc('cc_dmail_overview', {});
export const ccDmailActivity = (p) => rpc('cc_dmail_activity', { p: p ?? {} });   // bl_dmail_0357 — every email in/out across all dispatcher mailboxes
export const ccDmailContact = (email, limit) => rpc('cc_dmail_contact', { p_email: email || '', p_limit: limit ?? 100 });   // bl_dmail_0505 — Web leads: email history + shared mailboxes
export const ccDmailAccountSave = (p) => rpc('cc_dmail_account_save', { p: p ?? {} });
export const ccDmailAssign = (account, user, name) => rpc('cc_dmail_assign', { p_account: account, p_user: user ?? null, p_name: name ?? null });   // bl_dmail_0359: assigning also sets From name + brand signature
export const ccDmailIdentityApply = (account, name) => rpc('cc_dmail_identity_apply', { p_account: account, p_name: name ?? null });
export const ccDmailSetStatus = (account, status) => rpc('cc_dmail_set_status', { p_account: account, p_status: status });
export const ccDmailDelete = (account, address) => rpc('cc_dmail_delete', { p_account: account, p_confirm: address });   // bl_dmail_0501 / bl_mail_0639: paused or error + unassigned + no aliases only

// --- Email catalog (bl_comm_0391-0394): one registry for every email we can send ---
export const emailCatalog = (status, q) => rpc('cc_email_catalog', { p_status: status || null, p_q: q || null });
export const emailDetail = (key) => rpc('cc_email_detail', { p_key: key });
export const emailSave = (key, patch) => rpc('cc_email_save', { p_key: key, p_patch: patch });
export const emailOverrideSave = (key, subject, html, active) => rpc('cc_email_override_save', { p_key: key, p_subject: subject, p_html: html, p_active: !!active });
export const emailPreview = (key, subject, html) => rpc('cc_email_preview', { p_key: key, p_subject: subject || null, p_html: html || null });
export const emailTemplateNew = (p) => rpc('cc_email_template_new', p);
// bl_comm_0396: who actually got one email — sends and preference blocks in one timeline
// bl_comm_0398: the Live / Test / Off switch on one email
export const emailMode = (key, mode, testTo, note) => rpc('cc_email_mode', { p_key: key, p_mode: mode, p_test_to: testTo || null, p_note: note || null });
// bl_dial_0550: the SMS that rides with a carrier email (switch + words per catalog row). dry = validate/preview only.
export const emailSms = (key) => rpc('cc_email_sms', { p_key: key });
export const emailSmsSet = (key, enabled, text, dry) => rpc('cc_email_sms_set', { p_key: key, p_enabled: !!enabled, p_text: text ?? null, p_dry: !!dry });
export const emailSends = (key, o = {}) => rpc('cc_email_sends', { p_key: key, p_status: o.status || null, p_q: o.q || null, p_limit: o.limit || 50, p_offset: o.offset || 0 });
// bl_comm_0446 — the unsubscribe engine (CC "Unsubscribes", #/unsubscribes). Ask emailCanSend(to, key) BEFORE any hand send.
export const unsubOverview = (days) => rpc('cc_unsub_overview', { p_days: days || 30 });
export const unsubEvents = (o = {}) => rpc('cc_unsub_events', { p_q: o.q || null, p_group: o.group || null, p_source: o.source || null, p_reason: o.reason || null, p_action: o.action || null, p_from: o.from || null, p_to: o.to || null, p_limit: o.limit || 100, p_offset: o.offset || 0 });
export const unsubAddresses = (o = {}) => rpc('cc_unsub_addresses', { p_q: o.q || null, p_group: o.group || null, p_limit: o.limit || 100, p_offset: o.offset || 0 });
export const unsubPerson = (email) => rpc('cc_unsub_person', { p_email: email });
export const unsubSet = (o) => rpc('cc_unsub_set', { p_email: o.email, p_action: o.action, p_scope: o.scope || 'group', p_groups: o.groups || null, p_reason_code: o.reason_code || null, p_reason_text: o.reason_text || null, p_note: o.note || null });
export const unsubSettingsSet = (p) => rpc('cc_unsub_settings_set', { p });
export const unsubReasonSet = (code, label, sort, active) => rpc('cc_unsub_reason_set', { p_code: code, p_label: label, p_sort: sort ?? null, p_active: active ?? null });
export const unsubBlocked = (o = {}) => rpc('cc_unsub_blocked', { p_q: o.q || null, p_limit: o.limit || 100, p_offset: o.offset || 0 });
export const unsubFrequencySet = (email, group, days, note) => rpc('cc_unsub_frequency_set', { p_email: email, p_group: group, p_days: days || null, p_note: note || null });
export const emailCanSend = (to, key) => rpc('cc_email_can_send', { p_to: to, p_key: key || null });
// bl_comm_0447 — newsletter double opt-in (CC "Newsletter", #/newsletter). sendConfirm is the owner's approval step.
export const newsletterOverview = (o = {}) => rpc('cc_newsletter_overview', { p_q: o.q || null, p_status: o.status || null, p_limit: o.limit || 200, p_offset: o.offset || 0 });
export const newsletterPerson = (email) => rpc('cc_newsletter_person', { p_email: email });
export const newsletterSendConfirm = (email) => rpc('cc_newsletter_send_confirm', { p_email: email });
export const newsletterPreview = () => rpc('cc_newsletter_preview', {});
export const newsletterSet = (p) => rpc('cc_newsletter_set', { p });
// bl_comm_0448 — LoadBoot Weekly: one engine, three versions (carrier / dispatcher / public newsletter). CC "Newsletter".
export const weeklyOverview = () => rpc('cc_weekly_overview', {});
export const weeklyPreview = (audience, sample) => rpc('cc_weekly_preview', { p_audience: audience, p_sample: sample || null });
export const weeklyIssueSet = (p) => rpc('cc_weekly_issue_set', { p });
export const weeklyContentList = (kind, status) => rpc('cc_weekly_content_list', { p_kind: kind || null, p_status: status || null });
export const weeklyContentSet = (p) => rpc('cc_weekly_content_set', { p });
export const weeklySettingsSet = (p) => rpc('cc_weekly_settings_set', { p });

// ---- investor capital module (bl_inv_0401) ----
// Investor side (portal). Read-only except declaring a payment / confirming a payout.
export const invMe             = () => rpc('inv_me');
export const invClaimByEmail   = () => rpc('inv_claim_by_email'); // 0409 — link a self-signed-up investor by e-mail
// 0410 — self-serve onboarding on the standard offer (settings key self_onboard)
export const invSelfOnboard    = (p) => rpc('inv_self_onboard', { p });
export const invPublishSelfDoc = (p) => rpc('inv_publish_self_doc', { p });
export const invMyRequests     = (agreementId) => rpc('inv_my_requests', { p_agreement: agreementId });
export const invDeclarePayment = (p) => rpc('inv_declare_payment', { p });
export const invLedger         = (agreementId) => rpc('inv_ledger', { p_agreement: agreementId });
export const invStatements     = (agreementId) => rpc('inv_statements', { p_agreement: agreementId });
export const invConfirmPayout  = (payoutId) => rpc('inv_confirm_payout', { p_payout: payoutId });
// Staff side (Command Center). finance.view to read, finance.manage to write.
export const ccInvList           = () => rpc('cc_inv_list');
export const ccInvSaveInvestor   = (p) => rpc('cc_inv_save_investor', { p });
export const ccInvLinkUser       = (investorId, email) => rpc('cc_inv_link_user', { p_investor: investorId, p_email: email });
export const ccInvSaveAgreement  = (p) => rpc('cc_inv_save_agreement', { p });
export const ccInvRequest        = (p) => rpc('cc_inv_request', { p });
export const ccInvConfirmReceipt = (p) => rpc('cc_inv_confirm_receipt', { p });
export const ccInvReverseReceipt = (id, reason) => rpc('cc_inv_reverse_receipt', { p_receipt: id, p_reason: reason });
export const ccInvExpense        = (p) => rpc('cc_inv_expense', { p });
export const ccInvReverseExpense = (id, reason) => rpc('cc_inv_reverse_expense', { p_expense: id, p_reason: reason });
export const ccInvPublishMonth   = (p) => rpc('cc_inv_publish_month', { p });
export const ccInvPay            = (p) => rpc('cc_inv_pay', { p });
export const ccInvDetail         = (agreementId) => rpc('cc_inv_detail', { p_agreement: agreementId });
// bl_inv_0412 — time on the bank slip for a receipt / expense / payout ({kind, id, at|null})
export const ccInvSetTxnTime     = (p) => rpc('cc_inv_set_txn_time', { p });
// bl_inv_0413 — add a receipt to an expense logged without one
export const ccInvExpenseAttach  = (id, receiptUrl) => rpc('cc_inv_expense_attach', { p: { id, receipt_url: receiptUrl } });
// bl_inv_0402 — scenarios, language, flags
export const invSetLang          = (lang) => rpc('inv_set_lang', { p_lang: lang });
export const invFlag             = (p) => rpc('inv_flag', { p });
export const invMyFlags          = (agreementId) => rpc('inv_my_flags', { p_agreement: agreementId });
export const ccInvRejectReceipt  = (id, reason) => rpc('cc_inv_reject_receipt', { p_receipt: id, p_reason: reason });
export const ccInvCloseCommitment = (agreementId, reason) => rpc('cc_inv_close_commitment', { p_agreement: agreementId, p_reason: reason });
export const ccInvReopenCommitment = (agreementId, newCap) => rpc('cc_inv_reopen_commitment', { p_agreement: agreementId, p_new_cap: newCap });
export const ccInvWindDown       = (p) => rpc('cc_inv_wind_down', { p });
export const ccInvAnswerFlag     = (id, answer, resolve = true) => rpc('cc_inv_answer_flag', { p_flag: id, p_answer: answer, p_resolve: resolve });
// bl_inv_0403 — settings, e-sign, growth, projection, proofs
export const invSettings        = () => rpc('inv_settings');
export const invCurrentDoc      = (agreementId) => rpc('inv_current_doc', { p_agreement: agreementId });
export const invSignDoc         = (p) => rpc('inv_sign_doc', { p });
export const invGrowth          = () => rpc('inv_growth');
export const invProjection      = (agreementId) => rpc('inv_projection', { p_agreement: agreementId });
export const ccInvSettingsGet   = () => rpc('cc_inv_settings_get');
export const ccInvSettingsSet   = (key, value) => rpc('cc_inv_settings_set', { p_key: key, p_value: value });
export const ccInvPublishDoc    = (p) => rpc('cc_inv_publish_doc', { p });
export const ccInvCountersign   = (p) => rpc('cc_inv_countersign', { p });
// Private proofs bucket. Path = <agreement_id>/<timestamp>-<safe name>. Returns 'storage:<path>'.
export async function invUploadProof(agreementId, file) {
  const sb = await getClient();
  const safe = String(file.name || 'proof').replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
  const path = agreementId + '/' + Date.now() + '-' + safe;
  const { error } = await sb.storage.from('investor-proofs').upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (error) throw error;
  return 'storage:' + path;
}
export async function invProofUrl(ref, seconds = 600) {
  if (!ref || ref.indexOf('storage:') !== 0) return ref || null;
  const sb = await getClient();
  const { data, error } = await sb.storage.from('investor-proofs').createSignedUrl(ref.slice(8), seconds);
  if (error) throw error;
  return data.signedUrl;
}

// bl_inv_0405 — investor-initiated amendments, expense acknowledgement, doc params
export const invProposeAmendment  = (p) => rpc('inv_propose_amendment', { p });
export const invWithdrawAmendment = (id) => rpc('inv_withdraw_amendment', { p_id: id });
export const invMyAmendments      = (agreementId) => rpc('inv_my_amendments', { p_agreement: agreementId });
export const invAckExpense        = (id) => rpc('inv_ack_expense', { p_expense: id });
export const ccInvDecideAmendment = (id, accept, note) => rpc('cc_inv_decide_amendment', { p_id: id, p_accept: !!accept, p_note: note || null });
export const ccInvAmendments      = (agreementId) => rpc('cc_inv_amendments', { p_agreement: agreementId });

// bl_inv_0406 — updates, notifications, audit trail
export const invNotifications = (limit) => rpc('inv_notifications', { p_limit: limit || 50 });
export const invMarkRead      = (ids) => rpc('inv_mark_read', { p_ids: ids || null });
export const invSetNotifyPref = (pref) => rpc('inv_set_notify_pref', { p_pref: pref }); // bl_inv_0414
export const invUpdates       = (agreementId, limit) => rpc('inv_updates', { p_agreement: agreementId, p_limit: limit || 30 });
export const invAudit         = (agreementId, limit) => rpc('inv_audit', { p_agreement: agreementId, p_limit: limit || 200 });
export const ccInvPostUpdate  = (p) => rpc('cc_inv_post_update', { p });
export const ccInvUpdates     = (limit) => rpc('cc_inv_updates', { p_limit: limit || 50 });
// 0408 — attachments on capital requests (invoice / quote / screenshot)
export const ccInvRequestAttach = (id, attachments) => rpc('cc_inv_request_attach', { p_request: id, p_attachments: attachments });

// ---- Market data (bl_mkt_0442–0445, 25 Sep 2026): the CC "Market rates" screen. Every write is staff-only
// server-side (settings.manage / content.publish / seo.manage) and rebuilds the public site through the hook.
export const siteFacts = () => rpc('cc_site_facts');
export const siteFactSet = (key, value, opts) => rpc('cc_site_fact_set', { p_key: key, p_value: value, p_opts: opts || {} });
export const siteRebuild = (reason) => rpc('cc_site_rebuild', { p_reason: reason || 'manual' });
export const sitePublishConfigSet = (url, enabled) => rpc('cc_site_publish_config_set', { p_url: url || null, p_enabled: enabled !== false });
export const marketRatesPreview = (van, reefer, flatbed) => rpc('cc_market_rates_preview', { p_dry_van: van, p_reefer: reefer, p_flatbed: flatbed });
export const marketRatesPublish = (van, reefer, flatbed, week, source, confirmed) =>
  rpc('cc_market_rates_publish', { p_dry_van: van, p_reefer: reefer, p_flatbed: flatbed, p_week: week, p_source: source || null, p_confirmed: !!confirmed });
export const dieselPullNow = () => rpc('cc_diesel_pull_now');
export const dieselSet = (region, usdGal, asOf) => rpc('cc_diesel_set', { p_region: region, p_usd_gal: usdGal, p_as_of: asOf || null });
export const dieselConfigSet = (url, anon, token) => rpc('cc_diesel_config_set', { p_function_url: url || null, p_anon_key: anon || null, p_worker_token: token || null });
export const dieselWorkerToken = () => rpc('cc_diesel_worker_token');
// API 360 (developer accounts, keys, usage) — cc_api360_*; integrations.view to read, integrations.manage to write
export const api360List = (status, search) => rpc('cc_api360_list', { p_status: status || null, p_search: search || null });
export const api360Get = (userId) => rpc('cc_api360_get', { p_user: userId });
export const api360SetStatus = (userId, status, note) => rpc('cc_api360_set_status', { p_user: userId, p_status: status, p_note: note ?? null });
export const api360RevokeKey = (keyId, reason) => rpc('cc_api360_revoke_key', { p_key: keyId, p_reason: reason });
export const api360IssueKey = (ownerId, name, scopes, partnerSlug, rateLimit) => rpc('cc_api360_issue_key', { p_owner: ownerId, p_name: name, p_scopes: scopes, p_partner_slug: partnerSlug || null, p_rate_limit_per_min: rateLimit ?? null });
export const api360SaveProfile = (userId, p) => rpc('cc_api360_save_profile', { p_user: userId, p: p || {} });
export const api360SettingsSave = (p) => rpc('cc_api360_settings_save', { p: p || {} });
export const api360Reclassify = (email, note) => rpc('cc_api360_reclassify', { p_email: email, p_note: note ?? null });

// ---- Call Support Portal: Command Center side (bl_sp_0660) ----
export const ccSpOverview = () => rpc('cc_sp_overview');
export const ccSpConfigSet = (p) => rpc('cc_sp_config_set', { p: p ?? {} });
export const ccSpAgentSet = (userId, active) => rpc('cc_sp_agent_set', { p_user: userId, p_active: !!active });
export const spTestCall = (kind) => rpc('sp_test_call', { p_kind: kind || 'new' });
// bl_sp_0661 — real calls: the agent's browser phone tells the server it is connected (or gone)
export const spPhoneBeat = (on) => rpc('sp_phone_beat', { p_on: on !== false });
// bl_sp_0665 — duty hours for the support line (outside them Riley answers and tells callers the hours)
export const ccSpDutySet = (p) => rpc('cc_sp_duty_set', { p: p ?? {} });
