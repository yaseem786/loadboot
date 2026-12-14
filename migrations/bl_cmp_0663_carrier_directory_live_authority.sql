-- bl_cmp_0663 — broker carrier directory follows live FMCSA authority (14 Dec 2026, owner request)
-- Why: a broker reported WARREN'S COURIER AGENCY (DOT 5677034) showing "VERIFIED" next to "Authority INACTIVE".
--   1. cc_partner_carrier_directory returned 'verified', true for every carrier and listed carriers whatever their
--      authority. It now lists only carriers whose carrier_safety.authority_status = 'active' and who are not out of
--      service, and 'verified' is computed from the same test.
--   2. fmcsa_authority_collect turned a carrier's "unknown" FMCSA answer into 'active' whenever allowedToOperate = 'Y'
--      (USDOT registration, not operating authority). For carriers that branch no longer applies, and an 'unknown'
--      verdict keeps the last known carrier_safety.authority_status instead of overwriting it.
--   3. The collector wrote the SAFER census docket over the carrier's own MC. It now keeps the MC on file
--      (authority_checks.mc_number) and uses the census docket only when none is on file.
--   4. wa_apply_on_inbound sent the dispatcher-hiring auto-reply to a broker because "for-hire" matched \mhire\M.
--      "for-hire" no longer counts, and messages quoting a DOT/MC number, FMCSA or a brokerage are left for staff.
-- Anchor patches on the live definitions (same pattern as bl_wa_0526); each raises if its anchor is missing.
-- Idempotent: each block returns early when its bl_cmp_0663 marker is already present.

-- 1) broker directory
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.cc_partner_carrier_directory'::regproc);
  if position('bl_cmp_0663' in d) > 0 then return; end if;
  d := replace(d, 'declare v_org uuid; res jsonb;',
                  'declare v_org uuid; res jsonb; -- bl_cmp_0663: only live-authority carriers, verified computed');
  d := replace(d, '''verified'', true',
                  '''verified'', (coalesce(cs.authority_status, '''') = ''active'' and not coalesce(cs.out_of_service, false))');
  d := replace(d, 'and coalesce(o.broker_visible, false)',
                  'and coalesce(o.broker_visible, false) and cs.authority_status = ''active'' and not coalesce(cs.out_of_service, false)');
  if position('bl_cmp_0663' in d) = 0 or position('''verified'', true' in d) > 0 then
    raise exception 'bl_cmp_0663: anchors not found in cc_partner_carrier_directory';
  end if;
  execute d;
end $do$;

-- 2 + 3) FMCSA collector
do $do$
declare d text; n int;
begin
  d := pg_get_functiondef('app_private.fmcsa_authority_collect'::regproc);
  if position('bl_cmp_0663' in d) > 0 then return; end if;
  n := length(d);
  d := replace(d, $a$      when upper(coalesce(car->>'allowedToOperate','')) = 'Y' then 'active'$a$,
                  $b$      -- bl_cmp_0663: allowedToOperate=Y is USDOT registration, not carrier authority
      when coalesce(v_kind, '') <> 'carrier' and upper(coalesce(car->>'allowedToOperate','')) = 'Y' then 'active'$b$);
  d := replace(d, $a$              coalesce(nullif(regexp_replace(coalesce(car->>'mcNumber',''),$a$,
                  $b$              coalesce(r.mc_number, nullif(regexp_replace(coalesce(car->>'mcNumber',''),$b$);
  d := replace(d, 'authority_status = excluded.authority_status, safety_rating',
                  'authority_status = case when excluded.authority_status = ''unknown'' then app_private.carrier_safety.authority_status else excluded.authority_status end, safety_rating');
  if position('bl_cmp_0663' in d) = 0 or position('coalesce(r.mc_number, nullif(' in d) = 0
     or position('then app_private.carrier_safety.authority_status else' in d) = 0 then
    raise exception 'bl_cmp_0663: anchors not found in fmcsa_authority_collect';
  end if;
  execute d;
end $do$;

-- 4) WhatsApp dispatcher-applicant auto-reply
do $do$
declare d text;
begin
  d := pg_get_functiondef('app_private.wa_apply_on_inbound'::regproc);
  if position('bl_cmp_0663' in d) > 0 then return; end if;
  d := replace(d, $a$declare b text := coalesce(new.body, '');$a$,
                  $b$declare b text := regexp_replace(coalesce(new.body, ''), 'for[- ]hire', ' ', 'gi'); -- bl_cmp_0663$b$);
  d := replace(d, $a$    if app_private.wa_apply_skip_reason(new.thread_id) is not null then return new; end if;$a$,
                  $b$    -- bl_cmp_0663: carrier/broker business (DOT or MC number, FMCSA, a brokerage) is not a job application
    if b ~* '(\m(us)?dot\s*(#|no\.?|number)?\s*:?\s*\d{5,}|\mmc\s*(#|no\.?|number)?\s*:?\s*-?\s*\d{5,}|fmcsa|freight broker|brokerage)' then return new; end if;
    if app_private.wa_apply_skip_reason(new.thread_id) is not null then return new; end if;$b$);
  if position('freight broker|brokerage' in d) = 0 or position('bl_cmp_0663' in d) = 0 then
    raise exception 'bl_cmp_0663: anchors not found in wa_apply_on_inbound';
  end if;
  execute d;
end $do$;
