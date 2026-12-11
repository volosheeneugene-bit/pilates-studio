-- =========================================================
-- Pilates Lab — шаг 1: удалить все тестовые аккаунты
-- Выполнить в Supabase: SQL Editor → New query → Run
--
-- ⚠️ ВЫПОЛНЕНО. Повторно запускать не нужно и опасно:
-- постоянный аккаунт на volo.sheen.eugene@gmail.com здесь специально
-- больше не упоминается, чтобы случайный запуск его не удалил.
-- Расписание и тренеры не затрагиваются.
-- =========================================================

delete from auth.users
where email like 'qa-pilates-%@example.com'
   or email like 'qa-ui-%@example.com'
   or email like 'client-qa-%@example.com'
   or email like 'trainer-qa-%@example.com';
