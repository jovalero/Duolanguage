'use client';

import { createClient } from '@/lib/supabase/client';
import type {
  NotePracticeCount,
  NotePracticeDirection,
  NotePracticeSource,
} from '@duolanguage/shared';

export const PENDING_NOTE_RESULTS_KEY = 'duolanguage:pending-note-results:v1';
export const NOTE_PRACTICE_PREFS_KEY = 'duolanguage:note-practice-prefs:v1';

export interface NotePracticeResultItem {
  id: string;
  correct: boolean;
}

export interface NotePracticePrefs {
  source: NotePracticeSource;
  count: NotePracticeCount;
  direction: NotePracticeDirection;
  autoplayAudio: boolean;
  soundEffect: boolean;
}

export const DEFAULT_NOTE_PRACTICE_PREFS: NotePracticePrefs = {
  source: 'today',
  count: 10,
  direction: 'en-es',
  autoplayAudio: true,
  soundEffect: false,
};

export function readNotePracticePrefs(): NotePracticePrefs {
  if (typeof window === 'undefined') return DEFAULT_NOTE_PRACTICE_PREFS;
  try {
    const raw = window.localStorage.getItem(NOTE_PRACTICE_PREFS_KEY);
    if (!raw) return DEFAULT_NOTE_PRACTICE_PREFS;
    const p = JSON.parse(raw) as Partial<NotePracticePrefs>;
    return {
      source:
        p.source === 'today' ||
        p.source === 'last7' ||
        p.source === 'all' ||
        p.source === 'difficult'
          ? p.source
          : 'today',
      count: p.count === 10 || p.count === 20 || p.count === 'all' ? p.count : 10,
      direction: p.direction === 'es-en' ? 'es-en' : 'en-es',
      autoplayAudio:
        typeof p.autoplayAudio === 'boolean' ? p.autoplayAudio : true,
      soundEffect: typeof p.soundEffect === 'boolean' ? p.soundEffect : false,
    };
  } catch {
    return DEFAULT_NOTE_PRACTICE_PREFS;
  }
}

export function writeNotePracticePrefs(prefs: NotePracticePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTE_PRACTICE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueuePendingNoteResults(
  items: ReadonlyArray<NotePracticeResultItem>
): void {
  if (typeof window === 'undefined' || items.length === 0) return;
  try {
    const raw = window.localStorage.getItem(PENDING_NOTE_RESULTS_KEY);
    const prev: NotePracticeResultItem[] = raw
      ? (JSON.parse(raw) as NotePracticeResultItem[])
      : [];
    window.localStorage.setItem(
      PENDING_NOTE_RESULTS_KEY,
      JSON.stringify([...prev, ...items])
    );
  } catch {
    // Ignore
  }
}

export async function submitOrQueueNoteResults(
  items: ReadonlyArray<NotePracticeResultItem>
): Promise<boolean> {
  if (items.length === 0) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueuePendingNoteResults(items);
    return false;
  }

  try {
    const supabase = createClient();
    const { error } = await supabase.rpc('record_note_results', {
      p_results: items as unknown as never,
    });
    if (error) {
      enqueuePendingNoteResults(items);
      return false;
    }
    return true;
  } catch {
    enqueuePendingNoteResults(items);
    return false;
  }
}

export async function flushPendingNoteResults(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  let pending: NotePracticeResultItem[] = [];
  try {
    const raw = window.localStorage.getItem(PENDING_NOTE_RESULTS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return;
    pending = parsed as NotePracticeResultItem[];
  } catch {
    return;
  }

  try {
    const supabase = createClient();
    const { error } = await supabase.rpc('record_note_results', {
      p_results: pending as unknown as never,
    });
    if (!error) {
      window.localStorage.removeItem(PENDING_NOTE_RESULTS_KEY);
    }
  } catch {
    // Keep in queue for next online event
  }
}

export function playSuccessChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  } catch {
    // Ignore Web Audio errors
  }
}
