'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Loader2,
  Play,
  Send,
} from 'lucide-react';
import {
  MAX_STUDY_DURATION_MINUTES,
  MIN_STUDY_DURATION_MINUTES,
  ORDERED_STUDY_DAYS,
  STUDY_DURATION_PRESETS,
  WEEKDAY_METADATA,
  clampReminderHour,
  clampReminderMinute,
  clampStudyDurationMinutes,
  formatStudyDaysSummary,
  formatTimeHHMM,
  normalizeStudyDays,
  stepHour,
  stepMinute,
  toggleStudyDay,
  type StudyPlanConfig,
  type WeekdayNumber,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import {
  getPushPermissionState,
  sendTestPushNotification,
  subscribeToStudyPush,
  unsubscribeFromStudyPush,
  type PushPermissionState,
} from '@/lib/push-notifications';
import { writeLocalStudyPlan } from '@/lib/study-timer-storage';
import { studyPlanEs } from '@/i18n/study-plan-es';

const TIMEZONE_OPTIONS = [
  'America/Argentina/Buenos_Aires',
  'America/Mexico_City',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Montevideo',
  'America/Caracas',
  'America/New_York',
  'Europe/Madrid',
];

export interface StudyPlanConfiguratorProps {
  userId: string | null;
  initialPlan: StudyPlanConfig;
  onStartTimerWithDuration?: (durationMinutes: number) => void;
  onPlanSaved?: (saved: StudyPlanConfig) => void;
  compact?: boolean;
}

export function StudyPlanConfigurator({
  userId,
  initialPlan,
  onStartTimerWithDuration,
  onPlanSaved,
  compact = false,
}: StudyPlanConfiguratorProps) {
  const [studyDays, setStudyDays] = useState<WeekdayNumber[]>(() =>
    normalizeStudyDays(initialPlan.studyDays)
  );
  const [reminderHour, setReminderHour] = useState<number>(() =>
    clampReminderHour(initialPlan.reminderHour)
  );
  const [reminderMinute, setReminderMinute] = useState<number>(() =>
    clampReminderMinute(initialPlan.reminderMinute)
  );
  const [studyDurationMinutes, setStudyDurationMinutes] = useState<number>(
    () => clampStudyDurationMinutes(initialPlan.studyDurationMinutes)
  );
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(
    initialPlan.reminderEnabled
  );
  const [timezone, setTimezone] = useState<string>(initialPlan.timezone);

  const [timeInfoOpen, setTimeInfoOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [subscribingPush, setSubscribingPush] = useState(false);
  const [permissionState, setPermissionState] =
    useState<PushPermissionState>('default');
  const [pushWarning, setPushWarning] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const infoId = useId();
  const durationInputId = useId();
  const timezoneId = useId();

  useEffect(() => {
    setPermissionState(getPushPermissionState());
  }, []);

  const applyDaysPreset = (days: readonly WeekdayNumber[]) => {
    setStudyDays([...days]);
    setStatusMessage(null);
  };

  const handleToggleDay = (day: WeekdayNumber) => {
    setStudyDays((prev) => toggleStudyDay(prev, day));
    setStatusMessage(null);
  };

  const handleHourInput = (raw: string) => {
    if (raw === '') {
      setReminderHour(0);
      return;
    }
    const parsed = Number(raw.replace(/\D/g, ''));
    if (Number.isFinite(parsed)) {
      setReminderHour(clampReminderHour(parsed));
    }
  };

  const handleMinuteInput = (raw: string) => {
    if (raw === '') {
      setReminderMinute(0);
      return;
    }
    const parsed = Number(raw.replace(/\D/g, ''));
    if (Number.isFinite(parsed)) {
      setReminderMinute(clampReminderMinute(parsed));
    }
  };

  const handleToggleNotifications = async (nextChecked: boolean) => {
    setStatusMessage(null);
    setPushWarning(null);

    if (!nextChecked) {
      setReminderEnabled(false);
      if (userId) {
        await unsubscribeFromStudyPush();
      }
      writeLocalStudyPlan({
        studyDays,
        reminderHour,
        reminderMinute,
        studyDurationMinutes,
        reminderEnabled: false,
        timezone,
      });
      return;
    }

    if (!userId) {
      setPushWarning(studyPlanEs.guestBanner.description);
      return;
    }

    setSubscribingPush(true);
    try {
      const subResult = await subscribeToStudyPush();
      setPermissionState(getPushPermissionState());

      if (!subResult.ok) {
        setReminderEnabled(false);
        setPushWarning(subResult.message);
        return;
      }

      setReminderEnabled(true);
    } finally {
      setSubscribingPush(false);
    }
  };

  const handleTestPush = async () => {
    setTestingPush(true);
    setPushWarning(null);
    setStatusMessage(null);
    try {
      const res = await sendTestPushNotification();
      if (res.ok) {
        setStatusMessage({ type: 'success', text: res.message });
      } else {
        setPushWarning(res.message);
      }
    } finally {
      setTestingPush(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (reminderEnabled && studyDays.length === 0) {
      setStatusMessage({
        type: 'error',
        text: studyPlanEs.validationNoDays,
      });
      return;
    }

    const nextConfig: StudyPlanConfig = {
      studyDays: normalizeStudyDays(studyDays),
      reminderHour: clampReminderHour(reminderHour),
      reminderMinute: clampReminderMinute(reminderMinute),
      studyDurationMinutes: clampStudyDurationMinutes(studyDurationMinutes),
      reminderEnabled: Boolean(userId && reminderEnabled),
      timezone,
    };

    setSaving(true);
    try {
      writeLocalStudyPlan(nextConfig);

      if (!userId) {
        setStatusMessage({
          type: 'success',
          text: studyPlanEs.savePlanLocalOnly,
        });
        onPlanSaved?.(nextConfig);
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.from('user_profiles').upsert(
        {
          user_id: userId,
          study_days: nextConfig.studyDays,
          reminder_hour: nextConfig.reminderHour,
          reminder_minute: nextConfig.reminderMinute,
          study_duration_minutes: nextConfig.studyDurationMinutes,
          reminder_enabled: nextConfig.reminderEnabled,
          timezone: nextConfig.timezone,
        },
        { onConflict: 'user_id' }
      );

      if (error) {
        setStatusMessage({
          type: 'error',
          text: error.message || 'No se pudo guardar tu plan de estudio.',
        });
        return;
      }

      setStatusMessage({
        type: 'success',
        text: `${studyPlanEs.savePlanSuccess} (${formatStudyDaysSummary(nextConfig.studyDays)} · ${formatTimeHHMM(nextConfig.reminderHour, nextConfig.reminderMinute)} · ${nextConfig.studyDurationMinutes} min)`,
      });
      onPlanSaved?.(nextConfig);
    } finally {
      setSaving(false);
    }
  };

  const notificationStatusBadge = (() => {
    if (permissionState === 'denied') {
      return {
        icon: BellOff,
        text: studyPlanEs.notificationsCard.statusBlocked,
        tone: 'text-amber-700',
      };
    }
    if (reminderEnabled && userId) {
      return {
        icon: Bell,
        text: studyPlanEs.notificationsCard.statusActive,
        tone: 'text-emerald-700',
      };
    }
    return {
      icon: BellOff,
      text: studyPlanEs.notificationsCard.statusPaused,
      tone: 'text-slate-600',
    };
  })();

  const StatusBellIcon = notificationStatusBadge.icon;

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      {!userId ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-extrabold text-amber-950">
              {studyPlanEs.guestBanner.title}
            </p>
            <p className="mt-0.5 text-xs text-amber-900">
              {studyPlanEs.guestBanner.description}
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            {studyPlanEs.guestBanner.cta}
          </Link>
        </div>
      ) : null}

      {/* 1. Días de la semana (Busuu style circles + labels) */}
      <section aria-labelledby="study-days-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="study-days-heading"
            className={
              compact
                ? 'text-base font-extrabold text-slate-900'
                : 'text-lg font-extrabold text-slate-900 sm:text-xl'
            }
          >
            {studyPlanEs.daysQuestion}
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
            {formatStudyDaysSummary(studyDays)}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {ORDERED_STUDY_DAYS.map((day) => {
            const selected = studyDays.includes(day);
            const meta = WEEKDAY_METADATA[day];
            return (
              <button
                key={day}
                type="button"
                aria-pressed={selected}
                aria-label={`${meta.full}${selected ? ' seleccionado' : ''}`}
                onClick={() => handleToggleDay(day)}
                className="group flex flex-col items-center gap-1.5 rounded-xl py-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-sm font-bold transition ${
                    selected
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                      : 'border-slate-300 bg-white text-slate-400 group-hover:border-emerald-400'
                  }`}
                >
                  {selected ? (
                    <Check aria-hidden="true" className="h-5 w-5 stroke-[2.75]" />
                  ) : (
                    <span className="text-xs font-bold uppercase">
                      {meta.short.slice(0, 1)}
                    </span>
                  )}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    selected ? 'text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {meta.short}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyDaysPreset(ORDERED_STUDY_DAYS)}
            className="min-h-9 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            {studyPlanEs.dayPresets.all}
          </button>
          <button
            type="button"
            onClick={() => applyDaysPreset([1, 2, 3, 4, 5])}
            className="min-h-9 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            {studyPlanEs.dayPresets.weekdays}
          </button>
          <button
            type="button"
            onClick={() => applyDaysPreset([6, 0])}
            className="min-h-9 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            {studyPlanEs.dayPresets.weekends}
          </button>
        </div>
      </section>

      {/* 2. Hora del día (Busuu style two numeric boxes + steppers + info icon) */}
      <section aria-labelledby="study-time-heading" className="space-y-3">
        <h2
          id="study-time-heading"
          className={
            compact
              ? 'text-base font-extrabold text-slate-900'
              : 'text-lg font-extrabold text-slate-900 sm:text-xl'
          }
        >
          {studyPlanEs.timeQuestion}
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          {/* Hour stepper box */}
          <div className="flex items-center rounded-2xl border border-slate-300 bg-white px-2 py-1 shadow-xs">
            <label htmlFor="study-plan-hour" className="sr-only">
              {studyPlanEs.hourLabel}
            </label>
            <input
              id="study-plan-hour"
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={String(reminderHour).padStart(2, '0')}
              onChange={(e) => handleHourInput(e.target.value)}
              className="w-14 bg-transparent py-2 text-center text-lg font-bold text-slate-900 tabular-nums focus:outline-none"
            />
            <div className="flex flex-col border-l border-slate-200 pl-1">
              <button
                type="button"
                aria-label={studyPlanEs.increaseHour}
                onClick={() => setReminderHour((h) => stepHour(h, 1))}
                className="flex h-6 w-8 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <ChevronUp aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={studyPlanEs.decreaseHour}
                onClick={() => setReminderHour((h) => stepHour(h, -1))}
                className="flex h-6 w-8 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <ChevronDown aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>

          <span
            aria-hidden="true"
            className="text-xl font-extrabold text-slate-400"
          >
            :
          </span>

          {/* Minute stepper box */}
          <div className="flex items-center rounded-2xl border border-slate-300 bg-white px-2 py-1 shadow-xs">
            <label htmlFor="study-plan-minute" className="sr-only">
              {studyPlanEs.minuteLabel}
            </label>
            <input
              id="study-plan-minute"
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={String(reminderMinute).padStart(2, '0')}
              onChange={(e) => handleMinuteInput(e.target.value)}
              className="w-14 bg-transparent py-2 text-center text-lg font-bold text-slate-900 tabular-nums focus:outline-none"
            />
            <div className="flex flex-col border-l border-slate-200 pl-1">
              <button
                type="button"
                aria-label={studyPlanEs.increaseMinute}
                onClick={() => setReminderMinute((m) => stepMinute(m, 1, 5))}
                className="flex h-6 w-8 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <ChevronUp aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={studyPlanEs.decreaseMinute}
                onClick={() => setReminderMinute((m) => stepMinute(m, -1, 5))}
                className="flex h-6 w-8 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <ChevronDown aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            aria-label={studyPlanEs.timeInfoLabel}
            aria-expanded={timeInfoOpen}
            aria-controls={infoId}
            onClick={() => setTimeInfoOpen((prev) => !prev)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-emerald-700 shadow-xs transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Info aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {timeInfoOpen ? (
          <div
            id={infoId}
            className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700"
          >
            <p>{studyPlanEs.timeInfoBody(timezone)}</p>
            <div>
              <label
                htmlFor={timezoneId}
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                {studyPlanEs.timezoneLabel}
              </label>
              <select
                id={timezoneId}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                {Array.from(new Set([timezone, ...TIMEZONE_OPTIONS])).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
      </section>

      {/* 3. Duración deseada del plan -> conecta directo con el cronómetro */}
      <section aria-labelledby="study-duration-heading" className="space-y-3">
        <div>
          <h2
            id="study-duration-heading"
            className={
              compact
                ? 'text-base font-extrabold text-slate-900'
                : 'text-lg font-extrabold text-slate-900 sm:text-xl'
            }
          >
            {studyPlanEs.durationQuestion}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {studyPlanEs.durationHelper}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {STUDY_DURATION_PRESETS.map((minutes) => {
            const active = studyDurationMinutes === minutes;
            return (
              <button
                key={minutes}
                type="button"
                aria-pressed={active}
                onClick={() => setStudyDurationMinutes(minutes)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                  active
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                <span>
                  {minutes} {studyPlanEs.durationMinutesSuffix}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <label
              htmlFor={durationInputId}
              className="mb-1 block text-xs font-bold text-slate-700"
            >
              {studyPlanEs.durationCustomLabel}
            </label>
            <input
              id={durationInputId}
              type="number"
              min={MIN_STUDY_DURATION_MINUTES}
              max={MAX_STUDY_DURATION_MINUTES}
              value={studyDurationMinutes}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed)) {
                  setStudyDurationMinutes(clampStudyDurationMinutes(parsed));
                }
              }}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 tabular-nums"
            />
          </div>

          {onStartTimerWithDuration ? (
            <button
              type="button"
              onClick={() => onStartTimerWithDuration(studyDurationMinutes)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-emerald-50 px-4 py-2 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              <Play aria-hidden="true" className="h-4 w-4" />
              <span>
                Iniciar cronómetro de {studyDurationMinutes} min
              </span>
            </button>
          ) : null}
        </div>
      </section>

      {/* 4. Tarjeta de Notificaciones (matching screenshot) */}
      <section aria-label={studyPlanEs.notificationsCard.title} className="space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900">
                  {studyPlanEs.notificationsCard.title}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold ${notificationStatusBadge.tone}`}
                >
                  <StatusBellIcon aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{notificationStatusBadge.text}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {studyPlanEs.notificationsCard.description}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {subscribingPush ? (
                <Loader2
                  aria-hidden="true"
                  className="h-5 w-5 animate-spin text-emerald-700"
                />
              ) : null}
              <input
                type="checkbox"
                checked={reminderEnabled}
                disabled={subscribingPush || !userId}
                onChange={(e) => void handleToggleNotifications(e.target.checked)}
                aria-label={studyPlanEs.notificationsCard.description}
                className="h-6 w-6 cursor-pointer rounded border-slate-300 accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </label>

          {userId && reminderEnabled ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <p className="text-[11px] text-slate-500">
                {studyPlanEs.notificationsCard.iosHint}
              </p>
              <button
                type="button"
                disabled={testingPush}
                onClick={() => void handleTestPush()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <Send aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  {testingPush
                    ? studyPlanEs.notificationsCard.testingButton
                    : studyPlanEs.notificationsCard.testButton}
                </span>
              </button>
            </div>
          ) : null}
        </div>

        {pushWarning ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950"
          >
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            />
            <span>{pushWarning}</span>
          </div>
        ) : null}
      </section>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            statusMessage.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:w-auto"
      >
        {saving ? studyPlanEs.savingPlanCta : studyPlanEs.savePlanCta}
      </button>
    </form>
  );
}
