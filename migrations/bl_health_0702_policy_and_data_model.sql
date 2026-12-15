-- bl_health_0702 · Carrier Account Health engine, Phase 1: the published policy + the data model.
-- Plan: reports/Carrier account health engine.md ("The new engine", "Data model changes"). STAGING first; prod goes
-- with the whole engine at the end (owner, 15 Dec 2026: build everything, ship prod + web + native together).
--
-- Owner decisions used here = the report's recommended defaults (owner may still change them; each is one value in
-- health_policy_version.settings): 0-1000 scale, start 300, +5 per clean load; dues NOT in health (billing hold
-- instead); restriction/suspension/deactivation need a human; notice 7d / 72h / 30d; 5 loads before grading,
-- window = last 20 loads within 180 days; cargo-claim High line $2,500; back-solicitation row exists but is OFF
-- until the carrier agreement carries a non-circumvention clause.
--
-- Nothing reads these tables yet (Phase 2 = engine in shadow mode). No public function is created here, so the
-- anon SECURITY DEFINER list does not move.

-- ---------------------------------------------------------------- 1 · policy versions + rows
create table if not exists app_private.health_policy_version (
  version        int primary key,
  status         text not null default 'draft' check (status in ('draft','published','retired')),
  title          text not null,
  summary        text,
  effective_from date,                       -- the day the rules start to count
  notice_from    date,                       -- the day carriers were told (>= 30 days before effective_from)
  settings       jsonb not null,             -- every number of the engine; the code reads only this
  created_at     timestamptz not null default now(),
  published_at   timestamptz,
  published_by   uuid
);

create table if not exists app_private.health_policy (
  version        int not null references app_private.health_policy_version(version),
  key            text not null,
  category       text not null check (category in ('fraud_identity','cargo_security','safety_conduct','load_integrity',
                   'cargo_claims','professional_conduct','performance','documents','hold')),
  title          text not null,              -- the rule, in plain words
  description    text not null,              -- what it means and what counts
  examples       text,
  severity       text not null check (severity in ('low','medium','high','critical','hold')),
  points         int  not null default 0,    -- deducted from the rating; critical sets the rating to 0 while open
  age_out_days   int,                        -- null for holds
  fixable        boolean not null default false,  -- points come back as soon as it is fixed
  zero_tolerance boolean not null default false,
  hold_kind      text check (hold_kind in ('compliance','verification','safety')),
  education      text,                       -- how to stay clear of it
  active         boolean not null default true,
  sort           int not null default 100,
  primary key (version, key)
);

insert into app_private.health_policy_version(version, status, title, summary, settings) values
(1, 'draft', 'Carrier Health Policy v1',
 'Account Health Rating 0-1000 (start 300). Healthy 200+, At risk 100-199, Critical below 100. Points come off for policy violations by severity; five performance metrics over your last 20 loads; holds for compliance and verification that lift by themselves once fixed.',
 $j${
  "scale_max": 1000, "start": 300, "clean_load_bonus": 5, "bonus_window_days": 180,
  "bands": {"healthy": 200, "at_risk": 100},
  "points": {"low": 25, "medium": 75, "high": 150},
  "age_out_days": {"low": 90, "medium": 180, "high": 180, "critical": 365},
  "repeat_window_days": 180, "repeat_steps_up": true, "third_high_is_critical": true,
  "dispute_window_days": 7, "first_dispute_pauses_points": true,
  "metrics": {
    "window_loads": 20, "window_days": 180, "min_loads": 5,
    "fall_off":         {"label": "Load fall-off rate", "dir": "max", "target": 5,  "floor": 10, "free_cancel_minutes": 15, "free_cancel_hours_before_pickup": 24},
    "on_time_pickup":   {"label": "On-time pickup",     "dir": "min", "target": 95, "floor": 85, "grace_minutes": 15},
    "on_time_delivery": {"label": "On-time delivery",   "dir": "min", "target": 95, "floor": 85, "grace_minutes": 15},
    "tracking":         {"label": "Tracking compliance","dir": "min", "target": 90, "floor": 50, "start_hours_before": 2},
    "defect_rate":      {"label": "Load defect rate",   "dir": "max", "target": 5,  "floor": 10, "min_distinct_raters": 2}
  },
  "advisory": {
    "pod_24h":      {"label": "POD within 24h of delivery", "target": 90},
    "response_30m": {"label": "Replies within 30 min during a load", "target": 90},
    "stars":        {"label": "Star rating", "min_ratings": 3}
  },
  "ladder": {
    "heads_up_margin": 5, "heads_up_rating": 250,
    "cure_loads": 10, "cure_days": 60,
    "restriction_notice_days": 7, "restriction_max_active_loads": 2,
    "suspension_notice_hours": 72, "suspension_min_days": 7,
    "deactivation_notice_days": 30,
    "critical_response_hours": 72, "critical_decision_business_days": 2,
    "at_risk_days_before_restriction": 30, "open_high_items_restrict": 2
  },
  "human_approval": {"restricted": true, "suspended": true, "deactivated": true},
  "sla": {"hold_business_days": 2, "dispute_days": 7, "max_days": 14},
  "appeal_window_days": 90, "records_retention_years": 3,
  "cargo_claim_high_usd": 2500,
  "dues_in_health": false,
  "rewards": {
    "protected":   {"rating": 400, "days": 90, "max_days_below": 10},
    "top_carrier": {"min_loads_90d": 10, "all_metrics_at_target": true}
  },
  "exclusion_reasons": {
    "auto":    ["broker_cancel","shipper_cancel","loadboot_cancel","appointment_changed","prior_loadboot_load","platform_outage","crash_not_preventable"],
    "request": ["detention_proof","severe_weather","road_closure","inspection_hold"]
  }
 }$j$::jsonb)
on conflict (version) do nothing;

insert into app_private.health_policy(version, key, category, title, description, examples, severity, points, age_out_days, fixable, zero_tolerance, hold_kind, education, active, sort) values
-- Critical (zero tolerance): rating 0 while open, booking held at once, 72h to respond, staff decide
(1,'double_brokering','fraud_identity','No double brokering','Re-brokering, co-brokering or handing a load to another carrier without the broker''s written consent.','Accepting a load and giving it to another MC; posting a LoadBoot load on another board.','critical',0,365,false,true,null,'Haul every load you book with your own authority, trucks and drivers.',true,10),
(1,'identity_misuse','fraud_identity','Use only your own identity','Operating under another carrier''s MC/DOT, or opening a second account to get around a hold or restriction.','Booking with a borrowed MC; a new account after a suspension.','critical',0,365,false,true,null,'One business, one LoadBoot account, your own authority.',true,11),
(1,'forged_documents','fraud_identity','Documents must be genuine','A forged or altered COI, BOL, POD, rate confirmation or any other document.','Edited POD dates; a COI that the insurer did not issue.','critical',0,365,false,true,null,'Upload documents exactly as issued. If something is wrong, ask for a corrected copy.',true,12),
(1,'payment_diversion','fraud_identity','Payments go only to your verified account','Changing or redirecting payment details to an account that is not the carrier''s own, or asking a broker to pay elsewhere.','Asking for pay to a third party''s bank; a bank change you cannot explain.','critical',0,365,false,true,null,'Change bank details only in your LoadBoot account; staff verify every change.',true,13),
(1,'cargo_hostage','cargo_security','Never hold freight for payment','Refusing to deliver, or threatening to hold a load, to force a payment or a rate change.','"Pay me first or the load stays in my yard."','critical',0,365,false,true,null,'Deliver first; raise any pay dispute through LoadBoot.',true,20),
(1,'cargo_theft','cargo_security','No theft or misdirection of cargo','Confirmed theft, or taking freight anywhere other than the agreed delivery.','Missing pallets confirmed by staff; delivery to an unknown address.','critical',0,365,false,true,null,'Deliver only to the address on the rate confirmation.',true,21),
(1,'violence_threats','safety_conduct','No violence, threats or harassment','Violence, threats or harassment toward any person on a LoadBoot load or in LoadBoot channels.','Threats to a dock worker, broker or LoadBoot staff.','critical',0,365,false,true,null,'Stay professional; report problems to LoadBoot instead of confronting.',true,30),
(1,'impairment','safety_conduct','No driving under the influence','A verified report that a driver operated under the influence of alcohol or drugs on a LoadBoot load.','A police or shipper report confirmed by staff.','critical',0,365,false,true,null,'Zero tolerance, as in federal drug and alcohol rules.',true,31),
-- High
(1,'no_show','load_integrity','Show up for every load you book','The truck never arrives for pickup and no notice was given before the appointment.','No call, no truck, no answer on the pickup day.','high',150,180,false,false,null,'If you cannot make it, cancel in the app as early as possible - early cancels are free.',true,40),
(1,'unapproved_swap','load_integrity','Run the driver and truck you booked with','Changing the driver or truck without the broker''s approval.','Another driver shows up whose name was never sent.','high',150,180,false,false,null,'Update the driver/truck in the trip before pickup and wait for approval.',true,41),
(1,'false_status','load_integrity','Status updates must be true','Marking a load picked up, in transit or delivered when it was not.','"Delivered" pressed while still 300 miles away.','high',150,180,false,false,null,'Tap each status only when it really happens; the app records GPS.',true,42),
(1,'inflated_claims','load_integrity','Claim only real detention and lumper','A detention, lumper or TONU claim that the timestamps or receipts do not support.','Detention hours beyond the check-in/out times.','high',150,180,false,false,null,'Claim from the in-app clock and attach the receipt.',true,43),
(1,'cargo_claim_high','cargo_claims','Deliver freight without damage or shortage','A staff-verified, carrier-liable damage or shortage claim at or above $2,500.','Wet-damaged product from a leaking trailer; short pallets signed clean at pickup.','high',150,180,false,false,null,'Inspect, count and seal; note exceptions on the BOL at pickup.',true,50),
-- Medium
(1,'cargo_claim_medium','cargo_claims','Deliver freight without damage or shortage','A staff-verified, carrier-liable damage or shortage claim below $2,500.','A damaged carton or one short case.','medium',75,180,false,false,null,'Inspect, count and seal; note exceptions on the BOL at pickup.',true,51),
(1,'abusive_communication','professional_conduct','Keep communication professional','Verified abusive (not threatening) messages or calls to a broker, shipper, receiver or LoadBoot staff.','Insults or slurs in chat or on a call.','medium',75,180,false,false,null,'Disagree in writing, calmly; LoadBoot staff will help settle it.',true,60),
(1,'back_solicitation','professional_conduct','Do not go around LoadBoot on direct customers','Soliciting a LoadBoot-direct shipper to book you outside LoadBoot.','Offering a LoadBoot-direct shipper a cheaper rate directly.','medium',75,180,false,false,null,'Book LoadBoot-direct freight through LoadBoot.',false,61),
(1,'performance_target_missed','performance','Keep each performance metric at or above its floor','A performance metric (fall-off, on-time pickup or delivery, tracking, defects) is in breach at the weekly check.','On-time pickup at 80% over your last 20 loads.','medium',75,180,true,false,null,'Bring the metric back to target; the points come back when it recovers.',true,70),
-- Low (fixable)
(1,'pod_late','documents','Upload the POD within 72 hours','No POD 72 hours after delivery, after a reminder.','Delivered Monday, still no POD on Thursday after the reminder.','low',25,90,true,false,null,'Scan the POD in the app right at delivery.',true,80),
(1,'profile_mismatch','documents','Keep your profile matching FMCSA','Company name, address, phone or email on LoadBoot does not match FMCSA after we asked you to fix it.','A new phone number on LoadBoot that FMCSA still shows the old way.','low',25,90,true,false,null,'Update FMCSA first (MCS-150), then your LoadBoot profile.',true,81),
-- Holds: no points; booking pauses until the facts are fixed, then lifts by itself
(1,'hold_compliance','hold','Keep authority, insurance and required documents valid','Authority is not active, insurance is cancelled or expired, or a required packet document has expired.','COI expired yesterday.','hold',0,null,true,false,'compliance','Upload the renewed document; the hold lifts as soon as it is verified.',true,90),
(1,'hold_verification','hold','Identity changes are re-verified','Your FMCSA contact details or bank details changed, or the same phone, email or bank appears on another MC.','New bank account added; FMCSA email changed.','hold',0,null,true,false,'verification','Staff re-verify within 1 business day; answer the verification call or email.',true,91),
(1,'hold_safety_rating','hold','FMCSA safety rating','A Conditional or Unsatisfactory FMCSA safety rating. Conditional: no high-value or hazmat loads. Unsatisfactory: compliance hold.','FMCSA lists your rating as Conditional.','hold',0,null,true,false,'safety','The hold lifts when FMCSA upgrades the rating.',true,92)
on conflict (version, key) do nothing;

-- ---------------------------------------------------------------- 2 · the ledger (account_violations, 0 rows on prod)
alter table app_private.account_violations
  add column if not exists policy_key       text,
  add column if not exists policy_version   int,
  add column if not exists trip_id          uuid references app_private.trips(id) on delete set null,
  add column if not exists source           text not null default 'staff',
  add column if not exists reporter_org     uuid,
  add column if not exists evidence         jsonb not null default '{}'::jsonb,
  add column if not exists status           text not null default 'open',
  add column if not exists expires_at       timestamptz,
  add column if not exists dispute_deadline timestamptz,
  add column if not exists repeat_of        uuid references app_private.account_violations(id) on delete set null,
  add column if not exists effective_severity text,
  add column if not exists carrier_response text,
  add column if not exists decided_by       uuid,
  add column if not exists decided_at       timestamptz,
  add column if not exists decision_reason  text;

alter table app_private.account_violations drop constraint if exists account_violations_severity_check;
alter table app_private.account_violations add constraint account_violations_severity_check
  check (severity in ('low','medium','high','critical','warning','violation'));   -- warning/violation = legacy writers until Phase 4
alter table app_private.account_violations drop constraint if exists account_violations_effective_severity_check;
alter table app_private.account_violations add constraint account_violations_effective_severity_check
  check (effective_severity is null or effective_severity in ('low','medium','high','critical'));
alter table app_private.account_violations drop constraint if exists account_violations_source_check;
alter table app_private.account_violations add constraint account_violations_source_check
  check (source in ('staff','system','broker_report','vetting'));
alter table app_private.account_violations drop constraint if exists account_violations_status_check;
alter table app_private.account_violations add constraint account_violations_status_check
  check (status in ('open','disputed','upheld','overturned','resolved','aged_out'));
create index if not exists account_violations_org_status_idx on app_private.account_violations(org_id, status);

-- ---------------------------------------------------------------- 3 · metric snapshots, exclusions, actions, current row
create table if not exists app_private.health_metric_snapshot (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  metric      text not null,
  as_of       date not null,
  numerator   int,
  denominator int,
  value       numeric,
  target      numeric,
  floor       numeric,
  state       text not null check (state in ('not_graded','green','amber','red')),
  trip_ids    uuid[] not null default '{}',
  locked      boolean not null default false,   -- weekly lock; daily rows are forecasts
  created_at  timestamptz not null default now(),
  unique (org_id, metric, as_of)
);

create table if not exists app_private.health_exclusions (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  trip_id         uuid not null references app_private.trips(id) on delete cascade,
  metric          text not null default 'all',
  reason_code     text not null check (reason_code in ('broker_cancel','shipper_cancel','loadboot_cancel','appointment_changed',
                    'prior_loadboot_load','platform_outage','crash_not_preventable','detention_proof','severe_weather',
                    'road_closure','inspection_hold')),
  source          text not null default 'request' check (source in ('auto','request','staff')),
  evidence        jsonb not null default '{}'::jsonb,
  note            text,
  status          text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_by    uuid,
  decided_by      uuid,
  decided_at      timestamptz,
  decision_reason text,
  created_at      timestamptz not null default now()
);
create unique index if not exists health_exclusions_live_uq on app_private.health_exclusions(trip_id, metric) where status <> 'rejected';

create table if not exists app_private.health_actions (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  level          text not null check (level in ('heads_up','warning','cure','restricted','suspended','deactivated',
                   'critical_hold','compliance_hold','verification_hold','safety_advisory')),
  status         text not null default 'proposed' check (status in ('proposed','approved','active','lifted','cancelled')),
  scope          jsonb not null default '{}'::jsonb,   -- what is limited (max_active_loads, no_hazmat, no_high_value, ...)
  facts          jsonb not null default '{}'::jsonb,   -- the numbers and items that triggered it
  violation_id   uuid references app_private.account_violations(id) on delete set null,
  policy_version int,
  automated      boolean not null default true,
  proposed_by    uuid,
  approved_by    uuid,
  approved_at    timestamptz,
  notice_at      timestamptz,
  effective_at   timestamptz,
  ends_at        timestamptz,
  lifted_at      timestamptz,
  lift_reason    text,
  created_at     timestamptz not null default now()
);
create index if not exists health_actions_org_idx on app_private.health_actions(org_id, status);

create table if not exists app_private.carrier_health_current (
  org_id         uuid primary key references public.organizations(id) on delete cascade,
  policy_version int not null,
  rating         int not null,
  band           text not null check (band in ('healthy','at_risk','critical')),
  level          text not null default 'healthy',
  holds          jsonb not null default '[]'::jsonb,
  restriction    jsonb,
  badges         jsonb not null default '[]'::jsonb,
  metrics        jsonb not null default '{}'::jsonb,
  items          jsonb not null default '[]'::jsonb,
  forecast       jsonb,
  shadow         boolean not null default true,     -- true = computed but not shown to carriers or used by gates
  computed_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- 4 · appeals, ratings, cancellations
alter table app_private.reinstatement_requests
  add column if not exists violation_id  uuid references app_private.account_violations(id) on delete set null,
  add column if not exists trip_id       uuid references app_private.trips(id) on delete set null,
  add column if not exists root_cause    text,
  add column if not exists actions_taken text,
  add column if not exists prevention    text,
  add column if not exists due_at        timestamptz;
alter table app_private.reinstatement_requests drop constraint if exists reinstatement_requests_kind_check;
alter table app_private.reinstatement_requests add constraint reinstatement_requests_kind_check
  check (kind in ('reinstate','health_poa','dispute','exclusion'));

-- LoadBoot can rate the carrier on its own direct loads, so direct-load carriers can earn ratings too
alter table app_private.party_ratings drop constraint if exists party_ratings_rater_kind_check;
alter table app_private.party_ratings add constraint party_ratings_rater_kind_check
  check (rater_kind in ('carrier','broker','shipper','loadboot'));

alter table app_private.trips add column if not exists cancel_reason_code text;
alter table app_private.trips drop constraint if exists trips_cancel_reason_code_check;
alter table app_private.trips add constraint trips_cancel_reason_code_check check (cancel_reason_code is null or cancel_reason_code in (
  'carrier_equipment','carrier_driver','carrier_schedule','carrier_rate','carrier_other',
  'broker_cancelled','shipper_cancelled','load_changed','appointment_changed','loadboot_cancelled','weather','unknown'));
alter table app_private.trips drop constraint if exists trips_cancelled_by_check;
alter table app_private.trips add constraint trips_cancelled_by_check
  check (cancelled_by is null or cancelled_by in ('carrier','broker','staff','shipper','loadboot','unknown'));

-- Every new cancel records who and why. A cancel with no "who" is stamped 'unknown', which never counts against the
-- carrier (the engine counts only cancelled_by = 'carrier').
create or replace function app_private.trg_trip_cancel_stamp() returns trigger
language plpgsql set search_path = app_private, public as $f$
begin
  if new.status in ('cancelled','canceled') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    if new.cancelled_by is null then new.cancelled_by := 'unknown'; end if;
    if new.cancel_at is null then new.cancel_at := now(); end if;
    if new.cancel_reason_code is null then
      new.cancel_reason_code := case new.cancelled_by when 'broker' then 'broker_cancelled' when 'shipper' then 'shipper_cancelled'
        when 'staff' then 'loadboot_cancelled' when 'loadboot' then 'loadboot_cancelled' when 'carrier' then 'carrier_other' else 'unknown' end;
    end if;
  end if;
  return new;
end $f$;
revoke all on function app_private.trg_trip_cancel_stamp() from public, anon, authenticated;
drop trigger if exists trg_trip_cancel_stamp on app_private.trips;
create trigger trg_trip_cancel_stamp before insert or update of status on app_private.trips
  for each row execute function app_private.trg_trip_cancel_stamp();

-- ---------------------------------------------------------------- 5 · retire free-form ± points (0 rows on prod)
create or replace function app_private.trg_health_adjustments_retired() returns trigger
language plpgsql set search_path = app_private, public as $f$
begin
  raise exception 'Free-form health points are retired (bl_health_0702). Issue an item from the Carrier Health Policy instead.'
    using errcode = '42501';
end $f$;
revoke all on function app_private.trg_health_adjustments_retired() from public, anon, authenticated;
drop trigger if exists trg_health_adjustments_retired on app_private.health_adjustments;
create trigger trg_health_adjustments_retired before insert on app_private.health_adjustments
  for each row execute function app_private.trg_health_adjustments_retired();

-- ---------------------------------------------------------------- 6 · lock down the new tables (server functions only)
do $$ declare t text; begin
  foreach t in array array['health_policy_version','health_policy','health_metric_snapshot','health_exclusions','health_actions','carrier_health_current'] loop
    execute format('alter table app_private.%I enable row level security', t);
    execute format('revoke all on app_private.%I from public, anon, authenticated', t);
  end loop;
end $$;
