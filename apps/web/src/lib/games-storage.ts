'use client';

import {
  aggregateGameStats,
  mergeGameHistories,
  type GameHistoryEntry,
  type GameId,
  type GameLevelCode,
  type GameOverallStats,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { submitAttemptNonBlocking } from '@/lib/attempt-queue';

export const GAME_HISTORY_STORAGE_KEY = 'duolanguage:games-history:v1';
export const GAME_ACTIVE_SESSION_PREFIX = 'duolanguage:game-active:v1:';
export const GAME_LEVEL_PREF_KEY = 'duolanguage:games-level:v1';

export interface ActiveGameCheckpoint<TRound = unknown> {
  version: 1;
  gameId: GameId;
  levelCode: GameLevelCode;
  scenarioSlug?: string | null;
  rounds: TRound[];
  currentIndex: number;
  correctCount: number;
  incorrectCount: number;
  currentCombo: number;
  maxCombo: number;
  elapsedSeconds: number;
  updatedAt: string;
}

export function readLocalGameHistory(): GameHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GAME_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed as GameHistoryEntry[];
  } catch {
    return [];
  }
}

export function writeLocalGameHistory(
  entries: ReadonlyArray<GameHistoryEntry>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GAME_HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 60))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readHydratedGameHistory(
  cloudHistory: ReadonlyArray<GameHistoryEntry>
): {
  history: GameHistoryEntry[];
  stats: GameOverallStats;
} {
  const local = readLocalGameHistory();
  const merged = mergeGameHistories(cloudHistory, local, 60);
  return {
    history: merged,
    stats: aggregateGameStats(merged),
  };
}

export function saveActiveGameCheckpoint<TRound>(
  checkpoint: ActiveGameCheckpoint<TRound>
): void {
  if (typeof window === 'undefined') return;
  const suffix = checkpoint.scenarioSlug
    ? `${checkpoint.gameId}:${checkpoint.levelCode}:${checkpoint.scenarioSlug}`
    : `${checkpoint.gameId}:${checkpoint.levelCode}`;
  try {
    window.localStorage.setItem(
      `${GAME_ACTIVE_SESSION_PREFIX}${suffix}`,
      JSON.stringify(checkpoint)
    );
  } catch {
    // Ignore
  }
}

export function readActiveGameCheckpoint<TRound>(
  gameId: GameId,
  levelCode: GameLevelCode,
  scenarioSlug?: string | null
): ActiveGameCheckpoint<TRound> | null {
  if (typeof window === 'undefined') return null;
  const suffix = scenarioSlug
    ? `${gameId}:${levelCode}:${scenarioSlug}`
    : `${gameId}:${levelCode}`;
  try {
    const raw = window.localStorage.getItem(
      `${GAME_ACTIVE_SESSION_PREFIX}${suffix}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveGameCheckpoint<TRound>;
    if (
      parsed?.version !== 1 ||
      parsed.gameId !== gameId ||
      parsed.levelCode !== levelCode ||
      !Array.isArray(parsed.rounds) ||
      parsed.rounds.length === 0 ||
      parsed.currentIndex >= parsed.rounds.length
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveGameCheckpoint(
  gameId: GameId,
  levelCode: GameLevelCode,
  scenarioSlug?: string | null
): void {
  if (typeof window === 'undefined') return;
  const suffix = scenarioSlug
    ? `${gameId}:${levelCode}:${scenarioSlug}`
    : `${gameId}:${levelCode}`;
  try {
    window.localStorage.removeItem(`${GAME_ACTIVE_SESSION_PREFIX}${suffix}`);
  } catch {
    // Ignore
  }
}

/**
 * Si una ronda proviene de un ejercicio real de `exercises`, registra también el intento
 * en `exercise_attempts` / `user_grammar_mastery` mediante la cola no bloqueante existente.
 */
export function recordGameRoundAttemptIfLinked(params: {
  userId: string | null;
  sourceExerciseId: string | null;
  answer: string;
  isCorrect: boolean;
  durationMs: number;
}): void {
  if (!params.userId || !params.sourceExerciseId) return;
  submitAttemptNonBlocking({
    exerciseId: params.sourceExerciseId,
    answer: params.answer,
    isCorrect: params.isCorrect,
    durationMs: params.durationMs,
  });
}

/**
 * Guarda la partida completada tanto en almacenamiento local como en la cuenta autenticada
 * de Supabase (`auth.users.user_metadata.games_history` + actualización de actividad diaria en `user_profiles`).
 */
export async function persistCompletedGameSession(params: {
  userId: string | null;
  entry: GameHistoryEntry;
  cloudHistory: ReadonlyArray<GameHistoryEntry>;
}): Promise<{ history: GameHistoryEntry[]; savedToCloud: boolean }> {
  const localPrev = readLocalGameHistory();
  const merged = mergeGameHistories(
    [params.entry],
    mergeGameHistories(params.cloudHistory, localPrev, 60),
    60
  );
  writeLocalGameHistory(merged);

  if (!params.userId) {
    return { history: merged, savedToCloud: false };
  }

  try {
    const supabase = createClient();
    const stats = aggregateGameStats(merged);
    const { error } = await supabase.auth.updateUser({
      data: {
        games_xp: stats.totalXp,
        games_history: merged.slice(0, 40),
      },
    });
    return { history: merged, savedToCloud: !error };
  } catch {
    return { history: merged, savedToCloud: false };
  }
}
