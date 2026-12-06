import React from 'react';
import { notFound } from 'next/navigation';
import type { ExerciseType } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import {
  LessonPlayerClient,
  type PlayableExercise,
} from '@/components/LessonPlayerClient';

export const dynamic = 'force-dynamic';

export default async function LessonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const [claimsRes, lessonRes] = await Promise.all([
    supabase.auth.getClaims(),
    supabase
      .from('lessons')
      .select('id, unit_id, slug, position, title, intro_md, is_level_exam')
      .eq('slug', slug)
      .maybeSingle(),
  ]);

  const lesson = lessonRes.data;
  if (!lesson) {
    notFound();
  }

  // Fetch unit, level, and ordered sibling lessons in parallel
  const [unitRes, allUnitsRes, allLessonsRes] = await Promise.all([
    supabase
      .from('units')
      .select('id, level_id, position, title')
      .eq('id', lesson.unit_id)
      .single(),
    supabase
      .from('units')
      .select('id, level_id, position')
      .order('position', { ascending: true }),
    supabase
      .from('lessons')
      .select('id, unit_id, slug, position, title')
      .order('position', { ascending: true }),
  ]);

  const unit = unitRes.data;
  if (!unit) {
    notFound();
  }

  const { data: level } = await supabase
    .from('levels')
    .select('id, code, passing_score')
    .eq('id', unit.level_id)
    .single();

  const levelCode = level?.code ?? 'A1';
  const passingScore = lesson.is_level_exam
    ? (level?.passing_score ?? 80)
    : 70;

  // Fetch exercises (dynamic RPC for level exam, ordered query for standard lessons) and grammar slugs
  const [exercisesRaw, grammarPointsRes] = await Promise.all([
    lesson.is_level_exam
      ? supabase.rpc('get_level_exam', {
          p_level_code: levelCode,
          p_limit: 24,
        })
      : supabase
          .from('exercises')
          .select(
            'id, position, type, prompt, content, answer, accepted_answers, explanation_md, grammar_point_id'
          )
          .eq('lesson_id', lesson.id)
          .order('position', { ascending: true }),
    supabase
      .from('grammar_points')
      .select('id, slug')
      .eq('level_id', unit.level_id),
  ]);

  const grammarSlugById = new Map<string, string>();
  for (const gp of grammarPointsRes.data ?? []) {
    grammarSlugById.set(gp.id, gp.slug);
  }

  const playableExercises: PlayableExercise[] = (exercisesRaw.data ?? []).map(
    (ex, index) => ({
      id: ex.id,
      position: lesson.is_level_exam ? index + 1 : ex.position,
      type: ex.type as ExerciseType,
      prompt: ex.prompt,
      content:
        ex.content && typeof ex.content === 'object'
          ? (ex.content as Record<string, unknown>)
          : {},
      answer: ex.answer,
      accepted_answers: ex.accepted_answers ?? [],
      explanation_md: ex.explanation_md,
      grammarPointId: ex.grammar_point_id ?? null,
      grammarSlug: ex.grammar_point_id
        ? (grammarSlugById.get(ex.grammar_point_id) ?? null)
        : null,
    })
  );

  // Determine the next sequential lesson within the same level
  const levelUnits = (allUnitsRes.data ?? []).filter(
    (u) => u.level_id === unit.level_id
  );
  const unitOrderMap = new Map(levelUnits.map((u) => [u.id, u.position]));
  const orderedLevelLessons = (allLessonsRes.data ?? [])
    .filter((ls) => unitOrderMap.has(ls.unit_id))
    .sort((a, b) => {
      const uDiff =
        (unitOrderMap.get(a.unit_id) ?? 0) -
        (unitOrderMap.get(b.unit_id) ?? 0);
      return uDiff !== 0 ? uDiff : a.position - b.position;
    });

  const currentFlatIdx = orderedLevelLessons.findIndex(
    (ls) => ls.id === lesson.id
  );
  const nextRaw =
    currentFlatIdx !== -1 ? orderedLevelLessons[currentFlatIdx + 1] : undefined;
  const nextLesson = nextRaw
    ? { id: nextRaw.id, slug: nextRaw.slug, title: nextRaw.title }
    : null;

  // Fetch user profile context if signed in
  const claims = claimsRes.data?.claims;
  const userId = typeof claims?.sub === 'string' ? claims.sub : null;
  let userContext: {
    userId: string;
    streakCount: number;
    longestStreak: number;
    lastActivityDate: string | null;
    timezone: string;
  } | null = null;

  if (userId) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('streak_count, longest_streak, last_activity_date, timezone')
      .eq('user_id', userId)
      .maybeSingle();

    userContext = {
      userId,
      streakCount: profile?.streak_count ?? 0,
      longestStreak: profile?.longest_streak ?? profile?.streak_count ?? 0,
      lastActivityDate: profile?.last_activity_date ?? null,
      timezone: profile?.timezone ?? 'America/Argentina/Buenos_Aires',
    };
  }

  return (
    <LessonPlayerClient
      levelCode={levelCode}
      lesson={{
        id: lesson.id,
        slug: lesson.slug,
        title: lesson.title,
        intro_md: lesson.intro_md,
        is_level_exam: lesson.is_level_exam,
        unitPosition: unit.position,
        lessonPosition: lesson.position,
      }}
      passingScore={passingScore}
      exercises={playableExercises}
      nextLesson={nextLesson}
      userContext={userContext}
    />
  );
}
