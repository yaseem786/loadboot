-- bl_stripe_0662 — LoadBoot and Stripe agree on paid / void, whichever side moves first.
--
-- (a) Staff settles a fee invoice by hand (cc_set_invoice_status paid|void, cc_invoice_void,
--     pay_confirm_received on a platform_fee transfer). Before this, the Stripe invoice stayed OPEN:
--     the carrier could still pay it from the hosted page and auto-pay could still charge it.
--     Now an AFTER UPDATE trigger queues a Stripe job: 'mark_paid_oob' (Stripe "paid out of band",
--     no money moves) or 'void_invoice'. stripe-worker v8 executes it; open autopay_charge jobs for
--     that invoice are cancelled here, and the worker also refuses create/charge on a settled invoice.
--     The webhook's own writes set stripe_status to 'paid'/'void' in the same UPDATE, so they never
--     re-trigger. An invoice whose ACH is 'processing' is left alone: the money is already moving.
--
-- (b) Someone voids the invoice in the Stripe dashboard. stripe-webhook handles invoice.voided
--     through cc_fee_invoice_mark_void below. (Stripe → Webhooks → endpoint must send invoice.voided.)
--
-- Also: cc_invoice_void now stores its reason in fin_invoices.void_reason (the void email reads it).

-- 1. new queue op ----------------------------------------------------------------------------------
alter table app_private.lb_stripe_queue drop constraint lb_stripe_queue_op_check;
alter table app_private.lb_stripe_queue add constraint lb_stripe_queue_op_check
  check (op = any (array['create_invoice','void_invoice','mark_paid_oob','autopay_charge','autopay_revoke']));

-- 2. trigger: a hand-made paid/void follows into Stripe -----------------------------------------------
create or replace function app_private.trg_fin_invoice_stripe_follow()
returns trigger language plpgsql security definer set search_path to 'app_private, public' as $$
declare v_op text;
begin
  if new.stripe_invoice_id is null
     or new.status is not distinct from old.status
     or new.status not in ('paid','void')
     or coalesce(new.stripe_status,'') in ('paid','void','processing') then
    return null;
  end if;
  v_op := case new.status when 'paid' then 'mark_paid_oob' else 'void_invoice' end;

  -- nothing may charge an invoice that is already settled
  update app_private.lb_stripe_queue
     set done_at = now(), last_error = 'cancelled: invoice ' || new.status || ' in LoadBoot'
   where invoice_id = new.id and op = 'autopay_charge' and done_at is null;

  if not exists (select 1 from app_private.lb_stripe_queue
                  where invoice_id = new.id and op = v_op and done_at is null) then
    insert into app_private.lb_stripe_queue(invoice_id, op, org_id) values (new.id, v_op, new.carrier_id);
  end if;

  perform app_private.log_audit('finance.stripe.follow','fin_invoice',new.id::text,null,
    format('invoice %s set %s in LoadBoot - Stripe %s queued', new.invoice_no, new.status, v_op),
    jsonb_build_object('invoice_no',new.invoice_no,'stripe_invoice',new.stripe_invoice_id,'op',v_op,
                       'stripe_status_before',new.stripe_status));
  return null;
end $$;
revoke execute on function app_private.trg_fin_invoice_stripe_follow() from public, anon, authenticated;

drop trigger if exists fin_invoice_stripe_follow on app_private.fin_invoices;
create trigger fin_invoice_stripe_follow after update of status on app_private.fin_invoices
  for each row execute function app_private.trg_fin_invoice_stripe_follow();

-- 3. webhook: invoice.voided ---------------------------------------------------------------------------
create or replace function public.cc_fee_invoice_mark_void(p_stripe_invoice_id text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $$
declare i record;
begin
  select * into i from app_private.fin_invoices where stripe_invoice_id = p_stripe_invoice_id for update;
  if i.id is null then return jsonb_build_object('ok', false, 'reason', 'unknown stripe invoice'); end if;

  if i.status = 'void' then
    update app_private.fin_invoices set stripe_status = 'void' where id = i.id;
    return jsonb_build_object('ok', true, 'already', true, 'invoice_no', i.invoice_no);
  end if;
  if i.status = 'paid' then
    -- LoadBoot already holds the money; never un-pay from a Stripe void. Record it and flag it.
    update app_private.fin_invoices set stripe_status = 'void' where id = i.id;
    perform app_private.log_audit('finance.invoice.void_conflict','fin_invoice',i.id::text,null,
      format('Stripe voided %s but LoadBoot has it PAID - left paid, check by hand', i.invoice_no),
      jsonb_build_object('invoice_no',i.invoice_no,'stripe_invoice',p_stripe_invoice_id));
    return jsonb_build_object('ok', true, 'conflict', 'paid_in_loadboot', 'invoice_no', i.invoice_no);
  end if;

  update app_private.fin_invoices
     set status = 'void', stripe_status = 'void',
         void_reason = coalesce(nullif(btrim(void_reason),''), coalesce(p_reason, 'Voided in Stripe'))
   where id = i.id;
  update app_private.lb_stripe_queue
     set done_at = now(), last_error = 'cancelled: invoice voided in Stripe'
   where invoice_id = i.id and op = 'autopay_charge' and done_at is null;

  perform app_private.log_audit('finance.invoice.void','fin_invoice',i.id::text,i.carrier_id,
    format('fee invoice %s voided in Stripe', i.invoice_no),
    jsonb_build_object('invoice_no',i.invoice_no,'stripe_invoice',p_stripe_invoice_id,'source','stripe'));
  return jsonb_build_object('ok', true, 'invoice_no', i.invoice_no);
end $$;
revoke execute on function public.cc_fee_invoice_mark_void(text, text) from public, anon, authenticated;
grant execute on function public.cc_fee_invoice_mark_void(text, text) to service_role;

-- 4. worker sees the LoadBoot status, so it never creates or charges a settled invoice ------------------
create or replace function public.cc_stripe_queue_take(p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path to 'app_private, public' as $function$
declare v jsonb;
begin
  with claimed as (
    update app_private.lb_stripe_queue q set attempts = q.attempts + 1
     where q.id in (select id from app_private.lb_stripe_queue
                     where done_at is null and run_after <= now()
                     order by created_at limit p_limit for update skip locked)
    returning q.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'job_id', c.id, 'op', c.op, 'attempts', c.attempts,
    'invoice_id', i.id, 'lb_status', i.status, 'invoice_no', i.invoice_no, 'fee', i.fee, 'gross', i.gross,
    'fee_pct', i.fee_pct, 'due_at', i.due_at, 'stripe_invoice_id', i.stripe_invoice_id,
    'carrier_id', coalesce(i.carrier_id, c.org_id),
    'carrier_name', (select name from public.organizations o where o.id = coalesce(i.carrier_id, c.org_id)),
    'carrier_email', (select u.email from public.organizations o
                        join auth.users u on u.id = o.owner_user_id where o.id = coalesce(i.carrier_id, c.org_id)),
    'stripe_customer_id', cu.stripe_customer_id,
    'autopay_enabled', coalesce(cu.autopay_enabled, false),
    'default_payment_method', cu.default_payment_method,
    'lane', coalesce((select coalesce(l.origin,'?')||' -> '||coalesce(l.destination,'?')
                        from public.loads l where l.id = i.load_id), 'delivered load')
  )), '[]'::jsonb) into v
  from claimed c
  left join app_private.fin_invoices i on i.id = c.invoice_id
  left join app_private.lb_stripe_customers cu on cu.org_id = coalesce(i.carrier_id, c.org_id);
  return v;
end; $function$;

-- 5. cc_invoice_void keeps its reason on the row ---------------------------------------------------------
do $$
declare d text := pg_get_functiondef('public.cc_invoice_void(uuid,text)'::regprocedure);
begin
  if position($a$set status='void' where id=p_invoice$a$ in d) = 0 then
    raise exception 'bl_stripe_0662: cc_invoice_void anchor not found';
  end if;
  execute replace(d, $a$set status='void' where id=p_invoice$a$,
                     $a$set status='void', void_reason=coalesce(nullif(btrim(void_reason),''), p_reason) where id=p_invoice$a$);
end $$;
