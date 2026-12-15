-- bl_pay_0670 — "some brokers factor, some direct": ask the carrier about a broker before its first load
--
-- bl_pay_0669 added factoring_mode 'mixed': a broker that is in neither direct_brokers nor factored_brokers is "ask" and
-- pays the carrier's own bank until the carrier chooses. The booking screens must ask before the first load with that
-- broker, but a carrier never sees the broker's org id (cc_pocket_available_loads returns the broker's NAME only), so the
-- apps cannot tell on their own. This read answers it for one load (Book / Request) or one offer (Accept).
--
-- Read-only, carrier-only (my_carrier_org), never anon. Not answering is safe: factor_applies() treats an "ask" broker as
-- direct, so the money goes to the carrier's own bank. The answer is saved with carrier_factoring_broker_set (0669).
--
-- STAGING: applied 15 Dec 2026. Rolled-back test on TRUCKING ENTERPRISE INC: normal carrier -> ask false; mixed + pending +
-- unknown broker -> ask true with the broker's name; no load / someone else's offer -> ask false; after
-- carrier_factoring_broker_set(broker, direct) -> ask false. Anon SECURITY DEFINER in public: 35 (unchanged).
-- PROD: applied 15 Dec 2026 with 0669 (owner yes). md5 equals staging; not anon-executable.

create or replace function public.carrier_factoring_ask(p_load uuid default null, p_offer uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'app_private, public' as $function$
declare v_org uuid; prof app_private.org_payment_profiles; v_load uuid; v_broker uuid; v_name text;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null then raise exception 'carrier account required' using errcode='42501'; end if;
  select * into prof from app_private.org_payment_profiles where org_id = v_org;
  if prof.org_id is null or not coalesce(prof.factoring_noa,false) or coalesce(prof.noa_status,'none') not in ('pending','verified')
     or coalesce(prof.factoring_mode,'all') <> 'mixed' then
    return jsonb_build_object('ask', false);
  end if;
  v_load := p_load;
  if v_load is null and p_offer is not null then
    select o.load_id into v_load from app_private.load_offers o where o.id = p_offer and o.carrier_id = v_org;
  end if;
  if v_load is null then return jsonb_build_object('ask', false); end if;
  select coalesce(l.broker_org, (select pl.broker_org from app_private.partner_loads pl where pl.posted_load_id = l.id limit 1))
    into v_broker from public.loads l where l.id = v_load;
  if v_broker is null then return jsonb_build_object('ask', false); end if;
  if coalesce(prof.direct_brokers,'[]'::jsonb) ? v_broker::text or coalesce(prof.factored_brokers,'[]'::jsonb) ? v_broker::text then
    return jsonb_build_object('ask', false, 'broker_org', v_broker);
  end if;
  select o.name into v_name from public.organizations o where o.id = v_broker;
  return jsonb_build_object('ask', true, 'broker_org', v_broker, 'broker_name', coalesce(v_name, 'this broker'),
    'factoring_company', prof.factoring_company, 'noa_status', prof.noa_status, 'has_own_bank', coalesce(prof.account_number,'') <> '');
end; $function$;

-- CLAUDE.md §4: a new public function gets anon from the default ACL — take it away explicitly
revoke execute on function public.carrier_factoring_ask(uuid, uuid) from public, anon;
grant execute on function public.carrier_factoring_ask(uuid, uuid) to authenticated;
