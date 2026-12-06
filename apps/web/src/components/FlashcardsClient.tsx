'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  CheckCircle2,
  Eye,
  Layers,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { playEnglishAudio, stopAudio, warmUpSpeechVoices } from '@/lib/audio';
import { readGuestState } from '@/lib/guest-progress';
import { PENDING_REVIEWS_STORAGE_KEY } from '@/lib/account';
import {
  buildDailyStudyQueue,
  createEmptyFsrsCard,
  gradeWrittenFlashcardAnswer,
  previewFsrsIntervals,
  scheduleFsrsReview,
  type FlashcardGradeResult,
  type FsrsCardState,
  type FsrsRating,
  type FsrsState,
} from '@/lib/flashcards';
import { es } from '@/i18n/es';

export interface FlashcardVocabItem {
  id: string;
  lemma: string;
  translation: string;
  pos_type: string;
  example_en: string | null;
  example_es: string | null;
  audio_asset_id: string | null;
  lessonIds: string[];
  isStarterLesson: boolean;
}

export interface InitialSrsRecord extends FsrsCardState {
  vocab_item_id: string;
  suspended: boolean;
  buried_until: string | null;
}

interface PendingReviewQueueItem {
  vocab_item_id: string;
  rating: FsrsRating;
  state_before: FsrsState;
  due_before: string;
  card_after: FsrsCardState;
  duration_ms: number;
  reviewed_at: string;
}

const GUEST_SRS_STORAGE_KEY = 'duolanguage:guest-srs:v1';

export interface FlashcardsClientProps {
  userId: string | null;
  levelCode: string;
  vocabCatalog: FlashcardVocabItem[];
  completedLessonIds: string[];
  initialSrsMap: Record<string, InitialSrsRecord>;
  newCardsPerDay: number;
  maxReviewsPerDay: number;
  autoplayAudio: boolean;
  showExampleFront: boolean;
  mixNewWithReviews: boolean;
  initialNewStudiedToday: number;
  initialReviewsDoneToday: number;
}

export function FlashcardsClient({
  userId,
  levelCode,
  vocabCatalog,
  completedLessonIds,
  initialSrsMap,
  newCardsPerDay,
  maxReviewsPerDay,
  autoplayAudio,
  showExampleFront,
  mixNewWithReviews,
  initialNewStudiedToday,
  initialReviewsDoneToday,
}: FlashcardsClientProps) {
  const [guestCompletedIds, setGuestCompletedIds] = useState<string[]>([]);
  const [srsByVocabId, setSrsByVocabId] =
    useState<Record<string, InitialSrsRecord>>(initialSrsMap);
  const [newStudiedToday, setNewStudiedToday] = useState(initialNewStudiedToday);
  const [reviewsDoneToday, setReviewsDoneToday] = useState(
    initialReviewsDoneToday
  );
  const [extraBatchLimit, setExtraBatchLimit] = useState(0);

  const [typedAnswer, setTypedAnswer] = useState('');
  const [phase, setPhase] = useState<'prompt' | 'graded'>('prompt');
  const [grade, setGrade] = useState<FlashcardGradeResult | null>(null);
  const [revealedOnly, setRevealedOnly] = useState(false);
  const [showContextHint, setShowContextHint] = useState(false);
  const [savingRating, setSavingRating] = useState(false);

  const cardShownAtRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    warmUpSpeechVoices();
    return () => {
      stopAudio();
    };
  }, []);

  // Hydrate guest SRS & completed lessons when not signed in
  useEffect(() => {
    if (userId || typeof window === 'undefined') return;
    const guest = readGuestState();
    setGuestCompletedIds(Object.keys(guest.completedLessons));

    try {
      const raw = window.localStorage.getItem(GUEST_SRS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, InitialSrsRecord>;
        if (parsed && typeof parsed === 'object') {
          setSrsByVocabId(parsed);
        }
      }
    } catch {
      // Ignore corrupt guest SRS storage
    }
  }, [userId]);

  // Flush any offline pending reviews for signed-in users
  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    const flushPending = async () => {
      let queue: PendingReviewQueueItem[] = [];
      try {
        const raw = window.localStorage.getItem(PENDING_REVIEWS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            queue = parsed as PendingReviewQueueItem[];
          }
        }
      } catch {
        return;
      }
      if (queue.length === 0) return;

      const supabase = createClient();
      const remaining: PendingReviewQueueItem[] = [];

      for (const item of queue) {
        const { error: srsErr } = await supabase.from('user_vocab_srs').upsert(
          {
            user_id: userId,
            vocab_item_id: item.vocab_item_id,
            kind: 'reverse',
            due: item.card_after.due,
            stability: item.card_after.stability,
            difficulty: item.card_after.difficulty,
            elapsed_days: item.card_after.elapsed_days,
            scheduled_days: item.card_after.scheduled_days,
            learning_steps: item.card_after.learning_steps,
            reps: item.card_after.reps,
            lapses: item.card_after.lapses,
            state: item.card_after.state,
            last_review: item.card_after.last_review,
          },
          { onConflict: 'user_id,vocab_item_id' }
        );

        const { error: logErr } = await supabase.from('review_logs').insert({
          user_id: userId,
          vocab_item_id: item.vocab_item_id,
          kind: 'reverse',
          rating: item.rating,
          state_before: item.state_before,
          due_before: item.due_before,
          stability: item.card_after.stability,
          difficulty: item.card_after.difficulty,
          scheduled_days: item.card_after.scheduled_days,
          duration_ms: item.duration_ms,
          reviewed_at: item.reviewed_at,
        });

        if (srsErr || logErr) {
          remaining.push(item);
        }
      }

      try {
        if (remaining.length === 0) {
          window.localStorage.removeItem(PENDING_REVIEWS_STORAGE_KEY);
        } else {
          window.localStorage.setItem(
            PENDING_REVIEWS_STORAGE_KEY,
            JSON.stringify(remaining)
          );
        }
      } catch {
        // Ignore storage errors
      }
    };

    void flushPending();
    window.addEventListener('online', flushPending);
    return () => window.removeEventListener('online', flushPending);
  }, [userId]);

  const effectiveCompletedSet = useMemo(() => {
    const ids = userId ? completedLessonIds : guestCompletedIds;
    return new Set(ids);
  }, [completedLessonIds, guestCompletedIds, userId]);

  const usingStarterPack = effectiveCompletedSet.size === 0;

  const unlockedDeck = useMemo(() => {
    return vocabCatalog.filter((item) => {
      if (srsByVocabId[item.id]) return true;
      if (usingStarterPack) return item.isStarterLesson;
      return item.lessonIds.some((lid) => effectiveCompletedSet.has(lid));
    });
  }, [effectiveCompletedSet, srsByVocabId, usingStarterPack, vocabCatalog]);

  const studyItems = useMemo(() => {
    return unlockedDeck.map((vocab) => {
      const existing = srsByVocabId[vocab.id];
      const base = existing ?? {
        ...createEmptyFsrsCard(new Date(0)),
        vocab_item_id: vocab.id,
        suspended: false,
        buried_until: null,
      };
      return {
        id: vocab.id,
        state: base.state,
        due: base.due,
        suspended: base.suspended,
        buried_until: base.buried_until,
        payload: {
          vocab,
          srs: base,
        },
      };
    });
  }, [srsByVocabId, unlockedDeck]);

  const queue = useMemo(() => {
    return buildDailyStudyQueue(studyItems, {
      newCardsPerDay: newCardsPerDay + extraBatchLimit,
      maxReviewsPerDay: maxReviewsPerDay + extraBatchLimit,
      newStudiedToday,
      reviewsDoneToday,
      mixNewWithReviews,
    });
  }, [
    extraBatchLimit,
    maxReviewsPerDay,
    mixNewWithReviews,
    newCardsPerDay,
    newStudiedToday,
    reviewsDoneToday,
    studyItems,
  ]);

  const dueTotalCount = useMemo(() => {
    const nowMs = Date.now();
    return studyItems.filter(
      (i) =>
        !i.suspended &&
        (!i.buried_until || new Date(i.buried_until).getTime() <= nowMs) &&
        i.state !== 0 &&
        new Date(i.due).getTime() <= nowMs
    ).length;
  }, [studyItems]);

  const newAvailableCount = useMemo(() => {
    const remaining = Math.max(
      0,
      newCardsPerDay + extraBatchLimit - newStudiedToday
    );
    const rawNew = studyItems.filter((i) => !i.suspended && i.state === 0).length;
    return Math.min(remaining, rawNew);
  }, [extraBatchLimit, newCardsPerDay, newStudiedToday, studyItems]);

  const currentItem = queue[0] ?? null;

  const resetPromptState = useCallback(() => {
    setTypedAnswer('');
    setPhase('prompt');
    setGrade(null);
    setRevealedOnly(false);
    setShowContextHint(false);
    cardShownAtRef.current = Date.now();
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  }, []);

  const speakCurrentWord = useCallback((vocab: FlashcardVocabItem) => {
    playEnglishAudio({
      text: vocab.lemma,
      audioAssetId: vocab.audio_asset_id,
    });
  }, []);

  const handleCheck = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentItem || phase === 'graded') return;

    const evaluated = gradeWrittenFlashcardAnswer(
      typedAnswer,
      currentItem.payload.vocab.lemma,
      currentItem.payload.vocab.pos_type
    );
    setGrade(evaluated);
    setRevealedOnly(false);
    setPhase('graded');

    if (autoplayAudio) {
      speakCurrentWord(currentItem.payload.vocab);
    }
  };

  const handleReveal = () => {
    if (!currentItem || phase === 'graded') return;
    setGrade({
      status: 'wrong',
      isGreen: false,
      showCorrection: true,
      editDistance: currentItem.payload.vocab.lemma.length,
      normalizedGiven: '',
      normalizedExpected: currentItem.payload.vocab.lemma.toLowerCase(),
      suggestedRating: 1,
    });
    setRevealedOnly(true);
    setPhase('graded');

    if (autoplayAudio) {
      speakCurrentWord(currentItem.payload.vocab);
    }
  };

  const persistGuestMap = (nextMap: Record<string, InitialSrsRecord>) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(GUEST_SRS_STORAGE_KEY, JSON.stringify(nextMap));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleBury = async () => {
    if (!currentItem) return;
    const vocabId = currentItem.payload.vocab.id;
    const prevSrs = currentItem.payload.srs;
    const tomorrowIso = new Date(Date.now() + 20 * 3_600_000).toISOString();

    const updatedRecord: InitialSrsRecord = {
      ...prevSrs,
      vocab_item_id: vocabId,
      buried_until: tomorrowIso,
    };

    setSrsByVocabId((prev) => {
      const next = { ...prev, [vocabId]: updatedRecord };
      if (!userId) persistGuestMap(next);
      return next;
    });

    if (userId) {
      const supabase = createClient();
      await supabase.from('user_vocab_srs').upsert(
        {
          user_id: userId,
          vocab_item_id: vocabId,
          kind: 'reverse',
          buried_until: tomorrowIso,
        },
        { onConflict: 'user_id,vocab_item_id' }
      );
    }

    resetPromptState();
  };

  const handleRate = useCallback(
    async (rating: FsrsRating) => {
      if (!currentItem || savingRating) return;
      setSavingRating(true);

      const now = new Date();
      const vocabId = currentItem.payload.vocab.id;
      const prevSrs = currentItem.payload.srs;
      const wasNew = prevSrs.state === 0;
      const durationMs = Math.max(
        0,
        Math.min(120_000, Date.now() - cardShownAtRef.current)
      );

      const { card: nextCard } = scheduleFsrsReview(prevSrs, rating, now);

      const nextRecord: InitialSrsRecord = {
        ...nextCard,
        vocab_item_id: vocabId,
        suspended: false,
        buried_until: null,
      };

      setSrsByVocabId((prev) => {
        const updated = { ...prev, [vocabId]: nextRecord };
        if (!userId) persistGuestMap(updated);
        return updated;
      });

      if (wasNew) {
        setNewStudiedToday((n) => n + 1);
      } else {
        setReviewsDoneToday((n) => n + 1);
      }

      if (userId) {
        const supabase = createClient();
        const [srsRes, logRes] = await Promise.all([
          supabase.from('user_vocab_srs').upsert(
            {
              user_id: userId,
              vocab_item_id: vocabId,
              kind: 'reverse',
              due: nextCard.due,
              stability: nextCard.stability,
              difficulty: nextCard.difficulty,
              elapsed_days: nextCard.elapsed_days,
              scheduled_days: nextCard.scheduled_days,
              learning_steps: nextCard.learning_steps,
              reps: nextCard.reps,
              lapses: nextCard.lapses,
              state: nextCard.state,
              last_review: nextCard.last_review,
              buried_until: null,
            },
            { onConflict: 'user_id,vocab_item_id' }
          ),
          supabase.from('review_logs').insert({
            user_id: userId,
            vocab_item_id: vocabId,
            kind: 'reverse',
            rating,
            state_before: prevSrs.state,
            due_before: prevSrs.due,
            stability: nextCard.stability,
            difficulty: nextCard.difficulty,
            scheduled_days: nextCard.scheduled_days,
            duration_ms: durationMs,
            reviewed_at: now.toISOString(),
          }),
        ]);

        if (srsRes.error || logRes.error) {
          try {
            const raw = window.localStorage.getItem(PENDING_REVIEWS_STORAGE_KEY);
            const existing: PendingReviewQueueItem[] = raw
              ? (JSON.parse(raw) as PendingReviewQueueItem[])
              : [];
            existing.push({
              vocab_item_id: vocabId,
              rating,
              state_before: prevSrs.state,
              due_before: prevSrs.due,
              card_after: nextCard,
              duration_ms: durationMs,
              reviewed_at: now.toISOString(),
            });
            window.localStorage.setItem(
              PENDING_REVIEWS_STORAGE_KEY,
              JSON.stringify(existing)
            );
          } catch {
            // Ignore offline queue write error
          }
        }
      }

      setSavingRating(false);
      resetPromptState();
    },
    [currentItem, resetPromptState, savingRating, userId]
  );

  // Keyboard shortcuts while graded: 1/2/3/4 or Enter for suggested rating
  useEffect(() => {
    if (phase !== 'graded' || !grade) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        e.preventDefault();
        void handleRate(Number(e.key) as FsrsRating);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void handleRate(grade.suggestedRating);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [grade, handleRate, phase]);

  const intervalPreviews = useMemo(() => {
    if (!currentItem) return null;
    return previewFsrsIntervals(currentItem.payload.srs);
  }, [currentItem]);

  const totalDoneToday = newStudiedToday + reviewsDoneToday;
  const unstudiedRemainingInDeck = studyItems.filter(
    (i) => !i.suspended && i.state === 0
  ).length;

  return (
    <div className="space-y-5">
      {/* Header & Summary Counters */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
              <Layers className="h-3.5 w-3.5" />
              <span>Nivel {levelCode} · Español → Inglés</span>
            </div>
            <h1 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">
              {es.flashcards.title}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {es.flashcards.subtitle}
            </p>
          </div>

          <Link
            href="/ajustes"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
          >
            <Settings className="h-4 w-4 text-slate-500" />
            <span>Ajustes</span>
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {es.flashcards.statsDue}
            </p>
            <p className="mt-1 text-xl font-extrabold text-amber-600">
              {dueTotalCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {es.flashcards.statsNew}
            </p>
            <p className="mt-1 text-xl font-extrabold text-sky-600">
              {newAvailableCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {es.flashcards.statsDeck}
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {unlockedDeck.length}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {es.flashcards.statsDone}
            </p>
            <p className="mt-1 text-xl font-extrabold text-emerald-600">
              {totalDoneToday}
            </p>
          </div>
        </div>

        {usingStarterPack ? (
          <p className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
            <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-emerald-600" />
            {es.flashcards.starterPackNote}
          </p>
        ) : null}

        {!userId ? (
          <p className="mt-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            {es.flashcards.guestModeNote}{' '}
            <Link href="/login" className="font-bold text-emerald-700 underline">
              Guardar progreso
            </Link>
          </p>
        ) : null}
      </section>

      {/* Active Flashcard OR Session Done */}
      {currentItem ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                {es.flashcards.posLabels[currentItem.payload.vocab.pos_type] ??
                  currentItem.payload.vocab.pos_type}
              </span>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                {es.flashcards.stateBadges[currentItem.payload.srs.state]}
              </span>
            </div>

            <span className="text-xs font-bold tabular-nums text-slate-500">
              Quedan {queue.length} hoy
            </span>
          </div>

          {/* Front Prompt (Spanish) */}
          <div className="my-6 text-center">
            <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">
              {es.flashcards.promptInstruction}
            </p>
            <h2 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              {currentItem.payload.vocab.translation}
            </h2>

            {(showExampleFront || showContextHint) &&
            currentItem.payload.vocab.example_es ? (
              <p className="mx-auto mt-3 max-w-md rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs italic text-slate-600">
                &ldquo;{currentItem.payload.vocab.example_es}&rdquo;
              </p>
            ) : currentItem.payload.vocab.example_es && phase === 'prompt' ? (
              <button
                type="button"
                onClick={() => setShowContextHint(true)}
                className="mt-2.5 inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{es.flashcards.showHintButton}</span>
              </button>
            ) : null}
          </div>

          {/* Answer Input Form */}
          {phase === 'prompt' ? (
            <form onSubmit={handleCheck} className="space-y-3">
              <input
                ref={inputRef}
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder={es.flashcards.inputPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="done"
                aria-label={es.flashcards.promptInstruction}
                className="min-h-12 w-full rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-center text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none sm:text-lg"
              />

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="submit"
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99]"
                >
                  {es.flashcards.checkButton}
                </button>
                <button
                  type="button"
                  onClick={handleReveal}
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 sm:text-sm"
                >
                  <Eye className="h-4 w-4 text-slate-500" />
                  <span>{es.flashcards.revealButton}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBury()}
                  className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  <CalendarClock className="h-4 w-4 text-slate-400" />
                  <span>{es.flashcards.buryButton}</span>
                </button>
              </div>
            </form>
          ) : null}

          {/* Graded Feedback + FSRS Rating Buttons */}
          {phase === 'graded' && grade ? (
            <div className="space-y-4">
              <div
                role="status"
                className={`rounded-2xl border-2 p-4 ${
                  grade.isGreen
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {grade.isGreen ? (
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
                    )}
                    <div>
                      <p className="text-sm font-extrabold sm:text-base">
                        {grade.status === 'perfect'
                          ? es.flashcards.perfectTitle
                          : grade.status === 'near'
                            ? es.flashcards.nearTitle(grade.editDistance)
                            : revealedOnly
                              ? es.flashcards.revealedTitle
                              : es.flashcards.wrongTitle}
                      </p>

                      {grade.status === 'perfect' ? (
                        <p className="mt-1 text-lg font-extrabold text-emerald-800">
                          {currentItem.payload.vocab.lemma}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => speakCurrentWord(currentItem.payload.vocab)}
                    aria-label={es.flashcards.listenAria}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>

                {/* Show exact spelling underneath when 1-2 errors (green) OR >2 errors (red) */}
                {grade.showCorrection ? (
                  <div className="mt-3 rounded-xl border border-slate-200/80 bg-white/85 p-3">
                    {typedAnswer.trim().length > 0 && !revealedOnly ? (
                      <p className="text-xs text-slate-600">
                        {es.flashcards.youWroteLabel}{' '}
                        <span className="font-mono font-semibold line-through">
                          {typedAnswer.trim()}
                        </span>
                      </p>
                    ) : null}
                    <p className="mt-0.5 text-xs font-semibold text-slate-600">
                      {es.flashcards.actualSpellingLabel}
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-extrabold tracking-wide text-slate-900 sm:text-xl">
                      {currentItem.payload.vocab.lemma}
                    </p>
                  </div>
                ) : null}

                {currentItem.payload.vocab.example_en ? (
                  <div className="mt-3 border-t border-slate-200/70 pt-2.5 text-xs">
                    <p className="font-semibold text-slate-800">
                      {currentItem.payload.vocab.example_en}
                    </p>
                    {currentItem.payload.vocab.example_es ? (
                      <p className="mt-0.5 text-slate-600">
                        {currentItem.payload.vocab.example_es}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* 4 FSRS Rating Buttons */}
              <div>
                <p className="mb-2 text-center text-xs font-bold text-slate-600">
                  {es.flashcards.ratePrompt}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {([1, 2, 3, 4] as const).map((rating) => {
                    const isSuggested = grade.suggestedRating === rating;
                    const colorClasses =
                      rating === 1
                        ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                        : rating === 2
                          ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : rating === 3
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                            : 'border-sky-200 bg-slate-50 text-slate-900 hover:bg-slate-100';

                    return (
                      <button
                        key={rating}
                        type="button"
                        disabled={savingRating}
                        onClick={() => void handleRate(rating)}
                        className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-2 py-2 transition active:scale-95 disabled:opacity-60 ${colorClasses} ${
                          isSuggested ? 'ring-2 ring-emerald-500' : ''
                        }`}
                      >
                        <span className="text-[11px] font-semibold opacity-80">
                          {intervalPreviews?.[rating] ?? ''}
                        </span>
                        <span className="mt-0.5 text-xs font-extrabold sm:text-sm">
                          {rating} · {es.flashcards.ratings[rating]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-slate-900 sm:text-2xl">
            {es.flashcards.doneHeading}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            {es.flashcards.doneSubtitle}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {unstudiedRemainingInDeck > 0 ? (
              <button
                type="button"
                onClick={() => setExtraBatchLimit((n) => n + 10)}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{es.flashcards.practiceExtraButton}</span>
              </button>
            ) : null}

            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {es.comingSoon.backToLearn}
            </Link>
          </div>

          <div className="mt-4">
            <Link
              href="/ajustes"
              className="text-xs font-semibold text-emerald-700 underline"
            >
              {es.flashcards.adjustSettingsLink}
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
