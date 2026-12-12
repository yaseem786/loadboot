-- bl_disp_0653 — ONE rule for "is this pickup date in the past": today in the pickup's own US time zone (12 Dec 2026).
--
-- bl_disp_0651 fixed the dispatcher post flow only. Every other place still compared pickup_date with the
-- database's UTC current_date, so from 7 pm Eastern (4 pm Pacific) a load that picks up TODAY was refused at
-- posting, hidden from the carrier lists and the public API, unbookable, and nagged as "expired".
-- Owner decision 12 Dec 2026: all of them use app_private.disp_pickup_today(origin) (origin state's zone,
-- Pacific when the origin has no US state). The rule is only ever MORE lenient than UTC, never stricter.
--
-- Lists and booking change in this one transaction, so a load is never visible but unbookable:
--   visibility : cc_pocket_available_loads (now every source, not only dispatcher), cc_carrier_best_loads,
--                cc_dispatch_plan, dev_api_loads, get_public_load_opportunities, view public.public_loads
--   booking    : cc_pocket_book_load, cc_request_book_load
--   broker     : cc_partner_post_load, cc_decide_partner_load, cc_partner_offer_send, cc_partner_update_pickup
--   staff      : cc_partner_load_review, cc_load_advisor
--   cron       : cron_expired_load_nag
-- cc_partner_update_pickup checked the date before it had read the load; the check moves below the read so it
-- knows the origin. No new function, no grant change: anon SECURITY DEFINER stays 36 prod / 35 staging.
-- Not changed on purpose: cron job sandbox_loads_roll (it SETS future dates), dispatcher_log_booking (timestamp rule).

do $$
begin
  -- visibility
  perform app_private.fn_patch('public.cc_pocket_available_loads(integer,integer)',
    $a$      and (l.pickup_date is null or l.pickup_date >= case when l.source_type = 'dispatcher' then app_private.disp_pickup_today(l.origin) else current_date end)$a$,
    $a$      and (l.pickup_date is null or l.pickup_date >= app_private.disp_pickup_today(l.origin))$a$);

  perform app_private.fn_patch('public.cc_carrier_best_loads(uuid,integer)',
    $a$      and (pickup_date is null or pickup_date >= current_date)$a$,
    $a$      and (pickup_date is null or pickup_date >= app_private.disp_pickup_today(origin))$a$);

  perform app_private.fn_patch('public.cc_dispatch_plan(integer)',
    $a$      and (pickup_date is null or pickup_date >= current_date)$a$,
    $a$      and (pickup_date is null or pickup_date >= app_private.disp_pickup_today(origin))$a$);

  perform app_private.fn_patch('public.dev_api_loads(integer,text,text,text)',
    $a$(l.pickup_date is null or l.pickup_date >= current_date)$a$,
    $a$(l.pickup_date is null or l.pickup_date >= app_private.disp_pickup_today(l.origin))$a$);

  perform app_private.fn_patch('public.get_public_load_opportunities(integer)',
    $a$(pickup_date is null or pickup_date >= current_date)$a$,
    $a$(pickup_date is null or pickup_date >= app_private.disp_pickup_today(origin))$a$);

  -- booking
  perform app_private.fn_patch('public.cc_pocket_book_load(uuid)',
    $a$  if ld.pickup_date is not null and ld.pickup_date < current_date then$a$,
    $a$  if ld.pickup_date is not null and ld.pickup_date < app_private.disp_pickup_today(ld.origin) then$a$);

  perform app_private.fn_patch('public.cc_request_book_load(uuid,text)',
    $a$  if ld.pickup_date is not null and ld.pickup_date < current_date then$a$,
    $a$  if ld.pickup_date is not null and ld.pickup_date < app_private.disp_pickup_today(ld.origin) then$a$);

  -- broker
  perform app_private.fn_patch('public.cc_partner_post_load(text,text,text,numeric,numeric,date,numeric,text,text,text,text,text,double precision,double precision,double precision,double precision)',
    $a$  if p_pickup is not null and p_pickup < current_date then$a$,
    $a$  if p_pickup is not null and p_pickup < app_private.disp_pickup_today(p_origin) then$a$);

  perform app_private.fn_patch('public.cc_decide_partner_load(uuid,text)',
    $a$    if l.pickup_date is not null and l.pickup_date < current_date then$a$,
    $a$    if l.pickup_date is not null and l.pickup_date < app_private.disp_pickup_today(l.origin) then$a$);

  perform app_private.fn_patch('public.cc_partner_offer_send(uuid,uuid[],numeric,integer)',
    $a$  if l.pickup_date is not null and l.pickup_date < current_date then$a$,
    $a$  if l.pickup_date is not null and l.pickup_date < app_private.disp_pickup_today(l.origin) then$a$);

  perform app_private.fn_patch('public.cc_partner_update_pickup(uuid,date,text,date,text,text,text,boolean)',
    $a$  if p_pickup_date < current_date then raise exception 'the new pickup date must be today or later' using errcode='22023'; end if;$a$,
    $a$  -- bl_disp_0653: the "today or later" check sits below, once the load (and its origin) has been read$a$);
  perform app_private.fn_patch('public.cc_partner_update_pickup(uuid,date,text,date,text,text,text,boolean)',
    $a$  -- shift delivery in step with pickup when not explicitly given$a$,
    $a$  if p_pickup_date < app_private.disp_pickup_today(coalesce(v_pl.origin, (select ld.origin from public.loads ld where ld.id = v_pub))) then
    raise exception 'the new pickup date must be today or later' using errcode='22023';
  end if;
  -- shift delivery in step with pickup when not explicitly given$a$);

  -- staff
  perform app_private.fn_patch('public.cc_partner_load_review(uuid)',
    $a$'ok', pl.pickup_date >= current_date, 'warn', false,$a$,
    $a$'ok', pl.pickup_date >= app_private.disp_pickup_today(pl.origin), 'warn', false,$a$);

  perform app_private.fn_patch('public.cc_load_advisor(uuid,jsonb)',
    $a$when l.pickup_date >= current_date then 10$a$,
    $a$when l.pickup_date >= app_private.disp_pickup_today(l.origin) then 10$a$);
  perform app_private.fn_patch('public.cc_load_advisor(uuid,jsonb)',
    $a$l.pickup_date < current_date then flags$a$,
    $a$l.pickup_date < app_private.disp_pickup_today(l.origin) then flags$a$);
  perform app_private.fn_patch('public.cc_load_advisor(uuid,jsonb)',
    $a$l.pickup_date < current_date) then 'skip'$a$,
    $a$l.pickup_date < app_private.disp_pickup_today(l.origin)) then 'skip'$a$);

  -- cron
  perform app_private.fn_patch('app_private.cron_expired_load_nag()',
    $a$       and l.pickup_date is not null and l.pickup_date < current_date$a$,
    $a$       and l.pickup_date is not null and l.pickup_date < app_private.disp_pickup_today(l.origin)$a$);
end $$;

-- The service-role-only view of public loads follows the same rule (same columns, so grants and owner are kept).
create or replace view public.public_loads as
 select id, origin, destination, equipment, commodity, weight, miles, deadhead, rate,
        pickup_date, pickup_time, delivery_date, delivery_time, requirements, created_at
   from public.loads
  where status = 'available' and coalesce(is_public, false) = true
    and (pickup_date is null or pickup_date >= app_private.disp_pickup_today(origin))
    and (expires_at is null or expires_at > now());
