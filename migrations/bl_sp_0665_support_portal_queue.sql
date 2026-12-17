-- bl_sp_0665 — Call Support Portal: the queue, "I want a person", duty hours, and the live wire.
--
-- Owner, 12 Dec 2026: (1) a caller nobody could answer goes to Riley; the moment that caller says they want a
-- person the system keeps looking for a free agent and rings that agent's portal, and the agent takes the call
-- over from Riley. (2) Outside duty hours Riley answers, and when asked for an agent she says the duty hours.
-- (3) The portal must not wait 2.5 s for a poll: the server tells the screen the moment something changes.
--
-- What this adds (all behind the switches that already exist: sp_config.enabled / real_calls):
--   * sp_config.duty_*           duty hours (off by default: until the owner sets them nothing changes)
--   * sp_calls.wants_human_at / queue_state   the queue: Riley's callers who asked for a person, oldest first
--   * app_private.sp_queue_run   offers the oldest waiting caller to a free agent (called from sp_tick)
--   * public.sp_human_request    Riley's door (service_role only): "this caller wants a person" -> what to say
--   * public.sp_queue_take / sp_queue_take_failed   (service_role only) the phone side of taking a queued call
--   * leg 'q' in the Telnyx chain: the agent's leg of a call taken over from Riley
--   * public.cc_sp_duty_set      Command Center: duty hours
--   * public.sp_test_queue_call  staging: pretend a caller on Riley's line asked for a person
--   * realtime poke on topic 'sp:live' (no data in it, only "something changed, re-read")
--
-- NOT proven here: a real phone call. Moving a caller who is talking to Riley onto an agent's browser uses the
-- Telnyx `transfer` command on a leg that is already bridged; that must be tried with a real call on staging.
-- Anon SECDEF surface: unchanged (every new public function is revoked from public AND anon). Safe to re-run.

-- ───────────────────────── columns ─────────────────────────
alter table app_private.sp_config
  add column if not exists duty_enforce    boolean not null default false,
  add column if not exists duty_tz         text    not null default 'America/Chicago',
  add column if not exists duty_days       int[]   not null default '{1,2,3,4,5}',
  add column if not exists duty_start      time    not null default '09:00',
  add column if not exists duty_end        time    not null default '18:00',
  add column if not exists queue_wait_secs int     not null default 180 check (queue_wait_secs between 30 and 1800);

alter table app_private.sp_calls
  add column if not exists wants_human_at timestamptz,
  add column if not exists queue_state    text check (queue_state in ('waiting','offered','taking','taken','left'));
create index if not exists sp_calls_queue_idx on app_private.sp_calls (wants_human_at) where queue_state in ('waiting','offered','taking');

-- ───────────────────────── duty hours ─────────────────────────
create or replace function app_private.sp_duty_open() returns boolean
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select not c.duty_enforce
      or (extract(isodow from (now() at time zone c.duty_tz))::int = any (c.duty_days)
          and (now() at time zone c.duty_tz)::time >= c.duty_start
          and (now() at time zone c.duty_tz)::time <  c.duty_end)
    from app_private.sp_config c where c.id = 1;
$$;

-- "Monday to Friday, 9:00 AM to 6:00 PM Central time" — the sentence Riley and the portal both use.
create or replace function app_private.sp_duty_text() returns text
language plpgsql stable set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_config; v_names text[] := array['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
        d int[]; v_days text; v_tz text;
begin
  select * into c from app_private.sp_config where id = 1;
  select array_agg(x order by x) into d from (select distinct unnest(c.duty_days) x) s where x between 1 and 7;
  if d is null then return 'no duty hours are set'; end if;
  if cardinality(d) = 7 then v_days := 'Every day';
  elsif cardinality(d) > 2 and d[cardinality(d)] - d[1] = cardinality(d) - 1 then v_days := v_names[d[1]] || ' to ' || v_names[d[cardinality(d)]];
  else select string_agg(v_names[x], ', ' order by x) into v_days from unnest(d) x;
  end if;
  v_tz := case c.duty_tz when 'America/Chicago' then 'Central time' when 'America/New_York' then 'Eastern time'
                         when 'America/Denver' then 'Mountain time' when 'America/Los_Angeles' then 'Pacific time'
                         else replace(c.duty_tz, '_', ' ') end;
  return v_days || ', ' || ltrim(to_char(c.duty_start, 'HH12:MI AM'), '0') || ' to ' || ltrim(to_char(c.duty_end, 'HH12:MI AM'), '0') || ' ' || v_tz;
end $$;

create or replace function app_private.sp_duty_json() returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select jsonb_build_object('enforce', c.duty_enforce, 'open', app_private.sp_duty_open(), 'text', app_private.sp_duty_text(),
                            'tz', c.duty_tz, 'days', to_jsonb(c.duty_days), 'start', to_char(c.duty_start, 'HH24:MI'), 'end', to_char(c.duty_end, 'HH24:MI'),
                            'queue_wait_secs', c.queue_wait_secs)
    from app_private.sp_config c where c.id = 1;
$$;

-- ───────────────────────── who is free ─────────────────────────
-- One rule for "a free agent", used by first-ring routing and by the queue.
-- p_strict: an agent who already let this call ring out is never tried again (first ring). The queue is not strict:
-- it prefers someone new, but a caller who is still waiting may be offered to the same agent again.
create or replace function app_private.sp_pick_agent(p_real boolean, p_tried uuid[], p_strict boolean default true) returns uuid
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select a.user_id
    from app_private.sp_agents a, app_private.sp_config cfg
   where cfg.id = 1 and cfg.enabled and a.active and a.state = 'ready' and a.last_seen_at > now() - interval '45 seconds'
     and (not p_strict or not (a.user_id = any (coalesce(p_tried, '{}'))))
     and (not p_real or (a.sip_username is not null and a.phone_seen_at > now() - interval '75 seconds'))
     and not exists (select 1 from app_private.sp_calls x where x.agent_user_id = a.user_id and x.status in ('ringing','on_call','wrap_up'))
   order by (a.user_id = any (coalesce(p_tried, '{}'))) asc,
            (select max(coalesce(x.ended_at, x.started_at)) from app_private.sp_calls x where x.agent_user_id = a.user_id) asc nulls first, a.seated_at asc
   limit 1;
$$;

-- Is the caller still on the phone? (a test call: until it is closed; a real call: until Telnyx said it ended)
create or replace function app_private.sp_live(c app_private.sp_calls) returns boolean
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select c.ended_at is null
     and (c.dialer_call_id is null
          or exists (select 1 from app_private.dialer_calls d where d.id = c.dialer_call_id and d.ended_at is null));
$$;

-- ───────────────────────── first ring ─────────────────────────
create or replace function app_private.sp_route(p_call uuid) returns text
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls; cfg app_private.sp_config; v_agent uuid; v_open boolean;
begin
  perform pg_advisory_xact_lock(hashtext('sp_route'));
  select * into c from app_private.sp_calls where id = p_call for update;
  if not found or c.status <> 'ringing' then return 'skip'; end if;
  select * into cfg from app_private.sp_config where id = 1;
  v_open := app_private.sp_duty_open();

  if v_open then v_agent := app_private.sp_pick_agent(c.dialer_call_id is not null, c.tried_agents, true); end if;

  if v_agent is not null then
    update app_private.sp_calls set agent_user_id = v_agent, handled_by = 'agent', ring_started_at = now(),
           tried_agents = tried_agents || v_agent, updated_at = now() where id = p_call;
    return 'agent';
  end if;

  update app_private.sp_calls
     set status = 'riley', handled_by = 'riley', agent_user_id = null, ring_started_at = null, updated_at = now(), queue_state = null,
         riley_reason = case when not cfg.enabled then 'Portal is switched off'
                             when not v_open then 'Outside duty hours'
                             when cardinality(c.tried_agents) > 0 then 'No agent picked up in time'
                             else 'Every seated agent was busy' end,
         riley_note = case when c.is_test then 'TEST CALL. Riley answered because no agent was free. Caller asked for a person; Riley promised a call back today.' end,
         callback_status = 'open', ended_at = case when c.is_test then now() else ended_at end
   where id = p_call;
  return 'riley';
end $$;

-- ───────────────────────── the queue ─────────────────────────
-- Riley's callers who asked for a person, oldest first. Each free agent is offered one: their portal rings.
-- Nothing on the phone moves here: the caller keeps talking to Riley until an agent presses Answer.
create or replace function app_private.sp_queue_run() returns int
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare r app_private.sp_calls; v_agent uuid; n int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('sp_route'));
  if not app_private.sp_duty_open() then return 0; end if;
  for r in select * from app_private.sp_calls where status = 'riley' and queue_state = 'waiting' order by wants_human_at, started_at for update
  loop
    if not app_private.sp_live(r) then
      update app_private.sp_calls set queue_state = 'left', updated_at = now() where id = r.id;
      continue;
    end if;
    v_agent := app_private.sp_pick_agent(r.dialer_call_id is not null, r.tried_agents, false);
    exit when v_agent is null;
    update app_private.sp_calls
       set status = 'ringing', queue_state = 'offered', agent_user_id = v_agent, ring_started_at = now(),
           tried_agents = case when v_agent = any (tried_agents) then tried_agents else tried_agents || v_agent end, updated_at = now()
     where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- What every agent sees of the queue: who is waiting with Riley, and for how long. No numbers.
create or replace function app_private.sp_queue_json() returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'caller', c.caller - 'e164', 'wants_human_at', c.wants_human_at,
                    'queue_state', c.queue_state, 'agent', case when c.agent_user_id is not null then app_private.sp_staff_name(c.agent_user_id) end,
                    'is_test', c.is_test) order by c.wants_human_at), '[]'::jsonb)
    from app_private.sp_calls c where c.queue_state in ('waiting','offered','taking');
$$;

-- An agent answering a queued caller: the call is theirs now, and Riley's "call them back" is no longer needed.
create or replace function app_private.sp_calls_queue_answer() returns trigger
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
begin
  if new.status = 'on_call' and old.status = 'ringing' and old.queue_state in ('offered','taking') then
    new.queue_state := 'taken';
    new.handled_by := 'agent';
    if new.callback_status = 'open' then new.callback_status := null; end if;
  end if;
  return new;
end $$;
drop trigger if exists sp_calls_queue_answer on app_private.sp_calls;
create trigger sp_calls_queue_answer before update on app_private.sp_calls
  for each row execute function app_private.sp_calls_queue_answer();

-- ───────────────────────── housekeeping (every portal poll) ─────────────────────────
create or replace function app_private.sp_tick() returns void
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; r record;
begin
  select * into cfg from app_private.sp_config where id = 1;
  -- a test call nobody answered moves on (a real first ring is moved by Telnyx events, never by this timer)
  for r in select id from app_private.sp_calls
            where status = 'ringing' and dialer_call_id is null and queue_state is null
              and (ring_started_at is null or ring_started_at < now() - make_interval(secs => cfg.ring_secs))
  loop
    update app_private.sp_calls set agent_user_id = null, ring_started_at = null where id = r.id;
    perform app_private.sp_route(r.id);
  end loop;

  -- the queue: an offer nobody answered goes back to waiting (the caller never left Riley); a caller who hung up leaves
  update app_private.sp_calls c
     set status = 'riley', agent_user_id = null, ring_started_at = null, updated_at = now(),
         queue_state = case when app_private.sp_live(c) then 'waiting' else 'left' end
   where c.status = 'ringing' and c.queue_state = 'offered'
     and (c.ring_started_at < now() - make_interval(secs => cfg.ring_secs) or not app_private.sp_live(c));
  -- "taking" is the few seconds between Answer and the phone leg connecting; a take that never connected is let go
  update app_private.sp_calls c
     set status = 'riley', agent_user_id = null, ring_started_at = null, queue_state = 'left', updated_at = now()
   where c.status = 'ringing' and c.queue_state = 'taking' and c.ring_started_at < now() - interval '60 seconds';
  update app_private.sp_calls c set queue_state = 'left', updated_at = now()
   where c.status = 'riley' and c.queue_state = 'waiting' and not app_private.sp_live(c);
  update app_private.sp_calls set queue_state = 'left', ended_at = now(), updated_at = now()
   where is_test and status = 'riley' and queue_state = 'waiting' and wants_human_at < now() - interval '5 minutes';

  -- safety net: a real call whose hang-up event never reached us must not hold a line or an agent for ever
  update app_private.sp_calls set status = 'abandoned', ended_at = coalesce(ended_at, now()), ring_started_at = null, updated_at = now()
   where dialer_call_id is not null and status = 'ringing' and queue_state is null and started_at < now() - interval '5 minutes';
  update app_private.sp_calls set status = 'wrap_up', ended_at = coalesce(ended_at, now()), updated_at = now()
   where dialer_call_id is not null and status = 'on_call' and answered_at < now() - interval '4 hours';
  -- an agent whose browser went away gives the seat back
  update app_private.sp_agents set state = 'off', seated_at = null, updated_at = now()
   where state <> 'off' and coalesce(last_seen_at, 'epoch') < now() - interval '3 minutes'
     and not exists (select 1 from app_private.sp_calls x where x.agent_user_id = sp_agents.user_id and x.status in ('on_call','wrap_up'));
  -- a test call left "on call" for an hour is closed so a line is never stuck
  update app_private.sp_calls set status = 'wrap_up', ended_at = now(), updated_at = now()
   where is_test and status = 'on_call' and answered_at < now() - interval '60 minutes';

  perform app_private.sp_queue_run();
end $$;

-- ───────────────────────── Riley's door ─────────────────────────
-- Riley calls this (through the sp-riley edge function) the moment a caller asks for a person.
-- It answers with `state` and a sentence (`say`) for her. Calling it again for the same caller is safe: it
-- reports where they stand now. p: { from_number | call.from_number, sp_call (tests only) }
create or replace function public.sp_human_request(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; c app_private.sp_calls; v_from text; v_open boolean; v_hours text; v_pos int; v_wait int;
begin
  select * into cfg from app_private.sp_config where id = 1;
  v_open := app_private.sp_duty_open();
  v_hours := app_private.sp_duty_text();
  v_from := app_private.dial_e164(coalesce(p->>'from_number', p #>> '{call,from_number}'));

  if not coalesce(cfg.enabled, false) then
    return jsonb_build_object('ok', true, 'state', 'off', 'hours', v_hours,
      'say', 'No agent is available right now. Take the caller''s name and reason, and tell them an agent will call them back on this number.');
  end if;

  if nullif(p->>'sp_call', '') is not null then
    select * into c from app_private.sp_calls where id = (p->>'sp_call')::uuid for update;
  elsif v_from is not null then
    select * into c from app_private.sp_calls x
     where x.status in ('riley','ringing') and x.handled_by = 'riley' and x.from_number = v_from
       and x.started_at > now() - interval '3 hours' and app_private.sp_live(x)
     order by x.started_at desc limit 1 for update;
  end if;

  if c.id is not null then
    update app_private.sp_calls set wants_human_at = coalesce(wants_human_at, now()),
           callback_status = coalesce(callback_status, 'open'), updated_at = now() where id = c.id returning * into c;
  end if;

  if not v_open then
    return jsonb_build_object('ok', true, 'state', 'closed', 'hours', v_hours, 'sp_call', c.id,
      'say', 'Our agents are on duty ' || v_hours || '. Tell the caller these hours, keep helping them yourself, and tell them an agent will call them back on this number when the team is in.');
  end if;

  if c.id is null or not app_private.sp_live(c) then
    return jsonb_build_object('ok', true, 'state', 'callback', 'hours', v_hours,
      'say', 'This call cannot be handed to an agent live. Take the caller''s name and reason, and tell them an agent will call them back on this number.');
  end if;

  if c.queue_state is null or c.queue_state = 'left' then
    update app_private.sp_calls set queue_state = 'waiting', updated_at = now() where id = c.id and status = 'riley';
  end if;
  perform app_private.sp_queue_run();
  select * into c from app_private.sp_calls where id = c.id;
  v_wait := greatest(0, extract(epoch from now() - c.wants_human_at)::int);

  if c.queue_state in ('offered','taking') then
    return jsonb_build_object('ok', true, 'state', 'ringing_agent', 'sp_call', c.id, 'waited_secs', v_wait,
      'say', 'An agent is free and is being connected now. Tell the caller to stay on the line for a moment; the agent will join and you will drop off.');
  end if;
  select count(*) + 1 into v_pos from app_private.sp_calls x
   where x.queue_state = 'waiting' and x.id <> c.id and x.wants_human_at < c.wants_human_at;
  if v_wait > cfg.queue_wait_secs then
    return jsonb_build_object('ok', true, 'state', 'waiting_long', 'sp_call', c.id, 'position', v_pos, 'waited_secs', v_wait,
      'say', 'All agents are still busy. Offer the caller a choice: stay on the line with you, or get a call back on this number. They keep their place either way.');
  end if;
  return jsonb_build_object('ok', true, 'state', 'waiting', 'sp_call', c.id, 'position', v_pos, 'waited_secs', v_wait,
    'say', 'All agents are busy right now. The caller is number ' || v_pos || ' in line. Tell them an agent will join this call as soon as one is free, and keep helping them yourself while they wait. They can also choose a call back on this number.');
end $$;
revoke all on function public.sp_human_request(jsonb) from public, anon, authenticated;
grant execute on function public.sp_human_request(jsonb) to service_role;

-- ───────────────────────── taking a queued call: the phone side ─────────────────────────
-- The agent pressed Answer on a caller who is talking to Riley. The sp-queue edge function calls this, then sends the
-- returned action to Telnyx: the caller's leg is transferred to the agent's browser (leg 'q').
create or replace function public.sp_queue_take(p_call uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls; d app_private.dialer_calls; a app_private.sp_agents; cfg app_private.sp_config;
begin
  select * into c from app_private.sp_calls where id = p_call for update;
  if c.id is null or c.agent_user_id is distinct from p_user or c.status <> 'ringing' or c.queue_state <> 'offered' then
    return jsonb_build_object('error', 'This call is no longer waiting for you.');
  end if;
  if c.dialer_call_id is null then return jsonb_build_object('error', 'not a phone call'); end if;
  select * into d from app_private.dialer_calls where id = c.dialer_call_id for update;
  if d.id is null or d.ended_at is not null or d.telnyx_call_control_id is null then
    update app_private.sp_calls set status = 'riley', queue_state = 'left', agent_user_id = null, ring_started_at = null, updated_at = now() where id = c.id;
    return jsonb_build_object('error', 'The caller has hung up.');
  end if;
  select * into a from app_private.sp_agents where user_id = p_user;
  if a.sip_username is null then return jsonb_build_object('error', 'Your phone is not connected.'); end if;
  select * into cfg from app_private.sp_config where id = 1;

  update app_private.sp_calls set queue_state = 'taking', ring_started_at = now(), updated_at = now() where id = c.id;
  update app_private.dialer_calls set source = 'support', updated_at = now() where id = d.id;
  return jsonb_build_object('ok', true, 'action', jsonb_build_object('type', 'transfer', 'call_control_id', d.telnyx_call_control_id,
           'to', 'sip:' || a.sip_username || '@sip.telnyx.com', 'from', coalesce(d.to_number, d.from_number),   -- our line, never the caller's number
           'timeout_secs', greatest(cfg.ring_secs, 15),
           'client_state', encode(convert_to(d.id::text, 'UTF8'), 'base64'),
           'target_leg_client_state', encode(convert_to('q:' || d.id::text, 'UTF8'), 'base64')));
end $$;
revoke all on function public.sp_queue_take(uuid, uuid) from public, anon, authenticated;
grant execute on function public.sp_queue_take(uuid, uuid) to service_role;

-- Telnyx refused the transfer: nothing moved, the caller is still with Riley and keeps their place.
create or replace function public.sp_queue_take_failed(p_call uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls;
begin
  update app_private.sp_calls set status = 'riley', queue_state = 'waiting', agent_user_id = null, ring_started_at = null, updated_at = now()
   where id = p_call and agent_user_id = p_user and status = 'ringing' and queue_state = 'taking' returning * into c;
  if c.id is null then return jsonb_build_object('ok', false); end if;
  update app_private.dialer_calls set source = 'riley', updated_at = now() where id = c.dialer_call_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.sp_queue_take_failed(uuid, uuid) from public, anon, authenticated;
grant execute on function public.sp_queue_take_failed(uuid, uuid) to service_role;

-- client_state 'q:<dialer call id>' = the agent's leg of a call taken over from Riley.
create or replace function app_private.dial_b64uuid(p text) returns table (call_id uuid, leg text)
language plpgsql immutable as $$
declare s text;
begin
  begin s := convert_from(decode(p, 'base64'), 'UTF8'); exception when others then return; end;
  if s ~ '^[bq]:[0-9a-f-]{36}$' then call_id := substr(s,3)::uuid; leg := left(s,1); return next;
  elsif s ~ '^[0-9a-f-]{36}$' then call_id := s::uuid; leg := 'a'; return next; end if;
end $$;

-- Every later event of a support call. Returns the action to run (the one it was given, unless it has a better one).
create or replace function app_private.sp_hook_step(p_dcall uuid, p_ev text, p_leg text, p_act jsonb) returns jsonb
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls; d app_private.dialer_calls; dcfg app_private.dialer_config;
begin
  select * into c from app_private.sp_calls where dialer_call_id = p_dcall order by started_at desc limit 1 for update;
  if c.id is null then return p_act; end if;

  if p_ev = 'call.answered' and p_leg = 'b' then
    update app_private.sp_calls set status = 'on_call', answered_at = coalesce(answered_at, now()), updated_at = now()
     where id = c.id and status in ('ringing', 'on_call');

  elsif p_ev = 'call.answered' and p_leg = 'q' then
    -- the agent's browser picked up a caller taken over from Riley (the trigger marks the queue row 'taken')
    update app_private.sp_calls set status = 'on_call', answered_at = coalesce(answered_at, now()), updated_at = now()
     where id = c.id and status in ('ringing', 'on_call');
    select * into d from app_private.dialer_calls where id = p_dcall;
    select * into dcfg from app_private.dialer_config where id = 1;
    if coalesce(dcfg.record_calls, false) and not coalesce(d.rec_requested, false) then
      update app_private.dialer_calls set rec_requested = true, updated_at = now() where id = p_dcall;
      return jsonb_build_object('type', 'record_start', 'call_control_id', d.telnyx_call_control_id, 'notice', dcfg.recording_notice);
    end if;

  elsif p_ev = 'call.hangup' and p_leg = 'q' then
    if c.status = 'ringing' then
      -- the agent's browser never picked up after Answer. Riley's leg ended with the transfer, so the caller is
      -- routed again from the top: the next free agent, else Riley.
      update app_private.sp_calls set agent_user_id = null, ring_started_at = null, queue_state = null, updated_at = now() where id = c.id;
      perform app_private.sp_route(c.id);
      return coalesce(app_private.sp_hook_action(p_dcall), p_act);
    elsif c.status = 'on_call' then
      update app_private.sp_calls set status = 'wrap_up', ended_at = coalesce(ended_at, now()), updated_at = now() where id = c.id;
    end if;

  elsif p_ev = 'call.hangup' and p_leg = 'a' then
    if c.status = 'on_call' then
      update app_private.sp_calls set status = 'wrap_up', ended_at = coalesce(ended_at, now()), updated_at = now() where id = c.id;
    elsif c.status = 'ringing' and c.queue_state in ('offered','taking') then
      -- the caller left while being handed over from Riley: Riley's callback stays open for the agents
      update app_private.sp_calls set status = 'riley', queue_state = 'left', agent_user_id = null, ring_started_at = null, updated_at = now() where id = c.id;
    elsif c.status = 'ringing' then
      -- the caller gave up while an agent's phone was ringing: nobody spoke to them, so the agents get a callback
      update app_private.sp_calls
         set status = 'abandoned', ended_at = now(), ring_started_at = null, agent_user_id = null, updated_at = now(),
             riley_reason = 'Caller hung up before anyone answered',
             callback_status = case when from_number is not null then 'open' else callback_status end
       where id = c.id;
    end if;

  elsif p_ev = 'call.hangup' and p_leg = 'b' and p_act->>'type' = 'fallback' and c.status = 'ringing' and c.queue_state is null then
    -- the agent's phone rang out or was declined: the next free agent, else Riley
    update app_private.sp_calls set agent_user_id = null, ring_started_at = null, updated_at = now() where id = c.id;
    perform app_private.sp_route(c.id);
    return coalesce(app_private.sp_hook_action(p_dcall), p_act);
  end if;
  return p_act;
end $$;

-- ───────────────────────── anchor patches on functions that differ between prod and staging ─────────────────────────
do $mig$
declare r record; s text; n int;
begin
  for r in
    select * from (values
      -- a hang-up of leg 'q' is the agent's leg, not the caller's: it must never close the call record
      ('public.dialer_hook_event(jsonb,boolean)', $a$    if v_leg = 'b' then$a$, $b$    if v_leg in ('b', 'q') then$b$),
      -- the call carries its place in the queue
      ('app_private.sp_call_json(app_private.sp_calls,boolean,boolean)',
       $a$'ended_at', c.ended_at, 'is_test', c.is_test)$a$,
       $b$'ended_at', c.ended_at, 'is_test', c.is_test, 'queue_state', c.queue_state, 'wants_human_at', c.wants_human_at)$b$),
      -- the portal learns the duty hours and who is waiting with Riley
      ('public.sp_bootstrap()',
       $a$    'config', jsonb_build_object('enabled', cfg.enabled,$a$,
       $b$    'duty', app_private.sp_duty_json(), 'queue', app_private.sp_queue_json(),
    'config', jsonb_build_object('enabled', cfg.enabled,$b$),
      ('public.cc_sp_overview()',
       $a$    'config', jsonb_build_object('enabled', cfg.enabled,$a$,
       $b$    'duty', app_private.sp_duty_json(), 'queue', app_private.sp_queue_json(),
    'config', jsonb_build_object('enabled', cfg.enabled,$b$)
    ) as t(fn, old_s, new_s)
  loop
    s := pg_get_functiondef(r.fn::regprocedure);
    if position(r.new_s in s) > 0 then continue; end if;
    n := (length(s) - length(replace(s, r.old_s, ''))) / length(r.old_s);
    if n <> 1 then raise exception 'bl_sp_0665: % anchor matched % times, expected 1: %', r.fn, n, left(r.old_s, 60); end if;
    execute replace(s, r.old_s, r.new_s);
  end loop;
end $mig$;

-- ───────────────────────── Command Center: duty hours ─────────────────────────
create or replace function public.cc_sp_duty_set(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare o app_private.sp_config; n app_private.sp_config; v_days int[]; v_start time; v_end time; v_tz text;
begin
  if not app_private.sp_can_manage() then return jsonb_build_object('error', 'no_access'); end if;
  select * into o from app_private.sp_config where id = 1;
  v_days := o.duty_days; v_start := o.duty_start; v_end := o.duty_end; v_tz := o.duty_tz;
  begin
    if jsonb_typeof(p->'days') = 'array' then
      select array_agg(distinct x order by x) into v_days from (select (jsonb_array_elements_text(p->'days'))::int x) s where x between 1 and 7;
    end if;
    if p ? 'start' then v_start := (p->>'start')::time; end if;
    if p ? 'end'   then v_end   := (p->>'end')::time;   end if;
  exception when others then return jsonb_build_object('error', 'Those hours could not be read. Use times like 09:00 and 18:00.');
  end;
  if p ? 'tz' then
    if not exists (select 1 from pg_timezone_names where name = p->>'tz') then return jsonb_build_object('error', 'Unknown time zone.'); end if;
    v_tz := p->>'tz';
  end if;
  if v_days is null or cardinality(v_days) = 0 then return jsonb_build_object('error', 'Choose at least one day.'); end if;
  if v_end <= v_start then return jsonb_build_object('error', 'The closing time must be after the opening time.'); end if;

  update app_private.sp_config
     set duty_enforce = coalesce((p->>'enforce')::boolean, duty_enforce), duty_days = v_days, duty_start = v_start, duty_end = v_end, duty_tz = v_tz,
         queue_wait_secs = least(1800, greatest(30, coalesce((p->>'queue_wait_secs')::int, queue_wait_secs))),
         updated_at = now(), updated_by = auth.uid()
   where id = 1 returning * into n;
  perform app_private.log_audit('support_line.duty_hours', 'sp_config', '1', null,
          format('Support line duty hours: %s (%s)', app_private.sp_duty_text(), case when n.duty_enforce then 'enforced' else 'not enforced' end),
          jsonb_build_object('before', jsonb_build_object('enforce', o.duty_enforce, 'days', o.duty_days, 'start', o.duty_start, 'end', o.duty_end, 'tz', o.duty_tz, 'queue_wait_secs', o.queue_wait_secs),
                             'after',  jsonb_build_object('enforce', n.duty_enforce, 'days', n.duty_days, 'start', n.duty_start, 'end', n.duty_end, 'tz', n.duty_tz, 'queue_wait_secs', n.queue_wait_secs)), null);
  return jsonb_build_object('ok', true, 'duty', app_private.sp_duty_json());
end $$;
revoke all on function public.cc_sp_duty_set(jsonb) from public, anon;
grant execute on function public.cc_sp_duty_set(jsonb) to authenticated;

-- ───────────────────────── staging: a caller on Riley's line asks for a person ─────────────────────────
create or replace function public.sp_test_queue_call(p_kind text default 'returning') returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_from text; v_id uuid; cfg app_private.sp_config; r jsonb;
begin
  if not (app_private.sp_is_agent() or app_private.sp_can_manage()) then return jsonb_build_object('error', 'no_access'); end if;
  select * into cfg from app_private.sp_config where id = 1;
  if not cfg.test_calls then return jsonb_build_object('error', 'Test calls are switched off here.'); end if;
  select v into v_from from jsonb_array_elements_text(coalesce(cfg.test_numbers -> p_kind, '[]'::jsonb)) v order by random() limit 1;
  if v_from is null then v_from := '+1555' || lpad((floor(random() * 9000000) + 1000000)::int::text, 7, '0'); end if;
  insert into app_private.sp_calls (from_number, to_number, status, handled_by, caller, is_test, riley_reason, riley_note, callback_status)
  values (app_private.dial_e164(v_from), '+18153651168', 'riley', 'riley', app_private.sp_identify(v_from), true,
          'Every seated agent was busy', 'TEST CALL. The caller is talking to Riley and has asked for a person.', 'open')
  returning id into v_id;
  r := public.sp_human_request(jsonb_build_object('sp_call', v_id));
  return jsonb_build_object('ok', true, 'id', v_id, 'riley_was_told', r);
end $$;
revoke all on function public.sp_test_queue_call(text) from public, anon;
grant execute on function public.sp_test_queue_call(text) to authenticated;

-- ───────────────────────── the live wire ─────────────────────────
-- A poke with no data: "something on the support line changed, re-read". The portal and the Command Center both
-- re-read through their own guarded RPCs, so the topic carries nothing worth listening to. A broadcast can never
-- fail the write that caused it.
create or replace function app_private.sp_poke() returns trigger
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
begin
  begin
    perform realtime.send(jsonb_build_object('at', now()), 'poke', 'sp:live', false);
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function app_private.sp_poke() from public, anon, authenticated;

drop trigger if exists sp_calls_poke_ins on app_private.sp_calls;
create trigger sp_calls_poke_ins after insert on app_private.sp_calls
  for each row execute function app_private.sp_poke();
drop trigger if exists sp_calls_poke_upd on app_private.sp_calls;
create trigger sp_calls_poke_upd after update on app_private.sp_calls
  for each row when (old.status is distinct from new.status or old.agent_user_id is distinct from new.agent_user_id
                  or old.queue_state is distinct from new.queue_state or old.callback_status is distinct from new.callback_status
                  or old.callback_agent is distinct from new.callback_agent)
  execute function app_private.sp_poke();
drop trigger if exists sp_agents_poke on app_private.sp_agents;
create trigger sp_agents_poke after update on app_private.sp_agents
  for each row when (old.state is distinct from new.state or old.active is distinct from new.active)
  execute function app_private.sp_poke();
drop trigger if exists sp_config_poke on app_private.sp_config;
create trigger sp_config_poke after update on app_private.sp_config
  for each row execute function app_private.sp_poke();
