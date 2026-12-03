-- bl_acct_0624 — Account → Business profile: entity type and business address finally save (owner request, 3 Dec 2026).
--
-- WHY: the carrier Account page (web account-view.js and the native copy) showed an "Entity type" picker and a
--   "Business address · freely editable" field, but there was nowhere to keep either — no column, no function — so
--   Save silently dropped them and the page always showed "LLC" and an empty address.
-- WHAT:
--   * public.profiles.entity_type     — llc / sole_prop / corporation (null = not told yet).
--   * public.profiles.business_address — free text, up to 300 characters.
--   * public.cc_my_business()                       — the signed-in user's two values.
--   * public.cc_set_my_business(entity_type, addr)  — saves both for the signed-in user only (auth.uid()).
--   Both are freely editable on the page (they are not verified credentials: MC / USDOT / legal name keep their own
--   re-verify flow). Authenticated only, revoked from public and anon — the anon SECURITY DEFINER surface does not
--   move (staging 35 / prod 36 before and after). No e-mail, no notification.
--
-- Rollback: drop function public.cc_set_my_business(text, text), public.cc_my_business();
--           alter table public.profiles drop constraint profiles_entity_type_chk,
--             drop column entity_type, drop column business_address;

alter table public.profiles
  add column if not exists entity_type text,
  add column if not exists business_address text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_entity_type_chk') then
    alter table public.profiles add constraint profiles_entity_type_chk
      check (entity_type is null or entity_type in ('llc', 'sole_prop', 'corporation'));
  end if;
end $$;

comment on column public.profiles.entity_type is 'bl_acct_0624: carrier entity type from Account → Business profile (llc / sole_prop / corporation).';
comment on column public.profiles.business_address is 'bl_acct_0624: carrier business address from Account → Business profile (free text).';

create or replace function public.cc_my_business()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select jsonb_build_object('entity_type', p.entity_type, 'business_address', p.business_address)
    into v from public.profiles p where p.id = auth.uid();
  return coalesce(v, '{}'::jsonb);
end $$;

create or replace function public.cc_set_my_business(p_entity_type text, p_address text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_t text := nullif(lower(btrim(coalesce(p_entity_type, ''))), '');
  v_a text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if v_t is not null and v_t not in ('llc', 'sole_prop', 'corporation') then
    raise exception 'Entity type must be LLC, Sole proprietor or Corporation.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_a, '')) > 300 then
    raise exception 'That address is too long — keep it under 300 characters.' using errcode = '22023';
  end if;
  update public.profiles set entity_type = v_t, business_address = v_a where id = auth.uid();
  if not found then raise exception 'profile not found'; end if;
  return jsonb_build_object('ok', true, 'entity_type', v_t, 'business_address', v_a);
end $$;

revoke execute on function public.cc_my_business() from public, anon;
revoke execute on function public.cc_set_my_business(text, text) from public, anon;
grant execute on function public.cc_my_business() to authenticated;
grant execute on function public.cc_set_my_business(text, text) to authenticated;
