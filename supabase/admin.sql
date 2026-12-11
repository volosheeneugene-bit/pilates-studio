-- =========================================================
-- Pilates Lab — админка студии
-- Выполнить в Supabase: SQL Editor → New query → Run
-- =========================================================

-- ---------- Администраторы ----------

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- Проверка «текущий пользователь — админ».
-- security definer нужен, чтобы политики могли читать admins,
-- не раскрывая список администраторов обычным пользователям.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  );
$$;

grant execute on function public.is_admin() to anon, authenticated;

drop policy if exists "admins_select_self" on public.admins;
create policy "admins_select_self"
  on public.admins for select
  to authenticated
  using (auth.uid() = user_id);

grant select on public.admins to authenticated;

-- ---------- Заявки: доступ администратора ----------

drop policy if exists "bookings_select_admin" on public.bookings;
create policy "bookings_select_admin"
  on public.bookings for select
  to authenticated
  using (public.is_admin());

drop policy if exists "bookings_update_admin" on public.bookings;
create policy "bookings_update_admin"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant update on public.bookings to authenticated;

-- ---------- Расписание ----------
-- Недельный шаблон: занятие повторяется каждый указанный день.

create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  weekday smallint not null check (weekday between 1 and 7),
  time time not null,
  title text not null,
  trainer text not null default '',
  level text not null default 'Все уровни',
  direction text not null,
  duration text not null default '',
  capacity int not null default 8 check (capacity between 1 and 50),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Существующие таблицы: количество мест на занятии (по умолчанию 8).
alter table public.class_sessions
  add column if not exists capacity int not null default 8
    check (capacity between 1 and 50);

create index if not exists class_sessions_weekday_time_idx
  on public.class_sessions (weekday, time);

alter table public.class_sessions enable row level security;

grant select on public.class_sessions to anon, authenticated;
grant insert, update, delete on public.class_sessions to authenticated;

drop policy if exists "classes_select_public" on public.class_sessions;
create policy "classes_select_public"
  on public.class_sessions for select
  to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "classes_insert_admin" on public.class_sessions;
create policy "classes_insert_admin"
  on public.class_sessions for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "classes_update_admin" on public.class_sessions;
create policy "classes_update_admin"
  on public.class_sessions for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "classes_delete_admin" on public.class_sessions;
create policy "classes_delete_admin"
  on public.class_sessions for delete
  to authenticated
  using (public.is_admin());

-- ---------- Первый администратор ----------
-- Выполните отдельно, подставив свой email (аккаунт должен быть создан
-- через страницу кабинета):
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'you@example.ru'
--   on conflict do nothing;
