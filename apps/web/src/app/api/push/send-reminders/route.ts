import { NextResponse } from 'next/server';
import { shouldSendStudyReminder } from '@duolanguage/shared';
import {
  buildStudyReminderPayload,
  createServiceSupabaseClient,
  getVapidConfig,
  parseStoredPushSubscription,
  sendWebPushMessage,
} from '@/lib/web-push-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handleSendReminders(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET no está configurado en el servidor.' },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const vapid = getVapidConfig();
  if (!vapid.configured) {
    return NextResponse.json({ error: vapid.reason }, { status: 503 });
  }

  const admin = createServiceSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      {
        error:
          'SUPABASE_SERVICE_ROLE_KEY no está configurada para enviar recordatorios.',
      },
      { status: 503 }
    );
  }

  const { data: candidates, error } = await admin
    .from('user_profiles')
    .select(
      'user_id, display_name, timezone, study_days, reminder_enabled, reminder_hour, reminder_minute, study_duration_minutes, last_reminder_sent_date, push_subscription'
    )
    .eq('reminder_enabled', true)
    .not('push_subscription', 'is', null);

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Error al consultar suscriptores.' },
      { status: 500 }
    );
  }

  const now = new Date();
  let checked = 0;
  let sent = 0;
  let skipped = 0;
  let expiredCleared = 0;
  let failed = 0;

  for (const row of candidates ?? []) {
    checked += 1;
    const evaluation = shouldSendStudyReminder(
      {
        reminderEnabled: row.reminder_enabled,
        studyDays: row.study_days ?? [],
        reminderHour: row.reminder_hour,
        reminderMinute: row.reminder_minute,
        timezone: row.timezone,
        lastReminderSentDate: row.last_reminder_sent_date,
      },
      now,
      45
    );

    if (!evaluation.due) {
      skipped += 1;
      continue;
    }

    const subscription = parseStoredPushSubscription(row.push_subscription);
    if (!subscription) {
      skipped += 1;
      continue;
    }

    const payload = buildStudyReminderPayload({
      durationMinutes: row.study_duration_minutes ?? 15,
      displayName: row.display_name ?? null,
    });

    const pushResult = await sendWebPushMessage(subscription, payload);
    if (pushResult.ok) {
      sent += 1;
      await admin
        .from('user_profiles')
        .update({ last_reminder_sent_date: evaluation.localDate })
        .eq('user_id', row.user_id);
    } else if (pushResult.expired) {
      expiredCleared += 1;
      await admin
        .from('user_profiles')
        .update({ push_subscription: null })
        .eq('user_id', row.user_id);
    } else {
      failed += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    checked,
    sent,
    skipped,
    expiredCleared,
    failed,
  });
}

export async function GET(request: Request) {
  return handleSendReminders(request);
}

export async function POST(request: Request) {
  return handleSendReminders(request);
}
