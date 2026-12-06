-- =====================================================================
-- 0005_essential_client_profile.sql
-- Migración ADITIVA para datos esenciales del cliente en user_profiles
-- (fecha de nacimiento, país, teléfono opcional y objetivo de estudio)
-- y actualización de handle_new_user() para poblarlos al registrarse.
-- =====================================================================

alter table if exists public.user_profiles
  add column if not exists birth_date date
    check (
      birth_date is null
      or (birth_date >= date '1910-01-01' and birth_date <= current_date)
    ),
  add column if not exists country_code text
    check (country_code is null or char_length(country_code) between 2 and 3),
  add column if not exists learning_goal text
    check (
      learning_goal is null
      or learning_goal in ('travel', 'work', 'studies', 'relocation', 'culture', 'other')
    ),
  add column if not exists phone text
    check (phone is null or char_length(phone) <= 30);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first_lesson_id uuid;
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_display_name text;
  v_birth_raw text;
  v_birth_date date := null;
  v_country text;
  v_goal text;
  v_phone text;
  v_tz text;
begin
  v_display_name := nullif(
    left(
      btrim(
        coalesce(v_meta ->> 'display_name', v_meta ->> 'full_name', v_meta ->> 'name', '')
      ),
      40
    ),
    ''
  );

  v_birth_raw := nullif(btrim(coalesce(v_meta ->> 'birth_date', '')), '');
  if v_birth_raw is not null and v_birth_raw ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      v_birth_date := v_birth_raw::date;
      if v_birth_date < date '1910-01-01' or v_birth_date > current_date then
        v_birth_date := null;
      end if;
    exception
      when others then
        v_birth_date := null;
    end;
  end if;

  v_country := upper(nullif(btrim(coalesce(v_meta ->> 'country_code', '')), ''));
  if v_country is not null and char_length(v_country) not between 2 and 3 then
    v_country := null;
  end if;

  v_goal := nullif(btrim(coalesce(v_meta ->> 'learning_goal', '')), '');
  if v_goal is not null and v_goal not in ('travel', 'work', 'studies', 'relocation', 'culture', 'other') then
    v_goal := null;
  end if;

  v_phone := nullif(left(btrim(coalesce(v_meta ->> 'phone', '')), 30), '');
  v_tz := coalesce(nullif(btrim(coalesce(v_meta ->> 'timezone', '')), ''), 'America/Argentina/Buenos_Aires');

  insert into public.user_profiles (
    user_id,
    display_name,
    birth_date,
    country_code,
    learning_goal,
    phone,
    timezone
  )
  values (
    new.id,
    v_display_name,
    v_birth_date,
    v_country,
    v_goal,
    v_phone,
    v_tz
  )
  on conflict (user_id) do update
    set display_name  = coalesce(public.user_profiles.display_name, excluded.display_name),
        birth_date    = coalesce(public.user_profiles.birth_date, excluded.birth_date),
        country_code  = coalesce(public.user_profiles.country_code, excluded.country_code),
        learning_goal = coalesce(public.user_profiles.learning_goal, excluded.learning_goal),
        phone         = coalesce(public.user_profiles.phone, excluded.phone);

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
