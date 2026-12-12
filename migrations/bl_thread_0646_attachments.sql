-- bl_thread_0646 - photos, files and voice notes in the shared dispatcher thread (owner ask, 10 Dec 2026).
-- Until now a thread message was text only. This adds:
--   1. a private bucket `thread-media` (12 MB a file; images, PDF, audio) - path <assignment>/<sender uid>/<file>
--   2. storage policies: only the people of that thread (carrier, its dispatcher, LoadBoot staff) may read; a person
--      may only write under their own uid. Nobody can update or delete through the API.
--   3. dispatcher_messages.attachments (jsonb array, at most 4)
--   4. dispatcher_thread_send takes p_attachments - every path is checked on the server (right thread, own folder,
--      the object really exists); kind / mime / size are read from storage, never trusted from the client
--   5. dispatcher_thread_list returns the attachments
-- No new anon surface: the new helper lives in app_private; the re-created send is revoked from public + anon.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thread-media', 'thread-media', false, 12582912,
  array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf',
        'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/aac','audio/x-m4a','audio/m4a','audio/wav','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function app_private.thread_media_can_touch(p_name text)
 returns boolean language plpgsql stable security definer set search_path to 'app_private', 'public'
as $function$
declare v_id uuid; v_org uuid;
begin
  if auth.uid() is null then return false; end if;
  begin v_id := (storage.foldername(p_name))[1]::uuid; exception when others then return false; end;
  select carrier_org_id into v_org from app_private.dispatcher_assignments where id = v_id;
  if v_org is null then return false; end if;
  return app_private.disp_role_for(v_org) is not null;   -- the same test the thread itself uses
end $function$;
revoke all on function app_private.thread_media_can_touch(text) from public, anon;
grant execute on function app_private.thread_media_can_touch(text) to authenticated, service_role;

drop policy if exists "thread media read" on storage.objects;
create policy "thread media read" on storage.objects for select to authenticated
  using (bucket_id = 'thread-media' and app_private.thread_media_can_touch(name));
drop policy if exists "thread media insert" on storage.objects;
create policy "thread media insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'thread-media' and (storage.foldername(name))[2] = ((select auth.uid()))::text and app_private.thread_media_can_touch(name));

alter table app_private.dispatcher_messages add column if not exists attachments jsonb;
alter table app_private.dispatcher_messages drop constraint if exists dispatcher_messages_attachments_chk;
alter table app_private.dispatcher_messages add constraint dispatcher_messages_attachments_chk
  check (attachments is null or (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) between 1 and 4));

-- what a message with no words is called in a notification / a quoted reply
create or replace function app_private.thread_att_label(p_att jsonb)
 returns text language sql immutable set search_path to 'app_private', 'public'
as $function$
  select case when p_att is null or jsonb_typeof(p_att) <> 'array' or jsonb_array_length(p_att) = 0 then ''
    when p_att->0->>'kind' = 'audio' then 'Voice message'
    when p_att->0->>'kind' = 'image' then case when jsonb_array_length(p_att) > 1 then jsonb_array_length(p_att)::text || ' photos' else 'Photo' end
    else 'File: ' || coalesce(nullif(p_att->0->>'name',''), 'attachment') end;
$function$;
revoke all on function app_private.thread_att_label(jsonb) from public, anon;
grant execute on function app_private.thread_att_label(jsonb) to authenticated, service_role;

drop function if exists public.dispatcher_thread_send(uuid, text, uuid, text);
create function public.dispatcher_thread_send(p_assignment uuid, p_body text, p_reply_to uuid default null, p_dept text default null, p_attachments jsonb default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare v_a record; v_role text; v_id uuid; v_owner uuid; v_from text; v_urgent boolean; v_dept text;
  v_body text := coalesce(btrim(p_body), ''); v_att jsonb := null; v_e jsonb; v_path text; v_meta jsonb; v_mime text; v_kind text; v_text text;
begin
  if p_attachments is not null and jsonb_typeof(p_attachments) = 'array' and jsonb_array_length(p_attachments) > 0 then
    if jsonb_array_length(p_attachments) > 4 then return jsonb_build_object('error','at most 4 attachments in one message'); end if;
    v_att := '[]'::jsonb;
  end if;
  if v_body = '' and v_att is null then return jsonb_build_object('error','empty message'); end if;
  if length(v_body) > 4000 then return jsonb_build_object('error','message is longer than 4000 characters'); end if;
  select * into v_a from app_private.dispatcher_assignments where id = p_assignment;
  if v_a.id is null then return jsonb_build_object('error','not found'); end if;
  if v_a.status <> 'active' and not app_private.disp_is_staff() then return jsonb_build_object('error','this assignment is ' || v_a.status); end if;
  v_role := app_private.disp_role_for(v_a.carrier_org_id);
  if v_role is null then return jsonb_build_object('error','not authorized'); end if;
  if p_reply_to is not null and not exists (select 1 from app_private.dispatcher_messages where id = p_reply_to and carrier_org_id = v_a.carrier_org_id) then
    return jsonb_build_object('error','the message you replied to is not in this thread');
  end if;
  if v_role = 'staff' then
    v_dept := coalesce(nullif(btrim(p_dept),''), 'support');
    if v_dept not in ('support','dispatch_ops','compliance','billing','safety') then return jsonb_build_object('error','unknown department'); end if;
  end if;
  if v_att is not null then
    for v_e in select * from jsonb_array_elements(p_attachments) loop
      v_path := v_e->>'path';
      -- this thread, the sender's own folder, and really uploaded
      if v_path is null or position(p_assignment::text || '/' || auth.uid()::text || '/' in v_path) <> 1 or v_path ~ '\.\.' then
        return jsonb_build_object('error','attachment is not in this thread');
      end if;
      select metadata into v_meta from storage.objects where bucket_id = 'thread-media' and name = v_path;
      if not found then return jsonb_build_object('error','attachment was not uploaded'); end if;
      v_mime := lower(coalesce(v_meta->>'mimetype', ''));
      v_kind := case when v_mime like 'image/%' then 'image' when v_mime like 'audio/%' or v_mime = 'video/webm' then 'audio' else 'file' end;
      v_att := v_att || jsonb_build_object('path', v_path, 'kind', v_kind, 'mime', v_mime,
        'size', coalesce(nullif(v_meta->>'size','')::bigint, 0),
        'name', left(regexp_replace(coalesce(v_e->>'name',''), '[\r\n\t]', ' ', 'g'), 120),
        'dur', case when v_kind = 'audio' and (v_e->>'dur') ~ '^\d+(\.\d+)?$' then least((v_e->>'dur')::numeric, 600) else null end);
    end loop;
  end if;
  v_text := case when v_body <> '' then v_body else app_private.thread_att_label(v_att) end;   -- what notifications say
  insert into app_private.dispatcher_messages (assignment_id, carrier_org_id, sender_user, sender_role, body, reply_to, sender_dept, attachments)
    values (p_assignment, v_a.carrier_org_id, auth.uid(), v_role, case when v_body <> '' then p_body else '' end, p_reply_to, v_dept, v_att) returning id into v_id;
  insert into app_private.dispatcher_thread_reads(assignment_id, user_id, read_at) values (p_assignment, auth.uid(), now()) on conflict (assignment_id, user_id) do update set read_at = now();
  select owner_user_id into v_owner from public.organizations where id = v_a.carrier_org_id;
  v_from := case v_role when 'dispatcher' then coalesce((select full_name from app_private.dispatcher_profiles where user_id = auth.uid()), 'your dispatcher') when 'staff' then app_private.disp_dept_label(v_dept) else 'the carrier' end;
  v_urgent := v_body ~* '(urgent|breakdown|accident|refus|cancel|detention|late|emergency|police|damage)';
  if v_role <> 'dispatcher' then
    perform app_private.disp_notify(v_a.dispatcher_user_id, 'dispatcher', 'dispatcher.thread', 'Message from ' || v_from, left(v_text, 300), '/app/agent/#dashboard', true);
  end if;
  if v_role <> 'carrier' and v_owner is not null then
    perform app_private.disp_notify(v_owner, 'carrier', 'dispatcher.thread', 'Message from ' || v_from, left(v_text, 300), '/app/carrier/', true);
  end if;
  if v_role <> 'staff' then
    perform app_private.disp_notify(null, 'staff', case when v_urgent then 'dispatcher.thread.exception' else 'dispatcher.thread' end,
      (case when v_urgent then 'URGENT thread message from ' else 'Thread: ' end) || v_from || ' · ' || (select name from public.organizations where id = v_a.carrier_org_id), left(v_text, 300), '/app/command-center/#dispatchers?assignment=' || p_assignment::text, v_urgent);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'role', v_role, 'dept', v_dept, 'attachments', v_att);
end $function$;
revoke all on function public.dispatcher_thread_send(uuid, text, uuid, text, jsonb) from public, anon;
grant execute on function public.dispatcher_thread_send(uuid, text, uuid, text, jsonb) to authenticated, service_role;

-- dispatcher_thread_list: patch the live definition (two anchors) instead of retyping it
do $do$
declare v_def text; v_new text;
begin
  select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'dispatcher_thread_list';
  if v_def is null then raise exception 'dispatcher_thread_list not found'; end if;
  if position('''attachments''' in v_def) > 0 then return; end if;   -- already patched
  if position('''body'', m.body, ''at'', m.created_at,' in v_def) = 0 or position('''body'', left(q.body, 160))' in v_def) = 0 then
    raise exception 'dispatcher_thread_list: anchors not found';
  end if;
  v_new := replace(v_def, '''body'', m.body, ''at'', m.created_at,', '''body'', m.body, ''attachments'', m.attachments, ''at'', m.created_at,');
  v_new := replace(v_new, '''body'', left(q.body, 160))', '''body'', left(coalesce(nullif(q.body, ''''), app_private.thread_att_label(q.attachments)), 160))');
  execute v_new;
end $do$;
