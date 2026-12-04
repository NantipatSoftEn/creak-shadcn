-- Admin: move a booking to other tables.
-- The old tables are freed, the new ones take the booking's state (booked when confirmed,
-- held otherwise), and the total is recalculated from the new tables (+ power per booth).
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
  if v_booking.status not in ('pending_payment', 'awaiting_review', 'confirmed') then
    raise exception 'booking is not active';
  end if;
  if coalesce(array_length(p_table_ids, 1), 0) = 0 then
    raise exception 'no tables selected';
  end if;
  select * into v_event from public.events where id = v_booking.event_id;

  -- lock every table involved, old and new
  perform 1 from public.tables
    where id = any (p_table_ids)
       or id in (select table_id from public.booking_tables where booking_id = p_booking_id)
    for update;

  -- new tables: same event, and free or already this booking's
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

  -- free the tables the booking gives up
  update public.tables set status = 'available', held_until = null
  where id in (select table_id from public.booking_tables where booking_id = p_booking_id)
    and not (id = any (p_table_ids));

  delete from public.booking_tables where booking_id = p_booking_id;
  insert into public.booking_tables (booking_id, table_id, price)
  select p_booking_id, t.id, coalesce(t.price_override, z.price, 0)
  from public.tables t left join public.zones z on z.id = t.zone_id
  where t.id = any (p_table_ids);

  update public.tables
    set status = case when v_booking.status = 'confirmed' then 'booked' else 'held' end,
        held_until = case when v_booking.status = 'confirmed' then null else v_booking.expires_at end
  where id = any (p_table_ids);

  v_power := case when v_booking.needs_power then v_event.power_fee * v_count else 0 end;
  v_old := v_booking.total_amount;

  update public.bookings
    set power_fee = v_power,
        total_amount = v_tables_total + v_power,
        admin_note = coalesce(nullif(p_note, ''), admin_note)
  where id = p_booking_id;

  return query select v_old, v_tables_total + v_power;
end;
$$;

revoke execute on function public.change_booking_tables(uuid, uuid[], text) from public, anon;
grant execute on function public.change_booking_tables(uuid, uuid[], text) to authenticated;
