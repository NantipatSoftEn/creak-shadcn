-- Customer "ชำระเพิ่ม" page: /pay/<token>.
-- The token (bookings.pay_token) is the only key: whoever has the link sees the booking's money
-- (no phone / email / notes) and can send a slip. A customer without the link looks it up with
-- booking no. + phone through the booking-lookup Edge Function, which limits failed attempts.

-- ---------------------------------------------------------------- page data
create or replace function public.payment_page(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.bookings;
  e public.events;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  select * into v from public.bookings where pay_token = p_token;
  if v.id is null then return null; end if;
  select * into e from public.events where id = v.event_id;

  return jsonb_build_object(
    'booking_no', v.booking_no,
    'status', v.status,
    'shop_name', v.shop_name,
    'customer_name', v.customer_name,
    'total_amount', v.total_amount,
    'paid_amount', v.paid_amount,
    'power_fee', v.power_fee,
    'expires_at', v.expires_at,
    'created_at', v.created_at,
    'event', jsonb_build_object(
      'name', e.name,
      'slug', e.slug,
      'bank_name', e.bank_name,
      'bank_account_no', e.bank_account_no,
      'bank_account_name', e.bank_account_name,
      'bank_info', e.bank_info,
      'hold_minutes', e.hold_minutes,
      'installment_min_percent', e.installment_min_percent,
      'installment_due_at', e.installment_due_at
    ),
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object('code', t.code, 'price', bt.price) order by t.code)
      from public.booking_tables bt join public.tables t on t.id = bt.table_id
      where bt.booking_id = v.id), '[]'::jsonb),
    -- counted money, voided entries left out
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'amount', p.amount,
                                          'created_at', p.created_at) order by p.created_at)
      from public.booking_payments p
      where p.booking_id = v.id and p.kind <> 'void'
        and not exists (select 1 from public.booking_payments x where x.voids_id = p.id)), '[]'::jsonb),
    -- the customer's own slips (waiting or not accepted, with the reason)
    'slips', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'status', s.status, 'amount', s.amount,
                                          'created_at', s.created_at, 'reject_reason', s.reject_reason,
                                          'verify_status', s.verify_status) order by s.created_at)
      from public.payment_slips s
      where s.booking_id = v.id and s.added_by is null and s.status <> 'approved'), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.payment_page(text) from public;
grant execute on function public.payment_page(text) to anon, authenticated;

-- Slip from the pay page (already uploaded to the slips bucket).
create or replace function public.submit_payment_slip(
  p_token text,
  p_image_path text,
  p_amount integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'booking not found'; end if;
  select id into v_id from public.bookings where pay_token = p_token;
  if v_id is null then raise exception 'booking not found'; end if;
  return public.attach_customer_slip(v_id, p_image_path, p_amount, null);
end;
$$;
revoke execute on function public.submit_payment_slip(text, text, integer) from public;
grant execute on function public.submit_payment_slip(text, text, integer) to anon, authenticated;

-- ---------------------------------------------------------------- lookup with rate limit
create table public.pay_lookup_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  booking_no text,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index pay_lookup_attempts_ip_idx on public.pay_lookup_attempts (ip, created_at);
create index pay_lookup_attempts_no_idx on public.pay_lookup_attempts (booking_no, created_at);
alter table public.pay_lookup_attempts enable row level security;
revoke all on public.pay_lookup_attempts from anon, authenticated;

-- Server only (booking-lookup Edge Function). Returns the pay token, null when nothing matches,
-- or raises 'too many attempts' after 10 failures from one IP or 5 on one booking no. in 15 min.
create or replace function public.pay_lookup(p_booking_no text, p_phone text, p_ip text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_no text := upper(btrim(coalesce(p_booking_no, '')));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_ip text := coalesce(nullif(btrim(p_ip), ''), 'unknown');
  v_token text;
begin
  delete from public.pay_lookup_attempts where created_at < now() - interval '1 day';

  if (select count(*) from public.pay_lookup_attempts
        where ip = v_ip and not ok and created_at > now() - interval '15 minutes') >= 10
     or (select count(*) from public.pay_lookup_attempts
           where booking_no = v_no and not ok and created_at > now() - interval '15 minutes') >= 5 then
    raise exception 'too many attempts';
  end if;

  if v_no <> '' and length(v_phone) >= 9 then
    select pay_token into v_token from public.bookings
      where booking_no = v_no and regexp_replace(phone, '\D', '', 'g') = v_phone;
  end if;

  insert into public.pay_lookup_attempts (ip, booking_no, ok) values (v_ip, v_no, v_token is not null);
  return v_token;
end;
$$;
revoke execute on function public.pay_lookup(text, text, text) from public, anon, authenticated;
grant execute on function public.pay_lookup(text, text, text) to service_role;
