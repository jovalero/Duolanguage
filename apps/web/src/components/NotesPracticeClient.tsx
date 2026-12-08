'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Turtle,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  addDaysToIsoKey,
  buildNotePracticeSession,
  checkNoteAnswer,
  getStudyDayKey,
  isDifficultNote,
  recordFirstAttemptStat,
  scheduleRequeueAfterError,
  type NoteAnswerCheckResult,
  type NotePracticeCount,
  type NotePracticeDirection,
  type NotePracticeSource,
  type PracticeQueueEntry,
  type WordNoteRecord,
} from '@duolanguage/shared';
import { buildFirstLetterHint, computeHighlightDiff } from '@/lib/flashcards';
import { playEnglishAudio, stopAudio, warmUpSpeechVoices } from '@/lib/audio';
import {
  playSuccessChime,
  readNotePracticePrefs,
  submitOrQueueNoteResults,
  writeNotePracticePrefs,
  type NotePracticePrefs,
  type NotePracticeResultItem,
} from '@/lib/notes-queue';
import { notasEs } from '@/i18n/notas-es';
import { NotesGuestGate } from './NotesGuestGate';

export interface NotesPracticeClientProps {
  userId: string | null;
  timeZone: string;
  dayStartsAtHour: number;
  initialNotes: WordNoteRecord[];
}

export function NotePracticeFeedbackPanel({
  note,
  typedAnswer,
  dontKnow,
  result,
  direction,
  onSpeakWord,
}: {
  note: WordNoteRecord;
  typedAnswer: string;
  dontKnow: boolean;
  result: NoteAnswerCheckResult;
  direction: NotePracticeDirection;
  onSpeakWord: () => void;
}) {
  const diff = useMemo(() => {
    if (dontKnow || result.status === 'correct') return null;
    return computeHighlightDiff(typedAnswer, result.matchedExpected);
  }, [dontKnow, result.matchedExpected, result.status, typedAnswer]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mx-auto mt-4 w-full max-w-md rounded-2xl border p-4 ${
        result.status === 'correct'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
          : result.status === 'near'
            ? 'border-amber-200 bg-amber-50 text-amber-950'
            : 'border-rose-200 bg-rose-50 text-rose-950'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {result.status === 'correct' ? (
              <CheckCircle2
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-emerald-600"
              />
            ) : result.status === 'near' ? (
              <AlertTriangle
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-amber-600"
              />
            ) : (
              <XCircle
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-rose-600"
              />
            )}
            <p className="text-base font-extrabold">
              {result.status === 'correct'
                ? notasEs.practice.goodTitle
                : result.status === 'near'
                  ? notasEs.practice.nearTitle(result.matchedExpected)
                  : notasEs.practice.wrongTitle}
            </p>
          </div>

          <p className="mt-1.5 text-sm font-extrabold text-slate-900">
            {note.word}
          </p>

          {diff && !dontKnow && typedAnswer.trim().length > 0 ? (
            <div className="mt-2 space-y-1 text-xs">
              <p>
                <span className="mr-1.5 font-semibold text-slate-600">
                  {notasEs.practice.youWroteLabel}:
                </span>
                <span className="font-mono font-bold">
                  {diff.givenSegments.map((seg, idx) =>
                    seg.changed ? (
                      <mark
                        key={idx}
                        className="rounded bg-rose-100 px-0.5 text-rose-950 underline"
                      >
                        {seg.text}
                      </mark>
                    ) : (
                      <span key={idx}>{seg.text}</span>
                    )
                  )}
                </span>
              </p>
            </div>
          ) : null}

          <p className="mt-1.5 text-xs text-slate-700">
            <span className="font-semibold">
              {notasEs.practice.acceptedLabel}:{' '}
            </span>
            <span className="font-bold">
              {direction === 'en-es' ? note.translation : note.word}
            </span>
          </p>

          {note.example ? (
            <p className="mt-2 border-t border-slate-200/70 pt-2 text-xs italic text-slate-600">
              {note.example}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onSpeakWord}
          aria-label={notasEs.home.listenAria(note.word)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/85 text-emerald-700 shadow-2xs transition hover:bg-white"
        >
          <Volume2 aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export function NotesPracticeClient({
  userId,
  timeZone,
  dayStartsAtHour,
  initialNotes,
}: NotesPracticeClientProps) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<NotePracticePrefs>(() =>
    readNotePracticePrefs()
  );

  const [phase, setPhase] = useState<'setup' | 'playing' | 'finished'>('setup');
  const [queue, setQueue] = useState<PracticeQueueEntry[]>([]);
  const [totalInitial, setTotalInitial] = useState(0);
  const [completedUniqueCount, setCompletedUniqueCount] = useState(0);

  const [typedAnswer, setTypedAnswer] = useState('');
  const [hintUsed, setHintUsed] = useState(false);
  const [dontKnow, setDontKnow] = useState(false);
  const [checkResult, setCheckResult] = useState<NoteAnswerCheckResult | null>(
    null
  );
  const [countdownActive, setCountdownActive] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  // First-attempt tracking for DB stats (one entry per practiced word)
  const firstAttemptRef = useRef<Map<string, boolean>>(new Map());
  const sessionNotesRef = useRef<Map<string, WordNoteRecord>>(new Map());
  const resultsSubmittedRef = useRef(false);
  const autoPlayedNoteIdRef = useRef<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);

  // visualViewport keyboard pinning
  const [visualBox, setVisualBox] = useState<{
    height: number;
    offsetTop: number;
  } | null>(null);

  useEffect(() => {
    warmUpSpeechVoices();
    setPrefs(readNotePracticePrefs());
    return () => {
      stopAudio();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const syncViewport = () => {
      if (vv) {
        setVisualBox({
          height: Math.round(vv.height),
          offsetTop: Math.round(vv.offsetTop),
        });
      } else {
        setVisualBox({ height: window.innerHeight, offsetTop: 0 });
      }
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
    };
  }, []);

  const sourceCounts = useMemo(() => {
    const now = new Date();
    const todayKey = getStudyDayKey(now, timeZone, dayStartsAtHour);
    const sevenDaysAgo = addDaysToIsoKey(todayKey, -6);

    let today = 0;
    let last7 = 0;
    let difficult = 0;

    for (const n of initialNotes) {
      const k = getStudyDayKey(n.created_at, timeZone, dayStartsAtHour);
      if (k === todayKey) today += 1;
      if (k >= sevenDaysAgo) last7 += 1;
      if (isDifficultNote(n)) difficult += 1;
    }

    return {
      today,
      last7,
      all: initialNotes.length,
      difficult,
    } satisfies Record<NotePracticeSource, number>;
  }, [dayStartsAtHour, initialNotes, timeZone]);

  const currentEntry = queue[0] ?? null;

  const flushSessionResults = useCallback(() => {
    if (resultsSubmittedRef.current) return;
    const entries: NotePracticeResultItem[] = [];
    for (const [id, correct] of firstAttemptRef.current.entries()) {
      entries.push({ id, correct });
    }
    if (entries.length === 0) return;
    resultsSubmittedRef.current = true;
    void submitOrQueueNoteResults(entries);
  }, []);

  const startSession = useCallback(
    (customNotes?: WordNoteRecord[]) => {
      const selected = customNotes
        ? [...customNotes]
        : buildNotePracticeSession({
            notes: initialNotes,
            source: prefs.source,
            count: prefs.count,
            timeZone,
            dayStartsAtHour,
          });

      if (selected.length === 0) return;

      firstAttemptRef.current = new Map();
      sessionNotesRef.current = new Map(selected.map((n) => [n.id, n]));
      resultsSubmittedRef.current = false;
      autoPlayedNoteIdRef.current = null;

      setQueue(selected.map((note) => ({ note, reappearCount: 0 })));
      setTotalInitial(selected.length);
      setCompletedUniqueCount(0);
      setTypedAnswer('');
      setHintUsed(false);
      setDontKnow(false);
      setCheckResult(null);
      setCountdownActive(false);
      setExitConfirmOpen(false);
      setPhase('playing');
    },
    [dayStartsAtHour, initialNotes, prefs.count, prefs.source, timeZone]
  );

  // Autoplay English word in en-es mode
  useEffect(() => {
    if (phase !== 'playing' || !currentEntry) return;
    if (prefs.direction !== 'en-es' || !prefs.autoplayAudio) return;
    if (autoPlayedNoteIdRef.current === currentEntry.note.id) return;

    autoPlayedNoteIdRef.current = currentEntry.note.id;
    playEnglishAudio({ text: currentEntry.note.word });
  }, [currentEntry, phase, prefs.autoplayAudio, prefs.direction]);

  // Autofocus input
  useEffect(() => {
    if (phase !== 'playing' || !currentEntry || checkResult) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 25);
    return () => window.clearTimeout(t);
  }, [checkResult, currentEntry, phase]);

  const advanceQueue = useCallback(
    (wasAccepted: boolean) => {
      if (!currentEntry) return;
      setCountdownActive(false);

      const rest = queue.slice(1);
      const nextQueue = wasAccepted
        ? rest
        : scheduleRequeueAfterError(rest, currentEntry);

      if (wasAccepted) {
        setCompletedUniqueCount((c) => Math.min(totalInitial, c + 1));
      }

      setTypedAnswer('');
      setHintUsed(false);
      setDontKnow(false);
      setCheckResult(null);
      autoPlayedNoteIdRef.current = null;

      if (nextQueue.length === 0) {
        setQueue([]);
        setPhase('finished');
        flushSessionResults();
      } else {
        setQueue(nextQueue);
      }
    },
    [currentEntry, flushSessionResults, queue, totalInitial]
  );

  // 1.2s auto-advance on correct / near
  useEffect(() => {
    if (!countdownActive || !checkResult?.isAccepted) return;
    const t = window.setTimeout(() => {
      advanceQueue(true);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [advanceQueue, checkResult, countdownActive]);

  const handleCheck = useCallback(() => {
    if (!currentEntry || checkResult || !typedAnswer.trim()) return;
    const expected =
      prefs.direction === 'en-es'
        ? currentEntry.note.translation
        : currentEntry.note.word;

    const res = checkNoteAnswer(typedAnswer, expected, prefs.direction);
    recordFirstAttemptStat(
      firstAttemptRef.current,
      currentEntry.note.id,
      res.isAccepted
    );

    setCheckResult(res);
    setDontKnow(false);

    if (res.isAccepted) {
      if (prefs.direction === 'es-en') {
        playEnglishAudio({ text: currentEntry.note.word });
      }
      if (prefs.soundEffect) {
        playSuccessChime();
      }
      setCountdownActive(true);
    } else {
      window.setTimeout(() => continueBtnRef.current?.focus(), 25);
    }
  }, [
    checkResult,
    currentEntry,
    prefs.direction,
    prefs.soundEffect,
    typedAnswer,
  ]);

  const handleDontKnow = useCallback(() => {
    if (!currentEntry || checkResult) return;
    const expected =
      prefs.direction === 'en-es'
        ? currentEntry.note.translation
        : currentEntry.note.word;

    recordFirstAttemptStat(
      firstAttemptRef.current,
      currentEntry.note.id,
      false
    );

    setDontKnow(true);
    setCheckResult({
      status: 'wrong',
      isAccepted: false,
      matchedExpected: expected,
      allAccepted: [expected],
      accentOnlyDiff: false,
    });
    window.setTimeout(() => continueBtnRef.current?.focus(), 25);
  }, [checkResult, currentEntry, prefs.direction]);

  // Escape to exit with confirmation if progress exists
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (firstAttemptRef.current.size > 0) {
          setExitConfirmOpen(true);
        } else {
          stopAudio();
          router.push('/notas');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, router]);

  if (!userId) {
    return (
      <div className="min-h-dvh bg-slate-50 px-4 py-8">
        <NotesGuestGate />
      </div>
    );
  }

  const updatePrefs = (partial: Partial<NotePracticePrefs>) => {
    const next = { ...prefs, ...partial };
    setPrefs(next);
    writeNotePracticePrefs(next);
  };

  // =========================================================================
  // 1. Setup Screen
  // =========================================================================
  if (phase === 'setup') {
    const selectedSourceCount = sourceCounts[prefs.source];

    return (
      <div className="min-h-dvh bg-slate-50 px-4 py-5 pb-safe">
        <div className="mx-auto w-full max-w-lg space-y-5">
          <header className="flex items-center gap-2">
            <Link
              href="/notas"
              aria-label={notasEs.practice.backAria}
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </Link>
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              {notasEs.practice.setupTitle}
            </h1>
          </header>

          <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            {/* Qué practicar */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                {notasEs.practice.sourceLabel}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['today', 'last7', 'all', 'difficult'] as const).map(
                  (src) => {
                    const count = sourceCounts[src];
                    const active = prefs.source === src;
                    return (
                      <button
                        key={src}
                        type="button"
                        disabled={count === 0}
                        aria-pressed={active}
                        onClick={() => updatePrefs({ source: src })}
                        className={`flex min-h-12 flex-col items-start justify-center rounded-2xl border px-3.5 py-2.5 text-left transition disabled:opacity-40 ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs font-extrabold">
                          {notasEs.practice.sources[src]}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {count}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Cuántas */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                {notasEs.practice.countLabel}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {([10, 20, 'all'] as const satisfies readonly NotePracticeCount[]).map(
                  (cnt) => {
                    const active = prefs.count === cnt;
                    return (
                      <button
                        key={String(cnt)}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updatePrefs({ count: cnt })}
                        className={`min-h-12 rounded-2xl border text-xs font-extrabold transition ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cnt === 'all' ? notasEs.practice.countAll : cnt}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Dirección */}
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                {notasEs.practice.directionLabel}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['en-es', 'es-en'] as const).map((dir) => {
                  const active = prefs.direction === dir;
                  return (
                    <button
                      key={dir}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updatePrefs({ direction: dir })}
                      className={`min-h-12 rounded-2xl border px-3 text-xs font-extrabold transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {notasEs.practice.directions[dir]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Switches */}
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-xs font-bold text-slate-800">
                  {notasEs.practice.autoplayLabel}
                </span>
                <input
                  type="checkbox"
                  checked={prefs.autoplayAudio}
                  onChange={(e) =>
                    updatePrefs({ autoplayAudio: e.target.checked })
                  }
                  className="h-5 w-5 accent-emerald-600"
                />
              </label>
              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="text-xs font-bold text-slate-800">
                  {notasEs.practice.soundEffectLabel}
                </span>
                <input
                  type="checkbox"
                  checked={prefs.soundEffect}
                  onChange={(e) =>
                    updatePrefs({ soundEffect: e.target.checked })
                  }
                  className="h-5 w-5 accent-emerald-600"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={selectedSourceCount === 0}
              onClick={() => startSession()}
              className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {notasEs.practice.startButton}
            </button>
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. End of Session Screen
  // =========================================================================
  if (phase === 'finished') {
    let correctFirst = 0;
    const failedNotes: WordNoteRecord[] = [];
    for (const [id, ok] of firstAttemptRef.current.entries()) {
      if (ok) {
        correctFirst += 1;
      } else {
        const n = sessionNotesRef.current.get(id);
        if (n) failedNotes.push(n);
      }
    }

    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 pb-safe">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 aria-hidden="true" className="h-9 w-9" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
            {notasEs.practice.finishedTitle}
          </h1>
          <p className="mt-1 text-base font-bold text-emerald-700">
            {notasEs.practice.finishedScore(correctFirst, totalInitial)}
          </p>

          {failedNotes.length > 0 ? (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-left">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                {notasEs.practice.failedListHeading}
              </p>
              <ul className="space-y-1.5 text-xs">
                {failedNotes.map((fn) => (
                  <li
                    key={fn.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="font-extrabold text-slate-900">
                      {fn.word}
                    </span>
                    <span className="text-slate-600">{fn.translation}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="mt-6 space-y-2.5">
            {failedNotes.length > 0 ? (
              <button
                type="button"
                onClick={() => startSession(failedNotes)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-emerald-700"
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                <span>{notasEs.practice.practiceFailedButton}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => startSession()}
              className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-100"
            >
              {notasEs.practice.practiceAgainButton}
            </button>

            <Link
              href="/notas"
              className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              {notasEs.practice.backToNotesButton}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // 3. Full-Screen Study Session
  // =========================================================================
  const progressPct =
    totalInitial > 0
      ? Math.min(100, Math.round((completedUniqueCount / totalInitial) * 100))
      : 0;
  const currentNote = currentEntry?.note ?? null;
  const promptTarget =
    currentNote && prefs.direction === 'en-es'
      ? currentNote.translation
      : currentNote?.word ?? '';
  const hintString =
    hintUsed && promptTarget ? buildFirstLetterHint(promptTarget) : null;

  return (
    <div
      style={
        visualBox
          ? { height: `${visualBox.height}px`, top: `${visualBox.offsetTop}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 flex h-dvh flex-col overflow-hidden bg-slate-50"
    >
      {/* Header */}
      <header className="shrink-0 border-b border-slate-200/80 bg-white pt-safe">
        <div className="mx-auto flex w-full max-w-[640px] items-center gap-3 px-3 py-1.5 sm:px-4">
          <button
            type="button"
            onClick={() => {
              flushSessionResults();
              stopAudio();
              router.push('/notas');
            }}
            aria-label={notasEs.practice.exitAria}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-slate-600 hover:bg-slate-100"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <span className="shrink-0 text-xs font-bold tabular-nums text-slate-500">
            {completedUniqueCount} / {totalInitial}
          </span>
        </div>
      </header>

      {/* Center Stage */}
      <main className="mx-auto flex min-h-0 w-full max-w-[640px] flex-1 flex-col justify-center overflow-y-auto px-4 py-3">
        {currentNote ? (
          <div className="mx-auto w-full max-w-md text-center">
            {prefs.direction === 'en-es' ? (
              <>
                <h1 className="text-[32px] font-extrabold leading-tight text-slate-900 sm:text-[38px]">
                  {currentNote.word}
                </h1>
                <div className="mt-2.5 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      playEnglishAudio({ text: currentNote.word })
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
                  >
                    <Volume2 aria-hidden="true" className="h-4 w-4" />
                    <span>{notasEs.practice.repeatAudio}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      playEnglishAudio({ text: currentNote.word, slow: true })
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Turtle aria-hidden="true" className="h-4 w-4" />
                    <span>{notasEs.practice.slowAudio}</span>
                  </button>
                </div>
              </>
            ) : (
              <h1 className="text-[32px] font-extrabold leading-tight text-slate-900 sm:text-[38px]">
                {currentNote.translation}
              </h1>
            )}

            {!checkResult ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCheck();
                }}
                className="mt-4 space-y-2"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  placeholder={
                    prefs.direction === 'en-es'
                      ? notasEs.practice.writeSpanishPlaceholder
                      : notasEs.practice.writeEnglishPlaceholder
                  }
                  autoFocus
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="done"
                  className="min-h-13 w-full rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-center text-lg font-bold text-slate-900 outline-none focus:border-emerald-600"
                />

                {hintString ? (
                  <p className="font-mono text-xs font-bold text-amber-800">
                    {notasEs.practice.hintApplied(hintString)}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setHintUsed(true);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    <Lightbulb
                      aria-hidden="true"
                      className="h-4 w-4 text-amber-600"
                    />
                    <span>{notasEs.practice.hintButton}</span>
                  </button>
                )}
              </form>
            ) : (
              <NotePracticeFeedbackPanel
                note={currentNote}
                typedAnswer={typedAnswer}
                dontKnow={dontKnow}
                result={checkResult}
                direction={prefs.direction}
                onSpeakWord={() =>
                  playEnglishAudio({ text: currentNote.word })
                }
              />
            )}
          </div>
        ) : null}
      </main>

      {/* Fixed Bottom Action Bar (above mobile keyboard) */}
      <footer
        data-testid="notes-practice-action-bar"
        className="shrink-0 border-t border-slate-200/80 bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto w-full max-w-[640px] px-4 pt-2.5">
          {!checkResult ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleDontKnow}
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-2xl px-4 py-3 text-sm font-bold text-slate-600 hover:bg-slate-100"
              >
                {notasEs.practice.dontKnowButton}
              </button>
              <button
                type="button"
                disabled={!typedAnswer.trim()}
                onClick={handleCheck}
                className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400"
              >
                {notasEs.practice.checkButton}
              </button>
            </div>
          ) : checkResult.isAccepted ? (
            <div className="space-y-2">
              {countdownActive ? (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full origin-left bg-emerald-600"
                    style={{
                      animation: 'fichasCountdownShrink 1.2s linear forwards',
                    }}
                  />
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => advanceQueue(true)}
                className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-base font-extrabold text-white hover:bg-emerald-700"
              >
                {notasEs.practice.nextButton}
              </button>
            </div>
          ) : (
            <button
              ref={continueBtnRef}
              type="button"
              onClick={() => advanceQueue(false)}
              className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-base font-extrabold text-white hover:bg-emerald-700"
            >
              {notasEs.practice.continueButton}
            </button>
          )}
        </div>
      </footer>

      {/* Escape exit confirmation */}
      {exitConfirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              {notasEs.practice.exitConfirmTitle}
            </h2>
            <p className="mt-1.5 text-xs text-slate-600">
              {notasEs.practice.exitConfirmBody}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => {
                  flushSessionResults();
                  stopAudio();
                  router.push('/notas');
                }}
                className="min-h-12 flex-1 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white"
              >
                {notasEs.practice.exitConfirmLeave}
              </button>
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="min-h-12 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700"
              >
                {notasEs.practice.exitConfirmStay}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
