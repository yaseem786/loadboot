-- bl_disp_0611 — "Call me instead": a voice-call fallback for the dispatcher WhatsApp code (owner decision, 1 Dec 2026).
--
-- WhatsApp stays the main route (bl_disp_0610). When the message does not arrive, the person can ask for a call:
-- Riley's verification agent rings the number and reads the same kind of 6-digit code — exactly how a carrier's
-- phone is verified (carrier_phone_call), but for any country. One code table, one set of limits for both routes.
-- The call route has its own switch (dispatcher_phone_config.call_enabled, OFF): international calling from the
-- Retell line and its per-minute price must be confirmed in Retell before it is switched on.
--
-- The rules that were inside svc_dispatcher_phone_start move to app_private.dispatcher_phone_prepare so the two
-- routes cannot drift apart.

alter table app_private.dispatcher_phone_config add column if not exists call_enabled boolean not null default false;
alter table app_private.dispatcher_phone_codes add column if not exists channel text not null default 'whatsapp';
alter table app_private.dispatcher_phone_codes add column if not exists call_id bigint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'dispatcher_phone_codes_channel_check') then
    alter table app_private.dispatcher_phone_codes add constraint dispatcher_phone_codes_channel_check check (channel in ('whatsapp','call'));
  end if;
end $$;
alter table app_private.dispatcher_phone_verified drop constraint if exists dispatcher_phone_verified_method_check;
alter table app_private.dispatcher_phone_verified add constraint dispatcher_phone_verified_method_check check (method in ('whatsapp_code','voice_code','staff'));

-- ------------------------------------------------------------------ the shared rules
create or replace function app_private.dispatcher_phone_prepare(p_user uuid, p_phone text, p_channel text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_to text; v_code text; v_id bigint; v_last timestamptz; n_hour int; n_day int; n_to int; b bytea;
begin
  if p_user is null then return jsonb_build_object('ok', false, 'why', 'Sign in first.'); end if;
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

  update app_private.dispatcher_phone_codes set expires_at = now()
   where user_id = p_user and consumed_at is null and expires_at > now();

  b := extensions.gen_random_bytes(4);
  v_code := lpad(((get_byte(b,0)::bigint * 16777216 + get_byte(b,1) * 65536 + get_byte(b,2) * 256 + get_byte(b,3)) % 1000000)::text, 6, '0');
  insert into app_private.dispatcher_phone_codes (user_id, to_number, code_hash, expires_at, channel)
  values (p_user, v_to, encode(extensions.digest(v_code || ':' || p_user::text, 'sha256'), 'hex'), now() + interval '10 minutes', p_channel)
  returning id into v_id;
  perform app_private.log_audit('dispatcher.phone_code_sent', 'dispatcher', p_user::text, null,
                                case when p_channel = 'call' then 'code call to ' else 'WhatsApp code to ' end || app_private.mask_phone(v_to), null, null);
  return jsonb_build_object('ok', true, 'id', v_id, 'to', v_to, 'code', v_code, 'to_masked', app_private.mask_phone(v_to),
                            'expires_at', now() + interval '10 minutes', 'next_send_at', now() + interval '60 seconds',
                            'sends_left_hour', greatest(0, 3 - n_hour - 1));
end $$;
revoke execute on function app_private.dispatcher_phone_prepare(uuid, text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------ WhatsApp route (service_role only, unchanged contract)
create or replace function public.svc_dispatcher_phone_start(p_user uuid, p_phone text)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare cfg app_private.dispatcher_phone_config; dc app_private.dialer_config; tpl app_private.wa_templates; r jsonb;
begin
  select * into cfg from app_private.dispatcher_phone_config where id = 1;
  select * into dc from app_private.dialer_config where id = 1;
  select * into tpl from app_private.wa_templates where name = cfg.template_name;
  if not coalesce(cfg.enabled, false) or not (coalesce(dc.enabled, false) and coalesce(dc.wa_enabled, false)) or dc.wa_number is null
     or tpl.name is null or tpl.status <> 'approved' or tpl.category <> 'authentication' then
    return jsonb_build_object('ok', false, 'why', 'WhatsApp verification is not switched on yet. Please try again later.');
  end if;
  r := app_private.dispatcher_phone_prepare(p_user, p_phone, 'whatsapp');
  if not coalesce((r->>'ok')::boolean, false) or r ? 'already' then return r; end if;
  return r || jsonb_build_object('from', dc.wa_number, 'template', tpl.name, 'language', tpl.language);
end $$;
revoke execute on function public.svc_dispatcher_phone_start(uuid, text) from public, anon, authenticated;
grant execute on function public.svc_dispatcher_phone_start(uuid, text) to service_role;

-- ------------------------------------------------------------------ call route (the signed-in person; the code never leaves Postgres)
create or replace function public.dispatcher_phone_call(p_phone text default null)
returns jsonb language plpgsql security definer set search_path = app_private, public as $$
declare v_uid uuid := auth.uid(); cfg app_private.dispatcher_phone_config; rc app_private.retell_config;
        r jsonb; v_call bigint; v_name text; v_ok boolean;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into cfg from app_private.dispatcher_phone_config where id = 1;
  select * into rc from app_private.retell_config where id = 1;
  if not (coalesce(cfg.enabled, false) and coalesce(cfg.call_enabled, false)) or rc.api_key is null or rc.verify_agent_id is null then
    return jsonb_build_object('ok', false, 'why', 'Verification calls are not switched on yet. Use the WhatsApp code, or message LoadBoot on WhatsApp.');
  end if;
  r := app_private.dispatcher_phone_prepare(v_uid, p_phone, 'call');
  if not coalesce((r->>'ok')::boolean, false) or r ? 'already' then return r - 'code'; end if;

  select dp.full_name into v_name from app_private.dispatcher_profiles dp where dp.user_id = v_uid;
  insert into app_private.lc_calls (direction, from_number, to_number, contact_name, topic, contact_role, context, status, requested_by, source)
  values ('outbound', app_private.retell_out_from(), r->>'to', v_name, 'verification', 'dispatcher',
          'Automated phone verification code call · dispatcher ' || coalesce(v_name, ''), 'requested', v_uid, 'verify')
  returning id into v_call;
  v_ok := app_private.retell_dial_verify(v_call, jsonb_build_object(
    'company', 'your LoadBoot dispatcher profile', 'mc', '', 'purpose', 'phone number verification for a LoadBoot dispatcher profile',
    'requester', '', 'code', trim(regexp_replace(r->>'code', '(.)', '\1 ', 'g')),
    'script', 'This is LoadBoot calling to confirm the phone number on your LoadBoot dispatcher profile. '
              || 'Someone signed in to that profile asked for this call. I will read you a one-time code to type into the LoadBoot app. If you did not ask for this, simply hang up.'));
  update app_private.dispatcher_phone_codes
     set call_id = v_call, send_status = case when v_ok then 'sent' else 'failed' end,
         send_error = case when v_ok then null else 'verification call could not be started' end,
         expires_at = case when v_ok then expires_at else now() end
   where id = (r->>'id')::bigint;
  if not v_ok then return jsonb_build_object('ok', false, 'why', 'We could not start the call. Use the WhatsApp code, or message LoadBoot on WhatsApp.'); end if;
  return jsonb_build_object('ok', true, 'channel', 'call', 'to', r->>'to_masked', 'expires_at', r->'expires_at',
                            'next_send_at', r->'next_send_at', 'sends_left_hour', r->'sends_left_hour');
end $$;
revoke execute on function public.dispatcher_phone_call(text) from public, anon;
grant execute on function public.dispatcher_phone_call(text) to authenticated;

-- ------------------------------------------------------------------ small patches to the 0610 functions (anchors, nothing retyped)
do $do$
declare
  procedure_ text; d text; pair text[];
  patches constant text[][] := array[
    -- dispatcher_phone_code: the method follows the route the code came by; wording no longer says WhatsApp only
    array['public.dispatcher_phone_code(text)', $a$now(), 'whatsapp_code', v_uid, null)$a$, $b$now(), case when vc.channel = 'call' then 'voice_code' else 'whatsapp_code' end, v_uid, null)$b$],
    array['public.dispatcher_phone_code(text)', $a$     method = 'whatsapp_code', verified_by$a$, $b$     method = excluded.method, verified_by$b$],
    array['public.dispatcher_phone_code(text)', $a$Check the WhatsApp message and try again$a$, $b$Check the code and try again$b$],
    array['public.dispatcher_phone_code(text)', $a$' verified by WhatsApp code'$a$, $b$case when vc.channel = 'call' then ' verified by voice code' else ' verified by WhatsApp code' end$b$],
    -- dispatcher_phone_status: tell the form whether "Call me instead" exists
    array['public.dispatcher_phone_status(text)', $a$'enabled', coalesce(cfg.enabled, false), 'enforce', v_on,$a$, $b$'enabled', coalesce(cfg.enabled, false), 'call_enabled', coalesce(cfg.enabled and cfg.call_enabled, false), 'enforce', v_on,$b$],
    -- cc_dispatcher_phone: show the route of each code
    array['public.cc_dispatcher_phone(uuid)', $a$'send', c.send_status,$a$, $b$'send', c.send_status, 'channel', c.channel,$b$],
    array['public.cc_dispatcher_phone(uuid)', $a$'enforce_apply', cfg.enforce_apply, 'grace_days'$a$, $b$'enforce_apply', cfg.enforce_apply, 'call_enabled', cfg.call_enabled, 'grace_days'$b$],
    -- cc_dispatcher_phone_config: the call switch
    array['public.cc_dispatcher_phone_config(jsonb)', $a$array['enabled','enforce_apply','grace_days']$a$, $b$array['enabled','enforce_apply','grace_days','call_enabled']$b$],
    array['public.cc_dispatcher_phone_config(jsonb)', $a$      enabled = coalesce((p->>'enabled')::boolean, c.enabled),$a$, $b$      enabled = coalesce((p->>'enabled')::boolean, c.enabled),
      call_enabled = coalesce((p->>'call_enabled')::boolean, c.call_enabled),$b$],
    array['public.cc_dispatcher_phone_config(jsonb)', $a$return jsonb_build_object('ok', true, 'enabled', cfg.enabled,$a$, $b$return jsonb_build_object('ok', true, 'enabled', cfg.enabled, 'call_enabled', cfg.call_enabled,$b$],
    array['public.cc_dispatcher_phone_config(jsonb)', $a$' grace_days=' || cfg.grace_days, p, null);$a$, $b$' grace_days=' || cfg.grace_days || ' call=' || cfg.call_enabled, p, null);$b$]
  ];
begin
  foreach pair slice 1 in array patches loop
    procedure_ := pair[1];
    select pg_get_functiondef(procedure_::regprocedure) into d;
    if position(pair[3] in d) > 0 then continue; end if;
    if position(pair[2] in d) = 0 then raise exception 'bl_disp_0611: anchor not found in %: %', procedure_, pair[2]; end if;
    execute replace(d, pair[2], pair[3]);
  end loop;
end $do$;
