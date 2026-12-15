-- bl_comp_0668 — "This certificate came from": BOTH the carrier and the agent (15 Dec 2026, owner's ask)
--
-- The COI review drawer (bl_comp_0665) let staff pick ONE source: carrier / agent / broker platform / not sure.
-- Often the carrier uploads the COI AND the agent also e-mails the same certificate to hello@. That is a fifth
-- value, 'carrier_and_agent'. It counts as "came from the agent" everywhere the agent matters:
--   * cc_coi_review_save: the agent-copy request may be switched off (the edit-check rule still applies);
--   * cc_coi_review_context: from_agent = true;
--   * cc_set_coi_limits: accepts the value;
--   * cc_coi_panel: no change - its warning fires only for 'carrier' / 'unknown'.
-- No new function, no grant change. Anchor patches, each anchor must be found exactly once (idempotent).

-- 1. The column check. ------------------------------------------------------------------------------------------
alter table app_private.coi_coverage drop constraint if exists coi_coverage_provenance_check;
alter table app_private.coi_coverage add constraint coi_coverage_provenance_check
  check (provenance = any (array['agent', 'carrier_and_agent', 'broker_platform', 'carrier', 'unknown']));

-- 2. Function bodies. -------------------------------------------------------------------------------------------
do $do$
declare
  fns text[] := array['public.cc_coi_review_save(uuid,uuid,text,date,text,text[],text,boolean,text,text,integer)',
                      'public.cc_coi_review_context(uuid,uuid)',
                      'public.cc_set_coi_limits(uuid,numeric,numeric,numeric,text,boolean,text)'];
  r text[][];
  d text; f int; i int;
begin
  for f in 1 .. array_length(fns, 1) loop
    d := pg_get_functiondef(fns[f]::regprocedure);
    if position('carrier_and_agent' in d) > 0 then
      raise notice '% already patched', fns[f];
      continue;
    end if;
    r := case f
      when 1 then array[
        array[$x$p_provenance not in ('carrier', 'agent', 'broker_platform', 'unknown')$x$,
              $x$p_provenance not in ('carrier', 'agent', 'carrier_and_agent', 'broker_platform', 'unknown')$x$],
        array[$x$'provenance must be carrier, agent, broker_platform or unknown'$x$,
              $x$'provenance must be carrier, agent, carrier_and_agent, broker_platform or unknown'$x$],
        array[$x$if v_prov <> 'agent' then$x$,
              $x$if v_prov not in ('agent', 'carrier_and_agent') then$x$],
        array[$x$Set "Came from" to the agent, or keep the request on.$x$,
              $x$Set "Came from" to the agent (or both), or keep the request on.$x$]]
      when 2 then array[
        array[$x$coalesce(v_cov.provenance, '') = 'agent' and$x$,
              $x$coalesce(v_cov.provenance, '') in ('agent', 'carrier_and_agent') and$x$]]
      else array[
        array[$x$p_provenance not in ('agent','broker_platform','carrier','unknown')$x$,
              $x$p_provenance not in ('agent','carrier_and_agent','broker_platform','carrier','unknown')$x$],
        array[$x$'provenance must be agent, broker_platform, carrier or unknown'$x$,
              $x$'provenance must be agent, carrier_and_agent, broker_platform, carrier or unknown'$x$]]
    end;
    for i in 1 .. array_length(r, 1) loop
      if (length(d) - length(replace(d, r[i][1], ''))) / length(r[i][1]) <> 1 then
        raise exception '% anchor % not found exactly once - read the live body before patching', fns[f], i;
      end if;
      d := replace(d, r[i][1], r[i][2]);
    end loop;
    execute d;
  end loop;
end
$do$;
