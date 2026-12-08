import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData, type NavHeaderData } from '@/lib/nav-server';
import type { WordNoteRecord } from '@duolanguage/shared';

export interface LoadedNotesContext {
  navData: NavHeaderData;
  userId: string | null;
  timeZone: string;
  dayStartsAtHour: number;
  notes: WordNoteRecord[];
}

export async function loadNotesPageData(): Promise<LoadedNotesContext> {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      navData,
      userId: null,
      timeZone: navData.timeZone,
      dayStartsAtHour: 4,
      notes: [],
    };
  }

  const [profileRes, notesRes] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('timezone, day_starts_at')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('user_word_notes')
      .select(
        'id, user_id, word, translation, example, word_norm, times_correct, times_wrong, streak_correct, last_practiced_at, created_at, updated_at'
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
  ]);

  return {
    navData,
    userId: user.id,
    timeZone: profileRes.data?.timezone ?? navData.timeZone,
    dayStartsAtHour: profileRes.data?.day_starts_at ?? 4,
    notes: (notesRes.data ?? []) as WordNoteRecord[],
  };
}
