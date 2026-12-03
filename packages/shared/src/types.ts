export const LEVEL_CODES = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type LevelCode = (typeof LEVEL_CODES)[number];

export const MVP_EXERCISE_TYPES = [
  'translate_write',
  'fill_blank',
  'word_order',
  'listen_choose',
  'dictation',
  'match_pairs',
] as const;

export const EXPANSION_EXERCISE_TYPES = [
  'reading_comprehension',
  'error_correction',
  'rephrase',
  'writing_prompt',
] as const;

export const EXERCISE_TYPES = [
  ...MVP_EXERCISE_TYPES,
  ...EXPANSION_EXERCISE_TYPES,
] as const;

export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const POS_TYPES = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'pronoun',
  'preposition',
  'conjunction',
  'interjection',
  'determiner',
  'phrase',
  'number',
] as const;

export type PosType = (typeof POS_TYPES)[number];

export const SHORT_POS_MAP: Record<string, PosType> = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  pron: 'pronoun',
  prep: 'preposition',
  conj: 'conjunction',
  interj: 'interjection',
  det: 'determiner',
  num: 'number',
  phrase: 'phrase',
};

export function normalizePosType(raw: string): PosType | null {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed in SHORT_POS_MAP) {
    return SHORT_POS_MAP[trimmed]!;
  }
  if ((POS_TYPES as readonly string[]).includes(trimmed)) {
    return trimmed as PosType;
  }
  return null;
}

// =============================================================================
// Content JSON Pipeline Types (/content/<level>/*.json)
// =============================================================================

export interface LevelJson {
  language: string;
  code: LevelCode;
  position?: number;
  title: string;
  description?: string;
  can_do: string[];
  passing_score: number;
}

export interface RawLevelJson {
  language: string;
  code: LevelCode;
  position?: number;
  title: string;
  description?: string;
  can_do: string[];
  passing_score?: number;
  pass_score?: number;
}

export interface UnitJson {
  slug: string;
  position: number;
  title: string;
  description: string;
}

export interface GrammarExampleJson {
  en: string;
  es: string;
}

export type RawGrammarExampleJson =
  | { en: string; es: string }
  | { target: string; native: string };

export function normalizeGrammarExample(
  raw: RawGrammarExampleJson | Record<string, unknown>
): GrammarExampleJson {
  const rec = raw as Record<string, unknown>;
  const en =
    typeof rec.en === 'string'
      ? rec.en
      : typeof rec.target === 'string'
        ? rec.target
        : '';
  const es =
    typeof rec.es === 'string'
      ? rec.es
      : typeof rec.native === 'string'
        ? rec.native
        : '';
  return { en, es };
}

export interface GrammarPointJson {
  slug: string;
  position?: number;
  title: string;
  explanation_md: string;
  examples: GrammarExampleJson[];
}

export interface VocabItemJson {
  lemma: string;
  translation: string;
  pos_type: PosType;
  example_en: string | null;
  example_es: string | null;
  frequency_rank: number | null;
  audio_asset_id: string | null;
}

/** Tuple format used in grouped vocab.json: [lemma, translation, pos, example_en, example_es] */
export type VocabTupleJson = [string, string, string, string, string];

export interface LessonJson {
  slug: string;
  unit_slug: string;
  position: number;
  title: string;
  intro_md: string;
  is_level_exam: boolean;
  /** Slugs referencing grammar_points.json */
  grammar: string[];
  /** Optional lemmas referencing vocab.json */
  vocab?: string[];
}

export interface TranslateWriteContent {
  direction: 'es-en' | 'en-es';
  source_text?: string;
}

export interface FillBlankContent {
  sentence: string;
  hint?: string | null;
  options?: string[];
}

export interface WordOrderContent {
  words: string[];
  translation?: string;
}

export interface ListenChooseContent {
  audio_text: string;
  options: string[];
  audio_asset_id?: string | null;
}

export interface DictationContent {
  audio_text: string;
  audio_asset_id?: string | null;
  hint?: string | null;
}

export type RawMatchPair = { en: string; es: string } | [string, string];

export function normalizeMatchPair(
  pair: RawMatchPair | unknown
): { en: string; es: string } | null {
  if (Array.isArray(pair) && pair.length >= 2) {
    const [en, es] = pair;
    if (typeof en === 'string' && typeof es === 'string') {
      return { en, es };
    }
    return null;
  }
  if (pair && typeof pair === 'object') {
    const rec = pair as Record<string, unknown>;
    if (typeof rec.en === 'string' && typeof rec.es === 'string') {
      return { en: rec.en, es: rec.es };
    }
  }
  return null;
}

export interface MatchPairsContent {
  pairs: RawMatchPair[];
}

export interface ReadingComprehensionContent {
  passage_md: string;
  questions: Array<{
    prompt: string;
    options: string[];
    answer: string;
  }>;
}

export interface ErrorCorrectionContent {
  incorrect_sentence: string;
  hint?: string | null;
}

export interface RephraseContent {
  original_sentence: string;
  keyword: string;
}

export interface WritingPromptContent {
  rubric_focus: string[];
  min_words: number;
  max_words: number;
  target_level: 'B1' | 'B2' | 'C1';
  sample_answer?: string;
}

export type ExerciseContent =
  | TranslateWriteContent
  | FillBlankContent
  | WordOrderContent
  | ListenChooseContent
  | DictationContent
  | MatchPairsContent
  | ReadingComprehensionContent
  | ErrorCorrectionContent
  | RephraseContent
  | WritingPromptContent
  | Record<string, unknown>;

export interface ExerciseJson {
  lesson_slug: string;
  position: number;
  type: ExerciseType;
  prompt: string;
  content: ExerciseContent;
  answer: string | null;
  accepted_answers: string[];
  explanation_md: string;
  /** Optional slug referencing grammar_points.json */
  grammar?: string | null;
  /** Optional lemma referencing vocab.json */
  vocab?: string | null;
}

// =============================================================================
// Database Row Interfaces (Supabase / PostgreSQL)
// =============================================================================

export interface LevelRow {
  id: string;
  language: string;
  code: LevelCode;
  title: string;
  can_do: string[];
  passing_score: number;
  created_at: string;
  updated_at: string;
}

export interface UnitRow {
  id: string;
  level_id: string;
  slug: string;
  position: number;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface LessonRow {
  id: string;
  unit_id: string;
  slug: string;
  position: number;
  title: string;
  intro_md: string;
  is_level_exam: boolean;
  created_at: string;
  updated_at: string;
}

export interface GrammarPointRow {
  id: string;
  level_id: string;
  slug: string;
  title: string;
  explanation_md: string;
  examples: GrammarExampleJson[];
  created_at: string;
  updated_at: string;
}

export interface VocabItemRow {
  id: string;
  level_id: string;
  lemma: string;
  translation: string;
  pos_type: PosType;
  example_en: string | null;
  example_es: string | null;
  frequency_rank: number | null;
  audio_asset_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExerciseRow {
  id: string;
  lesson_id: string;
  position: number;
  type: ExerciseType;
  prompt: string;
  content: ExerciseContent;
  answer: string | null;
  accepted_answers: string[];
  explanation_md: string;
  grammar_point_id: string | null;
  vocab_item_id: string | null;
  created_at: string;
  updated_at: string;
}

export type PreferredVoice = 'auto' | 'us' | 'uk';
export type SupportCategory =
  | 'cuenta'
  | 'lecciones'
  | 'fichas'
  | 'audio'
  | 'instalacion'
  | 'sugerencia'
  | 'otro';
export type SupportStatus = 'new' | 'read' | 'answered';
export type EntitlementCode = 'beta_access' | 'premium';

export interface UserProfileRow {
  user_id: string;
  current_level_code: LevelCode;
  streak_count: number;
  longest_streak: number;
  display_name: string | null;
  avatar_key: string | null;
  last_activity_date: string | null;
  expo_push_token: string | null;
  push_subscription: Record<string, unknown> | null;
  reminder_enabled: boolean;
  reminder_hour: number;
  preferred_voice: PreferredVoice;
  new_cards_per_day: number;
  max_reviews_per_day: number;
  day_starts_at: number;
  autoplay_audio: boolean;
  show_example_front: boolean;
  reverse_cards_enabled: boolean;
  mix_new_with_reviews: boolean;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface SupportMessageRow {
  id: number;
  user_id: string | null;
  email: string | null;
  category: SupportCategory;
  message: string;
  status: SupportStatus;
  created_at: string;
}

export interface UserEntitlementRow {
  user_id: string;
  entitlement: EntitlementCode;
  expires_at: string | null;
  source: string;
  created_at: string;
}

export interface UserLessonProgressRow {
  user_id: string;
  lesson_id: string;
  status: 'unlocked' | 'completed';
  score: number | null;
  completed_at: string | null;
  updated_at: string;
}

export interface UserVocabSrsRow {
  user_id: string;
  vocab_item_id: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_at: string;
  updated_at: string;
}

export interface AiWritingFeedback {
  score: number;
  corrected_text: string;
  grammar_errors: Array<{
    original: string;
    correction: string;
    explanation_es: string;
  }>;
  vocabulary_suggestions: Array<{
    original: string;
    suggestion: string;
    reason_es: string;
  }>;
  general_feedback_es: string;
}

export interface UserWritingSubmissionRow {
  id: string;
  user_id: string;
  lesson_id: string;
  user_text: string;
  ai_feedback: AiWritingFeedback;
  score: number;
  created_at: string;
}
