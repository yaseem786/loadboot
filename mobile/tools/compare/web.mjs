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
  carrier_coi_trailers: [{ vin: '1JJV532D8KL123456', kind: 'trailer', label: '2019 Great Dane Champion', used_by: null }, { vin: '3ALACWDT6KDK17344', kind: null, label: '2019 Freightliner M2', used_by: null }], // bl_disp_0725 truck form picker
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
  pay_my_transfers: [{ id: 'x1', kind: 'claim', ref_id: 'a2', status: 'sent', expected_by: day(4), direction: 'incoming', label: 'Lumper claim', amount: 95, counterparty: 'Summit Logistics', sent_at: new Date(Date.now() - 2 * 86400e3).toISOString(), payment_ref: 'ACH-77120', receipt_path: 'u9/receipt.pdf' }, { id: 'x2', kind: 'platform_fee', ref_id: 'i2', status: 'sent', direction: 'outgoing', label: 'LoadBoot fee LB-INV-1038', amount: 85, counterparty: 'LoadBoot', sent_at: new Date(Date.now() - 86400e3).toISOString() }, { id: 'x3', kind: 'freight', ref_id: 't6', status: 'received', direction: 'incoming', label: 'Freight Kansas City → Omaha', amount: 760, counterparty: 'Acme Logistics', sent_at: '2026-11-18T18:00:00Z', received_at: '2026-11-21T18:00:00Z' }],
  cc_pocket_trip_pods: [{ file_name: 'POD-scan.pdf', created_at: '2026-11-29T15:00:00Z', status: 'rejected', review_note: 'Signature missing' }],
  cc_dispatch_sheet: { issued_by: 'LoadBoot Dispatch', agreed_rate: 2850, loaded_miles: 781, loaded_rpm: 3.65, deadhead_note: '38 mi', load_number: 'c43598ea-c782', pickup: { address: '1200 Commerce St, Dallas, TX', date: '2026-12-04', window: '08:00-12:00', appointment_required: true, reference: 'PU-88213' }, delivery: { address: '455 Peachtree Rd, Atlanta, GA', date: '2026-12-05', window: '09:00-15:00' },
    commodity: 'Packaged goods', weight: '42,000 lbs', equipment: 'Dry Van', driver: { name: 'Marcus Reed', phone: '+1 555 0100' }, truck_no: 'T-101', trailer_no: null, detention: { rate_per_hr: 60, free_hours: 2, how: 'GPS dwell' }, layover: 250, tonu: 250, lumper_process: 'Reimbursed with receipt',
    documents_to_collect: ['Signed BOL', 'Signed POD'], tracking_instructions: 'Keep tracking on until delivery.', pod_instructions: 'Upload the POD within 24h.', special_instructions: 'Check in at gate 3.', rate_confirmation_attached: true, rc_acknowledged: false },
  cc_my_rate_confirmation: { rc: { rate: 2850, origin: 'Dallas, TX', destination: 'Atlanta, GA', equipment: 'Dry Van', accessorials: { detention_per_hr: 60, tonu: 250 } }, acknowledged: false, note: 'This rate confirmation is locked at booking.' },
  cc_delivery_doc_pack: { packet_ready: false, required: { signed_pod: 'missing', bol: 'on file' }, conditional: { lumper_receipt: 'not needed' }, retention_note: 'Keep originals for 3 years.' },
  cc_pocket_trip_timeline: [{ from_status: 'planned', to_status: 'dispatched', note: 'GPS check-in at pickup', created_at: '2026-11-28T15:20:00Z' }, { kind: 'checkin', note: 'Driver is on the way', created_at: '2026-11-28T12:00:00Z' }],
  lb_contact_channel: { channel: 'both', same: true, one: { display: '+1 (815) 365-1168', tel: 'tel:+18153651168', url: 'https://wa.me/18153651168', label: 'Call or WhatsApp' }, whatsapp: { url: 'https://wa.me/18153651168', display: '+1 (815) 365-1168' } },
  cc_cancel_preview: { tier: 'late', penalty: true, hours_to_pickup: 5, message: 'Cancelling this close to pickup counts against your reliability score.' },
  cc_pocket_invoices: [{ id: 'i1', invoice_no: 'LB-INV-1042', fee: 120, gross: 2400, status: 'sent', trip_id: 't3', created_at: new Date(Date.now() - 40 * 86400e3).toISOString(), due_at: day(-25), lane: 'Chicago, IL → Nashville, TN' }, { id: 'i2', invoice_no: 'LB-INV-1038', fee: 85, gross: 1700, status: 'paid', trip_id: 't5', created_at: '2026-11-20T18:00:00Z', paid_at: '2026-11-24T18:00:00Z' }, { id: 'i3', invoice_no: 'LB-INV-1031', fee: 140, gross: 2800, status: 'paid', created_at: '2026-11-12T18:00:00Z' }, { id: 'i4', invoice_no: 'LB-INV-1029', fee: 60, gross: 1200, status: 'paid', created_at: '2026-11-08T18:00:00Z' }, { id: 'i5', invoice_no: 'LB-INV-1020', fee: 49, gross: 980, status: 'draft', created_at: '2026-11-02T18:00:00Z' }],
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
  cc_fleet_maintenance: [{ id: 'tr1', unit_no: 'T-101', equipment: 'Dry Van', service_due: true, next_service_date: day(9) }, { id: 'tr2', unit_no: 'T-202', equipment: 'Reefer', inspection_due: true, inspection_exp: day(20) }],
  // ---- Fleet page (mode "fleetpage") ----
  cc_fleet_fmcsa_check: { safer_url: 'https://safer.fmcsa.dot.gov/query.asp?n=1234567', findings: [{ code: 'units_mismatch', level: 'warn', title: 'FMCSA lists 3 power units — you have 2 trucks here', detail: 'Your MCS-150 shows 3 power units. Brokers and insurers compare that number with the fleet on file.' }] },
  cc_pocket_fleet_alerts: [{ name: 'Marcus Reed', kind: 'medical card', days_left: 12, expires_on: day(12) }, { name: 'Dana Ortiz', kind: 'license', days_left: -4, expires_on: day(-4) }],
  carrier_fleet_plan: { kpis: { trucks: 2, busy: 1, planned: 1, idle_after_plan: 0, planned_revenue: 2850, deadhead_pct: 5, deadhead_miles: 38, loaded_miles: 781 },
    plan: [{ truck: 'T-101', equipment: 'Dry Van', from_city: 'Dallas, TX', lane: 'Dallas, TX → Atlanta, GA', rpm: 3.65, deadhead_mi: 38, lane_trips: 3, pickup_date: day(1), rate: 2850, miles: 781, load_id: 'L1', reload: { lane: 'Atlanta, GA → Memphis, TN', rate: 1400, rpm: 3.1, deadhead_mi: 12 } }] },
  carrier_fleet_optimization: { window_days: 90, trucks: [{ truck: 'T-101', trips: 14, miles: 9820, active_days: 41, revenue: 31250, rpm: 3.18 }, { truck: 'T-202', trips: 6, miles: 4100, active_days: 19, revenue: 12900, rpm: 3.15 }], top_lanes: [{ lane: 'Dallas, TX → Atlanta, GA', trips: 5, revenue: 14250, rpm: 3.65 }, { lane: 'Houston, TX → Phoenix, AZ', trips: 3, revenue: 11700, rpm: 3.31 }] },
  carrier_eld_status: [{ provider: 'samsara', status: 'active', has_api_token: true, org_name: 'Trucking Enterprise', last_ok_at: new Date(Date.now() - 4 * 60e3).toISOString() }],
  cc_truck_loading_profiles: [{ id: 'tr1', profile: { code: 'ground_capable', label: 'Loads from the ground', detail: 'Liftgate + pallet jack' } }, { id: 'tr2', profile: { code: 'unknown', label: 'Loading not set', ask: 'liftgate and dock height' } }],
  cc_pocket_truck_drivers: { tr1: 'd1' },
  cc_pocket_set_truck_driver: { driver_name: 'Dana Ortiz' },
  cc_my_services: { services: ['Liftgate', 'Team drivers'] },
  cc_fleet_service_list: [{ id: 's1', kind: 'oil_change', truck_unit: 'T-101', service_date: day(-20), cost: 320, vendor: 'Loves Truck Care', next_due_date: day(9), due_soon: true }, { id: 's2', kind: 'dot_inspection', truck_unit: 'T-202', service_date: day(-200), cost: 150, vendor: null, next_due_date: null }],
  cc_driver_org_settings: { require_android_app: true },
  cc_driver_access_list: [
    { id: 'd1', name: 'Marcus Reed', phone: '+1 555 0100', email: 'marcus@example.com', license_no: 'TX1234567', license_state: 'TX', last_unit: 'T-101', app_status: 'joined', online: true, user_id: 'u1', last_seen_at: new Date(Date.now() - 3 * 60e3).toISOString(), location_on: true, app_platform: 'android', installed_app: true, current_trip: { origin: 'Dallas, TX', destination: 'Atlanta, GA' }, perms: ['loads.view_board', 'loads.see_rates'], preset: 'book', docs_pending: 1 },
    { id: 'd2', name: 'Dana Ortiz', phone: '+1 555 0111', email: 'dana@example.com', license_no: 'OK998877', license_state: 'OK', license_exp: day(-4), app_status: 'invited', invite: { id: 'i2', token: 'tok2', email: 'dana@example.com', phone: '+1 555 0111', preset: 'driver', last_sent_at: new Date(Date.now() - 26 * 3600e3).toISOString(), expires_at: new Date(Date.now() + 12.5 * 86400e3).toISOString(), resend_count: 1 } },
    { id: 'd3', name: 'Lee Park', phone: '+1 555 0122', email: null, app_status: 'not_invited' },
    { id: 'd4', name: 'Rosa Diaz', phone: null, email: 'rosa@example.com', app_status: 'suspended', user_id: 'u4', perms: [], preset: 'driver', last_seen_at: new Date(Date.now() - 3 * 86400e3).toISOString() },
    { id: 'd5', name: 'Sam Carter', email: 'owner@truckingenterprise.com', app_status: 'not_invited' },
  ],
  cc_driver_permission_catalog: { catalog: [
    { grp: 'trip', key: 'trips.view_mine', kind: 'core', label: 'See my assigned loads', grp_why: 'This is why the driver is on the app. Always on.', available: true, grp_label: 'Trip work', description: 'Only trips assigned to this driver — never other drivers’ loads' },
    { grp: 'trip', key: 'trips.checkin', kind: 'core', label: 'GPS arrive / depart check-in', grp_why: null, available: true, grp_label: 'Trip work', description: 'Timestamps + location prove detention' },
    { grp: 'loads', key: 'loads.view_board', kind: 'optional', label: 'See the load board', grp_why: 'Whether the driver can find and book loads on their own.', available: true, grp_label: 'Loads', description: 'Browse loads for their truck (no booking)' },
    { grp: 'loads', key: 'loads.see_rates', kind: 'optional', label: 'See load rates & pay', grp_why: null, available: true, grp_label: 'Loads', description: 'Otherwise rates are hidden everywhere in the app' },
    { grp: 'loads', key: 'loads.request_book', kind: 'optional', label: 'Request / book loads for my truck', grp_why: null, available: true, grp_label: 'Loads', description: 'Booking still follows your dispatch rules and agreement' },
    { grp: 'fleet', key: 'fleet.view', kind: 'optional', label: 'See fleet list', grp_why: 'Trucks, trailers, maintenance — for a lead driver.', available: true, grp_label: 'Fleet & truck', description: 'Trucks and drivers (no editing)' },
    { grp: 'team', key: 'team.message', kind: 'optional', label: 'Message other drivers in the fleet', grp_why: 'Co-ordination with the other drivers.', available: false, grp_label: 'Team', description: 'Fleet chat — coming soon' },
  ], presets: [{ key: 'driver', label: 'Driver only', perms: [], description: 'Runs assigned loads. Default.' }, { key: 'book', label: 'Driver + book loads', perms: ['loads.view_board', 'loads.see_rates', 'loads.request_book'], description: 'Can find and request loads for their truck' }, { key: 'lead', label: 'Lead driver', perms: ['loads.view_board', 'loads.see_rates', 'loads.request_book', 'fleet.view'], description: 'Also manages trucks, availability, expenses' }] },
  cc_carrier_invite_driver: { link: 'https://loadboot.com/app/carrier/driver-invite.html?t=tok9', emailed: true, email: 'lee@example.com', preset: 'driver', perms: [] },
  cc_driver_docs_for_owner: [{ id: 'dd1', kind: 'cdl', status: 'pending', path: 'u1/cdl/cdl-front.jpg', file_name: 'cdl-front.jpg', expires_on: day(400), created_at: new Date(Date.now() - 2 * 3600e3).toISOString() }, { id: 'dd2', kind: 'medical', status: 'approved', path: 'u1/med/med.pdf', file_name: 'med.pdf', created_at: new Date(Date.now() - 9 * 86400e3).toISOString() }],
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
    { id: 'tr1', unit_no: 'T-101', equipment: 'Dry Van', vin: '1FUJGLDR5CLBP8834', trailer_vin: '1JJV532D8KL123456', status: 'active', domicile_city: 'Dallas', domicile_state: 'TX', domicile_zip: '75201', max_radius_miles: 200, min_rpm: 2.5, payload_lbs: 44000, pallet_positions: 26, liftgate: true, dock_high: true },
    { id: 'tr2', unit_no: 'T-202', equipment: 'Reefer', vin: null, status: 'active' },
  ],
  cc_pocket_truck_side_doors: { tr1: true },
  cc_pocket_drivers: [{ id: 'd1', name: 'Marcus Reed', status: 'active' }, { id: 'd2', name: 'Dana Ortiz', status: 'active' }],
  cc_vin_coverage: { state: 'coi_vins_pending' },
  cc_my_availability_status: { has_truck: true, has_driver: true, live: 1, fresh: 0, paused: 1, hours_since_confirm: 26 },
  cc_post_truck: { id: 'p9', matches: 4 },
  cc_update_truck_posting_place: { matches: 2 },
  // ---- Finance (mode "finance") ----
  cc_my_payment_profile: { factoring_noa: true, noa_status: 'verified', factoring_company: 'OTR Capital', factor_remit: { has_ach: true, account_title: 'OTR Capital LLC', bank_name: 'JPMorgan Chase', account_last4: '4821', remit_verified: true, remittance_email: 'payments@otrcapital.com' } },
  carrier_factoring_brokers: { factoring_on: true, factoring_company: 'OTR Capital', brokers: [{ org_id: 'b1', name: 'Summit Logistics', trips: 5, mode: 'factor' }, { org_id: 'b2', name: 'Acme Logistics', trips: 2, mode: 'direct' }] },
  cc_pocket_statement: { carrier: 'TRUCKING ENTERPRISE INC', invoices_total: 5, fees_outstanding: 120, fees_paid: 285, adjustments: 0, open_disputes: 1, settlements: [{ no: 'S-204', net: 2280, status: 'paid', gross: 2400, fees: 120, paid_at: '2026-11-24T18:00:00Z' }, { no: 'S-205', net: 1615, status: 'pending' }] },
  cc_carrier_earnings: { totals: { net: 4380, gross: 8450, costs: 4070, trip_count: 3, miles: 2429, rpm: 3.48, cpm: 1.68, net_per_mile: 1.8, net_per_hour: 71, margin_pct: 52 },
    trips: [{ net: 1520.5, trip: { id: 't3', origin: 'Chicago, IL', destination: 'Nashville, TN', delivered_at: '2026-11-29T14:40:00Z', miles_total: 470, status: 'delivered', started_at: '2026-11-28T15:20:00Z' }, revenue: { linehaul: 2400, gross: 2495, accessorials: [{ kind: 'lumper', amount: 95, status: 'approved' }], custom: [{ id: 'c1', label: 'Fuel bonus', amount: 40, category: 'bonus' }] }, costs: { total: 974.5, auto: [{ label: 'Fuel (470 mi ÷ 6.5 mpg × $3.85)', amount: 278.38 }, { label: 'Driver pay', amount: 305.5 }, { label: 'Dispatch fee 5%', amount: 120 }], custom: [{ id: 'c2', label: 'Scale ticket', amount: 13.5, category: 'scale' }] }, metrics: { health: 'good', margin_pct: 61, rpm: 5.31, cpm: 2.07, net_per_mile: 3.24, net_per_hour: 65, breakeven_rpm: 2.07 } },
      { net: -120, trip: { id: 't5', origin: 'Memphis, TN', destination: 'St. Louis, MO', delivered_at: '2026-11-20T18:00:00Z', miles_total: 284 }, revenue: { linehaul: 980, gross: 980, accessorials: [], custom: [] }, costs: { total: 1100, auto: [], custom: [] }, metrics: { health: 'risky', margin_pct: -12, rpm: 3.45 } }] },
  cc_get_cost_model: { truck_mpg: 6.5, fuel_price: 3.85, driver_pay_per_mile: 0.65 },
  cc_carrier_expenses: [{ category: 'fuel', amount: 1240.5 }, { category: 'tolls', amount: 88 }, { category: 'fuel', amount: 410 }],
  cc_payroll_list: { total: 3150, paid: 1900, unpaid: 1250, basis: 'entered by you', entries: [{ id: 'pr1', employee_name: 'Marcus Reed', role: 'Driver', pay_type: 'per_mile', amount: 1250, period_end: day(-2), paid: false }, { id: 'pr2', employee_name: 'Dana Ortiz', role: null, pay_type: 'salary', amount: 1900, period_end: day(-16), paid: true }] },
  cc_expense_list: { month: new Date().toISOString().slice(0, 7), total: 1738.5, by_category: { fuel: 1650.5, tolls: 88 }, rows: [{ id: 'e1', category: 'fuel', amount: 410, incurred_on: day(-1), note: 'Loves #221 Dallas' }, { id: 'e2', category: 'tolls', amount: 88, incurred_on: day(-3), note: null }, { id: 'e3', category: 'fuel', amount: 1240.5, incurred_on: day(-6), note: 'Fuel card import' }] },
  cc_ifta_summary: { total_miles: 6120, avg_mpg: 6.4, rows: [{ state: 'TX', miles: 3200, gallons: 500 }, { state: 'GA', miles: 1420, gallons: null }, { state: 'TN', miles: 1500, gallons: 230.5 }] },
  pay_due_items: { receivables: [{ kind: 'freight', ref_id: 't3', label: 'Freight Chicago → Nashville', amount: 2400, counterparty: 'Summit Logistics', due_since: new Date(Date.now() - 5 * 86400e3).toISOString(), memo: 'LB-T3' }, { kind: 'claim', ref_id: 'a9', label: 'Detention claim', amount: 180, counterparty: 'Acme Logistics', due_since: new Date(Date.now() - 86400e3).toISOString(), memo: 'LB-A9' }] },
  qbo_status: { connected: true, company: 'Trucking Enterprise Inc', synced: 42, paid_in_qbo: 9, last_sync_note: '3 invoices, 12 expenses' },
  carrier_accounting_export: { invoices: [{ date: '2026-11-20', invoice_no: 'LB-INV-1038', lane: 'Memphis → St. Louis', gross: 1700, fee: 85, net: 1615, status: 'paid', paid_date: '2026-11-24' }], expenses: [{ date: '2026-11-30', category: 'fuel', amount: 410, note: 'Loves' }], payments: [] },
  carrier_factoring_packet: { trip: { origin: 'Chicago, IL', destination: 'Nashville, TN' }, factor: { company: 'OTR Capital', noa_status: 'verified', remittance_email: 'payments@otrcapital.com', advance_pct: 95, terms_days_broker: 30 }, missing: ['Signed POD (upload it on the trip)'], invoice: { invoice_no: 'LB-INV-1042', gross: 2400 }, rate_confirmation: { submitted_at: '2026-11-27T10:00:00Z' }, documents: [{ kind: 'bol', file_name: 'BOL-1042.pdf', uploaded_at: '2026-11-28T16:00:00Z' }], gps_proof: { note: 'Pickup and delivery check-ins recorded by GPS.' }, how_to_fund: 'Email this bundle to your factor; they advance ~95% within 24 hours and collect from the broker.' },
  pay_fee_invoice_link: null,
  pay_instructions: { amount: 120, payee_bank: { instructions: 'LoadBoot LLC\nJPMorgan Chase\nAccount 7700123456\nRouting 021000021\nRULES\nUse the invoice number as the memo.\nOne transfer per invoice.' }, transfer: null },
  cc_carrier_pnl: { metrics: {}, revenue: {}, expenses: {}, by_trip: [] },
  cc_my_rating: { avg: 4.8, count: 12 },
  cc_carrier_rateable_trips: [{ trip_id: 'r1', broker: 'Summit Logistics', origin: 'Dallas, TX', destination: 'Atlanta, GA' }],
};
// ---- Documents (mode "docs"): every requirement state, and the documents table behind the tracker ----
const DOCS_REQS = { carrier: 'TRUCKING ENTERPRISE INC', mandatory_ok: false, requirements: [
  { name: 'Certificate of Insurance (COI)', doc_type: 'insurance', mandatory: true, status: 'rejected', note: null },
  { name: 'Operating authority (MC/DOT)', doc_type: 'authority', mandatory: true, status: 'valid', expiry_date: day(20) },
  { name: 'W-9', requirement_key: 'w9', doc_type: 'w9', mandatory: true, status: 'missing' },
  { name: 'Dispatch Service Agreement', doc_type: 'dispatch_agreement', mandatory: true, status: 'missing' },
  { name: 'Bank verification (voided check)', doc_type: 'bank_check', mandatory: true, status: 'valid' },
  { name: 'MCS-150 (biennial update)', requirement_key: 'mcs150', mandatory: false, status: 'missing' },
  { name: 'PHMSA Hazmat Registration', doc_type: 'hazmat_reg', mandatory: false, status: 'pending' },
] };
const DOCS_ROWS = [
  { id: 'dc1', type: 'insurance', file_name: 'COI-2026.pdf', file_path: 'u/insurance/1-a-COI-2026.pdf', status: 'rejected', created_at: '2026-11-30T15:10:00Z', reviewed_at: '2026-12-01T09:40:00Z', review_note: 'Certificate holder reads your own company. It must read LoadBoot LLC, 30 N Gould St, Ste N, Sheridan, WY 82801.' },
  { id: 'dc2', type: 'authority', file_name: 'MC-Certificate.pdf', file_path: 'u/authority/2-b-MC.pdf', status: 'approved', created_at: '2026-11-28T12:00:00Z', reviewed_at: '2026-11-29T10:00:00Z', review_note: null },
  { id: 'dc3', type: 'bank_check', file_name: 'voided-check.jpg', file_path: 'u/bank_check/3-c-v.jpg', status: 'approved', created_at: '2026-11-27T12:00:00Z', reviewed_at: '2026-11-27T18:00:00Z', review_note: null },
  { id: 'dc4', type: 'hazmat_reg', file_name: 'PHMSA-2026.pdf', file_path: 'u/hazmat_reg/4-d-p.pdf', status: 'pending', created_at: '2026-12-02T12:00:00Z', reviewed_at: null, review_note: null },
  { id: 'dc5', type: 'other', file_name: 'lease-agreement.pdf', file_path: 'u/other/5-e-l.pdf', status: 'pending', created_at: '2026-12-02T08:00:00Z', reviewed_at: null, review_note: null },
];
// ---- Onboarding (mode "onb"): a half-filled wizard, factoring on, hazmat on ----
const ONB_PROFILE = { company: 'TRUCKING ENTERPRISE INC', contact_name: 'Sam Carter', phone: '(214) 555-0142', mc: '1234567', dot: '3456789', home_base: 'Dallas, TX', radius_miles: 300, equipment_types: ['Dry Van', 'Reefer'], truck_count: '2', owner_drives: 'employed', hazmat: true, weekend_ok: null, factoring_status: 'yes', factoring_company: 'OTR Capital', contact_method: 'whatsapp', whatsapp: '+1 214 555 0142', legal_owner_name: 'Sam Carter' };
const ONB_PREFS = { available: true, min_rpm: 2.25, preferred_equipment: ['Dry Van', 'Reefer'], preferred_lanes: ['TX', 'Atlanta', 'Midwest'], max_deadhead_miles: 250, home_base: 'Dallas, TX', haul_types: ['regional'] };
const ONB_FMCSA = { carrier: { legalName: 'TRUCKING ENTERPRISE INC', dotNumber: '3456789', mcNumber: '1234567', authority: 'active', authorityVerified: true, carrierAuthority: true, brokerAuthority: true, safety_rating: 'Satisfactory', phone: '(214) 555-0142', physicalAddress: '4100 COMMERCE ST, DALLAS, TX 75226', powerUnits: 2, drivers: 2 } };
// ---- Account (mode "acct"): a fleet owner in review, bank pending, auto-pay off, a dispatcher suggestion waiting ----
const ACCT_PREFS = { available: true, min_rpm: 2.25, target_rpm: 2.9, cost_per_mile: 1.85, preferred_equipment: ['Dry Van', 'Reefer'], preferred_lanes: ['Texas', 'Atlanta', 'Midwest'], avoid_states: ['NY'], max_deadhead_miles: 250, home_base: 'Dallas, TX', haul_types: ['regional'], min_trip_miles: 150, max_trip_miles: 900, max_weight_lbs: 44000, min_notice_hours: 4, home_time: 'weekly', round_trip_pref: 'prefer', min_rpm_basis: 'loaded', dat_seat: 'yes', hazmat: false, team_drivers: false, weekend_ok: null, updated_at: '2026-11-28T12:00:00Z' };
const ACCT = {
  cc_pocket_overview: { carrier: 'TRUCKING ENTERPRISE INC', compliance_ok: false, org_id: 'o1', onboarding_stage: 'docs_review', trips_active: 1, week_net: 4380, address: '1200 Commerce St, Dallas, TX 75201', mc_number: '1234567', dot_number: '3456789' },
  cc_account_health: { score: 82, deductions: [] },
  cc_pocket_compliance: DOCS_REQS,
  cc_pocket_get_preferences: { load_offers: true, weekly_summaries: true, sms: false, marketing_email: false, product_announcements: true, unsubscribed_all: false },
  cc_my_payment_profile: { exists: true, bank_name: 'JPMorgan Chase', account_type: 'checking', account_last4: '4821', account_title: 'TRUCKING ENTERPRISE INC', verified: false },
  pay_autopay_status: { enabled: false },
  cc_my_trust_profile: { rating: null, rating_state: 'new', ratings_needed: 3 },
  cc_pocket_get_profile: { company: 'TRUCKING ENTERPRISE INC', contact_name: 'Sam Carter', phone: '(214) 555-0142', mc: '1234567', dot: '3456789', truck_count: '2', owner_drives: 'employed' },
  cc_get_dispatch_prefs: ACCT_PREFS,
  cc_pocket_field_sources: { rows: [{ tbl: 'prefs', field: 'min_rpm', role: 'dispatcher', by_name: 'Sara Khan', at: '2026-11-27T12:00:00Z' }] },
  cc_pocket_field_suggestions: { rows: [{ id: 7, tbl: 'prefs', field: 'max_deadhead_miles', status: 'pending', old_text: '250 mi', new_text: '300 mi', reason: 'More Dallas reloads inside 300', label: 'Max deadhead' }] },
  cc_my_avatar: null,
  cc_my_business: { entity_type: 'llc', business_address: '500 Main St, Dallas, TX 75202' },
  cc_set_my_business: { ok: true },
};
// ---- Settings (mode "sett", steps12.mjs) ----
const SETT = {
  cc_get_dispatch_prefs: { available: true, cost_per_mile: 1.85, min_rpm: 2.4, preferred_equipment: ['Dry Van'], preferred_lanes: ['TX-GA'], home_base: 'Dallas, TX', max_deadhead_miles: 250 },
  my_devices: [{ device_key: 'dev-this', label: 'Android · Chrome', last_seen: '2026-12-03T14:05:00Z' }, { device_key: 'dev-2', label: 'Computer · Chrome', last_seen: '2026-12-01T09:30:00Z' }],
  cc_my_referral: { code: 'TRUCK7K2', link: 'https://loadboot.com/r/TRUCK7K2', referrals: 3, accrued: 42.5, payable: 120, paid: 300, status: 'active' },
  my_account_deletion_status: { status: 'none' },
  cc_set_dispatch_prefs: { ok: true },
};
// ---- Ratings (mode "rate", steps13.mjs) — shapes copied from staging (carrier-owner@lb.test, 3 Dec 2026) + one strike/adjustment ----
const RATE = {
  cc_account_health: { org: 'cc000000-0000-0000-0000-000000000001', kind: 'carrier', tier: 'at_risk', grace: false, score: 85, window_days: 180, delivered_trips: 9,
    basis: 'Score = 100 minus itemized deductions across five weighted areas: Service reliability (35: delivery 15, pickup 10, cancellations 10), Communication & tracking (20), Compliance & documents (20), Conduct & policy (15), Financial conduct (10). Performance is a 180-day rolling window.',
    deductions: [
      { key: 'pickup', label: 'On-time pickup', basis: '7 of 8 appointment pickups arrived on time (from your GPS-verified Arrive check-ins)', improve: 'Tap "I am at the pickup" on the Live map when you arrive — it is your on-time proof AND your detention clock.', deducted: 2 },
      { key: 'tracking', label: 'Tracking coverage', basis: '5 of 9 delivered trips had live tracking / location updates', improve: 'Keep tracking on for every trip — enable location sharing or post status check-ins.', deducted: 5 },
      { key: 'exceptions', label: 'Open trip exceptions', basis: '3 unresolved exception(s) (detention, POD, issues)', improve: 'Resolve open exceptions with your dispatcher — clears the moment each one is closed.', deducted: 8 },
    ],
    groups: [
      { key: 'reliability', label: 'Service reliability', earned: 33, weight: 35, deducted: 2, items: [
        { key: 'ontime', label: 'On-time delivery', value: '100%', target: '>= 95%', basis: '6 of 6 scheduled appointment deliveries on time', improve: 'Deliver inside the scheduled window.', deducted: 0 },
        { key: 'pickup', label: 'On-time pickup', value: '88%', target: '>= 95%', basis: '7 of 8 appointment pickups arrived on time', improve: 'Tap "I am at the pickup" on the Live map when you arrive.', deducted: 2 },
        { key: 'cancels', label: 'Carrier cancellations', value: 0, target: '0', basis: '0 cancellation(s) in the last 180 days', improve: 'Only accept loads you can run.', deducted: 0 } ] },
      { key: 'communication', label: 'Communication & tracking', earned: 7, weight: 20, deducted: 13, items: [
        { key: 'tracking', label: 'Tracking coverage', value: '56%', target: '>= 90%', basis: '5 of 9 delivered trips had live tracking / location updates', improve: 'Keep tracking on for every trip.', deducted: 5 },
        { key: 'exceptions', label: 'Open trip exceptions', value: 3, target: '0', basis: '3 unresolved exception(s) (detention, POD, issues)', improve: 'Resolve open exceptions with your dispatcher.', deducted: 8 } ] },
      { key: 'compliance', label: 'Compliance & documents', earned: 20, weight: 20, deducted: 0, expiring_soon: 1, items: [
        { key: 'mandatory', label: 'Required documents', value: '10/10', target: 'all', basis: 'All required documents are verified and current', deducted: 0, state: 'review' } ] },
      { key: 'conduct', label: 'Conduct & policy', earned: 15, weight: 15, deducted: 0, items: [] },
      { key: 'financial', label: 'Financial conduct', earned: 10, weight: 10, deducted: 0, items: [] },
    ] },
  cc_my_rating: process.env.RATED ? { avg: 5.0, count: 4, rating_state: 'rated', ratings_needed: 0, reviews: [{ at: '2026-07-10T01:20:06Z', by: 'broker', stars: 5, comment: 'good' }], to_rate: 4, org_kind: 'carrier', histogram: { 5: 4 }, on_time_pct: 100, trips_completed: 9 }
    : { avg: null, count: 1, rating_state: 'new', ratings_needed: 2, reviews: [{ at: '2026-07-10T01:20:06Z', by: 'broker', stars: 1, comment: 'late to pickup' }], to_rate: 1, org_kind: 'carrier', histogram: { 1: 1 }, on_time_pct: 100, trips_completed: 9 },
  cc_my_trust_profile: process.env.RATED ? { exists: true, ref: '604F97', kind: 'carrier', rating: 5, rating_state: 'rated', verified: false, verified_label: 'Unverified', score_max: 100, trust_score: null, open_to_book: !process.env.NOTOPEN, top_carrier: !!process.env.RW, on_time_basis: 'last 8 delivered loads', deliveries: 11, on_time_pct: 75, docs_required: 10, docs_verified: 9, ratings_count: 4, tenure_months: 5, ratings_needed: 0 }
    : { exists: true, ref: '604F97', kind: 'carrier', rating: null, rating_state: 'new', verified: false, verified_label: 'Unverified', score_max: 100, trust_score: null, open_to_book: !process.env.NOTOPEN, top_carrier: !!process.env.RW, on_time_basis: 'last 8 delivered loads', deliveries: 11, on_time_pct: 75, docs_required: 10, docs_verified: 9, ratings_count: 1, tenure_months: 5, ratings_needed: 2 },
  cc_my_approved_partners: { kind: 'carrier', partners: [{ ref: '6E8766', kind: 'broker', deals: 3, rating: 5, rating_state: 'rated', verified: false, trust_score: 56 }] },
  cc_pocket_my_strikes: { strikes: [{ severity: 'violation', points: 5, at: '2026-11-20T10:00:00Z', expires: '2027-02-18T10:00:00Z', note: 'Late to appointment pickup without notice (load LB-2291).', resolved: false }],
    adjustments: [{ points: 3, factor: 'communication', at: '2026-11-25T10:00:00Z', expires: '2027-01-25T10:00:00Z', reason: 'Goodwill credit after the dispatcher confirmed the GPS outage.', fix: 'Keep tracking on for the next 5 loads.' }] },
};
// ---- Account Health (bl_health_0704): cc_my_account_health, shape copied from staging 15 Dec 2026. HB=risk shows the at-risk case ----
const AH_RISK = process.env.HB === 'risk';
RATE.cc_my_account_health = {
  org_id: 'cc000000-0000-0000-0000-000000000001', live: false, policy_version: 1, policy_status: 'published', effective_from: '2027-01-20', notice_from: '2026-12-21',
  rating: AH_RISK ? 120 : 270, band: AH_RISK ? 'at_risk' : 'healthy', level: AH_RISK ? 'cure' : 'warning',
  band_text: process.env.IDH ? 'New bookings are on hold until the item below is cleared. A hold costs no points.' : AH_RISK ? 'Act now. Submit a plan of action or fix the items below, or booking limits will start.' : 'Your account is in good standing. No risk to your booking.',
  headline: process.env.IDH ? 'Verification hold: The phone number on your FMCSA record changed. We confirm the change was made by you. It lifts once we confirm the change with you.' : 'Weakest metric: On-time pickup.',
  scale: { max: 1000, at_risk: 100, healthy: 200 },
  math: AH_RISK ? { start: 300, bonus: 45, clean_loads: 9, deducted: 225, critical: false } : { start: 300, bonus: 45, clean_loads: 9, deducted: 75, critical: false },
  forecast: { date: '2027-03-15T10:00:00Z', rating: AH_RISK ? 195 : 295, reason: 'POD uploaded late ages out' },
  next_deadline: { date: new Date(Date.now() + 5 * 864e5).toISOString(), what: 'Dispute window closes: Keep communication professional' },
  badges: process.env.RW ? ['top_carrier', 'protected'] : [], restriction: null,
  // bl_health_0715: rewards progress (shape from staging cc_my_account_health 15 Dec 2026). RW=1 = both earned + a Protected call window
  rewards: process.env.RW
    ? { live: false,
        top_carrier: { earned: true, paused: false, targets_met: 5, targets_graded: 5, targets_total: 5, loads_90d: 14, loads_needed: 10, loads_to_go: 0, band_ok: true, open_items: 0,
          perks: ['Top Carrier badge next to your name wherever brokers see your facts'] },
        protected: { earned: true, rating_needed: 400, rating_now: 465, days_window: 90, days_at_or_above: 88, days_needed: 80, days_below: 2, max_days_below: 10, open_high_items: 0, call_hours: 72, phone_verified: true, phone_on_file: '***-0142',
          call: { open: true, reached: true, called_at: new Date(Date.now() - 6 * 36e5).toISOString(), window_ends: new Date(Date.now() + 66 * 36e5).toISOString() },
          perks: ['A call from a person at LoadBoot before any booking limit, suspension or deactivation', '72 hours after that call to work it out with us first'],
          not_covered: ['Holds (compliance, verification) - they lift as soon as the cause is fixed', 'Zero-tolerance (Critical) items'] } }
    : { live: false,
        top_carrier: { earned: false, paused: false, targets_met: 2, targets_graded: 5, targets_total: 5, loads_90d: 3, loads_needed: 10, loads_to_go: 7, band_ok: true, open_items: 1,
          perks: ['Top Carrier badge next to your name wherever brokers see your facts'] },
        protected: { earned: false, rating_needed: 400, rating_now: 270, days_window: 90, days_at_or_above: 0, days_needed: 80, days_below: 3, max_days_below: 10, open_high_items: 0, call_hours: 72, call: null, phone_verified: false, phone_on_file: '***-0142',
          perks: ['A call from a person at LoadBoot before any booking limit, suspension or deactivation', '72 hours after that call to work it out with us first'],
          not_covered: ['Holds (compliance, verification) - they lift as soon as the cause is fixed', 'Zero-tolerance (Critical) items'] } },
  // IDH=1: a verification hold from the identity watch (bl_health_0713)
  holds: process.env.IDH ? [{ kind: 'verification', policy_key: 'hold_verification', title: 'Verification hold', detail: 'The phone number on your FMCSA record changed. We confirm the change was made by you', since: new Date().toISOString() }] : [],
  // bl_health_0713: the public FMCSA record panel (shape from staging cc_my_account_health 15 Dec 2026)
  fmcsa: { legal_name: 'TRUCKING ENTERPRISE INC', dba_name: null, dot: '1817085', mc: '692396', authority: 'active', registration: 'active', safety_rating: 'none',
    out_of_service: false, registered_since: '2008-10-02', power_units: 9, drivers: 10, phone: '(469) 555-0142', email: 'ops@truckingenterprise.com',
    address: '2100 N Stemmons Fwy, Dallas, TX, 75207', mcs150_date: '2026-03-10', checked_at: '2026-12-15T06:15:00Z', source: 'FMCSA public record (data.transportation.gov)',
    note: 'This is what FMCSA shows about your company. If something is wrong, update it with FMCSA (MCS-150). When your FMCSA phone, email or address changes, LoadBoot confirms the change with you before new bookings, to protect your account from identity theft.' },
  items: [
    ...(AH_RISK ? [{ id: 'v-high', kind: 'violation', title: 'Show up for every load you book', severity: 'high', points: 150, status: 'open', category: 'load_integrity', policy_key: 'no_show', trip_id: '7f3c2a10-0000-0000-0000-000000000000', created_at: '2026-12-12T15:00:00Z', expires_at: '2027-06-10T15:00:00Z', dispute_deadline: new Date(Date.now() + 4 * 864e5).toISOString(), can_dispute: true, points_paused: false, note: 'Truck did not arrive at the pickup; no call or message before the appointment.', education: 'If you cannot make a load, cancel it in the app at least 24 hours before pickup - that is free.', actions: [{ action: 'dispute', label: 'Dispute this', route: 'reinstate', violation_id: 'v-high' }, { action: 'poa', label: 'Plan of action', route: 'reinstate', violation_id: 'v-high' }] }] : []),
    { id: 'v-med', kind: 'violation', title: 'Keep communication professional', severity: 'medium', points: 75, status: 'open', category: 'professional_conduct', policy_key: 'abusive_communication', created_at: '2026-12-15T10:00:00Z', expires_at: '2027-06-13T10:00:00Z', dispute_deadline: new Date(Date.now() + 5 * 864e5).toISOString(), can_dispute: true, points_paused: false, note: 'Shouting and insults on a call with the shipper’s dock (load LB-2291).', education: 'Disagree in writing, calmly; LoadBoot staff will help settle it.', actions: [{ action: 'dispute', label: 'Dispute this', route: 'reinstate', violation_id: 'v-med' }].concat(AH_RISK ? [{ action: 'poa', label: 'Plan of action', route: 'reinstate', violation_id: 'v-med' }] : []) },
  ],
  metrics: [
    { key: 'on_time_pickup', label: 'On-time pickup', dir: 'min', value: 77.8, target: 95, floor: 85, state: 'red', numerator: 7, denominator: 9, explain: 'Appointment pickups where you checked in on time (15 min grace). First-come loads are not graded.' },
    { key: 'on_time_delivery', label: 'On-time delivery', dir: 'min', value: 75, target: 95, floor: 85, state: 'red', numerator: 6, denominator: 8, explain: 'Appointment deliveries completed on time (15 min grace).' },
    { key: 'tracking', label: 'Tracking', dir: 'min', value: 88.9, target: 90, floor: 50, state: 'amber', numerator: 8, denominator: 9, explain: 'Loads where live tracking started at least 2 hours before the pickup appointment and stayed on to delivery.' },
    { key: 'fall_off', label: 'Fall-off rate', dir: 'max', value: 0, target: 5, floor: 10, state: 'green', numerator: 0, denominator: 9, explain: 'Loads you cancelled after booking, plus no-shows, out of your last loads. Free: cancelling within 15 minutes of booking, or 24 hours or more before pickup.' },
    { key: 'defect_rate', label: 'Defect rate', dir: 'max', value: 0, target: 5, floor: 10, state: 'green', numerator: 0, denominator: 9, explain: 'Delivered loads with a staff-verified claim, or a 1-2 star rating with a reason from at least 2 different customers.' },
  ],
  window_loads: 9, min_loads: 5, window_size: 20,
  advisory: { stars: { avg: null, count: 1, needed: 2 }, pod_24h: { state: 'no_data' }, response_30m: { state: 'no_data' } },
  ladder: [
    { key: 'healthy', label: 'Healthy', text: 'Nothing limited.' },
    { key: 'heads_up', label: 'Heads-up', text: 'A metric is near its floor or the rating is under 250. No limits.' },
    { key: 'warning', label: 'Warning', text: 'A new item, a metric below its floor, or a rating under 200. 7 days to dispute.' },
    { key: 'cure', label: 'Cure period', text: 'Next 10 loads or 60 days to get the metric back to target.' },
    { key: 'restricted', label: 'Restricted', text: 'No high-value, hazmat or premium direct loads; at most 2 active loads. 7 days notice.' },
    { key: 'suspended', label: 'Suspended', text: 'No new bookings for at least 7 days and until a plan of action is accepted. Loads in transit finish and are paid.' },
    { key: 'deactivated', label: 'Deactivated', text: 'Account closed, always by a person. 30 days notice for performance; you can appeal for 90 days.' },
  ],
  documents: [
    { key: 'mc_authority', name: 'MC/DOT Operating Authority', status: 'valid', expiry: null, days_left: null },
    { key: 'insurance_coi', name: 'Certificate of Insurance (Auto Liability $1M)', status: 'valid', expiry: '2027-01-09', days_left: 25 },
    { key: 'cargo_insurance', name: 'Cargo Insurance', status: 'valid', expiry: '2027-08-01', days_left: 229 },
    { key: 'w9', name: 'W-9 Tax Form', status: 'valid', expiry: null, days_left: null },
    { key: 'dispatch_agreement', name: 'Dispatch Service Agreement', status: 'valid', expiry: null, days_left: null },
  ],
  reviews: [], history: [{ as_of: '2026-12-13', rating: 345, band: 'healthy' }, { as_of: '2026-12-14', rating: 345, band: 'healthy' }, { as_of: '2026-12-15', rating: AH_RISK ? 120 : 270, band: AH_RISK ? 'at_risk' : 'healthy' }],
  events: [{ at: '2026-12-15T10:00:00Z', title: 'Keep communication professional', severity: 'medium', status: 'open', reason: null }],
  policy: [
    { key: 'double_brokering', category: 'fraud_identity', title: 'No double brokering', description: 'Re-brokering, co-brokering or handing a load to another carrier without the broker’s written consent.', examples: 'Accepting a load and giving it to another MC.', severity: 'critical' },
    { key: 'cargo_theft', category: 'cargo_security', title: 'No cargo theft', description: 'Taking, diverting or selling freight.', severity: 'critical' },
    { key: 'violence_threats', category: 'safety_conduct', title: 'No violence or threats', description: 'Threats or violence toward anyone on a load.', severity: 'critical' },
    { key: 'no_show', category: 'load_integrity', title: 'Show up for every load you book', description: 'No-show with no notice: the truck never arrives.', severity: 'high' },
    { key: 'cargo_claim_high', category: 'cargo_claims', title: 'Deliver freight undamaged', description: 'A staff-verified cargo claim of $2,500 or more.', severity: 'high' },
    { key: 'abusive_communication', category: 'professional_conduct', title: 'Keep communication professional', description: 'Abusive, threatening or harassing messages or calls.', severity: 'medium' },
    { key: 'performance_target_missed', category: 'performance', title: 'Meet the performance targets', description: 'A metric below its floor at the weekly check.', severity: 'medium' },
    { key: 'pod_late', category: 'documents', title: 'Upload the POD on time', description: 'Proof of delivery not uploaded within 48 hours.', severity: 'low' },
  ],
  points: { low: 25, medium: 75, high: 150 }, age_out_days: { low: 90, medium: 180, high: 180, critical: 365 }, bands: { at_risk: 100, healthy: 200 }, start: 300, clean_load_bonus: 5,
  computed_at: '2026-12-15T19:00:00Z',
};
// ---- Reinstatement (mode "rein", steps14.mjs): paused for insurance, one earlier health answer + its thread ----
const REIN = {
  cc_pocket_overview: { carrier: 'TRUCKING ENTERPRISE INC', account_status: 'paused', pause_scope: 'booking', pause_reason: 'Insurance expired — COI no longer valid', poa_required: null, appeal_open: null, compliance_ok: false, onboarding_stage: 'approved', trips_active: 0 },
  cc_pocket_my_reinstatements: [
    { id: 'r1', kind: 'health_poa', status: 'approved', message: 'Driver left late; we now leave 2 hours early and check the route the night before.', created_at: '2026-11-20T20:50:32Z', decided_at: '2026-11-21T09:22:22Z', staff_note: null, attachments: [] },
  ],
  cc_pocket_poa_thread: [
    { at: '2026-11-20T20:08:53Z', who: 'staff', type: 'demand', factor: 'Service reliability', text: 'FROM: SAFETY TEAM\nMUST ANSWER: Root cause — what exactly happened and why · Corrective action already taken · Prevention plan\nDEADLINE: respond within 24 hours' },
    { at: '2026-11-20T20:50:32Z', who: 'you', type: 'answer', status: 'approved', text: 'Driver left late; we now leave 2 hours early and check the route the night before.', attachments: [{ file_name: 'route-plan.pdf', type: 'other' }] },
    { at: '2026-11-21T09:22:22Z', who: 'staff', type: 'accepted', text: 'Accepted ✓' },
  ],
};
// ---- Dispatcher (modes "disp" assigned + released, "dispw" approved and overdue; steps15.mjs) ----
const DISP_READY = [
  { key: 'trucks', why: 'Equipment, payload and dimensions decide which loads fit', done: true, link: 'fleet/add-truck', label: 'Post at least one truck', detail: '2 truck(s) on file', blocker: true },
  { key: 'driver', why: 'Brokers call the driver for check-calls and pickup', done: true, link: 'fleet', label: 'Add a driver to every truck', detail: 'Every truck has a driver', blocker: true },
  { key: 'availability', why: 'A dispatcher can only sell a truck they know is empty — where and when', done: false, link: 'dashboard/availability', label: "Post today's availability", detail: 'Unit T-101, Unit T-202 — not updated in 24 h', blocker: true },
  { key: 'authority', why: 'Brokers will not set you up without it', done: true, link: 'documents/authority', label: 'Operating authority (MC/DOT) on file', detail: 'Approved', blocker: true },
  { key: 'insurance', why: 'Every broker packet asks for it; VINs on the COI decide which trucks can run', done: true, link: 'documents/insurance', label: 'Certificate of insurance (COI)', detail: 'Approved', blocker: true },
  { key: 'w9', why: 'Needed for broker setup and payment', done: true, link: 'documents/w9', label: 'W-9', detail: 'Signed 6 Jul 2026', blocker: true },
  { key: 'agreement', why: 'Authorises your dispatcher to act as your agent', done: true, link: 'documents/agreement', label: 'Dispatch agreement signed', detail: 'Signed', blocker: true },
  { key: 'floor', why: 'Your dispatcher never books below this', done: true, link: 'account/dispatch', label: 'Rate floor ($/mi or minimum total)', detail: '$1.5/mi', blocker: false },
  { key: 'lanes', why: 'Keeps the truck loaded toward home, not away from it', done: true, link: 'account/dispatch', label: 'Home base + preferred lanes', detail: 'Dallas, TX', blocker: false },
  { key: 'hometime', why: 'So the last load of the week ends where you live', done: false, link: 'account/dispatch', label: 'Home-time rule', detail: 'Not set', blocker: false },
  { key: 'phone', why: 'Your dispatcher calls you before every booking', done: true, link: 'account/profile', label: 'Owner phone on your profile', detail: '8476031487', blocker: true },
];
const DISP_PROGRAM = { fee_pct: 5, whatsapp: '+18153651168', escalation_email: 'dispatch@loadboot.com', whatsapp_configured: true };
const DISP = {
  carrier_dispatcher_desk: {
    sla: { delay: null, overdue: false, assign_by: '2026-10-16T21:00:00Z', business_days: 3, business_days_left: 0 },
    org_id: 'cc000000-0000-0000-0000-000000000001', program: DISP_PROGRAM, readiness: DISP_READY,
    thread: { unread: 2, last_at: '2026-12-02T19:23:36Z' },
    contact: { phone: '+1 (815) 365-1168', phone_label: 'LoadBoot line · ext 214', email: 'ali.r@dispatch.loadboot.com', escalation_email: 'dispatch@loadboot.com' },
    assignment: { assignment_id: 'as-1', status: 'active', assigned_at: '2026-10-13T19:23:36Z', contact_released: true, contact_released_at: '2026-10-14T15:02:00Z',
      sop: { min_rate: 2.1, min_rate_note: 'loaded miles', home_time: 'Home every Friday night, Dallas TX', truck: 'Unit T-101, Unit T-202', scope: 'Dry van, 48 states except NE' },
      dispatcher: { name: 'Ali Raza', first_name: 'Ali', city: 'Lahore', country: 'Pakistan', us_hours: true, years_exp: 6, english_level: 'Fluent', id_verified: true, skills_test_passed: true, skills_test_pct: 86 } },
    onboarding: { stage: 'approved', note: null, decided_at: '2026-10-13T19:23:36Z', submitted_at: '2026-10-12T16:25:32Z' },
    performance: { loads_total: 14, loads_delivered: 12, gross_month: 18450, avg_rpm: 2.43, reply_minutes_median: 7 },
    calls: { count_30d: 23, minutes_30d: 96, recent: [
      { direction: 'outbound', who: 'TQL — Mark', kind: 'rate', at: '2026-12-02T16:10:00Z', outcome: 'booked $1,850', answered: true, duration_sec: 312 },
      { direction: 'inbound', who: 'Coyote Logistics', kind: 'check-call', at: '2026-12-02T13:40:00Z', status: 'completed', answered: true, duration_sec: 95 },
      { direction: 'outbound', who: 'Echo — Dana', at: '2026-12-01T21:05:00Z', status: 'no-answer', answered: false, duration_sec: 0 },
    ] },
    availability_gate: { chip: 'Waiting for availability · last posted 2 days ago', days: 7, mode: 'warn', warn: true, fresh: false, since: null, reason: 'dispatcher_only', trucks: 2, blocked: false, assigned: true, last_label: '2 days ago' },
  },
  dispatcher_thread_list: { role: 'carrier', status: 'active', participants: { staff: 'LoadBoot', carrier: 'TRUCKING ENTERPRISE INC', dispatcher: 'Ali Raza' }, messages: [
    { at: '2026-12-01T14:00:00Z', by: 'LoadBoot', id: 'm1', body: 'Assignment created. This thread is shared by the dispatcher, the carrier and LoadBoot staff. Nothing moves until LoadBoot approves the rate confirmation.', mine: null, role: 'system', reply_to: null },
    { at: '2026-12-01T14:05:00Z', by: 'Ali Raza', id: 'm2', body: 'Hi Sam — Ali here. Where is T-101 empty tomorrow, and what time?', mine: false, role: 'dispatcher', reply_to: null },
    { at: '2026-12-01T14:20:00Z', by: 'Sam Carter', id: 'm3', body: 'Dallas, TX after 9am. Call me before booking anything under $2.20.', mine: true, role: 'carrier', reply_to: { id: 'm2', by: 'Ali Raza', body: 'Hi Sam — Ali here. Where is T-101 empty tomorrow, and what time?', role: 'dispatcher' } },
    { at: '2026-12-02T16:12:00Z', by: 'Ali Raza', id: 'm4', body: 'Booked Dallas → Memphis, $1,850 (452 mi). RC is with LoadBoot for approval: https://loadboot.com/rc/8812', mine: false, role: 'dispatcher', reply_to: null },
    { at: '2026-12-02T16:13:00Z', by: 'Ali Raza', id: 'm5', body: 'Pickup 8:00 at the Walmart DC. Broker contact (214) 555-0199.', mine: false, role: 'dispatcher', reply_to: null },
  ] },
};
const DISPW = {
  carrier_dispatcher_desk: {
    sla: { delay: { reason: 'authority_new', note: 'Two dispatchers with new-MC broker lists free up on Monday.', eta_days: 2 }, overdue: true, assign_by: '2026-07-10T21:00:00Z', business_days: 3, business_days_left: 0 },
    org_id: 'cc000000-0000-0000-0000-000000000001', program: DISP_PROGRAM, readiness: DISP_READY, thread: null, contact: null, assignment: null, performance: null, calls: null,
    onboarding: { stage: 'approved', note: null, decided_at: '2026-07-08T02:22:08Z', submitted_at: '2026-07-07T16:25:32Z' },
    availability_gate: { chip: null, days: 7, mode: 'warn', warn: false, fresh: false, since: null, reason: 'dispatcher_only', trucks: 0, blocked: false, assigned: false, last_label: 'never' },
  },
};
// ---- My Profile (modes "prof" approved + FMCSA, "profn" no DOT yet; steps16.mjs) ----
const PROF = {
  cc_pocket_overview: { carrier: 'TRUCKING ENTERPRISE INC', compliance_ok: true, org_id: 'o1', onboarding_stage: 'approved', trips_active: 1 },
  cc_pocket_get_profile: { company: 'TRUCKING ENTERPRISE INC', contact_name: 'Sam Carter', mc: '1234567', dot: '3456789', equipment_types: ['Dry Van', 'Reefer'], factoring_status: 'no' },
  cc_get_dispatch_prefs: { ...ACCT_PREFS, equipment_detail: { unit: '2021 Freightliner Cascadia', payload_lbs: 44000, interior_length_in: 636, liftgate: false, dock_high: true, pallet_jack: 'unconfirmed — ask the owner', note: 'Driver prefers no NYC deliveries; team available on request for loads over 1,200 miles, otherwise solo.' } },
  cc_pocket_compliance: { requirements: [{ name: 'Certificate of Insurance (COI)', status: 'valid' }, { name: 'W-9', status: 'valid' }, { name: 'Dispatch Service Agreement', status: 'valid' }, { name: 'Operating authority (MC/DOT)', status: 'pending' }] },
  cc_my_payment_profile: { exists: true, bank_name: 'JPMorgan Chase', verified: true },
  cc_my_avatar: null,
};
const PROFN = {
  cc_pocket_overview: { carrier: 'NEW ROAD LLC', compliance_ok: false, org_id: 'o1', onboarding_stage: 'not_started', trips_active: 0 },
  cc_pocket_get_profile: { company: 'NEW ROAD LLC', dot: '', mc: '' },
  cc_get_dispatch_prefs: { available: true },
  cc_pocket_compliance: { requirements: [] },
  cc_my_payment_profile: { exists: false },
  cc_my_avatar: null,
};
const FMCSA_ROWS = {
  'az4n-8mr2': [{ dot_number: '3456789', legal_name: 'TRUCKING ENTERPRISE INC', status_code: 'A', classdef: 'AUTHORIZED FOR HIRE', phy_street: '1200 COMMERCE ST', phy_city: 'DALLAS', phy_state: 'TX', phy_zip: '75201', carrier_mailing_street: 'PO BOX 4410', carrier_mailing_city: 'DALLAS', carrier_mailing_state: 'TX', mcs150_mileage: '182000', mcs150_mileage_year: '2025', crgo_genfreight: 'X', crgo_coldfood: 'X', crgo_beverages: 'X', owntract: '2', trmtruck: '0', trptruck: '1', owntrail: '3', total_drivers: '3', total_cdl: '3', driver_inter_total: '3', total_intrastate_drivers: '0', power_units: '3', safety_rating: 'Satisfactory', recordable_crash_rate: '0.000' }],
  'qh9u-swkp': [{ name_company: 'PROGRESSIVE COUNTY MUTUAL', max_cov_amount: '1000', policy_no: 'PCM-88214', effective_date: '2026-03-01T00:00:00.000', mod_col_3: 'BIPD/Primary' }, { name_company: 'NORTHLAND INS', max_cov_amount: '100', policy_no: 'CG-1120', effective_date: '2026-03-01T00:00:00.000', mod_col_3: 'Cargo' }],
  'fx4q-ay7w': [{ inspection_id: '901', insp_date: '20261104', insp_level_id: '2', report_state: 'TX', viol_total: '0', oos_total: '0', vehicle_oos_total: '0', driver_oos_total: '0' }, { inspection_id: '902', insp_date: '20260918', insp_level_id: '1', report_state: 'OK', viol_total: '2', oos_total: '1', vehicle_oos_total: '1', driver_oos_total: '0' }, { inspection_id: '903', insp_date: '20260702', insp_level_id: '3', report_state: 'AR', viol_total: '1', oos_total: '0', vehicle_oos_total: '0', driver_oos_total: '0' }],
  'aayw-vxb3': [],
  'rbkj-cgst': [{ vin: '3AKJHHDR5MSMA1234', unit_type_desc: 'TRUCK TRACTOR', unit_make: 'FREIGHTLINER' }, { vin: '1UYVS2530LM123456', unit_type_desc: 'SEMI-TRAILER', unit_make: 'UTILITY' }],
  '876r-jsdb': [{ inspection_id: '902', part_no: '393', out_of_service_indicator: 'Y' }, { inspection_id: '902', part_no: '396', out_of_service_indicator: 'N' }, { inspection_id: '903', part_no: '395', out_of_service_indicator: 'N' }],
};
// Market Rates (2.15): staging's real answers for carrier-owner@lb.test on 3 Dec 2026 (national Dry Van).
const MKT = {"cc_lane_rate": {"rate": {"avg": 3.18, "low": 2.54, "high": 3.82, "flat_avg": null, "flat_low": null, "flat_high": null}, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "d_state": "", "history": [{"rpm": 2.1, "as_of": "2026-07-08"}, {"rpm": 3, "as_of": "2026-07-13"}, {"rpm": 3, "as_of": "2026-07-21"}, {"rpm": 3.03, "as_of": "2026-07-28"}, {"rpm": 2.95, "as_of": "2026-08-15"}, {"rpm": 2.95, "as_of": "2026-08-17"}, {"rpm": 2.97, "as_of": "2026-09-18"}], "o_state": "", "audience": "carrier", "sample_n": 0, "equipment": "Dry Van", "confidence": "LOW", "margin_pct": 15, "window_days": 30, "trend_pct_4wk": 7.1}, "get_public_market_rates": [{"low": 2.18, "high": 3.26, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Box Truck", "carrier_rpm": 2.72}, {"low": 2.93, "high": 4.39, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Conestoga", "carrier_rpm": 3.66}, {"low": 2.54, "high": 3.82, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Dry Van", "carrier_rpm": 3.18}, {"low": 2.85, "high": 4.27, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Flatbed", "carrier_rpm": 3.56}, {"low": 1.8, "high": 3.5, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Hotshot", "carrier_rpm": 2.55}, {"low": 1.8, "high": 3.5, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Power Only", "carrier_rpm": 2.72}, {"low": 3.01, "high": 4.51, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Reefer", "carrier_rpm": 3.76}, {"low": 2.89, "high": 4.33, "as_of": "2026-11-27", "source": "DAT national average spot rate incl. fuel, Nov 21–27, 2026, published Nov 30 — via TheTrucker.com", "equipment": "Step Deck", "carrier_rpm": 3.61}], "fuel_prices_get": [{"as_of": "2026-11-09", "diesel": 6.127, "region": "US average"}, {"as_of": "2026-11-09", "diesel": 7.897, "region": "California"}, {"as_of": "2026-11-09", "diesel": 6.412, "region": "Central Atlantic"}, {"as_of": "2026-11-09", "diesel": 5.92, "region": "East Coast"}, {"as_of": "2026-11-09", "diesel": 5.741, "region": "Gulf Coast"}, {"as_of": "2026-11-09", "diesel": 5.694, "region": "Lower Atlantic"}, {"as_of": "2026-11-09", "diesel": 6.201, "region": "Midwest"}, {"as_of": "2026-11-09", "diesel": 6.349, "region": "New England"}, {"as_of": "2026-11-09", "diesel": 6.206, "region": "Rocky Mountain"}, {"as_of": "2026-11-09", "diesel": 7.11, "region": "West Coast"}]};
// Support (2.16): trip issues shaped like staging's cc_pocket_my_exceptions for carrier-owner@lb.test (3 Dec 2026) + one TONU;
// staging has no tickets for that login, so the two tickets are made up to show the rows.
const SUP = {"cc_pocket_my_issues": [{"id": "t1", "subject": "Detention not applied on Dallas load", "ref": "LB-T-1042", "status": "open"}, {"id": "t2", "subject": "Settlement missing lumper receipt", "ref": "LB-T-1031", "status": "resolved"}], "cc_pocket_my_exceptions": [{"id": "30f710ec", "kind": "missed_appointment", "description": "Carrier late/no-show to pickup — broker cancelled; NO TONU.", "status": "open", "created_at": "2026-07-09T19:04:17Z", "origin": "Baltimore, MD", "destination": "Nashville, TN"}, {"id": "0a340480", "kind": "detention", "description": "AUTO: still at delivery 48 min past the 0-min free window (arrived 07-07 07:25). Measured from recorded arrival — no departure logged yet.", "status": "resolved", "created_at": "2026-07-07T08:14:17Z", "origin": "Chichawatni, Punjab", "destination": "Islamabad"}, {"id": "tonu1", "kind": "tonu", "description": "", "status": "open", "created_at": "2026-07-05T10:00:00Z", "origin": null, "destination": null}]};
// Safety (2.17): shapes of cc_my_trip_incidents / cc_emergency_contacts on staging (3 Dec 2026); the rows are made up.
const SAFE = {"cc_my_trip_incidents": [{"id": "i1", "trip_id": "t2", "itype": "breakdown", "need": "reschedule", "note": "Blown tire, on shoulder", "status": "reschedule_approved", "created_at": "2026-11-30T15:20:00Z", "resolution_note": "New delivery Dec 1 09:00"}, {"id": "i2", "trip_id": "t2", "itype": "unsafe_facility", "need": "help", "note": null, "status": "open", "created_at": "2026-12-02T21:05:00Z", "resolution_note": null}, {"id": "i3", "trip_id": "t3", "itype": "medical", "need": "both", "note": null, "status": "acknowledged", "created_at": "2026-11-28T10:00:00Z", "resolution_note": null}], "cc_emergency_contacts": [{"id": "c1", "name": "Aisha Reed", "relation": "Wife", "phone": "+1 555 0142"}, {"id": "c2", "name": "Shop — Big Rig Repair", "relation": null, "phone": "+1 555 0199"}], "cc_driver_emergency_contacts": [{"user_id": "u-d1", "driver": "Marcus Reed", "contacts": [{"id": "d1", "name": "Lena Reed", "relation": "Wife", "phone": "+1 555 0173"}, {"id": "d2", "name": "Tom Reed", "relation": "Brother", "phone": "+1 555 0174"}]}]};
// Alerts (2.18): rows shaped like staging's cc_pocket_notifications for carrier-owner@lb.test (3 Dec 2026: tracking.blackout
// repeats, trip.pickup_late, trip.delivered, rating.invite); the document / payout / onboarding rows are made up. Times are
// relative to now so Today / Yesterday / Earlier always show.
const ALERTS = (() => {
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const n = (id, key, tone, title, body, url, h, read, extra) => ({ id, channel: 'in_app', template_key: key, status: 'sent', read_at: read ? ago(h - 0.1) : null, created_at: ago(h), payload: { tone, title, body, url, ...(extra || {}) } });
  const blk = 'Dallas, TX → Atlanta, GA: live tracking is REQUIRED on the rate confirmation. A blackout risks your on-time score.';
  return { cc_pocket_notifications: [
    n('a1', 'trip.pickup_late', 'urgent', '🔴 You are LATE to pickup', 'Lahore (test point A) → Lahore (test point B)  Move now or report an emergency — the broker sees this.', '/app/carrier/#trips', 0.3),
    n('a2', 'tracking.blackout', 'warning', '🛰 Tracking dark for 68 d 23 h — turn GPS back on', blk, '/app/carrier/#trips', 1),
    n('a3', 'document.reviewed.rejected', 'action', '📄 Certificate of insurance needs a new copy', 'The COI you uploaded expired on Nov 30. Upload the renewed certificate to stay bookable.', '/app/carrier/#documents/insurance', 2, false, { subject: 'coi', cta: 'Upload new COI' }),
    n('a4', 'tracking.blackout', 'warning', '🛰 Tracking dark for 68 d 20 h — turn GPS back on', blk, '/app/carrier/#trips', 4),
    n('a5', 'tracking.blackout', 'warning', '🛰 Tracking dark for 68 d 17 h — turn GPS back on', blk, '/app/carrier/#trips', 7),
    n('a6', 'trip.delivered', 'success', '🏁 DELIVERED — great run!', 'Mian Channu, Punjab → Lahore, Punjab · GPS-verified delivery. Your invoice was created automatically.', '/app/carrier/#trips', 30),
    n('a7', 'rating.invite', 'info', '⭐ Rate this trip — how was the broker?', 'Mian Channu, Punjab → Lahore, Punjab · 10 seconds: tap the stars on your dashboard.', '/app/carrier/#dashboard', 30.2),
    n('a8', 'payout.sent', 'success', '💸 Payout sent — $2,450.00', 'Settlement for Dallas, TX → Atlanta, GA is on its way to your bank ending 4421.', '/app/carrier/#finance', 76, true),
    n('a9', 'onboarding.nudge', 'info', 'Finish your setup to start booking', 'Two steps left: W-9 and the carrier agreement.', '/app/carrier/#onboarding', 220, true),
  ] };
})();
// 2.19 driver mode: a driver of TRUCKING ENTERPRISE INC with every optional permission ("Full trust" + earnings,
// settlements, other drivers), two own documents, a month of earnings, one settlement, two trucks, two drivers.
const DRV = (() => {
  const perms = ['trips.view_mine', 'trips.checkin', 'trips.location_live', 'trips.pod_upload', 'trips.report_issue', 'trips.emergency', 'trips.confirm', 'trips.paperwork', 'alerts.mine', 'support.chat', 'profile.edit_own',
    'loads.view_board', 'loads.see_rates', 'fleet.view', 'docs.view_status', 'docs.upload_own', 'finance.view_earnings', 'finance.add_expenses', 'finance.view_settlements', 'team.view_drivers'];
  const cat = [['loads.view_board', 'See the load board'], ['loads.see_rates', 'See load rates & pay'], ['fleet.view', 'See fleet list'], ['docs.view_status', 'See carrier document status'], ['docs.upload_own', 'Upload my CDL & medical card'],
    ['finance.view_earnings', 'See my trip earnings'], ['finance.add_expenses', 'Add fuel, tolls, lumper receipts'], ['finance.view_settlements', 'See my settlement / pay stubs'], ['team.view_drivers', 'See other drivers’ names & status']];
  const ago = (d) => new Date(Date.now() - d * 86400e3).toISOString();
  return {
    cc_my_driver_context: { role: 'driver', perms, org_id: 'cc000000-0000-0000-0000-000000000001', carrier: 'TRUCKING ENTERPRISE INC', membership_status: 'active', carrier_verified: true, carrier_status: 'active', docs_pending: 1, require_android_app: false,
      catalog: { catalog: cat.map(([key, label]) => ({ key, label, kind: 'optional' })) },
      fleet_driver: { id: 'f1', name: 'Marcus Reed', email: 'driver@lb.test', phone: '+1 404 555 0184', license_no: 'GA9284471', license_state: 'GA', license_exp: '2027-08-12', medical_exp: '2027-01-24' } },
    cc_driver_my_docs: [
      { id: 'd1', kind: 'medical', path: 'u/driver-docs/medical-1.jpg', file_name: 'medical.jpg', expires_on: '2027-01-24', status: 'pending', note: null, created_at: ago(1) },
      { id: 'd2', kind: 'cdl', path: 'u/driver-docs/cdl-1.pdf', file_name: 'cdl.pdf', expires_on: '2027-08-12', status: 'rejected', note: 'Back side missing', created_at: ago(6) },
    ],
    cc_driver_my_earnings: { days: 30, rates_visible: true, trips: 3, delivered: 2, miles: 2140, gross: 6850, note: 'x', rows: [
      { id: 't1', origin: 'Dallas, TX', destination: 'Atlanta, GA', status: 'in_transit', miles: 781, delivered_at: null, rate: 2450 },
      { id: 't2', origin: 'Memphis, TN', destination: 'Chicago, IL', status: 'delivered', miles: 532, delivered_at: ago(4), rate: 1900 },
      { id: 't3', origin: 'Houston, TX', destination: 'Nashville, TN', status: 'paid', miles: 827, delivered_at: ago(12), rate: 2500 },
    ] },
    cc_driver_my_settlements: { matched_on: 'employee_name', rows: [{ id: 's1', period_start: '2026-11-16', period_end: '2026-11-30', pay_type: 'per mile', amount: 1840, paid: true, paid_at: ago(3) }] },
    cc_pocket_trucks: [{ id: 'k1', unit_no: 'T-101', equipment: 'Dry Van', plate: 'TX 8KD-221', next_service_date: '2026-12-20' }, { id: 'k2', unit_no: 'T-202', equipment: 'Reefer', plate: 'GA RTX-904', next_service_date: null }],
    cc_pocket_drivers: [{ id: 'f1', name: 'Marcus Reed', phone: '+1 404 555 0184' }, { id: 'f2', name: 'Dana Ortiz', phone: '+1 214 555 0119' }],
    cc_pocket_compliance: { carrier: 'TRUCKING ENTERPRISE INC', mandatory_ok: false, requirements: [
      { name: 'Certificate of Insurance', doc_type: 'insurance', status: 'valid' }, { name: 'Operating Authority (MC)', doc_type: 'authority', status: 'valid' },
      { name: 'W-9', doc_type: 'w9', status: 'pending' }, { name: 'Signed Agreement', doc_type: 'agreement', status: 'missing' }, { name: 'Bank verification', doc_type: 'bank_check', status: 'expired' } ] },
  };
})();
// Dispatcher WORKSPACE (mode "agws", steps-agws.mjs): a signed-in, active dispatcher (Dana Reyes) with two assigned
// carriers. Every answer the Agent Portal boot, its two locks and each workspace tab read. All names, MC/DOT numbers,
// phones and e-mails are made up (555 numbers, .example / .test domains).
const AGWS = (() => {
  const H = (h) => new Date(Date.now() + h * 3600e3).toISOString();
  const D = (d) => H(d * 24).slice(0, 10);
  const ORG1 = 'c1000000-0000-0000-0000-000000000001', ORG2 = 'c2000000-0000-0000-0000-000000000002';
  const avail = (o) => ({ status: 'empty', empty_location: null, empty_zip: null, empty_at: null, must_be_home_by: null, home_location: null, hos_drive_left_h: null, hos_note: null,
    driver_name: null, driver_phone: null, overnight_weekdays: true, overnight_weekends: false, note: null, updated_at: H(-2), updated_by_role: 'carrier', ...o });
  const truck = (o) => ({ trailer_len_ft: 53, make: 'Freightliner', model: 'Cascadia', year: 2021, payload_lbs: 44000, gvwr: 80000, pallet_positions: 26, cargo_len_in: 630, cargo_width_in: 100,
    cargo_height_in: 108, deck_height_in: 48, dock_high: true, liftgate: false, liftgate_cap_lbs: null, has_straps: true, has_load_bars: true, has_etrack: true, has_blankets: false, has_chains: false,
    has_tarps: false, has_ramp: false, has_pallet_jack: false, hazmat_placarded: false, team_driven: false, temp_control: false, min_rpm: 2.4, effective_min_rpm: 2.4, max_radius_miles: 600,
    home_time: 'weekends', inspection_exp: '2027-04-30', capacity_note: null, spec_note: 'Air-ride suspension', ...o });
  const C1 = { name: 'IRONHIDE FREIGHT LLC', mc: '000123', dot: '0000456', contact_name: 'Morgan Hale', phone: '+1 (312) 555-0118', whatsapp: '+1 (312) 555-0118', email: 'ops@ironhide-freight.example',
    home_base: 'Joliet, IL', min_rpm: 2.4, max_deadhead: 120, avoid_states: ['NY', 'NJ'], weekend_ok: true, factoring_company: 'Lakeside Factoring (demo)', factoring_status: 'NOA on file', broker_visible: true };
  const C2 = { name: 'BLUEGATE HAULING LLC', mc: '000124', dot: '0000457', contact_name: 'Riley Brooks', phone: '+1 (404) 555-0127', whatsapp: '+1 (404) 555-0127', email: 'dispatch@bluegate-hauling.example',
    home_base: 'Atlanta, GA', min_rpm: 2.6, max_deadhead: 150, avoid_states: [], weekend_ok: false, factoring_company: null, factoring_status: null, broker_visible: true };
  const T1 = truck({ id: 'trk-1', unit_no: '214', equipment: 'Dry Van', trailer_type: '53 ft dry van', domicile_city: 'Joliet', domicile_state: 'IL', domicile_zip: '60431', last_gps: { lat: 39.96, lng: -82.99, at: H(-0.3) },
    availability: avail({ status: 'empty', empty_location: 'Columbus, OH', empty_zip: '43215', empty_at: H(14), must_be_home_by: H(40), home_location: 'Joliet, IL', hos_drive_left_h: 9.5, driver_name: 'Alex Turner', driver_phone: '+1 (312) 555-0131', note: 'Prefers a morning pickup' }) });
  const T2 = truck({ id: 'trk-2', unit_no: '215', equipment: 'Reefer', trailer_type: '53 ft reefer', temp_control: true, year: 2022, make: 'Volvo', model: 'VNL 760', domicile_city: 'Joliet', domicile_state: 'IL', domicile_zip: '60431', last_gps: { lat: 36.16, lng: -86.78, at: H(-1) },
    availability: avail({ status: 'loaded', empty_location: 'Atlanta, GA', empty_zip: '30303', empty_at: H(10), hos_drive_left_h: 6, driver_name: 'Jordan Lee', driver_phone: '+1 (312) 555-0132', updated_by_role: 'eld' }) });
  const T3 = truck({ id: 'trk-3', unit_no: 'BG-7', equipment: 'Flatbed', trailer_type: '48 ft flatbed', trailer_len_ft: 48, dock_high: false, has_chains: true, has_tarps: true, has_straps: true, has_load_bars: false, has_etrack: false,
    make: 'Peterbilt', model: '579', year: 2020, payload_lbs: 46000, pallet_positions: null, min_rpm: 2.6, effective_min_rpm: 2.6, home_time: 'weekly', domicile_city: 'Atlanta', domicile_state: 'GA', domicile_zip: '30303', last_gps: null,
    availability: avail({ status: 'empty', empty_location: 'Atlanta, GA', empty_zip: '30303', empty_at: H(-3), home_location: 'Atlanta, GA', hos_drive_left_h: 11, driver_name: 'Casey Morgan', driver_phone: '+1 (404) 555-0141', updated_at: H(-30) }) });
  const drv = (id, name, phone, st, o) => ({ id, name, phone, email: name.split(' ')[0].toLowerCase() + '@example.test', status: 'active', app_installed: true, location_on: true, driving: false, last_seen_at: H(-0.5), license_state: st, license_exp: '2028-03-31', medical_exp: '2027-06-30', ...o });
  const doc = (id, type, file, d) => ({ id, type, file_name: file, file_path: 'demo/agws/' + file, created_at: H(-24 * d) });
  const A1 = { id: 'asg-1', status: 'active', carrier_org_id: ORG1, carrier: C1, ack_state: 'confirmed', carrier_ack_at: H(-200), intro_call_at: H(-190), intro_last: { result: 'connected', at: H(-190), tries: 1 },
    unread: 2, last_message: { role: 'carrier', body: 'Unit 214 is empty in Columbus tomorrow 8 AM.', at: H(-1) }, flagged_at: null, flag_stats: null,
    availability: { assigned: true, fresh: true, last_label: 'today 7:10 AM', trucks: 2, blocked: false },
    sop: { scope_value: 'Midwest + Southeast', lanes: 'IL ↔ OH, IL ↔ GA', min_rate: 2.4, min_rate_note: 'all-in, loaded miles', equipment: '53 ft dry van, 53 ft reefer', home_time: 'Home every weekend', rules: 'No NYC, no touch freight' },
    prefs: { min_rpm: 2.4, min_rpm_basis: 'loaded', target_rpm: 2.9, cost_per_mile: 1.75, preferred_equipment: ['Dry Van', 'Reefer'], haul_types: ['regional'], home_base: 'Joliet, IL', operating_radius_miles: 600, max_deadhead_miles: 120,
      preferred_lanes: ['IL → OH', 'IL → GA'], avoid_states: ['NY', 'NJ'], home_time: 'weekends', round_trip_pref: 'prefer', weekend_ok: true, min_notice_hours: 12, min_trip_miles: 250, max_trip_miles: 900,
      max_weight_lbs: 44000, load_size: 'full', hazmat: false, team_drivers: false, services: ['Drop & hook'], facility_likes: ['Drop yards'], facility_dislikes: ['Grocery DCs'] },
    drivers: [drv('drv-1', 'Alex Turner', '+1 (312) 555-0131', 'IL'), drv('drv-2', 'Jordan Lee', '+1 (312) 555-0132', 'IL', { driving: true })],
    trucks: [T1, T2],
    documents: [doc('doc-1', 'authority', 'ironhide-mc-authority.pdf', 40), doc('doc-2', 'insurance', 'ironhide-coi-2026.pdf', 20), doc('doc-3', 'w9', 'ironhide-w9.pdf', 40)] };
  const A2 = { id: 'asg-2', status: 'active', carrier_org_id: ORG2, carrier: C2, ack_state: 'pending', carrier_ack_at: null, intro_call_at: null, intro_last: { result: 'voicemail', at: H(-20), tries: 2 },
    unread: 0, last_message: { role: 'dispatcher', body: 'Hi Riley, Dana here — I will be dispatching BG-7.', at: H(-20) }, flagged_at: null, flag_stats: null,
    availability: { assigned: true, fresh: false, last_label: 'yesterday', trucks: 1, blocked: false },
    sop: { scope_value: 'Southeast', lanes: 'GA → NC, GA → FL', min_rate: 2.6, min_rate_note: null, equipment: '48 ft flatbed', home_time: 'Home weekly', rules: 'Tarped loads only with 24 h notice' },
    prefs: { min_rpm: 2.6, target_rpm: 3.1, preferred_equipment: ['Flatbed'], haul_types: ['regional', 'local'], home_base: 'Atlanta, GA', operating_radius_miles: 450, max_deadhead_miles: 150, preferred_lanes: ['GA → NC'],
      avoid_states: [], home_time: 'weekly', round_trip_pref: 'any', weekend_ok: false, min_notice_hours: 24, max_weight_lbs: 46000, load_size: 'both', hazmat: false, team_drivers: false },
    drivers: [drv('drv-3', 'Casey Morgan', '+1 (404) 555-0141', 'GA', { app_installed: false, location_on: false, last_seen_at: null })],
    trucks: [T3],
    documents: [doc('doc-4', 'authority', 'bluegate-mc-authority.pdf', 15), doc('doc-5', 'insurance', 'bluegate-coi-2026.pdf', 15)] };
  const bk = (o) => ({ broker_rep: 'Jamie Cole', broker_phone: '+1 (312) 555-0170', broker_email: 'loads@northline.example', broker: 'NORTHLINE LOGISTICS', broker_mc: '000555', rc_number: null, rc_doc_name: null, rc_doc_path: null,
    deadhead: 15, commodity: 'Packaged goods', weight_lbs: 38000, notes: null, stops: null, source: 'board', below_min: false, carrier_ack: null, decision_note: null, approved_at: null, rc_received_at: null,
    trip_id: null, trip_status: null, pod_count: 0, created_at: H(-30), updated_at: H(-6), last_event_at: H(-6), ...o });
  const BOOKINGS = [
    bk({ id: 'bk-1', carrier_org_id: ORG2, truck_id: 'trk-3', status: 'pending_rc', origin: 'Atlanta, GA', destination: 'Charlotte, NC', pickup_at: H(20), delivery_at: H(30), gross: 1250, miles: 245, equipment: 'Flatbed',
      commodity: 'Steel coils', weight_lbs: 42000, broker: 'SUMMIT RIDGE BROKERAGE', broker_mc: '000777', broker_rep: 'Taylor Price', broker_phone: '+1 (404) 555-0190', broker_email: 'covered@summitridge.example', source: 'call', created_at: H(-3), updated_at: H(-3), last_event_at: H(-3) }),
    bk({ id: 'bk-2', carrier_org_id: ORG1, truck_id: 'trk-1', status: 'approved', origin: 'Columbus, OH', destination: 'Joliet, IL', pickup_at: H(16), delivery_at: H(28), gross: 1480, miles: 355, equipment: 'Dry Van',
      rc_number: 'RC-10442', rc_doc_name: 'rc-10442.pdf', rc_doc_path: 'demo/agws/rc-10442.pdf', rc_received_at: H(-5), approved_at: H(-4), carrier_ack: 'Carrier confirmed the load', decision_note: 'Approved — on lane, above floor' }),
    bk({ id: 'bk-3', carrier_org_id: ORG1, truck_id: 'trk-2', status: 'picked_up', origin: 'Joliet, IL', destination: 'Atlanta, GA', pickup_at: H(-14), delivery_at: H(10), gross: 2350, miles: 715, equipment: 'Reefer',
      commodity: 'Frozen food (-10°F)', weight_lbs: 40000, rc_number: 'RC-10431', rc_doc_name: 'rc-10431.pdf', rc_doc_path: 'demo/agws/rc-10431.pdf', rc_received_at: H(-30), approved_at: H(-29),
      trip_id: 'trip-3', trip_status: 'in_transit', last_event_at: H(-5), updated_at: H(-5),
      stops: [{ kind: 'pickup', location: 'Joliet, IL', at: H(-14) }, { kind: 'delivery', location: 'Nashville, TN', at: H(-2), note: 'Partial drop' }, { kind: 'delivery', location: 'Atlanta, GA', at: H(10) }] }),
    bk({ id: 'bk-4', carrier_org_id: ORG1, truck_id: 'trk-1', status: 'delivered', origin: 'Joliet, IL', destination: 'Columbus, OH', pickup_at: H(-40), delivery_at: H(-26), gross: 1850, miles: 360, equipment: 'Dry Van',
      rc_number: 'RC-10398', rc_doc_name: 'rc-10398.pdf', rc_doc_path: 'demo/agws/rc-10398.pdf', rc_received_at: H(-60), approved_at: H(-59), trip_id: 'trip-4', trip_status: 'delivered', pod_count: 1, created_at: H(-62), updated_at: H(-25), last_event_at: H(-25) }),
  ];
  const BROKERS = [
    { id: 'br-1', broker: 'NORTHLINE LOGISTICS', mc: '000555', rep: 'Jamie Cole', phone: '+1 (312) 555-0170', email: 'loads@northline.example', lanes: 'IL → OH, IL → GA', equipment: 'Dry Van, Reefer', rating: 4,
      new_authority_ok: true, last_outcome: 'booked', last_contact_at: H(-26), note: 'Quick pay in 7 days with factoring', bookings: 3, gross: 5680 },
    { id: 'br-2', broker: 'SUMMIT RIDGE BROKERAGE', mc: '000777', rep: 'Taylor Price', phone: '+1 (404) 555-0190', email: 'covered@summitridge.example', lanes: 'GA → NC', equipment: 'Flatbed', rating: 3,
      new_authority_ok: false, last_outcome: 'rate too low', last_contact_at: H(-3), note: null, bookings: 1, gross: 1250 },
  ];
  const FEED = {
    now: new Date().toISOString(),
    profile: { id: 'dp-1', full_name: 'Dana Reyes', status: 'active', phone: '+1 (312) 555-0142', commission_pct: 5, currency: 'USD', trial_start: null, trial_end: null, base_salary: null },
    kpi: { active: 2, awaiting_rc: 1, awaiting_approval: 0, approved: 1, gross_7d: 5680, avg_rpm: 2.84 },
    commission: { pending: 92.5, approved: 74, paid: 62.5, rows: [
      { id: 'cm-1', booking_id: 'bk-4', lane: 'Joliet, IL → Columbus, OH', broker: 'NORTHLINE LOGISTICS', gross: 1850, pct: 5, amount: 92.5, status: 'draft', note: 'Counts once the carrier is paid', created_at: H(-25) },
      { id: 'cm-2', booking_id: 'bk-0', lane: 'Joliet, IL → Indianapolis, IN', broker: 'NORTHLINE LOGISTICS', gross: 1480, pct: 5, amount: 74, status: 'approved', note: null, created_at: H(-120) },
      { id: 'cm-3', booking_id: 'bk-00', lane: 'Atlanta, GA → Savannah, GA', broker: 'SUMMIT RIDGE BROKERAGE', gross: 1250, pct: 5, amount: 62.5, status: 'paid', note: null, created_at: H(-300), paid_at: H(-200),
        paid_amount: 17400, paid_currency: 'PKR', fx_rate: 278.4, payout_ref: 'PO-000317' } ] },
    rules: { text: '1. Every rate confirmation goes to LoadBoot first.\n2. Log a check call every 4 hours while a load moves.\n3. After the intro call, call the carrier only when it is urgent.',
      intro_script: 'Hi, this is Dana with LoadBoot — I will be booking your trucks; please post availability in the portal every morning.', call_rule_mode: 'warn', availability_gate_mode: 'warn' },
    assignments: [A1, A2],
    bookings: BOOKINGS,
    brokers: BROKERS,
  };
  const STATUS = { profile: { id: 'dp-1', status: 'active', full_name: 'Dana Reyes', phone: '+1 (312) 555-0142', country: 'Pakistan', city: 'Lahore', english_level: 'fluent', years_exp: 3,
    load_boards: ['DAT'], refs: [], reapply_count: 0, reject_reasons: null, review_note: null, portal_hold_at: null, portal_hold_reason: null, currency: 'USD', base_salary: null, per_truck: null,
    skills: { id_doc: 'demo/agws/id.jpg', id_name: 'id.jpg', id_uploaded_at: H(-24 * 30), cv_doc: 'demo/agws/cv.pdf', cv_name: 'cv.pdf', sourcing_channels: ['DAT (own login)'], availability_hours: '40+', us_hours_overlap: true } },
    assignments: [{ id: 'asg-1', status: 'active', carrier_org_id: ORG1, carrier: { name: C1.name, mc: C1.mc, dot: C1.dot } }, { id: 'asg-2', status: 'active', carrier_org_id: ORG2, carrier: { name: C2.name, mc: C2.mc, dot: C2.dot } }],
    salary: null };
  const factor = (factor, points, max, detail) => ({ factor, points, max, detail });
  const BOARD = {
    best: { assumptions: { target_rpm: 2.9, max_deadhead: 120 }, last_location_basis: 'availability post — Columbus, OH', skipped_ineligible: 1, loads: [
      { load: 'ld-1', lane: 'Columbus, OH → Indianapolis, IN', origin: 'Columbus, OH', destination: 'Indianapolis, IN', rate: 1150, miles: 175, loaded_rpm: 3.29, deadhead_miles: 8, all_in_rpm: 3.14, pickup_date: D(1),
        broker: 'NORTHLINE LOGISTICS', commodity: 'Paper rolls', weight: '36,000 lb', equipment: 'Dry Van', score: 86, requirements: 'Load bars',
        factors: [factor('Rate', 30, 35, '$3.29/mi vs $2.90 target'), factor('Deadhead', 24, 25, '8 mi'), factor('Lane', 18, 20, 'IL ↔ OH preferred'), factor('Timing', 14, 20, 'PU tomorrow')] },
      { load: 'ld-2', lane: 'Columbus, OH → Chicago, IL', origin: 'Columbus, OH', destination: 'Chicago, IL', rate: 1020, miles: 355, loaded_rpm: 2.87, deadhead_miles: 22, all_in_rpm: 2.7, pickup_date: D(1),
        broker: 'SUMMIT RIDGE BROKERAGE', commodity: 'Auto parts', weight: '28,000 lb', equipment: 'Dry Van', score: 58, requirements: null,
        factors: [factor('Rate', 18, 35, '$2.87/mi'), factor('Deadhead', 20, 25, '22 mi'), factor('Lane', 12, 20, 'heads home'), factor('Timing', 8, 20, 'PU window tight')] } ] },
    available: [
      { id: 'ld-3', origin: 'Dayton, OH', destination: 'Atlanta, GA', rate: 1900, miles: 575, rpm: 3.3, equipment: 'Dry Van', pickup_date: D(2), broker: 'NORTHLINE LOGISTICS', commodity: 'Beverages', weight: '42,000 lb', direct_to_you: true },
      { id: 'ld-4', origin: 'Cincinnati, OH', destination: 'Nashville, TN', rate: null, miles: 275, rpm: null, equipment: 'Dry Van', pickup_date: D(2), broker: 'SUMMIT RIDGE BROKERAGE', commodity: 'Furniture', weight: '18,000 lb' },
    ],
    requests: [
      { id: 'rq-1', origin: 'Columbus, OH', destination: 'Pittsburgh, PA', rate: 980, status: 'pending', created_at: H(-0.4), decided_at: null, note: 'Can pick up 8 AM' },
      { id: 'rq-2', origin: 'Columbus, OH', destination: 'Detroit, MI', rate: 870, status: 'declined', created_at: H(-20), decided_at: H(-19.5), note: null },
    ],
    postings: [
      { id: 'tp-1', unit_no: '214', origin: 'Columbus, OH', origin_zip: '43215', dest_pref: 'Joliet, IL', equipment: ['Dry Van'], from: D(1), to: D(2), radius: 100, min_rpm: 2.4, notes: 'Home by Saturday',
        status: 'active', is_fresh: true, hours_since_confirm: 3, hours_left: 21, matches: 2, post_kind: 'backhaul' },
    ],
  };
  const post = (o) => ({ rate: 1650, miles: 520, rpm: 3.17, equipment: 'Dry Van', pickup_date: D(1), broker: 'NORTHLINE LOGISTICS', board: 'dat', board_label: 'DAT', expires_at: H(20), expired: false,
    created_at: H(-3), below_min: false, below_min_reason: null, decision: null, withdrawn: null, booking: null, staff_alerts: [], stage: null, notes: null, origin_zip: null,
    details: { truck_id: 'trk-1', broker_mc: '000555', broker_rep: 'Jamie Cole', broker_phone: '+1 (312) 555-0170', broker_email: 'loads@northline.example', weight_lbs: 30000, board_ref: 'DAT-55501' },
    source_reference: 'DAT-55501', seen: {}, ...o });
  const MYPOSTS = [
    post({ id: 'mp-1', status: 'available', origin: 'Columbus, OH', destination: 'St. Louis, MO', seen: { board_at: H(-2.5) }, stage: { ball: 'carrier', label: 'On their board', dispatcher_next: null } }),
    post({ id: 'mp-2', status: 'carrier_accepted', origin: 'Joliet, IL', destination: 'Louisville, KY', rate: 1300, miles: 300, rpm: 4.33, created_at: H(-26), expires_at: H(-2),
      seen: { opened_at: H(-25), opened_by: 'Morgan Hale', opens: 2, last_opened_at: H(-24) }, booking: { id: 'bk-2', status: 'pending_rc' },
      stage: { ball: 'dispatcher', label: 'Carrier said “I’ll take it”', dispatcher_next: 'Get the RC from the broker' } }),
    post({ id: 'mp-3', status: 'declined', origin: 'Joliet, IL', destination: 'Newark, NJ', rate: 2100, miles: 790, rpm: 2.66, created_at: H(-50), expires_at: H(-30),
      seen: { opened_at: H(-48), opened_by: 'Morgan Hale', opens: 1 }, decision: { reason: 'We avoid New Jersey.' }, stage: { ball: 'closed', label: 'Declined' },
      details: { truck_id: 'trk-1', broker_mc: '', broker_rep: null, broker_phone: '', broker_email: '' }, source_reference: '' }),
  ];
  const ev = (id, kind, h, o) => ({ id, kind, created_at: H(h), at: H(h), by: 'Dana Reyes', note: null, location: null, eta_at: null, ...o });
  return {
    // boot: agent_feed (track), onboarding status (verified), bell, SMS sheet off, the two locks open
    agent_feed: { has_code: true, code: 'DANA42', name: 'Dana Reyes', opted_in: false, has_dispatcher: true, intent: 'dispatcher', kpis: { referred: 0, carriers: 2 }, totals: { accrued: 0 } },
    agent_onboarding_status: { profile: { status: 'approved', full_name: 'Dana Reyes', phone: '+1 (312) 555-0142', city: 'Lahore', state: null, country: 'Pakistan', created_at: H(-24 * 60) } },
    agent_set_intent: { ok: true },
    cc_my_referral: null,
    cc_pocket_notifications: [
      { id: 'an-1', template_key: 'dispatcher.rc_approved', read_at: null, created_at: H(-4), payload: { title: 'RC approved — Columbus, OH → Joliet, IL', body: 'Dispatch the driver on Unit 214.' } },
      { id: 'an-2', template_key: 'dispatcher.carrier_message', read_at: H(-20), created_at: H(-22), payload: { title: 'New message from IRONHIDE FREIGHT LLC', body: 'Unit 214 is empty in Columbus tomorrow.' } },
    ],
    sms_consent_self_state: { has_number: true, number: '+13125550142', answered: true, consented: true },
    sms_consent_self_sync: { ok: true },
    dispatcher_my_status: STATUS,
    lb_contact_channel: { one: { url: 'https://wa.me/15555550100', display: '+1 (555) 555-0100' } },
    dispatcher_phone_status: { enabled: true, verified: true, verified_phone: '+13125550142', enforce: true, call_enabled: false, existing: true, must_verify: false, deadline: null, phone_on_file: '+1 (312) 555-0142', needs_plus: false },
    // the carrier chooser stays shut (carriers are assigned); dispatcher_capacity is never read on this path, so it is left unanswered
    dispatcher_carrier_options: { eligible: false, pending: null },
    // the workspace
    dispatcher_workspace_feed: FEED,
    cc_session_demo_state: { demo_orgs: [] },
    dmail_bootstrap: { enabled: false },
    dispatcher_thread_list: { role: 'dispatcher', status: 'active', participants: { dispatcher: 'Dana Reyes', carrier: 'Morgan Hale' }, messages: [
      { id: 'tm-1', role: 'staff', by: 'LoadBoot Dispatch', body: 'Welcome Dana — IRONHIDE FREIGHT LLC is yours from today. Intro call first, then work their trucks from the portal.', at: H(-200) },
      { id: 'tm-2', role: 'dispatcher', mine: true, by: 'Dana Reyes', body: 'Hi Morgan, Dana here. Where is Unit 214 empty next, and when?', at: H(-3) },
      { id: 'tm-3', role: 'carrier', by: 'Morgan Hale', body: 'Unit 214 is empty in Columbus tomorrow 8 AM. Home by Saturday please.', at: H(-1) },
    ] },
    dispatcher_thread_mark_read: { ok: true },
    dispatcher_carrier_gaps: { contact_name: 'Morgan Hale', phone: '+1 (312) 555-0118', whatsapp: '+1 (312) 555-0118', dispatcher_name: 'Dana Reyes', track: 'dispatcher', drivers: [], postings: [],
      fields: [
        { tbl: 'profile', field: 'mc', label: 'MC', kind: 'text', value: '000123', empty: false, core: true, locked: true },
        { tbl: 'prefs', field: 'target_rpm', label: 'Target rate', kind: 'number', value: 2.9, empty: false, core: false },
        { tbl: 'truck', field: 'liftgate_cap_lbs', label: 'Liftgate capacity', kind: 'number', value: null, empty: true, core: false, truck_id: 'trk-1', unit_no: '214', why: 'Brokers ask before booking a liftgate load' },
      ] },
    dispatcher_field_suggestions: { rows: [] },
    dispatcher_booking_timeline: [
      ev('te-1', 'created', -30, { note: 'Logged from a broker call' }),
      ev('te-2', 'rc', -29, { note: 'RC-10431 attached' }),
      ev('te-3', 'status', -14, { note: 'Picked up', location: 'Joliet, IL' }),
      ev('te-4', 'check_call', -5, { note: 'Rolling, temp holding at -10°F', location: 'Nashville, TN', eta_at: H(10) }),
    ],
    dispatcher_trip: { trip: { status: 'in_transit', truck_no: '215', driver_name: 'Jordan Lee', driver_phone: '+1 (312) 555-0132', tracking_method: 'app', pickup_risk: 'low', last_lat: 36.16, last_lng: -86.78, last_loc_at: H(-1) },
      stops: [{ kind: 'pickup', location: 'Joliet, IL', scheduled_at: H(-14) }, { kind: 'delivery', location: 'Nashville, TN', scheduled_at: H(-2) }, { kind: 'delivery', location: 'Atlanta, GA', scheduled_at: H(10) }],
      dwell: [{ stop: 'pickup', arrived_at: H(-15), departed_at: H(-13.5) }],
      pods: [{ id: 'pod-1', status: 'pending', created_at: H(-2) }],
      accessorials: [{ id: 'ac-1', kind: 'detention', amount: 75, status: 'submitted', broker_status: 'pending', evidence: { calc: '1.5 h over 2 h free × $50/h' } }],
      exceptions: [{ id: 'ex-1', kind: 'delay', status: 'open', description: 'Traffic at the Nashville drop', created_at: H(-3) }] },
    dispatcher_board: BOARD,
    dispatcher_my_posts: MYPOSTS,
    dispatcher_load_detail: { origin: 'Columbus, OH', destination: 'Indianapolis, IN', rate: 1150, miles: 175, rpm: 3.29, equipment: 'Dry Van', pickup_date: D(1), delivery_date: D(1), commodity: 'Paper rolls', weight: '36,000 lb',
      posted_by: 'NORTHLINE LOGISTICS', terms: 'Quick pay 7 days' },
    dispatcher_posting_matches: [
      { load_id: 'ld-1', origin: 'Columbus, OH', destination: 'Indianapolis, IN', rate: 1150, miles: 175, equipment: 'Dry Van', pickup_date: D(1), basis: 'origin within 25 mi', still_available: true },
      { load_id: 'ld-9', origin: 'Columbus, OH', destination: 'Toledo, OH', rate: 640, miles: 145, equipment: 'Dry Van', pickup_date: D(1), basis: 'origin within 25 mi', still_available: false },
    ],
    dispatcher_my_kpis: { bookings: 9, delivered: 7, cancelled: 0, loads_per_week_per_truck: 2.6, gross: 17850, gross_per_truck_week: 2080, avg_rpm: 2.84, deadhead_pct: 9.5, on_time_pct: 96,
      check_calls_per_load: 2.4, rc_attach_rate: 100, rc_turnaround_h: 1.8, below_min_share: 0, brokers_used: 4, trucks: 3 },
  };
})();
const mode = process.argv[2] || 'auth';
const theme = process.argv[3] || 'off';
if (mode === 'docs') { RPC.cc_pocket_compliance = process.env.COIMISS ? { ...DOCS_REQS, requirements: (DOCS_REQS.requirements || []).map((r) => (r.doc_type === 'insurance' ? { ...r, status: 'missing' } : r)) } : DOCS_REQS; RPC.cc_pocket_get_profile = { company: 'TRUCKING ENTERPRISE INC', legal_owner_name: 'Sam Carter' }; RPC.cc_carrier_agreement_signature = null; }
if (mode === 'acct') Object.assign(RPC, ACCT);
if (mode === 'drv' || mode === 'drvbook') Object.assign(RPC, DRV);
// "Driver + book loads" preset (cc_my_driver_context catalog presets.book): the core 11 + the five load permissions
if (mode === 'drvbook') RPC.cc_my_driver_context = { ...DRV.cc_my_driver_context, perms: DRV.cc_my_driver_context.perms.slice(0, 11).concat(['loads.view_board', 'loads.see_rates', 'loads.request_book', 'loads.respond_offers', 'loads.review_facility']).filter((k, i, a) => a.indexOf(k) === i) };
if (mode === 'sett') Object.assign(RPC, SETT);
if (mode === 'rate') Object.assign(RPC, RATE);
if (mode === 'mkt') Object.assign(RPC, MKT);
if (mode === 'sup') Object.assign(RPC, SUP);
if (mode === 'safe') Object.assign(RPC, SAFE);
if (mode === 'alerts') Object.assign(RPC, ALERTS);
if (mode === 'rein') Object.assign(RPC, REIN);
if (mode === 'sms' || mode === 'smserr') { RPC.sms_consent_self_state = { has_number: true, number: '+18155550142', answered: false, consented: false }; RPC.sms_consent_set_self = mode === 'smserr' ? { ok: false, error: 'This number replied STOP to an earlier message. Text START to +1 469-253-7575 to turn messages back on.' } : { ok: true, consent: true }; }
if (mode === 'mfa') user.factors = [{ id: 'f1', friendly_name: 'Phone', factor_type: 'totp', status: 'verified', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' }];
if (mode === 'disp') Object.assign(RPC, DISP);
if (mode === 'dispw') Object.assign(RPC, DISPW);
if (mode === 'agws') { Object.assign(RPC, AGWS); user.email = 'dana.reyes@example.test'; user.user_metadata = { name: 'Dana Reyes' }; } // dispatcher workspace (steps-agws.mjs)
if (mode === 'dispw' && process.env.HOLD) RPC.carrier_dispatcher_desk = { ...RPC.carrier_dispatcher_desk, dispatch_hold: { since: '2026-12-01T15:00:00Z', reason: process.env.HOLD === 'noreason' ? null : 'We could not reach you by phone or WhatsApp since Nov 28. Confirm your truck is ready to run.' } }; // bl_disp_0654: HOLD=1 | HOLD=noreason
if (mode === 'prof') Object.assign(RPC, PROF);
if (mode === 'profn') Object.assign(RPC, PROFN);
if (mode === 'onb' && process.env.NEW) { Object.keys(ONB_PROFILE).forEach((k) => delete ONB_PROFILE[k]); ONB_PROFILE.contact_name = 'Sam Carter'; Object.keys(ONB_PREFS).forEach((k) => delete ONB_PREFS[k]); RPC.cc_pocket_trucks = []; RPC.cc_pocket_drivers = []; }
if (mode === 'onb') { RPC.cc_pocket_compliance = process.env.COIMISS ? { ...DOCS_REQS, requirements: (DOCS_REQS.requirements || []).map((r) => (r.doc_type === 'insurance' ? { ...r, status: 'missing' } : r)) } : DOCS_REQS; RPC.cc_pocket_get_profile = ONB_PROFILE; RPC.cc_get_dispatch_prefs = ONB_PREFS; }
if (mode === 'onb' && process.env.DOCSOK) RPC.cc_pocket_compliance = { ...DOCS_REQS, requirements: DOCS_REQS.requirements.map((r) => ({ ...r, status: r.mandatory ? 'pending' : r.status })) }; // every required document sent: the walk can pass the Documents step
// Onboarding entry (13 Dec 2026): `STAGE=pending|submitted` sets the dashboard's onboarding stage (canned default: in_review → the
// status page opens instead of the wizard); `DOCSMIX=1` = one approved, one rejected with a note, the rest in review.
if (process.env.STAGE) RPC.cc_carrier_dashboard = { ...RPC.cc_carrier_dashboard, account: { ...(RPC.cc_carrier_dashboard.account || {}), onboarding_stage: process.env.STAGE } };
if (mode === 'onb' && process.env.DOCSMIX) RPC.cc_pocket_compliance = { ...DOCS_REQS, requirements: DOCS_REQS.requirements.map((r) => (r.doc_type === 'insurance' ? { ...r, status: 'rejected', note: 'The certificate holder must be LoadBoot LLC, 30 N Gould St, Sheridan WY.' } : r.doc_type === 'authority' ? r : { ...r, status: r.mandatory ? 'pending' : r.status })) };
// ELD card states (13 Dec 2026): `ELD=wait|tok|fail` — a webhook that never received anything, a saved token before its first poll, a failing token
if (process.env.ELD) RPC.carrier_eld_status = process.env.ELD === 'fail' ? [{ provider: 'samsara', status: 'active', has_api_token: true, org_name: 'Trucking Enterprise', last_error: 'Samsara rejected the token (401 Unauthorized)', last_error_at: new Date(Date.now() - 22 * 60e3).toISOString() }]
  : process.env.ELD === 'tok' ? [{ provider: 'motive', status: 'active', has_api_token: true, org_name: 'Trucking Enterprise', updated_at: new Date(Date.now() - 2 * 60e3).toISOString() }]
  : [{ provider: 'generic', status: 'active', has_api_token: false }];
// Premium pass (7 Dec 2026): prem = a brand-new carrier (0 trucks, 0 drivers, nothing verified), premb = an established one.
const STRONG = [['lanes', 15], ['home_base', 15], ['equipment', 15], ['rate_floor', 10], ['home_time', 10], ['load_size', 10], ['facility', 10], ['weekends', 5], ['boards', 10]];
// Dashboard match card: `M=10|75|100|disp STEPS=./steps-dmatch.mjs node web.mjs dmatch <off|on> '#dashboard'`
if (mode === 'dmatch') {
  const M = process.env.M || '10'; const fill = M === '100' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : M === '75' ? [0, 1, 2, 3, 4, 5, 8] : M === 'disp' ? [0, 1, 2, 5] : [3];
  RPC.cc_prefs_profile_strength = { score: M === 'disp' ? 55 : +M, next: M === '100' ? null : { key: M === '75' ? 'facility' : 'equipment' }, sections: STRONG.map(([key, weight], i) => ({ key, weight, filled: fill.includes(i) })) };
  if (M === 'disp') RPC.carrier_dispatcher_desk = { ...DISP.carrier_dispatcher_desk, readiness: [{ key: 'floor', done: false }, { key: 'lanes', done: true }, { key: 'hometime', done: false }] };
}
// Account → Dispatch match profile: match = self-serve carrier, matchd = a dispatcher is assigned and still needs answers
if (mode === 'match' || mode === 'matchd') {
  Object.assign(RPC, ACCT);
  RPC.cc_prefs_profile_strength = { score: 55, next: { key: 'home_time' }, sections: STRONG.map(([key, weight], i) => ({ key, weight, filled: [0, 1, 2, 5].includes(i) })) };
  if (mode === 'matchd') RPC.carrier_dispatcher_desk = { ...DISP.carrier_dispatcher_desk, readiness: [
    { key: 'floor', label: 'Rate floor set', done: false, blocker: false }, { key: 'lanes', label: 'Lanes and home base', done: true, blocker: false }, { key: 'hometime', label: 'Home time', done: false, blocker: false } ] };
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
    cc_pocket_compliance: { mandatory_ok: true, requirements: DOCS_REQS.requirements.map((r) => ({ ...r, status: (r.mandatory || process.env.ALLDOCS) ? 'valid' : r.status })) }, // ALLDOCS=1: every document verified (site shot, steps44)
    cc_my_payment_profile: { exists: true, bank_name: 'JPMorgan Chase', account_last4: '4821', verified: true },
    cc_prefs_profile_strength: { score: 75, sections: STRONG.map(([key, weight], i) => ({ key, weight, filled: i < 6 })) },
    cc_breakeven: { ready: true, breakeven_miles: 1733, weekly_cost: 3900, rpm: 2.5, fee_pct: 10, miles_per_day: 347, driving_days: 5, round_trip_pref: 'prefer',
      scenarios: [{ miles: 1500, over_cost: -525, cost_per_mile: 2.6 }, { miles: 2000, over_cost: 600, cost_per_mile: 1.95 }, { miles: 2500, over_cost: 1725, cost_per_mile: 1.56 }, { miles: 3000, over_cost: 2850, cost_per_mile: 1.3 }] } });
}
// bl_disp_0720: AV=<state> → the Availability card's two answers (avail-states.mjs)
if (process.env.LS) { const { LS } = await import('./live-states.mjs'); Object.assign(RPC, LS[process.env.LS]); }
// Post your availability premium sheet (17 Dec 2026): QP=coi|plain (qp-states.mjs)
if (process.env.QP) { const { QP } = await import('./qp-states.mjs'); Object.assign(RPC, QP[process.env.QP]); }
if (process.env.AV) { const { AVS } = await import('./avail-states.mjs'); [RPC.cc_my_availability_status, RPC.cc_my_availability_trucks] = AVS[process.env.AV]; }
// W=1280 for a laptop-width run; OUT=before|ref picks the screenshot folder a steps file may read from process.env.OUT
const W = +(process.env.W || 360);
if (mode === 'premn') { RPC.carrier_fleet_plan = { kpis: { trucks: 2, busy: 1, planned: 0, idle_after_plan: 1, planned_revenue: 0 }, plan: [] }; RPC.carrier_fleet_optimization = { window_days: 90, trucks: [], top_lanes: [] }; }
// AHT=1: any mode also answers cc_my_account_health (the Account page Health tile, bl_health_0711)
if (process.env.AHT) RPC.cc_my_account_health = RATE.cc_my_account_health;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: 780 }, deviceScaleFactor: W > 600 ? 1 : 2, isMobile: W <= 600, hasTouch: W <= 600, serviceWorkers: 'block' });
// 0.9 driver invite (modes inv / invold / invbad / invjoin): driver-join's answers and the sign-in the fast path makes
const INV_T = 'ab12cd34ef56ab12cd34ef56ab12cd34', INV_C = 'c0ffee00c0ffee00';
const invPeek = () => mode === 'invbad' ? { ok: false, status: 'not_found', carrier: null, email_hint: null, newer_pending: false, newer_email_hint: null }
  : mode === 'invold' ? { ok: false, status: 'revoked', carrier: 'TRUCKING ENTERPRISE INC', email_hint: null, newer_pending: true, newer_email_hint: 'm•••@gmail.com' }
  : { ok: true, status: 'pending', carrier: 'TRUCKING ENTERPRISE INC', email_hint: 'm•••@gmail.com', newer_pending: false, newer_email_hint: null };
if (/^inv/.test(mode)) RPC.cc_accept_driver_invite = { ok: true, carrier_org: 'cc000000-0000-0000-0000-000000000001', carrier: 'TRUCKING ENTERPRISE INC', fleet_driver: 'f1', perms: [] };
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
    // two-factor set-up (mode "sett", steps28.mjs): every enrolment hands out a NEW key, so a re-enrol on reopen shows; 123456 is the right code
    if (mode === 'sett' && u.pathname === '/auth/v1/factors' && route.request().method() === 'POST') { globalThis.__enr = (globalThis.__enr || 0) + 1; const sec = ['JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 'KRUGS4ZANFZSAYJAONSWG4TFOQQGWZLZ'][globalThis.__enr - 1] || 'MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U'; console.log('mfa enroll #' + globalThis.__enr, sec); const qr = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 20 20"><rect width="20" height="20" fill="#fff"/>' + Array.from({ length: 150 }, (_, i) => ((i * 7 + globalThis.__enr * 3) % 5 < 2 ? `<rect x="${i % 15 + 2.5}" y="${Math.floor(i / 15) + 5}" width="1" height="1"/>` : '')).join('') + '<rect x="1" y="1" width="5" height="5" fill="none" stroke="#000"/><rect x="14" y="1" width="5" height="5" fill="none" stroke="#000"/><rect x="1" y="14" width="5" height="5" fill="none" stroke="#000"/></svg>'; return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'enr' + globalThis.__enr, type: 'totp', friendly_name: 'Authenticator app', totp: { qr_code: qr, secret: sec, uri: 'otpauth://totp/LoadBoot:owner@truckingenterprise.com?secret=' + sec + '&issuer=LoadBoot' } }) }); }
    if (mode === 'sett' && /\/auth\/v1\/factors\/enr\d+\/challenge/.test(u.pathname)) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'ch1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }) });
    if (mode === 'sett' && /\/auth\/v1\/factors\/enr\d+\/verify/.test(u.pathname)) { const c = (JSON.parse(route.request().postData() || '{}') || {}).code; console.log('mfa verify', u.pathname.split('/')[4], c); return c === '123456' ? route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(session) }) : route.fulfill({ status: 422, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }) }); }
    if (u.pathname.startsWith('/auth/v1/factors') ) return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
    const m = u.pathname.match(/\/rest\/v1\/rpc\/(.+)$/);
    if (m) { seen.add(m[1]); return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(m[1] in RPC ? RPC[m[1]] : null) }); }
    if (mode === 'onb' && u.pathname.endsWith('/functions/v1/fmcsa-verify')) return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(ONB_FMCSA) });
    if ((mode === 'docs' || mode === 'onb') && u.pathname === '/rest/v1/documents') return route.fulfill({ headers: cors, contentType: 'application/json', body: JSON.stringify(DOCS_ROWS) });
    return route.fulfill({ headers: cors, contentType: 'application/json', body: '[]' });
  }
  if (u.hostname === 'data.transportation.gov') { const ds = (u.pathname.match(/resource\/([a-z0-9-]+)\.json/) || [])[1]; return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(FMCSA_ROWS[ds] || []) }); }
  if (u.hostname.includes('fonts.g')) return route.continue().catch(() => route.abort());
  return route.abort();
});
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 200)));
await page.addInitScript(({ key, session, mode, theme }) => {
  try { localStorage.setItem('lb_theme', theme); if (mode === 'sett') localStorage.setItem('lb_device_key', 'dev-this'); localStorage.setItem('lb_tour.carrier.v1', JSON.stringify({ status: 'done' })); if (mode !== 'auth' && mode !== 'unconf' && !/^inv/.test(mode)) localStorage.setItem(key, JSON.stringify(session)); } catch (_) {}
}, { key: 'lb-auth-preview-' + REF, session, mode, theme });
// agent modes (ag*): the Agent Portal's own page, its theme key, and no session for the sign-in walk
if (/^ag/.test(mode)) await page.addInitScript(({ key, mode, theme }) => { try { localStorage.setItem('lb_theme_agent', theme); localStorage.removeItem('lb_join'); if (mode === 'agauth') localStorage.removeItem(key); } catch (_) {} }, { key: 'lb-auth-preview-' + REF, mode, theme });
// agws: the agent guided tour counts as seen, so it does not cover the workspace
if (mode === 'agws') await page.addInitScript(() => { try { localStorage.setItem('lb_tour.agent.v1', JSON.stringify({ status: 'done' })); } catch (_) {} });
await page.goto('http://lb.test/app/' + (/^ag/.test(mode) ? 'agent/' : 'carrier/') + (process.argv[4] || ''));
await page.waitForTimeout(3500);
globalThis.page = page;
const steps = (await import(process.env.STEPS || './steps.mjs')).default;
await steps(page, mode, theme);
console.log('rpcs:', [...seen].join(' '));
await browser.close();
