-- bl_sp_0667 — Call Support Portal: My day "Recent calls" card.
-- sp_bootstrap gains 'line_recent': the last 20 finished calls on the support line that an agent should know about:
--   calls this agent answered (status done), calls Riley handled on its own (handled_by riley, ended), and every call
--   with a callback (open, claimed or done). Same sp_call_json as everywhere else in the portal, so no phone numbers.
-- 'recent' (the agent's own calls, used on the Inbound page) is unchanged. Patched in place on the live definition.
do $$
declare v_def text; v_anchor text := '''stats'', (select jsonb_build_object(';
begin
  select pg_get_functiondef('public.sp_bootstrap()'::regprocedure) into v_def;
  if position('''line_recent''' in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
    raise exception 'bl_sp_0667: anchor not found exactly once in sp_bootstrap';
  end if;
  execute replace(v_def, v_anchor,
    '''line_recent'', coalesce((select jsonb_agg(j order by at desc) from (
                   select c.started_at as at, app_private.sp_call_json(c) as j from app_private.sp_calls c
                    where (c.agent_user_id = v_uid and c.status = ''done'')
                       or (c.handled_by = ''riley'' and c.ended_at is not null)
                       or c.callback_status is not null
                    order by c.started_at desc limit 20) x), ''[]''::jsonb),
    ' || v_anchor);
end $$;
