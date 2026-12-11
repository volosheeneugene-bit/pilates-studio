-- =========================================================
-- Pilates Lab — заявки только через Supabase
-- Выполнить в Supabase: SQL Editor → New query → Run
-- Гостевые заявки сохраняются в bookings (user_id = null),
-- поэтому Formspree больше не нужен.
-- Скрипт идемпотентен: повторный запуск безопасен.
-- =========================================================

-- ---------- Гостевая заявка без аккаунта ----------

alter table public.bookings
  alter column user_id drop not null;

grant insert on public.bookings to anon;

drop policy if exists "bookings_insert_guest" on public.bookings;
create policy "bookings_insert_guest"
  on public.bookings for insert
  to anon
  with check (user_id is null);

-- ---------- Админ может удалять спам ----------

grant delete on public.bookings to authenticated;

drop policy if exists "bookings_delete_admin" on public.bookings;
create policy "bookings_delete_admin"
  on public.bookings for delete
  to authenticated
  using (public.is_admin());

-- ---------- Базовая защита от спама ----------

-- Не больше 3 заявок с одного телефона в час, проверка размеров полей.
-- Администратора ограничение не касается.
create or replace function public.guard_booking_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text;
  v_recent int;
begin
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
