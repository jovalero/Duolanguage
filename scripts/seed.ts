import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  formatLintReport,
  lintContentDirectory,
  type LoadedLevelContent,
} from './lint-content.js';

const BATCH_SIZE = 200;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function seedLevel(
  supabase: SupabaseClient,
  bundle: LoadedLevelContent
): Promise<void> {
  const { level, units, grammarPoints, vocabItems, lessons, exercises } = bundle;
  console.log(`\nSeeding Level ${level.code} (${level.title})...`);

  // 1. Upsert levels (natural key: language, code)
  const { data: levelRow, error: levelErr } = await supabase
    .from('levels')
    .upsert(
      {
        language: level.language,
        code: level.code,
        title: level.title,
        can_do: level.can_do,
        passing_score: level.passing_score,
      },
      { onConflict: 'language,code' }
    )
    .select('id, code')
    .single();

  if (levelErr || !levelRow) {
    throw new Error(`Failed upserting level ${level.code}: ${levelErr?.message}`);
  }
  const levelId = levelRow.id as string;
  console.log(`  1/8 levels          -> ${level.code} (${levelId})`);

  // 2. Upsert units (natural key: slug)
  const unitSlugToId = new Map<string, string>();
  if (units.length > 0) {
    const { data: unitRows, error: unitsErr } = await supabase
      .from('units')
      .upsert(
        units.map((u) => ({
          level_id: levelId,
          slug: u.slug,
          position: u.position,
          title: u.title,
          description: u.description,
        })),
        { onConflict: 'slug' }
      )
      .select('id, slug');

    if (unitsErr || !unitRows) {
      throw new Error(`Failed upserting units: ${unitsErr?.message}`);
    }
    for (const row of unitRows) {
      unitSlugToId.set(row.slug as string, row.id as string);
    }
  }
  console.log(`  2/8 units           -> ${unitSlugToId.size} upserted`);

  // 3. Upsert grammar_points (natural key: slug)
  const grammarSlugToId = new Map<string, string>();
  if (grammarPoints.length > 0) {
    const { data: gpRows, error: gpErr } = await supabase
      .from('grammar_points')
      .upsert(
        grammarPoints.map((gp) => ({
          level_id: levelId,
          slug: gp.slug,
          title: gp.title,
          explanation_md: gp.explanation_md,
          examples: gp.examples,
        })),
        { onConflict: 'slug' }
      )
      .select('id, slug');

    if (gpErr || !gpRows) {
      throw new Error(`Failed upserting grammar_points: ${gpErr?.message}`);
    }
    for (const row of gpRows) {
      grammarSlugToId.set(row.slug as string, row.id as string);
    }
  }
  console.log(`  3/8 grammar_points  -> ${grammarSlugToId.size} upserted`);

  // 4. Upsert vocab_items (natural key: level_id, lemma)
  const vocabLemmaToId = new Map<string, string>();
  for (const chunk of chunkArray(vocabItems, BATCH_SIZE)) {
    const { data: vocabRows, error: vocabErr } = await supabase
      .from('vocab_items')
      .upsert(
        chunk.map((v) => ({
          level_id: levelId,
          lemma: v.lemma,
          translation: v.translation,
          pos_type: v.pos_type,
          example_en: v.example_en,
          example_es: v.example_es,
          frequency_rank: v.frequency_rank,
          audio_asset_id: v.audio_asset_id,
        })),
        { onConflict: 'level_id,lemma' }
      )
      .select('id, lemma');

    if (vocabErr || !vocabRows) {
      throw new Error(`Failed upserting vocab_items: ${vocabErr?.message}`);
    }
    for (const row of vocabRows) {
      vocabLemmaToId.set(row.lemma as string, row.id as string);
    }
  }
  console.log(`  4/8 vocab_items     -> ${vocabLemmaToId.size} upserted`);

  // 5. Upsert lessons (natural key: slug)
  const lessonSlugToId = new Map<string, string>();
  if (lessons.length > 0) {
    const { data: lessonRows, error: lessonsErr } = await supabase
      .from('lessons')
      .upsert(
        lessons.map((ls) => {
          const unitId = unitSlugToId.get(ls.unit_slug);
          if (!unitId) {
            throw new Error(`Missing unit_id for slug "${ls.unit_slug}"`);
          }
          return {
            unit_id: unitId,
            slug: ls.slug,
            position: ls.position,
            title: ls.title,
            intro_md: ls.intro_md,
            is_level_exam: ls.is_level_exam,
          };
        }),
        { onConflict: 'slug' }
      )
      .select('id, slug');

    if (lessonsErr || !lessonRows) {
      throw new Error(`Failed upserting lessons: ${lessonsErr?.message}`);
    }
    for (const row of lessonRows) {
      lessonSlugToId.set(row.slug as string, row.id as string);
    }
  }
  console.log(`  5/8 lessons         -> ${lessonSlugToId.size} upserted`);

  // 6. Upsert lesson_grammar (composite PK: lesson_id, grammar_point_id)
  const lessonGrammarKeys = new Set<string>();
  const lessonGrammarPayload: Array<{
    lesson_id: string;
    grammar_point_id: string;
  }> = [];

  const addLessonGrammar = (lessonSlug: string, grammarSlug: string) => {
    const lessonId = lessonSlugToId.get(lessonSlug);
    const grammarId = grammarSlugToId.get(grammarSlug);
    if (!lessonId || !grammarId) return;
    const composite = `${lessonId}:${grammarId}`;
    if (!lessonGrammarKeys.has(composite)) {
      lessonGrammarKeys.add(composite);
      lessonGrammarPayload.push({
        lesson_id: lessonId,
        grammar_point_id: grammarId,
      });
    }
  };

  for (const ls of lessons) {
    for (const gSlug of ls.grammar) {
      addLessonGrammar(ls.slug, gSlug);
    }
  }
  for (const ex of exercises) {
    if (ex.grammar) {
      addLessonGrammar(ex.lesson_slug, ex.grammar);
    }
  }

  for (const chunk of chunkArray(lessonGrammarPayload, BATCH_SIZE)) {
    const { error: lgErr } = await supabase
      .from('lesson_grammar')
      .upsert(chunk, { onConflict: 'lesson_id,grammar_point_id' });
    if (lgErr) {
      throw new Error(`Failed upserting lesson_grammar: ${lgErr.message}`);
    }
  }
  console.log(`  6/8 lesson_grammar  -> ${lessonGrammarPayload.length} upserted`);

  // 7. Upsert lesson_vocab (composite PK: lesson_id, vocab_item_id)
  const lessonVocabKeys = new Set<string>();
  const lessonVocabPayload: Array<{
    lesson_id: string;
    vocab_item_id: string;
  }> = [];

  const addLessonVocab = (lessonSlug: string, lemma: string) => {
    const lessonId = lessonSlugToId.get(lessonSlug);
    const vocabId = vocabLemmaToId.get(lemma);
    if (!lessonId || !vocabId) return;
    const composite = `${lessonId}:${vocabId}`;
    if (!lessonVocabKeys.has(composite)) {
      lessonVocabKeys.add(composite);
      lessonVocabPayload.push({
        lesson_id: lessonId,
        vocab_item_id: vocabId,
      });
    }
  };

  for (const ls of lessons) {
    if (Array.isArray(ls.vocab)) {
      for (const lemma of ls.vocab) {
        addLessonVocab(ls.slug, lemma);
      }
    }
  }
  for (const ex of exercises) {
    if (ex.vocab) {
      addLessonVocab(ex.lesson_slug, ex.vocab);
    }
  }

  for (const chunk of chunkArray(lessonVocabPayload, BATCH_SIZE)) {
    const { error: lvErr } = await supabase
      .from('lesson_vocab')
      .upsert(chunk, { onConflict: 'lesson_id,vocab_item_id' });
    if (lvErr) {
      throw new Error(`Failed upserting lesson_vocab: ${lvErr.message}`);
    }
  }
  console.log(`  7/8 lesson_vocab    -> ${lessonVocabPayload.length} upserted`);

  // 8. Upsert exercises (natural key: lesson_id, position)
  const exercisePayload = exercises.map((ex) => {
    const lessonId = lessonSlugToId.get(ex.lesson_slug);
    if (!lessonId) {
      throw new Error(`Missing lesson_id for slug "${ex.lesson_slug}"`);
    }
    return {
      lesson_id: lessonId,
      position: ex.position,
      type: ex.type,
      prompt: ex.prompt,
      content: ex.content,
      answer: ex.answer,
      accepted_answers: ex.accepted_answers,
      explanation_md: ex.explanation_md,
      grammar_point_id: ex.grammar ? (grammarSlugToId.get(ex.grammar) ?? null) : null,
      vocab_item_id: ex.vocab ? (vocabLemmaToId.get(ex.vocab) ?? null) : null,
    };
  });

  for (const chunk of chunkArray(exercisePayload, BATCH_SIZE)) {
    const { error: exErr } = await supabase
      .from('exercises')
      .upsert(chunk, { onConflict: 'lesson_id,position' });
    if (exErr) {
      throw new Error(`Failed upserting exercises: ${exErr.message}`);
    }
  }
  console.log(`  8/8 exercises       -> ${exercisePayload.length} upserted`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const levelFlagIdx = args.indexOf('--level');
  const filterLevel =
    levelFlagIdx !== -1 ? args[levelFlagIdx + 1] : undefined;

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const contentDir = path.resolve(currentDir, '..', 'content');

  console.log('Running pre-seed JSON content linter...');
  const lintResult = lintContentDirectory(contentDir, filterLevel);
  console.log(formatLintReport(lintResult));

  if (!lintResult.ok) {
    console.error(
      `\nAborting seed: fix ${lintResult.errors.length} lint error(s) first.`
    );
    process.exit(1);
  }

  if (lintResult.levels.length === 0) {
    console.log('\nNothing to seed yet.');
    return;
  }

  if (isDryRun) {
    console.log('\nDry run completed successfully (database was not modified).');
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      '\nMissing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment (.env).'
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  for (const bundle of lintResult.levels) {
    await seedLevel(supabase, bundle);
  }

  console.log('\nSeed completed successfully!');
}

main().catch((err) => {
  console.error('\nSeed failed:', err);
  process.exit(1);
});
