-- Installment / partial payments (ทยอยโอน).
--
-- Every baht a booking has received is a row in public.booking_payments (the ledger):
--   slip   a slip Slip2Go confirmed genuine (counted by the amount read from the slip),
--          or one an admin counted by hand
--   cash   cash / other, entered by an admin
--   refund money given back, entered by an admin (subtracts)
--   void   cancels one earlier entry (nothing is ever deleted or edited)
-- bookings.paid_amount is the ledger total, kept in step by public.sync_booking_payment().
--
-- Status follows the cumulative paid amount (public.payment_next_status):
--   paid >= total                          -> confirmed (the confirmation email trigger fires)
--   paid >= the event's minimum            -> partially_paid: tables locked, no hold expiry
--   0 < paid < minimum                     -> pending_payment, hold timer starts again
--   once partially_paid or confirmed       -> never back below partially_paid (secured_at)
--   a Slip2Go slip that pays more than the total -> awaiting_review, an admin decides
-- Events with installment_min_percent null keep the exact-amount rule: the minimum is the total.

-- ---------------------------------------------------------------- settings
alter table public.events
  add column installment_min_percent integer
    check (installment_min_percent between 1 and 100),   -- null: no installments for this event
  add column installment_due_at timestamptz;              -- "pay in full by"

-- ---------------------------------------------------------------- booking money state
alter table public.bookings drop constraint bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('pending_payment', 'awaiting_review', 'partially_paid', 'confirmed',
                    'rejected', 'cancelled', 'expired'));

alter table public.bookings
  add column paid_amount numeric(12, 2) not null default 0,
  -- first time the booking reached partially_paid or confirmed; from then on it never drops lower
  add column secured_at timestamptz,
  -- stranded: money was counted but the booking could not go on (hold ran out below the minimum,
  -- or too many bad slips). Admins must refund or follow up.
  add column payment_flag text check (payment_flag in ('stranded')),
  -- secret for the customer's "pay more" page (/pay/<token>); 2 random UUIDs = 244 random bits
  add column pay_token text not null
    default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''));
create unique index bookings_pay_token_idx on public.bookings (pay_token);

-- a slip an admin uploaded from the back office (never auto-rejected)
alter table public.payment_slips
  add column added_by uuid references auth.users (id) on delete set null;

-- ---------------------------------------------------------------- ledger
create table public.booking_payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('slip', 'cash', 'refund', 'void')),
  amount numeric(12, 2) not null check (amount > 0),
  slip_id uuid references public.payment_slips (id),
  voids_id uuid references public.booking_payments (id),
  image_path text,             -- refund slip (optional), in the slips bucket
  note text,
  source text not null default 'admin' check (source in ('slip2go', 'admin', 'backfill')),
  created_by uuid references auth.users (id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now(),
  check ((kind = 'slip') = (slip_id is not null)),
  check ((kind = 'void') = (voids_id is not null))
);
create index booking_payments_booking_idx on public.booking_payments (booking_id, created_at);
-- a slip is counted once; an entry is voided once
create unique index booking_payments_slip_once on public.booking_payments (slip_id) where kind = 'slip';
create unique index booking_payments_void_once on public.booking_payments (voids_id) where kind = 'void';

alter table public.booking_payments enable row level security;
create policy "booking payments admin read" on public.booking_payments
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.booking_payments from anon, authenticated;

-- Append only, for everyone (service_role too). Rows go only when their booking is deleted.
create or replace function public.booking_payments_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.bookings b where b.id = old.booking_id) then
    return old;
  end if;
  raise exception 'payment history cannot be changed: add a void entry instead';
end;
$$;
create trigger booking_payments_append_only before update or delete on public.booking_payments
  for each row execute function public.booking_payments_append_only();

alter publication supabase_realtime add table public.booking_payments;

-- partial-payment emails are logged too
alter table public.email_logs drop constraint email_logs_kind_check;
alter table public.email_logs add constraint email_logs_kind_check
  check (kind in ('confirmation', 'test', 'resend', 'partial'));

-- ---------------------------------------------------------------- pure rules
-- Kept in step with src/features/booking/payment.ts (unit tested there).

create or replace function public.installment_min_amount(p_total integer, p_min_percent integer)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when p_min_percent is null then p_total::numeric
              else ceil(p_total * p_min_percent / 100.0) end;
$$;

create or replace function public.payment_next_status(
  p_current text,
  p_paid numeric,
  p_total integer,
  p_min_percent integer,
  p_secured boolean,
  p_review_overpaid boolean
)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    -- cancelled / expired bookings keep their status; admins handle any money on them
    when p_current not in ('pending_payment', 'awaiting_review', 'partially_paid', 'confirmed', 'rejected')
      then p_current
    when p_review_overpaid and p_paid > p_total and p_current <> 'confirmed' then 'awaiting_review'
    when p_paid > 0 and p_paid >= p_total then 'confirmed'
    when p_secured or p_current in ('partially_paid', 'confirmed') then 'partially_paid'
    when p_min_percent is not null and p_paid > 0
         and p_paid >= public.installment_min_amount(p_total, p_min_percent) then 'partially_paid'
    when p_paid > 0 then 'pending_payment'
    else p_current
  end;
$$;

-- ---------------------------------------------------------------- internal helpers
create or replace function public.booking_paid_total(p_booking_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case when p.kind = 'refund' then -p.amount else p.amount end), 0)
  from public.booking_payments p
  where p.booking_id = p_booking_id
    and p.kind <> 'void'
    and not exists (select 1 from public.booking_payments v where v.voids_id = p.id);
$$;

-- Tables follow the booking: booked when confirmed, held otherwise (with the hold time while
-- the booking still waits for its first payment).
create or replace function public.apply_booking_tables(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v public.bookings;
begin
  select * into v from public.bookings where id = p_booking_id;
  if v.status = 'confirmed' then
    update public.tables t set status = 'booked', held_until = null
    from public.booking_tables bt where bt.booking_id = v.id and bt.table_id = t.id;
  elsif v.status in ('partially_paid', 'awaiting_review', 'rejected') then
    update public.tables t set status = 'held', held_until = null
    from public.booking_tables bt where bt.booking_id = v.id and bt.table_id = t.id;
  elsif v.status = 'pending_payment' then
    update public.tables t set status = 'held', held_until = v.expires_at
    from public.booking_tables bt where bt.booking_id = v.id and bt.table_id = t.id;
  end if;
end;
$$;

-- Ask send-booking-email (pg_net, after commit) to mail the customer. Never blocks the caller.
create or replace function public.queue_booking_email(p_booking_id uuid, p_kind text, p_payment_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'email_hook_secret' limit 1;
  if v_url is null or v_secret is null then
    raise warning 'booking email: vault project_url or email_hook_secret missing, no % email', p_kind;
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/send-booking-email',
    body := jsonb_build_object('booking_id', p_booking_id, 'kind', p_kind, 'payment_id', p_payment_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-email-hook-secret', v_secret),
    timeout_milliseconds := 15000
  );
exception when others then
  raise warning 'booking email: could not queue % email: %', p_kind, sqlerrm;
end;
$$;

-- Recompute paid_amount from the ledger and move the booking (and its tables) to the status
-- the money says. p_review_overpaid: a Slip2Go slip paid too much -> admins review it.
-- p_reset_hold: money was just counted, so a booking still below the minimum gets a fresh hold.
create or replace function public.sync_booking_payment(
  p_booking_id uuid,
  p_review_overpaid boolean default false,
  p_reset_hold boolean default false
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  v_event public.events;
  v_paid numeric;
  v_next text;
begin
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null then raise exception 'booking not found'; end if;
  select * into v_event from public.events where id = v.event_id;

  v_paid := public.booking_paid_total(p_booking_id);
  v_next := public.payment_next_status(v.status, v_paid, v.total_amount,
                                       v_event.installment_min_percent,
                                       v.secured_at is not null, p_review_overpaid);

  update public.bookings set
    paid_amount = v_paid,
    status = v_next,
    expires_at = case
      when v_next = 'pending_payment'
           and (p_reset_hold or v.status <> 'pending_payment' or v.expires_at is null)
        then now() + make_interval(mins => coalesce(v_event.hold_minutes, 15))
      when v_next in ('partially_paid', 'confirmed', 'awaiting_review') then null
      else expires_at
    end,
    confirmed_at = case when v_next = 'confirmed' and v.status <> 'confirmed' then now() else confirmed_at end,
    secured_at = case when v_next in ('partially_paid', 'confirmed') then coalesce(secured_at, now())
                      else secured_at end,
    payment_flag = case when v_next in ('partially_paid', 'confirmed') then null else payment_flag end,
    -- left confirmed (tables changed, more to pay): the next confirmation sends a new email
    confirmation_email_status = case when v.status = 'confirmed' and v_next <> 'confirmed' then null
                                     else confirmation_email_status end,
    confirmation_email_error = case when v.status = 'confirmed' and v_next <> 'confirmed' then null
                                    else confirmation_email_error end,
    confirmation_email_sent_at = case when v.status = 'confirmed' and v_next <> 'confirmed' then null
                                      else confirmation_email_sent_at end,
    confirmation_email_id = case when v.status = 'confirmed' and v_next <> 'confirmed' then null
                                 else confirmation_email_id end
  where id = p_booking_id
  returning * into v;

  perform public.apply_booking_tables(p_booking_id);
  return v;
end;
$$;

-- Add one money entry and resync. A payment that leaves the booking short of the total
-- sends the "รับชำระบางส่วนแล้ว" email (p_notify).
create or replace function public.count_booking_payment(
  p_booking_id uuid,
  p_kind text,
  p_amount numeric,
  p_slip_id uuid default null,
  p_image_path text default null,
  p_note text default null,
  p_source text default 'admin',
  p_review_overpaid boolean default false,
  p_notify boolean default true
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  v_id uuid;
begin
  if p_kind not in ('slip', 'cash', 'refund') then raise exception 'bad payment kind %', p_kind; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be more than 0'; end if;

  insert into public.booking_payments (booking_id, kind, amount, slip_id, image_path, note, source,
                                       created_by, created_by_email)
  values (p_booking_id, p_kind, round(p_amount, 2), p_slip_id, p_image_path, nullif(btrim(p_note), ''),
          p_source, auth.uid(), public.current_admin_email())
  returning id into v_id;

  v := public.sync_booking_payment(p_booking_id, p_review_overpaid, p_kind <> 'refund');

  if p_notify and p_kind in ('slip', 'cash')
     and v.paid_amount < v.total_amount
     and v.status in ('pending_payment', 'partially_paid') then
    perform public.queue_booking_email(p_booking_id, 'partial', v_id);
  end if;
  return v;
end;
$$;

create or replace function public.payment_result(v public.bookings)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', v.status,
    'paid', v.paid_amount,
    'total', v.total_amount,
    'min_percent', e.installment_min_percent,
    'min_amount', public.installment_min_amount(v.total_amount, e.installment_min_percent),
    'due_at', e.installment_due_at,
    'expires_at', v.expires_at,
    'pay_token', v.pay_token
  )
  from public.events e where e.id = v.event_id;
$$;

-- Customer slip for a booking (shared by submit_slip and submit_payment_slip).
create or replace function public.attach_customer_slip(
  p_booking_id uuid,
  p_image_path text,
  p_amount integer,
  p_transferred_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  v_slip_id uuid;
begin
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null then raise exception 'booking not found'; end if;
  if v.status not in ('pending_payment', 'awaiting_review', 'rejected', 'partially_paid') then
    raise exception 'booking cannot take a slip in status %', v.status;
  end if;
  -- money already counted keeps the booking open: release_expired_holds hands it to admins instead
  if v.status = 'pending_payment' and v.expires_at < now() and v.paid_amount <= 0 then
    raise exception 'booking hold has expired';
  end if;
  if coalesce(p_image_path, '') = '' then raise exception 'slip image is required'; end if;

  insert into public.payment_slips (booking_id, image_path, amount, transferred_at)
  values (v.id, p_image_path, p_amount, p_transferred_at)
  returning id into v_slip_id;

  -- a slip is waiting: keep the tables, stop the hold clock while it is checked
  update public.bookings set status = 'awaiting_review' where id = v.id;
  perform public.apply_booking_tables(v.id);
  return v_slip_id;
end;
$$;

revoke execute on function public.booking_payments_append_only() from public, anon, authenticated;
revoke execute on function public.booking_paid_total(uuid) from public, anon, authenticated;
revoke execute on function public.apply_booking_tables(uuid) from public, anon, authenticated;
revoke execute on function public.queue_booking_email(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function public.sync_booking_payment(uuid, boolean, boolean) from public, anon, authenticated;
revoke execute on function public.count_booking_payment(uuid, text, numeric, uuid, text, text, text, boolean, boolean)
  from public, anon, authenticated;
revoke execute on function public.payment_result(public.bookings) from public, anon, authenticated;
revoke execute on function public.attach_customer_slip(uuid, text, integer, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------- customer RPCs
-- create_booking now also returns the pay-page token.
drop function if exists public.create_booking(uuid, uuid[], text, text, text, text, text, text, text,
                                              boolean, text, text, integer, timestamptz);

create function public.create_booking(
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
returns table (booking_id uuid, booking_no text, total_amount integer, expires_at timestamptz, pay_token text)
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

  -- power is charged once per booking (shop)
  v_power := case when p_needs_power then v_event.power_fee else 0 end;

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

  return query select v_booking.id, v_booking.booking_no, v_booking.total_amount, v_booking.expires_at,
                      v_booking.pay_token;
end;
$$;

-- Old entry point (booking no. + phone), kept for compatibility.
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
declare v_id uuid;
begin
  select id into v_id from public.bookings
    where booking_no = upper(btrim(p_booking_no))
      and regexp_replace(phone, '\D', '', 'g') = regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if v_id is null then raise exception 'booking not found'; end if;
  return public.attach_customer_slip(v_id, p_image_path, p_amount, p_transferred_at);
end;
$$;

-- ---------------------------------------------------------------- Slip2Go (service_role)
-- A slip Slip2Go confirmed genuine counts by the amount read from it.
drop function if exists public.auto_approve_slip(uuid);
create function public.auto_approve_slip(p_slip_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  v_slip public.payment_slips;
  v_amount numeric;
begin
  select b.* into v
    from public.bookings b join public.payment_slips s on s.booking_id = b.id
    where s.id = p_slip_id
    for update of b;
  if v.id is null then raise exception 'slip not found'; end if;
  if v.status not in ('pending_payment', 'awaiting_review', 'rejected', 'partially_paid') then
    raise exception 'booking is not waiting for payment (%)', v.status;
  end if;
  select * into v_slip from public.payment_slips where id = p_slip_id;
  if exists (select 1 from public.booking_payments p where p.slip_id = p_slip_id) then
    raise exception 'slip already counted';
  end if;
  v_amount := coalesce(v_slip.verified_amount, v_slip.amount);
  if v_amount is null or v_amount <= 0 then raise exception 'slip amount unknown'; end if;

  update public.payment_slips
    set status = 'approved', reviewed_at = now(), reject_reason = null
    where id = p_slip_id;

  v := public.count_booking_payment(v.id, 'slip', v_amount, p_slip_id, null, null, 'slip2go', true, true);
  return public.payment_result(v) || jsonb_build_object('counted', v_amount);
end;
$$;
revoke execute on function public.auto_approve_slip(uuid) from public, anon, authenticated;
grant execute on function public.auto_approve_slip(uuid) to service_role;

-- A slip that clearly fails the check. Booking still waiting for its first money: as before
-- (fresh hold, 3rd bad slip cancels). Booking that already has money: never cancelled.
create or replace function public.auto_reject_slip(p_slip_id uuid, p_reason text)
returns table (retry_until timestamptz, cancelled boolean, attempts integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_hold integer;
  v_until timestamptz;
  v_failed integer;
  c_max_attempts constant integer := 3;
begin
  select b.* into v_booking
    from public.bookings b join public.payment_slips s on s.booking_id = b.id
    where s.id = p_slip_id
    for update of b;
  if v_booking.id is null then raise exception 'slip not found'; end if;

  update public.payment_slips
    set status = 'rejected', reject_reason = p_reason, reviewed_at = now()
    where id = p_slip_id and status = 'pending';

  if v_booking.status not in ('pending_payment', 'awaiting_review', 'rejected', 'partially_paid') then
    return query select null::timestamptz, false, 0;
    return;
  end if;

  select count(*) into v_failed from public.payment_slips
    where booking_id = v_booking.id and status = 'rejected'
      and reviewed_by is null and verify_status = 'failed';

  -- already partially paid (or more): back to what the money says, tables stay locked
  if v_booking.secured_at is not null then
    update public.bookings set admin_note = p_reason where id = v_booking.id;
    perform public.sync_booking_payment(v_booking.id, false, false);
    return query select null::timestamptz, false, v_failed;
    return;
  end if;

  if v_failed >= c_max_attempts then
    if v_booking.paid_amount > 0 then
      -- money is in: do not cancel, hand to admins
      update public.bookings
        set status = 'awaiting_review', expires_at = null, payment_flag = 'stranded',
            admin_note = format('สลิปไม่ผ่าน %s ครั้ง แต่มีเงินที่นับแล้ว %s บาท ต้องคืน/ติดตาม (ล่าสุด: %s)',
                                v_failed, v_booking.paid_amount, p_reason)
        where id = v_booking.id;
      perform public.apply_booking_tables(v_booking.id);
      return query select null::timestamptz, false, v_failed;
      return;
    end if;
    update public.bookings
      set status = 'cancelled', expires_at = null,
          admin_note = format('ยกเลิกอัตโนมัติ: สลิปไม่ผ่าน %s ครั้ง (ล่าสุด: %s)', v_failed, p_reason)
      where id = v_booking.id;
    update public.tables t set status = 'available', held_until = null
    from public.booking_tables bt
    where bt.booking_id = v_booking.id and bt.table_id = t.id and t.status <> 'booked';
    return query select null::timestamptz, true, v_failed;
    return;
  end if;

  select e.hold_minutes into v_hold from public.events e where e.id = v_booking.event_id;
  v_until := now() + make_interval(mins => coalesce(v_hold, 15));

  update public.bookings
    set status = 'pending_payment', expires_at = v_until, admin_note = p_reason
    where id = v_booking.id;

  update public.tables t set status = 'held', held_until = v_until
  from public.booking_tables bt
  where bt.booking_id = v_booking.id and bt.table_id = t.id and t.status <> 'booked';

  return query select v_until, false, v_failed;
end;
$$;
revoke execute on function public.auto_reject_slip(uuid, text) from public, anon, authenticated;
grant execute on function public.auto_reject_slip(uuid, text) to service_role;

-- ---------------------------------------------------------------- hold expiry
-- A hold that ran out with money already counted (below the minimum) is not expired silently:
-- it goes to the admin queue flagged "มีเงินค้าง ต้องคืน/ติดตาม". Tables stay locked meanwhile.
create or replace function public.release_expired_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  with stranded as (
    update public.bookings b
      set status = 'awaiting_review', payment_flag = 'stranded', expires_at = null,
          admin_note = format('หมดเวลาล็อกโต๊ะ แต่มีเงินที่นับแล้ว %s บาท (ยังไม่ถึงขั้นต่ำ) ต้องคืน/ติดตาม',
                              b.paid_amount)
    where b.status = 'pending_payment' and b.expires_at < now() and b.paid_amount > 0
    returning b.id
  )
  update public.tables t set held_until = null
  from public.booking_tables bt
  where bt.table_id = t.id and bt.booking_id in (select id from stranded) and t.status = 'held';

  with expired as (
    update public.bookings b set status = 'expired'
    where b.status = 'pending_payment' and b.expires_at < now() and b.paid_amount <= 0
    returning b.id
  )
  update public.tables t set status = 'available', held_until = null
  from public.booking_tables bt
  where bt.table_id = t.id and bt.booking_id in (select id from expired) and t.status = 'held';
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------------------------------------------------------------- admin: slips
-- Approve a customer slip: it is counted (amount read by Slip2Go, else the typed amount, else
-- what was still owed). Events without installments: approving confirms the booking, as before.
create or replace function public.approve_slip(p_slip_id uuid, p_admin_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  v_slip public.payment_slips;
  v_min integer;
  v_amount numeric;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;

  select * into v_slip from public.payment_slips where id = p_slip_id;
  if v_slip.id is null then raise exception 'slip not found'; end if;
  select * into v from public.bookings where id = v_slip.booking_id for update;
  select e.installment_min_percent into v_min from public.events e where e.id = v.event_id;

  update public.payment_slips
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = null
    where id = p_slip_id;

  if not exists (select 1 from public.booking_payments p where p.slip_id = p_slip_id) then
    v_amount := coalesce(v_slip.verified_amount, v_slip.amount, greatest(v.total_amount - v.paid_amount, 0));
    if v_amount > 0 then
      v := public.count_booking_payment(v.id, 'slip', v_amount, p_slip_id, null, p_admin_note, 'admin',
                                        false, v_min is not null);
    end if;
  end if;

  if v_min is null then
    update public.bookings
      set status = 'confirmed', confirmed_at = now(), expires_at = null,
          secured_at = coalesce(secured_at, now()), payment_flag = null
      where id = v.id and status <> 'confirmed';
  else
    perform public.sync_booking_payment(v.id, false, false);
  end if;
  update public.bookings set admin_note = coalesce(p_admin_note, admin_note) where id = v.id;
  perform public.apply_booking_tables(v.id);
end;
$$;

-- Reject a slip. With p_release the booking is cancelled and the tables freed. A booking that is
-- already partially paid goes back to what its money says; otherwise the customer can send again.
create or replace function public.reject_slip(p_slip_id uuid, p_reason text, p_release boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v public.bookings;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;

  select b.* into v
    from public.bookings b join public.payment_slips s on s.booking_id = b.id
    where s.id = p_slip_id
    for update of b;
  if v.id is null then raise exception 'slip not found'; end if;
  if exists (select 1 from public.booking_payments p where p.slip_id = p_slip_id) then
    raise exception 'slip is already counted: void its payment entry instead';
  end if;

  update public.payment_slips
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = p_reason
    where id = p_slip_id;

  if p_release then
    update public.bookings set status = 'cancelled', expires_at = null, admin_note = p_reason where id = v.id;
    update public.tables t set status = 'available', held_until = null
    from public.booking_tables bt
    where bt.booking_id = v.id and bt.table_id = t.id;
  elsif v.secured_at is not null then
    update public.bookings set admin_note = p_reason where id = v.id;
    perform public.sync_booking_payment(v.id, false, false);
  else
    update public.bookings set status = 'rejected', admin_note = p_reason where id = v.id;
  end if;
end;
$$;

-- Admin uploads a slip from the back office. It is then checked by verify-slip: passed -> counted,
-- failed -> stays pending with a red warning until the admin counts or discards it.
create or replace function public.admin_add_slip(p_booking_id uuid, p_image_path text, p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if coalesce(p_image_path, '') = '' then raise exception 'slip image is required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be more than 0'; end if;
  if not exists (select 1 from public.bookings where id = p_booking_id) then
    raise exception 'booking not found';
  end if;
  insert into public.payment_slips (booking_id, image_path, amount, added_by)
  values (p_booking_id, p_image_path, round(p_amount)::integer, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- "ยืนยันนับยอด": count a pending slip with the amount the admin confirms.
create or replace function public.admin_count_slip(p_slip_id uuid, p_amount numeric, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_slip public.payment_slips;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into v_slip from public.payment_slips where id = p_slip_id for update;
  if v_slip.id is null then raise exception 'slip not found'; end if;
  if v_slip.status <> 'pending' then raise exception 'slip is not pending'; end if;
  if exists (select 1 from public.booking_payments p where p.slip_id = p_slip_id) then
    raise exception 'slip already counted';
  end if;
  update public.payment_slips
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), reject_reason = null
    where id = p_slip_id;
  perform public.count_booking_payment(v_slip.booking_id, 'slip', p_amount, p_slip_id, null,
                                       coalesce(nullif(btrim(p_note), ''), 'แอดมินยืนยันนับยอด'), 'admin',
                                       false, true);
end;
$$;

-- Drop an admin-uploaded slip that failed the check. The booking is not touched.
create or replace function public.admin_discard_slip(p_slip_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.payment_slips
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
        reject_reason = coalesce(nullif(btrim(p_reason), ''), 'แอดมินยกเลิกสลิป')
    where id = p_slip_id and status = 'pending' and added_by is not null;
  if not found then raise exception 'only a pending slip added by an admin can be discarded'; end if;
end;
$$;

-- ---------------------------------------------------------------- admin: ledger
-- cash / other (counted as received) or refund (given back). Both need a note.
create or replace function public.admin_add_payment(
  p_booking_id uuid,
  p_kind text,
  p_amount numeric,
  p_note text,
  p_image_path text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v public.bookings;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_kind not in ('cash', 'refund') then raise exception 'kind must be cash or refund'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'note is required'; end if;
  select * into v from public.bookings where id = p_booking_id for update;
  if v.id is null then raise exception 'booking not found'; end if;
  if p_kind = 'refund' and p_amount > v.paid_amount then
    raise exception 'refund is more than what was paid';
  end if;
  perform public.count_booking_payment(p_booking_id, p_kind, p_amount, null, p_image_path, p_note,
                                       'admin', false, true);
end;
$$;

-- Fix a mistake: a void entry cancels one earlier entry.
create or replace function public.admin_void_payment(p_payment_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare p public.booking_payments;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if coalesce(btrim(p_note), '') = '' then raise exception 'note is required'; end if;
  select * into p from public.booking_payments where id = p_payment_id;
  if p.id is null then raise exception 'payment not found'; end if;
  if p.kind = 'void' then raise exception 'a void entry cannot be voided'; end if;
  perform 1 from public.bookings where id = p.booking_id for update;
  if exists (select 1 from public.booking_payments v where v.voids_id = p.id) then
    raise exception 'payment is already voided';
  end if;
  insert into public.booking_payments (booking_id, kind, amount, voids_id, note, source,
                                       created_by, created_by_email)
  values (p.booking_id, 'void', p.amount, p.id, btrim(p_note), 'admin',
          auth.uid(), public.current_admin_email());
  perform public.sync_booking_payment(p.booking_id, false, false);
end;
$$;

-- Admin decides by hand: confirm the booking whatever the money says.
create or replace function public.admin_confirm_booking(p_booking_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.bookings
    set status = 'confirmed', confirmed_at = now(), expires_at = null,
        secured_at = coalesce(secured_at, now()), payment_flag = null,
        admin_note = coalesce(nullif(btrim(p_note), ''), admin_note)
    where id = p_booking_id
      and status in ('pending_payment', 'awaiting_review', 'partially_paid', 'rejected');
  if not found then raise exception 'booking cannot be confirmed in its status'; end if;
  perform public.apply_booking_tables(p_booking_id);
end;
$$;

-- Admin decides by hand: clear the review / stranded flag and let the money decide the status
-- again (below the minimum: a fresh hold so the customer can pay the rest).
create or replace function public.admin_resume_booking(p_booking_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.bookings
    set payment_flag = null, admin_note = coalesce(nullif(btrim(p_note), ''), admin_note)
    where id = p_booking_id and status in ('awaiting_review', 'rejected', 'pending_payment', 'partially_paid');
  if not found then raise exception 'booking is not active'; end if;
  perform public.sync_booking_payment(p_booking_id, false, true);
end;
$$;

revoke execute on function public.admin_add_slip(uuid, text, numeric) from public, anon;
revoke execute on function public.admin_count_slip(uuid, numeric, text) from public, anon;
revoke execute on function public.admin_discard_slip(uuid, text) from public, anon;
revoke execute on function public.admin_add_payment(uuid, text, numeric, text, text) from public, anon;
revoke execute on function public.admin_void_payment(uuid, text) from public, anon;
revoke execute on function public.admin_confirm_booking(uuid, text) from public, anon;
revoke execute on function public.admin_resume_booking(uuid, text) from public, anon;
grant execute on function public.admin_add_slip(uuid, text, numeric) to authenticated;
grant execute on function public.admin_count_slip(uuid, numeric, text) to authenticated;
grant execute on function public.admin_discard_slip(uuid, text) to authenticated;
grant execute on function public.admin_add_payment(uuid, text, numeric, text, text) to authenticated;
grant execute on function public.admin_void_payment(uuid, text) to authenticated;
grant execute on function public.admin_confirm_booking(uuid, text) to authenticated;
grant execute on function public.admin_resume_booking(uuid, text) to authenticated;

-- ---------------------------------------------------------------- admin: change tables
-- As before, plus: the status follows the money for the new total. Confirmed and now short ->
-- partially_paid (a new confirmation email goes out once fully paid again). Lower total ->
-- the overpaid amount shows as a refund to make. Never below partially_paid once reached.
create or replace function public.change_booking_tables(
  p_booking_id uuid,
  p_table_ids uuid[],
  p_note text default null
)
returns table (old_total integer, new_total integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_event public.events;
  v_count integer;
  v_tables_total integer;
  v_power integer;
  v_old integer;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if v_booking.id is null then raise exception 'booking not found'; end if;
  if v_booking.status not in ('pending_payment', 'awaiting_review', 'partially_paid', 'confirmed') then
    raise exception 'booking is not active';
  end if;
  if coalesce(array_length(p_table_ids, 1), 0) = 0 then
    raise exception 'no tables selected';
  end if;
  select * into v_event from public.events where id = v_booking.event_id;

  perform 1 from public.tables
    where id = any (p_table_ids)
       or id in (select table_id from public.booking_tables where booking_id = p_booking_id)
    for update;

  select count(*), coalesce(sum(coalesce(t.price_override, z.price, 0)), 0)
    into v_count, v_tables_total
    from public.tables t left join public.zones z on z.id = t.zone_id
    where t.id = any (p_table_ids)
      and t.event_id = v_booking.event_id
      and (t.status = 'available'
           or t.id in (select table_id from public.booking_tables where booking_id = p_booking_id));
  if v_count <> array_length(p_table_ids, 1) then
    raise exception 'some tables are no longer available';
  end if;

  update public.tables set status = 'available', held_until = null
  where id in (select table_id from public.booking_tables where booking_id = p_booking_id)
    and not (id = any (p_table_ids));

  delete from public.booking_tables where booking_id = p_booking_id;
  insert into public.booking_tables (booking_id, table_id, price)
  select p_booking_id, t.id, coalesce(t.price_override, z.price, 0)
  from public.tables t left join public.zones z on z.id = t.zone_id
  where t.id = any (p_table_ids);

  -- power is charged once per booking
  v_power := case when v_booking.needs_power then v_event.power_fee else 0 end;
  v_old := v_booking.total_amount;

  update public.bookings
    set power_fee = v_power,
        total_amount = v_tables_total + v_power,
        admin_note = coalesce(nullif(p_note, ''), admin_note)
  where id = p_booking_id;

  if v_booking.status = 'awaiting_review' then
    -- a slip is being checked: leave the status to that check
    perform public.apply_booking_tables(p_booking_id);
  else
    perform public.sync_booking_payment(p_booking_id, false, false);
  end if;

  return query select v_old, v_tables_total + v_power;
end;
$$;

revoke execute on function public.change_booking_tables(uuid, uuid[], text) from public, anon;
grant execute on function public.change_booking_tables(uuid, uuid[], text) to authenticated;
