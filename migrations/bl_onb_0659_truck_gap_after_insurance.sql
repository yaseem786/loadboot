-- bl_onb_0659 — the dashboard's "Add your first truck" line waits for the insurance approval
-- 2026-12-13 · Claude · staging first; prod on the owner's yes
--
-- WHY: public.cc_carrier_dashboard put {key:'truck', label:'Add your first truck'} in setup_gaps whenever the carrier
--   had no truck. The web and native dashboards show it under "Also needs you". Since bl_onb_0657 a new carrier has
--   no truck until his certificate of insurance is verified (trg_fleet_truck_coi_gate, LB004), so the line asked for
--   something he could not do: pressing it only said the insurance is in review.
--
-- WHAT: the truck gap is listed only when the insurance is verified and not past its expiry - the same test the gate
--   uses. Missing / rejected / expired insurance already has its own document gap. Nothing else in the function
--   changes; it is patched in place at one anchor (the staging and prod bodies may differ elsewhere).
--   No signature, owner, grant or search_path change. Safe to run twice.
--
-- ROLLBACK: put the line back to "  if v_trucks = 0 then".

do $mig$
declare
  v_def text;
  v_old text := E'  if v_trucks = 0 then\n    v_gaps := v_gaps || jsonb_build_object(''key'',''truck'',';
  v_new text := E'  if v_trucks = 0 and exists (select 1 from app_private.carrier_compliance cc   -- bl_onb_0659: only once a truck can be added\n'
    || E'       where cc.carrier_id = v_org and cc.requirement_key = ''insurance_coi'' and cc.status = ''valid''\n'
    || E'         and (cc.expiry_date is null or cc.expiry_date >= current_date)) then\n'
    || E'    v_gaps := v_gaps || jsonb_build_object(''key'',''truck'',';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'cc_carrier_dashboard';
  if v_def is null then raise exception 'cc_carrier_dashboard not found'; end if;
  if position('bl_onb_0659' in v_def) > 0 then return; end if;          -- already patched
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'bl_onb_0659: the anchor is not there exactly once - nothing changed';
  end if;
  v_def := replace(v_def, v_old, v_new);
  execute v_def;
end
$mig$;
