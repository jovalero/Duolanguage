export type PreferredVoice = 'auto' | 'us' | 'uk';
export type TextSizeOption = 'normal' | 'large' | 'xlarge';
export type ThemeMode = 'light' | 'dark';

export interface LocalUserPreferences {
  preferredVoice: PreferredVoice;
  reduceMotion: boolean;
  textSize: TextSizeOption;
  dailyGoalLessons: number;
  theme: ThemeMode;
}

export const PREFS_STORAGE_KEY = 'duolanguage:prefs:v1';
export const PREFS_CHANGED_EVENT = 'duolanguage:prefs-changed';

export const DEFAULT_LOCAL_PREFS: LocalUserPreferences = {
  preferredVoice: 'auto',
  reduceMotion: false,
  textSize: 'normal',
  dailyGoalLessons: 1,
  theme: 'light',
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

export function normalizeThemeMode(raw: unknown): ThemeMode {
  return raw === 'dark' ? 'dark' : 'light';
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
      theme: normalizeThemeMode(parsed.theme),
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
    theme:
      partial.theme !== undefined
        ? normalizeThemeMode(partial.theme)
        : current.theme,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    applyAccessibilityPreferences(next);
    window.dispatchEvent(
      new CustomEvent<LocalUserPreferences>(PREFS_CHANGED_EVENT, { detail: next })
    );
  }

  return next;
}

export function toggleThemePreference(): ThemeMode {
  const current = readLocalPreferences().theme;
  const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
  writeLocalPreferences({ theme: next });
  return next;
}

export function subscribeLocalPreferences(
  onChange: (prefs: LocalUserPreferences) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handlePrefsChanged = (event: Event) => {
    const detail = (event as CustomEvent<LocalUserPreferences>).detail;
    onChange(detail ?? readLocalPreferences());
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PREFS_STORAGE_KEY) {
      const latest = readLocalPreferences();
      applyAccessibilityPreferences(latest);
      onChange(latest);
    }
  };

  window.addEventListener(PREFS_CHANGED_EVENT, handlePrefsChanged);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(PREFS_CHANGED_EVENT, handlePrefsChanged);
    window.removeEventListener('storage', handleStorage);
  };
}

export function applyThemePreference(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeThemeMode(theme);
  const root = document.documentElement;
  root.classList.toggle('dark', normalized === 'dark');
  root.dataset.theme = normalized;
  root.style.colorScheme = normalized;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      normalized === 'dark' ? '#0f172a' : '#059669'
    );
  }
}

export function applyAccessibilityPreferences(
  prefs: Pick<LocalUserPreferences, 'reduceMotion' | 'textSize'> &
    Partial<Pick<LocalUserPreferences, 'theme'>>
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.reduceMotion = prefs.reduceMotion ? 'true' : 'false';
  root.dataset.textSize = normalizeTextSize(prefs.textSize);
  if (prefs.theme !== undefined) {
    applyThemePreference(prefs.theme);
  }
}
