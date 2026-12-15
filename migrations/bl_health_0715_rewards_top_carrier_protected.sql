-- bl_health_0715 · Carrier Account Health engine, Phase 6: rewards (owner decision 15 Dec 2026).
--
-- The owner chose "Badge + Protected": only the perks that are really built are advertised. No first offer on direct
-- loads and no faster pay (brokers pay carriers directly; LoadBoot does not hold the money).
--
-- 1. Top Carrier badge is shown to BROKERS: app_private.carrier_broker_facts gains `top_carrier` (true only while the
--    policy is live, the carrier is open to book and no Restricted step is running - "perks paused"). It reaches every
--    place that already shows facts (partner/agent directories, eligible list, cc_trust_profile).
-- 2. LoadBoot Protected = a staff call + 72 hours before any restriction, suspension or deactivation (Amazon AHA).
--    app_private.health_protected_calls + public.cc_health_protected_call (staff log the call; the carrier is emailed
--    the 72-hour window). cc_health_action refuses restricted / suspended / deactivated for a Protected carrier until a
--    call logged within 30 days is at least 72 hours old. Not covered (as in AHA): holds and zero-tolerance items
--    (an upheld Critical item in the last 365 days skips the rule).
-- 3. cc_health_queue gets a "Protected: call first" row (and the running 72-hour window).
-- 4. cc_my_account_health returns `rewards` (progress for both: targets met, loads, days at 400+, the call window).
-- 5. Reward earned / lost emails (catalog, opt-out allowed, only once the policy is live, at most one per badge per 7 days)
--    + the Protected call email (account_critical).
--
-- New public function: cc_health_protected_call (revoked from public, anon; granted to authenticated) -> the anon
-- SECURITY DEFINER list is unchanged. Everything else is app_private, revoked from public/anon/authenticated.
-- Anchor patches read the live body and abort unless the anchor is found exactly once; each skips itself when its
-- marker is already present (safe to re-run). Prod order: after bl_health_0714.

-- ---------------------------------------------------------------- 0 · patch helper (session only)
create or replace function pg_temp.lb_patch(p_fn regprocedure, p_anchor text, p_new text, p_marker text, p_tag text)
returns void language plpgsql as $h$
declare d text; k int;
begin
  d := pg_get_functiondef(p_fn);
  if position(p_marker in d) > 0 then raise notice 'bl_health_0715: % already applied', p_tag; return; end if;
  k := (length(d) - length(replace(d, p_anchor, ''))) / length(p_anchor);
  if k <> 1 then raise exception 'bl_health_0715: % anchor found % times in %', p_tag, k, p_fn; end if;
  execute replace(d, p_anchor, p_new);
end $h$;

-- ---------------------------------------------------------------- 1 · settings (policy version 1)
update app_private.health_policy_version
   set settings = jsonb_set(jsonb_set(settings,
         '{rewards,protected}', coalesce(settings->'rewards'->'protected', '{}'::jsonb)
                                || '{"call_hours":72,"call_valid_days":30}'::jsonb),
         '{rewards,top_carrier}', coalesce(settings->'rewards'->'top_carrier', '{}'::jsonb)
                                || '{"broker_badge":true,"perks":["badge_to_brokers"]}'::jsonb)
 where version = 1;

-- ---------------------------------------------------------------- 2 · data
create table if not exists app_private.health_protected_calls (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  called_by   uuid,
  called_at   timestamptz not null default now(),
  reached     boolean not null,
  note        text not null,
  window_ends timestamptz not null
);
create index if not exists health_protected_calls_org_idx on app_private.health_protected_calls(org_id, called_at desc);
alter table app_private.health_protected_calls enable row level security;
revoke all on app_private.health_protected_calls from public, anon, authenticated;

create table if not exists app_private.health_reward_events (
  id       bigserial primary key,
  org_id   uuid not null references public.organizations(id) on delete cascade,
  badge    text not null check (badge in ('top_carrier','protected')),
  change   text not null check (change in ('earned','lost')),
  notified boolean not null default false,
  at       timestamptz not null default now()
);
create index if not exists health_reward_events_org_idx on app_private.health_reward_events(org_id, badge, at desc);
alter table app_private.health_reward_events enable row level security;
revoke all on app_private.health_reward_events from public, anon, authenticated;

-- ---------------------------------------------------------------- 3 · helpers
-- The latest Protected call that still counts (within call_valid_days), or null.
create or replace function app_private.health_protected_window(p_org uuid) returns jsonb
language sql stable security definer set search_path = app_private, public as $f$
  select jsonb_build_object('called_at', k.called_at, 'window_ends', k.window_ends, 'reached', k.reached,
           'open', k.window_ends > now(), 'step_allowed_from', k.window_ends)
    from app_private.health_protected_calls k
   where k.org_id = p_org
     and k.called_at > now() - make_interval(days => coalesce((app_private.health_policy_current()->'settings'->'rewards'->'protected'->>'call_valid_days')::int, 30))
   order by k.called_at desc limit 1;
$f$;
revoke all on function app_private.health_protected_window(uuid) from public, anon, authenticated;

-- Progress towards both rewards, for the carrier page (and Carrier 360 through cc_my_account_health(p_org)).
create or replace function app_private.health_rewards(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare pc jsonb := app_private.health_policy_current(); s jsonb; h record;
  v_met int := 0; v_graded int := 0; v_total int := 5; v_del90 int; v_need int; v_days int; v_above int; v_below int;
  v_maxbelow int; v_rating int; v_hi int; v_paused boolean;
begin
  s := pc->'settings'->'rewards';
  select * into h from app_private.carrier_health_current where org_id = p_org;
  if h is null then return null; end if;

  select count(*) filter (where e.value->>'state' = 'green'), count(*) filter (where e.value->>'state' <> 'not_graded'), count(*)
    into v_met, v_graded, v_total
    from jsonb_each(coalesce(h.metrics, '{}'::jsonb)) e where e.key <> '_window';
  select count(*) into v_del90 from app_private.trips
   where carrier_id = p_org and status in ('delivered','invoiced') and coalesce(delivered_at, created_at) > now() - interval '90 days';
  v_need := coalesce((s->'top_carrier'->>'min_loads_90d')::int, 10);
  v_paused := exists (select 1 from app_private.health_actions a where a.org_id = p_org and a.level = 'restricted' and a.status = 'active');

  v_days := coalesce((s->'protected'->>'days')::int, 90);
  v_rating := coalesce((s->'protected'->>'rating')::int, 400);
  v_maxbelow := coalesce((s->'protected'->>'max_days_below')::int, 10);
  select count(*) filter (where r.rating >= v_rating), count(*) filter (where r.rating < v_rating)
    into v_above, v_below
    from app_private.health_rating_history r where r.org_id = p_org and r.as_of > current_date - v_days;
  select count(*) into v_hi from jsonb_array_elements(coalesce(h.items, '[]'::jsonb)) i
   where i.value->>'kind' = 'violation' and i.value->>'severity' in ('high','critical');

  return jsonb_build_object(
    'live', coalesce((pc->>'live')::boolean, false),
    'top_carrier', jsonb_build_object(
      'earned', coalesce(h.badges ? 'top_carrier', false), 'paused', v_paused,
      'targets_met', v_met, 'targets_graded', v_graded, 'targets_total', v_total,
      'loads_90d', v_del90, 'loads_needed', v_need, 'loads_to_go', greatest(v_need - v_del90, 0),
      'band_ok', h.band = 'healthy', 'open_items', jsonb_array_length(coalesce(h.items, '[]'::jsonb)),
      'perks', jsonb_build_array('Top Carrier badge next to your name wherever brokers see your facts')),
    'protected', jsonb_build_object(
      'earned', coalesce(h.badges ? 'protected', false),
      'rating_needed', v_rating, 'rating_now', h.rating, 'days_window', v_days,
      'days_at_or_above', v_above, 'days_needed', v_days - v_maxbelow, 'days_below', v_below, 'max_days_below', v_maxbelow,
      'open_high_items', v_hi,
      'call_hours', coalesce((s->'protected'->>'call_hours')::int, 72),
      'call', app_private.health_protected_window(p_org),
      'perks', jsonb_build_array('A call from a person at LoadBoot before any booking limit, suspension or deactivation',
                                 coalesce(s->'protected'->>'call_hours', '72') || ' hours after that call to work it out with us first'),
      'not_covered', jsonb_build_array('Holds (compliance, verification) - they lift as soon as the cause is fixed',
                                       'Zero-tolerance (Critical) items')));
end $f$;
revoke all on function app_private.health_rewards(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 4 · brokers see the Top Carrier badge
create or replace function app_private.carrier_broker_facts(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare m jsonb; v_deliv int; v_open boolean; v_graded boolean; v_top boolean;
begin
  v_open := coalesce((app_private.health_gate(p_org, null)->>'ok')::boolean, false);
  select count(*) into v_deliv from app_private.trips t where t.carrier_id = p_org and t.status in ('delivered', 'invoiced');
  select h.metrics->'on_time_delivery', coalesce(h.badges ? 'top_carrier', false) into m, v_top
    from app_private.carrier_health_current h where h.org_id = p_org;
  v_graded := m is not null and coalesce(m->>'state', 'not_graded') <> 'not_graded' and (m->>'value') is not null;
  -- bl_health_0715: the badge is a perk - only once the policy is live, while open to book, paused during a restriction
  v_top := coalesce(v_top, false) and v_open
           and coalesce((app_private.health_policy_current()->>'live')::boolean, false)
           and coalesce((app_private.health_policy_current()->'settings'->'rewards'->'top_carrier'->>'broker_badge')::boolean, true)
           and not exists (select 1 from app_private.health_actions a where a.org_id = p_org and a.level = 'restricted' and a.status = 'active');
  return jsonb_build_object('open_to_book', v_open, 'delivered_loads', v_deliv,
    'on_time_pct', case when v_graded then round((m->>'value')::numeric) end,
    'on_time_basis', case when v_graded then 'last ' || coalesce(m->>'denominator', '?') || ' delivered loads'
                          else 'shown after ' || coalesce(m->>'min_loads', '5') || ' delivered loads' end,
    'top_carrier', v_top);
end $f$;
revoke all on function app_private.carrier_broker_facts(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 5 · staff log the Protected call
create or replace function public.cc_health_protected_call(p_org uuid, p_reached boolean, p_note text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := app_private.health_policy_current()->'settings'; v_hours int; v_ends timestamptz; v_id uuid; w jsonb;
  v_title text; v_intro text;
begin
  if not public.has_global_permission('carriers.approve') then raise exception 'not authorized' using errcode = '42501'; end if;
  if (select kind from public.organizations where id = p_org) is distinct from 'carrier' then raise exception 'Carrier not found' using errcode = '22023'; end if;
  if not exists (select 1 from app_private.carrier_health_current c where c.org_id = p_org and c.badges ? 'protected') then
    raise exception 'This carrier is not LoadBoot Protected - no call is required before a step' using errcode = '22023'; end if;
  if length(trim(coalesce(p_note, ''))) < 15 then
    raise exception 'Write what the carrier needs to fix (at least 15 characters). The carrier reads it.' using errcode = '22023'; end if;
  w := app_private.health_protected_window(p_org);
  if w is not null and (w->>'open')::boolean then
    raise exception 'A 72-hour window from an earlier call is still running until % CT',
      to_char((w->>'window_ends')::timestamptz at time zone 'America/Chicago', 'Mon DD HH12:MI AM') using errcode = '22023'; end if;

  v_hours := coalesce((s->'rewards'->'protected'->>'call_hours')::int, 72);
  v_ends := now() + make_interval(hours => v_hours);
  insert into app_private.health_protected_calls(org_id, called_by, reached, note, window_ends)
  values (p_org, auth.uid(), coalesce(p_reached, false), trim(p_note), v_ends) returning id into v_id;

  v_title := case when coalesce(p_reached, false) then 'Thanks for talking with us' else 'We tried to call you about your account' end;
  v_intro := 'Your account is LoadBoot Protected, so a person calls you before any booking limit. You have '
             || v_hours || ' hours to work it out with us. Nothing changes on your account in that time.';
  perform app_private.health_notify(p_org, 'health.protected_call', 'LoadBoot Protected: ' || v_hours || ' hours to work it out with us', jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'LoadBoot Protected', 'tone', 'info'),
      'title', v_title, 'intro', v_intro,
      'facts', jsonb_build_array(
         jsonb_build_object('k', case when coalesce(p_reached, false) then 'We spoke on' else 'We called on' end,
                            'v', to_char(now() at time zone 'America/Chicago', 'Mon DD, YYYY HH12:MI AM') || ' CT'),
         jsonb_build_object('k', 'Your window ends', 'v', to_char(v_ends at time zone 'America/Chicago', 'Mon DD, YYYY HH12:MI AM') || ' CT')),
      'card', jsonb_build_object('title', 'What needs attention', 'tone', 'warning', 'items', jsonb_build_array(trim(p_note))),
      'step', jsonb_build_object('title', 'Your next step', 'text', 'Open Account Health and send a plan of action or fix the items shown. Reply to this email or call us if anything is unclear.'),
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
    v_title, v_intro, 'warning', 'hprot:' || v_id);
  perform app_private.log_audit('health.protected_call', 'org', p_org::text, p_org,
    case when coalesce(p_reached, false) then 'Protected call (reached): ' else 'Protected call (not reached): ' end || trim(p_note),
    jsonb_build_object('call', v_id, 'window_ends', v_ends));
  return jsonb_build_object('ok', true, 'id', v_id, 'window_ends', v_ends);
end $f$;
revoke all on function public.cc_health_protected_call(uuid, boolean, text) from public, anon;
grant execute on function public.cc_health_protected_call(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- 6 · the rule inside cc_health_action
select pg_temp.lb_patch('public.cc_health_action(uuid,text,text,jsonb)'::regprocedure,
  $a$  v_eff := now() + case p_level$a$,
  $a$  -- bl_health_0715: LoadBoot Protected - a logged staff call, then 72 hours, before restriction / suspension / deactivation
  if p_level in ('restricted','suspended','deactivated') and not v_crit
     and exists (select 1 from app_private.carrier_health_current c where c.org_id = p_org and c.badges ? 'protected') then
    if app_private.health_protected_window(p_org) is null then
      raise exception 'This carrier is LoadBoot Protected. Call them first and log it (Protected call), then wait % hours before this step.',
        coalesce(s->'rewards'->'protected'->>'call_hours', '72') using errcode = '22023';
    elsif (app_private.health_protected_window(p_org)->>'open')::boolean then
      raise exception 'This carrier is LoadBoot Protected. The window from your call ends % CT; this step can be approved after that.',
        to_char((app_private.health_protected_window(p_org)->>'window_ends')::timestamptz at time zone 'America/Chicago', 'Mon DD HH12:MI AM') using errcode = '22023';
    end if;
  end if;
  v_eff := now() + case p_level$a$,
  'bl_health_0715', 'cc_health_action protected');

-- ---------------------------------------------------------------- 7 · CC queue: "Protected: call first"
select pg_temp.lb_patch('public.cc_health_queue(uuid)'::regprocedure,
  $a$    select 'suggest', h.org_id, null,$a$,
  $a$    -- bl_health_0715: a Protected carrier where a step may be due - call first, then 72 hours
    select case when (app_private.health_protected_window(h.org_id)->>'open')::boolean then 'protected_window' else 'protected_call' end,
           h.org_id, null,
           case when (app_private.health_protected_window(h.org_id)->>'open')::boolean then 'Protected: 72-hour window running'
                else 'Protected: call before any booking limit' end,
           case when (app_private.health_protected_window(h.org_id)->>'open')::boolean
                then 'Called; restriction, suspension or deactivation can be approved once the window ends.'
                else 'LoadBoot Protected carrier (rating ' || h.rating || '). Call them, log the call here, then wait 72 hours before any step.' end,
           (app_private.health_protected_window(h.org_id)->>'window_ends')::timestamptz, null::uuid, null
      from app_private.carrier_health_current h
     where h.badges ? 'protected'
       and (h.band in ('at_risk','critical') or exists (select 1 from jsonb_array_elements(h.items) i where i.value->>'kind' = 'metric')
            or exists (select 1 from app_private.health_actions a where a.org_id = h.org_id and a.status = 'proposed'
                        and a.level in ('restricted','suspended','deactivated')))
       and (app_private.health_protected_window(h.org_id) is null or (app_private.health_protected_window(h.org_id)->>'open')::boolean)
    union all
    select 'suggest', h.org_id, null,$a$,
  'bl_health_0715', 'cc_health_queue protected');

-- ---------------------------------------------------------------- 8 · carrier page: rewards progress
select pg_temp.lb_patch('public.cc_my_account_health(uuid)'::regprocedure,
  $a$'badges', h->'badges', 'holds', h->'holds',$a$,
  $a$'badges', h->'badges', 'rewards', app_private.health_rewards(v_org), -- bl_health_0715
    'holds', h->'holds',$a$,
  'bl_health_0715', 'cc_my_account_health rewards');

-- the carrier's "What brokers see" card + the broker's trust profile show the same badge
select pg_temp.lb_patch('public.cc_trust_profile(uuid)'::regprocedure,
  $a$    'on_time_basis', case when o.kind = 'carrier' then app_private.carrier_broker_facts(o.id)->>'on_time_basis' end,$a$,
  $a$    'on_time_basis', case when o.kind = 'carrier' then app_private.carrier_broker_facts(o.id)->>'on_time_basis' end,
    'top_carrier', case when o.kind = 'carrier' then (app_private.carrier_broker_facts(o.id)->>'top_carrier')::boolean end, -- bl_health_0715$a$,
  'bl_health_0715', 'cc_trust_profile top_carrier');

-- ---------------------------------------------------------------- 9 · earned / lost emails
create or replace function app_private.health_reward_changed() returns trigger
language plpgsql security definer set search_path = app_private, public as $f$
declare b text; c text; v_recent boolean; v_key text; v_sub text; v_title text; v_intro text; v_items jsonb;
begin
  begin
    if not coalesce((app_private.health_policy_current()->>'live')::boolean, false) then return new; end if;
    foreach b in array array['top_carrier','protected'] loop
      c := case when coalesce(new.badges ? b, false) and not coalesce(old.badges ? b, false) then 'earned'
                when coalesce(old.badges ? b, false) and not coalesce(new.badges ? b, false) then 'lost' end;
      continue when c is null;
      v_recent := exists (select 1 from app_private.health_reward_events e where e.org_id = new.org_id and e.badge = b
                           and e.notified and e.at > now() - interval '7 days');
      insert into app_private.health_reward_events(org_id, badge, change, notified) values (new.org_id, b, c, not v_recent);
      continue when v_recent;
      v_key := 'health.' || b || '_' || c;
      if b = 'top_carrier' and c = 'earned' then
        v_sub := 'You are a LoadBoot Top Carrier'; v_title := 'You earned Top Carrier';
        v_intro := 'Every performance metric is on target, you delivered enough loads in the last 90 days and nothing is open on your account.';
        v_items := jsonb_build_array('Brokers now see a Top Carrier badge next to your name', 'It stays while you keep the metrics on target and the account clean');
      elsif b = 'top_carrier' then
        v_sub := 'Your Top Carrier badge is paused'; v_title := 'Top Carrier paused';
        v_intro := 'A metric moved off target, an item opened, or fewer loads were delivered in the last 90 days. Nothing else changes on your account.';
        v_items := jsonb_build_array('Brokers no longer see the Top Carrier badge', 'It comes back on its own once the targets are met again');
      elsif c = 'earned' then
        v_sub := 'Your account is now LoadBoot Protected'; v_title := 'You are LoadBoot Protected';
        v_intro := 'Your rating stayed at 400 or more for 90 days with no open High or Critical items.';
        v_items := jsonb_build_array('A person at LoadBoot calls you before any booking limit, suspension or deactivation',
                                     'You then have 72 hours to work it out with us', 'Holds and zero-tolerance items are not covered');
      else
        v_sub := 'Your account is no longer LoadBoot Protected'; v_title := 'LoadBoot Protected has ended';
        v_intro := 'Your rating went below 400 for more than 10 of the last 90 days, or a High or Critical item opened.';
        v_items := jsonb_build_array('Steps now follow the normal notice in the Carrier Health Policy', 'You can earn it again: 90 days at 400 or more');
      end if;
      perform app_private.health_notify(new.org_id, v_key, v_sub, jsonb_build_object(
          'eyebrow', jsonb_build_object('text', case when b = 'top_carrier' then 'Top Carrier' else 'LoadBoot Protected' end,
                                        'tone', case when c = 'earned' then 'success' else 'warning' end),
          'title', v_title, 'intro', v_intro,
          'card', jsonb_build_object('title', 'What this means', 'tone', case when c = 'earned' then 'success' else 'info' end, 'items', v_items),
          'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
        v_title, v_intro, case when c = 'earned' then 'success' else 'info' end,
        'hrew:' || new.org_id || ':' || b || ':' || c || ':' || to_char(now(), 'YYYYMMDD'));
    end loop;
  exception when others then null; -- a reward email must never break a health refresh
  end;
  return new;
end $f$;
revoke all on function app_private.health_reward_changed() from public, anon, authenticated;
drop trigger if exists trg_health_reward_changed on app_private.carrier_health_current;
create trigger trg_health_reward_changed after update of badges on app_private.carrier_health_current
  for each row when (old.badges is distinct from new.badges) execute function app_private.health_reward_changed();

-- ---------------------------------------------------------------- 10 · catalog (CLAUDE.md §6)
insert into app_private.email_catalog as c
  (key, name, purpose, class, audience_role, trigger_type, trigger_source, cadence, cap_note, stop_condition,
   preference_group, unsub_allowed, status, cc_deep_link, owner_note, sms_enabled, sms_text)
values
  ('health.protected_call', 'Account Health: Protected call - 72 hours', 'A Protected carrier was called (or we tried) before any booking limit; tells them the 72-hour window and what needs attention.',
   'T', 'carrier', 'event', 'public.cc_health_protected_call (CC Carrier 360 / Account Health queue)', 'per call', 'one per call; one open window at a time', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0715).', true, 'LoadBoot: your account is Protected. We called about your account - you have 72 hours to work it out with us. Details: https://loadboot.com/app/carrier/#health'),
  ('health.top_carrier_earned', 'Account Health: Top Carrier earned', 'All metrics on target, enough loads in 90 days, no open items: brokers now see the Top Carrier badge.',
   'O', 'carrier', 'event', 'app_private.health_reward_changed (trigger on carrier_health_current.badges)', 'on change', 'max one per badge per 7 days; only once the policy is live', 'badge lost or unsubscribed', 'compliance', true, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0715).', false, null),
  ('health.top_carrier_lost', 'Account Health: Top Carrier paused', 'The carrier no longer meets Top Carrier; the badge is hidden from brokers until it is met again.',
   'O', 'carrier', 'event', 'app_private.health_reward_changed (trigger on carrier_health_current.badges)', 'on change', 'max one per badge per 7 days; only once the policy is live', 'badge earned again or unsubscribed', 'compliance', true, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0715).', false, null),
  ('health.protected_earned', 'Account Health: LoadBoot Protected earned', '90 days at 400+, no open High/Critical items: a staff call and 72 hours before any step.',
   'O', 'carrier', 'event', 'app_private.health_reward_changed (trigger on carrier_health_current.badges)', 'on change', 'max one per badge per 7 days; only once the policy is live', 'badge lost or unsubscribed', 'compliance', true, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0715).', false, null),
  ('health.protected_lost', 'Account Health: LoadBoot Protected ended', 'The carrier no longer qualifies for Protected; steps follow the normal notice again.',
   'O', 'carrier', 'event', 'app_private.health_reward_changed (trigger on carrier_health_current.badges)', 'on change', 'max one per badge per 7 days; only once the policy is live', 'badge earned again or unsubscribed', 'compliance', true, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0715).', false, null)
on conflict (key) do update set
  name = excluded.name, purpose = excluded.purpose, class = excluded.class, audience_role = excluded.audience_role,
  trigger_type = excluded.trigger_type, trigger_source = excluded.trigger_source, cadence = excluded.cadence,
  cap_note = excluded.cap_note, stop_condition = excluded.stop_condition, preference_group = excluded.preference_group,
  unsub_allowed = excluded.unsub_allowed, status = excluded.status, cc_deep_link = excluded.cc_deep_link,
  owner_note = excluded.owner_note, sms_enabled = excluded.sms_enabled, sms_text = excluded.sms_text;
