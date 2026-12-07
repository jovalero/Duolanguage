import {
  normalizeStudyHowMode,
  type StudyHowMode,
} from './flashcards';

export const FLASHCARD_SETTINGS_STORAGE_KEY =
  'duolanguage:flashcard-settings:v1';
export const FLASHCARD_STARTER_NOTICE_DISMISSED_KEY =
  'duolanguage:flashcard-starter-dismissed:v1';
export const FLASHCARD_MARKED_STORAGE_KEY = 'duolanguage:flashcard-marked:v1';
export const FLASHCARD_EXTRA_BATCH_KEY = 'duolanguage:flashcard-extra-batch:v1';

export interface FlashcardStudySettings {
  studyHowMode: StudyHowMode;
  autoplayAudio: boolean;
  showExampleFront: boolean;
  autoGradeOnCorrect: boolean;
  newCardsPerDay: number;
}

export const DEFAULT_FLASHCARD_STUDY_SETTINGS: FlashcardStudySettings = {
  studyHowMode: 'mixed',
  autoplayAudio: true,
  showExampleFront: false,
  autoGradeOnCorrect: true,
  newCardsPerDay: 15,
};

export function clampNewCardsPerDay(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return 15;
  return Math.max(5, Math.min(50, Math.round(num)));
}

export function parseFlashcardStudySettings(
  rawJson: string | null,
  serverDefaults?: Partial<FlashcardStudySettings>
): FlashcardStudySettings {
  const base: FlashcardStudySettings = {
    ...DEFAULT_FLASHCARD_STUDY_SETTINGS,
    ...serverDefaults,
    studyHowMode: normalizeStudyHowMode(
      serverDefaults?.studyHowMode ?? DEFAULT_FLASHCARD_STUDY_SETTINGS.studyHowMode
    ),
    newCardsPerDay: clampNewCardsPerDay(
      serverDefaults?.newCardsPerDay ??
        DEFAULT_FLASHCARD_STUDY_SETTINGS.newCardsPerDay
    ),
  };

  if (!rawJson) return base;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    return {
      studyHowMode:
        parsed.studyHowMode !== undefined
          ? normalizeStudyHowMode(parsed.studyHowMode)
          : base.studyHowMode,
      autoplayAudio:
        typeof parsed.autoplayAudio === 'boolean'
          ? parsed.autoplayAudio
          : base.autoplayAudio,
      showExampleFront:
        typeof parsed.showExampleFront === 'boolean'
          ? parsed.showExampleFront
          : base.showExampleFront,
      autoGradeOnCorrect:
        typeof parsed.autoGradeOnCorrect === 'boolean'
          ? parsed.autoGradeOnCorrect
          : base.autoGradeOnCorrect,
      newCardsPerDay:
        parsed.newCardsPerDay !== undefined
          ? clampNewCardsPerDay(parsed.newCardsPerDay)
          : base.newCardsPerDay,
    };
  } catch {
    return base;
  }
}

export function readFlashcardStudySettings(
  serverDefaults?: Partial<FlashcardStudySettings>
): FlashcardStudySettings {
  if (typeof window === 'undefined') {
    return parseFlashcardStudySettings(null, serverDefaults);
  }
  try {
    return parseFlashcardStudySettings(
      window.localStorage.getItem(FLASHCARD_SETTINGS_STORAGE_KEY),
      serverDefaults
    );
  } catch {
    return parseFlashcardStudySettings(null, serverDefaults);
  }
}

export function writeFlashcardStudySettings(
  next: FlashcardStudySettings
): FlashcardStudySettings {
  const normalized: FlashcardStudySettings = {
    studyHowMode: normalizeStudyHowMode(next.studyHowMode),
    autoplayAudio: Boolean(next.autoplayAudio),
    showExampleFront: Boolean(next.showExampleFront),
    autoGradeOnCorrect: Boolean(next.autoGradeOnCorrect),
    newCardsPerDay: clampNewCardsPerDay(next.newCardsPerDay),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        FLASHCARD_SETTINGS_STORAGE_KEY,
        JSON.stringify(normalized)
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function isStarterNoticeDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(FLASHCARD_STARTER_NOTICE_DISMISSED_KEY) ===
      '1'
    );
  } catch {
    return false;
  }
}

export function dismissStarterNotice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FLASHCARD_STARTER_NOTICE_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function readMarkedVocabIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(FLASHCARD_MARKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

export function toggleMarkedVocabId(vocabId: string): boolean {
  const current = readMarkedVocabIds();
  let nextMarked = false;
  if (current.has(vocabId)) {
    current.delete(vocabId);
    nextMarked = false;
  } else {
    current.add(vocabId);
    nextMarked = true;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        FLASHCARD_MARKED_STORAGE_KEY,
        JSON.stringify(Array.from(current))
      );
    } catch {
      // Ignore
    }
  }
  return nextMarked;
}

export function readTodayExtraBatch(todayKey: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(FLASHCARD_EXTRA_BATCH_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { day?: string; extra?: number };
    if (parsed?.day === todayKey && typeof parsed.extra === 'number') {
      return Math.max(0, Math.round(parsed.extra));
    }
    return 0;
  } catch {
    return 0;
  }
}

export function writeTodayExtraBatch(todayKey: string, extra: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      FLASHCARD_EXTRA_BATCH_KEY,
      JSON.stringify({ day: todayKey, extra: Math.max(0, Math.round(extra)) })
    );
  } catch {
    // Ignore
  }
}
