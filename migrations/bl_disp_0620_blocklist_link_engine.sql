-- bl_disp_0620 — Link engine: every sign-up is matched against the reject list
-- (owner decisions 1 Dec 2026 — "ek banda ek account", M3; the list itself is bl_disp_0618).
--
-- WHAT:
--   * app_private.dispatcher_blocklist_matches(user, phone, proven_phone, payout) — which of this person's identity
--     keys are on app_private.dispatcher_blocklist. STRONG = ID number, VERIFIED phone, canonical e-mail, payout
--     account. WEAK = device, or a phone that was only typed (not proven). device_safelist and devices seen on an
--     admin account are never evidence.
--   * app_private.dispatcher_blocklist_enforce(...) — the one place that acts on a match:
--       strong + still an applicant (applied / screening / skills_test / withdrawn / rejected)
--            -> application closed by itself: status 'rejected' + blocked_at (so trg_dispatcher_blocklist adds THIS
--               account's keys to the list too — that is the "link"). Returns 'closed'.
--       strong + already working (trial / verified / active / suspended / resigned), or no dispatcher record
--            -> nothing is closed automatically; the write is refused and staff are told. Returns 'refused'.
--       weak only -> held for a staff decision (dispatcher_dup_holds, via 'device' or 'phone'). Returns 'held'.
--     The person only ever sees "These details can't be used" (or a neutral "with our team for review" on a hold).
--     The reason goes to the audit log and the staff bell (no e-mail).
--   * Writers patched by anchor: dispatcher_apply (ID save + submit), dispatcher_phone_code (phone verify),
--     cc_dispatcher_phone_verify (staff verify — staff DO see the reason), agent_save_onboarding (payout account),
--     device_seen (device ping).
--   * cc_dispatcher_duplicate_resolve: a DEVICE hold can be allowed by staff (a shared computer is not a shared
--     person) even though the list's source is blocked. Phone / ID / e-mail holds keep the 0618 rule.
-- No new function in `public` (anon surface unchanged). No e-mail.
--
-- Rollback: re-apply the six functions without their "bl_disp_0620" blocks;
--           drop function app_private.dispatcher_blocklist_enforce(uuid,text,text,text,jsonb,boolean),
--                         app_private.dispatcher_blocklist_matches(uuid,text,text,jsonb);
--           restore dispatcher_dup_holds via check to ('id','phone','email').

-- 1. Holds can be for a device --------------------------------------------------------------------------------
alter table app_private.dispatcher_dup_holds drop constraint if exists dispatcher_dup_holds_via_check;
alter table app_private.dispatcher_dup_holds add constraint dispatcher_dup_holds_via_check
  check (via in ('id','phone','email','device'));

-- 2. Matching -------------------------------------------------------------------------------------------------
create or replace function app_private.dispatcher_blocklist_matches(
  p_user uuid, p_phone text default null, p_proven_phone text default null, p_payout jsonb default null)
returns table(kind text, key text, source_user uuid, strong boolean)
language sql stable security definer set search_path = app_private, public as $$
  with mine as (
    select 'id'::text kind, i.id_key key, true strong
      from app_private.dispatcher_identity i where i.user_id = p_user
    union all
    select 'phone', v.phone_key, true from app_private.dispatcher_phone_verified v where v.user_id = p_user
    union all
    select 'phone', app_private.disp_phone_key(p_proven_phone), true where p_proven_phone is not null
    union all
    select 'phone', app_private.disp_phone_key(coalesce(nullif(btrim(p_phone), ''),
             (select d.phone from app_private.dispatcher_profiles d where d.user_id = p_user))), false
    union all
    select 'email', app_private.disp_email_key(u.email), true from auth.users u where u.id = p_user
    union all
    select 'payout', x.k, true
      from unnest(app_private.payout_account_keys(
             coalesce((select ap.payout_details from app_private.agent_profiles ap where ap.user_id = p_user), '{}'::jsonb)
             || coalesce(p_payout, '{}'::jsonb))) x(k)
    union all
    select 'device', ud.device_key, false from app_private.user_devices ud
     where ud.user_id = p_user
       and not exists (select 1 from app_private.device_safelist s where s.device_key = ud.device_key)
       and not exists (select 1 from app_private.user_devices o join public.profiles pr on pr.id = o.user_id
                        where o.device_key = ud.device_key and pr.role = 'admin')
  )
  select b.kind, b.key, b.source_user, bool_or(m.strong)
    from mine m
    join app_private.dispatcher_blocklist b on b.kind = m.kind and b.key = m.key
   where m.key is not null and m.key <> '' and b.source_user is distinct from p_user
   group by b.kind, b.key, b.source_user
$$;
revoke all on function app_private.dispatcher_blocklist_matches(uuid, text, text, jsonb) from public, anon, authenticated;

-- 3. Acting on a match ----------------------------------------------------------------------------------------
create or replace function app_private.dispatcher_blocklist_enforce(
  p_user uuid, p_context text, p_phone text default null, p_proven_phone text default null,
  p_payout jsonb default null, p_submit boolean default false)
returns text
language plpgsql security definer set search_path = app_private, public as $$
declare d app_private.dispatcher_profiles; h app_private.dispatcher_dup_holds;
  v_strong boolean; v_skinds text; v_kinds text; v_src uuid; v_src_name text; v_name text; v_reason text;
  v_out text; v_title text; v_body text;
  v_url text := '/app/command-center/#/dispatcher?id=' || p_user::text || '&tab=documents';
begin
  if p_user is null or exists (select 1 from public.profiles pr where pr.id = p_user and pr.role = 'admin') then
    return null;
  end if;
  select bool_or(m.strong),
         string_agg(distinct m.kind, ', ') filter (where m.strong),
         string_agg(distinct m.kind, ', '),
         (array_agg(m.source_user order by m.strong desc, m.kind) filter (where m.source_user is not null))[1]
    into v_strong, v_skinds, v_kinds, v_src
    from app_private.dispatcher_blocklist_matches(p_user, p_phone, p_proven_phone, p_payout) m;
  if v_kinds is null then return null; end if;

  select * into d from app_private.dispatcher_profiles where user_id = p_user;
  v_name := coalesce(nullif(btrim(d.full_name), ''), 'A new sign-up');
  v_src_name := coalesce((select nullif(btrim(o.full_name), '') from app_private.dispatcher_profiles o where o.user_id = v_src),
                         'a blocked dispatcher');

  if v_strong then
    if d.user_id is not null and d.blocked_at is not null then return 'closed'; end if;
    v_reason := 'Reject list match (' || v_skinds || ') — same person as ' || v_src_name || ', who is blocked. Found at: ' || coalesce(p_context, '?') || '.';
    if d.user_id is not null and d.status in ('applied','screening','skills_test','withdrawn','rejected') then
      update app_private.dispatcher_profiles
         set status = 'rejected', blocked_at = now(), blocked_reason = v_reason, review_note = v_reason, updated_at = now()
       where user_id = p_user;
      v_out := 'closed';
      v_title := '⛔ Sign-up closed — on the reject list';
      v_body := v_name || ': the ' || v_skinds || ' matches ' || v_src_name || ' (blocked). The application was closed automatically; they only saw "These details can''t be used".';
    else
      v_out := 'refused';
      v_title := '🚩 Reject-list match — needs your decision';
      v_body := v_name || ': the ' || v_skinds || ' matches ' || v_src_name || ' (blocked), found at ' || coalesce(p_context, '?')
             || '. ' || case when d.user_id is null then 'There is no dispatcher application on this account'
                             else 'This dispatcher is "' || d.status || '"' end
             || ', so nothing was closed automatically — the change was refused. Please review.';
    end if;
    -- one audit line + one bell per person per day, however often they retry
    if v_out = 'closed' or not exists (
         select 1 from app_private.notifications n
          where n.template_key = 'dispatcher.blocklist.match' and n.payload->>'user' = p_user::text
            and n.sent_at > now() - interval '1 day') then
      perform app_private.disp_audit('dispatcher.blocklist.matched', 'dispatcher', p_user::text, null,
        v_name || ' — ' || v_reason || case when v_out = 'closed' then ' Application closed automatically.' else ' Not closed automatically; write refused.' end,
        jsonb_build_object('kinds', v_skinds, 'source_user', v_src, 'context', p_context, 'outcome', v_out));
      begin
        insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
        values ('staff', 'in_app', 'dispatcher.blocklist.match', jsonb_build_object(
          'user', p_user, 'matched_user', v_src, 'title', v_title, 'body', v_body, 'tone', 'danger', 'url', v_url), 'sent', now());
      exception when others then null; end;
    end if;
    return v_out;
  end if;

  -- weak only (device, or a phone that was typed but never proven): a staff decision, never an automatic close
  if d.user_id is null or d.blocked_at is not null or d.status not in ('applied','withdrawn','screening','skills_test') then
    return null;
  end if;
  select * into h from app_private.dispatcher_dup_holds where user_id = p_user;
  if h.user_id is not null then
    if h.cleared_at is not null then return null; end if;      -- staff already allowed this person
    if p_submit then
      update app_private.dispatcher_dup_holds set attempts = attempts + 1, last_attempt_at = now() where user_id = p_user;
    end if;
    return 'held';
  end if;
  if d.status in ('applied','withdrawn') and not p_submit then return null; end if;   -- a draft is held when it is submitted
  insert into app_private.dispatcher_dup_holds (user_id, dup_of, via)
  values (p_user, (select u.id from auth.users u where u.id = v_src),
          case when v_kinds like '%device%' then 'device' else 'phone' end);
  perform app_private.disp_audit('dispatcher.blocklist.held', 'dispatcher', p_user::text, null,
    v_name || ': held for a staff decision — ' || v_kinds || ' matches ' || v_src_name || ' (blocked). Found at: ' || coalesce(p_context, '?'),
    jsonb_build_object('kinds', v_kinds, 'source_user', v_src, 'context', p_context));
  begin
    insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
    values ('staff', 'in_app', 'dispatcher.blocklist.match', jsonb_build_object(
      'user', p_user, 'matched_user', v_src,
      'title', '🚩 Sign-up held — ' || v_kinds || ' seen on a blocked dispatcher',
      'body', v_name || ' uses the same ' || v_kinds || ' as ' || v_src_name || ' (blocked). That alone does not prove it is the same person, so the application is on hold, not closed. Open it to allow it or keep it closed.',
      'tone', 'info', 'url', v_url), 'sent', now());
  exception when others then null; end;
  return 'held';
end $$;
revoke all on function app_private.dispatcher_blocklist_enforce(uuid, text, text, text, jsonb, boolean) from public, anon, authenticated;

-- 4. Patch the writers by anchor ------------------------------------------------------------------------------
do $mig$
declare v_def text; v_fn text; a text; b text;
begin
  -- 4a. dispatcher_apply ---------------------------------------------------------------------------------------
  v_fn := 'dispatcher_apply';
  select pg_get_functiondef('public.dispatcher_apply(jsonb,boolean)'::regprocedure) into v_def;
  if position('bl_disp_0620' in v_def) = 0 then
    a := 'v_via text; v_first boolean;';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor 1', v_fn; end if;
    v_def := replace(v_def, a, a || ' v_bl text;');

    a := E'  insert into app_private.dispatcher_profiles as d (user_id, full_name,';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor 2', v_fn; end if;
    v_def := replace(v_def, a,
         E'  -- bl_disp_0620: anything of this person on the reject list keeps a submit out of screening\n'
      || E'  if v_go and exists (select 1 from app_private.dispatcher_blocklist_matches(v_uid, p->>''phone'') m\n'
      || E'                       where m.strong or not exists (select 1 from app_private.dispatcher_dup_holds hh\n'
      || E'                                                      where hh.user_id = v_uid and hh.cleared_at is not null)) then\n'
      || E'    v_go := false;\n'
      || E'  end if;\n'
      || a);

    a := E'  returning status, full_name into v_status, v_name;\n';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor 3', v_fn; end if;
    v_def := replace(v_def, a, a
      || E'  -- bl_disp_0620: link engine — ID / verified phone / e-mail / payout on the reject list closes the application;\n'
      || E'  -- a device alone holds it for staff. The applicant is never told why.\n'
      || E'  v_bl := app_private.dispatcher_blocklist_enforce(v_uid, ''application'', p->>''phone'', null, null, p_submit);\n'
      || E'  if v_bl in (''closed'',''refused'') then\n'
      || E'    return jsonb_build_object(''error'', ''These details can''''t be used.'', ''code'', ''details_unavailable'');\n'
      || E'  elsif v_bl = ''held'' and p_submit then\n'
      || E'    return jsonb_build_object(''error'', ''Thank you. Your application is with our team for a manual review — you do not need to submit again. We will contact you.'', ''held'', ''review'');\n'
      || E'  end if;\n');
    execute v_def;
  end if;

  -- 4b. dispatcher_phone_code: just before the verified row is written -------------------------------------------
  v_fn := 'dispatcher_phone_code';
  select pg_get_functiondef('public.dispatcher_phone_code(text)'::regprocedure) into v_def;
  if position('bl_disp_0620' in v_def) = 0 then
    a := E'  select v.phone into v_old from app_private.dispatcher_phone_verified v where v.user_id = v_uid;\n';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor', v_fn; end if;
    execute replace(v_def, a,
         E'  -- bl_disp_0620: a number (or anything else of this person) on the reject list is never verified\n'
      || E'  if app_private.dispatcher_blocklist_enforce(v_uid, ''phone verification'', null, vc.to_number) in (''closed'',''refused'') then\n'
      || E'    return jsonb_build_object(''ok'', false, ''why'', ''This number can''''t be used. Please contact support.'');\n'
      || E'  end if;\n'
      || a);
  end if;

  -- 4c. cc_dispatcher_phone_verify: staff see the reason ---------------------------------------------------------
  v_fn := 'cc_dispatcher_phone_verify';
  select pg_get_functiondef('public.cc_dispatcher_phone_verify(uuid,text)'::regprocedure) into v_def;
  if position('bl_disp_0620' in v_def) = 0 then
    a := E'''This dispatcher has no usable phone number on file.''); end if;\n';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor', v_fn; end if;
    execute replace(v_def, a, a
      || E'  if exists (select 1 from app_private.dispatcher_blocklist b   -- bl_disp_0620: reject list\n'
      || E'              where b.kind = ''phone'' and b.key = app_private.disp_phone_key(v_phone) and b.source_user is distinct from p_user) then\n'
      || E'    return jsonb_build_object(''error'', ''This number is on the reject list — it belongs to a blocked dispatcher. It was not verified.'');\n'
      || E'  end if;\n');
  end if;

  -- 4d. agent_save_onboarding: a payout account on the reject list ------------------------------------------------
  v_fn := 'agent_save_onboarding';
  select pg_get_functiondef('public.agent_save_onboarding(jsonb,boolean)'::regprocedure) into v_def;
  if position('bl_disp_0620' in v_def) = 0 then
    a := E'  insert into app_private.agent_profiles as ap (';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor', v_fn; end if;
    execute replace(v_def, a,
         E'  -- bl_disp_0620: a payout account that belongs to a blocked dispatcher is refused, quietly\n'
      || E'  if cardinality(v_keys) > 0 and exists (select 1 from app_private.dispatcher_blocklist b\n'
      || E'       where b.kind = ''payout'' and b.key = any(v_keys) and b.source_user is distinct from auth.uid()) then\n'
      || E'    perform app_private.dispatcher_blocklist_enforce(auth.uid(), ''payout account'', null, null, v_in);\n'
      || E'    return jsonb_build_object(''ok'', false, ''code'', ''payout_unavailable'', ''error'', ''These payout details can''''t be used.'');\n'
      || E'  end if;\n'
      || a);
  end if;

  -- 4e. device_seen ------------------------------------------------------------------------------------------
  v_fn := 'device_seen';
  select pg_get_functiondef('public.device_seen(text,text,text)'::regprocedure) into v_def;
  if position('bl_disp_0620' in v_def) = 0 then
    a := E'  -- keep only the 10 most recent devices per user\n';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0620: % anchor', v_fn; end if;
    execute replace(v_def, a,
         E'  -- bl_disp_0620: a device that a blocked dispatcher used — hold for staff (one indexed lookup; never breaks the ping)\n'
      || E'  if exists (select 1 from app_private.dispatcher_blocklist b where b.kind = ''device'' and b.key = p_key) then\n'
      || E'    begin perform app_private.dispatcher_blocklist_enforce(auth.uid(), ''device''); exception when others then null; end;\n'
      || E'  end if;\n'
      || a);
  end if;

  -- 4f. cc_dispatcher_duplicate_resolve: a device hold can be allowed ----------------------------------------------
  v_fn := 'cc_dispatcher_duplicate_resolve';
  select pg_get_functiondef('public.cc_dispatcher_duplicate_resolve(uuid,text,text)'::regprocedure) into v_def;
  if position('bl_disp_0620' in v_def) = 0 then
    a := E'  if o.blocked_at is not null then\n';
    b := E'  if p_action = ''allow'' and o.user_id is not null then\n';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1
       or (length(v_def) - length(replace(v_def, b, ''))) / length(b) <> 1 then raise exception 'bl_disp_0620: % anchors', v_fn; end if;
    v_def := replace(v_def, a,
         E'  -- bl_disp_0620: a shared device is not a shared person — staff may allow a DEVICE hold\n'
      || E'  if o.blocked_at is not null and not (h.via = ''device'' and p_action = ''allow'') then\n');
    v_def := replace(v_def, b, E'  if p_action = ''allow'' and o.user_id is not null and h.via <> ''device'' then\n');
    execute v_def;
  end if;
end $mig$;
