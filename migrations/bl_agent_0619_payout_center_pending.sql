-- bl_agent_0619 — Payout Center tells the truth about a payout account that is waiting for approval
-- (found by the browser test of bl_agent_0617 on staging, 1 Dec 2026).
--
-- WHY: bl_agent_0617 made agent_request_payout refuse while payout_status is pending / rejected / info_requested,
--   but agent_payout_center never looked at payout_status. A partner whose account was waiting for approval saw
--   "You are ELIGIBLE", a green "Request payout" button and "✓ Verified by LoadBoot" — and only got
--   "Your payout details are waiting for approval." after pressing it. The money was safe; the screen was wrong.
--
-- WHAT (agent_payout_center only, patched by anchor):
--   * a reason line for pending / rejected / info_requested,
--   * 'eligible' is false in those three states,
--   * bank.verified is false in those three states, and bank.payout_status is returned.
-- No table change, no e-mail, no new function (anon surface unchanged). The app needs no change: it already hides
-- the button and lists the reasons when eligible is false.
--
-- Rollback: re-apply agent_payout_center without the three "bl_agent_0619" pieces.

do $$
declare v_def text;
  st constant text := 'coalesce(v_prof.payout_details->>''payout_status'','''')';
  a1 constant text := E'  if v_payable < v_min then\n';
  a2 constant text := 'and coalesce(v_prof.payout_method,'''') <> '''' and v_payable >= v_min';
  a3 constant text := '''verified'', v_prof.status = ''approved'') end,';
begin
  select pg_get_functiondef('public.agent_payout_center()'::regprocedure) into v_def;
  if position('bl_agent_0619' in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, a1, ''))) / length(a1) <> 1
     or (length(v_def) - length(replace(v_def, a2, ''))) / length(a2) <> 1
     or (length(v_def) - length(replace(v_def, a3, ''))) / length(a3) <> 1 then
    raise exception 'bl_agent_0619: agent_payout_center anchors not found exactly once';
  end if;
  v_def := replace(v_def, a1,
       E'  -- bl_agent_0619: a payout account that is not approved yet blocks the request — say so up front\n'
    || E'  if coalesce(v_prof.payout_method,'''') <> '''' and ' || st || E' = ''pending'' then\n'
    || E'    v_reasons := v_reasons || jsonb_build_object(''icon'',''🕐'',''text'',''Your payout details are waiting for approval — a person checks every new or changed payout account. Requests unlock as soon as it is approved.'');\n'
    || E'  elsif coalesce(v_prof.payout_method,'''') <> '''' and ' || st || E' in (''rejected'',''info_requested'') then\n'
    || E'    v_reasons := v_reasons || jsonb_build_object(''icon'',''🏦'',''text'',''Your payout details need attention before a payout can be requested — open Verification and update your payout account.'');\n'
    || E'  end if;\n'
    || a1);
  v_def := replace(v_def, a2, a2 || E'\n                 and ' || st || ' not in (''pending'',''rejected'',''info_requested'')');
  v_def := replace(v_def, a3,
       '''verified'', v_prof.status = ''approved'' and ' || st || ' not in (''pending'',''rejected'',''info_requested''),'
    || E'\n      ''payout_status'', ' || st || ') end,');
  execute v_def;
end $$;
