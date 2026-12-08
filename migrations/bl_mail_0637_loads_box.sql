-- bl_mail_0637 — CC "Loads" box shows loads@loadboot.com mail again (emails only; the load parser is separate).
-- The Resend-webhook route into this box went quiet on 30 Sep 2026. loads@ has its own IMAP mailbox, so it now
-- reaches the CC Mailbox the same way hello@/dispatch@/billing@ do: dmail sync -> mail_imap_candidates ->
-- mail_reconcile_imap. Nothing arrives until the owner saves the right loads@ password in CC -> Dispatcher mail
-- (the account is 'unverified' and the sync skips it until "Test connection" passes).
-- Patch by anchor (CLAUDE.md §3): the address list appears exactly twice in mail_imap_candidates.
do $$
declare d text; a text := $a$'billing@loadboot.com', 'yaseen@loadboot.com')$a$;
        b text := $b$'billing@loadboot.com', 'yaseen@loadboot.com', 'loads@loadboot.com')$b$;
begin
  d := pg_get_functiondef('app_private.mail_imap_candidates(timestamptz)'::regprocedure);
  if position('loads@loadboot.com' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 2 then raise exception 'bl_mail_0637: anchor not found twice'; end if;
  execute replace(d, a, b);
end $$;
