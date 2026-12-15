-- bl_health_0717: back-solicitation rule ON, but only for carriers bound by the non-circumvention clause.
-- Owner decision 15 Dec 2026 ("suggest implement karo"). The v1 row was OFF "until the carrier agreement has a
-- non-circumvention clause" (bl_health_0702). The Dispatch Service Agreement has had one since 8 Jul 2026
-- (app/carrier/dispatch-agreement.js clause 13, commit ef09c4aa): no bypassing brokers/shippers/facilities first
-- introduced by LoadBoot, during the term and 180 days after.
-- Prod check 15 Dec 2026 (read-only counts): 59 carriers e-signed; 1 signed only before 9 Jul (a demo org);
-- 1 real carrier has an UPLOADED agreement (text unknown) and no e-signature. So the rule may be filed only on a
-- carrier with an e-signature dated 9 Jul 2026 or later; everyone else is refused with the reason.
-- Policy v1 is still 'draft' -> nothing counts until it is published.

create or replace function app_private.carrier_has_noncircumvention(p_org uuid)
returns boolean language sql stable security definer set search_path = app_private, public as $$
  -- the e-signed DSA has carried clause 13 (non-circumvention) since 2026-07-09 (deployed 8 Jul)
  select exists (select 1 from app_private.dispatch_agreement_signatures
                  where carrier_id = p_org and signed_at >= timestamptz '2026-07-09 00:00:00+00');
$$;
revoke execute on function app_private.carrier_has_noncircumvention(uuid) from public, anon, authenticated;

update app_private.health_policy
   set active = true,
       description = 'Soliciting a LoadBoot-direct shipper to book you outside LoadBoot (Dispatch Service Agreement, Section 13: during the agreement and 180 days after).'
 where version = 1 and key = 'back_solicitation';

-- guard in the one place an item is filed by hand
create or replace function pg_temp.lb_patch(p regprocedure, anchor text, repl text, marker text) returns text
language plpgsql as $f$
declare d text := pg_get_functiondef(p); n int;
begin
  if position(marker in d) > 0 then return 'skip'; end if;
  n := (length(d) - length(replace(d, anchor, ''))) / length(anchor);
  if n <> 1 then raise exception 'anchor found % times in %', n, p; end if;
  execute replace(d, anchor, repl); return 'ok';
end $f$;

select pg_temp.lb_patch('public.cc_health_issue(uuid,text,uuid,text,jsonb)'::regprocedure,
  '  if pol.severity = ''hold'' then raise exception ''Holds are not issued by hand',
  '  -- bl_health_0717: back-solicitation only where the signed DSA has the non-circumvention clause
  if p_policy_key = ''back_solicitation'' and not app_private.carrier_has_noncircumvention(p_org) then
    raise exception ''This carrier has not e-signed the Dispatch Service Agreement version with the non-circumvention clause (Section 13, from 9 Jul 2026). This rule cannot be filed; raise it with the owner.'' using errcode = ''22023''; end if;
  if pol.severity = ''hold'' then raise exception ''Holds are not issued by hand',
  'bl_health_0717');
