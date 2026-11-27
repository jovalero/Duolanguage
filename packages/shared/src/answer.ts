/**
 * Normalizes a string before answer comparison according to section 4.2:
 * - Convert typographic apostrophes (’, ‘) to straight apostrophe (')
 * - Trim leading/trailing whitespace
 * - Lowercase
 * - Collapse multiple spaces into a single space
 * - Strip trailing punctuation (., !, ?, ,)
 */
export function normalizeAnswer(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,!?]+$/g, '')
    .trim();
}

export interface AnswerableExercise {
  answer: string | null;
  accepted_answers?: string[] | null;
}

/**
 * Validates exact normalized match against `exercise.answer`
 * or any element of `exercise.accepted_answers`.
 */
export function checkAnswer(
  userInput: string,
  exercise: AnswerableExercise
): boolean {
  const normalizedInput = normalizeAnswer(userInput);
  if (!normalizedInput) {
    return false;
  }

  const candidates: string[] = [];
  if (typeof exercise.answer === 'string' && exercise.answer.trim().length > 0) {
    candidates.push(exercise.answer);
  }
  if (Array.isArray(exercise.accepted_answers)) {
    for (const alt of exercise.accepted_answers) {
      if (typeof alt === 'string' && alt.trim().length > 0) {
        candidates.push(alt);
      }
    }
  }

  return candidates.some(
    (candidate) => normalizeAnswer(candidate) === normalizedInput
  );
}
