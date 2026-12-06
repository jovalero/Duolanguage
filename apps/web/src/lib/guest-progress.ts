'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@duolanguage/shared';
import { computeNextStreak, getLocalIsoDate } from './streak';

const STORAGE_KEY = 'duolanguage:guest:v1';

export interface GuestLessonRecord {
  lessonId: string;
  lessonSlug: string;
  score: number;
  completedAt: string;
}

export interface GuestState {
  version: 1;
  streakCount: number;
  lastActivityDate: string | null;
  completedLessons: Record<string, GuestLessonRecord>;
}

const DEFAULT_STATE: GuestState = {
  version: 1,
  streakCount: 0,
  lastActivityDate: null,
  completedLessons: {},
};

export function readGuestState(): GuestState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as GuestState;
    if (parsed?.version !== 1 || typeof parsed.completedLessons !== 'object') {
      return DEFAULT_STATE;
    }
    return parsed;
  } catch {
    return DEFAULT_STATE;
  }
}

export function recordGuestLessonCompletion(
  lessonId: string,
  lessonSlug: string,
  score: number
): GuestState {
  const prev = readGuestState();
  const today = getLocalIsoDate();
  const nextStreak = computeNextStreak(
    prev.streakCount,
    prev.lastActivityDate,
    today
  );

  const existing = prev.completedLessons[lessonId];
  const bestScore = existing ? Math.max(existing.score, score) : score;

  const updated: GuestState = {
    version: 1,
    streakCount: nextStreak.streakCount,
    lastActivityDate: nextStreak.lastActivityDate,
    completedLessons: {
      ...prev.completedLessons,
      [lessonId]: {
        lessonId,
        lessonSlug,
        score: bestScore,
        completedAt: new Date().toISOString(),
      },
    },
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }

  return updated;
}

export async function syncGuestProgressToAccount(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<boolean> {
  const guest = readGuestState();
  const records = Object.values(guest.completedLessons);
  if (records.length === 0) return false;

  const { error: progressError } = await supabase
    .from('user_lesson_progress')
    .upsert(
      records.map((r) => ({
        user_id: userId,
        lesson_id: r.lessonId,
        status: 'completed',
        score: r.score,
        completed_at: r.completedAt,
      })),
      { onConflict: 'user_id,lesson_id' }
    );

  if (progressError) {
    return false;
  }

  if (guest.streakCount > 0 && guest.lastActivityDate) {
    const { data: existingProfile } = await supabase
      .from('user_profiles')
      .select('streak_count, longest_streak')
      .eq('user_id', userId)
      .maybeSingle();

    const nextStreak = Math.max(
      existingProfile?.streak_count ?? 0,
      guest.streakCount
    );
    const nextLongest = Math.max(
      existingProfile?.longest_streak ?? 0,
      nextStreak
    );

    const { error: profileError } = await supabase.from('user_profiles').upsert(
      {
        user_id: userId,
        streak_count: nextStreak,
        longest_streak: nextLongest,
        last_activity_date: guest.lastActivityDate,
      },
      { onConflict: 'user_id' }
    );

    if (profileError) {
      return false;
    }
  }

  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }

  return true;
}
