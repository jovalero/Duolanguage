import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  parseStoredPushSubscription,
  toPushSubscriptionJson,
} from '@/lib/web-push-server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para activar notificaciones.' },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo de solicitud inválido.' },
      { status: 400 }
    );
  }

  const parsedSub = parseStoredPushSubscription(
    body && typeof body === 'object' && 'subscription' in body
      ? (body as { subscription: unknown }).subscription
      : body
  );

  if (!parsedSub) {
    return NextResponse.json(
      { error: 'La suscripción push del navegador no es válida.' },
      { status: 400 }
    );
  }

  const { error } = await supabase.from('user_profiles').upsert(
    {
      user_id: user.id,
      push_subscription: toPushSubscriptionJson(parsedSub),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    return NextResponse.json(
      { error: error.message || 'No se pudo guardar la suscripción.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: true });
  }

  await supabase
    .from('user_profiles')
    .update({ push_subscription: null })
    .eq('user_id', user.id);

  return NextResponse.json({ ok: true });
}
