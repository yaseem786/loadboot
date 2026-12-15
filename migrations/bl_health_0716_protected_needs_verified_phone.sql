-- bl_health_0716 · Carrier Account Health engine, Phase 6 follow-up (owner 15 Dec 2026: "dekh lo jo suggest karty ho").
--
-- LoadBoot Protected now also needs a VERIFIED phone number (the report's "verified emergency contact", Amazon AHA).
-- No new verification flow: it reuses the existing owner-phone check (bl_onb_0490, live on prod and staging):
-- app_private.carrier_phone_verified(org) = the owner phone on file equals the phone verified by the voice-code call.
-- Why: Protected promises "a person calls you first" - that only works on a number that reaches the carrier. A changed
-- number is no longer verified, so a hijacker who swaps the phone also loses the protection.
--
-- 1. health_compute: the `protected` badge needs carrier_phone_verified(org).
-- 2. health_rewards: protected.phone_verified + phone_on_file (masked).
-- 3. cc_health_queue: the "call first" row names the number to call.
-- 4. Catalog purpose of health.protected_earned / _lost mentions the phone. Emails: earned text mentions the verified number.
-- No new public function; anon SECURITY DEFINER list unchanged. Prod order: after bl_health_0715.

create or replace function pg_temp.lb_patch(p_fn regprocedure, p_anchor text, p_new text, p_marker text, p_tag text)
returns void language plpgsql as $h$
declare d text; k int;
begin
  d := pg_get_functiondef(p_fn);
  if position(p_marker in d) > 0 then raise notice 'bl_health_0716: % already applied', p_tag; return; end if;
  k := (length(d) - length(replace(d, p_anchor, ''))) / length(p_anchor);
  if k <> 1 then raise exception 'bl_health_0716: % anchor found % times in %', p_tag, k, p_fn; end if;
  execute replace(d, p_anchor, p_new);
end $h$;

update app_private.health_policy_version
   set settings = jsonb_set(settings, '{rewards,protected}', coalesce(settings->'rewards'->'protected', '{}'::jsonb) || '{"verified_phone":true}'::jsonb)
 where version = 1;

-- 1 · the badge
select pg_temp.lb_patch('app_private.health_compute(uuid)'::regprocedure,
  $a$  if v_open_hi = 0 and not v_critical and (select count(*) from app_private.health_rating_history h where h.org_id = p_org$a$,
  $a$  if v_open_hi = 0 and not v_critical
     and (app_private.carrier_phone_verified(p_org) or not coalesce((s->'rewards'->'protected'->>'verified_phone')::boolean, true)) -- bl_health_0716
     and (select count(*) from app_private.health_rating_history h where h.org_id = p_org$a$,
  'bl_health_0716', 'health_compute protected phone');

-- 2 · progress
select pg_temp.lb_patch('app_private.health_rewards(uuid)'::regprocedure,
  $a$      'open_high_items', v_hi,$a$,
  $a$      'open_high_items', v_hi, -- bl_health_0716
      'phone_verified', coalesce(app_private.carrier_phone_verified(p_org), false),
      'phone_on_file', case when length(regexp_replace(coalesce(app_private.carrier_owner_phone(p_org), ''), '\D', '', 'g')) >= 10
                            then '***-' || right(regexp_replace(app_private.carrier_owner_phone(p_org), '\D', '', 'g'), 4) end,$a$,
  'bl_health_0716', 'health_rewards phone');

-- 3 · the number to call, on the staff row
select pg_temp.lb_patch('public.cc_health_queue(uuid)'::regprocedure,
  $a$Call them, log the call here, then wait 72 hours before any step.$a$,
  $a$Call ' || coalesce(app_private.carrier_owner_phone(h.org_id), 'the verified number') || ', log the call here, then wait 72 hours before any step.$a$,
  'carrier_owner_phone(h.org_id)', 'cc_health_queue phone');

select pg_temp.lb_patch('app_private.health_reward_changed()'::regprocedure,
  $a$'Your rating stayed at 400 or more for 90 days with no open High or Critical items.'$a$,
  $a$'Your rating stayed at 400 or more for 90 days, with no open High or Critical items and a verified phone number.'$a$,
  'and a verified phone number', 'reward email earned');
select pg_temp.lb_patch('app_private.health_reward_changed()'::regprocedure,
  $a$'Your rating went below 400 for more than 10 of the last 90 days, or a High or Critical item opened.'$a$,
  $a$'Your rating went below 400 for more than 10 of the last 90 days, a High or Critical item opened, or your phone number changed and is not verified yet.'$a$,
  'is not verified yet', 'reward email lost');

update app_private.email_catalog set purpose = '90 days at 400+, no open High/Critical items, verified owner phone: a staff call and 72 hours before any step.'
 where key = 'health.protected_earned';
update app_private.email_catalog set purpose = 'The carrier no longer qualifies for Protected (rating, a High/Critical item, or the phone is no longer verified); steps follow the normal notice again.'
 where key = 'health.protected_lost';
