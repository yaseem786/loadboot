-- bl_sp_0663: Call Support Portal, hidden phone numbers + read-only account pull.
-- Owner rules (12 Dec 2026):
--   1. An agent never sees a caller's phone number. A registered caller shows by name and registration role,
--      a new caller shows as "New caller". Numbers stay visible in the Command Center only.
--   2. On a call the agent asks for the account email and pulls the account: status, every document with its
--      status and the reason it was rejected, and where the account is stuck. Read only. Works for carriers,
--      brokers, shippers, dispatchers, referral partners, drivers and API developers.
--   3. Every pull is recorded (app_private.sp_lookups + the audit log) and shows on the call record in CC.
-- Never returned to the agent: phone numbers, addresses, bank or payout details, tax ids, files.
-- Staging first. Nothing here routes or changes a call.

-- ───────────── 1. the record of every account pull ─────────────
create table if not exists app_private.sp_lookups (
  id            uuid primary key default gen_random_uuid(),
  agent_user_id uuid not null,
  call_id       uuid references app_private.sp_calls(id) on delete set null,
  email         text not null,
  found         int  not null default 0,
  kinds         text[] not null default '{}',
  at            timestamptz not null default now()
);
create index if not exists sp_lookups_agent_at on app_private.sp_lookups (agent_user_id, at desc);
create index if not exists sp_lookups_call on app_private.sp_lookups (call_id);
alter table app_private.sp_lookups enable row level security;

-- ───────────── 2. numbers leave the agent's copy of a call ─────────────
drop function if exists app_private.sp_call_json(app_private.sp_calls, boolean);
create or replace function app_private.sp_call_json(c app_private.sp_calls, p_full boolean default false, p_number boolean default false) returns jsonb
language sql stable set search_path to 'app_private','public','pg_temp' as $$
  select jsonb_build_object('id', c.id, 'line_no', c.line_no, 'from_number', case when p_number then c.from_number end,
      'status', c.status,
      'handled_by', c.handled_by, 'agent_id', c.agent_user_id, 'agent', case when c.agent_user_id is not null then app_private.sp_staff_name(c.agent_user_id) end,
      'caller', case when p_number then c.caller else c.caller - 'e164' end,
      'script_key', c.script_key, 'answers', c.answers, 'outcome', c.outcome, 'note', c.note,
      'callback_at', c.callback_at, 'submitted_at', c.submitted_at, 'riley_note', c.riley_note, 'riley_reason', c.riley_reason,
      'callback_status', c.callback_status, 'callback_agent', case when c.callback_agent is not null then app_private.sp_staff_name(c.callback_agent) end,
      'callback_agent_id', c.callback_agent, 'callback_note', c.callback_note,
      'started_at', c.started_at, 'ring_started_at', c.ring_started_at, 'answered_at', c.answered_at, 'ended_at', c.ended_at, 'is_test', c.is_test)
    || case when p_full then jsonb_build_object('history', app_private.sp_history(c.from_number, c.id)) else '{}'::jsonb end
    || case when p_number then jsonb_build_object('lookups', coalesce((select jsonb_agg(jsonb_build_object('email', l.email, 'found', l.found,
                 'kinds', l.kinds, 'at', l.at, 'by', app_private.sp_staff_name(l.agent_user_id)) order by l.at)
               from app_private.sp_lookups l where l.call_id = c.id), '[]'::jsonb)) else '{}'::jsonb end;
$$;

-- The Command Center keeps the number (and now the pulls) on its copy of each call.
do $$
declare v_def text; v_old text := 'app_private.sp_call_json(c) as j from app_private.sp_calls c order by c.started_at desc limit 80';
begin
  select pg_get_functiondef(p.oid) into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'cc_sp_overview';
  if v_def is null then raise exception 'bl_sp_0663: cc_sp_overview not found'; end if;
  if position('sp_call_json(c, false, true)' in v_def) > 0 then return; end if;
  if position(v_old in v_def) = 0 then raise exception 'bl_sp_0663: anchor not found in cc_sp_overview'; end if;
  execute replace(v_def, v_old, 'app_private.sp_call_json(c, false, true) as j from app_private.sp_calls c order by c.started_at desc limit 80');
end $$;

-- ───────────── 3. every account an email owns, as status only ─────────────
create or replace function app_private.sp_accounts_for_email(p_email text) returns jsonb
language plpgsql stable set search_path to 'app_private','public','pg_temp' as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_uid uuid; v_out jsonb := '[]'::jsonb; r record; st jsonb; v_items jsonb; v_stuck jsonb;
begin
  if v_email = '' then return v_out; end if;
  select u.id into v_uid from auth.users u where lower(u.email) = v_email limit 1;

  -- carrier
  for r in
    select p.id as pid, coalesce(nullif(btrim(p.contact_name),''), nullif(btrim(p.legal_owner_name),''), p.company, 'Carrier') as nm,
           p.company, p.status as pstatus, p.mc, p.dot, p.created_at, o.id as oid, o.name as oname, o.status as ostatus, o.mc_number, o.dot_number
      from public.profiles p left join public.organizations o on o.owner_user_id = p.id and o.kind = 'carrier'
     where p.role = 'carrier' and (p.id = v_uid or lower(p.email) = v_email)
     order by p.created_at desc limit 3
  loop
    st := case when r.oid is not null then coalesce(app_private.carrier_onboarding_state(r.oid), '{}'::jsonb) else '{}'::jsonb end;
    select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'required', q.mandatory,
             'status', case when q.dstatus = 'rejected' then 'rejected'
                            when q.cstatus is not null then q.cstatus
                            when q.dstatus = 'approved' then 'valid'
                            when q.dstatus is not null then q.dstatus else 'missing' end,
             'reason', q.reason, 'expires', q.expiry_date, 'uploaded', q.uploaded) order by q.sort), '[]'::jsonb)
      into v_items
      from (select cr.name, cr.mandatory, cr.sort, cc.status as cstatus, cc.expiry_date, d.status as dstatus, d.created_at as uploaded,
                   coalesce(nullif(btrim(d.review_note), ''), nullif(btrim(cc.note), '')) as reason
              from app_private.compliance_requirements cr
              left join app_private.carrier_compliance cc on cc.carrier_id = r.oid and cc.requirement_key = cr.key
              left join lateral (select d.status, d.review_note, d.created_at from public.documents d
                                  where d.carrier_id = r.pid and d.type = cr.doc_type and coalesce(d.status, '') <> 'superseded'
                                  order by d.created_at desc limit 1) d on true
             where cr.active and (cr.condition_key is null or cc.carrier_id is not null)) q;
    select coalesce(jsonb_agg(x), '[]'::jsonb) into v_stuck from (
      select jsonb_build_object('what', i->>'name', 'why', case i->>'status' when 'rejected' then coalesce('Rejected: ' || (i->>'reason'), 'Rejected. Ask them to upload it again.')
                when 'expired' then 'Expired' || coalesce(' on ' || to_char((i->>'expires')::date, 'DD Mon YYYY'), '') || '. A new copy is needed.'
                when 'pending' then 'Uploaded, waiting for our review.' else 'Not uploaded yet.' end) as x
        from jsonb_array_elements(v_items) i
       where (i->>'required')::boolean and i->>'status' in ('rejected', 'expired', 'pending', 'missing')) s;
    v_out := v_out || jsonb_build_object('kind', 'carrier', 'tag', 'Carrier', 'name', r.nm, 'company', coalesce(r.oname, r.company),
      'status', coalesce(r.pstatus, r.ostatus), 'next_step', st->>'next_step',
      'status_note', (select nullif(btrim(co.decision_note), '') from app_private.carrier_onboarding co where co.carrier_id = r.oid order by coalesce(co.decided_at, co.submitted_at) desc nulls last limit 1),
      'facts', jsonb_strip_nulls(jsonb_build_object('MC', coalesce(r.mc_number, r.mc), 'USDOT', coalesce(r.dot_number, r.dot),
                 'Onboarding stage', initcap(replace(st->>'stage', '_', ' ')),
                 'Required documents', case when st ? 'required_count' then (st->>'verified_count') || ' of ' || (st->>'required_count') || ' verified' end,
                 'Joined', to_char(r.created_at, 'DD Mon YYYY'))),
      'stuck', v_stuck, 'items', v_items);
  end loop;

  -- broker, shipper, facility (owner, member, or the contact email on the account)
  for r in
    select o.id, o.kind, o.name, o.status, o.mc_number, o.created_at,
           (select nullif(btrim(pp.contact_name), '') from app_private.partner_profiles pp where pp.org_id = o.id) as contact
      from public.organizations o
     where o.kind in ('broker', 'shipper', 'facility')
       and (o.owner_user_id = v_uid
            or exists (select 1 from public.organization_memberships m where m.org_id = o.id and m.user_id = v_uid)
            or exists (select 1 from app_private.partner_profiles pp where pp.org_id = o.id and lower(pp.email) = v_email))
     order by o.created_at desc limit 3
  loop
    select coalesce(jsonb_agg(jsonb_build_object('name', initcap(replace(i.item_key, '_', ' ')), 'required', true, 'status', i.status,
             'reason', nullif(btrim(i.note), ''), 'expires', i.expires_at, 'uploaded', i.submitted_at) order by i.item_key), '[]'::jsonb)
      into v_items from app_private.org_onboarding_items i where i.org_id = r.id;
    select coalesce(jsonb_agg(jsonb_build_object('what', i->>'name', 'why', case when i->>'status' = 'rejected' then coalesce('Rejected: ' || (i->>'reason'), 'Rejected.')
                when i->>'status' in ('pending', 'submitted') then 'Sent in, waiting for our review.'
                else initcap(replace(i->>'status', '_', ' ')) || coalesce(': ' || (i->>'reason'), '.') end)), '[]'::jsonb)
      into v_stuck from jsonb_array_elements(v_items) i where i->>'status' not in ('verified', 'waived');
    v_out := v_out || jsonb_build_object('kind', r.kind, 'tag', initcap(r.kind), 'name', coalesce(r.contact, r.name), 'company', r.name, 'status', r.status,
      'facts', jsonb_strip_nulls(jsonb_build_object('MC', r.mc_number, 'Onboarding items', (select count(*) filter (where i->>'status' in ('verified','waived')) || ' of ' || count(*) || ' done' from jsonb_array_elements(v_items) i),
                 'Joined', to_char(r.created_at, 'DD Mon YYYY'))),
      'stuck', v_stuck, 'items', v_items);
  end loop;

  -- LoadBoot dispatcher
  for r in select d.* from app_private.dispatcher_profiles d where d.user_id = v_uid limit 1
  loop
    select coalesce(jsonb_agg(jsonb_build_object('what', w.what, 'why', w.why)), '[]'::jsonb) into v_stuck from (
      select 'Portal is on hold' as what, coalesce(nullif(btrim(r.portal_hold_reason), ''), 'No reason was written.') as why where r.portal_hold_at is not null
      union all select 'Account is blocked', coalesce(nullif(btrim(r.blocked_reason), ''), 'No reason was written.') where r.blocked_at is not null
      union all select 'Application was not accepted', array_to_string(r.reject_reasons, '; ') where r.status = 'rejected' and coalesce(array_length(r.reject_reasons, 1), 0) > 0
      union all select 'Note from the review', btrim(r.review_note) where nullif(btrim(r.review_note), '') is not null) w;
    v_out := v_out || jsonb_build_object('kind', 'dispatcher', 'tag', 'Dispatcher', 'name', coalesce(r.full_name, 'Dispatcher'), 'company', 'LoadBoot dispatcher',
      'status', r.status,
      'facts', jsonb_strip_nulls(jsonb_build_object('Country', r.country, 'Trial starts', to_char(r.trial_start, 'DD Mon YYYY'), 'Trial ends', to_char(r.trial_end, 'DD Mon YYYY'),
                 'Conduct terms', case when r.conduct_terms_accepted_at is not null then 'Accepted' else 'Not accepted yet' end,
                 'Applied', to_char(r.created_at, 'DD Mon YYYY'))),
      'stuck', v_stuck, 'items', '[]'::jsonb);
  end loop;

  -- referral partner
  for r in select a.* from app_private.agent_profiles a where a.user_id = v_uid limit 1
  loop
    v_items := jsonb_build_array(
      jsonb_build_object('name', 'Partner agreement', 'required', true, 'status', case when r.agreement_signed_at is not null then 'verified' else 'missing' end, 'uploaded', r.agreement_signed_at),
      jsonb_build_object('name', 'Tax form', 'required', true, 'status', case when nullif(btrim(r.tax_form), '') is not null then 'verified' else 'missing' end),
      jsonb_build_object('name', 'Payout method', 'required', true, 'status', case when nullif(btrim(r.payout_method), '') is not null then 'verified' else 'missing' end));
    select coalesce(jsonb_agg(jsonb_build_object('what', w.what, 'why', w.why)), '[]'::jsonb) into v_stuck from (
      select i->>'name' as what, 'Not done yet.' as why from jsonb_array_elements(v_items) i where i->>'status' = 'missing'
      union all select 'Note from the review', btrim(r.review_note) where nullif(btrim(r.review_note), '') is not null) w;
    v_out := v_out || jsonb_build_object('kind', 'referral', 'tag', 'Referral partner', 'name', coalesce(r.full_name, 'Referral partner'), 'company', r.agency,
      'status', r.status, 'facts', jsonb_strip_nulls(jsonb_build_object('State', r.state, 'Joined', to_char(r.created_at, 'DD Mon YYYY'))),
      'stuck', v_stuck, 'items', v_items);
  end loop;

  -- API developer
  for r in select d.* from app_private.developer_accounts d where d.user_id = v_uid or lower(d.email) = v_email order by d.created_at desc limit 1
  loop
    v_out := v_out || jsonb_build_object('kind', 'developer', 'tag', 'API developer', 'name', coalesce(r.name, 'Developer'), 'company', r.company, 'status', r.status,
      'facts', jsonb_strip_nulls(jsonb_build_object('Terms', case when r.terms_accepted_at is not null then 'Accepted' else 'Not accepted yet' end,
                 'Signed up', to_char(r.created_at, 'DD Mon YYYY'))),
      'stuck', case when nullif(btrim(r.status_reason), '') is not null and r.status not in ('active', 'approved')
                    then jsonb_build_array(jsonb_build_object('what', 'Account is ' || replace(r.status, '_', ' '), 'why', btrim(r.status_reason))) else '[]'::jsonb end,
      'items', '[]'::jsonb);
  end loop;

  -- driver of a carrier
  for r in
    select d.id, d.name, d.status, d.license_exp, d.medical_exp, d.created_at, o.name as oname
      from app_private.fleet_drivers d left join public.organizations o on o.id = d.carrier_id
     where d.archived_at is null and (d.user_id = v_uid or lower(d.email) = v_email) order by d.created_at desc limit 2
  loop
    select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb) into v_items from (
      select jsonb_build_object('name', 'CDL license', 'required', true, 'status', case when r.license_exp is null then 'missing' when r.license_exp < current_date then 'expired' else 'valid' end, 'expires', r.license_exp) as x
      union all select jsonb_build_object('name', 'Medical card', 'required', true, 'status', case when r.medical_exp is null then 'missing' when r.medical_exp < current_date then 'expired' else 'valid' end, 'expires', r.medical_exp)
      union all select jsonb_build_object('name', initcap(replace(fd.kind, '_', ' ')), 'required', false, 'status', coalesce(fd.status, 'pending'),
                         'reason', nullif(btrim(fd.note), ''), 'expires', fd.expires_on, 'uploaded', fd.created_at)
                  from app_private.fleet_driver_docs fd where fd.fleet_driver_id = r.id) s;
    select coalesce(jsonb_agg(jsonb_build_object('what', i->>'name', 'why', case i->>'status' when 'rejected' then coalesce('Rejected: ' || (i->>'reason'), 'Rejected.')
                when 'expired' then 'Expired. A new copy is needed.' when 'missing' then 'Not on file yet.' else 'Waiting for review.' end)), '[]'::jsonb)
      into v_stuck from jsonb_array_elements(v_items) i where i->>'status' in ('rejected', 'expired', 'missing', 'pending');
    v_out := v_out || jsonb_build_object('kind', 'driver', 'tag', 'Driver', 'name', coalesce(r.name, 'Driver'), 'company', r.oname, 'status', coalesce(r.status, 'active'),
      'facts', jsonb_strip_nulls(jsonb_build_object('Carrier', r.oname, 'Added', to_char(r.created_at, 'DD Mon YYYY'))), 'stuck', v_stuck, 'items', v_items);
  end loop;

  return v_out;
end $$;

-- ───────────── 4. the agent's door: only on their own call, counted, recorded ─────────────
create or replace function public.sp_account_lookup(p_call uuid, p_email text default null) returns jsonb
language plpgsql security definer set search_path to 'app_private','public','pg_temp' as $$
declare v_uid uuid := auth.uid(); c app_private.sp_calls; v_email text; v_acc jsonb; v_n int; v_kinds text[];
begin
  if v_uid is null or not app_private.sp_is_agent() then return jsonb_build_object('error', 'no_access'); end if;
  select * into c from app_private.sp_calls
   where id = p_call and ((agent_user_id = v_uid and status in ('on_call', 'wrap_up'))
                       or (callback_agent = v_uid and callback_status = 'claimed'));
  if not found then
    return jsonb_build_object('error', 'You can open an account only while you are on a call with the caller, or on a call back you took.');
  end if;
  v_email := lower(btrim(coalesce(nullif(btrim(p_email), ''), c.caller->'facts'->>'Email', '')));
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('error', 'Ask the caller for the email on their account, then type it here.');
  end if;
  if (select count(*) from app_private.sp_lookups l where l.agent_user_id = v_uid and l.at > now() - interval '1 hour') >= 40 then
    return jsonb_build_object('error', 'Too many account searches in the last hour. Ask your lead.');
  end if;

  v_acc := app_private.sp_accounts_for_email(v_email);
  v_n := jsonb_array_length(v_acc);
  select coalesce(array_agg(a->>'kind'), '{}') into v_kinds from jsonb_array_elements(v_acc) a;
  insert into app_private.sp_lookups (agent_user_id, call_id, email, found, kinds) values (v_uid, c.id, v_email, v_n, v_kinds);
  perform app_private.log_audit('support_call.account_opened', 'sp_call', c.id::text, null,
          format('Support agent opened the account for %s during a call (%s found)', v_email, v_n),
          jsonb_build_object('email', v_email, 'found', v_n, 'kinds', to_jsonb(v_kinds), 'test', c.is_test), null);
  return jsonb_build_object('ok', true, 'email', v_email, 'accounts', v_acc);
end $$;

revoke execute on function public.sp_account_lookup(uuid, text) from public, anon;
grant execute on function public.sp_account_lookup(uuid, text) to authenticated;
