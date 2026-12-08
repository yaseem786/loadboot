-- bl_eld_0638 — Command Center: ELD connections (8 Dec 2026)
--
-- Staff could not see which carriers have an ELD connected, or that one is failing: the only view of
-- app_private.eld_integrations was the carrier's own card (carrier_eld_status). This adds ONE read-only staff RPC
-- used by two screens:
--   • CC → Carriers → ELD connections (#/eld-connections): every connection, failing first
--   • Carrier 360 → Fleet: the same rows for one carrier (p_org)
--
-- It never returns api_token or ingest_token — only whether a token is on file.
-- state (same words as the carrier's card): off | wait | live | fail, plus `stale` = an API connection with no error
-- whose last successful poll is over 30 minutes old (the poller runs every 5 minutes, so that means the poller, not
-- the carrier, has a problem).
-- Gate: carriers.view (same as cc_carrier_360). Not anon-executable: revoked from public + anon below (CLAUDE.md §4).

create or replace function public.cc_eld_connections(p_org uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'app_private', 'public'
as $function$
declare v jsonb;
begin
  if not public.has_global_permission('carriers.view') then raise exception 'not authorized' using errcode = '42501'; end if;
  with r as (
    select e.id, e.carrier_id, o.name as carrier, coalesce(o.is_demo, false) as is_demo, e.provider, e.status, e.org_name,
           (e.api_token is not null) as has_api_token,
           e.last_ok_at, e.last_ping_at, e.last_error, e.last_error_at, e.created_at, e.updated_at,
           case when e.status <> 'active' or not (e.api_token is not null or e.provider = 'generic') then 'off'
                when e.last_error is not null then 'fail'
                when e.last_ok_at is not null or e.last_ping_at is not null then 'live'
                else 'wait' end as state,
           (e.status = 'active' and e.api_token is not null and e.last_error is null
              and e.last_ok_at is not null and e.last_ok_at < now() - interval '30 minutes') as stale,
           (select count(*) from app_private.trips t join app_private.trip_locations tl on tl.trip_id = t.id
             where t.carrier_id = e.carrier_id and tl.source = 'eld:' || e.provider and tl.created_at > now() - interval '24 hours') as positions_24h,
           (select count(*) from app_private.truck_availability ta
             where ta.carrier_id = e.carrier_id and ta.hos_drive_left_h is not null and ta.updated_at > now() - interval '24 hours') as hos_trucks_24h
      from app_private.eld_integrations e
      left join public.organizations o on o.id = e.carrier_id
     where p_org is null or e.carrier_id = p_org
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'connections', count(*) filter (where state <> 'off'),
      'carriers', count(distinct carrier_id) filter (where state <> 'off'),
      'live', count(*) filter (where state = 'live' and not stale),
      'stale', count(*) filter (where stale),
      'failing', count(*) filter (where state = 'fail'),
      'waiting', count(*) filter (where state = 'wait'),
      'off', count(*) filter (where state = 'off')),
    'rows', coalesce(jsonb_agg(to_jsonb(r) order by
      case r.state when 'fail' then 0 when 'wait' then 2 when 'live' then 3 else 4 end + case when r.stale then -2 else 0 end,
      coalesce(r.last_error_at, r.last_ok_at, r.last_ping_at, r.updated_at) desc nulls last), '[]'::jsonb))
    into v from r;
  return v;
end
$function$;

revoke execute on function public.cc_eld_connections(uuid) from public, anon;
grant execute on function public.cc_eld_connections(uuid) to authenticated;
