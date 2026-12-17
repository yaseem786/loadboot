-- bl_disp_0726 — "Not today" (and the card's ✕) is remembered by the account, not by one phone (handoff 17 Dec 2026, B7).
--
-- The Availability card kept its hidden keys only in the device (lb:avail:x in localStorage / AsyncStorage): "Not today"
-- on the phone still showed the truck on the website and on a second phone. Now:
--   * app_private.avail_dismiss (org, key, until) — the same keys the card already uses (nt:<truck>:<day>, x:…), with
--     the same expiry, at most 400 days out.
--   * public.carrier_avail_dismiss(keys, until) — the card writes here as well as on the device.
--   * cc_my_availability_status().dismiss — { key: until_ms } of the account; both portals merge it with the device's.
-- New public function: authenticated + service_role only, revoke from public, anon (anon surface unchanged).

create table if not exists app_private.avail_dismiss (
  org_id   uuid not null references public.organizations(id) on delete cascade,
  key      text not null check (length(key) between 1 and 120),
  until_at timestamptz not null,
  by_user  uuid,
  at       timestamptz not null default now(),
  primary key (org_id, key)
);
alter table app_private.avail_dismiss enable row level security;

create or replace function public.carrier_avail_dismiss(p_keys text[], p_until timestamptz)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $$
declare v_org uuid := app_private.my_carrier_org(); v_until timestamptz; v_n int;
begin
  if v_org is null then raise exception 'not a carrier account' using errcode = '42501'; end if;
  v_n := coalesce(array_length(p_keys, 1), 0);
  if v_n = 0 or v_n > 20 then raise exception 'Send 1 to 20 keys.' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_keys) k where k is null or length(k) not between 1 and 120) then
    raise exception 'A key is empty or too long.' using errcode = '22023';
  end if;
  v_until := least(p_until, now() + interval '400 days');
  if v_until is null or v_until <= now() then return jsonb_build_object('ok', true, 'saved', 0); end if;
  delete from app_private.avail_dismiss where org_id = v_org and until_at <= now();
  insert into app_private.avail_dismiss(org_id, key, until_at, by_user)
  select v_org, k, v_until, auth.uid() from (select distinct unnest(p_keys) k) s
  on conflict (org_id, key) do update
     set until_at = greatest(app_private.avail_dismiss.until_at, excluded.until_at), by_user = excluded.by_user, at = now();
  return jsonb_build_object('ok', true, 'saved', v_n);
end $$;
revoke execute on function public.carrier_avail_dismiss(text[], timestamptz) from public, anon;
grant execute on function public.carrier_avail_dismiss(text[], timestamptz) to authenticated, service_role;

do $$
declare v_def text := pg_get_functiondef('public.cc_my_availability_status()'::regprocedure);
        a text := '  return jsonb_build_object(';
        v_n int;
begin
  v_n := (length(v_def) - length(replace(v_def, a, ''))) / length(a);
  if v_n <> 1 then raise exception 'bl_disp_0726: anchor found % time(s) — patch by hand', v_n; end if;
  execute replace(v_def, a, '  return jsonb_build_object(
    ''dismiss'', (select coalesce(jsonb_object_agg(d.key, (extract(epoch from d.until_at) * 1000)::bigint), ''{}''::jsonb)
                   from app_private.avail_dismiss d where d.org_id = v_org and d.until_at > now()),   -- bl_disp_0726');
end $$;
