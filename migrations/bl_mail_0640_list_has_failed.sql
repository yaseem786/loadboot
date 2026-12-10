-- bl_mail_0640 — CC Mailbox list: a conversation holding an undelivered message (bl_mail_0639 sets
-- mail_messages.status = 'failed') says so in the list row ("Not delivered"), not only inside the opened thread.
-- cc_mail_list gains 'has_failed' next to 'has_draft'. Patched by anchor (CLAUDE.md §3); skipped when already applied.
-- ROLLBACK: remove the 'has_failed' line from public.cc_mail_list.
do $$
declare d text;
  a text := $a$'has_draft', exists (select 1 from app_private.mail_messages d where d.thread_key = p.thread_key and d.status = 'draft'),$a$;
begin
  d := pg_get_functiondef('public.cc_mail_list(integer,text,text,timestamptz,text,text,text)'::regprocedure);
  if position('has_failed' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bl_mail_0640: anchor not found once'; end if;
  execute replace(d, a, a || $b$
              'has_failed', exists (select 1 from app_private.mail_messages d where d.thread_key = p.thread_key and d.status = 'failed'),$b$);
end $$;
