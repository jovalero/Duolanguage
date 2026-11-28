export function getLocalIsoDate(timeZone = 'America/Argentina/Buenos_Aires'): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function computeNextStreak(
  currentStreak: number,
  lastActivityDate: string | null,
  todayIso: string
): { streakCount: number; lastActivityDate: string } {
  if (lastActivityDate === todayIso) {
    return {
      streakCount: Math.max(1, currentStreak),
      lastActivityDate: todayIso,
    };
  }

  if (lastActivityDate) {
    const last = new Date(`${lastActivityDate}T00:00:00Z`);
    const today = new Date(`${todayIso}T00:00:00Z`);
    const diffDays = Math.round(
      (today.getTime() - last.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays === 1) {
      return {
        streakCount: currentStreak + 1,
        lastActivityDate: todayIso,
      };
    }
  }

  return {
    streakCount: 1,
    lastActivityDate: todayIso,
  };
}
