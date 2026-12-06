import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCurriculumOrder,
  computeGrammarSummary,
  computeMasteryState,
  filterAndSortGrammarPoints,
  formatRelativeTimeEs,
  selectGrammarPracticeExercises,
  type PracticeExerciseCandidate,
} from './grammar';
import type { ExerciseType } from './types';

describe('computeMasteryState', () => {
  it('returns "new" when there are 0 attempts', () => {
    assert.equal(computeMasteryState(0, 0), 'new');
  });

  it('returns "learning" for 4 correct and 1 incorrect (under 5 correct)', () => {
    assert.equal(computeMasteryState(4, 1), 'learning');
  });

  it('returns "mastered" for 5 correct and 0 incorrect (100% accuracy)', () => {
    assert.equal(computeMasteryState(5, 0), 'mastered');
  });

  it('returns "learning" for 5 correct and 2 incorrect (~71.4% < 80%)', () => {
    assert.equal(computeMasteryState(5, 2), 'learning');
  });

  it('can drop from "mastered" down to "learning" when new errors lower accuracy below 80%', () => {
    // 5 correct, 1 incorrect = 83.33% -> mastered
    const before = computeMasteryState(5, 1);
    assert.equal(before, 'mastered');

    // User misses the next exercise -> 5 correct, 2 incorrect = 71.43% -> drops to learning
    const afterMiss = computeMasteryState(5, 2);
    assert.equal(afterMiss, 'learning');

    // Recovers after 3 more correct -> 8 correct, 2 incorrect = 80.0% -> mastered again
    const afterRecovery = computeMasteryState(8, 2);
    assert.equal(afterRecovery, 'mastered');
  });
});

describe('computeCurriculumOrder & filterAndSortGrammarPoints', () => {
  it('orders grammar points by first teaching lesson (unit.position, lesson.position), never by UUID', () => {
    const units = [
      { id: 'u-uuid-999', position: 2 },
      { id: 'u-uuid-001', position: 1 },
    ];
    const lessons = [
      {
        id: 'l-uuid-exam',
        unit_id: 'u-uuid-999',
        slug: 'a1-exam',
        title: 'Examen final',
        position: 1,
        is_level_exam: true,
      },
      {
        id: 'l-uuid-u2-l1',
        unit_id: 'u-uuid-999',
        slug: 'u2-l1',
        title: 'Presente simple',
        position: 1,
        is_level_exam: false,
      },
      {
        id: 'l-uuid-u1-l2',
        unit_id: 'u-uuid-001',
        slug: 'u1-l2',
        title: 'Artículos',
        position: 2,
        is_level_exam: false,
      },
      {
        id: 'l-uuid-u1-l1',
        unit_id: 'u-uuid-001',
        slug: 'u1-l1',
        title: 'Verbo to be',
        position: 1,
        is_level_exam: false,
      },
    ];

    const lessonGrammar = [
      // Even if a point also appears in a later lesson or exam, its FIRST teaching lesson wins
      { lesson_id: 'l-uuid-u2-l1', grammar_point_id: 'gp-aaa' },
      { lesson_id: 'l-uuid-u1-l2', grammar_point_id: 'gp-mmm' },
      { lesson_id: 'l-uuid-u1-l1', grammar_point_id: 'gp-zzz' },
      { lesson_id: 'l-uuid-u2-l1', grammar_point_id: 'gp-zzz' },
    ];

    // Points arrive ordered by UUID (gp-aaa, gp-mmm, gp-zzz) as returned by RPC
    const points = [
      {
        grammar_point_id: 'gp-aaa',
        slug: 'present-simple',
        title: 'Present Simple',
        correct: 5,
        incorrect: 0,
      },
      {
        grammar_point_id: 'gp-mmm',
        slug: 'articles',
        title: 'Artículos a / an',
        correct: 2,
        incorrect: 3,
      },
      {
        grammar_point_id: 'gp-zzz',
        slug: 'verb-to-be',
        title: 'Verbo to be',
        correct: 0,
        incorrect: 0,
      },
    ];

    const ordered = computeCurriculumOrder({
      points,
      units,
      lessons,
      lessonGrammar,
    });

    assert.deepEqual(
      ordered.map((p) => p.slug),
      ['verb-to-be', 'articles', 'present-simple']
    );
    assert.equal(ordered[0]?.firstLessonSlug, 'u1-l1');
    assert.equal(ordered[1]?.firstLessonSlug, 'u1-l2');
    assert.equal(ordered[2]?.firstLessonSlug, 'u2-l1');

    const summary = computeGrammarSummary(ordered);
    assert.equal(
      summary.mastered + summary.learning + summary.not_started,
      summary.total
    );
    assert.deepEqual(summary, {
      total: 3,
      mastered: 1,
      learning: 1,
      not_started: 1,
    });

    // Weakest first ("debiles"): lowest accuracy first, and "new" (0 attempts) at the end
    const weakestSorted = filterAndSortGrammarPoints(
      ordered,
      'todos',
      'debiles'
    );
    assert.deepEqual(
      weakestSorted.map((p) => p.slug),
      ['articles', 'present-simple', 'verb-to-be']
    );

    // Filter "pendientes" = new + learning
    const pendingOnly = filterAndSortGrammarPoints(
      ordered,
      'pendientes',
      'curriculo'
    );
    assert.deepEqual(
      pendingOnly.map((p) => p.slug),
      ['verb-to-be', 'articles']
    );
  });
});

describe('selectGrammarPracticeExercises', () => {
  function makeEx(id: string, type: ExerciseType): PracticeExerciseCandidate {
    return { id, type };
  }

  it('returns empty array when there are 0 exercises', () => {
    const selected = selectGrammarPracticeExercises([], new Map());
    assert.deepEqual(selected, []);
  });

  it('uses all exercises when the grammar point has fewer than 8 exercises', () => {
    const pool = [
      makeEx('e1', 'fill_blank'),
      makeEx('e2', 'translate_write'),
      makeEx('e3', 'word_order'),
      makeEx('e4', 'dictation'),
      makeEx('e5', 'listen_choose'),
    ];
    const selected = selectGrammarPracticeExercises(pool, new Map(), {
      rng: () => 0.42,
    });
    assert.equal(selected.length, 5);
  });

  it('prioritizes failed last time -> never seen -> passed last time, caps at 10, and avoids >3 consecutive of same type', () => {
    const pool: PracticeExerciseCandidate[] = [
      // Passed last time (lowest priority)
      makeEx('pass-1', 'fill_blank'),
      makeEx('pass-2', 'translate_write'),
      makeEx('pass-3', 'word_order'),
      makeEx('pass-4', 'dictation'),
      // Never seen (middle priority)
      makeEx('unseen-1', 'fill_blank'),
      makeEx('unseen-2', 'fill_blank'),
      makeEx('unseen-3', 'translate_write'),
      makeEx('unseen-4', 'word_order'),
      makeEx('unseen-5', 'listen_choose'),
      // Failed last time (highest priority - 4 in a row of fill_blank to test mixing!)
      makeEx('fail-1', 'fill_blank'),
      makeEx('fail-2', 'fill_blank'),
      makeEx('fail-3', 'fill_blank'),
      makeEx('fail-4', 'fill_blank'),
    ];

    const outcomes = new Map<string, boolean>([
      ['fail-1', false],
      ['fail-2', false],
      ['fail-3', false],
      ['fail-4', false],
      ['pass-1', true],
      ['pass-2', true],
      ['pass-3', true],
      ['pass-4', true],
    ]);

    const selected = selectGrammarPracticeExercises(pool, outcomes, {
      targetCount: 10,
      rng: () => 0.1,
    });

    assert.equal(selected.length, 10);

    const selectedIds = new Set(selected.map((s) => s.id));
    // All 4 failed and all 5 unseen must be included before taking only 1 passed
    for (const mustHave of [
      'fail-1',
      'fail-2',
      'fail-3',
      'fail-4',
      'unseen-1',
      'unseen-2',
      'unseen-3',
      'unseen-4',
      'unseen-5',
    ]) {
      assert.equal(selectedIds.has(mustHave), true, `Missing ${mustHave}`);
    }

    // Verify no more than 3 consecutive exercises have the same type
    let streak = 1;
    for (let i = 1; i < selected.length; i += 1) {
      if (selected[i]!.type === selected[i - 1]!.type) {
        streak += 1;
      } else {
        streak = 1;
      }
      assert.ok(
        streak <= 3,
        `Found ${streak} consecutive exercises of type ${selected[i]!.type}`
      );
    }
  });
});

describe('formatRelativeTimeEs', () => {
  it('formats relative Spanish timestamps cleanly', () => {
    const now = new Date('2026-12-06T16:00:00.000Z');
    assert.equal(formatRelativeTimeEs(null, now), null);
    assert.equal(
      formatRelativeTimeEs('2026-12-04T15:00:00.000Z', now),
      'hace 2 días'
    );
    assert.equal(
      formatRelativeTimeEs('2026-12-05T14:00:00.000Z', now),
      'ayer'
    );
    assert.equal(
      formatRelativeTimeEs('2026-12-06T15:45:00.000Z', now),
      'hace 15 min'
    );
  });
});
