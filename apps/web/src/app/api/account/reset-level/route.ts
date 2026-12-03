import { NextResponse } from 'next/server';
import { LEVEL_CODES, type LevelCode } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';

const CHUNK_SIZE = 150;

function chunkArray<T>(items: T[], size = CHUNK_SIZE): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para reiniciar un nivel.' },
      { status: 401 }
    );
  }

  let rawCode = '';
  try {
    const body = (await request.json()) as { levelCode?: unknown };
    rawCode =
      typeof body.levelCode === 'string' ? body.levelCode.trim().toUpperCase() : '';
  } catch {
    rawCode = '';
  }

  if (!(LEVEL_CODES as readonly string[]).includes(rawCode)) {
    return NextResponse.json(
      { error: 'Nivel inválido.' },
      { status: 400 }
    );
  }
  const levelCode = rawCode as LevelCode;

  const { data: levelRow } = await supabase
    .from('levels')
    .select('id')
    .eq('code', levelCode)
    .maybeSingle();

  if (!levelRow) {
    return NextResponse.json({ error: 'Nivel no encontrado.' }, { status: 404 });
  }

  const [unitsRes, grammarRes, vocabRes] = await Promise.all([
    supabase
      .from('units')
      .select('id, position')
      .eq('level_id', levelRow.id)
      .order('position', { ascending: true }),
    supabase.from('grammar_points').select('id').eq('level_id', levelRow.id),
    supabase.from('vocab_items').select('id').eq('level_id', levelRow.id),
  ]);

  const unitIds = (unitsRes.data ?? []).map((u) => u.id);
  const grammarIds = (grammarRes.data ?? []).map((g) => g.id);
  const vocabIds = (vocabRes.data ?? []).map((v) => v.id);

  const lessonsRes =
    unitIds.length > 0
      ? await supabase
          .from('lessons')
          .select('id, unit_id, position')
          .in('unit_id', unitIds)
          .order('position', { ascending: true })
      : { data: [] };

  const lessonRows = lessonsRes.data ?? [];
  const lessonIds = lessonRows.map((l) => l.id);

  const exerciseIds: string[] = [];
  for (const lessonChunk of chunkArray(lessonIds, 40)) {
    const { data: exRows } = await supabase
      .from('exercises')
      .select('id')
      .in('lesson_id', lessonChunk);
    for (const row of exRows ?? []) {
      exerciseIds.push(row.id);
    }
  }

  for (const lessonChunk of chunkArray(lessonIds)) {
    await Promise.all([
      supabase
        .from('user_lesson_progress')
        .delete()
        .eq('user_id', user.id)
        .in('lesson_id', lessonChunk),
      supabase
        .from('user_writing_submissions')
        .delete()
        .eq('user_id', user.id)
        .in('lesson_id', lessonChunk),
    ]);
  }

  for (const exChunk of chunkArray(exerciseIds)) {
    await supabase
      .from('exercise_attempts')
      .delete()
      .eq('user_id', user.id)
      .in('exercise_id', exChunk);
  }

  for (const gpChunk of chunkArray(grammarIds)) {
    await supabase
      .from('user_grammar_mastery')
      .delete()
      .eq('user_id', user.id)
      .in('grammar_point_id', gpChunk);
  }

  for (const vocabChunk of chunkArray(vocabIds)) {
    await Promise.all([
      supabase
        .from('user_vocab_srs')
        .delete()
        .eq('user_id', user.id)
        .in('vocab_item_id', vocabChunk),
      supabase
        .from('review_logs')
        .delete()
        .eq('user_id', user.id)
        .in('vocab_item_id', vocabChunk),
    ]);
  }

  // Ensure Unit 1 Lesson 1 remains unlocked when resetting A1
  if (levelCode === 'A1' && unitsRes.data && unitsRes.data.length > 0) {
    const firstUnitId = unitsRes.data[0]!.id;
    const firstLesson = lessonRows.find((l) => l.unit_id === firstUnitId && l.position === 1);
    if (firstLesson) {
      await supabase.from('user_lesson_progress').upsert(
        {
          user_id: user.id,
          lesson_id: firstLesson.id,
          status: 'unlocked',
          score: null,
          completed_at: null,
        },
        { onConflict: 'user_id,lesson_id' }
      );
    }
  }

  return NextResponse.json({ ok: true, levelCode });
}
