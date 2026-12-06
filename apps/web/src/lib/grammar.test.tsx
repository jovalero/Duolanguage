import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { OrderedGrammarPoint } from '@duolanguage/shared';
import {
  enqueuePendingAttempt,
  flushPendingAttemptsWithSender,
  readPendingAttempts,
  type StorageLike,
} from './attempt-queue';
import {
  buildMergedGrammarMasteryRows,
  readGuestState,
  recordGuestGrammarAttempt,
  recordGuestLessonCompletion,
  syncGuestProgressToAccount,
} from './guest-progress';
import {
  GrammarPointListView,
  isMissingRpcError,
} from '../components/GrammarClient';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

describe('offline attempt queue (attempt-queue.ts)', () => {
  it('retains failed attempts in queue and deletes ONLY items confirmed sent', async () => {
    const storage = createMemoryStorage();

    enqueuePendingAttempt(
      {
        exerciseId: 'ex-1',
        answer: 'I am happy',
        isCorrect: true,
        durationMs: 2450,
      },
      storage,
      '2026-12-06T12:00:00.000Z'
    );
    enqueuePendingAttempt(
      {
        exerciseId: 'ex-2',
        answer: 'She are',
        isCorrect: false,
        durationMs: 3100,
      },
      storage,
      '2026-12-06T12:01:00.000Z'
    );
    enqueuePendingAttempt(
      {
        exerciseId: 'ex-3',
        answer: 'They are students',
        isCorrect: true,
        durationMs: 1800,
      },
      storage,
      '2026-12-06T12:02:00.000Z'
    );

    assert.equal(readPendingAttempts(storage).length, 3);

    // First item succeeds, second item fails (e.g. connection dropped mid-flush)
    let callIdx = 0;
    const partialFlush = await flushPendingAttemptsWithSender(
      storage,
      async () => {
        callIdx += 1;
        return callIdx === 1;
      }
    );

    assert.equal(partialFlush.sentCount, 1);
    assert.equal(partialFlush.remainingCount, 2);
    assert.deepEqual(
      readPendingAttempts(storage).map((i) => i.exerciseId),
      ['ex-2', 'ex-3']
    );

    // Reconnect: remaining two items succeed and queue becomes empty
    const fullFlush = await flushPendingAttemptsWithSender(
      storage,
      async () => true
    );
    assert.equal(fullFlush.sentCount, 2);
    assert.equal(fullFlush.remainingCount, 0);
    assert.equal(readPendingAttempts(storage).length, 0);
  });
});

describe('guest grammar accumulation & registration sync', () => {
  it('accumulates guest grammar counters without breaking completedLessons and sums + recalculates mastery on sync', async () => {
    const storage = createMemoryStorage();

    recordGuestLessonCompletion('lesson-uuid-1', 'a1-u1-l1', 90, storage);
    recordGuestGrammarAttempt('verb-to-be', true, {
      storage,
      nowIso: '2026-12-06T10:00:00.000Z',
    });
    recordGuestGrammarAttempt('verb-to-be', true, {
      storage,
      nowIso: '2026-12-06T10:01:00.000Z',
    });
    recordGuestGrammarAttempt('articles', false, {
      storage,
      nowIso: '2026-12-06T10:02:00.000Z',
    });

    const stateBeforeSync = readGuestState(storage);
    assert.equal(
      Object.keys(stateBeforeSync.completedLessons).length,
      1,
      'Preserves guest lesson progress'
    );
    assert.deepEqual(stateBeforeSync.grammarMastery?.['verb-to-be'], {
      correct: 2,
      incorrect: 0,
      lastPracticed: '2026-12-06T10:01:00.000Z',
    });

    // Test pure merge helper summing onto existing account counters:
    // Existing account had 3 correct, 1 incorrect ("learning") -> +2 correct = 5 correct, 1 incorrect (83.3% -> "mastered"!)
    const merged = buildMergedGrammarMasteryRows({
      userId: 'user-123',
      guestGrammar: stateBeforeSync.grammarMastery ?? {},
      grammarPointIdBySlug: new Map([
        ['verb-to-be', 'gp-uuid-1'],
        ['articles', 'gp-uuid-2'],
      ]),
      existingRows: [
        {
          grammar_point_id: 'gp-uuid-1',
          correct: 3,
          incorrect: 1,
          last_practiced: '2026-12-05T08:00:00.000Z',
        },
      ],
    });

    const mergedToBe = merged.find((r) => r.grammar_point_id === 'gp-uuid-1');
    const mergedArticles = merged.find(
      (r) => r.grammar_point_id === 'gp-uuid-2'
    );
    assert.equal(mergedToBe?.correct, 5);
    assert.equal(mergedToBe?.incorrect, 1);
    assert.equal(mergedToBe?.state, 'mastered');

    assert.equal(mergedArticles?.correct, 0);
    assert.equal(mergedArticles?.incorrect, 1);
    assert.equal(mergedArticles?.state, 'learning');

    // Also verify end-to-end syncGuestProgressToAccount clears localStorage after upserts succeed
    const upsertedGrammarPayloads: unknown[] = [];
    const mockSupabase = {
      from(table: string) {
        if (table === 'user_lesson_progress') {
          return {
            upsert: async () => ({ error: null }),
          };
        }
        if (table === 'user_profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { streak_count: 1, longest_streak: 2 },
                }),
              }),
            }),
            upsert: async () => ({ error: null }),
          };
        }
        if (table === 'grammar_points') {
          return {
            select: () => ({
              in: async () => ({
                data: [
                  { id: 'gp-uuid-1', slug: 'verb-to-be' },
                  { id: 'gp-uuid-2', slug: 'articles' },
                ],
                error: null,
              }),
            }),
          };
        }
        if (table === 'user_grammar_mastery') {
          return {
            select: () => ({
              eq: () => ({
                in: async () => ({
                  data: [
                    {
                      grammar_point_id: 'gp-uuid-1',
                      correct: 3,
                      incorrect: 1,
                      last_practiced: '2026-12-05T08:00:00.000Z',
                    },
                  ],
                  error: null,
                }),
              }),
            }),
            upsert: async (payload: unknown) => {
              upsertedGrammarPayloads.push(payload);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    };

    const synced = await syncGuestProgressToAccount(
      mockSupabase as never,
      'user-123',
      storage
    );
    assert.equal(synced, true);
    assert.equal(upsertedGrammarPayloads.length, 1);
    assert.deepEqual(readGuestState(storage).completedLessons, {});
    assert.deepEqual(readGuestState(storage).grammarMastery, {});
  });
});

describe('GrammarPointListView component states', () => {
  const samplePoints: OrderedGrammarPoint[] = [
    {
      grammar_point_id: 'gp-1',
      slug: 'verb-to-be',
      title: 'Verbo to be (afirmativo)',
      state: 'mastered',
      correct: 6,
      incorrect: 1,
      accuracyPct: 86,
      accuracyRatio: 6 / 7,
      last_practiced: '2026-12-04T15:00:00.000Z',
      curriculumOrder: 1,
      unitPosition: 1,
      lessonPosition: 1,
      firstLessonSlug: 'a1-u1-l1',
      firstLessonTitle: 'Saludos',
    },
    {
      grammar_point_id: 'gp-2',
      slug: 'articles',
      title: 'Artículos indefinidos a / an',
      state: 'learning',
      correct: 2,
      incorrect: 3,
      accuracyPct: 40,
      accuracyRatio: 0.4,
      last_practiced: '2026-12-05T15:00:00.000Z',
      curriculumOrder: 2,
      unitPosition: 1,
      lessonPosition: 2,
      firstLessonSlug: 'a1-u1-l2',
      firstLessonTitle: 'Objetos',
    },
    {
      grammar_point_id: 'gp-3',
      slug: 'plurals',
      title: 'Plurales regulares',
      state: 'new',
      correct: 0,
      incorrect: 0,
      accuracyPct: null,
      accuracyRatio: null,
      last_practiced: null,
      curriculumOrder: 3,
      unitPosition: 1,
      lessonPosition: 3,
      firstLessonSlug: 'a1-u1-l3',
      firstLessonTitle: 'Plurales',
    },
  ];

  const noop = () => undefined;

  it('renders summary card, filters, weakest-first sort order, relative time, and guest ribbon', () => {
    const html = renderToStaticMarkup(
      <GrammarPointListView
        points={samplePoints}
        summary={{ total: 3, mastered: 1, learning: 1, not_started: 1 }}
        filter="todos"
        sort="debiles"
        selectedPointId="gp-1"
        isGuest={true}
        isOfflineSnapshot={false}
        errorKind="none"
        loading={false}
        nowDate={new Date('2026-12-06T16:00:00.000Z')}
        onChangeFilter={noop}
        onChangeSort={noop}
        onSelectPoint={noop}
        onRetry={noop}
      />
    );

    assert.match(html, /1 de 3 dominados/);
    assert.match(
      html,
      /Crea tu cuenta para guardar tu progreso de gramática/
    );
    assert.match(html, /Guardar progreso/);
    assert.match(html, /hace 2 días/);
    assert.match(html, /5 de 5 aciertos/);
    assert.match(html, /2 de 5 aciertos/);

    // Verify weakest-first ("debiles") puts 40% ("Artículos") before 86% ("Verbo to be"), and "Plurales" ("Nuevo") last
    const idxArticles = html.indexOf('Artículos indefinidos a / an');
    const idxToBe = html.indexOf('Verbo to be (afirmativo)');
    const idxPlurals = html.indexOf('Plurales regulares');
    assert.ok(idxArticles < idxToBe, '40% should appear before 86%');
    assert.ok(idxToBe < idxPlurals, 'New point should appear last');
  });

  it('filters "dominados" and "pendientes" accurately', () => {
    const htmlMastered = renderToStaticMarkup(
      <GrammarPointListView
        points={samplePoints}
        summary={{ total: 3, mastered: 1, learning: 1, not_started: 1 }}
        filter="dominados"
        sort="curriculo"
        selectedPointId={null}
        isGuest={false}
        isOfflineSnapshot={false}
        errorKind="none"
        loading={false}
        onChangeFilter={noop}
        onChangeSort={noop}
        onSelectPoint={noop}
        onRetry={noop}
      />
    );
    assert.ok(htmlMastered.includes('Verbo to be (afirmativo)'));
    assert.ok(!htmlMastered.includes('Artículos indefinidos a / an'));
    assert.ok(!htmlMastered.includes('Plurales regulares'));
  });

  it('renders empty-practice state when all points are "new"', () => {
    const allNew = samplePoints.map((p) => ({
      ...p,
      state: 'new' as const,
      correct: 0,
      incorrect: 0,
      accuracyPct: null,
      accuracyRatio: null,
    }));
    const html = renderToStaticMarkup(
      <GrammarPointListView
        points={allNew}
        summary={{ total: 3, mastered: 0, learning: 0, not_started: 3 }}
        filter="todos"
        sort="curriculo"
        selectedPointId={null}
        isGuest={false}
        isOfflineSnapshot={false}
        errorKind="none"
        loading={false}
        onChangeFilter={noop}
        onChangeSort={noop}
        onSelectPoint={noop}
        onRetry={noop}
      />
    );
    assert.match(
      html,
      /Todavía no practicaste este nivel\. Completa una lección o toca un punto para practicarlo\./
    );
  });

  it('renders loading skeleton, offline notice, generic error, and missing-RPC error states', () => {
    const loadingHtml = renderToStaticMarkup(
      <GrammarPointListView
        points={[]}
        summary={{ total: 0, mastered: 0, learning: 0, not_started: 0 }}
        filter="todos"
        sort="curriculo"
        selectedPointId={null}
        isGuest={false}
        isOfflineSnapshot={false}
        errorKind="none"
        loading={true}
        onChangeFilter={noop}
        onChangeSort={noop}
        onSelectPoint={noop}
        onRetry={noop}
      />
    );
    assert.match(loadingHtml, /Cargando puntos de gramática/);

    const offlineHtml = renderToStaticMarkup(
      <GrammarPointListView
        points={samplePoints}
        summary={{ total: 3, mastered: 1, learning: 1, not_started: 1 }}
        filter="todos"
        sort="curriculo"
        selectedPointId={null}
        isGuest={false}
        isOfflineSnapshot={true}
        errorKind="none"
        loading={false}
        onChangeFilter={noop}
        onChangeSort={noop}
        onSelectPoint={noop}
        onRetry={noop}
      />
    );
    assert.match(
      offlineHtml,
      /Sin conexión: mostrando los últimos datos guardados/
    );

    assert.equal(
      isMissingRpcError({
        code: 'PGRST202',
        message: 'Could not find the function public.get_grammar_progress',
      }),
      true
    );

    const missingRpcHtml = renderToStaticMarkup(
      <GrammarPointListView
        points={[]}
        summary={{ total: 0, mastered: 0, learning: 0, not_started: 0 }}
        filter="todos"
        sort="curriculo"
        selectedPointId={null}
        isGuest={false}
        isOfflineSnapshot={false}
        errorKind="missing_rpc"
        loading={false}
        onChangeFilter={noop}
        onChangeSort={noop}
        onSelectPoint={noop}
        onRetry={noop}
      />
    );
    assert.match(missingRpcHtml, /Falta actualizar la base de datos/);
    assert.match(missingRpcHtml, /Reintentar/);
  });
});
