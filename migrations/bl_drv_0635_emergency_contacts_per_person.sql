-- bl_drv_0635 — emergency contacts are per person; the owner can read his drivers' (7 Dec 2026, owner's yes)
--
-- Before: app_private.emergency_contacts held ONE list per carrier (carrier_id). The owner's family numbers and
-- whatever a driver added sat in the same list, the web/native card is titled "My emergency contacts", and a driver
-- could add/delete in it but never list it (cc_emergency_contacts and _delete were LANGUAGE sql, which driver_gate
-- cannot name — see bl_drv_0634 — so it refused the driver).
--
-- Now (the owner agreed to this suggestion, 7 Dec 2026):
--  * cc_emergency_contacts      — the CALLER's own contacts (created_by = me). The owner also keeps every row that no
--                                 driver of his org added (no created_by, or added by staff — the training sandbox seeds
--                                 one with created_by = staff). A driver never sees the owner's family or another driver's.
--  * cc_emergency_contact_delete — only a row the caller may list (same rule).
--  * cc_driver_emergency_contacts (new, owner only) — the contacts each ACTIVE driver member added, read-only, grouped
--                                 per driver, for the owner to call a driver's family after an accident.
--  * cc_emergency_contact_add   — unchanged (plpgsql already; created_by defaults to auth.uid()).
-- All three readers/deleters are plpgsql so driver_gate can read their name. Existing data: prod had 1 row, added by the
-- owner, so nobody's list changes.

create or replace function public.cc_emergency_contacts()
 returns setof jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app_private'
as $function$
declare v_org uuid := app_private.my_carrier_org(); v_owner boolean;
begin
  if v_org is null then return; end if;
  v_owner := exists (select 1 from public.organizations o where o.id = v_org and o.owner_user_id = auth.uid());
  return query
    select jsonb_build_object('id', e.id, 'name', e.name, 'relation', e.relation, 'phone', e.phone)
      from app_private.emergency_contacts e
     where e.carrier_id = v_org and (e.created_by = auth.uid() or (v_owner and (e.created_by is null or not exists (
       select 1 from public.organization_memberships m where m.org_id = v_org and m.user_id = e.created_by and m.member_role = 'driver'))))
     order by e.created_at;
end $function$;

create or replace function public.cc_emergency_contact_delete(p_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'app_private'
as $function$
declare v_org uuid := app_private.my_carrier_org(); v_owner boolean;
begin
  if v_org is null then raise exception 'no carrier context' using errcode = '42501'; end if;
  v_owner := exists (select 1 from public.organizations o where o.id = v_org and o.owner_user_id = auth.uid());
  delete from app_private.emergency_contacts e
   where e.id = p_id and e.carrier_id = v_org and (e.created_by = auth.uid() or (v_owner and (e.created_by is null or not exists (
       select 1 from public.organization_memberships m where m.org_id = v_org and m.user_id = e.created_by and m.member_role = 'driver'))));
end $function$;

create or replace function public.cc_driver_emergency_contacts()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'app_private'
as $function$
declare v_org uuid;
begin
  select o.id into v_org from public.organizations o where o.owner_user_id = auth.uid() and o.kind = 'carrier' limit 1;
  if v_org is null then raise exception 'This part of LoadBoot is for the account owner. Ask your carrier if you need it.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('user_id', x.uid, 'driver', x.driver, 'contacts', x.contacts) order by x.driver)
      from (
        select om.user_id uid,
               coalesce((select fd.name from app_private.fleet_drivers fd where fd.carrier_id = v_org and fd.user_id = om.user_id
                          and fd.archived_at is null order by fd.created_at desc limit 1),
                        (select p.email from public.profiles p where p.id = om.user_id), 'Driver') driver,
               (select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'relation', e.relation, 'phone', e.phone) order by e.created_at)
                  from app_private.emergency_contacts e where e.carrier_id = v_org and e.created_by = om.user_id) contacts
          from public.organization_memberships om
         where om.org_id = v_org and om.status = 'active' and om.member_role = 'driver'
      ) x
     where x.contacts is not null), '[]'::jsonb);
end $function$;

-- owner only: an explicit deny row (no row denies too; this says it on purpose)
insert into app_private.driver_rpc_policy(rpc_name, perm_key, note) values
  ('cc_driver_emergency_contacts', 'deny', 'bl_drv_0635: owner reads his drivers'' emergency contacts')
on conflict (rpc_name) do update set perm_key = excluded.perm_key, note = excluded.note;

revoke execute on function public.cc_emergency_contacts() from public, anon;
revoke execute on function public.cc_emergency_contact_delete(uuid) from public, anon;
revoke execute on function public.cc_driver_emergency_contacts() from public, anon;
grant execute on function public.cc_emergency_contacts() to authenticated;
grant execute on function public.cc_emergency_contact_delete(uuid) to authenticated;
grant execute on function public.cc_driver_emergency_contacts() to authenticated;
