import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswer, normalizeAnswer } from './answer.js';

describe('normalizeAnswer & checkAnswer', () => {
  it('normalizes whitespace, case, trailing punctuation, and typographic apostrophes', () => {
    assert.equal(normalizeAnswer('  I’m   from   Argentina! '), "i'm from argentina");
    assert.equal(normalizeAnswer("She‘s a doctor..."), "she's a doctor");
    assert.equal(normalizeAnswer('Where are you from?'), 'where are you from');
  });

  it('matches primary answer and accepted_answers accurately', () => {
    const exercise = {
      answer: "I'm a student.",
      accepted_answers: ['I am a student'],
    };

    assert.equal(checkAnswer('i’m a student!', exercise), true);
    assert.equal(checkAnswer('  I   AM a student. ', exercise), true);
    assert.equal(checkAnswer('You are a student', exercise), false);
    assert.equal(checkAnswer('   ', exercise), false);
  });
});
