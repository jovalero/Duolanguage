import { createClient } from '@/lib/supabase/server';
import { computeDailyGoalProgress } from './navigation';

export interface NavHeaderData {
  levelCode: string;
  lessonIds: string[];
  completedCount: number;
  totalLessons: number;
  streakCount: number;
  completedToday: number;
  timeZone: string;
  userEmail: string | null;
}

const VALID_CODES = ['A1', 'A2', 'B1', 'B2', 'C1'];

export async function loadNavHeaderData(
  requestedLevelParam?: string
): Promise<NavHeaderData> {
  const supabase = await createClient();

  const claimsResult = await supabase.auth.getClaims();
  const claims = claimsResult.data?.claims;
  const userId = typeof claims?.sub === 'string' ? claims.sub : null;
  const userEmail = typeof claims?.email === 'string' ? claims.email : null;

  let streakCount = 0;
  let profileLevelCode = 'A1';
  let timeZone = 'America/Argentina/Buenos_Aires';
  let lastActivityDate: string | null = null;
  const completedLessonSet = new Set<string>();
  const completedTimestamps: Array<string | null> = [];

  if (userId) {
    const [profileRes, progressRes] = await Promise.all([
      supabase
        .from('user_profiles')
        .select('streak_count, current_level_code, last_activity_date, timezone')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('user_lesson_progress')
        .select('lesson_id, status, completed_at')
        .eq('user_id', userId),
    ]);

    streakCount = profileRes.data?.streak_count ?? 0;
    if (profileRes.data?.current_level_code) {
      profileLevelCode = profileRes.data.current_level_code;
    }
    if (profileRes.data?.timezone) {
      timeZone = profileRes.data.timezone;
    }
    lastActivityDate = profileRes.data?.last_activity_date ?? null;

    for (const row of progressRes.data ?? []) {
      if (row.status === 'completed') {
        completedLessonSet.add(row.lesson_id);
        completedTimestamps.push(row.completed_at);
      }
    }
  }

  const normalizedParam = requestedLevelParam?.toUpperCase();
  const desiredCode =
    normalizedParam && VALID_CODES.includes(normalizedParam)
      ? normalizedParam
      : profileLevelCode;
  const levelCode = !userId && desiredCode !== 'A1' ? 'A1' : desiredCode;

  const levelRes = await supabase
    .from('levels')
    .select('id, code')
    .eq('code', levelCode)
    .maybeSingle();

  const levelId = levelRes.data?.id ?? '';
  const unitsRes = levelId
    ? await supabase
        .from('units')
        .select('id')
        .eq('level_id', levelId)
        .order('position', { ascending: true })
    : { data: [] };

  const unitIds = (unitsRes.data ?? []).map((u) => u.id);
  const lessonsRes =
    unitIds.length > 0
      ? await supabase
          .from('lessons')
          .select('id, unit_id')
          .in('unit_id', unitIds)
          .order('position', { ascending: true })
      : { data: [] };

  const lessonIds = (lessonsRes.data ?? []).map((l) => l.id);
  const completedCount = lessonIds.filter((id) =>
    completedLessonSet.has(id)
  ).length;

  const dailyGoal = computeDailyGoalProgress({
    completedTimestamps,
    lastActivityDate,
    timeZone,
    dailyTarget: 1,
  });

  return {
    levelCode: levelRes.data?.code ?? levelCode,
    lessonIds,
    completedCount,
    totalLessons: lessonIds.length,
    streakCount,
    completedToday: dailyGoal.completedToday,
    timeZone,
    userEmail,
  };
}
