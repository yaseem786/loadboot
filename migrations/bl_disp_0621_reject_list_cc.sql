-- bl_disp_0621 — Reject list in the Command Center ("ek banda ek account", M4; list = 0618, link engine = 0620).
--
-- WHAT:
--   * public.cc_dispatcher_reject_list()            — one read for CC → Dispatchers → "Reject list": the blocked people and
--     what of theirs is on the list, sign-ups waiting on a shared-device decision, safe devices, people staff cleared.
--   * public.cc_device_safelist_set(key, note, remove) — add / remove a safe device (owner's and office machines). Adding
--     one also takes that device off the reject list.
--   * public.cc_dispatcher_unblock(user, note)      — lift a block the REJECT LIST put on someone (a wrong match). A block
--     from an upheld carrier report stays permanent and is refused here. The person is recorded in
--     app_private.dispatcher_blocklist_cleared so the same match does not close them again; their status stays
--     'rejected' and staff reactivate the application the normal way.
--   * dispatcher_blocklist_matches skips a person staff cleared.
--   * Two error texts no longer claim "a carrier report was upheld" for every block.
-- All three public functions are staff-only (disp_is_staff) and revoked from anon — the anon surface does not move.
-- No e-mail.
--
-- Rollback: drop function public.cc_dispatcher_reject_list(), public.cc_device_safelist_set(text,text,boolean),
--           public.cc_dispatcher_unblock(uuid,text); drop table app_private.dispatcher_blocklist_cleared;
--           re-apply dispatcher_blocklist_matches from bl_disp_0620.

-- 1. People staff cleared ---------------------------------------------------------------------------------------
create table if not exists app_private.dispatcher_blocklist_cleared (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  cleared_by uuid,
  note       text,
  cleared_at timestamptz not null default now()
);
alter table app_private.dispatcher_blocklist_cleared enable row level security;
revoke all on app_private.dispatcher_blocklist_cleared from public, anon, authenticated;
comment on table app_private.dispatcher_blocklist_cleared is
  'bl_disp_0621: people management cleared after a wrong reject-list match — dispatcher_blocklist_matches skips them.';

do $mig$
declare v_def text; a text;
begin
  select pg_get_functiondef('app_private.dispatcher_blocklist_matches(uuid,text,text,jsonb)'::regprocedure) into v_def;
  if position('bl_disp_0621' in v_def) = 0 then
    a := E'   where m.key is not null and m.key <> '''' and b.source_user is distinct from p_user\n';
    if (length(v_def) - length(replace(v_def, a, ''))) / length(a) <> 1 then raise exception 'bl_disp_0621: matches anchor'; end if;
    execute replace(v_def, a, a
      || E'     and not exists (select 1 from app_private.dispatcher_blocklist_cleared c where c.user_id = p_user)   -- bl_disp_0621\n');
  end if;

  select pg_get_functiondef('public.cc_dispatcher_decide(uuid,text,text)'::regprocedure) into v_def;
  a := '''permanently blocked — a carrier report was upheld; no reinstate''';
  if position(a in v_def) > 0 then
    execute replace(v_def, a, '''permanently blocked — no reinstate. The reason is in the review note; a block that came from the reject list can be lifted in Dispatchers → Reject list.''');
  end if;

  select pg_get_functiondef('public.cc_dispatcher_duplicate_resolve(uuid,text,text)'::regprocedure) into v_def;
  a := '''the earlier record is permanently blocked — a carrier report was upheld; no second application''';
  if position(a in v_def) > 0 then
    execute replace(v_def, a, '''the earlier record is permanently blocked — no second application. You can only close this duplicate.''');
  end if;
end $mig$;

-- 2. The read ---------------------------------------------------------------------------------------------------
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
           group by b.source_user, d.user_id, d.full_name, u.email, d.status, d.blocked_at, d.blocked_reason
        ) x), '[]'::jsonb),
    'holds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', h.user_id, 'name', d.full_name, 'email', u.email, 'status', d.status,
               'held_at', h.held_at, 'attempts', h.attempts,
               'source_name', (select o.full_name from app_private.dispatcher_profiles o where o.user_id = h.dup_of))
             order by h.held_at desc)
        from app_private.dispatcher_dup_holds h
        left join app_private.dispatcher_profiles d on d.user_id = h.user_id
        left join auth.users u on u.id = h.user_id
       where h.via = 'device' and h.resolved_at is null), '[]'::jsonb),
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

-- 3. Safe devices -----------------------------------------------------------------------------------------------
create or replace function public.cc_device_safelist_set(p_key text, p_note text default null, p_remove boolean default false)
returns jsonb
language plpgsql security definer set search_path = app_private, public as $$
declare v_key text := btrim(coalesce(p_key, '')); v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_n int := 0;
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  if length(v_key) < 8 or length(v_key) > 80 then return jsonb_build_object('error', 'That is not a device key.'); end if;
  if p_remove then
    delete from app_private.device_safelist where device_key = v_key;
    if not found then return jsonb_build_object('error', 'That device is not on the safe list.'); end if;
    perform app_private.disp_audit('dispatcher.safelist.removed', 'device', v_key, null,
      'Device ' || left(v_key, 12) || '… removed from the safe list — it counts as evidence again', jsonb_build_object('note', v_note));
    return jsonb_build_object('ok', true, 'removed', true);
  end if;
  if v_note is null then return jsonb_build_object('error', 'Please say whose device this is (e.g. "Yaseen — office laptop").'); end if;
  insert into app_private.device_safelist (device_key, note, added_by) values (v_key, left(v_note, 200), auth.uid())
  on conflict (device_key) do update set note = excluded.note;
  delete from app_private.dispatcher_blocklist where kind = 'device' and key = v_key;
  get diagnostics v_n = row_count;
  perform app_private.disp_audit('dispatcher.safelist.added', 'device', v_key, null,
    'Device ' || left(v_key, 12) || '… marked safe (' || left(v_note, 200) || ')' || case when v_n > 0 then ' — taken off the reject list' else '' end,
    jsonb_build_object('note', v_note, 'removed_from_reject_list', v_n));
  return jsonb_build_object('ok', true, 'removed_from_reject_list', v_n);
end $$;
revoke execute on function public.cc_device_safelist_set(text, text, boolean) from public, anon;
grant execute on function public.cc_device_safelist_set(text, text, boolean) to authenticated, service_role;

-- 4. Lift a wrong reject-list block -----------------------------------------------------------------------------
create or replace function public.cc_dispatcher_unblock(p_user uuid, p_note text)
returns jsonb
language plpgsql security definer set search_path = app_private, public as $$
declare d app_private.dispatcher_profiles; v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  if v_note is null or length(v_note) < 5 then return jsonb_build_object('error', 'Please write why this is a different person — it goes on the record.'); end if;
  select * into d from app_private.dispatcher_profiles where user_id = p_user for update;
  if not found then return jsonb_build_object('error', 'dispatcher not found'); end if;
  if d.blocked_at is null then return jsonb_build_object('error', 'This dispatcher is not blocked.'); end if;
  if coalesce(d.blocked_reason, '') not like 'Reject list match%' then
    return jsonb_build_object('error', 'This block came from an upheld carrier report. It is permanent and cannot be lifted.');
  end if;
  insert into app_private.dispatcher_blocklist_cleared (user_id, cleared_by, note) values (p_user, auth.uid(), left(v_note, 500))
  on conflict (user_id) do update set cleared_by = excluded.cleared_by, note = excluded.note, cleared_at = now();
  -- trg_dispatcher_blocklist takes this person's own keys off the list again
  update app_private.dispatcher_profiles
     set blocked_at = null, blocked_reason = null,
         review_note = 'Reject-list block lifted ' || to_char(now(), 'DD Mon YYYY') || ' — ' || left(v_note, 500)
                       || E'\n(was: ' || coalesce(d.blocked_reason, '?') || ')',
         updated_at = now()
   where user_id = p_user;
  perform app_private.disp_audit('dispatcher.blocklist.lifted', 'dispatcher', p_user::text, null,
    coalesce(nullif(btrim(d.full_name), ''), 'dispatcher') || ': reject-list block lifted by management — ' || left(v_note, 300),
    jsonb_build_object('note', v_note, 'was', d.blocked_reason));
  return jsonb_build_object('ok', true, 'status', d.status);
end $$;
revoke execute on function public.cc_dispatcher_unblock(uuid, text) from public, anon;
grant execute on function public.cc_dispatcher_unblock(uuid, text) to authenticated, service_role;
