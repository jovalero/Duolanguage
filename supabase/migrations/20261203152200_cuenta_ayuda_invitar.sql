-- =====================================================================
-- 0004_cuenta_ayuda_invitar.sql
-- Migración ADITIVA para el menú de cuenta: ajustes de perfil, ayuda
-- (mensajes de soporte), invitaciones de amigos y cupones.
--
-- Comprobado contra el esquema real (public):
--   - user_profiles no tenía display_name, avatar_key, longest_streak,
--     reminder_enabled, reminder_hour ni preferred_voice.
--   - push_subscription ya existe (20261128005500) y no se modifica.
--   - Se agregan REVOKE/GRANT explícitos de mínimo privilegio sobre las
--     tablas nuevas por pg_default_acl en public.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Ajustes y datos de perfil
-- ---------------------------------------------------------------------
alter table if exists public.user_profiles
  add column if not exists display_name     text
    check (display_name is null or char_length(display_name) between 1 and 40),
  add column if not exists avatar_key       text
    check (avatar_key is null or char_length(avatar_key) <= 40),
  add column if not exists longest_streak   int not null default 0
    check (longest_streak >= 0),
  add column if not exists reminder_enabled boolean not null default false,
  add column if not exists reminder_hour    smallint not null default 19
    check (reminder_hour between 0 and 23),
  add column if not exists preferred_voice  text not null default 'auto'
    check (preferred_voice in ('auto', 'us', 'uk'));

-- ---------------------------------------------------------------------
-- 2. Ayuda: mensajes de soporte
-- ---------------------------------------------------------------------
create table if not exists public.support_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users(id) on delete set null,
  email      text check (email is null or char_length(email) <= 254),
  category   text not null
    check (category in ('cuenta', 'lecciones', 'fichas', 'audio', 'instalacion', 'sugerencia', 'otro')),
  message    text not null check (char_length(message) between 10 and 2000),
  status     text not null default 'new' check (status in ('new', 'read', 'answered')),
  created_at timestamptz not null default now()
);

create index if not exists support_messages_user_created_idx
  on public.support_messages (user_id, created_at desc);

alter table public.support_messages enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'support_messages' and policyname = 'support_insert_own'
  ) then
    create policy support_insert_own on public.support_messages
      for insert to authenticated
      with check ((select auth.uid()) = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'support_messages' and policyname = 'support_select_own'
  ) then
    create policy support_select_own on public.support_messages
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- Límite: máximo 5 mensajes por usuario por hora
create or replace function public.support_messages_rate_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (
    select count(*)
    from public.support_messages
    where user_id = new.user_id
      and created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'Demasiados mensajes. Inténtalo más tarde.';
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'support_messages_rate_limit_trg'
      and tgrelid = 'public.support_messages'::regclass
  ) then
    create trigger support_messages_rate_limit_trg
      before insert on public.support_messages
      for each row execute function public.support_messages_rate_limit();
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Beneficios del usuario (se otorgan solo por funciones)
-- ---------------------------------------------------------------------
create table if not exists public.user_entitlements (
  user_id     uuid not null references auth.users(id) on delete cascade,
  entitlement text not null check (entitlement in ('beta_access', 'premium')),
  expires_at  timestamptz,                         -- null = sin vencimiento
  source      text not null default 'coupon',
  created_at  timestamptz not null default now(),
  primary key (user_id, entitlement)
);

alter table public.user_entitlements enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'user_entitlements' and policyname = 'entitlements_select_own'
  ) then
    create policy entitlements_select_own on public.user_entitlements
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Cupones
-- ---------------------------------------------------------------------
create table if not exists public.coupons (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique
    check (code = upper(code) and char_length(code) between 4 and 32),
  entitlement     text not null check (entitlement in ('beta_access', 'premium')),
  duration_days   int check (duration_days is null or duration_days > 0),   -- null = sin vencimiento
  max_redemptions int check (max_redemptions is null or max_redemptions > 0),
  redemptions     int not null default 0,
  valid_until     timestamptz,
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);

create table if not exists public.coupon_redemptions (
  coupon_id   uuid not null references public.coupons(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (coupon_id, user_id)
);

create table if not exists public.coupon_attempts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index if not exists coupon_attempts_user_time_idx
  on public.coupon_attempts (user_id, attempted_at desc);

alter table public.coupons            enable row level security;   -- sin políticas: acceso solo por función
alter table public.coupon_attempts    enable row level security;   -- sin políticas: acceso solo por función
alter table public.coupon_redemptions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'coupon_redemptions' and policyname = 'redemptions_select_own'
  ) then
    create policy redemptions_select_own on public.coupon_redemptions
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- Canjear un cupón. Devuelve siempre un json; no revela por qué falló
-- (cupón inexistente, vencido, agotado o ya usado = "invalid").
create or replace function public.redeem_coupon(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_c    public.coupons%rowtype;
  v_exp  timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;

  if (
    select count(*)
    from public.coupon_attempts
    where user_id = v_uid
      and attempted_at > now() - interval '1 hour'
  ) >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'too_many_attempts');
  end if;

  select * into v_c from public.coupons where code = v_code for update;

  if not found
     or not v_c.active
     or (v_c.valid_until is not null and v_c.valid_until < now())
     or (v_c.max_redemptions is not null and v_c.redemptions >= v_c.max_redemptions)
     or exists (
       select 1 from public.coupon_redemptions
       where coupon_id = v_c.id and user_id = v_uid
     ) then
    insert into public.coupon_attempts (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  v_exp := case
    when v_c.duration_days is null then null
    else now() + make_interval(days => v_c.duration_days)
  end;

  insert into public.coupon_redemptions (coupon_id, user_id) values (v_c.id, v_uid);
  update public.coupons set redemptions = redemptions + 1 where id = v_c.id;

  insert into public.user_entitlements (user_id, entitlement, expires_at, source)
  values (v_uid, v_c.entitlement, v_exp, 'coupon')
  on conflict (user_id, entitlement) do update
    set expires_at = case
          when public.user_entitlements.expires_at is null or excluded.expires_at is null then null
          else greatest(public.user_entitlements.expires_at, now()) + (excluded.expires_at - now())
        end,
        source = 'coupon';

  return jsonb_build_object(
    'ok', true,
    'entitlement', v_c.entitlement,
    'expires_at', v_exp
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Invitar amigos
-- ---------------------------------------------------------------------
create table if not exists public.referral_codes (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  code       text not null unique check (char_length(code) = 8),
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  referred_id uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  check (referred_id <> referrer_id)
);

create index if not exists referrals_referrer_idx on public.referrals (referrer_id);

alter table public.referral_codes enable row level security;
alter table public.referrals      enable row level security;   -- sin políticas: acceso solo por función

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'referral_codes' and policyname = 'referral_codes_select_own'
  ) then
    create policy referral_codes_select_own on public.referral_codes
      for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end $$;

-- Devuelve el código del usuario; lo crea si no existe.
create or replace function public.get_or_create_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_code text;
  v_try  int := 0;
begin
  if v_uid is null then
    raise exception 'Se requiere una sesión iniciada';
  end if;

  select code into v_code from public.referral_codes where user_id = v_uid;
  if v_code is not null then
    return v_code;
  end if;

  loop
    v_try := v_try + 1;
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    begin
      insert into public.referral_codes (user_id, code) values (v_uid, v_code);
      return v_code;
    exception when unique_violation then
      select code into v_code from public.referral_codes where user_id = v_uid;
      if v_code is not null then
        return v_code;
      end if;
      if v_try >= 10 then
        raise exception 'No se pudo generar el código';
      end if;
    end;
  end loop;
end;
$$;

-- Registrar que el usuario actual llegó con el código de otro.
-- Reglas: solo dentro de los 7 días de crear la cuenta, un solo
-- invitador por usuario y nunca el propio código.
create or replace function public.claim_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_ref     uuid;
  v_created timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;

  select created_at into v_created from auth.users where id = v_uid;
  if v_created is null or v_created < now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'reason', 'too_late');
  end if;

  select user_id into v_ref
  from public.referral_codes
  where code = upper(btrim(coalesce(p_code, '')));

  if v_ref is null or v_ref = v_uid then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  insert into public.referrals (referred_id, referrer_id)
  values (v_uid, v_ref)
  on conflict (referred_id) do nothing;

  return jsonb_build_object('ok', true);
end;
$$;

-- Cantidad de amigos que se registraron con el código del usuario (sin nombres).
create or replace function public.get_referral_stats()
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int from public.referrals where referrer_id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- 6. Permisos de ejecución: solo usuarios con sesión
-- ---------------------------------------------------------------------
revoke all on function public.redeem_coupon(text)              from public, anon;
revoke all on function public.get_or_create_referral_code()    from public, anon;
revoke all on function public.claim_referral(text)             from public, anon;
revoke all on function public.get_referral_stats()             from public, anon;

grant execute on function public.redeem_coupon(text)           to authenticated;
grant execute on function public.get_or_create_referral_code() to authenticated;
grant execute on function public.claim_referral(text)          to authenticated;
grant execute on function public.get_referral_stats()          to authenticated;

-- ---------------------------------------------------------------------
-- 7. Privilegios mínimos sobre tablas nuevas (por pg_default_acl)
-- ---------------------------------------------------------------------
revoke all on table
  public.support_messages,
  public.user_entitlements,
  public.coupons,
  public.coupon_redemptions,
  public.coupon_attempts,
  public.referral_codes,
  public.referrals
from public, anon, authenticated;

grant select, insert on table public.support_messages   to authenticated;
grant select         on table public.user_entitlements  to authenticated;
grant select         on table public.coupon_redemptions to authenticated;
grant select         on table public.referral_codes     to authenticated;
