-- bl_acct_0662 — account.deletion_completed: the last email an account holder gets when staff press
-- "Complete deletion" on the CC Deletion desk (#/deletions). Until now completion sent nothing (requests #14, #15).
-- 1. Catalog row (CLAUDE.md §6): class T, account_critical, unsub not allowed (essential — it confirms an action
--    on their own account). Sender resolves to 'support' (email_sender_for).
-- 2. app_private.account_deletion_completed_email(request, first name, erased summary): premium body via
--    app_private.email_kit (§10), shell added by delivery-worker. Idempotency deletioncompleted:<request>.
-- 3. public.cc_account_deletion_process: anchor-patched (live def md5 c44d403e… identical on staging and prod on
--    14 Dec 2026). First name is read before step 1 erases it; the email is queued LAST, after the login, devices
--    and notifications are gone, so email_identify finds no user (no push) and nothing else is re-created.
--    It is inside the same transaction: if completion rolls back, no email. A failure of the email itself never
--    blocks the erasure (exception swallowed).
--    The 'unsubscribed' suppression written by completion does not block it: email_gate step 1 skips reason
--    'unsubscribed' and account_critical returns 'essential' before any marketing check. A hard suppression
--    (bounce/complaint/manual) still blocks it — correct.
-- Anon-executable SECURITY DEFINER surface in public: UNCHANGED (new function is app_private; asserted at the end).

insert into app_private.email_catalog
  (key, name, purpose, class, audience_role, trigger_type, trigger_source, cadence, cap_note, stop_condition,
   preference_group, unsub_allowed, cc_deep_link, status, send_mode, discovered_in)
values
  ('account.deletion_completed', 'Deletion completed — account closed',
   'The final email to an account holder when staff complete their deletion request: account closed, sign-in and personal details erased, what U.S. law makes LoadBoot keep (money records 7 years, qualification records 3 years after the last load) and that they are welcome back any time.',
   'T', 'any', 'event',
   'public.cc_account_deletion_process (action complete) → app_private.account_deletion_completed_email',
   'once per request', 'once (idempotency deletioncompleted:<request>)', 'n/a — fires once',
   'account_critical', false, '#/deletions', 'live', 'live', array['code'])
on conflict (key) do nothing;

create or replace function app_private.account_deletion_completed_email(p_request bigint, p_first text, p_erased jsonb)
returns boolean
language plpgsql
security definer
set search_path to 'app_private, public'
as $$
declare
  r app_private.account_deletion_requests; v_to text; v_first text; v_held int; v_html text; v_text text;
  v_subj constant text := 'Your LoadBoot account has been deleted';
begin
  select * into r from app_private.account_deletion_requests where id = p_request;
  v_to := lower(btrim(coalesce(r.email, '')));
  if r.id is null or v_to = '' or v_to like '%@deleted.invalid' then return false; end if;
  v_first := nullif(split_part(btrim(coalesce(p_first, '')), ' ', 1), '');
  v_held := coalesce((p_erased->>'files_held')::int, 0);

  v_html := app_private.email_kit(jsonb_build_object(
    'eyebrow', jsonb_build_object('text', 'Account deleted', 'tone', 'success'),
    'title', 'Your LoadBoot account has been deleted',
    'intro_html', 'Hi ' || app_private.h_esc(coalesce(v_first, 'there')) || ' — we have finished your deletion request. '
                  || 'Your LoadBoot account is closed and your personal details have been erased from our systems.',
    'facts', jsonb_build_array(
      jsonb_build_object('k', 'Request', 'v', '#' || r.id),
      jsonb_build_object('k', 'Requested', 'v', to_char(r.requested_at at time zone 'America/Chicago', 'Mon FMDD, YYYY')),
      jsonb_build_object('k', 'Completed', 'v', to_char(now() at time zone 'America/Chicago', 'Mon FMDD, YYYY')),
      jsonb_build_object('k', 'Sign-in', 'v', 'Closed on every device'),
      jsonb_build_object('k', 'Contact and bank details', 'v', 'Erased'),
      jsonb_build_object('k', 'Marketing emails', 'v', 'Stopped')),
    'card', jsonb_build_object('tone', 'info', 'title', 'What we keep, and only because the law requires it',
      'items', jsonb_build_array(
        'Load paperwork and invoices for loads that were paid through LoadBoot: kept 7 years.',
        'Carrier qualification records (insurance, authority, signed agreements) if you hauled with us: kept 3 years after your last load.',
        'These records are locked, used for nothing else, and deleted automatically when that time ends.')),
    'step', jsonb_build_object('label', 'Any time', 'title', 'You are welcome back any time',
      'text', 'If you ever want to work with LoadBoot again, you can open a new account in a few minutes — even with the same email. We would be glad to have you back.'),
    'cta', jsonb_build_object('label', 'Start a new account', 'url', 'https://loadboot.com/app/signup.html'),
    'note', 'Did not ask for this? Reply to this email right away and our team will look into it.'
            || case when v_held > 0 then ' ' || v_held || ' file(s) are on legal hold under the rules above.' else '' end,
    'signoff', 'LoadBoot Support'));

  v_text := 'Hi ' || coalesce(v_first, 'there') || E',\n\n'
         || 'We have finished your deletion request (#' || r.id || E'). Your LoadBoot account is closed: sign-in is closed on every device, and your contact and bank details are erased. Marketing emails are stopped.\n\n'
         || E'What we keep, only because U.S. law requires it:\n'
         || E'- Load paperwork and invoices for loads paid through LoadBoot: 7 years.\n'
         || E'- Carrier qualification records (insurance, authority, signed agreements) if you hauled with us: 3 years after your last load.\n'
         || E'They are locked, used for nothing else, and deleted automatically when that time ends.\n\n'
         || E'You are welcome back any time. You can open a new account in a few minutes, even with the same email: https://loadboot.com/app/signup.html\n\n'
         || E'Did not ask for this? Reply to this email right away and our team will look into it.\n\n'
         || E'Thanks,\nLoadBoot Support';

  perform app_private.sys_email(v_to, 'account.deletion_completed', v_subj, v_html, v_text, 'deletioncompleted:' || r.id);
  return true;
end $$;

revoke all on function app_private.account_deletion_completed_email(bigint, text, jsonb) from public, anon, authenticated;

-- 3. patch the desk's complete path (anchors; any missing anchor aborts)
do $mig$
declare d text; a1 text; a2 text; a3 text;
begin
  d := pg_get_functiondef('public.cc_account_deletion_process(bigint,text,text)'::regprocedure);
  if position('account_deletion_completed_email' in d) > 0 then raise notice 'already patched'; return; end if;
  a1 := 'declare r app_private.account_deletion_requests; v_done jsonb := ''{}''::jsonb; n int;';
  a2 := '  -- 1) contact details';
  a3 := E'  update app_private.account_deletion_requests\n     set status=''completed''';
  if position(a1 in d) = 0 or position(a2 in d) = 0 or position(a3 in d) = 0 then
    raise exception 'bl_acct_0662: anchor missing in cc_account_deletion_process';
  end if;
  d := replace(d, a1, a1 || ' v_first text;');
  d := replace(d, a2, E'  -- bl_acct_0662: first name for the completion email, read before it is erased\n'
                    || E'  select nullif(btrim(contact_name), '''') into v_first from public.profiles where id = r.user_id;\n\n' || a2);
  d := replace(d, a3, E'  -- bl_acct_0662: final confirmation email (account_critical). Queued last, inside this transaction;\n'
                    || E'  -- never blocks the erasure.\n'
                    || E'  begin perform app_private.account_deletion_completed_email(p_id, v_first, v_done); exception when others then null; end;\n\n' || a3);
  execute d;
end $mig$;

-- anon surface unchanged: the new function is not in public and not anon-executable
do $$ begin
  if has_function_privilege('anon', 'app_private.account_deletion_completed_email(bigint,text,jsonb)', 'execute') then
    raise exception 'bl_acct_0662: anon can execute the new function';
  end if;
end $$;
