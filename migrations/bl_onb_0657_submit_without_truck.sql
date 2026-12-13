-- bl_onb_0657 — onboarding is submitted without a truck or a driver on file
-- 2026-12-13 · Claude · staging first; prod on the owner's yes
--
-- WHY (owner, 13 Dec): Review & submit asked the carrier to "Add your first truck", and the add was refused.
--   app_private.fleet_trucks has two gates: trg_fleet_truck_coi_gate (LB004 - the certificate of insurance must be
--   verified, status 'valid') and trg_fleet_truck_vin_gate (LB001 - the VIN must be on it). At Review the COI has
--   only just been uploaded, so no truck can be added - and cc_pocket_submit_onboarding refused to submit without
--   one ("FLEET REQUIRED"). The carrier was stuck until staff approved the COI and he came back by himself.
--   Owner's decision: take the truck AND the driver out of Review - the Post button already asks for both.
--
-- WHAT: the truck check and the driver check are taken out of public.cc_pocket_submit_onboarding. Both truck gates
--   stay exactly as they are: a truck is added after the insurance is approved, and posted when its VIN is listed;
--   Post truck still needs a truck and a driver. The function is patched in place (each block cut from its
--   "if not exists" line to its "end if;"), because the staging and prod bodies differ elsewhere.
--   No signature, owner, grant or search_path change. Safe to run twice.
--
-- ROLLBACK: put the two blocks back after the "no carrier account" line:
--   if not exists (select 1 from app_private.fleet_trucks t
--                   where t.carrier_id = v_org and coalesce(t.status,'active') <> 'inactive') then
--     raise exception 'FLEET REQUIRED: add at least one truck (Fleet tab) before submitting — brokers can only offer loads to carriers with a registered truck' using errcode='22023';
--   end if;
--   if not exists (select 1 from app_private.fleet_drivers d
--                   where d.carrier_id = v_org and coalesce(d.status,'active') <> 'inactive'
--                     and coalesce(d.license_exp, '1900-01-01') > current_date
--                     and coalesce(d.medical_exp, '1900-01-01') > current_date) then
--     raise exception 'DRIVER REQUIRED: add at least one active driver with a CURRENT license and medical card (Fleet tab) before submitting — loads can only be offered when a legal driver is on file' using errcode='22023';
--   end if;

do $mig$
declare
  v_def text;
  v_tbl text;
  v_from int;
  v_len int;
  v_cut text;
  v_end text := E'  end if;\n';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'cc_pocket_submit_onboarding';
  if v_def is null then raise exception 'cc_pocket_submit_onboarding not found'; end if;
  foreach v_tbl in array array['fleet_trucks t', 'fleet_drivers d'] loop
    v_from := position(E'  if not exists (select 1 from app_private.' || v_tbl || E'\n' in v_def);
    if v_from = 0 then continue; end if;                       -- already removed
    v_len := position(v_end in substr(v_def, v_from));
    if v_len = 0 then raise exception 'bl_onb_0657: no end of block for % - nothing changed', v_tbl; end if;
    v_cut := substr(v_def, v_from, v_len + length(v_end) - 1);
    if v_cut !~ ' REQUIRED: ' or length(v_cut) > 700 or (length(v_cut) - length(replace(v_cut, 'end if;', ''))) <> 7 then
      raise exception 'bl_onb_0657: the % block is not the one expected - nothing changed', v_tbl;
    end if;
    v_def := replace(v_def, v_cut, '');
  end loop;
  if v_def ~ '(FLEET|DRIVER) REQUIRED' or position('carrier.onboarding_submitted' in v_def) = 0 then
    raise exception 'bl_onb_0657: unexpected result - nothing changed';
  end if;
  execute v_def;
end
$mig$;
