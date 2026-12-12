-- bl_ui_0649 — voice notes keep the REAL shape of the recording (11 Dec 2026, owner: "asal awaaz wali wave").
--
-- Until now the WhatsApp-style player (bl_ui_0648) drew a wave from the note's id: same note, same wave, but not
-- its real loudness. The phone/browser that records the note now measures it (native: the recorder's metering;
-- web: the recorded file, decoded) and sends it with the attachment as `wave`:
--   32 characters, each 0-9 / a-f = the loudness of one bar (0 = silence, f = loudest), left to right.
-- dispatcher_thread_send kept only path/kind/mime/size/name/dur; it now also keeps `wave`, checked here: exactly 32
-- lower-case hex characters on an audio attachment, anything else is dropped (null). Old notes, and WhatsApp
-- notes, have no wave: the player falls back to the id-seeded wave (web also measures the file it plays).
--
-- No new function, no new grant: one anchor in dispatcher_thread_send is replaced, the same way bl_disp_0647 did.

do $$
declare v_def text; v_new text;
begin
  v_def := pg_get_functiondef('public.dispatcher_thread_send(uuid, text, uuid, text, jsonb)'::regprocedure);
  if position('''wave''' in v_def) > 0 then return; end if;   -- already patched
  v_new := replace(v_def,
    $a$least((v_e->>'dur')::numeric, 600) else null end);$a$,
    $a$least((v_e->>'dur')::numeric, 600) else null end,
        'wave', case when v_kind = 'audio' and (v_e->>'wave') ~ '^[0-9a-f]{32}$' then v_e->>'wave' else null end);$a$);
  if v_new = v_def then raise exception 'bl_ui_0649: dispatcher_thread_send anchor not found'; end if;
  execute v_new;
end $$;
revoke all on function public.dispatcher_thread_send(uuid, text, uuid, text, jsonb) from public, anon;
grant execute on function public.dispatcher_thread_send(uuid, text, uuid, text, jsonb) to authenticated;
