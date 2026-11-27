-- =============================================================================
-- Duolanguage — Initial Relational Schema, Indexes, RLS Policies, Storage & RPC
-- =============================================================================

-- 1. Utility trigger function for automatic updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

-- =============================================================================
-- 2.1. Content Tables (Read-only for clients; writes only via service_role)
-- =============================================================================

create table if not exists public.levels (
  id uuid primary key default gen_random_uuid(),
  language text not null default 'en',
  code text not null check (code in ('A1', 'A2', 'B1', 'B2', 'C1')),
  title text not null,
  can_do jsonb not null default '[]'::jsonb,
  passing_score integer not null default 70 check (passing_score between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint levels_language_code_key unique (language, code)
);

create trigger set_levels_updated_at
  before update on public.levels
  for each row execute function public.set_updated_at();

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  level_id uuid not null references public.levels(id) on delete cascade,
  slug text not null unique,
  position integer not null check (position > 0),
  title text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint units_level_id_position_key unique (level_id, position)
);

create trigger set_units_updated_at
  before update on public.units
  for each row execute function public.set_updated_at();

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete cascade,
  slug text not null unique,
  position integer not null check (position > 0),
  title text not null,
  intro_md text not null default '',
  is_level_exam boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lessons_unit_id_position_key unique (unit_id, position)
);

create trigger set_lessons_updated_at
  before update on public.lessons
  for each row execute function public.set_updated_at();

create table if not exists public.grammar_points (
  id uuid primary key default gen_random_uuid(),
  level_id uuid not null references public.levels(id) on delete cascade,
  slug text not null unique,
  title text not null,
  explanation_md text not null,
  examples jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists grammar_points_level_id_idx
  on public.grammar_points (level_id);

create trigger set_grammar_points_updated_at
  before update on public.grammar_points
  for each row execute function public.set_updated_at();

create table if not exists public.lesson_grammar (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  grammar_point_id uuid not null references public.grammar_points(id) on delete cascade,
  primary key (lesson_id, grammar_point_id)
);

create index if not exists lesson_grammar_grammar_point_id_idx
  on public.lesson_grammar (grammar_point_id);

create table if not exists public.vocab_items (
  id uuid primary key default gen_random_uuid(),
  level_id uuid not null references public.levels(id) on delete cascade,
  lemma text not null,
  translation text not null,
  pos_type text not null,
  example_en text,
  example_es text,
  frequency_rank integer,
  audio_asset_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vocab_items_level_id_lemma_key unique (level_id, lemma)
);

create trigger set_vocab_items_updated_at
  before update on public.vocab_items
  for each row execute function public.set_updated_at();

create table if not exists public.lesson_vocab (
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  vocab_item_id uuid not null references public.vocab_items(id) on delete cascade,
  primary key (lesson_id, vocab_item_id)
);

create index if not exists lesson_vocab_vocab_item_id_idx
  on public.lesson_vocab (vocab_item_id);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  position integer not null check (position > 0),
  type text not null check (
    type in (
      'translate_write',
      'fill_blank',
      'word_order',
      'listen_choose',
      'dictation',
      'match_pairs',
      'reading_comprehension',
      'error_correction',
      'rephrase',
      'writing_prompt'
    )
  ),
  prompt text not null,
  content jsonb not null default '{}'::jsonb,
  answer text,
  accepted_answers text[] not null default '{}'::text[],
  explanation_md text not null default '',
  grammar_point_id uuid references public.grammar_points(id) on delete set null,
  vocab_item_id uuid references public.vocab_items(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercises_lesson_id_position_key unique (lesson_id, position)
);

create index if not exists exercises_grammar_point_id_idx
  on public.exercises (grammar_point_id);

create index if not exists exercises_vocab_item_id_idx
  on public.exercises (vocab_item_id);

create trigger set_exercises_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

-- =============================================================================
-- 2.2. User & Progress Tables (Protected by RLS: (select auth.uid()) = user_id)
-- =============================================================================

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_level_code text not null default 'A1' check (
    current_level_code in ('A1', 'A2', 'B1', 'B2', 'C1')
  ),
  streak_count integer not null default 0 check (streak_count >= 0),
  last_activity_date date,
  expo_push_token text,
  timezone text not null default 'America/Argentina/Buenos_Aires',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger set_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

create table if not exists public.user_lesson_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  status text not null check (status in ('unlocked', 'completed')),
  score integer check (score is null or (score between 0 and 100)),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index if not exists user_lesson_progress_lesson_id_idx
  on public.user_lesson_progress (lesson_id);

create trigger set_user_lesson_progress_updated_at
  before update on public.user_lesson_progress
  for each row execute function public.set_updated_at();

create table if not exists public.user_vocab_srs (
  user_id uuid not null references auth.users(id) on delete cascade,
  vocab_item_id uuid not null references public.vocab_items(id) on delete cascade,
  ease_factor numeric(4,2) not null default 2.50 check (ease_factor >= 1.30),
  interval_days integer not null default 0 check (interval_days >= 0),
  repetitions integer not null default 0 check (repetitions >= 0),
  next_review_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, vocab_item_id)
);

create index if not exists user_vocab_srs_vocab_item_id_idx
  on public.user_vocab_srs (vocab_item_id);

create index if not exists user_vocab_srs_user_next_review_idx
  on public.user_vocab_srs (user_id, next_review_at);

create trigger set_user_vocab_srs_updated_at
  before update on public.user_vocab_srs
  for each row execute function public.set_updated_at();

create table if not exists public.user_writing_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  user_text text not null,
  ai_feedback jsonb not null default '{}'::jsonb,
  score integer not null check (score between 0 and 100),
  created_at timestamptz not null default now()
);

create index if not exists user_writing_submissions_user_id_idx
  on public.user_writing_submissions (user_id, created_at desc);

create index if not exists user_writing_submissions_lesson_id_idx
  on public.user_writing_submissions (lesson_id);

-- =============================================================================
-- Auth Trigger: auto-create user_profiles & unlock A1 Lesson 1 on signup
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first_lesson_id uuid;
begin
  insert into public.user_profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  select ls.id into v_first_lesson_id
  from public.lessons ls
  join public.units u on u.id = ls.unit_id
  join public.levels lv on lv.id = u.level_id
  where lv.code = 'A1'
    and u.position = 1
    and ls.position = 1
  limit 1;

  if v_first_lesson_id is not null then
    insert into public.user_lesson_progress (user_id, lesson_id, status)
    values (new.id, v_first_lesson_id, 'unlocked')
    on conflict (user_id, lesson_id) do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================================
-- 2.3. Privileges & Row Level Security (RLS)
-- =============================================================================

alter table public.levels enable row level security;
alter table public.units enable row level security;
alter table public.lessons enable row level security;
alter table public.grammar_points enable row level security;
alter table public.lesson_grammar enable row level security;
alter table public.vocab_items enable row level security;
alter table public.lesson_vocab enable row level security;
alter table public.exercises enable row level security;
alter table public.user_profiles enable row level security;
alter table public.user_lesson_progress enable row level security;
alter table public.user_vocab_srs enable row level security;
alter table public.user_writing_submissions enable row level security;

revoke insert, update, delete on
  public.levels,
  public.units,
  public.lessons,
  public.grammar_points,
  public.lesson_grammar,
  public.vocab_items,
  public.lesson_vocab,
  public.exercises
from anon, authenticated;

grant select on
  public.levels,
  public.units,
  public.lessons,
  public.grammar_points,
  public.lesson_grammar,
  public.vocab_items,
  public.lesson_vocab,
  public.exercises
to anon, authenticated;

revoke select, insert, update, delete on
  public.user_profiles,
  public.user_lesson_progress,
  public.user_vocab_srs,
  public.user_writing_submissions
from anon;

grant select, insert, update, delete on
  public.user_profiles,
  public.user_lesson_progress,
  public.user_vocab_srs,
  public.user_writing_submissions
to authenticated;

create policy levels_select_authenticated on public.levels
  for select to authenticated using (true);

create policy units_select_authenticated on public.units
  for select to authenticated using (true);

create policy lessons_select_authenticated on public.lessons
  for select to authenticated using (true);

create policy grammar_points_select_authenticated on public.grammar_points
  for select to authenticated using (true);

create policy lesson_grammar_select_authenticated on public.lesson_grammar
  for select to authenticated using (true);

create policy vocab_items_select_authenticated on public.vocab_items
  for select to authenticated using (true);

create policy lesson_vocab_select_authenticated on public.lesson_vocab
  for select to authenticated using (true);

create policy exercises_select_authenticated on public.exercises
  for select to authenticated using (true);

create policy levels_select_anon_a1 on public.levels
  for select to anon
  using (code = 'A1');

create policy units_select_anon_a1 on public.units
  for select to anon
  using (
    exists (
      select 1 from public.levels lv
      where lv.id = units.level_id and lv.code = 'A1'
    )
  );

create policy lessons_select_anon_a1 on public.lessons
  for select to anon
  using (
    exists (
      select 1
      from public.units u
      join public.levels lv on lv.id = u.level_id
      where u.id = lessons.unit_id and lv.code = 'A1'
    )
  );

create policy grammar_points_select_anon_a1 on public.grammar_points
  for select to anon
  using (
    exists (
      select 1 from public.levels lv
      where lv.id = grammar_points.level_id and lv.code = 'A1'
    )
  );

create policy lesson_grammar_select_anon_a1 on public.lesson_grammar
  for select to anon
  using (
    exists (
      select 1
      from public.lessons ls
      join public.units u on u.id = ls.unit_id
      join public.levels lv on lv.id = u.level_id
      where ls.id = lesson_grammar.lesson_id and lv.code = 'A1'
    )
  );

create policy vocab_items_select_anon_a1 on public.vocab_items
  for select to anon
  using (
    exists (
      select 1 from public.levels lv
      where lv.id = vocab_items.level_id and lv.code = 'A1'
    )
  );

create policy lesson_vocab_select_anon_a1 on public.lesson_vocab
  for select to anon
  using (
    exists (
      select 1
      from public.lessons ls
      join public.units u on u.id = ls.unit_id
      join public.levels lv on lv.id = u.level_id
      where ls.id = lesson_vocab.lesson_id and lv.code = 'A1'
    )
  );

create policy exercises_select_anon_a1 on public.exercises
  for select to anon
  using (
    exists (
      select 1
      from public.lessons ls
      join public.units u on u.id = ls.unit_id
      join public.levels lv on lv.id = u.level_id
      where ls.id = exercises.lesson_id and lv.code = 'A1'
    )
  );

create policy user_profiles_all_own on public.user_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_lesson_progress_all_own on public.user_lesson_progress
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_vocab_srs_all_own on public.user_vocab_srs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_writing_submissions_all_own on public.user_writing_submissions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- =============================================================================
-- Storage Bucket: audio-lessons (Public read, service_role write)
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('audio-lessons', 'audio-lessons', true)
on conflict (id) do nothing;

create policy audio_lessons_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'audio-lessons');

-- =============================================================================
-- RPC: get_level_exam(p_level_code text, p_limit integer)
-- Stratified random selection distributed equitably across all units in a level
-- =============================================================================

create or replace function public.get_level_exam(
  p_level_code text,
  p_limit integer default 20
)
returns setof public.exercises
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_level_code, '')));
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 100));
begin
  if v_code not in ('A1', 'A2', 'B1', 'B2', 'C1') then
    raise exception 'Invalid level code: %', p_level_code
      using errcode = '22023';
  end if;

  if (select auth.uid()) is null and v_code <> 'A1' then
    raise exception 'Authentication required for level % exam', v_code
      using errcode = '42501';
  end if;

  return query
  with ranked_by_unit as (
    select
      e.*,
      pg_catalog.row_number() over (
        partition by u.id
        order by pg_catalog.random()
      ) as unit_slot
    from public.exercises e
    join public.lessons ls on ls.id = e.lesson_id
    join public.units u on u.id = ls.unit_id
    join public.levels lv on lv.id = u.level_id
    where lv.code = v_code
      and ls.is_level_exam = false
  )
  select
    id,
    lesson_id,
    position,
    type,
    prompt,
    content,
    answer,
    accepted_answers,
    explanation_md,
    grammar_point_id,
    vocab_item_id,
    created_at,
    updated_at
  from ranked_by_unit
  order by unit_slot asc, pg_catalog.random()
  limit v_limit;
end;
$$;

revoke execute on function public.get_level_exam(text, integer) from public;
grant execute on function public.get_level_exam(text, integer) to anon, authenticated, service_role;
