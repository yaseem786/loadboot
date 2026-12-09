-- bl_pref_0641 (9 Dec 2026) — a carrier could not clear their cost per mile.
-- cc_set_dispatch_prefs kept the old value with coalesce(new, old), so emptying the box in Account → Dispatch →
-- "Rates & costs" (web and native) or in Settings → Profit engine saved nothing and the old number came back.
-- Now cost_per_mile follows the same rule as target_rpm / notes: it changes only when the payload carries the key,
-- and an empty value clears it. A caller that does not send the key leaves it untouched, as before.
-- Patched by anchor so the rest of the function stays exactly as deployed. No signature or ACL change.
do $$
declare d text; a text := $a$cost_per_mile=coalesce(nullif(p->>'cost_per_mile','')::numeric, app_private.carrier_dispatch_prefs.cost_per_mile),$a$;
begin
  d := pg_get_functiondef('public.cc_set_dispatch_prefs(jsonb)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor not found exactly once'; end if;
  execute replace(d, a, $r$cost_per_mile    = case when p ? 'cost_per_mile'    then nullif(p->>'cost_per_mile','')::numeric   else app_private.carrier_dispatch_prefs.cost_per_mile end,   -- bl_pref_0641$r$);
end $$;
