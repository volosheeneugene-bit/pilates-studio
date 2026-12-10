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
grant select, insert on public.bookings to authenticated;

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

-- Изменение и удаление в MVP не разрешены:
-- отмена и перенос появятся на следующем этапе.
