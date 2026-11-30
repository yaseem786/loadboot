-- bl_disp_0610 — dispatcher phone verification by a WhatsApp one-time code (owner decision, 15 Nov 2026).
--
-- Why: a dispatcher's phone was whatever he typed. 0608 made the ID number the identity; this makes the phone real.
-- Channel: WhatsApp AUTHENTICATION template `dispatcher_phone_code` from the one LoadBoot number. Meta does not allow a
-- one-time code in a utility or marketing template ("Only authentication templates can be used to send a one-time
-- passcode"), and 85% of dispatchers are outside the US where SMS from a US number is unreliable.
--
-- Shape (same numbers as the carrier voice-code flow, carrier_phone_call / carrier_phone_code):
--   6-digit code, only its sha256 stored, 10 minutes, ONE live code at a time, 5 wrong tries -> 1 hour lock,
--   60 s between sends, 3 per hour, 6 per day per person and per number.
-- The code never reaches the browser, the outbox, a WhatsApp thread or a log: the edge function `dispatcher-phone-otp`
-- gets it from svc_dispatcher_phone_start (service_role only) and hands it straight to Telnyx.
--
-- Where it is required (all behind app_private.dispatcher_phone_config, OFF until the template is approved + tested):
--   * dispatcher_apply(p_submit) refuses a first submit whose phone is not verified (server side).
--   * existing dispatchers get `grace_days` (7) from the moment enforcement is switched on; the portal shows a banner
--     during grace and a lock screen after it (dispatcher_phone_status.must_verify).
--   * changing the number un-verifies by itself: "verified" always means the verified number == the number on file.
-- Staff fallback: cc_dispatcher_phone_verify (reason required, audited) for someone WhatsApp cannot reach.

-- ------------------------------------------------------------------ tables
create table if not exists app_private.dispatcher_phone_config (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,          -- codes can be sent at all
  enforce_apply boolean not null default false,    -- submit / portal require a verified number
  grace_days int not null default 7,
  existing_deadline timestamptz,                   -- set when enforce_apply is first switched on
  template_name text not null default 'dispatcher_phone_code',
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into app_private.dispatcher_phone_config (id) values (1) on conflict (id) do nothing;
alter table app_private.dispatcher_phone_config enable row level security;

create table if not exists app_private.dispatcher_phone_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  to_number text not null,
  code_hash text not null,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  send_status text not null default 'queued' check (send_status in ('queued','sent','failed')),
  telnyx_id text,
  send_error text
);
create index if not exists dispatcher_phone_codes_user_idx on app_private.dispatcher_phone_codes (user_id, created_at desc);
create index if not exists dispatcher_phone_codes_to_idx on app_private.dispatcher_phone_codes (to_number, created_at desc);
alter table app_private.dispatcher_phone_codes enable row level security;

create table if not exists app_private.dispatcher_phone_verified (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone text not null,
  phone_key text not null,
  verified_at timestamptz not null default now(),
  method text not null check (method in ('whatsapp_code','staff')),
  verified_by uuid,
  note text
);
alter table app_private.dispatcher_phone_verified enable row level security;

-- ------------------------------------------------------------------ helpers
-- "+63 917 123 4567" / "0063917..." -> "+639171234567"; anything without a country-code prefix -> null.
create or replace function app_private.disp_phone_e164(p text)
returns text language sql immutable set search_path = app_private, public as $$
  select case when x.d ~ '^[1-9][0-9]{7,14}$' and (btrim(coalesce(p,'')) like '+%' or btrim(coalesce(p,'')) like '00%')
              then '+' || x.d end
    from (select regexp_replace(regexp_replace(btrim(coalesce(p,'')), '^00', ''), '\D', '', 'g') d) x
$$;

-- Is the number on file (or p_phone, when the form has a newer one) the verified one?
create or replace function app_private.dispatcher_phone_ok(p_user uuid, p_phone text default null)
returns boolean language sql stable set search_path = app_private, public as $$
  select exists (
    select 1 from app_private.dispatcher_phone_verified v
     where v.user_id = p_user
       and v.phone_key = app_private.disp_phone_key(coalesce(nullif(btrim(p_phone), ''),
             (select dp.phone from app_private.dispatcher_profiles dp where dp.user_id = p_user))))
$$;
revoke execute on function app_private.disp_phone_e164(text) from public, anon;
revoke execute on function app_private.dispatcher_phone_ok(uuid, text) from public, anon;

-- ------------------------------------------------------------------ the template (draft; staff submit it to Meta from CC)
insert into app_private.wa_templates (name, category, language, body, variables, var_labels, status, note, example_vars, hidden_from_dispatcher)
values ('dispatcher_phone_code', 'authentication', 'en_US',
        '{{1}} is your verification code. For your security, do not share this code.', 1, '["Code"]'::jsonb, 'draft',
        'bl_disp_0610 - one-time code that verifies a dispatcher''s WhatsApp number. AUTHENTICATION category (Meta does not allow a code in utility/marketing). Sent only by the dispatcher-phone-otp function, never by a person.',
        '["123456"]'::jsonb, true)
on conflict (name) do nothing;

-- ------------------------------------------------------------------ send: service_role only (the edge function)
create or replace function public.svc_dispatcher_phone_start(p_user uuid, p_phone text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare cfg app_private.dispatcher_phone_config; dc app_private.dialer_config; tpl app_private.wa_templates;
        v_to text; v_code text; v_id bigint; v_last timestamptz; n_hour int; n_day int; n_to int; b bytea;
begin
  if p_user is null then return jsonb_build_object('ok', false, 'why', 'Sign in first.'); end if;
  select * into cfg from app_private.dispatcher_phone_config where id = 1;
  select * into dc from app_private.dialer_config where id = 1;
  select * into tpl from app_private.wa_templates where name = cfg.template_name;
  if not coalesce(cfg.enabled, false) or not (coalesce(dc.enabled, false) and coalesce(dc.wa_enabled, false)) or dc.wa_number is null
     or tpl.name is null or tpl.status <> 'approved' or tpl.category <> 'authentication' then
    return jsonb_build_object('ok', false, 'why', 'WhatsApp verification is not switched on yet. Please try again later.');
  end if;

  v_to := app_private.disp_phone_e164(coalesce(nullif(btrim(p_phone), ''),
            (select dp.phone from app_private.dispatcher_profiles dp where dp.user_id = p_user)));
  if v_to is null then
    return jsonb_build_object('ok', false, 'why', 'Enter your WhatsApp number with the country code, starting with +. Example: +63 917 123 4567.');
  end if;
  if exists (select 1 from app_private.dispatcher_phone_verified v
              where v.user_id = p_user and v.phone_key = app_private.disp_phone_key(v_to)) then
    return jsonb_build_object('ok', true, 'already', true, 'to', app_private.mask_phone(v_to));
  end if;

  if exists (select 1 from app_private.dispatcher_phone_codes c where c.user_id = p_user and c.attempts >= 5
                and c.consumed_at is null and c.created_at > now() - interval '1 hour') then
    return jsonb_build_object('ok', false, 'why', 'Too many wrong codes. Try again in an hour.');
  end if;
  select max(created_at), count(*) filter (where created_at > now() - interval '1 hour'), count(*)
    into v_last, n_hour, n_day
    from app_private.dispatcher_phone_codes where user_id = p_user and created_at > now() - interval '24 hours';
  select count(*) into n_to from app_private.dispatcher_phone_codes where to_number = v_to and created_at > now() - interval '24 hours';
  if v_last > now() - interval '60 seconds' then
    return jsonb_build_object('ok', false, 'why', 'We just sent a code. Give it a minute to arrive.', 'next_send_at', v_last + interval '60 seconds');
  end if;
  if n_hour >= 3 then return jsonb_build_object('ok', false, 'why', 'Three codes in an hour is the limit. Try again a little later.'); end if;
  if n_day >= 6 or n_to >= 6 then return jsonb_build_object('ok', false, 'why', 'Six codes in a day is the limit. Try again tomorrow, or message LoadBoot on WhatsApp.'); end if;

  -- one live code at a time
  update app_private.dispatcher_phone_codes set expires_at = now()
   where user_id = p_user and consumed_at is null and expires_at > now();

  b := extensions.gen_random_bytes(4);
  v_code := lpad(((get_byte(b,0)::bigint * 16777216 + get_byte(b,1) * 65536 + get_byte(b,2) * 256 + get_byte(b,3)) % 1000000)::text, 6, '0');
  insert into app_private.dispatcher_phone_codes (user_id, to_number, code_hash, expires_at)
  values (p_user, v_to, encode(extensions.digest(v_code || ':' || p_user::text, 'sha256'), 'hex'), now() + interval '10 minutes')
  returning id into v_id;
  perform app_private.log_audit('dispatcher.phone_code_sent', 'dispatcher', p_user::text, null,
                                'WhatsApp code to ' || app_private.mask_phone(v_to), null, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'from', dc.wa_number, 'to', v_to, 'code', v_code,
                            'template', tpl.name, 'language', tpl.language,
                            'to_masked', app_private.mask_phone(v_to),
                            'expires_at', now() + interval '10 minutes', 'next_send_at', now() + interval '60 seconds',
                            'sends_left_hour', greatest(0, 3 - n_hour - 1));
end $$;

create or replace function public.svc_dispatcher_phone_sent(p_id bigint, p_ok boolean, p_telnyx_id text default null, p_error text default null)
returns void language sql security definer set search_path = app_private, public as $$
  update app_private.dispatcher_phone_codes
     set send_status = case when p_ok then 'sent' else 'failed' end,
         telnyx_id = p_telnyx_id, send_error = left(p_error, 500),
         expires_at = case when p_ok then expires_at else now() end   -- a code that never left is dead
   where id = p_id and send_status = 'queued'
$$;
revoke execute on function public.svc_dispatcher_phone_start(uuid, text) from public, anon, authenticated;
revoke execute on function public.svc_dispatcher_phone_sent(bigint, boolean, text, text) from public, anon, authenticated;
grant execute on function public.svc_dispatcher_phone_start(uuid, text) to service_role;
grant execute on function public.svc_dispatcher_phone_sent(bigint, boolean, text, text) to service_role;

-- ------------------------------------------------------------------ check the code (the signed-in person)
create or replace function public.dispatcher_phone_code(p_code text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_uid uuid := auth.uid(); vc app_private.dispatcher_phone_codes; v_code text; v_old text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  v_code := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  if length(v_code) <> 6 then return jsonb_build_object('ok', false, 'why', 'Enter the 6-digit code.'); end if;
  if exists (select 1 from app_private.dispatcher_phone_codes c where c.user_id = v_uid and c.attempts >= 5
                and c.consumed_at is null and c.created_at > now() - interval '1 hour') then
    return jsonb_build_object('ok', false, 'why', 'Too many wrong codes. Try again in an hour.');
  end if;
  select * into vc from app_private.dispatcher_phone_codes c
   where c.user_id = v_uid and c.consumed_at is null and c.expires_at > now() and c.attempts < 5 and c.send_status <> 'failed'
   order by c.id desc limit 1 for update;
  if vc.id is null then
    return jsonb_build_object('ok', false, 'why', 'No live code. Tap "Send code" to get a new one (codes last 10 minutes).');
  end if;
  if vc.code_hash <> encode(extensions.digest(v_code || ':' || v_uid::text, 'sha256'), 'hex') then
    update app_private.dispatcher_phone_codes set attempts = attempts + 1 where id = vc.id;
    return jsonb_build_object('ok', false, 'why', case when vc.attempts + 1 >= 5 then 'Too many wrong codes. Try again in an hour.'
      else 'That code does not match. Check the WhatsApp message and try again (' || (4 - vc.attempts) || ' tries left).' end);
  end if;
  update app_private.dispatcher_phone_codes set consumed_at = now() where id = vc.id;
  select v.phone into v_old from app_private.dispatcher_phone_verified v where v.user_id = v_uid;
  insert into app_private.dispatcher_phone_verified (user_id, phone, phone_key, verified_at, method, verified_by, note)
  values (v_uid, vc.to_number, app_private.disp_phone_key(vc.to_number), now(), 'whatsapp_code', v_uid, null)
  on conflict (user_id) do update set phone = excluded.phone, phone_key = excluded.phone_key, verified_at = now(),
     method = 'whatsapp_code', verified_by = excluded.verified_by, note = null;
  perform app_private.log_audit('dispatcher.phone_verified', 'dispatcher', v_uid::text, null,
    'phone ' || app_private.mask_phone(vc.to_number) || ' verified by WhatsApp code'
      || case when v_old is distinct from vc.to_number and v_old is not null then ' (changed from ' || app_private.mask_phone(v_old) || ')' else '' end, null, null);
  return jsonb_build_object('ok', true, 'phone', vc.to_number, 'verified_at', now());
end $$;

-- What the form / portal needs to draw itself. p_phone = the number currently typed in the form (optional).
create or replace function public.dispatcher_phone_status(p_phone text default null)
returns jsonb language plpgsql stable security definer set search_path = app_private, public as $$
declare v_uid uuid := auth.uid(); cfg app_private.dispatcher_phone_config; dp app_private.dispatcher_profiles;
        v app_private.dispatcher_phone_verified; v_ok boolean; v_existing boolean; v_last timestamptz; v_on boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into cfg from app_private.dispatcher_phone_config where id = 1;
  select * into dp from app_private.dispatcher_profiles where user_id = v_uid;
  select * into v from app_private.dispatcher_phone_verified where user_id = v_uid;
  v_ok := app_private.dispatcher_phone_ok(v_uid, p_phone);
  v_on := coalesce(cfg.enabled, false) and coalesce(cfg.enforce_apply, false);
  v_existing := dp.user_id is not null and dp.status not in ('applied','withdrawn','rejected') and dp.blocked_at is null;
  select max(created_at) into v_last from app_private.dispatcher_phone_codes where user_id = v_uid and created_at > now() - interval '60 seconds';
  return jsonb_build_object(
    'enabled', coalesce(cfg.enabled, false), 'enforce', v_on,
    'verified', v_ok,
    'verified_phone', case when v.user_id is not null then app_private.mask_phone(v.phone) end,
    'verified_at', v.verified_at,
    'phone_on_file', dp.phone,
    'needs_plus', app_private.disp_phone_e164(coalesce(nullif(btrim(p_phone), ''), dp.phone)) is null,
    'existing', v_existing,
    'deadline', case when v_on and v_existing and not v_ok then cfg.existing_deadline end,
    'must_verify', v_on and v_existing and not v_ok and cfg.existing_deadline is not null and cfg.existing_deadline <= now(),
    'in_grace', v_on and v_existing and not v_ok and (cfg.existing_deadline is null or cfg.existing_deadline > now()),
    'next_send_at', case when v_last is not null then v_last + interval '60 seconds' end);
end $$;

revoke execute on function public.dispatcher_phone_code(text) from public, anon;
revoke execute on function public.dispatcher_phone_status(text) from public, anon;
grant execute on function public.dispatcher_phone_code(text) to authenticated;
grant execute on function public.dispatcher_phone_status(text) to authenticated;

-- ------------------------------------------------------------------ Command Center
create or replace function public.cc_dispatcher_phone(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = app_private, public as $$
declare cfg app_private.dispatcher_phone_config; v app_private.dispatcher_phone_verified; dp app_private.dispatcher_profiles;
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  select * into cfg from app_private.dispatcher_phone_config where id = 1;
  select * into v from app_private.dispatcher_phone_verified where user_id = p_user;
  select * into dp from app_private.dispatcher_profiles where user_id = p_user;
  return jsonb_build_object(
    'config', jsonb_build_object('enabled', cfg.enabled, 'enforce_apply', cfg.enforce_apply, 'grace_days', cfg.grace_days,
                                 'existing_deadline', cfg.existing_deadline, 'template', cfg.template_name,
                                 'template_status', (select t.status from app_private.wa_templates t where t.name = cfg.template_name)),
    'phone_on_file', dp.phone,
    'verified', app_private.dispatcher_phone_ok(p_user, null),
    'record', case when v.user_id is not null then jsonb_build_object('phone', v.phone, 'verified_at', v.verified_at, 'method', v.method,
                'note', v.note, 'by', (select u.email from auth.users u where u.id = v.verified_by)) end,
    'stale', v.user_id is not null and not app_private.dispatcher_phone_ok(p_user, null),
    'codes', coalesce((select jsonb_agg(jsonb_build_object('at', c.created_at, 'to', c.to_number, 'send', c.send_status,
                'error', c.send_error, 'attempts', c.attempts, 'used', c.consumed_at is not null) order by c.id desc)
              from (select * from app_private.dispatcher_phone_codes where user_id = p_user order by id desc limit 8) c), '[]'::jsonb));
end $$;

-- Staff marks the number on file as verified (WhatsApp could not reach the person). A reason is mandatory.
create or replace function public.cc_dispatcher_phone_verify(p_user uuid, p_note text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_phone text;
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  if length(btrim(coalesce(p_note, ''))) < 8 then return jsonb_build_object('error', 'Write how you confirmed the number (at least a few words).'); end if;
  select dp.phone into v_phone from app_private.dispatcher_profiles dp where dp.user_id = p_user;
  if app_private.disp_phone_key(v_phone) is null then return jsonb_build_object('error', 'This dispatcher has no usable phone number on file.'); end if;
  insert into app_private.dispatcher_phone_verified (user_id, phone, phone_key, verified_at, method, verified_by, note)
  values (p_user, v_phone, app_private.disp_phone_key(v_phone), now(), 'staff', auth.uid(), btrim(p_note))
  on conflict (user_id) do update set phone = excluded.phone, phone_key = excluded.phone_key, verified_at = now(),
     method = 'staff', verified_by = excluded.verified_by, note = excluded.note;
  perform app_private.log_audit('dispatcher.phone_verified_staff', 'dispatcher', p_user::text, null,
    'phone ' || app_private.mask_phone(v_phone) || ' marked verified by staff: ' || btrim(p_note), null, null);
  return jsonb_build_object('ok', true);
end $$;

-- Read (p = {}) or change the switch. Turning enforcement on for the first time starts the grace clock.
create or replace function public.cc_dispatcher_phone_config(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare cfg app_private.dispatcher_phone_config; v_tpl text;
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  select * into cfg from app_private.dispatcher_phone_config where id = 1;
  if p ?| array['enabled','enforce_apply','grace_days'] then
    select t.status into v_tpl from app_private.wa_templates t where t.name = cfg.template_name;
    if coalesce((p->>'enabled')::boolean, cfg.enabled) and coalesce(v_tpl, '') <> 'approved' then
      return jsonb_build_object('error', 'The WhatsApp template ' || cfg.template_name || ' is ' || coalesce(v_tpl, 'missing') || '. It must be approved by Meta before codes can be sent.');
    end if;
    if coalesce((p->>'enforce_apply')::boolean, cfg.enforce_apply) and not coalesce((p->>'enabled')::boolean, cfg.enabled) then
      return jsonb_build_object('error', 'Switch sending on before making verification mandatory.');
    end if;
    update app_private.dispatcher_phone_config c set
      enabled = coalesce((p->>'enabled')::boolean, c.enabled),
      enforce_apply = coalesce((p->>'enforce_apply')::boolean, c.enforce_apply),
      grace_days = greatest(0, least(60, coalesce((p->>'grace_days')::int, c.grace_days))),
      existing_deadline = case
        when coalesce((p->>'enforce_apply')::boolean, c.enforce_apply) and not c.enforce_apply
          then now() + make_interval(days => greatest(0, least(60, coalesce((p->>'grace_days')::int, c.grace_days))))
        when not coalesce((p->>'enforce_apply')::boolean, c.enforce_apply) then null
        else c.existing_deadline end,
      updated_at = now(), updated_by = auth.uid()
    where c.id = 1 returning * into cfg;
    perform app_private.log_audit('dispatcher.phone_config', 'config', 'dispatcher_phone', null,
      'enabled=' || cfg.enabled || ' enforce=' || cfg.enforce_apply || ' grace_days=' || cfg.grace_days, p, null);
  end if;
  return jsonb_build_object('ok', true, 'enabled', cfg.enabled, 'enforce_apply', cfg.enforce_apply, 'grace_days', cfg.grace_days,
    'existing_deadline', cfg.existing_deadline, 'template', cfg.template_name,
    'template_status', (select t.status from app_private.wa_templates t where t.name = cfg.template_name),
    'verified_count', (select count(*) from app_private.dispatcher_phone_verified),
    'unverified_existing', (select count(*) from app_private.dispatcher_profiles dp
        where dp.status not in ('applied','withdrawn','rejected') and dp.blocked_at is null
          and not app_private.dispatcher_phone_ok(dp.user_id, null)));
end $$;

revoke execute on function public.cc_dispatcher_phone(uuid) from public, anon;
revoke execute on function public.cc_dispatcher_phone_verify(uuid, text) from public, anon;
revoke execute on function public.cc_dispatcher_phone_config(jsonb) from public, anon;
grant execute on function public.cc_dispatcher_phone(uuid) to authenticated;
grant execute on function public.cc_dispatcher_phone_verify(uuid, text) to authenticated;
grant execute on function public.cc_dispatcher_phone_config(jsonb) to authenticated;

-- ------------------------------------------------------------------ the gate in dispatcher_apply (one anchor, nothing retyped)
do $do$
declare d text;
  a constant text := '  if p_submit and not exists (select 1 from app_private.dispatcher_identity i where i.user_id = v_uid) then';
  n constant text := $n$  -- bl_disp_0610: the phone must be a WhatsApp number the applicant proved he holds
  if p_submit
     and coalesce((select c.enabled and c.enforce_apply from app_private.dispatcher_phone_config c where c.id = 1), false)
     and coalesce((select dp.status from app_private.dispatcher_profiles dp where dp.user_id = v_uid), 'applied') in ('applied','withdrawn')
     and not app_private.dispatcher_phone_ok(v_uid, p->>'phone') then
    return jsonb_build_object('error','Please verify your WhatsApp number first: tap "Verify on WhatsApp" under the phone field in section 1 and enter the code we send you.', 'need_phone_verify', true);
  end if;
$n$;
begin
  select pg_get_functiondef('public.dispatcher_apply(jsonb,boolean)'::regprocedure) into d;
  if position('dispatcher_phone_ok' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'bl_disp_0610: dispatcher_apply anchor not found'; end if;
  execute replace(d, a, n || a);
end $do$;
