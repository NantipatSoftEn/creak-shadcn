-- MAYUCARD: table booking for card-sale events
-- events -> zones -> tables, bookings -> booking_tables, payment_slips
-- Admins are rows in public.admins (auth user ids). Customers book anonymously
-- through the create_booking / submit_slip RPCs.

-- ---------------------------------------------------------------- helpers
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

create policy "admins read self" on public.admins
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- events
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  venue text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'open', 'closed', 'archived')),
  hold_minutes integer not null default 15 check (hold_minutes between 1 and 1440),
  floorplan_url text,
  canvas_width integer not null default 1200 check (canvas_width > 0),
  canvas_height integer not null default 800 check (canvas_height > 0),
  bank_info text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  prefix text not null default '',
  color text not null default '#d9232a',
  price integer not null default 0 check (price >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index zones_event_id_idx on public.zones (event_id);

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  zone_id uuid references public.zones (id) on delete set null,
  code text not null,
  price_override integer check (price_override >= 0),
  x numeric not null default 0,
  y numeric not null default 0,
  w numeric not null default 60 check (w > 0),
  h numeric not null default 36 check (h > 0),
  rotation numeric not null default 0,
  status text not null default 'available'
    check (status in ('available', 'held', 'booked', 'blocked')),
  held_until timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, code)
);
create index tables_event_id_idx on public.tables (event_id);
create index tables_zone_id_idx on public.tables (zone_id);

-- Non-bookable shapes drawn on the plan: walkway labels, sponsor blocks, stage …
create table public.layout_shapes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null default 'rect' check (kind in ('rect', 'label')),
  label text,
  color text not null default '#64748b',
  x numeric not null default 0,
  y numeric not null default 0,
  w numeric not null default 120 check (w > 0),
  h numeric not null default 40 check (h > 0),
  created_at timestamptz not null default now()
);
create index layout_shapes_event_id_idx on public.layout_shapes (event_id);

-- ---------------------------------------------------------------- bookings
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_no text not null unique
    default ('MC' || to_char(now(), 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 5))),
  event_id uuid not null references public.events (id) on delete cascade,
  customer_name text not null,
  phone text not null,
  email text,
  line_id text,
  shop_name text,
  total_amount integer not null default 0 check (total_amount >= 0),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'awaiting_review', 'confirmed', 'rejected', 'cancelled', 'expired')),
  expires_at timestamptz,
  customer_note text,
  admin_note text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_event_id_idx on public.bookings (event_id);
create index bookings_status_idx on public.bookings (status);

create table public.booking_tables (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  table_id uuid not null references public.tables (id) on delete restrict,
  price integer not null check (price >= 0),
  primary key (booking_id, table_id)
);
create index booking_tables_table_id_idx on public.booking_tables (table_id);

create table public.payment_slips (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  image_path text not null,
  amount integer check (amount >= 0),
  transferred_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index payment_slips_booking_id_idx on public.payment_slips (booking_id);
create index payment_slips_status_idx on public.payment_slips (status);

-- ---------------------------------------------------------------- updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();
create trigger tables_touch before update on public.tables
  for each row execute function public.touch_updated_at();
create trigger bookings_touch before update on public.bookings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- RLS
alter table public.events enable row level security;
alter table public.zones enable row level security;
alter table public.tables enable row level security;
alter table public.layout_shapes enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_tables enable row level security;
alter table public.payment_slips enable row level security;

-- Public can see published events and their plan; admins see and edit everything.
create policy "events public read" on public.events for select
  using (status in ('open', 'closed') or (select public.is_admin()));
create policy "events admin write" on public.events for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "zones public read" on public.zones for select using (
  (select public.is_admin())
  or exists (select 1 from public.events e where e.id = event_id and e.status in ('open', 'closed')));
create policy "zones admin write" on public.zones for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "tables public read" on public.tables for select using (
  (select public.is_admin())
  or exists (select 1 from public.events e where e.id = event_id and e.status in ('open', 'closed')));
create policy "tables admin write" on public.tables for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "shapes public read" on public.layout_shapes for select using (
  (select public.is_admin())
  or exists (select 1 from public.events e where e.id = event_id and e.status in ('open', 'closed')));
create policy "shapes admin write" on public.layout_shapes for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Bookings and slips: admins only. Customers go through the RPCs below.
create policy "bookings admin" on public.bookings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "booking_tables admin" on public.booking_tables for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "slips admin" on public.payment_slips for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------- RPCs
-- Free any hold whose time ran out. Safe to call often.
create or replace function public.release_expired_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  with expired as (
    update public.bookings b set status = 'expired'
    where b.status = 'pending_payment' and b.expires_at < now()
    returning b.id
  )
  update public.tables t set status = 'available', held_until = null
  from public.booking_tables bt
  where bt.table_id = t.id and bt.booking_id in (select id from expired) and t.status = 'held';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Customer: hold tables and create a booking in one step.
create or replace function public.create_booking(
  p_event_id uuid,
  p_table_ids uuid[],
  p_customer_name text,
  p_phone text,
  p_email text default null,
  p_line_id text default null,
  p_shop_name text default null,
  p_note text default null
)
returns table (booking_id uuid, booking_no text, total_amount integer, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_booking public.bookings;
  v_total integer;
  v_count integer;
begin
  perform public.release_expired_holds();

  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null or v_event.status <> 'open' then
    raise exception 'event is not open for booking';
  end if;
  if coalesce(array_length(p_table_ids, 1), 0) = 0 then
    raise exception 'no tables selected';
  end if;
  if coalesce(trim(p_customer_name), '') = '' or coalesce(trim(p_phone), '') = '' then
    raise exception 'name and phone are required';
  end if;

  -- lock the rows so two people cannot take the same table
  perform 1 from public.tables
    where id = any (p_table_ids) and event_id = p_event_id
    for update;

  select count(*), coalesce(sum(coalesce(t.price_override, z.price, 0)), 0)
    into v_count, v_total
    from public.tables t left join public.zones z on z.id = t.zone_id
    where t.id = any (p_table_ids) and t.event_id = p_event_id and t.status = 'available';

  if v_count <> array_length(p_table_ids, 1) then
    raise exception 'some tables are no longer available';
  end if;

  insert into public.bookings (event_id, customer_name, phone, email, line_id, shop_name,
                               customer_note, total_amount, expires_at)
  values (p_event_id, trim(p_customer_name), trim(p_phone), p_email, p_line_id, p_shop_name,
          p_note, v_total, now() + make_interval(mins => v_event.hold_minutes))
  returning * into v_booking;

  insert into public.booking_tables (booking_id, table_id, price)
  select v_booking.id, t.id, coalesce(t.price_override, z.price, 0)
  from public.tables t left join public.zones z on z.id = t.zone_id
  where t.id = any (p_table_ids);

  update public.tables set status = 'held', held_until = v_booking.expires_at
  where id = any (p_table_ids);

  return query select v_booking.id, v_booking.booking_no, v_booking.total_amount, v_booking.expires_at;
end;
$$;

-- Customer: attach a slip (already uploaded to the slips bucket) to a booking.
create or replace function public.submit_slip(
  p_booking_no text,
  p_phone text,
  p_image_path text,
  p_amount integer default null,
  p_transferred_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_slip_id uuid;
begin
  select * into v_booking from public.bookings
    where booking_no = p_booking_no and phone = trim(p_phone)
    for update;
  if v_booking.id is null then
    raise exception 'booking not found';
  end if;
  if v_booking.status not in ('pending_payment', 'awaiting_review', 'rejected') then
    raise exception 'booking cannot take a slip in status %', v_booking.status;
  end if;
  if v_booking.status = 'pending_payment' and v_booking.expires_at < now() then
    raise exception 'booking hold has expired';
  end if;

  insert into public.payment_slips (booking_id, image_path, amount, transferred_at)
  values (v_booking.id, p_image_path, p_amount, p_transferred_at)
  returning id into v_slip_id;

  update public.bookings set status = 'awaiting_review' where id = v_booking.id;
  -- keep the tables held while the admin reviews
  update public.tables t set status = 'held', held_until = null
  from public.booking_tables bt
  where bt.booking_id = v_booking.id and bt.table_id = t.id and t.status <> 'booked';

  return v_slip_id;
end;
$$;

-- Admin: approve a slip -> booking confirmed, tables booked.
create or replace function public.approve_slip(p_slip_id uuid, p_admin_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_booking_id uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;

  update public.payment_slips
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = null
    where id = p_slip_id
    returning booking_id into v_booking_id;
  if v_booking_id is null then raise exception 'slip not found'; end if;

  update public.bookings
    set status = 'confirmed', confirmed_at = now(), expires_at = null,
        admin_note = coalesce(p_admin_note, admin_note)
    where id = v_booking_id;

  update public.tables t set status = 'booked', held_until = null
  from public.booking_tables bt
  where bt.booking_id = v_booking_id and bt.table_id = t.id;
end;
$$;

-- Admin: reject a slip. With p_release the booking is cancelled and the tables freed;
-- otherwise the customer can upload a new slip.
create or replace function public.reject_slip(p_slip_id uuid, p_reason text, p_release boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_booking_id uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;

  update public.payment_slips
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = p_reason
    where id = p_slip_id
    returning booking_id into v_booking_id;
  if v_booking_id is null then raise exception 'slip not found'; end if;

  if p_release then
    update public.bookings set status = 'cancelled', admin_note = p_reason where id = v_booking_id;
    update public.tables t set status = 'available', held_until = null
    from public.booking_tables bt
    where bt.booking_id = v_booking_id and bt.table_id = t.id;
  else
    update public.bookings set status = 'rejected', admin_note = p_reason where id = v_booking_id;
  end if;
end;
$$;

-- Admin: cancel a booking and free its tables.
create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.bookings set status = 'cancelled', admin_note = coalesce(p_reason, admin_note)
    where id = p_booking_id;
  update public.tables t set status = 'available', held_until = null
  from public.booking_tables bt
  where bt.booking_id = p_booking_id and bt.table_id = t.id;
end;
$$;

-- Admin: copy zones, tables and shapes from one event to another (replaces the target's layout).
create or replace function public.copy_layout(p_from_event uuid, p_to_event uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_from_event = p_to_event then raise exception 'source and target are the same'; end if;
  if exists (
    select 1 from public.booking_tables bt join public.tables t on t.id = bt.table_id
    where t.event_id = p_to_event
  ) then
    raise exception 'target event already has bookings';
  end if;

  delete from public.tables where event_id = p_to_event;
  delete from public.zones where event_id = p_to_event;
  delete from public.layout_shapes where event_id = p_to_event;

  create temp table zone_map on commit drop as
    select z.id as old_id, gen_random_uuid() as new_id from public.zones z where z.event_id = p_from_event;

  insert into public.zones (id, event_id, name, prefix, color, price, sort_order)
  select m.new_id, p_to_event, z.name, z.prefix, z.color, z.price, z.sort_order
  from public.zones z join zone_map m on m.old_id = z.id;

  insert into public.tables (event_id, zone_id, code, price_override, x, y, w, h, rotation, status, note)
  select p_to_event, m.new_id, t.code, t.price_override, t.x, t.y, t.w, t.h, t.rotation,
         case when t.status = 'blocked' then 'blocked' else 'available' end, t.note
  from public.tables t left join zone_map m on m.old_id = t.zone_id
  where t.event_id = p_from_event;
  get diagnostics n = row_count;

  insert into public.layout_shapes (event_id, kind, label, color, x, y, w, h)
  select p_to_event, kind, label, color, x, y, w, h from public.layout_shapes where event_id = p_from_event;

  update public.events e set floorplan_url = coalesce(e.floorplan_url, s.floorplan_url),
    canvas_width = s.canvas_width, canvas_height = s.canvas_height
  from public.events s where s.id = p_from_event and e.id = p_to_event;

  return n;
end;
$$;

revoke execute on function public.approve_slip(uuid, text) from anon;
revoke execute on function public.reject_slip(uuid, text, boolean) from anon;
revoke execute on function public.cancel_booking(uuid, text) from anon;
revoke execute on function public.copy_layout(uuid, uuid) from anon;

-- ---------------------------------------------------------------- realtime
alter publication supabase_realtime add table public.tables;
alter publication supabase_realtime add table public.bookings;
alter publication supabase_realtime add table public.payment_slips;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public) values ('floorplans', 'floorplans', true)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('slips', 'slips', false)
  on conflict (id) do nothing;

create policy "floorplans admin write" on storage.objects for all to authenticated
  using (bucket_id = 'floorplans' and (select public.is_admin()))
  with check (bucket_id = 'floorplans' and (select public.is_admin()));

-- anyone may upload a slip (the path is then attached via submit_slip); only admins read them
create policy "slips anyone upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'slips');
create policy "slips admin read" on storage.objects for select to authenticated
  using (bucket_id = 'slips' and (select public.is_admin()));
