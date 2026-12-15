-- bl_health_0711 · Carrier Account Health engine, Phase 4: issue → dispute → decide, the ladder with a person's
-- approval, catalog emails, the staff work queue, and the expiry sweep turned into a hold (no points).
-- Plan: reports/Carrier account health engine.md ("The ladder", "Notifications", "Command Center"). STAGING first;
-- prod goes with the whole engine at the end (owner, 15 Dec 2026). Numbered 0711 because staging already holds
-- bl_fleet_0710 from another session.
--
-- Release-list items closed here (claude/HEALTH-ENGINE-PROGRESS.md): 3 (dispute is real), 10 (sweep = hold, no points),
-- plus the server side of 7 (staff issue/decide only through the policy) and 9 (the queue).
--
-- New public functions (8), each revoked from public + anon and granted to authenticated only; none is anon-executable,
-- so the anon SECURITY DEFINER list must read the same NAMES after this file (35 staging / 36 prod):
--   cc_health_issue, cc_health_dispute, cc_health_request_exclusion, cc_health_decide,
--   cc_health_action, cc_health_action_lift, cc_health_queue, cc_health_policy_rows
-- Replaced bodies: cc_issue_violation (carrier = policy wrapper; brokers/shippers keep the old path),
--   cc_run_compliance_expiry_sweep (hold notice, no ledger row).

-- ---------------------------------------------------------------- 0 · helpers (app_private, not callable by clients)
create or replace function app_private.health_add_business_days(p_from timestamptz, p_days int) returns timestamptz
language plpgsql immutable set search_path = app_private, public as $f$
declare t timestamptz := p_from; n int := 0;
begin
  while n < greatest(coalesce(p_days, 0), 0) loop
    t := t + interval '1 day';
    if extract(isodow from t) < 6 then n := n + 1; end if;
  end loop;
  return t;
end $f$;

-- One notice to the carrier: in-app + premium email (catalog key; sys_email adds SMS/push from the catalog row).
-- Goes to the carrier's active owners (max 3); falls back to organizations.owner_user_id. Never raises.
create or replace function app_private.health_notify(p_org uuid, p_key text, p_subject text, p_kit jsonb,
  p_title text, p_body text, p_tone text default 'warning', p_idem text default null) returns int
language plpgsql security definer set search_path = app_private, public as $f$
declare m record; v_html text; n int := 0;
begin
  begin v_html := app_private.email_kit(p_kit); exception when others then v_html := null; end;
  for m in
    select distinct u.id uid, u.email from public.organization_memberships om join auth.users u on u.id = om.user_id
     where om.org_id = p_org and om.status = 'active' and om.member_role = 'owner'
    union
    select u.id, u.email from public.organizations o join auth.users u on u.id = o.owner_user_id where o.id = p_org
    limit 3
  loop
    begin
      insert into app_private.notifications(recipient_user, channel, template_key, payload)
      values (m.uid, 'in_app', p_key, jsonb_build_object('title', p_title, 'body', p_body, 'tone', p_tone, 'url', '/app/carrier/#health'));
    exception when others then null; end;
    if v_html is not null and m.email is not null then
      begin
        perform app_private.sys_email(m.email, p_key, p_subject, v_html, p_subject,
          coalesce(p_idem, p_key || ':' || p_org || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS')) || ':' || lower(m.email));
      exception when others then null; end;
    end if;
    n := n + 1;
  end loop;
  return n;
end $f$;

create or replace function app_private.health_kind_of(p_category text) returns text
language sql immutable as $f$
  select case p_category when 'fraud_identity' then 'legal' when 'cargo_security' then 'safety' when 'safety_conduct' then 'safety'
    when 'professional_conduct' then 'conduct' when 'documents' then 'document' else 'service' end
$f$;

create or replace function app_private.health_load_ref(p_trip uuid) returns text
language sql immutable as $f$ select case when p_trip is null then null else 'Load ' || upper(left(p_trip::text, 8)) end $f$;

do $$ declare f text; begin
  foreach f in array array['app_private.health_add_business_days(timestamptz,int)',
    'app_private.health_notify(uuid,text,text,jsonb,text,text,text,text)','app_private.health_kind_of(text)','app_private.health_load_ref(uuid)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;

-- ---------------------------------------------------------------- 1 · staff: issue an item FROM THE POLICY
-- Severity and points come from the policy row (never typed in); a repeat of the same rule within 180 days steps one
-- level up; a third High in 180 days is Critical. Critical = rating 0 + booking hold at once, 72h to respond.
create or replace function public.cc_health_issue(p_org uuid, p_policy_key text, p_trip uuid default null,
  p_note text default null, p_evidence jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare pc jsonb := app_private.health_policy_current(); s jsonb; v_ver int; pol record; v_kind text; v_sev text;
  v_high int; v_pts int; v_id uuid; v_dl timestamptz; v_exp timestamptz; v_repeat uuid; v_okind text; v_tcar uuid;
  v_key text; v_sub text; v_kit jsonb; v_facts jsonb;
begin
  if not (public.has_global_permission('dispatch.manage') or public.has_global_permission('carriers.approve')) then
    raise exception 'not authorized' using errcode = '42501'; end if;
  s := pc->'settings'; v_ver := (pc->>'version')::int;
  select kind into v_okind from public.organizations where id = p_org;
  if v_okind is distinct from 'carrier' then raise exception 'Carrier not found' using errcode = '22023'; end if;
  select * into pol from app_private.health_policy where version = v_ver and key = p_policy_key;
  if not found or not pol.active then raise exception 'Pick an active rule from the Carrier Health Policy' using errcode = '22023'; end if;
  if pol.severity = 'hold' then raise exception 'Holds are not issued by hand: they follow the documents and verification by themselves' using errcode = '22023'; end if;
  if p_policy_key = 'performance_target_missed' then raise exception 'Performance items come from the weekly metric check, not by hand' using errcode = '22023'; end if;
  if length(trim(coalesce(p_note, ''))) < 10 then raise exception 'Write what happened (at least 10 characters). The carrier reads it.' using errcode = '22023'; end if;
  if p_trip is null and (pol.category in ('load_integrity','cargo_claims') or p_policy_key = 'pod_late') then
    raise exception 'This rule needs the load it happened on' using errcode = '22023'; end if;
  if p_trip is not null then
    select carrier_id into v_tcar from app_private.trips where id = p_trip;
    if v_tcar is distinct from p_org then raise exception 'That load is not this carrier''s' using errcode = '22023'; end if;
  end if;

  v_sev := pol.severity;
  if v_sev in ('low','medium','high') and coalesce((s->>'repeat_steps_up')::boolean, true) then
    select id into v_repeat from app_private.account_violations
     where org_id = p_org and policy_key = p_policy_key and status <> 'overturned'
       and created_at > now() - make_interval(days => coalesce((s->>'repeat_window_days')::int, 180))
     order by created_at desc limit 1;
    if v_repeat is not null then v_sev := case v_sev when 'low' then 'medium' else 'high' end; end if;
  end if;
  if v_sev = 'high' and coalesce((s->>'third_high_is_critical')::boolean, true) then
    select count(*) into v_high from app_private.account_violations
     where org_id = p_org and coalesce(effective_severity, severity) = 'high' and status <> 'overturned'
       and created_at > now() - make_interval(days => coalesce((s->>'repeat_window_days')::int, 180));
    if v_high >= 2 then v_sev := 'critical'; end if;
  end if;
  v_pts := case v_sev when 'low' then coalesce((s->'points'->>'low')::int, 25) when 'medium' then coalesce((s->'points'->>'medium')::int, 75)
                      when 'high' then coalesce((s->'points'->>'high')::int, 150) else 0 end;
  v_exp := now() + make_interval(days => coalesce((s->'age_out_days'->>v_sev)::int, pol.age_out_days, 180));
  v_dl := case when v_sev = 'critical' then now() + make_interval(hours => coalesce((s->'ladder'->>'critical_response_hours')::int, 72))
               else now() + make_interval(days => coalesce((s->>'dispute_window_days')::int, 7)) end;
  v_kind := app_private.health_kind_of(pol.category);

  insert into app_private.account_violations(org_id, kind, severity, points, note, created_by, policy_key, policy_version,
    trip_id, source, evidence, status, expires_at, dispute_deadline, repeat_of, effective_severity)
  values (p_org, v_kind, pol.severity, v_pts, trim(p_note), auth.uid(), p_policy_key, v_ver,
    p_trip, 'staff', coalesce(p_evidence, '{}'::jsonb), 'open', v_exp, v_dl, v_repeat, v_sev)
  returning id into v_id;

  if v_sev = 'critical' then
    insert into app_private.health_actions(org_id, level, status, scope, facts, violation_id, policy_version, automated,
      proposed_by, approved_by, approved_at, notice_at, effective_at)
    values (p_org, 'critical_hold', 'active', jsonb_build_object('no_new_bookings', true, 'in_transit_continue', true),
      jsonb_build_object('policy_key', p_policy_key, 'title', pol.title), v_id, v_ver, false,
      auth.uid(), auth.uid(), now(), now(), now());
  end if;

  v_facts := jsonb_build_array(jsonb_build_object('k', 'Rule', 'v', pol.title))
    || case when p_trip is not null then jsonb_build_array(jsonb_build_object('k', 'Load', 'v', app_private.health_load_ref(p_trip))) else '[]'::jsonb end
    || jsonb_build_array(jsonb_build_object('k', 'Severity', 'v', initcap(v_sev) || case when v_repeat is not null and v_sev <> pol.severity then ' (repeat within 180 days)' else '' end),
         jsonb_build_object('k', 'Effect', 'v', case when v_sev = 'critical' then 'Rating set to 0 and new bookings on hold while this is open'
                                                     else '−' || v_pts || ' points on your Account Health Rating' end),
         jsonb_build_object('k', case when v_sev = 'critical' then 'Respond by' else 'Dispute by' end, 'v', to_char(v_dl at time zone 'America/Chicago', 'Mon DD, YYYY HH12:MI AM') || ' CT'),
         jsonb_build_object('k', 'Comes off on', 'v', to_char(v_exp at time zone 'America/Chicago', 'Mon DD, YYYY')));
  if v_sev = 'critical' then
    v_key := 'health.critical_hold';
    v_sub := 'Action needed within ' || coalesce((s->'ladder'->>'critical_response_hours'), '72') || ' hours: bookings on hold';
    v_kit := jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'Zero tolerance - booking on hold', 'tone', 'danger'),
      'title', pol.title,
      'intro', 'A report under a zero-tolerance rule of the Carrier Health Policy was filed on your account. New bookings are on hold while a person reviews it. Loads already in transit continue and are paid.',
      'facts', v_facts || jsonb_build_array(jsonb_build_object('k', 'What was reported', 'v', trim(p_note))),
      'card', jsonb_build_object('title', 'What you can do now', 'tone', 'warning', 'items', jsonb_build_array(
        'Send your side with evidence: open Account Health and press Dispute this on the item',
        'A person decides within ' || coalesce(s->'sla'->>'hold_business_days', '2') || ' business days after your answer',
        'If it is not confirmed, everything is restored at once')),
      'step', jsonb_build_object('title', 'Respond within ' || coalesce((s->'ladder'->>'critical_response_hours'), '72') || ' hours',
        'text', 'Without an answer, the review goes ahead on the facts we have.'),
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health'));
  else
    v_key := 'account.violation';
    v_sub := 'Account Health: new item - ' || pol.title;
    v_kit := jsonb_build_object(
      'eyebrow', jsonb_build_object('text', initcap(v_sev) || ' item · −' || v_pts || ' points', 'tone', case when v_sev = 'low' then 'warning' else 'danger' end),
      'title', pol.title,
      'intro', 'An item was added to your LoadBoot Account Health under the Carrier Health Policy. Here is exactly what happened and what you can do.',
      'facts', v_facts || jsonb_build_array(jsonb_build_object('k', 'What happened', 'v', trim(p_note))),
      'card', jsonb_build_object('title', 'How to stay clear of it', 'tone', 'info', 'items', jsonb_build_array(coalesce(pol.education, pol.description))),
      'step', jsonb_build_object('title', 'If it is wrong, dispute it',
        'text', 'You have ' || coalesce(s->>'dispute_window_days', '7') || ' days. Open Account Health and press Dispute this. A person reviews every dispute and must give a specific reason.'),
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health'));
  end if;
  perform app_private.health_notify(p_org, v_key, v_sub, v_kit,
    case when v_sev = 'critical' then 'Bookings on hold: ' || pol.title else 'New Account Health item: ' || pol.title end,
    trim(p_note), case when v_sev in ('low') then 'warning' else 'urgent' end, 'hissue:' || v_id);
  perform app_private.log_audit('health.issue', 'org', p_org::text, p_org, v_sev || ' ' || p_policy_key || ': ' || trim(p_note),
    jsonb_build_object('violation', v_id, 'trip', p_trip, 'severity', v_sev, 'points', v_pts, 'repeat_of', v_repeat));
  return jsonb_build_object('ok', true, 'id', v_id, 'severity', v_sev, 'points', v_pts, 'repeat', v_repeat is not null,
                            'dispute_deadline', v_dl, 'expires_at', v_exp);
end $f$;

-- ---------------------------------------------------------------- 2 · the old entry point becomes a wrapper
-- Carriers: a policy key → cc_health_issue; a document "warning" (doc rejection / expiry) is a notice only, never points
-- (expired documents are a hold under the policy). Brokers and shippers keep the old ledger path unchanged.
create or replace function public.cc_issue_violation(p_org uuid, p_kind text, p_severity text, p_note text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare v_pts int; v_id uuid; v_okind text; v_ver int;
begin
  if not (public.has_global_permission('dispatch.manage') or public.has_global_permission('carriers.manage')) then
    raise exception 'not authorized' using errcode='42501'; end if;
  if coalesce(trim(p_note),'') = '' then raise exception 'a written reason is required' using errcode='22023'; end if;
  select kind into v_okind from public.organizations where id = p_org;
  if v_okind = 'carrier' then
    v_ver := (app_private.health_policy_current()->>'version')::int;
    if exists (select 1 from app_private.health_policy where version = v_ver and key = p_kind) then
      return public.cc_health_issue(p_org, p_kind, null, p_note, '{}'::jsonb);
    end if;
    if p_kind = 'document' then
      begin
        perform app_private.emit_notification(null, (select owner_user_id from public.organizations where id = p_org),
          'account.notice', jsonb_build_object('title', 'A document needs your attention', 'body', trim(p_note), 'tone', 'warning',
            'url', '/app/carrier/#documents'), 'in_app');
      exception when others then null; end;
      perform app_private.log_audit('account.notice','org',p_org::text,p_org, 'document notice (no points): ' || trim(p_note), null);
      return jsonb_build_object('ok', true, 'id', null, 'points', 0, 'notice_only', true);
    end if;
    raise exception 'For carriers, issue an item from the Carrier Health Policy (Carrier 360 > Account Health > Issue item)' using errcode = '22023';
  end if;
  v_pts := case p_severity when 'warning' then 5 when 'violation' then 15 when 'critical' then 40 else null end;
  if v_pts is null then raise exception 'severity must be warning, violation or critical' using errcode='22023'; end if;
  insert into app_private.account_violations(org_id, kind, severity, points, note, created_by)
    values (p_org, p_kind, p_severity, v_pts, trim(p_note), auth.uid()) returning id into v_id;
  begin
    perform app_private.emit_notification(null, (select owner_user_id from public.organizations where id = p_org),
      'account.violation', jsonb_build_object('title', initcap(p_severity) || ' issued on your account',
        'body', p_kind || ': ' || trim(p_note), 'tone', case when p_severity = 'warning' then 'warning' else 'urgent' end), 'in_app');
  exception when others then null; end;
  perform app_private.log_audit('account.violation','org',p_org::text,null, p_severity || ' (' || p_kind || '): ' || trim(p_note), null);
  return jsonb_build_object('ok', true, 'id', v_id, 'points', v_pts);
end $f$;

-- ---------------------------------------------------------------- 3 · carrier: dispute an item
create or replace function public.cc_health_dispute(p_violation uuid, p_message text, p_attachments jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := app_private.health_policy_current()->'settings'; v_org uuid; v_role text; v record; v_title text;
  v_id uuid; v_due timestamptz; v_sev text;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode = '42501'; end if;
  select member_role into v_role from public.organization_memberships where user_id = auth.uid() and org_id = v_org and status = 'active' limit 1;
  if v_role = 'driver' then raise exception 'Only the account owner can dispute an Account Health item' using errcode = '42501'; end if;
  select * into v from app_private.account_violations where id = p_violation and org_id = v_org for update;
  if not found then raise exception 'Item not found' using errcode = '22023'; end if;
  if v.status <> 'open' then raise exception 'This item is already %', replace(v.status, '_', ' ') using errcode = '22023'; end if;
  if v.dispute_deadline is not null and v.dispute_deadline < now() then
    raise exception 'The dispute window closed on %. You can still send a plan of action.', to_char(v.dispute_deadline, 'Mon DD') using errcode = '22023'; end if;
  if length(trim(coalesce(p_message, ''))) < 20 then
    raise exception 'Explain in a few sentences why this item is wrong (at least 20 characters)' using errcode = '22023'; end if;
  v_sev := coalesce(v.effective_severity, v.severity);
  v_due := case when v_sev = 'critical' then app_private.health_add_business_days(now(), coalesce((s->'sla'->>'hold_business_days')::int, 2))
                else now() + make_interval(days => coalesce((s->'sla'->>'dispute_days')::int, 7)) end;
  insert into app_private.reinstatement_requests(carrier_org, created_by, message, attachments, kind, violation_id, trip_id, due_at)
  values (v_org, auth.uid(), trim(p_message), coalesce(p_attachments, '[]'::jsonb), 'dispute', v.id, v.trip_id, v_due)
  returning id into v_id;
  update app_private.account_violations set status = 'disputed', carrier_response = trim(p_message) where id = v.id;
  select title into v_title from app_private.health_policy where key = v.policy_key and version = coalesce(v.policy_version, 1);
  v_title := coalesce(v_title, initcap(v.kind) || ' item');
  perform app_private.health_notify(v_org, 'health.appeal_received', 'We received your dispute - ' || v_title,
    jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'Dispute received', 'tone', 'info'),
      'title', 'We received your dispute',
      'intro', 'Thank you. A person at LoadBoot will review your dispute and the evidence, and must give you a specific reason for the decision.',
      'facts', jsonb_build_array(jsonb_build_object('k', 'Item', 'v', v_title),
                                 jsonb_build_object('k', 'Sent', 'v', to_char(now() at time zone 'America/Chicago', 'Mon DD, YYYY HH12:MI AM') || ' CT'),
                                 jsonb_build_object('k', 'Decision by', 'v', to_char(v_due at time zone 'America/Chicago', 'Mon DD, YYYY'))),
      'step', jsonb_build_object('title', 'What happens next', 'text',
        case when v_sev in ('low','medium') then 'While your first dispute on a Low or Medium item is open, its points do not count.'
             else 'The item stays on your page as Disputed until the decision.' end),
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
    'Dispute received: ' || v_title, 'A person will review it by ' || to_char(v_due, 'Mon DD') || '.', 'info', 'hdisp:' || v_id);
  perform app_private.emit_event('health.dispute', 'carrier', v_org::text, jsonb_build_object('request', v_id, 'violation', v.id));
  perform app_private.log_audit('health.dispute', 'carrier', v_org::text, v_org, 'dispute on ' || coalesce(v.policy_key, v.kind),
    jsonb_build_object('request', v_id, 'violation', v.id));
  return jsonb_build_object('ok', true, 'id', v_id, 'due_at', v_due);
end $f$;

-- ---------------------------------------------------------------- 4 · carrier: ask to exclude a load from a metric
create or replace function public.cc_health_request_exclusion(p_trip uuid, p_reason text, p_note text,
  p_attachments jsonb default '[]'::jsonb, p_metric text default 'all') returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare s jsonb := app_private.health_policy_current()->'settings'; v_org uuid; v_role text; t record; v_id uuid; v_due timestamptz;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'not a carrier account' using errcode = '42501'; end if;
  select member_role into v_role from public.organization_memberships where user_id = auth.uid() and org_id = v_org and status = 'active' limit 1;
  if v_role = 'driver' then raise exception 'Only the account owner can ask for an exclusion' using errcode = '42501'; end if;
  if not coalesce(s->'exclusion_reasons'->'request', '[]'::jsonb) ? p_reason then
    raise exception 'Pick one of the published reasons' using errcode = '22023'; end if;
  if coalesce(p_metric, 'all') not in ('all','fall_off','on_time_pickup','on_time_delivery','tracking','defect_rate') then
    raise exception 'Unknown metric' using errcode = '22023'; end if;
  select id, carrier_id, created_at, delivered_at into t from app_private.trips where id = p_trip;
  if not found or t.carrier_id is distinct from v_org then raise exception 'Load not found' using errcode = '22023'; end if;
  if coalesce(t.delivered_at, t.created_at) < now() - make_interval(days => coalesce((s->'metrics'->>'window_days')::int, 180)) then
    raise exception 'This load is older than the metric window and no longer counts' using errcode = '22023'; end if;
  if length(trim(coalesce(p_note, ''))) < 10 then raise exception 'Tell us what happened (at least 10 characters)' using errcode = '22023'; end if;
  if p_reason = 'detention_proof' and jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 then
    raise exception 'Detention needs proof: attach the check-in / check-out times (BOL stamp, ELD or app screenshot)' using errcode = '22023'; end if;
  if exists (select 1 from app_private.health_exclusions where trip_id = p_trip and metric = coalesce(p_metric, 'all') and status <> 'rejected') then
    raise exception 'You already asked for this load' using errcode = '22023'; end if;
  insert into app_private.health_exclusions(org_id, trip_id, metric, reason_code, source, evidence, note, status, requested_by)
  values (v_org, p_trip, coalesce(p_metric, 'all'), p_reason, 'request', jsonb_build_object('attachments', coalesce(p_attachments, '[]'::jsonb)),
          trim(p_note), 'pending', auth.uid())
  returning id into v_id;
  v_due := now() + make_interval(days => coalesce((s->'sla'->>'dispute_days')::int, 7));
  perform app_private.health_notify(v_org, 'health.appeal_received', 'We received your exclusion request - ' || app_private.health_load_ref(p_trip),
    jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'Exclusion request received', 'tone', 'info'),
      'title', 'We received your request',
      'intro', 'You asked us to leave a load out of your performance metrics because of something outside your control. A person will check the evidence.',
      'facts', jsonb_build_array(jsonb_build_object('k', 'Load', 'v', app_private.health_load_ref(p_trip)),
                                 jsonb_build_object('k', 'Reason', 'v', initcap(replace(p_reason, '_', ' '))),
                                 jsonb_build_object('k', 'Decision by', 'v', to_char(v_due at time zone 'America/Chicago', 'Mon DD, YYYY'))),
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
    'Exclusion request received', app_private.health_load_ref(p_trip) || ': a person will review it by ' || to_char(v_due, 'Mon DD') || '.', 'info', 'hexcl:' || v_id);
  perform app_private.log_audit('health.exclusion_request', 'carrier', v_org::text, v_org, p_reason || ' on ' || p_trip,
    jsonb_build_object('exclusion', v_id, 'trip', p_trip, 'metric', p_metric));
  return jsonb_build_object('ok', true, 'id', v_id, 'due_at', v_due);
end $f$;

-- ---------------------------------------------------------------- 5 · staff: decide a dispute or an exclusion
-- A person decides, and must write the specific reason (the carrier receives it word for word).
create or replace function public.cc_health_decide(p_kind text, p_id uuid, p_decision text, p_reason text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare r record; v record; x record; v_org uuid; v_title text; v_ok boolean; v_sev text;
begin
  if not (public.has_global_permission('carriers.approve') or public.has_global_permission('carriers.approve')) then
    raise exception 'not authorized' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 15 then
    raise exception 'Write the specific reason (at least 15 characters). The carrier receives it word for word.' using errcode = '22023'; end if;

  if p_kind = 'dispute' then
    if p_decision not in ('overturn','uphold') then raise exception 'decision must be overturn or uphold' using errcode = '22023'; end if;
    select * into r from app_private.reinstatement_requests where kind = 'dispute' and status in ('submitted','in_review')
       and (id = p_id or violation_id = p_id) order by created_at desc limit 1 for update;
    if not found then raise exception 'Open dispute not found' using errcode = '22023'; end if;
    select * into v from app_private.account_violations where id = r.violation_id for update;
    v_org := r.carrier_org; v_ok := p_decision = 'overturn'; v_sev := coalesce(v.effective_severity, v.severity);
    update app_private.reinstatement_requests set status = case when v_ok then 'approved' else 'rejected' end,
      staff_note = trim(p_reason), decided_by = auth.uid(), decided_at = now() where id = r.id;
    update app_private.account_violations set status = case when v_ok then 'overturned' else 'upheld' end,
      decided_by = auth.uid(), decided_at = now(), decision_reason = trim(p_reason) where id = v.id;
    if v_ok then
      update app_private.health_actions set status = 'lifted', lifted_at = now(), lift_reason = 'Dispute overturned: ' || trim(p_reason)
       where violation_id = v.id and status in ('proposed','approved','active');
    elsif v_sev = 'critical' then
      -- confirmed zero-tolerance → deactivation is PROPOSED; a person still approves it (cc_health_action)
      insert into app_private.health_actions(org_id, level, status, facts, violation_id, policy_version, automated, proposed_by)
      values (v_org, 'deactivated', 'proposed', jsonb_build_object('reason', 'Confirmed zero-tolerance item', 'policy_key', v.policy_key),
              v.id, v.policy_version, false, auth.uid());
    end if;
    select title into v_title from app_private.health_policy where key = v.policy_key and version = coalesce(v.policy_version, 1);
    v_title := coalesce(v_title, initcap(v.kind) || ' item');
  elsif p_kind = 'exclusion' then
    if p_decision not in ('approve','reject') then raise exception 'decision must be approve or reject' using errcode = '22023'; end if;
    select * into x from app_private.health_exclusions where id = p_id and status = 'pending' for update;
    if not found then raise exception 'Pending exclusion not found' using errcode = '22023'; end if;
    v_org := x.org_id; v_ok := p_decision = 'approve';
    update app_private.health_exclusions set status = case when v_ok then 'approved' else 'rejected' end,
      decided_by = auth.uid(), decided_at = now(), decision_reason = trim(p_reason) where id = x.id;
    v_title := app_private.health_load_ref(x.trip_id) || ' - ' || initcap(replace(x.reason_code, '_', ' '));
  else
    raise exception 'kind must be dispute or exclusion' using errcode = '22023';
  end if;

  begin perform app_private.health_refresh(v_org); exception when others then null; end;
  perform app_private.health_notify(v_org, 'health.appeal_decided',
    case when v_ok then 'Accepted: ' else 'Not accepted: ' end || v_title,
    jsonb_build_object(
      'eyebrow', jsonb_build_object('text', case when v_ok then 'Accepted' else 'Not accepted' end, 'tone', case when v_ok then 'success' else 'warning' end),
      'title', case when p_kind = 'dispute' then (case when v_ok then 'Your dispute was accepted' else 'Your dispute was not accepted' end)
                    else (case when v_ok then 'The load is left out of your metrics' else 'Your exclusion request was not accepted' end) end,
      'intro', case when v_ok and p_kind = 'dispute' then 'The item is removed from your Account Health and its points no longer count.'
                    when v_ok then 'The load no longer counts in your performance metrics.'
                    else 'A person reviewed your request and the evidence. The reason is below.' end,
      'facts', jsonb_build_array(jsonb_build_object('k', case when p_kind = 'dispute' then 'Item' else 'Load' end, 'v', v_title),
                                 jsonb_build_object('k', 'Reason', 'v', trim(p_reason))),
      'step', case when v_ok then null else jsonb_build_object('title', 'What you can still do',
        'text', 'Send a plan of action from Account Health: what caused it, what you changed and how you will prevent it.') end,
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
    case when v_ok then 'Accepted: ' else 'Not accepted: ' end || v_title, trim(p_reason), case when v_ok then 'success' else 'warning' end,
    'hdec:' || p_id);
  perform app_private.log_audit('health.decide', p_kind, p_id::text, v_org, p_decision || ': ' || trim(p_reason), null);
  return jsonb_build_object('ok', true, 'kind', p_kind, 'decision', p_decision);
end $f$;

-- ---------------------------------------------------------------- 6 · staff: ladder steps (a person always decides)
-- cure: starts now, next N loads / D days. restricted: 7 days notice. suspended: 72h notice. deactivated: 30 days notice,
-- immediate only after a confirmed (upheld) zero-tolerance item. A 'proposed' row of the same level is approved in place.
create or replace function public.cc_health_action(p_org uuid, p_level text, p_reason text, p_scope jsonb default null) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare pc jsonb := app_private.health_policy_current(); s jsonb; v_id uuid; v_eff timestamptz; v_ends timestamptz; v_scope jsonb;
  v_status text; v_key text; v_sub text; v_title text; v_intro text; v_items jsonb; v_crit boolean;
begin
  if not public.has_global_permission('carriers.approve') then raise exception 'not authorized' using errcode = '42501'; end if;
  s := pc->'settings';
  if p_level not in ('cure','restricted','suspended','deactivated') then raise exception 'level must be cure, restricted, suspended or deactivated' using errcode = '22023'; end if;
  if (select kind from public.organizations where id = p_org) is distinct from 'carrier' then raise exception 'Carrier not found' using errcode = '22023'; end if;
  if length(trim(coalesce(p_reason, ''))) < 15 then raise exception 'Write the reason the carrier will read (at least 15 characters)' using errcode = '22023'; end if;
  if exists (select 1 from app_private.health_actions where org_id = p_org and level = p_level and status in ('approved','active')) then
    raise exception 'This carrier already has a % step that is running or scheduled', p_level using errcode = '22023'; end if;
  v_crit := exists (select 1 from app_private.account_violations where org_id = p_org and coalesce(effective_severity, severity) = 'critical'
                      and status = 'upheld' and created_at > now() - interval '365 days');
  v_eff := now() + case p_level
    when 'cure' then interval '0'
    when 'restricted' then make_interval(days => coalesce((s->'ladder'->>'restriction_notice_days')::int, 7))
    when 'suspended' then make_interval(hours => coalesce((s->'ladder'->>'suspension_notice_hours')::int, 72))
    else case when v_crit then interval '0' else make_interval(days => coalesce((s->'ladder'->>'deactivation_notice_days')::int, 30)) end end;
  v_ends := case p_level when 'cure' then v_eff + make_interval(days => coalesce((s->'ladder'->>'cure_days')::int, 60))
                         when 'suspended' then v_eff + make_interval(days => coalesce((s->'ladder'->>'suspension_min_days')::int, 7)) else null end;
  v_scope := coalesce(p_scope, '{}'::jsonb) || case p_level
    when 'cure' then jsonb_build_object('loads', coalesce((s->'ladder'->>'cure_loads')::int, 10), 'days', coalesce((s->'ladder'->>'cure_days')::int, 60))
    when 'restricted' then jsonb_build_object('max_active_loads', coalesce((s->'ladder'->>'restriction_max_active_loads')::int, 2),
                                              'no_high_value', true, 'no_hazmat', true, 'no_direct_premium', true, 'perks_paused', true)
    when 'suspended' then jsonb_build_object('no_new_bookings', true, 'in_transit_continue', true, 'until', 'plan_of_action_accepted')
    else jsonb_build_object('account_closed', true, 'appeal_days', coalesce((s->>'appeal_window_days')::int, 90)) end;
  v_status := case when v_eff <= now() then 'active' else 'approved' end;

  update app_private.health_actions set status = v_status, scope = v_scope, approved_by = auth.uid(), approved_at = now(),
         notice_at = now(), effective_at = v_eff, ends_at = v_ends, facts = facts || jsonb_build_object('reason', trim(p_reason))
   where id = (select id from app_private.health_actions where org_id = p_org and level = p_level and status = 'proposed' order by created_at limit 1)
  returning id into v_id;
  if v_id is null then
    insert into app_private.health_actions(org_id, level, status, scope, facts, policy_version, automated, proposed_by, approved_by,
      approved_at, notice_at, effective_at, ends_at)
    values (p_org, p_level, v_status, v_scope, jsonb_build_object('reason', trim(p_reason)), (pc->>'version')::int, false,
      auth.uid(), auth.uid(), now(), now(), v_eff, v_ends)
    returning id into v_id;
  end if;

  if p_level = 'cure' then
    v_key := 'health.cure_started'; v_sub := 'Cure period started: ' || (v_scope->>'loads') || ' loads or ' || (v_scope->>'days') || ' days to get back on target';
    v_title := 'Your cure period has started';
    v_intro := 'A performance metric stayed below its floor after the warning. You now have a cure period to bring it back on target. No booking limits apply during the cure period.';
    v_items := jsonb_build_array('Next ' || (v_scope->>'loads') || ' loads or ' || (v_scope->>'days') || ' days, whichever comes first',
                                 'Your Account Health page shows the metric and a daily forecast', 'If it is still below the floor at the end, booking limits can start (with 7 days notice)');
  elsif p_level = 'restricted' then
    v_key := case when v_status = 'active' then 'health.restriction_started' else 'health.restriction_notice' end;
    v_sub := case when v_status = 'active' then 'Booking limits are now on' else 'Notice: booking limits start on ' || to_char(v_eff at time zone 'America/Chicago', 'Mon DD') end;
    v_title := case when v_status = 'active' then 'Booking limits are now on' else 'Booking limits start in ' || coalesce(s->'ladder'->>'restriction_notice_days', '7') || ' days' end;
    v_intro := 'Under the Carrier Health Policy your account moves to Restricted. You can keep working, with these limits, until it recovers.';
    v_items := jsonb_build_array('At most ' || (v_scope->>'max_active_loads') || ' active loads at a time', 'No high-value, high-theft or hazmat loads',
                                 'No LoadBoot-direct premium lanes', 'Ends when the metric is on target for 10 loads, or the rating is 200+ with an accepted plan of action');
  elsif p_level = 'suspended' then
    v_key := case when v_status = 'active' then 'health.suspension_started' else 'health.suspension_notice' end;
    v_sub := case when v_status = 'active' then 'New bookings are suspended' else 'Notice: new bookings are suspended from ' || to_char(v_eff at time zone 'America/Chicago', 'Mon DD HH12:MI AM') || ' CT' end;
    v_title := case when v_status = 'active' then 'New bookings are suspended' else 'New bookings will be suspended in ' || coalesce(s->'ladder'->>'suspension_notice_hours', '72') || ' hours' end;
    v_intro := 'Under the Carrier Health Policy your account moves to Suspended. Loads already in transit finish and are paid.';
    v_items := jsonb_build_array('No new bookings for at least ' || coalesce(s->'ladder'->>'suspension_min_days', '7') || ' days',
                                 'It ends when a person accepts your plan of action, after the 7 days', 'Send the plan of action from Account Health now');
  else
    v_key := 'health.deactivation_notice';
    v_sub := case when v_status = 'active' then 'Your LoadBoot carrier account is deactivated' else 'Notice: your account will be deactivated on ' || to_char(v_eff at time zone 'America/Chicago', 'Mon DD, YYYY') end;
    v_title := case when v_status = 'active' then 'Your account is deactivated' else 'Your account will be deactivated in ' || coalesce(s->'ladder'->>'deactivation_notice_days', '30') || ' days' end;
    v_intro := 'A person at LoadBoot decided to close your carrier account under the Carrier Health Policy. The reason is below.';
    v_items := jsonb_build_array('You can appeal for ' || (v_scope->>'appeal_days') || ' days from Account Health', 'Loads already in transit finish and are paid',
                                 'Every input and decision is kept on record for 3 years');
  end if;
  perform app_private.health_notify(p_org, v_key, v_sub, jsonb_build_object(
      'eyebrow', jsonb_build_object('text', initcap(p_level), 'tone', case when p_level = 'cure' then 'warning' else 'danger' end),
      'title', v_title, 'intro', v_intro,
      'facts', jsonb_build_array(jsonb_build_object('k', 'Reason', 'v', trim(p_reason)),
                                 jsonb_build_object('k', case when v_status = 'active' then 'Started' else 'Starts' end,
                                                    'v', to_char(v_eff at time zone 'America/Chicago', 'Mon DD, YYYY HH12:MI AM') || ' CT'))
             || case when v_ends is not null then jsonb_build_array(jsonb_build_object('k', case when p_level = 'cure' then 'Cure ends' else 'Earliest end' end,
                      'v', to_char(v_ends at time zone 'America/Chicago', 'Mon DD, YYYY'))) else '[]'::jsonb end,
      'card', jsonb_build_object('title', 'What this means', 'tone', 'warning', 'items', v_items),
      'step', jsonb_build_object('title', 'Disagree?', 'text', 'Reply with your plan of action or appeal from Account Health. A person reviews it and gives a specific reason.'),
      'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
    v_title, trim(p_reason), case when p_level = 'cure' then 'warning' else 'urgent' end, 'hact:' || v_id || ':' || v_status);
  begin perform app_private.health_refresh(p_org); exception when others then null; end;
  perform app_private.log_audit('health.action', 'org', p_org::text, p_org, p_level || ' ' || v_status || ': ' || trim(p_reason),
    jsonb_build_object('action', v_id, 'effective_at', v_eff, 'ends_at', v_ends, 'scope', v_scope));
  return jsonb_build_object('ok', true, 'id', v_id, 'status', v_status, 'effective_at', v_eff, 'ends_at', v_ends);
end $f$;

create or replace function public.cc_health_action_lift(p_action uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare a record; v_new text;
begin
  if not public.has_global_permission('carriers.approve') then raise exception 'not authorized' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 10 then raise exception 'Write why it is lifted (at least 10 characters)' using errcode = '22023'; end if;
  select * into a from app_private.health_actions where id = p_action and status in ('proposed','approved','active') for update;
  if not found then raise exception 'Running or scheduled step not found' using errcode = '22023'; end if;
  v_new := case when a.status = 'active' then 'lifted' else 'cancelled' end;
  update app_private.health_actions set status = v_new, lifted_at = now(), lift_reason = trim(p_reason) where id = a.id;
  begin perform app_private.health_refresh(a.org_id); exception when others then null; end;
  if a.status <> 'proposed' then
    perform app_private.health_notify(a.org_id, 'health.action_lifted',
      case when v_new = 'lifted' then initcap(replace(a.level, '_', ' ')) || ' lifted' else 'Scheduled ' || replace(a.level, '_', ' ') || ' cancelled' end,
      jsonb_build_object('eyebrow', jsonb_build_object('text', case when v_new = 'lifted' then 'Lifted' else 'Cancelled' end, 'tone', 'success'),
        'title', case when v_new = 'lifted' then 'The ' || replace(a.level, '_', ' ') || ' step is lifted' else 'The scheduled ' || replace(a.level, '_', ' ') || ' will not start' end,
        'intro', 'Good news: this step of the Account Health ladder no longer applies to your account.',
        'facts', jsonb_build_array(jsonb_build_object('k', 'Reason', 'v', trim(p_reason))),
        'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
      initcap(replace(a.level, '_', ' ')) || ' ' || v_new, trim(p_reason), 'success', 'hlift:' || a.id);
  end if;
  perform app_private.log_audit('health.action_lift', 'org', a.org_id::text, a.org_id, a.level || ' ' || v_new || ': ' || trim(p_reason), jsonb_build_object('action', a.id));
  return jsonb_build_object('ok', true, 'id', a.id, 'status', v_new);
end $f$;

-- scheduled steps start on their date (hourly); the carrier gets the "started" notice
create or replace function app_private.health_actions_tick() returns int
language plpgsql security definer set search_path = app_private, public as $f$
declare a record; n int := 0; v_key text; v_title text;
begin
  for a in select * from app_private.health_actions where status = 'approved' and effective_at <= now() for update skip locked loop
    update app_private.health_actions set status = 'active' where id = a.id;
    begin perform app_private.health_refresh(a.org_id); exception when others then null; end;
    v_key := case a.level when 'restricted' then 'health.restriction_started' when 'suspended' then 'health.suspension_started'
                          when 'deactivated' then 'health.deactivation_notice' else null end;
    v_title := case a.level when 'restricted' then 'Booking limits are now on' when 'suspended' then 'New bookings are suspended'
                            when 'deactivated' then 'Your account is deactivated' else null end;
    if v_key is not null then
      perform app_private.health_notify(a.org_id, v_key, v_title, jsonb_build_object(
          'eyebrow', jsonb_build_object('text', initcap(a.level), 'tone', 'danger'), 'title', v_title,
          'intro', 'The step announced in your earlier notice has now started. Loads already in transit finish and are paid.',
          'facts', jsonb_build_array(jsonb_build_object('k', 'Reason', 'v', coalesce(a.facts->>'reason', 'See your Account Health page'))),
          'step', jsonb_build_object('title', 'Next step', 'text', 'Send a plan of action or an appeal from Account Health.'),
          'cta', jsonb_build_object('label', 'Open Account Health', 'url', 'https://loadboot.com/app/carrier/#health')),
        v_title, coalesce(a.facts->>'reason', ''), 'urgent', 'hact:' || a.id || ':active');
    end if;
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function app_private.health_actions_tick() from public, anon, authenticated;

-- ---------------------------------------------------------------- 7 · staff: the work queue (sorted by deadline) + carrier list
create or replace function public.cc_health_queue(p_org uuid default null) returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare q jsonb; c jsonb;
begin
  if not (public.has_global_permission('carriers.view') or public.has_global_permission('carriers.approve') or public.has_global_permission('dispatch.view')) then
    raise exception 'not authorized' using errcode = '42501'; end if;
  with rows as (
    -- critical items still waiting for the carrier's answer
    select 'critical_hold' t, v.org_id org, v.id ref, coalesce(p.title, 'Zero-tolerance item') title,
           'Rating 0, booking held. Carrier response due; then a person decides.' detail, v.dispute_deadline due, v.trip_id trip, v.note note
      from app_private.account_violations v left join app_private.health_policy p on p.key = v.policy_key and p.version = coalesce(v.policy_version, 1)
     where coalesce(v.effective_severity, v.severity) = 'critical' and v.status = 'open'
    union all
    select 'dispute', r.carrier_org, r.id, 'Dispute: ' || coalesce(p.title, initcap(v.kind) || ' item'), r.message, r.due_at, r.trip_id,
           coalesce(v.note, '') || case when coalesce(v.effective_severity, v.severity) = 'critical' then ' [CRITICAL]' else '' end
      from app_private.reinstatement_requests r join app_private.account_violations v on v.id = r.violation_id
      left join app_private.health_policy p on p.key = v.policy_key and p.version = coalesce(v.policy_version, 1)
     where r.kind = 'dispute' and r.status in ('submitted','in_review')
    union all
    select 'exclusion', x.org_id, x.id, 'Exclusion: ' || initcap(replace(x.reason_code, '_', ' ')) || ' (' || replace(x.metric, '_', ' ') || ')',
           x.note, x.created_at + interval '7 days', x.trip_id, (x.evidence->'attachments')::text
      from app_private.health_exclusions x where x.status = 'pending'
    union all
    select 'plan_of_action', r.carrier_org, r.id, case when r.kind = 'reinstate' then 'Reinstatement request' else 'Plan of action' end,
           r.message, coalesce(r.due_at, r.created_at + interval '1 day'), r.trip_id, null
      from app_private.reinstatement_requests r where r.kind in ('health_poa','reinstate') and r.status in ('submitted','in_review')
    union all
    select case a.status when 'proposed' then 'approve_step' when 'approved' then 'step_starting' else 'cure_ending' end, a.org_id, a.id,
           case a.status when 'proposed' then 'Approve or cancel: ' when 'approved' then 'Starts: ' else 'Cure period ends: ' end || replace(a.level, '_', ' '),
           coalesce(a.facts->>'reason', ''), case a.status when 'proposed' then a.created_at + interval '2 days' when 'approved' then a.effective_at else a.ends_at end,
           null::uuid, null
      from app_private.health_actions a
     where a.status in ('proposed','approved') or (a.status = 'active' and a.level = 'cure')
    union all
    select 'hold', h.org_id, null, (e.value->>'title'), (e.value->>'detail'), null::timestamptz, null::uuid, null
      from app_private.carrier_health_current h cross join lateral jsonb_array_elements(h.holds) e
    union all
    -- suggestions: the numbers say a step may be due; nothing happens until a person acts
    select 'suggest', h.org_id, null,
           case when h.band = 'critical' then 'Suggested: suspension review (rating ' || h.rating || ')'
                when h.band = 'at_risk' then 'Suggested: ask for a plan of action (rating ' || h.rating || ')'
                else 'Suggested: start a cure period (metric below floor)' end,
           'Engine suggestion only. Check the carrier, then act from Carrier 360.', null::timestamptz, null::uuid, null
      from app_private.carrier_health_current h
     where (h.band in ('at_risk','critical') or exists (select 1 from jsonb_array_elements(h.items) i where i.value->>'kind' = 'metric'))
       and not exists (select 1 from app_private.health_actions a where a.org_id = h.org_id and a.status in ('proposed','approved','active')
                        and a.level in ('cure','restricted','suspended','deactivated'))
  )
  select coalesce(jsonb_agg(jsonb_build_object('type', rows.t, 'org_id', rows.org, 'carrier', o.name, 'ref', rows.ref, 'title', rows.title,
           'detail', rows.detail, 'due_at', rows.due, 'overdue', rows.due is not null and rows.due < now(), 'trip_id', rows.trip,
           'load', app_private.health_load_ref(rows.trip), 'note', rows.note)
           order by rows.due asc nulls last, o.name), '[]'::jsonb)
    into q
    from rows join public.organizations o on o.id = rows.org
   where o.kind = 'carrier' and (p_org is null or rows.org = p_org);

  select coalesce(jsonb_agg(jsonb_build_object('org_id', h.org_id, 'carrier', o.name, 'rating', h.rating, 'band', h.band, 'level', h.level,
           'holds', jsonb_array_length(h.holds), 'items', jsonb_array_length(h.items), 'shadow', h.shadow, 'computed_at', h.computed_at)
           order by h.rating, o.name), '[]'::jsonb)
    into c
    from app_private.carrier_health_current h join public.organizations o on o.id = h.org_id
   where o.kind = 'carrier' and (p_org is null or h.org_id = p_org);

  return jsonb_build_object('queue', q, 'carriers', c,
    'actions', case when p_org is null then null else (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb)
                                                         from app_private.health_actions a where a.org_id = p_org) end);
end $f$;

create or replace function public.cc_health_policy_rows() returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $f$
declare v_ver int := (app_private.health_policy_current()->>'version')::int;
begin
  if not (public.has_global_permission('carriers.view') or public.has_global_permission('carriers.approve') or public.has_global_permission('dispatch.manage')) then
    raise exception 'not authorized' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'title', title, 'category', category, 'severity', severity,
      'points', points, 'description', description, 'zero_tolerance', zero_tolerance,
      'needs_trip', category in ('load_integrity','cargo_claims') or key = 'pod_late') order by sort)
    from app_private.health_policy where version = v_ver and active and severity <> 'hold' and key <> 'performance_target_missed'), '[]'::jsonb);
end $f$;

-- ---------------------------------------------------------------- 8 · expiry sweep: a HOLD notice, never points (release item 10)
create or replace function public.cc_run_compliance_expiry_sweep(p_days integer default 30) returns jsonb
language plpgsql security definer set search_path = app_private, public as $f$
declare r record; v_scanned int := 0; v_warned int := 0; v_skipped int := 0; v_holds int := 0; v_reason text; v_days int;
begin
  if not (public.has_global_permission('compliance.manage') or public.has_global_permission('carriers.manage')) then
    raise exception 'not authorized' using errcode='42501'; end if;
  v_days := greatest(1, least(coalesce(p_days,30), 120));
  for r in
    select cc.carrier_id, min(cc.expiry_date) as soonest, string_agg(distinct cc.requirement_key, ', ') as reqs,
           bool_or(cc.expiry_date < current_date) as any_expired
      from app_private.carrier_compliance cc
     where cc.status = 'valid' and cc.expiry_date is not null and cc.expiry_date < current_date + v_days
     group by cc.carrier_id
  loop
    v_scanned := v_scanned + 1;
    if exists (select 1 from app_private.audit_logs a where a.action = 'health.expiry_notice' and a.target_id = r.carrier_id::text
                 and a.occurred_at > now() - case when r.any_expired then interval '7 days' else interval '14 days' end) then
      v_skipped := v_skipped + 1; continue;
    end if;
    if r.any_expired then
      v_holds := v_holds + 1;
      begin perform app_private.health_refresh(r.carrier_id); exception when others then null; end;
      v_reason := 'Required documents have expired (' || r.reqs || '). New bookings are on a compliance hold until a current copy is uploaded and verified. No points come off.';
      perform app_private.health_notify(r.carrier_id, 'health.compliance_hold', 'Compliance hold: upload your current ' || r.reqs,
        jsonb_build_object('eyebrow', jsonb_build_object('text', 'Compliance hold', 'tone', 'warning'),
          'title', 'A required document has expired',
          'intro', 'This is a hold, not a penalty: no points come off your Account Health Rating. New bookings pause until the document is current. Loads already booked continue.',
          'facts', jsonb_build_array(jsonb_build_object('k', 'Document', 'v', r.reqs),
                                     jsonb_build_object('k', 'Expired', 'v', to_char(r.soonest, 'Mon DD, YYYY'))),
          'step', jsonb_build_object('title', 'Upload the renewed document', 'text', 'The hold lifts by itself as soon as it is verified.'),
          'cta', jsonb_build_object('label', 'Upload documents', 'url', 'https://loadboot.com/app/carrier/#documents')),
        'Compliance hold: ' || r.reqs || ' expired', v_reason, 'urgent', 'hcomp:' || r.carrier_id || ':' || to_char(now(), 'YYYYMMDD'));
    else
      v_reason := 'Required documents are expiring soon (' || r.reqs || ', by ' || to_char(r.soonest,'Mon DD') || '). Renew them to avoid a compliance hold on new bookings.';
      begin
        perform app_private.emit_notification(null, (select owner_user_id from public.organizations where id = r.carrier_id),
          'account.expiry', jsonb_build_object('title', 'Compliance documents need attention', 'body', v_reason, 'tone', 'warning', 'url', '/app/carrier/#documents'), 'in_app');
      exception when others then null; end;
    end if;
    perform app_private.log_audit('health.expiry_notice', 'carrier', r.carrier_id::text, r.carrier_id, v_reason, null);
    v_warned := v_warned + 1;
  end loop;
  perform app_private.log_audit('compliance.expiry_sweep','system','sweep',null,
    'notified ' || v_warned || ' of ' || v_scanned || ' (' || v_holds || ' on hold, window ' || v_days || 'd, no points)', null);
  return jsonb_build_object('scanned', v_scanned, 'warned', v_warned, 'skipped', v_skipped, 'holds', v_holds, 'window_days', v_days);
end $f$;

-- legacy carrier document "warnings" (expiry sweep / document rejection) are notices under the new policy, not points
update app_private.account_violations v
   set status = 'resolved', resolved_at = coalesce(v.resolved_at, now()),
       decision_reason = 'Retired by bl_health_0711: documents are a hold or a notice under the Carrier Health Policy, never points'
 where v.policy_key is null and v.kind = 'document' and v.severity = 'warning' and v.status = 'open' and v.resolved_at is null
   and exists (select 1 from public.organizations o where o.id = v.org_id and o.kind = 'carrier');

-- ---------------------------------------------------------------- 9 · grants: authenticated only, never anon
do $$ declare f text; begin
  foreach f in array array['public.cc_health_issue(uuid,text,uuid,text,jsonb)','public.cc_issue_violation(uuid,text,text,text)',
    'public.cc_health_dispute(uuid,text,jsonb)','public.cc_health_request_exclusion(uuid,text,text,jsonb,text)',
    'public.cc_health_decide(text,uuid,text,text)','public.cc_health_action(uuid,text,text,jsonb)','public.cc_health_action_lift(uuid,text)',
    'public.cc_health_queue(uuid)','public.cc_health_policy_rows()','public.cc_run_compliance_expiry_sweep(integer)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

-- ---------------------------------------------------------------- 10 · email catalog (CLAUDE.md §6): every key registered
insert into app_private.email_catalog as c
  (key, name, purpose, class, audience_role, trigger_type, trigger_source, cadence, cap_note, stop_condition,
   preference_group, unsub_allowed, status, cc_deep_link, owner_note, sms_enabled, sms_text)
values
  ('health.critical_hold', 'Account Health: zero-tolerance hold', 'A zero-tolerance item was issued: rating 0, new bookings on hold, 72h to respond. email_kit body with the rule, load, facts and deadline.',
   'T', 'carrier', 'event', 'public.cc_health_issue (critical)', 'per item', 'one per item', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: bookings on your account are on hold. Respond within 72 hours: https://loadboot.com/app/carrier/#health'),
  ('health.appeal_received', 'Account Health: dispute / request received', 'Carrier disputed an item or asked to exclude a load; confirms receipt and the decision date.',
   'T', 'carrier', 'event', 'public.cc_health_dispute, public.cc_health_request_exclusion', 'per request', 'one per request', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', false, null),
  ('health.appeal_decided', 'Account Health: decision on a dispute / request', 'A person accepted or rejected a dispute or exclusion; the specific reason is in the email word for word.',
   'T', 'carrier', 'event', 'public.cc_health_decide', 'per decision', 'one per decision', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', false, null),
  ('health.cure_started', 'Account Health: cure period started', 'A metric stayed below its floor after the warning; next 10 loads / 60 days to recover. No booking limits.',
   'T', 'carrier', 'event', 'public.cc_health_action (cure)', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', false, null),
  ('health.restriction_notice', 'Account Health: booking limits notice (7 days)', 'A person approved Restricted; limits start in 7 days. Lists the limits and how it ends.',
   'T', 'carrier', 'event', 'public.cc_health_action (restricted)', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: booking limits start on your account in 7 days. Details and how to avoid them: https://loadboot.com/app/carrier/#health'),
  ('health.restriction_started', 'Account Health: booking limits on', 'The Restricted step started on its date.',
   'T', 'carrier', 'event', 'app_private.health_actions_tick (hourly)', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: booking limits are now on for your account. Details: https://loadboot.com/app/carrier/#health'),
  ('health.suspension_notice', 'Account Health: suspension notice (72h)', 'A person approved Suspended; new bookings stop in 72 hours. In-transit loads finish and are paid.',
   'T', 'carrier', 'event', 'public.cc_health_action (suspended)', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: new bookings on your account will be suspended in 72 hours. Read why: https://loadboot.com/app/carrier/#health'),
  ('health.suspension_started', 'Account Health: suspension started', 'The Suspended step started on its date.',
   'T', 'carrier', 'event', 'app_private.health_actions_tick (hourly)', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: new bookings on your account are suspended. Send your plan of action: https://loadboot.com/app/carrier/#health'),
  ('health.deactivation_notice', 'Account Health: deactivation notice', 'A person approved Deactivated: 30 days notice, or immediate after a confirmed zero-tolerance item. 90-day appeal.',
   'T', 'carrier', 'event', 'public.cc_health_action (deactivated), app_private.health_actions_tick', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: important notice about your carrier account. Please read it now: https://loadboot.com/app/carrier/#health'),
  ('health.action_lifted', 'Account Health: step lifted / cancelled', 'A cure, restriction, suspension or deactivation step was lifted or a scheduled one cancelled, with the reason.',
   'T', 'carrier', 'event', 'public.cc_health_action_lift', 'per step', 'one per step', 'n/a - transactional', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', false, null),
  ('health.compliance_hold', 'Account Health: compliance hold', 'A required document expired: hold on new bookings, no points; lifts when the renewed document is verified.',
   'T', 'carrier', 'cron', 'public.cc_run_compliance_expiry_sweep', 'weekly while expired', 'one per 7 days per carrier', 'document verified', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0711).', true, 'LoadBoot: a required document expired, so new bookings are on hold (no points). Upload it: https://loadboot.com/app/carrier/#documents')
on conflict (key) do update set
  name = excluded.name, purpose = excluded.purpose, class = excluded.class, audience_role = excluded.audience_role,
  trigger_type = excluded.trigger_type, trigger_source = excluded.trigger_source, cadence = excluded.cadence,
  cap_note = excluded.cap_note, stop_condition = excluded.stop_condition, preference_group = excluded.preference_group,
  unsub_allowed = excluded.unsub_allowed, status = excluded.status, cc_deep_link = excluded.cc_deep_link,
  owner_note = excluded.owner_note, sms_enabled = excluded.sms_enabled, sms_text = excluded.sms_text, updated_at = now();

update app_private.email_catalog set trigger_source = 'public.cc_health_issue (low/medium/high)', cc_deep_link = '#/account-health',
       purpose = 'New Account Health item issued from the Carrier Health Policy (rule, load, points, dispute deadline). Brokers/shippers: legacy cc_issue_violation.',
       sms_text = 'LoadBoot: a new item was added to your Account Health. Details and how to dispute: https://loadboot.com/app/carrier/#health',
       owner_note = coalesce(owner_note || ' ', '') || 'Body moved to email_kit via cc_health_issue (bl_health_0711).', updated_at = now()
 where key = 'account.violation';
update app_private.email_catalog set status = 'retired', replaced_by = 'account.violation',
       owner_note = coalesce(owner_note || ' ', '') || 'Retired 15 Dec 2026 (bl_health_0711): free-form points are gone; items come only from the Carrier Health Policy.', updated_at = now()
 where key in ('health.adjustment','health.reset');

-- ---------------------------------------------------------------- 11 · schedule
select cron.unschedule(jobid) from cron.job where jobname = 'lb-health-actions-tick';
select cron.schedule('lb-health-actions-tick', '23 * * * *', $c$select app_private.health_actions_tick()$c$);
