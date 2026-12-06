-- bl_comm_0629 — the per-email phone-push switch in CC -> Email catalog (handoff of 6 Dec 2026, after bl_comm_0628). STAGING 6 Dec 2026 (anon SECURITY DEFINER 35, unchanged); PROD 6 Dec 2026 with his yes (anon 36, names md5 unchanged; the three bodies md5-equal to staging).
--
-- bl_comm_0628 added email_catalog.push_enabled (default true): a key whose push is off never reaches the phone, as a
-- bell notice or as an email. Until now it could only be changed by SQL. This lets the owner flip it in the email's
-- detail panel, next to "Text message too":
--   1. cc_email_save takes 'push_enabled' in its patch (same comms-manager check as every other catalog field).
--   2. cc_email_catalog returns push_enabled and push_auto per row (the list shows "push off").
--   3. cc_email_detail returns push_auto: the key's own code sends its push (app_private.push_auto_skip), so the
--      switch does not govern it and the panel says so instead of showing a switch that does nothing.
-- Anchor patches of the live bodies: each refuses if its anchor is missing. No new function, no grant change:
-- the anon SECURITY DEFINER surface is unchanged.

do $patch$
declare d text; n text;
begin
  -- 1. cc_email_save
  d := pg_get_functiondef('public.cc_email_save(text,jsonb)'::regprocedure);
  if position('push_enabled' in d) = 0 then
    n := replace(d, E'    owner_note      = coalesce(p_patch->>''owner_note'', owner_note),\n',
                    E'    owner_note      = coalesce(p_patch->>''owner_note'', owner_note),\n'
                 || E'    push_enabled    = coalesce((p_patch->>''push_enabled'')::boolean, push_enabled), -- bl_comm_0629\n');
    if n = d then raise exception 'cc_email_save anchor not found - not patched'; end if;
    execute n;
  end if;

  -- 2. cc_email_catalog
  d := pg_get_functiondef('public.cc_email_catalog'::regproc);
  if position('push_enabled' in d) = 0 then
    n := replace(d, E'      ''sms_enabled'',coalesce(c.sms_enabled,false),\n',
                    E'      ''sms_enabled'',coalesce(c.sms_enabled,false),\n'
                 || E'      ''push_enabled'',coalesce(c.push_enabled,true),''push_auto'',app_private.push_auto_skip(c.key), -- bl_comm_0629\n');
    if n = d then raise exception 'cc_email_catalog anchor not found - not patched'; end if;
    execute n;
  end if;

  -- 3. cc_email_detail
  d := pg_get_functiondef('public.cc_email_detail(text)'::regprocedure);
  if position('push_auto' in d) = 0 then
    n := replace(d, E'  select to_jsonb(c) || jsonb_build_object(\n',
                    E'  select to_jsonb(c) || jsonb_build_object(''push_auto'', app_private.push_auto_skip(c.key), -- bl_comm_0629\n');
    if n = d then raise exception 'cc_email_detail anchor not found - not patched'; end if;
    execute n;
  end if;
end $patch$;
