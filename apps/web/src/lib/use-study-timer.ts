'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  advanceStudyTimerState,
  clampStudyDurationMinutes,
  createStudyTimerState,
  type StudyTimerMode,
  type StudyTimerState,
} from '@duolanguage/shared';
import {
  STUDY_PLAN_EVENT,
  STUDY_TIMER_EVENT,
  addStudiedSecondsToday,
  playTimerCompletionChime,
  readFloatingTimerVisible,
  readLocalStudyPlan,
  readRawStudyTimerState,
  readStudiedSecondsToday,
  readStudyTimerState,
  writeFloatingTimerVisible,
  writeStudyTimerState,
} from './study-timer-storage';
import { ensureServiceWorkerRegistration } from './push-notifications';
import { studyPlanEs } from '@/i18n/study-plan-es';

export function useStudyTimer(timeZone?: string) {
  const [hydrated, setHydrated] = useState(false);
  const [timerState, setTimerState] = useState<StudyTimerState>(() =>
    createStudyTimerState(15, 'countdown')
  );
  const [floatingVisible, setFloatingVisible] = useState(false);
  const [studiedSecondsToday, setStudiedSecondsToday] = useState(0);
  const [planDurationMinutes, setPlanDurationMinutes] = useState(15);
  const prevElapsedRef = useRef<number | null>(null);

  const syncFromStorage = useCallback(() => {
    const plan = readLocalStudyPlan();
    const stored = readStudyTimerState();
    const visible = readFloatingTimerVisible();
    const todaySec = readStudiedSecondsToday(timeZone);

    setPlanDurationMinutes(plan.studyDurationMinutes);
    setTimerState(stored);
    setFloatingVisible(visible);
    setStudiedSecondsToday(todaySec);
    prevElapsedRef.current = stored.elapsedSeconds;
    setHydrated(true);
  }, [timeZone]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      syncFromStorage();
    });

    const onTimerEvent = () => {
      const next = readStudyTimerState();
      setTimerState(next);
      setFloatingVisible(readFloatingTimerVisible());
      setStudiedSecondsToday(readStudiedSecondsToday(timeZone));
      prevElapsedRef.current = next.elapsedSeconds;
    };

    const onPlanEvent = () => {
      const plan = readLocalStudyPlan();
      setPlanDurationMinutes(plan.studyDurationMinutes);
    };

    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith('duolanguage:study-')) {
        onTimerEvent();
        onPlanEvent();
      }
    };

    window.addEventListener(STUDY_TIMER_EVENT, onTimerEvent);
    window.addEventListener(STUDY_PLAN_EVENT, onPlanEvent);
    window.addEventListener('storage', onStorage);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener(STUDY_TIMER_EVENT, onTimerEvent);
      window.removeEventListener(STUDY_PLAN_EVENT, onPlanEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, [syncFromStorage, timeZone]);

  const handleCompletionFeedback = useCallback((durationMinutes: number) => {
    playTimerCompletionChime();

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      void ensureServiceWorkerRegistration().then((reg) => {
        if (reg && 'showNotification' in reg) {
          void reg
            .showNotification(studyPlanEs.timer.pushDoneTitle, {
              body: studyPlanEs.timer.pushDoneBody(durationMinutes),
              icon: '/icons/icon-192.png',
              badge: '/icons/icon-192.png',
              tag: 'duolanguage-timer-done',
            })
            .catch(() => undefined);
        }
      });
    }
  }, []);

  useEffect(() => {
    if (!hydrated || timerState.status !== 'running') {
      return;
    }

    const interval = window.setInterval(() => {
      const current = readRawStudyTimerState();
      if (current.status !== 'running') {
        return;
      }
      const { nextState, justCompleted } = advanceStudyTimerState(
        current,
        Date.now()
      );
      if (nextState !== current) {
        const delta = Math.max(
          0,
          nextState.elapsedSeconds - current.elapsedSeconds
        );
        prevElapsedRef.current = nextState.elapsedSeconds;
        if (delta > 0) {
          const updatedToday = addStudiedSecondsToday(delta, timeZone);
          setStudiedSecondsToday(updatedToday);
        }
        writeStudyTimerState(nextState);
        setTimerState(nextState);
        if (justCompleted) {
          handleCompletionFeedback(nextState.durationMinutes);
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [hydrated, timerState.status, timeZone, handleCompletionFeedback]);

  const startOrResume = useCallback(() => {
    const now = Date.now();
    const base = readStudyTimerState();
    let next: StudyTimerState;

    if (base.status === 'completed') {
      const fresh = createStudyTimerState(base.durationMinutes, base.mode);
      next = { ...fresh, status: 'running', lastTickAtMs: now };
    } else {
      next = { ...base, status: 'running', lastTickAtMs: now };
    }

    prevElapsedRef.current = next.elapsedSeconds;
    writeFloatingTimerVisible(true);
    writeStudyTimerState(next);
    setFloatingVisible(true);
    setTimerState(next);
  }, []);

  const pause = useCallback(() => {
    const now = Date.now();
    const base = readRawStudyTimerState();
    const { nextState, justCompleted } = advanceStudyTimerState(base, now);
    const delta = Math.max(0, nextState.elapsedSeconds - base.elapsedSeconds);
    if (delta > 0) {
      setStudiedSecondsToday(addStudiedSecondsToday(delta, timeZone));
    }
    const paused: StudyTimerState = {
      ...nextState,
      status: nextState.status === 'completed' ? 'completed' : 'paused',
      lastTickAtMs: null,
    };
    prevElapsedRef.current = paused.elapsedSeconds;
    writeStudyTimerState(paused);
    setTimerState(paused);
    if (justCompleted) {
      handleCompletionFeedback(paused.durationMinutes);
    }
  }, [timeZone, handleCompletionFeedback]);

  const reset = useCallback(
    (overrideMinutes?: number, overrideMode?: StudyTimerMode) => {
      const base = readStudyTimerState();
      const minutes = clampStudyDurationMinutes(
        overrideMinutes ?? base.durationMinutes
      );
      const mode = overrideMode ?? base.mode;
      const fresh = createStudyTimerState(minutes, mode);
      prevElapsedRef.current = 0;
      writeStudyTimerState(fresh);
      setTimerState(fresh);
    },
    []
  );

  const startWithDuration = useCallback(
    (durationMinutes: number, mode?: StudyTimerMode) => {
      const base = readStudyTimerState();
      const fresh = createStudyTimerState(
        clampStudyDurationMinutes(durationMinutes),
        mode ?? base.mode
      );
      const started: StudyTimerState = {
        ...fresh,
        status: 'running',
        lastTickAtMs: Date.now(),
      };
      prevElapsedRef.current = 0;
      writeFloatingTimerVisible(true);
      writeStudyTimerState(started);
      setFloatingVisible(true);
      setTimerState(started);
    },
    []
  );

  const setMode = useCallback((mode: StudyTimerMode) => {
    const base = readStudyTimerState();
    const fresh = createStudyTimerState(base.durationMinutes, mode);
    prevElapsedRef.current = 0;
    writeStudyTimerState(fresh);
    setTimerState(fresh);
  }, []);

  const toggleFloating = useCallback((visible: boolean) => {
    writeFloatingTimerVisible(visible);
    setFloatingVisible(visible);
  }, []);

  return {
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
  };
}
