-- =====================================================================
-- 0002_mi_gramatica_fsrs.sql
-- Migración ADITIVA: intentos de ejercicios, dominio de gramática y
-- campos FSRS para las tarjetas. No borra ni modifica datos existentes.
--
-- ANTES DE APLICAR (la IA de programación debe comprobarlo):
--   1. Revisar el esquema real con `supabase db dump --schema public`.
--   2. Confirmar que estas columnas existen con estos nombres y tipos:
--        levels(id, code)
--        grammar_points(id, level_id, slug, title)
--        vocab_items(id)
--        exercises(id)
--        user_vocab_srs(user_id, vocab_item_id)
--      Si los tipos de id no son uuid, o los nombres difieren, ajustar
--      esta migración (no el esquema existente).
--   3. Aplicar primero en un proyecto de desarrollo, nunca directo
--      en producción.
--
-- VERSIÓN 2 (ajustada tras revisar el esquema real):
--   - user_vocab_srs venía con columnas SM-2 (ease_factor, interval_days,
--     repetitions, next_review_at) y 0 filas. Se reemplazan por FSRS.
--     Si la tabla tuviera filas, la migración se detiene con un error.
--   - Verificar además que exercises tenga la columna grammar_point_id
--     (la usa register_attempt). Si el vínculo ejercicio -> gramática
--     se guarda de otra forma, adaptar esa función.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipo de estado de dominio
-- ---------------------------------------------------------------------
do $$
begin
  create type mastery_state as enum ('new', 'learning', 'mastered');
exception
  when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------
-- 2. Intentos de ejercicios
-- ---------------------------------------------------------------------
create table if not exists exercise_attempts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  exercise_id  uuid not null references exercises(id) on delete cascade,
  given_answer text,
  is_correct   boolean not null,
  duration_ms  int check (duration_ms is null or duration_ms >= 0),
  created_at   timestamptz not null default now()
);

create index if not exists exercise_attempts_user_created_idx
  on exercise_attempts (user_id, created_at desc);
create index if not exists exercise_attempts_exercise_idx
  on exercise_attempts (exercise_id);

-- ---------------------------------------------------------------------
-- 3. Dominio de gramática por usuario
-- ---------------------------------------------------------------------
create table if not exists user_grammar_mastery (
  user_id          uuid not null references auth.users(id) on delete cascade,
  grammar_point_id uuid not null references grammar_points(id) on delete cascade,
  state            mastery_state not null default 'new',
  correct          int not null default 0 check (correct >= 0),
  incorrect        int not null default 0 check (incorrect >= 0),
  last_practiced   timestamptz,
  primary key (user_id, grammar_point_id)
);

create index if not exists user_grammar_mastery_user_state_idx
  on user_grammar_mastery (user_id, state);

-- ---------------------------------------------------------------------
-- 4. Registrar un intento y recalcular el dominio
--    Regla: dominado con >= 5 aciertos y >= 80% de precisión;
--    con al menos un intento y sin cumplir eso, "aprendiendo".
--    Corre con los permisos del usuario (RLS aplica).
-- ---------------------------------------------------------------------
create or replace function register_attempt(
  p_exercise_id uuid,
  p_answer      text,
  p_is_correct  boolean,
  p_duration_ms int default null
) returns mastery_state
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_gp  uuid;
  v_c   int;
  v_i   int;
  v_state mastery_state;
begin
  if v_uid is null then
    raise exception 'Se requiere una sesión iniciada';
  end if;

  insert into exercise_attempts (user_id, exercise_id, given_answer, is_correct, duration_ms)
  values (v_uid, p_exercise_id, p_answer, p_is_correct, p_duration_ms);

  select grammar_point_id into v_gp from exercises where id = p_exercise_id;
  if v_gp is null then
    return null;  -- ejercicio sin punto de gramática asociado
  end if;

  insert into user_grammar_mastery (user_id, grammar_point_id, state, correct, incorrect, last_practiced)
  values (
    v_uid, v_gp, 'learning',
    case when p_is_correct then 1 else 0 end,
    case when p_is_correct then 0 else 1 end,
    now()
  )
  on conflict (user_id, grammar_point_id) do update
    set correct   = user_grammar_mastery.correct   + case when p_is_correct then 1 else 0 end,
        incorrect = user_grammar_mastery.incorrect + case when p_is_correct then 0 else 1 end,
        last_practiced = now()
  returning correct, incorrect into v_c, v_i;

  v_state := case
    when v_c >= 5 and v_c::numeric / nullif(v_c + v_i, 0) >= 0.8 then 'mastered'::mastery_state
    else 'learning'::mastery_state
  end;

  update user_grammar_mastery
     set state = v_state
   where user_id = v_uid and grammar_point_id = v_gp;

  return v_state;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Lecturas para la pantalla "Mi gramática"
-- ---------------------------------------------------------------------
create or replace function get_grammar_progress(p_level_code text)
returns table (
  grammar_point_id uuid,
  slug             text,
  title            text,
  state            mastery_state,
  correct          int,
  incorrect        int,
  accuracy         numeric,
  last_practiced   timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    gp.id,
    gp.slug,
    gp.title,
    coalesce(m.state, 'new'::mastery_state),
    coalesce(m.correct, 0),
    coalesce(m.incorrect, 0),
    case when coalesce(m.correct, 0) + coalesce(m.incorrect, 0) = 0
         then null
         else round(m.correct::numeric / (m.correct + m.incorrect), 2) end,
    m.last_practiced
  from levels l
  join grammar_points gp on gp.level_id = l.id
  left join user_grammar_mastery m
    on m.grammar_point_id = gp.id and m.user_id = auth.uid()
  where l.code = p_level_code
  order by gp.id;
$$;

create or replace function get_level_grammar_summary(p_level_code text)
returns table (total int, mastered int, learning int, not_started int)
language sql
stable
security invoker
set search_path = public
as $$
  select
    count(*)::int,
    (count(*) filter (where state = 'mastered'))::int,
    (count(*) filter (where state = 'learning'))::int,
    (count(*) filter (where state = 'new'))::int
  from get_grammar_progress(p_level_code);
$$;

-- ---------------------------------------------------------------------
-- 6. Campos FSRS en la tabla de tarjetas existente (si faltan)
--    Si la tabla ya tiene campos equivalentes con otros nombres,
--    NO duplicar: mapearlos en el código en lugar de agregar columnas.
-- ---------------------------------------------------------------------
-- Guardia: solo se quitan las columnas SM-2 si la tabla está vacía.
do $$
begin
  if to_regclass('public.user_vocab_srs') is not null
     and exists (select 1 from public.user_vocab_srs) then
    raise exception
      'user_vocab_srs tiene filas: migrar los datos manualmente antes de quitar las columnas SM-2';
  end if;
end $$;

-- Columnas SM-2 heredadas (reemplazadas por FSRS). Con la tabla vacía no se pierde nada.
-- Antes de aplicar, comprobar que el código no las use (guest-progress, tipos, consultas).
alter table if exists user_vocab_srs
  drop column if exists ease_factor,
  drop column if exists interval_days,
  drop column if exists repetitions,
  drop column if exists next_review_at;

alter table if exists user_vocab_srs
  add column if not exists due            timestamptz not null default now(),
  add column if not exists stability      double precision not null default 0,
  add column if not exists difficulty     double precision not null default 0,
  add column if not exists elapsed_days   int not null default 0,
  add column if not exists scheduled_days int not null default 0,
  add column if not exists learning_steps int not null default 0,
  add column if not exists reps           int not null default 0,
  add column if not exists lapses         int not null default 0,
  add column if not exists state          smallint not null default 0,  -- 0 New, 1 Learning, 2 Review, 3 Relearning
  add column if not exists last_review    timestamptz,
  add column if not exists suspended      boolean not null default false;

create index if not exists user_vocab_srs_user_due_idx
  on user_vocab_srs (user_id, due)
  where suspended = false;

-- ---------------------------------------------------------------------
-- 7. Historial de repasos
-- ---------------------------------------------------------------------
create table if not exists review_logs (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  vocab_item_id  uuid not null references vocab_items(id) on delete cascade,
  rating         smallint not null check (rating between 1 and 4), -- 1 Otra vez, 2 Difícil, 3 Bien, 4 Fácil
  state_before   smallint,
  due_before     timestamptz,
  stability      double precision,
  difficulty     double precision,
  scheduled_days int,
  duration_ms    int check (duration_ms is null or duration_ms >= 0),
  reviewed_at    timestamptz not null default now()
);

create index if not exists review_logs_user_reviewed_idx
  on review_logs (user_id, reviewed_at desc);

-- ---------------------------------------------------------------------
-- 8. Row Level Security
-- ---------------------------------------------------------------------
alter table exercise_attempts     enable row level security;
alter table user_grammar_mastery  enable row level security;
alter table review_logs           enable row level security;

drop policy if exists own_exercise_attempts on exercise_attempts;
create policy own_exercise_attempts on exercise_attempts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists own_user_grammar_mastery on user_grammar_mastery;
create policy own_user_grammar_mastery on user_grammar_mastery
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists own_review_logs on review_logs;
create policy own_review_logs on review_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Las funciones son de uso exclusivo de usuarios con sesión
revoke all on function register_attempt(uuid, text, boolean, int) from public, anon;
grant execute on function register_attempt(uuid, text, boolean, int) to authenticated;
revoke all on function get_grammar_progress(text) from public, anon;
grant execute on function get_grammar_progress(text) to authenticated;
revoke all on function get_level_grammar_summary(text) from public, anon;
grant execute on function get_level_grammar_summary(text) to authenticated;
