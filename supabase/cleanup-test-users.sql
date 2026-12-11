-- =========================================================
-- Pilates Lab — шаг 1: удалить старый аккаунт на
-- volo.sheen.eugene@gmail.com и все тестовые аккаунты
-- Выполнить в Supabase: SQL Editor → New query → Run
--
-- После этого шага тестовый администратор перестанет существовать,
-- поэтому сначала убедитесь, что постоянный админ уже создан
-- (шаг 2 — supabase/promote-permanent-admin.sql после создания аккаунта).
-- Расписание и тренеры не затрагиваются.
-- =========================================================

delete from auth.users
where email = 'volo.sheen.eugene@gmail.com'
   or email like 'qa-pilates-%@example.com'
   or email like 'qa-ui-%@example.com'
   or email like 'client-qa-%@example.com'
   or email like 'trainer-qa-%@example.com';
