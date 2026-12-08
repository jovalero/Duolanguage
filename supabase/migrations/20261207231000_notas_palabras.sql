-- =====================================================================
-- 0005_notas_palabras.sql
-- Migración ADITIVA para la sección Notas: el cuaderno personal de
-- palabras del usuario (inglés + traducción al español), con el
-- registro de aciertos y fallos de la práctica.
--
-- Es independiente de 0002, 0003 y 0004.
-- No contiene sentencias DROP: así se puede aplicar desde herramientas que
-- piden confirmación interactiva para operaciones destructivas.
-- Requiere PostgreSQL 14 o superior (CREATE OR REPLACE TRIGGER).
--
-- ANTES DE APLICAR:
--   1. Comprobar que no exista ya una tabla equivalente (user_word_notes).
--   2. Aplicar primero en un proyecto de desarrollo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Palabras del usuario
-- ---------------------------------------------------------------------
create table if not exists user_word_notes (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  word              text not null
    check (char_length(btrim(word)) between 1 and 60),
  translation       text not null
    check (char_length(btrim(translation)) between 1 and 100),
  example           text
    check (example is null or char_length(example) <= 200),
  -- versión normalizada para detectar duplicados (no distingue mayúsculas ni espacios en los extremos)
  word_norm         text generated always as (lower(btrim(word))) stored,
  times_correct     int not null default 0 check (times_correct >= 0),
  times_wrong       int not null default 0 check (times_wrong >= 0),
  streak_correct    int not null default 0 check (streak_correct >= 0),
  last_practiced_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Una misma palabra no se repite por usuario
create unique index if not exists user_word_notes_user_word_uidx
  on user_word_notes (user_id, word_norm);

create index if not exists user_word_notes_user_created_idx
  on user_word_notes (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 2. Actualizar updated_at en cada cambio
-- ---------------------------------------------------------------------
create or replace function user_word_notes_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace trigger user_word_notes_touch_trg
  before update on user_word_notes
  for each row execute function user_word_notes_touch();

-- ---------------------------------------------------------------------
-- 3. Límite: máximo 2000 palabras por usuario
-- ---------------------------------------------------------------------
create or replace function user_word_notes_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from user_word_notes where user_id = new.user_id) >= 2000 then
    raise exception 'Llegaste al límite de 2000 palabras en tus notas.';
  end if;
  return new;
end;
$$;

create or replace trigger user_word_notes_limit_trg
  before insert on user_word_notes
  for each row execute function user_word_notes_limit();

-- ---------------------------------------------------------------------
-- 4. Seguridad: cada usuario solo ve y modifica sus propias palabras
-- ---------------------------------------------------------------------
alter table user_word_notes enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename  = 'user_word_notes'
      and policyname = 'own_user_word_notes'
  ) then
    create policy own_user_word_notes on user_word_notes
      for all to authenticated
      using ((select auth.uid()) = user_id)
      with check ((select auth.uid()) = user_id);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5. Registrar el resultado de una práctica
--    p_results: [{"id": "<uuid de la palabra>", "correct": true}, ...]
--    Se envía UNA entrada por palabra, con el resultado del primer intento
--    (los reintentos de la misma sesión no inflan las estadísticas).
--    Corre con los permisos del usuario: RLS impide tocar palabras ajenas.
-- ---------------------------------------------------------------------
create or replace function record_note_results(p_results jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  r jsonb;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión iniciada';
  end if;
  if p_results is null or jsonb_typeof(p_results) <> 'array' then
    raise exception 'Formato de resultados inválido';
  end if;
  if jsonb_array_length(p_results) > 500 then
    raise exception 'Demasiados resultados en una sola llamada';
  end if;

  for r in select value from jsonb_array_elements(p_results) loop
    update user_word_notes n
       set times_correct     = n.times_correct + case when (r->>'correct')::boolean then 1 else 0 end,
           times_wrong       = n.times_wrong   + case when (r->>'correct')::boolean then 0 else 1 end,
           streak_correct    = case when (r->>'correct')::boolean then n.streak_correct + 1 else 0 end,
           last_practiced_at = now()
     where n.id = (r->>'id')::uuid
       and n.user_id = auth.uid();
  end loop;
end;
$$;

revoke all on function record_note_results(jsonb) from public, anon;
grant execute on function record_note_results(jsonb) to authenticated;
