-- =========================================================
-- Pilates Lab — схема БД для личного кабинета (MVP)
-- Выполнить в Supabase: SQL Editor → New query → Run
-- =========================================================

-- Записи клиентов.
-- Гостевые заявки (без входа) сохраняются с user_id = null,
-- заявки клиентов — с привязкой к аккаунту. Formspree не используется.
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null,
  phone text not null,
  direction text not null,
  date date,
  time time,
  class_session_id uuid,
  comment text,
  status text not null default 'new'
    check (status in ('new', 'confirmed', 'cancelled', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists bookings_user_date_idx
  on public.bookings (user_id, date, time);

-- Привязка записи к занятию из недельного шаблона class_sessions.
-- Таблица class_sessions создаётся в admin.sql, поэтому FK ставим
-- только если она уже существует; на чистой установке его добавит
-- capacity-and-past.sql в составе setup-admin.sql.
alter table public.bookings
  add column if not exists class_session_id uuid;

do $$
begin
  if exists (
       select 1 from information_schema.tables
       where table_schema = 'public' and table_name = 'class_sessions'
     )
     and not exists (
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

-- Доступ только к своим записям.
alter table public.bookings enable row level security;

-- Явные права для авторизованных пользователей.
-- RLS всё равно ограничит их только своими строками.
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.bookings to authenticated;
grant insert on public.bookings to anon;
grant delete on public.bookings to authenticated;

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

-- Гость (без аккаунта) может оставить заявку без владельца.
drop policy if exists "bookings_insert_guest" on public.bookings;
create policy "bookings_insert_guest"
  on public.bookings for insert
  to anon
  with check (user_id is null);

-- Админ может удалять спам.
drop policy if exists "bookings_delete_admin" on public.bookings;
create policy "bookings_delete_admin"
  on public.bookings for delete
  to authenticated
  using (public.is_admin());

-- Защита записи: запрет прошлого времени, лимит мест на занятии
-- и базовая защита от спама (не больше 3 заявок с одного телефона в час).
-- Требует функции is_admin() и таблицу class_sessions из admin.sql.
-- Та же логика — в supabase/capacity-and-past.sql для существующих проектов.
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

  -- Лимит мест: занятие по class_session_id, а для старых записей без него —
  -- по дню недели, времени и направлению. FOR UPDATE сериализует записи.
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
