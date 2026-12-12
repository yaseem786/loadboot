-- bl_sp_0666 — Call Support Portal: the "Team on the line" card on My day gets what it needs from the server.
-- Additive only: sp_seats_json keeps seats / seated / agents[id,name,state,on_call] and each agent gains
--   busy        'ringing' | 'on_call' | 'wrap_up' | null   (the agent's live call, if any)
--   since       when that live call was answered (on_call) or ended (wrap_up); for a free ready agent, when they
--               became free (their last call's end, or when they sat down)
--   calls_today calls the agent answered since the start of today (America/Chicago, the same day as sp_bootstrap stats)
--   next        true for the one agent the next call would ring, picked in the same order as sp_route_call
-- No phone numbers. app_private only: no new public function, the anon surface does not change.
create or replace function app_private.sp_seats_json() returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  with cfg as (select * from app_private.sp_config where id = 1),
  day as (select date_trunc('day', now() at time zone 'America/Chicago') at time zone 'America/Chicago' as d),
  ag as (
    select a.*,
           (a.last_seen_at is not null and a.last_seen_at >= now() - interval '45 seconds') as seen,
           live.status as busy,
           case live.status when 'on_call' then coalesce(live.answered_at, live.started_at)
                            when 'wrap_up' then coalesce(live.ended_at, live.answered_at)
                            when 'ringing' then coalesce(live.ring_started_at, live.started_at) end as live_since,
           (select max(coalesce(x.ended_at, x.started_at)) from app_private.sp_calls x where x.agent_user_id = a.user_id) as last_end,
           (select count(*) from app_private.sp_calls x, day where x.agent_user_id = a.user_id and x.answered_at >= day.d) as calls_today
      from app_private.sp_agents a
      left join lateral (select x.status, x.answered_at, x.started_at, x.ended_at, x.ring_started_at
                           from app_private.sp_calls x
                          where x.agent_user_id = a.user_id and x.status in ('ringing','on_call','wrap_up')
                          order by x.started_at desc limit 1) live on true
     where a.active
  ),
  nxt as (
    select ag.user_id from ag, cfg
     where cfg.enabled and ag.state = 'ready' and ag.seen and ag.busy is null
       and (not cfg.real_calls or (ag.sip_username is not null and ag.phone_seen_at > now() - interval '75 seconds'))
     order by ag.last_end asc nulls first, ag.seated_at asc
     limit 1
  )
  select jsonb_build_object(
    'seats', (select agent_seats from cfg),
    'seated', (select count(*) from ag where ag.state = 'ready' and ag.seen),
    'agents', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', ag.user_id, 'name', app_private.sp_staff_name(ag.user_id),
                 'state', case when not ag.seen then 'off' else ag.state end,
                 'on_call', coalesce(ag.busy = 'on_call', false),
                 'busy', ag.busy,
                 'since', case when ag.busy is not null then ag.live_since
                               when ag.seen and ag.state = 'ready' then greatest(ag.last_end, ag.seated_at) end,
                 'calls_today', ag.calls_today,
                 'next', exists (select 1 from nxt where nxt.user_id = ag.user_id))
               order by app_private.sp_staff_name(ag.user_id)) from ag), '[]'::jsonb));
$$;
