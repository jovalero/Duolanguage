export interface WordNoteRecord {
  id: string;
  user_id?: string;
  word: string;
  translation: string;
  example: string | null;
  word_norm?: string;
  times_correct: number;
  times_wrong: number;
  streak_correct: number;
  last_practiced_at: string | null;
  created_at: string;
  updated_at?: string;
}

export type NotePracticeDirection = 'en-es' | 'es-en';
export type NoteAnswerStatus = 'correct' | 'near' | 'wrong';

export interface NoteAnswerCheckResult {
  status: NoteAnswerStatus;
  isAccepted: boolean;
  /** Forma esperada más cercana (con tildes/ortografía original) para mostrar en "Casi" */
  matchedExpected: string;
  /** Todas las variantes aceptadas */
  allAccepted: string[];
  /** Si la única diferencia fueron tildes/diacríticos */
  accentOnlyDiff: boolean;
}

export type NoteListFilter = 'all' | 'today' | 'last7' | 'difficult';
export type NoteListSort = 'recent' | 'alpha';

export type NotePracticeSource = 'today' | 'last7' | 'all' | 'difficult';
export type NotePracticeCount = 10 | 20 | 'all';

const SPANISH_ARTICLES = [
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
] as const;

const ENGLISH_ARTICLES_AND_TO = ['the', 'a', 'an', 'to'] as const;

export function cleanNoteText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u02BC`´]/g, "'")
    .trim()
    .replace(/\s+/g, ' ');
}

export function stripDiacritics(raw: string): string {
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeBase(raw: string, stripAccents: boolean): string {
  let text = cleanNoteText(raw).toLowerCase();
  if (stripAccents) {
    text = stripDiacritics(text);
  }
  return text
    .replace(/[¡!¿?.,;:()[\]{}"«»“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLeadingPrefix(
  normalized: string,
  prefixes: readonly string[]
): string {
  for (const p of prefixes) {
    if (normalized.startsWith(`${p} `)) {
      return normalized.slice(p.length + 1).trim();
    }
  }
  return normalized;
}

function editDistance(a: string, b: string): number {
  const s = Array.from(a);
  const t = Array.from(b);
  const n = s.length;
  const m = t.length;
  if (n === 0) return m;
  if (m === 0) return n;

  let prev = new Array<number>(m + 1);
  let curr = new Array<number>(m + 1);
  for (let j = 0; j <= m; j += 1) prev[j] = j;

  for (let i = 1; i <= n; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= m; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[m]!;
}

/**
 * Extrae todas las respuestas válidas de una nota:
 * - Separa por coma `,`, barra `/` o punto y coma `;`
 * - Incluye también la variante sin contenido entre paréntesis
 */
export function splitNoteVariants(raw: string): string[] {
  const parts = raw
    .split(/[,/;]+/)
    .map((p) => cleanNoteText(p))
    .filter(Boolean);

  const out: string[] = [];
  const seen = new Set<string>();

  for (const part of parts) {
    if (!seen.has(part)) {
      seen.add(part);
      out.push(part);
    }
    const withoutParens = cleanNoteText(part.replace(/\([^)]*\)/g, ''));
    if (withoutParens && !seen.has(withoutParens)) {
      seen.add(withoutParens);
      out.push(withoutParens);
    }
  }

  return out;
}

/**
 * Comparación de respuestas para Notas (bidireccional):
 * - Normaliza minúsculas, puntuación, espacios y tildes.
 * - Ignora artículo inicial en español (el/la/los/las/un/una/unos/unas)
 *   y en inglés (the/a/an/to).
 * - Acepta múltiples traducciones (, / ;) y variantes sin paréntesis.
 * - Si la única diferencia son tildes -> 'near' ("casi") mostrando la forma con tilde.
 * - Tolerancia tipográfica: 1 error para 5-8 letras, 2 para >=9 letras, 0 para <5 letras.
 */
export function checkNoteAnswer(
  givenRaw: string,
  expectedRaw: string,
  direction: NotePracticeDirection
): NoteAnswerCheckResult {
  const allAccepted = splitNoteVariants(expectedRaw);
  const fallbackExpected = allAccepted[0] ?? cleanNoteText(expectedRaw);

  const prefixes =
    direction === 'en-es' ? SPANISH_ARTICLES : ENGLISH_ARTICLES_AND_TO;

  const givenWithAccents = stripLeadingPrefix(
    normalizeBase(givenRaw, false),
    prefixes
  );
  const givenNoAccents = stripLeadingPrefix(
    normalizeBase(givenRaw, true),
    prefixes
  );

  if (!givenNoAccents) {
    return {
      status: 'wrong',
      isAccepted: false,
      matchedExpected: fallbackExpected,
      allAccepted,
      accentOnlyDiff: false,
    };
  }

  // 1. Exact match (with accents)
  for (const candidate of allAccepted) {
    const expWithAccents = stripLeadingPrefix(
      normalizeBase(candidate, false),
      prefixes
    );
    if (givenWithAccents === expWithAccents) {
      return {
        status: 'correct',
        isAccepted: true,
        matchedExpected: candidate,
        allAccepted,
        accentOnlyDiff: false,
      };
    }
  }

  // 2. Accent-only difference -> "casi"
  for (const candidate of allAccepted) {
    const expNoAccents = stripLeadingPrefix(
      normalizeBase(candidate, true),
      prefixes
    );
    if (givenNoAccents === expNoAccents) {
      return {
        status: 'near',
        isAccepted: true,
        matchedExpected: candidate,
        allAccepted,
        accentOnlyDiff: true,
      };
    }
  }

  // 3. Typo tolerance: 1 for 5..8 chars, 2 for >=9 chars, 0 for <5 chars
  let bestMatch: { candidate: string; dist: number } | null = null;
  for (const candidate of allAccepted) {
    const expNoAccents = stripLeadingPrefix(
      normalizeBase(candidate, true),
      prefixes
    );
    const len = Array.from(expNoAccents).length;
    const maxAllowed = len >= 9 ? 2 : len >= 5 ? 1 : 0;
    if (maxAllowed === 0) continue;

    const dist = editDistance(givenNoAccents, expNoAccents);
    if (dist <= maxAllowed) {
      if (!bestMatch || dist < bestMatch.dist) {
        bestMatch = { candidate, dist };
      }
    }
  }

  if (bestMatch) {
    return {
      status: 'near',
      isAccepted: true,
      matchedExpected: bestMatch.candidate,
      allAccepted,
      accentOnlyDiff: false,
    };
  }

  return {
    status: 'wrong',
    isAccepted: false,
    matchedExpected: fallbackExpected,
    allAccepted,
    accentOnlyDiff: false,
  };
}

// =============================================================================
// Study Day (Timezone + 4:00 AM start) & Grouping
// =============================================================================

export function getStudyDayKey(
  dateInput: Date | string,
  timeZone = 'America/Argentina/Buenos_Aires',
  dayStartsAtHour = 4
): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) {
    return '1970-01-01';
  }

  // Shift back by dayStartsAtHour so 00:00..03:59 belongs to the previous study day
  const shifted = new Date(date.getTime() - dayStartsAtHour * 3_600_000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(shifted);
  } catch {
    return shifted.toISOString().slice(0, 10);
  }
}

export function addDaysToIsoKey(dayKey: string, deltaDays: number): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function formatStudyDayHeadingEs(
  dayKey: string,
  todayKey: string
): string {
  if (dayKey === todayKey) return 'Hoy';
  if (dayKey === addDaysToIsoKey(todayKey, -1)) return 'Ayer';

  const d = new Date(`${dayKey}T12:00:00Z`);
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'long',
    }).format(d);
  } catch {
    return dayKey;
  }
}

export function isDifficultNote(
  note: Pick<WordNoteRecord, 'times_correct' | 'times_wrong' | 'streak_correct'>
): boolean {
  if (note.times_wrong > note.times_correct) return true;
  return note.streak_correct < 2 && note.times_wrong >= 1;
}

export function filterAndSortNotes(params: {
  notes: ReadonlyArray<WordNoteRecord>;
  search: string;
  filter: NoteListFilter;
  sort: NoteListSort;
  timeZone?: string;
  dayStartsAtHour?: number;
  now?: Date;
}): WordNoteRecord[] {
  const tz = params.timeZone ?? 'America/Argentina/Buenos_Aires';
  const startHour = params.dayStartsAtHour ?? 4;
  const now = params.now ?? new Date();
  const todayKey = getStudyDayKey(now, tz, startHour);
  const sevenDaysAgoKey = addDaysToIsoKey(todayKey, -6);

  const q = stripDiacritics(cleanNoteText(params.search).toLowerCase());

  const filtered = params.notes.filter((note) => {
    if (q) {
      const hay = stripDiacritics(
        `${note.word} ${note.translation}`.toLowerCase()
      );
      if (!hay.includes(q)) return false;
    }

    if (params.filter === 'today') {
      return getStudyDayKey(note.created_at, tz, startHour) === todayKey;
    }
    if (params.filter === 'last7') {
      return getStudyDayKey(note.created_at, tz, startHour) >= sevenDaysAgoKey;
    }
    if (params.filter === 'difficult') {
      return isDifficultNote(note);
    }
    return true;
  });

  if (params.sort === 'alpha') {
    return [...filtered].sort((a, b) =>
      a.word.localeCompare(b.word, 'en', { sensitivity: 'base' })
    );
  }

  return [...filtered].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export interface NoteDayGroup {
  dayKey: string;
  heading: string;
  items: WordNoteRecord[];
}

export function groupNotesByStudyDay(
  notes: ReadonlyArray<WordNoteRecord>,
  timeZone = 'America/Argentina/Buenos_Aires',
  dayStartsAtHour = 4,
  now: Date = new Date()
): NoteDayGroup[] {
  const todayKey = getStudyDayKey(now, timeZone, dayStartsAtHour);
  const groups = new Map<string, WordNoteRecord[]>();

  for (const note of notes) {
    const key = getStudyDayKey(note.created_at, timeZone, dayStartsAtHour);
    const arr = groups.get(key) ?? [];
    arr.push(note);
    groups.set(key, arr);
  }

  return Array.from(groups.entries()).map(([dayKey, items]) => ({
    dayKey,
    heading: formatStudyDayHeadingEs(dayKey, todayKey),
    items,
  }));
}

// =============================================================================
// Duplicates, Merging & Bulk ("Varias") Parsing
// =============================================================================

export function findDuplicateNote(
  notes: ReadonlyArray<WordNoteRecord>,
  word: string,
  excludeNoteId?: string | null
): WordNoteRecord | null {
  const norm = cleanNoteText(word).toLowerCase();
  if (!norm) return null;
  return (
    notes.find(
      (n) =>
        n.id !== excludeNoteId &&
        cleanNoteText(n.word).toLowerCase() === norm
    ) ?? null
  );
}

export function mergeTranslations(
  existingRaw: string,
  addedRaw: string
): string {
  const existing = splitNoteVariants(existingRaw);
  const added = splitNoteVariants(addedRaw);
  const seen = new Set(existing.map((t) => t.toLowerCase()));
  const merged = [...existing];

  for (const item of added) {
    const lower = item.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      merged.push(item);
    }
  }

  return merged.join(', ').slice(0, 100);
}

export interface BulkNoteParsedLine {
  lineNumber: number;
  raw: string;
  word: string;
  translation: string;
  status: 'valid' | 'invalid' | 'duplicate_existing' | 'duplicate_in_batch';
}

export function parseBulkNotesInput(
  rawText: string,
  existingNotes: ReadonlyArray<WordNoteRecord>
): BulkNoteParsedLine[] {
  const lines = rawText.split(/\r?\n/);
  const existingSet = new Set(
    existingNotes.map((n) => cleanNoteText(n.word).toLowerCase())
  );
  const batchSet = new Set<string>();
  const results: BulkNoteParsedLine[] = [];

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const match = trimmed.match(/^(.+?)\s*(?:-|=)\s*(.+)$/);
    if (!match) {
      results.push({
        lineNumber: idx + 1,
        raw: trimmed,
        word: '',
        translation: '',
        status: 'invalid',
      });
      return;
    }

    const word = cleanNoteText(match[1]!);
    const translation = cleanNoteText(match[2]!);
    if (!word || !translation || word.length > 60 || translation.length > 100) {
      results.push({
        lineNumber: idx + 1,
        raw: trimmed,
        word,
        translation,
        status: 'invalid',
      });
      return;
    }

    const norm = word.toLowerCase();
    if (existingSet.has(norm)) {
      results.push({
        lineNumber: idx + 1,
        raw: trimmed,
        word,
        translation,
        status: 'duplicate_existing',
      });
      return;
    }

    if (batchSet.has(norm)) {
      results.push({
        lineNumber: idx + 1,
        raw: trimmed,
        word,
        translation,
        status: 'duplicate_in_batch',
      });
      return;
    }

    batchSet.add(norm);
    results.push({
      lineNumber: idx + 1,
      raw: trimmed,
      word,
      translation,
      status: 'valid',
    });
  });

  return results;
}

// =============================================================================
// Practice Session Builder, Requeue (3..5 later, max 2), First-Attempt Stats
// =============================================================================

export function buildNotePracticeSession(params: {
  notes: ReadonlyArray<WordNoteRecord>;
  source: NotePracticeSource;
  count: NotePracticeCount;
  timeZone?: string;
  dayStartsAtHour?: number;
  now?: Date;
  rng?: () => number;
}): WordNoteRecord[] {
  const rng = params.rng ?? Math.random;
  const tz = params.timeZone ?? 'America/Argentina/Buenos_Aires';
  const startHour = params.dayStartsAtHour ?? 4;
  const now = params.now ?? new Date();
  const todayKey = getStudyDayKey(now, tz, startHour);
  const sevenDaysAgoKey = addDaysToIsoKey(todayKey, -6);

  let pool: WordNoteRecord[];
  if (params.source === 'today') {
    pool = params.notes.filter(
      (n) => getStudyDayKey(n.created_at, tz, startHour) === todayKey
    );
  } else if (params.source === 'last7') {
    pool = params.notes.filter(
      (n) => getStudyDayKey(n.created_at, tz, startHour) >= sevenDaysAgoKey
    );
  } else if (params.source === 'difficult') {
    pool = params.notes.filter((n) => isDifficultNote(n));
  } else {
    pool = [...params.notes];
  }

  // Shuffle pool with Fisher-Yates
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }

  if (params.count === 'all') {
    return shuffled;
  }
  return shuffled.slice(0, params.count);
}

export interface PracticeQueueEntry {
  note: WordNoteRecord;
  reappearCount: number;
}

/**
 * Inserta una palabra fallada de 3 a 5 posiciones más adelante en la cola,
 * hasta un máximo de 2 reapariciones.
 */
export function scheduleRequeueAfterError(
  remainingQueue: ReadonlyArray<PracticeQueueEntry>,
  entry: PracticeQueueEntry,
  rng: () => number = Math.random
): PracticeQueueEntry[] {
  if (entry.reappearCount >= 2) {
    return [...remainingQueue];
  }
  const offset = 3 + Math.floor(rng() * 3); // 3, 4 o 5
  const insertAt = Math.min(remainingQueue.length, offset);
  const next = [...remainingQueue];
  next.splice(insertAt, 0, {
    note: entry.note,
    reappearCount: entry.reappearCount + 1,
  });
  return next;
}

/**
 * Registra únicamente el primer intento de cada palabra en la sesión.
 */
export function recordFirstAttemptStat(
  firstAttemptById: Map<string, boolean>,
  noteId: string,
  correct: boolean
): void {
  if (!firstAttemptById.has(noteId)) {
    firstAttemptById.set(noteId, correct);
  }
}
