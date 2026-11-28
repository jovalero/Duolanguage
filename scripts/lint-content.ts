import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXERCISE_TYPES,
  LEVEL_CODES,
  POS_TYPES,
  normalizeAnswer,
  type ExerciseJson,
  type ExerciseType,
  type GrammarPointJson,
  type LessonJson,
  type LevelCode,
  type LevelJson,
  type PosType,
  type UnitJson,
  type VocabItemJson,
} from '../packages/shared/src/index.js';

export interface LoadedLevelContent {
  dirName: string;
  level: LevelJson;
  units: UnitJson[];
  grammarPoints: GrammarPointJson[];
  vocabItems: VocabItemJson[];
  lessons: LessonJson[];
  exercises: ExerciseJson[];
  exerciseFiles: string[];
}

export interface LintIssue {
  severity: 'error' | 'warning';
  file: string;
  path: string;
  message: string;
}

export interface LintResult {
  ok: boolean;
  levels: LoadedLevelContent[];
  errors: LintIssue[];
  warnings: LintIssue[];
}

const TYPOGRAPHIC_APOSTROPHE_REGEX = /[\u2018\u2019\u02BC]/;
const VALID_LEVELS = new Set<string>(LEVEL_CODES);
const VALID_POS = new Set<string>(POS_TYPES);
const VALID_EXERCISE_TYPES = new Set<string>(EXERCISE_TYPES);

/**
 * Recursively scans any parsed JSON value to guarantee all apostrophes are straight (').
 */
function checkStraightApostrophes(
  value: unknown,
  fileRelPath: string,
  jsonPath: string,
  errors: LintIssue[]
): void {
  if (typeof value === 'string') {
    if (TYPOGRAPHIC_APOSTROPHE_REGEX.test(value)) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: jsonPath,
        message: `Contains typographic apostrophe (’ or ‘). Use straight apostrophe (') instead: "${value.slice(0, 80)}"`,
      });
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      checkStraightApostrophes(item, fileRelPath, `${jsonPath}[${index}]`, errors);
    });
    return;
  }

  if (value !== null && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      checkStraightApostrophes(
        nested,
        fileRelPath,
        jsonPath ? `${jsonPath}.${key}` : key,
        errors
      );
    }
  }
}

function readJsonFile<T>(
  absPath: string,
  repoRoot: string,
  errors: LintIssue[]
): T | null {
  const relPath = path.relative(repoRoot, absPath).replace(/\\/g, '/');
  if (!fs.existsSync(absPath)) {
    errors.push({
      severity: 'error',
      file: relPath,
      path: '$',
      message: 'Required JSON file does not exist.',
    });
    return null;
  }

  try {
    const raw = fs.readFileSync(absPath, 'utf8');
    const parsed = JSON.parse(raw) as T;
    checkStraightApostrophes(parsed, relPath, '$', errors);
    return parsed;
  } catch (err) {
    errors.push({
      severity: 'error',
      file: relPath,
      path: '$',
      message: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`,
    });
    return null;
  }
}

function tokenizeForWordOrder(text: string): string[] {
  return normalizeAnswer(text)
    .replace(/[.,!?;:]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .sort();
}

export function lintContentDirectory(
  contentRoot: string,
  filterLevel?: string
): LintResult {
  const repoRoot = path.resolve(contentRoot, '..');
  const errors: LintIssue[] = [];
  const warnings: LintIssue[] = [];
  const levels: LoadedLevelContent[] = [];

  if (!fs.existsSync(contentRoot)) {
    errors.push({
      severity: 'error',
      file: 'content',
      path: '$',
      message: `Content directory not found at ${contentRoot}`,
    });
    return { ok: false, levels, errors, warnings };
  }

  const levelDirs = fs
    .readdirSync(contentRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) =>
      filterLevel ? name.toLowerCase() === filterLevel.toLowerCase() : true
    )
    .sort();

  if (levelDirs.length === 0) {
    warnings.push({
      severity: 'warning',
      file: 'content',
      path: '$',
      message: filterLevel
        ? `No content folder found matching "${filterLevel}".`
        : 'No level folders (a1..c1) found inside /content yet.',
    });
    return { ok: true, levels, errors, warnings };
  }

  const globalUnitSlugs = new Set<string>();
  const globalLessonSlugs = new Set<string>();
  const globalGrammarSlugs = new Set<string>();

  for (const dirName of levelDirs) {
    const levelDir = path.join(contentRoot, dirName);
    const expectedCode = dirName.toUpperCase() as LevelCode;

    const level = readJsonFile<LevelJson>(
      path.join(levelDir, 'level.json'),
      repoRoot,
      errors
    );
    const units = readJsonFile<UnitJson[]>(
      path.join(levelDir, 'units.json'),
      repoRoot,
      errors
    );
    const grammarPoints = readJsonFile<GrammarPointJson[]>(
      path.join(levelDir, 'grammar_points.json'),
      repoRoot,
      errors
    );
    const vocabItems = readJsonFile<VocabItemJson[]>(
      path.join(levelDir, 'vocab.json'),
      repoRoot,
      errors
    );
    const lessons = readJsonFile<LessonJson[]>(
      path.join(levelDir, 'lessons.json'),
      repoRoot,
      errors
    );

    const exerciseFiles = fs
      .readdirSync(levelDir)
      .filter((f) => /^exercises_u\d+\.json$/i.test(f))
      .sort((a, b) => {
        const numA = Number(a.match(/\d+/)?.[0] ?? 0);
        const numB = Number(b.match(/\d+/)?.[0] ?? 0);
        return numA - numB;
      });

    const exercises: ExerciseJson[] = [];
    for (const exFile of exerciseFiles) {
      const parsedEx = readJsonFile<ExerciseJson[]>(
        path.join(levelDir, exFile),
        repoRoot,
        errors
      );
      if (Array.isArray(parsedEx)) {
        validateExercisesFile(
          parsedEx,
          `content/${dirName}/${exFile}`,
          errors
        );
        exercises.push(...parsedEx);
      } else if (parsedEx !== null) {
        errors.push({
          severity: 'error',
          file: `content/${dirName}/${exFile}`,
          path: '$',
          message: 'Exercise file root must be a JSON array.',
        });
      }
    }

    if (!level || !units || !grammarPoints || !vocabItems || !lessons) {
      continue;
    }

    // 1. Validate level.json
    const levelRel = `content/${dirName}/level.json`;
    if (!VALID_LEVELS.has(level.code) || level.code !== expectedCode) {
      errors.push({
        severity: 'error',
        file: levelRel,
        path: '$.code',
        message: `Expected level code "${expectedCode}", got "${String(level.code)}".`,
      });
    }
    if (!level.language || typeof level.language !== 'string') {
      errors.push({
        severity: 'error',
        file: levelRel,
        path: '$.language',
        message: 'level.language must be a non-empty string (e.g. "en").',
      });
    }
    if (
      typeof level.passing_score !== 'number' ||
      level.passing_score < 0 ||
      level.passing_score > 100
    ) {
      errors.push({
        severity: 'error',
        file: levelRel,
        path: '$.passing_score',
        message: 'level.passing_score must be an integer between 0 and 100.',
      });
    }

    // 2. Validate units.json
    const unitsRel = `content/${dirName}/units.json`;
    const unitSlugs = new Set<string>();
    const unitPositions = new Set<number>();
    units.forEach((unit, idx) => {
      if (!unit.slug) {
        errors.push({
          severity: 'error',
          file: unitsRel,
          path: `$[${idx}].slug`,
          message: 'Unit slug cannot be empty.',
        });
      } else {
        if (unitSlugs.has(unit.slug) || globalUnitSlugs.has(unit.slug)) {
          errors.push({
            severity: 'error',
            file: unitsRel,
            path: `$[${idx}].slug`,
            message: `Duplicate unit slug "${unit.slug}".`,
          });
        }
        unitSlugs.add(unit.slug);
        globalUnitSlugs.add(unit.slug);
      }

      if (unitPositions.has(unit.position)) {
        errors.push({
          severity: 'error',
          file: unitsRel,
          path: `$[${idx}].position`,
          message: `Duplicate unit position ${unit.position} in level ${level.code}.`,
        });
      }
      unitPositions.add(unit.position);
    });

    // 3. Validate grammar_points.json
    const grammarRel = `content/${dirName}/grammar_points.json`;
    const grammarSlugs = new Set<string>();
    grammarPoints.forEach((gp, idx) => {
      if (!gp.slug) {
        errors.push({
          severity: 'error',
          file: grammarRel,
          path: `$[${idx}].slug`,
          message: 'Grammar point slug cannot be empty.',
        });
      } else {
        if (grammarSlugs.has(gp.slug) || globalGrammarSlugs.has(gp.slug)) {
          errors.push({
            severity: 'error',
            file: grammarRel,
            path: `$[${idx}].slug`,
            message: `Duplicate grammar_point slug "${gp.slug}".`,
          });
        }
        grammarSlugs.add(gp.slug);
        globalGrammarSlugs.add(gp.slug);
      }
      if (!Array.isArray(gp.examples) || gp.examples.length === 0) {
        errors.push({
          severity: 'error',
          file: grammarRel,
          path: `$[${idx}].examples`,
          message: `Grammar point "${gp.slug}" must include at least 1 example.`,
        });
      }
    });

    // 4. Validate vocab.json (no duplicate lemmas, valid pos_type, complete examples)
    const vocabRel = `content/${dirName}/vocab.json`;
    const vocabLemmasExact = new Set<string>();
    const vocabLemmasNormalized = new Set<string>();

    vocabItems.forEach((item, idx) => {
      const trimmedLemma = item.lemma?.trim() ?? '';
      const lowerLemma = trimmedLemma.toLowerCase();

      if (!trimmedLemma) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$[${idx}].lemma`,
          message: 'Vocab lemma cannot be empty.',
        });
      } else {
        if (vocabLemmasNormalized.has(lowerLemma)) {
          errors.push({
            severity: 'error',
            file: vocabRel,
            path: `$[${idx}].lemma`,
            message: `Duplicate vocab lemma "${item.lemma}" in ${vocabRel}.`,
          });
        }
        vocabLemmasExact.add(item.lemma);
        vocabLemmasNormalized.add(lowerLemma);
      }

      if (!VALID_POS.has(item.pos_type as PosType)) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$[${idx}].pos_type`,
          message: `Invalid pos_type "${String(item.pos_type)}" for lemma "${item.lemma}".`,
        });
      }

      if (!item.example_en?.trim() || !item.example_es?.trim()) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$[${idx}]`,
          message: `Vocab lemma "${item.lemma}" is missing example_en or example_es.`,
        });
      }
    });

    // 5. Validate lessons.json (unit_slug, grammar[], vocab[])
    const lessonsRel = `content/${dirName}/lessons.json`;
    const lessonSlugs = new Set<string>();
    const examLessonSlugs = new Set<string>();
    const unitLessonPos = new Set<string>();

    lessons.forEach((lesson, idx) => {
      if (!lesson.slug) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].slug`,
          message: 'Lesson slug cannot be empty.',
        });
      } else {
        if (lessonSlugs.has(lesson.slug) || globalLessonSlugs.has(lesson.slug)) {
          errors.push({
            severity: 'error',
            file: lessonsRel,
            path: `$[${idx}].slug`,
            message: `Duplicate lesson slug "${lesson.slug}".`,
          });
        }
        lessonSlugs.add(lesson.slug);
        globalLessonSlugs.add(lesson.slug);
        if (lesson.is_level_exam) {
          examLessonSlugs.add(lesson.slug);
        }
      }

      if (!unitSlugs.has(lesson.unit_slug)) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].unit_slug`,
          message: `Lesson "${lesson.slug}" references unknown unit_slug "${lesson.unit_slug}".`,
        });
      }

      const posKey = `${lesson.unit_slug}:${lesson.position}`;
      if (unitLessonPos.has(posKey)) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].position`,
          message: `Duplicate lesson position ${lesson.position} inside unit "${lesson.unit_slug}".`,
        });
      }
      unitLessonPos.add(posKey);

      if (!Array.isArray(lesson.grammar)) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].grammar`,
          message: `Lesson "${lesson.slug}" must define a grammar[] array.`,
        });
      } else {
        lesson.grammar.forEach((gSlug, gIdx) => {
          if (!grammarSlugs.has(gSlug)) {
            errors.push({
              severity: 'error',
              file: lessonsRel,
              path: `$[${idx}].grammar[${gIdx}]`,
              message: `Lesson "${lesson.slug}" references unknown grammar slug "${gSlug}".`,
            });
          }
        });
      }

      if (Array.isArray(lesson.vocab)) {
        lesson.vocab.forEach((vLemma, vIdx) => {
          if (!vocabLemmasExact.has(vLemma)) {
            errors.push({
              severity: 'error',
              file: lessonsRel,
              path: `$[${idx}].vocab[${vIdx}]`,
              message: `Lesson "${lesson.slug}" references unknown vocab lemma "${vLemma}".`,
            });
          }
        });
      }
    });

    // 6. Cross-reference exercises against lessons, grammar_points, and vocab
    const lessonExercisePos = new Set<string>();
    const exerciseCountByLesson = new Map<string, number>();

    exercises.forEach((ex, idx) => {
      const exContext = `content/${dirName}/exercises[${idx}] (${ex.lesson_slug}#${ex.position})`;

      if (!lessonSlugs.has(ex.lesson_slug)) {
        errors.push({
          severity: 'error',
          file: exContext,
          path: '$.lesson_slug',
          message: `Exercise references unknown lesson_slug "${ex.lesson_slug}".`,
        });
      } else if (examLessonSlugs.has(ex.lesson_slug)) {
        errors.push({
          severity: 'error',
          file: exContext,
          path: '$.lesson_slug',
          message: `Exam lesson "${ex.lesson_slug}" (is_level_exam: true) uses RPC get_level_exam dynamically and should not have static exercises.`,
        });
      } else {
        exerciseCountByLesson.set(
          ex.lesson_slug,
          (exerciseCountByLesson.get(ex.lesson_slug) ?? 0) + 1
        );
      }

      const key = `${ex.lesson_slug}:${ex.position}`;
      if (lessonExercisePos.has(key)) {
        errors.push({
          severity: 'error',
          file: exContext,
          path: '$.position',
          message: `Duplicate exercise position ${ex.position} in lesson "${ex.lesson_slug}".`,
        });
      }
      lessonExercisePos.add(key);

      if (ex.grammar && !grammarSlugs.has(ex.grammar)) {
        errors.push({
          severity: 'error',
          file: exContext,
          path: '$.grammar',
          message: `Exercise references unknown grammar slug "${ex.grammar}".`,
        });
      }

      if (ex.vocab && !vocabLemmasExact.has(ex.vocab)) {
        errors.push({
          severity: 'error',
          file: exContext,
          path: '$.vocab',
          message: `Exercise references unknown vocab lemma "${ex.vocab}".`,
        });
      }
    });

    // Verify every non-exam lesson has exercises
    for (const lesson of lessons) {
      if (!lesson.is_level_exam) {
        const count = exerciseCountByLesson.get(lesson.slug) ?? 0;
        if (count === 0) {
          errors.push({
            severity: 'error',
            file: lessonsRel,
            path: `lesson:${lesson.slug}`,
            message: `Non-exam lesson "${lesson.slug}" has 0 exercises across exercises_u*.json.`,
          });
        }
      }
    }

    levels.push({
      dirName,
      level,
      units,
      grammarPoints,
      vocabItems,
      lessons,
      exercises,
      exerciseFiles,
    });
  }

  return {
    ok: errors.length === 0,
    levels,
    errors,
    warnings,
  };
}

function validateExercisesFile(
  exercises: ExerciseJson[],
  fileRelPath: string,
  errors: LintIssue[]
): void {
  exercises.forEach((ex, idx) => {
    const base = `$[${idx}]`;
    if (!VALID_EXERCISE_TYPES.has(ex.type as ExerciseType)) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.type`,
        message: `Invalid exercise type "${String(ex.type)}".`,
      });
      return;
    }

    if (!ex.prompt || typeof ex.prompt !== 'string') {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.prompt`,
        message: 'Exercise prompt must be a non-empty string.',
      });
    }

    if (!ex.explanation_md || typeof ex.explanation_md !== 'string') {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.explanation_md`,
        message: 'Exercise explanation_md must be a non-empty string.',
      });
    }

    if (!Array.isArray(ex.accepted_answers)) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.accepted_answers`,
        message: 'accepted_answers must be an array of strings.',
      });
    }

    const content = ex.content as Record<string, unknown>;
    if (!content || typeof content !== 'object') {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.content`,
        message: 'content must be a JSON object.',
      });
      return;
    }

    if (
      ex.type === 'match_pairs' ||
      ex.type === 'reading_comprehension' ||
      ex.type === 'writing_prompt'
    ) {
      if (ex.answer !== null) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.answer`,
          message: `${ex.type} exercises must have answer: null.`,
        });
      }
    } else {
      if (typeof ex.answer !== 'string' || ex.answer.trim().length === 0) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.answer`,
          message: `${ex.type} exercise must have a non-empty string answer.`,
        });
      }
    }

    if (ex.type === 'match_pairs') {
      if (!Array.isArray(content.pairs) || content.pairs.length < 2) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.pairs`,
          message: 'match_pairs must include at least 2 pairs.',
        });
      }
    }

    if (ex.type === 'reading_comprehension') {
      if (typeof content.passage_md !== 'string' || !content.passage_md.trim()) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.passage_md`,
          message: 'reading_comprehension requires non-empty content.passage_md.',
        });
      }
      if (!Array.isArray(content.questions) || content.questions.length < 2) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.questions`,
          message: 'reading_comprehension requires at least 2 sub-questions.',
        });
      } else {
        content.questions.forEach((q: unknown, qIdx: number) => {
          const qObj = q as {
            prompt?: unknown;
            options?: unknown;
            answer?: unknown;
          };
          if (
            !qObj ||
            typeof qObj.prompt !== 'string' ||
            !Array.isArray(qObj.options) ||
            qObj.options.length < 2 ||
            typeof qObj.answer !== 'string'
          ) {
            errors.push({
              severity: 'error',
              file: fileRelPath,
              path: `${base}.content.questions[${qIdx}]`,
              message:
                'Each reading_comprehension question requires prompt, options (>=2), and answer.',
            });
          } else {
            const normOpts = qObj.options.map((o) => normalizeAnswer(String(o)));
            if (!normOpts.includes(normalizeAnswer(qObj.answer))) {
              errors.push({
                severity: 'error',
                file: fileRelPath,
                path: `${base}.content.questions[${qIdx}].answer`,
                message: `Sub-question answer "${qObj.answer}" must match one of its options.`,
              });
            }
          }
        });
      }
    }

    if (ex.type === 'error_correction') {
      if (
        typeof content.incorrect_sentence !== 'string' ||
        !content.incorrect_sentence.trim()
      ) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.incorrect_sentence`,
          message:
            'error_correction requires non-empty content.incorrect_sentence.',
        });
      }
    }

    if (ex.type === 'rephrase') {
      if (
        typeof content.original_sentence !== 'string' ||
        !content.original_sentence.trim() ||
        typeof content.keyword !== 'string' ||
        !content.keyword.trim()
      ) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content`,
          message:
            'rephrase requires non-empty content.original_sentence and content.keyword.',
        });
      } else if (
        typeof ex.answer === 'string' &&
        !ex.answer.toLowerCase().includes(content.keyword.trim().toLowerCase())
      ) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.answer`,
          message: `rephrase answer "${ex.answer}" must contain keyword "${content.keyword}".`,
        });
      }
    }

    if (ex.type === 'writing_prompt') {
      if (
        !Array.isArray(content.rubric_focus) ||
        content.rubric_focus.length === 0 ||
        typeof content.min_words !== 'number' ||
        typeof content.max_words !== 'number' ||
        content.min_words <= 0 ||
        content.max_words < content.min_words ||
        !['B1', 'B2', 'C1'].includes(String(content.target_level))
      ) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content`,
          message:
            'writing_prompt requires rubric_focus[], min_words, max_words, and target_level (B1|B2|C1).',
        });
      }
    }

    if (ex.type === 'fill_blank') {
      if (typeof content.sentence !== 'string' || !content.sentence.includes('___')) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.sentence`,
          message: 'fill_blank content.sentence must include "___" placeholder.',
        });
      }
      if (Array.isArray(content.options) && typeof ex.answer === 'string') {
        const normalizedOpts = content.options.map((o) => normalizeAnswer(String(o)));
        if (!normalizedOpts.includes(normalizeAnswer(ex.answer))) {
          errors.push({
            severity: 'error',
            file: fileRelPath,
            path: `${base}.content.options`,
            message: `fill_blank answer "${ex.answer}" is missing from content.options.`,
          });
        }
      }
    }

    if (ex.type === 'listen_choose') {
      if (typeof content.audio_text !== 'string' || !content.audio_text.trim()) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.audio_text`,
          message: 'listen_choose requires non-empty content.audio_text.',
        });
      }
      if (!Array.isArray(content.options) || content.options.length < 2) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.options`,
          message: 'listen_choose requires at least 2 options.',
        });
      } else if (typeof ex.answer === 'string') {
        const normalizedOpts = content.options.map((o) => normalizeAnswer(String(o)));
        if (!normalizedOpts.includes(normalizeAnswer(ex.answer))) {
          errors.push({
            severity: 'error',
            file: fileRelPath,
            path: `${base}.content.options`,
            message: `listen_choose answer "${ex.answer}" is missing from content.options.`,
          });
        }
      }
    }

    if (ex.type === 'dictation') {
      if (typeof content.audio_text !== 'string' || !content.audio_text.trim()) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.audio_text`,
          message: 'dictation requires non-empty content.audio_text.',
        });
      }
    }

    if (ex.type === 'word_order') {
      if (!Array.isArray(content.words) || content.words.length < 2) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.words`,
          message: 'word_order requires content.words array with at least 2 tokens.',
        });
      } else if (typeof ex.answer === 'string') {
        const wordTokens = tokenizeForWordOrder(content.words.join(' '));
        const answerTokens = tokenizeForWordOrder(ex.answer);
        if (wordTokens.join('|') !== answerTokens.join('|')) {
          errors.push({
            severity: 'error',
            file: fileRelPath,
            path: `${base}.content.words`,
            message: `word_order tokens [${content.words.join(', ')}] do not match answer "${ex.answer}".`,
          });
        }
      }
    }
  });
}

export function formatLintReport(result: LintResult): string {
  const lines: string[] = [];

  for (const lvl of result.levels) {
    lines.push(
      `[OK] Level ${lvl.level.code} (${lvl.dirName}): ${lvl.units.length} units, ${lvl.lessons.length} lessons, ${lvl.grammarPoints.length} grammar points, ${lvl.vocabItems.length} vocab items, ${lvl.exercises.length} exercises (${lvl.exerciseFiles.length} file(s))`
    );
  }

  for (const warning of result.warnings) {
    lines.push(`[WARN] ${warning.file} (${warning.path}): ${warning.message}`);
  }

  for (const error of result.errors) {
    lines.push(`[ERROR] ${error.file} (${error.path}): ${error.message}`);
  }

  return lines.join('\n');
}

// CLI entrypoint
const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const args = process.argv.slice(2);
  const levelFlagIdx = args.indexOf('--level');
  const filterLevel =
    levelFlagIdx !== -1 ? args[levelFlagIdx + 1] : undefined;

  const contentDir = path.resolve(path.dirname(currentFile), '..', 'content');
  const result = lintContentDirectory(contentDir, filterLevel);
  console.log(formatLintReport(result));

  if (!result.ok) {
    console.error(`\nContent lint failed with ${result.errors.length} error(s).`);
    process.exit(1);
  }
  console.log('\nContent lint passed with 0 errors.');
}
