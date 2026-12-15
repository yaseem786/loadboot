-- bl_pref_0661 — weekend_ok + team_drivers: ONE truth between public.profiles and app_private.carrier_dispatch_prefs
--
-- Why (checked on prod 14 Dec 2026, 107 real carriers with a prefs row):
--   * cc_set_dispatch_prefs / update_my_carrier_profile write weekend_ok + team_drivers to PROFILES only;
--     cc_prefs_save_section('weekends') writes PREFS only. The CC "Dispatch preferences" card and the
--     profile-strength card read PREFS. Result: 29 carriers' weekend answer + 7 carriers' team answer were
--     invisible in CC; 13 carriers had opposite weekend answers in the two tables.
--   * 25 carriers had a home base in profiles but none in prefs (onboarding's syncMatching came later), so the
--     dashboard strength card asked them again and CC showed no home base.
-- Fix:
--   1. Two-way sync triggers for weekend_ok + team_drivers (same pattern as the hazmat pair, bl_*_hazmat_sync).
--      A profile-side weekend answer also stamps prefs_sections.weekends.answered_at so strength counts it.
--   2. One-time backfill. Empty side <- filled side. Conflicts: the newer side wins (prefs time = field-source
--      set_at / weekends stamp; profile time = submitted_at, else created_at). On 14 Dec all 13 were prefs-newer.
--      Backfill writes are attributed to the carrier owner (their own answer, copied), not 'system'.
-- Owner yes: 14 Dec 2026 ("haan karo, jo naya hai woh jeete").

-- 1a. profiles -> prefs
create or replace function app_private.sync_ops_pref()
returns trigger language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v_org uuid;
begin
  select m.org_id into v_org
    from public.organization_memberships m
    join public.organizations o on o.id = m.org_id
   where m.user_id = new.id and o.kind = 'carrier' and m.member_role = 'owner'
   limit 1;
  if v_org is null then return new; end if;

  if new.weekend_ok is not null and new.weekend_ok is distinct from old.weekend_ok then
    insert into app_private.carrier_dispatch_prefs (carrier_id, home_base, operating_radius_miles)
      values (v_org, nullif(btrim(new.home_base), ''), nullif(new.radius_miles, 0)) on conflict (carrier_id) do nothing;  -- a new row starts with the profile's home base
    update app_private.carrier_dispatch_prefs
       set weekend_ok = new.weekend_ok,
           prefs_sections = jsonb_set(coalesce(prefs_sections, '{}'::jsonb), array['weekends'],
                              coalesce(prefs_sections->'weekends', '{}'::jsonb) || jsonb_build_object('answered_at', now())),
           updated_at = now()
     where carrier_id = v_org
       and (weekend_ok is distinct from new.weekend_ok or (prefs_sections->'weekends'->>'answered_at') is null);
  end if;

  if new.team_drivers is not null and new.team_drivers is distinct from old.team_drivers then
    insert into app_private.carrier_dispatch_prefs (carrier_id, home_base, operating_radius_miles)
      values (v_org, nullif(btrim(new.home_base), ''), nullif(new.radius_miles, 0)) on conflict (carrier_id) do nothing;  -- a new row starts with the profile's home base
    update app_private.carrier_dispatch_prefs
       set team_drivers = new.team_drivers, updated_at = now()
     where carrier_id = v_org and team_drivers is distinct from new.team_drivers;
  end if;
  return new;
end; $function$;

-- 1b. prefs -> profiles
create or replace function app_private.sync_ops_profile()
returns trigger language plpgsql security definer set search_path to 'app_private, public' as $function$
begin
  update public.profiles p
     set weekend_ok   = case when new.weekend_ok   is not null then new.weekend_ok   else p.weekend_ok   end,
         team_drivers = case when new.team_drivers is not null then new.team_drivers else p.team_drivers end
    from public.organization_memberships m
   where m.org_id = new.carrier_id and m.member_role = 'owner' and p.id = m.user_id
     and ((new.weekend_ok   is not null and p.weekend_ok   is distinct from new.weekend_ok)
       or (new.team_drivers is not null and p.team_drivers is distinct from new.team_drivers));
  return new;
end; $function$;

revoke execute on function app_private.sync_ops_pref()    from public, anon, authenticated;
revoke execute on function app_private.sync_ops_profile() from public, anon, authenticated;

drop trigger if exists trg_profiles_ops_sync on public.profiles;
create trigger trg_profiles_ops_sync
  after update of weekend_ok, team_drivers on public.profiles
  for each row when (old.weekend_ok is distinct from new.weekend_ok or old.team_drivers is distinct from new.team_drivers)
  execute function app_private.sync_ops_pref();

drop trigger if exists trg_prefs_ops_sync on app_private.carrier_dispatch_prefs;
create trigger trg_prefs_ops_sync
  after insert or update of weekend_ok, team_drivers on app_private.carrier_dispatch_prefs
  for each row execute function app_private.sync_ops_profile();

-- 2. one-time backfill
do $backfill$
declare
  r record; v_pat timestamptz; v_wk_at timestamptz; v_tm_at timestamptz;
  n_hb int := 0; n_rad int := 0; n_wk_fill int := 0; n_wk_prof int := 0; n_wk_conf int := 0; n_tm int := 0;
begin
  for r in
    select d.carrier_id, pr.id uid, nullif(btrim(pr.home_base), '') phb, pr.radius_miles prad, pr.weekend_ok pw, pr.team_drivers pt,
           d.home_base dhb, d.operating_radius_miles drad, d.weekend_ok dw, d.team_drivers dt,
           coalesce(pr.submitted_at, pr.created_at) pat,
           greatest((d.prefs_sections->'weekends'->>'answered_at')::timestamptz,
                    (select max(s.set_at) from app_private.carrier_field_sources s
                      where s.carrier_org_id = d.carrier_id and s.tbl = 'prefs' and s.field = 'weekend_ok' and s.truck_id is null)) wk_at,
           (select max(s.set_at) from app_private.carrier_field_sources s
             where s.carrier_org_id = d.carrier_id and s.tbl = 'prefs' and s.field = 'team_drivers' and s.truck_id is null) tm_at
      from app_private.carrier_dispatch_prefs d
      join public.organizations o on o.id = d.carrier_id
      join public.profiles pr on pr.id = o.owner_user_id
  loop
    -- attribute the copy to the carrier who gave the answer (cfs_track reads auth.uid())
    perform set_config('request.jwt.claim.sub', r.uid::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', r.uid, 'role', 'authenticated')::text, true);

    -- home base (+ radius when it belongs to that same home base)
    if r.dhb is null and r.phb is not null then
      update app_private.carrier_dispatch_prefs set home_base = r.phb, updated_at = now() where carrier_id = r.carrier_id;
      n_hb := n_hb + 1;
    end if;
    if r.drad is null and coalesce(r.prad, 0) > 0 and r.phb is not null
       and (r.dhb is null or lower(btrim(r.dhb)) = lower(r.phb)) then
      update app_private.carrier_dispatch_prefs set operating_radius_miles = r.prad, updated_at = now() where carrier_id = r.carrier_id;
      n_rad := n_rad + 1;
    end if;

    -- weekends
    if r.dw is null and r.pw is not null then
      update app_private.carrier_dispatch_prefs
         set weekend_ok = r.pw,
             prefs_sections = jsonb_set(coalesce(prefs_sections, '{}'::jsonb), array['weekends'],
                                coalesce(prefs_sections->'weekends', '{}'::jsonb) || jsonb_build_object('answered_at', r.pat, 'source', 'bl_pref_0661')),
             updated_at = now()
       where carrier_id = r.carrier_id;
      n_wk_fill := n_wk_fill + 1;
    elsif r.dw is not null and r.pw is null then
      update public.profiles set weekend_ok = r.dw where id = r.uid;
      n_wk_prof := n_wk_prof + 1;
    elsif r.dw is not null and r.pw is distinct from r.dw then
      if coalesce(r.wk_at, '-infinity') >= r.pat then
        update public.profiles set weekend_ok = r.dw where id = r.uid;           -- prefs newer
      else
        update app_private.carrier_dispatch_prefs set weekend_ok = r.pw, updated_at = now() where carrier_id = r.carrier_id;  -- profile newer
      end if;
      n_wk_conf := n_wk_conf + 1;
    end if;

    -- team drivers
    if r.dt is null and r.pt is not null then
      update app_private.carrier_dispatch_prefs set team_drivers = r.pt, updated_at = now() where carrier_id = r.carrier_id;
      n_tm := n_tm + 1;
    elsif r.dt is not null and r.pt is null then
      update public.profiles set team_drivers = r.dt where id = r.uid;
      n_tm := n_tm + 1;
    elsif r.dt is not null and r.pt is distinct from r.dt then
      if coalesce(r.tm_at, '-infinity') >= r.pat then
        update public.profiles set team_drivers = r.dt where id = r.uid;
      else
        update app_private.carrier_dispatch_prefs set team_drivers = r.pt, updated_at = now() where carrier_id = r.carrier_id;
      end if;
      n_tm := n_tm + 1;
    end if;
  end loop;

  -- stamp weekends for rows whose value is set but never stamped (old cfs-only answers), so strength counts them
  update app_private.carrier_dispatch_prefs
     set prefs_sections = jsonb_set(coalesce(prefs_sections, '{}'::jsonb), array['weekends'],
                            coalesce(prefs_sections->'weekends', '{}'::jsonb)
                            || jsonb_build_object('answered_at', coalesce((select max(s.set_at) from app_private.carrier_field_sources s
                                 where s.carrier_org_id = carrier_id and s.tbl = 'prefs' and s.field = 'weekend_ok'), updated_at, now()), 'source', 'bl_pref_0661'))
   where weekend_ok is not null and (prefs_sections->'weekends'->>'answered_at') is null;

  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  raise notice 'bl_pref_0661 backfill: home_base %, radius %, weekend filled %, weekend->profile %, weekend conflicts %, team %',
    n_hb, n_rad, n_wk_fill, n_wk_prof, n_wk_conf, n_tm;
end $backfill$;
