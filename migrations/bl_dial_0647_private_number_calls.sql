-- bl_dial_0647 — a caller who hides their number ("Private number") must still ring Riley / the dispatcher
--
-- Found 10 Dec 2026: an inbound PSTN call to the contact line arrived with from = "Anonymous@208.69.81.40"
-- (caller id withheld; calling_party_type = pstn, attestation A — a normal phone call, not a SIP scan).
-- dial_e164() cannot make a number out of that, so v_from is NULL and three things went wrong:
--   1. the transfer to Riley / the dispatcher's browser / the fallback number was sent with
--      from = "Anonymous@<ip>". That is not a caller id Telnyx can present, the transfer does not go out, and
--      the caller dropped into voicemail in under a second without anybody's phone ringing.
--   2. Command Center showed the raw "Anonymous@<ip>" string as the caller.
--   3. a callback was filed for a "number" nobody can call back.
--
-- This patch (anchor replace on the live definition — prod and staging bodies differ elsewhere):
--   * transfers for a hidden caller present OUR OWN line as the caller id (same as the mobile forward already does);
--   * the call is stored with counterparty 'Private number';
--   * no callback for a hidden caller who was only missed / forwarded (there is nothing to call back);
--     a voicemail from a hidden caller still files one ('Private number', reason voicemail) so it can be listened to —
--     unless Telnyx transcribed the voicemail and every transcript came back empty (silence).
-- Callers with a normal number: nothing changes (every new expression is coalesce(<old value>, …) or guarded by
-- from_number is null).
--
-- No new function, no grant change: public.dialer_hook_event stays service_role-only (anon surface unchanged).

do $mig$
declare
  v_oid oid := 'public.dialer_hook_event(jsonb,boolean)'::regprocedure;
  s text := pg_get_functiondef(v_oid);
  r record;
  n int;
begin
  for r in
    select * from (values
      -- (1) stored caller label, both inserts into dialer_calls
      (2, $a$coalesce(v_from, pl->>'from'), 'ringing'$a$,
          $b$coalesce(v_from, 'Private number'), 'ringing'$b$),
      -- (2) transfer to Riley on the contact line
      (1, $a$'to', v_riley, 'from', coalesce(v_from, pl->>'from'),$a$,
          $b$'to', v_riley, 'from', coalesce(v_from, v_to),$b$),
      -- (3) transfer to the dispatcher's browser
      (1, $a$'from', coalesce(v_from, pl->>'from'), 'timeout_secs', cfg.ring_timeout_secs$a$,
          $b$'from', coalesce(v_from, ln.phone_e164, v_to), 'timeout_secs', cfg.ring_timeout_secs$b$),
      -- (4) transfer to the fallback number
      (1, $a$'to', cfg.fallback_number, 'from', c.counterparty,$a$,
          $b$'to', cfg.fallback_number, 'from', coalesce(c.from_number, c.to_number, c.counterparty),$b$),
      -- (5) hangup with nobody answering: no callback for a number that cannot be called
      (1, $a$if c.direction = 'inbound' and c.answered_at is null and not exists (select 1 from app_private.dialer_callbacks where call_id = c.id) then$a$,
          $b$if c.direction = 'inbound' and c.answered_at is null and c.from_number is not null and not exists (select 1 from app_private.dialer_callbacks where call_id = c.id) then$b$),
      -- (6) same at the fallback step
      (1, $a$if coalesce((act->>'fwd')::boolean, false) is not true and not exists (select 1 from app_private.dialer_callbacks where call_id = c.id) then$a$,
          $b$if coalesce((act->>'fwd')::boolean, false) is not true and c.from_number is not null and not exists (select 1 from app_private.dialer_callbacks where call_id = c.id) then$b$),
      -- (7) a voicemail from a hidden caller is still worth a row, unless it is known to be silence
      (1, $a$update app_private.dialer_callbacks set reason = 'voicemail' where call_id = c.id and status = 'open';$a$,
          $b$update app_private.dialer_callbacks set reason = 'voicemail' where call_id = c.id and status = 'open';
      if c.from_number is null and c.direction = 'inbound'
         and not exists (select 1 from app_private.dialer_callbacks where call_id = c.id)
         and (not exists (select 1 from app_private.dialer_webhook_log w where w.call_id = c.id and w.event_type = 'call.transcription')
              or exists (select 1 from app_private.dialer_webhook_log w where w.call_id = c.id and w.event_type = 'call.transcription'
                          and btrim(coalesce(w.payload->'payload'->'transcription_data'->>'transcript','')) <> '')) then
        insert into app_private.dialer_callbacks (dispatcher_user_id, call_id, number, contact_name, reason)
        values (c.dispatcher_user_id, c.id, 'Private number', c.contact_name, 'voicemail');
      end if;$b$)
    ) as t(expect, old, new)
  loop
    n := (length(s) - length(replace(s, r.old, ''))) / length(r.old);
    if n <> r.expect then
      raise exception 'bl_dial_0647: anchor found % time(s), expected %: %', n, r.expect, left(r.old, 70);
    end if;
    s := replace(s, r.old, r.new);
  end loop;
  execute s;
end
$mig$;

-- Existing rows: the two hidden-caller calls on record get the readable label, and their open callbacks
-- (nothing to call back; the 10 Dec voicemail was 15 s of silence) are dismissed. No-op where there are none.
update app_private.dialer_callbacks cb
   set status = 'dismissed', done_at = now(),
       note = coalesce(nullif(cb.note, '') || ' · ', '') || 'Private number, nothing to call back (bl_dial_0647)'
  from app_private.dialer_calls c
 where c.id = cb.call_id and cb.status = 'open'
   and c.direction = 'inbound' and c.from_number is null and c.counterparty like '%@%';

update app_private.dialer_callbacks cb
   set number = 'Private number'
  from app_private.dialer_calls c
 where c.id = cb.call_id and c.direction = 'inbound' and c.from_number is null and cb.number like '%@%';

update app_private.dialer_calls
   set counterparty = 'Private number', updated_at = now()
 where direction = 'inbound' and from_number is null and counterparty like '%@%';
