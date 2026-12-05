-- Existing bookings: every slip already approved becomes a ledger entry, so paid_amount is right
-- from the start. Statuses are NOT changed. Confirmed bookings count as secured (never drop below
-- partially_paid). Amount: what Slip2Go read, else what the customer typed, else the booking total.
insert into public.booking_payments (booking_id, kind, amount, slip_id, note, source, created_at)
select s.booking_id, 'slip', coalesce(s.verified_amount, s.amount, b.total_amount), s.id,
       'ยอดจากสลิปที่อนุมัติก่อนมีระบบทยอยโอน', 'backfill', coalesce(s.reviewed_at, s.created_at)
from public.payment_slips s
join public.bookings b on b.id = s.booking_id
where s.status = 'approved'
  and coalesce(s.verified_amount, s.amount, b.total_amount) > 0
  and not exists (select 1 from public.booking_payments p where p.slip_id = s.id);

update public.bookings b
  set paid_amount = public.booking_paid_total(b.id)
  where exists (select 1 from public.booking_payments p where p.booking_id = b.id);

update public.bookings
  set secured_at = coalesce(confirmed_at, updated_at)
  where status = 'confirmed' and secured_at is null;
