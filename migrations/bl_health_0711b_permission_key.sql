-- bl_health_0711b · STAGING-ONLY fix, already folded into bl_health_0711 (do NOT apply on prod; prod gets the fixed 0711).
-- 0711 checked has_global_permission('carriers.manage'), a key that does not exist (app_private.permissions has
-- carriers.view / carriers.edit / carriers.approve). The staff health functions use carriers.approve, the same gate as
-- the old cc_health_adjust / cc_request_poa. Anchor patch: only the six cc_health_* staff functions are touched.
do $$
declare f text; d text; n int := 0;
begin
  foreach f in array array['public.cc_health_issue(uuid,text,uuid,text,jsonb)','public.cc_health_decide(text,uuid,text,text)',
    'public.cc_health_action(uuid,text,text,jsonb)','public.cc_health_action_lift(uuid,text)','public.cc_health_queue(uuid)',
    'public.cc_health_policy_rows()'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('has_global_permission(''carriers.manage'')' in d) > 0 then
      execute replace(d, 'has_global_permission(''carriers.manage'')', 'has_global_permission(''carriers.approve'')');
      n := n + 1;
    end if;
  end loop;
  raise notice 'patched % functions', n;
end $$;

-- (same staging-only file, second step, applied as bl_health_0711c_issue_copy) eyebrow "High item - 150 points" read like a
-- range; now "High item · −150 points" and "−150 points on your Account Health Rating". Already in bl_health_0711.
do $$ declare d text := pg_get_functiondef('public.cc_health_issue(uuid,text,uuid,text,jsonb)'::regprocedure); begin
  if position('item - '' || v_pts' in d) > 0 then
    d := replace(d, 'initcap(v_sev) || '' item - '' || v_pts', 'initcap(v_sev) || '' item · −'' || v_pts');
    d := replace(d, 'else ''-'' || v_pts || '' points on your', 'else ''−'' || v_pts || '' points on your');
    execute d;
  end if;
end $$;
