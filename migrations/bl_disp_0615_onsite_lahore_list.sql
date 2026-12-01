-- bl_disp_0615 — CC list of the dispatchers who said they can work on-site in Lahore (1 Dec 2026)
--
-- Owner, 1 Dec 2026: "Lahore list wala bna do". The application asks Pakistan applicants one question
-- (skills.onsite_lahore: yes | relocate | no). This is the read-only list of the "yes" and "relocate" answers for
-- Command Center → Dispatchers → "Lahore on-site". It also counts the Pakistan dispatchers who were never asked
-- (they applied before the question existed), so an empty list is not mistaken for "nobody can".
-- One new public function, staff only; anon surface unchanged (explicit revoke below). No e-mail, no write.
-- Rollback: drop function public.cc_dispatchers_onsite_lahore();

create or replace function public.cc_dispatchers_onsite_lahore()
returns jsonb language plpgsql stable security definer set search_path = app_private, public as $$
begin
  if not app_private.disp_is_staff() then return jsonb_build_object('error', 'not authorized'); end if;
  return jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', d.user_id, 'full_name', d.full_name, 'email', u.email, 'phone', d.phone,
               'city', d.city, 'country', d.country, 'answer', d.skills->>'onsite_lahore',
               'status', d.status, 'blocked', d.blocked_at is not null,
               'english', d.english_level, 'years_exp', d.years_exp, 'applied_at', d.created_at,
               'phone_verified', app_private.dispatcher_phone_ok(d.user_id, null),
               'test', (select jsonb_build_object('status', t.status, 'decision', t.decision, 'score', t.staff_score, 'max', t.max_score)
                          from app_private.skills_test_attempts t where t.user_id = d.user_id order by t.created_at desc limit 1))
             order by (d.skills->>'onsite_lahore' = 'yes') desc, d.created_at desc)
        from app_private.dispatcher_profiles d join auth.users u on u.id = d.user_id
       where d.skills->>'onsite_lahore' in ('yes', 'relocate')), '[]'::jsonb),
    'not_asked_pk', (select count(*) from app_private.dispatcher_profiles d
                      where coalesce(d.skills->>'onsite_lahore', '') = ''
                        and (d.country ilike '%pakistan%' or upper(btrim(d.country)) = 'PK')
                        and d.status not in ('withdrawn', 'rejected')),
    'said_no', (select count(*) from app_private.dispatcher_profiles d where d.skills->>'onsite_lahore' = 'no'));
end $$;
revoke execute on function public.cc_dispatchers_onsite_lahore() from public, anon;
grant execute on function public.cc_dispatchers_onsite_lahore() to authenticated;
