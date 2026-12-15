-- bl_health_0704 · Carrier Account Health engine, Phase 3 (server half): public.cc_my_account_health()
-- One call for the whole new Account Health page (web + native): status, rating, ladder, items with server-sent actions,
-- metrics, holds, documents, ratings, history, and the published policy table. Carrier owner/members only (their own
-- org); staff may pass p_org to see exactly what a carrier sees.
-- While the policy is not live (no published version effective yet) the page shows it as a PREVIEW: "takes effect on
-- <date>" during the 30-day notice, "coming soon" before publishing. Nothing counts and nothing is gated until then.
-- New public function: execute revoked from public, anon; granted to authenticated. Anon list unchanged.

create or replace function public.cc_my_account_health(p_org uuid default null) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare
  v_org uuid; h jsonb; pv record; s jsonb; v_items jsonb := '[]'::jsonb; it jsonb; acts jsonb;
  v_metrics jsonb := '[]'::jsonb; k text; x jsonb; v_docs jsonb; v_policy jsonb; v_hist jsonb; v_events jsonb;
  v_reviews jsonb; v_ladder jsonb; v_next jsonb; v_band_text text; v_headline text; v_weakest text;
  v_order int; v_need int;
begin
  v_org := app_private.my_carrier_org();
  if p_org is not null and p_org is distinct from v_org then
    if not public.is_active_staff() then raise exception 'not authorized' using errcode = '42501'; end if;
    v_org := p_org;
  end if;
  if v_org is null then raise exception 'carrier account required' using errcode = '42501'; end if;

  h := app_private.health_compute(v_org);
  select * into pv from app_private.health_policy_version where version = (h->>'policy_version')::int;
  s := pv.settings;

  for it in select value from jsonb_array_elements(h->'items') loop
    acts := '[]'::jsonb;
    if (it->>'can_dispute')::boolean then
      acts := acts || jsonb_build_object('action','dispute','label','Dispute this','route','reinstate','violation_id', it->'id');
    end if;
    if it->>'kind' = 'metric' then
      acts := acts || jsonb_build_object('action','view_loads','label','View loads','route','trips');
    elsif it->>'policy_key' = 'pod_late' then
      acts := acts || jsonb_build_object('action','fix','label','Upload POD','route','trips');
    elsif it->>'policy_key' = 'profile_mismatch' then
      acts := acts || jsonb_build_object('action','fix','label','Update profile','route','profile');
    end if;
    if it->>'severity' in ('high','critical') or (h->>'band') <> 'healthy' then
      acts := acts || jsonb_build_object('action','poa','label','Plan of action','route','reinstate','violation_id', it->'id');
    end if;
    v_items := v_items || (it || jsonb_build_object('actions', acts,
      'order', case it->>'severity' when 'critical' then 0 when 'high' then 1 when 'medium' then 2 else 3 end));
  end loop;
  select coalesce(jsonb_agg(e order by (e->>'order')::int, e->>'created_at' desc), '[]'::jsonb) into v_items from jsonb_array_elements(v_items) e;

  foreach k in array array['fall_off','on_time_pickup','on_time_delivery','tracking','defect_rate'] loop
    x := h->'metrics'->k;
    v_order := case x->>'state' when 'red' then 0 when 'amber' then 1 when 'green' then 2 else 3 end;
    v_metrics := v_metrics || (x || jsonb_build_object('key', k, 'order', v_order,
      'locked_state', h->'metrics_locked'->k->>'state',
      'explain', case k
        when 'fall_off' then 'Loads you cancelled after booking, plus no-shows, out of your last loads. Free: cancelling within ' ||
             coalesce(s->'metrics'->'fall_off'->>'free_cancel_minutes','15') || ' minutes of booking, or ' ||
             coalesce(s->'metrics'->'fall_off'->>'free_cancel_hours_before_pickup','24') || ' hours or more before pickup.'
        when 'on_time_pickup' then 'Appointment pickups where you checked in on time (' || coalesce(s->'metrics'->'on_time_pickup'->>'grace_minutes','15') || ' min grace). First-come loads are not graded.'
        when 'on_time_delivery' then 'Appointment deliveries completed on time (' || coalesce(s->'metrics'->'on_time_delivery'->>'grace_minutes','15') || ' min grace).'
        when 'tracking' then 'Loads where live tracking started at least ' || coalesce(s->'metrics'->'tracking'->>'start_hours_before','2') || ' hours before the pickup appointment and stayed on to delivery.'
        else 'Delivered loads with a staff-verified claim, or a 1-2 star rating with a reason from at least 2 different customers.' end));
  end loop;
  select coalesce(jsonb_agg(e order by (e->>'order')::int), '[]'::jsonb) into v_metrics from jsonb_array_elements(v_metrics) e;
  select e->>'label' into v_weakest from jsonb_array_elements(v_metrics) e where e->>'state' in ('red','amber') order by (e->>'order')::int limit 1;

  select coalesce(jsonb_agg(jsonb_build_object('key', rq.key, 'name', rq.name,
           'status', case when c.requirement_key is null then 'missing'
                          when c.status = 'valid' and c.expiry_date is not null and c.expiry_date < current_date then 'expired'
                          else coalesce(c.status, 'missing') end,
           'expiry', c.expiry_date, 'days_left', case when c.expiry_date is not null then c.expiry_date - current_date end)
           order by rq.sort), '[]'::jsonb)
    into v_docs
    from app_private.compliance_requirements rq
    left join app_private.carrier_compliance c on c.carrier_id = v_org and c.requirement_key = rq.key
   where rq.active and rq.mandatory
     and (rq.condition_key is null or (rq.condition_key = 'hazmat' and app_private.carrier_is_hazmat(v_org))
          or (rq.condition_key = 'bank' and app_private.carrier_has_bank(v_org)));

  select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'category', p.category, 'title', p.title, 'description', p.description,
           'examples', p.examples, 'severity', p.severity, 'points', p.points, 'age_out_days', p.age_out_days, 'fixable', p.fixable,
           'zero_tolerance', p.zero_tolerance, 'education', p.education) order by p.sort), '[]'::jsonb)
    into v_policy from app_private.health_policy p where p.version = pv.version and p.active;

  select coalesce(jsonb_agg(jsonb_build_object('as_of', as_of, 'rating', rating, 'band', band) order by as_of), '[]'::jsonb)
    into v_hist from (select * from app_private.health_rating_history where org_id = v_org order by as_of desc limit 90) z;
  select coalesce(jsonb_agg(jsonb_build_object('at', coalesce(v.decided_at, v.resolved_at, v.created_at), 'title', coalesce(p.title, v.note),
           'severity', coalesce(v.effective_severity, v.severity), 'status', v.status, 'reason', v.decision_reason) order by v.created_at desc), '[]'::jsonb)
    into v_events
    from (select * from app_private.account_violations where org_id = v_org and created_at > now() - interval '365 days' order by created_at desc limit 30) v
    left join app_private.health_policy p on p.key = v.policy_key and p.version = coalesce(v.policy_version, pv.version);

  select coalesce(jsonb_agg(jsonb_build_object('stars', stars, 'comment', comment, 'by', rater_kind, 'at', created_at) order by created_at desc), '[]'::jsonb)
    into v_reviews from (select * from app_private.party_ratings where rated_org = v_org and comment is not null order by created_at desc limit 10) r;
  v_need := greatest(0, coalesce((s->'advisory'->'stars'->>'min_ratings')::int, 3) - coalesce((h->'stars'->>'count')::int, 0));

  v_ladder := jsonb_build_array(
    jsonb_build_object('key','healthy','label','Healthy','text','Nothing limited.'),
    jsonb_build_object('key','heads_up','label','Heads-up','text','A metric is near its floor or the rating is under ' || coalesce(s->'ladder'->>'heads_up_rating','250') || '. No limits.'),
    jsonb_build_object('key','warning','label','Warning','text','A new item, a metric below its floor, or a rating under 200. ' || coalesce(s->>'dispute_window_days','7') || ' days to dispute.'),
    jsonb_build_object('key','cure','label','Cure period','text','Next ' || coalesce(s->'ladder'->>'cure_loads','10') || ' loads or ' || coalesce(s->'ladder'->>'cure_days','60') || ' days to get the metric back to target.'),
    jsonb_build_object('key','restricted','label','Restricted','text','No high-value, hazmat or premium direct loads; at most ' || coalesce(s->'ladder'->>'restriction_max_active_loads','2') || ' active loads. ' || coalesce(s->'ladder'->>'restriction_notice_days','7') || ' days notice.'),
    jsonb_build_object('key','suspended','label','Suspended','text','No new bookings for at least ' || coalesce(s->'ladder'->>'suspension_min_days','7') || ' days and until a plan of action is accepted. Loads in transit finish and are paid.'),
    jsonb_build_object('key','deactivated','label','Deactivated','text','Account closed, always by a person. ' || coalesce(s->'ladder'->>'deactivation_notice_days','30') || ' days notice for performance; you can appeal for ' || coalesce(s->>'appeal_window_days','90') || ' days.'));

  select jsonb_build_object('date', d, 'what', w) into v_next from (
    select (e->>'dispute_deadline')::timestamptz d, 'Dispute window closes: ' || (e->>'title') w
      from jsonb_array_elements(v_items) e where e->>'dispute_deadline' is not null and (e->>'dispute_deadline')::timestamptz > now()
    union all
    select a.effective_at, 'Starts: ' || replace(a.level, '_', ' ') from app_private.health_actions a
     where a.org_id = v_org and a.status in ('approved','proposed') and a.effective_at > now() and a.notice_at is not null
    order by 1 limit 1) z;

  v_band_text := case h->>'band'
    when 'healthy' then 'Your account is in good standing. No risk to your booking.'
    when 'at_risk' then 'Act now. Submit a plan of action or fix the items below, or booking limits will start.'
    else 'Booking is on hold or about to be. Respond within the deadline shown.' end;
  v_headline := case
    when h->>'level' = 'critical_hold' then 'A zero-tolerance report is open. Respond within ' || coalesce(s->'ladder'->>'critical_response_hours','72') || ' hours.'
    when jsonb_array_length(h->'holds') > 0 then (h->'holds'->0->>'title') || ': ' || coalesce(h->'holds'->0->>'detail','') || '. It lifts as soon as this is fixed.'
    when v_weakest is not null then 'Weakest metric: ' || v_weakest || '.'
    when jsonb_array_length(v_items) > 0 then jsonb_array_length(v_items) || ' item(s) on your account.'
    else 'No items and every graded metric is on target.' end;

  return jsonb_build_object(
    'org_id', v_org, 'live', (h->>'live')::boolean, 'policy_version', pv.version, 'policy_status', pv.status,
    'effective_from', pv.effective_from, 'notice_from', pv.notice_from,
    'rating', (h->'rating'), 'band', h->>'band', 'band_text', v_band_text, 'headline', v_headline,
    'level', h->>'level', 'scale', h->'scale', 'math', h->'math', 'forecast', h->'forecast', 'next_deadline', v_next,
    'badges', h->'badges', 'holds', h->'holds', 'restriction', h->'restriction',
    'items', v_items, 'metrics', v_metrics, 'window_loads', h->'window'->'loads',
    'min_loads', coalesce((s->'metrics'->>'min_loads')::int, 5), 'window_size', coalesce((s->'metrics'->>'window_loads')::int, 20),
    'advisory', jsonb_build_object('stars', jsonb_build_object('avg', h->'stars'->'avg', 'count', h->'stars'->'count', 'needed', v_need),
                                   'pod_24h', jsonb_build_object('state','no_data'), 'response_30m', jsonb_build_object('state','no_data')),
    'ladder', v_ladder, 'documents', v_docs, 'reviews', v_reviews, 'history', v_hist, 'events', v_events,
    'policy', v_policy,
    'points', s->'points', 'age_out_days', s->'age_out_days', 'bands', s->'bands', 'start', s->'start', 'clean_load_bonus', s->'clean_load_bonus',
    'computed_at', h->'computed_at');
end $f$;
revoke all on function public.cc_my_account_health(uuid) from public, anon;
grant execute on function public.cc_my_account_health(uuid) to authenticated;
