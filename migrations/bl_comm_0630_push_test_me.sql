-- bl_comm_0630 — "Send me a test" for the native app's Auto-start card (handoff of 6 Dec 2026, after bl_comm_0629).
-- STAGING 6 Dec 2026. PROD 7 Dec 2026 (owner: "prod pe rollout kar do").
--
-- Phones like the itel A60s (HiOS) deliver no push to a swiped-away app until LoadBoot's Auto-start is ON (itel test,
-- staging push_outbox 24-26). The dashboard card (mobile/src/screens/dash/autostart.tsx) opens that setting and then lets
-- the person check it: they tap "Send me a test", swipe LoadBoot away, and the push should arrive with the app closed.
--
-- public.cc_push_test_me(p_delay_s) queues ONE push to the caller's own devices (auth.uid(), never anyone else):
--   * delay 0-90 s (default 30) so there is time to close the app. No worker change: svc_push_claim only takes a row
--     whose last_try_at is older than 2 minutes, so the row is written with last_try_at = now() - 2 min + delay and the
--     every-minute push-outbox-sweep cron sends it once that passes (attempts stays 0, so all 5 tries remain).
--   * at most one test a minute per person (tag 'lb-push-test').
--   * {ok:false, reason:'no_device'} when this person has no saved device; {ok:false, reason:'wait'} inside the minute.
-- Grants: authenticated only. Explicit revoke from public, anon (CLAUDE.md §4) — the anon SECURITY DEFINER surface
-- must stay 35 staging / 36 prod with the same names.

create or replace function public.cc_push_test_me(p_delay_s integer default 30)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_delay integer := least(greatest(coalesce(p_delay_s, 30), 0), 90);
  v_id bigint;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from app_private.push_subscriptions where user_id = v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'no_device');
  end if;
  if exists (select 1 from app_private.push_outbox
             where user_id = v_uid and tag = 'lb-push-test' and created_at > now() - interval '60 seconds') then
    return jsonb_build_object('ok', false, 'reason', 'wait');
  end if;
  insert into app_private.push_outbox (user_id, title, body, url, tag, last_try_at)
  values (v_uid, 'LoadBoot test', 'It works: notifications reach this phone even when LoadBoot is closed.',
          '/app/carrier/#dashboard', 'lb-push-test',
          now() - interval '2 minutes' + make_interval(secs => v_delay))
  returning id into v_id;
  if v_delay = 0 then
    perform app_private.push_kick();
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'delay_s', v_delay);
end
$function$;

revoke execute on function public.cc_push_test_me(integer) from public, anon;
grant execute on function public.cc_push_test_me(integer) to authenticated;
