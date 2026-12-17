-- bl_sp_0660 — Call Support Portal, piece 1: INBOUND calls on the main line (12 Dec 2026)
--
-- Owner ask: a staff portal for call support agents, controlled only from the Command Center. One piece at a
-- time; this file is the inbound piece and nothing else (no outbound, no softphone audio yet).
--
-- What it adds
--   app_private.sp_config   one row: how many agents may sit on the line, how many calls the line takes at once
--   app_private.sp_agents   who is allowed into the portal (set in CC) and whether they are seated right now
--   app_private.sp_calls    every main-line call the portal saw: who took it (agent or Riley), the caller card at
--                           ring time, the script answers the agent typed, and what was sent to CC
--   app_private.sp_scripts  the word-for-word call scripts (steps, questions, data fields, "if they say")
--   sp_*  RPCs for the portal, cc_sp_* RPCs for the Command Center
--
-- Routing rule (owner, 12 Dec): as many calls go to people as there are agents seated and free; every other
-- call goes to Riley, who takes a callback that lands in the agents' list.
--
-- Not in this file, on purpose: the Telnyx leg that makes an agent's browser ring. sp_call_open() is the one
-- door a real call will come through; today only sp_test_call() uses it, and that is OFF unless
-- sp_config.test_calls is true (set by hand on staging, never by a migration).
--
-- Security: every new public function is SECURITY DEFINER with a fixed search_path, and execute is revoked
-- from public AND anon explicitly (CLAUDE.md §4). The anon-executable surface must not change.

-- ───────────────────────── tables ─────────────────────────
create table if not exists app_private.sp_config (
  id           int primary key default 1 check (id = 1),
  enabled      boolean not null default false,
  agent_seats  int not null default 2  check (agent_seats between 0 and 50),
  max_lines    int not null default 10 check (max_lines between 1 and 50),
  ring_secs    int not null default 20 check (ring_secs between 8 and 60),
  test_calls   boolean not null default false,
  test_numbers jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);
insert into app_private.sp_config (id) values (1) on conflict (id) do nothing;

create table if not exists app_private.sp_agents (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  active       boolean not null default true,
  state        text not null default 'off' check (state in ('off','ready','away')),
  seated_at    timestamptz,
  last_seen_at timestamptz,
  added_by     uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists app_private.sp_scripts (
  key          text primary key check (key ~ '^[a-z0-9_]{3,40}$'),
  name         text not null,
  caller_kinds text[] not null default '{}',
  goal         text,
  steps        jsonb not null default '[]'::jsonb,
  active       boolean not null default true,
  sort         int not null default 100,
  version      int not null default 1,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);

create table if not exists app_private.sp_calls (
  id              uuid primary key default gen_random_uuid(),
  line_no         int,
  from_number     text,
  to_number       text,
  status          text not null default 'ringing'
                  check (status in ('ringing','on_call','wrap_up','done','riley','abandoned')),
  handled_by      text check (handled_by in ('agent','riley')),
  agent_user_id   uuid,
  tried_agents    uuid[] not null default '{}',
  ring_started_at timestamptz,
  caller          jsonb not null default '{}'::jsonb,
  script_key      text,
  answers         jsonb not null default '{}'::jsonb,
  outcome         text,
  note            text,
  callback_at     timestamptz,
  submitted_at    timestamptz,
  submitted_by    uuid,
  riley_note      text,
  riley_reason    text,
  callback_status text check (callback_status in ('open','claimed','done')),
  callback_agent  uuid,
  callback_note   text,
  callback_done_at timestamptz,
  started_at      timestamptz not null default now(),
  answered_at     timestamptz,
  ended_at        timestamptz,
  is_test         boolean not null default false,
  dialer_call_id  uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists sp_calls_live_idx    on app_private.sp_calls (status) where status in ('ringing','on_call','wrap_up');
create index if not exists sp_calls_agent_idx   on app_private.sp_calls (agent_user_id, started_at desc);
create index if not exists sp_calls_started_idx on app_private.sp_calls (started_at desc);
create index if not exists sp_calls_cb_idx      on app_private.sp_calls (callback_status) where callback_status in ('open','claimed');

alter table app_private.sp_config  enable row level security;
alter table app_private.sp_agents  enable row level security;
alter table app_private.sp_scripts enable row level security;
alter table app_private.sp_calls   enable row level security;
-- no policies: these tables are reached only through the SECURITY DEFINER functions below.

-- ───────────────────────── role ─────────────────────────
-- A role with no Command Center permissions: a call support agent is staff, signs in, and sees the portal only.
insert into app_private.roles (key, name, description, is_system)
select 'call_support', 'Call Support Agent', 'Main-line call agent. Uses the Call Support Portal only; no Command Center screens.', true
where not exists (select 1 from app_private.roles where key = 'call_support');

-- ───────────────────────── helpers ─────────────────────────
create or replace function app_private.sp_last10(p text) returns text
language sql immutable set search_path to 'app_private','public','pg_temp' as $$
  select nullif(right(regexp_replace(coalesce(p,''), '[^0-9]', '', 'g'), 10), '');
$$;

create or replace function app_private.sp_staff_name(p_user uuid) returns text
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select coalesce(nullif(btrim(pr.contact_name), ''), initcap(replace(split_part(pr.email, '@', 1), '.', ' ')), 'Agent')
    from public.profiles pr where pr.id = p_user;
$$;

create or replace function app_private.sp_is_agent() returns boolean
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select public.is_active_staff()
     and exists (select 1 from app_private.sp_agents a where a.user_id = auth.uid() and a.active);
$$;

create or replace function app_private.sp_can_manage() returns boolean
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select public.has_global_permission('settings.manage') or public.has_global_permission('support.manage');
$$;

create or replace function app_private.sp_can_view() returns boolean
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select app_private.sp_can_manage() or public.has_global_permission('support.view');
$$;

-- Who is calling? One card: new caller, or the name + what they are + their profile status.
create or replace function app_private.sp_identify(p_number text) returns jsonb
language plpgsql stable set search_path to 'app_private','public','pg_temp' as $$
declare k text := app_private.sp_last10(p_number); e text := app_private.dial_e164(p_number); r jsonb;
begin
  if k is null or length(k) < 10 then
    return jsonb_build_object('known', false, 'kind', 'private', 'tag', 'Private number', 'e164', null,
                              'name', 'Private number', 'note', 'The caller hid their number. Ask for their name and number first.');
  end if;

  -- carrier owner
  select jsonb_build_object('known', true, 'kind', 'carrier', 'tag', 'Carrier',
           'name', coalesce(nullif(btrim(p.contact_name),''), nullif(btrim(p.legal_owner_name),''), p.company, 'Carrier'),
           'company', coalesce(o.name, p.company), 'org_id', o.id, 'status', coalesce(p.status, o.status),
           'facts', jsonb_strip_nulls(jsonb_build_object('MC', coalesce(o.mc_number, p.mc), 'USDOT', coalesce(o.dot_number, p.dot),
                      'Trucks', coalesce(p.truck_count::text, p.trucks::text), 'Equipment', p.equipment::text, 'Home base', p.home_base,
                      'Email', p.email, 'Joined', to_char(p.created_at, 'DD Mon YYYY'))))
    into r
    from public.profiles p left join public.organizations o on o.owner_user_id = p.id and o.kind = 'carrier'
   where p.role = 'carrier' and app_private.sp_last10(p.phone) = k
   order by (p.status = 'active') desc, p.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- driver of a carrier
  select jsonb_build_object('known', true, 'kind', 'driver', 'tag', 'Driver', 'name', coalesce(d.name, 'Driver'),
           'company', o.name, 'org_id', o.id, 'status', coalesce(d.status, 'active'),
           'facts', jsonb_strip_nulls(jsonb_build_object('Carrier', o.name, 'MC', o.mc_number, 'Email', d.email)))
    into r
    from app_private.fleet_drivers d left join public.organizations o on o.id = d.carrier_id
   where d.archived_at is null and app_private.sp_last10(d.phone) = k order by d.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- LoadBoot dispatcher
  select jsonb_build_object('known', true, 'kind', 'dispatcher', 'tag', 'Dispatcher', 'name', coalesce(d.full_name, 'Dispatcher'),
           'company', 'LoadBoot dispatcher', 'status', d.status,
           'facts', jsonb_strip_nulls(jsonb_build_object('Country', d.country, 'City', d.city)))
    into r from app_private.dispatcher_profiles d where app_private.sp_last10(d.phone) = k order by d.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- broker / shipper account
  select jsonb_build_object('known', true, 'kind', case when o.kind = 'shipper' then 'shipper' else 'broker' end,
           'tag', case when o.kind = 'shipper' then 'Shipper' else 'Broker' end,
           'name', coalesce(nullif(btrim(pp.contact_name),''), o.name), 'company', o.name, 'org_id', o.id, 'status', o.status,
           'facts', jsonb_strip_nulls(jsonb_build_object('MC', o.mc_number, 'Email', pp.email, 'Joined', to_char(o.created_at, 'DD Mon YYYY'))))
    into r
    from app_private.partner_profiles pp join public.organizations o on o.id = pp.org_id
   where app_private.sp_last10(pp.phone) = k order by o.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  select jsonb_build_object('known', true, 'kind', 'broker', 'tag', 'Broker', 'name', o.name, 'company', o.name, 'org_id', o.id,
           'status', o.status, 'facts', jsonb_strip_nulls(jsonb_build_object('MC', o.mc_number)))
    into r
    from app_private.broker_identity bi join public.organizations o on o.id = bi.org_id
   where k in (app_private.sp_last10(bi.company_phone), app_private.sp_last10(bi.direct_phone), app_private.sp_last10(bi.fmcsa_phone))
   order by o.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- referral partner
  select jsonb_build_object('known', true, 'kind', 'referral', 'tag', 'Referral partner', 'name', coalesce(a.full_name, 'Referral partner'),
           'company', a.agency, 'status', a.status, 'facts', jsonb_strip_nulls(jsonb_build_object('City', a.city, 'State', a.state)))
    into r from app_private.agent_profiles a where app_private.sp_last10(a.phone) = k order by a.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- a broker a dispatcher already works with (broker book): known contact, no LoadBoot account
  select jsonb_build_object('known', true, 'kind', 'broker', 'tag', 'Broker', 'name', coalesce(nullif(btrim(b.rep),''), b.broker),
           'company', b.broker, 'status', 'contact', 'facts', jsonb_strip_nulls(jsonb_build_object('MC', b.mc, 'Email', b.email,
           'Source', 'A dispatcher''s broker book (no LoadBoot account)')))
    into r from app_private.broker_contacts b where app_private.sp_last10(b.phone) = k order by b.updated_at desc nulls last limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- CRM lead
  select jsonb_build_object('known', true, 'kind', 'lead', 'tag', 'Lead', 'name', coalesce(c.name, 'Lead'), 'company', co.name,
           'status', 'lead', 'facts', jsonb_strip_nulls(jsonb_build_object('Title', c.title, 'Email', c.email)))
    into r from app_private.crm_contacts c left join app_private.crm_companies co on co.id = c.company_id
   where app_private.sp_last10(c.phone) = k order by c.created_at desc limit 1;
  if r is not null then return r || jsonb_build_object('e164', e); end if;

  -- not on file anywhere. Riley may still have a name from an earlier call.
  select jsonb_build_object('known', false, 'kind', 'new', 'tag', 'New caller', 'e164', e,
           'name', nullif(btrim(l.contact_name), ''), 'riley_role', l.contact_role)
    into r from app_private.lc_calls l
   where k in (app_private.sp_last10(l.from_number), app_private.sp_last10(l.to_number)) and nullif(btrim(l.contact_name),'') is not null
   order by l.created_at desc limit 1;
  return coalesce(r, jsonb_build_object('known', false, 'kind', 'new', 'tag', 'New caller', 'e164', e));
end $$;

-- What was already said: Riley's earlier calls with this number + the team's earlier calls.
create or replace function app_private.sp_history(p_number text, p_except uuid default null) returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  with k as (select app_private.sp_last10(p_number) as k)
  select jsonb_build_object(
    'riley', coalesce((select jsonb_agg(x.j order by x.at desc) from (
        select l.created_at as at, jsonb_build_object('id', l.id, 'at', l.created_at, 'direction', l.direction, 'status', l.status,
                 'duration_sec', l.duration_sec, 'topic', l.topic, 'summary', l.summary, 'sentiment', l.sentiment,
                 'interest', l.analysis->>'interest_level', 'analysis', l.analysis,
                 'transcript', left(l.transcript, 6000), 'transcript_cut', length(l.transcript) > 6000) as j
          from app_private.lc_calls l, k
         where k.k is not null and k.k in (app_private.sp_last10(l.from_number), app_private.sp_last10(l.to_number))
         order by l.created_at desc limit 5) x), '[]'::jsonb),
    'team', coalesce((select jsonb_agg(x.j order by x.at desc) from (
        select c.started_at as at, jsonb_build_object('id', c.id, 'at', c.started_at, 'by', case when c.handled_by = 'riley' then 'Riley' else app_private.sp_staff_name(c.agent_user_id) end,
                 'handled_by', c.handled_by, 'outcome', c.outcome, 'note', coalesce(c.note, c.riley_note), 'script', s.name,
                 'duration_sec', case when c.answered_at is not null and c.ended_at is not null then extract(epoch from (c.ended_at - c.answered_at))::int end) as j
          from app_private.sp_calls c left join app_private.sp_scripts s on s.key = c.script_key, k
         where k.k is not null and app_private.sp_last10(c.from_number) = k.k and c.status in ('done','riley')
           and (p_except is null or c.id <> p_except)
         order by c.started_at desc limit 5) x), '[]'::jsonb),
    'dispatcher_calls', (select count(*) from app_private.dialer_calls d, k
                          where k.k is not null and app_private.sp_last10(d.counterparty) = k.k));
$$;

create or replace function app_private.sp_call_json(c app_private.sp_calls, p_full boolean default false) returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select jsonb_build_object('id', c.id, 'line_no', c.line_no, 'from_number', c.from_number, 'status', c.status,
      'handled_by', c.handled_by, 'agent_id', c.agent_user_id, 'agent', case when c.agent_user_id is not null then app_private.sp_staff_name(c.agent_user_id) end,
      'caller', c.caller, 'script_key', c.script_key, 'answers', c.answers, 'outcome', c.outcome, 'note', c.note,
      'callback_at', c.callback_at, 'submitted_at', c.submitted_at, 'riley_note', c.riley_note, 'riley_reason', c.riley_reason,
      'callback_status', c.callback_status, 'callback_agent', case when c.callback_agent is not null then app_private.sp_staff_name(c.callback_agent) end,
      'callback_agent_id', c.callback_agent, 'callback_note', c.callback_note,
      'started_at', c.started_at, 'ring_started_at', c.ring_started_at, 'answered_at', c.answered_at, 'ended_at', c.ended_at, 'is_test', c.is_test)
    || case when p_full then jsonb_build_object('history', app_private.sp_history(c.from_number, c.id)) else '{}'::jsonb end;
$$;

-- Hand a waiting call to the next free seated agent, or to Riley when nobody is free.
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
         -- a real call gets Riley's own note from her call record; a staging test call gets a stand-in so the list is not empty
         riley_note = case when c.is_test then 'TEST CALL. Riley answered because no agent was free. Caller asked for a person; Riley promised a call back today.' end,
         callback_status = 'open', ended_at = case when c.is_test then now() else ended_at end
   where id = p_call;
  return 'riley';
end $$;

-- The one door every main-line call comes through. Today: sp_test_call only. Later: the Telnyx webhook.
create or replace function app_private.sp_call_open(p_from text, p_to text, p_test boolean default false, p_dialer_call uuid default null)
returns uuid language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; v_id uuid; v_line int;
begin
  perform pg_advisory_xact_lock(hashtext('sp_route'));
  select * into cfg from app_private.sp_config where id = 1;
  select min(n) into v_line from generate_series(1, cfg.max_lines) n
   where not exists (select 1 from app_private.sp_calls x where x.line_no = n and x.status in ('ringing','on_call'));
  insert into app_private.sp_calls (line_no, from_number, to_number, status, caller, is_test, dialer_call_id)
  values (v_line, app_private.dial_e164(p_from), p_to, 'ringing', app_private.sp_identify(p_from), coalesce(p_test,false), p_dialer_call)
  returning id into v_id;
  perform app_private.sp_route(v_id);
  return v_id;
end $$;

-- Housekeeping, run on every portal poll: unanswered rings move on, stale seats empty, old test calls close.
create or replace function app_private.sp_tick() returns void
language plpgsql set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config; r record;
begin
  select * into cfg from app_private.sp_config where id = 1;
  for r in select id from app_private.sp_calls
            where status = 'ringing' and (ring_started_at is null or ring_started_at < now() - make_interval(secs => cfg.ring_secs))
  loop
    update app_private.sp_calls set agent_user_id = null, ring_started_at = null where id = r.id;
    perform app_private.sp_route(r.id);
  end loop;
  -- an agent whose browser went away gives the seat back
  update app_private.sp_agents set state = 'off', seated_at = null, updated_at = now()
   where state <> 'off' and coalesce(last_seen_at, 'epoch') < now() - interval '3 minutes'
     and not exists (select 1 from app_private.sp_calls x where x.agent_user_id = sp_agents.user_id and x.status in ('on_call','wrap_up'));
  -- a test call left "on call" for an hour is closed so a line is never stuck
  update app_private.sp_calls set status = 'wrap_up', ended_at = now(), updated_at = now()
   where is_test and status = 'on_call' and answered_at < now() - interval '60 minutes';
end $$;

create or replace function app_private.sp_lines_json() returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select jsonb_build_object(
    'max', (select max_lines from app_private.sp_config where id = 1),
    'busy', coalesce((select jsonb_agg(jsonb_build_object('line_no', c.line_no, 'status', c.status, 'handled_by', coalesce(c.handled_by, 'agent'),
              'agent', case when c.agent_user_id is not null then app_private.sp_staff_name(c.agent_user_id) end,
              'since', coalesce(c.answered_at, c.started_at), 'tag', c.caller->>'tag',
              'name', coalesce(c.caller->>'name', c.caller->>'company')) order by c.line_no)
            from app_private.sp_calls c where c.status in ('ringing','on_call')), '[]'::jsonb));
$$;

create or replace function app_private.sp_seats_json() returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select jsonb_build_object(
    'seats', (select agent_seats from app_private.sp_config where id = 1),
    'seated', (select count(*) from app_private.sp_agents a where a.active and a.state = 'ready' and a.last_seen_at > now() - interval '45 seconds'),
    'agents', coalesce((select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', app_private.sp_staff_name(a.user_id), 'state',
                 case when a.last_seen_at is null or a.last_seen_at < now() - interval '45 seconds' then 'off' else a.state end,
                 'on_call', exists (select 1 from app_private.sp_calls x where x.agent_user_id = a.user_id and x.status = 'on_call'))
                 order by app_private.sp_staff_name(a.user_id))
               from app_private.sp_agents a where a.active), '[]'::jsonb));
$$;

-- ───────────────────────── portal RPCs (agent) ─────────────────────────
create or replace function public.sp_bootstrap() returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); cfg app_private.sp_config; me app_private.sp_agents; v_call app_private.sp_calls;
        v_day timestamptz := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
begin
  if v_uid is null then return jsonb_build_object('error', 'not signed in'); end if;
  if not app_private.sp_is_agent() then
    return jsonb_build_object('error', 'no_access', 'is_staff', public.is_active_staff());
  end if;
  update app_private.sp_agents set last_seen_at = now() where user_id = v_uid returning * into me;
  perform app_private.sp_tick();
  select * into me from app_private.sp_agents where user_id = v_uid;
  select * into cfg from app_private.sp_config where id = 1;
  select * into v_call from app_private.sp_calls
   where agent_user_id = v_uid and status in ('ringing','on_call','wrap_up') order by started_at desc limit 1;

  return jsonb_build_object(
    'ok', true, 'now', now(),
    'me', jsonb_build_object('id', v_uid, 'name', app_private.sp_staff_name(v_uid), 'state', me.state),
    'config', jsonb_build_object('enabled', cfg.enabled, 'ring_secs', cfg.ring_secs, 'test_calls', cfg.test_calls, 'max_lines', cfg.max_lines),
    'seats', app_private.sp_seats_json(),
    'lines', app_private.sp_lines_json(),
    'call', case when v_call.id is not null then app_private.sp_call_json(v_call, true) end,
    'callbacks', coalesce((select jsonb_agg(app_private.sp_call_json(c) order by c.started_at desc)
                   from app_private.sp_calls c where c.callback_status in ('open','claimed')), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(j order by at desc) from (
                   select c.started_at as at, app_private.sp_call_json(c) as j from app_private.sp_calls c
                    where c.agent_user_id = v_uid and c.status = 'done' order by c.started_at desc limit 12) x), '[]'::jsonb),
    'stats', (select jsonb_build_object(
                'mine', count(*) filter (where agent_user_id = v_uid and status = 'done'),
                'team', count(*) filter (where handled_by = 'agent' and answered_at is not null),
                'riley', count(*) filter (where handled_by = 'riley'),
                'callbacks_open', (select count(*) from app_private.sp_calls where callback_status in ('open','claimed')))
              from app_private.sp_calls where started_at >= v_day),
    'scripts', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'name', s.name, 'caller_kinds', s.caller_kinds, 'goal', s.goal,
                 'steps', s.steps, 'version', s.version) order by s.sort, s.name) from app_private.sp_scripts s where s.active), '[]'::jsonb));
end $$;

create or replace function public.sp_state_set(p_state text) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); cfg app_private.sp_config; v_seated int;
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  if p_state not in ('ready','away','off') then return jsonb_build_object('error', 'bad state'); end if;
  perform pg_advisory_xact_lock(hashtext('sp_route'));
  select * into cfg from app_private.sp_config where id = 1;
  if p_state = 'ready' then
    if not cfg.enabled then return jsonb_build_object('error', 'The portal is switched off in the Command Center.'); end if;
    select count(*) into v_seated from app_private.sp_agents a
     where a.active and a.state = 'ready' and a.user_id <> v_uid and a.last_seen_at > now() - interval '45 seconds';
    if v_seated >= cfg.agent_seats then
      return jsonb_build_object('error', format('All %s seats on the line are taken. Ask your lead to add a seat in the Command Center.', cfg.agent_seats));
    end if;
  end if;
  update app_private.sp_agents set state = p_state, last_seen_at = now(), updated_at = now(),
         seated_at = case when p_state = 'ready' then coalesce(seated_at, now()) else null end
   where user_id = v_uid;
  return jsonb_build_object('ok', true, 'state', p_state);
end $$;

create or replace function public.sp_call_answer(p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); c app_private.sp_calls;
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  update app_private.sp_calls set status = 'on_call', answered_at = now(), updated_at = now()
   where id = p_id and agent_user_id = v_uid and status = 'ringing' returning * into c;
  if not found then return jsonb_build_object('error', 'This call is no longer ringing for you.'); end if;
  return jsonb_build_object('ok', true, 'call', app_private.sp_call_json(c, true));
end $$;

create or replace function public.sp_call_hangup(p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); c app_private.sp_calls;
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  update app_private.sp_calls set status = 'wrap_up', ended_at = now(), updated_at = now()
   where id = p_id and agent_user_id = v_uid and status = 'on_call' returning * into c;
  if not found then return jsonb_build_object('error', 'This call is not live.'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- autosave while the agent types: nothing is lost if the browser closes mid-call
create or replace function public.sp_call_save(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid();
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  if pg_column_size(p) > 60000 then return jsonb_build_object('error', 'too large'); end if;
  update app_private.sp_calls
     set script_key = coalesce(nullif(p->>'script_key',''), script_key),
         answers = case when jsonb_typeof(p->'answers') = 'object' then p->'answers' else answers end,
         note = case when p ? 'note' then left(p->>'note', 4000) else note end,
         updated_at = now()
   where id = p_id and agent_user_id = v_uid and status in ('on_call','wrap_up');
  if not found then return jsonb_build_object('error', 'This call is not open.'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Submit to the Command Center: the call is closed and its record is complete.
create or replace function public.sp_call_submit(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); c app_private.sp_calls; s app_private.sp_scripts; v_missing text[]; v_ans jsonb; v_cb timestamptz;
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  select * into c from app_private.sp_calls where id = p_id and agent_user_id = v_uid for update;
  if not found or c.status not in ('on_call','wrap_up') then return jsonb_build_object('error', 'This call is not open.'); end if;
  if nullif(btrim(coalesce(p->>'outcome','')), '') is null then return jsonb_build_object('error', 'Choose how the call ended.'); end if;
  v_ans := case when jsonb_typeof(p->'answers') = 'object' then p->'answers' else c.answers end;
  select * into s from app_private.sp_scripts where key = coalesce(nullif(p->>'script_key',''), c.script_key);
  if s.key is not null then
    select array_agg(f->>'label') into v_missing
      from jsonb_array_elements(s.steps) st
      cross join lateral (values (st->'field'), (st->'field2')) as ff(f)
     where f is not null and coalesce((f->>'required')::boolean, false)
       and nullif(btrim(coalesce(v_ans->>(f->>'key'), '')), '') is null;
    if v_missing is not null and not coalesce((p->>'incomplete')::boolean, false) then
      return jsonb_build_object('error', 'missing', 'missing', to_jsonb(v_missing));
    end if;
  end if;
  begin v_cb := nullif(p->>'callback_at','')::timestamptz; exception when others then v_cb := null; end;
  update app_private.sp_calls
     set status = 'done', ended_at = coalesce(ended_at, now()), script_key = s.key, answers = coalesce(v_ans, '{}'::jsonb),
         outcome = left(p->>'outcome', 60), note = left(nullif(btrim(coalesce(p->>'note','')), ''), 4000),
         callback_at = v_cb, submitted_at = now(), submitted_by = v_uid, updated_at = now()
   where id = p_id returning * into c;
  perform app_private.log_audit('support_call.submitted', 'sp_call', c.id::text, (c.caller->>'org_id')::uuid,
          format('Support call from %s (%s): %s', coalesce(c.caller->>'name', c.from_number, 'private number'), coalesce(c.caller->>'tag','caller'), c.outcome),
          jsonb_build_object('script', c.script_key, 'test', c.is_test, 'missing', coalesce(to_jsonb(v_missing), '[]'::jsonb)), null);
  return jsonb_build_object('ok', true);
end $$;

-- A callback Riley took: one agent takes it, so two people never call the same person.
create or replace function public.sp_callback_set(p_id uuid, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); c app_private.sp_calls;
begin
  if not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  select * into c from app_private.sp_calls where id = p_id for update;
  if not found or c.callback_status is null then return jsonb_build_object('error', 'Not a callback.'); end if;
  if p_action = 'claim' then
    if c.callback_status <> 'open' then return jsonb_build_object('error', 'Someone already took this one.'); end if;
    update app_private.sp_calls set callback_status = 'claimed', callback_agent = v_uid, updated_at = now() where id = p_id;
  elsif p_action = 'release' then
    if c.callback_status <> 'claimed' or c.callback_agent <> v_uid then return jsonb_build_object('error', 'This one is not yours.'); end if;
    update app_private.sp_calls set callback_status = 'open', callback_agent = null, updated_at = now() where id = p_id;
  elsif p_action = 'done' then
    if c.callback_status <> 'claimed' or c.callback_agent <> v_uid then return jsonb_build_object('error', 'Take it first.'); end if;
    update app_private.sp_calls set callback_status = 'done', callback_done_at = now(), callback_note = left(nullif(btrim(coalesce(p_note,'')),''), 2000), updated_at = now() where id = p_id;
  else
    return jsonb_build_object('error', 'bad action');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Staging only: pretend the main line rang. Refuses unless sp_config.test_calls is on.
create or replace function public.sp_test_call(p_kind text default 'new') returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_from text; v_id uuid; cfg app_private.sp_config;
begin
  if not (app_private.sp_is_agent() or app_private.sp_can_manage()) then return jsonb_build_object('error', 'no_access'); end if;
  select * into cfg from app_private.sp_config where id = 1;
  if not cfg.test_calls then return jsonb_build_object('error', 'Test calls are switched off here.'); end if;
  if (select count(*) from app_private.sp_calls where status in ('ringing','on_call')) >= cfg.max_lines then
    return jsonb_build_object('error', format('All %s lines are busy.', cfg.max_lines));
  end if;
  -- the test cast is configuration (sp_config.test_numbers, set by hand on staging), never guessed from live records
  if p_kind <> 'private' then
    select v into v_from from jsonb_array_elements_text(coalesce(cfg.test_numbers -> p_kind, '[]'::jsonb)) v order by random() limit 1;
    if v_from is null then
      v_from := '+1555' || lpad((floor(random() * 9000000) + 1000000)::int::text, 7, '0');   -- 555 numbers are not real subscribers
    end if;
  end if;
  v_id := app_private.sp_call_open(v_from, '+18153651168', true);
  return jsonb_build_object('ok', true, 'id', v_id, 'went_to', (select handled_by from app_private.sp_calls where id = v_id));
end $$;

-- ───────────────────────── Command Center RPCs ─────────────────────────
create or replace function public.cc_sp_overview() returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare cfg app_private.sp_config;
        v_day timestamptz := date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago';
begin
  if not app_private.sp_can_view() then return jsonb_build_object('error', 'not authorized'); end if;
  perform app_private.sp_tick();
  select * into cfg from app_private.sp_config where id = 1;
  return jsonb_build_object(
    'can_manage', app_private.sp_can_manage(),
    'config', jsonb_build_object('enabled', cfg.enabled, 'agent_seats', cfg.agent_seats, 'max_lines', cfg.max_lines,
                                 'ring_secs', cfg.ring_secs, 'test_calls', cfg.test_calls, 'updated_at', cfg.updated_at),
    'seats', app_private.sp_seats_json(),
    'lines', app_private.sp_lines_json(),
    'agents', coalesce((select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', app_private.sp_staff_name(a.user_id), 'email', pr.email,
                 'active', a.active, 'state', case when a.last_seen_at is null or a.last_seen_at < now() - interval '45 seconds' then 'off' else a.state end,
                 'last_seen_at', a.last_seen_at,
                 'today', (select count(*) from app_private.sp_calls c where c.agent_user_id = a.user_id and c.answered_at >= v_day))
                 order by a.active desc, pr.email)
               from app_private.sp_agents a left join public.profiles pr on pr.id = a.user_id), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', s.user_id, 'name', app_private.sp_staff_name(s.user_id), 'email', pr.email) order by pr.email)
               from app_private.staff_members s join public.profiles pr on pr.id = s.user_id
              where s.status = 'active' and not exists (select 1 from app_private.sp_agents a where a.user_id = s.user_id and a.active)), '[]'::jsonb),
    'calls', coalesce((select jsonb_agg(j order by at desc) from (
                 select c.started_at as at, app_private.sp_call_json(c) as j from app_private.sp_calls c order by c.started_at desc limit 80) x), '[]'::jsonb),
    'scripts', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'name', s.name, 'caller_kinds', s.caller_kinds, 'goal', s.goal,
                 'steps', s.steps, 'active', s.active, 'version', s.version, 'updated_at', s.updated_at) order by s.sort, s.name)
               from app_private.sp_scripts s), '[]'::jsonb),
    'stats', (select jsonb_build_object(
                'today', count(*), 'agent', count(*) filter (where handled_by = 'agent' and answered_at is not null),
                'riley', count(*) filter (where handled_by = 'riley'),
                'submitted', count(*) filter (where submitted_at is not null),
                'callbacks_open', (select count(*) from app_private.sp_calls where callback_status in ('open','claimed')))
              from app_private.sp_calls where started_at >= v_day));
end $$;

create or replace function public.cc_sp_config_set(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare o app_private.sp_config; n app_private.sp_config;
begin
  if not app_private.sp_can_manage() then return jsonb_build_object('error', 'not authorized'); end if;
  select * into o from app_private.sp_config where id = 1;
  begin
    update app_private.sp_config
       set enabled     = coalesce((p->>'enabled')::boolean, enabled),
           agent_seats = coalesce((p->>'agent_seats')::int, agent_seats),
           max_lines   = coalesce((p->>'max_lines')::int, max_lines),
           ring_secs   = coalesce((p->>'ring_secs')::int, ring_secs),
           updated_at = now(), updated_by = auth.uid()
     where id = 1 returning * into n;
  exception when check_violation or invalid_text_representation then
    return jsonb_build_object('error', 'Seats 0 to 50, lines 1 to 50, ring time 8 to 60 seconds.');
  end;
  -- fewer seats than people seated: the newest ones are moved to Away, nobody is cut off mid-call
  update app_private.sp_agents a set state = 'away', seated_at = null, updated_at = now()
   where a.state = 'ready' and a.user_id in (
     select user_id from app_private.sp_agents where state = 'ready' order by seated_at asc nulls last offset n.agent_seats);
  perform app_private.log_audit('support_portal.config', 'sp_config', '1', null,
          format('Support line: %s, %s seats, %s lines, ring %ss', case when n.enabled then 'on' else 'off' end, n.agent_seats, n.max_lines, n.ring_secs),
          jsonb_build_object('before', jsonb_build_object('enabled', o.enabled, 'agent_seats', o.agent_seats, 'max_lines', o.max_lines, 'ring_secs', o.ring_secs)), null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cc_sp_agent_set(p_user uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
begin
  if not app_private.sp_can_manage() then return jsonb_build_object('error', 'not authorized'); end if;
  if not exists (select 1 from app_private.staff_members s where s.user_id = p_user and s.status = 'active') then
    return jsonb_build_object('error', 'Only an active staff member can be given the portal.');
  end if;
  insert into app_private.sp_agents (user_id, active, added_by) values (p_user, p_active, auth.uid())
  on conflict (user_id) do update set active = excluded.active, updated_at = now(),
     state = case when excluded.active then app_private.sp_agents.state else 'off' end,
     seated_at = case when excluded.active then app_private.sp_agents.seated_at else null end;
  perform app_private.log_audit('support_portal.agent', 'user', p_user::text, null,
          format('Call Support Portal access %s for %s', case when p_active then 'given' else 'removed' end, app_private.sp_staff_name(p_user)), '{}'::jsonb, null);
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────── grants ─────────────────────────
do $$
declare f text;
begin
  foreach f in array array[
    'public.sp_bootstrap()', 'public.sp_state_set(text)', 'public.sp_call_answer(uuid)', 'public.sp_call_hangup(uuid)',
    'public.sp_call_save(uuid, jsonb)', 'public.sp_call_submit(uuid, jsonb)', 'public.sp_callback_set(uuid, text, text)',
    'public.sp_test_call(text)', 'public.cc_sp_overview()', 'public.cc_sp_config_set(jsonb)', 'public.cc_sp_agent_set(uuid, boolean)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ───────────────────────── scripts (sample wording; the owner approves the real words) ─────────────────────────
insert into app_private.sp_scripts (key, name, caller_kinds, goal, sort, steps) values
('new_carrier', 'New caller: wants dispatch', array['new','lead','private'],
 'Find out who they are, collect the six things the team needs, and book the next step.', 10,
 $j$[
  {"id":"greet","title":"Greeting","say":"Thank you for calling LoadBoot, this is {agent}. How can I help you today?",
   "tip":"Smile, slow down. Let them finish before you speak.",
   "replies":[{"they":"Is this a real person?","you":"Yes, you are speaking with a person on the LoadBoot support team."},
              {"they":"I was talking to Riley before.","you":"Yes, Riley is our phone assistant. I have her notes in front of me, so you do not need to repeat everything."}]},
  {"id":"name","title":"Who is calling","say":"I would be glad to help with that. May I have your full name, please?",
   "field":{"key":"caller_name","label":"Caller's full name","type":"text","required":true}},
  {"id":"company","title":"Company","say":"Thank you, {caller_name}. And what is the name of your trucking company?",
   "field":{"key":"company","label":"Company name","type":"text","required":true},
   "replies":[{"they":"I do not have a company yet.","you":"No problem. Are you planning to get your own authority, or are you driving under someone else's right now?"}]},
  {"id":"authority","title":"Authority","say":"Do you have your own MC or USDOT number? If you have it handy, I will note it down.",
   "field":{"key":"mc_dot","label":"MC or USDOT number","type":"text","placeholder":"MC 123456 or USDOT 1234567"},
   "replies":[{"they":"My authority is new.","you":"That is fine, we work with new authorities too. I will note that it is new."}]},
  {"id":"trucks","title":"Trucks and equipment","say":"How many trucks are you running, and what type of trailer do you pull?",
   "field":{"key":"trucks","label":"Number of trucks","type":"number","required":true},
   "field2":{"key":"equipment","label":"Equipment","type":"choice","options":["Dry van","Reefer","Flatbed","Power only","Hotshot","Box truck","Other"],"required":true}},
  {"id":"lanes","title":"Where they run","say":"Where is your truck based, and which areas do you like to run?",
   "field":{"key":"home_base","label":"Home base and preferred lanes","type":"text","placeholder":"Dallas TX, runs Texas to Georgia"}},
  {"id":"explain","title":"What LoadBoot does","say":"Here is how it works. You get one dedicated dispatcher who finds and books loads for your truck. You approve every load before it moves. Our fee is a flat five percent of the load, and there is no long-term contract.",
   "tip":"Say only this. Do not promise rates, miles or a start date.",
   "replies":[{"they":"How much will I make per week?","you":"I cannot promise a number, it depends on your lanes and equipment. Your dispatcher will go over real loads with you before you accept anything."},
              {"they":"Is there any fee to sign up?","you":"There is no sign-up fee. The five percent applies only to loads that are delivered."}]},
  {"id":"contact","title":"Best contact","say":"What is the best email address to send your sign-up link to? And is this number good for a call back?",
   "field":{"key":"email","label":"Email address","type":"email","required":true},
   "field2":{"key":"callback_ok","label":"OK to call back on this number","type":"yesno"}},
  {"id":"close","title":"Close the call","say":"Thank you, {caller_name}. I have everything I need. You will get the sign-up link by email today, and someone from our team will follow up with you. Is there anything else I can help you with?",
   "tip":"Read the summary back if the caller sounds unsure. Then press Submit to Command Center."}
 ]$j$::jsonb),
('existing_carrier', 'Carrier on file', array['carrier'],
 'Confirm who is on the line, find out what they need, and send it to the right team.', 20,
 $j$[
  {"id":"greet","title":"Greeting","say":"Thank you for calling LoadBoot, this is {agent}. Am I speaking with {caller_name}?",
   "tip":"Their name and company are on your screen. Use the name.",
   "replies":[{"they":"No, this is someone else.","you":"Thank you. May I have your name, and how you are connected to the company?"}]},
  {"id":"verify","title":"Confirm the company","say":"Thank you. Just to confirm, you are calling from {company}, is that right?",
   "field":{"key":"verified","label":"Caller confirmed the company","type":"yesno","required":true}},
  {"id":"reason","title":"Why they are calling","say":"How can I help you today?",
   "field":{"key":"reason","label":"Reason for the call","type":"choice","required":true,
            "options":["Documents or onboarding","My dispatcher","A load or a trip","Payment or invoice","App or login problem","Wants to pause or leave","Something else"]}},
  {"id":"detail","title":"The details","say":"I understand. Tell me what happened, and I will write it down exactly so you do not have to explain it twice.",
   "field":{"key":"detail","label":"What they said, in their words","type":"textarea","required":true},
   "replies":[{"they":"I already told Riley this.","you":"I can see Riley's notes here. I only want to make sure nothing is missing."},
              {"they":"I want to speak to the owner.","you":"I will mark this for the owner's attention right now. May I note what it is about, so he has the full picture when he calls you?"}]},
  {"id":"urgency","title":"How urgent","say":"Is a truck waiting on this right now, or can it be handled today?",
   "field":{"key":"urgency","label":"Urgency","type":"choice","required":true,"options":["Truck is waiting now","Today","This week"]}},
  {"id":"close","title":"Close the call","say":"Thank you, {caller_name}. I have sent this to the right team with your notes. You will hear back from us. Is there anything else I can help you with?",
   "tip":"Do not promise a time unless your lead told you one."}
 ]$j$::jsonb),
('broker', 'Broker or shipper', array['broker','shipper'],
 'Find out which load or carrier it is about and get it to dispatch fast.', 30,
 $j$[
  {"id":"greet","title":"Greeting","say":"Thank you for calling LoadBoot, this is {agent}. How can I help you today?"},
  {"id":"who","title":"Who is calling","say":"May I have your name and the company you are calling from?",
   "field":{"key":"caller_name","label":"Caller's name","type":"text","required":true},
   "field2":{"key":"company","label":"Brokerage or shipper","type":"text","required":true}},
  {"id":"about","title":"What it is about","say":"Is this about a load that is already booked with one of our carriers, or do you have a new load to offer?",
   "field":{"key":"about","label":"The call is about","type":"choice","required":true,"options":["A booked load","A new load to offer","Carrier setup or paperwork","Payment","Something else"]}},
  {"id":"ref","title":"Load details","say":"Do you have a load or reference number, and the carrier's name or MC?",
   "field":{"key":"load_ref","label":"Load or reference number","type":"text"},
   "field2":{"key":"carrier_ref","label":"Carrier name or MC","type":"text"}},
  {"id":"detail","title":"The details","say":"Go ahead, I am writing this down for our dispatch team.",
   "field":{"key":"detail","label":"What they need","type":"textarea","required":true},
   "replies":[{"they":"Can you give me a rate?","you":"I cannot quote a rate on this line. I will pass your load to dispatch and the dispatcher will call you back with an answer."}]},
  {"id":"contact","title":"Best contact","say":"What is the best number and email for our dispatcher to reach you?",
   "field":{"key":"email","label":"Email address","type":"email"},
   "field2":{"key":"callback_number","label":"Call back number","type":"phone"}},
  {"id":"close","title":"Close the call","say":"Thank you. I have sent this to dispatch with your details. Have a good day."}
 ]$j$::jsonb),
('driver_dispatcher', 'Driver or dispatcher', array['driver','dispatcher','referral'],
 'Take the message, mark how urgent it is, and route it.', 40,
 $j$[
  {"id":"greet","title":"Greeting","say":"Thank you for calling LoadBoot, this is {agent}. Am I speaking with {caller_name}?"},
  {"id":"reason","title":"Why they are calling","say":"How can I help you today?",
   "field":{"key":"reason","label":"Reason for the call","type":"choice","required":true,
            "options":["On a load right now","App or login problem","Pay question","Documents","Something else"]}},
  {"id":"detail","title":"The details","say":"Tell me what is happening and I will write it down.",
   "field":{"key":"detail","label":"What they said","type":"textarea","required":true}},
  {"id":"urgency","title":"How urgent","say":"Is the truck stopped because of this?",
   "field":{"key":"urgency","label":"Urgency","type":"choice","required":true,"options":["Truck is waiting now","Today","This week"]}},
  {"id":"close","title":"Close the call","say":"Thank you, {caller_name}. I have passed this on with your notes. Drive safe."}
 ]$j$::jsonb)
on conflict (key) do nothing;
