export type WeekdayNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const ORDERED_STUDY_DAYS: readonly WeekdayNumber[] = [
  1, 2, 3, 4, 5, 6, 0,
];

export const WEEKDAY_METADATA: Record<
  WeekdayNumber,
  { short: string; full: string }
> = {
  1: { short: 'lun.', full: 'lunes' },
  2: { short: 'mar.', full: 'martes' },
  3: { short: 'mié.', full: 'miércoles' },
  4: { short: 'jue.', full: 'jueves' },
  5: { short: 'vie.', full: 'viernes' },
  6: { short: 'sáb.', full: 'sábado' },
  0: { short: 'dom.', full: 'domingo' },
};

export const STUDY_DURATION_PRESETS = [5, 10, 15, 20, 30, 45, 60] as const;

export const MIN_STUDY_DURATION_MINUTES = 5;
export const MAX_STUDY_DURATION_MINUTES = 180;
export const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

export interface StudyPlanConfig {
  studyDays: WeekdayNumber[];
  reminderHour: number;
  reminderMinute: number;
  studyDurationMinutes: number;
  reminderEnabled: boolean;
  timezone: string;
}

export const DEFAULT_STUDY_PLAN: StudyPlanConfig = {
  studyDays: [...ORDERED_STUDY_DAYS],
  reminderHour: 19,
  reminderMinute: 0,
  studyDurationMinutes: 15,
  reminderEnabled: false,
  timezone: DEFAULT_TIMEZONE,
};

export function normalizeStudyDays(raw: unknown): WeekdayNumber[] {
  if (!Array.isArray(raw)) {
    return [...ORDERED_STUDY_DAYS];
  }

  const valid = new Set<WeekdayNumber>();
  for (const item of raw) {
    const num = typeof item === 'number' ? item : Number(item);
    if (Number.isInteger(num) && num >= 0 && num <= 6) {
      valid.add(num as WeekdayNumber);
    }
  }

  return ORDERED_STUDY_DAYS.filter((day) => valid.has(day));
}

export function toggleStudyDay(
  currentDays: readonly WeekdayNumber[],
  day: WeekdayNumber
): WeekdayNumber[] {
  const exists = currentDays.includes(day);
  const next = exists
    ? currentDays.filter((item) => item !== day)
    : [...currentDays, day];
  return ORDERED_STUDY_DAYS.filter((d) => next.includes(d));
}

export function clampReminderHour(hour: unknown): number {
  const parsed = typeof hour === 'number' ? hour : Number(hour);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_STUDY_PLAN.reminderHour;
  }
  return Math.max(0, Math.min(23, Math.round(parsed)));
}

export function clampReminderMinute(minute: unknown): number {
  const parsed = typeof minute === 'number' ? minute : Number(minute);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_STUDY_PLAN.reminderMinute;
  }
  return Math.max(0, Math.min(59, Math.round(parsed)));
}

export function clampStudyDurationMinutes(minutes: unknown): number {
  const parsed = typeof minutes === 'number' ? minutes : Number(minutes);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_STUDY_PLAN.studyDurationMinutes;
  }
  return Math.max(
    MIN_STUDY_DURATION_MINUTES,
    Math.min(MAX_STUDY_DURATION_MINUTES, Math.round(parsed))
  );
}

export function stepHour(hour: number, delta: 1 | -1): number {
  return (clampReminderHour(hour) + delta + 24) % 24;
}

export function stepMinute(minute: number, delta: 1 | -1, step = 5): number {
  const safeStep = Math.max(1, Math.min(30, Math.round(step)));
  return (clampReminderMinute(minute) + delta * safeStep + 60) % 60;
}

export function formatTimeHHMM(hour: number, minute: number): string {
  const hh = String(clampReminderHour(hour)).padStart(2, '0');
  const mm = String(clampReminderMinute(minute)).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatStudyDaysSummary(studyDays: readonly WeekdayNumber[]): string {
  const normalized = normalizeStudyDays(studyDays);
  if (normalized.length === 0) {
    return 'Sin días elegidos';
  }
  if (normalized.length === 7) {
    return 'Todos los días';
  }
  const weekdaysKey = normalized.join(',');
  if (weekdaysKey === '1,2,3,4,5') {
    return 'Lunes a viernes';
  }
  if (weekdaysKey === '6,0') {
    return 'Fines de semana';
  }
  return normalized.map((day) => WEEKDAY_METADATA[day].short).join(' · ');
}

const EN_WEEKDAY_TO_INDEX: Record<string, WeekdayNumber> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface LocalScheduleSnapshot {
  localDate: string;
  weekday: WeekdayNumber;
  hour: number;
  minute: number;
  totalMinutes: number;
}

export function getLocalScheduleSnapshot(
  now: Date,
  timeZone: string = DEFAULT_TIMEZONE
): LocalScheduleSnapshot {
  const safeZone = timeZone?.trim() || DEFAULT_TIMEZONE;

  const formatWithZone = (tz: string): LocalScheduleSnapshot => {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });

    const parts = formatter.formatToParts(now);
    const map = new Map(parts.map((part) => [part.type, part.value]));
    const year = map.get('year') ?? String(now.getUTCFullYear());
    const month = map.get('month') ?? String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = map.get('day') ?? String(now.getUTCDate()).padStart(2, '0');
    const rawHour = Number(map.get('hour') ?? '0');
    const hour = rawHour === 24 ? 0 : Math.max(0, Math.min(23, rawHour));
    const minute = Math.max(0, Math.min(59, Number(map.get('minute') ?? '0')));
    const weekdayName = map.get('weekday') ?? 'Mon';
    const weekday = EN_WEEKDAY_TO_INDEX[weekdayName] ?? 1;

    return {
      localDate: `${year}-${month}-${day}`,
      weekday,
      hour,
      minute,
      totalMinutes: hour * 60 + minute,
    };
  };

  try {
    return formatWithZone(safeZone);
  } catch {
    return formatWithZone(DEFAULT_TIMEZONE);
  }
}

export type ReminderMatchReason =
  | 'disabled'
  | 'no_days'
  | 'already_sent_today'
  | 'wrong_day'
  | 'not_time_yet'
  | 'window_passed'
  | 'due';

export interface ReminderEvaluationInput {
  reminderEnabled: boolean;
  studyDays: readonly number[];
  reminderHour: number;
  reminderMinute: number;
  timezone: string;
  lastReminderSentDate: string | null;
}

export function shouldSendStudyReminder(
  plan: ReminderEvaluationInput,
  now: Date = new Date(),
  windowMinutes = 45
): { due: boolean; localDate: string; reason: ReminderMatchReason } {
  const local = getLocalScheduleSnapshot(now, plan.timezone);

  if (!plan.reminderEnabled) {
    return { due: false, localDate: local.localDate, reason: 'disabled' };
  }

  const normalizedDays = normalizeStudyDays(plan.studyDays);
  if (normalizedDays.length === 0) {
    return { due: false, localDate: local.localDate, reason: 'no_days' };
  }

  if (plan.lastReminderSentDate === local.localDate) {
    return {
      due: false,
      localDate: local.localDate,
      reason: 'already_sent_today',
    };
  }

  if (!normalizedDays.includes(local.weekday)) {
    return { due: false, localDate: local.localDate, reason: 'wrong_day' };
  }

  const targetTotal =
    clampReminderHour(plan.reminderHour) * 60 +
    clampReminderMinute(plan.reminderMinute);
  const elapsedMinutesSinceTarget = local.totalMinutes - targetTotal;

  if (elapsedMinutesSinceTarget < 0) {
    return { due: false, localDate: local.localDate, reason: 'not_time_yet' };
  }

  if (elapsedMinutesSinceTarget > Math.max(1, windowMinutes)) {
    return { due: false, localDate: local.localDate, reason: 'window_passed' };
  }

  return { due: true, localDate: local.localDate, reason: 'due' };
}

export type StudyTimerMode = 'countdown' | 'stopwatch';
export type StudyTimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface StudyTimerState {
  mode: StudyTimerMode;
  durationMinutes: number;
  targetSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  status: StudyTimerStatus;
  lastTickAtMs: number | null;
  completedNotified: boolean;
}

export function createStudyTimerState(
  durationMinutes: number,
  mode: StudyTimerMode = 'countdown'
): StudyTimerState {
  const safeMinutes = clampStudyDurationMinutes(durationMinutes);
  const targetSeconds = safeMinutes * 60;
  return {
    mode,
    durationMinutes: safeMinutes,
    targetSeconds,
    remainingSeconds: mode === 'countdown' ? targetSeconds : 0,
    elapsedSeconds: 0,
    status: 'idle',
    lastTickAtMs: null,
    completedNotified: false,
  };
}

export function advanceStudyTimerState(
  state: StudyTimerState,
  nowMs: number
): { nextState: StudyTimerState; justCompleted: boolean } {
  if (state.status !== 'running' || state.lastTickAtMs === null) {
    return { nextState: state, justCompleted: false };
  }

  const deltaSeconds = Math.floor(Math.max(0, nowMs - state.lastTickAtMs) / 1000);
  if (deltaSeconds <= 0) {
    return { nextState: state, justCompleted: false };
  }

  const advancedTickMs = state.lastTickAtMs + deltaSeconds * 1000;

  if (state.mode === 'countdown') {
    const nextRemaining = Math.max(0, state.remainingSeconds - deltaSeconds);
    const actualUsed = state.remainingSeconds - nextRemaining;
    const nextElapsed = state.elapsedSeconds + actualUsed;
    const reachedZero = nextRemaining === 0;

    return {
      nextState: {
        ...state,
        remainingSeconds: nextRemaining,
        elapsedSeconds: nextElapsed,
        status: reachedZero ? 'completed' : 'running',
        lastTickAtMs: reachedZero ? null : advancedTickMs,
        completedNotified: state.completedNotified || reachedZero,
      },
      justCompleted: reachedZero && !state.completedNotified,
    };
  }

  // Stopwatch mode: counts up without stopping, emits milestone once when reaching targetSeconds
  const nextElapsed = state.elapsedSeconds + deltaSeconds;
  const reachedTargetNow =
    !state.completedNotified &&
    state.targetSeconds > 0 &&
    nextElapsed >= state.targetSeconds;

  return {
    nextState: {
      ...state,
      elapsedSeconds: nextElapsed,
      lastTickAtMs: advancedTickMs,
      completedNotified: state.completedNotified || reachedTargetNow,
    },
    justCompleted: reachedTargetNow,
  };
}

export function computeTimerProgressPct(state: StudyTimerState): number {
  if (state.targetSeconds <= 0) {
    return 0;
  }
  const pct = Math.round((state.elapsedSeconds / state.targetSeconds) * 100);
  return Math.max(0, Math.min(100, pct));
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
