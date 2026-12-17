-- bl_sp_0669 — Call Support Portal: what Riley already heard, shown while the caller waits for a person.
-- When Riley asks for a person (request_human), the request can carry a handoff: why they called, who they say they
-- are, MC/DOT, equipment, a short summary and the transcript so far (Retell sends the transcript with every custom-function call).
-- It is stored on the call as `handoff` and shown on the Waiting with Riley card and the ringing screen.
-- Phone numbers are never stored in it: anything that looks like one is replaced before it is saved.
-- Database side only. Riley sending it (the request_human fields in Retell, and sp-riley passing them on) is a
-- separate step that is not part of this migration.
alter table app_private.sp_calls add column if not exists handoff jsonb;

create or replace function app_private.sp_mask_numbers(t text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select regexp_replace(
           regexp_replace(t, '(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}', '[number hidden]', 'g'),
           '\d{10,}', '[number hidden]', 'g');
$$;
revoke all on function app_private.sp_mask_numbers(text) from public, anon;

-- keeps only the fields the portal shows, as short plain text, numbers hidden
create or replace function app_private.sp_handoff_clean(p jsonb) returns jsonb
language sql immutable set search_path to 'app_private', 'pg_catalog' as $$
  select case when p is null or jsonb_typeof(p) <> 'object' then null else nullif(jsonb_strip_nulls(jsonb_build_object(
    'reason',      left(app_private.sp_mask_numbers(nullif(btrim(p->>'reason'), '')), 160),
    'caller_name', left(app_private.sp_mask_numbers(nullif(btrim(p->>'caller_name'), '')), 80),
    'company',     left(app_private.sp_mask_numbers(nullif(btrim(p->>'company'), '')), 120),
    'mc',          left(nullif(regexp_replace(coalesce(p->>'mc', ''), '\D', '', 'g'), ''), 8),
    'dot',         left(nullif(regexp_replace(coalesce(p->>'dot', ''), '\D', '', 'g'), ''), 8),
    'equipment',   left(app_private.sp_mask_numbers(nullif(btrim(p->>'equipment'), '')), 60),
    'summary',     left(app_private.sp_mask_numbers(nullif(btrim(p->>'summary'), '')), 600),
    'transcript',  right(app_private.sp_mask_numbers(nullif(btrim(p->>'transcript'), '')), 6000),
    'at',          to_jsonb(now()))), '{}'::jsonb) end;
$$;
revoke all on function app_private.sp_handoff_clean(jsonb) from public, anon;

-- the queue and every call the portal reads carry it
create or replace function app_private.sp_queue_json() returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'caller', c.caller - 'e164', 'wants_human_at', c.wants_human_at,
                    'queue_state', c.queue_state, 'agent', case when c.agent_user_id is not null then app_private.sp_staff_name(c.agent_user_id) end,
                    'is_test', c.is_test, 'handoff', c.handoff) order by c.wants_human_at), '[]'::jsonb)
    from app_private.sp_calls c where c.queue_state in ('waiting','offered','taking');
$$;

do $$
declare r record; s text; n int;
begin
  for r in
    select * from (values
      ('app_private.sp_call_json(app_private.sp_calls,boolean,boolean)',
       $a$'wants_human_at', c.wants_human_at)$a$, $b$'wants_human_at', c.wants_human_at, 'handoff', c.handoff)$b$),
      ('public.sp_human_request(jsonb)',
       $a$callback_status = coalesce(callback_status, 'open'), updated_at = now() where id = c.id returning * into c;$a$,
       $b$callback_status = coalesce(callback_status, 'open'), handoff = coalesce(app_private.sp_handoff_clean(p->'handoff'), handoff), updated_at = now() where id = c.id returning * into c;$b$)
    ) as t(fn, old_s, new_s)
  loop
    s := pg_get_functiondef(r.fn::regprocedure);
    if position(r.new_s in s) > 0 then continue; end if;
    n := (length(s) - length(replace(s, r.old_s, ''))) / length(r.old_s);
    if n <> 1 then raise exception 'bl_sp_0669: anchor found % times in %', n, r.fn; end if;
    execute replace(s, r.old_s, r.new_s);
  end loop;
end $$;
