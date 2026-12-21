'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, CalendarClock } from 'lucide-react';
import { type StudyPlanConfig } from '@duolanguage/shared';
import { AppNavigation } from './AppNavigation';
import { StudyPlanConfigurator } from './StudyPlanConfigurator';
import { StudyTimerCard } from './StudyTimerCard';
import { useStudyTimer } from '@/lib/use-study-timer';
import { writeLocalStudyPlan } from '@/lib/study-timer-storage';
import { studyPlanEs } from '@/i18n/study-plan-es';
import type { NavHeaderData } from '@/lib/nav-server';

export interface StudyPlanClientProps {
  nav: NavHeaderData;
  userId: string | null;
  initialPlan: StudyPlanConfig;
  autoStartTimer?: boolean;
}

export function StudyPlanClient({
  nav,
  userId,
  initialPlan,
  autoStartTimer = false,
}: StudyPlanClientProps) {
  const {
    hydrated,
    timerState,
    floatingVisible,
    studiedSecondsToday,
    planDurationMinutes,
    startOrResume,
    pause,
    reset,
    startWithDuration,
    setMode,
    toggleFloating,
  } = useStudyTimer(initialPlan.timezone);

  const syncedPlanRef = useRef(false);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    if (userId && !syncedPlanRef.current) {
      syncedPlanRef.current = true;
      writeLocalStudyPlan(initialPlan);
    }
  }, [userId, initialPlan]);

  useEffect(() => {
    if (autoStartTimer && hydrated && !autoStartedRef.current) {
      autoStartedRef.current = true;
      if (timerState.status !== 'running') {
        startWithDuration(initialPlan.studyDurationMinutes);
      }
    }
  }, [
    autoStartTimer,
    hydrated,
    timerState.status,
    initialPlan.studyDurationMinutes,
    startWithDuration,
  ]);

  const effectivePlan = userId ? initialPlan : initialPlan;

  return (
    <div className="min-h-dvh bg-slate-50 pb-24 md:pb-12">
      <AppNavigation
        levelCode={nav.levelCode}
        hydrateGuestLessonIds={nav.lessonIds}
        completedCount={nav.completedCount}
        totalLessons={nav.totalLessons}
        streakCount={nav.streakCount}
        completedToday={nav.completedToday}
        dailyTarget={nav.dailyTarget}
        timeZone={nav.timeZone}
        userEmail={nav.userEmail}
        displayName={nav.displayName}
        avatarKey={nav.avatarKey}
      />

      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-bold text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Volver a Aprender</span>
            </Link>
            <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              <CalendarClock
                aria-hidden="true"
                className="h-7 w-7 text-emerald-700"
              />
              <span>{studyPlanEs.pageTitle}</span>
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {studyPlanEs.pageSubtitle}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7 lg:col-span-7">
            <StudyPlanConfigurator
              userId={userId}
              initialPlan={effectivePlan}
              onStartTimerWithDuration={(minutes) => startWithDuration(minutes)}
              onPlanSaved={(saved) => {
                if (timerState.status === 'idle') {
                  reset(saved.studyDurationMinutes);
                }
              }}
            />
          </div>

          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <StudyTimerCard
              timerState={timerState}
              planDurationMinutes={planDurationMinutes}
              studiedSecondsToday={studiedSecondsToday}
              floatingVisible={floatingVisible}
              onStartOrResume={startOrResume}
              onPause={pause}
              onReset={reset}
              onModeChange={setMode}
              onToggleFloating={toggleFloating}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
