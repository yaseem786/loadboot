-- bl_lc_0644 — live chat housekeeping also closes stale human-mode chats nobody answered (10 Dec 2026).
--
-- The 10 Dec audit found 57 open human-mode chats with no staff reply, the oldest from August. lc_housekeep only
-- closed bot-mode chats (72 h quiet), so a chat that was handed to a human and never answered stayed open for ever,
-- and the unanswered alert stops after 7 days. 48 of them were closed by hand on 10 Dec (owner decision).
--
-- Rule added here: a chat that is open, in human mode, has NEVER had a staff reply (first_staff_reply_at is null)
-- and has had no message at all for 14 days is closed the same way the bot-mode rule closes a chat: a plain status
-- change with closed_by = 'auto'. Nothing is sent to the visitor (no message, no email, no transcript).
-- A chat a staff member has answered is never touched by this rule: that conversation is the staff member's to close.
--
-- Everything else in the function is unchanged. ACL is unchanged by CREATE OR REPLACE (app_private, not anon-callable).

create or replace function app_private.lc_housekeep()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
declare v_closed int; v_unanswered int; v_jobs int;
begin
  update app_private.lc_conversations set status = 'closed', closed_at = now(), closed_by = 'auto'
    where status = 'open' and mode = 'bot' and last_msg_at < now() - interval '72 hours';
  get diagnostics v_closed = row_count;
  -- bl_lc_0644: human-mode chats nobody ever answered, quiet for 14 days.
  update app_private.lc_conversations set status = 'closed', closed_at = now(), closed_by = 'auto'
    where status = 'open' and mode = 'human' and first_staff_reply_at is null
      and last_msg_at < now() - interval '14 days';
  get diagnostics v_unanswered = row_count;
  delete from app_private.lc_misses where resolved and last_seen < now() - interval '30 days';
  delete from app_private.lc_brain_jobs where created_at < now() - interval '14 days';
  get diagnostics v_jobs = row_count;
  return jsonb_build_object('closed', v_closed, 'closed_unanswered', v_unanswered, 'brain_jobs_pruned', v_jobs);
end $function$;
