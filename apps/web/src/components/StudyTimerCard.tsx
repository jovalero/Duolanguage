'use client';

import {
  CheckCircle2,
  Clock,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react';
import {
  computeTimerProgressPct,
  formatTimerClock,
  type StudyTimerMode,
  type StudyTimerState,
} from '@duolanguage/shared';
import { studyPlanEs } from '@/i18n/study-plan-es';

export interface StudyTimerCardProps {
  timerState: StudyTimerState;
  planDurationMinutes: number;
  studiedSecondsToday: number;
  floatingVisible: boolean;
  onStartOrResume: () => void;
  onPause: () => void;
  onReset: (overrideMinutes?: number, overrideMode?: StudyTimerMode) => void;
  onModeChange: (mode: StudyTimerMode) => void;
  onToggleFloating: (visible: boolean) => void;
}

export function StudyTimerCard({
  timerState,
  planDurationMinutes,
  studiedSecondsToday,
  floatingVisible,
  onStartOrResume,
  onPause,
  onReset,
  onModeChange,
  onToggleFloating,
}: StudyTimerCardProps) {
  const displaySeconds =
    timerState.mode === 'countdown'
      ? timerState.remainingSeconds
      : timerState.elapsedSeconds;
  const progressPct = computeTimerProgressPct(timerState);
  const studiedMinutesToday = Math.floor(studiedSecondsToday / 60);

  const statusMeta = (() => {
    switch (timerState.status) {
      case 'running':
        return {
          icon: Timer,
          label: studyPlanEs.timer.statusRunning,
          badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        };
      case 'paused':
        return {
          icon: Pause,
          label: studyPlanEs.timer.statusPaused,
          badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
        };
      case 'completed':
        return {
          icon: CheckCircle2,
          label: studyPlanEs.timer.statusCompleted,
          badgeClass: 'border-emerald-300 bg-emerald-100 text-emerald-900',
        };
      default:
        return {
          icon: Clock,
          label: studyPlanEs.timer.statusIdle,
          badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
        };
    }
  })();

  const StatusIcon = statusMeta.icon;
  const durationDiffersFromPlan =
    timerState.durationMinutes !== planDurationMinutes;

  return (
    <section
      aria-labelledby="study-timer-heading"
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="study-timer-heading"
            className="text-lg font-extrabold text-slate-900"
          >
            {studyPlanEs.timer.title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {timerState.mode === 'countdown'
              ? studyPlanEs.timer.subtitleCountdown
              : studyPlanEs.timer.subtitleStopwatch}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
        >
          <StatusIcon aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      {/* Mode Switcher */}
      <div
        role="group"
        aria-label="Modo del cronómetro"
        className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1"
      >
        <button
          type="button"
          aria-pressed={timerState.mode === 'countdown'}
          onClick={() => onModeChange('countdown')}
          className={`min-h-11 rounded-xl px-3 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${
            timerState.mode === 'countdown'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {studyPlanEs.timer.modeCountdown}
        </button>
        <button
          type="button"
          aria-pressed={timerState.mode === 'stopwatch'}
          onClick={() => onModeChange('stopwatch')}
          className={`min-h-11 rounded-xl px-3 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${
            timerState.mode === 'stopwatch'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {studyPlanEs.timer.modeStopwatch}
        </button>
      </div>

      {/* Digital Clock */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center">
        <p
          aria-live="off"
          className="text-5xl font-extrabold tracking-tight text-slate-900 tabular-nums sm:text-6xl"
        >
          {formatTimerClock(displaySeconds)}
        </p>
        <p className="mt-2 text-xs font-semibold text-slate-600">
          {studyPlanEs.timer.goalLabel(timerState.durationMinutes)} ·{' '}
          {studyPlanEs.timer.studiedTodayLabel(studiedMinutesToday)}
        </p>

        {/* Progress Bar */}
        <div
          aria-label={`Avance de la sesión: ${progressPct}%`}
          className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {timerState.status === 'completed' || timerState.completedNotified ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900"
        >
          <CheckCircle2
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
          />
          <div className="text-xs leading-relaxed">
            <p className="font-extrabold">{studyPlanEs.timer.completedTitle}</p>
            <p>{studyPlanEs.timer.completedBody(timerState.durationMinutes)}</p>
          </div>
        </div>
      ) : null}

      {/* Controls */}
      <div className="mt-5 flex flex-wrap gap-2.5">
        {timerState.status === 'running' ? (
          <button
            type="button"
            onClick={onPause}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <Pause aria-hidden="true" className="h-4 w-4" />
            <span>{studyPlanEs.timer.pause}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartOrResume}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <Play aria-hidden="true" className="h-4 w-4" />
            <span>
              {timerState.status === 'paused'
                ? studyPlanEs.timer.resume
                : studyPlanEs.timer.start}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onReset()}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          <span>{studyPlanEs.timer.reset}</span>
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {durationDiffersFromPlan ? (
          <button
            type="button"
            onClick={() => onReset(planDurationMinutes)}
            className="min-h-11 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            {studyPlanEs.timer.syncPlanDuration(planDurationMinutes)}
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={() => onToggleFloating(!floatingVisible)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <Pin aria-hidden="true" className="h-3.5 w-3.5" />
          <span>
            {floatingVisible
              ? studyPlanEs.timer.hideFloating
              : studyPlanEs.timer.pinFloating}
          </span>
        </button>
      </div>
    </section>
  );
}
