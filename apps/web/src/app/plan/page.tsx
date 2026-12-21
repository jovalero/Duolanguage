import type { Metadata } from 'next';
import {
  DEFAULT_STUDY_PLAN,
  clampReminderHour,
  clampReminderMinute,
  clampStudyDurationMinutes,
  normalizeStudyDays,
  type StudyPlanConfig,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { StudyPlanClient } from '@/components/StudyPlanClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Plan de estudio · Duolanguage',
  description:
    'Configura tus días de estudio, recordatorios en tu celular y tu cronómetro personalizado.',
};

interface PlanPageProps {
  searchParams: Promise<{ iniciar?: string }>;
}

export default async function PlanPage({ searchParams }: PlanPageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const [nav, userRes] = await Promise.all([
    loadNavHeaderData(),
    supabase.auth.getUser(),
  ]);

  const user = userRes.data.user;
  let initialPlan: StudyPlanConfig = {
    ...DEFAULT_STUDY_PLAN,
    timezone: nav.timeZone || DEFAULT_STUDY_PLAN.timezone,
  };

  if (user) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select(
        'study_days, reminder_hour, reminder_minute, study_duration_minutes, reminder_enabled, timezone'
      )
      .eq('user_id', user.id)
      .maybeSingle();

    if (profile) {
      initialPlan = {
        studyDays: normalizeStudyDays(profile.study_days),
        reminderHour: clampReminderHour(profile.reminder_hour),
        reminderMinute: clampReminderMinute(profile.reminder_minute),
        studyDurationMinutes: clampStudyDurationMinutes(
          profile.study_duration_minutes
        ),
        reminderEnabled: Boolean(profile.reminder_enabled),
        timezone: profile.timezone || nav.timeZone || DEFAULT_STUDY_PLAN.timezone,
      };
    }
  }

  return (
    <StudyPlanClient
      nav={nav}
      userId={user?.id ?? null}
      initialPlan={initialPlan}
      autoStartTimer={params?.iniciar === '1'}
    />
  );
}
