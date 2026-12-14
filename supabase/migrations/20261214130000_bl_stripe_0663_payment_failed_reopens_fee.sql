-- bl_stripe_0663 — a failed / returned Stripe payment reopens the fee instead of crashing the webhook.
--
-- cc_fee_invoice_mark_unpaid wrote pay_transfers.status='failed', which pay_transfers_status_check
-- (sent|received|disputed) rejects. Any invoice.payment_failed / invoice.marked_uncollectible for an
-- invoice that already had a platform_fee transfer row made the webhook 500 and Stripe retry for days,
-- and the invoice never went back to unpaid.
--
-- A new 'failed' status would be wrong too: the carrier and partner UIs treat "no transfer row" as
-- "still owed", so a failed row would hide the fee. Instead the row Stripe created (method stripe_*)
-- is removed and its full content kept in the audit log. A row the carrier recorded themselves
-- (Zelle, check… method not stripe_*) is left alone — that claim is theirs, not Stripe's.

do $$
declare d text := pg_get_functiondef('public.cc_fee_invoice_mark_unpaid(text,text,text)'::regprocedure);
  a_old text := $a$  update app_private.pay_transfers set status='failed', note=coalesce(p_reason,'stripe payment failed')
   where kind='platform_fee' and ref_id=i.id;$a$;
  a_new text := $a$  -- bl_stripe_0663: drop the Stripe-made transfer so the fee shows as owed again; keep it in the audit
  with gone as (
    delete from app_private.pay_transfers
     where kind='platform_fee' and ref_id=i.id and coalesce(method,'') like 'stripe%'
    returning to_jsonb(pay_transfers.*) as row
  )
  select coalesce(jsonb_agg(row), '[]'::jsonb) into v_gone from gone;$a$;
  a_log_old text := $a$jsonb_build_object('invoice_no',i.invoice_no,'stripe_status',p_stripe_status));$a$;
  a_log_new text := $a$jsonb_build_object('invoice_no',i.invoice_no,'stripe_status',p_stripe_status,'removed_transfers',v_gone));$a$;
begin
  if position(a_old in d) = 0 or position(a_log_old in d) = 0 or position('declare i record;' in d) = 0 then
    raise exception 'bl_stripe_0663: cc_fee_invoice_mark_unpaid anchors not found';
  end if;
  d := replace(d, a_old, a_new);
  d := replace(d, a_log_old, a_log_new);
  d := replace(d, 'declare i record;', 'declare i record; v_gone jsonb;');
  execute d;
end $$;
