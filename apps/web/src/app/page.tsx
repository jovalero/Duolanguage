import React from 'react';
import {
  normalizeGrammarExample,
  type GrammarExampleJson,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import {
  LearningPathClient,
  type InitialProgressMap,
  type PathGrammarItem,
  type PathUnitItem,
} from '@/components/LearningPathClient';
import { computeDailyGoalProgress } from '@/lib/navigation';
import { normalizeDailyGoalLessons } from '@/lib/preferences';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string }>;
}) {
  const { level: requestedLevelParam } = await searchParams;
  const supabase = await createClient();

  const claimsResult = await supabase.auth.getClaims();
  const claims = claimsResult.data?.claims;
  const userId = typeof claims?.sub === 'string' ? claims.sub : null;
  const userEmail = typeof claims?.email === 'string' ? claims.email : null;
  const userMeta =
    claims && typeof claims.user_metadata === 'object' && claims.user_metadata !== null
      ? (claims.user_metadata as Record<string, unknown>)
      : null;
  const dailyTarget = normalizeDailyGoalLessons(userMeta?.daily_goal_lessons);

  let initialStreak = 0;
  let displayName: string | null = null;
  let avatarKey: string | null = null;
  let profileLevelCode = 'A1';
  let timeZone = 'America/Argentina/Buenos_Aires';
  let lastActivityDate: string | null = null;
  const completedTimestamps: Array<string | null> = [];
  const initialProgress: InitialProgressMap = {};

  if (userId) {
    const [profileRes, progressRes] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('streak_count, display_name, avatar_key, current_level_code, last_activity_date, timezone')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('user_lesson_progress')
        .select('lesson_id, status, score, completed_at')
        .eq('user_id', userId),
    ]);

    initialStreak = profileRes.data?.streak_count ?? 0;
    const metaName =
      typeof userMeta?.display_name === 'string'
        ? userMeta.display_name
        : typeof userMeta?.full_name === 'string'
          ? userMeta.full_name
          : typeof userMeta?.name === 'string'
            ? userMeta.name
            : null;
    displayName = profileRes.data?.display_name ?? metaName;
    avatarKey = profileRes.data?.avatar_key ?? null;
    if (profileRes.data?.current_level_code) {
      profileLevelCode = profileRes.data.current_level_code;
    }
    if (profileRes.data?.timezone) {
      timeZone = profileRes.data.timezone;
    }
    lastActivityDate = profileRes.data?.last_activity_date ?? null;

    for (const row of progressRes.data ?? []) {
      if (row.status === 'unlocked' || row.status === 'completed') {
        initialProgress[row.lesson_id] = {
          status: row.status,
          score: row.score,
        };
      }
      if (row.status === 'completed') {
        completedTimestamps.push(row.completed_at);
      }
    }
  }

  const dailyGoal = computeDailyGoalProgress({
    completedTimestamps,
    lastActivityDate,
    timeZone,
    dailyTarget,
  });

  const validCodes = ['A1', 'A2', 'B1', 'B2', 'C1'];
  const normalizedParam = requestedLevelParam?.toUpperCase();
  const targetCode =
    normalizedParam && validCodes.includes(normalizedParam)
      ? normalizedParam
      : profileLevelCode;

  // Guests (anon) only have RLS access to A1; flag locked preview if guest requests A2-C1
  const guestRequiresAuthForLevel = !userId && targetCode !== 'A1';
  const queryLevelCode = guestRequiresAuthForLevel ? 'A1' : targetCode;

  const [allLevelsRes, levelResult] = await Promise.all([
    supabase
      .from('levels')
      .select('id, code, title')
      .order('code', { ascending: true }),
    supabase
      .from('levels')
      .select('id, code, title, can_do, passing_score')
      .eq('code', queryLevelCode)
      .maybeSingle(),
  ]);

  const activeLevel = levelResult.data;
  const activeLevelId = activeLevel?.id ?? '';

  const [unitsResult, grammarResult] = activeLevelId
    ? await Promise.all([
        supabase
          .from('units')
          .select('id, slug, position, title, description')
          .eq('level_id', activeLevelId)
          .order('position', { ascending: true }),
        supabase
          .from('grammar_points')
          .select('id, slug, title, explanation_md, examples')
          .eq('level_id', activeLevelId),
      ])
    : [{ data: [] }, { data: [] }];

  const unitIds = (unitsResult.data ?? []).map((u) => u.id);
  const lessonsResult =
    unitIds.length > 0
      ? await supabase
          .from('lessons')
          .select('id, unit_id, slug, position, title, intro_md, is_level_exam')
          .in('unit_id', unitIds)
          .order('position', { ascending: true })
      : { data: [] };

  const lessonIds = (lessonsResult.data ?? []).map((l) => l.id);
  const lessonGrammarResult =
    lessonIds.length > 0
      ? await supabase
          .from('lesson_grammar')
          .select('lesson_id, grammar_point_id')
          .in('lesson_id', lessonIds)
      : { data: [] };

  const level = activeLevel;
  const grammarById = new Map<string, PathGrammarItem>();
  for (const gp of grammarResult.data ?? []) {
    grammarById.set(gp.id, {
      id: gp.id,
      slug: gp.slug,
      title: gp.title,
      explanation_md: gp.explanation_md,
      examples: Array.isArray(gp.examples)
        ? (gp.examples as Array<Record<string, unknown>>).map(
            (ex): GrammarExampleJson => normalizeGrammarExample(ex)
          )
        : [],
    });
  }

  const grammarIdsByLesson = new Map<string, string[]>();
  for (const lg of lessonGrammarResult.data ?? []) {
    const list = grammarIdsByLesson.get(lg.lesson_id) ?? [];
    list.push(lg.grammar_point_id);
    grammarIdsByLesson.set(lg.lesson_id, list);
  }

  const lessonsByUnit = new Map<string, PathUnitItem['lessons']>();
  for (const ls of lessonsResult.data ?? []) {
    const list = lessonsByUnit.get(ls.unit_id) ?? [];
    list.push({
      id: ls.id,
      slug: ls.slug,
      position: ls.position,
      title: ls.title,
      intro_md: ls.intro_md,
      is_level_exam: ls.is_level_exam,
    });
    lessonsByUnit.set(ls.unit_id, list);
  }

  const units: PathUnitItem[] = (unitsResult.data ?? []).map((u) => {
    const unitLessons = (lessonsByUnit.get(u.id) ?? []).sort(
      (a, b) => a.position - b.position
    );
    const seenGrammar = new Set<string>();
    const unitGrammar: PathGrammarItem[] = [];

    for (const ls of unitLessons) {
      if (ls.is_level_exam) continue;
      for (const gId of grammarIdsByLesson.get(ls.id) ?? []) {
        if (!seenGrammar.has(gId)) {
          seenGrammar.add(gId);
          const item = grammarById.get(gId);
          if (item) unitGrammar.push(item);
        }
      }
    }

      return {
        id: u.id,
        slug: u.slug,
        position: u.position,
        title: u.title,
        description: u.description,
        lessons: unitLessons,
        grammarPoints: unitGrammar,
      };
    })
    .filter((u) => u.lessons.length > 0);

  const canDo = Array.isArray(level?.can_do)
    ? (level.can_do as string[])
    : [];

  return (
    <LearningPathClient
      levelCode={level?.code ?? 'A1'}
      requestedLevelCode={targetCode}
      guestRequiresAuthForLevel={guestRequiresAuthForLevel}
      availableLevels={(allLevelsRes.data ?? []).map((l) => l.code)}
      levelTitle={level?.title ?? 'Principiante (MCER A1)'}
      passingScore={level?.passing_score ?? 70}
      canDo={canDo}
      units={units}
      userId={userId}
      userEmail={userEmail}
      displayName={displayName}
      avatarKey={avatarKey}
      dailyTarget={dailyTarget}
      initialStreak={initialStreak}
      initialCompletedToday={dailyGoal.completedToday}
      timeZone={timeZone}
      initialProgress={initialProgress}
    />
  );
}
