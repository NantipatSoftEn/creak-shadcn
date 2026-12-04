-- Slips that clearly fail the Slip2Go check (fake, wrong amount, wrong receiver, reused)
-- are rejected automatically. The booking goes back to waiting for payment, and its tables
-- stay held for the event's hold time so the customer can send a new slip right away.

create or replace function public.auto_reject_slip(p_slip_id uuid, p_reason text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
  v_hold integer;
  v_until timestamptz;
begin
  select b.* into v_booking
    from public.bookings b join public.payment_slips s on s.booking_id = b.id
    where s.id = p_slip_id
    for update of b;
  if v_booking.id is null then raise exception 'slip not found'; end if;

  update public.payment_slips
    set status = 'rejected', reject_reason = p_reason, reviewed_at = now()
    where id = p_slip_id and status = 'pending';

  -- only reopen a booking that is still waiting on this payment
  if v_booking.status not in ('pending_payment', 'awaiting_review', 'rejected') then
    return null;
  end if;

  select e.hold_minutes into v_hold from public.events e where e.id = v_booking.event_id;
  v_until := now() + make_interval(mins => coalesce(v_hold, 15));

  update public.bookings
    set status = 'pending_payment', expires_at = v_until, admin_note = p_reason
    where id = v_booking.id;

  update public.tables t set status = 'held', held_until = v_until
  from public.booking_tables bt
  where bt.booking_id = v_booking.id and bt.table_id = t.id and t.status <> 'booked';

  return v_until;
end;
$$;

revoke execute on function public.auto_reject_slip(uuid, text) from public, anon, authenticated;
grant execute on function public.auto_reject_slip(uuid, text) to service_role;
