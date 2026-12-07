-- bl_comm_0632 — push delivery receipts, phone health, "card only when needed", FCM daily delivery data
-- (handoff of 6 Dec 2026: "professional, 1 crore users ke liye"). STAGING 6 Dec 2026; PROD 7 Dec 2026 (owner's yes).
--
-- 1. Receipts. svc_push_claim now writes one app_private.push_deliveries row per (outbox row, device) with a random
--    receipt_key and hands the key to push-worker, which puts it in the FCM data (lb_rk) of a chat-style build
--    (p256dh 'fcm2'). The phone's LbMessagingService posts the key back to the push-ack edge function the moment the
--    message arrives (app open OR closed) -> svc_push_ack sets received_at and the phone state at that moment
--    (app in foreground or not, notifications allowed, background-restricted, standby bucket). A tap -> opened_at.
--    svc_push_done records per device: FCM accepted (sent_at) or refused (failed_at + error).
--    The device token is never stored twice: deliveries carry md5(endpoint) only.
-- 2. Phone health. On every app open the app calls cc_app_device_checkin(install_id, info): maker, brand, model,
--    Android/iOS version, app version, notifications allowed, isBackgroundRestricted, standby bucket, battery
--    optimisation ignored. One row per install in app_private.app_devices.
-- 3. The checkin answers whether THIS phone needs the "notifications when the app is closed" card:
--      'missed'     a push FCM accepted >= 15 min ago never reached the phone, and no receipt with the app closed
--                   has arrived since (only for builds that can send receipts, only pushes after that build);
--      'restricted' Android reports the app as background-restricted (ActivityManager.isBackgroundRestricted);
--      'bucket'     standby bucket RESTRICTED (45).
--    A receipt that arrives with the app CLOSED after the last miss clears 'missed' -> the card closes by itself.
-- 4. FCM Data API (aggregated, per day, per analytics label; 7 days back, up to 5 days late, small volumes hidden by
--    Google): fcm-data-pull (daily cron) -> svc_fcm_stats_save -> app_private.fcm_delivery_stats.
-- 5. Command Center: cc_push_report(p_days) — per phone maker, plus the phones that need the fix.
--
-- Grants: cc_app_device_checkin = authenticated only; cc_push_report = authenticated + can_manage_comms() inside;
-- svc_push_ack / svc_fcm_stats_save = service_role only (edge functions). Every new public function is revoked from
-- public, anon explicitly (CLAUDE.md §4): the anon SECURITY DEFINER surface stays 35 staging / 36 prod, same names.

-- ------------------------------------------------------------------ tables
create table if not exists app_private.app_devices (
  install_id      uuid primary key,
  user_id         uuid references auth.users(id) on delete set null,
  endpoint_hash   text,                         -- md5(push_subscriptions.endpoint); null = no push permission yet
  platform        text not null check (platform in ('android', 'ios')),
  maker           text,                         -- Build.MANUFACTURER (lower case) / 'apple'
  brand           text,
  model           text,
  os_version      text,
  sdk             integer,
  app_version     text,
  native_version  integer,                      -- LbPush.version(); >= 3 sends receipts
  can_ack         boolean not null default false,
  ack_since       timestamptz,                  -- first checkin with a receipt-capable build: misses count from here
  notif_allowed   boolean,
  bg_restricted   boolean,
  standby_bucket  integer,
  battery_unrestricted boolean,                 -- PowerManager.isIgnoringBatteryOptimizations
  health          jsonb not null default '{}'::jsonb,
  first_seen      timestamptz not null default now(),
  last_seen       timestamptz not null default now(),
  last_receipt_at timestamptz,                  -- any receipt
  last_closed_receipt_at timestamptz            -- receipt that arrived while the app was NOT in the foreground
);
create index if not exists app_devices_endpoint on app_private.app_devices (endpoint_hash);
create index if not exists app_devices_user on app_private.app_devices (user_id);
create index if not exists app_devices_maker on app_private.app_devices (maker, last_seen desc);
alter table app_private.app_devices enable row level security;

create table if not exists app_private.push_deliveries (
  id            bigint generated always as identity primary key,
  outbox_id     bigint not null references app_private.push_outbox(id) on delete cascade,
  user_id       uuid,
  endpoint_hash text not null,
  transport     text not null,                  -- fcm2 (receipts) | fcm | apns | web
  receipt_key   text not null unique default replace(gen_random_uuid()::text, '-', ''),
  tries         integer not null default 1,
  sent_at       timestamptz,                    -- FCM / APNs / web push accepted it
  failed_at     timestamptz,
  error         text,
  received_at   timestamptz,                    -- the phone said it arrived
  received_fg   boolean,                        -- ... while the app was in the foreground
  shown         boolean,                        -- ... and notifications were allowed, so it was drawn
  opened_at     timestamptz,
  phone         jsonb,
  created_at    timestamptz not null default now(),
  unique (outbox_id, endpoint_hash)
);
create index if not exists push_deliveries_ep on app_private.push_deliveries (endpoint_hash, sent_at desc);
create index if not exists push_deliveries_created on app_private.push_deliveries (created_at);
alter table app_private.push_deliveries enable row level security;

create table if not exists app_private.fcm_apps (
  app_id  text primary key,                     -- Firebase Android app id (google-services.json mobilesdk_app_id)
  package text not null,
  label   text
);
insert into app_private.fcm_apps (app_id, package, label) values
  ('1:388409650423:android:480e27630f9dc46e8177f2', 'com.loadboot.app', 'Store app'),
  ('1:388409650423:android:159d1c3ea7b8add18177f2', 'com.loadboot.app.dev', 'Dev / test build')
on conflict (app_id) do nothing;
alter table app_private.fcm_apps enable row level security;

create table if not exists app_private.fcm_delivery_stats (
  app_id     text not null,
  day        date not null,
  label      text not null default '',
  data       jsonb not null,                    -- FCM Data API "data" object, as Google sends it
  pulled_at  timestamptz not null default now(),
  primary key (app_id, day, label)
);
alter table app_private.fcm_delivery_stats enable row level security;

-- ------------------------------------------------------------------ helpers
create or replace function app_private.push_transport(p_endpoint text, p_p256dh text)
returns text language sql immutable
set search_path to 'app_private', 'public', 'pg_temp'
as $$
  select case when p_endpoint like 'fcm:%' then case when p_p256dh = 'fcm2' then 'fcm2' else 'fcm' end
              when p_endpoint like 'apns:%' then 'apns' else 'web' end;
$$;

-- FCM analytics label from the outbox tag: 'n:load.match.prefs:ab12' -> 'load.match.prefs'. ^[a-zA-Z0-9-_.~%]{1,50}$
create or replace function app_private.push_label(p_tag text)
returns text language sql immutable
set search_path to 'app_private', 'public', 'pg_temp'
as $$
  select coalesce(nullif(left(regexp_replace(
           case when coalesce(p_tag, '') like 'n:%' then split_part(p_tag, ':', 2)
                when coalesce(p_tag, '') like 'trip-stall-%' then 'tracking.stalled'
                else regexp_replace(coalesce(p_tag, ''), '[-_:][0-9a-f-]{8,}.*$', '') end,
           '[^a-zA-Z0-9._~-]', '_', 'g'), 50), ''), 'other');
$$;

-- ------------------------------------------------------------------ claim: one delivery row + receipt key per device
create or replace function public.svc_push_claim(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare v jsonb;
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.push_worker_config where id = 1) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  with c as (
    select id from app_private.push_outbox
    where sent_at is null and attempts < 5 and created_at > now() - interval '1 day' and (last_try_at is null or last_try_at < now() - interval '2 minutes')
    order by id limit 50 for update skip locked),
  u as (update app_private.push_outbox o set attempts = o.attempts + 1, last_try_at = now() from c where o.id = c.id
        returning o.id, o.user_id, o.title, o.body, o.url, o.tag),
  -- bl_comm_0632: one receipt row per device (a retry keeps the same key)
  d as (insert into app_private.push_deliveries (outbox_id, user_id, endpoint_hash, transport)
        select u.id, u.user_id, md5(s.endpoint), app_private.push_transport(s.endpoint, s.p256dh)
          from u join app_private.push_subscriptions s on s.user_id = u.user_id
        on conflict (outbox_id, endpoint_hash) do update set tries = app_private.push_deliveries.tries + 1
        returning outbox_id, endpoint_hash, receipt_key)
  select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'title', u.title, 'body', u.body, 'url', u.url, 'tag', u.tag,
    'label', app_private.push_label(u.tag),
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'rk', d.receipt_key)), '[]'::jsonb)
             from app_private.push_subscriptions s
             left join d on d.outbox_id = u.id and d.endpoint_hash = md5(s.endpoint)
             where s.user_id = u.user_id))), '[]'::jsonb) into v from u;
  return v;
end $function$;

-- ------------------------------------------------------------------ done: per-device result
create or replace function public.svc_push_done(p_secret text, p_results jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare r jsonb; s jsonb; n int := 0;
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.push_worker_config where id = 1) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    update app_private.push_outbox set result = r - 'subs',
      sent_at = case when coalesce((r->>'sent')::int, 0) > 0 or coalesce((r->>'targeted')::int, 0) = 0 then now() end
    where id = (r->>'id')::bigint;
    -- bl_comm_0632: what each device's push service said (a worker without 'subs' simply records nothing here)
    for s in select * from jsonb_array_elements(case when jsonb_typeof(r->'subs') = 'array' then r->'subs' else '[]'::jsonb end) loop
      update app_private.push_deliveries d
         set sent_at   = case when (s->>'ok')::boolean then coalesce(d.sent_at, now()) else d.sent_at end,
             failed_at = case when (s->>'ok')::boolean then null else now() end,
             error     = case when (s->>'ok')::boolean then null else left(coalesce(s->>'reason', s->>'status', 'failed'), 120) end
       where d.receipt_key = s->>'rk';
    end loop;
    delete from app_private.push_subscriptions where endpoint in (select jsonb_array_elements_text(coalesce(r->'dead', '[]'::jsonb)));
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;

-- ------------------------------------------------------------------ receipt from the phone (push-ack edge function)
-- p_event: 'received' (LbMessagingService, app open or closed) | 'opened' (the person tapped it).
-- p_phone: {install, fg, notif, bg_restricted, bucket, battery_unrestricted} as the phone saw it at that moment.
create or replace function public.svc_push_ack(p_key text, p_event text, p_phone jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare v app_private.push_deliveries; v_fg boolean;
begin
  v_fg := nullif(p_phone->>'fg', '')::boolean;
  if coalesce(p_key, '') !~ '^[0-9a-f]{32}$' or p_event not in ('received', 'opened') then
    return jsonb_build_object('ok', false, 'reason', 'bad');
  end if;
  select * into v from app_private.push_deliveries where receipt_key = p_key;
  if not found or v.created_at < now() - interval '30 days' then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;

  if p_event = 'received' then
    if v.received_at is not null then return jsonb_build_object('ok', true, 'dup', true); end if;
    update app_private.push_deliveries
       set received_at = now(), received_fg = v_fg,
           shown = nullif(p_phone->>'notif', '')::boolean,
           phone = case when length(coalesce(p_phone, '{}'::jsonb)::text) <= 2000 then p_phone end
     where id = v.id;
    update app_private.app_devices a
       set last_receipt_at = now(),
           last_closed_receipt_at = case when v_fg is false then now() else a.last_closed_receipt_at end,
           notif_allowed = coalesce(nullif(p_phone->>'notif', '')::boolean, a.notif_allowed),
           bg_restricted = coalesce(nullif(p_phone->>'bg_restricted', '')::boolean, a.bg_restricted),
           standby_bucket = coalesce(nullif(p_phone->>'bucket', '')::int, a.standby_bucket)
     where a.endpoint_hash = v.endpoint_hash
        or (a.install_id::text = p_phone->>'install' and a.user_id is not distinct from v.user_id);
  else
    update app_private.push_deliveries
       set opened_at = coalesce(opened_at, now()), received_at = coalesce(received_at, now())
     where id = v.id;
  end if;
  return jsonb_build_object('ok', true);
exception when invalid_text_representation then
  return jsonb_build_object('ok', false, 'reason', 'bad');
end $function$;

-- ------------------------------------------------------------------ the app's checkin (every app open)
create or replace function app_private.push_device_state(p_install uuid)
returns jsonb language sql stable
set search_path to 'app_private', 'public', 'pg_temp'
as $$
  with a as (select * from app_private.app_devices where install_id = p_install),
  m as (
    select count(*) filter (where d.sent_at > coalesce(a.last_closed_receipt_at, '-infinity'::timestamptz)) as open_misses,
           count(*) as misses_7d, max(d.sent_at) as last_miss_at
      from a join app_private.push_deliveries d on d.endpoint_hash = a.endpoint_hash
     where a.can_ack and d.transport = 'fcm2' and d.sent_at is not null and d.received_at is null
       and d.sent_at > greatest(a.ack_since, now() - interval '7 days') and d.sent_at < now() - interval '15 minutes'),
  t as (
    select d.sent_at, d.received_at, d.received_fg
      from a join app_private.push_deliveries d on d.endpoint_hash = a.endpoint_hash
      join app_private.push_outbox o on o.id = d.outbox_id
     where o.tag = 'lb-push-test' and d.created_at > now() - interval '1 day'
     order by d.id desc limit 1)
  select jsonb_build_object(
    'needs_fix', coalesce(a.platform = 'android' and (m.open_misses > 0 or a.bg_restricted is true or a.standby_bucket = 45), false),
    'reason', case when m.open_misses > 0 then 'missed' when a.bg_restricted is true then 'restricted'
                   when a.standby_bucket = 45 then 'bucket' end,
    'missed', m.open_misses, 'missed_7d', m.misses_7d, 'last_miss_at', m.last_miss_at,
    'last_receipt_at', a.last_receipt_at, 'last_closed_receipt_at', a.last_closed_receipt_at,
    'can_ack', a.can_ack,
    'test', (select jsonb_build_object('sent_at', t.sent_at, 'received_at', t.received_at, 'closed', t.received_fg is false) from t))
  from a cross join m;
$$;

create or replace function public.cc_app_device_checkin(p_install uuid, p_info jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  i jsonb := coalesce(p_info, '{}'::jsonb);
  v_ep text := nullif(i->>'endpoint', '');
  v_plat text := case when i->>'platform' = 'ios' then 'ios' else 'android' end;
  v_native int;
  v_ack boolean;
begin
  v_native := nullif(i->>'native_version', '')::int;
  v_ack := v_plat = 'android' and coalesce(v_native, 0) >= 3 and coalesce(i->>'keymark', '') = 'fcm2';
  if v_uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if p_install is null then raise exception 'install id required' using errcode = '22023'; end if;
  -- an endpoint is only linked if this user really owns it
  if v_ep is not null and not exists (select 1 from app_private.push_subscriptions where endpoint = v_ep and user_id = v_uid) then
    v_ep := null;
  end if;
  insert into app_private.app_devices as a (install_id, user_id, endpoint_hash, platform, maker, brand, model, os_version, sdk,
      app_version, native_version, can_ack, ack_since, notif_allowed, bg_restricted, standby_bucket, battery_unrestricted, health)
  values (p_install, v_uid, md5(v_ep), v_plat,
      left(lower(nullif(i->>'maker', '')), 40), left(lower(nullif(i->>'brand', '')), 40), left(nullif(i->>'model', ''), 80),
      left(nullif(i->>'os_version', ''), 20), nullif(i->>'sdk', '')::int, left(nullif(i->>'app_version', ''), 40), v_native,
      v_ack, case when v_ack then now() end,
      nullif(i->>'notif', '')::boolean, nullif(i->>'bg_restricted', '')::boolean, nullif(i->>'bucket', '')::int,
      nullif(i->>'battery_unrestricted', '')::boolean, case when length(i::text) <= 4000 then i - 'endpoint' else '{}'::jsonb end)
  on conflict (install_id) do update set
      user_id = v_uid,
      endpoint_hash = coalesce(excluded.endpoint_hash, case when a.user_id = v_uid then a.endpoint_hash end),
      platform = excluded.platform, maker = excluded.maker, brand = excluded.brand, model = excluded.model,
      os_version = excluded.os_version, sdk = excluded.sdk, app_version = excluded.app_version,
      native_version = excluded.native_version, can_ack = excluded.can_ack,
      ack_since = case when excluded.can_ack then coalesce(a.ack_since, now()) end,
      notif_allowed = excluded.notif_allowed, bg_restricted = excluded.bg_restricted,
      standby_bucket = excluded.standby_bucket, battery_unrestricted = excluded.battery_unrestricted,
      health = excluded.health, last_seen = now();
  return coalesce(app_private.push_device_state(p_install), '{}'::jsonb);
exception when invalid_text_representation then
  raise exception 'bad device info' using errcode = '22023';
end $function$;

-- ------------------------------------------------------------------ FCM Data API rows (fcm-data-pull edge function)
create or replace function public.svc_fcm_stats_save(p_secret text, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare n int;
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.push_worker_config where id = 1) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  insert into app_private.fcm_delivery_stats (app_id, day, label, data, pulled_at)
  select r->>'appId',
         make_date((r->'date'->>'year')::int, (r->'date'->>'month')::int, (r->'date'->>'day')::int),
         coalesce(r->>'analyticsLabel', ''), coalesce(r->'data', '{}'::jsonb), now()
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
   where r->>'appId' in (select app_id from app_private.fcm_apps)
  on conflict (app_id, day, label) do update set data = excluded.data, pulled_at = now();
  get diagnostics n = row_count;
  -- housekeeping: receipts older than 90 days are not needed for any report
  delete from app_private.push_deliveries where created_at < now() - interval '90 days';
  return jsonb_build_object('ok', true, 'n', n, 'apps', (select jsonb_agg(app_id) from app_private.fcm_apps));
end $function$;

create or replace function public.svc_fcm_apps(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.push_worker_config where id = 1) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(app_id), '[]'::jsonb) from app_private.fcm_apps);
end $function$;

-- ------------------------------------------------------------------ Command Center report
create or replace function public.cc_push_report(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'app_private', 'public'
as $function$
declare v_days int := least(greatest(coalesce(p_days, 30), 1), 90); v_from timestamptz;
begin
  if not app_private.can_manage_comms() then raise exception 'not authorized' using errcode = '42501'; end if;
  v_from := now() - make_interval(days => v_days);
  return jsonb_build_object(
    'days', v_days,
    'totals', (select jsonb_build_object(
        'deliveries', count(*), 'accepted', count(*) filter (where sent_at is not null),
        'refused', count(*) filter (where sent_at is null and failed_at is not null),
        'receipt_capable', count(*) filter (where transport = 'fcm2' and sent_at is not null),
        'received', count(*) filter (where transport = 'fcm2' and received_at is not null),
        'received_closed', count(*) filter (where transport = 'fcm2' and received_fg is false),
        'missed', count(*) filter (where transport = 'fcm2' and sent_at is not null and received_at is null and sent_at < now() - interval '15 minutes'),
        'opened', count(*) filter (where opened_at is not null),
        'p50_s', round(extract(epoch from percentile_cont(0.5) within group (order by received_at - sent_at) filter (where received_at > sent_at)))::int,
        'p90_s', round(extract(epoch from percentile_cont(0.9) within group (order by received_at - sent_at) filter (where received_at > sent_at)))::int,
        'by_transport', (select jsonb_object_agg(transport, n) from (select transport, count(*) n from app_private.push_deliveries where created_at >= v_from group by 1) x))
      from app_private.push_deliveries where created_at >= v_from),
    'makers', (select coalesce(jsonb_agg(m order by (m->>'devices')::int desc), '[]'::jsonb) from (
      select jsonb_build_object(
        'maker', coalesce(a.maker, '?'), 'platform', a.platform,
        'devices', count(distinct a.install_id),
        'notif_off', count(distinct a.install_id) filter (where a.notif_allowed is false),
        'bg_restricted', count(distinct a.install_id) filter (where a.bg_restricted),
        'bucket_restricted', count(distinct a.install_id) filter (where a.standby_bucket = 45),
        'battery_unrestricted', count(distinct a.install_id) filter (where a.battery_unrestricted),
        'can_ack', count(distinct a.install_id) filter (where a.can_ack),
        'sent', count(d.id) filter (where d.transport = 'fcm2' and d.sent_at is not null and d.sent_at < now() - interval '15 minutes'),
        'received', count(d.id) filter (where d.transport = 'fcm2' and d.received_at is not null and d.sent_at < now() - interval '15 minutes'),
        'received_closed', count(d.id) filter (where d.transport = 'fcm2' and d.received_fg is false),
        'missed', count(d.id) filter (where d.transport = 'fcm2' and d.sent_at is not null and d.received_at is null and d.sent_at < now() - interval '15 minutes'),
        'needs_fix', count(distinct a.install_id) filter (where (app_private.push_device_state(a.install_id)->>'needs_fix')::boolean),
        'models', jsonb_agg(distinct a.model) filter (where a.model is not null)) m
      from app_private.app_devices a
      left join app_private.push_deliveries d on d.endpoint_hash = a.endpoint_hash and d.created_at >= greatest(v_from, coalesce(a.ack_since, v_from))
      where a.last_seen >= v_from
      group by coalesce(a.maker, '?'), a.platform) x(m)),
    'phones', (select coalesce(jsonb_agg(p order by p->>'last_seen' desc), '[]'::jsonb) from (
      select jsonb_build_object(
        'install', left(a.install_id::text, 8), 'maker', a.maker, 'model', a.model, 'os', a.os_version, 'sdk', a.sdk,
        'app', a.app_version, 'can_ack', a.can_ack, 'notif', a.notif_allowed, 'bg_restricted', a.bg_restricted,
        'bucket', a.standby_bucket, 'battery_unrestricted', a.battery_unrestricted,
        'who', coalesce(nullif(btrim(coalesce(pr.contact_name, '')), ''), pr.email, u.email), 'company', pr.company,
        'last_seen', a.last_seen, 'last_receipt_at', a.last_receipt_at, 'last_closed_receipt_at', a.last_closed_receipt_at,
        'state', app_private.push_device_state(a.install_id)) p
      from app_private.app_devices a
      left join auth.users u on u.id = a.user_id
      left join public.profiles pr on pr.id = a.user_id
      where a.last_seen >= v_from
      order by a.last_seen desc limit 200) y(p)),
    'fcm_days', (select coalesce(jsonb_agg(jsonb_build_object('app', f.app_id, 'package', fa.package, 'day', f.day, 'label', f.label, 'data', f.data)
                   order by f.day desc, f.label), '[]'::jsonb)
                 from app_private.fcm_delivery_stats f left join app_private.fcm_apps fa on fa.app_id = f.app_id
                 where f.day >= (now() - make_interval(days => v_days))::date),
    'fcm_last_pull', (select max(pulled_at) from app_private.fcm_delivery_stats));
end $function$;

-- ------------------------------------------------------------------ grants
revoke all on table app_private.app_devices, app_private.push_deliveries, app_private.fcm_apps, app_private.fcm_delivery_stats
  from public, anon, authenticated;
revoke all on function app_private.push_transport(text, text) from public, anon, authenticated;
revoke all on function app_private.push_label(text) from public, anon, authenticated;
revoke all on function app_private.push_device_state(uuid) from public, anon, authenticated;

revoke execute on function public.svc_push_ack(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.svc_push_ack(text, text, jsonb) to service_role;
revoke execute on function public.svc_fcm_stats_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.svc_fcm_stats_save(text, jsonb) to service_role;
revoke execute on function public.svc_fcm_apps(text) from public, anon, authenticated;
grant execute on function public.svc_fcm_apps(text) to service_role;

revoke execute on function public.cc_app_device_checkin(uuid, jsonb) from public, anon;
grant execute on function public.cc_app_device_checkin(uuid, jsonb) to authenticated;
revoke execute on function public.cc_push_report(integer) from public, anon;
grant execute on function public.cc_push_report(integer) to authenticated;

-- ------------------------------------------------------------------ daily FCM Data API pull (fcm-data-pull edge function)
-- Same URL base and secret as push-worker (app_private.push_worker_config). Google's numbers arrive up to 5 days late,
-- so once a day is enough; each run rewrites the last 7 days it returns.
create or replace function app_private.fcm_data_kick()
returns bigint language plpgsql security definer
set search_path to 'app_private', 'public'
as $$
declare c record; v bigint;
begin
  select * into c from app_private.push_worker_config where id = 1;
  if not found then return null; end if;
  select net.http_post(url := replace(c.fn_url, '/push-worker', '/fcm-data-pull'),
                       headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret),
                       body := '{}'::jsonb, timeout_milliseconds := 60000) into v;
  return v;
exception when others then
  raise warning 'fcm_data_kick: %', sqlerrm; return null;
end $$;
revoke all on function app_private.fcm_data_kick() from public, anon, authenticated;

select cron.unschedule('fcm-data-pull') where exists (select 1 from cron.job where jobname = 'fcm-data-pull');
select cron.schedule('fcm-data-pull', '17 9 * * *', $$select app_private.fcm_data_kick()$$);

-- ------------------------------------------------------------------ keep what Google answered on each pull (CC shows the last one)
-- First run on staging, 6 Dec 2026: 403 PERMISSION_DENIED "Firebase Cloud Messaging Data API has not been used in
-- project 388409650423 before or it is disabled" -> the owner switches the API on in Google Cloud console.
create table if not exists app_private.fcm_pull_runs (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  rows   integer not null default 0,
  errors jsonb
);
alter table app_private.fcm_pull_runs enable row level security;
revoke all on table app_private.fcm_pull_runs from public, anon, authenticated;

drop function if exists public.svc_fcm_stats_save(text, jsonb);
create or replace function public.svc_fcm_stats_save(p_secret text, p_rows jsonb, p_errors jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare n int;
begin
  if p_secret is null or p_secret is distinct from (select secret from app_private.push_worker_config where id = 1) then
    raise exception 'forbidden' using errcode = '42501'; end if;
  insert into app_private.fcm_delivery_stats (app_id, day, label, data, pulled_at)
  select r->>'appId',
         make_date((r->'date'->>'year')::int, (r->'date'->>'month')::int, (r->'date'->>'day')::int),
         coalesce(r->>'analyticsLabel', ''), coalesce(r->'data', '{}'::jsonb), now()
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
   where r->>'appId' in (select app_id from app_private.fcm_apps)
  on conflict (app_id, day, label) do update set data = excluded.data, pulled_at = now();
  get diagnostics n = row_count;
  insert into app_private.fcm_pull_runs (rows, errors) values (n, nullif(p_errors, '{}'::jsonb));
  delete from app_private.fcm_pull_runs where at < now() - interval '60 days';
  -- housekeeping: receipts older than 90 days are not needed for any report
  delete from app_private.push_deliveries where created_at < now() - interval '90 days';
  return jsonb_build_object('ok', true, 'n', n);
end $function$;
revoke execute on function public.svc_fcm_stats_save(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.svc_fcm_stats_save(text, jsonb, jsonb) to service_role;

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.cc_push_report(integer)'::regprocedure);
  n := replace(d, $a$'fcm_last_pull', (select max(pulled_at) from app_private.fcm_delivery_stats));$a$,
                  $b$'fcm_last_pull', (select max(pulled_at) from app_private.fcm_delivery_stats),
    'fcm_last_run', (select jsonb_build_object('at', r.at, 'rows', r.rows, 'errors', r.errors) from app_private.fcm_pull_runs r order by r.id desc limit 1));$b$);
  if n = d then raise exception 'cc_push_report anchor not found'; end if;
  execute n;
end $patch$;
