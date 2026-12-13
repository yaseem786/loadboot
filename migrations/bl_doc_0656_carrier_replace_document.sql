-- bl_doc_0656 — "Change" on an uploaded file replaces that file instead of leaving two in review
-- 2026-12-13 · Claude · staging first; prod on the owner's yes
--
-- WHY (owner, Beta, 13 Dec): he uploaded a Notice of Assignment in onboarding, pressed Change on it and picked
--   another file - two NOA rows stood in review. app_private.sync_doc_upload_compliance only supersedes the previous
--   file for a type that has a compliance requirement (authority, insurance, mcs150, safety, bank_check ...). 'noa'
--   and 'other' have none, so nothing retired the old row, and a carrier has INSERT only on public.documents.
--
-- WHAT: public.carrier_replace_document(p_old) - called by the portal after the NEW file is saved. It retires the
--   caller's own PENDING document, and only when
--     - a newer pending document from the same carrier exists (so it can never be used to just delete; the type is
--       not compared - the upload check may file the new one under another type, e.g. 'other' -> 'noa'), and
--     - no compliance requirement points at it (bl_doc_0539b keeps the previous file on purpose when the newcomer
--       looks like a different kind of document; that decision stays with the trigger and staff).
--   Anything else returns ok=false and changes nothing. No table change, no grant to anon.
--
-- ROLLBACK: drop function public.carrier_replace_document(uuid);

create or replace function public.carrier_replace_document(p_old uuid)
 returns jsonb language plpgsql security definer set search_path to 'public', 'app_private'
as $function$
declare v_uid uuid := auth.uid(); d record;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_signed_in'); end if;
  select id, carrier_id, type, status, created_at into d from public.documents where id = p_old for update;
  if d.id is null or d.carrier_id <> v_uid then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if d.status <> 'pending' then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  if not exists (select 1 from public.documents n where n.carrier_id = v_uid and n.id <> d.id
                   and n.status = 'pending' and n.created_at > d.created_at) then
    return jsonb_build_object('ok', false, 'reason', 'no_newer_file');
  end if;
  if exists (select 1 from app_private.carrier_compliance c where c.document_id = d.id) then
    return jsonb_build_object('ok', false, 'reason', 'on_requirement');
  end if;
  update public.documents set status = 'superseded', review_note = 'Replaced by the carrier with a newer file'
   where id = d.id;
  return jsonb_build_object('ok', true);
end; $function$;

revoke execute on function public.carrier_replace_document(uuid) from public, anon;
grant execute on function public.carrier_replace_document(uuid) to authenticated;
