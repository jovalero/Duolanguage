import React from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { buildActivityHeatmap, computeAccuracyPct } from '@/lib/account';
import { AppNavigation } from '@/components/AppNavigation';
import { AccountGateCard } from '@/components/AccountGateCard';
import {
  ProfileClient,
  type ProfileLevelProgressItem,
} from '@/components/ProfileClient';
import { accountEs } from '@/i18n/account-es';

export const metadata: Metadata = {
  title: accountEs.profile.title,
};

export default async function PerfilPage() {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !navData.userEmail) {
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
        <main className="mx-auto max-w-2xl px-4 pt-8 pb-28 md:pb-14">
          <AccountGateCard title={accountEs.profile.title} />
        </main>
      </div>
    );
  }

  const [
    profileRes,
    levelsRes,
    unitsRes,
    lessonsRes,
    lessonProgressRes,
    vocabCountRes,
    grammarPointsRes,
    grammarMasteryRes,
    attemptsRes,
    reviewLogsRes,
  ] = await Promise.all([
    supabase
      .from('user_profiles')
      .select(
        'display_name, avatar_key, birth_date, country_code, learning_goal, phone, streak_count, longest_streak, timezone'
      )
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase.from('levels').select('id, code, title').order('code', { ascending: true }),
    supabase.from('units').select('id, level_id, slug'),
    supabase.from('lessons').select('id, unit_id'),
    supabase
      .from('user_lesson_progress')
      .select('lesson_id, status, completed_at')
      .eq('user_id', user.id),
    supabase
      .from('user_vocab_srs')
      .select('vocab_item_id', { count: 'exact', head: true })
      .eq('user_id', user.id),
    supabase.from('grammar_points').select('id, slug'),
    supabase
      .from('user_grammar_mastery')
      .select('grammar_point_id, state')
      .eq('user_id', user.id),
    supabase
      .from('exercise_attempts')
      .select('is_correct, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(2000),
    supabase
      .from('review_logs')
      .select('reviewed_at')
      .eq('user_id', user.id)
      .order('reviewed_at', { ascending: false })
      .limit(2000),
  ]);

  const timeZone =
    profileRes.data?.timezone ?? navData.timeZone ?? 'America/Argentina/Buenos_Aires';

  const completedLessonIds = new Set<string>();
  const activityTimestamps: string[] = [];

  for (const row of lessonProgressRes.data ?? []) {
    if (row.status === 'completed') {
      completedLessonIds.add(row.lesson_id);
      if (row.completed_at) {
        activityTimestamps.push(row.completed_at);
      }
    }
  }

  let correctAttempts = 0;
  let incorrectAttempts = 0;
  for (const attempt of attemptsRes.data ?? []) {
    if (attempt.is_correct) correctAttempts += 1;
    else incorrectAttempts += 1;
    activityTimestamps.push(attempt.created_at);
  }

  for (const log of reviewLogsRes.data ?? []) {
    activityTimestamps.push(log.reviewed_at);
  }

  const heatmap = buildActivityHeatmap({
    timestamps: activityTimestamps,
    timeZone,
    days: 90,
  });

  // Active grammar points (exclude legacy empty a1-* slugs)
  const activeGrammarPoints = (grammarPointsRes.data ?? []).filter(
    (g) => !g.slug.startsWith('a1-')
  );
  const activeGrammarIds = new Set(activeGrammarPoints.map((g) => g.id));
  const grammarMasteredCount = (grammarMasteryRes.data ?? []).filter(
    (m) => m.state === 'mastered' && activeGrammarIds.has(m.grammar_point_id)
  ).length;

  // Level progress (filtering to units with at least 1 lesson, matching learning path)
  const lessonsByUnit = new Map<string, string[]>();
  for (const ls of lessonsRes.data ?? []) {
    const arr = lessonsByUnit.get(ls.unit_id) ?? [];
    arr.push(ls.id);
    lessonsByUnit.set(ls.unit_id, arr);
  }

  const unitIdsByLevel = new Map<string, string[]>();
  for (const u of unitsRes.data ?? []) {
    if ((lessonsByUnit.get(u.id) ?? []).length === 0) continue;
    const arr = unitIdsByLevel.get(u.level_id) ?? [];
    arr.push(u.id);
    unitIdsByLevel.set(u.level_id, arr);
  }

  const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1'];
  const levelsSorted = [...(levelsRes.data ?? [])].sort(
    (a, b) => LEVEL_ORDER.indexOf(a.code) - LEVEL_ORDER.indexOf(b.code)
  );

  const levelsProgress: ProfileLevelProgressItem[] = levelsSorted.map((lvl) => {
    const uIds = unitIdsByLevel.get(lvl.id) ?? [];
    const lessonIds: string[] = [];
    for (const uId of uIds) {
      for (const lsId of lessonsByUnit.get(uId) ?? []) {
        lessonIds.push(lsId);
      }
    }
    const completed = lessonIds.filter((id) => completedLessonIds.has(id)).length;
    const total = lessonIds.length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      code: lvl.code,
      title: lvl.title,
      completed,
      total,
      pct,
    };
  });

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
        displayName={profileRes.data?.display_name ?? navData.displayName}
        avatarKey={profileRes.data?.avatar_key ?? navData.avatarKey}
        timeZone={timeZone}
      />

      <main className="mx-auto max-w-3xl px-4 pt-6 pb-28 md:pb-14">
        <ProfileClient
          userId={user.id}
          userEmail={navData.userEmail}
          initialDisplayName={profileRes.data?.display_name ?? navData.displayName}
          initialAvatarKey={profileRes.data?.avatar_key ?? null}
          initialBirthDate={profileRes.data?.birth_date ?? null}
          initialCountryCode={profileRes.data?.country_code ?? null}
          initialLearningGoal={profileRes.data?.learning_goal ?? null}
          initialPhone={profileRes.data?.phone ?? null}
          streakCount={profileRes.data?.streak_count ?? navData.streakCount}
          longestStreak={profileRes.data?.longest_streak ?? navData.longestStreak}
          completedLessonsCount={completedLessonIds.size}
          wordsCount={vocabCountRes.count ?? 0}
          grammarMasteredCount={grammarMasteredCount}
          grammarTotalCount={activeGrammarPoints.length}
          accuracyPct={computeAccuracyPct(correctAttempts, incorrectAttempts)}
          heatmapCells={heatmap.cells}
          activeDays90={heatmap.activeDays}
          totalActions90={heatmap.totalActions}
          levelsProgress={levelsProgress}
        />
      </main>
    </div>
  );
}
