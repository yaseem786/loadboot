// Runs the real web carrier portal from disk with canned server answers; takes reference screenshots.
import { chromium } from 'playwright';
import fs from 'fs'; import path from 'path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const REF = 'snslhvmkjusozgjelghi';
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const user = { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'owner@truckingenterprise.com', user_metadata: { name: 'Sam Carter', company: 'TRUCKING ENTERPRISE INC' }, app_metadata: {}, identities: [], factors: [] };
const jwt = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: user.id, aud: 'authenticated', role: 'authenticated', email: user.email, exp: now + 86400, aal: 'aal1', amr: [{ method: 'password', timestamp: now }] }) + '.sig';
const session = { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: now + 86400, user };
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const soon = new Date(Date.now() + 5 * 3600e3).toISOString();
const RPC = {
  cc_pocket_overview: { carrier: 'TRUCKING ENTERPRISE INC', compliance_ok: false, org_id: 'o1', onboarding_stage: 'in_review', trips_active: 1 },
  cc_my_driver_context: { role: 'owner' },
  cc_carrier_dashboard: { kpis: { active_trips: 1, open_offers: 2, delivered_this_week: 3, revenue_this_week: 8450 }, account: { onboarding_complete: false, onboarding_stage: 'in_review' },
    setup_gaps: [{ key: 'compliance', label: 'Upload your Certificate of Insurance', tone: 'urgent', route: '/documents' }, { key: 'bank', label: 'Add your payout bank details', tone: 'action', route: '/finance' }],
    notifications: { unread: 2, recent: [{ id: 'n1', payload: { title: 'New load offer', body: 'Dallas, TX → Atlanta, GA · $2,850', tone: 'action' } }, { id: 'n2', payload: { title: 'Document approved', body: 'Your W-9 passed review.', tone: 'success' } }] },
    active_trips: [{ origin: 'Dallas, TX', destination: 'Atlanta, GA', miles: 781, rate: 2850, status: 'planned' }] },
  cc_pocket_compliance: { requirements: [], mandatory_ok: false },
  cc_pocket_trips: [
    { id: 't1', load_id: 'L1', status: 'planned', origin: 'Dallas, TX', destination: 'Atlanta, GA', rate: 2850, miles: 781, scheduled_pickup: soon, scheduled_delivery: new Date(Date.now() + 30 * 3600e3).toISOString(), pickup_mode: 'appointment', pickup_lat: 32.78, pickup_lng: -96.8, delivery_lat: 33.75, delivery_lng: -84.39 },
    { id: 't2', load_id: 'L2', status: 'in_transit', origin: 'Houston, TX', destination: 'Phoenix, AZ', rate: 3900, pickup_mode: 'fcfs', scheduled_pickup: new Date(Date.now() - 20 * 3600e3).toISOString(), started_at: new Date(Date.now() - 19.5 * 3600e3).toISOString(), scheduled_delivery: new Date(Date.now() + 9 * 3600e3).toISOString() },
    { id: 't3', load_id: 'L3', status: 'delivered', origin: 'Chicago, IL', destination: 'Nashville, TN', rate: 1400, pickup_mode: 'appointment', scheduled_pickup: '2026-11-28T14:00:00Z', started_at: '2026-11-28T15:20:00Z', scheduled_delivery: '2026-11-29T15:00:00Z', delivered_at: '2026-11-29T14:40:00Z' },
    { id: 't4', status: 'cancelled', origin: 'Denver, CO', destination: 'Salt Lake City, UT', rate: 1750, cancelled_by: 'broker', cancel_fault: 'carrier', cancel_reason: 'Carrier did not move toward pickup', cancel_evidence: { distance_mi: 212, moving: false, must_depart_by: '2026-11-26T09:00:00Z', hours_to_pickup: -2, eta_h: 4.1 }, scheduled_pickup: '2026-11-26T13:00:00Z' },
    { id: 't5', status: 'delivered', origin: 'Memphis, TN', destination: 'St. Louis, MO', rate: 980, delivered_at: '2026-11-20T18:00:00Z' },
    { id: 't6', status: 'invoiced', origin: 'Kansas City, MO', destination: 'Omaha, NE', rate: 760, delivered_at: '2026-11-15T18:00:00Z' },
  ],
  // ---- My Loads (mode "trips") ----
  carrier_my_dispatcher_bookings: [{ id: 'b1', status: 'pending_rc', trip_id: null, origin: 'Jacksonville, FL', destination: 'Savannah, GA', gross: 650, miles: 140, equipment: 'Box Truck', truck: 'T-202', pickup_at: '2026-12-05T16:00:00Z' }],
  cc_trip_pickup_status: { risk: 'at_risk', distance_mi: 120, eta_h: 2.5 },
  cc_pocket_trip_docs: { origin_full: '1200 Commerce St, Dallas, TX 75201', destination_full: '455 Peachtree Rd, Atlanta, GA 30303', pickup_number: 'PU-88213', delivery_number: null, appointment: 'Dec 4, 08:00', rate_con_executed: true, rate_con_ref: 'RC-1042', reference: 'REF-1042', broker_name: 'Summit Logistics',
    broker_packet: [{ label: 'Operating authority', status: 'verified' }, { label: 'Surety bond', status: 'verified' }, { label: 'Credit report', status: 'on file' }], payments_note: 'Pays in ~30 days.' },
  cc_load_stops: { count: 0, stops: [] },
  cc_trip_accessorials: [{ id: 'a1', kind: 'detention', amount: 180, note: 'Held 3 hours at dock', status: 'requested', broker_status: 'disputed', support_status: 'none', evidence: { calc: '180 min past free time × $60/hr' } }, { id: 'a2', kind: 'lumper', amount: 95, note: 'Receipt attached', status: 'approved', broker_status: 'approved', support_status: 'none' }],
  pay_my_transfers: [{ id: 'x1', kind: 'claim', ref_id: 'a2', status: 'sent', expected_by: '2026-12-10' }],
  cc_pocket_trip_pods: [{ file_name: 'POD-scan.pdf', created_at: '2026-11-29T15:00:00Z', status: 'rejected', review_note: 'Signature missing' }],
  cc_dispatch_sheet: { issued_by: 'LoadBoot Dispatch', agreed_rate: 2850, loaded_miles: 781, loaded_rpm: 3.65, deadhead_note: '38 mi', load_number: 'c43598ea-c782', pickup: { address: '1200 Commerce St, Dallas, TX', date: '2026-12-04', window: '08:00-12:00', appointment_required: true, reference: 'PU-88213' }, delivery: { address: '455 Peachtree Rd, Atlanta, GA', date: '2026-12-05', window: '09:00-15:00' },
    commodity: 'Packaged goods', weight: '42,000 lbs', equipment: 'Dry Van', driver: { name: 'Marcus Reed', phone: '+1 555 0100' }, truck_no: 'T-101', trailer_no: null, detention: { rate_per_hr: 60, free_hours: 2, how: 'GPS dwell' }, layover: 250, tonu: 250, lumper_process: 'Reimbursed with receipt',
    documents_to_collect: ['Signed BOL', 'Signed POD'], tracking_instructions: 'Keep tracking on until delivery.', pod_instructions: 'Upload the POD within 24h.', special_instructions: 'Check in at gate 3.', rate_confirmation_attached: true, rc_acknowledged: false },
  cc_my_rate_confirmation: { rc: { rate: 2850, origin: 'Dallas, TX', destination: 'Atlanta, GA', equipment: 'Dry Van', accessorials: { detention_per_hr: 60, tonu: 250 } }, acknowledged: false, note: 'This rate confirmation is locked at booking.' },
  cc_delivery_doc_pack: { packet_ready: false, required: { signed_pod: 'missing', bol: 'on file' }, conditional: { lumper_receipt: 'not needed' }, retention_note: 'Keep originals for 3 years.' },
  cc_pocket_trip_timeline: [{ from_status: 'planned', to_status: 'dispatched', note: 'GPS check-in at pickup', created_at: '2026-11-28T15:20:00Z' }, { kind: 'checkin', note: 'Driver is on the way', created_at: '2026-11-28T12:00:00Z' }],
  lb_contact_channel: { channel: 'both', same: true, one: { display: '+1 (815) 365-1168', tel: 'tel:+18153651168', url: 'https://wa.me/18153651168', label: 'Call or WhatsApp' }, whatsapp: { url: 'https://wa.me/18153651168', display: '+1 (815) 365-1168' } },
  cc_cancel_preview: { tier: 'late', penalty: true, hours_to_pickup: 5, message: 'Cancelling this close to pickup counts against your reliability score.' },
  cc_pocket_invoices: [{ fee: 120, status: 'sent' }, { fee: 85, status: 'paid' }, { fee: 140, status: 'paid' }, { fee: 60, status: 'paid' }],
  cc_pocket_announcements: [{ title: 'Holiday hours', body: 'Dispatch is open 24/7 through the holidays.', kind: 'info' }],
  cc_get_dispatch_prefs: { available: true },
  cc_pocket_notifications: [{ id: 'n1' }, { id: 'n2' }],
  cc_carrier_offers: [
    { id: 'of1', load_id: 'L9', status: 'sent', expiry_at: new Date(Date.now() + 47 * 60e3).toISOString(), broker: 'Summit Logistics', origin: 'Houston, TX', destination: 'Memphis, TN', pickup_date: day(1), pickup_time: '08:00', delivery_date: day(2), offered_rate: 2100, rpm: 3.6, miles: 583, equipment: 'Dry Van', commodity: 'Paper rolls', weight: '38,000 lbs', deadhead: 42, requirements: 'Straps x4', message: 'Can you cover this one tomorrow?', details: {} },
    { id: 'of2', load_id: 'L8', status: 'viewed', expiry_at: null, broker: null, origin: 'Austin, TX', destination: 'Tulsa, OK', pickup_date: day(2), offered_rate: 1500, miles: 450, equipment: 'Reefer', hazmat: true, details: { team_required: true } },
  ],
  // ---- Load Board (mode "loads") ----
  cc_my_capacity: { at_capacity: false, active_trips: 1, capacity: 2 },
  cc_my_truck_postings: [
    { id: 'p1', truck_id: 'tr1', origin_city: 'Dallas', origin_state: 'TX', created_at: '2026-12-01', radius: 200, origin: 'Dallas, TX', dest_pref: 'Atlanta, GA', from: day(0), to: day(2), equipment: ['Dry Van'], min_rpm: 2.5, status: 'active', is_live: true, is_fresh: false, matches: 3, unit_no: 'T-101', post_kind: 'empty' },
    { id: 'p2', origin: 'Memphis, TN', dest_pref: null, from: day(-3), to: day(-1), equipment: ['Reefer'], status: 'paused', is_live: false, is_fresh: false, matches: 0, post_kind: 'backhaul' },
  ],
  cc_truck_posting_matches: [{ load_id: 'L1', origin: 'Dallas, TX', destination: 'Atlanta, GA', rate: 2850, miles: 781, pickup_date: day(1), still_available: true, requested: false }],
  cc_my_onboarding_packet: { items: [] },
  cc_fleet_maintenance: [{ equipment: 'Dry Van' }],
  cc_account_health: { deductions: [] },
  cc_pocket_available_loads: [
    { id: 'LD', origin: 'Dallas, TX', destination: 'Memphis, TN', rate: 1650, rpm: 3.65, miles: 452, equipment: 'Dry Van', pickup_date: day(1), delivery_date: day(2), posted_at: new Date(Date.now() - 8 * 60e3).toISOString(), broker: 'Acme Logistics', dispatcher_post: { dispatcher_name: 'Sara Khan', board_label: 'DAT', expires_at: new Date(Date.now() + 45 * 60e3).toISOString(), note: 'Good reload out of Memphis' }, details: { broker_mc: '123456', below_min: true, below_min_reason: 'short deadhead, pays fast' } },
    { id: 'L1', origin: 'Dallas, TX', destination: 'Atlanta, GA', rate: 2850, rpm: 3.65, miles: 781, equipment: 'Dry Van', pickup_date: day(1), delivery_date: day(2), posted_at: new Date(Date.now() - 25 * 60e3).toISOString(), commodity: 'Packaged goods', weight: '42,000 lbs', deadhead: 38, requirements: 'Straps x4 · no double brokering', accessorials: { detention_per_hr: 60, detention_free_hours: 2, tonu: 250, layover_per_day: 250 }, details: { load_size: 'Full', pallets: 22, broker_pay: { eligible: true, median_days: 21, paid_n: 14, carriers_n: 6 } } },
    { id: 'L2', origin: 'Houston, TX', destination: 'Phoenix, AZ', rate: 3900, rpm: 3.31, miles: 1178, equipment: 'Reefer', pickup_date: day(2), delivery_date: day(4), posted_at: new Date(Date.now() - 5 * 3600e3).toISOString(), commodity: 'Frozen food', weight: '40,000 lbs', hazmat: true, direct_to_you: true, details: { team_required: true, temperature: -10, alt_equipment: ['Dry Van'], trailer_length_ft: 53, stops: [{ city: 'El Paso, TX' }] } },
    { id: 'L3', origin: 'Chicago, IL', destination: 'Nashville, TN', rate: 1400, miles: 470, equipment: 'Flatbed', pickup_date: day(-2), posted_at: new Date(Date.now() - 3 * 86400e3).toISOString(), details: { driver_assist_required: true, load_size: 'Partial' } },
  ],
  cc_load_detail: { load_id: 'L1', origin: 'Dallas, TX', destination: 'Atlanta, GA', rate: 2850, rpm: 3.65, miles: 781, equipment: 'Dry Van', deadhead: 38, posted_by: 'Verified broker', commodity: 'Packaged goods', weight: '42,000 lbs', pickup_date: day(1), delivery_date: day(2),
    terms: { scheduling: 'Appointment', pickup_window: '08:00-12:00', delivery_window: '09:00-15:00', reference: 'REF-1042', instructions: 'Check in at gate 3. No overnight parking.', tracking_note: 'Location tracking is on from booking until delivery.', accessorials: { detention_per_hr: 60, detention_free_hours: 2, tonu: 250 }, details: { load_size: 'Full', pallets: 22, cargo_value: 85000 } } },
  // ---- Post your truck (mode "post") ----
  cc_pocket_trucks: [
    { id: 'tr1', unit_no: 'T-101', equipment: 'Dry Van', vin: '1FUJGLDR5CLBP8834', status: 'active', domicile_city: 'Dallas', domicile_state: 'TX', domicile_zip: '75201', max_radius_miles: 200, min_rpm: 2.5, payload_lbs: 44000, pallet_positions: 26, liftgate: true, dock_high: true },
    { id: 'tr2', unit_no: 'T-202', equipment: 'Reefer', vin: null, status: 'active' },
  ],
  cc_pocket_truck_side_doors: { tr1: true },
  cc_pocket_drivers: [{ id: 'd1', name: 'Marcus Reed', status: 'active' }],
  cc_vin_coverage: { state: 'coi_vins_pending' },
  cc_my_availability_status: { has_truck: true, has_driver: true, live: 1, fresh: 0, paused: 1, hours_since_confirm: 26 },
  cc_post_truck: { id: 'p9', matches: 4 },
  cc_update_truck_posting_place: { matches: 2 },
  cc_my_rating: { avg: 4.8, count: 12 },
  cc_carrier_rateable_trips: [{ trip_id: 'r1', broker: 'Summit Logistics', origin: 'Dallas, TX', destination: 'Atlanta, GA' }],
};
const mode = process.argv[2] || 'auth';
const theme = process.argv[3] || 'off';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const page = await ctx.newPage();
const seen = new Set();
await page.route('**/*', async (route) => {
  const u = new URL(route.request().url());
  if (u.hostname === 'lb.test') {
    if (u.pathname === '/app/env-config.js') return route.fulfill({ contentType: 'text/javascript', body: `window.__LB_ENV={environment:'preview',supabaseUrl:'https://${REF}.supabase.co',supabaseAnonKey:'sb_publishable_x',projectId:'${REF}',buildId:'ref'};` });
    let p = path.join(ROOT, decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: mime[path.extname(p)] || 'application/octet-stream', body: fs.readFileSync(p) });
  }
  if (u.hostname.endsWith('supabase.co')) {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(user) });
    if (u.pathname.startsWith('/auth/v1/factors') ) return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
    const m = u.pathname.match(/\/rest\/v1\/rpc\/(.+)$/);
    if (m) { seen.add(m[1]); return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(m[1] in RPC ? RPC[m[1]] : null) }); }
    return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
  }
  if (u.hostname.includes('fonts.g')) return route.continue().catch(() => route.abort());
  return route.abort();
});
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 200)));
await page.addInitScript(({ key, session, mode, theme }) => {
  try { localStorage.setItem('lb_theme', theme); localStorage.setItem('lb_tour.carrier.v1', JSON.stringify({ done: true })); if (mode !== 'auth') localStorage.setItem(key, JSON.stringify(session)); } catch (_) {}
}, { key: 'lb-auth-preview-' + REF, session, mode, theme });
await page.goto('http://lb.test/app/carrier/' + (process.argv[4] || ''));
await page.waitForTimeout(3500);
globalThis.page = page;
const steps = (await import(process.env.STEPS || './steps.mjs')).default;
await steps(page, mode, theme);
console.log('rpcs:', [...seen].join(' '));
await browser.close();
