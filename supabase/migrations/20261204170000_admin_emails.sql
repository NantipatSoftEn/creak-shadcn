-- Back office: Google sign-in only, admins are an email allowlist added in advance.
-- A user is an admin when one of their *Google* identities has an email listed in
-- public.admins. Google verifies the address, so a self-made email/password
-- account with the same address does not count.
-- Admins add/remove emails with add_admin / remove_admin. Nobody can remove
-- themselves, and the last admin can never be removed (trigger, also for service_role).

-- ---------------------------------------------------------------- table
alter table public.admins add column email text;
update public.admins a set email = lower(btrim(u.email))
  from auth.users u where u.id = a.user_id;
delete from public.admins where email is null;

drop policy if exists "admins read self" on public.admins;
alter table public.admins drop constraint admins_pkey;
alter table public.admins drop column user_id;
alter table public.admins alter column email set not null;
alter table public.admins add primary key (email);
alter table public.admins add constraint admins_email_format
  check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table public.admins add column added_by uuid references auth.users (id) on delete set null;

insert into public.admins (email) values ('keymasterviriya1150@gmail.com')
  on conflict (email) do nothing;

-- ---------------------------------------------------------------- checks
create or replace function public.current_admin_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.email
  from auth.identities i
  join public.admins a on a.email = lower(i.email)
  where i.user_id = auth.uid() and i.provider = 'google'
  limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_admin_email() is not null;
$$;

-- for Edge Functions running as service_role
create or replace function public.is_admin_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.identities i
    join public.admins a on a.email = lower(i.email)
    where i.user_id = p_user_id and i.provider = 'google'
  );
$$;

create policy "admins read list" on public.admins
  for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------- guards
create or replace function public.admins_keep_last()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.admins) <= 1 then
    raise exception 'ต้องมีแอดมินอย่างน้อย 1 คน';
  end if;
  return old;
end;
$$;

create trigger admins_keep_last before delete on public.admins
  for each row execute function public.admins_keep_last();

-- ---------------------------------------------------------------- RPCs
create or replace function public.add_admin(p_email text)
returns public.admins
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_row public.admins;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  insert into public.admins (email, added_by) values (v_email, auth.uid())
    on conflict (email) do nothing
    returning * into v_row;
  if v_row.email is null then
    raise exception 'อีเมลนี้เป็นแอดมินอยู่แล้ว';
  end if;
  return v_row;
end;
$$;

create or replace function public.remove_admin(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if v_email = public.current_admin_email() then
    raise exception 'ลบสิทธิ์ของตัวเองไม่ได้';
  end if;
  delete from public.admins where email = v_email;
  if not found then raise exception 'ไม่พบอีเมลนี้ในรายชื่อแอดมิน'; end if;
end;
$$;

revoke execute on function public.add_admin(text) from public, anon;
revoke execute on function public.remove_admin(text) from public, anon;
revoke execute on function public.current_admin_email() from public, anon;
revoke execute on function public.is_admin_user(uuid) from public, anon, authenticated;
revoke execute on function public.admins_keep_last() from public, anon, authenticated;
grant execute on function public.add_admin(text) to authenticated;
grant execute on function public.remove_admin(text) to authenticated;
grant execute on function public.current_admin_email() to authenticated;
grant execute on function public.is_admin_user(uuid) to service_role;
