-- bl_health_0703 · Carrier Account Health engine, Phase 2: the engine, in SHADOW mode.
-- Computes the 0-1000 rating, the five metrics (last 20 loads within 180 days, graded from 5 loads), holds, the ladder
-- level, badges and a forecast into app_private.carrier_health_current. Shadow = no policy version is published with an
-- effective date yet; carriers see nothing new and nothing is gated. Staff read it with public.cc_health_engine(org).
--
-- Rules (all numbers come from health_policy_version.settings):
--   rating = start (300) + 5 per clean delivered load in 180 days - points of live ledger items - 75 per enforced metric
--            in breach at the last weekly lock; clamped 0..1000; ANY live Critical item = 0.
--   live item = status open/disputed/upheld, not past expires_at. A FIRST dispute on a Low/Medium item pauses its points.
--   legacy severities: warning = low, violation = medium.  Repeat of the same policy within 180 days steps one level up
--   (stored in effective_severity when the item is issued - Phase 4); the engine reads effective_severity first.
--   trips cancelled by anyone but the carrier, and trips with an approved exclusion, are left out of every metric.
--   holds: compliance (missing/expired mandatory document) and any active verification/safety action. Holds cost no points.
-- Triggers refresh the row when a ledger item or a trip status changes; cron refreshes all carriers daily (06:37 UTC)
-- and locks weekly metric snapshots on Monday (06:47 UTC). Every refresh failure is swallowed so it can never block a trip.
--
-- New public function: cc_health_engine(uuid) - staff only; execute revoked from public, anon (anon list unchanged).

create table if not exists app_private.health_rating_history (
  org_id  uuid not null references public.organizations(id) on delete cascade,
  as_of   date not null,
  rating  int  not null,
  band    text not null,
  level   text not null,
  primary key (org_id, as_of)
);
alter table app_private.health_rating_history enable row level security;
revoke all on app_private.health_rating_history from public, anon, authenticated;

-- ---------------------------------------------------------------- settings: live version, or the newest draft in shadow
create or replace function app_private.health_policy_current() returns jsonb
language sql stable security definer set search_path = app_private, public as $f$
  select jsonb_build_object('version', v.version, 'status', v.status, 'effective_from', v.effective_from,
           'live', (v.status = 'published' and v.effective_from is not null and v.effective_from <= current_date),
           'settings', v.settings)
    from app_private.health_policy_version v
   order by (v.status = 'published' and v.effective_from is not null and v.effective_from <= current_date) desc,
            (v.status = 'published') desc, v.version desc
   limit 1
$f$;

-- ---------------------------------------------------------------- metrics for one carrier
create or replace function app_private.health_metrics(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare
  pc jsonb := app_private.health_policy_current(); s jsonb; m jsonb;
  v_win int; v_days int; v_min int; out jsonb := '{}'::jsonb;
  v_trips uuid[]; n_book int; n_fall int; n_pk int; n_pk_ok int; n_dl int; n_dl_ok int; n_trk_den int; n_trk int;
  n_del int; n_def int; n_raters int; v_val numeric; v_state text; k text; num int; den int; ids uuid[];
  g_pk int; g_dl int; free_min int; free_hrs int; trk_h int;
begin
  s := pc->'settings'; m := s->'metrics';
  v_win := coalesce((m->>'window_loads')::int, 20); v_days := coalesce((m->>'window_days')::int, 180);
  v_min := coalesce((m->>'min_loads')::int, 5);
  g_pk := coalesce((m->'on_time_pickup'->>'grace_minutes')::int, 15);
  g_dl := coalesce((m->'on_time_delivery'->>'grace_minutes')::int, 15);
  free_min := coalesce((m->'fall_off'->>'free_cancel_minutes')::int, 15);
  free_hrs := coalesce((m->'fall_off'->>'free_cancel_hours_before_pickup')::int, 24);
  trk_h := coalesce((m->'tracking'->>'start_hours_before')::int, 2);

  -- the window: last N loads within D days that the carrier ran or the carrier itself cancelled, minus approved
  -- exclusions for 'all'. Loads cancelled by the broker, shipper, LoadBoot or nobody are not the carrier's loads.
  select coalesce(array_agg(id order by created_at desc), '{}') into v_trips from (
    select t.id, t.created_at from app_private.trips t
     where t.carrier_id = p_org and t.created_at > now() - make_interval(days => v_days)
       and (t.status in ('delivered','invoiced') or (t.status in ('cancelled','canceled') and t.cancelled_by = 'carrier'))
       and not exists (select 1 from app_private.health_exclusions x where x.trip_id = t.id and x.metric = 'all' and x.status = 'approved')
     order by t.created_at desc limit v_win) w;

  -- fall-off: carrier cancels that were not free + no-shows on the ledger, over every load in the window
  select count(*),
         count(*) filter (where (t.status in ('cancelled','canceled') and coalesce(t.cancel_no_penalty,false) = false
                                  and coalesce(t.cancel_at, t.updated_at) > t.created_at + make_interval(mins => free_min)
                                  and (t.scheduled_pickup is null or t.scheduled_pickup - coalesce(t.cancel_at, t.updated_at) < make_interval(hours => free_hrs)))
                               or exists (select 1 from app_private.account_violations v where v.trip_id = t.id and v.policy_key = 'no_show'
                                            and v.status in ('open','upheld','disputed')))
    into n_book, n_fall
    from app_private.trips t where t.id = any(v_trips)
     and not exists (select 1 from app_private.health_exclusions x where x.trip_id = t.id and x.metric = 'fall_off' and x.status = 'approved');

  -- on-time pickup: appointment pickups with an Arrive check-in, + grace
  select count(*), count(*) filter (where da.first_arrive <= t.scheduled_pickup + make_interval(mins => g_pk))
    into n_pk, n_pk_ok
    from app_private.trips t
    join lateral (select min(d.arrived_at) first_arrive from app_private.trip_dwell_events d where d.trip_id = t.id and d.stop_type = 'pickup') da on da.first_arrive is not null
   where t.id = any(v_trips) and t.status in ('delivered','invoiced') and t.pickup_mode = 'appointment' and t.scheduled_pickup is not null
     and not exists (select 1 from app_private.health_exclusions x where x.trip_id = t.id and x.metric = 'on_time_pickup' and x.status = 'approved');

  -- on-time delivery: appointment loads with a scheduled delivery, + grace
  select count(*), count(*) filter (where t.delivered_at <= t.scheduled_delivery + make_interval(mins => g_dl))
    into n_dl, n_dl_ok
    from app_private.trips t
   where t.id = any(v_trips) and t.status in ('delivered','invoiced') and t.pickup_mode = 'appointment' and t.scheduled_delivery is not null
     and t.delivered_at is not null
     and not exists (select 1 from app_private.health_exclusions x where x.trip_id = t.id and x.metric = 'on_time_delivery' and x.status = 'approved');

  -- tracking: a location ping at least N hours before the pickup appointment (or before departure for FCFS loads)
  -- and one within N hours of delivery
  select count(*),
         count(*) filter (where tl.first_at is not null
                            and tl.first_at <= coalesce(t.scheduled_pickup - make_interval(hours => trk_h), t.started_at, t.dispatched_at, tl.first_at)
                            and tl.last_at >= coalesce(t.delivered_at, tl.last_at) - make_interval(hours => trk_h))
    into n_trk_den, n_trk
    from app_private.trips t
    left join lateral (select min(l.created_at) first_at, max(l.created_at) last_at from app_private.trip_locations l where l.trip_id = t.id) tl on true
   where t.id = any(v_trips) and t.status in ('delivered','invoiced')
     and not exists (select 1 from app_private.health_exclusions x where x.trip_id = t.id and x.metric = 'tracking' and x.status = 'approved');

  -- defects: a live cargo-claim item, or a 1-2 star rating with a stated reason. Ratings count only when the low ratings
  -- come from 2+ different raters (one unhappy broker cannot sink a carrier); claims are staff-verified so always count.
  select count(*) filter (where t.status in ('delivered','invoiced')) into n_del from app_private.trips t where t.id = any(v_trips);
  select count(distinct pr.rater_org) into n_raters from app_private.party_ratings pr
   where pr.trip_id = any(v_trips) and pr.rated_org = p_org and pr.stars <= 2 and coalesce(trim(pr.comment),'') <> '';
  select count(*) into n_def from app_private.trips t
   where t.id = any(v_trips) and t.status in ('delivered','invoiced')
     and not exists (select 1 from app_private.health_exclusions x where x.trip_id = t.id and x.metric = 'defect_rate' and x.status = 'approved')
     and (exists (select 1 from app_private.account_violations v where v.trip_id = t.id and v.policy_key in ('cargo_claim_high','cargo_claim_medium')
                    and v.status in ('open','upheld') and coalesce(v.dispute_deadline, v.created_at) <= now())
          or (n_raters >= coalesce((m->'defect_rate'->>'min_distinct_raters')::int, 2)
              and exists (select 1 from app_private.party_ratings pr where pr.trip_id = t.id and pr.rated_org = p_org and pr.stars <= 2
                            and coalesce(trim(pr.comment),'') <> '' and pr.created_at <= now() - make_interval(days => coalesce((s->>'dispute_window_days')::int, 7)))));

  foreach k in array array['fall_off','on_time_pickup','on_time_delivery','tracking','defect_rate'] loop
    num := case k when 'fall_off' then n_fall when 'on_time_pickup' then n_pk_ok when 'on_time_delivery' then n_dl_ok when 'tracking' then n_trk else n_def end;
    den := case k when 'fall_off' then n_book when 'on_time_pickup' then n_pk when 'on_time_delivery' then n_dl when 'tracking' then n_trk_den else n_del end;
    v_val := case when coalesce(den,0) > 0 then round(num::numeric / den * 100, 1) end;
    if coalesce(den,0) < v_min then v_state := 'not_graded';
    elsif (m->k->>'dir') = 'max' then
      v_state := case when v_val <= (m->k->>'target')::numeric then 'green' when v_val <= (m->k->>'floor')::numeric then 'amber' else 'red' end;
    else
      v_state := case when v_val >= (m->k->>'target')::numeric then 'green' when v_val >= (m->k->>'floor')::numeric then 'amber' else 'red' end;
    end if;
    out := out || jsonb_build_object(k, jsonb_build_object('label', m->k->>'label', 'dir', m->k->>'dir', 'numerator', coalesce(num,0),
             'denominator', coalesce(den,0), 'value', v_val, 'target', (m->k->>'target')::numeric, 'floor', (m->k->>'floor')::numeric,
             'state', v_state, 'min_loads', v_min, 'window_loads', v_win));
  end loop;
  return out || jsonb_build_object('_window', jsonb_build_object('trip_ids', to_jsonb(v_trips), 'loads', coalesce(array_length(v_trips,1),0)));
end $f$;

-- ---------------------------------------------------------------- the whole engine for one carrier
create or replace function app_private.health_compute(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare
  pc jsonb := app_private.health_policy_current(); s jsonb; v_ver int; v_live boolean;
  v_start int; v_bonus int; v_clean int; v_rating int; v_critical boolean := false;
  v_items jsonb := '[]'::jsonb; v_metrics jsonb; v_locked jsonb := '{}'::jsonb; v_breach int := 0; v_holds jsonb := '[]'::jsonb;
  v_band text; v_level text; v_forecast jsonb; v_badges jsonb := '[]'::jsonb; v_restr jsonb; v_act record;
  v_pts_low int; v_pts_med int; v_pts_high int; v_ded int := 0; r record; v_sev text; v_pts int; v_exp timestamptz;
  v_first_dispute boolean; n_missing int := 0; n_expired int := 0; v_status text; v_near boolean := false; k text;
  v_del90 int; v_stars numeric; v_nstars int; v_open_hi int := 0;
begin
  s := pc->'settings'; v_ver := (pc->>'version')::int; v_live := coalesce((pc->>'live')::boolean, false);
  v_start := coalesce((s->>'start')::int, 300); v_bonus := coalesce((s->>'clean_load_bonus')::int, 5);
  v_pts_low := coalesce((s->'points'->>'low')::int, 25); v_pts_med := coalesce((s->'points'->>'medium')::int, 75);
  v_pts_high := coalesce((s->'points'->>'high')::int, 150);
  select status into v_status from public.organizations where id = p_org;

  -- 1 · ledger items
  for r in
    select v.*, p.title p_title, p.category p_cat, p.fixable p_fix, p.age_out_days p_age, p.education p_edu
      from app_private.account_violations v
      left join app_private.health_policy p on p.key = v.policy_key and p.version = coalesce(v.policy_version, v_ver)
     where v.org_id = p_org and v.status in ('open','disputed','upheld') and v.resolved_at is null
     order by v.created_at desc
  loop
    v_sev := coalesce(r.effective_severity, case r.severity when 'warning' then 'low' when 'violation' then 'medium' else r.severity end);
    v_exp := coalesce(r.expires_at, r.created_at + make_interval(days => coalesce(r.p_age, (s->'age_out_days'->>v_sev)::int, 180)));
    continue when v_exp <= now();
    v_pts := case v_sev when 'low' then v_pts_low when 'medium' then v_pts_med when 'high' then v_pts_high else 0 end;
    -- a carrier's first dispute on a Low/Medium item pauses its points while it is open
    v_first_dispute := r.status = 'disputed' and v_sev in ('low','medium') and coalesce((s->>'first_dispute_pauses_points')::boolean, true)
      and not exists (select 1 from app_private.account_violations o where o.org_id = p_org and o.status in ('upheld','overturned','disputed')
                        and o.id <> r.id and o.created_at < r.created_at and o.decided_at is not null);
    if v_first_dispute then v_pts := 0; end if;
    if v_sev = 'critical' then v_critical := true; end if;
    if v_sev = 'high' then v_open_hi := v_open_hi + 1; end if;
    v_ded := v_ded + v_pts;
    v_items := v_items || jsonb_build_object('id', r.id, 'kind', 'violation', 'policy_key', r.policy_key,
      'title', coalesce(r.p_title, initcap(r.kind) || ' item'), 'category', coalesce(r.p_cat, r.kind), 'severity', v_sev,
      'points', case when v_sev = 'critical' then null else v_pts end, 'points_paused', v_first_dispute,
      'note', r.note, 'trip_id', r.trip_id, 'status', r.status, 'created_at', r.created_at, 'expires_at', v_exp,
      'dispute_deadline', r.dispute_deadline,
      'can_dispute', r.status = 'open' and (r.dispute_deadline is null or r.dispute_deadline > now()),
      'fixable', coalesce(r.p_fix, false), 'education', r.p_edu);
  end loop;

  -- 2 · metrics now (forecast) and at the last weekly lock (what counts)
  v_metrics := app_private.health_metrics(p_org);
  select coalesce(jsonb_object_agg(sn.metric, jsonb_build_object('state', sn.state, 'value', sn.value, 'as_of', sn.as_of)), '{}'::jsonb)
    into v_locked
    from (select distinct on (metric) metric, state, value, as_of from app_private.health_metric_snapshot
           where org_id = p_org and locked order by metric, as_of desc) sn;
  foreach k in array array['fall_off','on_time_pickup','on_time_delivery','tracking','defect_rate'] loop
    if v_locked->k->>'state' = 'red' then
      v_breach := v_breach + 1; v_ded := v_ded + v_pts_med;
      v_items := v_items || jsonb_build_object('id', null, 'kind', 'metric', 'policy_key', 'performance_target_missed',
        'title', (v_metrics->k->>'label') || ' below its floor', 'category', 'performance', 'severity', 'medium', 'points', v_pts_med,
        'metric', k, 'value', v_locked->k->'value', 'as_of', v_locked->k->'as_of', 'status', 'open', 'fixable', true,
        'can_dispute', false, 'education', 'The points come back at the first weekly check where the metric is back above its floor.');
    end if;
    if (v_metrics->k->>'state') in ('amber','red') or (v_metrics->k->>'state' = 'green' and v_metrics->k->>'value' is not null and
        abs((v_metrics->k->>'value')::numeric - (v_metrics->k->>'floor')::numeric) <= coalesce((s->'ladder'->>'heads_up_margin')::numeric, 5)) then
      v_near := true;
    end if;
  end loop;

  -- 3 · clean-load bonus: delivered loads in 180 days with no ledger item and no low rating
  select count(*) into v_clean from app_private.trips t
   where t.carrier_id = p_org and t.status in ('delivered','invoiced')
     and coalesce(t.delivered_at, t.created_at) > now() - make_interval(days => coalesce((s->>'bonus_window_days')::int, 180))
     and not exists (select 1 from app_private.account_violations v where v.trip_id = t.id and v.status in ('open','disputed','upheld'))
     and not exists (select 1 from app_private.party_ratings pr where pr.trip_id = t.id and pr.rated_org = p_org and pr.stars <= 2);

  v_rating := greatest(0, least(coalesce((s->>'scale_max')::int, 1000), v_start + v_bonus * v_clean - v_ded));
  if v_critical then v_rating := 0; end if;
  v_band := case when v_rating >= coalesce((s->'bands'->>'healthy')::int, 200) then 'healthy'
                 when v_rating >= coalesce((s->'bands'->>'at_risk')::int, 100) then 'at_risk' else 'critical' end;

  -- 4 · holds (no points; lift by themselves once fixed)
  begin
    select count(*) filter (where c.requirement_key is null or coalesce(c.status,'') in ('','missing','rejected','expired')),
           count(*) filter (where coalesce(c.status,'') = 'valid' and c.expiry_date is not null and c.expiry_date < current_date)
      into n_missing, n_expired
      from app_private.compliance_requirements rq
      left join app_private.carrier_compliance c on c.carrier_id = p_org and c.requirement_key = rq.key
     where rq.active and rq.mandatory
       and (rq.condition_key is null or (rq.condition_key = 'hazmat' and app_private.carrier_is_hazmat(p_org))
            or (rq.condition_key = 'bank' and app_private.carrier_has_bank(p_org)));
  exception when others then n_missing := 0; n_expired := 0; end;
  if n_missing + n_expired > 0 then
    v_holds := v_holds || jsonb_build_object('kind', 'compliance', 'policy_key', 'hold_compliance',
      'title', 'Compliance hold', 'detail', concat_ws(', ', case when n_expired > 0 then n_expired || ' expired' end,
                                                       case when n_missing > 0 then n_missing || ' missing' end) || ' required document(s)',
      'lifts', 'As soon as the document is uploaded and verified');
  end if;
  for v_act in select * from app_private.health_actions a where a.org_id = p_org and a.status = 'active'
                 and a.level in ('verification_hold','safety_advisory') and (a.ends_at is null or a.ends_at > now()) loop
    v_holds := v_holds || jsonb_build_object('kind', case v_act.level when 'verification_hold' then 'verification' else 'safety' end,
      'policy_key', case v_act.level when 'verification_hold' then 'hold_verification' else 'hold_safety_rating' end,
      'title', case v_act.level when 'verification_hold' then 'Verification hold' else 'Safety-rating advisory' end,
      'detail', v_act.facts->>'detail', 'since', v_act.effective_at, 'action_id', v_act.id);
  end loop;

  -- 5 · ladder level: the strongest active action wins; otherwise what the numbers say
  select a.level, a.scope, a.ends_at into v_act from app_private.health_actions a
   where a.org_id = p_org and a.status = 'active' and (a.ends_at is null or a.ends_at > now())
     and a.level in ('deactivated','suspended','critical_hold','restricted','cure','warning')
   order by array_position(array['deactivated','suspended','critical_hold','restricted','cure','warning'], a.level) limit 1;
  if found then v_level := v_act.level; v_restr := case when v_act.level = 'restricted' then v_act.scope end;
  elsif v_critical then v_level := 'critical_hold';
  elsif v_status in ('suspended','paused') then v_level := 'suspended';
  elsif v_band <> 'healthy' or v_breach > 0 or exists (select 1 from jsonb_array_elements(v_items) i where i->>'kind' = 'violation'
          and i->>'status' = 'open' and (i->>'created_at')::timestamptz > now() - interval '30 days') then v_level := 'warning';
  elsif v_near or v_rating < coalesce((s->'ladder'->>'heads_up_rating')::int, 250) then v_level := 'heads_up';
  else v_level := 'healthy'; end if;

  -- 6 · forecast: the next item to age out and what the rating will be then
  select jsonb_build_object('date', (i->>'expires_at')::timestamptz, 'rating', least(coalesce((s->>'scale_max')::int,1000), v_rating + coalesce((i->>'points')::int,0)),
           'reason', (i->>'title') || ' ages out')
    into v_forecast
    from jsonb_array_elements(v_items) i
   where i->>'kind' = 'violation' and i->>'severity' <> 'critical' and coalesce((i->>'points')::int,0) > 0
   order by (i->>'expires_at')::timestamptz limit 1;

  -- 7 · badges (computed only; perks are advertised once they are built - Phase 6)
  select count(*) into v_del90 from app_private.trips where carrier_id = p_org and status in ('delivered','invoiced') and coalesce(delivered_at, created_at) > now() - interval '90 days';
  if v_band = 'healthy' and jsonb_array_length(v_items) = 0 and v_del90 >= coalesce((s->'rewards'->'top_carrier'->>'min_loads_90d')::int, 10)
     and not exists (select 1 from jsonb_each(v_metrics) e where e.key <> '_window' and e.value->>'state' <> 'green') then
    v_badges := v_badges || '"top_carrier"'::jsonb;
  end if;
  if v_open_hi = 0 and not v_critical and (select count(*) from app_private.health_rating_history h where h.org_id = p_org
        and h.as_of > current_date - coalesce((s->'rewards'->'protected'->>'days')::int, 90)) >= coalesce((s->'rewards'->'protected'->>'days')::int, 90) - coalesce((s->'rewards'->'protected'->>'max_days_below')::int, 10)
     and (select count(*) from app_private.health_rating_history h where h.org_id = p_org
        and h.as_of > current_date - coalesce((s->'rewards'->'protected'->>'days')::int, 90) and h.rating < coalesce((s->'rewards'->'protected'->>'rating')::int, 400))
        <= coalesce((s->'rewards'->'protected'->>'max_days_below')::int, 10) then
    v_badges := v_badges || '"protected"'::jsonb;
  end if;

  select round(avg(stars)::numeric, 1), count(*) into v_stars, v_nstars from app_private.party_ratings where rated_org = p_org;

  return jsonb_build_object('org_id', p_org, 'policy_version', v_ver, 'live', v_live, 'shadow', not v_live,
    'rating', v_rating, 'band', v_band, 'level', v_level, 'start', v_start,
    'scale', jsonb_build_object('max', coalesce((s->>'scale_max')::int,1000), 'healthy', (s->'bands'->>'healthy')::int, 'at_risk', (s->'bands'->>'at_risk')::int),
    'math', jsonb_build_object('start', v_start, 'clean_loads', v_clean, 'bonus', v_bonus * v_clean, 'deducted', v_ded, 'critical', v_critical),
    'items', v_items, 'metrics', v_metrics - '_window', 'metrics_locked', v_locked, 'window', v_metrics->'_window',
    'holds', v_holds, 'restriction', v_restr, 'badges', v_badges, 'forecast', v_forecast,
    'stars', jsonb_build_object('count', v_nstars, 'avg', case when v_nstars >= coalesce((s->'advisory'->'stars'->>'min_ratings')::int, 3) then v_stars end),
    'computed_at', now());
end $f$;

-- ---------------------------------------------------------------- store it
create or replace function app_private.health_refresh(p_org uuid) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare h jsonb;
begin
  if not exists (select 1 from public.organizations where id = p_org and kind = 'carrier') then return null; end if;
  h := app_private.health_compute(p_org);
  insert into app_private.carrier_health_current as c(org_id, policy_version, rating, band, level, holds, restriction, badges, metrics, items, forecast, shadow, computed_at)
  values (p_org, (h->>'policy_version')::int, (h->>'rating')::int, h->>'band', h->>'level', h->'holds', h->'restriction', h->'badges',
          h->'metrics', h->'items', h->'forecast', (h->>'shadow')::boolean, now())
  on conflict (org_id) do update set policy_version = excluded.policy_version, rating = excluded.rating, band = excluded.band,
    level = excluded.level, holds = excluded.holds, restriction = excluded.restriction, badges = excluded.badges,
    metrics = excluded.metrics, items = excluded.items, forecast = excluded.forecast, shadow = excluded.shadow, computed_at = now();
  insert into app_private.health_rating_history(org_id, as_of, rating, band, level)
  values (p_org, current_date, (h->>'rating')::int, h->>'band', h->>'level')
  on conflict (org_id, as_of) do update set rating = excluded.rating, band = excluded.band, level = excluded.level;
  return h;
end $f$;

create or replace function app_private.health_refresh_all() returns int
language plpgsql security definer set search_path = app_private, public as $f$
declare o uuid; n int := 0;
begin
  for o in select id from public.organizations where kind = 'carrier' loop
    begin perform app_private.health_refresh(o); n := n + 1;
    exception when others then perform app_private.log_audit('health.refresh_failed','org',o::text,null,sqlerrm,null); end;
  end loop;
  return n;
end $f$;

-- weekly lock: the metric states that COUNT for the next 7 days (daily numbers are only a forecast)
create or replace function app_private.health_lock_week() returns int
language plpgsql security definer set search_path = app_private, public as $f$
declare o uuid; m jsonb; k text; n int := 0;
begin
  for o in select id from public.organizations where kind = 'carrier' loop
    begin
      m := app_private.health_metrics(o);
      foreach k in array array['fall_off','on_time_pickup','on_time_delivery','tracking','defect_rate'] loop
        insert into app_private.health_metric_snapshot(org_id, metric, as_of, numerator, denominator, value, target, floor, state, trip_ids, locked)
        values (o, k, current_date, (m->k->>'numerator')::int, (m->k->>'denominator')::int, (m->k->>'value')::numeric,
                (m->k->>'target')::numeric, (m->k->>'floor')::numeric, m->k->>'state',
                coalesce(array(select jsonb_array_elements_text(m->'_window'->'trip_ids')::uuid), '{}'), true)
        on conflict (org_id, metric, as_of) do update set numerator = excluded.numerator, denominator = excluded.denominator,
          value = excluded.value, state = excluded.state, trip_ids = excluded.trip_ids, locked = true;
      end loop;
      perform app_private.health_refresh(o); n := n + 1;
    exception when others then perform app_private.log_audit('health.lock_failed','org',o::text,null,sqlerrm,null); end;
  end loop;
  return n;
end $f$;

-- ---------------------------------------------------------------- refresh on events (never blocks the write)
create or replace function app_private.trg_health_refresh_violation() returns trigger
language plpgsql security definer set search_path = app_private, public as $f$
begin
  begin perform app_private.health_refresh(coalesce(new.org_id, old.org_id)); exception when others then null; end;
  return null;
end $f$;
drop trigger if exists trg_health_refresh_violation on app_private.account_violations;
create trigger trg_health_refresh_violation after insert or update or delete on app_private.account_violations
  for each row execute function app_private.trg_health_refresh_violation();

create or replace function app_private.trg_health_refresh_trip() returns trigger
language plpgsql security definer set search_path = app_private, public as $f$
begin
  if new.carrier_id is not null and new.status in ('delivered','invoiced','cancelled','canceled') then
    begin perform app_private.health_refresh(new.carrier_id); exception when others then null; end;
  end if;
  return null;
end $f$;
drop trigger if exists trg_health_refresh_trip on app_private.trips;
create trigger trg_health_refresh_trip after update of status on app_private.trips
  for each row when (old.status is distinct from new.status) execute function app_private.trg_health_refresh_trip();

do $$ declare f text; begin
  foreach f in array array['app_private.health_policy_current()','app_private.health_metrics(uuid)','app_private.health_compute(uuid)',
    'app_private.health_refresh(uuid)','app_private.health_refresh_all()','app_private.health_lock_week()',
    'app_private.trg_health_refresh_violation()','app_private.trg_health_refresh_trip()'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;

-- ---------------------------------------------------------------- staff read (Command Center)
create or replace function public.cc_health_engine(p_org uuid) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare h jsonb; c jsonb; hist jsonb;
begin
  if not public.is_active_staff() then raise exception 'not authorized' using errcode = '42501'; end if;
  h := app_private.health_compute(p_org);
  select to_jsonb(x) into c from app_private.carrier_health_current x where x.org_id = p_org;
  select coalesce(jsonb_agg(jsonb_build_object('as_of', as_of, 'rating', rating, 'band', band, 'level', level) order by as_of), '[]'::jsonb)
    into hist from (select * from app_private.health_rating_history where org_id = p_org order by as_of desc limit 90) z;
  return h || jsonb_build_object('stored', c, 'history', hist);
end $f$;
revoke all on function public.cc_health_engine(uuid) from public, anon;
grant execute on function public.cc_health_engine(uuid) to authenticated;

-- ---------------------------------------------------------------- schedules
select cron.unschedule(jobid) from cron.job where jobname in ('lb-health-refresh-daily','lb-health-lock-weekly');
select cron.schedule('lb-health-refresh-daily', '37 6 * * *', $c$select app_private.health_refresh_all()$c$);
select cron.schedule('lb-health-lock-weekly',  '47 6 * * 1', $c$select app_private.health_lock_week()$c$);

select app_private.health_refresh_all();
