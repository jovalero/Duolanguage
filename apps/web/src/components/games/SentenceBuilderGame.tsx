'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eraser,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  buildSentenceBuilderSession,
  checkSentenceBuilderAttempt,
  computeGameSessionScore,
  createSeededRng,
  type ComputedGameScore,
  type GameHistoryEntry,
  type GameLevelCode,
  type RawDbGameExercise,
  type SentenceBuilderRound,
} from '@duolanguage/shared';
import { stopAudio, warmUpSpeechVoices } from '@/lib/audio';
import {
  clearActiveGameCheckpoint,
  persistCompletedGameSession,
  readActiveGameCheckpoint,
  recordGameRoundAttemptIfLinked,
  saveActiveGameCheckpoint,
} from '@/lib/games-storage';
import { juegosEs } from '@/i18n/juegos-es';
import {
  GameFeedbackSheet,
  GameResultsView,
  GameTopHud,
} from './GameShell';

export interface SentenceBuilderGameProps {
  levelCode: GameLevelCode;
  userId: string | null;
  cloudHistory: ReadonlyArray<GameHistoryEntry>;
  dbExercises: ReadonlyArray<RawDbGameExercise>;
}

interface PlacedToken {
  bankIdx: number;
  word: string;
}

export function SentenceBuilderGame({
  levelCode,
  userId,
  cloudHistory,
  dbExercises,
}: SentenceBuilderGameProps) {
  const [rounds, setRounds] = useState<SentenceBuilderRound[]>(() =>
    buildSentenceBuilderSession({
      levelCode,
      dbExercises,
      rng: createSeededRng(`sb-${levelCode}-${dbExercises.length}`),
    })
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [placedTokens, setPlacedTokens] = useState<PlacedToken[]>([]);
  const [selectedTrayIndex, setSelectedTrayIndex] = useState<number | null>(
    null
  );
  const [checkedResult, setCheckedResult] = useState<{
    isCorrect: boolean;
  } | null>(null);

  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [currentCombo, setCurrentCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resumedNotice, setResumedNotice] = useState(false);

  const [finishedScore, setFinishedScore] =
    useState<ComputedGameScore | null>(null);
  const [savedToCloud, setSavedToCloud] = useState(false);

  const roundStartRef = useRef<number>(Date.now());
  const hydratedRef = useRef(false);

  useEffect(() => {
    warmUpSpeechVoices();
    return () => {
      stopAudio();
    };
  }, []);

  // Restaurar checkpoint activo si el usuario recarga la página
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const saved = readActiveGameCheckpoint<SentenceBuilderRound>(
      'sentence-builder',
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
      setResumedNotice(true);
    } else {
      setRounds(buildSentenceBuilderSession({ levelCode, dbExercises }));
    }
    roundStartRef.current = Date.now();
  }, [levelCode, dbExercises]);

  // Cronómetro de sesión
  useEffect(() => {
    if (finishedScore) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finishedScore]);

  // Guardar progreso de sesión activa
  useEffect(() => {
    if (!hydratedRef.current || finishedScore || rounds.length === 0) return;
    saveActiveGameCheckpoint({
      version: 1,
      gameId: 'sentence-builder',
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

  const currentRound = rounds[currentIndex];

  const liveScore = useMemo(
    () =>
      computeGameSessionScore({
        gameId: 'sentence-builder',
        levelCode,
        correctCount,
        incorrectCount,
        totalRounds: Math.max(1, correctCount + incorrectCount),
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo,
      }),
    [levelCode, correctCount, incorrectCount, elapsedSeconds, maxCombo]
  );

  const usedBankIndices = useMemo(
    () => new Set(placedTokens.map((t) => t.bankIdx)),
    [placedTokens]
  );

  const handleAddWord = (bankIdx: number, word: string) => {
    if (checkedResult || usedBankIndices.has(bankIdx)) return;
    setPlacedTokens((prev) => [...prev, { bankIdx, word }]);
    setSelectedTrayIndex(null);
  };

  const handleRemovePlacedAt = (trayIdx: number) => {
    if (checkedResult) return;
    setPlacedTokens((prev) => prev.filter((_, idx) => idx !== trayIdx));
    setSelectedTrayIndex(null);
  };

  const handleMoveToken = (trayIdx: number, delta: -1 | 1) => {
    if (checkedResult) return;
    const target = trayIdx + delta;
    if (target < 0 || target >= placedTokens.length) return;
    setPlacedTokens((prev) => {
      const next = [...prev];
      const item = next[trayIdx]!;
      next[trayIdx] = next[target]!;
      next[target] = item;
      return next;
    });
    setSelectedTrayIndex(target);
  };

  const handleClearAll = () => {
    if (checkedResult) return;
    setPlacedTokens([]);
    setSelectedTrayIndex(null);
  };

  const handleCheck = useCallback(() => {
    if (!currentRound || checkedResult || placedTokens.length === 0) return;
    const words = placedTokens.map((t) => t.word);
    const isCorrect = checkSentenceBuilderAttempt(words, currentRound);
    const durationMs = Math.max(300, Date.now() - roundStartRef.current);

    setCheckedResult({ isCorrect });
    setResumedNotice(false);

    if (isCorrect) {
      const nextCombo = currentCombo + 1;
      setCorrectCount((c) => c + 1);
      setCurrentCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
    } else {
      setIncorrectCount((w) => w + 1);
      setCurrentCombo(0);
    }

    recordGameRoundAttemptIfLinked({
      userId,
      sourceExerciseId: currentRound.sourceExerciseId,
      answer: words.join(' '),
      isCorrect,
      durationMs,
    });
  }, [currentRound, checkedResult, placedTokens, currentCombo, userId]);

  const handleFinishSession = useCallback(
    async (finalCorrect: number, finalIncorrect: number, finalMaxCombo: number) => {
      const finalScore = computeGameSessionScore({
        gameId: 'sentence-builder',
        levelCode,
        correctCount: finalCorrect,
        incorrectCount: finalIncorrect,
        totalRounds: rounds.length,
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo: finalMaxCombo,
      });

      clearActiveGameCheckpoint('sentence-builder', levelCode);
      setFinishedScore(finalScore);

      const entry: GameHistoryEntry = {
        id: `sb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        gameId: 'sentence-builder',
        levelCode,
        xpEarned: finalScore.xpEarned,
        scorePoints: finalScore.scorePoints,
        correctCount: finalCorrect,
        incorrectCount: finalIncorrect,
        totalRounds: rounds.length,
        accuracyPct: finalScore.accuracyPct,
        durationSeconds: Math.max(1, elapsedSeconds),
        playedAt: new Date().toISOString(),
      };

      const persisted = await persistCompletedGameSession({
        userId,
        entry,
        cloudHistory,
      });
      setSavedToCloud(persisted.savedToCloud);
    },
    [levelCode, rounds.length, elapsedSeconds, userId, cloudHistory]
  );

  const handleContinue = useCallback(() => {
    if (!checkedResult) return;
    stopAudio();
    if (currentIndex + 1 >= rounds.length) {
      void handleFinishSession(correctCount, incorrectCount, maxCombo);
      return;
    }
    setCurrentIndex((idx) => idx + 1);
    setPlacedTokens([]);
    setSelectedTrayIndex(null);
    setCheckedResult(null);
    roundStartRef.current = Date.now();
  }, [
    checkedResult,
    currentIndex,
    rounds.length,
    handleFinishSession,
    correctCount,
    incorrectCount,
    maxCombo,
  ]);

  const handleRestart = useCallback(() => {
    stopAudio();
    clearActiveGameCheckpoint('sentence-builder', levelCode);
    setRounds(buildSentenceBuilderSession({ levelCode, dbExercises }));
    setCurrentIndex(0);
    setPlacedTokens([]);
    setSelectedTrayIndex(null);
    setCheckedResult(null);
    setCorrectCount(0);
    setIncorrectCount(0);
    setCurrentCombo(0);
    setMaxCombo(0);
    setElapsedSeconds(0);
    setResumedNotice(false);
    setFinishedScore(null);
    roundStartRef.current = Date.now();
  }, [levelCode, dbExercises]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      if (finishedScore) return;
      if (checkedResult) {
        e.preventDefault();
        handleContinue();
      } else if (placedTokens.length > 0) {
        e.preventDefault();
        handleCheck();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finishedScore, checkedResult, placedTokens.length, handleContinue, handleCheck]);

  if (finishedScore) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <GameResultsView
          gameTitle={juegosEs.cards['sentence-builder'].title}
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

  const difficultyLabel =
    currentRound.difficultyStep === 1
      ? 'Etapa 1 · Calentamiento'
      : currentRound.difficultyStep === 2
        ? 'Etapa 2 · Progresión'
        : 'Etapa 3 · Reto avanzado';

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <GameTopHud
        gameTitle={juegosEs.cards['sentence-builder'].title}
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

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          {/* Etiquetas de tipo de oración y etapa */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
              <Layers aria-hidden="true" className="h-3.5 w-3.5" />
              {
                juegosEs.sentenceBuilder.sentenceTypes[
                  currentRound.sentenceType
                ]
              }
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-600">
              <Sparkles
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              {difficultyLabel}
            </span>
          </div>

          <h1 className="mt-4 text-lg font-extrabold text-slate-900 sm:text-xl">
            {juegosEs.sentenceBuilder.instruction}
          </h1>

          {/* Pista de significado en español */}
          {currentRound.translationEs ? (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {juegosEs.sentenceBuilder.meaningHintLabel}
              </span>
              <p className="mt-0.5 text-base font-bold text-slate-800 sm:text-lg">
                {currentRound.translationEs}
              </p>
            </div>
          ) : null}

          {/* Bandeja de oración armada (quitar o reorganizar palabras) */}
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Tu oración en inglés
              </span>
              {placedTokens.length > 0 && !checkedResult ? (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                >
                  <Eraser aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{juegosEs.sentenceBuilder.clearAllButton}</span>
                </button>
              ) : null}
            </div>

            <div
              className={`min-h-24 rounded-2xl border-2 border-dashed p-3.5 transition ${
                checkedResult
                  ? checkedResult.isCorrect
                    ? 'border-emerald-400 bg-emerald-50/50'
                    : 'border-rose-400 bg-rose-50/50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              {placedTokens.length === 0 ? (
                <p className="py-5 text-center text-sm font-medium text-slate-500">
                  {juegosEs.sentenceBuilder.emptyTrayHint}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {placedTokens.map((token, trayIdx) => {
                    const isFocused = selectedTrayIndex === trayIdx;
                    return (
                      <div
                        key={`${token.bankIdx}-${trayIdx}`}
                        className="inline-flex items-center rounded-xl border border-emerald-500/40 bg-white shadow-xs"
                      >
                        {placedTokens.length > 1 && !checkedResult && isFocused ? (
                          <button
                            type="button"
                            onClick={() => handleMoveToken(trayIdx, -1)}
                            disabled={trayIdx === 0}
                            aria-label={`Mover "${token.word}" a la izquierda`}
                            className="flex h-11 w-8 items-center justify-center rounded-l-xl text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          >
                            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={Boolean(checkedResult)}
                          onClick={() => handleRemovePlacedAt(trayIdx)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (!checkedResult) {
                              setSelectedTrayIndex(
                                isFocused ? null : trayIdx
                              );
                            }
                          }}
                          title="Toca para quitar esta palabra"
                          className="min-h-11 px-3.5 py-2 text-sm font-extrabold text-slate-900 transition hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:hover:text-slate-900 sm:text-base"
                        >
                          {token.word}
                        </button>

                        {placedTokens.length > 1 && !checkedResult ? (
                          <button
                            type="button"
                            onClick={() =>
                              isFocused
                                ? handleMoveToken(trayIdx, 1)
                                : setSelectedTrayIndex(trayIdx)
                            }
                            disabled={isFocused && trayIdx === placedTokens.length - 1}
                            aria-label={
                              isFocused
                                ? `Mover "${token.word}" a la derecha`
                                : `Reorganizar "${token.word}"`
                            }
                            title={
                              isFocused
                                ? 'Mover a la derecha'
                                : 'Activar flechas para mover'
                            }
                            className={`flex h-11 w-8 items-center justify-center rounded-r-xl border-l border-slate-100 text-xs transition hover:bg-slate-100 disabled:opacity-30 ${
                              isFocused
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'text-slate-400'
                            }`}
                          >
                            <ArrowRight
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                            />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Banco de palabras disponibles */}
          <div className="mt-5">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              {juegosEs.sentenceBuilder.availableWordsLabel}
            </span>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {currentRound.words.map((word, bankIdx) => {
                const isUsed = usedBankIndices.has(bankIdx);
                return (
                  <button
                    key={`${currentRound.id}-w-${bankIdx}`}
                    type="button"
                    disabled={isUsed || Boolean(checkedResult)}
                    onClick={() => handleAddWord(bankIdx, word)}
                    className={`min-h-12 rounded-xl border px-4 py-2.5 text-sm font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:text-base ${
                      isUsed
                        ? 'cursor-default border-slate-200 bg-slate-100 text-transparent select-none'
                        : 'border-slate-200 bg-white text-slate-900 shadow-xs hover:border-emerald-500 hover:bg-emerald-50 active:scale-95'
                    }`}
                  >
                    {word}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Botón comprobar o panel de feedback */}
          {!checkedResult ? (
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                disabled={placedTokens.length === 0}
                onClick={handleCheck}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
              >
                {juegosEs.feedback.checkButton}
              </button>
            </div>
          ) : (
            <GameFeedbackSheet
              isCorrect={checkedResult.isCorrect}
              expectedAnswerEn={currentRound.answer}
              audioTextEn={currentRound.answer}
              translationEs={currentRound.translationEs}
              explanationMd={currentRound.explanationEs}
              isLastRound={currentIndex + 1 >= rounds.length}
              onContinue={handleContinue}
            />
          )}
        </div>
      </main>
    </div>
  );
}
