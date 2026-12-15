-- bl_cmp_0665 — who sees which carrier details in the broker/shipper carrier directory (14 Dec 2026, owner request).
-- Runs after bl_cmp_0663. Until now any logged-in broker or shipper, at any onboarding step, saw every carrier's
-- name, DOT, MC and logo (a broker who signed up the same day saw Warren's Courier).
--   Full view: accounts the posting gate already allows. Brokers: broker_can_post().ok, or a tier that passed
--     screening with the Master Broker Agreement accepted (an account only stopped by its open-posting LIMIT still
--     sees everything). Shippers: shipper_can_post().ok. Demo partner orgs: full view (demo data only).
--   Masked view: everyone else still sees the cards (lanes, home base, equipment, fleet, ratings) but name becomes
--     "LoadBoot carrier #XXXX", and dot, mc and logo_path are null. Each card carries masked = true and
--     post_block_reason, the same text the posting gate shows, so the portal can say what to finish.
--   The fallback path (used only if the main query errors) returns nothing to masked accounts.
-- If the gate itself errors, the view fails closed (masked). Posting is still enforced by assert_*_can_post.
-- Anchor patch on the live definition; raises if an anchor is missing; idempotent via the bl_cmp_0665 marker.
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.cc_partner_carrier_directory'::regproc);
  if position('bl_cmp_0665' in d) > 0 then return; end if;
  if position('bl_cmp_0663' in d) = 0 then raise exception 'bl_cmp_0665: apply bl_cmp_0663 first'; end if;

  a := 'declare v_org uuid; res jsonb;';
  b := 'declare v_org uuid; res jsonb; v_full boolean := false; v_reason text; v_pkind text; v_pdemo boolean; -- bl_cmp_0665
';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0665: anchor 1 missing'; end if;
  d := replace(d, a, b);

  a := $a$  if v_org is null then raise exception 'not a partner account' using errcode='42501'; end if;
$a$;
  b := $b$  if v_org is null then raise exception 'not a partner account' using errcode='42501'; end if;
  -- bl_cmp_0665: full carrier details only for accounts the posting gate allows.
  select o.kind::text, coalesce(o.is_demo, false) into v_pkind, v_pdemo from public.organizations o where o.id = v_org;
  begin
    if v_pdemo then
      v_full := true;
    elsif v_pkind = 'broker' then
      select (g.ok or (g.tier not in ('hold','authority_fail','authority_stale','unclaimed','agent_pending','new') and coalesce(g.agreement_ok, false))),
             g.reason
        into v_full, v_reason from app_private.broker_can_post(v_org) g;
    else
      select g.ok, g.reason into v_full, v_reason from app_private.shipper_can_post(v_org) g;
    end if;
  exception when others then v_full := false; v_reason := null;
  end;
  v_full := coalesce(v_full, false);
  v_reason := coalesce(v_reason, 'Finish verifying your account to post loads and see carrier names.');
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0665: anchor 2 missing'; end if;
  d := replace(d, a, b);

  a := $a$    return coalesce(res, '[]'::jsonb);
$a$;
  b := $b$    -- bl_cmp_0665: masked view, no name, DOT, MC or logo that would let the account reach the carrier off-platform.
    if not v_full and res is not null then
      select jsonb_agg(e || jsonb_build_object(
               'name', 'LoadBoot carrier #' || upper(substr(md5(e->>'id'), 1, 4)),
               'dot', null, 'mc', null, 'logo_path', null,
               'masked', true, 'post_block_reason', v_reason) order by n)
        into res from jsonb_array_elements(res) with ordinality as t(e, n);
    end if;
    return coalesce(res, '[]'::jsonb);
$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0665: anchor 3 missing'; end if;
  d := replace(d, a, b);

  a := $a$  exception when others then
    return coalesce(($a$;
  b := $b$  exception when others then
    if not v_full then return '[]'::jsonb; end if; -- bl_cmp_0665
    return coalesce(($b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_cmp_0665: anchor 4 missing'; end if;
  d := replace(d, a, b);
  execute d;
end $do$;
