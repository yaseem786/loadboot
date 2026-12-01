-- bl_disp_0618 — Reject list, one phone per dispatcher, and "allow" switched off
-- (owner decisions 1 Dec 2026 — "ek banda ek account", M2; tajweez 2 and 4).
--
-- WHAT:
--   * app_private.dispatcher_blocklist (kind, key, source_user, reason) — the permanent reject list. It fills ITSELF
--     when a dispatcher is blocked (dispatcher_profiles.blocked_at goes null -> set): ID number, phone (typed and
--     verified), canonical e-mail, devices, payout account keys. Ordinary rejections never go in (tajweez 4) — they
--     keep their re-apply path. If a block is ever lifted, that person's rows are removed again.
--     source_user has NO foreign key on purpose: the list must outlive the account it came from.
--   * app_private.device_safelist — device keys that must never be treated as evidence (the owner's own computers
--     and phones, where demo / trial accounts are opened). A device seen on an admin account is skipped as well.
--   * dispatcher_phone_verified.phone_key is UNIQUE (0 duplicates on prod and staging, 1 Dec 2026). The two writers
--     (dispatcher_phone_code, cc_dispatcher_phone_verify) refuse a number another dispatcher already verified; the
--     applicant only sees "This number can't be used", the reason goes to the audit log and the staff bell.
--   * cc_dispatcher_duplicate_resolve: 'allow' is refused while the earlier record still exists (tajweez 2) — two
--     accounts for one person is no longer a button. New action 'close_duplicate' ("naya band"): the duplicate
--     stays closed and the hold stops asking for a decision. 'allow' survives only for the dead end where the
--     earlier application no longer exists.
-- NOT in this migration: matching new sign-ups against the list (M3, link engine) and the CC screens (M4).
-- Device ping: nothing to do — /app/agent loads carrier/app.js, which already calls device_seen (152 of 163
-- dispatchers have a device row on prod).
-- No e-mail, no new function in `public` (anon surface unchanged).
--
-- Rollback: drop trigger trg_dispatcher_blocklist on app_private.dispatcher_profiles;
--           drop function app_private.trg_dispatcher_blocklist(), app_private.dispatcher_blocklist_fill(uuid, text);
--           drop table app_private.dispatcher_blocklist, app_private.device_safelist;
--           drop index app_private.dispatcher_phone_verified_phone_key_uq;
--           re-apply the three functions without the "bl_disp_0618" blocks; restore the action check to
--           ('allowed','original_reactivated').

-- 1. Tables ---------------------------------------------------------------------------------------------------
create table if not exists app_private.dispatcher_blocklist (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('id','phone','email','device','payout')),
  key         text not null check (key <> ''),
  source_user uuid,
  reason      text,
  created_at  timestamptz not null default now(),
  unique (kind, key)
);
create index if not exists dispatcher_blocklist_source_idx on app_private.dispatcher_blocklist (source_user);
alter table app_private.dispatcher_blocklist enable row level security;
revoke all on app_private.dispatcher_blocklist from public, anon, authenticated;
comment on table app_private.dispatcher_blocklist is
  'bl_disp_0618: permanent reject list — identity keys of BLOCKED dispatchers only (never ordinary rejections). Filled by trg_dispatcher_blocklist.';

create table if not exists app_private.device_safelist (
  device_key text primary key,
  note       text,
  added_by   uuid,
  added_at   timestamptz not null default now()
);
alter table app_private.device_safelist enable row level security;
revoke all on app_private.device_safelist from public, anon, authenticated;
comment on table app_private.device_safelist is
  'bl_disp_0618: device keys that are never evidence of a shared person (owner / office machines). Admin-account devices are skipped automatically.';

-- 2. Fill on block --------------------------------------------------------------------------------------------
create or replace function app_private.dispatcher_blocklist_fill(p_user uuid, p_reason text)
returns int
language plpgsql security definer set search_path = app_private, public as $$
declare v_n int;
begin
  insert into app_private.dispatcher_blocklist (kind, key, source_user, reason)
  select k.kind, k.key, p_user, left(coalesce(p_reason, ''), 500)
    from (
      select 'id' kind, i.id_key key from app_private.dispatcher_identity i where i.user_id = p_user
      union
      select 'phone', app_private.disp_phone_key(d.phone) from app_private.dispatcher_profiles d where d.user_id = p_user
      union
      select 'phone', v.phone_key from app_private.dispatcher_phone_verified v where v.user_id = p_user
      union
      select 'email', app_private.disp_email_key(u.email) from auth.users u where u.id = p_user
      union
      select 'device', ud.device_key from app_private.user_devices ud
       where ud.user_id = p_user
         and not exists (select 1 from app_private.device_safelist s where s.device_key = ud.device_key)
         and not exists (select 1 from app_private.user_devices o join public.profiles pr on pr.id = o.user_id
                          where o.device_key = ud.device_key and pr.role = 'admin')
      union
      select 'payout', x.k from app_private.agent_profiles ap
        cross join lateral unnest(app_private.payout_account_keys(ap.payout_details)) x(k)
       where ap.user_id = p_user
    ) k
   where k.key is not null and k.key <> ''
  on conflict (kind, key) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function app_private.dispatcher_blocklist_fill(uuid, text) from public, anon, authenticated;

create or replace function app_private.trg_dispatcher_blocklist()
returns trigger
language plpgsql security definer set search_path = app_private, public as $$
declare v_n int;
begin
  if new.blocked_at is not null and (tg_op = 'INSERT' or old.blocked_at is null) then
    v_n := app_private.dispatcher_blocklist_fill(new.user_id, new.blocked_reason);
    perform app_private.disp_audit('dispatcher.blocklist.added', 'dispatcher', new.user_id::text, null,
      coalesce(nullif(btrim(new.full_name), ''), 'dispatcher') || ' — blocked; ' || v_n || ' identity key(s) added to the reject list',
      jsonb_build_object('keys', v_n));
  elsif tg_op = 'UPDATE' and old.blocked_at is not null and new.blocked_at is null then
    delete from app_private.dispatcher_blocklist where source_user = new.user_id;
    get diagnostics v_n = row_count;
    perform app_private.disp_audit('dispatcher.blocklist.removed', 'dispatcher', new.user_id::text, null,
      coalesce(nullif(btrim(new.full_name), ''), 'dispatcher') || ' — block lifted; ' || v_n || ' key(s) removed from the reject list',
      jsonb_build_object('keys', v_n));
  end if;
  return null;
end $$;
revoke all on function app_private.trg_dispatcher_blocklist() from public, anon, authenticated;

drop trigger if exists trg_dispatcher_blocklist on app_private.dispatcher_profiles;
create trigger trg_dispatcher_blocklist
  after insert or update of blocked_at on app_private.dispatcher_profiles
  for each row execute function app_private.trg_dispatcher_blocklist();

-- anyone already blocked (0 on prod today) goes in now
do $$
declare r record;
begin
  for r in select user_id, blocked_reason from app_private.dispatcher_profiles where blocked_at is not null loop
    perform app_private.dispatcher_blocklist_fill(r.user_id, r.blocked_reason);
  end loop;
end $$;

-- 3. One verified phone, one dispatcher -----------------------------------------------------------------------
do $$
begin
  if exists (select 1 from app_private.dispatcher_phone_verified group by phone_key having count(*) > 1) then
    raise exception 'bl_disp_0618: dispatcher_phone_verified has duplicate phone_key rows — resolve them first';
  end if;
end $$;
create unique index if not exists dispatcher_phone_verified_phone_key_uq
  on app_private.dispatcher_phone_verified (phone_key);

alter table app_private.dispatcher_dup_holds drop constraint if exists dispatcher_dup_holds_action_check;
alter table app_private.dispatcher_dup_holds add constraint dispatcher_dup_holds_action_check
  check (action in ('allowed','original_reactivated','closed'));

-- 4. Patch the three functions by anchor ------------------------------------------------------------------------
do $mig$
declare v_def text;
  -- dispatcher_phone_code: just before the verified row is written
  a1 constant text := E'  select v.phone into v_old from app_private.dispatcher_phone_verified v where v.user_id = v_uid;\n';
  -- cc_dispatcher_phone_verify: just after the "no usable phone" check
  a2 constant text := E'''This dispatcher has no usable phone number on file.''); end if;\n';
  -- cc_dispatcher_duplicate_resolve
  a3 constant text := E'if p_action not in (''allow'',''reactivate_original'') then';
  a4 constant text := E'  if o.blocked_at is not null then\n';
  a5 constant text := E'  if p_action = ''allow'' then\n';
begin
  -- 4a. dispatcher_phone_code
  select pg_get_functiondef('public.dispatcher_phone_code(text)'::regprocedure) into v_def;
  if position('bl_disp_0618' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, a1, ''))) / length(a1) <> 1 then
      raise exception 'bl_disp_0618: dispatcher_phone_code anchor not found exactly once';
    end if;
    execute replace(v_def, a1,
         E'  if exists (select 1 from app_private.dispatcher_phone_verified o   -- bl_disp_0618: one verified phone, one dispatcher\n'
      || E'              where o.phone_key = app_private.disp_phone_key(vc.to_number) and o.user_id <> v_uid) then\n'
      || E'    perform app_private.disp_audit(''dispatcher.phone.duplicate_blocked'', ''dispatcher'', v_uid::text, null,\n'
      || E'      ''phone '' || app_private.mask_phone(vc.to_number) || '' is already verified on another dispatcher account — not verified here'',\n'
      || E'      jsonb_build_object(''matched_user'', (select o.user_id from app_private.dispatcher_phone_verified o\n'
      || E'         where o.phone_key = app_private.disp_phone_key(vc.to_number) and o.user_id <> v_uid limit 1)));\n'
      || E'    begin\n'
      || E'      insert into app_private.notifications(recipient_role, channel, template_key, payload)\n'
      || E'      values (''staff'', ''in_app'', ''dispatcher.phone_duplicate'', jsonb_build_object(\n'
      || E'        ''user'', v_uid,\n'
      || E'        ''title'', ''🚩 Phone already verified on another dispatcher'',\n'
      || E'        ''body'', ''A dispatcher entered a correct code for '' || app_private.mask_phone(vc.to_number)\n'
      || E'                  || '', but that number is already verified on another dispatcher account. It was not verified; they only saw "can''''t be used".''));\n'
      || E'    exception when others then null; end;\n'
      || E'    return jsonb_build_object(''ok'', false, ''why'', ''This number can''''t be used. Please contact support.'');\n'
      || E'  end if;\n'
      || a1);
  end if;

  -- 4b. cc_dispatcher_phone_verify
  select pg_get_functiondef('public.cc_dispatcher_phone_verify(uuid,text)'::regprocedure) into v_def;
  if position('bl_disp_0618' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, a2, ''))) / length(a2) <> 1 then
      raise exception 'bl_disp_0618: cc_dispatcher_phone_verify anchor not found exactly once';
    end if;
    execute replace(v_def, a2, a2
      || E'  if exists (select 1 from app_private.dispatcher_phone_verified o   -- bl_disp_0618: one verified phone, one dispatcher\n'
      || E'              where o.phone_key = app_private.disp_phone_key(v_phone) and o.user_id <> p_user) then\n'
      || E'    return jsonb_build_object(''error'', ''This number is already verified on another dispatcher account ('' || coalesce((select d.full_name\n'
      || E'      from app_private.dispatcher_phone_verified o join app_private.dispatcher_profiles d on d.user_id = o.user_id\n'
      || E'      where o.phone_key = app_private.disp_phone_key(v_phone) and o.user_id <> p_user limit 1), ''on file'') || ''). One person, one account.'');\n'
      || E'  end if;\n');
  end if;

  -- 4c. cc_dispatcher_duplicate_resolve
  select pg_get_functiondef('public.cc_dispatcher_duplicate_resolve(uuid,text,text)'::regprocedure) into v_def;
  if position('bl_disp_0618' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, a3, ''))) / length(a3) <> 1
       or (length(v_def) - length(replace(v_def, a4, ''))) / length(a4) <> 1
       or (length(v_def) - length(replace(v_def, a5, ''))) / length(a5) <> 1 then
      raise exception 'bl_disp_0618: cc_dispatcher_duplicate_resolve anchors not found exactly once';
    end if;
    v_def := replace(v_def, a3, E'if p_action not in (''allow'',''reactivate_original'',''close_duplicate'') then');
    v_def := replace(v_def, a4,
         E'  -- bl_disp_0618: "naya band" — the duplicate stays closed and the hold stops asking for a decision\n'
      || E'  if p_action = ''close_duplicate'' then\n'
      || E'    if h.resolved_at is not null then return jsonb_build_object(''error'',''this duplicate was already decided''); end if;\n'
      || E'    update app_private.dispatcher_dup_holds\n'
      || E'       set resolved_at = now(), resolved_by = auth.uid(), action = ''closed'', note = v_note\n'
      || E'     where user_id = p_user;\n'
      || E'    perform app_private.disp_audit(''dispatcher.duplicate.closed'', ''dispatcher'', p_user::text, null,\n'
      || E'      coalesce(v_name,''candidate'') || '': duplicate application closed — the earlier record ('' || coalesce(o.full_name, ''?'')\n'
      || E'      || '', '' || coalesce(o.status, ''?'') || '') is the only one that counts'',\n'
      || E'      jsonb_build_object(''dup_of'', h.dup_of, ''via'', h.via, ''note'', v_note));\n'
      || E'    return jsonb_build_object(''ok'', true, ''action'', ''closed'');\n'
      || E'  end if;\n'
      || a4);
    v_def := replace(v_def, a5,
         E'  -- bl_disp_0618 (owner, 1 Dec 2026): one person, one account — "allow" only when the earlier record is gone\n'
      || E'  if p_action = ''allow'' and o.user_id is not null then\n'
      || E'    return jsonb_build_object(''error'',''Allow is switched off: one person, one account. Reactivate the original application, or close this duplicate.'');\n'
      || E'  end if;\n'
      || a5);
    execute v_def;
  end if;
end $mig$;
