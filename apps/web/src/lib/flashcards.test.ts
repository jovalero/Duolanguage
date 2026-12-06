import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyStudyQueue,
  createEmptyFsrsCard,
  gradeWrittenFlashcardAnswer,
  levenshteinDistance,
  previewFsrsIntervals,
  scheduleFsrsReview,
} from './flashcards';

describe('flashcards grading & FSRS scheduler', () => {
  it('computes exact Levenshtein distance', () => {
    assert.equal(levenshteinDistance('luggage', 'luggage'), 0);
    assert.equal(levenshteinDistance('lugage', 'luggage'), 1);
    assert.equal(levenshteinDistance('lugaje', 'luggage'), 2);
    assert.equal(levenshteinDistance('valija', 'luggage'), 7);
  });

  it('grades 0 errors green, 1-2 errors green with spelling correction, and >2 errors red', () => {
    const perfect = gradeWrittenFlashcardAnswer('  Luggage! ', 'luggage', 'noun');
    assert.equal(perfect.status, 'perfect');
    assert.equal(perfect.isGreen, true);
    assert.equal(perfect.showCorrection, false);
    assert.equal(perfect.editDistance, 0);
    assert.equal(perfect.suggestedRating, 3);

    const verbInfinitive = gradeWrittenFlashcardAnswer('to arrive', 'arrive', 'verb');
    assert.equal(verbInfinitive.status, 'perfect');
    assert.equal(verbInfinitive.isGreen, true);

    const oneError = gradeWrittenFlashcardAnswer('lugage', 'luggage', 'noun');
    assert.equal(oneError.status, 'near');
    assert.equal(oneError.isGreen, true);
    assert.equal(oneError.showCorrection, true);
    assert.equal(oneError.editDistance, 1);
    assert.equal(oneError.suggestedRating, 2);

    const twoErrors = gradeWrittenFlashcardAnswer('apartmant', 'apartment', 'noun');
    assert.equal(twoErrors.status, 'near');
    assert.equal(twoErrors.isGreen, true);
    assert.equal(twoErrors.showCorrection, true);
    assert.equal(twoErrors.editDistance, 1);

    const twoRealErrors = gradeWrittenFlashcardAnswer('aprtmant', 'apartment', 'noun');
    assert.equal(twoRealErrors.status, 'near');
    assert.equal(twoRealErrors.isGreen, true);
    assert.equal(twoRealErrors.showCorrection, true);
    assert.equal(twoRealErrors.editDistance, 2);

    const threeErrors = gradeWrittenFlashcardAnswer('aprtmn', 'apartment', 'noun');
    assert.equal(threeErrors.status, 'wrong');
    assert.equal(threeErrors.isGreen, false);
    assert.equal(threeErrors.showCorrection, true);
    assert.equal(threeErrors.editDistance, 3);
    assert.equal(threeErrors.suggestedRating, 1);

    const empty = gradeWrittenFlashcardAnswer('   ', 'apartment', 'noun');
    assert.equal(empty.status, 'wrong');
    assert.equal(empty.isGreen, false);
  });

  it('schedules FSRS reviews monotonically across ratings 1..4', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const card0 = createEmptyFsrsCard(now);

    const r1 = scheduleFsrsReview(card0, 1, now);
    const r2 = scheduleFsrsReview(card0, 2, now);
    const r3 = scheduleFsrsReview(card0, 3, now);
    const r4 = scheduleFsrsReview(card0, 4, now);

    assert.equal(r1.card.state, 1);
    assert.equal(r3.card.state, 2);
    assert.ok(new Date(r1.card.due).getTime() < new Date(r2.card.due).getTime());
    assert.ok(new Date(r2.card.due).getTime() < new Date(r3.card.due).getTime());
    assert.ok(new Date(r3.card.due).getTime() <= new Date(r4.card.due).getTime());

    const previews = previewFsrsIntervals(card0, now);
    assert.equal(previews[1], '1 min');
    assert.ok(previews[4].endsWith('d'));
  });

  it('builds daily queue respecting new limit, buried cards, and mixing', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const pastIso = '2026-12-05T12:00:00Z';
    const futureIso = '2026-12-07T12:00:00Z';

    const items = [
      { id: 'due-1', state: 2 as const, due: pastIso, suspended: false, buried_until: null, payload: 'd1' },
      { id: 'buried', state: 2 as const, due: pastIso, suspended: false, buried_until: futureIso, payload: 'b' },
      { id: 'new-1', state: 0 as const, due: pastIso, suspended: false, buried_until: null, payload: 'n1' },
      { id: 'new-2', state: 0 as const, due: pastIso, suspended: false, buried_until: null, payload: 'n2' },
    ];

    const queue = buildDailyStudyQueue(items, {
      newCardsPerDay: 2,
      maxReviewsPerDay: 50,
      newStudiedToday: 1,
      now,
    });

    assert.deepEqual(
      queue.map((q) => q.id),
      ['due-1', 'new-1']
    );
  });
});
