import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceStudyTimerState,
  clampReminderHour,
  clampReminderMinute,
  clampStudyDurationMinutes,
  computeTimerProgressPct,
  createStudyTimerState,
  formatStudyDaysSummary,
  formatTimeHHMM,
  formatTimerClock,
  normalizeStudyDays,
  shouldSendStudyReminder,
  stepHour,
  stepMinute,
  toggleStudyDay,
} from './study-plan';

describe('study-plan shared helpers', () => {
  it('normalizes and toggles study days in Monday-first order', () => {
    assert.deepEqual(normalizeStudyDays(null), [1, 2, 3, 4, 5, 6, 0]);
    assert.deepEqual(normalizeStudyDays([0, 3, 1, 3, 99, -1]), [1, 3, 0]);
    assert.deepEqual(toggleStudyDay([1, 2, 3], 2), [1, 3]);
    assert.deepEqual(toggleStudyDay([1, 3], 0), [1, 3, 0]);
    assert.equal(formatStudyDaysSummary([1, 2, 3, 4, 5]), 'Lunes a viernes');
    assert.equal(formatStudyDaysSummary([6, 0]), 'Fines de semana');
    assert.equal(formatStudyDaysSummary([]), 'Sin días elegidos');
  });

  it('clamps and steps reminder hours, minutes, and study duration', () => {
    assert.equal(clampReminderHour(-4), 0);
    assert.equal(clampReminderHour(29), 23);
    assert.equal(clampReminderMinute(65), 59);
    assert.equal(clampStudyDurationMinutes(2), 5);
    assert.equal(clampStudyDurationMinutes(250), 180);
    assert.equal(stepHour(0, -1), 23);
    assert.equal(stepHour(23, 1), 0);
    assert.equal(stepMinute(0, -1, 5), 55);
    assert.equal(stepMinute(55, 1, 5), 0);
    assert.equal(formatTimeHHMM(1, 15), '01:15');
  });

  it('evaluates reminder schedules in the user timezone with idempotent daily deduplication', () => {
    // 2026-12-21 is Monday. 22:20 UTC = 19:20 in America/Argentina/Buenos_Aires (UTC-3).
    const monday1920Arg = new Date('2026-12-21T22:20:00Z');

    const dueRes = shouldSendStudyReminder(
      {
        reminderEnabled: true,
        studyDays: [1, 3, 5],
        reminderHour: 19,
        reminderMinute: 15,
        timezone: 'America/Argentina/Buenos_Aires',
        lastReminderSentDate: null,
      },
      monday1920Arg,
      45
    );
    assert.equal(dueRes.due, true);
    assert.equal(dueRes.reason, 'due');
    assert.equal(dueRes.localDate, '2026-12-21');

    const dupRes = shouldSendStudyReminder(
      {
        reminderEnabled: true,
        studyDays: [1, 3, 5],
        reminderHour: 19,
        reminderMinute: 15,
        timezone: 'America/Argentina/Buenos_Aires',
        lastReminderSentDate: '2026-12-21',
      },
      monday1920Arg,
      45
    );
    assert.equal(dupRes.due, false);
    assert.equal(dupRes.reason, 'already_sent_today');

    const wrongDayRes = shouldSendStudyReminder(
      {
        reminderEnabled: true,
        studyDays: [2, 4],
        reminderHour: 19,
        reminderMinute: 15,
        timezone: 'America/Argentina/Buenos_Aires',
        lastReminderSentDate: null,
      },
      monday1920Arg,
      45
    );
    assert.equal(wrongDayRes.due, false);
    assert.equal(wrongDayRes.reason, 'wrong_day');

    const tooEarlyRes = shouldSendStudyReminder(
      {
        reminderEnabled: true,
        studyDays: [1],
        reminderHour: 19,
        reminderMinute: 30,
        timezone: 'America/Argentina/Buenos_Aires',
        lastReminderSentDate: null,
      },
      monday1920Arg,
      45
    );
    assert.equal(tooEarlyRes.due, false);
    assert.equal(tooEarlyRes.reason, 'not_time_yet');
  });

  it('advances countdown and stopwatch study timer accurately across ticks', () => {
    const startMs = 1_700_000_000_000;
    const base = {
      ...createStudyTimerState(10, 'countdown'),
      status: 'running' as const,
      lastTickAtMs: startMs,
    };

    const mid = advanceStudyTimerState(base, startMs + 125_000);
    assert.equal(mid.justCompleted, false);
    assert.equal(mid.nextState.remainingSeconds, 475);
    assert.equal(mid.nextState.elapsedSeconds, 125);
    assert.equal(computeTimerProgressPct(mid.nextState), 21);

    const end = advanceStudyTimerState(mid.nextState, startMs + 700_000);
    assert.equal(end.justCompleted, true);
    assert.equal(end.nextState.status, 'completed');
    assert.equal(end.nextState.remainingSeconds, 0);
    assert.equal(formatTimerClock(3665), '01:01:05');
    assert.equal(formatTimerClock(75), '01:15');
  });
});
