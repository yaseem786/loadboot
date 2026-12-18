// Screenshots of the NATIVE app's browser preview with the same canned server answers as web.mjs.
import { chromium } from 'playwright';
import fs from 'fs';
const src = fs.readFileSync('./web.mjs', 'utf8');
const REF = 'snslhvmkjusozgjelghi';
// reuse the canned data block from web.mjs
const block = src.slice(src.indexOf('const b64'), src.indexOf('const mode'));
const { RPC, user, session, DOCS_REQS, DOCS_ROWS, ONB_PROFILE, ONB_PREFS, ONB_FMCSA, ACCT, SETT, RATE, REIN, DISP, DISPW, PROF, PROFN, FMCSA_ROWS, MKT, SUP, SAFE, ALERTS, DRV, AGWS } = await (new Function(block.replace(/const (RPC|user|session|b64|now|jwt|soon|day|DOCS_REQS|DOCS_ROWS|ONB_PROFILE|ONB_PREFS|ONB_FMCSA|ACCT|SETT|RATE|REIN|DISP_READY|DISP_PROGRAM|DISPW|DISP|PROFN|PROF|FMCSA_ROWS|MKT|SUP|SAFE|ALERTS|DRV|AGWS)\b/g, 'var $1') + '; return { RPC, user, session, DOCS_REQS, DOCS_ROWS, ONB_PROFILE, ONB_PREFS, ONB_FMCSA, ACCT, SETT, RATE, REIN, DISP, DISPW, PROF, PROFN, FMCSA_ROWS, MKT, SUP, SAFE, ALERTS, DRV, AGWS };'))();
const SENT = []; // every RPC the walk made: [name, body]
const mode = process.argv[2] || 'auth'; const theme = process.argv[3] || 'off';
if (mode === 'acct' || mode === 'mlang') Object.assign(RPC, ACCT);
// SMS opt-in sheet (sms-optin.js): smserr = the server refuses the yes (number replied STOP)
if (mode === 'sms' || mode === 'smserr') { RPC.sms_consent_self_state = { has_number: true, number: '+18155550142', answered: false, consented: false }; RPC.sms_consent_set_self = mode === 'smserr' ? { ok: false, error: 'This number replied STOP to an earlier message. Text START to +1 469-253-7575 to turn messages back on.' } : { ok: true, consent: true }; }
if (mode === 'mfa') user.factors = [{ id: 'f1', friendly_name: 'Phone', factor_type: 'totp', status: 'verified', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' }];
if (mode === 'disp' || mode === 'tr') Object.assign(RPC, DISP);
if (mode === 'dispw') Object.assign(RPC, DISPW);
if (mode === 'agws') { Object.assign(RPC, AGWS); user.email = 'dana.reyes@example.test'; user.user_metadata = { name: 'Dana Reyes' }; } // dispatcher workspace (steps-agws.mjs)
if (mode === 'dispw' && process.env.HOLD) RPC.carrier_dispatcher_desk = { ...RPC.carrier_dispatcher_desk, dispatch_hold: { since: '2026-12-01T15:00:00Z', reason: process.env.HOLD === 'noreason' ? null : 'We could not reach you by phone or WhatsApp since Nov 28. Confirm your truck is ready to run.' } }; // bl_disp_0654: HOLD=1 | HOLD=noreason
if (mode === 'prof') Object.assign(RPC, PROF);
if (mode === 'profn') Object.assign(RPC, PROFN);
if (mode === 'fleet') { RPC.cc_pocket_trucks = []; RPC.cc_pocket_drivers = []; }
if (mode === 'docs' || mode === 'scan') { RPC.cc_pocket_compliance = DOCS_REQS; RPC.cc_pocket_get_profile = { company: 'TRUCKING ENTERPRISE INC', legal_owner_name: 'Sam Carter' }; RPC.cc_carrier_agreement_signature = null; } // no fleet yet: the Post button shows the "add your truck and driver first" gate
if (mode === 'onb' && process.env.NEW) { Object.keys(ONB_PROFILE).forEach((k) => delete ONB_PROFILE[k]); ONB_PROFILE.contact_name = 'Sam Carter'; Object.keys(ONB_PREFS).forEach((k) => delete ONB_PREFS[k]); RPC.cc_pocket_trucks = []; RPC.cc_pocket_drivers = []; }
// Onboarding entry (13 Dec 2026; web twin: steps38.mjs): from Account → Verification, with no step asked for. Canned stage in_review →
// the application status page (DOCSMIX=1 = one rejected document, DOCSOK=1 = all in review); STAGE=pending → the wizard opens where the carrier stopped.
if (mode === 'onbst') { Object.assign(RPC, ACCT); const stg = process.env.STAGE || 'in_review'; RPC.cc_pocket_overview = { ...RPC.cc_pocket_overview, compliance_ok: false, onboarding_stage: stg }; RPC.cc_carrier_dashboard = { ...RPC.cc_carrier_dashboard, account: { onboarding_complete: false, onboarding_stage: stg } }; RPC.cc_pocket_get_profile = ONB_PROFILE; RPC.cc_get_dispatch_prefs = ONB_PREFS;
  RPC.cc_pocket_compliance = process.env.DOCSMIX ? { ...DOCS_REQS, requirements: DOCS_REQS.requirements.map((r) => (r.doc_type === 'insurance' ? { ...r, status: 'rejected', note: 'The certificate holder must be LoadBoot LLC, 30 N Gould St, Sheridan WY.' } : r.doc_type === 'authority' ? r : { ...r, status: r.mandatory ? 'pending' : r.status })) } : process.env.DOCSOK ? { ...DOCS_REQS, requirements: DOCS_REQS.requirements.map((r) => ({ ...r, status: r.mandatory ? 'pending' : r.status })) } : DOCS_REQS; }
if (mode === 'onb') { RPC.cc_pocket_overview = { ...RPC.cc_pocket_overview, onboarding_stage: 'pending' }; RPC.cc_carrier_dashboard = { ...RPC.cc_carrier_dashboard, account: { onboarding_complete: false, onboarding_stage: 'pending' } }; RPC.cc_pocket_compliance = DOCS_REQS; RPC.cc_pocket_get_profile = ONB_PROFILE; RPC.cc_get_dispatch_prefs = ONB_PREFS; }
// ELD card states (13 Dec 2026): `ELD=wait|tok|fail` — a webhook that never received anything, a saved token before its first poll, a failing token
if (process.env.ELD) RPC.carrier_eld_status = process.env.ELD === 'fail' ? [{ provider: 'samsara', status: 'active', has_api_token: true, org_name: 'Trucking Enterprise', last_error: 'Samsara rejected the token (401 Unauthorized)', last_error_at: new Date(Date.now() - 22 * 60e3).toISOString() }]
  : process.env.ELD === 'tok' ? [{ provider: 'motive', status: 'active', has_api_token: true, org_name: 'Trucking Enterprise', updated_at: new Date(Date.now() - 2 * 60e3).toISOString() }]
  : [{ provider: 'generic', status: 'active', has_api_token: false }];
// Premium pass (7 Dec 2026): prem = a brand-new carrier (0 trucks, 0 drivers, nothing verified), premb = an established one.
const STRONG = [['lanes', 15], ['home_base', 15], ['equipment', 15], ['rate_floor', 10], ['home_time', 10], ['load_size', 10], ['facility', 10], ['weekends', 5], ['boards', 10]];
// bl_disp_0720: AV=<state> → the Availability card's two answers (avail-states.mjs)
if (process.env.LS) { const { LS } = await import('./live-states.mjs'); Object.assign(RPC, LS[process.env.LS]); }
// Post your availability premium sheet (17 Dec 2026): QP=coi|plain (qp-states.mjs)
if (process.env.QP) { const { QP } = await import('./qp-states.mjs'); Object.assign(RPC, QP[process.env.QP]); }
if (process.env.AV) { const { AVS } = await import('./avail-states.mjs'); [RPC.cc_my_availability_status, RPC.cc_my_availability_trucks] = AVS[process.env.AV]; }
// Dashboard match card: `M=10|75|100|disp node nat.mjs dmatch <off|on>`
if (mode === 'dmatch') {
  const M = process.env.M || '10'; const fill = M === '100' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : M === '75' ? [0, 1, 2, 3, 4, 5, 8] : M === 'disp' ? [0, 1, 2, 5] : [3];
  RPC.cc_prefs_profile_strength = { score: M === 'disp' ? 55 : +M, next: M === '100' ? null : { key: M === '75' ? 'facility' : 'equipment' }, sections: STRONG.map(([key, weight], i) => ({ key, weight, filled: fill.includes(i) })) };
  if (M === 'disp') RPC.carrier_dispatcher_desk = { ...DISP.carrier_dispatcher_desk, readiness: [{ key: 'floor', done: false }, { key: 'lanes', done: true }, { key: 'hometime', done: false }] };
}
// Account → Dispatch match profile: match = self-serve carrier, matchd = a dispatcher is assigned and still needs answers
if (mode === 'match' || mode === 'matchd' || mode === 'det') {
  Object.assign(RPC, ACCT);
  RPC.cc_prefs_profile_strength = { score: 55, next: { key: 'home_time' }, sections: STRONG.map(([key, weight], i) => ({ key, weight, filled: [0, 1, 2, 5].includes(i) })) };
  if (mode === 'matchd') RPC.carrier_dispatcher_desk = { ...DISP.carrier_dispatcher_desk, readiness: [
    { key: 'floor', label: 'Rate floor set', done: false, blocker: false }, { key: 'lanes', label: 'Lanes and home base', done: true, blocker: false }, { key: 'hometime', label: 'Home time', done: false, blocker: false } ] };
}
if (mode === 'drv' || mode === 'bootdrv' || mode === 'bootsusp') Object.assign(RPC, DRV);
if (mode === 'sett') Object.assign(RPC, SETT);
if (mode === 'rate' || mode === 'poa' || mode === 'appeal' || mode === 'brokers' || mode === 'fmcsa' || mode === 'rewards') Object.assign(RPC, RATE);
if (mode === 'rein') Object.assign(RPC, REIN);
if (mode === 'mkt') Object.assign(RPC, MKT);
if (mode === 'sup') Object.assign(RPC, SUP);
if (mode === 'safe') Object.assign(RPC, SAFE);
if (mode === 'alerts' || mode === 'dashn') Object.assign(RPC, ALERTS);
if (mode === 'deep' || mode === 'pushtap') {
  // deep links from Alerts: #documents/insurance (row), #fleet/add-truck! (opens the form), #account/payments (section)
  Object.assign(RPC, ACCT, ALERTS); RPC.cc_pocket_compliance = DOCS_REQS; RPC.cc_pocket_get_profile = { company: 'TRUCKING ENTERPRISE INC', legal_owner_name: 'Sam Carter' };
  const at = new Date(Date.now() - 1800e3).toISOString();
  RPC.cc_pocket_notifications = [
    { id: 'd1', template_key: 'fleet.add_truck', read_at: null, created_at: at, payload: { tone: 'action', title: 'Add your second truck', body: 'Two loads at once need two trucks.', url: '/app/carrier/#fleet/add-truck', cta: 'Add a truck' } },
    { id: 'd2', template_key: 'account.payout_setup', read_at: null, created_at: at, payload: { tone: 'info', title: 'Payout account check', body: 'Confirm where settlements go.', url: '/app/carrier/#account/payments' } },
    ...ALERTS.cc_pocket_notifications,
  ];
}
if (mode === 'prem') {
  Object.assign(RPC, ACCT);
  const reqs = { carrier: 'NEW ROAD LLC', mandatory_ok: false, requirements: DOCS_REQS.requirements.map((r) => ({ ...r, status: 'missing' })) };
  Object.assign(RPC, { cc_pocket_trucks: [], cc_pocket_drivers: [], cc_driver_access_list: [], cc_driver_org_settings: { require_android_app: false }, cc_my_services: { services: [] }, cc_fleet_service_list: [],
    cc_pocket_overview: { carrier: 'NEW ROAD LLC', compliance_ok: false, org_id: 'o1', onboarding_stage: 'pending', trips_active: 0 },
    cc_carrier_dashboard: { kpis: { active_trips: 0, open_offers: 0, delivered_this_week: 0, revenue_this_week: 0 }, account: { onboarding_complete: false, onboarding_stage: 'pending' }, setup_gaps: [], notifications: { unread: 0, recent: [] }, active_trips: [] },
    cc_pocket_compliance: reqs, cc_pocket_get_profile: { company: 'NEW ROAD LLC' }, cc_my_payment_profile: { exists: false }, cc_pocket_trips: [], cc_pocket_invoices: [],
    cc_my_availability_status: { has_truck: false, has_driver: false, live: 0, fresh: 0, paused: 0 }, carrier_fleet_plan: { kpis: { trucks: 0 }, plan: [] }, carrier_fleet_optimization: { trucks: [] }, carrier_eld_list: [],
    cc_prefs_profile_strength: { score: 0, sections: STRONG.map(([key, weight]) => ({ key, weight, filled: false })) }, cc_breakeven: null,
    cc_fleet_fmcsa_check: null, cc_fleet_maintenance: [], cc_pocket_fleet_alerts: [], pay_due_items: null, cc_pocket_available_loads: [], cc_pocket_field_suggestions: { rows: [] } });
}
// premr = the new carrier after submitting: profile in review, one document rejected with the reviewer's note
if (mode === 'premr') { Object.assign(RPC, ACCT); Object.assign(RPC, { cc_pocket_overview: { carrier: 'NEW ROAD LLC', compliance_ok: false, org_id: 'o1', onboarding_stage: 'in_review', trips_active: 0 }, cc_carrier_dashboard: { kpis: {}, account: { onboarding_complete: false, onboarding_stage: 'in_review' }, setup_gaps: [{ key: 'compliance', label: 'Upload your compliance documents', tone: 'urgent', route: '/documents' }, { key: 'phone', label: 'Verify your phone number', tone: 'info', route: '/account' }], notifications: { unread: 0, recent: [] }, active_trips: [] }, cc_pocket_compliance: { ...DOCS_REQS, requirements: DOCS_REQS.requirements.map((r) => (r.doc_type === 'insurance' ? { ...r, note: 'Certificate holder must read LoadBoot LLC, 30 N Gould St, Sheridan, WY.' } : r)) }, cc_my_payment_profile: { exists: true, bank_name: 'JPMorgan Chase', account_last4: '4821', verified: false }, cc_pocket_trips: [], pay_due_items: null, cc_pocket_available_loads: [], cc_pocket_field_suggestions: { rows: [] } }); }
if (mode === 'premb' || mode === 'premn') {
  Object.assign(RPC, ACCT);
  Object.assign(RPC, {
    cc_pocket_overview: { ...RPC.cc_pocket_overview, compliance_ok: true, onboarding_stage: 'approved' },
    cc_carrier_dashboard: { ...RPC.cc_carrier_dashboard, account: { onboarding_complete: true, onboarding_stage: 'approved' }, setup_gaps: [] },
    cc_pocket_compliance: { mandatory_ok: true, requirements: DOCS_REQS.requirements.map((r) => ({ ...r, status: r.mandatory ? 'valid' : r.status })) },
    cc_my_payment_profile: { exists: true, bank_name: 'JPMorgan Chase', account_last4: '4821', verified: true },
    cc_prefs_profile_strength: { score: 75, sections: STRONG.map(([key, weight], i) => ({ key, weight, filled: i < 6 })) },
    cc_breakeven: { ready: true, breakeven_miles: 1733, weekly_cost: 3900, rpm: 2.5, fee_pct: 10, miles_per_day: 347, driving_days: 5, round_trip_pref: 'prefer',
      scenarios: [{ miles: 1500, over_cost: -525, cost_per_mile: 2.6 }, { miles: 2000, over_cost: 600, cost_per_mile: 1.95 }, { miles: 2500, over_cost: 1725, cost_per_mile: 1.56 }, { miles: 3000, over_cost: 2850, cost_per_mile: 1.3 }] } });
}
if (mode === 'premn') { RPC.carrier_fleet_plan = { kpis: { trucks: 2, busy: 1, planned: 0, idle_after_plan: 1, planned_revenue: 0 }, plan: [] }; RPC.carrier_fleet_optimization = { window_days: 90, trucks: [], top_lanes: [] }; }
// AHT=1: any mode also answers cc_my_account_health (the Account page Health tile, bl_health_0711)
if (process.env.AHT) RPC.cc_my_account_health = RATE.cc_my_account_health;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// 0.9 driver invite (modes inv / invold / invbad / invjoin): driver-join's answers and the sign-in the fast path makes
const INV_T = 'ab12cd34ef56ab12cd34ef56ab12cd34', INV_C = 'c0ffee00c0ffee00';
const invPeek = () => mode === 'invbad' ? { ok: false, status: 'not_found', carrier: null, email_hint: null, newer_pending: false, newer_email_hint: null }
  : mode === 'invold' ? { ok: false, status: 'revoked', carrier: 'TRUCKING ENTERPRISE INC', email_hint: null, newer_pending: true, newer_email_hint: 'm•••@gmail.com' }
  : { ok: true, status: 'pending', carrier: 'TRUCKING ENTERPRISE INC', email_hint: 'm•••@gmail.com', newer_pending: false, newer_email_hint: null };
if (/^inv/.test(mode)) RPC.cc_accept_driver_invite = { ok: true, carrier_org: 'cc000000-0000-0000-0000-000000000001', carrier: 'TRUCKING ENTERPRISE INC', fleet_driver: 'f1', perms: [] };
const page = await ctx.newPage();
await page.route('**/*', async (route) => {
  const u = new URL(route.request().url());
  if (u.hostname.endsWith('supabase.co')) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.endsWith('/functions/v1/driver-join')) { const b = JSON.parse(route.request().postData() || '{}'); console.log('driver-join', b.action || 'create', b.email || ''); return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(b.action === 'peek' ? invPeek() : { ok: true }) }); }
    if (mode === 'unconf' && u.pathname.startsWith('/auth/v1/resend')) { console.log('auth resend', route.request().postData()); return route.fulfill({ headers: cors, contentType: 'application/json', body: '{}' }); }
    if (mode === 'unconf' && u.pathname.startsWith('/auth/v1/signup')) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'u-new', aud: 'authenticated', role: 'authenticated', email: 'sam@newroad.com', identities: [{ id: 'i1' }], confirmation_sent_at: new Date().toISOString() }) });
    if (mode === 'unconf' && u.pathname.startsWith('/auth/v1/token')) return route.fulfill({ status: 400, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' }) });
    // agent sign-in (mode "agauth", steps-ag.mjs): a fresh sign-up waits for its email link; sign-in = not confirmed yet
    if (mode === 'agauth' && u.pathname.startsWith('/auth/v1/signup')) { console.log('auth signup', route.request().postData()); return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'u-ag', aud: 'authenticated', role: 'authenticated', email: 'dana@ironhide.com', identities: [{ id: 'i1' }], confirmation_sent_at: new Date().toISOString() }) }); }
    if (mode === 'agauth' && u.pathname.startsWith('/auth/v1/resend')) { console.log('auth resend', route.request().postData()); return route.fulfill({ headers: cors, contentType: 'application/json', body: '{}' }); }
    if (mode === 'agauth' && u.pathname.startsWith('/auth/v1/token')) return route.fulfill({ status: 400, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' }) });
    if (u.pathname.startsWith('/auth/v1/token')) { console.log('auth token', u.search); return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(session) }); }
    if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(user) });
    if (mode === 'mfa' && /\/auth\/v1\/factors\/f1\/challenge/.test(u.pathname)) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'ch1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }) });
    if (mode === 'mfa' && /\/auth\/v1\/factors\/f1\/verify/.test(u.pathname)) { const c = (JSON.parse(route.request().postData() || '{}') || {}).code; console.log('mfa verify', c); const aal2 = () => { const [h0, b0, s0] = session.access_token.split('.'); return h0 + '.' + btoa(JSON.stringify({ ...JSON.parse(atob(b0.replace(/-/g, '+').replace(/_/g, '/'))), aal: 'aal2' })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') + '.' + s0; }; if (c === '123456') session.access_token = aal2(); return c === '123456' ? route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(session) }) : route.fulfill({ status: 422, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: 'mfa_verification_failed', error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered', message: 'Invalid TOTP code entered' }) }); }
    if (u.pathname.startsWith('/auth/v1/factors') && route.request().method() === 'POST') return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'f-1', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="white"/><rect x="1" y="1" width="3" height="3"/><rect x="6" y="1" width="3" height="3"/><rect x="1" y="6" width="3" height="3"/><rect x="5" y="5" width="1" height="1"/><rect x="7" y="7" width="2" height="2"/></svg>', secret: 'G6W2KSLU53LPKZCVOA7XU5GXQA2LMHYC', uri: 'otpauth://totp/LoadBoot:sam%40newroad.com?secret=G6W2KSLU53LPKZCVOA7XU5GXQA2LMHYC&issuer=LoadBoot' } }) });
    if (u.pathname.startsWith('/auth/v1/factors')) return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
    const m = u.pathname.match(/\/rest\/v1\/rpc\/(.+)$/);
    if (m) SENT.push([m[1], route.request().postData()]);
    if (m && process.env.RPCLOG && /update_my_carrier_profile|cc_set_my_business|cc_carrier_request_reverify|cc_driver_(update|doc)/.test(m[1])) console.log('RPC', m[1], route.request().postData());
    if (m && process.env.SLOW) await new Promise((r) => setTimeout(r, 300 + Math.random() * 1200)); // a phone network, not localhost
    // Alerts: the mark-read calls change the canned list, so the re-read after a swipe / "Mark all read" shows them read
    if (m && Array.isArray(RPC.cc_pocket_notifications) && /^cc_pocket_mark_(all_)?notifications?_read$/.test(m[1])) {
      const id = (JSON.parse(route.request().postData() || '{}') || {}).p_id; const at = new Date().toISOString();
      RPC.cc_pocket_notifications = RPC.cc_pocket_notifications.map((n) => (!n.read_at && (!id || n.id === id) ? { ...n, read_at: at } : n));
      if (process.env.RPCLOG) console.log('RPC', m[1], id || 'all');
    }
    if (m) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(m[1] in RPC ? RPC[m[1]] : null) });
    if (process.env.RPCLOG && u.pathname.includes('/storage/v1/object/')) console.log('STORAGE', route.request().method(), u.pathname);
    if (u.pathname.includes('/rest/v1/profiles')) return route.fulfill({ headers: cors, contentType: 'application/json', body: 'null' });
    if (mode === 'onb' && u.pathname.endsWith('/functions/v1/fmcsa-verify')) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(ONB_FMCSA) });
    if ((mode === 'docs' || mode === 'scan' || mode === 'onb' || mode === 'deep' || mode === 'pushtap') && u.pathname === '/rest/v1/documents') return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(DOCS_ROWS) });
    return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
  }
  if (u.hostname === 'data.transportation.gov') { const ds = (u.pathname.match(/resource\/([a-z0-9-]+)\.json/) || [])[1]; return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(FMCSA_ROWS[ds] || []) }); }
  return route.continue();
});
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 300)); });
await page.addInitScript(({ key, session, mode, theme }) => {
  try { localStorage.setItem('lb_theme', theme); if (mode === 'sett') localStorage.setItem('lb_device_key', 'dev-this'); if (mode !== 'tour') localStorage.setItem('lb_tour.carrier.v1', JSON.stringify({ status: 'done' })); if (mode !== 'auth' && mode !== 'unconf' && !/^(reset|confirm)/.test(mode) && !/^inv(old|bad)?$/.test(mode)) localStorage.setItem(key, JSON.stringify(session)); if (mode === 'auth' || mode === 'unconf') localStorage.setItem('lb_last_portal', 'carrier'); } catch (_) {}
}, { key: 'sb-' + REF + '-auth-token', session, mode, theme });
// reset = a fresh reset link (canned session); resetbad = the link Supabase sends back when it is old or used
const RESET_HASH = mode === 'confirm' ? '#access_token=' + session.access_token + '&expires_in=86400&refresh_token=r&token_type=bearer&type=signup'
  : mode === 'reset' ? '#access_token=' + session.access_token + '&expires_in=86400&refresh_token=r&token_type=bearer&type=recovery'
  : '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
// invjoin = a signed-in driver login with an open invite: the unlinked notice, "Join now", the invite page joins by itself
if (mode === 'invjoin') {
  let inn = false;
  RPC.cc_my_driver_context = { role: 'unlinked', email: 'marcus@gmail.com', invite: { carrier: 'TRUCKING ENTERPRISE INC', token: INV_T } };
  const acc = RPC.cc_accept_driver_invite;
  Object.defineProperty(RPC, 'cc_accept_driver_invite', { get: () => { inn = true; return acc; }, enumerable: true });
  Object.defineProperty(RPC, 'cc_my_driver_context', { get: () => inn ? { role: 'driver', carrier: 'TRUCKING ENTERPRISE INC', org_id: 'cc000000-0000-0000-0000-000000000001', fleet_driver: 'f1', membership_status: 'active', perms: [] } : { role: 'unlinked', email: 'marcus@gmail.com', invite: { carrier: 'TRUCKING ENTERPRISE INC', token: INV_T } }, enumerable: true });
}
if (/^ag/.test(mode)) await page.addInitScript(({ key, mode }) => { try { localStorage.setItem('lb_last_portal', 'agent'); localStorage.removeItem('lb_join'); if (mode === 'agauth') localStorage.removeItem(key); } catch (_) {} }, { key: 'sb-' + REF + '-auth-token', mode });
await page.goto('http://localhost:8081/' + (mode === 'agauth' ? 'agent-auth' : /^(reset|confirm)/.test(mode) ? mode.replace('bad', '') + RESET_HASH : /^inv(old|bad)?$/.test(mode) ? 'invite?t=' + INV_T + '&c=' + INV_C : ''), { waitUntil: 'load', timeout: 180000 });
await page.waitForTimeout(mode === 'auth' ? 6000 : mode === 'smooth' ? 0 : 7000);
const out = (n) => `nat/${n}-${theme}.png`;
if (process.env.QP) {
  // Post your availability premium sheet (17 Dec 2026; web twin: QP=… STEPS=./steps-qp.mjs node web.mjs premb <off|on> '#loads')
  const { sheetShot } = await import('./qp-states.mjs'); const q = process.env.QP; fs.mkdirSync('qp', { recursive: true });
  const fab = async () => { await page.getByLabel('Post', { exact: true }).last().click({ force: true }); await page.waitForTimeout(2500); };
  await page.waitForTimeout(2500); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.setViewportSize({ width: 360, height: 2300 }); await page.waitForTimeout(800);
  await fab(); await sheetShot(page, `qp/nat-sheet-${q}-${theme}.png`);
  if (q === 'coi') {   // the live truck's card → "Availability is live", with the trucks that are not live under it (18 Dec 2026)
    await page.getByLabel('Unit T-303', { exact: true }).first().click(); await page.waitForTimeout(2500);
    await sheetShot(page, `qp/nat-live-${theme}.png`);
    await page.getByText(/AVAILABILITY NOT POSTED/).last().scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
    await page.screenshot({ path: `qp/nat-live2-${theme}.png` });
  }
  if (theme === 'off' && q === 'plain') {
    await page.getByLabel('Driver on Unit T-307', { exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.screenshot({ path: 'qp/nat-driver-list.png', clip: { x: 0, y: 1300, width: 360, height: 1000 } });
    await page.getByText('Lee Park', { exact: true }).last().click(); await page.waitForTimeout(1200);
    await page.getByLabel('Driver on Unit T-305', { exact: true }).first().click(); await page.waitForTimeout(1000);
    await page.getByText('+ Add a new driver', { exact: true }).last().click(); await page.waitForTimeout(2000);
    await page.screenshot({ path: 'qp/nat-add-driver.png', clip: { x: 0, y: 1300, width: 360, height: 1000 } });
    await page.getByPlaceholder('Driver name *').fill('Ray Cole'); await page.waitForTimeout(300);
    await page.getByText('Save driver', { exact: true }).last().click(); await page.waitForTimeout(3500);
    await sheetShot(page, 'qp/nat-back-after-driver.png');
    await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await fab(); await page.getByText('More details', { exact: true }).last().click(); await page.waitForTimeout(2500);
    await page.getByLabel('Which truck *', { exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.screenshot({ path: 'qp/nat-truck-list.png', clip: { x: 0, y: 1300, width: 360, height: 1000 } });
    await page.getByText('+ Add another truck', { exact: true }).last().click(); await page.waitForTimeout(3000);
    await page.screenshot({ path: 'qp/nat-add-truck.png', clip: { x: 0, y: 1300, width: 360, height: 1000 } });
    console.log('sent:', SENT.filter(([n]) => /set_truck_driver|upsert_driver/.test(n)).map(([n, b]) => n + ' ' + JSON.stringify(b)).join(' | '));
  }
  await browser.close(); process.exit(0);
}
if (process.env.LS) {
  // bl_disp_0721 live-post sheet + Fleet plan button (web twin: STEPS=./steps-ls.mjs node web.mjs premb off '#fleet')
  const { PRESS, planShot, tileShot } = await import('./live-states.mjs'); const ls = process.env.LS; fs.mkdirSync('ls', { recursive: true });
  await page.waitForTimeout(2500); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.getByText('Fleet', { exact: true }).last().click(); await page.waitForTimeout(3500);
  await page.setViewportSize({ width: 360, height: 3200 }); await page.waitForTimeout(1500);
  { const y = await page.getByText('FLEET PLAN', { exact: true }).first().evaluate((n) => n.getBoundingClientRect().top + window.scrollY);
    await page.screenshot({ path: `ls/nat-plan-${ls}.png`, fullPage: true, clip: { x: 0, y: Math.max(0, y - 40), width: 360, height: 640 } }); }
  if (ls === 'none') await tileShot(page, 'ls/nat-tiles.png');
  await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(800);
  if (PRESS[ls]) {
    await page.setViewportSize({ width: 360, height: 1100 }); await page.waitForTimeout(800);
    await page.getByText(PRESS[ls], { exact: true }).first().click(); await page.waitForTimeout(2000);
    await page.screenshot({ path: `ls/nat-sheet-${ls}.png` });
    if (ls === 'one') { await page.getByText('Post backhaul', { exact: true }).last().click(); await page.waitForTimeout(2000); await page.screenshot({ path: 'ls/nat-backhaul.png' }); }
  }
  if (ls === 'some') {
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    await page.getByLabel('Post', { exact: true }).last().click({ force: true }); await page.waitForTimeout(2500);
    await page.screenshot({ path: 'ls/nat-quick-some.png' });
  }
  await browser.close(); process.exit(0);
}
if (process.env.AV) {
  // bl_disp_0720 Availability card (web twin: STEPS=./steps-av.mjs node web.mjs premb <off|on> '#dashboard')
  const { cardShot, LABEL } = await import('./avail-states.mjs'); const av = process.env.AV; fs.mkdirSync('av', { recursive: true });
  await page.waitForTimeout(2500); await page.keyboard.press("Escape"); await page.waitForTimeout(400); await page.getByText("Dashboard", { exact: true }).last().click(); await page.waitForTimeout(2500); // back to the dashboard tab
  await page.setViewportSize({ width: 360, height: 5200 }); await page.waitForTimeout(1500);
  try { await cardShot(page, LABEL[av], `av/nat-${av}-${theme}.png`); } catch (e) { await page.setViewportSize({ width: 360, height: 1400 }); await page.screenshot({ path: `av/dbg-${av}.png` }); throw e; }
  const x = page.getByLabel('Hide', { exact: true });
  if (await x.count()) { await x.first().click(); await page.waitForTimeout(800); console.log('after X, label still shown:', await page.getByText(LABEL[av], { exact: true }).count()); }
  await browser.close(); process.exit(0);
}
if (process.env.ACCTILE) {
  // Account page Health tile (bl_health_0711; web twin: steps40.mjs): the rating + band colour, then a tap opens Account Health
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Account', { exact: true }).last().click(); await page.waitForTimeout(3000);
  await page.screenshot({ path: out('acctile') });
  await page.getByLabel(/^Health \d+/).first().click(); await page.waitForTimeout(2500);
  await page.screenshot({ path: out('acctile-tap') });
  await browser.close(); process.exit(0);
}
if (/^confirm/.test(mode)) {
  // a new account's confirmation link: signed in → the portal; old link → Supabase's sentence + Back to sign in
  await page.waitForTimeout(3000); await page.screenshot({ path: out(mode) }); console.log('landed:', page.url());
  if (mode === 'confirmbad') { await page.getByText('Back to sign in').click(); await page.waitForTimeout(1500); console.log('after back:', page.url()); }
} else if (mode === 'agws') {
  // Dispatcher workspace, an active dispatcher with two carriers (web twin: STEPS=./steps-agws.mjs node web.mjs agws <off|on>)
  await (await import('./steps-agws.mjs')).agwsWalk(page, out);
} else if (mode === 'agauth') {
  // Agent Portal sign-in (web twin: STEPS=./steps-ag.mjs node web.mjs agauth <off|on>)
  await (await import('./steps-ag.mjs')).agWalk(page, out);
} else if (/^inv/.test(mode)) {
  // 0.9 driver invite (web twin: STEPS=./steps23.mjs node web.mjs <inv|invold|invbad> <off|on> 'driver-invite.html?t=ab12cd34ef56ab12cd34ef56ab12cd34&c=c0ffee00c0ffee00')
  if (mode === 'invjoin') {
    await page.screenshot({ path: out('invjoin-notice') });
    await page.getByText('Join now', { exact: true }).click(); await page.waitForTimeout(3000);
  } else {
    await page.screenshot({ path: out(mode) });
  }
  if (mode === 'inv') {
    const ins = page.locator('input');
    await ins.nth(0).fill('Marcus Reed'); await ins.nth(1).fill('marcus@gmail.com'); await ins.nth(2).fill('short');
    await page.getByText('Create driver account & join', { exact: true }).click(); await page.waitForTimeout(300);
    await page.screenshot({ path: out('inv-short') });
    await ins.nth(2).fill('drive12345');
    await page.getByText('Create driver account & join', { exact: true }).click(); await page.waitForTimeout(3000);
  }
  if (mode === 'inv' || mode === 'invjoin') {
    await page.screenshot({ path: out(mode + '-joined') });
    await page.getByText('Open LoadBoot →').click(); await page.waitForTimeout(4000);
    await page.screenshot({ path: out(mode + '-app') });
    console.log('after open:', page.url());
  }
} else if (mode === 'reset' || mode === 'resetbad') {
  // 0.5 Set a new password (web twin: STEPS=./steps22.mjs node web.mjs auth <off|on> '#access_token=x&type=recovery')
  page.on('request', (r) => { if (r.url().includes('/auth/v1/user') && r.method() === 'PUT') console.log('PUT /auth/v1/user', r.postData()); });
  await page.screenshot({ path: out(mode) });
  if (mode === 'reset') {
    const ins = page.locator('input');
    await ins.nth(0).fill('short'); await ins.nth(1).fill('short');
    await page.getByText('Set new password', { exact: true }).click(); await page.waitForTimeout(300);
    await page.screenshot({ path: out('reset-short') });
    await ins.nth(0).fill('newpass123'); await ins.nth(1).fill('newpass124');
    await page.getByText('Set new password', { exact: true }).click(); await page.waitForTimeout(300);
    await page.screenshot({ path: out('reset-mismatch') });
    await ins.nth(1).fill('newpass123');
    await page.getByText('Set new password', { exact: true }).click(); await page.waitForTimeout(5000);
    await page.screenshot({ path: out('reset-done') });
    console.log('after save:', page.url());
  } else {
    await page.getByText('Back to sign in').click(); await page.waitForTimeout(1500);
    await page.screenshot({ path: out('resetbad-back') });
    console.log('after back:', page.url());
  }
} else if (mode === 'auth') {
  await page.screenshot({ path: out('auth-roles') });
  await page.getByText('Carrier owner').click(); await page.waitForTimeout(500);
  await page.screenshot({ path: out('auth-signin') });
  await page.getByText('Create an account').click(); await page.waitForTimeout(500);
  await page.screenshot({ path: out('auth-signup'), fullPage: true });
} else if (mode === 'unconf') {
  // an account whose email is not confirmed yet: sign in → the notice + "Send confirmation link again"; then a fresh sign-up
  await page.getByText('Carrier owner').click(); await page.waitForTimeout(500);
  await page.getByPlaceholder('you@company.com').fill('sam@newroad.com'); await page.getByPlaceholder('Password').fill('secret-123');
  await page.getByText('Sign in', { exact: true }).last().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('unconf-signin'), fullPage: true });
  const again = page.getByText('Send confirmation link again');
  if (await again.count()) { await again.click(); await page.waitForTimeout(1200); await page.screenshot({ path: out('unconf-resent'), fullPage: true }); }
  await page.getByText('Create an account').click(); await page.waitForTimeout(400);
  await page.getByPlaceholder('Company / carrier name').fill('New Road LLC'); await page.getByPlaceholder('Your full name').fill('Sam Carter'); await page.getByPlaceholder('Mobile number').last().fill('8155550142');
  await page.getByText('Create account', { exact: true }).last().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('unconf-created'), fullPage: true });
} else if (mode === 'premr') {
  await page.waitForTimeout(2500); await page.setViewportSize({ width: 360, height: 2600 }); await page.waitForTimeout(1200); await page.screenshot({ path: out('premr-dash') });
} else if (mode === 'prem' || mode === 'premb' || mode === 'premn') {
  const tall = async (n, h = 7000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(400); };
  await page.waitForTimeout(2500); // the profile question sheet opens by itself 1.6 s in
  await tall(mode + '-dash');
  if (mode === 'prem') { await page.getByText('Your favorite lanes').first().click(); await page.waitForTimeout(1200); await page.getByPlaceholder('From (City, ST)').fill('Dallas, TX'); await page.screenshot({ path: out('prem-lanes') }); await page.getByLabel('Close').last().click(); await page.waitForTimeout(600); }
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  await page.getByText('Fleet', { exact: true }).last().click(); await page.waitForTimeout(5000);
  await tall(mode + '-fleet', 9000);
  await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(3500);
  await tall(mode + '-acct', 6200);
  if (mode === 'premb') {
    // the preferences card open, the two-factor set-up sheet, My Profile
    await page.getByLabel(/^Dispatch preferences, /).first().click(); await page.waitForTimeout(700);
    await tall('premb-acct-open', 7400);
    await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
    await page.getByText('Settings', { exact: true }).last().click(); await page.waitForTimeout(3500);
    await page.getByText('Enable', { exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.screenshot({ path: out('premb-2fa') });
    await page.getByText('Copy the key').click(); await page.waitForTimeout(500);
    await page.getByPlaceholder('000000').fill('123456'); await page.waitForTimeout(300);
    await page.screenshot({ path: out('premb-2fa-copied') });
    await page.getByLabel('Close').last().click(); await page.waitForTimeout(600);
    await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
    await page.getByText('My Profile', { exact: true }).last().click(); await page.waitForTimeout(3500);
    await tall('premb-profile', 4200);
    await page.getByLabel(/^Dispatch preferences, /).first().click(); await page.waitForTimeout(700);
    await tall('premb-profile-open', 5200);
  }
} else if (mode === 'post') {
  // Post your truck: quick post, the full form, backhaul, edit a posting (web twin: steps4.mjs)
  const tall = async (n) => { await page.setViewportSize({ width: 360, height: 2400 }); await page.waitForTimeout(700); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await page.mouse.click(309, 745); await page.waitForTimeout(400); // the dev-only error strip of the browser preview covers the bottom bar
  const shut = async () => { await page.getByLabel('Close').last().click(); await page.waitForTimeout(500); };
  await page.getByText('Load Board').last().click(); await page.waitForTimeout(4500);
  await page.getByText('Available loads').click(); await page.waitForTimeout(500);
  await page.getByText('+ Post availability', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('post-quick') });
  if (process.env.REQ) { // the full posting form with the dates emptied; web twin: steps-req2.mjs
    await page.getByText('More details', { exact: true }).click(); await page.waitForTimeout(1500);
    await page.getByLabel('From', { exact: true }).fill(''); await page.getByLabel('Until', { exact: true }).fill('');
    await page.getByText(/^(Post availability|Save changes)$/).last().click(); await page.waitForTimeout(900);
    console.log('post red:', (await page.getByRole('alert').allInnerTexts()).filter((t) => !/\n/.test(t)));
    await page.screenshot({ path: out('req-post') }); await tall('req-post-tall');
    await browser.close(); process.exit(0);
  }
  await page.getByText('More details', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('post-full');
  await shut();
  await page.getByText('Need a backhaul', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('post-backhaul');
  await shut();
  await page.getByText('✎', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await tall('post-edit');
  await shut();
  // a real post through the quick screen: the toast and the redraw
  await page.getByText('+ Post availability', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.getByText('Post availability', { exact: true }).last().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('post-done') });
} else if (mode === 'tour') {
  // the guided tour from its first card to the last: one screenshot per stop (which target lit up)
  await page.getByText('Show me around').click(); await page.waitForTimeout(2500);
  for (let i = 1; i <= 14; i++) {
    await page.screenshot({ path: out('tour-' + String(i).padStart(2, '0')) });
    const nx = page.getByText('Next', { exact: true });
    if (!(await nx.count())) break;
    await nx.last().click(); await page.waitForTimeout(4200);
  }
} else if (mode === 'fleet') {
  // Fleet forms (web twin: steps6.mjs): Add driver, Add truck, the Hotshot + Frozen + Liftgate variant, a refused save
  const tall = async (n, h = 3600) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(700); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  const post = async () => { await page.mouse.click(180, 745); await page.waitForTimeout(2500); };
  await page.mouse.click(309, 745); await page.waitForTimeout(400); // the dev-only error strip of the browser preview covers the bottom bar
  if (process.env.REQ) { // required blanks turn red after a refused Save (13 Dec 2026); web twin: steps-req2.mjs
    const red = async (n, h) => { await page.waitForTimeout(900); console.log(n, 'red:', (await page.getByRole('alert').allInnerTexts()).filter((t) => !/\n/.test(t))); await page.screenshot({ path: out('req-' + n) }); if (h) await tall('req-' + n + '-tall', h); };
    await post();
    await page.getByText('+ Add driver', { exact: true }).last().click(); await page.waitForTimeout(1000);
    await page.getByText('Save driver', { exact: true }).click(); await red('driver');
    await page.getByPlaceholder('Driver name *').fill('Marcus Reed'); await page.getByPlaceholder('License #').fill('TX1234567'); await page.waitForTimeout(300);
    await page.getByText('Save driver', { exact: true }).click(); await red('driver-state');
    await page.getByLabel('Close').last().click(); await page.waitForTimeout(500);
    await post();
    await page.getByText('+ Add truck', { exact: true }).last().click(); await page.waitForTimeout(1000);
    await page.getByText('Save truck', { exact: true }).click(); await red('truck', 3600);
    await browser.close(); process.exit(0);
  }
  await post();
  await page.getByText('+ Add driver', { exact: true }).last().click(); await page.waitForTimeout(1000);
  await tall('fleet-driver', 1500);
  await page.getByText('Save driver', { exact: true }).click(); await page.waitForTimeout(800);
  await page.screenshot({ path: out('fleet-driver-refused') });
  await page.getByLabel('Close').last().click(); await page.waitForTimeout(500);
  await post();
  await page.getByText('+ Add truck', { exact: true }).last().click(); await page.waitForTimeout(1000);
  await tall('fleet-truck');
  await page.getByText('Equipment…').click(); await page.waitForTimeout(500);
  await page.getByText('Hotshot', { exact: true }).click(); await page.waitForTimeout(500);
  await page.getByText('No temperature control').click(); await page.waitForTimeout(500);
  await page.getByText('Frozen', { exact: true }).click(); await page.waitForTimeout(500);
  await page.getByRole('checkbox', { name: 'Liftgate', exact: true }).click(); await page.waitForTimeout(300);
  await tall('fleet-truck-hotshot-pre'); if (process.env.TRPICK) { const g0 = page.getByText('2019 Great Dane Champion', { exact: true }).first(); await g0.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 120); await page.waitForTimeout(700); await page.screenshot({ path: out('trl-empty') }); await g0.click(); await page.waitForTimeout(700); await page.screenshot({ path: out('trl-pick') }); await page.getByText('Another trailer', { exact: true }).click(); await page.waitForTimeout(500); await page.getByLabel(/Trailer VIN/).last().fill('1GRAA0621KB700001'); await page.waitForTimeout(700); await page.screenshot({ path: out('trl-other') }); await browser.close(); process.exit(0); } await page.getByPlaceholder('Unit number *').fill('T-9');
  await page.getByPlaceholder('VIN (17 characters) *').fill('1FUJGLDR5CLBP8834'); await page.getByPlaceholder('Unit number *').focus(); await page.waitForTimeout(1200);
  await tall('fleet-truck-hotshot');
  await page.getByText('Save truck', { exact: true }).click(); await page.waitForTimeout(1000);
  await tall('fleet-truck-refused');
} else if (mode === 'feebtn') {
  // Fee invoices: PDF · Packet · Dispute on one line (web twin: steps36.mjs) — mode name must not start with "inv" (the invite walks take those)
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  await page.getByLabel('Menu').first().click(); await page.waitForTimeout(800);
  await page.getByText('Finance', { exact: true }).last().click(); await page.waitForTimeout(5000);
  await page.getByRole('tab', { name: 'Fees' }).click(); await page.waitForTimeout(1800);
  const box = async (t) => { const out = []; for (const el of await page.getByRole('button', { name: t, exact: true }).all()) { const q = await el.boundingBox(); if (q) out.push(Math.round(q.width) + 'w@' + Math.round(q.y)); } return t + ' ' + out.join(','); };
  await page.getByRole('button', { name: 'PDF', exact: true }).first().scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 200); await page.waitForTimeout(600);
  console.log([await box('Pay now'), await box('PDF'), await box('Packet'), await box('Dispute')].join(' | '));
  await page.screenshot({ path: out('feebtn') });
} else if (mode === 'finance') {
  // Finance (web twin: steps8.mjs): the three numbers on top, the seven tabs, an open trip statement, the cost model,
  // factoring, the statement, the pay panel, the packet popup
  const tall = async (n, h = 9000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(900); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  const shut = async () => { await page.getByLabel('Close').last().click().catch(() => {}); await page.waitForTimeout(600); };
  await page.mouse.click(309, 745); await page.waitForTimeout(400); // the dev-only error strip of the browser preview covers the bottom bar
  await page.getByLabel('Menu').first().click(); await page.waitForTimeout(800);
  await page.getByText('Finance', { exact: true }).last().click(); await page.waitForTimeout(5000);
  await page.screenshot({ path: out('fin-top') });
  await page.getByText('Chicago, IL → Nashville, TN').first().click().catch(() => {}); await page.waitForTimeout(500);
  await tall('fin-earn');
  await page.getByLabel('My cost model').click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('fin-costmodel') }); await shut();
  for (const [k, lbl] of [['in', 'Money in'], ['fees', 'Fees'], ['cost', 'Costs'], ['tax', 'Taxes'], ['pay', 'Payroll'], ['acct', 'Books']]) {
    await page.getByRole('tab', { name: lbl }).click(); await page.waitForTimeout(1800);
    await page.screenshot({ path: out('fin-' + k + '-top') });
    await tall('fin-' + k);
  }
  await page.getByLabel(/owed you/i).click(); await page.waitForTimeout(1500); // a top number opens its tab
  await page.getByText(/^(Manage|Set up) factoring$/).first().click(); await page.waitForTimeout(1500);
  await tall('fin-factoring', 2600); await shut();
  await page.getByRole('tab', { name: 'Costs' }).click(); await page.waitForTimeout(1500);
  await page.getByLabel('Import a fuel-card statement').first().click(); await page.waitForTimeout(1000);
  await page.screenshot({ path: out('fin-fuel') }); await shut();
  await page.getByRole('tab', { name: 'Fees' }).click(); await page.waitForTimeout(1500);
  await page.getByText('Statement', { exact: true }).click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('fin-statement') }); await shut();
  await page.getByText(/^Pay (oldest|\$)/).first().click(); await page.waitForTimeout(1800); // the card's button opens that invoice's own pay flow
  await tall('fin-paynow');
  await page.getByText('Packet', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await tall('fin-packet', 1400);
} else if (mode === 'docs') {
  // Documents (web twin: steps9.mjs): the page, My uploads open, the Resubmit sheet, the W-9 wizard (1–2), the agreement, the FMCSA sheet
  const tall = async (n, h = 7000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(900); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  page.on('dialog', (d) => d.accept());
  if (process.env.NEST) console.log('NESTED', await page.evaluate(() => [...document.querySelectorAll('button button')].map((b) => b.parentElement.closest('button').textContent.slice(0, 80) + ' > ' + (b.getAttribute('aria-label') || b.textContent.slice(0, 40)))));
  await page.mouse.click(309, 745); await page.waitForTimeout(400); // the dev-only error strip of the browser preview covers the bottom bar
  await page.getByLabel('Menu').first().click(); await page.waitForTimeout(800);
  await page.getByText('Documents', { exact: true }).last().click(); await page.waitForTimeout(5000);
  await tall('docs');
  await page.getByText('My uploads — review status').click(); await page.waitForTimeout(1500);
  await tall('docs-uploads');
  const x = async () => { await page.getByLabel('Close').last().click(); await page.waitForTimeout(600); };
  await page.getByText('Resubmit', { exact: true }).first().click(); await page.waitForTimeout(1000);
  await tall('docs-submit', 1800); await x();
  await page.getByText('Start your W-9', { exact: true }).first().click(); await page.waitForTimeout(1000);
  await tall('docs-w9-1', 1200);
  await page.getByText('Me, personally').click(); await page.getByText('Continue', { exact: true }).click(); await page.waitForTimeout(700);
  await tall('docs-w9-2', 1200); await x();
  await page.getByText('Sign', { exact: true }).first().click(); await page.waitForTimeout(1000);
  await tall('docs-agr', 1400); await x();
  await page.getByText('Change', { exact: true }).first().click(); await page.waitForTimeout(1000);
  await tall('docs-fmcsa', 1200); await x();
} else if (/^boot/.test(mode)) {
  // SLOW=1 node nat.mjs <boot|bootdrv|bootsusp|bootoff> off — a cold start after a first visit: the portal draws at once
  // from the kept answers (no boot spinner) and the fresh ones replace them. bootsusp = the driver was suspended meanwhile
  // (the fresh answer must still bring the Access paused page); bootoff = no network on the cold start (the kept portal stays).
  await page.waitForTimeout(4000); // the kept answers reach the phone's storage (800 ms after the last read)
  if (mode === 'bootsusp') RPC.cc_my_driver_context = { ...RPC.cc_my_driver_context, membership_status: 'suspended' };
  if (mode === 'bootoff') await page.route('**/rest/v1/rpc/**', (r) => r.request().method() === 'OPTIONS' ? r.fallback() : r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"message":"network down"}' }));
  await page.reload({ waitUntil: 'load' });
  for (const ms of [400, 1200, 2500, 5000]) {
    await page.waitForTimeout(ms === 400 ? 400 : ms - [400, 1200, 2500, 5000][[400, 1200, 2500, 5000].indexOf(ms) - 1]);
    const spin = await page.locator('[role=progressbar]').count();
    console.log(mode, ms + 'ms', 'spinner:', spin, '| text:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 90));
    await page.screenshot({ path: out(mode + '-' + ms) });
  }
} else if (mode === 'smooth') {
  // SLOW=1 node nat.mjs smooth on — the first dashboard (placeholders, then the whole page at once), then a revisit of
  // Account and Dashboard, which should draw at once from the kept answers (lib/rcache)
  for (let i = 0; i < 12; i++) { await page.screenshot({ path: out('sm-dash-' + i) }); await page.waitForTimeout(500); }
  await page.getByLabel('Menu').click(); await page.waitForTimeout(600);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(150);
  await page.screenshot({ path: out('sm-acct-first') }); await page.waitForTimeout(4000);
  await page.getByText('Dashboard', { exact: true }).last().click(); await page.waitForTimeout(150);
  await page.screenshot({ path: out('sm-dash-back') }); await page.waitForTimeout(3000);
  await page.getByLabel('Menu').click(); await page.waitForTimeout(600);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(150);
  await page.screenshot({ path: out('sm-acct-back') });
} else if (mode === 'tabs') {
  // SLOW=1 node nat.mjs tabs on — each tab's first visit (placeholders, then the page at once) and its revisit (at once)
  const T = ['Load Board', 'My Loads', 'Fleet', 'Finance', 'Documents'];
  await page.waitForTimeout(6000);
  for (const round of ['first', 'back']) for (const t of T) {
    await page.getByLabel('Menu').click(); await page.waitForTimeout(600);
    await page.getByText(t, { exact: true }).last().click(); await page.waitForTimeout(150);
    await page.screenshot({ path: out('tb-' + round + '-' + t.replace(/ /g, '') + '-a') });
    await page.waitForTimeout(round === 'first' ? 4500 : 1200);
    await page.screenshot({ path: out('tb-' + round + '-' + t.replace(/ /g, '') + '-b') });
  }
} else if (mode === 'scan') {
  // Scan to PDF → destinations (web twin: steps27.mjs). The browser preview has no expo-print, so run it with
  // photosToPdf stubbed for web (never committed); uploads read files with expo-file-system and stop in the preview.
  const tall = async (n, h = 2000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(900); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  page.on('dialog', (d) => d.accept());
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  await page.getByLabel('Menu').first().click(); await page.waitForTimeout(800);
  await page.getByText('Documents', { exact: true }).last().click(); await page.waitForTimeout(5000);
  const jpg = 'ref/scan-page.jpg';
  for (let i = 0; i < 2; i++) {
    const fc = page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
    await page.getByText('Add page', { exact: true }).click();
    const ch = await fc; if (ch) await ch.setFiles(jpg); else console.log('no filechooser');
    await page.waitForTimeout(800);
  }
  await page.getByText('Make PDF', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('scan-ready', 1400);
  await page.getByText('Attach to my documents', { exact: true }).click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('scan-where') });
  await page.getByText('Suggested', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('scan-submit') });
  await page.getByLabel('Close').last().click().catch(() => {}); await page.waitForTimeout(800);
  await page.getByText('Attach to a trip (BOL / POD)', { exact: true }).click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('scan-trips') });
  await page.getByText('Chicago, IL → Nashville, TN', { exact: true }).click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('scan-trip-kind') });
} else if (mode === 'pushtap') {
  // needs a TEMPORARY hook while it runs: in src/lib/push.ts onPushTap's web branch add `(globalThis as any).__lbPushTap = open;` — never commit it
  for (const [n, u] of [['a', '/app/carrier/#documents/w9'], ['b', '/app/carrier/#account/security'], ['c', '/app/carrier/#nosuchtab'], ['d', '/app/carrier/#trips']]) {
    await page.evaluate((u) => globalThis.__lbPushTap(u), u); await page.waitForTimeout(2600);
    await page.screenshot({ path: out('pushtap-' + n) });
    const close = page.getByLabel('Close'); if (await close.count()) { await close.last().click(); await page.waitForTimeout(500); }
  }
} else if (mode === 'deep') {
  const toAlerts = async () => { await page.getByLabel('Menu').click(); await page.waitForTimeout(700); await page.getByText('Alerts', { exact: true }).last().click(); await page.waitForTimeout(2000); };
  await toAlerts();
  await page.getByText('Upload new COI →', { exact: true }).click(); await page.waitForTimeout(1300);
  await page.screenshot({ path: out('deep-1-docs') });
  await page.waitForTimeout(3500); await page.screenshot({ path: out('deep-1b-docs-after') });
  await toAlerts();
  await page.getByText('Add a truck →', { exact: true }).click(); await page.waitForTimeout(2500);
  await page.screenshot({ path: out('deep-2-fleet') });
  const close = page.getByLabel('Close'); if (await close.count()) { await close.last().click(); await page.waitForTimeout(600); }
  await toAlerts();
  await page.getByText('Payout account check', { exact: true }).click(); await page.waitForTimeout(2200);
  await page.screenshot({ path: out('deep-3-account') });
} else if (mode === 'dashn') {
  // Dashboard Notifications card = the Alerts row (web twin: steps21.mjs): the card, then Fix it → its page
  await page.waitForTimeout(2500);
  const head = page.getByText('Notifications', { exact: true }).first(); await head.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 260); await page.waitForTimeout(900);
  await page.screenshot({ path: out('dashn-0') });
  await page.getByText('Fix it →', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('dashn-1-fixit') });
} else if (mode === 'alerts') {
  // Alerts (web twin: steps20.mjs): through the drawer, All, Unread, Needs you, swipe a row read, Fix it → My Loads, back, Mark all read
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Alerts', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await tall('alerts-0', 2200);
  await page.getByText(/^Unread · /).click(); await page.waitForTimeout(500);
  await tall('alerts-1-unread', 2000);
  await page.getByText(/^Needs you · /).click(); await page.waitForTimeout(500);
  await tall('alerts-2-needs', 1500);
  await page.getByText(/^All · /).click(); await page.waitForTimeout(500);
  // swipe the delivered row left (mouse drag through the responder system)
  await page.getByText('🏁 DELIVERED — great run!', { exact: true }).scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  const r = await page.getByText('🏁 DELIVERED — great run!', { exact: true }).boundingBox();
  if (r) {
    // a real finger: CDP touch events (a mouse drag does not reach the responder system)
    const cdp = await page.context().newCDPSession(page);
    const pt = (x) => [{ x, y: r.y + 5 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(r.x + 200) });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(r.x + 200 - i * 10) }); await page.waitForTimeout(16); }
    await page.screenshot({ path: out('alerts-3a-dragging') });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(1200);
  }
  await tall('alerts-3-swiped', 2200);
  await page.getByText('Fix it →', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('alerts-4-fixit') });
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Alerts', { exact: true }).last().click(); await page.waitForTimeout(1500);
  await page.getByText('✓ Mark all read', { exact: true }).click(); await page.waitForTimeout(1200);
  await tall('alerts-5-allread', 2000);
} else if (mode === 'safe') {
  // Safety (web twin: steps19.mjs): through the drawer, the page, the report sheet (empty, then a kind + need picked)
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Safety', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await tall('safe-0', 2600);
  await page.getByText('Report a problem on this trip', { exact: true }).click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('safe-1-sheet') });
  await page.getByText('Breakdown / tire', { exact: true }).click(); await page.getByText('Both', { exact: true }).click(); await page.waitForTimeout(400);
  await page.screenshot({ path: out('safe-2-picked') });
} else if (mode === 'sup') {
  // Support (web twin: steps18.mjs): through the drawer, the page, a FAQ search, an empty send, then a send
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Support', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await tall('sup-0', 3400);
  await page.getByLabel('Search help articles').fill('detention'); await page.waitForTimeout(600);
  await page.getByText('Send to dispatch', { exact: true }).click(); await page.waitForTimeout(400);
  await tall('sup-1', 2200);
  await page.getByLabel('Subject').fill('Test subject'); await page.getByText('Send to dispatch', { exact: true }).click(); await page.waitForTimeout(800);
  await tall('sup-2', 2200);
} else if (mode === 'mkt') {
  // Market Rates (web twin: steps17.mjs): through the drawer, the page, then a lane typed in and a snapshot tile tapped
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Market Rates', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await tall('mkt-0', 2300);
  await page.getByPlaceholder('ORIGIN ST').fill('tx'); await page.getByPlaceholder('DEST ST').fill('zz');
  await page.getByText('Get rates →', { exact: true }).click(); await page.waitForTimeout(600);
  await page.screenshot({ path: out('mkt-1-bad-state') });
  await page.getByPlaceholder('DEST ST').fill('ga'); await page.getByText('Reefer', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('mkt-2-tile') });
} else if (mode === 'rate') {
  // Account Health (web twin: steps13.mjs): through the drawer, the page, History opened
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Account Health', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await page.screenshot({ path: out('rate-top') });
  await page.getByText('History', { exact: true }).last().click(); await page.waitForTimeout(500);
  await tall('rate-0', 7000);
} else if (mode === 'rewards') {
  // Health engine Phase 6 (web twin: steps43.mjs; RW=1 = both earned + a Protected call window): the Rewards card, banner, Trust profile
  const tag = process.env.RW ? 'earned' : 'progress';
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Account Health', { exact: true }).last().click(); await page.waitForTimeout(8000);
  const x = page.getByText('Stuck on something?', { exact: false }); if (await x.count()) { await page.mouse.click(652, 540); await page.waitForTimeout(600); }
  await page.screenshot({ path: out('rw-' + tag + '-banner') });
  await page.getByText('Rewards', { exact: true }).last().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.mouse.move(180, 400); await page.mouse.wheel(0, 300); await page.waitForTimeout(900);
  await page.screenshot({ path: out('rw-' + tag + '-1') });
  await page.mouse.wheel(0, 640); await page.waitForTimeout(900);
  await page.screenshot({ path: out('rw-' + tag + '-2') });
  await page.getByText('Trust profile', { exact: true }).last().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.mouse.wheel(0, 330); await page.waitForTimeout(900);
  await page.screenshot({ path: out('rw-' + tag + '-trust') });
} else if (mode === 'brokers') {
  // Health engine Phase 5 (web twin: steps41.mjs): Account Health → the Trust profile card (Open to book, no Trust /100)
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Account Health', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await page.waitForTimeout(6000); // the "Stuck on something?" nudge appears after a few seconds - close it first
  const x = page.getByText('Stuck on something?', { exact: false }); if (await x.count()) { await page.mouse.click(652, 540); await page.waitForTimeout(600); }
  await page.getByText('Trust profile', { exact: true }).last().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.mouse.move(180, 400); await page.mouse.wheel(0, 330); await page.waitForTimeout(900);
  await page.screenshot({ path: out('brokers' + (process.env.NOTOPEN ? '-notopen' : '')) });
} else if (mode === 'fmcsa') {
  // Health engine Phase 7 (bl_health_0713; web twin: steps42.mjs): "Your FMCSA record" panel; IDH=1 = the verification hold banner
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Account Health', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await page.waitForTimeout(6000);
  const x = page.getByText('Stuck on something?', { exact: false }); if (await x.count()) { await page.mouse.click(652, 540); await page.waitForTimeout(600); }
  if (process.env.IDH) { await page.mouse.move(180, 400); await page.mouse.wheel(0, 420); await page.waitForTimeout(900); await page.screenshot({ path: out('idhold') }); }
  const f = page.getByText('Your FMCSA record', { exact: true }).last();
  await f.scrollIntoViewIfNeeded(); await f.click(); await page.waitForTimeout(800);
  await f.scrollIntoViewIfNeeded(); await page.mouse.move(180, 400); await page.mouse.wheel(0, 260); await page.waitForTimeout(900);
  await page.screenshot({ path: out('fmcsa') });
} else if (mode === 'appeal') {
  // Account Health appeals (bl_health_0711; web twin: steps39.mjs, run with HB=risk): Dispute this → the dispute form,
  // Cancel, then a red metric's "Not my fault? Ask to exclude a load" → the exclusion form.
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(400); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Account Health', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await page.getByText('Dispute this', { exact: true }).first().click(); await page.waitForTimeout(2500);
  await tall('hb-dispute', 1500);
  await page.getByText('Cancel', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await page.getByText('Not my fault? Ask to exclude a load', { exact: true }).first().click(); await page.waitForTimeout(2500);
  await tall('hb-exclude', 1700);
} else if (mode === 'rein' || mode === 'poa') {
  // Reinstatement (web twin: steps14.mjs). rein: a paused account straight to #reinstate; poa: Account Health → "Plan of action" (HB=risk)
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  if (mode === 'poa') {
    await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
    await page.getByText('Account Health', { exact: true }).last().click(); await page.waitForTimeout(2500); // run with HB=risk
    await page.getByText('Plan of action', { exact: true }).first().click(); await page.waitForTimeout(2500);
    await tall('poa-0', 2600);
  } else {
    await page.getByText('Request reinstatement →', { exact: true }).first().click(); await page.waitForTimeout(2500); // the dashboard's paused card
    await page.getByText('▾ View details', { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(500);
    await tall('rein-0', 3400);
  }
} else if (mode === 'disp' || mode === 'dispw') {
  // Dispatcher (web twin: steps15.mjs): through the drawer; disp = assigned + released, dispw = approved and overdue
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1500); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  if (process.env.HOLD) { // bl_disp_0654 (web twin: steps37.mjs): the dashboard card, then the tab's hero
    const c = page.getByText('Dispatch on hold', { exact: true }); console.log('dashboard card says on hold:', await c.count());
    if (await c.count()) { await c.first().scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 120); await page.waitForTimeout(500); await page.screenshot({ path: out('hold-card' + (process.env.HOLD === 'noreason' ? '-noreason' : '')) }); }
    await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
    await page.getByText('Dispatcher', { exact: true }).last().click(); await page.waitForTimeout(3000);
    await page.screenshot({ path: out('hold-' + (process.env.HOLD === 'noreason' ? 'noreason' : 'top')) });
    console.log('ON HOLD:', await page.getByText('ON HOLD', { exact: true }).count(), '· being matched:', await page.getByText(/yours is being matched|TAKING LONGER|ASSIGNING/).count(), '(must be 0)');
    page.on('popup', (p) => console.log('opens', decodeURIComponent(p.url()).slice(0, 140)));
    await page.getByText('Activate on WhatsApp', { exact: true }).click(); await page.waitForTimeout(800);
    await browser.close(); process.exit(0);
  }
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Dispatcher', { exact: true }).last().click(); await page.waitForTimeout(3000);
  await page.screenshot({ path: out(mode + '-top') });
  if (mode === 'disp') {
    await page.getByText('Who pays your dispatcher?', { exact: true }).click(); await page.waitForTimeout(300);
    await page.getByText('Report a contact', { exact: true }).click(); await page.waitForTimeout(300);
    await page.getByText('Request a change', { exact: true }).click(); await page.waitForTimeout(300);
  }
  await tall(mode + '-0', mode === 'disp' ? 6400 : 3600);
} else if (mode === 'tr') {
  // Translate a message (bl_ui_0650; web twin: STEPS=./steps34.mjs node web.mjs disp <off|on> '#dispatcher'): no language
  // picked yet; thread-translate answers Punjabi for m2/m4 and "same" for m5.
  const PA = { m2: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ Sam — ਮੈਂ Ali ਹਾਂ। ਕੱਲ੍ਹ T-101 ਕਿੱਥੇ ਖਾਲੀ ਹੋਵੇਗਾ, ਤੇ ਕਿੰਨੇ ਵਜੇ?', m4: 'Dallas → Memphis ਬੁੱਕ ਹੋ ਗਿਆ, $1,850 (452 mi)। RC ਮਨਜ਼ੂਰੀ ਲਈ LoadBoot ਕੋਲ ਹੈ: https://loadboot.com/rc/8812' };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const json = (r, b) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(b) });
  let lang = null;
  await page.route('**/rest/v1/rpc/msg_lang_get', (r) => json(r, lang));
  await page.route('**/rest/v1/rpc/msg_lang_set', (r) => { lang = JSON.parse(r.request().postData() || '{}').p_lang; console.log('msg_lang_set', lang); return json(r, { lang }); });
  await page.route('**/functions/v1/thread-translate', (r) => {
    if (r.request().method() === 'OPTIONS') return json(r, null);
    const b = JSON.parse(r.request().postData() || '{}'); console.log('thread-translate', b.message_id, b.lang);
    return json(r, b.message_id === 'm5' ? { ok: true, text: 'x', src: 'Punjabi', same: true } : PA[b.message_id] ? { ok: true, text: PA[b.message_id], src: 'English', cached: false } : { ok: false, error: 'Could not translate right now. Try again.' });
  });
  const shot = async (n) => { await page.waitForTimeout(450); await page.screenshot({ path: out('tr-' + n) }); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Dispatcher', { exact: true }).last().click(); await page.waitForTimeout(3000);
  await page.getByText('Messages', { exact: true }).first().click(); await page.waitForTimeout(1200);
  const T = page.getByLabel('Translate this message');
  console.log('translate buttons', await T.count(), '(3 = every message the others wrote, none on mine / system)');
  await T.first().scrollIntoViewIfNeeded(); await shot('1-thread');
  await T.first().click(); await shot('2-sheet');
  await page.getByText('ਪੰਜਾਬੀ', { exact: true }).click(); await shot('3-picked');
  await page.getByText('Translate', { exact: true }).last().click(); await page.waitForTimeout(700); await shot('4-translated');
  await page.getByText('See original', { exact: true }).click(); await shot('5-original');
  await T.first().click(); await page.waitForTimeout(300);   // kept: no second call
  await T.last().click(); await page.waitForTimeout(500); await shot('6-same');   // m5: already in my language
  await T.first().click(); await page.waitForTimeout(500); await shot('7-two');   // m4: one tap, no sheet
  await page.getByText('Change language', { exact: true }).first().click(); await shot('8-change');
} else if (mode === 'mfa') {
  // 0.6 Two-factor check (web twin: STEPS=./steps26.mjs node web.mjs mfa <off|on>)
  await page.screenshot({ path: out('mfa') });
  const inp = page.locator('input');
  await inp.fill('12'); await page.getByText('Verify', { exact: true }).click(); await page.waitForTimeout(300);
  await page.screenshot({ path: out('mfa-short') });
  await inp.fill('654321'); await page.getByText('Verify', { exact: true }).click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('mfa-wrong') });
  await inp.fill('123456'); await page.getByText('Verify', { exact: true }).click(); await page.waitForTimeout(4000);
  await page.screenshot({ path: out('mfa-ok') });
} else if (mode === 'sms' || mode === 'smserr') {
  await page.screenshot({ path: out(mode) });
  await page.getByText('Yes, text me', { exact: true }).click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out(mode + '-yes') });
  console.log('sheet still up:', await page.getByText('Want load updates by text?').count());
} else if (mode === 'drv') {
  // 2.19 driver mode (web twin: steps24.mjs): Today, then Me / Earnings / Documents / Fleet through the drawer
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await tall('drv-dashboard', 1700);
  for (const [lbl, t, h] of [['Me', 'account', 1700], ['Earnings', 'finance', 1500], ['Documents', 'documents', 1000], ['Fleet', 'fleet', 1000]]) {
    await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
    await page.getByText(lbl, { exact: true }).last().click(); await page.waitForTimeout(2500);
    await tall('drv-' + t, h);
  }
  if (theme === 'off') {
    // Me: Save phone, then Upload CDL with an expiry → the sheet → Choose a file → the toast (RPCLOG=1 prints the calls)
    await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
    await page.getByText('Me', { exact: true }).last().click(); await page.waitForTimeout(2000);
    await page.getByLabel('Phone').fill('+1 404 555 0199'); await page.getByText('Save phone', { exact: true }).click(); await page.waitForTimeout(1200);
    await page.screenshot({ path: out('drv-me-saved') });
    await page.getByLabel('Expiry of CDL').fill('2028-03-01');
    await page.getByText('Upload CDL', { exact: true }).click(); await page.waitForTimeout(600);
    await page.screenshot({ path: out('drv-me-sheet') });
    const fc = page.waitForEvent('filechooser');
    await page.getByText('Choose a file (PDF or photo)', { exact: true }).click();
    await (await fc).setFiles({ name: 'cdl.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex') });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: out('drv-me-uploaded') });
  }
} else if (mode === 'prof' || mode === 'profn') {
  // My Profile (web twin: steps16.mjs): through the drawer; prof = approved + FMCSA (Inspections tab open), profn = no DOT
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1500); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('My Profile', { exact: true }).last().click(); await page.waitForTimeout(3500);
  await tall(mode + '-0', mode === 'prof' ? 3400 : 1600);
  if (mode === 'prof') {
    for (const t of ['Fleet', 'Insurance', 'Safety', 'Inspections', 'Violations', 'Crashes']) {
      await page.getByRole('tab', { name: t, exact: true }).first().click(); await page.waitForTimeout(400);
      await page.getByRole('tab', { name: t, exact: true }).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await page.getByText('Stuck on something?').count() && await page.getByLabel('Close').last().click().catch(() => {});
      await page.screenshot({ path: out('prof-' + t.toLowerCase()) });
    }
  }
} else if (mode === 'sett') {
  // Settings (web twin: steps12.mjs): through the drawer, the page, a shortcut picked, Dark picked, the delete sheet
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(700);
  await page.getByText('Settings', { exact: true }).last().click(); await page.waitForTimeout(2500);
  await page.screenshot({ path: out('sett-top') });
  await tall('sett-0', 3300);
  await page.getByRole('checkbox', { name: 'Finance' }).click(); await page.waitForTimeout(600);
  await page.screenshot({ path: out('sett-pick') });
  await page.getByText('Delete my account', { exact: true }).click(); await page.waitForTimeout(800);
  await page.screenshot({ path: out('sett-del') });
} else if (mode === 'dmatch') {
  const M = process.env.M || '10';
  await page.waitForTimeout(3500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const t = page.getByText(M === '100' ? 'Match profile complete' : M === 'disp' ? 'YOUR DISPATCHER IS READY' : 'MATCH PROFILE', { exact: true }).first();
  console.log('card on page:', await t.count());
  if (await t.count()) await t.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 330); await page.waitForTimeout(900);
  await page.screenshot({ path: out('dmatch-' + M) });
} else if (mode === 'match' || mode === 'matchd') {
  await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(3500);
  await page.getByText('Dispatch', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out(mode + '-0') });
  await page.setViewportSize({ width: 360, height: 1500 }); await page.waitForTimeout(1200); await page.screenshot({ path: out(mode + '-tall') }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500);
  if (process.env.LANES) { // Your favorite lanes with the onboarding where/lane picker (13 Dec 2026); web twin: steps-lanes.mjs
    page.on('request', (r) => { if (/rpc\/cc_prefs_save_section/.test(r.url())) console.log('RPC', r.postData()); });
    const shot = async (n) => { await page.setViewportSize({ width: 360, height: 1500 }); await page.waitForTimeout(800); await page.screenshot({ path: out('lanes-' + n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(400); };
    await page.getByText('Favorite lanes', { exact: true }).first().click(); await page.waitForTimeout(1200);
    await shot('1-saved');
    await page.getByText('Pick exact states', { exact: true }).click(); await page.getByLabel('GA', { exact: true }).click(); await page.waitForTimeout(300);
    await shot('2-states');
    await page.getByText('Done', { exact: true }).click();
    await page.getByLabel('Lane from').click(); await page.waitForTimeout(400); await page.getByLabel('Dallas, TX', { exact: true }).click();
    await page.getByLabel('Lane to').fill('atl'); await page.waitForTimeout(400); await page.getByLabel('Atlanta, GA', { exact: true }).click();
    await page.getByText('Add lane', { exact: true }).click(); await page.waitForTimeout(400);
    await shot('3-lane');
    await page.getByRole('button', { name: 'Save', exact: true }).last().click(); await page.waitForTimeout(2000);
  } else {
  await page.getByText('Home time', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out(mode + '-ask') });
  }
} else if (mode === 'det') {
  // Account, edge-to-edge sections + Dispatch "More details" rows and the dispatcher's suggestions (9 Dec 2026)
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(3500);
  // the help bubble sits over the page in a screenshot: wait for it, close it
  await page.waitForTimeout(2500); { const c = page.getByText('Stuck on something?').locator('xpath=ancestor::*[.//*[@aria-label="Close"]][1]').getByLabel('Close'); if (await c.count()) { await c.first().click(); await page.waitForTimeout(500); } }
  await page.screenshot({ path: out('det-top') });
  await tall('det-page', 6400);
  await page.getByText('Dispatch', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('det-disp') });
  await page.getByText('Trip distance', { exact: true }).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  await page.screenshot({ path: out('det-rows') });
  await page.getByText('Trip distance', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('det-sheet') });
  await page.getByText('Cancel', { exact: true }).click(); await page.waitForTimeout(600);
  await page.getByText('Rates & costs', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('det-rates') });
  await page.getByText('Cancel', { exact: true }).click(); await page.waitForTimeout(600);
  await page.getByText('Hazmat & team', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('det-ops') });
} else if (mode === 'mlang') {
  // Account → Message language (web twin: steps35.mjs). `NOLANG=1` = a server without msg_lang_get: no row.
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const json = (r, b, status = 200) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(b) });
  let lang = null; const off = !!process.env.NOLANG;
  await page.route('**/rest/v1/rpc/msg_lang_get', (r) => off ? json(r, { code: 'PGRST202', message: 'Could not find the function public.msg_lang_get' }, 404) : json(r, lang));
  await page.route('**/rest/v1/rpc/msg_lang_set', (r) => { lang = JSON.parse(r.request().postData() || '{}').p_lang; console.log('msg_lang_set', lang); return json(r, { lang }); });
  const shot = async (n) => { await page.waitForTimeout(450); await page.screenshot({ path: out('mlang-' + n) }); };
  await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(3500);
  const row = page.getByText('Message language', { exact: true });
  console.log('row shown:', (await row.count()) > 0, off ? '(must be false)' : '(must be true)');
  if (!off) {
    await row.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 160); await shot('1-row');
    console.log('sub:', await page.getByText('Translate dispatcher messages into your language', { exact: true }).count());
    await page.getByText('Choose', { exact: true }).click(); await shot('2-sheet');
    await page.getByText('ਪੰਜਾਬੀ', { exact: true }).click();
    await page.getByText('Save', { exact: true }).last().click(); await page.waitForTimeout(700); await shot('3-saved');
    console.log('sub after save:', await page.getByText('Messages translate into ਪੰਜਾਬੀ', { exact: true }).count(), '· Change button:', await page.getByText('Change', { exact: true }).count());
    await page.getByText('Change', { exact: true }).last().click(); await shot('4-change');
    console.log('ticked on reopen:', await page.evaluate(() => [...document.querySelectorAll('[role=radio]')].map((r) => r.getAttribute('aria-label') + ':' + r.getAttribute('aria-checked')).join(' ')));
  }
} else if (mode === 'acct') {
  // Account (web twin: steps11.mjs): the page, the dispatch form open, the payout sheet, the auto-pay confirm
  const tall = async (n, h) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(1200); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(500); };
  page.on('dialog', (d) => d.accept());
  // the way in is the drawer's top section (the top bar has no account button)
  await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('acct-drawer') });
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(3500);
  await page.screenshot({ path: out('acct-top') });
  await tall('acct-0', 6200);
  await page.getByText('Edit', { exact: true }).click(); await page.waitForTimeout(600);
  await tall('acct-1', 8400);
  await page.getByText('Update payout details', { exact: true }).click(); await page.waitForTimeout(800);
  await page.getByPlaceholder('Routing / ABA number *').fill('021000021'); await page.waitForTimeout(300);
  await page.screenshot({ path: out('acct-pay') });
  await page.getByLabel('Close').last().click(); await page.waitForTimeout(500);
  await page.getByText('Set up auto-pay', { exact: true }).click(); await page.waitForTimeout(600);
  await page.screenshot({ path: out('acct-ap') });
  await page.getByText('Cancel', { exact: true }).click(); await page.waitForTimeout(400);
  await page.getByText('Security', { exact: true }).click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('acct-chip') });
  // the saves the web used to drop (bl_acct_0624): Business entity type + address, Profile contact / phone
  await page.getByText('Business', { exact: true }).first().click(); await page.waitForTimeout(900);
  await page.getByLabel('Entity type').click(); await page.waitForTimeout(700);
  await page.screenshot({ path: out('acct-sheet') });
  await page.getByText('Corporation', { exact: true }).last().click(); await page.waitForTimeout(400);
  await page.getByText('Save', { exact: true }).first().click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('acct-biz') });
  await page.getByText('Profile', { exact: true }).first().click(); await page.waitForTimeout(900);
  await page.getByPlaceholder('(555) 000-0000').fill('(214) 555-0199'); await page.waitForTimeout(200);
  await page.getByText('Save changes', { exact: true }).click(); await page.waitForTimeout(700);
  await page.screenshot({ path: out('acct-prof') });
} else if (mode === 'onbst') {
  const tall = async (n, h = 2600) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(900); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  page.on('dialog', (d) => d.accept());
  await page.getByLabel('Menu').click(); await page.waitForTimeout(900);
  await page.getByLabel('Open your account').click(); await page.waitForTimeout(3500);
  const btn = page.getByText(/^(Track your application|Finish onboarding)$/).first();
  console.log('account button:', await btn.innerText());
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(4000);
  console.log('lands on:', ((await page.locator('body').innerText()).match(/STEP \d OF 6|APPLICATION STATUS/) || ['?'])[0]);
  await tall('onb-entry');
  const fix = page.getByText('Upload the corrected one', { exact: true });
  if (await fix.count()) { await fix.first().click(); await page.waitForTimeout(2500); console.log('fix opens:', ((await page.locator('body').innerText()).match(/STEP \d OF 6/) || ['?'])[0]); await tall('onb-entry-fix'); }
} else if (mode === 'onb') {
  // Onboarding v2 (web twin: steps10.mjs). NEW=1 = a brand-new carrier (only the name on file): MC typed, FMCSA fills the
  // company / phone / home base / trucks; then every step walked with Save & continue, two refused continues, the
  // review with the pre-filled Add truck / Add driver forms, and the done card.
  const tall = async (n, h = 3200) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(900); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  page.on('dialog', (d) => d.accept());
  const close = page.getByLabel('Close').first(); if (await close.count()) { await close.click().catch(() => {}); }
  const go = async () => { await page.getByText(/^(Save|Verify) & continue$/).click(); await page.waitForTimeout(2500); };
  await page.screenshot({ path: out('onb-dash') });
  if (process.env.DASHONLY) { console.log((await page.locator('body').innerText()).slice(0, 1500)); await browser.close(); process.exit(0); }
  if (process.env.NEW) { await page.getByText('Resume onboarding →', { exact: true }).first().click(); await page.waitForTimeout(3500); }
  else {
    if (await page.getByText('Fix now →', { exact: true }).count()) {
      await page.getByText('Fix now →', { exact: true }).first().click(); await page.waitForTimeout(3500); // lands on the Documents step (the web's lb:onb:jump = 4)
      await page.screenshot({ path: out('onb-jump') });
    } else { await page.getByText('Resume onboarding →', { exact: true }).first().click(); await page.waitForTimeout(3500); } // the account-status card (11 Dec 2026)
    const at = Number(((await page.locator('body').innerText()).match(/STEP (\d) OF 6/) || [0, 1])[1]);
    if (process.env.DOCSTEP) { for (let i = 0; i < 6 && !(await page.getByText('Documents checklist', { exact: true }).count()); i++) { const fct = page.getByPlaceholder('exactly as the factor wrote it'); if (await fct.count()) { await fct.fill('OTR Capital LLC'); await page.getByLabel('Factor’s bank *').fill('JPMorgan Chase'); } await go(); } console.log('at', ((await page.locator('body').innerText()).match(/STEP \d OF 6/) || [''])[0]); await tall('docstep', 4400); await browser.close(); process.exit(0); } // step 5 as a whole (13 Dec 2026); web twin: steps-docstep.mjs
    if (process.env.COI) { // the certificate-holder popup from Upload on the COI row (13 Dec 2026); web twin: steps-coi.mjs
      for (let i = 0; i < 6 && !(await page.getByText('Documents checklist', { exact: true }).count()); i++) { const fct = page.getByPlaceholder('exactly as the factor wrote it'); if (await fct.count()) { await fct.fill('OTR Capital LLC'); await page.getByLabel('Factor’s bank *').fill('JPMorgan Chase'); } await go(); }
      await page.screenshot({ path: out('coi-where') }); console.log('WHERE', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400));
      console.log('inline card on the page:', await page.getByText('Before you call your agent', { exact: false }).count());
      { const c = page.getByText('Stuck on something?').locator('xpath=ancestor::*[.//*[@aria-label="Close"]][1]').getByLabel('Close'); if (await c.count()) await c.first().click().catch(() => {}); }
      const up = page.getByText('Upload the corrected one', { exact: true }).first();
      console.log('COI button:', await up.innerText()); await up.scrollIntoViewIfNeeded(); await page.screenshot({ path: out('coi-0-row') }); await up.click({ timeout: 8000 }); await page.waitForTimeout(1200);
      await page.screenshot({ path: out('coi-1-popup') });
      await page.getByText(/^(Choose my certificate|Continue)$/).click(); await page.waitForTimeout(1500);
      console.log('popup open after continue:', await page.getByText('Before you upload your certificate', { exact: true }).count());
      await page.screenshot({ path: out('coi-2-after') });
      await browser.close(); process.exit(0);
    }
    for (let i = 1; i < at; i++) { await page.getByText('Back', { exact: true }).click(); await page.waitForTimeout(700); }
  }
  if (process.env.REQ) { // required blanks turn red after a refused Continue (13 Dec 2026); web twin: steps-req.mjs. Run with NEW=1.
    const red = async (n) => { await page.waitForTimeout(900); console.log('step', n, 'red:', await page.getByRole('alert').allInnerTexts()); await page.screenshot({ path: out('req-' + n) }); await tall('req-' + n + '-tall', 4200); };
    await go(); await red(1);
    await page.getByLabel('MC number').fill('1234567'); await page.waitForTimeout(300); console.log('after typing MC:', await page.getByRole('alert').count());
    await go(); await go(); await red(2);
    await page.getByLabel('Home base (city, ST)').fill('Dallas, TX'); await page.waitForTimeout(300); console.log('after typing home base:', await page.getByRole('alert').count());
    await page.getByText('Dry Van', { exact: true }).click(); if (await page.getByLabel('Number of trucks: not set').count()) await page.getByLabel('One more').click();
    await go(); await go(); await red(3);
    for (const [l, v] of [['Bank name', 'Chase'], ['Account holder / title', 'NEW ROAD LLC'], ['Account number', '000123456789'], ['Routing number (ABA)', '110000000'], ['Legal owner name', 'Sam Carter']]) await page.getByLabel(l, { exact: true }).fill(v);
    await go(); await go(); await red(4);
    await page.getByLabel('Minimum rate, dollars per mile').fill('2.40'); await page.getByText('Southeast', { exact: true }).click();
    await go(); await go(); await red(5);
    await browser.close(); process.exit(0);
  }
  if (process.env.NEW) { await page.getByLabel('MC number').fill('1234567'); }
  await tall('onb-0', 1500);
  await page.getByText('Verify with FMCSA', { exact: true }).click(); await page.waitForTimeout(2000);
  await tall('onb-0v', 1700);
  await go(); await tall('onb-1', 1900);
  if (process.env.NEW) {
    await go(); await page.screenshot({ path: out('onb-1-refused') }); // no equipment yet → the toast
    await page.getByText('Dry Van', { exact: true }).click(); await page.getByText('500 mi', { exact: true }).click(); await page.getByText('I drive', { exact: true }).click(); await page.waitForTimeout(400);
    await tall('onb-1b', 1900);
  }
  await go(); await tall('onb-2', 3600);
  await page.getByText('Recommend me a factoring partner', { exact: true }).click(); await page.waitForTimeout(600);
  await tall('onb-2i', 2400);
  await page.getByText('I use factoring', { exact: true }).click(); await page.waitForTimeout(600);
  if (process.env.NEW) await page.getByLabel('Factoring company').fill('OTR Capital');
  await go(); await page.screenshot({ path: out('onb-2-refused') }); // remit-to missing → the toast
  await page.getByPlaceholder('exactly as the factor wrote it').fill('OTR Capital LLC');
  await page.getByLabel('Factor’s bank *').fill('JPMorgan Chase');
  await tall('onb-2f', 3600);
  await go(); await tall('onb-3', 1900);
  if (process.env.PREFS) { // the Dispatch preferences step alone (premium pass, 12 Dec 2026)
    await page.waitForTimeout(9000); await tall('prefs-1-saved', 2130);
    await page.getByText('Pick exact states', { exact: true }).click(); await page.waitForTimeout(500); await page.getByLabel('GA', { exact: true }).click(); await page.getByLabel('IL', { exact: true }).click(); await page.waitForTimeout(400);
    await tall('prefs-2-states', 2900);
    await page.getByText('Done', { exact: true }).click(); await page.getByText('Clear all', { exact: true }).click(); await page.waitForTimeout(500);
    await tall('prefs-3-empty', 2150);
    await page.getByText('Add Southwest', { exact: true }).click(); await page.getByLabel('5 cents more').click(); await page.getByLabel('Lane from').click(); await page.waitForTimeout(500); await tall('prefs-4a-cities', 2700); await page.getByLabel('Lane from').click(); await page.waitForTimeout(300); await page.getByLabel('Dallas, TX', { exact: true }).click(); await page.getByLabel('Lane to').click(); await page.getByLabel('Lane to').fill('atl'); await page.waitForTimeout(400); await page.getByLabel('Atlanta, GA', { exact: true }).click(); await page.waitForTimeout(300); await page.getByText('Add lane', { exact: true }).click(); await page.waitForTimeout(500);
    await tall('prefs-4-home', 2250);
    await page.getByText('I run anywhere — show me every load.', { exact: true }).click(); await page.waitForTimeout(500);
    await tall('prefs-5-all48', 1500);
    await browser.close(); process.exit(0);
  }
  if (process.env.NEW) { await page.getByText('$2.25', { exact: true }).click(); await page.getByLabel('Southwest, 5 states').click(); await page.getByLabel('Southeast, 9 states').click(); await page.waitForTimeout(400); await tall('onb-3b', 1900); }
  await go(); await tall('onb-4', 7000);
  await go(); await page.screenshot({ path: out('onb-4-refused') }); // required documents still missing → the toast
  RPC.cc_pocket_compliance = { ...DOCS_REQS, requirements: DOCS_REQS.requirements.map((r) => ({ ...r, status: r.mandatory ? 'pending' : r.status })) };
  await go(); await tall('onb-5', 2100);
  console.log('saved:', JSON.stringify(SENT.filter((c) => /update_my_carrier_profile|cc_prefs_save_section|cc_set_dispatch_prefs/.test(c[0])).slice(-8)).slice(0, 3000));
  if (process.env.NEW) {
    await page.getByText('Add truck', { exact: true }).first().click(); await page.waitForTimeout(1500); await tall('onb-5-truck', 2600);
    await page.getByLabel('Close').last().click(); await page.waitForTimeout(600);
    await page.getByText('Add driver', { exact: true }).first().click(); await page.waitForTimeout(1500); await tall('onb-5-driver', 1400);
    await page.getByLabel('Close').last().click(); await page.waitForTimeout(600);
  }
  await page.getByText('Submit for review', { exact: true }).click(); await page.waitForTimeout(2000);
  await tall('onb-done', 1200);
} else if (mode === 'fleetpage') {
  // The Fleet page (web twin: steps7.mjs): the page, invite + its result, manage access, driver documents, log service
  const tall = async (n, h = 9000) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(900); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  const shut = async () => { await page.getByLabel('Close').last().click(); await page.waitForTimeout(500); };
  await page.mouse.click(309, 745); await page.waitForTimeout(400); // the dev-only error strip of the browser preview covers the bottom bar
  await page.getByText('Fleet', { exact: true }).last().click(); await page.waitForTimeout(5000);
  await tall('fleetpage');
  if (process.env.ELD) { const b = await page.getByText('ELD & TELEMATICS').last().boundingBox(); await page.setViewportSize({ width: 360, height: 9000 }); await page.waitForTimeout(600); const q = await page.getByText('ELD & TELEMATICS').last().boundingBox(); await page.screenshot({ path: out('eld-' + process.env.ELD), clip: { x: 0, y: Math.max(0, q.y - 30), width: 360, height: 620 } }); await browser.close(); process.exit(0); }
  await page.getByText('Invite & set permissions', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await tall('fleetpage-invite', 2600);
  await page.getByText('Send invite', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('fleetpage-invite-ready', 900); await shut();
  await page.getByText('Manage access', { exact: true }).first().click(); await page.waitForTimeout(1500);
  await tall('fleetpage-access', 2600); await shut();
  await page.getByText('Documents · 1 to review', { exact: true }).click(); await page.waitForTimeout(1500);
  await tall('fleetpage-docs', 900); await shut();
  await page.getByText('+ Log service', { exact: true }).click(); await page.waitForTimeout(1000);
  await tall('fleetpage-service', 900); await shut();
  await page.getByText('How to get your Samsara token (6 steps)').click(); await page.waitForTimeout(400);
  await tall('fleetpage-eld-open');
} else if (mode === 'radius') {
  // Load Board radius search: "within N mi of <place>" on the origin
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  await page.getByText('Load Board').last().click(); await page.waitForTimeout(4500);
  await page.getByText('Available loads').click(); await page.waitForTimeout(500);
  await page.getByText(/Filters/).first().click(); await page.waitForTimeout(500);
  await page.getByPlaceholder('Origin (city, ST or ZIP)').fill(process.argv[4] || 'Dallas, TX'); await page.waitForTimeout(300);
  await page.getByText('Exact text').first().click(); await page.waitForTimeout(500);
  await page.getByText('Within 100 mi').last().click(); await page.waitForTimeout(2500);
  await page.setViewportSize({ width: 360, height: 2600 }); await page.waitForTimeout(700);
  await page.screenshot({ path: out('loads-radius') });
} else if (mode === 'dispost') {
  // A dispatcher-posted load (card + decline popup), the stop-by-stop route and the broker-packet preview
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  await page.getByText('Load Board').last().click(); await page.waitForTimeout(4500);
  await page.getByText('Available loads').click(); await page.waitForTimeout(800);
  await page.getByText(/Posted by your dispatcher/).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  await page.setViewportSize({ width: 360, height: 1500 }); await page.waitForTimeout(600);
  await page.getByText(/Posted by your dispatcher/).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  await page.screenshot({ path: out('disp-card') });
  await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300);
  const shut = async () => { await page.getByLabel('Close').last().click(); await page.waitForTimeout(500); };
  await page.getByText('Decline', { exact: true }).first().click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('disp-decline') }); await shut();
  await page.getByText(/STOP/).first().click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('loads-stops') }); await shut();
  await page.getByText(/Broker packet/).first().click(); await page.waitForTimeout(900);
  await page.screenshot({ path: out('loads-packet') }); await shut();
  await page.getByText('✅ I’ll take it').first().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('disp-taken') });
} else if (mode === 'draft') {
  // Posting form: type something, close, open again -> "Picked up where you left off" + Start fresh
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  await page.getByText('Load Board').last().click(); await page.waitForTimeout(4500);
  await page.getByText('Available loads').click(); await page.waitForTimeout(500);
  const open = async () => { await page.getByText('+ Post availability', { exact: true }).first().click(); await page.waitForTimeout(1500); await page.getByText('More details', { exact: true }).click(); await page.waitForTimeout(1500); };
  await open();
  await page.getByPlaceholder('Min $/mi (optional)').fill('3.33'); await page.waitForTimeout(900);
  await page.getByLabel('Close').last().click(); await page.waitForTimeout(600);
  await open();
  await page.screenshot({ path: out('post-draft') });
  await page.getByText('Start fresh', { exact: true }).click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('post-draft-fresh') });
} else if (mode === 'tripmap') {
  // The trip map's hand-offs to My Loads (docs / POD / emergency), driven through trip-map.stub.tsx
  await page.mouse.click(309, 745); await page.waitForTimeout(400);
  if (process.env.PARTS) { await page.evaluate(() => { history.pushState({}, '', '/trip-map?id=t1'); dispatchEvent(new PopStateEvent('popstate')); }); await page.waitForTimeout(2500); await page.screenshot({ path: out('tripmap-parts') }); await page.getByText('STUB-FLASH').click(); await page.waitForTimeout(400); await page.screenshot({ path: out('tripmap-flash') }); await page.getByText('STUB-GATE').click(); await page.waitForTimeout(600); await page.screenshot({ path: out('tripmap-gate') }); process.exit(0); } // PARTS=1: only the sheet pieces the stub draws
  const viaList = async (stub, n) => {
    await page.getByText('Start your trip', { exact: false }).first().click(); await page.waitForTimeout(800);
    await page.getByText('LoadBoot live map', { exact: false }).first().click(); await page.waitForTimeout(1500);
    await page.getByText(stub, { exact: true }).click(); await page.waitForTimeout(3000);
    await page.screenshot({ path: out(n) });
  };
  // from the Dashboard: the map closes and My Loads comes forward by itself
  await page.getByText(/Open trip map|Start your trip|Continue trip/).last().click(); await page.waitForTimeout(1500);
  await page.screenshot({ path: out('tripmap-parts') }); // the sheet pieces the stub draws: journey tracker, coach banner, navigation row
  await page.getByText('STUB-POD', { exact: true }).click(); await page.waitForTimeout(3500);
  await page.screenshot({ path: out('tripmap-pod-from-dash') });
  await viaList('STUB-DOCS', 'tripmap-docs');
  await viaList('STUB-EMERGENCY', 'tripmap-emergency');
} else if (mode === 'trips') {
  // My Loads: the list, a card with its tools open, the POD + rating panels, every sheet (web twin: steps5.mjs)
  const tall = async (n, h = 4200) => { await page.setViewportSize({ width: 360, height: h }); await page.waitForTimeout(700); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await page.mouse.click(309, 745); await page.waitForTimeout(400); // the dev-only error strip of the browser preview covers the bottom bar
  await page.getByText('My Loads').last().click(); await page.waitForTimeout(3500);
  await tall('trips-list');
  if (process.env.BH) { const bb = page.getByText('Post backhaul', { exact: true }).first(); await bb.scrollIntoViewIfNeeded(); await bb.click(); await page.waitForTimeout(1800); await page.screenshot({ path: out('bh-form') }); if (process.env.PTR) { await page.getByText('Which truck? *').last().click(); await page.waitForTimeout(700); await page.getByText(/^Unit T-101/).last().click(); await page.waitForTimeout(2500); const tl = page.getByText(/^(TRAILER HOOKED|TRAILER)$/).first(); await tl.scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 150); await page.waitForTimeout(600); console.log('trailer:', await tl.innerText()); await page.screenshot({ path: out('ptr') }); } await browser.close(); process.exit(0); } // bl_disp_0726
  const t = (txt, i = 0) => page.getByText(txt, { exact: false }).nth(i);
  await t('Documents & tools').click(); await page.waitForTimeout(300);
  await t('Arrive / depart').click(); await t('Report issue').click(); await t('Pay claims').click(); await page.waitForTimeout(1500);
  await tall('trips-open');
  await t('Proof of delivery').click(); await t('Documents & tools', 2).click(); await page.waitForTimeout(300); await page.getByText('⭐ Rate', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await tall('trips-pod', 6400);
  const sheet = async (btn, n, i = 0) => { await (btn === 'Rate con' ? page.getByText(btn, { exact: true }).first() : t(btn, i)).click(); await page.waitForTimeout(1300); await page.screenshot({ path: out(n) }); await page.getByLabel('Close').last().click(); await page.waitForTimeout(500); };
  await sheet('Start your trip', 'trips-start');
  await sheet('Dispatch pack', 'trips-dpack');
  await sheet('Cancel load', 'trips-cancel');
  await sheet('Emergency', 'trips-emergency');
  await sheet('Contact', 'trips-contact');
  await sheet('Settlement', 'trips-settle');
  await sheet('Dispatch sheet', 'trips-sheet');
  await sheet('Rate con', 'trips-rc');
  await sheet('History', 'trips-history');
  await sheet('Assign driver/truck', 'trips-assign');
  await sheet('Delivery docs', 'trips-ddocs');
} else if (mode === 'loads') {
  await page.getByText('Load Board').last().click(); await page.waitForTimeout(4500);
  const tall = async (n) => { await page.setViewportSize({ width: 360, height: 5200 }); await page.waitForTimeout(700); await page.screenshot({ path: out(n) }); await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(300); };
  await tall('loads-req');
  await page.getByText('Available loads').click(); await page.waitForTimeout(500);
  await page.getByText('⚙ Filters ▾').click(); await page.waitForTimeout(300);
  await tall('loads-av');
  await page.getByText('Details', { exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.screenshot({ path: out('loads-detail') });
} else {
  await page.screenshot({ path: out('dash-1') });
  const sc = page.locator('div').filter({ hasText: 'Account status' }).last();
  for (let i = 1; i <= 4; i++) { await page.mouse.move(180, 400); await page.mouse.wheel(0, 640); await page.waitForTimeout(400); await page.screenshot({ path: out('dash-' + (i + 1)) }); }
  console.log('menu', await page.locator('[aria-label="Menu"]').count(), await page.getByRole('button').count()); await page.mouse.click(34, 34); await page.waitForTimeout(700);
  await page.screenshot({ path: out('drawer') });
}
await browser.close();
