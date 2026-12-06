'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  computeMasteryState,
  type Database,
  type MasteryState,
} from '@duolanguage/shared';
import { emitGrammarUpdated, type StorageLike } from './attempt-queue';
import { computeNextStreak, getLocalIsoDate } from './streak';

export const GUEST_STORAGE_KEY = 'duolanguage:guest:v1';

export interface GuestLessonRecord {
  lessonId: string;
  lessonSlug: string;
  score: number;
  completedAt: string;
}

export interface GuestGrammarRecord {
  correct: number;
  incorrect: number;
  lastPracticed: string;
}

export interface GuestState {
  version: 1;
  streakCount: number;
  lastActivityDate: string | null;
  completedLessons: Record<string, GuestLessonRecord>;
  grammarMastery?: Record<string, GuestGrammarRecord>;
}

export interface ExistingGrammarMasteryRow {
  grammar_point_id: string;
  correct: number;
  incorrect: number;
  last_practiced: string | null;
}

export interface MergedGrammarMasteryUpsert {
  user_id: string;
  grammar_point_id: string;
  state: MasteryState;
  correct: number;
  incorrect: number;
  last_practiced: string;
}

const DEFAULT_STATE: GuestState = {
  version: 1,
  streakCount: 0,
  lastActivityDate: null,
  completedLessons: {},
  grammarMastery: {},
};

function getBrowserStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readGuestState(storage?: StorageLike | null): GuestState {
  const target = getBrowserStorage(storage);
  if (!target) return DEFAULT_STATE;
  try {
    const raw = target.getItem(GUEST_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<GuestState>;
    if (
      parsed?.version !== 1 ||
      typeof parsed.completedLessons !== 'object' ||
      parsed.completedLessons === null
    ) {
      return DEFAULT_STATE;
    }

    const cleanGrammar: Record<string, GuestGrammarRecord> = {};
    if (parsed.grammarMastery && typeof parsed.grammarMastery === 'object') {
      for (const [slug, val] of Object.entries(parsed.grammarMastery)) {
        if (
          val &&
          typeof val === 'object' &&
          typeof val.correct === 'number' &&
          typeof val.incorrect === 'number'
        ) {
          cleanGrammar[slug] = {
            correct: Math.max(0, Math.trunc(val.correct)),
            incorrect: Math.max(0, Math.trunc(val.incorrect)),
            lastPracticed:
              typeof val.lastPracticed === 'string'
                ? val.lastPracticed
                : new Date().toISOString(),
          };
        }
      }
    }

    return {
      version: 1,
      streakCount:
        typeof parsed.streakCount === 'number' ? parsed.streakCount : 0,
      lastActivityDate:
        typeof parsed.lastActivityDate === 'string'
          ? parsed.lastActivityDate
          : null,
      completedLessons: parsed.completedLessons,
      grammarMastery: cleanGrammar,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function recordGuestLessonCompletion(
  lessonId: string,
  lessonSlug: string,
  score: number,
  storage?: StorageLike | null
): GuestState {
  const target = getBrowserStorage(storage);
  const prev = readGuestState(target);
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
    grammarMastery: prev.grammarMastery ?? {},
  };

  if (target) {
    try {
      target.setItem(GUEST_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }

  return updated;
}

/**
 * Acumula aciertos y errores por slug de punto de gramática en modo invitado
 * sin alterar el progreso de lecciones ni la racha existentes.
 */
export function recordGuestGrammarAttempt(
  grammarSlug: string,
  isCorrect: boolean,
  options?: {
    storage?: StorageLike | null;
    nowIso?: string;
  }
): GuestState {
  const cleanSlug = grammarSlug.trim();
  const target = getBrowserStorage(options?.storage);
  const prev = readGuestState(target);
  if (!cleanSlug) return prev;

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const prevMap = prev.grammarMastery ?? {};
  const existing = prevMap[cleanSlug] ?? {
    correct: 0,
    incorrect: 0,
    lastPracticed: nowIso,
  };

  const updated: GuestState = {
    ...prev,
    version: 1,
    grammarMastery: {
      ...prevMap,
      [cleanSlug]: {
        correct: existing.correct + (isCorrect ? 1 : 0),
        incorrect: existing.incorrect + (isCorrect ? 0 : 1),
        lastPracticed: nowIso,
      },
    },
  };

  if (target) {
    try {
      target.setItem(GUEST_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }

  if (options?.storage === undefined) {
    emitGrammarUpdated();
  }

  return updated;
}

/**
 * Suma los contadores locales del invitado a las filas existentes de `user_grammar_mastery`
 * y recalcula `state` con `computeMasteryState`.
 */
export function buildMergedGrammarMasteryRows(params: {
  userId: string;
  guestGrammar: Record<string, GuestGrammarRecord>;
  grammarPointIdBySlug: ReadonlyMap<string, string>;
  existingRows: ReadonlyArray<ExistingGrammarMasteryRow>;
}): MergedGrammarMasteryUpsert[] {
  const existingByPointId = new Map<string, ExistingGrammarMasteryRow>();
  for (const row of params.existingRows) {
    existingByPointId.set(row.grammar_point_id, row);
  }

  const upserts: MergedGrammarMasteryUpsert[] = [];

  for (const [slug, guestRec] of Object.entries(params.guestGrammar)) {
    const pointId = params.grammarPointIdBySlug.get(slug);
    if (!pointId) continue;

    const guestCorrect = Math.max(0, Math.trunc(guestRec.correct));
    const guestIncorrect = Math.max(0, Math.trunc(guestRec.incorrect));
    if (guestCorrect + guestIncorrect === 0) continue;

    const existing = existingByPointId.get(pointId);
    const totalCorrect = Math.max(0, existing?.correct ?? 0) + guestCorrect;
    const totalIncorrect =
      Math.max(0, existing?.incorrect ?? 0) + guestIncorrect;
    const nextState = computeMasteryState(totalCorrect, totalIncorrect);

    const existingTs = existing?.last_practiced ?? null;
    const guestTs = guestRec.lastPracticed;
    const latestPracticed =
      existingTs && existingTs > guestTs ? existingTs : guestTs;

    upserts.push({
      user_id: params.userId,
      grammar_point_id: pointId,
      state: nextState,
      correct: totalCorrect,
      incorrect: totalIncorrect,
      last_practiced: latestPracticed,
    });
  }

  return upserts;
}

export async function syncGuestProgressToAccount(
  supabase: SupabaseClient<Database>,
  userId: string,
  storage?: StorageLike | null
): Promise<boolean> {
  const target = getBrowserStorage(storage);
  const guest = readGuestState(target);
  const lessonRecords = Object.values(guest.completedLessons);
  const grammarEntries = Object.entries(guest.grammarMastery ?? {}).filter(
    ([, rec]) => rec.correct + rec.incorrect > 0
  );

  if (lessonRecords.length === 0 && grammarEntries.length === 0) {
    return false;
  }

  if (lessonRecords.length > 0) {
    const { error: progressError } = await supabase
      .from('user_lesson_progress')
      .upsert(
        lessonRecords.map((r) => ({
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

      const { error: profileError } = await supabase
        .from('user_profiles')
        .upsert(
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
  }

  if (grammarEntries.length > 0) {
    const slugs = grammarEntries.map(([slug]) => slug);
    const { data: gpRows, error: gpError } = await supabase
      .from('grammar_points')
      .select('id, slug')
      .in('slug', slugs);

    if (gpError) {
      return false;
    }

    const idBySlug = new Map<string, string>();
    const pointIds: string[] = [];
    for (const gp of gpRows ?? []) {
      idBySlug.set(gp.slug, gp.id);
      pointIds.push(gp.id);
    }

    if (pointIds.length > 0) {
      const { data: existingMastery, error: fetchMasteryError } = await supabase
        .from('user_grammar_mastery')
        .select('grammar_point_id, correct, incorrect, last_practiced')
        .eq('user_id', userId)
        .in('grammar_point_id', pointIds);

      if (fetchMasteryError) {
        return false;
      }

      const upserts = buildMergedGrammarMasteryRows({
        userId,
        guestGrammar: guest.grammarMastery ?? {},
        grammarPointIdBySlug: idBySlug,
        existingRows: existingMastery ?? [],
      });

      if (upserts.length > 0) {
        const { error: upsertMasteryError } = await supabase
          .from('user_grammar_mastery')
          .upsert(upserts, { onConflict: 'user_id,grammar_point_id' });

        if (upsertMasteryError) {
          return false;
        }
      }
    }
  }

  if (target) {
    try {
      target.removeItem(GUEST_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  if (storage === undefined) {
    emitGrammarUpdated();
  }

  return true;
}
