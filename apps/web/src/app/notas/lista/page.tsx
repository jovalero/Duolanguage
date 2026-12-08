import React from 'react';
import type { Metadata } from 'next';
import { AppNavigation } from '@/components/AppNavigation';
import { NotesListClient } from '@/components/NotesListClient';
import { loadNotesPageData } from '@/lib/notes-server';
import { notasEs } from '@/i18n/notas-es';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: notasEs.listPageTitle,
};

export default async function NotasListaPage() {
  const data = await loadNotesPageData();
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

      <main className="mx-auto max-w-3xl px-4 pt-5 pb-28 md:pb-14">
        <NotesListClient
          userId={data.userId}
          timeZone={data.timeZone}
          dayStartsAtHour={data.dayStartsAtHour}
          initialNotes={data.notes}
        />
      </main>
    </div>
  );
}
