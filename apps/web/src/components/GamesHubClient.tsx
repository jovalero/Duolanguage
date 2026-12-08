'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Gamepad2,
  Grid2x2Check,
  Headphones,
  History,
  Layers,
  MessageSquare,
  Sparkles,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  GAME_IDS,
  GAME_LEVEL_CODES,
  aggregateGameStats,
  getLevelDifficultyTier,
  type ConversationScenarioSlug,
  type GameHistoryEntry,
  type GameId,
  type GameLevelCode,
  type GameOverallStats,
} from '@duolanguage/shared';
import {
  GAME_LEVEL_PREF_KEY,
  readHydratedGameHistory,
} from '@/lib/games-storage';
import { juegosEs } from '@/i18n/juegos-es';

const GAME_CARD_ICONS: Record<GameId, LucideIcon> = {
  'sentence-builder': Layers,
  'listening-challenge': Headphones,
  'word-match': Grid2x2Check,
  'real-life-conversations': MessageSquare,
};

function formatPlayedDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

export interface GamesHubClientProps {
  profileLevelCode: GameLevelCode;
  activeLevelCode: GameLevelCode;
  cloudHistory: ReadonlyArray<GameHistoryEntry>;
  /**
   * Optional level change callback (handy for tests; defaults to updating `?nivel=` via `window.history.replaceState` + Next router if mounted).
   */
  onLevelChange?: (level: GameLevelCode) => void;
}

export function GamesHubClient({
  profileLevelCode,
  activeLevelCode,
  cloudHistory,
  onLevelChange,
}: GamesHubClientProps) {
  const [selectedLevel, setSelectedLevel] =
    useState<GameLevelCode>(activeLevelCode);
  const [history, setHistory] = useState<GameHistoryEntry[]>(() => [
    ...cloudHistory,
  ]);
  const [stats, setStats] = useState<GameOverallStats>(() =>
    aggregateGameStats(cloudHistory)
  );

  useEffect(() => {
    setSelectedLevel(activeLevelCode);
  }, [activeLevelCode]);

  useEffect(() => {
    const hydrated = readHydratedGameHistory(cloudHistory);
    setHistory(hydrated.history);
    setStats(hydrated.stats);
  }, [cloudHistory]);

  const handleSelectLevel = (nextLevel: GameLevelCode) => {
    setSelectedLevel(nextLevel);
    try {
      window.localStorage.setItem(GAME_LEVEL_PREF_KEY, nextLevel);
      window.history.replaceState(null, '', `/juegos?nivel=${nextLevel}`);
    } catch {
      // Ignore storage errors
    }
    onLevelChange?.(nextLevel);
  };

  const tier = getLevelDifficultyTier(selectedLevel);
  const tierBadgeText = juegosEs.difficultyBadges[tier];

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-6 sm:pb-12 sm:pt-8">
      {/* Encabezado y selector de nivel CEFR A1-C2 */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
                <Gamepad2 aria-hidden="true" className="h-3.5 w-3.5" />
                {juegosEs.profileLevelBadge(profileLevelCode)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-600">
                <Sparkles
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-emerald-600"
                />
                {tierBadgeText}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {juegosEs.pageTitle}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {juegosEs.pageSubtitle}
            </p>
          </div>

          {/* Selector de nivel A1..C2 */}
          <div className="shrink-0">
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
              {juegosEs.levelSelectorLabel}
            </span>
            <div
              role="group"
              aria-label={juegosEs.levelSelectorAria}
              className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1.5"
            >
              {GAME_LEVEL_CODES.map((code) => {
                const isActive = selectedLevel === code;
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectLevel(code)}
                    className={`min-h-11 min-w-11 rounded-xl px-3 py-2 text-xs font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:text-sm ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white hover:text-slate-900'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Barra de estadísticas compartidas */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 sm:p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <Zap aria-hidden="true" className="h-3.5 w-3.5" />
              {juegosEs.stats.totalXp}
            </span>
            <p className="mt-1 text-xl font-extrabold text-emerald-900 sm:text-2xl">
              {stats.totalXp} XP
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Trophy
                aria-hidden="true"
                className="h-3.5 w-3.5 text-amber-500"
              />
              {juegosEs.stats.matchesPlayed}
            </span>
            <p className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {stats.totalMatches}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Target
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              {juegosEs.stats.avgAccuracy}
            </span>
            <p className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {stats.totalMatches > 0 ? `${stats.averageAccuracyPct}%` : '—'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <CheckCircle2
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              {juegosEs.stats.correctAnswers}
            </span>
            <p className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {stats.totalCorrect}
            </p>
          </div>
        </div>
      </section>

      {/* Cuadrícula de selección de los 4 juegos */}
      <section aria-label="Selección de juegos" className="mt-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {GAME_IDS.map((gameId) => {
            const cardCopy = juegosEs.cards[gameId];
            const Icon = GAME_CARD_ICONS[gameId];
            const bestXp = stats.bestXpByGame[gameId];
            const playedCount = stats.matchesByGame[gameId] ?? 0;

            return (
              <article
                key={gameId}
                className="group flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition duration-200 hover:border-emerald-500/60 hover:shadow-md sm:p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 transition group-hover:bg-emerald-600 group-hover:text-white">
                      <Icon aria-hidden="true" className="h-6 w-6" />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
                        Nivel {selectedLevel}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600">
                        {cardCopy.difficultyLabel}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      {cardCopy.tag}
                    </span>
                    <h2 className="mt-0.5 text-xl font-extrabold text-slate-900">
                      {cardCopy.title}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {cardCopy.description}
                    </p>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
                    <span>{juegosEs.playedCountBadge(playedCount)}</span>
                    {bestXp ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <Zap aria-hidden="true" className="h-3.5 w-3.5" />
                        {juegosEs.bestXpBadge(bestXp)}
                      </span>
                    ) : (
                      <span>5–10 ejercicios</span>
                    )}
                  </div>

                  <Link
                    href={`/juegos/${gameId}?nivel=${selectedLevel}`}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.99]"
                  >
                    <span>{cardCopy.cta}</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Historial de partidas */}
      <section
        aria-labelledby="games-history-heading"
        className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7"
      >
        <div className="flex items-center gap-2.5">
          <History aria-hidden="true" className="h-5 w-5 text-emerald-600" />
          <h2
            id="games-history-heading"
            className="text-lg font-extrabold text-slate-900 sm:text-xl"
          >
            {juegosEs.history.heading}
          </h2>
        </div>

        {history.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm font-medium text-slate-500">
            {juegosEs.history.empty}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {history.slice(0, 12).map((entry) => {
              const cardInfo = juegosEs.cards[entry.gameId];
              const Icon = GAME_CARD_ICONS[entry.gameId] ?? Gamepad2;
              const scenarioLabel =
                entry.scenarioId &&
                entry.scenarioId in juegosEs.conversations.scenarios
                  ? juegosEs.conversations.scenarios[
                      entry.scenarioId as ConversationScenarioSlug
                    ]
                  : null;

              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <Icon aria-hidden="true" className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-700">
                          {entry.levelCode}
                        </span>
                        <span className="truncate text-sm font-extrabold text-slate-900">
                          {cardInfo?.title ?? entry.gameId}
                        </span>
                        {scenarioLabel ? (
                          <span className="text-xs font-semibold text-slate-500">
                            · {scenarioLabel}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                        <span>
                          {juegosEs.history.correctShort(
                            entry.correctCount,
                            entry.incorrectCount
                          )}
                        </span>
                        <span>·</span>
                        <span>
                          {juegosEs.history.accuracyShort(entry.accuracyPct)}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock aria-hidden="true" className="h-3 w-3" />
                          {juegosEs.history.durationShort(
                            entry.durationSeconds
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="rounded-xl bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800 sm:text-sm">
                      +{entry.xpEarned} XP
                    </span>
                    <span className="hidden text-xs font-medium text-slate-400 sm:inline">
                      {formatPlayedDate(entry.playedAt)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
