-- bl_comm_0628 — every notice a person gets also reaches their phone as a push (owner's ask, 6 Dec 2026; STAGING + PROD 6 Dec 2026 with his yes; prod anon SECURITY DEFINER still 36, names md5 unchanged).
-- "jo jis action ki email jati ya purany app mn jo notification ... yaha pe enable kar do, koi rahy na jay").
--
-- Before this, only five places pushed (tracking stall, dispatcher-posted load + its alert, load-match alert,
-- investor notices). Everything else reached the person only as a bell notice and/or an email.
-- Now:
--   1. Bell notice -> push. AFTER INSERT on app_private.notifications (in_app, recipient_user set): title, body and
--      url from the notice's payload (tg_notification_defaults already fills url). Staff-side rows
--      (recipient_role staff / marketing / support / finance / compliance_reviewer / owner = LoadBoot's own task
--      escalations) are not pushed: the Command Center is not in the app.
--   2. Email -> push. app_private.sys_email, after the email row is queued live for a known user: the subject as the
--      title, the first real line of the plain text as the body. Never for marketing / promo (class M, P), staff
--      mail (class S, group staff_internal) or newsletter / marketing groups. A blocked or switched-off email
--      (unsubscribe, catalog Off / Test, exit hold) never reaches this point, so it pushes nothing either.
--   3. One push per person and notice: the same event often writes a bell notice AND sends an email with the same
--      key; the first one pushes, the other is skipped for 3 minutes (push_outbox tag 'n:<key>:...').
--   4. Keys whose code already pushes on its own are left to that code (app_private.push_auto_skip).
--   5. The person's own switch wins: comm_preferences.push = false (Account -> Notifications) stops all of it.
--      Per key: email_catalog.push_enabled (new, default true) - the owner can turn one key's push off.
-- Pushes go through app_private.push_enqueue (push_outbox -> push-worker): users with no device are skipped there,
-- and the training / demo and comm-hold guards on push_outbox still apply. A push failure never blocks the notice
-- or the email.
-- No public function: the anon SECURITY DEFINER surface is unchanged.

alter table app_private.email_catalog add column if not exists push_enabled boolean not null default true;
comment on column app_private.email_catalog.push_enabled is
  'bl_comm_0628: also send this notice to the person''s phone as a push (bell notice or email with this key). Marketing, promo and staff mail never push.';

create index if not exists push_outbox_user_recent on app_private.push_outbox (user_id, created_at desc);

-- keys whose own code already calls push_enqueue (their tags are not 'n:...'): pushing them again would double up
create or replace function app_private.push_auto_skip(p_key text)
returns boolean language sql immutable
set search_path to 'app_private', 'public', 'pg_temp'
as $$
  select coalesce(p_key, '') in (
           'tracking.stalled',                                   -- cron_tracking_stall (bl_drv_0626)
           'dispatcher.load.posted', 'dispatcher.load.updated',  -- disp_post_notify_carrier
           'dispatcher.post.staff_alert',                        -- cc_dispatcher_post_alert
           'load.match.posted_truck', 'load.match.prefs',        -- match_send_alert
           'investor.notice')                                    -- inv_notify
      or coalesce(p_key, '') like 'inv.%';
$$;

create or replace function app_private.push_note(p_user uuid, p_key text, p_title text, p_body text, p_url text)
returns void language plpgsql security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $$
declare v_key text := coalesce(nullif(btrim(p_key), ''), 'notice');
begin
  if p_user is null or app_private.push_auto_skip(v_key) then return; end if;
  if not exists (select 1 from app_private.push_subscriptions s where s.user_id = p_user) then return; end if;
  if exists (select 1 from app_private.comm_preferences c where c.user_id = p_user and c.push is false) then return; end if;
  if exists (select 1 from app_private.email_catalog c where c.key = v_key and c.push_enabled is false) then return; end if;
  -- the same event as a bell notice AND an email: one push
  if exists (select 1 from app_private.push_outbox o
              where o.user_id = p_user and o.created_at > now() - interval '3 minutes'
                and starts_with(coalesce(o.tag, ''), 'n:' || v_key || ':')) then return; end if;
  perform app_private.push_enqueue(
    p_user,
    coalesce(nullif(btrim(p_title), ''), 'LoadBoot'),
    coalesce(nullif(btrim(p_body), ''), 'Open LoadBoot to see it.'),
    coalesce(nullif(btrim(p_url), ''), '/app/carrier/#notifications'),
    -- unique tag: two different notices never replace each other on the phone
    'n:' || v_key || ':' || left(md5(p_user::text || coalesce(p_title, '') || clock_timestamp()::text), 10));
exception when others then
  raise warning 'push_note % failed: %', v_key, sqlerrm;
end $$;

-- 1. bell notice -> push
create or replace function app_private.tg_notification_push()
returns trigger language plpgsql security definer
set search_path to 'app_private', 'public', 'pg_temp'
as $$
begin
  if coalesce(new.channel, 'in_app') <> 'in_app' or new.recipient_user is null or new.read_at is not null then return null; end if;
  if coalesce(new.recipient_role, '') in ('staff', 'marketing', 'support', 'finance', 'compliance_reviewer', 'owner') then return null; end if;
  perform app_private.push_note(new.recipient_user, new.template_key,
    new.payload->>'title', coalesce(new.payload->>'body', new.payload->>'message'), new.payload->>'url');
  return null;
exception when others then
  raise warning 'notification push failed for %: %', new.template_key, sqlerrm;
  return null;
end $$;

drop trigger if exists z_notification_push on app_private.notifications;
create trigger z_notification_push after insert on app_private.notifications
  for each row execute function app_private.tg_notification_push();

-- 2. email -> push: the body line = first real line of the plain text (not the "Hi Sam," greeting)
create or replace function app_private.push_email_line(p_text text)
returns text language sql immutable
set search_path to 'app_private', 'public', 'pg_temp'
as $$
  select left(regexp_replace(l, '\s+', ' ', 'g'), 160)
    from unnest(string_to_array(coalesce(p_text, ''), E'\n')) with ordinality as t(l, i)
   where btrim(l) <> '' and btrim(l) !~* '^(hi|hello|hey|dear)\y.{0,60},?$' and btrim(l) !~ '^https?://'
   order by i limit 1;
$$;

-- anchor patch of sys_email (read the live body, replace three anchors, refuse if any is missing)
do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('app_private.sys_email(text,text,text,text,text,text)'::regprocedure);
  if position('bl_comm_0628' in d) > 0 then raise notice 'sys_email already patched'; return; end if;
  n := replace(d, 'v_mode text; v_test_to text;', 'v_mode text; v_test_to text; v_ins boolean;');
  n := replace(n, E'  on conflict (idempotency_key) do nothing;\n',
                  E'  on conflict (idempotency_key) do nothing;\n  v_ins := found;\n');
  n := replace(n, E'end $function$',
$add$
  -- bl_comm_0628: the same notice on the person's phone as a push (never marketing, promo or staff mail)
  if v_ins and v_mode = 'live' and v_user is not null
     and coalesce(v_class, '') not in ('M', 'P', 'S')
     and coalesce(v_group, '') not in ('staff_internal', 'marketing', 'newsletter') then
    begin
      perform app_private.push_note(v_user, p_template,
        app_private.contact_expand(v_subj, true),
        app_private.contact_expand(app_private.push_email_line(p_text), true),
        app_private.notif_url_for(p_template));
    exception when others then null;
    end;
  end if;
end $function$$add$);
  if n = d or position('v_ins boolean' in n) = 0 or position('v_ins := found;' in n) = 0 or position('bl_comm_0628' in n) = 0 then
    raise exception 'sys_email anchors not found - not patched';
  end if;
  execute n;
end $patch$;

revoke all on function app_private.push_auto_skip(text) from public, anon, authenticated;
revoke all on function app_private.push_note(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function app_private.tg_notification_push() from public, anon, authenticated;
revoke all on function app_private.push_email_line(text) from public, anon, authenticated;
