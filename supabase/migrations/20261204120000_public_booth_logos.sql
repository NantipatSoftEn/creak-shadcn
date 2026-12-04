-- Show shop logos on booked tables in the public floorplan.
-- Only logos of confirmed bookings become readable; pending ones and everything else stay private.

create or replace function public.is_public_logo(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.logo_path = p_path and b.status = 'confirmed'
  );
$$;

-- table -> logo of the confirmed booking that holds it
create or replace function public.booked_logos(p_event_id uuid)
returns table (table_id uuid, logo_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select bt.table_id, b.logo_path
  from public.booking_tables bt
  join public.bookings b on b.id = bt.booking_id
  where b.event_id = p_event_id
    and b.status = 'confirmed'
    and b.logo_path is not null;
$$;

grant execute on function public.is_public_logo(text) to anon, authenticated;
grant execute on function public.booked_logos(uuid) to anon, authenticated;

create policy "logos public read confirmed" on storage.objects for select to anon, authenticated
  using (bucket_id = 'logos' and (select public.is_public_logo(name)));
