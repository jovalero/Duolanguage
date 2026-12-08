'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  CloudCheck,
  HardDrive,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { ComputedGameScore, GameLevelCode } from '@duolanguage/shared';
import { playEnglishAudio } from '@/lib/audio';
import { RichText } from '@/components/RichText';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { juegosEs } from '@/i18n/juegos-es';

export function formatStopwatch(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface GameTopHudProps {
  gameTitle: string;
  levelCode: GameLevelCode;
  currentRound: number;
  totalRounds: number;
  liveXp: number;
  correctCount: number;
  incorrectCount: number;
  elapsedSeconds?: number;
  showStopwatch?: boolean;
  resumedFromCheckpoint?: boolean;
  exitHref?: string;
  onRestart?: () => void;
}

export function GameTopHud({
  gameTitle,
  levelCode,
  currentRound,
  totalRounds,
  liveXp,
  correctCount,
  incorrectCount,
  elapsedSeconds = 0,
  showStopwatch = false,
  resumedFromCheckpoint = false,
  exitHref = '/juegos',
  onRestart,
}: GameTopHudProps) {
  const answered = correctCount + incorrectCount;
  const accuracyPct =
    answered > 0 ? Math.round((correctCount / answered) * 100) : 100;
  const clampedRound = Math.min(totalRounds, Math.max(1, currentRound));
  const progressPct =
    totalRounds > 0
      ? Math.min(100, Math.round((clampedRound / totalRounds) * 100))
      : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl flex-col gap-2 px-3 py-2.5 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={exitHref}
              aria-label={juegosEs.hud.exitAria}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800">
                  {levelCode}
                </span>
                <span className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {gameTitle}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-500">
                {juegosEs.hud.roundCounter(clampedRound, totalRounds)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {showStopwatch ? (
              <span
                aria-label={juegosEs.hud.timerAria}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-700 sm:text-sm"
              >
                <Clock
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-emerald-600"
                />
                {formatStopwatch(elapsedSeconds)}
              </span>
            ) : null}

            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-extrabold text-emerald-800 sm:text-sm">
              <Zap
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              {juegosEs.hud.xpLive(liveXp)}
            </span>

            <span
              className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 sm:inline-flex"
              title="Precisión de la sesión actual"
            >
              <Target
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              {juegosEs.hud.accuracyLive(accuracyPct)}
            </span>

            {onRestart ? (
              <button
                type="button"
                onClick={onRestart}
                title={juegosEs.hud.restartSession}
                aria-label={juegosEs.hud.restartSession}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : null}

            <ThemeToggleButton />
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-valuenow={clampedRound}
            aria-valuemin={1}
            aria-valuemax={totalRounds}
            aria-label={juegosEs.hud.roundCounter(clampedRound, totalRounds)}
            className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="shrink-0 text-xs font-bold text-slate-600">
            ✓ {correctCount} · ✗ {incorrectCount}
          </span>
        </div>

        {resumedFromCheckpoint ? (
          <p className="text-xs font-semibold text-emerald-700">
            • {juegosEs.hud.resumedNotice}
          </p>
        ) : null}
      </div>
    </header>
  );
}

export interface GameFeedbackSheetProps {
  isCorrect: boolean;
  expectedAnswerEn: string;
  audioTextEn?: string | null;
  audioAssetId?: string | null;
  translationEs?: string | null;
  explanationMd?: string | null;
  isLastRound: boolean;
  onContinue: () => void;
}

export function GameFeedbackSheet({
  isCorrect,
  expectedAnswerEn,
  audioTextEn,
  audioAssetId = null,
  translationEs,
  explanationMd,
  isLastRound,
  onContinue,
}: GameFeedbackSheetProps) {
  const [speaking, setSpeaking] = useState(false);

  const speakTarget = (audioTextEn ?? expectedAnswerEn).trim();

  const handleListen = () => {
    if (!speakTarget) return;
    playEnglishAudio({
      text: speakTarget,
      audioAssetId,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  return (
    <section
      role="status"
      aria-live="polite"
      className={`mt-5 rounded-2xl border p-4 shadow-sm transition-all sm:p-5 ${
        isCorrect
          ? 'border-emerald-200 bg-emerald-50'
          : 'border-rose-200 bg-rose-50'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {isCorrect ? (
            <CheckCircle2
              aria-hidden="true"
              className="h-6 w-6 shrink-0 text-emerald-600"
            />
          ) : (
            <XCircle
              aria-hidden="true"
              className="h-6 w-6 shrink-0 text-rose-600"
            />
          )}
          <h3
            className={`text-base font-extrabold sm:text-lg ${
              isCorrect ? 'text-emerald-900' : 'text-rose-900'
            }`}
          >
            {isCorrect
              ? juegosEs.feedback.correctTitle
              : juegosEs.feedback.wrongTitle}
          </h3>
        </div>

        {speakTarget ? (
          <button
            type="button"
            onClick={handleListen}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:text-sm"
          >
            <Volume2
              aria-hidden="true"
              className={`h-4 w-4 text-emerald-600 ${
                speaking ? 'animate-pulse' : ''
              }`}
            />
            <span>{juegosEs.feedback.listenAnswerButton}</span>
          </button>
        ) : null}
      </div>

      <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-sm">
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            {juegosEs.feedback.expectedAnswerLabel}
          </span>
          <p className="mt-0.5 text-base font-extrabold text-slate-900">
            {expectedAnswerEn}
          </p>
        </div>

        {translationEs ? (
          <div className="border-t border-slate-100 pt-2">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              {juegosEs.feedback.translationLabel}
            </span>
            <p className="mt-0.5 font-medium text-slate-700">{translationEs}</p>
          </div>
        ) : null}

        {explanationMd ? (
          <div className="border-t border-slate-100 pt-2">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              {juegosEs.feedback.explanationLabel}
            </span>
            <div className="mt-1 text-slate-700">
              <RichText markdown={explanationMd} />
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.99] sm:w-auto"
        >
          <span>
            {isLastRound
              ? juegosEs.feedback.finishButton
              : juegosEs.feedback.nextButton}
          </span>
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

export interface GameResultsViewProps {
  gameTitle: string;
  levelCode: GameLevelCode;
  score: ComputedGameScore;
  correctCount: number;
  incorrectCount: number;
  durationSeconds: number;
  savedToCloud: boolean;
  isAuthenticated: boolean;
  lobbyHref?: string;
  onPlayAgain: () => void;
}

export function GameResultsView({
  gameTitle,
  levelCode,
  score,
  correctCount,
  incorrectCount,
  durationSeconds,
  savedToCloud,
  isAuthenticated,
  lobbyHref = '/juegos',
  onPlayAgain,
}: GameResultsViewProps) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Trophy aria-hidden="true" className="h-8 w-8" />
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            {juegosEs.results.completedBadge} · {gameTitle} ({levelCode})
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {juegosEs.results.title}
          </h1>
        </div>

        {/* Cuadrícula de métricas principales */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <Zap aria-hidden="true" className="h-3.5 w-3.5" />
              {juegosEs.results.xpEarnedLabel}
            </span>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900">
              +{score.xpEarned} XP
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Target aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
              {juegosEs.results.accuracyLabel}
            </span>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {score.accuracyPct}%
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Award aria-hidden="true" className="h-3.5 w-3.5 text-amber-500" />
              {juegosEs.results.scoreLabel}
            </span>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {score.scorePoints}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <CheckCircle2
                aria-hidden="true"
                className="h-3.5 w-3.5 text-emerald-600"
              />
              {juegosEs.results.correctLabel}
            </span>
            <p className="mt-1 text-xl font-extrabold text-emerald-700">
              {correctCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <XCircle aria-hidden="true" className="h-3.5 w-3.5 text-rose-500" />
              {juegosEs.results.incorrectLabel}
            </span>
            <p className="mt-1 text-xl font-extrabold text-rose-600">
              {incorrectCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 text-slate-500" />
              {juegosEs.results.timeLabel}
            </span>
            <p className="mt-1 font-mono text-xl font-extrabold text-slate-900">
              {formatStopwatch(durationSeconds)}
            </p>
          </div>
        </div>

        {/* Bonos obtenidos */}
        {score.perfectBonusXp > 0 ||
        score.speedBonusXp > 0 ||
        score.comboBonusXp > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {score.perfectBonusXp > 0 ? (
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                ★ Partida perfecta +{score.perfectBonusXp} XP
              </span>
            ) : null}
            {score.speedBonusXp > 0 ? (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                ⚡ Bono de velocidad +{score.speedBonusXp} XP
              </span>
            ) : null}
            {score.comboBonusXp > 0 ? (
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                🔥 Bono de racha +{score.comboBonusXp} XP
              </span>
            ) : null}
          </div>
        ) : null}

        {/* Aviso de persistencia */}
        <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600">
          {isAuthenticated && savedToCloud ? (
            <>
              <CloudCheck
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-emerald-600"
              />
              <span>{juegosEs.results.savedCloudNotice}</span>
            </>
          ) : (
            <>
              <HardDrive
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-emerald-600"
              />
              <span>{juegosEs.results.savedLocalNotice}</span>
            </>
          )}
        </div>

        {/* Acciones */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            <span>{juegosEs.results.playAgainButton}</span>
          </button>

          <Link
            href={lobbyHref}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-sm font-extrabold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span>{juegosEs.results.backToLobbyButton}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
