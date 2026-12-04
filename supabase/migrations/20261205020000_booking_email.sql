-- Booking confirmation emails (Resend, via the send-booking-email Edge Function).
--
-- When a booking becomes 'confirmed' (Slip2Go auto approval or an admin), a trigger asks
-- send-booking-email to mail the customer, through pg_net. The call carries a shared secret
-- (header x-email-hook-secret). Two Vault entries must exist; they are set outside migrations
-- so no secret lives in the repo:
--   select vault.create_secret('<https://<ref>.supabase.co>', 'project_url');
--   select vault.create_secret('<random hex>', 'email_hook_secret');
-- The function reads the same hook secret through public.email_hook_secret() (service_role only),
-- unless the Edge Function secret EMAIL_HOOK_SECRET is set, which then wins.
-- A failed or missing call never blocks the booking update.

create extension if not exists pg_net;

-- ---------------------------------------------------------------- columns
alter table public.bookings
  add column confirmation_email_status text
    check (confirmation_email_status in ('sent', 'failed')),
  add column confirmation_email_error text,
  add column confirmation_email_sent_at timestamptz,
  add column confirmation_email_id text;

alter table public.events
  add column contact_email text,
  add column contact_line text;

-- ---------------------------------------------------------------- log
create table public.email_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id) on delete set null,
  to_email text,
  intended_email text,
  subject text,
  kind text not null check (kind in ('confirmation', 'test', 'resend')),
  status text not null check (status in ('sent', 'failed')),
  resend_id text,
  error text,
  created_at timestamptz not null default now()
);
create index email_logs_created_at_idx on public.email_logs (created_at desc);
create index email_logs_booking_id_idx on public.email_logs (booking_id);

alter table public.email_logs enable row level security;
-- admins read; only service_role (the Edge Function, bypasses RLS) writes
create policy "email logs admin read" on public.email_logs
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.email_logs from anon, authenticated;

-- ---------------------------------------------------------------- hook secret for the function
create or replace function public.email_hook_secret()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'email_hook_secret' limit 1;
$$;
revoke execute on function public.email_hook_secret() from public, anon, authenticated;
grant execute on function public.email_hook_secret() to service_role;

-- ---------------------------------------------------------------- trigger
create or replace function public.booking_confirmed_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if new.status = 'confirmed'
     and old.status is distinct from 'confirmed'
     and new.confirmation_email_sent_at is null then
    begin
      select decrypted_secret into v_url
        from vault.decrypted_secrets where name = 'project_url' limit 1;
      select decrypted_secret into v_secret
        from vault.decrypted_secrets where name = 'email_hook_secret' limit 1;
      if v_url is null or v_secret is null then
        raise warning 'booking email: vault project_url or email_hook_secret missing, no email for %', new.booking_no;
        return new;
      end if;
      perform net.http_post(
        url := rtrim(v_url, '/') || '/functions/v1/send-booking-email',
        body := jsonb_build_object('booking_id', new.id, 'kind', 'confirmation'),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-email-hook-secret', v_secret
        ),
        timeout_milliseconds := 15000
      );
    exception when others then
      raise warning 'booking email: could not queue email for %: %', new.booking_no, sqlerrm;
    end;
  end if;
  return new;
end;
$$;
revoke execute on function public.booking_confirmed_email() from public, anon, authenticated;

create trigger bookings_confirmed_email
  after update of status on public.bookings
  for each row execute function public.booking_confirmed_email();
