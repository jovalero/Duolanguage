import type { ExerciseType } from './types';

export type MasteryState = 'new' | 'learning' | 'mastered';

export type GrammarFilter = 'todos' | 'pendientes' | 'dominados';
export type GrammarSortOrder = 'curriculo' | 'debiles';

export interface CurriculumUnitMeta {
  id: string;
  position: number;
}

export interface CurriculumLessonMeta {
  id: string;
  unit_id: string;
  slug: string;
  title: string;
  position: number;
  is_level_exam?: boolean;
}

export interface CurriculumLessonGrammarLink {
  lesson_id: string;
  grammar_point_id: string;
}

export interface GrammarPointInput {
  grammar_point_id: string;
  slug: string;
  title: string;
  state?: MasteryState | null;
  correct: number;
  incorrect: number;
  accuracy?: number | null;
  last_practiced?: string | null;
  position?: number | null;
}

export interface OrderedGrammarPoint {
  grammar_point_id: string;
  slug: string;
  title: string;
  state: MasteryState;
  correct: number;
  incorrect: number;
  /** Integer percentage 0..100, or null when 0 attempts */
  accuracyPct: number | null;
  /** Raw ratio 0..1, or null when 0 attempts */
  accuracyRatio: number | null;
  last_practiced: string | null;
  curriculumOrder: number;
  unitPosition: number | null;
  lessonPosition: number | null;
  firstLessonSlug: string | null;
  firstLessonTitle: string | null;
}

export interface GrammarLevelSummary {
  total: number;
  mastered: number;
  learning: number;
  not_started: number;
}

export interface PracticeExerciseCandidate {
  id: string;
  type: ExerciseType;
}

/**
 * Regla de dominio:
 * - "new": 0 intentos (correct + incorrect === 0).
 * - "mastered": 5 o más aciertos Y 80% o más de precisión (aciertos / (aciertos + errores)).
 * - "learning": cualquier otro caso con al menos un intento.
 */
export function computeMasteryState(
  correct: number,
  incorrect: number
): MasteryState {
  const safeCorrect = Math.max(0, Math.trunc(correct));
  const safeIncorrect = Math.max(0, Math.trunc(incorrect));
  const total = safeCorrect + safeIncorrect;

  if (total === 0) {
    return 'new';
  }

  const ratio = safeCorrect / total;
  if (safeCorrect >= 5 && ratio >= 0.8) {
    return 'mastered';
  }

  return 'learning';
}

/**
 * Calcula el resumen del nivel garantizando que mastered + learning + not_started === total.
 */
export function computeGrammarSummary(
  points: ReadonlyArray<Pick<OrderedGrammarPoint, 'state'>>
): GrammarLevelSummary {
  let mastered = 0;
  let learning = 0;
  let not_started = 0;

  for (const pt of points) {
    if (pt.state === 'mastered') {
      mastered += 1;
    } else if (pt.state === 'learning') {
      learning += 1;
    } else {
      not_started += 1;
    }
  }

  return {
    total: points.length,
    mastered,
    learning,
    not_started,
  };
}

/**
 * Ordena los puntos de gramática según la primera lección que enseña cada punto
 * (por position de unidad y position de lección), o por el campo position si existiera.
 * Nunca ordena por UUID.
 */
export function computeCurriculumOrder(params: {
  points: ReadonlyArray<GrammarPointInput>;
  units: ReadonlyArray<CurriculumUnitMeta>;
  lessons: ReadonlyArray<CurriculumLessonMeta>;
  lessonGrammar: ReadonlyArray<CurriculumLessonGrammarLink>;
}): OrderedGrammarPoint[] {
  const unitPositionById = new Map<string, number>();
  for (const unit of params.units) {
    unitPositionById.set(unit.id, unit.position);
  }

  const sortedLessons = [...params.lessons]
    .filter((ls) => unitPositionById.has(ls.unit_id))
    .sort((a, b) => {
      // Non-exam lessons come before exam lessons if tied, otherwise strict unit + lesson position
      const examA = a.is_level_exam ? 1 : 0;
      const examB = b.is_level_exam ? 1 : 0;
      if (examA !== examB) return examA - examB;

      const unitDiff =
        (unitPositionById.get(a.unit_id) ?? Number.MAX_SAFE_INTEGER) -
        (unitPositionById.get(b.unit_id) ?? Number.MAX_SAFE_INTEGER);
      if (unitDiff !== 0) return unitDiff;
      if (a.position !== b.position) return a.position - b.position;
      return a.slug.localeCompare(b.slug);
    });

  const lessonById = new Map<string, CurriculumLessonMeta>();
  const lessonOrderRank = new Map<string, number>();
  sortedLessons.forEach((ls, idx) => {
    lessonById.set(ls.id, ls);
    lessonOrderRank.set(ls.id, idx);
  });

  const firstLessonForGrammar = new Map<
    string,
    { lesson: CurriculumLessonMeta; rank: number; linkOrder: number }
  >();

  params.lessonGrammar.forEach((link, linkIdx) => {
    const lesson = lessonById.get(link.lesson_id);
    const rank = lessonOrderRank.get(link.lesson_id);
    if (!lesson || rank === undefined) return;

    const current = firstLessonForGrammar.get(link.grammar_point_id);
    if (
      !current ||
      rank < current.rank ||
      (rank === current.rank && linkIdx < current.linkOrder)
    ) {
      firstLessonForGrammar.set(link.grammar_point_id, {
        lesson,
        rank,
        linkOrder: linkIdx,
      });
    }
  });

  const enriched = params.points.map((pt) => {
    const safeCorrect = Math.max(0, Math.trunc(pt.correct ?? 0));
    const safeIncorrect = Math.max(0, Math.trunc(pt.incorrect ?? 0));
    const total = safeCorrect + safeIncorrect;
    const computedState = computeMasteryState(safeCorrect, safeIncorrect);
    const accuracyRatio = total > 0 ? safeCorrect / total : null;
    const accuracyPct =
      total > 0 ? Math.round((safeCorrect / total) * 100) : null;

    const firstLink = firstLessonForGrammar.get(pt.grammar_point_id);
    const unitPosition = firstLink
      ? (unitPositionById.get(firstLink.lesson.unit_id) ?? null)
      : null;
    const lessonPosition = firstLink ? firstLink.lesson.position : null;

    return {
      rawPosition:
        typeof pt.position === 'number' && Number.isFinite(pt.position)
          ? pt.position
          : null,
      lessonRank: firstLink ? firstLink.rank : Number.MAX_SAFE_INTEGER,
      linkOrder: firstLink ? firstLink.linkOrder : Number.MAX_SAFE_INTEGER,
      point: {
        grammar_point_id: pt.grammar_point_id,
        slug: pt.slug,
        title: pt.title,
        state: computedState,
        correct: safeCorrect,
        incorrect: safeIncorrect,
        accuracyPct,
        accuracyRatio,
        last_practiced: pt.last_practiced ?? null,
        curriculumOrder: 0,
        unitPosition,
        lessonPosition,
        firstLessonSlug: firstLink ? firstLink.lesson.slug : null,
        firstLessonTitle: firstLink ? firstLink.lesson.title : null,
      } satisfies OrderedGrammarPoint,
    };
  });

  enriched.sort((a, b) => {
    if (a.rawPosition !== null && b.rawPosition !== null) {
      if (a.rawPosition !== b.rawPosition) return a.rawPosition - b.rawPosition;
    } else if (a.rawPosition !== null) {
      return -1;
    } else if (b.rawPosition !== null) {
      return 1;
    }

    if (a.lessonRank !== b.lessonRank) {
      return a.lessonRank - b.lessonRank;
    }
    if (a.linkOrder !== b.linkOrder) {
      return a.linkOrder - b.linkOrder;
    }
    return a.point.slug.localeCompare(b.point.slug);
  });

  return enriched.map((entry, idx) => ({
    ...entry.point,
    curriculumOrder: idx + 1,
  }));
}

export function normalizeGrammarFilter(
  raw: string | null | undefined
): GrammarFilter {
  const clean = raw?.trim().toLowerCase();
  if (clean === 'pendientes' || clean === 'dominados' || clean === 'todos') {
    return clean;
  }
  return 'todos';
}

export function normalizeGrammarSort(
  raw: string | null | undefined
): GrammarSortOrder {
  const clean = raw?.trim().toLowerCase();
  if (clean === 'debiles' || clean === 'curriculo') {
    return clean;
  }
  return 'curriculo';
}

/**
 * Filtra ("todos" | "pendientes" | "dominados") y ordena ("curriculo" | "debiles").
 * En "debiles" (Más débiles primero): menor precisión primero; los "new" (0 intentos) van siempre al final.
 */
export function filterAndSortGrammarPoints(
  points: ReadonlyArray<OrderedGrammarPoint>,
  filter: GrammarFilter,
  sort: GrammarSortOrder
): OrderedGrammarPoint[] {
  const filtered = points.filter((pt) => {
    if (filter === 'pendientes') {
      return pt.state === 'new' || pt.state === 'learning';
    }
    if (filter === 'dominados') {
      return pt.state === 'mastered';
    }
    return true;
  });

  if (sort === 'curriculo') {
    return [...filtered].sort((a, b) => a.curriculumOrder - b.curriculumOrder);
  }

  return [...filtered].sort((a, b) => {
    const aNew = a.state === 'new' || a.accuracyRatio === null;
    const bNew = b.state === 'new' || b.accuracyRatio === null;
    if (aNew && !bNew) return 1;
    if (!aNew && bNew) return -1;
    if (aNew && bNew) return a.curriculumOrder - b.curriculumOrder;

    const ratioDiff = (a.accuracyRatio ?? 0) - (b.accuracyRatio ?? 0);
    if (Math.abs(ratioDiff) > 1e-9) return ratioDiff;

    // Tie-breaker: fewer correct answers towards 5 first, then curriculum order
    if (a.correct !== b.correct) return a.correct - b.correct;
    return a.curriculumOrder - b.curriculumOrder;
  });
}

function shuffleWithRng<T>(items: ReadonlyArray<T>, rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Reordena una lista manteniendo su prioridad base pero evitando más de `maxConsecutive`
 * ejercicios seguidos del mismo `type` siempre que haya otro tipo disponible.
 */
export function avoidExcessConsecutiveSameType<
  T extends PracticeExerciseCandidate,
>(items: ReadonlyArray<T>, maxConsecutive = 3): T[] {
  if (items.length <= maxConsecutive) {
    return [...items];
  }

  const remaining = [...items];
  const result: T[] = [];

  while (remaining.length > 0) {
    const len = result.length;
    let forbiddenType: ExerciseType | null = null;

    if (len >= maxConsecutive) {
      const lastType = result[len - 1]!.type;
      let allSame = true;
      for (let k = 2; k <= maxConsecutive; k += 1) {
        if (result[len - k]!.type !== lastType) {
          allSame = false;
          break;
        }
      }
      if (allSame) {
        forbiddenType = lastType;
      }
    }

    let pickIdx = 0;
    if (forbiddenType !== null) {
      const altIdx = remaining.findIndex((item) => item.type !== forbiddenType);
      if (altIdx !== -1) {
        pickIdx = altIdx;
      }
    }

    const [picked] = remaining.splice(pickIdx, 1);
    if (picked) {
      result.push(picked);
    }
  }

  return result;
}

/**
 * Selecciona entre 8 y 10 ejercicios para la práctica dirigida de un punto gramatical:
 * - Si hay 0 ejercicios, devuelve [].
 * - Si hay menos de 8, usa todos.
 * - Prioridad:
 *   1) Fallados la última vez (`lastAttemptByExerciseId.get(id) === false`)
 *   2) Nunca vistos (`!lastAttemptByExerciseId.has(id)`)
 *   3) Resto al azar (`lastAttemptByExerciseId.get(id) === true`)
 * - Mezcla los tipos evitando más de 3 seguidos del mismo tipo cuando sea posible.
 */
export function selectGrammarPracticeExercises<
  T extends PracticeExerciseCandidate,
>(
  exercises: ReadonlyArray<T>,
  lastAttemptByExerciseId: ReadonlyMap<string, boolean>,
  options?: {
    targetCount?: number;
    rng?: () => number;
  }
): T[] {
  if (exercises.length === 0) {
    return [];
  }

  const rng = options?.rng ?? Math.random;
  const requestedTarget = options?.targetCount ?? 10;
  const maxCount = Math.max(8, Math.min(10, requestedTarget));

  const failedLastTime: T[] = [];
  const neverSeen: T[] = [];
  const passedLastTime: T[] = [];

  for (const ex of exercises) {
    if (!lastAttemptByExerciseId.has(ex.id)) {
      neverSeen.push(ex);
    } else if (lastAttemptByExerciseId.get(ex.id) === false) {
      failedLastTime.push(ex);
    } else {
      passedLastTime.push(ex);
    }
  }

  const prioritized = [
    ...shuffleWithRng(failedLastTime, rng),
    ...shuffleWithRng(neverSeen, rng),
    ...shuffleWithRng(passedLastTime, rng),
  ];

  const chosen =
    prioritized.length <= maxCount
      ? prioritized
      : prioritized.slice(0, maxCount);

  return avoidExcessConsecutiveSameType(chosen, 3);
}

/**
 * Formatea una fecha ISO en tiempo relativo en español (ej. "hace 2 días", "ayer", "hace 5 min").
 */
export function formatRelativeTimeEs(
  isoDate: string | null | undefined,
  now: Date = new Date()
): string | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMinutes = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMinutes < 1) return 'hace un momento';
  if (diffMinutes < 60) return `hace ${diffMinutes} min`;
  if (diffHours < 24) {
    return diffHours === 1 ? 'hace 1 hora' : `hace ${diffHours} horas`;
  }
  if (diffDays === 1) return 'ayer';
  if (diffDays < 30) return `hace ${diffDays} días`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) {
    return diffMonths === 1 ? 'hace 1 mes' : `hace ${diffMonths} meses`;
  }

  const diffYears = Math.floor(diffDays / 365);
  return diffYears === 1 ? 'hace 1 año' : `hace ${diffYears} años`;
}
