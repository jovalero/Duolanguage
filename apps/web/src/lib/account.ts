import { getUserInitials } from './navigation';
import { getLocalIsoDate } from './streak';

export const PENDING_REVIEWS_STORAGE_KEY = 'duolanguage:pending-reviews:v1';
export const PENDING_ATTEMPTS_KEY_FOR_SUMMARY = 'duolanguage:pending-attempts:v1';
export const PENDING_REFERRAL_STORAGE_KEY = 'duolanguage:pending-ref:v1';

export type AvatarKey =
  | 'owl'
  | 'book'
  | 'compass'
  | 'sparkles'
  | 'flame'
  | 'award'
  | 'globe'
  | 'graduation';

export const ACCOUNT_AVATAR_KEYS: readonly AvatarKey[] = [
  'owl',
  'book',
  'compass',
  'sparkles',
  'flame',
  'award',
  'globe',
  'graduation',
] as const;

export function isValidAvatarKey(value: string | null | undefined): value is AvatarKey {
  return Boolean(value && (ACCOUNT_AVATAR_KEYS as readonly string[]).includes(value));
}

export type LearningGoalCode =
  | 'travel'
  | 'work'
  | 'studies'
  | 'relocation'
  | 'culture'
  | 'other';

export const LEARNING_GOAL_CODES: readonly LearningGoalCode[] = [
  'travel',
  'work',
  'studies',
  'relocation',
  'culture',
  'other',
] as const;

export function isValidLearningGoal(
  value: string | null | undefined
): value is LearningGoalCode {
  return Boolean(
    value && (LEARNING_GOAL_CODES as readonly string[]).includes(value)
  );
}

export function isValidBirthDate(raw: string | null | undefined): boolean {
  if (!raw) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  const todayIso = new Date().toISOString().slice(0, 10);
  return raw >= '1910-01-01' && raw <= todayIso;
}

export function resolveAccountName(
  displayName: string | null | undefined,
  email: string | null | undefined
): { name: string; hasCustomName: boolean } {
  const cleanName = displayName?.trim();
  if (cleanName) {
    return { name: cleanName, hasCustomName: true };
  }

  const cleanEmail = email?.trim() ?? '';
  const localPart = cleanEmail.split('@')[0] ?? '';
  const tokens = localPart
    .replace(/\d+$/g, '')
    .split(/[._+-]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length > 0) {
    const derived = tokens
      .slice(0, 3)
      .map((t) => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase())
      .join(' ');
    return { name: derived, hasCustomName: false };
  }

  return { name: cleanEmail || 'Estudiante', hasCustomName: false };
}

export function getDisplayInitials(
  displayName: string | null | undefined,
  email: string | null | undefined
): string {
  const cleanName = displayName?.trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0]!}${parts[1]![0]!}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  return getUserInitials(email);
}

export interface ActivityDayCell {
  dateIso: string;
  count: number;
  intensity: 0 | 1 | 2 | 3;
}

function addUtcDays(dateIso: string, deltaDays: number): string {
  const base = new Date(`${dateIso}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function formatDateInZone(ts: string, timeZone: string): string | null {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function buildActivityHeatmap(params: {
  timestamps: ReadonlyArray<string | null | undefined>;
  timeZone?: string;
  todayIso?: string;
  days?: number;
}): {
  cells: ActivityDayCell[];
  activeDays: number;
  totalActions: number;
} {
  const days = Math.max(7, Math.min(180, params.days ?? 90));
  const timeZone = params.timeZone ?? 'America/Argentina/Buenos_Aires';
  const todayIso = params.todayIso ?? getLocalIsoDate(timeZone);
  const startIso = addUtcDays(todayIso, -(days - 1));

  const counts = new Map<string, number>();
  for (const raw of params.timestamps) {
    if (!raw) continue;
    const day = formatDateInZone(raw, timeZone);
    if (!day || day < startIso || day > todayIso) continue;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const cells: ActivityDayCell[] = [];
  let activeDays = 0;
  let totalActions = 0;

  for (let i = 0; i < days; i += 1) {
    const dateIso = addUtcDays(startIso, i);
    const count = counts.get(dateIso) ?? 0;
    if (count > 0) activeDays += 1;
    totalActions += count;

    let intensity: 0 | 1 | 2 | 3 = 0;
    if (count >= 10) intensity = 3;
    else if (count >= 3) intensity = 2;
    else if (count >= 1) intensity = 1;

    cells.push({ dateIso, count, intensity });
  }

  return { cells, activeDays, totalActions };
}

export function computeAccuracyPct(correct: number, incorrect: number): number | null {
  const total = Math.max(0, correct) + Math.max(0, incorrect);
  if (total === 0) return null;
  return Math.round((Math.max(0, correct) / total) * 100);
}

export function normalizeCouponCode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function isEntitlementActive(
  expiresAt: string | null,
  nowMs = Date.now()
): boolean {
  if (!expiresAt) return true;
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return false;
  return expMs > nowMs;
}

export function normalizeReferralCode(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
}

export function buildReferralShareUrl(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/login?ref=${encodeURIComponent(code)}`;
}

export function buildReferralShareTargets(params: {
  shareUrl: string;
  code: string;
  messageText: string;
  emailSubject: string;
}): {
  whatsappHref: string;
  telegramHref: string;
  mailtoHref: string;
} {
  const body = `${params.messageText} ${params.shareUrl} (Código: ${params.code})`;
  return {
    whatsappHref: `https://wa.me/?text=${encodeURIComponent(body)}`,
    telegramHref: `https://t.me/share/url?url=${encodeURIComponent(
      params.shareUrl
    )}&text=${encodeURIComponent(`${params.messageText} (Código: ${params.code})`)}`,
    mailtoHref: `mailto:?subject=${encodeURIComponent(
      params.emailSubject
    )}&body=${encodeURIComponent(body)}`,
  };
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface SearchableFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: readonly string[];
}

export function filterFaqItems<T extends SearchableFaqItem>(
  items: readonly T[],
  query: string
): T[] {
  const q = normalizeSearchText(query);
  if (!q) return [...items];

  const terms = q.split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const haystack = normalizeSearchText(
      `${item.category} ${item.question} ${item.answer} ${item.keywords.join(' ')}`
    );
    return terms.every((term) => haystack.includes(term));
  });
}

export interface UnsyncedLocalSummary {
  unsyncedReviewsCount: number;
  guestLessonsCount: number;
  hasAnyUnsynced: boolean;
}

export function inspectUnsyncedLocalData(storage?: Pick<Storage, 'getItem'> | null): UnsyncedLocalSummary {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) {
    return { unsyncedReviewsCount: 0, guestLessonsCount: 0, hasAnyUnsynced: false };
  }

  let unsyncedReviewsCount = 0;
  let guestLessonsCount = 0;

  try {
    const rawReviews = target.getItem(PENDING_REVIEWS_STORAGE_KEY);
    if (rawReviews) {
      const parsed = JSON.parse(rawReviews) as unknown;
      if (Array.isArray(parsed)) {
        unsyncedReviewsCount = parsed.length;
      } else if (parsed && typeof parsed === 'object') {
        unsyncedReviewsCount = Object.keys(parsed).length;
      }
    }
  } catch {
    unsyncedReviewsCount = 0;
  }

  try {
    const rawAttempts = target.getItem(PENDING_ATTEMPTS_KEY_FOR_SUMMARY);
    if (rawAttempts) {
      const parsed = JSON.parse(rawAttempts) as unknown;
      if (Array.isArray(parsed)) {
        unsyncedReviewsCount += parsed.length;
      }
    }
  } catch {
    // Ignore
  }

  try {
    const rawGuest = target.getItem('duolanguage:guest:v1');
    if (rawGuest) {
      const parsed = JSON.parse(rawGuest) as {
        completedLessons?: Record<string, unknown>;
      };
      if (parsed && parsed.completedLessons && typeof parsed.completedLessons === 'object') {
        guestLessonsCount = Object.keys(parsed.completedLessons).length;
      }
    }
  } catch {
    guestLessonsCount = 0;
  }

  return {
    unsyncedReviewsCount,
    guestLessonsCount,
    hasAnyUnsynced: unsyncedReviewsCount > 0 || guestLessonsCount > 0,
  };
}

export function clearUserLocalData(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('duolanguage:')) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }

  try {
    const sessionKeys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith('duolanguage:')) {
        sessionKeys.push(key);
      }
    }
    for (const key of sessionKeys) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}
