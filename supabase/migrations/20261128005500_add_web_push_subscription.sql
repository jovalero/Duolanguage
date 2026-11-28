-- Add Web Push (VAPID) subscription support to user_profiles for PWA notifications
alter table public.user_profiles
  add column if not exists push_subscription jsonb;
