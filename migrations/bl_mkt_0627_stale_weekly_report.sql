-- bl_mkt_0627 — "stale" also watches the weekly market report, not only the market-rates numbers (6 Dec 2026).
-- Why: the dated reports (freight-market-report-week-*) are built from app_private.rate_history, which only
-- cc_market_rates_publish (CC → Market rates → Rates · Publish) writes. On 27 Nov a rate was written straight into
-- rate_benchmarks, so site_stale_list (which read rate_benchmarks alone) saw "fresh" rates while no report had been
-- published since 6 Nov (weeks 46–48 missing). Owner approved this change on 6 Dec.
-- New item 'rates_report': no rate_history row in the CURRENT ISO week (Mon–Sun). The Monday 12:59 UTC staff email
-- (cron_site_data_stale, catalog key site.data_stale, unchanged) therefore reminds every Monday until that week's
-- report is published, and CC → Market rates shows it in "Stale on the public site".
-- No new email key, no public function, no anon grant. Applied: staging + prod 2026-12-06.
create or replace function app_private.site_stale_list()
returns jsonb language plpgsql stable security definer set search_path to 'app_private, public' as $$
declare v_rates_asof date; v_report_asof date; v_diesel_asof date; v_stale jsonb := '[]'::jsonb;
        v_week date := date_trunc('week', current_date)::date;
begin
  select max(as_of) into v_rates_asof from app_private.rate_benchmarks where scope = 'national';
  select max(as_of) into v_report_asof from app_private.rate_history;
  select as_of into v_diesel_asof from app_private.fuel_prices where region = 'US average';
  if v_rates_asof is null or v_rates_asof < current_date - 7 then
    v_stale := v_stale || jsonb_build_object('what', 'rates', 'as_of', v_rates_asof, 'msg', 'Market rates are older than 7 days'); end if;
  if v_report_asof is null or v_report_asof < v_week then
    v_stale := v_stale || jsonb_build_object('what', 'rates_report', 'as_of', v_report_asof,
      'msg', 'This week''s market report (week of ' || to_char(v_week, 'DD Mon') || ') is not published yet. '
          || 'Use Market rates → Rates · Publish with DAT''s latest week; a rate written straight into the database makes no report'); end if;
  if v_diesel_asof is null or v_diesel_asof < current_date - 8 then
    v_stale := v_stale || jsonb_build_object('what', 'diesel', 'as_of', v_diesel_asof, 'msg', 'Diesel price is older than 8 days'); end if;
  if exists (select 1 from (select outcome from app_private.diesel_pull_log order by created_at desc limit 1) l where l.outcome not in ('ok', 'manual')) then
    v_stale := v_stale || jsonb_build_object('what', 'diesel_pull', 'msg', 'Last diesel pull did not succeed'); end if;
  v_stale := v_stale || coalesce((select jsonb_agg(jsonb_build_object('what', 'fact:' || key, 'as_of', as_of, 'due_on', due_on,
                 'msg', case when due_on is not null and due_on <= current_date then 'Source changed on ' || to_char(due_on, 'DD Mon YYYY')
                             else 'Older than its ' || cadence_days || '-day cadence' end))
      from app_private.site_facts
     where (due_on is not null and due_on <= current_date)
        or (cadence_days is not null and as_of + cadence_days < current_date)), '[]'::jsonb);
  return v_stale;
end $$;
revoke execute on function app_private.site_stale_list() from public, anon;
