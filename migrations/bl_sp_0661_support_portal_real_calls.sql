-- bl_sp_0661 — Call Support Portal: a real call to the support line rings a free agent's browser
--
-- Owner decision 12 Dec 2026: "agents first, the rest to Riley" on the main line. bl_sp_0660 built the portal and its
-- routing rule (app_private.sp_route) but only test calls reached it. This wires the phone, on top of the dialer chain
-- that already exists (telnyx-hook -> public.dialer_hook_event -> ONE Telnyx action), not as a second system:
--
--   call.initiated to the support line
--     -> a dialer_calls row (source 'support') + sp_call_open() (the one door, as 0660 promised)
--     -> a free seated agent whose browser phone is connected: transfer to that agent's SIP, ring for sp_config.ring_secs
--     -> nobody free: transfer to Riley, exactly the action bl_voice_0458 sends today (row becomes source 'riley')
--   agent's leg rings out / is declined  -> the next free agent, else Riley
--   agent answers                        -> sp_calls on_call (recording starts through the existing rule)
--   caller hangs up                      -> sp_calls wrap_up (or abandoned + an open callback if nobody had answered)
--
-- SAFETY: the whole thing sits behind sp_config.real_calls, which is FALSE by default. With it off,
-- app_private.sp_hook_new returns NULL and dialer_hook_event behaves byte-for-byte as before. Turning it on is a
-- Command Center switch (cc_sp_config_set), audited. The support line is sp_config.line_number when set, otherwise
-- dialer_config.wa_number (the main line) — staging has no main-line number of its own, so it needs the override.
-- Unchanged on purpose: a carrier whose own dispatcher is released still rings that dispatcher first (bl_voice_0458b).
--
-- Security: three new public functions. sp_phone_beat is for a signed-in agent; sp_token_context and
-- sp_agent_set_credential are for the telnyx-token edge function only (service_role). All three are revoked from
-- public AND anon explicitly (CLAUDE.md §4) — the anon-executable surface must not change.

alter table app_private.sp_config
  add column if not exists real_calls  boolean not null default false,
  add column if not exists line_number text;

alter table app_private.sp_agents
  add column if not exists credential_id text,
  add column if not exists sip_username  text,
  add column if not exists phone_seen_at timestamptz;

create index if not exists sp_calls_dialer_idx on app_private.sp_calls (dialer_call_id) where dialer_call_id is not null;

-- ───────────────────────── routing: a real call only goes to an agent whose browser phone is connected ─────────────────────────
create or replace function app_private.sp_route(p_call uuid) returns text
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls; cfg app_private.sp_config; v_agent uuid;
begin
  perform pg_advisory_xact_lock(hashtext('sp_route'));
  select * into c from app_private.sp_calls where id = p_call for update;
  if not found or c.status <> 'ringing' then return 'skip'; end if;
  select * into cfg from app_private.sp_config where id = 1;

  select a.user_id into v_agent
    from app_private.sp_agents a
   where cfg.enabled and a.active and a.state = 'ready' and a.last_seen_at > now() - interval '45 seconds'
     and not (a.user_id = any (c.tried_agents))
     -- bl_sp_0661: a real call needs a phone to ring
     and (c.dialer_call_id is null or (a.sip_username is not null and a.phone_seen_at > now() - interval '75 seconds'))
     and not exists (select 1 from app_private.sp_calls x where x.agent_user_id = a.user_id and x.status in ('ringing','on_call','wrap_up'))
   order by (select max(coalesce(x.ended_at, x.started_at)) from app_private.sp_calls x where x.agent_user_id = a.user_id) asc nulls first, a.seated_at asc
   limit 1;

  if v_agent is not null then
    update app_private.sp_calls set agent_user_id = v_agent, handled_by = 'agent', ring_started_at = now(),
           tried_agents = tried_agents || v_agent, updated_at = now() where id = p_call;
    return 'agent';
  end if;

  update app_private.sp_calls
     set status = 'riley', handled_by = 'riley', agent_user_id = null, ring_started_at = null, updated_at = now(),
         riley_reason = case when not cfg.enabled then 'Portal is switched off'
                             when cardinality(c.tried_agents) > 0 then 'No agent picked up in time'
                             else 'Every seated agent was busy' end,
         riley_note = case when c.is_test then 'TEST CALL. Riley answered because no agent was free. Caller asked for a person; Riley promised a call back today.' end,
         callback_status = 'open', ended_at = case when c.is_test then now() else ended_at end
   where id = p_call;
  return 'riley';
end $$;

-- Housekeeping. A real call is moved on by Telnyx events (the ring timeout), never by this timer: the timer cannot
-- move a phone call, it would only make the screen disagree with the phone.
create or replace function app_private.sp_tick() returns void
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; r record;
begin
  select * into cfg from app_private.sp_config where id = 1;
  for r in select id from app_private.sp_calls
            where status = 'ringing' and dialer_call_id is null
              and (ring_started_at is null or ring_started_at < now() - make_interval(secs => cfg.ring_secs))
  loop
    update app_private.sp_calls set agent_user_id = null, ring_started_at = null where id = r.id;
    perform app_private.sp_route(r.id);
  end loop;
  -- safety net: a real call whose hang-up event never reached us must not hold a line or an agent for ever
  update app_private.sp_calls set status = 'abandoned', ended_at = coalesce(ended_at, now()), ring_started_at = null, updated_at = now()
   where dialer_call_id is not null and status = 'ringing' and started_at < now() - interval '5 minutes';
  update app_private.sp_calls set status = 'wrap_up', ended_at = coalesce(ended_at, now()), updated_at = now()
   where dialer_call_id is not null and status = 'on_call' and answered_at < now() - interval '4 hours';
  -- an agent whose browser went away gives the seat back
  update app_private.sp_agents set state = 'off', seated_at = null, updated_at = now()
   where state <> 'off' and coalesce(last_seen_at, 'epoch') < now() - interval '3 minutes'
     and not exists (select 1 from app_private.sp_calls x where x.agent_user_id = sp_agents.user_id and x.status in ('on_call','wrap_up'));
  -- a test call left "on call" for an hour is closed so a line is never stuck
  update app_private.sp_calls set status = 'wrap_up', ended_at = now(), updated_at = now()
   where is_test and status = 'on_call' and answered_at < now() - interval '60 minutes';
end $$;

-- ───────────────────────── the Telnyx side ─────────────────────────
-- The ONE Telnyx action for a support call, from where its sp_calls row stands now: ring the assigned agent, or Riley.
create or replace function app_private.sp_hook_action(p_dcall uuid) returns jsonb
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare d app_private.dialer_calls; c app_private.sp_calls; a app_private.sp_agents; cfg app_private.sp_config;
        v_riley text; v_cs text; v_bs text;
begin
  select * into d from app_private.dialer_calls where id = p_dcall;
  if d.id is null then return null; end if;
  select * into c from app_private.sp_calls where dialer_call_id = p_dcall order by started_at desc limit 1;
  select * into cfg from app_private.sp_config where id = 1;
  v_cs := encode(convert_to(d.id::text, 'UTF8'), 'base64');
  v_bs := encode(convert_to('b:' || d.id::text, 'UTF8'), 'base64');

  if c.status = 'ringing' and c.agent_user_id is not null then
    select * into a from app_private.sp_agents where user_id = c.agent_user_id;
    if a.sip_username is not null then
      return jsonb_build_object('type', 'transfer', 'call_control_id', d.telnyx_call_control_id,
               -- owner rule 12 Dec 2026: an agent never sees a caller's number. The agent's leg is presented with
               -- OUR line as the caller id, so the number does not reach the browser even inside the SIP invite.
               'to', 'sip:' || a.sip_username || '@sip.telnyx.com', 'from', coalesce(d.to_number, d.from_number),
               'timeout_secs', cfg.ring_secs, 'client_state', v_cs, 'target_leg_client_state', v_bs);
    end if;
  end if;

  -- Riley. From here the row is an ordinary Riley-line call (bl_voice_0458): her leg is the fallback leg,
  -- answered -> 'forwarded', unanswered -> voicemail + callback, all by the existing chain.
  select from_number into v_riley from app_private.retell_config where id = 1;
  if nullif(v_riley, '') is null then
    return jsonb_build_object('type', 'fallback');
  end if;
  update app_private.dialer_calls set source = 'riley', fallback_tried = true, updated_at = now() where id = d.id;
  return jsonb_build_object('type', 'transfer', 'fwd', true, 'call_control_id', d.telnyx_call_control_id, 'to', v_riley,
           'from', coalesce(d.from_number, d.to_number), 'timeout_secs', 30, 'client_state', v_cs, 'target_leg_client_state', v_bs);
end $$;

-- A brand-new inbound call. NULL = "not a support-line call, carry on as before".
create or replace function app_private.sp_hook_new(p_from text, p_from_raw text, p_to text, p_cc text, p_sess text, p_leg text)
returns jsonb language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; dcfg app_private.dialer_config; v_line text; d app_private.dialer_calls; v_rd record; act jsonb;
begin
  select * into cfg from app_private.sp_config where id = 1;
  if not coalesce(cfg.enabled, false) or not coalesce(cfg.real_calls, false) then return null; end if;
  select * into dcfg from app_private.dialer_config where id = 1;
  v_line := app_private.dial_e164(coalesce(nullif(cfg.line_number, ''), dcfg.wa_number));
  if v_line is null or p_to is null or p_to <> v_line then return null; end if;

  -- bl_voice_0458b stays: a known carrier whose dispatcher contact is released rings that dispatcher first
  if coalesce(dcfg.riley_route_to_dispatcher, true) then
    select * into v_rd from app_private.riley_caller_dispatcher(coalesce(p_from, p_from_raw));
    if v_rd.line_id is not null and coalesce(v_rd.released, false)
       and exists (select 1 from app_private.dialer_lines l where l.id = v_rd.line_id and l.status = 'active') then
      return null;
    end if;
  end if;

  insert into app_private.dialer_calls (dispatcher_user_id, direction, from_number, to_number, counterparty, status, source,
      telnyx_call_control_id, telnyx_session_id, telnyx_leg_id)
  values (null, 'inbound', p_from, p_to, coalesce(p_from, 'Private number'), 'ringing', 'support', p_cc, p_sess, p_leg)
  returning * into d;
  perform app_private.sp_call_open(p_from, p_to, false, d.id);
  act := app_private.sp_hook_action(d.id);
  return coalesce(act, '{}'::jsonb) || jsonb_build_object('dialer_call_id', d.id);
end $$;

-- Every later event of a support call. Returns the action to run (the one it was given, unless it has a better one).
create or replace function app_private.sp_hook_step(p_dcall uuid, p_ev text, p_leg text, p_act jsonb) returns jsonb
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls;
begin
  select * into c from app_private.sp_calls where dialer_call_id = p_dcall order by started_at desc limit 1 for update;
  if c.id is null then return p_act; end if;

  if p_ev = 'call.answered' and p_leg = 'b' then
    update app_private.sp_calls set status = 'on_call', answered_at = coalesce(answered_at, now()), updated_at = now()
     where id = c.id and status in ('ringing', 'on_call');

  elsif p_ev = 'call.hangup' and p_leg = 'a' then
    if c.status = 'on_call' then
      update app_private.sp_calls set status = 'wrap_up', ended_at = coalesce(ended_at, now()), updated_at = now() where id = c.id;
    elsif c.status = 'ringing' then
      -- the caller gave up while an agent's phone was ringing: nobody spoke to them, so the agents get a callback
      update app_private.sp_calls
         set status = 'abandoned', ended_at = now(), ring_started_at = null, agent_user_id = null, updated_at = now(),
             riley_reason = 'Caller hung up before anyone answered',
             callback_status = case when from_number is not null then 'open' else callback_status end
       where id = c.id;
    end if;

  elsif p_ev = 'call.hangup' and p_leg = 'b' and p_act->>'type' = 'fallback' and c.status = 'ringing' then
    -- the agent's phone rang out or was declined: the next free agent, else Riley
    update app_private.sp_calls set agent_user_id = null, ring_started_at = null, updated_at = now() where id = c.id;
    perform app_private.sp_route(c.id);
    return coalesce(app_private.sp_hook_action(p_dcall), p_act);
  end if;
  return p_act;
end $$;

-- ───────────────────────── dialer_hook_event: two anchors (the live body differs between prod and staging) ─────────────────────────
do $mig$
declare
  v_oid oid := 'public.dialer_hook_event(jsonb,boolean)'::regprocedure;
  s text := pg_get_functiondef(v_oid);
  r record; n int;
begin
  if position('sp_hook_new' in s) > 0 then
    raise notice 'bl_sp_0661: dialer_hook_event already patched';
    return;
  end if;
  for r in
    select * from (values
      -- (1) the support line is looked at first; NULL from sp_hook_new leaves everything below as it was
      ($a$  if c.id is null and ev = 'call.initiated' and v_to is not null and coalesce(cfg.riley_wa_enabled,false)$a$,
       $b$  -- ---------- bl_sp_0661: the support line rings a free agent in the Call Support Portal first, Riley for the rest
  if c.id is null and ev = 'call.initiated' and v_to is not null and coalesce(pl->>'direction', 'incoming') = 'incoming' then
    act := app_private.sp_hook_new(v_from, pl->>'from', v_to, v_cc, v_sess, pl->>'call_leg_id');
    if act is not null then
      select * into c from app_private.dialer_calls where id = (act->>'dialer_call_id')::uuid;
      act := nullif(act - 'dialer_call_id', '{}'::jsonb);
    end if;
  end if;

  if c.id is null and ev = 'call.initiated' and v_to is not null and coalesce(cfg.riley_wa_enabled,false)$b$),
      -- (2) every later event of a support call passes through sp_hook_step before the fallback chain
      ($a$  if act->>'type' = 'fallback' and c.id is not null then$a$,
       $b$  if c.id is not null and c.source = 'support' and ev <> 'call.initiated' then
    act := app_private.sp_hook_step(c.id, ev, v_leg, act);
    select * into c from app_private.dialer_calls where id = c.id;
  end if;

  if act->>'type' = 'fallback' and c.id is not null then$b$)
    ) as t(old_s, new_s)
  loop
    n := (length(s) - length(replace(s, r.old_s, ''))) / length(r.old_s);
    if n <> 1 then raise exception 'bl_sp_0661: anchor matched % times, expected 1: %', n, left(r.old_s, 80); end if;
    s := replace(s, r.old_s, r.new_s);
  end loop;
  execute s;
end $mig$;

-- ───────────────────────── 0660 functions: small anchor patches ─────────────────────────
do $mig$
declare r record; s text; n int;
begin
  for r in
    select * from (values
      -- the portal learns whether real calls are on, and which number it is answering
      ('public.sp_bootstrap()',
       $a$'test_calls', cfg.test_calls, 'max_lines', cfg.max_lines)$a$,
       $b$'test_calls', cfg.test_calls, 'max_lines', cfg.max_lines, 'real_calls', cfg.real_calls,
                             'line', coalesce(nullif(cfg.line_number, ''), (select wa_number from app_private.dialer_config where id = 1)))$b$),
      ('public.cc_sp_overview()',
       $a$'ring_secs', cfg.ring_secs, 'test_calls', cfg.test_calls, 'updated_at', cfg.updated_at)$a$,
       $b$'ring_secs', cfg.ring_secs, 'test_calls', cfg.test_calls, 'updated_at', cfg.updated_at, 'real_calls', cfg.real_calls,
                                 'line_number', cfg.line_number, 'line', coalesce(nullif(cfg.line_number, ''), (select wa_number from app_private.dialer_config where id = 1)))$b$),
      ('public.cc_sp_config_set(jsonb)',
       $a$ring_secs   = coalesce((p->>'ring_secs')::int, ring_secs),$a$,
       $b$ring_secs   = coalesce((p->>'ring_secs')::int, ring_secs),
           real_calls  = coalesce((p->>'real_calls')::boolean, real_calls),
           line_number = case when p ? 'line_number' then app_private.dial_e164(nullif(btrim(p->>'line_number'), '')) else line_number end,$b$),
      ('public.cc_sp_config_set(jsonb)',
       $a$'max_lines', o.max_lines, 'ring_secs', o.ring_secs))$a$,
       $b$'max_lines', o.max_lines, 'ring_secs', o.ring_secs, 'real_calls', o.real_calls, 'line_number', o.line_number),
                             'after', jsonb_build_object('real_calls', n.real_calls, 'line_number', n.line_number))$b$),
      -- Answer is safe to press twice, and safe when the phone event got there first
      ('public.sp_call_answer(uuid)',
       $a$set status = 'on_call', answered_at = now(), updated_at = now()
   where id = p_id and agent_user_id = v_uid and status = 'ringing' returning * into c;$a$,
       $b$set status = 'on_call', answered_at = coalesce(answered_at, now()), updated_at = now()
   where id = p_id and agent_user_id = v_uid and status in ('ringing', 'on_call') returning * into c;$b$)
    ) as t(fn, old_s, new_s)
  loop
    s := pg_get_functiondef(r.fn::regprocedure);
    if position(r.new_s in s) > 0 then continue; end if;
    n := (length(s) - length(replace(s, r.old_s, ''))) / length(r.old_s);
    if n <> 1 then raise exception 'bl_sp_0661: % anchor matched % times, expected 1: %', r.fn, n, left(r.old_s, 60); end if;
    execute replace(s, r.old_s, r.new_s);
  end loop;
end $mig$;

-- ───────────────────────── portal + edge-function RPCs ─────────────────────────
-- The agent's browser phone says "I am connected" (every 30 s) or "I am gone".
create or replace function public.sp_phone_beat(p_on boolean default true) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  update app_private.sp_agents set phone_seen_at = case when coalesce(p_on, true) then now() end, updated_at = now()
   where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- telnyx-token (service role) asks: may this user have a browser phone for the support line?
create or replace function public.sp_token_context(p_user uuid) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; dcfg app_private.dialer_config; a app_private.sp_agents;
begin
  select * into cfg from app_private.sp_config where id = 1;
  select * into dcfg from app_private.dialer_config where id = 1;
  select * into a from app_private.sp_agents where user_id = p_user and active;
  if a.user_id is null or not exists (select 1 from app_private.staff_members s where s.user_id = p_user and s.status = 'active') then
    return jsonb_build_object('error', 'not allowed');
  end if;
  if not coalesce(cfg.enabled, false) or not coalesce(cfg.real_calls, false) then
    return jsonb_build_object('error', 'Real calls are switched off for the portal.');
  end if;
  if dcfg.telnyx_connection_id is null then return jsonb_build_object('error', 'telnyx connection not configured'); end if;
  return jsonb_build_object('ok', true, 'agent_id', p_user, 'credential_id', a.credential_id, 'connection_id', dcfg.telnyx_connection_id,
    'name', 'lb-sp-' || left(p_user::text, 8));
end $$;

create or replace function public.sp_agent_set_credential(p_user uuid, p_credential_id text, p_sip_username text) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
begin
  update app_private.sp_agents set credential_id = p_credential_id, sip_username = p_sip_username, updated_at = now() where user_id = p_user;
  return jsonb_build_object('ok', found);
end $$;

revoke execute on function public.sp_phone_beat(boolean) from public, anon;
grant  execute on function public.sp_phone_beat(boolean) to authenticated;
revoke execute on function public.sp_token_context(uuid) from public, anon, authenticated;
grant  execute on function public.sp_token_context(uuid) to service_role;
revoke execute on function public.sp_agent_set_credential(uuid, text, text) from public, anon, authenticated;
grant  execute on function public.sp_agent_set_credential(uuid, text, text) to service_role;
