'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Headphones,
  Keyboard,
  ListChecks,
  Turtle,
  Volume2,
} from 'lucide-react';
import {
  buildListeningChallengeSession,
  checkListeningAttempt,
  computeGameSessionScore,
  createSeededRng,
  type ComputedGameScore,
  type GameHistoryEntry,
  type GameLevelCode,
  type ListeningChallengeRound,
  type RawDbGameExercise,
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
import {
  GameFeedbackSheet,
  GameResultsView,
  GameTopHud,
} from './GameShell';

export interface ListeningChallengeGameProps {
  levelCode: GameLevelCode;
  userId: string | null;
  cloudHistory: ReadonlyArray<GameHistoryEntry>;
  dbExercises: ReadonlyArray<RawDbGameExercise>;
}

export function ListeningChallengeGame({
  levelCode,
  userId,
  cloudHistory,
  dbExercises,
}: ListeningChallengeGameProps) {
  const [rounds, setRounds] = useState<ListeningChallengeRound[]>(() =>
    buildListeningChallengeSession({
      levelCode,
      dbExercises,
      rng: createSeededRng(`lc-${levelCode}-${dbExercises.length}`),
    })
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [dictationInput, setDictationInput] = useState('');
  const [checkedResult, setCheckedResult] = useState<{
    isCorrect: boolean;
  } | null>(null);

  const [audioPlayingMode, setAudioPlayingMode] = useState<
    'normal' | 'slow' | null
  >(null);
  const [audioError, setAudioError] = useState<string | null>(null);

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
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    warmUpSpeechVoices();
    return () => {
      stopAudio();
    };
  }, []);

  // Restaurar partida si recargó la página
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const saved = readActiveGameCheckpoint<ListeningChallengeRound>(
      'listening-challenge',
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
      setRounds(buildListeningChallengeSession({ levelCode, dbExercises }));
    }
    roundStartRef.current = Date.now();
  }, [levelCode, dbExercises]);

  useEffect(() => {
    if (finishedScore) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finishedScore]);

  useEffect(() => {
    if (!hydratedRef.current || finishedScore || rounds.length === 0) return;
    saveActiveGameCheckpoint({
      version: 1,
      gameId: 'listening-challenge',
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

  const handlePlayAudio = useCallback(
    (slow: boolean) => {
      if (!currentRound) return;
      setAudioError(null);
      playEnglishAudio({
        text: currentRound.audioText,
        audioAssetId: currentRound.audioAssetId,
        slow,
        onStart: () => setAudioPlayingMode(slow ? 'slow' : 'normal'),
        onEnd: () => setAudioPlayingMode(null),
        onError: (msg) => {
          setAudioPlayingMode(null);
          setAudioError(msg);
        },
      });
    },
    [currentRound]
  );

  // Reproducir audio automáticamente al entrar a cada ronda y enfocar input en dictado
  useEffect(() => {
    if (!currentRound || finishedScore) return;
    const autoTimer = window.setTimeout(() => {
      handlePlayAudio(false);
      if (currentRound.mode === 'dictation') {
        inputRef.current?.focus();
      }
    }, 220);
    return () => window.clearTimeout(autoTimer);
  }, [currentIndex, currentRound, finishedScore, handlePlayAudio]);

  const liveScore = useMemo(
    () =>
      computeGameSessionScore({
        gameId: 'listening-challenge',
        levelCode,
        correctCount,
        incorrectCount,
        totalRounds: Math.max(1, correctCount + incorrectCount),
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo,
      }),
    [levelCode, correctCount, incorrectCount, elapsedSeconds, maxCombo]
  );

  const userCandidate =
    currentRound?.mode === 'multiple_choice'
      ? (selectedOption ?? '')
      : dictationInput.trim();

  const handleCheck = useCallback(() => {
    if (!currentRound || checkedResult || !userCandidate) return;
    const isCorrect = checkListeningAttempt(userCandidate, currentRound);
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
      answer: userCandidate,
      isCorrect,
      durationMs,
    });
  }, [currentRound, checkedResult, userCandidate, currentCombo, userId]);

  const handleFinishSession = useCallback(
    async (finalCorrect: number, finalIncorrect: number, finalMaxCombo: number) => {
      const finalScore = computeGameSessionScore({
        gameId: 'listening-challenge',
        levelCode,
        correctCount: finalCorrect,
        incorrectCount: finalIncorrect,
        totalRounds: rounds.length,
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo: finalMaxCombo,
      });

      clearActiveGameCheckpoint('listening-challenge', levelCode);
      setFinishedScore(finalScore);

      const entry: GameHistoryEntry = {
        id: `lc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        gameId: 'listening-challenge',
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
    setSelectedOption(null);
    setDictationInput('');
    setCheckedResult(null);
    setAudioError(null);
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
    clearActiveGameCheckpoint('listening-challenge', levelCode);
    setRounds(buildListeningChallengeSession({ levelCode, dbExercises }));
    setCurrentIndex(0);
    setSelectedOption(null);
    setDictationInput('');
    setCheckedResult(null);
    setAudioError(null);
    setCorrectCount(0);
    setIncorrectCount(0);
    setCurrentCombo(0);
    setMaxCombo(0);
    setElapsedSeconds(0);
    setResumedNotice(false);
    setFinishedScore(null);
    roundStartRef.current = Date.now();
  }, [levelCode, dbExercises]);

  if (finishedScore) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <GameResultsView
          gameTitle={juegosEs.cards['listening-challenge'].title}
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

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <GameTopHud
        gameTitle={juegosEs.cards['listening-challenge'].title}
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
              {currentRound.mode === 'multiple_choice' ? (
                <>
                  <ListChecks aria-hidden="true" className="h-3.5 w-3.5" />
                  {juegosEs.listening.modeMultipleChoice}
                </>
              ) : (
                <>
                  <Keyboard aria-hidden="true" className="h-3.5 w-3.5" />
                  {juegosEs.listening.modeDictation}
                </>
              )}
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-600">
              <Headphones
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              Audio real en inglés
            </span>
          </div>

          <h1 className="mt-4 text-lg font-extrabold text-slate-900 sm:text-xl">
            {currentRound.promptEs}
          </h1>

          {/* Controles de reproducción real (velocidad normal y velocidad lenta) */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <button
              type="button"
              onClick={() => handlePlayAudio(false)}
              aria-label={juegosEs.listening.playNormalAria}
              className={`inline-flex min-h-14 items-center gap-3 rounded-2xl bg-emerald-600 px-6 py-3.5 text-base font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95 ${
                audioPlayingMode === 'normal' ? 'ring-4 ring-emerald-500/30' : ''
              }`}
            >
              <Volume2
                aria-hidden="true"
                className={`h-6 w-6 ${
                  audioPlayingMode === 'normal' ? 'animate-pulse' : ''
                }`}
              />
              <span>{juegosEs.listening.playNormalLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => handlePlayAudio(true)}
              aria-label={juegosEs.listening.playSlowAria}
              className={`inline-flex min-h-14 items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-extrabold text-slate-800 shadow-xs transition hover:border-emerald-500 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95 ${
                audioPlayingMode === 'slow'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                  : ''
              }`}
            >
              <Turtle
                aria-hidden="true"
                className={`h-5 w-5 text-emerald-600 ${
                  audioPlayingMode === 'slow' ? 'animate-pulse' : ''
                }`}
              />
              <span>{juegosEs.listening.playSlowLabel} (0.7×)</span>
            </button>
          </div>

          {audioError ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900"
            >
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              />
              <span>{audioError}</span>
            </div>
          ) : null}

          {/* Área de respuesta: Opción múltiple o Dictado */}
          {currentRound.mode === 'multiple_choice' ? (
            <div className="mt-5 space-y-2.5" role="radiogroup">
              {currentRound.options.map((opt, idx) => {
                const isSelected = selectedOption === opt;
                const isAnswer = opt === currentRound.answer;
                let cardStyle =
                  'border-slate-200 bg-white text-slate-900 hover:border-emerald-500 hover:bg-emerald-50/40';
                if (checkedResult) {
                  if (isAnswer) {
                    cardStyle =
                      'border-emerald-500 bg-emerald-50 text-emerald-900';
                  } else if (isSelected && !checkedResult.isCorrect) {
                    cardStyle = 'border-rose-400 bg-rose-50 text-rose-900';
                  } else {
                    cardStyle = 'border-slate-200 bg-slate-50 text-slate-500';
                  }
                } else if (isSelected) {
                  cardStyle =
                    'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/20';
                }

                return (
                  <button
                    key={`${currentRound.id}-opt-${idx}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={Boolean(checkedResult)}
                    onClick={() => setSelectedOption(opt)}
                    className={`flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:text-base ${cardStyle}`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-600">
                        {idx + 1}
                      </span>
                      <span>{opt}</span>
                    </span>
                    {isSelected ? (
                      <Check
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-emerald-600"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : (
            <form
              className="mt-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (checkedResult) {
                  handleContinue();
                } else {
                  handleCheck();
                }
              }}
            >
              <label
                htmlFor="listening-dictation-input"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Tu transcripción en inglés
              </label>
              <input
                ref={inputRef}
                id="listening-dictation-input"
                type="text"
                value={dictationInput}
                disabled={Boolean(checkedResult)}
                onChange={(e) => setDictationInput(e.target.value)}
                placeholder={juegosEs.listening.dictationPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="mt-2 min-h-13 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:opacity-75"
              />
            </form>
          )}

          {!checkedResult ? (
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                disabled={!userCandidate}
                onClick={handleCheck}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
              >
                {juegosEs.feedback.checkButton}
              </button>
            </div>
          ) : (
            <GameFeedbackSheet
              isCorrect={checkedResult.isCorrect}
              expectedAnswerEn={
                currentRound.mode === 'multiple_choice'
                  ? `${currentRound.audioText} → ${currentRound.answer}`
                  : currentRound.answer
              }
              audioTextEn={currentRound.audioText}
              audioAssetId={currentRound.audioAssetId}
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
