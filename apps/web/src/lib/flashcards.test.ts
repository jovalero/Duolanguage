import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUndoReviewSnapshot,
  buildDailyStudyQueue,
  buildFirstLetterHint,
  clampRatingWithHint,
  computeAnkiBucketCounts,
  computeAutoWriteRating,
  computeHighlightDiff,
  countEnglishWords,
  createEmptyFsrsCard,
  findUpcomingDueInfo,
  formatIntervalEs,
  getActiveCounterBucket,
  gradeWrittenFlashcardAnswer,
  levenshteinDistance,
  previewFsrsIntervals,
  resolveCardStudyMode,
  scheduleFsrsReview,
  type FsrsCardState,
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

  it('schedules FSRS reviews monotonically across ratings 1..4 and formats interval labels', () => {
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
    assert.equal(previews[1], '<1 min');
    assert.equal(previews[2], '6 min');
    assert.equal(previews[3], '3 d');
    assert.ok(previews[4].endsWith('d'));

    assert.equal(formatIntervalEs(1, 0), '<1 min');
    assert.equal(formatIntervalEs(10, 0), '10 min');
    assert.equal(formatIntervalEs(0, 1), '1 d');
    assert.equal(formatIntervalEs(0, 4), '4 d');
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

describe('study mode rules: Mixed mode, auto-rating, counters, undo, hints & soon-due', () => {
  it('selects Flip or Write mode accurately in Mixed mode according to card FSRS state', () => {
    // Mixed: New (0), Learning (1), Relearning (3) -> Flip; Review (2) -> Write
    assert.equal(resolveCardStudyMode('mixed', 0), 'flip');
    assert.equal(resolveCardStudyMode('mixed', 1), 'flip');
    assert.equal(resolveCardStudyMode('mixed', 3), 'flip');
    assert.equal(resolveCardStudyMode('mixed', 2), 'write');

    // Explicit overrides
    assert.equal(resolveCardStudyMode('flip', 2), 'flip');
    assert.equal(resolveCardStudyMode('write', 0), 'write');
  });

  it('computes automatic Write rating: perfect -> Bien (3), hint -> Difícil (2), near -> Bien (3), error/dontKnow -> Otra vez (1)', () => {
    assert.equal(
      computeAutoWriteRating({ status: 'perfect', usedHint: false }),
      3
    );
    assert.equal(
      computeAutoWriteRating({ status: 'perfect', usedHint: true }),
      2
    );
    assert.equal(
      computeAutoWriteRating({ status: 'near', usedHint: false }),
      3
    );
    assert.equal(
      computeAutoWriteRating({ status: 'near', usedHint: true }),
      2
    );
    assert.equal(
      computeAutoWriteRating({ status: 'wrong', usedHint: false }),
      1
    );
    assert.equal(
      computeAutoWriteRating({
        status: 'perfect',
        usedHint: false,
        dontKnow: true,
      }),
      1
    );

    // Hint caps manual rating at 2 (Difícil)
    assert.equal(clampRatingWithHint(4, true), 2);
    assert.equal(clampRatingWithHint(3, true), 2);
    assert.equal(clampRatingWithHint(1, true), 1);
    assert.equal(clampRatingWithHint(4, false), 4);
  });

  it('determines which mini counter is underlined and sums the 3 Anki buckets to totalToday', () => {
    assert.equal(getActiveCounterBucket(0), 'new');
    assert.equal(getActiveCounterBucket(1), 'learning');
    assert.equal(getActiveCounterBucket(3), 'learning');
    assert.equal(getActiveCounterBucket(2), 'review');

    const counts = computeAnkiBucketCounts([
      { state: 0 as const },
      { state: 0 as const },
      { state: 1 as const },
      { state: 3 as const },
      { state: 2 as const },
    ]);
    assert.deepEqual(counts, {
      newCount: 2,
      learningCount: 2,
      reviewCount: 1,
      totalToday: 5,
    });
  });

  it('restores previous card state and daily counters on Undo', () => {
    const now = new Date('2026-12-07T12:00:00Z');
    const prevCard: FsrsCardState = {
      ...createEmptyFsrsCard(now),
      state: 2,
      reps: 3,
      stability: 4.5,
      difficulty: 5.2,
      scheduled_days: 5,
    };
    const afterReview = scheduleFsrsReview(prevCard, 3, now).card;

    // Case 1: Undoing a review of an existing card
    const restoredExisting = applyUndoReviewSnapshot({
      srsMap: { 'vocab-1': afterReview },
      newStudiedToday: 2,
      reviewsDoneToday: 5,
      snapshot: {
        vocabId: 'vocab-1',
        hadPreviousRecord: true,
        previousRecord: prevCard,
        wasNewCard: false,
        rating: 3,
        reviewLogId: 99,
        reviewedAtIso: now.toISOString(),
      },
    });
    assert.deepEqual(restoredExisting.srsMap['vocab-1'], prevCard);
    assert.equal(restoredExisting.newStudiedToday, 2);
    assert.equal(restoredExisting.reviewsDoneToday, 4);

    // Case 2: Undoing a brand-new card that had no previous record
    const restoredNew = applyUndoReviewSnapshot({
      srsMap: { 'vocab-new': afterReview },
      newStudiedToday: 1,
      reviewsDoneToday: 0,
      snapshot: {
        vocabId: 'vocab-new',
        hadPreviousRecord: false,
        previousRecord: null,
        wasNewCard: true,
        rating: 3,
        reviewLogId: 100,
        reviewedAtIso: now.toISOString(),
      },
    });
    assert.equal('vocab-new' in restoredNew.srsMap, false);
    assert.equal(restoredNew.newStudiedToday, 0);
  });

  it('formats first-letter hints, word counts, character diffs, and <10 min soon-due learning cards', () => {
    assert.equal(countEnglishWords('excuse me'), 2);
    assert.equal(countEnglishWords('luggage'), 1);
    assert.equal(buildFirstLetterHint('excuse me'), 'e_____ __');

    const diff = computeHighlightDiff('apartmant', 'apartment');
    assert.ok(diff.givenSegments.some((s) => s.changed && s.text === 'a'));
    assert.ok(diff.expectedSegments.some((s) => s.changed && s.text === 'e'));

    const now = new Date('2026-12-07T12:00:00Z');
    const dueIn4Min = new Date(now.getTime() + 4 * 60_000).toISOString();
    const dueTomorrow = new Date(now.getTime() + 24 * 3_600_000).toISOString();
    const upcoming = findUpcomingDueInfo(
      [
        {
          id: 'learn-1',
          state: 1,
          due: dueIn4Min,
          suspended: false,
          buried_until: null,
          payload: null,
        },
        {
          id: 'rev-1',
          state: 2,
          due: dueTomorrow,
          suspended: false,
          buried_until: null,
          payload: null,
        },
      ],
      now,
      10
    );
    assert.equal(upcoming.soonLearningItem?.id, 'learn-1');
    assert.equal(upcoming.soonMinutes, 4);
  });
});
