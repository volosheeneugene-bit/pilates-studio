-- =========================================================
-- Pilates Lab — шаг 2: назначить постоянный аккаунт администратором
-- Выполнить в Supabase: SQL Editor → New query → Run
-- Только после того, как аккаунт volo.sheen.eugene@gmail.com
-- создан заново (шаг 1 — supabase/cleanup-test-users.sql,
-- затем регистрация через API или страницу кабинета).
-- =========================================================

select id, email, created_at from auth.users
where email = 'volo.sheen.eugene@gmail.com';

insert into public.admins (user_id)
select id from auth.users where email = 'volo.sheen.eugene@gmail.com'
on conflict do nothing
returning user_id;

select user_id, created_at from public.admins
where user_id in (
  select id from auth.users where email = 'volo.sheen.eugene@gmail.com'
);
