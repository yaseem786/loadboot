-- bl_mail_0722: the "Mailbox problem" alarm stops crying wolf.
--
-- 17 Dec 2026 21:54:55 UTC: the mail server reset ONE connection for dispatch@ (read ECONNRESET). dmail_sync_done sets
-- status='error' on the first miss, mailbox_health_check ran 5 seconds later and raised an urgent "[!] Mailbox problem"
-- with "check the password". The next minute's sync succeeded. Same shape on 14 Dec (three boxes, 1-2 misses each,
-- recovered alone), and that incident task is still open because nothing ever closes it.
--
-- 1. A mailbox in 'error' counts as a problem only after 3 misses in a row (sync runs every minute, so 3 minutes).
--    A mailbox that never recovers is still caught: fail_count keeps climbing. A sync that stops running at all is
--    still caught by the separate "no successful sync for 10 minutes" rule, untouched here.
-- 2. When a run finds no problem at all, the open ops.mailbox_health incident task is closed with a note.
--
-- No new function, no grant change: the anon-executable surface is untouched.

create function pg_temp.bl0722_patch(d text, a text, b text) returns text language plpgsql as $fn$
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'bl_mail_0722: anchor not found exactly once: %', left(a, 80);
  end if;
  return replace(d, a, b);
end $fn$;

do $$
declare d text;
begin
  d := pg_get_functiondef('app_private.mailbox_health_check()'::regprocedure);
  d := pg_temp.bl0722_patch(d,
    $a$   where a.parent_id is null and a.status = 'error';$a$,
    $b$   where a.parent_id is null and a.status = 'error' and a.fail_count >= 3;$b$);
  d := pg_temp.bl0722_patch(d,
    $a$  if v_n = 0 then
    return jsonb_build_object('ok', true, 'problems', 0, 'alerted', false);$a$,
    $b$  if v_n = 0 then
    begin
      update app_private.automation_tasks t
         set status = 'done', completed_at = now(),
             description = coalesce(t.description, '') || E'\n\nRecovered on its own. Closed automatically '
               || to_char(now() at time zone 'utc', 'DD Mon HH24:MI "UTC"') || ' (no mailbox problem left).'
       where t.source_rule = 'ops.mailbox_health' and t.status = 'open';
    exception when others then null; end;
    return jsonb_build_object('ok', true, 'problems', 0, 'alerted', false);$b$);
  execute d;
end $$;

revoke all on function app_private.mailbox_health_check() from public, anon, authenticated;
