-- bl_mail_0643 — CC Mailbox: "Send again" on a message that was not delivered.
-- bl_mail_0639 marks a reply 'failed' when it bounced, was dead-lettered or could not be sent; until now the only way
-- to retry was to retype it. public.cc_mail_resend(p_id) queues the SAME message again:
--   • same permission (comm.manage), thread check, attachment check and unsubscribe gate as cc_mail_send - an address
--     that is blocked stays blocked and the gate's own sentence is shown;
--   • a NEW delivery row, key 'mailreply:<id>:again:<n>' (the failed row stays as the record of what happened;
--     mail_delivery_outcome reads the message id from the start of the key, so the outcome still lands on the message);
--   • the message goes back to 'sent' with send_error cleared, the worker is kicked, and the action is audited.
-- Not anon-executable: revoked from public and anon, granted to authenticated (the function checks comm.manage itself).
-- ROLLBACK: drop function public.cc_mail_resend(uuid);

create or replace function public.cc_mail_resend(p_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private, public'
as $function$
declare v_d record; v_tpl text; v_gate jsonb; v_prefix text; v_att jsonb; v_n int; v_key text;
begin
  if not public.has_global_permission('comm.manage') then
    raise exception 'not authorized to send mail' using errcode = '42501';
  end if;

  select * into v_d from app_private.mail_messages where id = p_id for update;
  if v_d.id is null then
    raise exception 'message not found' using errcode = '22023';
  end if;
  perform app_private.mail_assert_thread(v_d.thread_key);
  if v_d.direction <> 'out' or v_d.status <> 'failed' then
    return jsonb_build_object('ok', false, 'reason', 'only a message that was not delivered can be sent again', 'status', v_d.status);
  end if;
  if coalesce(btrim(v_d.peer_email), '') = '' then
    raise exception 'message has no recipient' using errcode = '22023';
  end if;

  -- An earlier "Send again" that is still on its way: do not queue a second copy.
  if exists (select 1 from app_private.message_deliveries d
              where d.idempotency_key like 'mailreply:' || v_d.id::text || '%'
                and d.status in ('queued', 'scheduled', 'claimed')) then
    return jsonb_build_object('ok', false, 'reason', 'this message is already being sent');
  end if;

  v_att := app_private.mail_attach_clean(v_d.attachments);

  select b.tpl_prefix into v_prefix from app_private.mail_boxes b where b.address = lower(v_d.mailbox);
  v_tpl := coalesce(v_prefix, 'mail.')
           || case when v_d.mail_class = 'compose' then 'compose' else 'reply' end;

  v_gate := app_private.email_gate(v_tpl, lower(btrim(v_d.peer_email)), null);
  if v_gate is not null and (v_gate->>'allowed') = 'false' then
    raise exception '%', coalesce(v_gate->>'reason', 'This address has unsubscribed from this kind of email.')
      using errcode = 'P0001', hint = 'unsubscribed';
  end if;

  select count(*) into v_n from app_private.message_deliveries d
   where d.idempotency_key like 'mailreply:' || v_d.id::text || '%';
  v_key := 'mailreply:' || v_d.id::text || ':again:' || v_n::text;

  perform app_private.sys_email(v_d.peer_email, v_tpl, v_d.subject, v_d.body_html, null, v_key);

  if v_att is not null then
    update app_private.message_deliveries
       set meta = meta || jsonb_build_object('attachments', v_att)
     where idempotency_key = v_key and status in ('queued', 'scheduled');
  end if;
  if not exists (select 1 from app_private.message_deliveries d
                  where d.idempotency_key = v_key and d.status in ('queued', 'scheduled')
                    and (v_att is null or d.meta ? 'attachments')) then
    raise exception 'This email was not queued (blocked or switched off in the email catalog). Nothing went out.'
      using errcode = 'P0001';
  end if;

  update app_private.mail_messages
     set status = 'sent', sent_at = now(), sent_by = auth.uid(), send_error = null
   where id = v_d.id;

  perform app_private.delivery_worker_kick();

  perform app_private.log_audit(
    'comm.mail_sent', 'mail_message', v_d.id::text, null,
    'sent again to ' || v_d.peer_email || ' after: ' || coalesce(v_d.send_error, 'not delivered'),
    jsonb_build_object('thread_key', v_d.thread_key, 'mailbox', v_d.mailbox, 'template_key', v_tpl,
                       'subject', v_d.subject, 'resend', true, 'delivery_key', v_key,
                       'attachments', coalesce(jsonb_array_length(v_att), 0)), null);

  return jsonb_build_object('ok', true, 'id', v_d.id, 'to', v_d.peer_email, 'template_key', v_tpl,
                            'attachments', coalesce(jsonb_array_length(v_att), 0));
end;
$function$;

revoke execute on function public.cc_mail_resend(uuid) from public, anon;
grant execute on function public.cc_mail_resend(uuid) to authenticated, service_role;
