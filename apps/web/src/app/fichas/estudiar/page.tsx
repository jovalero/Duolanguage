import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { FlashcardsStudyClient } from '@/components/FlashcardsStudyClient';
import { loadFlashcardsPageData } from '@/lib/flashcards-server';
import { fichasEs } from '@/i18n/fichas-es';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: fichasEs.studyPageTitle,
};

export default async function FichasEstudiarPage() {
  const data = await loadFlashcardsPageData();

  return (
    <Suspense fallback={null}>
      <FlashcardsStudyClient
        userId={data.userId}
        studyDayKey={data.studyDayKey}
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
    </Suspense>
  );
}
