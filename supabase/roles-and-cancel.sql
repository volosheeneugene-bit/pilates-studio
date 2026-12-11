-- =========================================================
-- Pilates Lab — права ролей и отмена записи клиентом
-- Выполнить в Supabase: SQL Editor → New query → Run
-- Предполагается, что уже выполнены schema.sql, admin.sql
-- и trainers.sql (есть bookings, admins, is_admin(), trainers).
-- Скрипт идемпотентен: повторный запуск безопасен.
-- =========================================================

-- ---------- Клиент отменяет только свою запись ----------

grant update on public.bookings to authenticated;

-- Страховка на уровне базы: даже если клиент отправит прямой запрос
-- в API, он сможет изменить только статус своей новой/подтверждённой
-- записи на cancelled. Остальные поля трогать нельзя.
-- Администратор этим ограничением не связан.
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

-- ---------- Привязка аккаунта тренера по email ----------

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
