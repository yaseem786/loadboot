-- bl_acct_0700b — DATA FIX (prod, owner runs it): hide the organizations of already-completed deletions.
--
-- Before bl_acct_0700, completing a deletion erased the person but left their organization 'active', and one of them
-- (named "Deleted account") was still broker_visible = true. bl_acct_0700 fixes it for every future deletion; this
-- closes the ones already done. On 14 Dec 2026 this matched 3 organizations on prod (1 broker-visible).
-- Run after bl_acct_0700. Safe to re-run.

begin;

update public.organizations o
   set status = 'closed', broker_visible = false, updated_at = now()
  from app_private.account_deletion_requests r
 where r.status = 'completed'
   and o.owner_user_id = r.user_id
   and o.kind <> 'internal'
   and (o.status is distinct from 'closed' or o.broker_visible);

-- expect 0 rows
select o.id, o.name, o.status, o.broker_visible
  from public.organizations o join app_private.account_deletion_requests r on r.user_id = o.owner_user_id
 where r.status = 'completed' and o.kind <> 'internal' and (o.status <> 'closed' or o.broker_visible);

commit;
