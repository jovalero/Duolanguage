import {
  normalizeGameLevel,
  type GameHistoryEntry,
  type GameLevelCode,
  type RawDbGameExercise,
  type RawDbGameVocab,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData, type NavHeaderData } from '@/lib/nav-server';

export interface LoadedGamesContext {
  navData: NavHeaderData;
  userId: string | null;
  profileLevelCode: GameLevelCode;
  activeLevelCode: GameLevelCode;
  cloudHistory: GameHistoryEntry[];
  dbExercises: RawDbGameExercise[];
  dbVocab: RawDbGameVocab[];
}

export async function loadGamesContext(
  requestedLevelParam?: string
): Promise<LoadedGamesContext> {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profileLevelCode = normalizeGameLevel(navData.levelCode, 'A1');
  const desiredLevel = normalizeGameLevel(
    requestedLevelParam,
    profileLevelCode
  );
  // All 6 levels (A1..C2) are playable; guests query A1 in DB due to RLS while curated tier banks supply B1..C2 content
  const effectiveLevel: GameLevelCode = desiredLevel;

  const dbQueryLevel = effectiveLevel === 'C2' ? 'C1' : effectiveLevel;
  const safeDbQueryLevel = !user ? 'A1' : dbQueryLevel;

  const meta =
    user?.user_metadata && typeof user.user_metadata === 'object'
      ? (user.user_metadata as Record<string, unknown>)
      : null;

  const cloudHistory: GameHistoryEntry[] = Array.isArray(meta?.games_history)
    ? (meta.games_history as GameHistoryEntry[])
    : [];

  const levelRes = await supabase
    .from('levels')
    .select('id, code')
    .eq('code', safeDbQueryLevel)
    .maybeSingle();

  const levelId = levelRes.data?.id ?? null;

  if (!levelId) {
    return {
      navData,
      userId: user?.id ?? null,
      profileLevelCode,
      activeLevelCode: effectiveLevel,
      cloudHistory,
      dbExercises: [],
      dbVocab: [],
    };
  }

  const [unitsRes, vocabRes] = await Promise.all([
    supabase
      .from('units')
      .select('id')
      .eq('level_id', levelId)
      .order('position', { ascending: true }),
    supabase
      .from('vocab_items')
      .select(
        'id, lemma, translation, pos_type, example_en, example_es, audio_asset_id'
      )
      .eq('level_id', levelId)
      .limit(180),
  ]);

  const unitIds = (unitsRes.data ?? []).map((u) => u.id);
  const lessonsRes =
    unitIds.length > 0
      ? await supabase
          .from('lessons')
          .select('id')
          .in('unit_id', unitIds)
          .eq('is_level_exam', false)
      : { data: [] };

  const lessonIds = (lessonsRes.data ?? []).map((l) => l.id);

  const exercisesRes =
    lessonIds.length > 0
      ? await supabase
          .from('exercises')
          .select(
            'id, type, prompt, content, answer, accepted_answers, explanation_md'
          )
          .in('lesson_id', lessonIds)
          .in('type', [
            'word_order',
            'listen_choose',
            'dictation',
            'match_pairs',
          ])
          .limit(240)
      : { data: [] };

  const dbExercises: RawDbGameExercise[] = (exercisesRes.data ?? []).map(
    (row) => ({
      id: row.id,
      type: row.type as RawDbGameExercise['type'],
      prompt: row.prompt,
      content:
        row.content && typeof row.content === 'object'
          ? (row.content as Record<string, unknown>)
          : {},
      answer: row.answer,
      accepted_answers: row.accepted_answers ?? [],
      explanation_md: row.explanation_md,
    })
  );

  const dbVocab: RawDbGameVocab[] = (vocabRes.data ?? []).map((v) => ({
    id: v.id,
    lemma: v.lemma,
    translation: v.translation,
    pos_type: v.pos_type,
    example_en: v.example_en,
    example_es: v.example_es,
    audio_asset_id: v.audio_asset_id,
  }));

  // For unauthenticated guests, only pass DB rows when playing A1 so higher levels use their own tier-matched fallback banks
  const guestNeedsTierFallback = !user && effectiveLevel !== 'A1';

  return {
    navData,
    userId: user?.id ?? null,
    profileLevelCode,
    activeLevelCode: effectiveLevel,
    cloudHistory,
    dbExercises: guestNeedsTierFallback ? [] : dbExercises,
    dbVocab: guestNeedsTierFallback ? [] : dbVocab,
  };
}
