'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CheckCircle2, Pause, Play, RotateCcw, Timer, X } from 'lucide-react';
import { formatTimerClock } from '@duolanguage/shared';
import { useStudyTimer } from '@/lib/use-study-timer';
import { studyPlanEs } from '@/i18n/study-plan-es';

export function StudyTimerFloatingBar() {
  const pathname = usePathname();
  const {
    hydrated,
    timerState,
    floatingVisible,
    startOrResume,
    pause,
    reset,
    toggleFloating,
  } = useStudyTimer();

  if (!hydrated) {
    return null;
  }

  // Do not duplicate on /plan (which renders the full StudyTimerCard)
  if (pathname?.startsWith('/plan')) {
    return null;
  }

  const hasProgress =
    timerState.status === 'running' ||
    timerState.status === 'paused' ||
    timerState.status === 'completed';

  if (!floatingVisible && !hasProgress) {
    return null;
  }

  const displaySeconds =
    timerState.mode === 'countdown'
      ? timerState.remainingSeconds
      : timerState.elapsedSeconds;
  const isCompleted = timerState.status === 'completed';

  return (
    <aside
      aria-label={studyPlanEs.timer.title}
      className="fixed right-3 bottom-20 z-30 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-sm md:right-5 md:bottom-5"
    >
      <Link
        href="/plan"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl pr-1 text-left transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-emerald-600"
      >
        {isCompleted ? (
          <CheckCircle2
            aria-hidden="true"
            className="h-5 w-5 shrink-0 text-emerald-700"
          />
        ) : (
          <Timer
            aria-hidden="true"
            className={`h-5 w-5 shrink-0 ${
              timerState.status === 'running'
                ? 'text-emerald-700'
                : 'text-slate-600'
            }`}
          />
        )}
        <div className="min-w-0">
          <span className="block text-sm font-extrabold text-slate-900 tabular-nums">
            {formatTimerClock(displaySeconds)}
          </span>
          <span className="block text-[10px] font-bold text-slate-500">
            {isCompleted
              ? studyPlanEs.timer.statusCompleted
              : timerState.status === 'running'
                ? studyPlanEs.timer.statusRunning
                : studyPlanEs.timer.statusPaused}
          </span>
        </div>
      </Link>

      {timerState.status === 'running' ? (
        <button
          type="button"
          onClick={pause}
          aria-label={studyPlanEs.timer.pause}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white transition hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <Pause aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={startOrResume}
          aria-label={
            timerState.status === 'paused'
              ? studyPlanEs.timer.resume
              : studyPlanEs.timer.start
          }
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <Play aria-hidden="true" className="h-4 w-4" />
        </button>
      )}

      {isCompleted || timerState.status === 'paused' ? (
        <button
          type="button"
          onClick={() => reset()}
          aria-label={studyPlanEs.timer.reset}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => {
          if (timerState.status !== 'running') {
            reset();
          }
          toggleFloating(false);
        }}
        aria-label={studyPlanEs.timer.hideFloating}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </aside>
  );
}
