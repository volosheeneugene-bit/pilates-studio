-- =========================================================
-- Pilates Lab — админка: схема + стартовое расписание
-- Один файл: можно запускать повторно, данные не задвоятся.
-- =========================================================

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
  active boolean not null default true,
  created_at timestamptz not null default now()
);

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


-- =========================================================
-- Pilates Lab — стартовое расписание (демо-данные)
-- Выполнить один раз, если таблица class_sessions пустая:
-- SQL Editor → New query → Run
-- =========================================================

do $$
begin
  if not exists (select 1 from public.class_sessions) then
    insert into public.class_sessions
      (weekday, time, title, trainer, level, direction, duration)
    values
    (1, '08:00', 'Утренний реформер', 'Анна Ковалёва', 'Начинающие', 'Реформер', '50 мин'),
    (1, '10:00', 'Мат: сила кора', 'Мария Соколова', 'Все уровни', 'Мат', '50 мин'),
    (1, '18:30', 'Барре: тонус', 'Елена Лебедева', 'Средний', 'Барре', '45 мин'),
    (1, '20:00', 'Стретчинг: гибкость', 'Мария Соколова', 'Все уровни', 'Стретчинг', '60 мин'),
    (2, '09:00', 'Мат: мягкое утро', 'Мария Соколова', 'Начинающие', 'Мат', '50 мин'),
    (2, '12:00', 'Реформер: продвинутый', 'Анна Ковалёва', 'Продвинутый', 'Реформер', '50 мин'),
    (2, '19:00', 'Реформер: спина и осанка', 'Анна Ковалёва', 'Все уровни', 'Реформер', '50 мин'),
    (2, '20:30', 'Стретчинг: restore', 'Мария Соколова', 'Все уровни', 'Стретчинг', '60 мин'),
    (3, '08:00', 'Барре: экспресс', 'Елена Лебедева', 'Средний', 'Барре', '45 мин'),
    (3, '10:30', 'Мат: кор и контроль', 'Мария Соколова', 'Все уровни', 'Мат', '50 мин'),
    (3, '18:00', 'Реформер: базовый', 'Анна Ковалёва', 'Начинающие', 'Реформер', '50 мин'),
    (3, '19:30', 'Персональная тренировка', 'Анна Ковалёва', 'Индивидуально', 'Персональная тренировка', '50 мин'),
    (4, '09:00', 'Стретчинг: утро', 'Мария Соколова', 'Все уровни', 'Стретчинг', '60 мин'),
    (4, '12:30', 'Мат: для начинающих', 'Мария Соколова', 'Начинающие', 'Мат', '50 мин'),
    (4, '18:30', 'Реформер: продвинутый', 'Анна Ковалёва', 'Продвинутый', 'Реформер', '50 мин'),
    (4, '20:00', 'Барре: тонус', 'Елена Лебедева', 'Средний', 'Барре', '45 мин'),
    (5, '08:00', 'Мат: сила кора', 'Мария Соколова', 'Все уровни', 'Мат', '50 мин'),
    (5, '11:00', 'Реформер: базовый', 'Анна Ковалёва', 'Начинающие', 'Реформер', '50 мин'),
    (5, '18:00', 'Барре: пятничный тонус', 'Елена Лебедева', 'Средний', 'Барре', '45 мин'),
    (5, '19:30', 'Стретчинг: гибкость', 'Мария Соколова', 'Все уровни', 'Стретчинг', '60 мин'),
    (6, '10:00', 'Реформер: суббота', 'Анна Ковалёва', 'Все уровни', 'Реформер', '50 мин'),
    (6, '11:30', 'Мат: все уровни', 'Мария Соколова', 'Все уровни', 'Мат', '50 мин'),
    (6, '13:00', 'Барре: тонус', 'Елена Лебедева', 'Средний', 'Барре', '45 мин'),
    (6, '14:30', 'Стретчинг: глубокий', 'Мария Соколова', 'Все уровни', 'Стретчинг', '60 мин'),
    (7, '10:30', 'Стретчинг: восстановление', 'Мария Соколова', 'Все уровни', 'Стретчинг', '60 мин'),
    (7, '12:00', 'Мат: мягкий старт', 'Мария Соколова', 'Начинающие', 'Мат', '50 мин'),
    (7, '13:30', 'Реформер: базовый', 'Анна Ковалёва', 'Начинающие', 'Реформер', '50 мин');
  end if;
end $$;
