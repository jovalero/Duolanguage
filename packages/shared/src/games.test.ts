import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONVERSATION_SCENARIOS,
  GAME_LEVEL_CODES,
  aggregateGameStats,
  buildListeningChallengeSession,
  buildSentenceBuilderSession,
  buildWordMatchSession,
  checkListeningAttempt,
  checkSentenceBuilderAttempt,
  computeGameSessionScore,
  evaluateConversationTurn,
  getConversationTurnsForLevel,
  isValidGameId,
  mergeGameHistories,
  normalizeGameLevel,
  type GameHistoryEntry,
  type RawDbGameExercise,
  type RawDbGameVocab,
} from './games';
import { normalizeAnswer } from './answer';

const deterministicRng = (() => {
  let seed = 42;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
})();

describe('Shared games engine & scoring', () => {
  it('validates game IDs and normalizes CEFR levels A1-C2', () => {
    assert.equal(isValidGameId('sentence-builder'), true);
    assert.equal(isValidGameId('listening-challenge'), true);
    assert.equal(isValidGameId('word-match'), true);
    assert.equal(isValidGameId('real-life-conversations'), true);
    assert.equal(isValidGameId('unknown-game'), false);

    assert.equal(normalizeGameLevel('b2'), 'B2');
    assert.equal(normalizeGameLevel('c2'), 'C2');
    assert.equal(normalizeGameLevel('invalid', 'A2'), 'A2');
  });

  it('computes XP, accuracy, perfect bonus, and aggregates history stats', () => {
    const perfect = computeGameSessionScore({
      gameId: 'sentence-builder',
      levelCode: 'B1',
      correctCount: 8,
      incorrectCount: 0,
      totalRounds: 8,
      durationSeconds: 70,
      maxCombo: 8,
    });

    assert.equal(perfect.accuracyPct, 100);
    assert.ok(perfect.perfectBonusXp > 0);
    assert.ok(perfect.speedBonusXp > 0);
    assert.ok(perfect.comboBonusXp > 0);
    assert.ok(perfect.xpEarned >= 150);

    const h1: GameHistoryEntry = {
      id: 'm1',
      gameId: 'sentence-builder',
      levelCode: 'A1',
      xpEarned: 120,
      scorePoints: 800,
      correctCount: 7,
      incorrectCount: 1,
      totalRounds: 8,
      accuracyPct: 88,
      durationSeconds: 95,
      playedAt: '2026-12-08T10:00:00.000Z',
    };
    const h2: GameHistoryEntry = {
      id: 'm2',
      gameId: 'word-match',
      levelCode: 'B2',
      xpEarned: 180,
      scorePoints: 950,
      correctCount: 6,
      incorrectCount: 0,
      totalRounds: 6,
      accuracyPct: 100,
      durationSeconds: 60,
      playedAt: '2026-12-08T11:00:00.000Z',
    };

    const merged = mergeGameHistories([h1], [h2, h1]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0]?.id, 'm2');

    const stats = aggregateGameStats(merged);
    assert.equal(stats.totalXp, 300);
    assert.equal(stats.totalMatches, 2);
    assert.equal(stats.totalCorrect, 13);
    assert.equal(stats.totalIncorrect, 1);
    assert.equal(stats.averageAccuracyPct, 94);
    assert.equal(stats.bestXpByGame['word-match'], 180);
  });

  it('builds progressive 5-10 round Sentence Builder sessions across A1-C2 with shuffled tokens', () => {
    const sampleDb: RawDbGameExercise[] = [
      {
        id: 'ex-wo-1',
        type: 'word_order',
        prompt: 'Ordena la frase',
        content: {
          words: ['I', 'have', 'to', 'study'],
          translation: 'Tengo que estudiar.',
        },
        answer: 'I have to study',
        accepted_answers: [],
        explanation_md: 'Usamos **have to** para obligación.',
      },
    ];

    for (const level of GAME_LEVEL_CODES) {
      const rounds = buildSentenceBuilderSession({
        levelCode: level,
        dbExercises: level === 'A1' ? sampleDb : [],
        roundCount: 8,
        rng: deterministicRng,
      });

      assert.ok(rounds.length >= 5 && rounds.length <= 10);
      for (let i = 1; i < rounds.length; i += 1) {
        assert.ok(
          rounds[i]!.difficultyStep >= rounds[i - 1]!.difficultyStep,
          'rounds should progress from easier to harder'
        );
      }

      for (const r of rounds) {
        assert.notEqual(
          normalizeAnswer(r.words.join(' ')),
          normalizeAnswer(r.answer),
          'initial word bank should be shuffled away from exact answer order'
        );
      }
    }

    assert.equal(
      checkSentenceBuilderAttempt(['I', 'have', 'to', 'study'], {
        answer: 'I have to study.',
        acceptedAnswers: [],
      }),
      true
    );
    assert.equal(
      checkSentenceBuilderAttempt(['study', 'I', 'to', 'have'], {
        answer: 'I have to study.',
        acceptedAnswers: [],
      }),
      false
    );
  });

  it('builds Listening Challenge sessions mixing multiple_choice and dictation across A1-C2', () => {
    for (const level of GAME_LEVEL_CODES) {
      const rounds = buildListeningChallengeSession({
        levelCode: level,
        dbExercises: [],
        roundCount: 6,
        rng: deterministicRng,
      });

      assert.equal(rounds.length, 6);
      assert.ok(rounds.some((r) => r.mode === 'multiple_choice'));
      assert.ok(rounds.some((r) => r.mode === 'dictation'));
    }

    assert.equal(
      checkListeningAttempt('Can I pay by credit card', {
        mode: 'dictation',
        answer: 'Can I pay by credit card?',
        acceptedAnswers: [],
      }),
      true
    );
  });

  it('builds Word Match sessions with 4->5->6 progressive pairs covering EN-ES, visual icons, and idioms', () => {
    const vocab: RawDbGameVocab[] = Array.from({ length: 12 }, (_, idx) => ({
      id: `v-${idx}`,
      lemma: `word-${idx}`,
      translation: `palabra-${idx}`,
      pos_type: 'noun',
      example_en: null,
      example_es: null,
      audio_asset_id: null,
    }));

    const boards = buildWordMatchSession({
      levelCode: 'B1',
      dbExercises: [],
      dbVocab: vocab,
      roundCount: 6,
      rng: deterministicRng,
    });

    assert.equal(boards.length, 6);
    assert.ok(boards.some((b) => b.category === 'en_es'));
    assert.ok(boards.some((b) => b.category === 'word_visual'));
    assert.ok(boards.some((b) => b.category === 'idiom_meaning'));
    assert.equal(boards[0]?.pairs.length, 4);
    assert.equal(boards[2]?.pairs.length, 5);
  });

  it('provides all 6 Real Life Conversation scenarios with choice and written evaluation', () => {
    assert.equal(CONVERSATION_SCENARIOS.length, 6);
    const slugs = CONVERSATION_SCENARIOS.map((s) => s.slug);
    assert.deepEqual(slugs, [
      'meeting-someone',
      'at-the-gym',
      'ordering-food',
      'shopping',
      'making-plans',
      'talking-with-friends',
    ]);

    for (const scenario of CONVERSATION_SCENARIOS) {
      const turns = getConversationTurnsForLevel(scenario, 'B1');
      assert.ok(turns.length >= 5 && turns.length <= 10);

      for (const turn of turns) {
        if (turn.mode === 'choice') {
          const right = turn.choices.find((c) => c.isCorrect);
          const wrong = turn.choices.find((c) => !c.isCorrect);
          assert.ok(right && wrong);

          const okRes = evaluateConversationTurn({
            turn,
            selectedChoiceId: right.id,
          });
          assert.equal(okRes.isCorrect, true);
          assert.ok(okRes.npcFollowUpEn.length > 0);

          const badRes = evaluateConversationTurn({
            turn,
            selectedChoiceId: wrong.id,
          });
          assert.equal(badRes.isCorrect, false);
          assert.ok(badRes.feedbackEs.length > 0);
        } else {
          const okWrite = evaluateConversationTurn({
            turn,
            writtenText: turn.writeModelAnswerEn ?? '',
          });
          assert.equal(okWrite.isCorrect, true);
        }
      }
    }
  });
});
