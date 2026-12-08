import React from 'react';
import type { Metadata } from 'next';
import { NotesPracticeClient } from '@/components/NotesPracticeClient';
import { loadNotesPageData } from '@/lib/notes-server';
import { notasEs } from '@/i18n/notas-es';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: notasEs.practicePageTitle,
};

export default async function NotasPracticarPage() {
  const data = await loadNotesPageData();

  return (
    <NotesPracticeClient
      userId={data.userId}
      timeZone={data.timeZone}
      dayStartsAtHour={data.dayStartsAtHour}
      initialNotes={data.notes}
    />
  );
}
