-- bl_mail_0636 — mailbox sync: atomic claim, no overlapping runs, back-off for a mailbox that keeps failing.
-- Why (audit 7 Dec 2026): the minutely cron synced every hub mailbox one after another in ONE edge call with no
-- overall time limit. A hung IMAP server held the call until the 150 s gateway limit (504), the next minute's run
-- started on top of it, and mail showed up 20-50 min late (26 Nov, 1 Dec, 3 Dec). Two mailboxes with a dead
-- password were also retried every minute for 26 days (~2,900 failed logins a day against the mail host).
--   • dmail_sync_claim(): hands out each due hub mailbox to exactly one run (sync_claimed_at, 100 s lease).
--   • fail_count: after 5 failures in a row the mailbox is retried at 2, 4, 8 ... up to 60 minutes, not every minute.
--   • dmail_sync_done(): releases the lease and keeps fail_count.
-- The edge function (dmail v2) syncs the claimed mailboxes in parallel, each under its own time budget.

alter table app_private.dmail_accounts
  add column if not exists sync_claimed_at timestamptz,
  add column if not exists fail_count integer not null default 0;

create or replace function public.dmail_sync_claim()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public', 'vault'
as $function$
declare v jsonb;
begin
  if not coalesce((select enabled from dmail_config where id = 1), false) then return '[]'::jsonb; end if;
  with due as (
    select a.id from dmail_accounts a
    where a.parent_id is null and a.status in ('active', 'error')
      and (a.last_sync_at is null or a.last_sync_at < now() - interval '20 seconds')
      and (a.sync_claimed_at is null or a.sync_claimed_at < now() - interval '100 seconds')
      and (a.fail_count < 5 or a.last_sync_at is null
           or a.last_sync_at < now() - least(make_interval(mins => (power(2, least(a.fail_count - 4, 6)))::int), interval '60 minutes'))
    for update skip locked
  ), c as (
    update dmail_accounts a set sync_claimed_at = now() from due where a.id = due.id returning a.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'hub_id', a.id, 'is_alias', false,
      'address', a.address, 'display_name', a.display_name, 'username', a.username,
      'password', s.decrypted_secret, 'imap_host', a.imap_host, 'imap_port', a.imap_port,
      'smtp_host', a.smtp_host, 'smtp_port', a.smtp_port,
      'folders', a.folders, 'status', a.status, 'signature_html', a.signature_html)), '[]'::jsonb)
    into v
  from c join dmail_accounts a on a.id = c.id join vault.decrypted_secrets s on s.id = a.secret_id;
  return v;
end $function$;

revoke execute on function public.dmail_sync_claim() from public, anon, authenticated;
grant execute on function public.dmail_sync_claim() to service_role;

create or replace function public.dmail_sync_done(p_account uuid, p_folders jsonb, p_error text)
 returns void
 language sql
 security definer
 set search_path to 'app_private', 'public'
as $function$
  update dmail_accounts set folders = coalesce(p_folders, folders), last_sync_at = now(),
    last_ok_at = case when p_error is null then now() else last_ok_at end, last_error = left(p_error, 500),
    status = case when status = 'paused' then 'paused' when p_error is null then 'active' when status = 'unverified' then 'unverified' else 'error' end,
    sync_claimed_at = null,
    fail_count = case when p_error is null then 0 else fail_count + 1 end,
    updated_at = now() where id = p_account;
$function$;
