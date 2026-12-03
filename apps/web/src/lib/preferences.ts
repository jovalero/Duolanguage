export type PreferredVoice = 'auto' | 'us' | 'uk';
export type TextSizeOption = 'normal' | 'large' | 'xlarge';

export interface LocalUserPreferences {
  preferredVoice: PreferredVoice;
  reduceMotion: boolean;
  textSize: TextSizeOption;
  dailyGoalLessons: number;
}

export const PREFS_STORAGE_KEY = 'duolanguage:prefs:v1';

export const DEFAULT_LOCAL_PREFS: LocalUserPreferences = {
  preferredVoice: 'auto',
  reduceMotion: false,
  textSize: 'normal',
  dailyGoalLessons: 1,
};

export function normalizePreferredVoice(raw: unknown): PreferredVoice {
  return raw === 'us' || raw === 'uk' || raw === 'auto' ? raw : 'auto';
}

export function normalizeTextSize(raw: unknown): TextSizeOption {
  return raw === 'large' || raw === 'xlarge' || raw === 'normal'
    ? raw
    : 'normal';
}

export function normalizeDailyGoalLessons(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(10, Math.round(num)));
}

export function parseLocalPreferences(rawJson: string | null): LocalUserPreferences {
  if (!rawJson) return DEFAULT_LOCAL_PREFS;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    return {
      preferredVoice: normalizePreferredVoice(parsed.preferredVoice),
      reduceMotion: Boolean(parsed.reduceMotion),
      textSize: normalizeTextSize(parsed.textSize),
      dailyGoalLessons: normalizeDailyGoalLessons(parsed.dailyGoalLessons),
    };
  } catch {
    return DEFAULT_LOCAL_PREFS;
  }
}

export function readLocalPreferences(): LocalUserPreferences {
  if (typeof window === 'undefined') return DEFAULT_LOCAL_PREFS;
  try {
    return parseLocalPreferences(window.localStorage.getItem(PREFS_STORAGE_KEY));
  } catch {
    return DEFAULT_LOCAL_PREFS;
  }
}

export function writeLocalPreferences(
  partial: Partial<LocalUserPreferences>
): LocalUserPreferences {
  const current = readLocalPreferences();
  const next: LocalUserPreferences = {
    preferredVoice:
      partial.preferredVoice !== undefined
        ? normalizePreferredVoice(partial.preferredVoice)
        : current.preferredVoice,
    reduceMotion:
      partial.reduceMotion !== undefined
        ? Boolean(partial.reduceMotion)
        : current.reduceMotion,
    textSize:
      partial.textSize !== undefined
        ? normalizeTextSize(partial.textSize)
        : current.textSize,
    dailyGoalLessons:
      partial.dailyGoalLessons !== undefined
        ? normalizeDailyGoalLessons(partial.dailyGoalLessons)
        : current.dailyGoalLessons,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    applyAccessibilityPreferences(next);
  }

  return next;
}

export function applyAccessibilityPreferences(
  prefs: Pick<LocalUserPreferences, 'reduceMotion' | 'textSize'>
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.reduceMotion = prefs.reduceMotion ? 'true' : 'false';
  root.dataset.textSize = normalizeTextSize(prefs.textSize);
}
