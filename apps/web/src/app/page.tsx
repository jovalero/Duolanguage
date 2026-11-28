import React from 'react';
import type { GrammarExampleJson } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import {
  LearningPathClient,
  type InitialProgressMap,
  type PathGrammarItem,
  type PathUnitItem,
} from '@/components/LearningPathClient';

export default async function HomePage() {
  const supabase = await createClient();

  // Check authenticated claims in parallel with curriculum queries (zero waterfalls)
  const [
    claimsResult,
    levelResult,
    unitsResult,
    lessonsResult,
    grammarResult,
    lessonGrammarResult,
  ] = await Promise.all([
    supabase.auth.getClaims(),
    supabase
      .from('levels')
      .select('id, code, title, can_do, passing_score')
      .eq('code', 'A1')
      .single(),
    supabase
      .from('units')
      .select('id, slug, position, title, description')
      .order('position', { ascending: true }),
    supabase
      .from('lessons')
      .select('id, unit_id, slug, position, title, intro_md, is_level_exam')
      .order('position', { ascending: true }),
    supabase
      .from('grammar_points')
      .select('id, slug, title, explanation_md, examples'),
    supabase.from('lesson_grammar').select('lesson_id, grammar_point_id'),
  ]);

  const claims = claimsResult.data?.claims;
  const userId = typeof claims?.sub === 'string' ? claims.sub : null;
  const userEmail = typeof claims?.email === 'string' ? claims.email : null;

  let initialStreak = 0;
  const initialProgress: InitialProgressMap = {};

  if (userId) {
    const [profileRes, progressRes] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('streak_count')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('user_lesson_progress')
        .select('lesson_id, status, score')
        .eq('user_id', userId),
    ]);

    initialStreak = profileRes.data?.streak_count ?? 0;
    for (const row of progressRes.data ?? []) {
      if (row.status === 'unlocked' || row.status === 'completed') {
        initialProgress[row.lesson_id] = {
          status: row.status,
          score: row.score,
        };
      }
    }
  }

  const level = levelResult.data;
  const grammarById = new Map<string, PathGrammarItem>();
  for (const gp of grammarResult.data ?? []) {
    grammarById.set(gp.id, {
      id: gp.id,
      slug: gp.slug,
      title: gp.title,
      explanation_md: gp.explanation_md,
      examples: Array.isArray(gp.examples)
        ? (gp.examples as unknown as GrammarExampleJson[])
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
  });

  const canDo = Array.isArray(level?.can_do)
    ? (level.can_do as string[])
    : [];

  return (
    <LearningPathClient
      levelCode={level?.code ?? 'A1'}
      levelTitle={level?.title ?? 'Principiante (MCER A1)'}
      passingScore={level?.passing_score ?? 70}
      canDo={canDo}
      units={units}
      userEmail={userEmail}
      initialStreak={initialStreak}
      initialProgress={initialProgress}
    />
  );
}
