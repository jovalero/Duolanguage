import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import { sendNotification, setVapidDetails } from 'web-push';
import type { Database, Json } from '@duolanguage/shared';
import { clampStudyDurationMinutes } from '@duolanguage/shared';

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export function parseStoredPushSubscription(
  raw: unknown
): StoredPushSubscription | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  const keys =
    obj.keys && typeof obj.keys === 'object'
      ? (obj.keys as Record<string, unknown>)
      : null;
  const p256dh = typeof keys?.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys?.auth === 'string' ? keys.auth.trim() : '';

  if (!endpoint || !p256dh || !auth) {
    return null;
  }

  return {
    endpoint,
    expirationTime:
      typeof obj.expirationTime === 'number' || obj.expirationTime === null
        ? obj.expirationTime
        : null,
    keys: { p256dh, auth },
  };
}

export function toPushSubscriptionJson(
  sub: StoredPushSubscription
): Json {
  return {
    endpoint: sub.endpoint,
    expirationTime: sub.expirationTime ?? null,
    keys: {
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
  };
}

export function getVapidConfig():
  | { configured: true; publicKey: string; privateKey: string; subject: string }
  | { configured: false; reason: string } {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:soporte@duolanguage.app';

  if (!publicKey || !privateKey) {
    return {
      configured: false,
      reason:
        'Faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY y/o VAPID_PRIVATE_KEY en las variables de entorno del servidor.',
    };
  }

  return { configured: true, publicKey, privateKey, subject };
}

export function createServiceSupabaseClient() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    return null;
  }

  return createSupabaseAdmin<Database>(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function buildStudyReminderPayload(options: {
  durationMinutes: number;
  displayName?: string | null;
  isTest?: boolean;
}) {
  const safeMinutes = clampStudyDurationMinutes(options.durationMinutes);
  const firstName = options.displayName?.trim().split(/\s+/)[0] || null;

  if (options.isTest) {
    return {
      title: '¡Notificaciones activas en Duolanguage!',
      body: `Tu recordatorio para sesiones de ${safeMinutes} min está listo en este dispositivo.`,
      url: '/plan',
      tag: 'duolanguage-study-test',
    };
  }

  return {
    title: firstName
      ? `¡${firstName}, es hora de estudiar inglés!`
      : '¡Es hora de estudiar inglés!',
    body: `Tu plan de ${safeMinutes} min de hoy te espera. Toca aquí para abrir tu cronómetro.`,
    url: '/plan?iniciar=1',
    tag: 'duolanguage-study-reminder',
  };
}

export async function sendWebPushMessage(
  subscription: StoredPushSubscription,
  payload: {
    title: string;
    body: string;
    url: string;
    tag: string;
  }
): Promise<
  | { ok: true }
  | { ok: false; expired: boolean; statusCode?: number; error: string }
> {
  const vapid = getVapidConfig();
  if (!vapid.configured) {
    return { ok: false, expired: false, error: vapid.reason };
  }

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  try {
    await sendNotification(subscription, JSON.stringify(payload), {
      TTL: 60 * 60,
      urgency: 'normal',
    });
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' &&
      err !== null &&
      'statusCode' in err &&
      typeof (err as { statusCode?: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : undefined;
    const expired = statusCode === 404 || statusCode === 410;
    const message =
      err instanceof Error ? err.message : 'Error al enviar Web Push.';
    return { ok: false, expired, statusCode, error: message };
  }
}
