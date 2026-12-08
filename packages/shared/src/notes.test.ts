import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNotePracticeSession,
  checkNoteAnswer,
  findDuplicateNote,
  getStudyDayKey,
  groupNotesByStudyDay,
  mergeTranslations,
  parseBulkNotesInput,
  recordFirstAttemptStat,
  scheduleRequeueAfterError,
  type WordNoteRecord,
} from './notes';

describe('checkNoteAnswer', () => {
  it('ignores leading articles in Spanish and English, and "to " in English verbs', () => {
    assert.equal(checkNoteAnswer('la casa', 'casa', 'en-es').status, 'correct');
    assert.equal(checkNoteAnswer('un perro', 'el perro', 'en-es').status, 'correct');
    assert.equal(checkNoteAnswer('the house', 'house', 'es-en').status, 'correct');
    assert.equal(checkNoteAnswer('to run', 'run', 'es-en').status, 'correct');
    assert.equal(checkNoteAnswer('arrive', 'to arrive', 'es-en').status, 'correct');
  });

  it('accepts multiple translations (, / ;) and text without parentheses', () => {
    const res1 = checkNoteAnswer('con permiso', 'disculpa, con permiso', 'en-es');
    assert.equal(res1.status, 'correct');

    const res2 = checkNoteAnswer('perdón', 'disculpa / perdón; permiso', 'en-es');
    assert.equal(res2.status, 'correct');

    const res3 = checkNoteAnswer('disculpa', 'disculpa (formal)', 'en-es');
    assert.equal(res3.status, 'correct');
  });

  it('returns "near" (casi) when only diacritics/tildes differ', () => {
    const res = checkNoteAnswer('estacion', 'estación', 'en-es');
    assert.equal(res.status, 'near');
    assert.equal(res.isAccepted, true);
    assert.equal(res.accentOnlyDiff, true);
    assert.equal(res.matchedExpected, 'estación');
  });

  it('enforces typo edit distance limits: 0 for <5 chars, 1 for 5..8 chars, 2 for >=9 chars', () => {
    // <5 chars ("book" = 4): 1 typo -> wrong
    assert.equal(checkNoteAnswer('bok', 'book', 'es-en').status, 'wrong');

    // 5..8 chars ("house" = 5): 1 typo -> near; 2 typos -> wrong
    assert.equal(checkNoteAnswer('houze', 'house', 'es-en').status, 'near');
    assert.equal(checkNoteAnswer('hoze', 'house', 'es-en').status, 'wrong');

    // >=9 chars ("apartment" = 9): 2 typos -> near; 3 typos -> wrong
    assert.equal(checkNoteAnswer('aprtmant', 'apartment', 'es-en').status, 'near');
    assert.equal(checkNoteAnswer('aprtmn', 'apartment', 'es-en').status, 'wrong');
  });
});

describe('study day grouping, duplicates, bulk parsing, and practice session', () => {
  const sampleNotes: WordNoteRecord[] = [
    {
      id: 'n1',
      word: 'luggage',
      translation: 'equipaje',
      example: null,
      times_correct: 3,
      times_wrong: 0,
      streak_correct: 3,
      last_practiced_at: null,
      created_at: '2026-12-07T06:00:00.000Z', // 03:00 AR -> belongs to 2026-12-06 study day (before 4:00)
    },
    {
      id: 'n2',
      word: 'excuse me',
      translation: 'disculpa',
      example: 'Excuse me, please.',
      times_correct: 0,
      times_wrong: 2,
      streak_correct: 0,
      last_practiced_at: null,
      created_at: '2026-12-07T15:00:00.000Z', // 12:00 AR -> 2026-12-07
    },
  ];

  it('computes study day with timezone and 4:00 AM cutoff', () => {
    assert.equal(
      getStudyDayKey('2026-12-07T06:00:00.000Z', 'America/Argentina/Buenos_Aires', 4),
      '2026-12-06'
    );
    assert.equal(
      getStudyDayKey('2026-12-07T08:00:00.000Z', 'America/Argentina/Buenos_Aires', 4),
      '2026-12-07'
    );

    const groups = groupNotesByStudyDay(
      sampleNotes,
      'America/Argentina/Buenos_Aires',
      4,
      new Date('2026-12-07T15:00:00.000Z')
    );
    assert.equal(groups.length, 2);
    assert.equal(groups[0]?.heading, 'Ayer');
    assert.equal(groups[1]?.heading, 'Hoy');
  });

  it('detects duplicates, merges translations, and parses bulk lines', () => {
    const dup = findDuplicateNote(sampleNotes, '  LUGGAGE ');
    assert.equal(dup?.id, 'n1');
    assert.equal(mergeTranslations('equipaje', 'valija, equipaje'), 'equipaje, valija');

    const bulk = parseBulkNotesInput(
      'luggage - valija\nboarding pass = tarjeta de embarque\nbad line\nboarding pass - duplicada',
      sampleNotes
    );
    assert.deepEqual(
      bulk.map((b) => b.status),
      ['duplicate_existing', 'valid', 'invalid', 'duplicate_in_batch']
    );
  });

  it('builds practice session, requeues errors 3..5 later max 2 times, and records only first attempt', () => {
    const difficult = buildNotePracticeSession({
      notes: sampleNotes,
      source: 'difficult',
      count: 10,
    });
    assert.deepEqual(
      difficult.map((n) => n.id),
      ['n2']
    );

    const remaining = [
      { note: sampleNotes[0]!, reappearCount: 0 },
      { note: sampleNotes[0]!, reappearCount: 0 },
      { note: sampleNotes[0]!, reappearCount: 0 },
      { note: sampleNotes[0]!, reappearCount: 0 },
    ];
    const requeued = scheduleRequeueAfterError(
      remaining,
      { note: sampleNotes[1]!, reappearCount: 0 },
      () => 0
    );
    assert.equal(requeued[3]?.note.id, 'n2');
    assert.equal(requeued[3]?.reappearCount, 1);

    // Max 2 reappearances
    const capped = scheduleRequeueAfterError(
      remaining,
      { note: sampleNotes[1]!, reappearCount: 2 },
      () => 0
    );
    assert.equal(capped.length, 4);

    // First attempt only
    const stats = new Map<string, boolean>();
    recordFirstAttemptStat(stats, 'n2', false);
    recordFirstAttemptStat(stats, 'n2', true);
    assert.equal(stats.get('n2'), false);
  });
});
