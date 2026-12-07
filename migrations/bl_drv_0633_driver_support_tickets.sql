-- bl_drv_0633 — a driver can raise and list his own Support tickets (7 Dec 2026, owner's request)
--
-- Found by the native rpc-check sweep (mobile/tools/rpc-check/README.md): the carrier portal shows Support to a driver
-- (web driver-mode.js + native driverNav; `support.chat` is a CORE driver permission), but both RPCs looked up only
-- the org the caller OWNS, so a driver got "not a carrier account": "Failed to load." under Your tickets, and sending
-- a ticket failed. Web and native call the same two functions, so this one server change fixes both.
--
-- Rules:
--  * Owner: unchanged lookup (organizations.owner_user_id). His list now shows the org's pocket tickets he raised
--    himself (created_by null = older rows also stay visible) — not his drivers' tickets: a driver may write to
--    LoadBoot about his own carrier, so a driver's ticket is between him and LoadBoot staff.
--  * Driver: an ACTIVE driver membership of a carrier org, then app_private.driver_gate, which reads
--    app_private.driver_rpc_policy (rows added below: both RPCs -> 'support.chat', a CORE permission, so every
--    driver has it) and refuses a closed carrier like every other driver RPC. He sees only the tickets he raised.
--    (support.chat had no RPC mapped before this; without a policy row the gate denies every driver.)
--  * The ticket row is the same shape as before (channel 'pocket', category 'carrier', related carrier org), so it
--    lands in CC Support like any carrier ticket; requester_email is the driver's own, and the event says who raised it.

create or replace function public.cc_pocket_raise_issue(p_subject text, p_body text default null::text)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
declare v_org uuid; v_role text := 'owner'; v_email text; v_id uuid; v_ref text;
begin
  select id into v_org from public.organizations where owner_user_id=auth.uid() and kind='carrier' limit 1;
  if v_org is null then
    select om.org_id into v_org from public.organization_memberships om join public.organizations o on o.id=om.org_id
     where om.user_id=auth.uid() and om.status='active' and om.member_role='driver' and o.kind='carrier'
     order by om.created_at limit 1;
    if v_org is not null then
      perform app_private.driver_gate(v_org);  -- policy row below: support.chat; also refuses closed carriers
      v_role := 'driver';
    end if;
  end if;
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  if coalesce(btrim(p_subject),'')='' then raise exception 'subject required' using errcode='22023'; end if;
  select email into v_email from public.profiles where id=auth.uid();
  insert into app_private.support_tickets(subject,body,requester_email,channel,category,priority,status,related_type,related_id,created_by)
    values (left(p_subject,200), left(coalesce(p_body,''),5000), v_email, 'pocket', 'carrier', 'normal', 'open', 'carrier', v_org::text, auth.uid())
    returning id, ref into v_id, v_ref;
  perform app_private.emit_event('ticket.created','support_ticket',v_id::text, jsonb_build_object('ref',v_ref,'priority','normal','source','pocket','raised_by',v_role));
  return v_id; end; $function$;

create or replace function public.cc_pocket_my_issues(p_limit integer default 30)
 returns table(id uuid, ref text, subject text, status text, created_at timestamp with time zone)
 language plpgsql
 stable security definer
 set search_path to 'app_private, public'
as $function$
declare v_org uuid; v_driver boolean := false; v_l int := least(greatest(coalesce(p_limit,30),1),100);
begin
  select o.id into v_org from public.organizations o where o.owner_user_id=auth.uid() and o.kind='carrier' limit 1;
  if v_org is null then
    select om.org_id into v_org from public.organization_memberships om join public.organizations o on o.id=om.org_id
     where om.user_id=auth.uid() and om.status='active' and om.member_role='driver' and o.kind='carrier'
     order by om.created_at limit 1;
    if v_org is not null then
      perform app_private.driver_gate(v_org);  -- policy row below: support.chat; also refuses closed carriers
      v_driver := true;
    end if;
  end if;
  if v_org is null then raise exception 'not a carrier account' using errcode='42501'; end if;
  return query select t.id,t.ref,t.subject,t.status,t.created_at from app_private.support_tickets t
    where t.related_type='carrier' and t.related_id=v_org::text and t.channel='pocket'
      and (case when v_driver then t.created_by = auth.uid() else (t.created_by is null or t.created_by = auth.uid()) end)
    order by t.created_at desc limit v_l; end; $function$;

insert into app_private.driver_rpc_policy(rpc_name, perm_key, note) values
  ('cc_pocket_raise_issue', 'support.chat', 'bl_drv_0633: Support > Raise an issue'),
  ('cc_pocket_my_issues',   'support.chat', 'bl_drv_0633: Support > Your tickets (own only)')
on conflict (rpc_name) do update set perm_key = excluded.perm_key, note = excluded.note;

-- same ACL as before, written out (CLAUDE.md §4: never leave a public function to the default ACL)
revoke execute on function public.cc_pocket_raise_issue(text, text) from public, anon;
revoke execute on function public.cc_pocket_my_issues(integer) from public, anon;
grant execute on function public.cc_pocket_raise_issue(text, text) to authenticated;
grant execute on function public.cc_pocket_my_issues(integer) to authenticated;
