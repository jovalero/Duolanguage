-- =====================================================================
-- 0006_study_plan.sql
-- Migración ADITIVA para Plan de estudio, duración de sesión (cronómetro)
-- y envío confiable de recordatorios Web Push sin duplicados en el mismo día.
-- =====================================================================

alter table if exists public.user_profiles
  add column if not exists study_days smallint[] not null default '{1,2,3,4,5,6,0}'::smallint[]
    check (
      cardinality(study_days) >= 0
      and study_days <@ array[0,1,2,3,4,5,6]::smallint[]
    ),
  add column if not exists reminder_minute smallint not null default 0
    check (reminder_minute between 0 and 59),
  add column if not exists study_duration_minutes smallint not null default 15
    check (study_duration_minutes between 5 and 180),
  add column if not exists last_reminder_sent_date date;
