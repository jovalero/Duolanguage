import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActivityHeatmap,
  buildReferralShareTargets,
  buildReferralShareUrl,
  computeAccuracyPct,
  filterFaqItems,
  getDisplayInitials,
  inspectUnsyncedLocalData,
  isEntitlementActive,
  isValidBirthDate,
  normalizeCouponCode,
  normalizeReferralCode,
  resolveAccountName,
} from './account';
import {
  normalizeDailyGoalLessons,
  normalizePreferredVoice,
  normalizeTextSize,
  normalizeThemeMode,
  parseLocalPreferences,
} from './preferences';
import { isIosDevice, selectVoiceFromList } from './audio';
import { HELP_FAQS } from '../i18n/account-es';

describe('account pure helpers', () => {
  it('computes initials preferring display name before email', () => {
    assert.equal(getDisplayInitials('Ana María', 'otro@example.com'), 'AM');
    assert.equal(getDisplayInitials('Lucas', 'lucas@example.com'), 'LU');
    assert.equal(getDisplayInitials(null, 'carlos.gomez@example.com'), 'CG');
  });

  it('resolves account display name instead of raw email and validates birth dates', () => {
    assert.deepEqual(resolveAccountName('Juan Valero', 'jrvalero2000@gmail.com'), {
      name: 'Juan Valero',
      hasCustomName: true,
    });
    assert.deepEqual(resolveAccountName(null, 'jrvalero2000@gmail.com'), {
      name: 'Jrvalero',
      hasCustomName: false,
    });
    assert.deepEqual(resolveAccountName('   ', 'carlos.gomez92@example.com'), {
      name: 'Carlos Gomez',
      hasCustomName: false,
    });

    assert.equal(isValidBirthDate('2000-05-14'), true);
    assert.equal(isValidBirthDate('1890-01-01'), false);
    assert.equal(isValidBirthDate('2099-01-01'), false);
    assert.equal(isValidBirthDate('bad-date'), false);
  });

  it('builds a 90-day activity heatmap in user timezone', () => {
    const result = buildActivityHeatmap({
      timestamps: [
        '2026-12-03T15:00:00.000Z',
        '2026-12-03T16:00:00.000Z',
        '2026-12-03T17:00:00.000Z',
        '2026-12-01T12:00:00.000Z',
        '2025-01-01T12:00:00.000Z',
      ],
      timeZone: 'America/Argentina/Buenos_Aires',
      todayIso: '2026-12-03',
      days: 90,
    });

    assert.equal(result.cells.length, 90);
    assert.equal(result.activeDays, 2);
    assert.equal(result.totalActions, 4);
    assert.equal(result.cells[result.cells.length - 1]?.dateIso, '2026-12-03');
    assert.equal(result.cells[result.cells.length - 1]?.intensity, 2);
  });

  it('calculates accuracy percentage cleanly', () => {
    assert.equal(computeAccuracyPct(0, 0), null);
    assert.equal(computeAccuracyPct(8, 2), 80);
    assert.equal(computeAccuracyPct(2, 1), 67);
  });

  it('normalizes coupon codes, checks entitlement expiry, and formats referral links', () => {
    assert.equal(normalizeCouponCode('  beta 2026 '), 'BETA2026');
    assert.equal(isEntitlementActive(null, 1_700_000_000_000), true);
    assert.equal(isEntitlementActive('2099-01-01T00:00:00.000Z', 1_700_000_000_000), true);
    assert.equal(isEntitlementActive('2020-01-01T00:00:00.000Z', 1_700_000_000_000), false);

    assert.equal(normalizeReferralCode(' ab-12cd 99xyz '), 'AB12CD99');
    const url = buildReferralShareUrl('https://duolanguage.vercel.app/', 'ABCD1234');
    assert.equal(url, 'https://duolanguage.vercel.app/login?ref=ABCD1234');
    const links = buildReferralShareTargets({
      shareUrl: url,
      code: 'ABCD1234',
      messageText: 'Hola!',
      emailSubject: 'Invitación',
    });
    assert.match(links.whatsappHref, /^https:\/\/wa\.me\/\?text=/);
    assert.match(links.telegramHref, /^https:\/\/t\.me\/share\/url\?/);
    assert.match(links.mailtoHref, /^mailto:\?subject=/);
  });

  it('keeps exactly 17 predefined FAQs and filters accent-insensitively', () => {
    assert.equal(HELP_FAQS.length, 17);
    const audioHits = filterFaqItems(HELP_FAQS, 'britanico');
    assert.ok(audioHits.some((item) => item.id === 'audio-accent'));
    const iphoneHits = filterFaqItems(HELP_FAQS, 'iPhone');
    assert.ok(iphoneHits.some((item) => item.id === 'install-iphone'));
  });

  it('detects unsynced local reviews or guest lessons before sign-out', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null };

    assert.equal(inspectUnsyncedLocalData(storage).hasAnyUnsynced, false);

    map.set('duolanguage:pending-reviews:v1', JSON.stringify([{ id: 1 }, { id: 2 }]));
    const withReviews = inspectUnsyncedLocalData(storage);
    assert.equal(withReviews.hasAnyUnsynced, true);
    assert.equal(withReviews.unsyncedReviewsCount, 2);
    assert.equal(withReviews.guestLessonsCount, 0);
  });
});

describe('preferences helpers', () => {
  it('validates voice, text size, daily goal, theme, and fallback parsing', () => {
    assert.equal(normalizePreferredVoice('uk'), 'uk');
    assert.equal(normalizePreferredVoice('invalid'), 'auto');
    assert.equal(normalizeTextSize('xlarge'), 'xlarge');
    assert.equal(normalizeTextSize('bad'), 'normal');
    assert.equal(normalizeDailyGoalLessons(25), 10);
    assert.equal(normalizeDailyGoalLessons(0), 1);
    assert.equal(normalizeThemeMode('dark'), 'dark');
    assert.equal(normalizeThemeMode('unknown'), 'light');

    const parsed = parseLocalPreferences(
      JSON.stringify({
        preferredVoice: 'us',
        reduceMotion: true,
        textSize: 'large',
        dailyGoalLessons: 3,
        theme: 'dark',
      })
    );
    assert.deepEqual(parsed, {
      preferredVoice: 'us',
      reduceMotion: true,
      textSize: 'large',
      dailyGoalLessons: 3,
      theme: 'dark',
    });

    const parsedDefaults = parseLocalPreferences(JSON.stringify({}));
    assert.equal(parsedDefaults.theme, 'light');
  });

  it('prefers local offline English voices and respects underscore locale tags', () => {
    const voices = [
      { name: 'Google US English', lang: 'en-US', localService: false },
      { name: 'Google UK English Female', lang: 'en-GB', localService: false },
      { name: 'Microsoft Zira - English (United States)', lang: 'en_US', localService: true },
      { name: 'Daniel', lang: 'en_GB', localService: true },
    ];

    assert.equal(selectVoiceFromList(voices, 'en-US')?.name, 'Microsoft Zira - English (United States)');
    assert.equal(selectVoiceFromList(voices, 'en-GB')?.name, 'Daniel');
    assert.equal(selectVoiceFromList([], 'en-US'), null);
  });

  it('detects iPhone, iPad, and iPadOS desktop-mode user agents accurately', () => {
    assert.equal(
      isIosDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15'),
      true
    );
    assert.equal(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5), true);
    assert.equal(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0), false);
    assert.equal(isIosDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 'Linux armv81', 5), false);
  });
});
