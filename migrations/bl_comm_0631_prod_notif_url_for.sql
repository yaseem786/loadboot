-- bl_comm_0631 — prod: the missing app_private.notif_url_for, so email -> phone push (bl_comm_0628) works on prod.
-- STAGING: nothing to do (the function is there since bl_notif_0305, 29 Aug 2026). PROD 6 Dec 2026 with the owner's yes:
-- definition md5 equal to staging (7c08b3b3...) after the search_path line below, ACL null on both, anon SECURITY DEFINER
-- still 36 with names md5 equal to staging's 35 (retell_inbound aside).
--
-- Found 6 Dec 2026 (read-only checks on prod): bl_comm_0628 went live on prod at 15:39 UTC and patched sys_email to
-- call app_private.notif_url_for(p_template) for the push's url. That function was created by bl_notif_0305, which only
-- ever ran on STAGING. On prod the call fails, sys_email's own `exception when others then null` swallows it, and NO
-- email has turned into a push: after 15:39, 3 live sys_email sends went to people with a saved push device
-- (dispatcher.post.expired, carrier.availability.required, dispatcher.thread) and push_outbox's sequence stayed at 10.
-- Bell-notice pushes (tg_notification_push) do not use this function and are not affected.
--
-- Only this one function is brought over, byte-for-byte the body of bl_notif_0305 (staging md5 of the live definition
-- 7c08b3b3b22389bd1e60b6e688f1dd6a must equal prod's after this runs). The rest of bl_notif_0305 (tone defaults, nudge supersede trigger) changes how
-- prod's bell notices behave and is NOT part of this: that stays the owner's separate decision.
-- Not SECURITY DEFINER, not in public: the anon SECURITY DEFINER surface (36 on prod) cannot change.

create or replace function app_private.notif_url_for(p_key text) returns text language sql immutable as $$
select case
  when p_key ~* 'bounc|unsubscrib'                  then '/app/carrier/#account'
  when p_key ~* 'insurance|coi'                     then '/app/carrier/#documents/insurance'
  when p_key ~* 'authority|fmcsa|mcs150'            then '/app/carrier/#documents/authority'
  when p_key ~* 'w9|w-9'                            then '/app/carrier/#documents/w9'
  when p_key ~* 'agreement'                         then '/app/carrier/#documents/agreement'
  when p_key ~* 'posting'                           then '/app/carrier/#loads'
  when p_key ~* 'document|compliance|onboarding|packet' then '/app/carrier/#documents'
  when p_key ~* 'no_truck'                          then '/app/carrier/#fleet/add-truck'
  when p_key ~* 'fleet|truck|driver'                then '/app/carrier/#fleet'
  when p_key ~* 'offer|load|book|match'             then '/app/carrier/#loads'
  when p_key ~* 'trip|tracking|pod|detention|pickup|delivery|safety|emergency' then '/app/carrier/#trips'
  when p_key ~* 'pay|invoice|settle|payout|factoring|bank|fee|remit' then '/app/carrier/#finance'
  when p_key ~* 'visibility|profile'                then '/app/carrier/#profile'
  when p_key ~* 'health|violation|strike|rating|score' then '/app/carrier/#health'
  when p_key ~* 'reinstat'                          then '/app/carrier/#reinstate'
  when p_key ~* 'account|deletion'                  then '/app/carrier/#account'
  else '/app/carrier/#notifications' end;
$$;
-- these use the #tab/target deep links added to app/carrier/app.js on 29 Aug. An unknown target is
-- ignored by the portal, so the URLs are safe to store before that build ships.

-- Staging's copy also carries a pinned search_path (a later hardening sweep); same here so the two are identical.
alter function app_private.notif_url_for(text) set search_path to 'app_private', 'public', 'extensions', 'pg_temp';

-- ACL left as on staging (default, proacl null): a pure immutable lookup, and staging's own trigger calls it as the caller.
