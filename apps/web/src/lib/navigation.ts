import { getLocalIsoDate } from './streak';

export type NavTabId = 'learn' | 'cards' | 'notes' | 'grammar' | 'games';

export interface NavItemConfig {
  id: NavTabId;
  href: '/' | '/fichas' | '/notas' | '/gramatica' | '/juegos';
}

export const NAV_ITEMS: readonly NavItemConfig[] = [
  { id: 'learn', href: '/' },
  { id: 'cards', href: '/fichas' },
  { id: 'notes', href: '/notas' },
  { id: 'grammar', href: '/gramatica' },
  { id: 'games', href: '/juegos' },
] as const;

export function isNavRouteActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function formatLevelProgress(
  completedCount: number,
  totalLessons: number,
  lessonsWord = 'lecciones'
): {
  pct: number;
  fullText: string;
  shortText: string;
} {
  const safeCompleted = Math.max(0, completedCount);
  const safeTotal = Math.max(0, totalLessons);
  const pct =
    safeTotal > 0
      ? Math.min(100, Math.round((safeCompleted / safeTotal) * 100))
      : 0;

  return {
    pct,
    fullText: `${safeCompleted}/${safeTotal} ${lessonsWord} · ${pct}%`,
    shortText: `${safeCompleted}/${safeTotal} · ${pct}%`,
  };
}

export function getUserInitials(email: string | null | undefined): string {
  if (!email) return 'U';
  const localPart = email.split('@')[0]?.trim() ?? '';
  if (!localPart) return 'U';

  const parts = localPart
    .split(/[._+-]+/)
    .map((segment) => segment.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((segment) => segment.length > 0);

  if (parts.length >= 2) {
    return `${parts[0]![0]!}${parts[1]![0]!}`.toUpperCase();
  }

  const lettersOnly = localPart.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length >= 2) {
    return lettersOnly.slice(0, 2).toUpperCase();
  }
  if (lettersOnly.length === 1) {
    return lettersOnly.toUpperCase();
  }

  return localPart.slice(0, 2).toUpperCase() || 'U';
}

function formatDateInTimeZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function computeDailyGoalProgress(params: {
  completedTimestamps: ReadonlyArray<string | null | undefined>;
  lastActivityDate?: string | null;
  timeZone?: string;
  dailyTarget?: number;
  todayIso?: string;
}): {
  completedToday: number;
  dailyTarget: number;
  pct: number;
  isCompleted: boolean;
} {
  const timeZone = params.timeZone ?? 'America/Argentina/Buenos_Aires';
  const dailyTarget = Math.max(1, params.dailyTarget ?? 1);
  const todayIso = params.todayIso ?? getLocalIsoDate(timeZone);

  let completedToday = 0;
  for (const rawTs of params.completedTimestamps) {
    if (!rawTs) continue;
    const parsed = new Date(rawTs);
    if (Number.isNaN(parsed.getTime())) continue;
    if (formatDateInTimeZone(parsed, timeZone) === todayIso) {
      completedToday += 1;
    }
  }

  if (completedToday === 0 && params.lastActivityDate === todayIso) {
    completedToday = 1;
  }

  const pct = Math.min(100, Math.round((completedToday / dailyTarget) * 100));
  return {
    completedToday,
    dailyTarget,
    pct,
    isCompleted: completedToday >= dailyTarget,
  };
}
