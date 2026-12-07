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
    const mins = Math.max(0, Math.round(minutesTotal));
    if (mins <= 1) return '<1 min';
    if (mins < 60) return `${mins} min`;
    const hours = Math.round(mins / 60);
    return `${hours} h`;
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

// =============================================================================
// Study Mode UX Helpers (Summary Buckets, Mixed Mode, Auto-Rating, Diff, Undo)
// =============================================================================

export type StudyHowMode = 'flip' | 'write' | 'mixed';
export type ActiveCardInteractionMode = 'flip' | 'write';
export type AnkiCounterBucket = 'new' | 'learning' | 'review';

export function normalizeStudyHowMode(raw: unknown): StudyHowMode {
  if (raw === 'flip' || raw === 'write' || raw === 'mixed') {
    return raw;
  }
  return 'mixed';
}

/**
 * Regla de "Cómo estudiar":
 * - 'flip': siempre Voltear (inglés -> español).
 * - 'write': siempre Escribir (español -> inglés).
 * - 'mixed' (por defecto): Nuevas (0), Aprendizaje (1) y Reaprendizaje (3) en Voltear;
 *   Repaso (2) en Escribir.
 */
export function resolveCardStudyMode(
  howMode: StudyHowMode,
  cardState: FsrsState
): ActiveCardInteractionMode {
  if (howMode === 'flip') return 'flip';
  if (howMode === 'write') return 'write';
  return cardState === 2 ? 'write' : 'flip';
}

/**
 * Devuelve qué contador en miniatura debe subrayarse según el estado de la ficha actual:
 * - 0 -> 'new' (Nuevas)
 * - 1 o 3 -> 'learning' (Aprendiendo / Reaprendiendo)
 * - 2 -> 'review' (Por repasar)
 */
export function getActiveCounterBucket(
  cardState: FsrsState
): AnkiCounterBucket {
  if (cardState === 0) return 'new';
  if (cardState === 1 || cardState === 3) return 'learning';
  return 'review';
}

export interface AnkiBucketCounts {
  newCount: number;
  learningCount: number;
  reviewCount: number;
  totalToday: number;
}

/**
 * Desglosa la cola diaria generada por `buildDailyStudyQueue` en los tres contadores de Anki:
 * Nuevas (state 0), Aprendiendo (state 1 o 3) y Por repasar (state 2).
 * `totalToday` es siempre exactamente `newCount + learningCount + reviewCount === queue.length`.
 */
export function computeAnkiBucketCounts<T>(
  queue: ReadonlyArray<Pick<StudyQueueItem<T>, 'state'>>
): AnkiBucketCounts {
  let newCount = 0;
  let learningCount = 0;
  let reviewCount = 0;

  for (const item of queue) {
    const bucket = getActiveCounterBucket(item.state);
    if (bucket === 'new') newCount += 1;
    else if (bucket === 'learning') learningCount += 1;
    else reviewCount += 1;
  }

  return {
    newCount,
    learningCount,
    reviewCount,
    totalToday: newCount + learningCount + reviewCount,
  };
}

/**
 * Calcula la nota automática en Modo Escribir:
 * - Error ('wrong') o "No lo sé" (dontKnow = true) -> 1 (Otra vez).
 * - Acierto ('perfect') o Casi ('near'):
 *   - Si se usó pista (`usedHint === true`), nota máxima limitada a 2 (Difícil).
 *   - Sin pista -> 3 (Bien).
 */
export function computeAutoWriteRating(params: {
  status: FlashcardGradeResult['status'];
  usedHint: boolean;
  dontKnow?: boolean;
}): FsrsRating {
  if (params.dontKnow || params.status === 'wrong') {
    return 1;
  }
  if (params.usedHint) {
    return 2;
  }
  return 3;
}

/**
 * Limita cualquier calificación manual cuando se usó una pista (máximo 2 = Difícil).
 */
export function clampRatingWithHint(
  rating: FsrsRating,
  usedHint: boolean
): FsrsRating {
  if (usedHint && rating > 2) {
    return 2;
  }
  return rating;
}

/**
 * Cuenta cuántas palabras tiene una expresión en inglés para avisar al usuario si tiene 2 o más.
 */
export function countEnglishWords(lemma: string): number {
  return lemma
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/**
 * Genera el texto de pista con la primera letra visible de la respuesta esperada
 * (por ejemplo "excuse me" -> "e_____ __", "luggage" -> "l______").
 */
export function buildFirstLetterHint(lemma: string): string {
  const trimmed = lemma.trim();
  if (!trimmed) return '';
  let revealedFirst = false;
  return Array.from(trimmed)
    .map((ch) => {
      if (!revealedFirst && /\p{L}|\p{N}/u.test(ch)) {
        revealedFirst = true;
        return ch;
      }
      if (/\s/.test(ch)) return ' ';
      if (/['’\-!?.,;:]/.test(ch)) return ch;
      return '_';
    })
    .join('');
}

export interface DiffCharSegment {
  text: string;
  changed: boolean;
}

/**
 * Alinea carácter por carácter (LCS) lo escrito frente a la respuesta esperada
 * para resaltar exactamente las diferencias en Modo Escribir ("Casi" y "Error").
 */
export function computeHighlightDiff(
  givenRaw: string,
  expectedRaw: string
): {
  givenSegments: DiffCharSegment[];
  expectedSegments: DiffCharSegment[];
} {
  const a = Array.from(givenRaw.trim());
  const b = Array.from(expectedRaw.trim());
  const n = a.length;
  const m = b.length;

  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0)
  );

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (a[i]!.toLowerCase() === b[j]!.toLowerCase()) {
        dp[i]![j] = 1 + dp[i + 1]![j + 1]!;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      }
    }
  }

  const givenFlags: Array<{ ch: string; changed: boolean }> = [];
  const expectedFlags: Array<{ ch: string; changed: boolean }> = [];

  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i]!.toLowerCase() === b[j]!.toLowerCase()) {
      givenFlags.push({ ch: a[i]!, changed: false });
      expectedFlags.push({ ch: b[j]!, changed: false });
      i += 1;
      j += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      givenFlags.push({ ch: a[i]!, changed: true });
      i += 1;
    } else {
      expectedFlags.push({ ch: b[j]!, changed: true });
      j += 1;
    }
  }
  while (i < n) {
    givenFlags.push({ ch: a[i]!, changed: true });
    i += 1;
  }
  while (j < m) {
    expectedFlags.push({ ch: b[j]!, changed: true });
    j += 1;
  }

  const compact = (
    flags: ReadonlyArray<{ ch: string; changed: boolean }>
  ): DiffCharSegment[] => {
    const out: DiffCharSegment[] = [];
    for (const item of flags) {
      const last = out[out.length - 1];
      if (last && last.changed === item.changed) {
        last.text += item.ch;
      } else {
        out.push({ text: item.ch, changed: item.changed });
      }
    }
    return out;
  };

  return {
    givenSegments: compact(givenFlags),
    expectedSegments: compact(expectedFlags),
  };
}

export interface UndoReviewSnapshot<TRecord> {
  vocabId: string;
  hadPreviousRecord: boolean;
  previousRecord: TRecord | null;
  wasNewCard: boolean;
  rating: FsrsRating;
  reviewLogId: number | null;
  reviewedAtIso: string;
}

/**
 * Restaura de forma pura el mapa SRS y los contadores diarios al ejecutar Deshacer.
 */
export function applyUndoReviewSnapshot<TRecord>(params: {
  srsMap: Record<string, TRecord>;
  newStudiedToday: number;
  reviewsDoneToday: number;
  snapshot: UndoReviewSnapshot<TRecord>;
}): {
  srsMap: Record<string, TRecord>;
  newStudiedToday: number;
  reviewsDoneToday: number;
} {
  const nextMap = { ...params.srsMap };
  if (params.snapshot.hadPreviousRecord && params.snapshot.previousRecord) {
    nextMap[params.snapshot.vocabId] = params.snapshot.previousRecord;
  } else {
    delete nextMap[params.snapshot.vocabId];
  }

  return {
    srsMap: nextMap,
    newStudiedToday: params.snapshot.wasNewCard
      ? Math.max(0, params.newStudiedToday - 1)
      : params.newStudiedToday,
    reviewsDoneToday: params.snapshot.wasNewCard
      ? params.reviewsDoneToday
      : Math.max(0, params.reviewsDoneToday - 1),
  };
}

/**
 * Busca la próxima ficha en aprendizaje/reaprendizaje que vence en menos de `windowMinutes` (10 min por defecto),
 * así como el próximo vencimiento general del mazo para mostrar en "¡Listo por hoy!" o al terminar la sesión.
 */
export function findUpcomingDueInfo<T>(
  items: ReadonlyArray<StudyQueueItem<T>>,
  now: Date = new Date(),
  windowMinutes = 10
): {
  soonLearningItem: StudyQueueItem<T> | null;
  soonMinutes: number | null;
  nextDueIso: string | null;
} {
  const nowMs = now.getTime();
  const windowMs = windowMinutes * 60_000;

  let earliestFutureMs = Infinity;
  let earliestFutureIso: string | null = null;

  let soonItem: StudyQueueItem<T> | null = null;
  let soonMs = Infinity;

  for (const item of items) {
    if (item.suspended) continue;
    if (item.state === 0) continue;

    const effectiveDueIso =
      item.buried_until &&
      new Date(item.buried_until).getTime() > new Date(item.due).getTime()
        ? item.buried_until
        : item.due;

    const dueMs = new Date(effectiveDueIso).getTime();
    if (!Number.isFinite(dueMs)) continue;

    if (dueMs > nowMs && dueMs < earliestFutureMs) {
      earliestFutureMs = dueMs;
      earliestFutureIso = effectiveDueIso;
    }

    if (
      (item.state === 1 || item.state === 3) &&
      (!item.buried_until || new Date(item.buried_until).getTime() <= nowMs) &&
      dueMs > nowMs &&
      dueMs - nowMs <= windowMs &&
      dueMs < soonMs
    ) {
      soonMs = dueMs;
      soonItem = item;
    }
  }

  return {
    soonLearningItem: soonItem,
    soonMinutes:
      soonItem !== null
        ? Math.max(1, Math.ceil((soonMs - nowMs) / 60_000))
        : null,
    nextDueIso: earliestFutureIso,
  };
}

export function formatNextDueRelativeEs(
  dueIso: string | null,
  now: Date = new Date()
): string | null {
  if (!dueIso) return null;
  const dueMs = new Date(dueIso).getTime();
  if (!Number.isFinite(dueMs)) return null;

  const diffMs = dueMs - now.getTime();
  if (diffMs <= 60_000) return 'en menos de 1 min';

  const mins = Math.ceil(diffMs / 60_000);
  if (mins < 60) return `en ${mins} min`;

  const hours = Math.round(diffMs / 3_600_000);
  if (hours < 24) return hours === 1 ? 'en 1 hora' : `en ${hours} horas`;

  const days = Math.round(diffMs / 86_400_000);
  if (days === 1) return 'mañana';
  return `en ${days} días`;
}
