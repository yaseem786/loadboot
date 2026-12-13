-- bl_onb_0657 — onboarding can be submitted before the first truck is on file
-- 2026-12-13 · Claude · staging first; prod on the owner's yes
--
-- WHY (owner, 13 Dec): Review & submit asked the carrier to "Add your first truck", and the add was refused.
--   app_private.fleet_trucks has two gates: trg_fleet_truck_coi_gate (LB004 - the certificate of insurance must be
--   verified, status 'valid') and trg_fleet_truck_vin_gate (LB001 - the VIN must be on it). At Review the COI has
--   only just been uploaded, so no truck can be added - and cc_pocket_submit_onboarding refused to submit without
--   one ("FLEET REQUIRED"). The carrier was stuck until staff approved the COI and he came back by himself.
--
-- WHAT: the truck check is taken out of public.cc_pocket_submit_onboarding. The driver check stays. Both truck gates
--   stay exactly as they are: a truck is added after the insurance is approved, and posted when its VIN is listed.
--   The function is patched in place (one anchor removed), because the staging and prod bodies differ elsewhere.
--   No signature, owner, grant or search_path change.
--
-- ROLLBACK: put the removed block back after the "no carrier account" line:
--   if not exists (select 1 from app_private.fleet_trucks t
--                   where t.carrier_id = v_org and coalesce(t.status,'active') <> 'inactive') then
--     raise exception 'FLEET REQUIRED: add at least one truck (Fleet tab) before submitting — brokers can only offer loads to carriers with a registered truck' using errcode='22023';
--   end if;

do $mig$
declare
  v_def text;
  v_new text;
  v_block text :=
       E'  if not exists (select 1 from app_private.fleet_trucks t\n'
    || E'                  where t.carrier_id = v_org and coalesce(t.status,''active'') <> ''inactive'') then\n'
    || E'    raise exception ''FLEET REQUIRED: add at least one truck (Fleet tab) before submitting — brokers can only offer loads to carriers with a registered truck'' using errcode=''22023'';\n'
    || E'  end if;\n';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'cc_pocket_submit_onboarding';
  if v_def is null then raise exception 'cc_pocket_submit_onboarding not found'; end if;
  if position('FLEET REQUIRED' in v_def) = 0 then
    raise notice 'bl_onb_0657: truck check already removed - nothing to do';
    return;
  end if;
  v_new := replace(v_def, v_block, '');
  if v_new = v_def or position('FLEET REQUIRED' in v_new) > 0 then
    raise exception 'bl_onb_0657: the truck block was not found as written - nothing changed';
  end if;
  if position('DRIVER REQUIRED' in v_new) = 0 then
    raise exception 'bl_onb_0657: the driver check would be lost - nothing changed';
  end if;
  execute v_new;
end
$mig$;
