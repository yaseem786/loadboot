-- bl_sp_0668 — Call Support Portal: My day "Waiting with Riley" card.
-- sp_bootstrap's config gains 'queue_wait_secs' (set in the Command Center, bl_sp_0665): how long a caller waits for a
-- person before Riley offers them a call back. The portal counts down to it on each waiting caller. Nothing else changes;
-- patched in place on the live definition, so grants stay as they are.
do $$
declare v_def text; v_anchor text := '''config'', jsonb_build_object(''enabled'', cfg.enabled,';
begin
  select pg_get_functiondef('public.sp_bootstrap()'::regprocedure) into v_def;
  if position('''queue_wait_secs''' in v_def) > 0 then return; end if;
  if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
    raise exception 'bl_sp_0668: anchor not found exactly once in sp_bootstrap';
  end if;
  execute replace(v_def, v_anchor, v_anchor || ' ''queue_wait_secs'', cfg.queue_wait_secs,');
end $$;
