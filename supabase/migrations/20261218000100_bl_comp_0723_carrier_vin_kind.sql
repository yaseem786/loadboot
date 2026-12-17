-- bl_comp_0723 — Carrier portal asks only about TRUCKS on the insurance (handoff 17 Dec 2026, B2). Needs bl_comp_0722.
--
--   1. public.carrier_coi_vin_kind(vin, kind): the carrier answers "truck" or "trailer" for a VIN on their certificate.
--      Saved on the server (coi_vehicles.unit_kind, classified_source 'carrier'), so every phone, the website and CC
--      see it. It replaces the phone-only "These are trailers" link (lb:avail:x kept it 10 years on one phone, nobody
--      else knew, and only clearing app storage undid it). A reviewer's answer always wins: the carrier cannot change a
--      VIN a reviewer decided. Owner / admin / dispatcher logins only — a driver gets 42501. Audited.
--   2. cc_my_availability_trucks().coi_extra: trailers are left out (nothing to add or post for them), and each VIN
--      carries kind (truck | null = not decided yet) and label ("2017 Freightliner M2" from the review's NHTSA decode).
--      The portal shows "Add truck" only on kind = 'truck' and asks "truck or trailer?" on the undecided ones.
--
-- New public function: authenticated + service_role only, revoke from public, anon (CLAUDE.md §4) — the anon
-- SECURITY DEFINER surface is unchanged (prod 36 / staging 35).

create or replace function public.carrier_coi_vin_kind(p_vin text, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $$
declare
  v_org uuid := app_private.my_carrier_org();
  v_role text; v_vin text; v_cur app_private.coi_vehicles;
begin
  if v_org is null then raise exception 'not a carrier account' using errcode = '42501'; end if;
  select m.member_role into v_role from public.organization_memberships m
   where m.org_id = v_org and m.user_id = auth.uid() and m.status = 'active' limit 1;
  if v_role is null or v_role = 'driver' then
    raise exception 'Only the account owner or an admin can answer this.' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('truck', 'trailer') then
    raise exception 'Answer truck or trailer.' using errcode = '22023';
  end if;
  v_vin := app_private.vin_norm(nullif(btrim(coalesce(p_vin, '')), ''));
  select * into v_cur from app_private.coi_vehicles where org_id = v_org and vin = v_vin;
  if v_cur.id is null then
    raise exception 'That VIN is not on your certificate of insurance.' using errcode = '22023';
  end if;

  if v_cur.classified_source = 'reviewer' then
    if v_cur.unit_kind = p_kind then
      return jsonb_build_object('ok', true, 'vin', v_vin, 'kind', v_cur.unit_kind, 'source', 'reviewer', 'changed', false);
    end if;
    raise exception 'LoadBoot already checked this VIN on your insurance as a %. If that is wrong, message us and we will look again.', v_cur.unit_kind
      using errcode = '22023', hint = 'REVIEWER_DECIDED';
  end if;
  if v_cur.unit_kind is not distinct from p_kind and v_cur.classified_source = 'carrier' then
    return jsonb_build_object('ok', true, 'vin', v_vin, 'kind', p_kind, 'source', 'carrier', 'changed', false);
  end if;

  update app_private.coi_vehicles
     set unit_kind = p_kind, classified_by = auth.uid(), classified_source = 'carrier', classified_at = now(),
         paired_truck_vin = null
   where id = v_cur.id;
  if p_kind = 'trailer' then
    update app_private.coi_vehicles set paired_truck_vin = null where org_id = v_org and paired_truck_vin = v_vin;
  end if;

  perform app_private.log_audit('compliance.coi_vin_kind', 'carrier', v_org::text, v_org,
    format('Carrier said VIN %s is a %s', v_vin, p_kind),
    jsonb_build_object('vin', v_vin, 'kind', p_kind, 'was', v_cur.unit_kind, 'was_by', v_cur.classified_source));
  return jsonb_build_object('ok', true, 'vin', v_vin, 'kind', p_kind, 'source', 'carrier', 'changed', true);
end $$;
revoke execute on function public.carrier_coi_vin_kind(text, text) from public, anon;
grant execute on function public.carrier_coi_vin_kind(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------- 2. coi_extra: no trailers, kind + label
do $patch$
declare
  v_def text := pg_get_functiondef('public.cc_my_availability_trucks()'::regprocedure);
  v_a1 text := $a$    select coalesce(jsonb_agg(jsonb_build_object('vin', v.vin, 'descr', v.descr) order by v.created_at), '[]'::jsonb)$a$;
  v_b1 text := $b$    select coalesce(jsonb_agg(jsonb_build_object('vin', v.vin, 'descr', v.descr,
             -- bl_comp_0723: truck | null (not decided) and what NHTSA called it; trailers are left out below
             'kind', v.unit_kind, 'source', v.classified_source,
             'label', nullif(concat_ws(' ', v.decoded->>'year', initcap(v.decoded->>'make'), v.decoded->>'model'), ''))
           order by v.created_at), '[]'::jsonb)$b$;
  v_a2 text := $a$     where v.org_id = v_org
       and not exists$a$;
  v_b2 text := $b$     where v.org_id = v_org
       and v.unit_kind is distinct from 'trailer'
       and not exists$b$;
  n int;
begin
  n := (length(v_def) - length(replace(v_def, v_a1, ''))) / length(v_a1);
  if n <> 1 then raise exception 'bl_comp_0723: coi_extra anchor 1 found % times', n; end if;
  n := (length(v_def) - length(replace(v_def, v_a2, ''))) / length(v_a2);
  if n <> 1 then raise exception 'bl_comp_0723: coi_extra anchor 2 found % times', n; end if;
  execute replace(replace(v_def, v_a1, v_b1), v_a2, v_b2);
end $patch$;
