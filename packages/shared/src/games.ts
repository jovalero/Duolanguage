import { checkAnswer, normalizeAnswer } from './answer';
import type { ExerciseType } from './types';

export const GAME_LEVEL_CODES = [
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const;

export type GameLevelCode = (typeof GAME_LEVEL_CODES)[number];

export const GAME_IDS = [
  'sentence-builder',
  'listening-challenge',
  'word-match',
  'real-life-conversations',
] as const;

export type GameId = (typeof GAME_IDS)[number];

export type GameDifficultyTier = 'basico' | 'intermedio' | 'avanzado';

export interface GameCatalogDefinition {
  id: GameId;
  slug: GameId;
  defaultRoundCount: number;
  minRoundCount: number;
  maxRoundCount: number;
  baseXpPerCorrect: number;
  completionBonusXp: number;
  perfectBonusXp: number;
}

export const GAME_CATALOG: Record<GameId, GameCatalogDefinition> = {
  'sentence-builder': {
    id: 'sentence-builder',
    slug: 'sentence-builder',
    defaultRoundCount: 8,
    minRoundCount: 5,
    maxRoundCount: 10,
    baseXpPerCorrect: 12,
    completionBonusXp: 20,
    perfectBonusXp: 25,
  },
  'listening-challenge': {
    id: 'listening-challenge',
    slug: 'listening-challenge',
    defaultRoundCount: 8,
    minRoundCount: 5,
    maxRoundCount: 10,
    baseXpPerCorrect: 14,
    completionBonusXp: 20,
    perfectBonusXp: 25,
  },
  'word-match': {
    id: 'word-match',
    slug: 'word-match',
    defaultRoundCount: 6,
    minRoundCount: 5,
    maxRoundCount: 10,
    baseXpPerCorrect: 12,
    completionBonusXp: 20,
    perfectBonusXp: 30,
  },
  'real-life-conversations': {
    id: 'real-life-conversations',
    slug: 'real-life-conversations',
    defaultRoundCount: 6,
    minRoundCount: 5,
    maxRoundCount: 10,
    baseXpPerCorrect: 15,
    completionBonusXp: 25,
    perfectBonusXp: 30,
  },
};

export function isValidGameId(raw: string | null | undefined): raw is GameId {
  return Boolean(raw && (GAME_IDS as readonly string[]).includes(raw));
}

export function normalizeGameLevel(
  raw: string | null | undefined,
  fallback: GameLevelCode = 'A1'
): GameLevelCode {
  const upper = raw?.trim().toUpperCase();
  if (upper && (GAME_LEVEL_CODES as readonly string[]).includes(upper)) {
    return upper as GameLevelCode;
  }
  return fallback;
}

export function getLevelDifficultyTier(
  level: GameLevelCode
): GameDifficultyTier {
  if (level === 'A1' || level === 'A2') return 'basico';
  if (level === 'B1' || level === 'B2') return 'intermedio';
  return 'avanzado';
}

export function clampGameRoundCount(raw: number): number {
  if (!Number.isFinite(raw)) return 8;
  return Math.max(5, Math.min(10, Math.round(raw)));
}

// =============================================================================
// XP, Accuracy, Session History & Aggregate Stats
// =============================================================================

export interface GameScoreParams {
  gameId: GameId;
  levelCode: GameLevelCode;
  correctCount: number;
  incorrectCount: number;
  totalRounds: number;
  durationSeconds: number;
  maxCombo?: number;
}

export interface ComputedGameScore {
  xpEarned: number;
  accuracyPct: number;
  speedBonusXp: number;
  comboBonusXp: number;
  perfectBonusXp: number;
  scorePoints: number;
}

const LEVEL_MULTIPLIER: Record<GameLevelCode, number> = {
  A1: 1.0,
  A2: 1.1,
  B1: 1.2,
  B2: 1.3,
  C1: 1.4,
  C2: 1.5,
};

export function computeGameSessionScore(
  params: GameScoreParams
): ComputedGameScore {
  const def = GAME_CATALOG[params.gameId];
  const safeCorrect = Math.max(0, Math.trunc(params.correctCount));
  const safeIncorrect = Math.max(0, Math.trunc(params.incorrectCount));
  const denominator = Math.max(
    1,
    safeCorrect + safeIncorrect,
    Math.trunc(params.totalRounds)
  );

  const accuracyPct = Math.min(
    100,
    Math.round((safeCorrect / denominator) * 100)
  );
  const mult = LEVEL_MULTIPLIER[params.levelCode] ?? 1;

  const baseCorrectXp = Math.round(safeCorrect * def.baseXpPerCorrect * mult);
  const completionXp = safeCorrect > 0 ? def.completionBonusXp : 0;
  const perfectBonusXp =
    safeCorrect >= params.totalRounds &&
    params.totalRounds >= 5 &&
    safeIncorrect === 0
      ? def.perfectBonusXp
      : 0;

  const avgSecsPerRound =
    params.totalRounds > 0
      ? Math.max(1, params.durationSeconds) / params.totalRounds
      : 30;
  const speedBonusXp =
    safeCorrect >= Math.ceil(params.totalRounds * 0.6) && avgSecsPerRound <= 14
      ? Math.round(15 * mult)
      : avgSecsPerRound <= 22 && safeCorrect > 0
        ? Math.round(8 * mult)
        : 0;

  const comboBonusXp = Math.min(25, Math.max(0, (params.maxCombo ?? 0) - 1) * 3);

  const xpEarned =
    baseCorrectXp +
    completionXp +
    perfectBonusXp +
    speedBonusXp +
    comboBonusXp;

  const scorePoints =
    safeCorrect * 100 +
    speedBonusXp * 10 +
    perfectBonusXp * 10 -
    safeIncorrect * 15;

  return {
    xpEarned: Math.max(0, xpEarned),
    accuracyPct,
    speedBonusXp,
    comboBonusXp,
    perfectBonusXp,
    scorePoints: Math.max(0, scorePoints),
  };
}

export interface GameHistoryEntry {
  id: string;
  gameId: GameId;
  levelCode: GameLevelCode;
  xpEarned: number;
  scorePoints: number;
  correctCount: number;
  incorrectCount: number;
  totalRounds: number;
  accuracyPct: number;
  durationSeconds: number;
  playedAt: string;
  scenarioId?: string | null;
}

export interface GameOverallStats {
  totalXp: number;
  totalMatches: number;
  totalCorrect: number;
  totalIncorrect: number;
  averageAccuracyPct: number;
  bestXpByGame: Partial<Record<GameId, number>>;
  matchesByGame: Record<GameId, number>;
}

export function aggregateGameStats(
  history: ReadonlyArray<GameHistoryEntry>
): GameOverallStats {
  let totalXp = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let accuracySum = 0;
  const bestXpByGame: Partial<Record<GameId, number>> = {};
  const matchesByGame: Record<GameId, number> = {
    'sentence-builder': 0,
    'listening-challenge': 0,
    'word-match': 0,
    'real-life-conversations': 0,
  };

  for (const item of history) {
    if (!isValidGameId(item.gameId)) continue;
    totalXp += Math.max(0, item.xpEarned);
    totalCorrect += Math.max(0, item.correctCount);
    totalIncorrect += Math.max(0, item.incorrectCount);
    accuracySum += Math.max(0, Math.min(100, item.accuracyPct));
    matchesByGame[item.gameId] = (matchesByGame[item.gameId] ?? 0) + 1;
    const prevBest = bestXpByGame[item.gameId] ?? 0;
    if (item.xpEarned > prevBest) {
      bestXpByGame[item.gameId] = item.xpEarned;
    }
  }

  const totalMatches = history.length;
  const averageAccuracyPct =
    totalMatches > 0 ? Math.round(accuracySum / totalMatches) : 0;

  return {
    totalXp,
    totalMatches,
    totalCorrect,
    totalIncorrect,
    averageAccuracyPct,
    bestXpByGame,
    matchesByGame,
  };
}

export function mergeGameHistories(
  primary: ReadonlyArray<GameHistoryEntry>,
  secondary: ReadonlyArray<GameHistoryEntry>,
  maxEntries = 60
): GameHistoryEntry[] {
  const byId = new Map<string, GameHistoryEntry>();
  for (const entry of [...primary, ...secondary]) {
    if (!entry?.id || !isValidGameId(entry.gameId)) continue;
    if (!byId.has(entry.id)) {
      byId.set(entry.id, entry);
    }
  }
  return Array.from(byId.values())
    .sort(
      (a, b) =>
        new Date(b.playedAt).getTime() - new Date(a.playedAt).getTime()
    )
    .slice(0, maxEntries);
}

// =============================================================================
// DB Exercise & Vocab Input Shapes -> Game Rounds
// =============================================================================

export interface RawDbGameExercise {
  id: string;
  type: ExerciseType;
  prompt: string;
  content: Record<string, unknown>;
  answer: string | null;
  accepted_answers: string[];
  explanation_md: string;
}

export interface RawDbGameVocab {
  id: string;
  lemma: string;
  translation: string;
  pos_type: string;
  example_en: string | null;
  example_es: string | null;
  audio_asset_id: string | null;
}

// 1. Sentence Builder
export interface SentenceBuilderRound {
  id: string;
  sourceExerciseId: string | null;
  levelCode: GameLevelCode;
  difficultyStep: 1 | 2 | 3;
  sentenceType: 'affirmative' | 'negative' | 'question' | 'complex';
  words: string[];
  answer: string;
  acceptedAnswers: string[];
  translationEs: string;
  explanationEs: string;
}

// 2. Listening Challenge
export interface ListeningChallengeRound {
  id: string;
  sourceExerciseId: string | null;
  levelCode: GameLevelCode;
  mode: 'multiple_choice' | 'dictation';
  audioText: string;
  audioAssetId: string | null;
  promptEs: string;
  options: string[];
  answer: string;
  acceptedAnswers: string[];
  translationEs: string;
  explanationEs: string;
}

// 3. Word Match
export type WordMatchCategory = 'en_es' | 'word_visual' | 'idiom_meaning';

export type VisualIconKey =
  | 'plane'
  | 'coffee'
  | 'home'
  | 'book'
  | 'heart'
  | 'clock'
  | 'sun'
  | 'music'
  | 'shopping'
  | 'dumbbell'
  | 'utensils'
  | 'briefcase'
  | 'camera'
  | 'globe'
  | 'car'
  | 'phone';

export interface WordMatchPairItem {
  pairId: string;
  leftText: string;
  rightText: string;
  rightVisualIcon?: VisualIconKey;
}

export interface WordMatchRound {
  id: string;
  sourceExerciseId: string | null;
  levelCode: GameLevelCode;
  roundNumber: number;
  category: WordMatchCategory;
  titleEs: string;
  pairs: WordMatchPairItem[];
  explanationEs: string;
}

// 4. Real Life Conversations
export type ConversationScenarioSlug =
  | 'meeting-someone'
  | 'at-the-gym'
  | 'ordering-food'
  | 'shopping'
  | 'making-plans'
  | 'talking-with-friends';

export interface ConversationChoiceOption {
  id: string;
  textEn: string;
  isCorrect: boolean;
  grammarFeedbackEs: string;
  npcFollowUpEn: string;
  npcFollowUpEs: string;
}

export interface ConversationTurnRound {
  id: string;
  turnIndex: number;
  speakerName: string;
  speakerRoleEs: string;
  npcLineEn: string;
  npcLineEs: string;
  mode: 'choice' | 'write';
  promptHintEs: string;
  choices: ConversationChoiceOption[];
  expectedWriteAnswers?: string[];
  writeModelAnswerEn?: string;
  writeTranslationEs?: string;
  writeExplanationEs?: string;
  writeFollowUpEn?: string;
  writeFollowUpEs?: string;
}

export interface ConversationScenario {
  slug: ConversationScenarioSlug;
  titleEn: string;
  titleEs: string;
  contextEs: string;
  characterName: string;
  characterRoleEs: string;
  turnsByLevelGroup: {
    basic: ConversationTurnRound[];
    intermediate: ConversationTurnRound[];
    advanced: ConversationTurnRound[];
  };
}

// =============================================================================
// Validation Helpers
// =============================================================================

export function checkSentenceBuilderAttempt(
  assembledTokens: ReadonlyArray<string>,
  round: Pick<SentenceBuilderRound, 'answer' | 'acceptedAnswers'>
): boolean {
  const candidate = assembledTokens.join(' ').trim();
  if (!candidate) return false;
  return checkAnswer(candidate, {
    answer: round.answer,
    accepted_answers: round.acceptedAnswers,
  });
}

export function checkListeningAttempt(
  userInput: string,
  round: Pick<ListeningChallengeRound, 'mode' | 'answer' | 'acceptedAnswers'>
): boolean {
  if (!userInput.trim()) return false;
  if (round.mode === 'multiple_choice') {
    return normalizeAnswer(userInput) === normalizeAnswer(round.answer);
  }
  return checkAnswer(userInput, {
    answer: round.answer,
    accepted_answers: round.acceptedAnswers,
  });
}

export function evaluateConversationTurn(params: {
  turn: ConversationTurnRound;
  selectedChoiceId?: string | null;
  writtenText?: string;
}): {
  isCorrect: boolean;
  feedbackEs: string;
  modelAnswerEn: string;
  npcFollowUpEn: string;
  npcFollowUpEs: string;
} {
  const { turn } = params;
  if (turn.mode === 'choice') {
    const picked =
      turn.choices.find((c) => c.id === params.selectedChoiceId) ??
      turn.choices[0]!;
    const bestCorrect =
      turn.choices.find((c) => c.isCorrect) ?? turn.choices[0]!;
    return {
      isCorrect: picked.isCorrect,
      feedbackEs: picked.grammarFeedbackEs,
      modelAnswerEn: bestCorrect.textEn,
      npcFollowUpEn: picked.npcFollowUpEn,
      npcFollowUpEs: picked.npcFollowUpEs,
    };
  }

  const raw = (params.writtenText ?? '').trim();
  const expectedList = turn.expectedWriteAnswers ?? [];
  const primary = turn.writeModelAnswerEn ?? expectedList[0] ?? '';
  const ok =
    raw.length > 0 &&
    checkAnswer(raw, {
      answer: primary,
      accepted_answers: expectedList,
    });

  return {
    isCorrect: ok,
    feedbackEs: turn.writeExplanationEs ?? '',
    modelAnswerEn: primary,
    npcFollowUpEn:
      turn.writeFollowUpEn ?? 'Great, that sounds completely natural!',
    npcFollowUpEs:
      turn.writeFollowUpEs ?? '¡Genial, eso suena totalmente natural!',
  };
}

// =============================================================================
// Deterministic & Progressive Session Builders (5 to 10 rounds)
// =============================================================================

export function createSeededRng(seedInput: string | number): () => number {
  let state = 0;
  if (typeof seedInput === 'number') {
    state = Math.abs(Math.trunc(seedInput)) || 1234567;
  } else {
    for (let i = 0; i < seedInput.length; i += 1) {
      state = (state * 31 + seedInput.charCodeAt(i)) >>> 0;
    }
    state = (state % 2147483646) + 1;
  }
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function extractSpanishMeaningFromPrompt(
  prompt: string,
  content: Record<string, unknown>
): string {
  for (const key of ['translation', 'translation_es', 'meaning_es', 'hint']) {
    const val = content[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  const colonIdx = prompt.indexOf(':');
  if (colonIdx !== -1 && colonIdx + 1 < prompt.length) {
    const after = prompt
      .slice(colonIdx + 1)
      .trim()
      .replace(/^[«"“]|[»"”]$/g, '')
      .trim();
    if (after.length > 0) {
      return after;
    }
  }
  return '';
}

function shufflePool<T>(items: ReadonlyArray<T>, rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function detectSentenceKind(
  sentence: string
): SentenceBuilderRound['sentenceType'] {
  const trimmed = sentence.trim();
  if (trimmed.endsWith('?')) return 'question';
  if (
    /\b(not|never|don't|doesn't|didn't|won't|can't|isn't|aren't|haven't|hasn't|wouldn't|couldn't)\b/i.test(
      trimmed
    )
  ) {
    return 'negative';
  }
  if (
    trimmed.split(/\s+/).length >= 9 ||
    /\b(although|because|unless|however|whereas|despite|had|would)\b/i.test(
      trimmed
    )
  ) {
    return 'complex';
  }
  return 'affirmative';
}

export function shuffleWordTokensDistinct(
  words: ReadonlyArray<string>,
  answer: string,
  rng: () => number = Math.random
): string[] {
  if (words.length <= 1) return [...words];
  const shuffled = shufflePool(words, rng);
  if (
    normalizeAnswer(shuffled.join(' ')) === normalizeAnswer(answer) &&
    shuffled.length >= 2
  ) {
    return [...shuffled.slice(1), shuffled[0]!];
  }
  return shuffled;
}

const C2_SENTENCE_BANK: ReadonlyArray<
  Omit<SentenceBuilderRound, 'levelCode'>
> = [
  {
    id: 'c2-sb-1',
    sourceExerciseId: null,
    difficultyStep: 1,
    sentenceType: 'complex',
    words: ['Had', 'I', 'known', 'earlier,', 'I', 'would', 'have', 'intervened'],
    answer: 'Had I known earlier, I would have intervened',
    acceptedAnswers: ['Had I known earlier I would have intervened'],
    translationEs: 'De haberlo sabido antes, habría intervenido.',
    explanationEs:
      'En nivel C2 usamos **inversión condicional** (*Had I known...*) en lugar de *If I had known...* para un registro formal.',
  },
  {
    id: 'c2-sb-2',
    sourceExerciseId: null,
    difficultyStep: 1,
    sentenceType: 'negative',
    words: ['Seldom', 'have', 'we', 'witnessed', 'such', 'remarkable', 'resilience'],
    answer: 'Seldom have we witnessed such remarkable resilience',
    acceptedAnswers: [],
    translationEs: 'Rara vez hemos presenciado una resiliencia tan notable.',
    explanationEs:
      'Los adverbios negativos al inicio (**Seldom**, *Rarely*, *Never*) exigen **inversión auxiliar + sujeto** (*have we witnessed*).',
  },
  {
    id: 'c2-sb-3',
    sourceExerciseId: null,
    difficultyStep: 2,
    sentenceType: 'complex',
    words: ['Not', 'until', 'the', 'audit', 'concluded', 'did', 'the', 'truth', 'emerge'],
    answer: 'Not until the audit concluded did the truth emerge',
    acceptedAnswers: [],
    translationEs: 'No fue hasta que concluyó la auditoría cuando salió a la luz la verdad.',
    explanationEs:
      'Con **Not until + cláusula**, la inversión ocurre en la oración principal (**did the truth emerge**), no en la subordinada.',
  },
  {
    id: 'c2-sb-4',
    sourceExerciseId: null,
    difficultyStep: 2,
    sentenceType: 'question',
    words: ['Under', 'what', 'circumstances', 'would', 'such', 'a', 'clause', 'apply?'],
    answer: 'Under what circumstances would such a clause apply?',
    acceptedAnswers: ['Under what circumstances would such a clause apply'],
    translationEs: '¿Bajo qué circunstancias se aplicaría semejante cláusula?',
    explanationEs:
      'En inglés formal mantenemos la preposición delante del pronombre interrogativo (**Under what circumstances**) seguida de *would + sujeto + verbo*.',
  },
  {
    id: 'c2-sb-5',
    sourceExerciseId: null,
    difficultyStep: 2,
    sentenceType: 'affirmative',
    words: ['Be', 'that', 'as', 'it', 'may,', 'our', 'deadline', 'remains', 'unchanged'],
    answer: 'Be that as it may, our deadline remains unchanged',
    acceptedAnswers: ['Be that as it may our deadline remains unchanged'],
    translationEs: 'Sea como fuere, nuestra fecha límite permanece sin cambios.',
    explanationEs:
      '**Be that as it may** es una estructura concesiva fija con subjuntivo equivalente a *sea como fuere*.',
  },
  {
    id: 'c2-sb-6',
    sourceExerciseId: null,
    difficultyStep: 3,
    sentenceType: 'negative',
    words: ['Under', 'no', 'circumstances', 'should', 'confidential', 'records', 'be', 'disclosed'],
    answer: 'Under no circumstances should confidential records be disclosed',
    acceptedAnswers: [],
    translationEs: 'Bajo ninguna circunstancia deben divulgarse registros confidenciales.',
    explanationEs:
      '**Under no circumstances** activa inversión obligatoria (**should ... be disclosed**) combinada con voz pasiva.',
  },
  {
    id: 'c2-sb-7',
    sourceExerciseId: null,
    difficultyStep: 3,
    sentenceType: 'complex',
    words: ['Albeit', 'ambitious,', 'the', 'proposal', 'warrants', 'thorough', 'consideration'],
    answer: 'Albeit ambitious, the proposal warrants thorough consideration',
    acceptedAnswers: ['Albeit ambitious the proposal warrants thorough consideration'],
    translationEs: 'Aunque ambiciosa, la propuesta merece una consideración exhaustiva.',
    explanationEs:
      '**Albeit** (*aunque / si bien*) puede introducir directamente un adjetivo o sintagma sin verbo conjugado (*Albeit ambitious*).',
  },
  {
    id: 'c2-sb-8',
    sourceExerciseId: null,
    difficultyStep: 3,
    sentenceType: 'complex',
    words: ['Were', 'it', 'not', 'for', 'your', 'insight,', 'we', 'might', 'have', 'faltered'],
    answer: 'Were it not for your insight, we might have faltered',
    acceptedAnswers: ['Were it not for your insight we might have faltered'],
    translationEs: 'De no ser por tu perspicacia, podríamos haber flaqueado.',
    explanationEs:
      '**Were it not for...** expresa una condición mixta contrafactual en presente con consecuencia en el pasado (*might have faltered*).',
  },
];

const FALLBACK_SENTENCE_BY_TIER: Record<
  GameDifficultyTier,
  ReadonlyArray<Omit<SentenceBuilderRound, 'levelCode'>>
> = {
  basico: [
    {
      id: 'fb-sb-b1',
      sourceExerciseId: null,
      difficultyStep: 1,
      sentenceType: 'affirmative',
      words: ['have', 'I', 'study', 'to'],
      answer: 'I have to study',
      acceptedAnswers: [],
      translationEs: 'Tengo que estudiar.',
      explanationEs: 'Usamos **have to + verbo base** (*study*) para expresar obligación cotidiana.',
    },
    {
      id: 'fb-sb-b2',
      sourceExerciseId: null,
      difficultyStep: 1,
      sentenceType: 'question',
      words: ['Where', 'is', 'the', 'nearest', 'train', 'station?'],
      answer: 'Where is the nearest train station?',
      acceptedAnswers: ['Where is the nearest train station'],
      translationEs: '¿Dónde está la estación de tren más cercana?',
      explanationEs: 'En preguntas con **Where** y singular colocamos **is** antes del sujeto (*the nearest train station*).',
    },
    {
      id: 'fb-sb-b3',
      sourceExerciseId: null,
      difficultyStep: 1,
      sentenceType: 'affirmative',
      words: ['They', 'are', 'waiting', 'for', 'the', 'bus'],
      answer: 'They are waiting for the bus',
      acceptedAnswers: [],
      translationEs: 'Ellos están esperando el autobús.',
      explanationEs: 'El verbo **wait** siempre lleva la preposición **for** antes del objeto (*waiting for the bus*).',
    },
    {
      id: 'fb-sb-b4',
      sourceExerciseId: null,
      difficultyStep: 2,
      sentenceType: 'negative',
      words: ['She', 'does', 'not', 'drink', 'coffee', 'at', 'night'],
      answer: 'She does not drink coffee at night',
      acceptedAnswers: [],
      translationEs: 'Ella no toma café de noche.',
      explanationEs: 'En tercera persona singular negativa usamos **does not + verbo en forma base** (*drink*).',
    },
    {
      id: 'fb-sb-b5',
      sourceExerciseId: null,
      difficultyStep: 2,
      sentenceType: 'affirmative',
      words: ['We', 'usually', 'cook', 'dinner', 'together', 'on', 'Fridays'],
      answer: 'We usually cook dinner together on Fridays',
      acceptedAnswers: [],
      translationEs: 'Normalmente cocinamos la cena juntos los viernes.',
      explanationEs: 'El adverbio de frecuencia **usually** va antes del verbo principal (*cook*), y los días llevan **on**.',
    },
    {
      id: 'fb-sb-b6',
      sourceExerciseId: null,
      difficultyStep: 2,
      sentenceType: 'question',
      words: ['Did', 'you', 'buy', 'fresh', 'fruit', 'this', 'morning?'],
      answer: 'Did you buy fresh fruit this morning?',
      acceptedAnswers: ['Did you buy fresh fruit this morning'],
      translationEs: '¿Compraste fruta fresca esta mañana?',
      explanationEs: 'En preguntas de pasado simple usamos **Did + sujeto + verbo base** (*buy*, no *bought*).',
    },
    {
      id: 'fb-sb-b7',
      sourceExerciseId: null,
      difficultyStep: 3,
      sentenceType: 'question',
      words: ['Can', 'you', 'help', 'me', 'carry', 'these', 'heavy', 'bags?'],
      answer: 'Can you help me carry these heavy bags?',
      acceptedAnswers: ['Can you help me carry these heavy bags'],
      translationEs: '¿Puedes ayudarme a llevar estas bolsas pesadas?',
      explanationEs: 'Con el modal **Can** iniciamos la pregunta: *Can + sujeto + verbo base* (*help*).',
    },
    {
      id: 'fb-sb-b8',
      sourceExerciseId: null,
      difficultyStep: 3,
      sentenceType: 'negative',
      words: ['We', 'are', 'not', 'going', 'to', 'travel', 'next', 'weekend'],
      answer: 'We are not going to travel next weekend',
      acceptedAnswers: [],
      translationEs: 'No vamos a viajar el próximo fin de semana.',
      explanationEs: 'Para planes futuros negativos usamos **are not going to + verbo base** (*travel*).',
    },
  ],
  intermedio: [
    {
      id: 'fb-sb-i1',
      sourceExerciseId: null,
      difficultyStep: 1,
      sentenceType: 'affirmative',
      words: ['I', 'have', 'lived', 'abroad', 'for', 'three', 'years'],
      answer: 'I have lived abroad for three years',
      acceptedAnswers: [],
      translationEs: 'He vivido en el extranjero durante tres años.',
      explanationEs: 'Con *Present Perfect* usamos **for** para indicar una duración de tiempo (*for three years*).',
    },
    {
      id: 'fb-sb-i2',
      sourceExerciseId: null,
      difficultyStep: 1,
      sentenceType: 'question',
      words: ['Have', 'you', 'ever', 'tried', 'climbing', 'indoors?'],
      answer: 'Have you ever tried climbing indoors?',
      acceptedAnswers: ['Have you ever tried climbing indoors'],
      translationEs: '¿Alguna vez has probado escalar bajo techo?',
      explanationEs: 'Para experiencias de vida preguntamos con **Have you ever + participio pasado** (*tried*).',
    },
    {
      id: 'fb-sb-i3',
      sourceExerciseId: null,
      difficultyStep: 2,
      sentenceType: 'negative',
      words: ['You', 'should', 'not', 'put', 'off', 'important', 'decisions'],
      answer: 'You should not put off important decisions',
      acceptedAnswers: [],
      translationEs: 'No deberías posponer decisiones importantes.',
      explanationEs: '**Put off** es un *phrasal verb* muy frecuente que significa *posponer / aplazar*.',
    },
    {
      id: 'fb-sb-i4',
      sourceExerciseId: null,
      difficultyStep: 2,
      sentenceType: 'complex',
      words: ['If', 'I', 'had', 'more', 'time,', 'I', 'would', 'learn', 'Italian'],
      answer: 'If I had more time, I would learn Italian',
      acceptedAnswers: ['If I had more time I would learn Italian'],
      translationEs: 'Si tuviera más tiempo, aprendería italiano.',
      explanationEs: 'En el **Second Conditional** usamos *If + pasado simple* (**had**) y **would + verbo base** (*learn*).',
    },
    {
      id: 'fb-sb-i5',
      sourceExerciseId: null,
      difficultyStep: 2,
      sentenceType: 'affirmative',
      words: ['The', 'package', 'was', 'delivered', 'earlier', 'than', 'expected'],
      answer: 'The package was delivered earlier than expected',
      acceptedAnswers: [],
      translationEs: 'El paquete fue entregado antes de lo esperado.',
      explanationEs: 'Usamos **voz pasiva** en pasado (**was delivered**) cuando importa más la acción que quién la hizo.',
    },
    {
      id: 'fb-sb-i6',
      sourceExerciseId: null,
      difficultyStep: 3,
      sentenceType: 'question',
      words: ['Could', 'you', 'let', 'me', 'know', 'when', 'the', 'flight', 'lands?'],
      answer: 'Could you let me know when the flight lands?',
      acceptedAnswers: ['Could you let me know when the flight lands'],
      translationEs: '¿Podrías avisarme cuando aterrice el vuelo?',
      explanationEs: 'En cláusulas temporales futuras con **when**, el inglés usa **presente simple** (*lands*, no *will land*).',
    },
    {
      id: 'fb-sb-i7',
      sourceExerciseId: null,
      difficultyStep: 3,
      sentenceType: 'complex',
      words: ['Although', 'it', 'was', 'pouring,', 'they', 'kept', 'playing', 'outside'],
      answer: 'Although it was pouring, they kept playing outside',
      acceptedAnswers: ['Although it was pouring they kept playing outside'],
      translationEs: 'Aunque llovía a cántaros, siguieron jugando afuera.',
      explanationEs: '**Although** introduce contraste y el verbo **keep** va seguido de **gerundio (-ing)** (*kept playing*).',
    },
    {
      id: 'fb-sb-i8',
      sourceExerciseId: null,
      difficultyStep: 3,
      sentenceType: 'negative',
      words: ['She', 'had', 'never', 'spoken', 'in', 'public', 'before', 'that', 'conference'],
      answer: 'She had never spoken in public before that conference',
      acceptedAnswers: [],
      translationEs: 'Ella nunca había hablado en público antes de aquella conferencia.',
      explanationEs: 'El **Past Perfect** (**had never spoken**) expresa una acción anterior a otro momento del pasado.',
    },
  ],
  avanzado: C2_SENTENCE_BANK,
};

export function buildSentenceBuilderSession(params: {
  levelCode: GameLevelCode;
  dbExercises: ReadonlyArray<RawDbGameExercise>;
  roundCount?: number;
  rng?: () => number;
}): SentenceBuilderRound[] {
  const rng = params.rng ?? Math.random;
  const targetCount = clampGameRoundCount(
    params.roundCount ?? GAME_CATALOG['sentence-builder'].defaultRoundCount
  );

  let candidates: SentenceBuilderRound[] = [];

  if (params.levelCode === 'C2') {
    candidates = C2_SENTENCE_BANK.map((item) => ({
      ...item,
      levelCode: 'C2',
      words: shuffleWordTokensDistinct(item.words, item.answer, rng),
    }));
  }

  const fromDbWithMeaning: SentenceBuilderRound[] = [];
  const fromDbNoMeaning: SentenceBuilderRound[] = [];
  for (const ex of params.dbExercises) {
    if (ex.type !== 'word_order' || !ex.answer) continue;
    const rawWords = (ex.content?.words as unknown) ?? [];
    if (!Array.isArray(rawWords) || rawWords.length < 3) continue;
    const words = rawWords.filter((w): w is string => typeof w === 'string');
    if (words.length < 3) continue;

    const extractedEs = extractSpanishMeaningFromPrompt(ex.prompt, ex.content);

    const step: 1 | 2 | 3 =
      words.length <= 5 ? 1 : words.length <= 8 ? 2 : 3;

    const roundObj: SentenceBuilderRound = {
      id: `sb-${ex.id}`,
      sourceExerciseId: ex.id,
      levelCode: params.levelCode,
      difficultyStep: step,
      sentenceType: detectSentenceKind(ex.answer),
      words: shuffleWordTokensDistinct(words, ex.answer, rng),
      answer: ex.answer,
      acceptedAnswers: ex.accepted_answers ?? [],
      translationEs: extractedEs,
      explanationEs:
        ex.explanation_md ||
        'Respeta el orden Sujeto + Verbo + Complemento en inglés.',
    };

    if (extractedEs) {
      fromDbWithMeaning.push(roundObj);
    } else {
      fromDbNoMeaning.push(roundObj);
    }
  }

  const combined = [
    ...candidates,
    ...shufflePool(fromDbWithMeaning, rng),
    ...shufflePool(fromDbNoMeaning, rng),
  ];
  if (combined.length < targetCount) {
    const tier = getLevelDifficultyTier(params.levelCode);
    for (const fb of FALLBACK_SENTENCE_BY_TIER[tier]) {
      if (combined.length >= targetCount) break;
      if (combined.some((c) => c.id === fb.id)) continue;
      combined.push({
        ...fb,
        levelCode: params.levelCode,
        words: shuffleWordTokensDistinct(fb.words, fb.answer, rng),
      });
    }
  }

  // Sort chosen slice by progressive word count / difficultyStep (easy -> harder)
  const picked = combined.slice(0, targetCount);
  picked.sort((a, b) => {
    if (a.difficultyStep !== b.difficultyStep) {
      return a.difficultyStep - b.difficultyStep;
    }
    return a.words.length - b.words.length;
  });

  return picked;
}

// =============================================================================
// 2. Listening Challenge Builder (Real TTS/Audio: Multiple Choice + Dictation)
// =============================================================================

const C2_LISTENING_BANK: ReadonlyArray<
  Omit<ListeningChallengeRound, 'levelCode'>
> = [
  {
    id: 'c2-lc-1',
    sourceExerciseId: null,
    mode: 'multiple_choice',
    audioText: 'We ought to read between the lines before signing the agreement.',
    audioAssetId: null,
    promptEs: 'Escucha la frase y elige su interpretación exacta:',
    options: [
      'Debemos captar la intención implícita antes de firmar el acuerdo.',
      'Debemos leer en voz alta cada renglón del contrato.',
      'Conviene posponer la firma hasta el próximo trimestre.',
    ],
    answer: 'Debemos captar la intención implícita antes de firmar el acuerdo.',
    acceptedAnswers: [],
    translationEs: 'Deberíamos leer entre líneas antes de firmar el acuerdo.',
    explanationEs:
      '**Read between the lines** significa percibir el significado implícito y **ought to** expresa recomendación formal.',
  },
  {
    id: 'c2-lc-2',
    sourceExerciseId: null,
    mode: 'dictation',
    audioText: 'Scarcely had the meeting begun when the power went out',
    audioAssetId: null,
    promptEs: 'Escucha con atención y escribe exactamente la oración en inglés:',
    options: [],
    answer: 'Scarcely had the meeting begun when the power went out',
    acceptedAnswers: [],
    translationEs: 'Apenas había comenzado la reunión cuando se cortó la luz.',
    explanationEs:
      'La correlación formal C2 es **Scarcely had + sujeto + participio ... when + pasado simple**.',
  },
  {
    id: 'c2-lc-3',
    sourceExerciseId: null,
    mode: 'multiple_choice',
    audioText: 'Her explanation, plausible though it sounded, failed to convince the board.',
    audioAssetId: null,
    promptEs: '¿Qué expresa el hablante sobre la explicación?',
    options: [
      'Aunque sonaba creíble, no logró convencer al directorio.',
      'Fue tan convincente que el directorio la aprobó de inmediato.',
      'Sonaba absurda desde el principio.',
    ],
    answer: 'Aunque sonaba creíble, no logró convencer al directorio.',
    acceptedAnswers: [],
    translationEs: 'Su explicación, por muy creíble que sonara, no logró convencer al directorio.',
    explanationEs:
      '**Adjetivo + though + sujeto + verbo** (*plausible though it sounded*) es una estructura concesiva avanzada.',
  },
  {
    id: 'c2-lc-4',
    sourceExerciseId: null,
    mode: 'dictation',
    audioText: 'The findings are consistent with our initial hypothesis',
    audioAssetId: null,
    promptEs: 'Escribe en inglés la frase académica que escuchas:',
    options: [],
    answer: 'The findings are consistent with our initial hypothesis',
    acceptedAnswers: [],
    translationEs: 'Los hallazgos concuerdan con nuestra hipótesis inicial.',
    explanationEs:
      'En registro académico **consistent with** significa *coherente / concordante con*.',
  },
  {
    id: 'c2-lc-5',
    sourceExerciseId: null,
    mode: 'multiple_choice',
    audioText: 'Let us not jump to conclusions until all the data has been vetted.',
    audioAssetId: null,
    promptEs: 'Escucha y selecciona el mensaje principal:',
    options: [
      'No saquemos conclusiones apresuradas hasta verificar todos los datos.',
      'Debemos publicar las conclusiones hoy mismo.',
      'Los datos ya fueron descartados por completo.',
    ],
    answer: 'No saquemos conclusiones apresuradas hasta verificar todos los datos.',
    acceptedAnswers: [],
    translationEs: 'No saquemos conclusiones precipitadas hasta que todos los datos hayan sido verificados.',
    explanationEs:
      '**Jump to conclusions** significa sacar conclusiones apresuradas, y **vet** equivale a *verificar rigurosamente*.',
  },
  {
    id: 'c2-lc-6',
    sourceExerciseId: null,
    mode: 'dictation',
    audioText: 'Little did they realize how pivotal that decision would prove',
    audioAssetId: null,
    promptEs: 'Dictado avanzado: escribe lo que escuchas en inglés:',
    options: [],
    answer: 'Little did they realize how pivotal that decision would prove',
    acceptedAnswers: [],
    translationEs: 'Poco imaginaban cuán decisiva resultaría aquella decisión.',
    explanationEs:
      '**Little did they realize...** invierte el auxiliar para enfatizar desconocimiento total en aquel momento.',
  },
];

export function buildListeningChallengeSession(params: {
  levelCode: GameLevelCode;
  dbExercises: ReadonlyArray<RawDbGameExercise>;
  roundCount?: number;
  rng?: () => number;
}): ListeningChallengeRound[] {
  const rng = params.rng ?? Math.random;
  const targetCount = clampGameRoundCount(
    params.roundCount ?? GAME_CATALOG['listening-challenge'].defaultRoundCount
  );

  const mcRounds: ListeningChallengeRound[] = [];
  const dictRounds: ListeningChallengeRound[] = [];

  if (params.levelCode === 'C2') {
    for (const item of C2_LISTENING_BANK) {
      const round: ListeningChallengeRound = {
        ...item,
        levelCode: 'C2',
        options:
          item.mode === 'multiple_choice'
            ? shufflePool(item.options, rng)
            : [],
      };
      if (round.mode === 'multiple_choice') mcRounds.push(round);
      else dictRounds.push(round);
    }
  }

  for (const ex of params.dbExercises) {
    if (ex.type === 'listen_choose' && ex.answer) {
      const audioText =
        typeof ex.content?.audio_text === 'string'
          ? ex.content.audio_text.trim()
          : '';
      const rawOpts = ex.content?.options;
      if (!audioText || !Array.isArray(rawOpts) || rawOpts.length < 2) continue;
      const options = rawOpts.filter((o): o is string => typeof o === 'string');
      if (options.length < 2) continue;

      mcRounds.push({
        id: `lc-mc-${ex.id}`,
        sourceExerciseId: ex.id,
        levelCode: params.levelCode,
        mode: 'multiple_choice',
        audioText,
        audioAssetId:
          typeof ex.content?.audio_asset_id === 'string'
            ? ex.content.audio_asset_id
            : null,
        promptEs: ex.prompt || 'Escucha el audio y elige la opción correcta:',
        options: shufflePool(options, rng),
        answer: ex.answer,
        acceptedAnswers: ex.accepted_answers ?? [],
        translationEs: ex.answer,
        explanationEs:
          ex.explanation_md || `Audio escuchado: **${audioText}**.`,
      });
    } else if (ex.type === 'dictation' && ex.answer) {
      const audioText =
        typeof ex.content?.audio_text === 'string'
          ? ex.content.audio_text.trim()
          : ex.answer;
      if (!audioText) continue;

      dictRounds.push({
        id: `lc-dict-${ex.id}`,
        sourceExerciseId: ex.id,
        levelCode: params.levelCode,
        mode: 'dictation',
        audioText,
        audioAssetId:
          typeof ex.content?.audio_asset_id === 'string'
            ? ex.content.audio_asset_id
            : null,
        promptEs: ex.prompt || 'Escucha y escribe en inglés lo que oyes:',
        options: [],
        answer: ex.answer,
        acceptedAnswers: ex.accepted_answers ?? [],
        translationEs:
          typeof ex.content?.hint === 'string' && ex.content.hint.trim()
            ? ex.content.hint.trim()
            : `Frase dictada: "${ex.answer}"`,
        explanationEs:
          ex.explanation_md || `Escritura exacta: **${ex.answer}**.`,
      });
    }
  }

  const shuffledMc = shufflePool(mcRounds, rng);
  const shuffledDict = shufflePool(dictRounds, rng);

  // Interleave multiple-choice (first, easier) and dictation (active recall)
  const result: ListeningChallengeRound[] = [];
  let mIdx = 0;
  let dIdx = 0;
  while (
    result.length < targetCount &&
    (mIdx < shuffledMc.length || dIdx < shuffledDict.length)
  ) {
    if (mIdx < shuffledMc.length) {
      result.push(shuffledMc[mIdx++]!);
    }
    if (result.length < targetCount && dIdx < shuffledDict.length) {
      result.push(shuffledDict[dIdx++]!);
    }
  }

  if (result.length < targetCount) {
    const tier = getLevelDifficultyTier(params.levelCode);
    for (const tierFallback of FALLBACK_LISTENING_BY_TIER[tier]) {
      if (result.length >= targetCount) break;
      if (result.some((r) => r.audioText === tierFallback.audioText)) continue;
      result.push({
        ...tierFallback,
        id: `fb-${tierFallback.id}`,
        levelCode: params.levelCode,
        options:
          tierFallback.mode === 'multiple_choice'
            ? shufflePool(tierFallback.options, rng)
            : [],
      });
    }
  }

  return result.slice(0, targetCount);
}

const FALLBACK_LISTENING_BY_TIER: Record<
  GameDifficultyTier,
  ReadonlyArray<Omit<ListeningChallengeRound, 'levelCode'>>
> = {
  basico: [
    {
      id: 'fb-lc-b1',
      sourceExerciseId: null,
      mode: 'multiple_choice',
      audioText: 'Excuse me, where is the pharmacy?',
      audioAssetId: null,
      promptEs: 'Escucha el audio y elige la traducción correcta:',
      options: [
        'Disculpa, ¿dónde está la farmacia?',
        'Disculpa, ¿a qué hora cierra el banco?',
        'Por favor, necesito un boleto de tren.',
      ],
      answer: 'Disculpa, ¿dónde está la farmacia?',
      acceptedAnswers: [],
      translationEs: 'Disculpa, ¿dónde está la farmacia?',
      explanationEs: '**Excuse me, where is...?** es la fórmula cortés esencial para pedir indicaciones.',
    },
    {
      id: 'fb-lc-b2',
      sourceExerciseId: null,
      mode: 'dictation',
      audioText: 'I usually wake up at seven',
      audioAssetId: null,
      promptEs: 'Escucha y escribe en inglés exactamente lo que oyes:',
      options: [],
      answer: 'I usually wake up at seven',
      acceptedAnswers: ['I usually wake up at 7'],
      translationEs: 'Normalmente me despierto a las siete.',
      explanationEs: 'Con horas exactas usamos la preposición **at** (**at seven**).',
    },
    {
      id: 'fb-lc-b3',
      sourceExerciseId: null,
      mode: 'multiple_choice',
      audioText: 'Would you like a glass of cold water?',
      audioAssetId: null,
      promptEs: '¿Qué te están ofreciendo en el audio?',
      options: [
        'Un vaso de agua fría.',
        'Una taza de té caliente.',
        'Una mesa cerca de la ventana.',
      ],
      answer: 'Un vaso de agua fría.',
      acceptedAnswers: [],
      translationEs: '¿Te gustaría un vaso de agua fría?',
      explanationEs: '**Would you like...?** ofrece algo con cortesía.',
    },
    {
      id: 'fb-lc-b4',
      sourceExerciseId: null,
      mode: 'dictation',
      audioText: 'She works in a hospital near here',
      audioAssetId: null,
      promptEs: 'Dictado: escribe la oración en inglés:',
      options: [],
      answer: 'She works in a hospital near here',
      acceptedAnswers: [],
      translationEs: 'Ella trabaja en un hospital cerca de aquí.',
      explanationEs: 'En presente simple para **she** añadimos **-s** al verbo (**works**).',
    },
    {
      id: 'fb-lc-b5',
      sourceExerciseId: null,
      mode: 'multiple_choice',
      audioText: 'We are going to visit our grandparents tomorrow.',
      audioAssetId: null,
      promptEs: 'Escucha y selecciona el significado:',
      options: [
        'Vamos a visitar a nuestros abuelos mañana.',
        'Visitamos a nuestros abuelos ayer.',
        'Nuestros abuelos viven en otra ciudad.',
      ],
      answer: 'Vamos a visitar a nuestros abuelos mañana.',
      acceptedAnswers: [],
      translationEs: 'Vamos a visitar a nuestros abuelos mañana.',
      explanationEs: '**Are going to + verbo** expresa un plan futuro ya decidido.',
    },
    {
      id: 'fb-lc-b6',
      sourceExerciseId: null,
      mode: 'dictation',
      audioText: 'Can I pay by credit card?',
      audioAssetId: null,
      promptEs: 'Escribe en inglés la pregunta que escuchas:',
      options: [],
      answer: 'Can I pay by credit card?',
      acceptedAnswers: ['Can I pay by credit card'],
      translationEs: '¿Puedo pagar con tarjeta de crédito?',
      explanationEs: 'Para medios de pago usamos **pay by credit card / by card**.',
    },
  ],
  intermedio: [
    {
      id: 'fb-lc-i1',
      sourceExerciseId: null,
      mode: 'multiple_choice',
      audioText: 'Had I checked the weather forecast, I would have brought an umbrella.',
      audioAssetId: null,
      promptEs: 'Escucha la frase y elige qué ocurrió realmente:',
      options: [
        'No revisó el pronóstico y no trajo paraguas.',
        'Trajo un paraguas porque vio que iba a llover.',
        'Revisará el pronóstico antes de salir mañana.',
      ],
      answer: 'No revisó el pronóstico y no trajo paraguas.',
      acceptedAnswers: [],
      translationEs: 'Si hubiera revisado el pronóstico, habría traído un paraguas.',
      explanationEs: 'El **Third Conditional** expresa situaciones hipotéticas del pasado que no sucedieron.',
    },
    {
      id: 'fb-lc-i2',
      sourceExerciseId: null,
      mode: 'dictation',
      audioText: 'We have been waiting for twenty minutes',
      audioAssetId: null,
      promptEs: 'Escucha y escribe en inglés la oración completa:',
      options: [],
      answer: 'We have been waiting for twenty minutes',
      acceptedAnswers: ['We have been waiting for 20 minutes'],
      translationEs: 'Hemos estado esperando durante veinte minutos.',
      explanationEs: '**Have been waiting** (*Present Perfect Continuous*) enfatiza la duración continua hasta ahora.',
    },
    {
      id: 'fb-lc-i3',
      sourceExerciseId: null,
      mode: 'multiple_choice',
      audioText: 'The flight was delayed due to heavy fog at the airport.',
      audioAssetId: null,
      promptEs: '¿Por qué se demoró el vuelo según el audio?',
      options: [
        'Por la niebla intensa en el aeropuerto.',
        'Por un problema técnico en la pista.',
        'Porque la tripulación llegó tarde.',
      ],
      answer: 'Por la niebla intensa en el aeropuerto.',
      acceptedAnswers: [],
      translationEs: 'El vuelo fue demorado debido a una densa niebla en el aeropuerto.',
      explanationEs: '**Due to + sustantivo** (*due to heavy fog*) introduce la causa formalmente.',
    },
    {
      id: 'fb-lc-i4',
      sourceExerciseId: null,
      mode: 'dictation',
      audioText: 'Could you please send me the updated schedule?',
      audioAssetId: null,
      promptEs: 'Dictado: escribe la solicitud cortés en inglés:',
      options: [],
      answer: 'Could you please send me the updated schedule?',
      acceptedAnswers: ['Could you please send me the updated schedule'],
      translationEs: '¿Podrías enviarme el cronograma actualizado, por favor?',
      explanationEs: '**Could you please + verbo base** es el estándar profesional para pedir algo por escrito u oralmente.',
    },
    {
      id: 'fb-lc-i5',
      sourceExerciseId: null,
      mode: 'multiple_choice',
      audioText: "I'm really looking forward to catching up with everyone this Friday.",
      audioAssetId: null,
      promptEs: '¿Qué expresa el hablante?',
      options: [
        'Tiene muchas ganas de ponerse al día con todos este viernes.',
        'Prefiere cancelar la reunión del viernes.',
        'Llegará tarde al encuentro del viernes.',
      ],
      answer: 'Tiene muchas ganas de ponerse al día con todos este viernes.',
      acceptedAnswers: [],
      translationEs: 'Tengo muchas ganas de ponerme al día con todos este viernes.',
      explanationEs: 'Tras **look forward to** el verbo va siempre con **-ing** (**catching up**).',
    },
    {
      id: 'fb-lc-i6',
      sourceExerciseId: null,
      mode: 'dictation',
      audioText: 'Unless we leave right now, we will miss the train',
      audioAssetId: null,
      promptEs: 'Escribe en inglés lo que escuchas:',
      options: [],
      answer: 'Unless we leave right now, we will miss the train',
      acceptedAnswers: ['Unless we leave right now we will miss the train'],
      translationEs: 'A menos que salgamos ahora mismo, perderemos el tren.',
      explanationEs: '**Unless** equivale a *if ... not* y va seguido de verbo en presente simple (**leave**).',
    },
  ],
  avanzado: C2_LISTENING_BANK,
};

const VISUAL_CONCEPT_BANK: ReadonlyArray<{
  id: string;
  minTier: GameDifficultyTier;
  en: string;
  labelEs: string;
  icon: VisualIconKey;
}> = [
  { id: 'v-plane', minTier: 'basico', en: 'flight', labelEs: 'Vuelo / avión', icon: 'plane' },
  { id: 'v-coffee', minTier: 'basico', en: 'morning coffee', labelEs: 'Café de la mañana', icon: 'coffee' },
  { id: 'v-home', minTier: 'basico', en: 'neighborhood', labelEs: 'Barrio / hogar', icon: 'home' },
  { id: 'v-book', minTier: 'basico', en: 'notebook', labelEs: 'Cuaderno de estudio', icon: 'book' },
  { id: 'v-clock', minTier: 'basico', en: 'on time', labelEs: 'Puntual / a tiempo', icon: 'clock' },
  { id: 'v-sun', minTier: 'basico', en: 'sunny forecast', labelEs: 'Pronóstico soleado', icon: 'sun' },
  { id: 'v-shop', minTier: 'basico', en: 'grocery shopping', labelEs: 'Compras del súper', icon: 'shopping' },
  { id: 'v-gym', minTier: 'basico', en: 'workout', labelEs: 'Entrenamiento físico', icon: 'dumbbell' },
  { id: 'v-food', minTier: 'intermedio', en: 'dine out', labelEs: 'Salir a cenar', icon: 'utensils' },
  { id: 'v-work', minTier: 'intermedio', en: 'career path', labelEs: 'Carrera profesional', icon: 'briefcase' },
  { id: 'v-cam', minTier: 'intermedio', en: 'sightseeing', labelEs: 'Turismo / recorrer', icon: 'camera' },
  { id: 'v-globe', minTier: 'intermedio', en: 'abroad', labelEs: 'En el extranjero', icon: 'globe' },
  { id: 'v-car', minTier: 'avanzado', en: 'rush-hour commute', labelEs: 'Viaje en hora pico', icon: 'car' },
  { id: 'v-phone', minTier: 'avanzado', en: 'stay in touch', labelEs: 'Mantener el contacto', icon: 'phone' },
  { id: 'v-heart', minTier: 'avanzado', en: 'well-being', labelEs: 'Bienestar integral', icon: 'heart' },
  { id: 'v-music', minTier: 'avanzado', en: 'live venue', labelEs: 'Sala de conciertos', icon: 'music' },
];

const IDIOMS_BY_TIER: Record<
  GameDifficultyTier,
  ReadonlyArray<{ en: string; meaningEnEs: string }>
> = {
  basico: [
    { en: 'How is it going?', meaningEnEs: '¿Cómo te va? (saludo informal)' },
    { en: 'Never mind', meaningEnEs: 'No importa / olvídalo' },
    { en: 'Right away', meaningEnEs: 'De inmediato / ahora mismo' },
    { en: 'Make sense', meaningEnEs: 'Tener sentido' },
    { en: 'Take your time', meaningEnEs: 'Tómate tu tiempo, sin prisa' },
    { en: 'By the way', meaningEnEs: 'A propósito / por cierto' },
  ],
  intermedio: [
    { en: 'Break the ice', meaningEnEs: 'Iniciar conversación y quitar tensión' },
    { en: 'Under the weather', meaningEnEs: 'Sentirse un poco enfermo o decaído' },
    { en: 'Call it a day', meaningEnEs: 'Dar por terminado el trabajo del día' },
    { en: 'Keep an eye on', meaningEnEs: 'Vigilar o cuidar algo con atención' },
    { en: 'Make up your mind', meaningEnEs: 'Tomar una decisión definitiva' },
    { en: 'Run out of time', meaningEnEs: 'Quedarse sin tiempo disponible' },
  ],
  avanzado: [
    { en: 'Cut corners', meaningEnEs: 'Hacer algo rápido sacrificando calidad' },
    { en: 'Beat around the bush', meaningEnEs: 'Andarse con rodeos sin ir al grano' },
    { en: 'A blessing in disguise', meaningEnEs: 'Algo malo que resulta beneficioso' },
    { en: 'Hit the nail on the head', meaningEnEs: 'Dar exactamente en el clavo' },
    { en: 'Once in a blue moon', meaningEnEs: 'Con muy poca frecuencia, casi nunca' },
    { en: 'Give the benefit of the doubt', meaningEnEs: 'Conceder el beneficio de la duda' },
  ],
};

export function buildWordMatchSession(params: {
  levelCode: GameLevelCode;
  dbExercises: ReadonlyArray<RawDbGameExercise>;
  dbVocab: ReadonlyArray<RawDbGameVocab>;
  roundCount?: number;
  rng?: () => number;
}): WordMatchRound[] {
  const rng = params.rng ?? Math.random;
  const targetCount = clampGameRoundCount(
    params.roundCount ?? GAME_CATALOG['word-match'].defaultRoundCount
  );
  const tier = getLevelDifficultyTier(params.levelCode);

  const enEsBoards: WordMatchRound[] = [];

  for (const ex of params.dbExercises) {
    if (ex.type !== 'match_pairs') continue;
    const rawPairs = ex.content?.pairs;
    if (!Array.isArray(rawPairs) || rawPairs.length < 4) continue;
    const parsedPairs: WordMatchPairItem[] = [];
    rawPairs.forEach((p, idx) => {
      if (p && typeof p === 'object') {
        const rec = p as Record<string, unknown>;
        if (typeof rec.en === 'string' && typeof rec.es === 'string') {
          parsedPairs.push({
            pairId: `${ex.id}-${idx}`,
            leftText: rec.en,
            rightText: rec.es,
          });
        }
      } else if (
        Array.isArray(p) &&
        typeof p[0] === 'string' &&
        typeof p[1] === 'string'
      ) {
        parsedPairs.push({
          pairId: `${ex.id}-${idx}`,
          leftText: p[0],
          rightText: p[1],
        });
      }
    });

    if (parsedPairs.length >= 4) {
      enEsBoards.push({
        id: `wm-ex-${ex.id}`,
        sourceExerciseId: ex.id,
        levelCode: params.levelCode,
        roundNumber: 1,
        category: 'en_es',
        titleEs: 'Relaciona cada palabra en inglés con su traducción',
        pairs: parsedPairs.slice(0, 6),
        explanationEs:
          ex.explanation_md ||
          'Asociar vocabulario activo acelera el reconocimiento instantáneo.',
      });
    }
  }

  // Supplement EN-ES boards from level vocab if needed
  const shuffledVocab = shufflePool(params.dbVocab, rng);
  for (let offset = 0; offset + 5 <= shuffledVocab.length && enEsBoards.length < 6; offset += 5) {
    const chunk = shuffledVocab.slice(offset, offset + 5);
    enEsBoards.push({
      id: `wm-voc-${offset}`,
      sourceExerciseId: null,
      levelCode: params.levelCode,
      roundNumber: 1,
      category: 'en_es',
      titleEs: 'Une cada término del nivel con su significado en español',
      pairs: chunk.map((v) => ({
        pairId: v.id,
        leftText: v.lemma,
        rightText: v.translation,
      })),
      explanationEs: 'Vocabulario clave seleccionado de tu nivel MCER actual.',
    });
  }

  // Fallback EN-ES boards by tier when DB exercises/vocab are empty (e.g. guest mode on higher levels or C2)
  if (enEsBoards.length < 3) {
    const fallbackVocabByTier: Record<
      GameDifficultyTier,
      ReadonlyArray<{ en: string; es: string }>
    > = {
      basico: [
        { en: 'schedule', es: 'horario / agenda' },
        { en: 'neighbor', es: 'vecino/a' },
        { en: 'receipt', es: 'recibo / ticket' },
        { en: 'luggage', es: 'equipaje' },
        { en: 'healthy', es: 'saludable' },
        { en: 'borrow', es: 'pedir prestado' },
        { en: 'crowded', es: 'lleno de gente' },
        { en: 'afford', es: 'poder pagar' },
        { en: 'improve', es: 'mejorar' },
        { en: 'polite', es: 'educado / cortés' },
        { en: 'appointment', es: 'cita / turno' },
        { en: 'delay', es: 'demora / retraso' },
        { en: 'available', es: 'disponible' },
        { en: 'advice', es: 'consejo' },
        { en: 'weather', es: 'clima / tiempo' },
        { en: 'journey', es: 'viaje / trayecto' },
        { en: 'mistake', es: 'error' },
        { en: 'careful', es: 'cuidadoso' },
      ],
      intermedio: [
        { en: 'reliable', es: 'confiable' },
        { en: 'deadline', es: 'fecha límite' },
        { en: 'outcome', es: 'resultado' },
        { en: 'struggle', es: 'esforzarse / luchar' },
        { en: 'overcome', es: 'superar' },
        { en: 'accurate', es: 'preciso / exacto' },
        { en: 'feedback', es: 'retroalimentación' },
        { en: 'postpone', es: 'posponer' },
        { en: 'aware', es: 'consciente' },
        { en: 'worthwhile', es: 'que vale la pena' },
        { en: 'reluctant', es: 'reacio / reticente' },
        { en: 'thorough', es: 'minucioso / exhaustivo' },
        { en: 'enhance', es: 'mejorar / potenciar' },
        { en: 'shortage', es: 'escasez' },
        { en: 'insight', es: 'perspectiva / hallazgo' },
        { en: 'accomplish', es: 'lograr / cumplir' },
        { en: 'steady', es: 'constante / estable' },
        { en: 'shift', es: 'cambio / turno' },
      ],
      avanzado: [
        { en: 'ubiquitous', es: 'omnipresente' },
        { en: 'scrutinize', es: 'examinar con lupa' },
        { en: 'mitigate', es: 'mitigar / atenuar' },
        { en: 'candid', es: 'franco / sincero' },
        { en: 'resilient', es: 'resiliente' },
        { en: 'nuance', es: 'matiz' },
        { en: 'jeopardize', es: 'poner en peligro' },
        { en: 'feasible', es: 'factible / viable' },
        { en: 'compelling', es: 'convincente' },
        { en: 'hindsight', es: 'retrospectiva' },
        { en: 'underscore', es: 'subrayar / recalcar' },
        { en: 'ambiguous', es: 'ambiguo' },
        { en: 'detrimental', es: 'perjudicial' },
        { en: 'seamless', es: 'fluido / sin fisuras' },
        { en: 'unprecedented', es: 'sin precedentes' },
        { en: 'pragmatic', es: 'pragmático' },
        { en: 'bolster', es: 'reforzar / respaldar' },
        { en: 'caveat', es: 'salvedad / advertencia' },
      ],
    };
    const pool = shufflePool(fallbackVocabByTier[tier], rng);
    for (let b = 0; b < 3 && b * 6 + 6 <= pool.length; b += 1) {
      const slice = pool.slice(b * 6, b * 6 + 6);
      enEsBoards.push({
        id: `wm-fb-${tier}-${b}`,
        sourceExerciseId: null,
        levelCode: params.levelCode,
        roundNumber: 1,
        category: 'en_es',
        titleEs: 'Relaciona cada palabra en inglés con su traducción',
        pairs: slice.map((item, idx) => ({
          pairId: `fb-voc-${tier}-${b}-${idx}`,
          leftText: item.en,
          rightText: item.es,
        })),
        explanationEs: 'Vocabulario esencial adaptado a la exigencia de tu nivel.',
      });
    }
  }

  // Visual icon board ("Palabras con imágenes")
  const visualPool = shufflePool(VISUAL_CONCEPT_BANK, rng);
  const visualRound1: WordMatchRound = {
    id: `wm-visual-1-${params.levelCode}`,
    sourceExerciseId: null,
    levelCode: params.levelCode,
    roundNumber: 2,
    category: 'word_visual',
    titleEs: 'Asocia cada palabra en inglés con su tarjeta visual',
    pairs: visualPool.slice(0, 5).map((v) => ({
      pairId: v.id,
      leftText: v.en,
      rightText: v.labelEs,
      rightVisualIcon: v.icon,
    })),
    explanationEs:
      'Vincular conceptos visuales directamente con el término en inglés refuerza la memoria visual.',
  };

  // Idioms / expressions board ("Expresiones con significados")
  const idiomList = shufflePool(IDIOMS_BY_TIER[tier], rng);
  const idiomRound: WordMatchRound = {
    id: `wm-idiom-1-${params.levelCode}`,
    sourceExerciseId: null,
    levelCode: params.levelCode,
    roundNumber: 3,
    category: 'idiom_meaning',
    titleEs: 'Conecta cada expresión natural con su significado real',
    pairs: idiomList.slice(0, 5).map((item, idx) => ({
      pairId: `idiom-${tier}-${idx}`,
      leftText: item.en,
      rightText: item.meaningEnEs,
    })),
    explanationEs:
      'Las expresiones idiomáticas no se traducen palabra por palabra: se interpretan en bloque.',
  };

  const visualRound2: WordMatchRound = {
    id: `wm-visual-2-${params.levelCode}`,
    sourceExerciseId: null,
    levelCode: params.levelCode,
    roundNumber: 4,
    category: 'word_visual',
    titleEs: 'Segunda ronda visual: une la acción o lugar con su imagen',
    pairs: visualPool.slice(5, 10).map((v) => ({
      pairId: v.id,
      leftText: v.en,
      rightText: v.labelEs,
      rightVisualIcon: v.icon,
    })),
    explanationEs: 'Excelente agilidad asociando imágenes y expresiones.',
  };

  const shuffledEnEs = shufflePool(enEsBoards, rng);
  const assembled: WordMatchRound[] = [];

  if (shuffledEnEs[0]) assembled.push(shuffledEnEs[0]);
  assembled.push(visualRound1);
  if (shuffledEnEs[1]) assembled.push(shuffledEnEs[1]);
  assembled.push(idiomRound);
  if (shuffledEnEs[2]) assembled.push(shuffledEnEs[2]);
  assembled.push(visualRound2);
  for (let k = 3; k < shuffledEnEs.length && assembled.length < targetCount; k += 1) {
    assembled.push(shuffledEnEs[k]!);
  }

  // Progressive difficulty: early rounds have 4 pairs, middle 5 pairs, later up to 6 pairs
  return assembled.slice(0, targetCount).map((round, idx) => {
    const desiredPairs = idx < 2 ? 4 : idx < 4 ? 5 : Math.min(6, round.pairs.length);
    return {
      ...round,
      roundNumber: idx + 1,
      pairs: round.pairs.slice(0, Math.max(4, desiredPairs)),
    };
  });
}

// =============================================================================
// 4. Real Life Conversations (6 Real-World Scenarios Adapted to Level Tier)
// =============================================================================

function makeScenario(
  slug: ConversationScenarioSlug,
  titleEn: string,
  titleEs: string,
  contextEs: string,
  characterName: string,
  characterRoleEs: string,
  turns: ConversationTurnRound[]
): ConversationScenario {
  return {
    slug,
    titleEn,
    titleEs,
    contextEs,
    characterName,
    characterRoleEs,
    turnsByLevelGroup: {
      basic: turns,
      intermediate: turns,
      advanced: turns,
    },
  };
}

export const CONVERSATION_SCENARIOS: ReadonlyArray<ConversationScenario> = [
  makeScenario(
    'meeting-someone',
    'Meeting someone',
    'Conocer a alguien',
    'Estás en un evento internacional de networking y conoces a Emma por primera vez.',
    'Emma',
    'Diseñadora en Londres',
    [
      {
        id: 'ms-1',
        turnIndex: 1,
        speakerName: 'Emma',
        speakerRoleEs: 'Diseñadora en Londres',
        npcLineEn: "Hi there! I don't think we've met yet. I'm Emma.",
        npcLineEs: '¡Hola! Creo que todavía no nos conocemos. Soy Emma.',
        mode: 'choice',
        promptHintEs: 'Preséntate de forma natural y cortés:',
        choices: [
          {
            id: 'a',
            textEn: "Nice to meet you, Emma! I'm Alex.",
            isCorrect: true,
            grammarFeedbackEs:
              '¡Perfecto! **Nice to meet you** + **I\'m [nombre]** es la presentación estándar y natural.',
            npcFollowUpEn: 'Lovely to meet you too, Alex! Where are you from?',
            npcFollowUpEs: '¡Un gusto conocerte también, Alex! ¿De dónde eres?',
          },
          {
            id: 'b',
            textEn: 'Nice to meeting you, I have Alex.',
            isCorrect: false,
            grammarFeedbackEs:
              'Después de *Nice to* va el verbo base (**meet**, no *meeting*), y para el nombre usamos **I am / I\'m**, nunca *I have*.',
            npcFollowUpEn: "Oh, you're Alex! Nice to meet you. Where are you from?",
            npcFollowUpEs: '¡Ah, eres Alex! Mucho gusto. ¿De dónde eres?',
          },
          {
            id: 'c',
            textEn: 'Pleasure! Me name Alex.',
            isCorrect: false,
            grammarFeedbackEs:
              'Falta el posesivo **My** y el verbo **is** (*My name is Alex*).',
            npcFollowUpEn: 'Good to meet you, Alex! Where are you traveling from?',
            npcFollowUpEs: '¡Gusto en conocerte, Alex! ¿Desde dónde viajas?',
          },
        ],
      },
      {
        id: 'ms-2',
        turnIndex: 2,
        speakerName: 'Emma',
        speakerRoleEs: 'Diseñadora en Londres',
        npcLineEn: 'Where are you from originally?',
        npcLineEs: '¿De dónde eres originalmente?',
        mode: 'write',
        promptHintEs: 'Escribe en inglés: "Soy de Argentina" (I am from Argentina):',
        choices: [],
        writeModelAnswerEn: "I'm from Argentina",
        expectedWriteAnswers: [
          'I am from Argentina',
          "I'm from Argentina",
          'I come from Argentina',
        ],
        writeTranslationEs: 'Soy de Argentina.',
        writeExplanationEs:
          'Para indicar origen usamos **I am from + país** o **I come from + país**.',
        writeFollowUpEn: "Argentina! I've always wanted to visit Buenos Aires.",
        writeFollowUpEs: '¡Argentina! Siempre quise visitar Buenos Aires.',
      },
      {
        id: 'ms-3',
        turnIndex: 3,
        speakerName: 'Emma',
        speakerRoleEs: 'Diseñadora en Londres',
        npcLineEn: 'What do you do for a living?',
        npcLineEs: '¿A qué te dedicas?',
        mode: 'choice',
        promptHintEs: 'Responde contando tu profesión con el artículo correcto:',
        choices: [
          {
            id: 'a',
            textEn: 'I work as a software developer.',
            isCorrect: true,
            grammarFeedbackEs:
              '¡Excelente! En inglés las profesiones singulares llevan siempre artículo indefinido (**a** / **an**).',
            npcFollowUpEn: 'That sounds fascinating! Do you work remotely?',
            npcFollowUpEs: '¡Suena fascinante! ¿Trabajas de forma remota?',
          },
          {
            id: 'b',
            textEn: 'I work as software developer.',
            isCorrect: false,
            grammarFeedbackEs:
              'A diferencia del español (*soy desarrollador*), en inglés es obligatorio **a / an**: *as **a** software developer*.',
            npcFollowUpEn: 'Oh, software development! Do you work remotely?',
            npcFollowUpEs: '¡Ah, desarrollo de software! ¿Trabajas en remoto?',
          },
          {
            id: 'c',
            textEn: 'I am work in computers.',
            isCorrect: false,
            grammarFeedbackEs:
              'No combines *am* con el verbo base *work*: di **I work in tech** o **I am a developer**.',
            npcFollowUpEn: 'Got it, you work in tech! Do you work remotely?',
            npcFollowUpEs: '¡Entendido, trabajas en tecnología! ¿Trabajas en remoto?',
          },
        ],
      },
      {
        id: 'ms-4',
        turnIndex: 4,
        speakerName: 'Emma',
        speakerRoleEs: 'Diseñadora en Londres',
        npcLineEn: 'Is this your first time attending this conference?',
        npcLineEs: '¿Es la primera vez que asistes a esta conferencia?',
        mode: 'choice',
        promptHintEs: 'Elige la respuesta gramaticalmente natural:',
        choices: [
          {
            id: 'a',
            textEn: "Yes, it is! Everyone has been really welcoming so far.",
            isCorrect: true,
            grammarFeedbackEs:
              '¡Muy bien! Respondes con el auxiliar correspondiente (**Yes, it is**) y usas *Present Perfect* con **so far**.',
            npcFollowUpEn: "I'm glad to hear that! Let's exchange contacts.",
            npcFollowUpEs: '¡Me alegra escuchar eso! Intercambiemos contactos.',
          },
          {
            id: 'b',
            textEn: 'Yes, I do! Everyone are very nice.',
            isCorrect: false,
            grammarFeedbackEs:
              'La pregunta fue con **Is this...**, así que se responde **Yes, it is**; además **Everyone** concuerda en singular (**is / has been**).',
            npcFollowUpEn: "Yes, people here are super friendly! Let's stay in touch.",
            npcFollowUpEs: '¡Sí, la gente aquí es muy amable! Sigamos en contacto.',
          },
        ],
      },
      {
        id: 'ms-5',
        turnIndex: 5,
        speakerName: 'Emma',
        speakerRoleEs: 'Diseñadora en Londres',
        npcLineEn: "Would you like to grab a coffee before the next talk starts?",
        npcLineEs: '¿Te gustaría tomar un café antes de que empiece la próxima charla?',
        mode: 'choice',
        promptHintEs: 'Acepta la invitación con naturalidad:',
        choices: [
          {
            id: 'a',
            textEn: "I'd love to! Lead the way.",
            isCorrect: true,
            grammarFeedbackEs:
              '**I\'d love to!** (*I would love to*) es la forma más cálida y natural de responder a *Would you like to...?*',
            npcFollowUpEn: 'Awesome, the espresso bar is right around the corner!',
            npcFollowUpEs: '¡Genial, la barra de café está justo a la vuelta!',
          },
          {
            id: 'b',
            textEn: 'Yes, I would love!',
            isCorrect: false,
            grammarFeedbackEs:
              'Con *would love* no omitas **to** al final: debe decirse **I would love to** (*I\'d love to*).',
            npcFollowUpEn: 'Great! The coffee stand is right over there.',
            npcFollowUpEs: '¡Genial! El puesto de café está justo allá.',
          },
        ],
      },
    ]
  ),
  makeScenario(
    'at-the-gym',
    'At the gym',
    'En el gimnasio',
    'Llegas a un gimnasio nuevo y hablas con Marcus, el entrenador de sala.',
    'Marcus',
    'Entrenador del gimnasio',
    [
      {
        id: 'gym-1',
        turnIndex: 1,
        speakerName: 'Marcus',
        speakerRoleEs: 'Entrenador del gimnasio',
        npcLineEn: 'Hey! Welcome to Pulse Fitness. Are you here for a trial session?',
        npcLineEs: '¡Hola! Bienvenido a Pulse Fitness. ¿Vienes por una clase de prueba?',
        mode: 'choice',
        promptHintEs: 'Confirma que reservaste una sesión de prueba:',
        choices: [
          {
            id: 'a',
            textEn: 'Yes, I booked a trial workout for this afternoon.',
            isCorrect: true,
            grammarFeedbackEs:
              '¡Correcto! **I booked** en pasado simple indica una reserva concreta ya realizada.',
            npcFollowUpEn: 'Perfect, I see your name on the list!',
            npcFollowUpEs: '¡Perfecto, veo tu nombre en la lista!',
          },
          {
            id: 'b',
            textEn: 'Yes, I am book a trial today.',
            isCorrect: false,
            grammarFeedbackEs:
              'No mezcles *am* con el verbo base *book*: usa **I booked** o **I have a booking**.',
            npcFollowUpEn: 'No problem, let me check our bookings list.',
            npcFollowUpEs: 'Sin problema, déjame revisar la lista de reservas.',
          },
        ],
      },
      {
        id: 'gym-2',
        turnIndex: 2,
        speakerName: 'Marcus',
        speakerRoleEs: 'Entrenador del gimnasio',
        npcLineEn: 'Where would you like to start? Cardio or free weights?',
        npcLineEs: '¿Por dónde te gustaría empezar? ¿Cardio o pesas libres?',
        mode: 'choice',
        promptHintEs: 'Pregunta educadamente si alguien está usando el banco de pesas:',
        choices: [
          {
            id: 'a',
            textEn: "Free weights, please. Excuse me, is anyone using that bench?",
            isCorrect: true,
            grammarFeedbackEs:
              '**Is anyone using...?** en *Present Continuous* es la frase exacta de gimnasio para preguntar si una máquina está libre.',
            npcFollowUpEn: "It's all yours! Nobody is using it right now.",
            npcFollowUpEs: '¡Es todo tuyo! Nadie lo está usando ahora mismo.',
          },
          {
            id: 'b',
            textEn: 'Free weights. Does someone uses that bench?',
            isCorrect: false,
            grammarFeedbackEs:
              'Con *Does* el verbo nunca lleva *-s* (*use*), y para algo que ocurre ahora mismo usamos **Is anyone using...?**',
            npcFollowUpEn: "That bench is free—go right ahead!",
            npcFollowUpEs: '¡Ese banco está libre, adelante!',
          },
        ],
      },
      {
        id: 'gym-3',
        turnIndex: 3,
        speakerName: 'Marcus',
        speakerRoleEs: 'Entrenador del gimnasio',
        npcLineEn: 'How often do you usually work out?',
        npcLineEs: '¿Con qué frecuencia sueles entrenar?',
        mode: 'write',
        promptHintEs: 'Escribe en inglés: "Tres veces por semana" (Three times a week):',
        choices: [],
        writeModelAnswerEn: 'Three times a week',
        expectedWriteAnswers: [
          'Three times a week',
          '3 times a week',
          'I work out three times a week',
        ],
        writeTranslationEs: 'Tres veces por semana.',
        writeExplanationEs:
          'Para expresar frecuencia por período en inglés usamos **a** (*three times **a** week*), no *for week*.',
        writeFollowUpEn: "Three times a week is a great routine for steady progress.",
        writeFollowUpEs: 'Tres veces por semana es una gran rutina para progresar constante.',
      },
      {
        id: 'gym-4',
        turnIndex: 4,
        speakerName: 'Marcus',
        speakerRoleEs: 'Entrenador del gimnasio',
        npcLineEn: 'Do you need a spotter for your last set?',
        npcLineEs: '¿Necesitas que te cuide/asista en tu última serie?',
        mode: 'choice',
        promptHintEs: 'Agradece la ayuda del entrenador:',
        choices: [
          {
            id: 'a',
            textEn: 'Yes, please! Could you spot me for five reps?',
            isCorrect: true,
            grammarFeedbackEs:
              '**Could you + verbo base** es cortés y **spot me** es el verbo específico en inglés para asistir con pesas.',
            npcFollowUpEn: "You got it! Keep your core tight—let's go.",
            npcFollowUpEs: '¡Por supuesto! Mantén el abdomen firme, vamos.',
          },
          {
            id: 'b',
            textEn: 'Yes, can you helping me for five reps?',
            isCorrect: false,
            grammarFeedbackEs:
              'Después de un verbo modal (*can / could*) va siempre el **infinitivo sin -ing** (**help**, no *helping*).',
            npcFollowUpEn: "Sure thing, I've got the bar if you need help.",
            npcFollowUpEs: 'Claro, sostengo la barra si necesitas ayuda.',
          },
        ],
      },
      {
        id: 'gym-5',
        turnIndex: 5,
        speakerName: 'Marcus',
        speakerRoleEs: 'Entrenador del gimnasio',
        npcLineEn: 'Great session! Where are you heading now?',
        npcLineEs: '¡Gran entrenamiento! ¿Adónde vas ahora?',
        mode: 'choice',
        promptHintEs: 'Pregunta dónde están los vestuarios:',
        choices: [
          {
            id: 'a',
            textEn: 'Could you tell me where the locker rooms are?',
            isCorrect: true,
            grammarFeedbackEs:
              '¡Excelente! En preguntas indirectas (*Could you tell me where...*) el verbo va **al final** (**...where the locker rooms are**), sin invertir.',
            npcFollowUpEn: 'Down the hall on your left. Have a great rest of your day!',
            npcFollowUpEs: 'Al final del pasillo a la izquierda. ¡Que tengas un gran día!',
          },
          {
            id: 'b',
            textEn: 'Could you tell me where are the locker rooms?',
            isCorrect: false,
            grammarFeedbackEs:
              'En preguntas indirectas introducidas por *Could you tell me...* **no se invierte** el verbo: *where the locker rooms **are***.',
            npcFollowUpEn: 'Just down the hallway on your left!',
            npcFollowUpEs: '¡Justo por el pasillo a tu izquierda!',
          },
        ],
      },
    ]
  ),
  makeScenario(
    'ordering-food',
    'Ordering food',
    'Pedir comida',
    'Entras a un bistró en Nueva York al mediodía y te atiende Chloe.',
    'Chloe',
    'Camarera del bistró',
    [
      {
        id: 'of-1',
        turnIndex: 1,
        speakerName: 'Chloe',
        speakerRoleEs: 'Camarera del bistró',
        npcLineEn: 'Good afternoon! Are you ready to order, or do you need a few more minutes?',
        npcLineEs: '¡Buenas tardes! ¿Estás listo para pedir o necesitas unos minutos más?',
        mode: 'choice',
        promptHintEs: 'Pide el plato principal de manera cortés (nunca uses "I want" seco):',
        choices: [
          {
            id: 'a',
            textEn: "I'm ready, thanks. I'll have the grilled salmon, please.",
            isCorrect: true,
            grammarFeedbackEs:
              'En restaurantes de habla inglesa se usa **I\'ll have...** o **Could I get...**, que suena mucho más educado que *I want*.',
            npcFollowUpEn: 'Excellent choice! Would you like soup or salad on the side?',
            npcFollowUpEs: '¡Excelente elección! ¿Te gustaría sopa o ensalada de acompañamiento?',
          },
          {
            id: 'b',
            textEn: 'Put me the salmon, please.',
            isCorrect: false,
            grammarFeedbackEs:
              '*Ponme el salmón* es un calco del español; en inglés nunca se dice *Put me...*, sino **I\'ll have...** o **Can I have...**',
            npcFollowUpEn: 'Sure, one grilled salmon! Soup or salad on the side?',
            npcFollowUpEs: 'Claro, ¡un salmón grillado! ¿Sopa o ensalada de guarnición?',
          },
        ],
      },
      {
        id: 'of-2',
        turnIndex: 2,
        speakerName: 'Chloe',
        speakerRoleEs: 'Camarera del bistró',
        npcLineEn: 'Would you like soup or a green salad on the side?',
        npcLineEs: '¿Te gustaría sopa o ensalada verde de acompañamiento?',
        mode: 'choice',
        promptHintEs: 'Pide la ensalada con el aderezo aparte:',
        choices: [
          {
            id: 'a',
            textEn: 'The green salad, please—with the dressing on the side.',
            isCorrect: true,
            grammarFeedbackEs:
              '**On the side** es la expresión clave en restaurantes para pedir salsas o acompañamientos por separado.',
            npcFollowUpEn: 'Dressing on the side, got it! Anything to drink?',
            npcFollowUpEs: 'Aderezo aparte, ¡anotado! ¿Algo para tomar?',
          },
          {
            id: 'b',
            textEn: 'Green salad with dressing separated out.',
            isCorrect: false,
            grammarFeedbackEs:
              'Aunque se entiende, la expresión idiomática natural en menús y restaurantes es **with the dressing on the side**.',
            npcFollowUpEn: 'Sure, I will bring the dressing separately. Anything to drink?',
            npcFollowUpEs: 'Claro, traeré el aderezo aparte. ¿Algo para tomar?',
          },
        ],
      },
      {
        id: 'of-3',
        turnIndex: 3,
        speakerName: 'Chloe',
        speakerRoleEs: 'Camarera del bistró',
        npcLineEn: 'And what can I get you to drink?',
        npcLineEs: '¿Y qué te puedo traer para beber?',
        mode: 'write',
        promptHintEs: 'Escribe en inglés: "Agua con gas, por favor" (Sparkling water, please):',
        choices: [],
        writeModelAnswerEn: 'Sparkling water, please',
        expectedWriteAnswers: [
          'Sparkling water, please',
          'A sparkling water, please',
          'Can I have sparkling water please',
        ],
        writeTranslationEs: 'Agua con gas, por favor.',
        writeExplanationEs:
          '**Sparkling water** es agua con gas, mientras que **still water** o **tap water** es agua sin gas / de la canilla.',
        writeFollowUpEn: "Sparkling water coming right up!",
        writeFollowUpEs: '¡Agua con gas en camino!',
      },
      {
        id: 'of-4',
        turnIndex: 4,
        speakerName: 'Chloe',
        speakerRoleEs: 'Camarera del bistró',
        npcLineEn: 'How is everything tasting so far?',
        npcLineEs: '¿Qué tal está todo hasta ahora?',
        mode: 'choice',
        promptHintEs: 'Elogia la comida con vocabulario natural:',
        choices: [
          {
            id: 'a',
            textEn: "It's delicious! The salmon is cooked to perfection.",
            isCorrect: true,
            grammarFeedbackEs:
              '**Cooked to perfection** es una colocación muy natural para felicitar al restaurante.',
            npcFollowUpEn: "Wonderful! Let me know if you'd like dessert later.",
            npcFollowUpEs: '¡Maravilloso! Avísame si luego quieres postre.',
          },
          {
            id: 'b',
            textEn: 'It has a very good tasty.',
            isCorrect: false,
            grammarFeedbackEs:
              '*Tasty* es un adjetivo (*It is very tasty*), no un sustantivo. El sustantivo es *taste* o *flavor*.',
            npcFollowUpEn: "Glad you're enjoying it!",
            npcFollowUpEs: '¡Me alegra que lo estés disfrutando!',
          },
        ],
      },
      {
        id: 'of-5',
        turnIndex: 5,
        speakerName: 'Chloe',
        speakerRoleEs: 'Camarera del bistró',
        npcLineEn: 'Can I get you anything else, or just the check?',
        npcLineEs: '¿Te traigo algo más o solo la cuenta?',
        mode: 'choice',
        promptHintEs: 'Pide la cuenta y pregunta si aceptan tarjeta:',
        choices: [
          {
            id: 'a',
            textEn: 'Just the check, please. Can I pay by card?',
            isCorrect: true,
            grammarFeedbackEs:
              'Para medios de pago usamos la preposición **by** sin artículo (**pay by card**), o **in cash** para efectivo.',
            npcFollowUpEn: 'Of course, we take all contactless cards!',
            npcFollowUpEs: '¡Por supuesto, aceptamos todas las tarjetas sin contacto!',
          },
          {
            id: 'b',
            textEn: 'Just the check. Can I pay with the card?',
            isCorrect: false,
            grammarFeedbackEs:
              'La expresión idiomática estándar es **pay by card** (o *pay with a card* sin *the*).',
            npcFollowUpEn: 'Sure, I have the card terminal right here.',
            npcFollowUpEs: 'Claro, tengo la terminal de tarjetas aquí mismo.',
          },
        ],
      },
    ]
  ),
  makeScenario(
    'shopping',
    'Shopping',
    'De compras',
    'Estás comprando una campera en una tienda de ropa en Chicago y hablas con Liam.',
    'Liam',
    'Vendedor de la tienda',
    [
      {
        id: 'sh-1',
        turnIndex: 1,
        speakerName: 'Liam',
        speakerRoleEs: 'Vendedor de la tienda',
        npcLineEn: 'Hi! Let me know if you need help finding your size.',
        npcLineEs: '¡Hola! Avísame si necesitas ayuda para encontrar tu talle.',
        mode: 'choice',
        promptHintEs: 'Pregunta si tienen esta campera en talle mediano:',
        choices: [
          {
            id: 'a',
            textEn: 'Thanks! Do you have this jacket in a medium?',
            isCorrect: true,
            grammarFeedbackEs:
              'Para preguntar por talles usamos **in a [talle]** (*in a medium / in a large*) o **in size medium**.',
            npcFollowUpEn: 'Let me check the rack—here you go, one medium in navy blue!',
            npcFollowUpEs: 'Déjame revisar el perchero: ¡aquí tienes, una mediana en azul marino!',
          },
          {
            id: 'b',
            textEn: 'Have you this jacket on medium?',
            isCorrect: false,
            grammarFeedbackEs:
              'En presente simple interrogativo con *have* de posesión usamos **Do you have...?** y la preposición de talle es **in**, no *on*.',
            npcFollowUpEn: 'Let me check—yes, here is a medium!',
            npcFollowUpEs: 'Déjame ver... ¡sí, aquí hay una mediana!',
          },
        ],
      },
      {
        id: 'sh-2',
        turnIndex: 2,
        speakerName: 'Liam',
        speakerRoleEs: 'Vendedor de la tienda',
        npcLineEn: 'Here is the medium. Would you like to try it on?',
        npcLineEs: 'Aquí tienes la mediana. ¿Te gustaría probártela?',
        mode: 'choice',
        promptHintEs: 'Acepta y pregunta dónde están los probadores:',
        choices: [
          {
            id: 'a',
            textEn: 'Yes, please. Where are the fitting rooms?',
            isCorrect: true,
            grammarFeedbackEs:
              '**Try it on** es *probársela* y **fitting rooms** (o *changing rooms*) son los probadores.',
            npcFollowUpEn: 'Right over there behind the mirrors!',
            npcFollowUpEs: '¡Justo allá detrás de los espejos!',
          },
          {
            id: 'b',
            textEn: 'Yes, where is the prove rooms?',
            isCorrect: false,
            grammarFeedbackEs:
              '*Probarse ropa* no es *prove* (demostrar), sino **try on**, y los probadores se llaman **fitting rooms**.',
            npcFollowUpEn: 'The fitting rooms are right behind the mirrors!',
            npcFollowUpEs: '¡Los probadores están justo detrás de los espejos!',
          },
        ],
      },
      {
        id: 'sh-3',
        turnIndex: 3,
        speakerName: 'Liam',
        speakerRoleEs: 'Vendedor de la tienda',
        npcLineEn: 'How does it fit?',
        npcLineEs: '¿Cómo te queda?',
        mode: 'choice',
        promptHintEs: 'Explica que te queda bien y pregunta el precio:',
        choices: [
          {
            id: 'a',
            textEn: 'It fits really well! How much is it?',
            isCorrect: true,
            grammarFeedbackEs:
              '**Fit** indica que el talle calza bien (*It fits well*) y **How much is it?** pregunta el precio en singular.',
            npcFollowUpEn: "It's twenty percent off today, so it comes to sixty-four dollars.",
            npcFollowUpEs: 'Hoy tiene 20 % de descuento, así que queda en 64 dólares.',
          },
          {
            id: 'b',
            textEn: 'It stays me well! How many costs it?',
            isCorrect: false,
            grammarFeedbackEs:
              'Para ropa usamos **It fits me well** (no *stays*), y para dinero incontable usamos **How much does it cost?**',
            npcFollowUpEn: "It's on sale today for sixty-four dollars.",
            npcFollowUpEs: 'Hoy está en oferta a 64 dólares.',
          },
        ],
      },
      {
        id: 'sh-4',
        turnIndex: 4,
        speakerName: 'Liam',
        speakerRoleEs: 'Vendedor de la tienda',
        npcLineEn: "It's on sale for sixty-four dollars today.",
        npcLineEs: 'Hoy está en oferta por sesenta y cuatro dólares.',
        mode: 'write',
        promptHintEs: 'Escribe en inglés: "Me la llevo" (I\'ll take it):',
        choices: [],
        writeModelAnswerEn: "I'll take it",
        expectedWriteAnswers: ["I'll take it", 'I will take it'],
        writeTranslationEs: 'Me la llevo.',
        writeExplanationEs:
          'Para decidir una compra en el momento usamos **will** espontáneo: **I\'ll take it!** (en plural: *I\'ll take them*).',
        writeFollowUpEn: "Awesome! Follow me to the register.",
        writeFollowUpEs: '¡Excelente! Sígueme hasta la caja.',
      },
      {
        id: 'sh-5',
        turnIndex: 5,
        speakerName: 'Liam',
        speakerRoleEs: 'Vendedor de la tienda',
        npcLineEn: 'Would you like the receipt in the bag or emailed to you?',
        npcLineEs: '¿Prefieres el recibo en la bolsa o por correo?',
        mode: 'choice',
        promptHintEs: 'Pide el recibo en la bolsa y consulta política de cambios:',
        choices: [
          {
            id: 'a',
            textEn: 'In the bag, please. Can I exchange it within 30 days?',
            isCorrect: true,
            grammarFeedbackEs:
              '**Exchange it** significa cambiar un producto y **within 30 days** indica *dentro de un plazo de 30 días*.',
            npcFollowUpEn: 'Absolutely, just keep the tags attached. Thanks for shopping with us!',
            npcFollowUpEs: 'Por supuesto, solo conserva las etiquetas puestas. ¡Gracias por tu compra!',
          },
          {
            id: 'b',
            textEn: 'In the bag. Can I change it before 30 days?',
            isCorrect: false,
            grammarFeedbackEs:
              'Para devoluciones o cambios comerciales usamos **exchange** (no *change*) y **within 30 days**.',
            npcFollowUpEn: 'Yes, exchanges are valid for 30 days with the receipt!',
            npcFollowUpEs: '¡Sí, los cambios son válidos por 30 días con el ticket!',
          },
        ],
      },
    ]
  ),
  makeScenario(
    'making-plans',
    'Making plans',
    'Hacer planes',
    'Estás organizando una salida de fin de semana con tu compañera Sofía.',
    'Sofía',
    'Compañera de curso',
    [
      {
        id: 'mp-1',
        turnIndex: 1,
        speakerName: 'Sofía',
        speakerRoleEs: 'Compañera de curso',
        npcLineEn: 'Hey! Are you free this Saturday afternoon?',
        npcLineEs: '¡Hola! ¿Estás libre este sábado por la tarde?',
        mode: 'choice',
        promptHintEs: 'Responde que estás libre después de las 3 p.m.:',
        choices: [
          {
            id: 'a',
            textEn: "I'm free after three o'clock. What did you have in mind?",
            isCorrect: true,
            grammarFeedbackEs:
              '**What did you have in mind?** es una expresión muy natural para preguntar qué plan está pensando la otra persona.',
            npcFollowUpEn: 'I was thinking of checking out the new outdoor food market!',
            npcFollowUpEs: '¡Estaba pensando en conocer el nuevo mercado gastronómico al aire libre!',
          },
          {
            id: 'b',
            textEn: 'I have free after the three. What you think?',
            isCorrect: false,
            grammarFeedbackEs:
              'Decimos **I am free** (no *I have free*), las horas no llevan *the* (*after three*) y las preguntas requieren auxiliar.',
            npcFollowUpEn: 'Cool! How about visiting the new outdoor food market?',
            npcFollowUpEs: '¡Genial! ¿Qué tal visitar el nuevo mercado gastronómico?',
          },
        ],
      },
      {
        id: 'mp-2',
        turnIndex: 2,
        speakerName: 'Sofía',
        speakerRoleEs: 'Compañera de curso',
        npcLineEn: 'How about visiting the new outdoor food market downtown?',
        npcLineEs: '¿Qué te parece ir al nuevo mercado gastronómico del centro?',
        mode: 'choice',
        promptHintEs: 'Acepta con entusiasmo y propón una hora de encuentro:',
        choices: [
          {
            id: 'a',
            textEn: "Sounds like a plan! Shall we meet at four?",
            isCorrect: true,
            grammarFeedbackEs:
              '**Sounds like a plan!** y **Shall we meet at [hora]?** son fórmulas ideales para acordar citas.',
            npcFollowUpEn: 'Four works great for me! Where should we meet?',
            npcFollowUpEs: '¡Las cuatro me viene genial! ¿Dónde nos encontramos?',
          },
          {
            id: 'b',
            textEn: 'Sounds good! We meet on four hours?',
            isCorrect: false,
            grammarFeedbackEs:
              'Las horas exactas llevan siempre la preposición **at** (**at four**), nunca *on*.',
            npcFollowUpEn: "Let's do four o'clock! Where should we meet?",
            npcFollowUpEs: '¡Hagamos a las cuatro! ¿Dónde nos vemos?',
          },
        ],
      },
      {
        id: 'mp-3',
        turnIndex: 3,
        speakerName: 'Sofía',
        speakerRoleEs: 'Compañera de curso',
        npcLineEn: 'Where should we meet up?',
        npcLineEs: '¿Dónde deberíamos encontrarnos?',
        mode: 'choice',
        promptHintEs: 'Propón encontrarse frente a la entrada principal:',
        choices: [
          {
            id: 'a',
            textEn: "Let's meet right outside the main entrance.",
            isCorrect: true,
            grammarFeedbackEs:
              '**Let\'s + verbo base** (*Let\'s meet*) propone un plan conjunto de forma natural.',
            npcFollowUpEn: 'Easy to find! What if it starts raining though?',
            npcFollowUpEs: '¡Fácil de encontrar! ¿Pero qué pasa si se larga a llover?',
          },
          {
            id: 'b',
            textEn: 'Let us to meet in front the entrance.',
            isCorrect: false,
            grammarFeedbackEs:
              'Después de **Let\'s** no va *to* (*Let\'s meet*), y *in front* siempre requiere **of** (*in front **of** the entrance*).',
            npcFollowUpEn: 'Outside the main entrance works! What if it rains?',
            npcFollowUpEs: '¡Afuera de la entrada principal sirve! ¿Y si llueve?',
          },
        ],
      },
      {
        id: 'mp-4',
        turnIndex: 4,
        speakerName: 'Sofía',
        speakerRoleEs: 'Compañera de curso',
        npcLineEn: 'What should we do if it rains?',
        npcLineEs: '¿Qué hacemos si llueve?',
        mode: 'choice',
        promptHintEs: 'Usa el primer condicional (If + presente, will + verbo):',
        choices: [
          {
            id: 'a',
            textEn: 'If it rains, we can head to the indoor art gallery nearby.',
            isCorrect: true,
            grammarFeedbackEs:
              'En el **First Conditional** (*If it rains...*) la cláusula con **if** va en presente simple, nunca con *will*.',
            npcFollowUpEn: 'Smart backup plan! Should we invite Daniel too?',
            npcFollowUpEs: '¡Buen plan alternativo! ¿Invitamos a Daniel también?',
          },
          {
            id: 'b',
            textEn: 'If it will rain, we go to the gallery.',
            isCorrect: false,
            grammarFeedbackEs:
              'Evita poner *will* dentro de la condición con *if*: decimos **If it rains**, no *If it will rain*.',
            npcFollowUpEn: 'Good backup plan! Should we invite Daniel too?',
            npcFollowUpEs: '¡Buen plan B! ¿Invitamos a Daniel también?',
          },
        ],
      },
      {
        id: 'mp-5',
        turnIndex: 5,
        speakerName: 'Sofía',
        speakerRoleEs: 'Compañera de curso',
        npcLineEn: 'Awesome, see you on Saturday at four!',
        npcLineEs: '¡Genial, nos vemos el sábado a las cuatro!',
        mode: 'write',
        promptHintEs: 'Escribe en inglés: "Nos vemos el sábado" (See you on Saturday):',
        choices: [],
        writeModelAnswerEn: 'See you on Saturday',
        expectedWriteAnswers: [
          'See you on Saturday',
          'See you Saturday',
          'See you then',
        ],
        writeTranslationEs: 'Nos vemos el sábado.',
        writeExplanationEs:
          'Con días de la semana usamos **on** (**See you on Saturday**; en inglés norteamericano oral también se acepta *See you Saturday*).',
        writeFollowUpEn: 'Have a great week until then!',
        writeFollowUpEs: '¡Que tengas una gran semana hasta entonces!',
      },
    ]
  ),
  makeScenario(
    'talking-with-friends',
    'Talking with friends',
    'Charlar con amigos',
    'Te encuentras con tu amigo Noah después del fin de semana para ponerse al día.',
    'Noah',
    'Amigo cercano',
    [
      {
        id: 'tf-1',
        turnIndex: 1,
        speakerName: 'Noah',
        speakerRoleEs: 'Amigo cercano',
        npcLineEn: 'Hey! Long time no see. How was your weekend?',
        npcLineEs: '¡Ey! Tanto tiempo sin verte. ¿Qué tal estuvo tu fin de semana?',
        mode: 'choice',
        promptHintEs: 'Cuenta cómo estuvo tu fin de semana usando pasado simple:',
        choices: [
          {
            id: 'a',
            textEn: 'It was super relaxing! I went hiking with my cousins.',
            isCorrect: true,
            grammarFeedbackEs:
              '¡Muy natural! **It was relaxing** (el fin de semana causó esa sensación) y **went hiking** (*go + -ing* para actividades al aire libre).',
            npcFollowUpEn: 'Oh nice! Where did you guys go hiking?',
            npcFollowUpEs: '¡Qué bueno! ¿Por dónde fueron a hacer senderismo?',
          },
          {
            id: 'b',
            textEn: 'It was very relaxed! I went to hike with my cousins.',
            isCorrect: false,
            grammarFeedbackEs:
              'Las cosas o planes son **relaxing** (*-ing*), mientras que las personas se sienten **relaxed** (*-ed*); además decimos **go hiking**.',
            npcFollowUpEn: 'Sounds fun! Was the trail crowded?',
            npcFollowUpEs: '¡Suena divertido! ¿Había mucha gente en el sendero?',
          },
        ],
      },
      {
        id: 'tf-2',
        turnIndex: 2,
        speakerName: 'Noah',
        speakerRoleEs: 'Amigo cercano',
        npcLineEn: 'Did you end up watching that thriller series I recommended?',
        npcLineEs: '¿Al final terminaste viendo esa serie de suspenso que te recomendé?',
        mode: 'choice',
        promptHintEs: 'Responde que viste tres episodios seguidos y te encantó:',
        choices: [
          {
            id: 'a',
            textEn: "Yes! I watched three episodes in a row—I couldn't stop.",
            isCorrect: true,
            grammarFeedbackEs:
              '**In a row** significa *seguidos / consecutivos*, muy útil al hablar de series o hábitos.',
            npcFollowUpEn: 'Haha, told you! That plot twist in episode three is wild.',
            npcFollowUpEs: '¡Jaja, te lo dije! Ese giro en el episodio tres es increíble.',
          },
          {
            id: 'b',
            textEn: 'Yes, I saw three episodes followed and could not stopping.',
            isCorrect: false,
            grammarFeedbackEs:
              'Para pantallas activas preferimos **watched**, *seguidos* se dice **in a row**, y tras *couldn\'t* va verbo base (**stop**).',
            npcFollowUpEn: 'Right? The cliffhangers make it impossible to pause!',
            npcFollowUpEs: '¿Verdad? ¡El suspenso hace imposible poner pausa!',
          },
        ],
      },
      {
        id: 'tf-3',
        turnIndex: 3,
        speakerName: 'Noah',
        speakerRoleEs: 'Amigo cercano',
        npcLineEn: 'No spoilers, I promise! Have you heard from Clara lately?',
        npcLineEs: '¡Sin spoilers, lo prometo! ¿Has sabido algo de Clara últimamente?',
        mode: 'choice',
        promptHintEs: 'Cuenta que ella acaba de empezar un trabajo nuevo:',
        choices: [
          {
            id: 'a',
            textEn: 'Yeah, she has just started a new job at a design studio!',
            isCorrect: true,
            grammarFeedbackEs:
              '**Has just + participio** (*has just started*) expresa una novedad reciente (*acaba de empezar*).',
            npcFollowUpEn: "No way, good for her! We should celebrate together soon.",
            npcFollowUpEs: '¡No me digas, qué bien por ella! Deberíamos festejar juntos pronto.',
          },
          {
            id: 'b',
            textEn: 'Yes, she just start a new work yesterday.',
            isCorrect: false,
            grammarFeedbackEs:
              '*Empleo/puesto* contable es **a new job** (nunca *a work*, que es incontable), y en pasado requiere **started**.',
            npcFollowUpEn: "That's awesome news for her!",
            npcFollowUpEs: '¡Qué gran noticia para ella!',
          },
        ],
      },
      {
        id: 'tf-4',
        turnIndex: 4,
        speakerName: 'Noah',
        speakerRoleEs: 'Amigo cercano',
        npcLineEn: "I'm starving! Do you feel like grabbing tacos tonight?",
        npcLineEs: '¡Me muero de hambre! ¿Te dan ganas de ir por unos tacos esta noche?',
        mode: 'write',
        promptHintEs: 'Escribe en inglés: "Cuenta conmigo" (Count me in):',
        choices: [],
        writeModelAnswerEn: 'Count me in',
        expectedWriteAnswers: ['Count me in', 'Count me in!', 'I am in', "I'm in"],
        writeTranslationEs: '¡Cuenta conmigo! / ¡Me sumo!',
        writeExplanationEs:
          '**Count me in!** o **I\'m in!** son las expresiones cotidianas más naturales entre amigos para sumarse a un plan.',
        writeFollowUpEn: "Sweet! I'll text Clara to see if she wants to join.",
        writeFollowUpEs: '¡Buenísimo! Le escribo a Clara para ver si se quiere sumar.',
      },
      {
        id: 'tf-5',
        turnIndex: 5,
        speakerName: 'Noah',
        speakerRoleEs: 'Amigo cercano',
        npcLineEn: "I'll pick you up around seven thirty. Does that work?",
        npcLineEs: 'Paso a buscarte tipo siete y media. ¿Te sirve?',
        mode: 'choice',
        promptHintEs: 'Confirma la hora y despídete:',
        choices: [
          {
            id: 'a',
            textEn: "Seven thirty works great. Thanks for the ride—see you tonight!",
            isCorrect: true,
            grammarFeedbackEs:
              '**Works great** confirma horarios con fluidez y **Thanks for the ride** agradece que te pasen a buscar en auto.',
            npcFollowUpEn: 'Anytime! Catch you at seven thirty.',
            npcFollowUpEs: '¡Cuando quieras! Nos vemos a las siete y media.',
          },
          {
            id: 'b',
            textEn: 'Yes, thanks for carry me in your car!',
            isCorrect: false,
            grammarFeedbackEs:
              '*Llevar a alguien en auto* no es *carry* (cargar en brazos), sino **give someone a ride / lift** o **pick someone up**.',
            npcFollowUpEn: 'See you tonight at seven thirty!',
            npcFollowUpEs: '¡Nos vemos esta noche a las siete y media!',
          },
        ],
      },
    ]
  ),
];

export function getConversationScenarioBySlug(
  slug: string | null | undefined
): ConversationScenario {
  return (
    CONVERSATION_SCENARIOS.find((s) => s.slug === slug) ??
    CONVERSATION_SCENARIOS[0]!
  );
}

export function getConversationTurnsForLevel(
  scenario: ConversationScenario,
  levelCode: GameLevelCode
): ConversationTurnRound[] {
  const tier = getLevelDifficultyTier(levelCode);
  if (tier === 'basico') return scenario.turnsByLevelGroup.basic;
  if (tier === 'intermedio') return scenario.turnsByLevelGroup.intermediate;
  return scenario.turnsByLevelGroup.advanced;
}
