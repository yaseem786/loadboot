-- bl_ui_0650 — translate a message in the dispatcher thread (11 Dec 2026, owner: "jis trha tik tok mn option ata
-- translate message"; preview approved: claude/preview-translate/).
--
-- Every user picks their own reading language once (user_msg_lang). "🌐 Translate" under a message asks the edge
-- function thread-translate, which:
--   1. calls thread_translate_source WITH THE USER'S OWN JWT: the same read check as dispatcher_thread_list
--      (disp_role_for the message's carrier; a guard-held message only for its sender or staff), the language check,
--      a daily cap per user, and the cached translation if there is one;
--   2. on a miss asks Claude (claude-haiku-5-5) and files the answer with thread_translate_store (service role only).
-- A translation is kept per (message, language), so the second reader of the same message in the same language
-- costs nothing. Translations die with their message (on delete cascade).
--
-- Languages (the ones carriers speak; the owner's list): en, pa (Punjabi), ur-Latn (Roman Urdu), ur, hi, es, ru, uk, uz.
-- New public functions: msg_lang_get, msg_lang_set, thread_translate_source (authenticated) and thread_translate_store
-- (service_role). None is anon-executable: the anon SECURITY DEFINER list stays 36 prod / 35 staging.

create or replace function app_private.msg_lang_ok(p text) returns boolean
  language sql immutable set search_path = '' as
$$ select p in ('en','pa','ur-Latn','ur','hi','es','ru','uk','uz') $$;

create table if not exists app_private.user_msg_lang (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  lang       text not null check (app_private.msg_lang_ok(lang)),
  updated_at timestamptz not null default now()
);

create table if not exists app_private.dispatcher_message_translations (
  message_id uuid not null references app_private.dispatcher_messages(id) on delete cascade,
  lang       text not null check (app_private.msg_lang_ok(lang)),
  body       text not null,
  src_lang   text,
  model      text,
  by_user    uuid,
  created_at timestamptz not null default now(),
  primary key (message_id, lang)
);
create index if not exists dispatcher_message_translations_by_user_idx on app_private.dispatcher_message_translations (by_user, created_at);
alter table app_private.user_msg_lang enable row level security;
alter table app_private.dispatcher_message_translations enable row level security;

-- my reading language (null = not chosen yet)
create or replace function public.msg_lang_get() returns text
  language sql stable security definer set search_path = app_private, public as
$$ select lang from app_private.user_msg_lang where user_id = auth.uid() $$;

create or replace function public.msg_lang_set(p_lang text) returns jsonb
  language plpgsql security definer set search_path = app_private, public as
$$
begin
  if auth.uid() is null then return jsonb_build_object('error', 'sign in again'); end if;
  if p_lang is null then
    delete from app_private.user_msg_lang where user_id = auth.uid();
    return jsonb_build_object('lang', null);
  end if;
  if not app_private.msg_lang_ok(p_lang) then return jsonb_build_object('error', 'unknown language'); end if;
  insert into app_private.user_msg_lang (user_id, lang) values (auth.uid(), p_lang)
    on conflict (user_id) do update set lang = excluded.lang, updated_at = now();
  return jsonb_build_object('lang', p_lang);
end $$;

-- may this user read this message? → its text (+ the kept translation, if any). Called by thread-translate with the
-- caller's JWT. 300 new translations per user per day (cached ones are free and not counted).
create or replace function public.thread_translate_source(p_message uuid, p_lang text) returns jsonb
  language plpgsql stable security definer set search_path = app_private, public as
$$
declare v_m record; v_role text; v_t record; v_used int;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'sign in again'); end if;
  if not app_private.msg_lang_ok(p_lang) then return jsonb_build_object('error', 'unknown language'); end if;
  select * into v_m from app_private.dispatcher_messages where id = p_message;
  if v_m.id is null then return jsonb_build_object('error', 'not found'); end if;
  v_role := app_private.disp_role_for(v_m.carrier_org_id);
  if v_role is null then return jsonb_build_object('error', 'not authorized'); end if;
  if v_m.guard_hold is not null and v_m.sender_user is distinct from auth.uid() and v_role <> 'staff' then
    return jsonb_build_object('error', 'not found');
  end if;
  if coalesce(btrim(v_m.body), '') = '' then return jsonb_build_object('error', 'nothing to translate'); end if;
  select body, src_lang into v_t from app_private.dispatcher_message_translations where message_id = p_message and lang = p_lang;
  if v_t.body is not null then
    return jsonb_build_object('body', v_m.body, 'cached', jsonb_build_object('text', v_t.body, 'src', v_t.src_lang));
  end if;
  select count(*) into v_used from app_private.dispatcher_message_translations where by_user = auth.uid() and created_at > now() - interval '1 day';
  if v_used >= 300 then return jsonb_build_object('error', 'daily limit reached, try again tomorrow'); end if;
  return jsonb_build_object('body', left(v_m.body, 4000), 'cached', null, 'user', auth.uid());
end $$;

-- keep a translation (service role only: the edge function, after Claude answered)
create or replace function public.thread_translate_store(p_message uuid, p_lang text, p_text text, p_src text, p_model text, p_user uuid)
  returns void language plpgsql security definer set search_path = app_private, public as
$$
begin
  if not app_private.msg_lang_ok(p_lang) or coalesce(btrim(p_text), '') = '' then return; end if;
  insert into app_private.dispatcher_message_translations (message_id, lang, body, src_lang, model, by_user)
    values (p_message, p_lang, left(p_text, 8000), left(p_src, 40), left(p_model, 60), p_user)
    on conflict (message_id, lang) do nothing;
end $$;

revoke all on function public.msg_lang_get() from public, anon;
revoke all on function public.msg_lang_set(text) from public, anon;
revoke all on function public.thread_translate_source(uuid, text) from public, anon;
revoke all on function public.thread_translate_store(uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.msg_lang_get() to authenticated;
grant execute on function public.msg_lang_set(text) to authenticated;
grant execute on function public.thread_translate_source(uuid, text) to authenticated;
grant execute on function public.thread_translate_store(uuid, text, text, text, text, uuid) to service_role;
