-- bl_disp_0651 — a dispatcher post's pickup date is judged in the pickup's own US time zone (11 Dec 2026).
--
-- Bug: app_private.disp_post_normalise refused "v_pu < current_date". The database runs in UTC, so from
-- 7 pm Eastern (4 pm Pacific) "today" was already yesterday for the check and a dispatcher posting a load
-- that picks up today was told "pickup date is in the past". The same UTC date sat in two more places of
-- the same flow, which would have undone the fix: disp_posts_expire (the sweep would expire the post at
-- once) and cc_pocket_available_loads (the carrier's list would hide it).
--
-- Fix: one helper, app_private.disp_pickup_today(origin) = today's date in the origin state's time zone
-- (app_private.us_state_tz, already used by the Riley call planner). An origin with no US state (Canada,
-- PR, free text) falls back to Pacific: a date counts as past only once it is past on the whole mainland.
--
--   1. disp_post_normalise      — post + update validation (web form and anything else calling the RPCs)
--   2. disp_posts_expire        — the expiry sweep
--   3. cc_pocket_available_loads — dispatcher-sourced loads only; every other load keeps its old rule,
--                                  because the booking functions for those still use the UTC date.
-- No client change: the check lives in Postgres, so web and the native app get the same behaviour.
-- No new public function; the anon SECURITY DEFINER list stays 36 prod / 35 staging.

create or replace function app_private.disp_pickup_today(p_origin text, p_now timestamptz default now())
returns date language sql stable set search_path = '' as
$$ select (p_now at time zone coalesce(app_private.us_state_tz(p_origin), 'America/Los_Angeles'))::date $$;
revoke all on function app_private.disp_pickup_today(text, timestamptz) from public, anon, authenticated;

do $$
begin
  perform app_private.fn_patch('app_private.disp_post_normalise(uuid,jsonb,uuid)',
    $a$  if v_pu < current_date then raise exception 'pickup date is in the past' using errcode = '22023'; end if;$a$,
    $a$  if v_pu < app_private.disp_pickup_today(v_origin) then raise exception 'pickup date is in the past' using errcode = '22023'; end if;$a$);

  perform app_private.fn_patch('app_private.disp_posts_expire()',
    $a$(pickup_date is not null and pickup_date < current_date))$a$,
    $a$(pickup_date is not null and pickup_date < app_private.disp_pickup_today(origin)))$a$);

  perform app_private.fn_patch('public.cc_pocket_available_loads(integer,integer)',
    $a$      and (l.pickup_date is null or l.pickup_date >= current_date)$a$,
    $a$      and (l.pickup_date is null or l.pickup_date >= case when l.source_type = 'dispatcher' then app_private.disp_pickup_today(l.origin) else current_date end)$a$);
end $$;
