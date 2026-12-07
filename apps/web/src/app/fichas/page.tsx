import React from 'react';
import type { Metadata } from 'next';
import { AppNavigation } from '@/components/AppNavigation';
import { FlashcardsSummaryClient } from '@/components/FlashcardsSummaryClient';
import { loadFlashcardsPageData } from '@/lib/flashcards-server';
import { fichasEs } from '@/i18n/fichas-es';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: fichasEs.pageTitle,
};

export default async function FichasPage() {
  const data = await loadFlashcardsPageData();
  const { navData } = data;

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

      <main className="mx-auto max-w-2xl px-4 pt-3 pb-24 sm:pt-5 md:pb-14">
        <FlashcardsSummaryClient
          userId={data.userId}
          studyDayKey={data.studyDayKey}
          units={data.units}
          vocabCatalog={data.vocabCatalog}
          completedLessonIds={data.completedLessonIds}
          initialSrsMap={data.initialSrsMap}
          newCardsPerDay={data.newCardsPerDay}
          maxReviewsPerDay={data.maxReviewsPerDay}
          autoplayAudio={data.autoplayAudio}
          showExampleFront={data.showExampleFront}
          mixNewWithReviews={data.mixNewWithReviews}
          initialNewStudiedToday={data.initialNewStudiedToday}
          initialReviewsDoneToday={data.initialReviewsDoneToday}
        />
      </main>
    </div>
  );
}
