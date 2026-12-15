-- bl_onb_0658 — when the certificate of insurance is approved, the carrier is told he can add his truck
-- 2026-12-13 · Claude · staging first; prod on the owner's yes
--
-- WHY: since bl_onb_0657 the application is submitted with no truck on file, and a truck can only be added once the
--   certificate of insurance is verified (trg_fleet_truck_coi_gate, LB004). Nothing told the carrier when that moment
--   came: the "document approved" notice only counts documents, and fleet.no_truck waits for an active account and
--   every mandatory item. He had to find out by pressing Add truck again.
--
-- WHAT:
--   1. app_private.trg_coi_approved_add_truck + trigger on app_private.carrier_compliance: when insurance_coi turns
--      'valid' (and is not past its expiry) and the carrier has no truck, the owner gets ONE separate in-app notice
--      (template_key fleet.truck_unlocked, push follows by z_notification_push) that opens the Add truck form.
--      Not repeated while an unread one from the last 7 days exists. Respects lb.compdec_mute. Never blocks a decision.
--      A trigger function, not callable: execute is revoked from public, anon, authenticated all the same.
--   2. app_private.compliance_decision_notify: the "approved" email for insurance_coi gains one paragraph with the
--      Add truck link when no truck is on file. Same catalog key (document.reviewed.valid), so no second email and
--      no new catalog row. Patched in place at one anchor, because the staging and prod bodies differ elsewhere.
--   Safe to run twice.
--
-- ROLLBACK:
--   drop trigger if exists trg_coi_approved_add_truck on app_private.carrier_compliance;
--   drop function if exists app_private.trg_coi_approved_add_truck();
--   and in compliance_decision_notify cut the block between the two "-- bl_onb_0658" comment lines.

create or replace function app_private.trg_coi_approved_add_truck()
returns trigger
language plpgsql
security definer
set search_path to 'app_private', 'public'
as $function$
declare v_owner uuid;
begin
  begin
    if new.requirement_key = 'insurance_coi' and new.status = 'valid'
       and (tg_op = 'INSERT' or old.status is distinct from 'valid')
       and (new.expiry_date is null or new.expiry_date >= current_date)
       and coalesce(current_setting('lb.compdec_mute', true), '') <> '1'
       and not exists (select 1 from app_private.fleet_trucks t
                        where t.carrier_id = new.carrier_id
                          and coalesce(t.status, 'active') not in ('inactive', 'retired')) then
      select o.owner_user_id into v_owner
        from public.organizations o where o.id = new.carrier_id and o.kind = 'carrier';
      if v_owner is not null
         and not exists (select 1 from app_private.notifications n
                          where n.recipient_user = v_owner and n.template_key = 'fleet.truck_unlocked'
                            and n.read_at is null and n.created_at > now() - interval '7 days') then
        insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
        values ('carrier', v_owner, 'in_app', 'fleet.truck_unlocked',
          jsonb_build_object(
            'title', 'Your insurance is approved. You can add your truck now',
            'body',  'Open Fleet and add your truck: unit number, VIN, equipment and size. It takes about three minutes, and loads are matched to it.',
            'tone',  'action',
            'url',   '/app/carrier/#fleet/add-truck',
            'subject', new.carrier_id::text), 'sent', now());
      end if;
    end if;
  exception when others then null;   -- a notice must never block a compliance decision
  end;
  return new;
end
$function$;

revoke execute on function app_private.trg_coi_approved_add_truck() from public, anon, authenticated;

drop trigger if exists trg_coi_approved_add_truck on app_private.carrier_compliance;
create trigger trg_coi_approved_add_truck
  after insert or update of status on app_private.carrier_compliance
  for each row when (new.requirement_key = 'insurance_coi' and new.status = 'valid')
  execute function app_private.trg_coi_approved_add_truck();

do $mig$
declare
  v_def text;
  v_anchor text := E'    v_title := v_name || '' approved'';\n';
  v_add text := E'    -- bl_onb_0658: insurance approved and no truck on file - say that the truck can be added now\n'
    || E'    if p_req_key = ''insurance_coi'' and not exists (select 1 from app_private.fleet_trucks t\n'
    || E'         where t.carrier_id = p_org and coalesce(t.status, ''active'') not in (''inactive'', ''retired'')) then\n'
    || E'      v_left := v_left || ''<p style="margin:0 0 18px"><b>You can add your truck now.</b> Your insurance was the one thing a truck waits for. ''\n'
    || E'             || ''<a href="https://loadboot.com/app/carrier/#fleet/add-truck" style="color:#0883F7;font-weight:700">Add your truck &rarr;</a></p>'';\n'
    || E'    end if;\n'
    || E'    -- bl_onb_0658 end\n';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p where p.pronamespace = 'app_private'::regnamespace and p.proname = 'compliance_decision_notify';
  if v_def is null then raise exception 'compliance_decision_notify not found'; end if;
  if position('bl_onb_0658' in v_def) > 0 then return; end if;          -- already patched
  if (length(v_def) - length(replace(v_def, v_anchor, ''))) <> length(v_anchor) then
    raise exception 'bl_onb_0658: the anchor is not there exactly once - nothing changed';
  end if;
  v_def := replace(v_def, v_anchor, v_add || v_anchor);
  execute v_def;
end
$mig$;
