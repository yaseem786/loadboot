-- bl_sp_0664: Call Support Portal, agents may play Riley's recording of their own callback or caller.
-- Owner decision (12 Dec 2026): an agent hears ONLY recordings tied to a call back they took or the caller they
-- are on a call with, never the whole list. One Command Center switch (off by default), and every play is
-- written to the audit log with who played what.
-- Staging first.

alter table app_private.sp_config add column if not exists agent_recordings boolean not null default false;

-- Command Center: read and set the switch (anchor patches, so later revisions of these two functions are kept).
do $$
declare v_def text; v_a text; v_b text;
begin
  select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'cc_sp_config_set';
  v_a := 'set enabled     = coalesce((p->>''enabled'')::boolean, enabled),';
  if v_def is null or (position(v_a in v_def) = 0 and position('agent_recordings' in v_def) = 0) then raise exception 'bl_sp_0664: anchor not found in cc_sp_config_set'; end if;
  if position('agent_recordings' in v_def) = 0 then
    execute replace(v_def, v_a, v_a || E'\n           agent_recordings = coalesce((p->>''agent_recordings'')::boolean, agent_recordings),');
  end if;

  select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'cc_sp_overview';
  v_b := '''config'', jsonb_build_object(''enabled'', cfg.enabled,';
  if v_def is null or (position(v_b in v_def) = 0 and position('agent_recordings' in v_def) = 0) then raise exception 'bl_sp_0664: anchor not found in cc_sp_overview'; end if;
  if position('agent_recordings' in v_def) = 0 then
    execute replace(v_def, v_b, v_b || ' ''agent_recordings'', cfg.agent_recordings,');
  end if;

  -- the portal also needs to know, so it only shows Play when the switch is on
  select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'sp_bootstrap';
  if v_def is null or (position(v_b in v_def) = 0 and position('agent_recordings' in v_def) = 0) then raise exception 'bl_sp_0664: anchor not found in sp_bootstrap'; end if;
  if position('agent_recordings' in v_def) = 0 then
    execute replace(v_def, v_b, v_b || ' ''agent_recordings'', cfg.agent_recordings,');
  end if;
end $$;

-- The agent's door. p_riley is one of Riley's earlier calls with the same caller (history on a live call);
-- without it, Riley's own record of this call back is used.
create or replace function public.sp_recording_get(p_call uuid, p_riley bigint default null) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); c app_private.sp_calls; v_k text; l app_private.lc_calls;
begin
  if v_uid is null or not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  if not coalesce((select agent_recordings from app_private.sp_config where id = 1), false) then
    return jsonb_build_object('error', 'Recordings are switched off for agents. Your lead can switch them on in the Command Center.');
  end if;
  select * into c from app_private.sp_calls
   where id = p_call and ((agent_user_id = v_uid and status in ('on_call', 'wrap_up'))
                       or (callback_agent = v_uid and callback_status = 'claimed'));
  if not found then
    return jsonb_build_object('error', 'You can play a recording only for a call back you took, or for the caller you are on a call with.');
  end if;
  v_k := app_private.sp_last10(c.from_number);
  if v_k is null then return jsonb_build_object('error', 'No recording on file for this call.'); end if;
  if p_riley is not null then
    select * into l from app_private.lc_calls x
     where x.id = p_riley and v_k in (app_private.sp_last10(x.from_number), app_private.sp_last10(x.to_number));
  else
    select * into l from app_private.lc_calls x
     where v_k in (app_private.sp_last10(x.from_number), app_private.sp_last10(x.to_number))
       and x.created_at between c.started_at - interval '10 minutes' and c.started_at + interval '30 minutes'
     order by abs(extract(epoch from (x.created_at - c.started_at))) limit 1;
  end if;
  if l.id is null or coalesce(l.recording_url, '') !~ '^https://' then
    return jsonb_build_object('error', 'No recording on file for this call.');
  end if;
  perform app_private.log_audit('support_call.recording_played', 'sp_call', c.id::text, null,
          format('Support agent played Riley''s recording of a call with %s', coalesce(c.caller->>'name', 'a caller')),
          jsonb_build_object('riley_call', l.id, 'riley_call_at', l.created_at, 'test', c.is_test), null);
  return jsonb_build_object('ok', true, 'url', l.recording_url, 'duration_sec', l.duration_sec);
end $$;

revoke execute on function public.sp_recording_get(uuid, bigint) from public, anon;
grant execute on function public.sp_recording_get(uuid, bigint) to authenticated;

-- The card tells the screen whether a Play button belongs on it.
create or replace function public.sp_call_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls; v_k text; v_riley jsonb; v_uid uuid := auth.uid();
begin
  if not (app_private.sp_is_agent() or app_private.sp_can_view()) then return jsonb_build_object('error', 'no_access'); end if;
  select * into c from app_private.sp_calls where id = p_id;
  if not found then return jsonb_build_object('error', 'This call was not found.'); end if;
  v_k := app_private.sp_last10(c.from_number);
  if v_k is not null and c.handled_by = 'riley' then
    select jsonb_build_object('id', l.id, 'at', l.created_at, 'direction', l.direction, 'status', l.status,
             'duration_sec', l.duration_sec, 'topic', l.topic, 'summary', l.summary, 'sentiment', l.sentiment,
             'interest', l.analysis->>'interest_level', 'analysis', l.analysis, 'name', l.contact_name,
             'has_recording', l.recording_url is not null,
             'transcript', left(l.transcript, 12000), 'transcript_cut', length(l.transcript) > 12000)
      into v_riley
      from app_private.lc_calls l
     where v_k in (app_private.sp_last10(l.from_number), app_private.sp_last10(l.to_number))
       and l.created_at between c.started_at - interval '10 minutes' and c.started_at + interval '30 minutes'
     order by abs(extract(epoch from (l.created_at - c.started_at))) limit 1;
  end if;
  return jsonb_build_object('ok', true, 'call', app_private.sp_call_json(c, true), 'riley', v_riley,
    'recordings_on', coalesce((select agent_recordings from app_private.sp_config where id = 1), false),
    'mine', (c.callback_agent = v_uid and c.callback_status = 'claimed') or (c.agent_user_id = v_uid and c.status in ('on_call', 'wrap_up')));
end $$;
revoke execute on function public.sp_call_detail(uuid) from public, anon;
grant execute on function public.sp_call_detail(uuid) to authenticated;
