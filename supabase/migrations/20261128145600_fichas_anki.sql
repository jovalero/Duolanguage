-- =====================================================================
-- 0003_fichas_anki.sql   (VERSIÓN 2, ajustada al esquema real)
-- Migración ADITIVA para la sección Fichas (estilo Anki).
-- Requiere haber aplicado antes 0002_mi_gramatica_fsrs.sql.
--
-- Cambios respecto a la versión 1, según el esquema real:
--   - La clave primaria de user_vocab_srs es (user_id, vocab_item_id).
--     Se reemplaza por (user_id, vocab_item_id, kind) para permitir
--     varias fichas por palabra (clásica, inversa y de escucha).
--     Se detiene con un error si la tabla tiene filas.
--   - user_profiles.timezone ya existe: no se vuelve a crear.
--   - lesson_vocab ya tiene el índice lesson_vocab_vocab_item_id_idx:
--     no se vuelve a crear.
--
-- Aplicar primero en un proyecto de desarrollo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipo de ficha
--    forward   = inglés -> español (la ficha clásica)
--    reverse   = español -> inglés (el usuario escribe la palabra)
--    listening = audio -> el usuario escribe la palabra
-- ---------------------------------------------------------------------
do $$
begin
  create type card_kind as enum ('forward', 'reverse', 'listening');
exception
  when duplicate_object then null;
end $$;

alter table if exists user_vocab_srs
  add column if not exists kind         card_kind not null default 'forward',
  add column if not exists buried_until timestamptz;  -- "dejar para mañana"

alter table if exists review_logs
  add column if not exists kind card_kind not null default 'forward';

-- ---------------------------------------------------------------------
-- 2. Clave primaria: (user_id, vocab_item_id) -> (user_id, vocab_item_id, kind)
-- ---------------------------------------------------------------------
do $$
declare
  v_pk text;
begin
  if to_regclass('public.user_vocab_srs') is null then
    return;
  end if;

  -- ya migrada: la clave primaria incluye "kind"
  if exists (
    select 1
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.user_vocab_srs'::regclass
      and c.contype = 'p'
      and a.attname = 'kind'
  ) then
    return;
  end if;

  if exists (select 1 from public.user_vocab_srs) then
    raise exception
      'user_vocab_srs tiene filas: cambiar la clave primaria manualmente';
  end if;

  select c.conname into v_pk
  from pg_constraint c
  where c.conrelid = 'public.user_vocab_srs'::regclass
    and c.contype = 'p';

  if v_pk is not null then
    execute format('alter table public.user_vocab_srs drop constraint %I', v_pk);
  end if;

  alter table public.user_vocab_srs
    add primary key (user_id, vocab_item_id, kind);
end $$;

-- ---------------------------------------------------------------------
-- 3. Índices para armar la cola y el historial
--    (el índice de lesson_vocab por vocab_item_id ya existe)
-- ---------------------------------------------------------------------
create index if not exists user_vocab_srs_user_state_due_idx
  on user_vocab_srs (user_id, state, due)
  where suspended = false;

create index if not exists review_logs_user_vocab_idx
  on review_logs (user_id, vocab_item_id, reviewed_at desc);

-- ---------------------------------------------------------------------
-- 4. Ajustes de estudio por usuario
--    (timezone ya existe en user_profiles)
-- ---------------------------------------------------------------------
alter table if exists user_profiles
  add column if not exists new_cards_per_day     smallint not null default 15
    check (new_cards_per_day between 5 and 50),
  add column if not exists max_reviews_per_day   smallint not null default 200
    check (max_reviews_per_day between 20 and 999),
  add column if not exists day_starts_at         smallint not null default 4
    check (day_starts_at between 0 and 6),   -- hora a la que "empieza" el día de estudio
  add column if not exists autoplay_audio        boolean not null default true,
  add column if not exists show_example_front    boolean not null default false,
  add column if not exists reverse_cards_enabled boolean not null default false,
  add column if not exists mix_new_with_reviews  boolean not null default false;
