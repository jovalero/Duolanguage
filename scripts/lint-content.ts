import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXERCISE_TYPES,
  LEVEL_CODES,
  normalizeAnswer,
  normalizeGrammarExample,
  normalizeMatchPair,
  normalizePosType,
  type ExerciseJson,
  type ExerciseType,
  type GrammarExampleJson,
  type GrammarPointJson,
  type LessonJson,
  type LevelCode,
  type LevelJson,
  type RawLevelJson,
  type UnitJson,
  type VocabItemJson,
} from '../packages/shared/src/index.js';

export interface LoadedLevelContent {
  dirName: string;
  level: LevelJson;
  units: UnitJson[];
  grammarPoints: GrammarPointJson[];
  vocabItems: VocabItemJson[];
  lessonVocabPairs: Array<{ lesson_slug: string; vocab: string }>;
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

function parseVocabData(
  rawVocab: unknown,
  vocabRel: string,
  errors: LintIssue[]
): {
  vocabItems: VocabItemJson[];
  lessonVocabPairs: Array<{ lesson_slug: string; vocab: string }>;
} {
  const vocabItems: VocabItemJson[] = [];
  const lessonVocabPairs: Array<{ lesson_slug: string; vocab: string }> = [];

  if (Array.isArray(rawVocab)) {
    rawVocab.forEach((entry, idx) => {
      const rec = entry as Record<string, unknown>;
      const rawPos = typeof rec.pos_type === 'string' ? rec.pos_type : '';
      const pos = normalizePosType(rawPos);
      if (!pos) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$[${idx}].pos_type`,
          message: `Invalid pos_type "${String(rec.pos_type)}" for lemma "${String(rec.lemma)}".`,
        });
      }
      vocabItems.push({
        lemma: typeof rec.lemma === 'string' ? rec.lemma : '',
        translation: typeof rec.translation === 'string' ? rec.translation : '',
        pos_type: pos ?? 'noun',
        example_en: typeof rec.example_en === 'string' ? rec.example_en : null,
        example_es: typeof rec.example_es === 'string' ? rec.example_es : null,
        frequency_rank:
          typeof rec.frequency_rank === 'number' ? rec.frequency_rank : null,
        audio_asset_id:
          typeof rec.audio_asset_id === 'string' ? rec.audio_asset_id : null,
      });
    });
    return { vocabItems, lessonVocabPairs };
  }

  if (rawVocab && typeof rawVocab === 'object') {
    for (const [lessonKey, list] of Object.entries(
      rawVocab as Record<string, unknown>
    )) {
      if (lessonKey.startsWith('_')) continue;
      if (!Array.isArray(list)) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$.${lessonKey}`,
          message: `Expected array of vocab tuples for lesson "${lessonKey}".`,
        });
        continue;
      }

      list.forEach((tuple, idx) => {
        if (!Array.isArray(tuple) || tuple.length < 5) {
          errors.push({
            severity: 'error',
            file: vocabRel,
            path: `$.${lessonKey}[${idx}]`,
            message:
              'Expected 5-element vocab tuple: [lemma, translation, pos, example_en, example_es].',
          });
          return;
        }
        const [lemma, translation, rawPos, exampleEn, exampleEs] = tuple as [
          unknown,
          unknown,
          unknown,
          unknown,
          unknown,
        ];
        const pos =
          typeof rawPos === 'string' ? normalizePosType(rawPos) : null;
        if (!pos) {
          errors.push({
            severity: 'error',
            file: vocabRel,
            path: `$.${lessonKey}[${idx}][2]`,
            message: `Invalid part_of_speech "${String(rawPos)}" for lemma "${String(lemma)}".`,
          });
        }
        const lemmaStr = typeof lemma === 'string' ? lemma : '';
        vocabItems.push({
          lemma: lemmaStr,
          translation: typeof translation === 'string' ? translation : '',
          pos_type: pos ?? 'noun',
          example_en: typeof exampleEn === 'string' ? exampleEn : null,
          example_es: typeof exampleEs === 'string' ? exampleEs : null,
          frequency_rank: null,
          audio_asset_id: null,
        });
        if (lemmaStr) {
          lessonVocabPairs.push({ lesson_slug: lessonKey, vocab: lemmaStr });
        }
      });
    }
    return { vocabItems, lessonVocabPairs };
  }

  errors.push({
    severity: 'error',
    file: vocabRel,
    path: '$',
    message: 'vocab.json must be either an array or a lesson-keyed object.',
  });
  return { vocabItems, lessonVocabPairs };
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

    const rawLevel = readJsonFile<RawLevelJson>(
      path.join(levelDir, 'level.json'),
      repoRoot,
      errors
    );
    const units = readJsonFile<UnitJson[]>(
      path.join(levelDir, 'units.json'),
      repoRoot,
      errors
    );
    const rawGrammarPoints = readJsonFile<Array<Record<string, unknown>>>(
      path.join(levelDir, 'grammar_points.json'),
      repoRoot,
      errors
    );
    const rawVocab = readJsonFile<unknown>(
      path.join(levelDir, 'vocab.json'),
      repoRoot,
      errors
    );
    const rawLessons = readJsonFile<Array<Record<string, unknown>>>(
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
      const parsedEx = readJsonFile<Array<Record<string, unknown>>>(
        path.join(levelDir, exFile),
        repoRoot,
        errors
      );
      if (Array.isArray(parsedEx)) {
        const normalizedExs = normalizeAndValidateExercisesFile(
          parsedEx,
          `content/${dirName}/${exFile}`,
          errors
        );
        exercises.push(...normalizedExs);
      } else if (parsedEx !== null) {
        errors.push({
          severity: 'error',
          file: `content/${dirName}/${exFile}`,
          path: '$',
          message: 'Exercise file root must be a JSON array.',
        });
      }
    }

    if (
      !rawLevel ||
      !units ||
      !rawGrammarPoints ||
      rawVocab === null ||
      !rawLessons
    ) {
      continue;
    }

    // 1. Normalize & validate level.json
    const levelRel = `content/${dirName}/level.json`;
    const resolvedPassingScore =
      rawLevel.passing_score ?? rawLevel.pass_score ?? NaN;
    const level: LevelJson = {
      language: rawLevel.language,
      code: rawLevel.code,
      position: rawLevel.position,
      title: rawLevel.title,
      description: rawLevel.description,
      can_do: rawLevel.can_do,
      passing_score: resolvedPassingScore,
    };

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
      Number.isNaN(level.passing_score) ||
      level.passing_score < 0 ||
      level.passing_score > 100
    ) {
      errors.push({
        severity: 'error',
        file: levelRel,
        path: '$.passing_score',
        message:
          'level.passing_score (or pass_score) must be an integer between 0 and 100.',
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

    // 3. Normalize & validate grammar_points.json
    const grammarRel = `content/${dirName}/grammar_points.json`;
    const grammarSlugs = new Set<string>();
    const grammarPoints: GrammarPointJson[] = rawGrammarPoints.map((gp, idx) => {
      const slug = typeof gp.slug === 'string' ? gp.slug : '';
      if (!slug) {
        errors.push({
          severity: 'error',
          file: grammarRel,
          path: `$[${idx}].slug`,
          message: 'Grammar point slug cannot be empty.',
        });
      } else {
        if (grammarSlugs.has(slug) || globalGrammarSlugs.has(slug)) {
          errors.push({
            severity: 'error',
            file: grammarRel,
            path: `$[${idx}].slug`,
            message: `Duplicate grammar_point slug "${slug}".`,
          });
        }
        grammarSlugs.add(slug);
        globalGrammarSlugs.add(slug);
      }

      const rawExamples = Array.isArray(gp.examples) ? gp.examples : [];
      if (rawExamples.length === 0) {
        errors.push({
          severity: 'error',
          file: grammarRel,
          path: `$[${idx}].examples`,
          message: `Grammar point "${slug}" must include at least 1 example.`,
        });
      }
      const examples: GrammarExampleJson[] = rawExamples.map(
        (rawEx: unknown, exIdx: number) => {
          const norm = normalizeGrammarExample(
            (rawEx && typeof rawEx === 'object'
              ? rawEx
              : {}) as Record<string, unknown>
          );
          if (!norm.en.trim() || !norm.es.trim()) {
            errors.push({
              severity: 'error',
              file: grammarRel,
              path: `$[${idx}].examples[${exIdx}]`,
              message: `Grammar point "${slug}" example must provide non-empty en/es (or target/native).`,
            });
          }
          return norm;
        }
      );

      return {
        slug,
        position: typeof gp.position === 'number' ? gp.position : idx + 1,
        title: typeof gp.title === 'string' ? gp.title : '',
        explanation_md:
          typeof gp.explanation_md === 'string' ? gp.explanation_md : '',
        examples,
      };
    });

    // 4. Parse & validate vocab.json (supports lesson-grouped tuples or flat array)
    const vocabRel = `content/${dirName}/vocab.json`;
    const { vocabItems, lessonVocabPairs } = parseVocabData(
      rawVocab,
      vocabRel,
      errors
    );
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

      if (!item.example_en?.trim() || !item.example_es?.trim()) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$[${idx}]`,
          message: `Vocab lemma "${item.lemma}" is missing example_en or example_es.`,
        });
      }
    });

    // 5. Normalize & validate lessons.json (supports unit_slug or unit)
    const lessonsRel = `content/${dirName}/lessons.json`;
    const lessonSlugs = new Set<string>();
    const examLessonSlugs = new Set<string>();
    const unitLessonPos = new Set<string>();

    const lessons: LessonJson[] = rawLessons.map((rawLs, idx) => {
      const slug = typeof rawLs.slug === 'string' ? rawLs.slug : '';
      const unitSlug =
        typeof rawLs.unit_slug === 'string'
          ? rawLs.unit_slug
          : typeof rawLs.unit === 'string'
            ? rawLs.unit
            : '';
      const position = typeof rawLs.position === 'number' ? rawLs.position : 0;
      const isLevelExam = Boolean(rawLs.is_level_exam);
      const grammar = Array.isArray(rawLs.grammar)
        ? (rawLs.grammar as string[])
        : [];
      const vocab = Array.isArray(rawLs.vocab)
        ? (rawLs.vocab as string[])
        : undefined;

      if (!slug) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].slug`,
          message: 'Lesson slug cannot be empty.',
        });
      } else {
        if (lessonSlugs.has(slug) || globalLessonSlugs.has(slug)) {
          errors.push({
            severity: 'error',
            file: lessonsRel,
            path: `$[${idx}].slug`,
            message: `Duplicate lesson slug "${slug}".`,
          });
        }
        lessonSlugs.add(slug);
        globalLessonSlugs.add(slug);
        if (isLevelExam) {
          examLessonSlugs.add(slug);
        }
      }

      if (!unitSlugs.has(unitSlug)) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].unit`,
          message: `Lesson "${slug}" references unknown unit "${unitSlug}".`,
        });
      }

      const posKey = `${unitSlug}:${position}`;
      if (unitLessonPos.has(posKey)) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].position`,
          message: `Duplicate lesson position ${position} inside unit "${unitSlug}".`,
        });
      }
      unitLessonPos.add(posKey);

      if (!Array.isArray(rawLs.grammar)) {
        errors.push({
          severity: 'error',
          file: lessonsRel,
          path: `$[${idx}].grammar`,
          message: `Lesson "${slug}" must define a grammar[] array.`,
        });
      } else {
        grammar.forEach((gSlug, gIdx) => {
          if (!grammarSlugs.has(gSlug)) {
            errors.push({
              severity: 'error',
              file: lessonsRel,
              path: `$[${idx}].grammar[${gIdx}]`,
              message: `Lesson "${slug}" references unknown grammar slug "${gSlug}".`,
            });
          }
        });
      }

      if (vocab) {
        vocab.forEach((vLemma, vIdx) => {
          if (!vocabLemmasExact.has(vLemma)) {
            errors.push({
              severity: 'error',
              file: lessonsRel,
              path: `$[${idx}].vocab[${vIdx}]`,
              message: `Lesson "${slug}" references unknown vocab lemma "${vLemma}".`,
            });
          }
        });
      }

      return {
        slug,
        unit_slug: unitSlug,
        position,
        title: typeof rawLs.title === 'string' ? rawLs.title : '',
        intro_md: typeof rawLs.intro_md === 'string' ? rawLs.intro_md : '',
        is_level_exam: isLevelExam,
        grammar,
        vocab,
      };
    });

    // Validate grouped vocab lesson keys reference valid lessons
    for (const pair of lessonVocabPairs) {
      if (!lessonSlugs.has(pair.lesson_slug)) {
        errors.push({
          severity: 'error',
          file: vocabRel,
          path: `$.${pair.lesson_slug}`,
          message: `vocab.json groups words under unknown lesson slug "${pair.lesson_slug}".`,
        });
      }
    }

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
      lessonVocabPairs,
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

function normalizeAndValidateExercisesFile(
  rawExercises: Array<Record<string, unknown>>,
  fileRelPath: string,
  errors: LintIssue[]
): ExerciseJson[] {
  const result: ExerciseJson[] = [];

  rawExercises.forEach((rawEx, idx) => {
    const base = `$[${idx}]`;
    const exType = rawEx.type as ExerciseType;
    if (!VALID_EXERCISE_TYPES.has(exType)) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.type`,
        message: `Invalid exercise type "${String(rawEx.type)}".`,
      });
      return;
    }

    const lessonSlug =
      typeof rawEx.lesson_slug === 'string'
        ? rawEx.lesson_slug
        : typeof rawEx.lesson === 'string'
          ? rawEx.lesson
          : '';

    if (typeof rawEx.prompt !== 'string' || !rawEx.prompt.trim()) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.prompt`,
        message: 'Exercise prompt must be a non-empty string.',
      });
    }

    if (
      rawEx.explanation_md !== null &&
      rawEx.explanation_md !== undefined &&
      typeof rawEx.explanation_md !== 'string'
    ) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.explanation_md`,
        message: 'Exercise explanation_md must be a string or null.',
      });
    }

    if (
      rawEx.accepted_answers !== null &&
      rawEx.accepted_answers !== undefined &&
      !Array.isArray(rawEx.accepted_answers)
    ) {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.accepted_answers`,
        message: 'accepted_answers must be an array of strings or null.',
      });
    }

    const rawContent = rawEx.content as Record<string, unknown>;
    if (!rawContent || typeof rawContent !== 'object') {
      errors.push({
        severity: 'error',
        file: fileRelPath,
        path: `${base}.content`,
        message: 'content must be a JSON object.',
      });
      return;
    }

    const content: Record<string, unknown> = { ...rawContent };
    const answer =
      rawEx.answer === null || rawEx.answer === undefined
        ? null
        : String(rawEx.answer);

    if (
      exType === 'match_pairs' ||
      exType === 'reading_comprehension' ||
      exType === 'writing_prompt'
    ) {
      if (answer !== null) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.answer`,
          message: `${exType} exercises must have answer: null.`,
        });
      }
    } else {
      if (typeof answer !== 'string' || answer.trim().length === 0) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.answer`,
          message: `${exType} exercise must have a non-empty string answer.`,
        });
      }
    }

    if (exType === 'match_pairs') {
      if (!Array.isArray(content.pairs) || content.pairs.length < 2) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.pairs`,
          message: 'match_pairs must include at least 2 pairs.',
        });
      } else {
        const normalizedPairs: Array<{ en: string; es: string }> = [];
        content.pairs.forEach((rawPair: unknown, pIdx: number) => {
          const norm = normalizeMatchPair(rawPair);
          if (!norm || !norm.en.trim() || !norm.es.trim()) {
            errors.push({
              severity: 'error',
              file: fileRelPath,
              path: `${base}.content.pairs[${pIdx}]`,
              message:
                'Each match_pairs item must be [en, es] or { en, es } with non-empty strings.',
            });
          } else {
            normalizedPairs.push(norm);
          }
        });
        content.pairs = normalizedPairs;
      }
    }

    if (exType === 'reading_comprehension') {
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

    if (exType === 'error_correction') {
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

    if (exType === 'rephrase') {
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
        typeof answer === 'string' &&
        !answer.toLowerCase().includes(content.keyword.trim().toLowerCase())
      ) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.answer`,
          message: `rephrase answer "${answer}" must contain keyword "${content.keyword}".`,
        });
      }
    }

    if (exType === 'writing_prompt') {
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

    if (exType === 'fill_blank') {
      if (typeof content.sentence !== 'string' || !content.sentence.includes('___')) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.sentence`,
          message: 'fill_blank content.sentence must include "___" placeholder.',
        });
      }
      if (Array.isArray(content.options) && typeof answer === 'string') {
        const normalizedOpts = content.options.map((o) => normalizeAnswer(String(o)));
        if (!normalizedOpts.includes(normalizeAnswer(answer))) {
          errors.push({
            severity: 'error',
            file: fileRelPath,
            path: `${base}.content.options`,
            message: `fill_blank answer "${answer}" is missing from content.options.`,
          });
        }
      }
    }

    if (exType === 'listen_choose') {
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
      } else if (typeof answer === 'string') {
        const normalizedOpts = content.options.map((o) => normalizeAnswer(String(o)));
        if (!normalizedOpts.includes(normalizeAnswer(answer))) {
          errors.push({
            severity: 'error',
            file: fileRelPath,
            path: `${base}.content.options`,
            message: `listen_choose answer "${answer}" is missing from content.options.`,
          });
        }
      }
    }

    if (exType === 'dictation') {
      if (typeof content.audio_text !== 'string' || !content.audio_text.trim()) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.audio_text`,
          message: 'dictation requires non-empty content.audio_text.',
        });
      }
    }

    if (exType === 'word_order') {
      if (!Array.isArray(content.words) || content.words.length < 2) {
        errors.push({
          severity: 'error',
          file: fileRelPath,
          path: `${base}.content.words`,
          message: 'word_order requires content.words array with at least 2 tokens.',
        });
      } else if (typeof answer === 'string') {
        const wordTokens = tokenizeForWordOrder(content.words.join(' '));
        const answerTokens = tokenizeForWordOrder(answer);
        if (wordTokens.join('|') !== answerTokens.join('|')) {
          errors.push({
            severity: 'error',
            file: fileRelPath,
            path: `${base}.content.words`,
            message: `word_order tokens [${content.words.join(', ')}] do not match answer "${answer}".`,
          });
        }
      }
    }

    result.push({
      lesson_slug: lessonSlug,
      position: typeof rawEx.position === 'number' ? rawEx.position : idx + 1,
      type: exType,
      prompt: typeof rawEx.prompt === 'string' ? rawEx.prompt : '',
      content,
      answer,
      accepted_answers: Array.isArray(rawEx.accepted_answers)
        ? (rawEx.accepted_answers as string[])
        : [],
      explanation_md:
        typeof rawEx.explanation_md === 'string' ? rawEx.explanation_md : '',
      grammar: typeof rawEx.grammar === 'string' ? rawEx.grammar : null,
      vocab: typeof rawEx.vocab === 'string' ? rawEx.vocab : null,
    });
  });

  return result;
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
