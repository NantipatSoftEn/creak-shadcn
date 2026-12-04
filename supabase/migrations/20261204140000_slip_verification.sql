-- Automatic slip checks with Slip2Go.
-- The verify-slip Edge Function reads the slip's QR code through Slip2Go, which asks the bank
-- whether the transfer is real, then checks amount, receiving account, transfer time and reuse.
-- A slip that passes every check confirms its booking with no admin; anything else waits for an admin.

alter table public.payment_slips
  add column verify_status text
    check (verify_status in ('checking', 'passed', 'failed', 'error')),
  add column verify_code text,          -- Slip2Go result code, e.g. 200000
  add column verify_message text,       -- why it failed, in Thai, shown to admins
  add column trans_ref text,            -- the bank's transaction reference from the slip
  add column verified_amount numeric(12, 2),
  add column receiver_name text,
  add column receiver_account text,     -- masked by the bank, e.g. xxx-x-x5366-x
  add column sender_name text,
  add column verify_raw jsonb,          -- Slip2Go's whole answer, for disputes
  add column verified_at timestamptz;

-- One real transfer can pay for one booking only.
create unique index payment_slips_trans_ref_passed_idx
  on public.payment_slips (trans_ref)
  where verify_status = 'passed';

-- Server only (Edge Function with the service role): confirm a booking whose slip passed.
create or replace function public.auto_approve_slip(p_slip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_booking public.bookings;
begin
  select b.* into v_booking
    from public.bookings b join public.payment_slips s on s.booking_id = b.id
    where s.id = p_slip_id
    for update of b;
  if v_booking.id is null then raise exception 'slip not found'; end if;
  if v_booking.status not in ('pending_payment', 'awaiting_review', 'rejected') then
    raise exception 'booking is not waiting for payment (%)', v_booking.status;
  end if;

  update public.payment_slips
    set status = 'approved', reviewed_at = now(), reject_reason = null
    where id = p_slip_id;

  update public.bookings
    set status = 'confirmed', confirmed_at = now(), expires_at = null
    where id = v_booking.id;

  update public.tables t set status = 'booked', held_until = null
  from public.booking_tables bt
  where bt.booking_id = v_booking.id and bt.table_id = t.id;
end;
$$;

revoke execute on function public.auto_approve_slip(uuid) from public, anon, authenticated;
grant execute on function public.auto_approve_slip(uuid) to service_role;
