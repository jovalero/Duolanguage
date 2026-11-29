import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  formatLintReport,
  lintContentDirectory,
  type LoadedLevelContent,
} from './lint-content.js';

const BATCH_SIZE = 200;

function sqlJsonb(value: unknown): string {
  const tag = '$duolang_json$';
  const raw = JSON.stringify(value);
  if (raw.includes(tag)) {
    throw new Error('Unexpected delimiter collision in JSON payload.');
  }
  return `${tag}${raw}${tag}::jsonb`;
}

export function buildLevelSeedSql(bundle: LoadedLevelContent): string {
  const {
    level,
    units,
    grammarPoints,
    vocabItems,
    lessonVocabPairs,
    lessons,
    exercises,
  } = bundle;

  const lgPairs: Array<{ lesson_slug: string; grammar: string }> = [];
  const lvPairs: Array<{ lesson_slug: string; vocab: string }> = [
    ...lessonVocabPairs,
  ];

  for (const ls of lessons) {
    for (const g of ls.grammar) {
      lgPairs.push({ lesson_slug: ls.slug, grammar: g });
    }
    for (const v of ls.vocab ?? []) {
      lvPairs.push({ lesson_slug: ls.slug, vocab: v });
    }
  }
  for (const ex of exercises) {
    if (ex.grammar) {
      lgPairs.push({ lesson_slug: ex.lesson_slug, grammar: ex.grammar });
    }
    if (ex.vocab) {
      lvPairs.push({ lesson_slug: ex.lesson_slug, vocab: ex.vocab });
    }
  }

  return `
begin;

-- 1. Upsert level
insert into public.levels (language, code, title, can_do, passing_score)
select language, code, title, can_do, passing_score
from jsonb_to_record(${sqlJsonb(level)}) as x(
  language text,
  code text,
  title text,
  can_do jsonb,
  passing_score int
)
on conflict (language, code) do update
  set title = excluded.title,
      can_do = excluded.can_do,
      passing_score = excluded.passing_score;

-- 2. Shift positions on units & lessons of this level to avoid unique(level_id, position) / unique(unit_id, position) collisions during slug rename/reorder
update public.units u
set position = u.position + 10000
from public.levels lv
where u.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and u.position < 10000;

update public.lessons ls
set position = ls.position + 10000
from public.units u
join public.levels lv on lv.id = u.level_id
where ls.unit_id = u.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and ls.position < 10000;

-- 3. Upsert units
insert into public.units (level_id, slug, position, title, description)
select lv.id, u.slug, u.position, u.title, u.description
from public.levels lv
cross join jsonb_to_recordset(${sqlJsonb(units)}) as u(
  slug text,
  position int,
  title text,
  description text
)
where lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
on conflict (slug) do update
  set level_id = excluded.level_id,
      position = excluded.position,
      title = excluded.title,
      description = excluded.description;

-- 4. Upsert grammar_points
insert into public.grammar_points (level_id, slug, title, explanation_md, examples)
select lv.id, g.slug, g.title, g.explanation_md, g.examples
from public.levels lv
cross join jsonb_to_recordset(${sqlJsonb(grammarPoints)}) as g(
  slug text,
  title text,
  explanation_md text,
  examples jsonb
)
where lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
on conflict (slug) do update
  set level_id = excluded.level_id,
      title = excluded.title,
      explanation_md = excluded.explanation_md,
      examples = excluded.examples;

-- 5. Upsert vocab_items
insert into public.vocab_items (
  level_id, lemma, translation, pos_type, example_en, example_es, frequency_rank, audio_asset_id
)
select
  lv.id, v.lemma, v.translation, v.pos_type, v.example_en, v.example_es, v.frequency_rank, v.audio_asset_id
from public.levels lv
cross join jsonb_to_recordset(${sqlJsonb(vocabItems)}) as v(
  lemma text,
  translation text,
  pos_type text,
  example_en text,
  example_es text,
  frequency_rank int,
  audio_asset_id text
)
where lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
on conflict (level_id, lemma) do update
  set translation = excluded.translation,
      pos_type = excluded.pos_type,
      example_en = excluded.example_en,
      example_es = excluded.example_es,
      frequency_rank = excluded.frequency_rank,
      audio_asset_id = coalesce(excluded.audio_asset_id, public.vocab_items.audio_asset_id);

-- 6. Upsert lessons
insert into public.lessons (unit_id, slug, position, title, intro_md, is_level_exam)
select u.id, l.slug, l.position, l.title, l.intro_md, l.is_level_exam
from jsonb_to_recordset(${sqlJsonb(lessons)}) as l(
  slug text,
  unit_slug text,
  position int,
  title text,
  intro_md text,
  is_level_exam boolean
)
join public.units u on u.slug = l.unit_slug
on conflict (slug) do update
  set unit_id = excluded.unit_id,
      position = excluded.position,
      title = excluded.title,
      intro_md = excluded.intro_md,
      is_level_exam = excluded.is_level_exam;

-- 7. Refresh lesson_grammar for this level's lessons
delete from public.lesson_grammar lg
using public.lessons ls, public.units u, public.levels lv
where lg.lesson_id = ls.id
  and ls.unit_id = u.id
  and u.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}';

insert into public.lesson_grammar (lesson_id, grammar_point_id)
select distinct ls.id, gp.id
from jsonb_to_recordset(${sqlJsonb(lgPairs)}) as p(lesson_slug text, grammar text)
join public.lessons ls on ls.slug = p.lesson_slug
join public.grammar_points gp on gp.slug = p.grammar
on conflict (lesson_id, grammar_point_id) do nothing;

-- 8. Refresh lesson_vocab for this level's lessons
delete from public.lesson_vocab lv_rel
using public.lessons ls, public.units u, public.levels lv
where lv_rel.lesson_id = ls.id
  and ls.unit_id = u.id
  and u.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}';

insert into public.lesson_vocab (lesson_id, vocab_item_id)
select distinct ls.id, v.id
from jsonb_to_recordset(${sqlJsonb(lvPairs)}) as p(lesson_slug text, vocab text)
join public.lessons ls on ls.slug = p.lesson_slug
join public.units u on u.id = ls.unit_id
join public.vocab_items v on v.level_id = u.level_id and v.lemma = p.vocab
on conflict (lesson_id, vocab_item_id) do nothing;

-- 9. Upsert exercises & prune stale exercise positions
insert into public.exercises (
  lesson_id, position, type, prompt, content, answer, accepted_answers, explanation_md, grammar_point_id, vocab_item_id
)
select
  ls.id,
  x.position,
  x.type,
  x.prompt,
  x.content,
  x.answer,
  coalesce(x.accepted_answers, '{}'::text[]),
  coalesce(x.explanation_md, ''),
  gp.id,
  v.id
from jsonb_to_recordset(${sqlJsonb(exercises)}) as x(
  lesson_slug text,
  position int,
  type text,
  prompt text,
  content jsonb,
  answer text,
  accepted_answers text[],
  explanation_md text,
  grammar text,
  vocab text
)
join public.lessons ls on ls.slug = x.lesson_slug
join public.units u on u.id = ls.unit_id
left join public.grammar_points gp on gp.slug = x.grammar
left join public.vocab_items v on v.level_id = u.level_id and v.lemma = x.vocab
on conflict (lesson_id, position) do update
  set type = excluded.type,
      prompt = excluded.prompt,
      content = excluded.content,
      answer = excluded.answer,
      accepted_answers = excluded.accepted_answers,
      explanation_md = excluded.explanation_md,
      grammar_point_id = excluded.grammar_point_id,
      vocab_item_id = excluded.vocab_item_id;

delete from public.exercises e
using public.lessons ls, public.units u, public.levels lv
where e.lesson_id = ls.id
  and ls.unit_id = u.id
  and u.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and not exists (
    select 1
    from jsonb_to_recordset(${sqlJsonb(exercises)}) as je(lesson_slug text, position int)
    where je.lesson_slug = ls.slug and je.position = e.position
  );

-- 10. Prune stale lessons, units, grammar_points, and vocab_items for this level
delete from public.lessons ls
using public.units u, public.levels lv
where ls.unit_id = u.id
  and u.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and ls.slug not in (
    select slug from jsonb_to_recordset(${sqlJsonb(lessons)}) as jl(slug text)
  );

delete from public.units u
using public.levels lv
where u.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and u.slug not in (
    select slug from jsonb_to_recordset(${sqlJsonb(units)}) as ju(slug text)
  );

delete from public.grammar_points gp
using public.levels lv
where gp.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and gp.slug not in (
    select slug from jsonb_to_recordset(${sqlJsonb(grammarPoints)}) as jg(slug text)
  );

delete from public.vocab_items v
using public.levels lv
where v.level_id = lv.id
  and lv.language = ${sqlJsonb(level.language)}#>>'{}'
  and lv.code = ${sqlJsonb(level.code)}#>>'{}'
  and v.lemma not in (
    select lemma from jsonb_to_recordset(${sqlJsonb(vocabItems)}) as jv(lemma text)
  );

commit;
`.trim();
}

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
  const {
    level,
    units,
    grammarPoints,
    vocabItems,
    lessonVocabPairs,
    lessons,
    exercises,
  } = bundle;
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

  // Move any pre-existing units/lessons positions temporarily if position unique constraints conflict
  const { data: existingUnits } = await supabase
    .from('units')
    .select('id, slug, position')
    .eq('level_id', levelId);

  const activeUnitSlugs = new Set(units.map((u) => u.slug));
  const staleUnits = (existingUnits ?? []).filter(
    (u) => !activeUnitSlugs.has(u.slug as string)
  );

  for (let i = 0; i < staleUnits.length; i++) {
    const stale = staleUnits[i]!;
    await supabase
      .from('units')
      .update({ position: 1000 + i })
      .eq('id', stale.id);
  }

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

  // Prune stale units, lessons, grammar_points, and vocab_items for this level
  const allLevelUnitIds = [
    ...unitSlugToId.values(),
    ...staleUnits.map((u) => u.id as string),
  ];
  if (allLevelUnitIds.length > 0) {
    const { data: dbLessons } = await supabase
      .from('lessons')
      .select('id, slug')
      .in('unit_id', allLevelUnitIds);
    const staleLessonIds = (dbLessons ?? [])
      .filter((l) => !lessonSlugToId.has(l.slug as string))
      .map((l) => l.id as string);
    if (staleLessonIds.length > 0) {
      await supabase.from('lessons').delete().in('id', staleLessonIds);
    }
  }

  if (staleUnits.length > 0) {
    await supabase
      .from('units')
      .delete()
      .in(
        'id',
        staleUnits.map((u) => u.id as string)
      );
  }

  const { data: dbGps } = await supabase
    .from('grammar_points')
    .select('id, slug')
    .eq('level_id', levelId);
  const staleGpIds = (dbGps ?? [])
    .filter((g) => !grammarSlugToId.has(g.slug as string))
    .map((g) => g.id as string);
  if (staleGpIds.length > 0) {
    await supabase.from('grammar_points').delete().in('id', staleGpIds);
  }

  const { data: dbVocab } = await supabase
    .from('vocab_items')
    .select('id, lemma')
    .eq('level_id', levelId);
  const staleVocabIds = (dbVocab ?? [])
    .filter((v) => !vocabLemmaToId.has(v.lemma as string))
    .map((v) => v.id as string);
  for (const chunk of chunkArray(staleVocabIds, BATCH_SIZE)) {
    await supabase.from('vocab_items').delete().in('id', chunk);
  }

  // 6. Replace lesson_grammar cleanly for this level's lessons
  const activeLessonIds = [...lessonSlugToId.values()];
  if (activeLessonIds.length > 0) {
    await supabase
      .from('lesson_grammar')
      .delete()
      .in('lesson_id', activeLessonIds);
  }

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

  // 7. Replace lesson_vocab cleanly for this level's lessons
  if (activeLessonIds.length > 0) {
    await supabase
      .from('lesson_vocab')
      .delete()
      .in('lesson_id', activeLessonIds);
  }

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

  for (const pair of lessonVocabPairs) {
    addLessonVocab(pair.lesson_slug, pair.vocab);
  }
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

  // 8. Upsert exercises (natural key: lesson_id, position) & prune removed positions
  const maxPosByLessonId = new Map<string, number>();
  for (const lessonId of activeLessonIds) {
    maxPosByLessonId.set(lessonId, 0);
  }

  const exercisePayload = exercises.map((ex) => {
    const lessonId = lessonSlugToId.get(ex.lesson_slug);
    if (!lessonId) {
      throw new Error(`Missing lesson_id for slug "${ex.lesson_slug}"`);
    }
    const prevMax = maxPosByLessonId.get(lessonId) ?? 0;
    if (ex.position > prevMax) {
      maxPosByLessonId.set(lessonId, ex.position);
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

  // Clean up any stale exercise positions beyond current lesson length (including 0 for exam lessons)
  for (const [lessonId, maxPos] of maxPosByLessonId.entries()) {
    const { error: pruneErr } = await supabase
      .from('exercises')
      .delete()
      .eq('lesson_id', lessonId)
      .gt('position', maxPos);
    if (pruneErr) {
      throw new Error(`Failed pruning stale exercises: ${pruneErr.message}`);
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
  const emitSqlIdx = args.indexOf('--emit-sql');
  const emitSqlPath =
    emitSqlIdx !== -1 ? args[emitSqlIdx + 1] : undefined;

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

  if (emitSqlPath) {
    const sqlStatements = lintResult.levels
      .map((bundle) => buildLevelSeedSql(bundle))
      .join('\n\n');
    const resolvedOut = path.resolve(emitSqlPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, sqlStatements, 'utf8');
    console.log(`\nEmitted idempotent seed SQL (${Buffer.byteLength(sqlStatements)} bytes) -> ${resolvedOut}`);
    return;
  }

  if (isDryRun) {
    console.log('\nDry run completed successfully (database was not modified).');
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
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
