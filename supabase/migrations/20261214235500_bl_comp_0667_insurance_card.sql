-- bl_comp_0667 — the ONE Insurance card (states A/B/C) + the agent-copy mail carries the VIN ask (14 Dec 2026).
-- Plan: "Insurance verification plan" artifact, step 3 of 3. Doc: claude/INSURANCE-CARD-0667.md
--
--   app_private.agent_copy_msg(org)      NEW · the message the carrier forwards to the agent. ONE text, used by the
--                                        email (quote box) and by the dashboard card ("Copy message for my agent").
--                                        Adds the vehicle-schedule line while VINs are still owed.
--   app_private.email_kit(jsonb)         + `quote` block {title, text} (dashed box, new lines kept). Additive: patched
--                                        by anchor, no other block changes.
--   public.carrier_coi_trucks_banner()   + owed / can_dismiss / agent_copy {pending,due,days_left,total_days,agent} /
--                                        id_cards_in_review / agent_msg. While something is owed the card always shows
--                                        (no ✕, no 2-day hide). Nothing owed → old key rules (✕, hides after 2 days);
--                                        an agent copy received in the last 2 days gives a fresh key (card C once).
--   app_private.agent_copy_mail(...)     request / reminder / hold rebuilt on email_kit (no hand-drawn HTML, no contact
--                                        line — the shell adds it). VINs owed → the same mail asks for the vehicle
--                                        schedule + "Upload ID cards now" (#documents/id-cards). Bell opens the card.
--   public.cc_coi_request_vins(uuid)     link + bell now open the ID-card popup (#documents/id-cards).
--   email_catalog                        rows for document.agent_copy.* and document.coi_vins.request re-described.
--
-- No new public function → anon-executable SECURITY DEFINER surface unchanged (prod 36 / staging 35).
-- Prod md5 before this file (= staging): carrier_coi_trucks_banner 2a71164b…, agent_copy_mail 24ba74b8…,
-- email_kit 26e20e77…, cc_coi_request_vins 7927a2d8…

-- 1. The agent message (one text for email + card). -------------------------------------------------------------
create or replace function app_private.agent_copy_msg(p_org uuid)
 returns text
 language sql
 stable
 set search_path to 'app_private', 'public'
as $function$
  select 'Hi, please email a copy of our current Certificate of Insurance (ACORD 25) directly to hello@loadboot.com.'
      || case when app_private.coi_vins_pending(p_org)
              then E'\n\nPlease also attach the vehicle schedule (or an insurance ID card for each truck) so every VIN covered by the policy is listed.'
              else '' end
      || E'\n\nCertificate holder:\nLoadBoot LLC\n30 N Gould St Ste N\nSheridan, WY 82801'
      || E'\n\nInsured: ' || coalesce((select o.name from public.organizations o where o.id = p_org), 'our company')
      || E'\nThank you!'
$function$;
revoke execute on function app_private.agent_copy_msg(uuid) from public, anon, authenticated;

-- 2. email_kit: + quote block (anchor patch, idempotent). --------------------------------------------------------
do $do$
declare
  d text := pg_get_functiondef('app_private.email_kit(jsonb)'::regprocedure);
  anchor constant text := $a$  if jsonb_typeof(p->'card'->'items') = 'array'$a$;
  blk constant text := $b$  -- bl_comp_0667: quote block — text the reader copies/forwards as is (new lines kept)
  if coalesce(p->'quote'->>'text', '') <> '' then
    o := o || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;background:#f8fafc;'
            || 'border:1px dashed #94a3b8;border-radius:14px"><tr><td style="padding:16px 20px">'
            || case when coalesce(p->'quote'->>'title', '') <> '' then
                 '<div style="font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#0b5cc4;margin:0 0 8px">'
                 || app_private.h_esc(p->'quote'->>'title') || '</div>' else '' end
            || '<div style="font-size:15px;line-height:1.6;color:#0f172a">'
            || replace(app_private.h_esc(p->'quote'->>'text'), E'\n', '<br>') || '</div></td></tr></table>';
  end if;

$b$;
begin
  if position('bl_comp_0667: quote block' in d) > 0 then
    raise notice 'email_kit already has the quote block';
  else
    if (length(d) - length(replace(d, anchor, ''))) / length(anchor) <> 1 then
      raise exception 'email_kit anchor not found exactly once — read the live body before patching';
    end if;
    execute replace(d, anchor, blk || anchor);
  end if;
end
$do$;

-- 3. The card's data. ---------------------------------------------------------------------------------------------
create or replace function public.carrier_coi_trucks_banner()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare
  v_org uuid; v_uid uuid := auth.uid(); v_ok timestamptz; v_mode text; v_exp date;
  v_units int; v_vins jsonb; v_n int; v_key text; s app_private.carrier_banner_seen;
  c app_private.carrier_compliance; v_pend boolean; v_ac boolean; v_cards int := 0; v_owed int; v_owner uuid;
begin
  v_org := app_private.my_carrier_org();
  if v_org is null or v_uid is null then return jsonb_build_object('show', false); end if;

  select * into c from app_private.carrier_compliance cc
   where cc.carrier_id = v_org and cc.requirement_key = 'insurance_coi' and cc.status = 'valid';
  if not found then return jsonb_build_object('show', false); end if;
  v_ok := c.verified_at;

  select coalesce(cv.mode, 'unknown'), cv.expiry_date into v_mode, v_exp
    from app_private.coi_coverage cv where cv.org_id = v_org;
  v_mode := coalesce(v_mode, 'unknown');
  select coalesce(jsonb_agg(jsonb_build_object('vin', v.vin, 'descr', v.descr) order by v.vin), '[]'::jsonb), count(*)
    into v_vins, v_n from app_private.coi_vehicles v where v.org_id = v_org;
  select cv.power_units into v_units from app_private.carrier_verifications cv
   where cv.carrier_org = v_org and cv.power_units is not null
   order by cv.verified_at desc nulls last limit 1;

  -- bl_comp_0667: what is still owed (the card shows while anything is)
  v_pend := app_private.coi_vins_pending(v_org);
  v_ac   := coalesce(c.agent_copy_pending, false) and c.agent_copy_due is not null;
  if v_pend then
    select o.owner_user_id into v_owner from public.organizations o where o.id = v_org;
    select count(*) into v_cards from public.documents d
     where d.carrier_id = v_owner and d.type = 'insurance_id_card' and d.status = 'pending';
  end if;
  v_owed := v_pend::int + v_ac::int;

  v_key := 'coi_trucks:' || coalesce(to_char(v_ok, 'YYYYMMDDHH24MISS'), 'x') || ':' || v_mode || ':' || v_n
        || case when c.agent_copy_verified_at > now() - interval '2 days'
                then ':ac' || to_char(c.agent_copy_verified_at, 'YYYYMMDDHH24MISS') else '' end;
  insert into app_private.carrier_banner_seen(user_id, banner_key) values (v_uid, v_key)
    on conflict (user_id, banner_key) do nothing;
  select * into s from app_private.carrier_banner_seen where user_id = v_uid and banner_key = v_key;

  return jsonb_build_object(
    'show', v_owed > 0 or (s.dismissed_at is null and s.first_seen_at > now() - interval '2 days'),
    'owed', v_owed, 'can_dismiss', v_owed = 0,
    'key', v_key, 'mode', v_mode, 'expiry', v_exp,
    'fmcsa_units', v_units,
    'vins_pending', v_pend,   -- bl_comp_0545
    'id_cards_in_review', v_cards,
    'agent_copy', case
        when v_ac then jsonb_build_object('pending', true, 'due', c.agent_copy_due,
               'days_left', greatest(c.agent_copy_due - current_date, 0),
               'total_days', greatest(c.agent_copy_due - coalesce(c.agent_copy_requested_at::date, current_date), 1),
               'agent', nullif(btrim(c.agent_copy_agent), ''))
        when c.agent_copy_verified_at is not null then jsonb_build_object('pending', false, 'received_at', c.agent_copy_verified_at)
        else null end,
    'agent_msg', case when v_ac then app_private.agent_copy_msg(v_org) end,
    'covered', v_n, 'vins', v_vins,
    'hides_at', case when v_owed = 0 then s.first_seen_at + interval '2 days' end);
end $function$;

-- 4. Agent-copy mails on the kit, with the VIN ask. ---------------------------------------------------------------
create or replace function app_private.agent_copy_mail(p_org uuid, p_req text, p_kind text)
 returns integer
 language plpgsql
 security definer
 set search_path to 'app_private', 'public'
as $function$
declare
  c app_private.carrier_compliance; m record; n int := 0;
  v_name text; v_org text; v_due text; v_days int; v_agent text; v_msg text; v_pend boolean; v_dd text; v_short text;
  v_tpl text; v_sub text; v_html text; v_txt text; v_title text; v_body text; v_tone text; v_key text; v_url text;
  v_quote jsonb; v_vcard jsonb; v_cta jsonb;
begin
  if p_kind not in ('request','reminder','hold') then raise exception 'bad kind %', p_kind; end if;
  select * into c from app_private.carrier_compliance where carrier_id = p_org and requirement_key = p_req;
  if c.id is null or c.agent_copy_due is null then return 0; end if;
  select cr.name into v_name from app_private.compliance_requirements cr where cr.key = p_req;
  v_name  := coalesce(v_name, 'Certificate of insurance');
  v_short := case when p_req = 'insurance_coi' then 'Insurance' else v_name end;   -- the COI's full name is too long for a subject
  select o.name into v_org from public.organizations o where o.id = p_org;
  v_due   := to_char(c.agent_copy_due, 'FMMonth FMDD, YYYY');
  v_days  := greatest(c.agent_copy_due - current_date, 0);
  v_dd    := v_days || ' day' || case when v_days = 1 then '' else 's' end;
  v_agent := coalesce(nullif(btrim(c.agent_copy_agent), ''), 'your insurance agent');
  -- bl_comp_0667: VINs only matter for the COI; the message is the same text the dashboard card copies
  v_pend  := p_req = 'insurance_coi' and app_private.coi_vins_pending(p_org);
  v_msg   := app_private.agent_copy_msg(p_org);
  if p_req <> 'insurance_coi' then
    v_msg := replace(v_msg, 'Certificate of Insurance (ACORD 25)', v_name);
  end if;

  v_quote := jsonb_build_object('title', 'Copy & send this to ' || v_agent, 'text', v_msg);
  v_vcard := case when v_pend then jsonb_build_object('title', 'Truck VINs are still needed', 'tone', 'warning',
               'items', jsonb_build_array(
                 'Your agent attaches the vehicle schedule to the same email, or',
                 'You upload an insurance ID card for each truck yourself — it is faster',
                 'You can add trucks now; they can be posted once the VINs are on file')) end;
  v_cta   := case when v_pend then jsonb_build_object('label', 'Upload ID cards now',
               'url', 'https://loadboot.com/app/carrier/#documents/id-cards') end;
  v_url   := case when p_kind = 'hold' then '/app/carrier/#documents'
                  when v_pend then '/app/carrier/#documents/id-cards'
                  else '/app/carrier/#dashboard' end;

  if p_kind = 'request' then
    v_tpl   := 'document.agent_copy.request';
    v_title := v_short || ' approved — ' || case when v_pend then '2 things to finish' else 'one quick step left' end;
    v_sub   := v_short || ' approved ✓ — ' || case when v_pend then '2 things to finish by ' || v_due else 'one quick step left' end;
    v_tone  := 'success';
    v_body  := 'Ask ' || v_agent || ' to email the certificate' || case when v_pend then ' with your vehicle schedule' else '' end
            || ' to hello@loadboot.com by ' || v_due || '.';
    v_html  := app_private.email_kit(jsonb_build_object(
      'eyebrow', jsonb_build_object('text', v_short || ' approved', 'tone', 'success'),
      'title', case when v_pend then 'Two things to finish by ' || v_due else 'One quick step left' end,
      'intro_html', '<b>' || app_private.h_esc(coalesce(v_org, 'Your company')) || '</b> — your certificate is approved and your '
                 || 'account can move forward. We need the same certificate sent to us <b>directly by ' || app_private.h_esc(v_agent)
                 || '</b>' || case when v_pend then ', together with your vehicle schedule' else '' end
                 || '. It is free, it takes them a couple of minutes, and it is how brokers confirm your coverage is real.',
      'quote', v_quote,
      'card', v_vcard,
      'facts', jsonb_build_array(jsonb_build_object('k', 'Your agent sends it to', 'v', 'hello@loadboot.com'),
                                 jsonb_build_object('k', 'Due by', 'v', v_due)),
      'step', jsonb_build_object('title', 'Forward the message above to ' || v_agent,
                'text', 'If it has not reached hello@loadboot.com by ' || v_due
                     || ', your insurance goes back into review and bookings pause until it does.'),
      'cta', v_cta,
      'note', 'Your LoadBoot dashboard shows the same steps, with a button that copies this message for you.'));
  elsif p_kind = 'reminder' then
    v_tpl   := 'document.agent_copy.reminder';
    v_title := 'Reminder: your agent''s copy of the insurance certificate';
    v_sub   := 'Reminder — ' || v_dd || ' left for your agent to email your insurance certificate'
            || case when v_pend then ' and vehicle schedule' else '' end;
    v_tone  := 'info';
    v_body  := v_dd || ' left — ' || v_agent || ' needs to email the certificate'
            || case when v_pend then ' and vehicle schedule' else '' end || ' to hello@loadboot.com.';
    v_html  := app_private.email_kit(jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'Reminder · ' || v_dd || ' left', 'tone', 'warning'),
      'title', 'We still need your agent''s copy',
      'intro_html', '<b>' || app_private.h_esc(coalesce(v_org, 'Your company')) || '</b> — your ' || app_private.h_esc(v_name)
                 || ' is approved, but the copy from <b>' || app_private.h_esc(v_agent) || '</b> has not reached '
                 || 'hello@loadboot.com yet. You have <b>' || v_dd || '</b> left (due ' || v_due || ').',
      'quote', v_quote,
      'card', v_vcard,
      'step', jsonb_build_object('title', 'Forward the message above to ' || v_agent,
                'text', 'Already sent? Reply to this email and we will look for it.'),
      'cta', v_cta));
  else
    v_tpl   := 'document.agent_copy.hold';
    v_title := 'Insurance on hold — agent copy not received';
    v_sub   := 'Action needed — your insurance is back in review';
    v_tone  := 'urgent';
    v_body  := 'The agent''s copy did not arrive by ' || v_due || '. Bookings are paused until it does.';
    v_html  := app_private.email_kit(jsonb_build_object(
      'eyebrow', jsonb_build_object('text', 'Action needed', 'tone', 'danger'),
      'title', 'Your insurance is back in review',
      'intro_html', 'We did not receive the certificate from <b>' || app_private.h_esc(v_agent) || '</b> by ' || v_due
                 || ', so the ' || app_private.h_esc(v_name) || ' for <b>' || app_private.h_esc(coalesce(v_org, 'your company'))
                 || '</b> is back in review and bookings are paused.',
      'quote', v_quote,
      'card', v_vcard,
      'step', jsonb_build_object('title', 'We approve it again the moment it arrives',
                'text', 'As soon as your agent''s email reaches hello@loadboot.com, we re-approve it and you are back on.'),
      'cta', v_cta));
  end if;
  v_txt := v_title || '. ' || v_body
        || case when v_pend then E'\n\nTruck VINs are still needed: your agent attaches the vehicle schedule, or you upload '
                              || 'an insurance ID card for each truck: https://loadboot.com/app/carrier/#documents/id-cards' else '' end
        || E'\n\nCopy & send this to ' || v_agent || E':\n\n' || v_msg;
  v_key := 'agentcopy:' || p_kind || ':' || c.agent_copy_reminders || ':' || p_org::text || ':' || p_req || ':' || to_char(now(), 'YYYYMMDD');

  for m in select u.id as uid, u.email from public.organization_memberships om
           join auth.users u on u.id = om.user_id
           where om.org_id = p_org and om.status = 'active' and u.email is not null limit 3
  loop
    begin
      insert into app_private.notifications(recipient_role, recipient_user, channel, template_key, payload, status, sent_at)
      values ('carrier', m.uid, 'in_app', v_tpl,
        jsonb_build_object('title', case when v_tone='urgent' then '⚠ ' else '⏳ ' end || v_title,
                           'body', v_body, 'tone', v_tone, 'url', v_url), 'sent', now());
    exception when others then null; end;
    begin
      perform app_private.sys_email(m.email, v_tpl, v_sub, v_html, v_txt, v_key || ':' || m.email);
      n := n + 1;
    exception when others then null; end;
  end loop;
  return n;
end $function$;

-- 5. Staff VIN request: open the popup, not the Documents page (anchor patch, idempotent). -------------------------
do $do$
declare
  d text := pg_get_functiondef('public.cc_coi_request_vins(uuid)'::regprocedure);
  r text[][] := array[
    array[$x$'url', 'https://loadboot.com/app/carrier/#documents')$x$, $x$'url', 'https://loadboot.com/app/carrier/#documents/id-cards')$x$],
    array[$x$'tone', 'warning', 'url', '/app/carrier/#documents')$x$, $x$'tone', 'warning', 'url', '/app/carrier/#documents/id-cards')$x$],
    array[$x$'text', 'Open Documents and upload it. You can add trucks now$x$, $x$'text', 'Tap the button below: the upload opens with the type already set. You can add trucks now$x$],
    array[$x$Upload it here: https://loadboot.com/app/carrier/#documents'$x$, $x$Upload it here: https://loadboot.com/app/carrier/#documents/id-cards'$x$]];
  i int;
begin
  if position('#documents/id-cards' in d) > 0 then
    raise notice 'cc_coi_request_vins already patched';
    return;
  end if;
  for i in 1 .. array_length(r, 1) loop
    if (length(d) - length(replace(d, r[i][1], ''))) / length(r[i][1]) <> 1 then
      raise exception 'cc_coi_request_vins anchor % not found exactly once', i;
    end if;
    d := replace(d, r[i][1], r[i][2]);
  end loop;
  execute d;
end
$do$;

-- 6. Catalog rows (CLAUDE.md §6). ----------------------------------------------------------------------------------
update app_private.email_catalog set
  purpose = 'Tells the carrier the COI is approved and asks them to have their insurance agent e-mail the same certificate '
         || 'to hello@ within the window. While the COI has no VINs on file the same mail also asks for the vehicle schedule '
         || 'and links the ID-card upload (#documents/id-cards) — one mail, not two (bl_comp_0667). Built on email_kit.',
  trigger_source = 'public.cc_coi_review_save (CC → Carrier 360 → COI Review) and public.cc_compliance_approve_agent_copy, '
                || 'via app_private.agent_copy_mail(…, ''request'')',
  owner_note = coalesce(owner_note || ' · ', '') || 'Rebuilt on email_kit with the VIN ask, 14 Dec 2026 (bl_comp_0667).',
  updated_at = now()
 where key = 'document.agent_copy.request';
update app_private.email_catalog set
  purpose = 'Reminds the carrier that the insurance agent''s copy has not reached hello@ yet; repeats the vehicle-schedule / '
         || 'ID-card ask while VINs are still owed. Built on email_kit (bl_comp_0667).',
  updated_at = now()
 where key = 'document.agent_copy.reminder';
update app_private.email_catalog set
  purpose = 'Insurance back in review: the agent copy did not arrive in time; bookings paused. Repeats the vehicle-schedule '
         || 'ask while VINs are still owed. Built on email_kit (bl_comp_0667).',
  updated_at = now()
 where key = 'document.agent_copy.hold';
update app_private.email_catalog set
  purpose = 'Asks a carrier whose COI is approved but lists no readable VINs to upload insurance ID cards or the vehicle '
         || 'schedule (link opens the ID-card popup). Sent only when there is no agent-copy request to carry the ask: the COI '
         || 'came from the agent, or staff click "Request VIN schedule". Until a VIN is recorded (or Any auto) trucks cannot be posted.',
  owner_note = coalesce(owner_note || ' · ', '') || 'Kept for the no-agent-copy path only, 14 Dec 2026 (bl_comp_0667).',
  updated_at = now()
 where key = 'document.coi_vins.request';
