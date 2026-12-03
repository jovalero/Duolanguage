import React from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import {
  normalizeDailyGoalLessons,
  normalizePreferredVoice,
  normalizeTextSize,
} from '@/lib/preferences';
import { AppNavigation } from '@/components/AppNavigation';
import { SettingsClient } from '@/components/SettingsClient';
import { accountEs } from '@/i18n/account-es';

export const metadata: Metadata = {
  title: accountEs.settings.title,
};

export default async function AjustesPage() {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const meta =
    user?.user_metadata && typeof user.user_metadata === 'object'
      ? (user.user_metadata as Record<string, unknown>)
      : null;

  const profileRes = user
    ? await supabase
        .from('user_profiles')
        .select(
          'timezone, reminder_enabled, reminder_hour, day_starts_at, new_cards_per_day, max_reviews_per_day, autoplay_audio, show_example_front, reverse_cards_enabled, mix_new_with_reviews, preferred_voice'
        )
        .eq('user_id', user.id)
        .maybeSingle()
    : { data: null };

  const p = profileRes.data;

  return (
    <div className="min-h-dvh bg-slate-50">
      <AppNavigation
        levelCode={navData.levelCode}
        completedCount={navData.completedCount}
        totalLessons={navData.totalLessons}
        streakCount={navData.streakCount}
        completedToday={navData.completedToday}
        dailyTarget={navData.dailyTarget}
        userEmail={navData.userEmail}
        displayName={navData.displayName}
        avatarKey={navData.avatarKey}
        hydrateGuestLessonIds={navData.lessonIds}
        timeZone={navData.timeZone}
      />

      <main className="mx-auto max-w-4xl px-4 pt-6 pb-28 md:pb-14">
        <SettingsClient
          userId={user?.id ?? null}
          userEmail={user?.email ?? navData.userEmail}
          initialDailyGoal={normalizeDailyGoalLessons(meta?.daily_goal_lessons)}
          initialTimezone={p?.timezone ?? navData.timeZone}
          initialReminderEnabled={p?.reminder_enabled ?? false}
          initialReminderHour={p?.reminder_hour ?? 19}
          initialDayStartsAt={p?.day_starts_at ?? 4}
          initialNewCardsPerDay={p?.new_cards_per_day ?? 15}
          initialMaxReviewsPerDay={p?.max_reviews_per_day ?? 200}
          initialAutoplayAudio={p?.autoplay_audio ?? true}
          initialShowExampleFront={p?.show_example_front ?? false}
          initialReverseCardsEnabled={p?.reverse_cards_enabled ?? false}
          initialMixNewWithReviews={p?.mix_new_with_reviews ?? false}
          initialPreferredVoice={normalizePreferredVoice(p?.preferred_voice)}
          initialReduceMotion={Boolean(meta?.reduce_motion)}
          initialTextSize={normalizeTextSize(meta?.text_size)}
        />
      </main>
    </div>
  );
}
