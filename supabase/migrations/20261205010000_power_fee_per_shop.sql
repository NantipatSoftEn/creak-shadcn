-- Electricity (power) fee is charged once per booking (per shop), not per table.
-- Existing bookings keep the amounts they were created with; only new bookings and
-- table changes made from the back office use the per-shop fee.
do $$
declare
  f text;
  d text;
begin
  foreach f in array array[
    'public.create_booking(uuid,uuid[],text,text,text,text,text,text,text,boolean,text,text,integer,timestamp with time zone)',
    'public.change_booking_tables(uuid,uuid[],text)'
  ] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('v_event.power_fee * v_count' in d) = 0 then
      raise exception 'power fee formula not found in %', f;
    end if;
    execute replace(d, 'v_event.power_fee * v_count', 'v_event.power_fee');
  end loop;
end
$$;
