-- A booking gets 3 slips that fail the automatic check. On the 3rd the booking is
-- cancelled and its tables are freed, so nobody can hold tables by sending fake slips.

drop function if exists public.auto_reject_slip(uuid, text);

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

  -- only act on a booking that is still waiting on this payment
  if v_booking.status not in ('pending_payment', 'awaiting_review', 'rejected') then
    return query select null::timestamptz, false, 0;
    return;
  end if;

  -- slips the automatic check rejected for this booking (admins' rejections not counted)
  select count(*) into v_failed from public.payment_slips
    where booking_id = v_booking.id and status = 'rejected'
      and reviewed_by is null and verify_status = 'failed';

  if v_failed >= c_max_attempts then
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
