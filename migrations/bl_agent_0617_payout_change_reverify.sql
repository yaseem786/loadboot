-- bl_agent_0617 — Payout account: unique per person, and a change after approval needs approval again
-- (owner decision, 1 Dec 2026 — "ek banda ek account" part 1, M1).
--
-- WHY (three gaps found on prod, 1 Dec 2026):
--   1. agent_save_onboarding merges new payout details over the old ones and leaves payout_status = 'verified'.
--      Anyone who can sign in to a verified account (or who takes it over) can point the next payout at a
--      different bank account; only the security.payout_changed email went out.
--   2. agent_request_payout only checked that a payout METHOD exists, not that the details are approved.
--   3. Nothing stopped two users from saving the same bank account / IBAN / wallet / Payoneer email.
--
-- WHAT:
--   * app_private.payout_account_keys(jsonb)  — the normalised "which account is this" keys of a payout_details blob.
--   * BEFORE trigger on agent_profiles        — (a) refuses an account another user already has,
--                                               (b) verified + account or method changed -> payout_status 'pending'.
--     It lives in a trigger so every writer is covered, not just the onboarding RPC.
--   * agent_save_onboarding                   — same duplicate check up front, but it RETURNS {ok:false,error}
--     instead of raising, so the attempt (who + whose account) survives in the audit log and the staff bell.
--     The person only ever sees "These payout details can't be used." (owner: silent block, reason only in CC).
--   * agent_request_payout                    — refuses while payout_status is pending / rejected / info_requested.
--   * trg_comm_payout_agent                   — the existing security.payout_changed email gets a Status row when
--     the change put the account back to pending. No new email key.
-- No existing row is changed by this migration. No new function in `public` (anon surface unchanged).

-- 1. Account keys ---------------------------------------------------------------------------------------------
create or replace function app_private.payout_account_keys(p jsonb)
returns text[]
language sql
immutable
set search_path = app_private, public
as $$
  select coalesce(array_agg(k order by k), '{}'::text[]) from (
    select 'iban:' || v as k
      from (select upper(regexp_replace(coalesce(p->>'iban',''), '[^A-Za-z0-9]', '', 'g')) v) x where length(v) >= 5
    union
    select 'acct:' || r || '/' || v
      from (select upper(regexp_replace(coalesce(p->>'account',''), '[^A-Za-z0-9]', '', 'g')) v,
                   upper(regexp_replace(coalesce(p->>'routing',''), '[^A-Za-z0-9]', '', 'g')) r) x where length(v) >= 4
    union
    select 'wallet:' || v
      from (select lower(btrim(coalesce(p->>'wallet',''))) v) x where length(v) >= 8
    union
    select 'payoneer:' || v
      from (select lower(btrim(coalesce(p->>'email',''))) v) x where position('@' in v) > 1
  ) s
  where jsonb_typeof(p) = 'object';
$$;
revoke execute on function app_private.payout_account_keys(jsonb) from public, anon;

create index if not exists agent_profiles_payout_keys_gin
  on app_private.agent_profiles using gin (app_private.payout_account_keys(payout_details));

-- 2. Guard trigger --------------------------------------------------------------------------------------------
create or replace function app_private.trg_payout_account_guard()
returns trigger
language plpgsql
security definer
set search_path = app_private, public
as $$
declare
  nk text[] := app_private.payout_account_keys(new.payout_details);
  ok text[] := case when tg_op = 'UPDATE' then app_private.payout_account_keys(old.payout_details) else '{}'::text[] end;
  added text[];
  k text;
begin
  if tg_op = 'UPDATE' and nk = ok and new.payout_method is not distinct from old.payout_method then
    return new;                                   -- account untouched (name, address, review stamps…): nothing to do
  end if;

  select coalesce(array_agg(x), '{}'::text[]) into added from unnest(nk) x where not (x = any(ok));
  if cardinality(added) > 0 then
    foreach k in array added loop perform pg_advisory_xact_lock(hashtextextended(k, 0)); end loop;
    if exists (select 1 from app_private.agent_profiles a
                where a.user_id <> new.user_id
                  and app_private.payout_account_keys(a.payout_details) && added) then
      raise exception 'These payout details can''t be used.' using errcode = '22023', hint = 'PAYOUT_UNAVAILABLE';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.payout_details->>'payout_status' = 'verified' and cardinality(nk) > 0 then
    new.payout_details := new.payout_details
      || jsonb_build_object('payout_status', 'pending', 'payout_changed_at', now(), 'payout_reason', '');
    begin
      insert into app_private.notifications(recipient_role, channel, template_key, payload)
      values ('staff', 'in_app', 'agent.payout_reverify', jsonb_build_object(
        'user', new.user_id,
        'title', '🏦 Payout account changed — approve again',
        'body', coalesce(nullif(btrim(new.full_name), ''), 'An agent')
                || ' changed a verified payout account. Payouts are paused until you verify the new details in the Agents tab.'));
    exception when others then null; end;
    perform app_private.disp_audit('agent.payout.reverify_required', 'agent', new.user_id::text, null,
      coalesce(nullif(btrim(new.full_name), ''), 'agent') || ' — verified payout account changed, back to pending',
      jsonb_build_object('method_before', old.payout_method, 'method_after', new.payout_method));
  end if;
  return new;
end $$;
revoke execute on function app_private.trg_payout_account_guard() from public, anon;

drop trigger if exists payout_account_guard on app_private.agent_profiles;
create trigger payout_account_guard
  before insert or update on app_private.agent_profiles
  for each row execute function app_private.trg_payout_account_guard();

-- 3-5. Patch three live functions by anchor (CLAUDE.md §3: read the current definition, replace one string) ----
do $mig$
declare
  v_def text;
  v_new text;

  a1 constant text := 'declare v_status text; v_email text; v_in jsonb; v_k text;';
  a2 constant text := E'\n  insert into app_private.agent_profiles as ap (';
  a3 constant text := E'  if coalesce(v_prof.payout_method,'''') = '''' then raise exception ''no payout account on file — add it in Get Verified'' using errcode=''22023''; end if;\n';
  a4 constant text := E'    perform app_private.sec_payout_mail(';
begin
  -- 3. agent_save_onboarding: duplicate account -> log + {ok:false}, nothing saved
  select pg_get_functiondef('public.agent_save_onboarding(jsonb, boolean)'::regprocedure) into v_def;
  if position('v_dup uuid' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, a1, ''))) / length(a1) <> 1
       or (length(v_def) - length(replace(v_def, a2, ''))) / length(a2) <> 1 then
      raise exception 'bl_agent_0617: agent_save_onboarding anchors not found exactly once';
    end if;
    v_new := replace(v_def, a1, a1 || ' v_dup uuid; v_keys text[];');
    v_new := replace(v_new, a2, E'\n'
      || E'  -- bl_agent_0617: a payout account that another user already has is refused, quietly.\n'
      || E'  select coalesce(array_agg(x), ''{}''::text[]) into v_keys\n'
      || E'    from unnest(app_private.payout_account_keys(\n'
      || E'           coalesce((select ap0.payout_details from app_private.agent_profiles ap0 where ap0.user_id = auth.uid()), ''{}''::jsonb) || v_in)) x\n'
      || E'   where not (x = any(app_private.payout_account_keys(\n'
      || E'           (select ap0.payout_details from app_private.agent_profiles ap0 where ap0.user_id = auth.uid()))));\n'
      || E'  if cardinality(v_keys) > 0 then\n'
      || E'    select a.user_id into v_dup from app_private.agent_profiles a\n'
      || E'     where a.user_id <> auth.uid() and app_private.payout_account_keys(a.payout_details) && v_keys limit 1;\n'
      || E'    if v_dup is not null then\n'
      || E'      perform app_private.disp_audit(''agent.payout.duplicate_blocked'', ''agent'', auth.uid()::text, null,\n'
      || E'        coalesce(nullif(btrim(p->>''full_name''),''''), ''A user'') || '' tried to save a payout account that belongs to another user'',\n'
      || E'        jsonb_build_object(''matched_user'', v_dup, ''kinds'', (select jsonb_agg(distinct split_part(x, '':'', 1)) from unnest(v_keys) x)));\n'
      || E'      begin\n'
      || E'        insert into app_private.notifications(recipient_role, channel, template_key, payload)\n'
      || E'        values (''staff'', ''in_app'', ''agent.payout_duplicate'', jsonb_build_object(\n'
      || E'          ''user'', auth.uid(), ''matched_user'', v_dup,\n'
      || E'          ''title'', ''🚩 Payout account already used by another user'',\n'
      || E'          ''body'', coalesce(nullif(btrim(p->>''full_name''),''''), ''A user'') || '' tried to save a payout account that is already on another account. Nothing was saved; they only saw "can''''t be used".''));\n'
      || E'      exception when others then null; end;\n'
      || E'      return jsonb_build_object(''ok'', false, ''code'', ''payout_unavailable'', ''error'', ''These payout details can''''t be used.'');\n'
      || E'    end if;\n'
      || E'  end if;\n'
      || substr(a2, 2));
    execute v_new;
  end if;

  -- 4. agent_request_payout: no request while the account is not approved
  select pg_get_functiondef('public.agent_request_payout()'::regprocedure) into v_def;
  if position('waiting for approval' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, a3, ''))) / length(a3) <> 1 then
      raise exception 'bl_agent_0617: agent_request_payout anchor not found exactly once';
    end if;
    execute replace(v_def, a3, a3
      || E'  if coalesce(v_prof.payout_details->>''payout_status'','''') in (''pending'',''rejected'',''info_requested'') then\n'
      || E'    raise exception ''Your payout details are waiting for approval.'' using errcode=''22023'';   -- bl_agent_0617\n'
      || E'  end if;\n');
  end if;

  -- 5. trg_comm_payout_agent: say so in the security email when the change paused payouts
  select pg_get_functiondef('app_private.trg_comm_payout_agent()'::regprocedure) into v_def;
  if position('bl_agent_0617' in v_def) = 0 then
    if (length(v_def) - length(replace(v_def, a4, ''))) / length(a4) <> 1 then
      raise exception 'bl_agent_0617: trg_comm_payout_agent anchor not found exactly once';
    end if;
    execute replace(v_def, a4,
         E'    if tg_op = ''UPDATE'' and old.payout_details->>''payout_status'' = ''verified''\n'
      || E'       and new.payout_details->>''payout_status'' = ''pending'' then   -- bl_agent_0617\n'
      || E'      v_rows := v_rows || jsonb_build_array(jsonb_build_array(''Status'',\n'
      || E'        ''Waiting for LoadBoot approval — payouts are paused until we confirm the new account''));\n'
      || E'    end if;\n'
      || a4);
  end if;
end $mig$;
