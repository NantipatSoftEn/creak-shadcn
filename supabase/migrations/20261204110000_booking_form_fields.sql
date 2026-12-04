-- Booking form v2: shop/brand, product category, booth power, logo, slip required at booking

-- event settings for the form
alter table public.events
  add column bank_name text,
  add column bank_account_no text,
  add column bank_account_name text,
  add column power_fee integer not null default 500 check (power_fee >= 0),
  add column product_categories text[] not null
    default array['การ์ด / ของสะสม', 'การ์ดเกม (TCG)', 'ฟิกเกอร์ / โมเดล', 'อุปกรณ์เสริม (ซอง กล่อง แฟ้ม)', 'อื่นๆ'];

-- what the customer filled in
alter table public.bookings
  add column product_category text,
  add column needs_power boolean not null default false,
  add column power_fee integer not null default 0 check (power_fee >= 0),
  add column logo_path text;

-- shop logos: anyone may upload, only admins read
insert into storage.buckets (id, name, public) values ('logos', 'logos', false)
  on conflict (id) do nothing;
create policy "logos anyone upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'logos');
create policy "logos admin read" on storage.objects for select to authenticated
  using (bucket_id = 'logos' and (select public.is_admin()));

-- create_booking now takes the whole form, and the slip when the customer pays up front
drop function if exists public.create_booking(uuid, uuid[], text, text, text, text, text, text);

create or replace function public.create_booking(
  p_event_id uuid,
  p_table_ids uuid[],
  p_customer_name text,
  p_phone text,
  p_email text default null,
  p_line_id text default null,
  p_shop_name text default null,
  p_note text default null,
  p_product_category text default null,
  p_needs_power boolean default false,
  p_logo_path text default null,
  p_slip_path text default null,
  p_slip_amount integer default null,
  p_slip_transferred_at timestamptz default null
)
returns table (booking_id uuid, booking_no text, total_amount integer, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_booking public.bookings;
  v_tables_total integer;
  v_count integer;
  v_power integer;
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

  perform 1 from public.tables
    where id = any (p_table_ids) and event_id = p_event_id
    for update;

  select count(*), coalesce(sum(coalesce(t.price_override, z.price, 0)), 0)
    into v_count, v_tables_total
    from public.tables t left join public.zones z on z.id = t.zone_id
    where t.id = any (p_table_ids) and t.event_id = p_event_id and t.status = 'available';

  if v_count <> array_length(p_table_ids, 1) then
    raise exception 'some tables are no longer available';
  end if;

  -- power is charged per booth
  v_power := case when p_needs_power then v_event.power_fee * v_count else 0 end;

  insert into public.bookings (event_id, customer_name, phone, email, line_id, shop_name,
                               customer_note, product_category, needs_power, power_fee, logo_path,
                               total_amount, status, expires_at)
  values (p_event_id, trim(p_customer_name), trim(p_phone), nullif(p_email, ''), nullif(p_line_id, ''),
          nullif(p_shop_name, ''), nullif(p_note, ''), p_product_category, coalesce(p_needs_power, false),
          v_power, p_logo_path, v_tables_total + v_power,
          case when p_slip_path is null then 'pending_payment' else 'awaiting_review' end,
          case when p_slip_path is null then now() + make_interval(mins => v_event.hold_minutes) end)
  returning * into v_booking;

  insert into public.booking_tables (booking_id, table_id, price)
  select v_booking.id, t.id, coalesce(t.price_override, z.price, 0)
  from public.tables t left join public.zones z on z.id = t.zone_id
  where t.id = any (p_table_ids);

  update public.tables set status = 'held', held_until = v_booking.expires_at
  where id = any (p_table_ids);

  if p_slip_path is not null then
    insert into public.payment_slips (booking_id, image_path, amount, transferred_at)
    values (v_booking.id, p_slip_path, p_slip_amount, p_slip_transferred_at);
  end if;

  return query select v_booking.id, v_booking.booking_no, v_booking.total_amount, v_booking.expires_at;
end;
$$;
