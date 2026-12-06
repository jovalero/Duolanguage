import { createClient } from './supabase/client';

export const PENDING_ATTEMPTS_STORAGE_KEY = 'duolanguage:pending-attempts:v1';
export const LAST_EXERCISE_OUTCOMES_STORAGE_KEY =
  'duolanguage:last-exercise-outcomes:v1';
export const GRAMMAR_UPDATED_EVENT = 'duolanguage:grammar-updated';

export interface PendingAttemptItem {
  clientId: string;
  exerciseId: string;
  answer: string;
  isCorrect: boolean;
  durationMs: number;
  createdAt: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AttemptSubmitInput {
  exerciseId: string;
  answer: string;
  isCorrect: boolean;
  durationMs: number;
}

export type AttemptSender = (item: PendingAttemptItem) => Promise<boolean>;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `att_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function emitGrammarUpdated(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(GRAMMAR_UPDATED_EVENT));
  } catch {
    // Ignore custom event dispatch failures
  }
}

export function readPendingAttempts(
  storage: StorageLike | null = getDefaultStorage()
): PendingAttemptItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(PENDING_ATTEMPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingAttemptItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as PendingAttemptItem).clientId === 'string' &&
            typeof (item as PendingAttemptItem).exerciseId === 'string' &&
            typeof (item as PendingAttemptItem).answer === 'string' &&
            typeof (item as PendingAttemptItem).isCorrect === 'boolean' &&
            typeof (item as PendingAttemptItem).durationMs === 'number'
        )
    );
  } catch {
    return [];
  }
}

export function writePendingAttempts(
  items: ReadonlyArray<PendingAttemptItem>,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    if (items.length === 0) {
      storage.removeItem(PENDING_ATTEMPTS_STORAGE_KEY);
      return;
    }
    storage.setItem(PENDING_ATTEMPTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota/storage errors
  }
}

export function enqueuePendingAttempt(
  input: AttemptSubmitInput,
  storage: StorageLike | null = getDefaultStorage(),
  nowIso: string = new Date().toISOString()
): PendingAttemptItem {
  const safeDuration = Math.max(0, Math.round(input.durationMs));
  const item: PendingAttemptItem = {
    clientId: generateClientId(),
    exerciseId: input.exerciseId,
    answer: input.answer,
    isCorrect: input.isCorrect,
    durationMs: safeDuration,
    createdAt: nowIso,
  };

  const current = readPendingAttempts(storage);
  writePendingAttempts([...current, item], storage);
  return item;
}

export function removePendingAttemptById(
  clientId: string,
  storage: StorageLike | null = getDefaultStorage()
): void {
  const current = readPendingAttempts(storage);
  const next = current.filter((item) => item.clientId !== clientId);
  writePendingAttempts(next, storage);
}

/**
 * Procesa la cola pendiente en orden FIFO. Elimina de la cola ÚNICAMENTE
 * los intentos que `sender` confirme con `true`.
 */
export async function flushPendingAttemptsWithSender(
  storage: StorageLike | null,
  sender: AttemptSender
): Promise<{ sentCount: number; remainingCount: number }> {
  const queue = readPendingAttempts(storage);
  if (queue.length === 0) {
    return { sentCount: 0, remainingCount: 0 };
  }

  let sentCount = 0;

  for (const item of queue) {
    let ok = false;
    try {
      ok = await sender(item);
    } catch {
      ok = false;
    }

    if (ok) {
      sentCount += 1;
      removePendingAttemptById(item.clientId, storage);
    } else {
      // Stop on transient network failure and retain remaining items in order
      break;
    }
  }

  const remainingCount = readPendingAttempts(storage).length;
  return { sentCount, remainingCount };
}

/**
 * Guarda localmente el último resultado por ejercicio (útil en modo invitado o sin conexión
 * para priorizar los fallados la última vez en la práctica dirigida).
 */
export function recordLocalExerciseOutcome(
  exerciseId: string,
  isCorrect: boolean,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const raw = storage.getItem(LAST_EXERCISE_OUTCOMES_STORAGE_KEY);
    const map: Record<string, boolean> =
      raw && typeof JSON.parse(raw) === 'object' && JSON.parse(raw) !== null
        ? (JSON.parse(raw) as Record<string, boolean>)
        : {};
    map[exerciseId] = isCorrect;
    storage.setItem(LAST_EXERCISE_OUTCOMES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function readLocalExerciseOutcomes(
  storage: StorageLike | null = getDefaultStorage()
): Map<string, boolean> {
  const result = new Map<string, boolean>();
  if (!storage) return result;
  try {
    const raw = storage.getItem(LAST_EXERCISE_OUTCOMES_STORAGE_KEY);
    if (!raw) return result;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return result;
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val === 'boolean') {
        result.set(key, val);
      }
    }
  } catch {
    // Ignore malformed JSON
  }
  return result;
}

let flushInFlightPromise: Promise<number> | null = null;

async function sendAttemptViaSupabaseRpc(
  item: Pick<
    PendingAttemptItem,
    'exerciseId' | 'answer' | 'isCorrect' | 'durationMs'
  >
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  try {
    const supabase = createClient();
    const { error } = await supabase.rpc('register_attempt', {
      p_exercise_id: item.exerciseId,
      p_answer: item.answer,
      p_is_correct: item.isCorrect,
      p_duration_ms: Math.max(0, Math.round(item.durationMs)),
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Reintenta enviar los intentos pendientes en segundo plano cuando hay sesión y conexión.
 */
export function flushPendingAttemptsInBackground(): Promise<number> {
  if (typeof window === 'undefined') return Promise.resolve(0);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.resolve(0);
  }
  if (flushInFlightPromise) {
    return flushInFlightPromise;
  }

  flushInFlightPromise = (async () => {
    try {
      const storage = getDefaultStorage();
      if (readPendingAttempts(storage).length === 0) {
        return 0;
      }

      const supabase = createClient();
      const { data } = await supabase.auth.getSession().catch(() => ({
        data: { session: null },
      }));
      if (!data.session) {
        return 0;
      }

      const { sentCount } = await flushPendingAttemptsWithSender(
        storage,
        sendAttemptViaSupabaseRpc
      );
      if (sentCount > 0) {
        emitGrammarUpdated();
      }
      return sentCount;
    } finally {
      flushInFlightPromise = null;
    }
  })();

  return flushInFlightPromise;
}

/**
 * Registra un intento de ejercicio sin bloquear nunca la interfaz:
 * - Intenta llamar a `register_attempt` inmediatamente.
 * - Si no hay conexión o la llamada falla, lo encola en localStorage y solo lo borra
 *   cuando se envíe con éxito en un reintento posterior.
 */
export function submitAttemptNonBlocking(input: AttemptSubmitInput): void {
  const safeDuration = Math.max(0, Math.round(input.durationMs));
  recordLocalExerciseOutcome(input.exerciseId, input.isCorrect);

  void (async () => {
    const sent = await sendAttemptViaSupabaseRpc({
      exerciseId: input.exerciseId,
      answer: input.answer,
      isCorrect: input.isCorrect,
      durationMs: safeDuration,
    });

    if (sent) {
      emitGrammarUpdated();
      void flushPendingAttemptsInBackground();
      return;
    }

    enqueuePendingAttempt({
      exerciseId: input.exerciseId,
      answer: input.answer,
      isCorrect: input.isCorrect,
      durationMs: safeDuration,
    });
  })();
}
