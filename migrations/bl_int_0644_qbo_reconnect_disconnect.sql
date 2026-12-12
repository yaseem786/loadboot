-- bl_int_0644 — QuickBooks: finish the link from the native app, Disconnect, and an honest "expired" state.
--
-- Found on 12 Dec 2026 while the owner re-ran the sandbox test (staging):
--   1. The native app's Connect opened loadboot.com/app/qbo.html in the phone's browser, where nobody is signed in,
--      so it always ended at "Sign in required". The page now hands the code back to the app (loadboot://qbo) when
--      the link was started there; the app does the exchange with its own session.
--   2. There was no Disconnect anywhere (the Intuit assessment says the user can disconnect in-app).
--   3. Intuit's refresh token dies after ~100 days without a sync. The card kept saying "connected" and Sync failed
--      with "token refresh failed" and no way out. qbo_status now says `expired`, and the card offers Reconnect.
--   4. OAuth `state` was the org id and was never checked. It is now a one-time value tied to the caller's carrier
--      and checked at the exchange, so a link started by someone else cannot attach THEIR QuickBooks to a carrier.
--   5. qbo_synced remembers which QuickBooks company (realm) each record went to. Disconnect keeps those ids so a
--      reconnect to the SAME company does not create every invoice twice; connecting a DIFFERENT company clears them.
--
-- Edge functions that go with it: qbo-exchange (checks state), qbo-sync (marks expired), qbo-disconnect (new).
-- No new anon-executable function: every function below is revoked from public + anon explicitly (CLAUDE.md §4).
-- STAGING: applied 12 Dec 2026 (anon SECURITY DEFINER surface still 35, no qbo_* name in it); qbo-exchange v22,
--   qbo-sync v21, qbo-disconnect v1 deployed. The 9 July sandbox rows got realm 9341457547563165 by hand.
-- STAGING TEST (owner, native dev app, 12 Dec 2026): connect from the app, sync "invoices +3 · marked paid 1" (the
--   first paid pull-back ever seen), then Disconnect → connect again → sync "invoices +0" (nothing sent twice).
-- PROD: applied 12 Dec 2026 after that test. All 11 qbo_* functions md5-equal to staging; anon SECURITY DEFINER surface
--   still 36 with the same names; qbo-exchange v15, qbo-sync v15, qbo-disconnect v1 (same bundle hashes as staging).
--   Prod has 0 QuickBooks connections, so nothing live was touched; no real company has connected on prod yet.

-- 1 ─ one-time OAuth state ───────────────────────────────────────────────────────────────────────────────────────
create table if not exists app_private.qbo_oauth_state (
  state      text primary key,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid,
  client     text not null check (client in ('web','native')),
  created_at timestamptz not null default now()
);

drop function if exists public.qbo_auth_url(text);
create or replace function public.qbo_auth_url(p_redirect text default null, p_client text default 'web')
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v_org uuid; c record; v_redir text; v_state text; v_client text;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  select * into c from app_private.qbo_config limit 1;
  if c is null then raise exception 'QuickBooks is not configured yet' using errcode='22023'; end if;
  v_redir := coalesce(p_redirect, 'https://loadboot.com/app/qbo.html');
  if v_redir !~ '^https://loadboot\.com/app/qbo\.html$' and v_redir !~ '^http://localhost:[0-9]+/app/qbo\.html$' then
    raise exception 'redirect not allowed' using errcode='22023';
  end if;
  v_client := case when p_client = 'native' then 'native' else 'web' end;
  -- "n." tells /app/qbo.html to hand the code back to the phone app; the rest is the one-time secret
  v_state := (case when v_client = 'native' then 'n.' else 'w.' end)
             || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  delete from app_private.qbo_oauth_state where created_at < now() - interval '1 hour';
  insert into app_private.qbo_oauth_state(state, org_id, user_id, client) values (v_state, v_org, auth.uid(), v_client);
  return jsonb_build_object('url',
    'https://appcenter.intuit.com/connect/oauth2?client_id=' || c.client_id
    || '&response_type=code&scope=com.intuit.quickbooks.accounting'
    || '&redirect_uri=' || replace(replace(v_redir, ':', '%3A'), '/', '%2F')
    || '&state=' || v_state,
    'environment', c.environment);
end; $function$;
revoke execute on function public.qbo_auth_url(text, text) from public, anon;
grant execute on function public.qbo_auth_url(text, text) to authenticated, service_role;

-- the exchange calls this (service role): true only once, only for the carrier that started the link, for 15 minutes
create or replace function public.qbo_state_take(p_state text, p_org uuid)
returns boolean language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v_ok boolean;
begin
  if current_setting('request.jwt.claims', true)::jsonb->>'role' is distinct from 'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  with d as (
    delete from app_private.qbo_oauth_state
    where state = p_state and org_id = p_org and created_at > now() - interval '15 minutes'
    returning 1)
  select exists(select 1 from d) into v_ok;
  return v_ok;
end; $function$;
revoke execute on function public.qbo_state_take(text, uuid) from public, anon, authenticated;
grant execute on function public.qbo_state_take(text, uuid) to service_role;

-- 2 ─ which QuickBooks company a pushed record lives in ──────────────────────────────────────────────────────────
alter table app_private.qbo_synced add column if not exists realm_id text;
update app_private.qbo_synced s set realm_id = c.realm_id
from app_private.qbo_connections c where c.org_id = s.org_id and s.realm_id is null;

create or replace function public.qbo_mark(p_org uuid, p_kind text, p_ref uuid, p_qbo_id text, p_type text default null, p_paid boolean default null)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
begin
  if current_setting('request.jwt.claims', true)::jsonb->>'role' is distinct from 'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  insert into app_private.qbo_synced(org_id, kind, ref_id, qbo_id, qbo_type, paid_in_qbo, realm_id)
  values (p_org, p_kind, p_ref, p_qbo_id, p_type, coalesce(p_paid,false),
          (select realm_id from app_private.qbo_connections where org_id = p_org))
  on conflict (org_id, kind, ref_id) do update set qbo_id=excluded.qbo_id, paid_in_qbo=coalesce(p_paid, app_private.qbo_synced.paid_in_qbo),
    realm_id=coalesce(excluded.realm_id, app_private.qbo_synced.realm_id);
  return jsonb_build_object('ok', true);
end; $function$;
revoke execute on function public.qbo_mark(uuid, text, uuid, text, text, boolean) from public, anon, authenticated;

create or replace function public.qbo_save_conn(p_org uuid, p_realm text, p_at text, p_rt text, p_at_exp timestamp with time zone, p_rt_exp timestamp with time zone, p_company text default null, p_by uuid default null)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
begin
  if current_setting('request.jwt.claims', true)::jsonb->>'role' is distinct from 'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  -- a different QuickBooks company: the ids we remember belong to the old one, so everything is "not pushed yet" again
  delete from app_private.qbo_synced where org_id = p_org and realm_id is not null and realm_id <> p_realm;
  insert into app_private.qbo_connections(org_id, realm_id, access_token, refresh_token, access_expires_at, refresh_expires_at, company_name, connected_by)
  values (p_org, p_realm, p_at, p_rt, p_at_exp, p_rt_exp, p_company, p_by)
  on conflict (org_id) do update set realm_id=excluded.realm_id, access_token=excluded.access_token, refresh_token=excluded.refresh_token,
    access_expires_at=excluded.access_expires_at, refresh_expires_at=excluded.refresh_expires_at,
    company_name=coalesce(excluded.company_name, app_private.qbo_connections.company_name), updated_at=now();
  return jsonb_build_object('ok', true);
end; $function$;
revoke execute on function public.qbo_save_conn(uuid, text, text, text, timestamptz, timestamptz, text, uuid) from public, anon, authenticated;

-- 3 ─ expired, said out loud ─────────────────────────────────────────────────────────────────────────────────────
create or replace function public.qbo_status()
returns jsonb language plpgsql stable security definer set search_path to 'app_private, public' as $function$
declare v_org uuid; r record;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  select * into r from app_private.qbo_connections where org_id = v_org;
  if r.org_id is null then return jsonb_build_object('connected', false); end if;
  return jsonb_build_object('connected', true, 'company', r.company_name, 'realm', r.realm_id,
    'expired', (r.refresh_expires_at is not null and r.refresh_expires_at < now()),
    'connected_at', r.connected_at, 'last_sync_at', r.last_sync_at, 'last_sync_note', r.last_sync_note,
    'synced', (select count(*) from app_private.qbo_synced qs where qs.org_id = v_org),
    'paid_in_qbo', (select count(*) from app_private.qbo_synced qs where qs.org_id = v_org and qs.paid_in_qbo));
end; $function$;
revoke execute on function public.qbo_status() from public, anon;

-- qbo-sync calls this when Intuit refuses the refresh token (revoked in QuickBooks, or unused too long)
create or replace function public.qbo_mark_expired(p_org uuid)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
begin
  if current_setting('request.jwt.claims', true)::jsonb->>'role' is distinct from 'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  update app_private.qbo_connections set refresh_expires_at = now(), updated_at = now() where org_id = p_org;
  return jsonb_build_object('ok', true);
end; $function$;
revoke execute on function public.qbo_mark_expired(uuid) from public, anon, authenticated;
grant execute on function public.qbo_mark_expired(uuid) to service_role;

-- 4 ─ Disconnect ─────────────────────────────────────────────────────────────────────────────────────────────────
-- qbo-disconnect calls this (service role): the tokens are deleted here; the refresh token is handed back once so the
-- function can also revoke it at Intuit. The pushed-record ids stay (see header, point 5).
create or replace function public.qbo_drop_conn(p_org uuid)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v_rt text; v_company text;
begin
  if current_setting('request.jwt.claims', true)::jsonb->>'role' is distinct from 'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  delete from app_private.qbo_connections where org_id = p_org returning refresh_token, company_name into v_rt, v_company;
  delete from app_private.qbo_oauth_state where org_id = p_org;
  return jsonb_build_object('ok', true, 'was_connected', v_rt is not null, 'refresh_token', v_rt, 'company', v_company);
end; $function$;
revoke execute on function public.qbo_drop_conn(uuid) from public, anon, authenticated;
grant execute on function public.qbo_drop_conn(uuid) to service_role;
