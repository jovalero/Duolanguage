import React from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { AppNavigation } from '@/components/AppNavigation';
import {
  FlashcardsClient,
  type FlashcardVocabItem,
  type InitialSrsRecord,
} from '@/components/FlashcardsClient';
import type { FsrsState } from '@/lib/flashcards';
import { es } from '@/i18n/es';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: es.flashcards.title,
};

function computeStudyDayStartUtcIso(dayStartsAtHour: number): string {
  const now = new Date();
  const start = new Date(now);
  start.setHours(dayStartsAtHour, 0, 0, 0);
  if (now.getTime() < start.getTime()) {
    start.setDate(start.getDate() - 1);
  }
  return start.toISOString();
}

export default async function FichasPage() {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const levelRes = await supabase
    .from('levels')
    .select('id, code')
    .eq('code', navData.levelCode)
    .maybeSingle();

  const levelId = levelRes.data?.id ?? null;

  const [unitsRes, vocabRes, profileRes, progressRes] = await Promise.all([
    levelId
      ? supabase
          .from('units')
          .select('id, position')
          .eq('level_id', levelId)
          .order('position', { ascending: true })
      : Promise.resolve({ data: [] }),
    levelId
      ? supabase
          .from('vocab_items')
          .select(
            'id, lemma, translation, pos_type, example_en, example_es, audio_asset_id'
          )
          .eq('level_id', levelId)
      : Promise.resolve({ data: [] }),
    user
      ? supabase
          .from('user_profiles')
          .select(
            'new_cards_per_day, max_reviews_per_day, day_starts_at, autoplay_audio, show_example_front, mix_new_with_reviews'
          )
          .eq('user_id', user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase
          .from('user_lesson_progress')
          .select('lesson_id, status')
          .eq('user_id', user.id)
      : Promise.resolve({ data: [] }),
  ]);

  const units = unitsRes.data ?? [];
  const unitOrder = new Map(units.map((u) => [u.id, u.position]));
  const unitIds = units.map((u) => u.id);

  const lessonsRes =
    unitIds.length > 0
      ? await supabase
          .from('lessons')
          .select('id, unit_id, position, is_level_exam')
          .in('unit_id', unitIds)
      : { data: [] };

  const orderedLessons = (lessonsRes.data ?? [])
    .filter((l) => !l.is_level_exam)
    .sort((a, b) => {
      const uDiff =
        (unitOrder.get(a.unit_id) ?? 999) - (unitOrder.get(b.unit_id) ?? 999);
      return uDiff !== 0 ? uDiff : a.position - b.position;
    });

  const starterLessonId = orderedLessons[0]?.id ?? null;
  const lessonOrderRank = new Map(
    orderedLessons.map((l, index) => [l.id, index])
  );
  const allOrderedLessonIds = orderedLessons.map((l) => l.id);

  const lessonVocabRes =
    allOrderedLessonIds.length > 0
      ? await supabase
          .from('lesson_vocab')
          .select('lesson_id, vocab_item_id')
          .in('lesson_id', allOrderedLessonIds)
      : { data: [] };

  const lessonsByVocabId = new Map<string, string[]>();
  for (const row of lessonVocabRes.data ?? []) {
    const arr = lessonsByVocabId.get(row.vocab_item_id) ?? [];
    arr.push(row.lesson_id);
    lessonsByVocabId.set(row.vocab_item_id, arr);
  }

  const vocabCatalog: FlashcardVocabItem[] = (vocabRes.data ?? [])
    .map((v) => {
      const linkedLessons = lessonsByVocabId.get(v.id) ?? [];
      return {
        id: v.id,
        lemma: v.lemma,
        translation: v.translation,
        pos_type: v.pos_type,
        example_en: v.example_en,
        example_es: v.example_es,
        audio_asset_id: v.audio_asset_id,
        lessonIds: linkedLessons,
        isStarterLesson: starterLessonId
          ? linkedLessons.includes(starterLessonId)
          : false,
      };
    })
    .sort((a, b) => {
      const minA = Math.min(
        ...a.lessonIds.map((id) => lessonOrderRank.get(id) ?? 9999),
        9999
      );
      const minB = Math.min(
        ...b.lessonIds.map((id) => lessonOrderRank.get(id) ?? 9999),
        9999
      );
      return minA !== minB ? minA - minB : a.lemma.localeCompare(b.lemma);
    });

  const completedLessonIds = (progressRes.data ?? [])
    .filter((r) => r.status === 'completed')
    .map((r) => r.lesson_id);

  const completedSet = new Set(completedLessonIds);
  const initialSrsMap: Record<string, InitialSrsRecord> = {};
  let initialNewStudiedToday = 0;
  let initialReviewsDoneToday = 0;

  const dayStartsAt = profileRes.data?.day_starts_at ?? 4;
  const studyDayCutoffIso = computeStudyDayStartUtcIso(dayStartsAt);

  if (user) {
    // Backfill SRS rows for any already-completed lessons if missing
    if (completedSet.size > 0) {
      const unlockedVocabIds = vocabCatalog
        .filter((v) => v.lessonIds.some((lid) => completedSet.has(lid)))
        .map((v) => v.id);

      if (unlockedVocabIds.length > 0) {
        await supabase.from('user_vocab_srs').upsert(
          unlockedVocabIds.map((vocabId) => ({
            user_id: user.id,
            vocab_item_id: vocabId,
            kind: 'reverse' as const,
          })),
          { onConflict: 'user_id,vocab_item_id', ignoreDuplicates: true }
        );
      }
    }

    const [srsRes, logsTodayRes] = await Promise.all([
      supabase
        .from('user_vocab_srs')
        .select(
          'vocab_item_id, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review, suspended, buried_until'
        )
        .eq('user_id', user.id),
      supabase
        .from('review_logs')
        .select('state_before')
        .eq('user_id', user.id)
        .gte('reviewed_at', studyDayCutoffIso),
    ]);

    for (const row of srsRes.data ?? []) {
      initialSrsMap[row.vocab_item_id] = {
        vocab_item_id: row.vocab_item_id,
        due: row.due,
        stability: row.stability,
        difficulty: row.difficulty,
        elapsed_days: row.elapsed_days,
        scheduled_days: row.scheduled_days,
        learning_steps: row.learning_steps,
        reps: row.reps,
        lapses: row.lapses,
        state: (row.state >= 0 && row.state <= 3 ? row.state : 0) as FsrsState,
        last_review: row.last_review,
        suspended: row.suspended,
        buried_until: row.buried_until,
      };
    }

    for (const log of logsTodayRes.data ?? []) {
      if (log.state_before === 0 || log.state_before === null) {
        initialNewStudiedToday += 1;
      } else {
        initialReviewsDoneToday += 1;
      }
    }
  }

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

      <main className="mx-auto max-w-2xl px-4 pt-6 pb-28 md:pb-16">
        <FlashcardsClient
          userId={user?.id ?? null}
          levelCode={navData.levelCode}
          vocabCatalog={vocabCatalog}
          completedLessonIds={completedLessonIds}
          initialSrsMap={initialSrsMap}
          newCardsPerDay={profileRes.data?.new_cards_per_day ?? 15}
          maxReviewsPerDay={profileRes.data?.max_reviews_per_day ?? 200}
          autoplayAudio={profileRes.data?.autoplay_audio ?? true}
          showExampleFront={profileRes.data?.show_example_front ?? false}
          mixNewWithReviews={profileRes.data?.mix_new_with_reviews ?? false}
          initialNewStudiedToday={initialNewStudiedToday}
          initialReviewsDoneToday={initialReviewsDoneToday}
        />
      </main>
    </div>
  );
}
