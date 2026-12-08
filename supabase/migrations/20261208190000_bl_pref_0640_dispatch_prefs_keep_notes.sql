-- bl_pref_0640 (8 Dec 2026) — saving dispatch preferences wiped the carrier's dispatcher notes.
-- cc_set_dispatch_prefs wrote notes=excluded.notes on every save, so a caller that does not send "notes" (the Account →
-- Dispatch form on web and native, and the onboarding save) set it to NULL. Now notes changes only when the payload
-- carries the key, the same rule target_rpm / home_time / haul_types already follow. Sending notes (a value, '' or null)
-- still writes it. Patched by anchor so the rest of the function stays exactly as deployed. No signature or ACL change.
do $$
declare d text; a text := $a$max_deadhead_miles=excluded.max_deadhead_miles, notes=excluded.notes,$a$;
begin
  d := pg_get_functiondef('public.cc_set_dispatch_prefs(jsonb)'::regprocedure);
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor not found exactly once'; end if;
  execute replace(d, a, $r$max_deadhead_miles=excluded.max_deadhead_miles,
    notes            = case when p ? 'notes'            then excluded.notes else app_private.carrier_dispatch_prefs.notes end,   -- bl_pref_0640$r$);
end $$;
