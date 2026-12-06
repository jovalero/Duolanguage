export type FsrsRating = 1 | 2 | 3 | 4; // 1 Otra vez, 2 Difícil, 3 Bien, 4 Fácil
export type FsrsState = 0 | 1 | 2 | 3; // 0 New, 1 Learning, 2 Review, 3 Relearning

export interface FsrsCardState {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: FsrsState;
  last_review: string | null;
}

export interface FlashcardGradeResult {
  status: 'perfect' | 'near' | 'wrong';
  isGreen: boolean;
  showCorrection: boolean;
  editDistance: number;
  normalizedGiven: string;
  normalizedExpected: string;
  suggestedRating: FsrsRating;
}

export function normalizeFlashcardText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u02BC`´]/g, "'")
    .trim()
    .replace(/[.!?,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Computes classic Levenshtein edit distance across Unicode code points.
 */
export function levenshteinDistance(a: string, b: string): number {
  const s = Array.from(a);
  const t = Array.from(b);
  const n = s.length;
  const m = t.length;

  if (n === 0) return m;
  if (m === 0) return n;

  let prev = new Array<number>(m + 1);
  let curr = new Array<number>(m + 1);

  for (let j = 0; j <= m; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= n; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= m; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1]! + 1,
        prev[j]! + 1,
        prev[j - 1]! + cost
      );
    }
    [prev, curr] = [curr, prev];
  }

  return prev[m]!;
}

/**
 * Grades a Spanish -> English written flashcard answer:
 * - 0 errors: green ('perfect'), no spelling correction needed.
 * - 1 to 2 errors (when input is non-trivial and shorter than word length):
 *   green ('near'), shows the exact spelling underneath.
 * - > 2 errors (3+ errors or empty): red ('wrong'), shows the correct answer.
 */
export function gradeWrittenFlashcardAnswer(
  givenRaw: string,
  expectedLemma: string,
  posType?: string | null
): FlashcardGradeResult {
  const normalizedGiven = normalizeFlashcardText(givenRaw);
  const normalizedExpected = normalizeFlashcardText(expectedLemma);

  if (!normalizedGiven) {
    return {
      status: 'wrong',
      isGreen: false,
      showCorrection: true,
      editDistance: Math.max(3, normalizedExpected.length),
      normalizedGiven,
      normalizedExpected,
      suggestedRating: 1,
    };
  }

  const candidates = [normalizedExpected];
  if (posType === 'verb' && !normalizedExpected.startsWith('to ')) {
    candidates.push(`to ${normalizedExpected}`);
  }
  if (
    posType === 'noun' &&
    !normalizedExpected.startsWith('a ') &&
    !normalizedExpected.startsWith('an ') &&
    !normalizedExpected.startsWith('the ')
  ) {
    candidates.push(`the ${normalizedExpected}`);
  }

  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const dist = levenshteinDistance(normalizedGiven, candidate);
    if (dist < bestDistance) {
      bestDistance = dist;
    }
  }

  if (bestDistance === 0) {
    return {
      status: 'perfect',
      isGreen: true,
      showCorrection: false,
      editDistance: 0,
      normalizedGiven,
      normalizedExpected,
      suggestedRating: 3,
    };
  }

  if (
    bestDistance <= 2 &&
    normalizedGiven.length >= 2 &&
    bestDistance < normalizedExpected.length
  ) {
    return {
      status: 'near',
      isGreen: true,
      showCorrection: true,
      editDistance: bestDistance,
      normalizedGiven,
      normalizedExpected,
      suggestedRating: 2,
    };
  }

  return {
    status: 'wrong',
    isGreen: false,
    showCorrection: true,
    editDistance: bestDistance,
    normalizedGiven,
    normalizedExpected,
    suggestedRating: 1,
  };
}

// =============================================================================
// Pure FSRS-4.5 Scheduler (90% target retention)
// =============================================================================

const FSRS_W = [
  0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0234, 1.616,
  0.1544, 1.0824, 1.9813, 0.0953, 0.2975, 2.2042, 0.2407, 2.9466,
] as const;

const REQUEST_RETENTION = 0.9;
const DECAY = -0.5;
const FACTOR = 19 / 81; // 0.9 ** (1 / -0.5) - 1

function clampDifficulty(d: number): number {
  return Math.min(10, Math.max(1, Number(d.toFixed(4))));
}

function initDifficulty(rating: FsrsRating): number {
  return clampDifficulty(FSRS_W[4] - FSRS_W[5] * (rating - 3));
}

function initStability(rating: FsrsRating): number {
  return Math.max(0.1, Number(FSRS_W[rating - 1]!.toFixed(4)));
}

function nextDifficulty(d: number, rating: FsrsRating): number {
  const nextD = d - FSRS_W[6] * (rating - 3);
  const meanReverted = FSRS_W[7] * initDifficulty(3) + (1 - FSRS_W[7]) * nextD;
  return clampDifficulty(meanReverted);
}

function forgettingCurve(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

function nextIntervalDays(stability: number): number {
  const raw = (stability / FACTOR) * (Math.pow(REQUEST_RETENTION, 1 / DECAY) - 1);
  return Math.max(1, Math.min(36500, Math.round(raw)));
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: FsrsRating
): number {
  const hardPenalty = rating === 2 ? FSRS_W[15] : 1;
  const easyBonus = rating === 4 ? FSRS_W[16] : 1;
  const growth =
    1 +
    Math.exp(FSRS_W[8]) *
      (11 - d) *
      Math.pow(Math.max(0.1, s), -FSRS_W[9]) *
      (Math.exp((1 - r) * FSRS_W[10]) - 1) *
      hardPenalty *
      easyBonus;
  return Math.max(0.1, Number((s * growth).toFixed(4)));
}

function nextForgetStability(d: number, s: number, r: number): number {
  const nextS =
    FSRS_W[11] *
    Math.pow(d, -FSRS_W[12]) *
    (Math.pow(Math.max(0.1, s) + 1, FSRS_W[13]) - 1) *
    Math.exp((1 - r) * FSRS_W[14]);
  return Math.max(0.1, Number(Math.min(s, nextS).toFixed(4)));
}

export function createEmptyFsrsCard(now: Date = new Date()): FsrsCardState {
  return {
    due: now.toISOString(),
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: 0,
    last_review: null,
  };
}

export interface FsrsScheduleOutcome {
  card: FsrsCardState;
  intervalLabel: string;
}

export function formatIntervalEs(minutesTotal: number, scheduledDays: number): string {
  if (scheduledDays <= 0) {
    const mins = Math.max(1, Math.round(minutesTotal));
    return `${mins} min`;
  }
  if (scheduledDays < 30) {
    return `${scheduledDays} d`;
  }
  if (scheduledDays < 365) {
    const months = Number((scheduledDays / 30).toFixed(1));
    return `${months} mes`;
  }
  const years = Number((scheduledDays / 365).toFixed(1));
  return `${years} a`;
}

export function scheduleFsrsReview(
  current: FsrsCardState,
  rating: FsrsRating,
  now: Date = new Date()
): FsrsScheduleOutcome {
  const nowMs = now.getTime();
  const lastMs = current.last_review ? new Date(current.last_review).getTime() : nowMs;
  const elapsedDays = current.last_review
    ? Math.max(0, Math.round((nowMs - lastMs) / 86_400_000))
    : 0;

  let stability = current.stability;
  let difficulty = current.difficulty;
  let scheduledDays = 0;
  let learningSteps = current.learning_steps;
  let state: FsrsState = current.state;
  let lapses = current.lapses;
  let minutesOffset = 0;

  if (current.state === 0) {
    difficulty = initDifficulty(rating);
    stability = initStability(rating);

    if (rating === 1) {
      state = 1;
      learningSteps = 1;
      minutesOffset = 1;
    } else if (rating === 2) {
      state = 1;
      learningSteps = 1;
      minutesOffset = 6;
    } else if (rating === 3) {
      state = 2;
      learningSteps = 0;
      scheduledDays = Math.max(1, nextIntervalDays(stability));
    } else {
      state = 2;
      learningSteps = 0;
      scheduledDays = Math.max(4, nextIntervalDays(stability));
    }
  } else if (current.state === 1 || current.state === 3) {
    difficulty = nextDifficulty(difficulty || initDifficulty(3), rating);
    stability = Math.max(0.2, stability || initStability(rating));

    if (rating === 1) {
      learningSteps = 1;
      minutesOffset = 1;
    } else if (rating === 2) {
      learningSteps = Math.min(2, learningSteps + 1);
      minutesOffset = 10;
    } else if (rating === 3) {
      state = 2;
      learningSteps = 0;
      scheduledDays = Math.max(1, nextIntervalDays(stability));
    } else {
      state = 2;
      learningSteps = 0;
      stability = Math.max(stability, initStability(4));
      scheduledDays = Math.max(4, nextIntervalDays(stability));
    }
  } else {
    // State 2: Review
    const r = forgettingCurve(Math.max(1, elapsedDays), Math.max(0.1, stability));
    difficulty = nextDifficulty(difficulty || initDifficulty(3), rating);

    if (rating === 1) {
      state = 3;
      lapses += 1;
      learningSteps = 1;
      stability = nextForgetStability(difficulty, Math.max(0.2, stability), r);
      minutesOffset = 10;
    } else {
      state = 2;
      learningSteps = 0;
      stability = nextRecallStability(difficulty, Math.max(0.2, stability), r, rating);
      const baseDays = nextIntervalDays(stability);
      if (rating === 2) {
        scheduledDays = Math.max(1, Math.round(Math.min(baseDays, Math.max(1, current.scheduled_days * 1.2))));
      } else if (rating === 3) {
        scheduledDays = Math.max(current.scheduled_days + 1, baseDays);
      } else {
        scheduledDays = Math.max(current.scheduled_days + 2, Math.round(baseDays * 1.3));
      }
    }
  }

  const dueMs =
    scheduledDays > 0
      ? nowMs + scheduledDays * 86_400_000
      : nowMs + minutesOffset * 60_000;

  return {
    card: {
      due: new Date(dueMs).toISOString(),
      stability,
      difficulty,
      elapsed_days: elapsedDays,
      scheduled_days: scheduledDays,
      learning_steps: learningSteps,
      reps: current.reps + 1,
      lapses,
      state,
      last_review: now.toISOString(),
    },
    intervalLabel: formatIntervalEs(minutesOffset, scheduledDays),
  };
}

export function previewFsrsIntervals(
  card: FsrsCardState,
  now: Date = new Date()
): Record<FsrsRating, string> {
  return {
    1: scheduleFsrsReview(card, 1, now).intervalLabel,
    2: scheduleFsrsReview(card, 2, now).intervalLabel,
    3: scheduleFsrsReview(card, 3, now).intervalLabel,
    4: scheduleFsrsReview(card, 4, now).intervalLabel,
  };
}

export interface StudyQueueItem<T> {
  id: string;
  state: FsrsState;
  due: string;
  suspended: boolean;
  buried_until: string | null;
  payload: T;
}

export function buildDailyStudyQueue<T>(
  items: ReadonlyArray<StudyQueueItem<T>>,
  options: {
    newCardsPerDay: number;
    maxReviewsPerDay: number;
    newStudiedToday?: number;
    reviewsDoneToday?: number;
    mixNewWithReviews?: boolean;
    now?: Date;
  }
): Array<StudyQueueItem<T>> {
  const nowMs = (options.now ?? new Date()).getTime();
  const remainingNew = Math.max(
    0,
    options.newCardsPerDay - (options.newStudiedToday ?? 0)
  );
  const remainingReviews = Math.max(
    0,
    options.maxReviewsPerDay - (options.reviewsDoneToday ?? 0)
  );

  const active = items.filter((item) => {
    if (item.suspended) return false;
    if (item.buried_until && new Date(item.buried_until).getTime() > nowMs) {
      return false;
    }
    return true;
  });

  const dueReviews = active
    .filter(
      (item) => item.state !== 0 && new Date(item.due).getTime() <= nowMs
    )
    .sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())
    .slice(0, remainingReviews);

  const newCards = active
    .filter((item) => item.state === 0)
    .slice(0, remainingNew);

  if (!options.mixNewWithReviews || dueReviews.length === 0 || newCards.length === 0) {
    return [...dueReviews, ...newCards];
  }

  // Interleave ~1 new card every 3 due reviews
  const mixed: Array<StudyQueueItem<T>> = [];
  let rIdx = 0;
  let nIdx = 0;
  while (rIdx < dueReviews.length || nIdx < newCards.length) {
    for (let k = 0; k < 3 && rIdx < dueReviews.length; k += 1) {
      mixed.push(dueReviews[rIdx++]!);
    }
    if (nIdx < newCards.length) {
      mixed.push(newCards[nIdx++]!);
    }
  }
  return mixed;
}
