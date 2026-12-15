-- bl_onb_0660 — staff are told when a carrier asks for a factoring recommendation
-- 2026-12-13 · Claude · staging first; prod on the owner's yes
--
-- WHY: onboarding step "Factoring & payment" has the answer "I'd like a recommendation" (profiles.factoring_status =
--   'interested'). It was only stored: Carrier 360 shows "Wants a recommendation" if someone opens that carrier, but
--   nobody was told, so the carrier who asked heard nothing.
--
-- WHAT: app_private.trg_factoring_interest + trigger on public.profiles. When factoring_status becomes 'interested'
--   (it was something else before), staff get one in-app notice (template_key carrier.factoring_interest) naming the
--   company and the contact. Not repeated for the same carrier within 24 hours; never for a demo / store-review
--   account. In-app to staff only - no email, so no email catalog row. Never blocks the profile save.
--   A trigger function, not callable: execute is revoked from public, anon, authenticated all the same.
--   Safe to run twice.
--
-- ROLLBACK:
--   drop trigger if exists trg_factoring_interest on public.profiles;
--   drop function if exists app_private.trg_factoring_interest();

create or replace function app_private.trg_factoring_interest()
returns trigger
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare v_who text;
begin
  begin
    if new.factoring_status = 'interested' and (tg_op = 'INSERT' or old.factoring_status is distinct from 'interested')
       and not exists (select 1 from public.organizations o
                        where o.owner_user_id = new.id and coalesce((to_jsonb(o)->>'is_demo')::boolean, false))
       and not exists (select 1 from app_private.notifications n
                        where n.template_key = 'carrier.factoring_interest' and n.payload->>'subject' = new.id::text
                          and n.created_at > now() - interval '24 hours') then
      v_who := coalesce(nullif(btrim(new.company), ''), nullif(btrim(new.contact_name), ''), 'A carrier');
      insert into app_private.notifications(recipient_role, channel, template_key, payload, status, sent_at)
      values ('staff', 'in_app', 'carrier.factoring_interest',
        jsonb_build_object(
          'title', 'Factoring recommendation wanted',
          'body',  v_who || ' asked for a factoring recommendation in onboarding'
                   || case when nullif(btrim(new.contact_name), '') is not null and v_who <> btrim(new.contact_name)
                           then ' (contact: ' || btrim(new.contact_name) || ')' else '' end
                   || '. Reach out with one - nothing else tells the carrier we saw it.',
          'tone', 'action', 'url', '/carriers', 'subject', new.id::text), 'sent', now());
    end if;
  exception when others then null;   -- an alert must never block a profile save
  end;
  return new;
end
$function$;

revoke execute on function app_private.trg_factoring_interest() from public, anon, authenticated;

drop trigger if exists trg_factoring_interest on public.profiles;
create trigger trg_factoring_interest
  after insert or update of factoring_status on public.profiles
  for each row when (new.factoring_status = 'interested')
  execute function app_private.trg_factoring_interest();
