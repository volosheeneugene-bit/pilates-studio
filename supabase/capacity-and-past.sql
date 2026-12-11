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
