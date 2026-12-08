'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  Coffee,
  Dumbbell,
  Flame,
  Globe,
  Heart,
  Home,
  Music,
  Plane,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Utensils,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  buildWordMatchSession,
  computeGameSessionScore,
  createSeededRng,
  type ComputedGameScore,
  type GameHistoryEntry,
  type GameLevelCode,
  type RawDbGameExercise,
  type RawDbGameVocab,
  type VisualIconKey,
  type WordMatchPairItem,
  type WordMatchRound,
} from '@duolanguage/shared';
import { playEnglishAudio, stopAudio, warmUpSpeechVoices } from '@/lib/audio';
import {
  clearActiveGameCheckpoint,
  persistCompletedGameSession,
  readActiveGameCheckpoint,
  recordGameRoundAttemptIfLinked,
  saveActiveGameCheckpoint,
} from '@/lib/games-storage';
import { juegosEs } from '@/i18n/juegos-es';
import { GameResultsView, GameTopHud } from './GameShell';

const VISUAL_ICONS: Record<VisualIconKey, LucideIcon> = {
  plane: Plane,
  coffee: Coffee,
  home: Home,
  book: BookOpen,
  heart: Heart,
  clock: Clock,
  sun: Sun,
  music: Music,
  shopping: ShoppingBag,
  dumbbell: Dumbbell,
  utensils: Utensils,
  briefcase: Briefcase,
  camera: Camera,
  globe: Globe,
  car: Car,
  phone: Smartphone,
};

function shuffleItems<T>(list: ReadonlyArray<T>): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export interface WordMatchGameProps {
  levelCode: GameLevelCode;
  userId: string | null;
  cloudHistory: ReadonlyArray<GameHistoryEntry>;
  dbExercises: ReadonlyArray<RawDbGameExercise>;
  dbVocab: ReadonlyArray<RawDbGameVocab>;
}

export function WordMatchGame({
  levelCode,
  userId,
  cloudHistory,
  dbExercises,
  dbVocab,
}: WordMatchGameProps) {
  const [rounds, setRounds] = useState<WordMatchRound[]>(() =>
    buildWordMatchSession({
      levelCode,
      dbExercises,
      dbVocab,
      rng: createSeededRng(`wm-${levelCode}-${dbExercises.length}-${dbVocab.length}`),
    })
  );
  const [currentIndex, setCurrentIndex] = useState(0);

  const [leftOrder, setLeftOrder] = useState<WordMatchPairItem[]>([]);
  const [rightOrder, setRightOrder] = useState<WordMatchPairItem[]>([]);

  const [selectedLeftPairId, setSelectedLeftPairId] = useState<string | null>(
    null
  );
  const [selectedRightPairId, setSelectedRightPairId] = useState<string | null>(
    null
  );
  const [matchedPairIds, setMatchedPairIds] = useState<Set<string>>(
    () => new Set()
  );
  const [recentMatchId, setRecentMatchId] = useState<string | null>(null);
  const [mismatchPair, setMismatchPair] = useState<{
    leftId: string;
    rightId: string;
  } | null>(null);
  const [boardMistakes, setBoardMistakes] = useState(0);

  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [currentCombo, setCurrentCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [scorePoints, setScorePoints] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resumedNotice, setResumedNotice] = useState(false);

  const [finishedScore, setFinishedScore] =
    useState<ComputedGameScore | null>(null);
  const [savedToCloud, setSavedToCloud] = useState(false);

  const boardStartRef = useRef<number>(Date.now());
  const hydratedRef = useRef(false);

  useEffect(() => {
    warmUpSpeechVoices();
    return () => {
      stopAudio();
    };
  }, []);

  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const saved = readActiveGameCheckpoint<WordMatchRound>(
      'word-match',
      levelCode
    );
    if (saved) {
      setRounds(saved.rounds);
      setCurrentIndex(saved.currentIndex);
      setCorrectCount(saved.correctCount);
      setIncorrectCount(saved.incorrectCount);
      setCurrentCombo(saved.currentCombo);
      setMaxCombo(saved.maxCombo);
      setElapsedSeconds(saved.elapsedSeconds);
      setScorePoints(saved.correctCount * 100);
      setResumedNotice(true);
    } else {
      setRounds(buildWordMatchSession({ levelCode, dbExercises, dbVocab }));
    }
  }, [levelCode, dbExercises, dbVocab]);

  const currentRound = rounds[currentIndex];

  // Preparar columnas mezcladas para cada tablero
  useEffect(() => {
    if (!currentRound) return;
    setLeftOrder(shuffleItems(currentRound.pairs));
    setRightOrder(shuffleItems(currentRound.pairs));
    setMatchedPairIds(new Set());
    setSelectedLeftPairId(null);
    setSelectedRightPairId(null);
    setMismatchPair(null);
    setRecentMatchId(null);
    setBoardMistakes(0);
    boardStartRef.current = Date.now();
  }, [currentRound]);

  // Cronómetro activo
  useEffect(() => {
    if (finishedScore) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finishedScore]);

  // Guardar checkpoint
  useEffect(() => {
    if (!hydratedRef.current || finishedScore || rounds.length === 0) return;
    saveActiveGameCheckpoint({
      version: 1,
      gameId: 'word-match',
      levelCode,
      rounds,
      currentIndex,
      correctCount,
      incorrectCount,
      currentCombo,
      maxCombo,
      elapsedSeconds,
      updatedAt: new Date().toISOString(),
    });
  }, [
    levelCode,
    rounds,
    currentIndex,
    correctCount,
    incorrectCount,
    currentCombo,
    maxCombo,
    elapsedSeconds,
    finishedScore,
  ]);

  const totalPairsAcrossRounds = useMemo(
    () => rounds.reduce((acc, r) => acc + r.pairs.length, 0),
    [rounds]
  );

  const liveScore = useMemo(
    () =>
      computeGameSessionScore({
        gameId: 'word-match',
        levelCode,
        correctCount,
        incorrectCount,
        totalRounds: Math.max(1, correctCount + incorrectCount),
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo,
      }),
    [levelCode, correctCount, incorrectCount, elapsedSeconds, maxCombo]
  );

  const evaluateSelection = useCallback(
    (leftId: string, rightId: string) => {
      if (!currentRound) return;
      setResumedNotice(false);

      if (leftId === rightId) {
        const pair = currentRound.pairs.find((p) => p.pairId === leftId);
        if (pair) {
          playEnglishAudio({ text: pair.leftText });
        }

        const nextCombo = currentCombo + 1;
        setCurrentCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        setScorePoints((pts) => pts + 40 + Math.min(40, (nextCombo - 1) * 10));
        setRecentMatchId(leftId);
        setSelectedLeftPairId(null);
        setSelectedRightPairId(null);

        setMatchedPairIds((prev) => {
          const next = new Set(prev);
          next.add(leftId);
          if (next.size === currentRound.pairs.length) {
            // Tablero completado
            if (boardMistakes === 0) {
              setCorrectCount((c) => c + 1);
            } else {
              setCorrectCount((c) => c + 1);
            }
            recordGameRoundAttemptIfLinked({
              userId,
              sourceExerciseId: currentRound.sourceExerciseId,
              answer: 'matched',
              isCorrect: boardMistakes === 0,
              durationMs: Math.max(500, Date.now() - boardStartRef.current),
            });
          }
          return next;
        });

        window.setTimeout(() => {
          setRecentMatchId((curr) => (curr === leftId ? null : curr));
        }, 650);
      } else {
        setMismatchPair({ leftId, rightId });
        setBoardMistakes((m) => m + 1);
        setIncorrectCount((w) => w + 1);
        setCurrentCombo(0);
        setScorePoints((pts) => Math.max(0, pts - 10));

        window.setTimeout(() => {
          setMismatchPair(null);
          setSelectedLeftPairId(null);
          setSelectedRightPairId(null);
        }, 550);
      }
    },
    [currentRound, currentCombo, boardMistakes, userId]
  );

  const handleSelectLeft = (pairId: string) => {
    if (matchedPairIds.has(pairId) || mismatchPair) return;
    const nextLeft = selectedLeftPairId === pairId ? null : pairId;
    setSelectedLeftPairId(nextLeft);
    if (nextLeft && selectedRightPairId) {
      evaluateSelection(nextLeft, selectedRightPairId);
    }
  };

  const handleSelectRight = (pairId: string) => {
    if (matchedPairIds.has(pairId) || mismatchPair) return;
    const nextRight = selectedRightPairId === pairId ? null : pairId;
    setSelectedRightPairId(nextRight);
    if (selectedLeftPairId && nextRight) {
      evaluateSelection(selectedLeftPairId, nextRight);
    }
  };

  const handleFinishSession = useCallback(async () => {
    const finalScore = computeGameSessionScore({
      gameId: 'word-match',
      levelCode,
      correctCount,
      incorrectCount,
      totalRounds: rounds.length,
      durationSeconds: Math.max(1, elapsedSeconds),
      maxCombo,
    });
    const combinedScore: ComputedGameScore = {
      ...finalScore,
      scorePoints: Math.max(finalScore.scorePoints, scorePoints),
    };

    clearActiveGameCheckpoint('word-match', levelCode);
    setFinishedScore(combinedScore);

    const entry: GameHistoryEntry = {
      id: `wm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      gameId: 'word-match',
      levelCode,
      xpEarned: combinedScore.xpEarned,
      scorePoints: combinedScore.scorePoints,
      correctCount,
      incorrectCount,
      totalRounds: rounds.length,
      accuracyPct: combinedScore.accuracyPct,
      durationSeconds: Math.max(1, elapsedSeconds),
      playedAt: new Date().toISOString(),
    };

    const persisted = await persistCompletedGameSession({
      userId,
      entry,
      cloudHistory,
    });
    setSavedToCloud(persisted.savedToCloud);
  }, [
    levelCode,
    correctCount,
    incorrectCount,
    rounds.length,
    elapsedSeconds,
    maxCombo,
    scorePoints,
    userId,
    cloudHistory,
  ]);

  const handleNextBoard = () => {
    stopAudio();
    if (currentIndex + 1 >= rounds.length) {
      void handleFinishSession();
      return;
    }
    setCurrentIndex((idx) => idx + 1);
  };

  const handleRestart = () => {
    stopAudio();
    clearActiveGameCheckpoint('word-match', levelCode);
    setRounds(buildWordMatchSession({ levelCode, dbExercises, dbVocab }));
    setCurrentIndex(0);
    setCorrectCount(0);
    setIncorrectCount(0);
    setCurrentCombo(0);
    setMaxCombo(0);
    setScorePoints(0);
    setElapsedSeconds(0);
    setResumedNotice(false);
    setFinishedScore(null);
  };

  if (finishedScore) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <GameResultsView
          gameTitle={juegosEs.cards['word-match'].title}
          levelCode={levelCode}
          score={finishedScore}
          correctCount={correctCount}
          incorrectCount={incorrectCount}
          durationSeconds={elapsedSeconds}
          savedToCloud={savedToCloud}
          isAuthenticated={Boolean(userId)}
          lobbyHref={`/juegos?nivel=${levelCode}`}
          onPlayAgain={handleRestart}
        />
      </div>
    );
  }

  if (!currentRound) {
    return null;
  }

  const isBoardCleared = matchedPairIds.size === currentRound.pairs.length;

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <GameTopHud
        gameTitle={juegosEs.cards['word-match'].title}
        levelCode={levelCode}
        currentRound={currentIndex + 1}
        totalRounds={rounds.length}
        liveXp={correctCount > 0 ? liveScore.xpEarned : 0}
        correctCount={correctCount}
        incorrectCount={incorrectCount}
        elapsedSeconds={elapsedSeconds}
        showStopwatch
        resumedFromCheckpoint={resumedNotice}
        exitHref={`/juegos?nivel=${levelCode}`}
        onRestart={handleRestart}
      />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          {/* Barra superior del tablero: categoría, puntuación y racha */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
              {juegosEs.wordMatch.categories[currentRound.category]}
            </span>

            <div className="flex items-center gap-2">
              {currentCombo >= 2 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900 transition-transform">
                  <Flame aria-hidden="true" className="h-3.5 w-3.5 text-amber-600" />
                  {juegosEs.wordMatch.comboBadge(currentCombo)}
                </span>
              ) : null}

              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-extrabold text-slate-800">
                <Award aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
                {juegosEs.wordMatch.scoreLive(scorePoints)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              {currentRound.titleEs}
            </h1>
            <span className="text-xs font-bold text-slate-500">
              {juegosEs.wordMatch.boardProgress(
                matchedPairIds.size,
                currentRound.pairs.length
              )}{' '}
              · Total partida: {totalPairsAcrossRounds} pares
            </span>
          </div>

          {/* Dos columnas responsivas de emparejamiento */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4">
            {/* Columna izquierda: Inglés */}
            <div className="space-y-2.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Inglés
              </span>
              {leftOrder.map((item) => {
                const isMatched = matchedPairIds.has(item.pairId);
                const isSelected = selectedLeftPairId === item.pairId;
                const isWrong = mismatchPair?.leftId === item.pairId;
                const isJustMatched = recentMatchId === item.pairId;

                let cls =
                  'border-slate-200 bg-white text-slate-900 hover:border-emerald-500 hover:bg-emerald-50/40';
                if (isMatched) {
                  cls = isJustMatched
                    ? 'scale-[1.02] border-emerald-500 bg-emerald-100 text-emerald-900 shadow-sm'
                    : 'border-emerald-200 bg-emerald-50/60 text-emerald-800 opacity-65';
                } else if (isWrong) {
                  cls =
                    'translate-x-1 border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-500/30';
                } else if (isSelected) {
                  cls =
                    'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/25';
                }

                return (
                  <button
                    key={`left-${item.pairId}`}
                    type="button"
                    disabled={isMatched}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectLeft(item.pairId)}
                    className={`flex min-h-14 w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left text-sm font-extrabold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:px-4 sm:text-base ${cls}`}
                  >
                    <span className="break-words">{item.leftText}</span>
                    {isMatched ? (
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-emerald-600"
                      />
                    ) : isWrong ? (
                      <XCircle
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-rose-600"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Columna derecha: Español / Tarjeta visual / Significado */}
            <div className="space-y-2.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {currentRound.category === 'word_visual'
                  ? 'Concepto visual'
                  : currentRound.category === 'idiom_meaning'
                    ? 'Significado'
                    : 'Español'}
              </span>
              {rightOrder.map((item) => {
                const isMatched = matchedPairIds.has(item.pairId);
                const isSelected = selectedRightPairId === item.pairId;
                const isWrong = mismatchPair?.rightId === item.pairId;
                const isJustMatched = recentMatchId === item.pairId;
                const IconComp = item.rightVisualIcon
                  ? VISUAL_ICONS[item.rightVisualIcon]
                  : null;

                let cls =
                  'border-slate-200 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40';
                if (isMatched) {
                  cls = isJustMatched
                    ? 'scale-[1.02] border-emerald-500 bg-emerald-100 text-emerald-900 shadow-sm'
                    : 'border-emerald-200 bg-emerald-50/60 text-emerald-800 opacity-65';
                } else if (isWrong) {
                  cls =
                    '-translate-x-1 border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-500/30';
                } else if (isSelected) {
                  cls =
                    'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/25';
                }

                return (
                  <button
                    key={`right-${item.pairId}`}
                    type="button"
                    disabled={isMatched}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectRight(item.pairId)}
                    className={`flex min-h-14 w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-xs font-bold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:px-4 sm:text-sm ${cls}`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {IconComp ? (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                          <IconComp aria-hidden="true" className="h-5 w-5" />
                        </span>
                      ) : null}
                      <span className="break-words">{item.rightText}</span>
                    </span>
                    {isMatched ? (
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-emerald-600"
                      />
                    ) : isWrong ? (
                      <XCircle
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-rose-600"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resumen al completar el tablero */}
          {isBoardCleared ? (
            <section
              role="status"
              aria-live="polite"
              className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      aria-hidden="true"
                      className="h-5 w-5 text-emerald-600"
                    />
                    <h2 className="text-base font-extrabold text-emerald-900">
                      {juegosEs.wordMatch.boardClearedTitle}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs font-bold text-emerald-800 sm:text-sm">
                    {juegosEs.wordMatch.boardMistakesNote(boardMistakes)} ·{' '}
                    {currentRound.explanationEs}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleNextBoard}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <span>
                    {currentIndex + 1 >= rounds.length
                      ? juegosEs.feedback.finishButton
                      : juegosEs.feedback.nextButton}
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </section>
          ) : null}
        </div>
      </main>
    </div>
  );
}
