-- bl_disp_0721 — one truck = one live availability post (owner, 17 Dec 2026: "ek truck ki ek hi live post — ya Empty ya Booked/backhaul")
--
-- Before: cc_post_truck only INSERTed. A carrier whose truck was posted "Empty in Dallas", then got booked off-platform and
-- posted "Booked — need a backhaul", had TWO live posts for one truck for up to 24 h; the dispatcher kept sourcing Dallas
-- loads for a truck that was already loaded. Booking a LoadBoot trip on the truck did not close its post either.
--
-- After:
--   1. cc_post_truck: a new post for a truck closes that truck's other live posts (active/paused).
--        new backhaul over an old empty  -> old becomes 'filled'  (the truck got booked)
--        anything else (new empty, or a second backhaul) -> old becomes 'expired' (replaced)
--      The result gains `replaced` (how many were closed) so the client can say so.
--   2. A trip that newly takes a truck (insert, truck assigned/changed, or un-cancelled) marks that truck's live posts
--      'filled'. Progress along planned -> dispatched -> in_transit does NOT fire, so a backhaul posted while the truck is
--      on its current load survives until the NEXT load is booked.
--   3. Other trucks' posts are never touched.
--
-- cc_post_truck is patched from its live definition by anchor (same body on staging and prod: md5 6068e4ec…9b58 on 17 Dec).
-- No new public function: the anon-executable SECURITY DEFINER surface is unchanged.

do $mig$
declare d text; d0 text;
begin
  d := pg_get_functiondef('public.cc_post_truck(jsonb)'::regprocedure);
  if position('bl_disp_0721' in d) > 0 then return; end if;   -- already patched
  d0 := d;
  d := replace(d, 'v_kind text; v_trucks int;', 'v_kind text; v_replaced int := 0; v_trucks int;');
  d := replace(d, E'  returning id into v_id;\n', E'  returning id into v_id;\n\n'
    || E'  -- bl_disp_0721: one truck = one live post. Close this truck''s other live posts.\n'
    || E'  update app_private.truck_postings\n'
    || E'     set status = case when v_kind = ''backhaul'' and post_kind = ''empty'' then ''filled'' else ''expired'' end, updated_at = now()\n'
    || E'   where truck_id = v_truck.id and carrier_id = v_org and id <> v_id and status in (''active'', ''paused'');\n'
    || E'  get diagnostics v_replaced = row_count;\n');
  d := replace(d, '''geocoded'', (v_lat is not null));', '''geocoded'', (v_lat is not null), ''replaced'', v_replaced);');
  if d = d0 or position('v_replaced int := 0' in d) = 0 or position('get diagnostics v_replaced' in d) = 0
     or position('''replaced'', v_replaced' in d) = 0 then
    raise exception 'bl_disp_0721: cc_post_truck anchors not found — definition changed, patch by hand';
  end if;
  execute d;
end $mig$;

create or replace function app_private.trg_trip_fills_posting() returns trigger
  language plpgsql security definer set search_path = app_private, public, pg_temp as $$
declare v_truck uuid; v_on constant text[] := array['planned', 'dispatched', 'in_transit'];
begin
  if not (new.status = any (v_on)) then return new; end if;
  if tg_op = 'UPDATE' and old.status = any (v_on)
     and old.truck_id is not distinct from new.truck_id and old.truck_no is not distinct from new.truck_no then
    return new;   -- the same load moving along: leave a backhaul post alone
  end if;
  v_truck := new.truck_id;
  if v_truck is null and nullif(btrim(coalesce(new.truck_no, '')), '') is not null then
    select t.id into v_truck from app_private.fleet_trucks t
     where t.carrier_id = new.carrier_id and lower(btrim(t.unit_no)) = lower(btrim(new.truck_no)) limit 1;
  end if;
  if v_truck is null then return new; end if;
  update app_private.truck_postings set status = 'filled', updated_at = now()
   where truck_id = v_truck and carrier_id = new.carrier_id and status in ('active', 'paused');
  return new;
end $$;
revoke all on function app_private.trg_trip_fills_posting() from public, anon, authenticated;

drop trigger if exists trg_trip_fills_posting on app_private.trips;
create trigger trg_trip_fills_posting after insert or update of status, truck_id, truck_no on app_private.trips
  for each row execute function app_private.trg_trip_fills_posting();
