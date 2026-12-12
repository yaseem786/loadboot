-- bl_disp_0654 — the carrier sees a dispatch hold (12 Dec 2026, Yaseen)
-- Until now a Carrier 360 hold / hide (bl_disp_0501, bl_disp_0525) was silent: no e-mail, no notice, and the carrier's
-- Dispatcher tab kept saying "yours is being matched". Now carrier_dispatcher_desk() hands the carrier's own hold to the
-- portal (web + native), which shows "on hold", the reason, and asks them to WhatsApp LoadBoot to be activated again.
--
-- The reason box in CC was labelled "internal" until today, so reasons written before this migration are NOT shown to
-- the carrier (carrier_visible = false): the carrier sees the hold without a reason until staff save the reason again.
-- Every reason saved from now on through cc_carrier_dispatch_visibility is carrier-visible, and CC says so.
--
-- The carrier is told "on hold" for both modes (hold, hidden); which of the two it is stays staff-side.
-- No new public function: one app_private helper, one column, one staff RPC redefined, one key added to the desk read.
-- The anon SECURITY DEFINER list stays 36 prod / 35 staging.

alter table app_private.carrier_dispatch_holds
  add column if not exists carrier_visible boolean not null default false;

create or replace function app_private.carrier_dispatch_hold_notice(p_org uuid) returns jsonb
 language sql stable security definer
 set search_path to 'app_private', 'public'
as $function$
  select jsonb_build_object('since', h.set_at, 'reason', case when h.carrier_visible then nullif(btrim(h.reason), '') end)
    from app_private.carrier_dispatch_holds h where h.carrier_org_id = p_org
$function$;
revoke all on function app_private.carrier_dispatch_hold_notice(uuid) from public, anon;

-- staff: read (p_mode null) or set open | hold | hidden. Same as bl_disp_0525 + the reason is now carrier-visible.
create or replace function public.cc_carrier_dispatch_visibility(p_org uuid, p_mode text default null, p_reason text default null)
 returns jsonb language plpgsql security definer
 set search_path to 'app_private', 'public'
as $function$
declare r record; v_reason text := nullif(btrim(coalesce(p_reason,'')),'');
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error','not authorized'); end if;
  if not exists (select 1 from public.organizations where id = p_org and kind = 'carrier') then
    return jsonb_build_object('error','not a carrier');
  end if;
  if p_mode is not null and p_mode not in ('open','hold','hidden') then
    return jsonb_build_object('error','mode must be open, hold or hidden');
  end if;
  if p_mode in ('hold','hidden') then
    insert into app_private.carrier_dispatch_holds (carrier_org_id, reason, set_by, set_at, mode, carrier_visible)
    values (p_org, v_reason, auth.uid(), now(), p_mode, true)
    on conflict (carrier_org_id) do update set reason = excluded.reason, set_by = excluded.set_by, set_at = now(), mode = excluded.mode, carrier_visible = true;
    perform app_private.disp_audit('carrier.dispatch_' || p_mode, 'carrier', p_org::text, null,
      case p_mode when 'hidden' then 'hidden from dispatchers' else 'held from dispatchers' end || coalesce(' — ' || v_reason, ''), '{}'::jsonb);
  elsif p_mode = 'open' then
    delete from app_private.carrier_dispatch_holds where carrier_org_id = p_org;
    if found then
      perform app_private.disp_audit('carrier.dispatch_open', 'carrier', p_org::text, null, 'published for dispatchers', '{}'::jsonb);
    end if;
  end if;
  select * into r from app_private.carrier_dispatch_holds where carrier_org_id = p_org;
  return jsonb_build_object('ok', true,
    'mode', coalesce(r.mode, 'open'), 'held', r.carrier_org_id is not null, 'hidden', coalesce(r.mode = 'hidden', false),
    'reason', r.reason, 'set_at', r.set_at, 'carrier_visible', coalesce(r.carrier_visible, false),
    'set_by_name', case when r.set_by is not null then app_private.cfs_name_of(r.set_by) end);
end $function$;
revoke all on function public.cc_carrier_dispatch_visibility(uuid, text, text) from public, anon;
grant execute on function public.cc_carrier_dispatch_visibility(uuid, text, text) to authenticated;

-- carrier_dispatcher_desk(): one more key, 'dispatch_hold' (null = not held). Patched in place by its anchor so the
-- rest of the function stays exactly what each database has today; refuses to run if the anchor is not there once.
do $$
declare
  d text := pg_get_functiondef('public.carrier_dispatcher_desk()'::regprocedure);
  a text := E'    ''org_id'', v_org,\n';
begin
  if position('dispatch_hold' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'bl_disp_0654: anchor not found exactly once in carrier_dispatcher_desk()';
  end if;
  execute replace(d, a, a || E'    ''dispatch_hold'', app_private.carrier_dispatch_hold_notice(v_org),\n');
end $$;
