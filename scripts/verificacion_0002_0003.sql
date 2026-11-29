-- =====================================================================
-- verificacion_0002_0003.sql
-- Consultas de SOLO LECTURA para comprobar que 0002 y 0003 quedaron bien.
-- Pegar en el SQL Editor de Supabase después de aplicar 0002 y 0003.
-- =====================================================================

-- 1. Columnas de user_vocab_srs
-- ESPERADO (16 columnas): user_id, vocab_item_id, updated_at, due, stability,
--           difficulty, elapsed_days, scheduled_days, learning_steps, reps,
--           lapses, state, last_review, suspended, kind (USER-DEFINED), buried_until.
--           NO deben aparecer ease_factor, interval_days, repetitions, next_review_at.
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'user_vocab_srs'
order by ordinal_position;

-- 2. Clave primaria de user_vocab_srs
-- ESPERADO: PRIMARY KEY (user_id, vocab_item_id, kind)
select conname, pg_get_constraintdef(oid) as definicion
from pg_constraint
where conrelid = 'public.user_vocab_srs'::regclass and contype = 'p';

-- 3. Tablas nuevas y seguridad por usuario
-- ESPERADO: 3 filas, todas con rls_activo = true
select c.relname as tabla, c.relrowsecurity as rls_activo
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('exercise_attempts', 'user_grammar_mastery', 'review_logs')
order by c.relname;

-- 4. Políticas de las tablas nuevas
-- ESPERADO: una política por tabla (own_...), para el rol authenticated,
--           con condición (( SELECT auth.uid() AS uid) = user_id)
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('exercise_attempts', 'user_grammar_mastery', 'review_logs')
order by tablename;

-- 5. Funciones creadas
-- ESPERADO: get_grammar_progress, get_level_grammar_summary, register_attempt
--           (todas con 'security invoker')
select p.proname as funcion,
       pg_get_function_identity_arguments(p.oid) as argumentos,
       case p.prosecdef when true then 'security definer' else 'security invoker' end as seguridad
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('register_attempt', 'get_grammar_progress', 'get_level_grammar_summary')
order by p.proname;

-- 6. Permisos de ejecución
-- ESPERADO: anon_puede = false y authenticated_puede = true en las tres
select
  f as funcion,
  has_function_privilege('anon', f, 'execute')          as anon_puede,
  has_function_privilege('authenticated', f, 'execute') as authenticated_puede
from (values
  ('public.register_attempt(uuid, text, boolean, integer)'),
  ('public.get_grammar_progress(text)'),
  ('public.get_level_grammar_summary(text)')
) as t(f);

-- 7. Ajustes de estudio en user_profiles
-- ESPERADO: 8 filas (7 columnas nuevas + timezone que ya existía)
select column_name, data_type, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'user_profiles'
  and column_name in ('new_cards_per_day', 'max_reviews_per_day', 'day_starts_at',
                      'autoplay_audio', 'show_example_front', 'reverse_cards_enabled',
                      'mix_new_with_reviews', 'timezone')
order by column_name;

-- 8. Tipos enum
-- ESPERADO: card_kind = forward, reverse, listening
--           mastery_state = new, learning, mastered
select t.typname, string_agg(e.enumlabel, ', ' order by e.enumsortorder) as valores
from pg_type t
join pg_enum e on e.enumtypid = t.oid
where t.typname in ('card_kind', 'mastery_state')
group by t.typname;

-- 9. Que no haya datos de usuario todavía en las tablas nuevas
-- ESPERADO: todo en 0 (salvo que ya hayas probado la app)
select
  (select count(*) from exercise_attempts)    as intentos,
  (select count(*) from user_grammar_mastery) as dominio,
  (select count(*) from review_logs)          as repasos,
  (select count(*) from user_vocab_srs)       as fichas;

-- 10. Cobertura de gramática en los ejercicios de A1
-- ESPERADO en A1: con_gramatica = 343, sin_gramatica = 85
-- (Filtrado por nivel A1 porque exercises también contiene A2-C1)
select
  count(*) filter (where e.grammar_point_id is not null) as con_gramatica,
  count(*) filter (where e.grammar_point_id is null)     as sin_gramatica
from exercises e
join lessons ls on ls.id = e.lesson_id
join units u    on u.id  = ls.unit_id
join levels lv  on lv.id = u.level_id
where lv.code = 'A1';

-- =====================================================================
-- PRUEBA FUNCIONAL OPCIONAL de register_attempt (se deshace al final)
-- Requiere un usuario real en auth.users. Reemplazar los dos valores.
-- Descomentar el bloque completo y ejecutarlo de una vez.
-- =====================================================================
-- begin;
--   select set_config('request.jwt.claims',
--          '{"sub":"REEMPLAZAR_UUID_DE_USUARIO","role":"authenticated"}', true);
--   set local role authenticated;
--
--   -- Elige un ejercicio que tenga punto de gramática:
--   --   select id from exercises where grammar_point_id is not null limit 1;
--   select register_attempt('REEMPLAZAR_UUID_DE_EJERCICIO'::uuid, 'prueba', true, 1000);
--
--   -- ESPERADO: 1 fila con correct = 1, incorrect = 0 y state = learning
--   select * from user_grammar_mastery;
-- rollback;
