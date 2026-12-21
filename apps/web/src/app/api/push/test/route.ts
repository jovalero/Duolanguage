import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  buildStudyReminderPayload,
  getVapidConfig,
  parseStoredPushSubscription,
  sendWebPushMessage,
} from '@/lib/web-push-server';

export const runtime = 'nodejs';

export async function POST() {
  const vapid = getVapidConfig();
  if (!vapid.configured) {
    return NextResponse.json({ error: vapid.reason }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para probar las notificaciones.' },
      { status: 401 }
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from('user_profiles')
    .select('push_subscription, study_duration_minutes, display_name')
    .eq('user_id', user.id)
    .maybeSingle();

  if (profileError) {
    return NextResponse.json(
      { error: 'No se pudo consultar tu suscripción push.' },
      { status: 500 }
    );
  }

  const subscription = parseStoredPushSubscription(profile?.push_subscription);
  if (!subscription) {
    return NextResponse.json(
      {
        error:
          'Este dispositivo todavía no tiene una suscripción push activa. Activa las notificaciones y vuelve a guardar tu plan.',
      },
      { status: 400 }
    );
  }

  const payload = buildStudyReminderPayload({
    durationMinutes: profile?.study_duration_minutes ?? 15,
    displayName: profile?.display_name ?? null,
    isTest: true,
  });

  const result = await sendWebPushMessage(subscription, payload);
  if (!result.ok) {
    if (result.expired) {
      await supabase
        .from('user_profiles')
        .update({ push_subscription: null })
        .eq('user_id', user.id);

      return NextResponse.json(
        {
          error:
            'La suscripción de este navegador venció. Desactiva y vuelve a activar las notificaciones.',
        },
        { status: 410 }
      );
    }

    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    message:
      'Notificación de prueba enviada. Revisa el centro de notificaciones de tu dispositivo.',
  });
}
