import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import type { Database } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para eliminar tu cuenta.' },
      { status: 401 }
    );
  }

  let confirmation = '';
  try {
    const body = (await request.json()) as { confirmation?: unknown };
    confirmation =
      typeof body.confirmation === 'string' ? body.confirmation.trim() : '';
  } catch {
    confirmation = '';
  }

  if (confirmation !== 'ELIMINAR') {
    return NextResponse.json(
      { error: 'Escribe ELIMINAR para confirmar la eliminación de la cuenta.' },
      { status: 400 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        error:
          'La eliminación automática de cuenta requiere configurar SUPABASE_SERVICE_ROLE_KEY en el servidor. Puedes solicitar la baja desde Ayuda.',
      },
      { status: 503 }
    );
  }

  const admin = createAdminClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    return NextResponse.json(
      { error: 'No se pudo eliminar la cuenta en este momento.' },
      { status: 500 }
    );
  }

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
