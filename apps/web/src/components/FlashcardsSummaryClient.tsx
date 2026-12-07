'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { readGuestState } from '@/lib/guest-progress';
import { PENDING_REVIEWS_STORAGE_KEY } from '@/lib/account';
import {
  buildDailyStudyQueue,
  computeAnkiBucketCounts,
  createEmptyFsrsCard,
  findUpcomingDueInfo,
  formatNextDueRelativeEs,
  type AnkiBucketCounts,
  type FsrsCardState,
  type FsrsRating,
  type FsrsState,
  type StudyQueueItem,
} from '@/lib/flashcards';
import type {
  FlashcardUnitMeta,
  FlashcardVocabItem,
  InitialSrsRecord,
} from '@/lib/flashcards-server';
import {
  dismissStarterNotice,
  isStarterNoticeDismissed,
  readFlashcardStudySettings,
  readTodayExtraBatch,
  writeTodayExtraBatch,
  type FlashcardStudySettings,
} from '@/lib/flashcard-settings';
import { fichasEs } from '@/i18n/fichas-es';
import { FlashcardSettingsSheet } from './FlashcardSettingsSheet';

const GUEST_SRS_STORAGE_KEY = 'duolanguage:guest-srs:v1';

interface PendingReviewQueueItem {
  vocab_item_id: string;
  rating: FsrsRating;
  state_before: FsrsState;
  due_before: string;
  card_after: FsrsCardState;
  duration_ms: number;
  reviewed_at: string;
}

export interface DeckSummaryRow {
  id: string;
  title: string;
  href: string;
  counts: AnkiBucketCounts;
}

export interface FlashcardsSummaryClientProps {
  userId: string | null;
  studyDayKey: string;
  units: FlashcardUnitMeta[];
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

export function FlashcardsSummaryClient({
  userId,
  studyDayKey,
  units,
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
}: FlashcardsSummaryClientProps) {
  const router = useRouter();

  const [guestCompletedIds, setGuestCompletedIds] = useState<string[]>([]);
  const [srsByVocabId, setSrsByVocabId] =
    useState<Record<string, InitialSrsRecord>>(initialSrsMap);
  const [guestDoneToday, setGuestDoneToday] = useState(0);
  const [extraBatchLimit, setExtraBatchLimit] = useState(0);
  const [starterDismissed, setStarterDismissed] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [settings, setSettings] = useState<FlashcardStudySettings>(() => ({
    studyHowMode: 'mixed',
    autoplayAudio,
    showExampleFront,
    autoGradeOnCorrect: true,
    newCardsPerDay,
  }));

  useEffect(() => {
    setSettings(
      readFlashcardStudySettings({
        autoplayAudio,
        showExampleFront,
        newCardsPerDay,
      })
    );
    setStarterDismissed(isStarterNoticeDismissed());
    setExtraBatchLimit(readTodayExtraBatch(studyDayKey));
  }, [autoplayAudio, newCardsPerDay, showExampleFront, studyDayKey]);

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
          const todayCount = Object.values(parsed).filter(
            (r) =>
              typeof r.last_review === 'string' &&
              r.last_review.slice(0, 10) === studyDayKey
          ).length;
          setGuestDoneToday(todayCount);
        }
      }
    } catch {
      // Ignore corrupt guest SRS storage
    }
  }, [studyDayKey, userId]);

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
        // Ignore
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

  const studyItems = useMemo<
    Array<StudyQueueItem<{ vocab: FlashcardVocabItem; srs: InitialSrsRecord }>>
  >(() => {
    return unlockedDeck.map((vocab) => {
      const existing = srsByVocabId[vocab.id];
      const base: InitialSrsRecord = existing ?? {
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
        payload: { vocab, srs: base },
      };
    });
  }, [srsByVocabId, unlockedDeck]);

  const effectiveNewStudiedToday = userId ? initialNewStudiedToday : 0;
  const effectiveReviewsDoneToday = userId ? initialReviewsDoneToday : 0;
  const totalDoneToday = userId
    ? initialNewStudiedToday + initialReviewsDoneToday
    : guestDoneToday;

  const dailyQueue = useMemo(() => {
    return buildDailyStudyQueue(studyItems, {
      newCardsPerDay: settings.newCardsPerDay + extraBatchLimit,
      maxReviewsPerDay: maxReviewsPerDay + extraBatchLimit,
      newStudiedToday: effectiveNewStudiedToday,
      reviewsDoneToday: effectiveReviewsDoneToday,
      mixNewWithReviews,
    });
  }, [
    effectiveNewStudiedToday,
    effectiveReviewsDoneToday,
    extraBatchLimit,
    maxReviewsPerDay,
    mixNewWithReviews,
    settings.newCardsPerDay,
    studyItems,
  ]);

  const ankiCounts = useMemo(
    () => computeAnkiBucketCounts(dailyQueue),
    [dailyQueue]
  );

  const upcomingInfo = useMemo(
    () => findUpcomingDueInfo(studyItems),
    [studyItems]
  );

  const nextDueLabel = useMemo(
    () => formatNextDueRelativeEs(upcomingInfo.nextDueIso),
    [upcomingInfo.nextDueIso]
  );

  const unstudiedRemainingInDeck = useMemo(
    () => studyItems.filter((i) => !i.suspended && i.state === 0).length,
    [studyItems]
  );

  // Build unit deck list ("Todas mis palabras" + 1 deck per unit with unlocked cards)
  const deckList = useMemo<DeckSummaryRow[]>(() => {
    const unitDecks: DeckSummaryRow[] = [];

    for (const unit of units) {
      const unitItems = studyItems.filter((item) =>
        item.payload.vocab.unitIds.includes(unit.id)
      );
      if (unitItems.length === 0) continue;

      const unitQueue = buildDailyStudyQueue(unitItems, {
        newCardsPerDay: settings.newCardsPerDay + extraBatchLimit,
        maxReviewsPerDay: maxReviewsPerDay + extraBatchLimit,
        newStudiedToday: effectiveNewStudiedToday,
        reviewsDoneToday: effectiveReviewsDoneToday,
        mixNewWithReviews,
      });

      unitDecks.push({
        id: unit.id,
        title: fichasEs.summary.unitDeckTitle(unit.position, unit.title),
        href: `/fichas/estudiar?mazo=${encodeURIComponent(unit.id)}`,
        counts: computeAnkiBucketCounts(unitQueue),
      });
    }

    if (unitDecks.length <= 1) {
      // Prompt: "Si la app hoy solo tiene un mazo, deja la lista preparada y muéstrala cuando haya más de uno."
      return [];
    }

    return [
      {
        id: 'all',
        title: fichasEs.summary.allWordsDeck,
        href: '/fichas/estudiar',
        counts: ankiCounts,
      },
      ...unitDecks,
    ];
  }, [
    ankiCounts,
    effectiveNewStudiedToday,
    effectiveReviewsDoneToday,
    extraBatchLimit,
    maxReviewsPerDay,
    mixNewWithReviews,
    settings.newCardsPerDay,
    studyItems,
    units,
  ]);

  const handleExtraStudy = () => {
    const nextExtra = extraBatchLimit + 10;
    setExtraBatchLimit(nextExtra);
    writeTodayExtraBatch(studyDayKey, nextExtra);
    router.push('/fichas/estudiar?extra=1');
  };

  return (
    <div className="mx-auto w-full max-w-[640px] space-y-4">
      {/* 1. Encabezado compacto: título "Fichas" + botón de engranaje pequeño (>=48px touch target) */}
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {fichasEs.pageTitle}
        </h1>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label={fichasEs.settingsButtonAria}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <Settings aria-hidden="true" className="h-5 w-5" />
        </button>
      </header>

      {/* 6. Aviso único y descartable ("Desbloqueamos las palabras de tu primera lección...") */}
      {usingStarterPack && !starterDismissed && unlockedDeck.length > 0 ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs text-emerald-950">
          <p className="flex min-w-0 items-center gap-1.5 font-medium">
            <Sparkles
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-emerald-600"
            />
            <span className="truncate sm:whitespace-normal">
              {fichasEs.summary.starterOnceNotice}
            </span>
          </p>
          <button
            type="button"
            onClick={() => {
              dismissStarterNotice();
              setStarterDismissed(true);
            }}
            aria-label={fichasEs.summary.dismissStarterAria}
            className="flex h-12 w-12 -my-1.5 -mr-2 shrink-0 items-center justify-center rounded-xl text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* 7. Estado sin fichas */}
      {unlockedDeck.length === 0 ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <BookOpen aria-hidden="true" className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-slate-900">
            {fichasEs.summary.emptyTitle}
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span>{fichasEs.summary.emptyCta}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </section>
      ) : (
        <>
          {/* 2 & 3. Tres contadores de Anki en una fila + Botón principal siempre visible en 360x640 */}
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
            <div className="grid grid-cols-3 divide-x divide-slate-100 text-center">
              <div className="px-2 py-1">
                <p className="text-3xl font-extrabold tabular-nums text-sky-600 sm:text-4xl">
                  {ankiCounts.newCount}
                </p>
                <p className="mt-1 text-xs font-bold text-slate-600">
                  {fichasEs.counters.new}
                </p>
              </div>

              <div className="px-2 py-1">
                <p className="text-3xl font-extrabold tabular-nums text-amber-600 sm:text-4xl">
                  {ankiCounts.learningCount}
                </p>
                <p className="mt-1 text-xs font-bold text-slate-600">
                  {fichasEs.counters.learning}
                </p>
              </div>

              <div className="px-2 py-1">
                <p className="text-3xl font-extrabold tabular-nums text-emerald-600 sm:text-4xl">
                  {ankiCounts.reviewCount}
                </p>
                <p className="mt-1 text-xs font-bold text-slate-600">
                  {fichasEs.counters.review}
                </p>
              </div>
            </div>

            {ankiCounts.totalToday > 0 ? (
              <div className="mt-4">
                <Link
                  href="/fichas/estudiar"
                  className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.99]"
                >
                  {fichasEs.summary.studyNowButton(ankiCounts.totalToday)}
                </Link>
              </div>
            ) : upcomingInfo.soonLearningItem &&
              upcomingInfo.soonMinutes !== null ? (
              <div className="mt-4 space-y-2.5 text-center">
                <p className="text-sm font-extrabold text-slate-900">
                  {fichasEs.study.soonDue.title(upcomingInfo.soonMinutes)}
                </p>
                <Link
                  href="/fichas/estudiar?adelantar=1"
                  className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  {fichasEs.study.soonDue.studyAnywayButton}
                </Link>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-center">
                <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  <span>{fichasEs.summary.readyTitle}</span>
                </div>
                <p className="text-xs text-slate-600">
                  {nextDueLabel
                    ? fichasEs.summary.readyNextDue(nextDueLabel)
                    : fichasEs.summary.readyNoPending}
                </p>

                {unstudiedRemainingInDeck > 0 ? (
                  <button
                    type="button"
                    onClick={handleExtraStudy}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                  >
                    <RotateCcw aria-hidden="true" className="h-4 w-4" />
                    <span>{fichasEs.summary.extraStudyButton}</span>
                  </button>
                ) : null}
              </div>
            )}
          </section>

          {/* 4. Línea discreta debajo: "Repasadas hoy: N · En tu mazo: N" (sin recuadros) */}
          <p className="text-center text-xs font-medium text-slate-500">
            {fichasEs.summary.statsLine(totalDoneToday, unlockedDeck.length)}
            {!userId ? (
              <>
                {' · '}
                <Link
                  href="/login"
                  className="font-semibold text-emerald-700 underline"
                >
                  {fichasEs.summary.guestSaveLink}
                </Link>
              </>
            ) : null}
          </p>

          {/* 5. Lista de mazos (solo visible cuando hay más de una unidad con fichas) */}
          {deckList.length > 1 ? (
            <section aria-label={fichasEs.summary.decksHeading} className="pt-1">
              <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                {fichasEs.summary.decksHeading}
              </h2>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs">
                {deckList.map((deck) => (
                  <li key={deck.id}>
                    <Link
                      href={deck.href}
                      aria-label={fichasEs.summary.studyDeckAria(
                        deck.title,
                        deck.counts.totalToday
                      )}
                      className="flex min-h-12 items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      <span className="min-w-0 truncate text-sm font-bold text-slate-900">
                        {deck.title}
                      </span>
                      <span className="flex shrink-0 items-center gap-2.5 text-xs font-extrabold tabular-nums">
                        <span
                          title={fichasEs.counters.new}
                          className="text-sky-600"
                        >
                          {deck.counts.newCount}
                        </span>
                        <span
                          title={fichasEs.counters.learning}
                          className="text-amber-600"
                        >
                          {deck.counts.learningCount}
                        </span>
                        <span
                          title={fichasEs.counters.review}
                          className="text-emerald-600"
                        >
                          {deck.counts.reviewCount}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          className="h-4 w-4 text-slate-400"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <FlashcardSettingsSheet
        open={settingsOpen}
        userId={userId}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
