-- =========================================================
-- Pilates Lab — полная настройка: админка, расписание, тренеры
-- Один файл для нового проекта: можно запускать повторно.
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


-- =========================================================
-- Pilates Lab — тренеры
-- Выполнить в Supabase: SQL Editor → New query → Run
-- Предполагается, что setup-admin.sql / admin.sql уже выполнен
-- (нужны таблицы admins, class_sessions и функция is_admin()).
-- Скрипт идемпотентен: повторный запуск безопасен.
-- =========================================================

-- ---------- Тренеры ----------

create table if not exists public.trainers (
  id uuid primary key default gen_random_uuid(),
  -- Аккаунт тренера в Supabase Auth (необязательно).
  -- Если заполнен, тренер может сам вести свои занятия в админке.
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null unique,
  role text not null default '',          -- специализация, напр. «Реформер · реабилитация»
  bio text not null default '',           -- описание для сайта
  tags text[] not null default '{}',      -- теги на карточке, напр. {Реформер,Спина}
  photo_url text,                         -- необязательно: ссылка на фото
  sort_order int not null default 0,      -- порядок на сайте
  active boolean not null default true,   -- показывать ли на сайте
  created_at timestamptz not null default now()
);

create index if not exists trainers_sort_idx
  on public.trainers (sort_order, name);

alter table public.trainers enable row level security;

grant select on public.trainers to anon, authenticated;
grant insert, update, delete on public.trainers to authenticated;

-- Активных тренеров видят все (нужно лендингу).
-- Неактивных — только администратор и сам тренер.
drop policy if exists "trainers_select_public" on public.trainers;
create policy "trainers_select_public"
  on public.trainers for select
  to anon, authenticated
  using (active = true or public.is_admin() or auth.uid() = user_id);

drop policy if exists "trainers_insert_admin" on public.trainers;
create policy "trainers_insert_admin"
  on public.trainers for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "trainers_update_admin" on public.trainers;
create policy "trainers_update_admin"
  on public.trainers for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "trainers_delete_admin" on public.trainers;
create policy "trainers_delete_admin"
  on public.trainers for delete
  to authenticated
  using (public.is_admin());

-- Тренер может обновить свою карточку (будет видно на сайте).
drop policy if exists "trainers_update_self" on public.trainers;
create policy "trainers_update_self"
  on public.trainers for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------- Тренер текущего пользователя ----------

create or replace function public.my_trainer_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.trainers where user_id = auth.uid() limit 1;
$$;

grant execute on function public.my_trainer_id() to anon, authenticated;

-- Админ может привязать существующий аккаунт тренера по email,
-- не копируя UUID вручную. Аккаунт должен быть заранее создан
-- тренером через личный кабинет.
create or replace function public.set_trainer_user_by_email(p_trainer_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Привязать аккаунт тренера может только администратор' using errcode = '42501';
  end if;

  select id
    into v_user_id
  from auth.users
  where lower(email) = lower(btrim(p_email))
  limit 1;

  if v_user_id is null then
    raise exception 'Аккаунт с таким email не найден. Тренер должен сначала зарегистрироваться в личном кабинете.' using errcode = 'P0002';
  end if;

  update public.trainers
  set user_id = v_user_id
  where id = p_trainer_id;

  if not found then
    raise exception 'Тренер не найден' using errcode = 'P0002';
  end if;

  return v_user_id;
end;
$$;

grant execute on function public.set_trainer_user_by_email(uuid, text) to authenticated;

-- ---------- Связь занятий с тренерами ----------

alter table public.class_sessions
  add column if not exists trainer_id uuid
  references public.trainers (id) on delete set null;

create index if not exists class_sessions_trainer_idx
  on public.class_sessions (trainer_id);

-- Заполнить связь для существующих занятий по имени тренера.
update public.class_sessions cs
set trainer_id = t.id
from public.trainers t
where cs.trainer_id is null
  and cs.trainer = t.name;

-- Тренер может создавать, изменять и удалять только свои занятия.
drop policy if exists "classes_select_trainer_own" on public.class_sessions;
create policy "classes_select_trainer_own"
  on public.class_sessions for select
  to authenticated
  using (trainer_id = public.my_trainer_id());

drop policy if exists "classes_insert_trainer" on public.class_sessions;
create policy "classes_insert_trainer"
  on public.class_sessions for insert
  to authenticated
  with check (trainer_id = public.my_trainer_id());

drop policy if exists "classes_update_trainer" on public.class_sessions;
create policy "classes_update_trainer"
  on public.class_sessions for update
  to authenticated
  using (trainer_id = public.my_trainer_id())
  with check (trainer_id = public.my_trainer_id());

drop policy if exists "classes_delete_trainer" on public.class_sessions;
create policy "classes_delete_trainer"
  on public.class_sessions for delete
  to authenticated
  using (trainer_id = public.my_trainer_id());

-- ---------- Стартовые тренеры (текущие карточки сайта) ----------

insert into public.trainers (name, role, bio, tags, sort_order) values
  ('Анна Ковалёва', 'Реформер · реабилитация',
   '8 лет практики, специалист по работе со спиной и осанкой.',
   array['Реформер', 'Спина'], 1),
  ('Мария Соколова', 'Мат · стретчинг',
   'Ведёт мягкие классы для начинающих и восстановление после родов.',
   array['Мат', 'Стретчинг'], 2),
  ('Елена Лебедева', 'Барре · тонус',
   'Хореограф и фитнес-тренер, автор программы Barre & Burn.',
   array['Барре', 'Тонус'], 3)
on conflict (name) do nothing;

-- Привязка уже существующих занятий к стартовым тренерам
-- (актуально при чистой установке, когда seed выполнен раньше этого файла).
update public.class_sessions cs
set trainer_id = t.id
from public.trainers t
where cs.trainer_id is null
  and cs.trainer = t.name;


-- =========================================================
-- Pilates Lab — места на тренировке и запрет записи в прошлое
-- Выполнить в Supabase: SQL Editor → New query → Run
-- Скрипт идемпотентен: повторный запуск безопасен.
--
-- Что делает:
-- 1. class_sessions.capacity — количество мест на занятии (по умолчанию 8).
-- 2. bookings.class_session_id — к какому занятию относится запись.
-- 3. guard_booking_insert запрещает запись на прошедшее занятие
--    и запись при заполненных местах (заняты = статусы new/confirmed).
-- 4. class_availability() — публичная агрегация «сколько занято»
--    по занятию и дате без персональных данных: для главной страницы,
--    админа и тренера.
-- =========================================================

-- ---------- Количество мест на занятии ----------

alter table public.class_sessions
  add column if not exists capacity int not null default 8
    check (capacity between 1 and 50);

-- ---------- Привязка записи к занятию ----------

alter table public.bookings
  add column if not exists class_session_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_class_session_fk'
  ) then
    alter table public.bookings
      add constraint bookings_class_session_fk
      foreign key (class_session_id)
      references public.class_sessions (id) on delete set null;
  end if;
end $$;

create index if not exists bookings_session_date_idx
  on public.bookings (class_session_id, date, time);

-- ---------- Занятость: сколько мест уже занято ----------

create or replace function public.class_taken(p_session_id uuid, p_date date)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(distinct b.id)::int
  from public.bookings b
  join public.class_sessions cs on cs.id = p_session_id
  where b.status in ('new', 'confirmed')
    and b.date = p_date
    and extract(isodow from p_date)::smallint = cs.weekday
    and (
      b.class_session_id = cs.id
      or (
        b.class_session_id is null
        and b.time = cs.time
        and b.direction = cs.direction
      )
    );
$$;

grant execute on function public.class_taken(uuid, date) to anon, authenticated;

-- Для главной, админа и тренера: занято по каждому занятию и будущей дате.
-- Персональные данные не отдаёт — только агрегаты.
create or replace function public.class_availability()
returns table (class_session_id uuid, date date, taken int, capacity int)
language sql
stable
security definer
set search_path = public
as $$
  select cs.id, b.date, count(distinct b.id)::int, cs.capacity
  from public.bookings b
  join public.class_sessions cs
    on extract(isodow from b.date)::smallint = cs.weekday
    and (
      b.class_session_id = cs.id
      or (
        b.class_session_id is null
        and b.time = cs.time
        and b.direction = cs.direction
      )
    )
  where b.status in ('new', 'confirmed')
    and b.date is not null
    and b.date >= (now() at time zone 'Europe/Moscow')::date
  group by cs.id, b.date, cs.capacity;
$$;

grant execute on function public.class_availability() to anon, authenticated;

-- ---------- Защита записи: прошлое время и лимит мест ----------

create or replace function public.guard_booking_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_recent int;
  v_now_msk timestamp := now() at time zone 'Europe/Moscow';
  v_session_id uuid;
  v_capacity int;
  v_sess_time time;
  v_sess_dir text;
  v_taken int;
begin
  -- Запись в прошлое запрещена всем.
  if new.date is not null then
    if new.time is not null then
      if (new.date + new.time) < v_now_msk then
        raise exception 'Нельзя записаться на прошедшее занятие. Выберите другую дату или время.' using errcode = '22023';
      end if;
    elsif new.date < v_now_msk::date then
      raise exception 'Нельзя записаться на прошедшее занятие. Выберите другую дату.' using errcode = '22023';
    end if;
  end if;

  -- Лимит мест: занятие определяется по class_session_id,
  -- а для старых записей без него — по дню недели, времени и направлению.
  -- FOR UPDATE сериализует одновременные записи на одно занятие.
  if new.date is not null
     and (new.class_session_id is not null or new.time is not null) then
    if new.class_session_id is not null then
      select id, capacity, time, direction
        into v_session_id, v_capacity, v_sess_time, v_sess_dir
      from public.class_sessions
      where id = new.class_session_id
      for update;
    else
      select id, capacity, time, direction
        into v_session_id, v_capacity, v_sess_time, v_sess_dir
      from public.class_sessions
      where active = true
        and weekday = extract(isodow from new.date)::smallint
        and time = new.time
        and direction = new.direction
      order by capacity asc
      limit 1
      for update;
    end if;

    if v_session_id is not null then
      select count(distinct b.id)
        into v_taken
      from public.bookings b
      where b.status in ('new', 'confirmed')
        and b.date = new.date
        and (
          b.class_session_id = v_session_id
          or (
            b.class_session_id is null
            and b.time = v_sess_time
            and b.direction = v_sess_dir
          )
        );

      if v_taken >= v_capacity then
        raise exception 'На это занятие больше нет мест. Выберите другое время или позвоните нам.' using errcode = 'P0001';
      end if;
    end if;
  end if;

  -- Дальше — прежние проверки от спама (администратора не касаются).
  if public.is_admin() then
    return new;
  end if;

  if length(btrim(coalesce(new.name, ''))) < 2
     or length(new.name) > 80 then
    raise exception 'Укажите имя (2–80 символов)' using errcode = '22023';
  end if;

  v_phone := regexp_replace(coalesce(new.phone, ''), '\D', '', 'g');

  if length(v_phone) < 10 or length(v_phone) > 15 then
    raise exception 'Укажите корректный телефон' using errcode = '22023';
  end if;

  if length(coalesce(new.comment, '')) > 500 then
    raise exception 'Комментарий слишком длинный (до 500 символов)' using errcode = '22023';
  end if;

  select count(*)
    into v_recent
  from public.bookings
  where regexp_replace(phone, '\D', '', 'g') = v_phone
    and created_at > now() - interval '1 hour';

  if v_recent >= 3 then
    raise exception 'Слишком много заявок с этого телефона. Попробуйте позже или позвоните нам.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_insert_guard on public.bookings;
create trigger bookings_insert_guard
  before insert on public.bookings
  for each row
  execute function public.guard_booking_insert();

-- Клиент при отмене не должен менять привязку к занятию.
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
     or new.class_session_id is distinct from old.class_session_id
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
