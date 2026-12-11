-- =========================================================
-- Pilates Lab — схема БД для личного кабинета (MVP)
-- Выполнить в Supabase: SQL Editor → New query → Run
-- =========================================================

-- Записи клиентов.
-- Гостевые заявки (без входа) по-прежнему уходят на Formspree,
-- в таблицу попадают только записи авторизованных пользователей.
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  phone text not null,
  direction text not null,
  date date,
  time time,
  comment text,
  status text not null default 'new'
    check (status in ('new', 'confirmed', 'cancelled', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists bookings_user_date_idx
  on public.bookings (user_id, date, time);

-- Доступ только к своим записям.
alter table public.bookings enable row level security;

-- Явные права для авторизованных пользователей.
-- RLS всё равно ограничит их только своими строками.
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.bookings to authenticated;

drop policy if exists "bookings_select_own" on public.bookings;
create policy "bookings_select_own"
  on public.bookings for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "bookings_insert_own" on public.bookings;
create policy "bookings_insert_own"
  on public.bookings for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Клиент может только отменить свою новую/подтверждённую запись.
-- Триггер дополнительно запрещает менять любые другие поля:
-- прямой запрос в API не сможет превратить отмену в редактирование.
-- Администратор этим ограничением не связан (см. admin.sql).
create or replace function public.guard_booking_client_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if auth.uid() is null
     or old.user_id is distinct from auth.uid()
     or new.user_id is distinct from auth.uid() then
    raise exception 'Можно изменять только свои записи' using errcode = '42501';
  end if;

  if old.status not in ('new', 'confirmed')
     or new.status <> 'cancelled'
     or new.name is distinct from old.name
     or new.phone is distinct from old.phone
     or new.direction is distinct from old.direction
     or new.date is distinct from old.date
     or new.time is distinct from old.time
     or new.comment is distinct from old.comment then
    raise exception 'Клиенту доступна только отмена записи' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_client_update_guard on public.bookings;
create trigger bookings_client_update_guard
  before update on public.bookings
  for each row
  execute function public.guard_booking_client_update();

drop policy if exists "bookings_update_cancel_own" on public.bookings;
create policy "bookings_update_cancel_own"
  on public.bookings for update
  to authenticated
  using (
    auth.uid() = user_id
    and status in ('new', 'confirmed')
  )
  with check (
    auth.uid() = user_id
    and status = 'cancelled'
  );
