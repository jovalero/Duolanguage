import {
  DEFAULT_STUDY_PLAN,
  advanceStudyTimerState,
  clampReminderHour,
  clampReminderMinute,
  clampStudyDurationMinutes,
  createStudyTimerState,
  normalizeStudyDays,
  type StudyPlanConfig,
  type StudyTimerMode,
  type StudyTimerState,
} from '@duolanguage/shared';
import { getLocalIsoDate } from './streak';

const PLAN_STORAGE_KEY = 'duolanguage:study-plan:v1';
const TIMER_STORAGE_KEY = 'duolanguage:study-timer:v1';
const TIMER_VISIBLE_KEY = 'duolanguage:study-timer-visible:v1';
const STUDIED_TODAY_KEY = 'duolanguage:study-minutes-today:v1';
export const STUDY_TIMER_EVENT = 'duolanguage:study-timer-change';
export const STUDY_PLAN_EVENT = 'duolanguage:study-plan-change';

interface StudiedTodayRecord {
  date: string;
  seconds: number;
}

export function readLocalStudyPlan(): StudyPlanConfig {
  if (typeof window === 'undefined') {
    return DEFAULT_STUDY_PLAN;
  }

  try {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_STUDY_PLAN;
    }
    const parsed = JSON.parse(raw) as Partial<StudyPlanConfig>;
    return {
      studyDays: normalizeStudyDays(parsed.studyDays),
      reminderHour: clampReminderHour(parsed.reminderHour),
      reminderMinute: clampReminderMinute(parsed.reminderMinute),
      studyDurationMinutes: clampStudyDurationMinutes(
        parsed.studyDurationMinutes
      ),
      reminderEnabled: Boolean(parsed.reminderEnabled),
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone.trim()
          ? parsed.timezone.trim()
          : DEFAULT_STUDY_PLAN.timezone,
    };
  } catch {
    return DEFAULT_STUDY_PLAN;
  }
}

export function writeLocalStudyPlan(
  patch: Partial<StudyPlanConfig>
): StudyPlanConfig {
  const current = readLocalStudyPlan();
  const next: StudyPlanConfig = {
    studyDays:
      patch.studyDays !== undefined
        ? normalizeStudyDays(patch.studyDays)
        : current.studyDays,
    reminderHour:
      patch.reminderHour !== undefined
        ? clampReminderHour(patch.reminderHour)
        : current.reminderHour,
    reminderMinute:
      patch.reminderMinute !== undefined
        ? clampReminderMinute(patch.reminderMinute)
        : current.reminderMinute,
    studyDurationMinutes:
      patch.studyDurationMinutes !== undefined
        ? clampStudyDurationMinutes(patch.studyDurationMinutes)
        : current.studyDurationMinutes,
    reminderEnabled:
      patch.reminderEnabled !== undefined
        ? Boolean(patch.reminderEnabled)
        : current.reminderEnabled,
    timezone:
      typeof patch.timezone === 'string' && patch.timezone.trim()
        ? patch.timezone.trim()
        : current.timezone,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(STUDY_PLAN_EVENT));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  return next;
}

export function readRawStudyTimerState(): StudyTimerState {
  const plan = readLocalStudyPlan();
  const fallback = createStudyTimerState(plan.studyDurationMinutes, 'countdown');

  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<StudyTimerState>;
    const mode: StudyTimerMode =
      parsed.mode === 'stopwatch' ? 'stopwatch' : 'countdown';
    const durationMinutes = clampStudyDurationMinutes(parsed.durationMinutes);
    const targetSeconds = durationMinutes * 60;
    const status =
      parsed.status === 'running' ||
      parsed.status === 'paused' ||
      parsed.status === 'completed'
        ? parsed.status
        : 'idle';

    return {
      mode,
      durationMinutes,
      targetSeconds,
      remainingSeconds:
        typeof parsed.remainingSeconds === 'number' &&
        Number.isFinite(parsed.remainingSeconds)
          ? Math.max(0, Math.floor(parsed.remainingSeconds))
          : targetSeconds,
      elapsedSeconds:
        typeof parsed.elapsedSeconds === 'number' &&
        Number.isFinite(parsed.elapsedSeconds)
          ? Math.max(0, Math.floor(parsed.elapsedSeconds))
          : 0,
      status,
      lastTickAtMs:
        typeof parsed.lastTickAtMs === 'number' &&
        Number.isFinite(parsed.lastTickAtMs)
          ? parsed.lastTickAtMs
          : null,
      completedNotified: Boolean(parsed.completedNotified),
    };
  } catch {
    return fallback;
  }
}

export function readStudyTimerState(): StudyTimerState {
  const raw = readRawStudyTimerState();
  const advanced = advanceStudyTimerState(raw, Date.now());
  return advanced.nextState;
}

export function writeStudyTimerState(state: StudyTimerState): StudyTimerState {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new Event(STUDY_TIMER_EVENT));
    } catch {
      // Ignore quota errors
    }
  }
  return state;
}

export function readFloatingTimerVisible(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(TIMER_VISIBLE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeFloatingTimerVisible(visible: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(TIMER_VISIBLE_KEY, visible ? 'true' : 'false');
    window.dispatchEvent(new Event(STUDY_TIMER_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function readStudiedSecondsToday(timeZone?: string): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  const today = getLocalIsoDate(timeZone);
  try {
    const raw = window.localStorage.getItem(STUDIED_TODAY_KEY);
    if (!raw) {
      return 0;
    }
    const parsed = JSON.parse(raw) as Partial<StudiedTodayRecord>;
    if (parsed.date !== today || typeof parsed.seconds !== 'number') {
      return 0;
    }
    return Math.max(0, Math.floor(parsed.seconds));
  } catch {
    return 0;
  }
}

export function addStudiedSecondsToday(
  deltaSeconds: number,
  timeZone?: string
): number {
  if (typeof window === 'undefined' || deltaSeconds <= 0) {
    return readStudiedSecondsToday(timeZone);
  }
  const today = getLocalIsoDate(timeZone);
  const nextSeconds =
    readStudiedSecondsToday(timeZone) + Math.floor(deltaSeconds);
  try {
    window.localStorage.setItem(
      STUDIED_TODAY_KEY,
      JSON.stringify({ date: today, seconds: nextSeconds })
    );
  } catch {
    // Ignore quota errors
  }
  return nextSeconds;
}

export function playTimerCompletionChime(): void {
  if (typeof window === 'undefined') {
    return;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return;
  }

  try {
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1000);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}
