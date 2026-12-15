-- bl_health_0718 · Carrier Health Policy v1 published (release day, 15 Dec 2026, owner's yes the same night).
-- notice_from = 15 Dec 2026 (the day carriers are told), effective_from = 14 Jan 2027 (+30 days; Terms Clause 18 notice).
-- Until effective_from the engine stays in preview (live = published AND effective_from <= today), so nothing counts yet.
-- Same dates as terms_module.HEALTH_NOTICE / HEALTH_EFFECTIVE and the policy page hero.
-- Also registers the notice email in the catalog (CLAUDE.md §6): health.policy_notice, account_critical, no unsub
-- (a change to the carrier's agreement must reach every carrier). Sent once per carrier via app_private.health_notify,
-- idempotency key health.policy_notice:v1:<org>.
-- Prod + staging. No new functions, so the anon SECURITY DEFINER list is unchanged.

update app_private.health_policy_version
   set status = 'published', notice_from = date '2026-12-15', effective_from = date '2027-01-14'
 where version = 1 and status in ('draft', 'published');

do $$ begin
  if not exists (select 1 from app_private.health_policy_version
                  where version = 1 and status = 'published' and effective_from = date '2027-01-14') then
    raise exception 'bl_health_0718: policy v1 not found or not publishable';
  end if;
end $$;

insert into app_private.email_catalog as c
  (key, name, purpose, class, audience_role, trigger_type, trigger_source, cadence, cap_note, stop_condition,
   preference_group, unsub_allowed, status, cc_deep_link, owner_note, sms_enabled, sms_text)
values
  ('health.policy_notice', 'Account Health: Carrier Health Policy notice (v1)',
   'One-time notice to every real carrier that the Carrier Health Policy v1 is published, when it takes effect (30 days), that the Terms now incorporate it, and that identity verification holds start now.',
   'T', 'carrier', 'manual', 'release script (bl_health_0718) via app_private.health_notify', 'once per policy version', 'one per carrier org per version',
   'n/a - one-time', 'account_critical', false, 'live', '#/account-health',
   'Created 15 Dec 2026 (bl_health_0718), Health engine release.', true,
   'LoadBoot: our Carrier Health Policy takes effect 14 Jan 2027. Until then nothing counts. Read it: https://loadboot.com/carrier-health-policy.html')
on conflict (key) do update set
  name = excluded.name, purpose = excluded.purpose, class = excluded.class, audience_role = excluded.audience_role,
  trigger_type = excluded.trigger_type, trigger_source = excluded.trigger_source, cadence = excluded.cadence,
  cap_note = excluded.cap_note, stop_condition = excluded.stop_condition, preference_group = excluded.preference_group,
  unsub_allowed = excluded.unsub_allowed, status = excluded.status, cc_deep_link = excluded.cc_deep_link,
  sms_enabled = excluded.sms_enabled, sms_text = excluded.sms_text, updated_at = now();
