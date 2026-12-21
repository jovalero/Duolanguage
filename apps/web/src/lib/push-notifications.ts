import { isIosDevice } from './audio';

export type PushPermissionState =
  | 'unsupported'
  | 'default'
  | 'granted'
  | 'denied';

export type SubscribePushResult =
  | { ok: true; subscription: PushSubscriptionJSON }
  | {
      ok: false;
      code:
        | 'unsupported'
        | 'ios_install_required'
        | 'missing_vapid'
        | 'permission_denied'
        | 'error';
      message: string;
    };

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getPushPermissionState(): PushPermissionState {
  if (!isWebPushSupported()) {
    return 'unsupported';
  }
  return Notification.permission as PushPermissionState;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function ensureServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      return existing;
    }
    const registered = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });
    await navigator.serviceWorker.ready;
    return registered;
  } catch {
    return null;
  }
}

export async function subscribeToStudyPush(): Promise<SubscribePushResult> {
  if (typeof window === 'undefined') {
    return {
      ok: false,
      code: 'unsupported',
      message: 'Las notificaciones push solo funcionan en el navegador.',
    };
  }

  const ios = isIosDevice();
  if (ios && !isStandalonePwa()) {
    return {
      ok: false,
      code: 'ios_install_required',
      message:
        'En iPhone/iPad debes tocar Compartir → «Agregar a inicio» y abrir Duolanguage desde el icono instalado para recibir notificaciones.',
    };
  }

  if (!isWebPushSupported()) {
    return {
      ok: false,
      code: 'unsupported',
      message:
        'Este navegador no soporta notificaciones push en segundo plano.',
    };
  }

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) {
    return {
      ok: false,
      code: 'missing_vapid',
      message:
        'Falta configurar NEXT_PUBLIC_VAPID_PUBLIC_KEY en las variables de entorno para activar notificaciones push reales.',
    };
  }

  try {
    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      return {
        ok: false,
        code: 'permission_denied',
        message:
          'Permiso de notificaciones bloqueado. Actívalo en los ajustes del navegador o de tu celular.',
      };
    }

    const registration = await ensureServiceWorkerRegistration();
    if (!registration?.pushManager) {
      return {
        ok: false,
        code: 'unsupported',
        message:
          'No se pudo inicializar el Service Worker para suscribirse a notificaciones.',
      };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
      });
    }

    const jsonSubscription = subscription.toJSON();
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: jsonSubscription }),
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      return {
        ok: false,
        code: 'error',
        message:
          body?.error ?? 'No se pudo guardar la suscripción en tu cuenta.',
      };
    }

    return { ok: true, subscription: jsonSubscription };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'No se pudieron activar las notificaciones push.';
    return { ok: false, code: 'error', message };
  }
}

export async function unsubscribeFromStudyPush(): Promise<void> {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker
      .getRegistration('/')
      .catch(() => undefined);
    const subscription = await registration?.pushManager
      ?.getSubscription()
      .catch(() => null);
    if (subscription) {
      await subscription.unsubscribe().catch(() => undefined);
    }
  }

  await fetch('/api/push/subscribe', {
    method: 'DELETE',
  }).catch(() => undefined);
}

export async function sendTestPushNotification(): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      message?: string;
      error?: string;
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        message:
          body?.error ?? 'No se pudo enviar la notificación de prueba.',
      };
    }

    return {
      ok: true,
      message:
        body?.message ??
        'Notificación enviada. Debería aparecer en tu celular en segundos.',
    };
  } catch {
    return {
      ok: false,
      message: 'Sin conexión para enviar la notificación de prueba.',
    };
  }
}
