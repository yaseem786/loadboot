-- bl_disp_0622 — Reject list: add an ID number, phone or e-mail by hand (owner request, 1 Dec 2026).
--
-- WHAT:
--   * dispatcher_blocklist.added_by — set only on rows staff typed in; those rows have no source account.
--   * public.cc_dispatcher_blocklist_add(kind, value, reason)  — kind is id / phone / email. The value is normalised the
--     same way the sign-up form's is. Refused when it already belongs to a dispatcher on file (staff are told who) or
--     to an admin login: the hand list is for people who have NO account yet ("never hire this person").
--   * public.cc_dispatcher_blocklist_remove(id)                 — only rows that were added by hand.
--   * cc_dispatcher_reject_list() returns them under 'manual' and keeps them out of 'people'.
-- The link engine (0620) needs no change: an ID or e-mail match closes the sign-up, a VERIFIED phone closes it, a phone
-- that was only typed holds it for staff. Staff-only, revoked from anon — the anon surface does not move. No e-mail.
--
-- Rollback: drop function public.cc_dispatcher_blocklist_add(text,text,text), public.cc_dispatcher_blocklist_remove(bigint);
--           delete from app_private.dispatcher_blocklist where added_by is not null;
--           alter table app_private.dispatcher_blocklist drop column added_by; re-apply cc_dispatcher_reject_list from 0621.

alter table app_private.dispatcher_blocklist add column if not exists added_by uuid;
comment on column app_private.dispatcher_blocklist.added_by is 'bl_disp_0622: staff member who typed this row in by hand (null = filled from a blocked account).';

create or replace function public.cc_dispatcher_reject_list()
returns jsonb
language plpgsql stable security definer set search_path = app_private, public as $$
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  return jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(x.j order by x.at desc)
        from (
          select max(b.created_at) at, jsonb_build_object(
                   'user_id', b.source_user, 'exists', d.user_id is not null,
                   'name', d.full_name, 'email', u.email, 'status', d.status,
                   'blocked_at', coalesce(d.blocked_at, min(b.created_at)),
                   'reason', coalesce(d.blocked_reason, max(b.reason)),
                   'auto', coalesce(d.blocked_reason like 'Reject list match%', false),
                   'keys', jsonb_agg(jsonb_build_object(
                             'kind', b.kind,
                             'label', case b.kind
                                        when 'email'  then app_private.mask_email(b.key)
                                        when 'device' then left(b.key, 12) || '…'
                                        when 'payout' then split_part(b.key, ':', 1) || ' …' || right(b.key, 4)
                                        else '…' || right(b.key, 4) end,
                             'device_key', case when b.kind = 'device' then b.key end)
                           order by b.kind, b.key)) j
            from app_private.dispatcher_blocklist b
            left join app_private.dispatcher_profiles d on d.user_id = b.source_user
            left join auth.users u on u.id = b.source_user
           where b.added_by is null
           group by b.source_user, d.user_id, d.full_name, u.email, d.status, d.blocked_at, d.blocked_reason
        ) x), '[]'::jsonb),
    'holds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', h.user_id, 'name', d.full_name, 'email', u.email, 'status', d.status,
               'held_at', h.held_at, 'attempts', h.attempts, 'via', h.via,
               'source_name', (select o.full_name from app_private.dispatcher_profiles o where o.user_id = h.dup_of))
             order by h.held_at desc)
        from app_private.dispatcher_dup_holds h
        left join app_private.dispatcher_profiles d on d.user_id = h.user_id
        left join auth.users u on u.id = h.user_id
       where (h.via = 'device' or h.dup_of is null) and h.resolved_at is null), '[]'::jsonb),
    'manual', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'kind', b.kind,
               'label', case b.kind when 'email' then app_private.mask_email(b.key) else '…' || right(b.key, 4) end,
               'reason', b.reason, 'added_at', b.created_at,
               'added_by', (select coalesce(nullif(btrim(pr.contact_name), ''), pr.email) from public.profiles pr where pr.id = b.added_by))
             order by b.created_at desc)
        from app_private.dispatcher_blocklist b where b.added_by is not null), '[]'::jsonb),
    'safelist', coalesce((
      select jsonb_agg(jsonb_build_object('device_key', s.device_key, 'note', s.note, 'added_at', s.added_at,
               'added_by', (select coalesce(nullif(btrim(pr.contact_name), ''), pr.email) from public.profiles pr where pr.id = s.added_by))
             order by s.added_at desc)
        from app_private.device_safelist s), '[]'::jsonb),
    'cleared', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', c.user_id, 'name', d.full_name, 'email', u.email, 'status', d.status,
               'note', c.note, 'cleared_at', c.cleared_at)
             order by c.cleared_at desc)
        from app_private.dispatcher_blocklist_cleared c
        left join app_private.dispatcher_profiles d on d.user_id = c.user_id
        left join auth.users u on u.id = c.user_id), '[]'::jsonb));
end $$;
revoke execute on function public.cc_dispatcher_reject_list() from public, anon;
grant execute on function public.cc_dispatcher_reject_list() to authenticated, service_role;
revoke execute on function public.cc_dispatcher_reject_list() from public, anon;
grant execute on function public.cc_dispatcher_reject_list() to authenticated, service_role;

create or replace function public.cc_dispatcher_blocklist_add(p_kind text, p_value text, p_reason text)
returns jsonb
language plpgsql security definer set search_path = app_private, public as $$
declare v_kind text := lower(btrim(coalesce(p_kind, ''))); v_val text := btrim(coalesce(p_value, ''));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), ''); v_key text; v_who text; v_label text; v_id bigint;
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  if v_kind not in ('id', 'phone', 'email') then return jsonb_build_object('error', 'Choose ID number, phone or e-mail.'); end if;
  if v_reason is null or length(v_reason) < 5 then return jsonb_build_object('error', 'Please write why this is going on the reject list — it goes on the record.'); end if;
  if v_kind = 'email' and position('@' in v_val) < 2 then return jsonb_build_object('error', 'That does not look like an e-mail address.'); end if;
  v_key := case v_kind when 'id' then app_private.disp_id_key(v_val) when 'phone' then app_private.disp_phone_key(v_val)
                       else app_private.disp_email_key(v_val) end;
  if v_key is null or v_key = '' then
    return jsonb_build_object('error', case v_kind when 'id' then 'That ID number is too short to use.' when 'phone' then 'That does not look like a phone number — include the country code.' else 'That does not look like an e-mail address.' end);
  end if;
  if exists (select 1 from app_private.dispatcher_blocklist b where b.kind = v_kind and b.key = v_key) then
    return jsonb_build_object('error', 'That is already on the reject list.');
  end if;
  -- it must not belong to someone we already have: that person is handled on their own page, not by a typed row
  select coalesce(nullif(btrim(d.full_name), ''), 'a dispatcher') || ' (' || d.status || ')' into v_who
    from app_private.dispatcher_profiles d
    left join auth.users u on u.id = d.user_id
   where (v_kind = 'id'    and exists (select 1 from app_private.dispatcher_identity i where i.user_id = d.user_id and i.id_key = v_key))
      or (v_kind = 'phone' and (app_private.disp_phone_key(d.phone) = v_key
                                or exists (select 1 from app_private.dispatcher_phone_verified v where v.user_id = d.user_id and v.phone_key = v_key)))
      or (v_kind = 'email' and app_private.disp_email_key(u.email) = v_key)
   order by d.created_at limit 1;
  if v_who is not null then
    return jsonb_build_object('error', 'This already belongs to ' || v_who || ' on file. Nothing was added — decide on that dispatcher from their own page.');
  end if;
  if v_kind = 'email' and exists (select 1 from auth.users u join public.profiles pr on pr.id = u.id
                                   where pr.role = 'admin' and app_private.disp_email_key(u.email) = v_key) then
    return jsonb_build_object('error', 'That e-mail is an admin login. Nothing was added.');
  end if;
  insert into app_private.dispatcher_blocklist (kind, key, source_user, reason, added_by)
  values (v_kind, v_key, null, left(v_reason, 500), auth.uid()) returning id into v_id;
  v_label := case v_kind when 'email' then app_private.mask_email(v_key) else '…' || right(v_key, 4) end;
  perform app_private.disp_audit('dispatcher.blocklist.manual_added', 'blocklist', v_id::text, null,
    'Reject list: ' || v_kind || ' ' || v_label || ' added by hand — ' || left(v_reason, 300),
    jsonb_build_object('kind', v_kind, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'id', v_id, 'label', v_label);
end $$;
revoke execute on function public.cc_dispatcher_blocklist_add(text, text, text) from public, anon;
grant execute on function public.cc_dispatcher_blocklist_add(text, text, text) to authenticated, service_role;

create or replace function public.cc_dispatcher_blocklist_remove(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = app_private, public as $$
declare b app_private.dispatcher_blocklist;
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  delete from app_private.dispatcher_blocklist where id = p_id and added_by is not null returning * into b;
  if b.id is null then return jsonb_build_object('error', 'Only an entry that was added by hand can be removed here.'); end if;
  perform app_private.disp_audit('dispatcher.blocklist.manual_removed', 'blocklist', p_id::text, null,
    'Reject list: hand-added ' || b.kind || ' ' || case b.kind when 'email' then app_private.mask_email(b.key) else '…' || right(b.key, 4) end || ' removed',
    jsonb_build_object('kind', b.kind, 'reason', b.reason));
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.cc_dispatcher_blocklist_remove(bigint) from public, anon;
grant execute on function public.cc_dispatcher_blocklist_remove(bigint) to authenticated, service_role;

-- The link engine's note names a hand-added entry (and its reason) instead of "a blocked dispatcher".
do $mig$
declare v_def text; a text; b text;
begin
  select pg_get_functiondef('app_private.dispatcher_blocklist_enforce(uuid,text,text,text,jsonb,boolean)'::regprocedure) into v_def;
  if position('bl_disp_0622' in v_def) = 0 then
    a := E'                         ''a blocked dispatcher'');\n';
    b := ''') — same person as '' || v_src_name || '', who is blocked. Found at: ''';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1
       or (length(v_def) - length(replace(v_def, b, ''))) / length(b) <> 1 then raise exception 'bl_disp_0622: enforce anchors'; end if;
    v_def := replace(v_def, a,
         E'                         (select ''an entry staff added to the reject list by hand ("'' || left(coalesce(bb.reason, ''''), 120) || ''")''   -- bl_disp_0622\n'
      || E'                            from app_private.dispatcher_blocklist_matches(p_user, p_phone, p_proven_phone, p_payout) mm\n'
      || E'                            join app_private.dispatcher_blocklist bb on bb.kind = mm.kind and bb.key = mm.key\n'
      || E'                           where bb.added_by is not null order by mm.strong desc limit 1),\n'
      || a);
    v_def := replace(v_def, b, ''') — same as '' || v_src_name || case when v_src is null then '''' else '', who is blocked'' end || ''. Found at: ''');
    execute v_def;
  end if;
end $mig$;
