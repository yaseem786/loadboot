-- bl_sp_0662: Call Support Portal, one call's full card for the agent.
-- The portal's "Riley call" card (same tiles as the Command Center card: caller, number, company, type, MC/DOT,
-- email, equipment, trucks, lanes, sentiment, next step, topic, summary, transcript) needs Riley's own record of
-- a call she took. sp_bootstrap only carries her short note, so this returns the support call plus Riley's
-- matching record (same number, closest in time) and the earlier history for that number.
-- Read only. Staging first; nothing here routes or changes a call.

create or replace function public.sp_call_detail(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'app_private','public','pg_temp' as $$
declare c app_private.sp_calls; v_k text; v_riley jsonb;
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
  return jsonb_build_object('ok', true, 'call', app_private.sp_call_json(c, true), 'riley', v_riley);
end $$;

revoke execute on function public.sp_call_detail(uuid) from public, anon;
grant execute on function public.sp_call_detail(uuid) to authenticated;
