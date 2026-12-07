'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Ban,
  Bookmark,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lightbulb,
  MoreHorizontal,
  RotateCcw,
  Settings,
  Undo2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { playEnglishAudio, stopAudio, warmUpSpeechVoices } from '@/lib/audio';
import { readGuestState } from '@/lib/guest-progress';
import { PENDING_REVIEWS_STORAGE_KEY } from '@/lib/account';
import {
  applyUndoReviewSnapshot,
  buildDailyStudyQueue,
  buildFirstLetterHint,
  clampRatingWithHint,
  computeAnkiBucketCounts,
  computeAutoWriteRating,
  computeHighlightDiff,
  countEnglishWords,
  createEmptyFsrsCard,
  findUpcomingDueInfo,
  formatNextDueRelativeEs,
  getActiveCounterBucket,
  gradeWrittenFlashcardAnswer,
  previewFsrsIntervals,
  resolveCardStudyMode,
  scheduleFsrsReview,
  type ActiveCardInteractionMode,
  type AnkiBucketCounts,
  type AnkiCounterBucket,
  type DiffCharSegment,
  type FlashcardGradeResult,
  type FsrsCardState,
  type FsrsRating,
  type FsrsState,
  type StudyQueueItem,
  type UndoReviewSnapshot,
} from '@/lib/flashcards';
import type {
  FlashcardVocabItem,
  InitialSrsRecord,
} from '@/lib/flashcards-server';
import {
  readFlashcardStudySettings,
  readMarkedVocabIds,
  readTodayExtraBatch,
  toggleMarkedVocabId,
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

// =============================================================================
// Exported Presentational Views (used both in live Study Mode & component tests)
// =============================================================================

export function StudyHeaderBar({
  doneCount,
  totalCount,
  counts,
  activeBucket,
  menuOpen,
  canUndo,
  isMarked,
  lessonSlug,
  onExit,
  onToggleMenu,
  onUndo,
  onBury,
  onSuspend,
  onToggleMark,
  onOpenSettings,
}: {
  doneCount: number;
  totalCount: number;
  counts: AnkiBucketCounts;
  activeBucket: AnkiCounterBucket | null;
  menuOpen: boolean;
  canUndo: boolean;
  isMarked: boolean;
  lessonSlug: string | null;
  onExit: () => void;
  onToggleMenu: () => void;
  onUndo: () => void;
  onBury: () => void;
  onSuspend: () => void;
  onToggleMark: () => void;
  onOpenSettings: () => void;
}) {
  const safeTotal = Math.max(doneCount, totalCount);
  const progressPct =
    safeTotal > 0 ? Math.min(100, Math.round((doneCount / safeTotal) * 100)) : 0;

  return (
    <header className="shrink-0 border-b border-slate-200/80 bg-white pt-safe">
      <div className="mx-auto flex w-full max-w-[640px] items-center gap-3 px-3 py-1.5 sm:px-4">
        <button
          type="button"
          onClick={onExit}
          aria-label={fichasEs.study.exitAria}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={safeTotal}
            aria-valuenow={doneCount}
            aria-label={fichasEs.study.progressAria(doneCount, safeTotal)}
            className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="mt-1 text-center text-[11px] font-bold tabular-nums text-slate-500">
            {doneCount} / {safeTotal}
          </p>
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            onClick={onToggleMenu}
            aria-label={fichasEs.study.moreActionsAria}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              aria-label={fichasEs.study.moreActionsAria}
              className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                disabled={!canUndo}
                onClick={onUndo}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
              >
                <Undo2 aria-hidden="true" className="h-4 w-4 text-slate-500" />
                <span>{fichasEs.study.menu.undo}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={onBury}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <CalendarClock
                  aria-hidden="true"
                  className="h-4 w-4 text-slate-500"
                />
                <span>{fichasEs.study.menu.bury}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={onSuspend}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Ban aria-hidden="true" className="h-4 w-4 text-slate-500" />
                <span>{fichasEs.study.menu.suspend}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={onToggleMark}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Bookmark
                  aria-hidden="true"
                  className={`h-4 w-4 ${
                    isMarked
                      ? 'fill-amber-500 text-amber-500'
                      : 'text-slate-500'
                  }`}
                />
                <span>
                  {isMarked
                    ? fichasEs.study.menu.unmark
                    : fichasEs.study.menu.mark}
                </span>
              </button>

              {lessonSlug ? (
                <Link
                  role="menuitem"
                  href={`/lesson/${lessonSlug}`}
                  className="flex min-h-12 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <BookOpen
                    aria-hidden="true"
                    className="h-4 w-4 text-slate-500"
                  />
                  <span>{fichasEs.study.menu.viewLesson}</span>
                </Link>
              ) : null}

              <button
                type="button"
                role="menuitem"
                onClick={onOpenSettings}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Settings
                  aria-hidden="true"
                  className="h-4 w-4 text-slate-500"
                />
                <span>{fichasEs.study.menu.studySettings}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Mini counters row: current card's bucket is underlined */}
      <div className="mx-auto flex w-full max-w-[640px] items-center justify-center gap-5 px-4 pb-2 text-xs font-bold tabular-nums">
        <span
          data-active={activeBucket === 'new' ? 'true' : 'false'}
          className={`text-sky-600 ${
            activeBucket === 'new'
              ? 'underline decoration-2 underline-offset-4'
              : 'opacity-80'
          }`}
        >
          {fichasEs.counters.new} {counts.newCount}
        </span>

        <span
          data-active={activeBucket === 'learning' ? 'true' : 'false'}
          className={`text-amber-600 ${
            activeBucket === 'learning'
              ? 'underline decoration-2 underline-offset-4'
              : 'opacity-80'
          }`}
        >
          {fichasEs.counters.learning} {counts.learningCount}
        </span>

        <span
          data-active={activeBucket === 'review' ? 'true' : 'false'}
          className={`text-emerald-600 ${
            activeBucket === 'review'
              ? 'underline decoration-2 underline-offset-4'
              : 'opacity-80'
          }`}
        >
          {fichasEs.counters.review} {counts.reviewCount}
        </span>
      </div>
    </header>
  );
}

function HighlightedDiffText({
  segments,
  highlightClassName,
}: {
  segments: ReadonlyArray<DiffCharSegment>;
  highlightClassName: string;
}) {
  return (
    <span className="font-mono font-extrabold tracking-wide">
      {segments.map((seg, idx) =>
        seg.changed ? (
          <mark
            key={idx}
            className={`rounded px-0.5 underline decoration-2 ${highlightClassName}`}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </span>
  );
}

export function FsrsFourRatingButtons({
  intervals,
  maxRating = 4,
  disabled,
  onRate,
}: {
  intervals: Record<FsrsRating, string>;
  maxRating?: FsrsRating;
  disabled?: boolean;
  onRate: (rating: FsrsRating) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
      {([1, 2, 3, 4] as const).map((rating) => {
        const blockedByHint = rating > maxRating;
        const tone =
          rating === 1
            ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
            : rating === 2
              ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
              : rating === 3
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100';

        return (
          <button
            key={rating}
            type="button"
            disabled={disabled || blockedByHint}
            onClick={() => onRate(rating)}
            className={`flex min-h-13 flex-col items-center justify-center rounded-2xl border px-1.5 py-2 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95 disabled:opacity-35 ${tone}`}
          >
            <span className="text-xs font-extrabold sm:text-sm">
              {fichasEs.study.ratings[rating]}
            </span>
            <span className="mt-0.5 text-[11px] font-semibold opacity-80">
              {intervals[rating]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function FlipStudyBody({
  vocab,
  revealed,
  showExampleFront,
  isMarked,
  onReveal,
  onSpeakWord,
  onSpeakExample,
}: {
  vocab: FlashcardVocabItem;
  revealed: boolean;
  showExampleFront: boolean;
  isMarked: boolean;
  onReveal: () => void;
  onSpeakWord: () => void;
  onSpeakExample: () => void;
}) {
  const posLabel = fichasEs.posLabels[vocab.pos_type] ?? vocab.pos_type;

  return (
    <div
      onClick={!revealed ? onReveal : undefined}
      role={!revealed ? 'button' : undefined}
      tabIndex={!revealed ? 0 : undefined}
      aria-label={!revealed ? fichasEs.study.flip.tapToFlipAria : undefined}
      onKeyDown={
        !revealed
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onReveal();
              }
            }
          : undefined
      }
      className={`flex flex-1 flex-col items-center justify-center px-4 py-6 text-center ${
        !revealed ? 'cursor-pointer select-none' : ''
      }`}
    >
      {isMarked ? (
        <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
          <Bookmark
            aria-hidden="true"
            className="h-3 w-3 fill-amber-500 text-amber-500"
          />
          <span>{fichasEs.study.markedBadge}</span>
        </span>
      ) : null}

      {/* Front: English word >= 32px + audio button */}
      <div className="flex items-center justify-center gap-3">
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-slate-900 sm:text-[38px]">
          {vocab.lemma}
        </h1>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSpeakWord();
          }}
          aria-label={fichasEs.study.listenWordAria}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95"
        >
          <Volume2 aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>

      {!revealed && showExampleFront && vocab.example_en ? (
        <p className="mt-4 max-w-md text-sm italic text-slate-500">
          {vocab.example_en}
        </p>
      ) : null}

      {/* Back: Translation, POS, and full Example in EN + ES with audio (no toggle links) */}
      {revealed ? (
        <div
          aria-live="polite"
          className="mt-6 w-full max-w-md border-t border-slate-200 pt-6 text-center"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {posLabel}
          </span>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {vocab.translation}
          </p>

          {vocab.example_en ? (
            <div className="mt-5 flex items-start justify-center gap-2.5 text-left">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug text-slate-800">
                  {vocab.example_en}
                </p>
                {vocab.example_es ? (
                  <p className="mt-0.5 text-xs leading-snug text-slate-500">
                    {vocab.example_es}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onSpeakExample}
                aria-label={fichasEs.study.listenExampleAria}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <Volume2 aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface WriteGradedOutcome {
  grade: FlashcardGradeResult;
  dontKnow: boolean;
  usedHint: boolean;
  autoRating: FsrsRating;
}

export function WriteStudyBody({
  vocab,
  typedAnswer,
  showExampleFront,
  hintText,
  outcome,
  isMarked,
  inputRef,
  onChangeInput,
  onSubmitCheck,
  onRequestHint,
  onSpeakWord,
}: {
  vocab: FlashcardVocabItem;
  typedAnswer: string;
  showExampleFront: boolean;
  hintText: string | null;
  outcome: WriteGradedOutcome | null;
  isMarked: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onChangeInput: (val: string) => void;
  onSubmitCheck: () => void;
  onRequestHint: () => void;
  onSpeakWord: () => void;
}) {
  const wordCount = countEnglishWords(vocab.lemma);

  const diff = useMemo(() => {
    if (!outcome || outcome.dontKnow || outcome.grade.status === 'perfect') {
      return null;
    }
    return computeHighlightDiff(typedAnswer, vocab.lemma);
  }, [outcome, typedAnswer, vocab.lemma]);

  return (
    <div className="flex flex-1 flex-col justify-center px-4 py-2 sm:py-4">
      <div className="mx-auto w-full max-w-md text-center">
        {isMarked ? (
          <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
            <Bookmark
              aria-hidden="true"
              className="h-3 w-3 fill-amber-500 text-amber-500"
            />
            <span>{fichasEs.study.markedBadge}</span>
          </span>
        ) : null}

        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {fichasEs.study.write.promptLabel}
        </p>

        <h1 className="mt-1 text-[32px] font-extrabold leading-tight tracking-tight text-slate-900 sm:text-[38px]">
          {vocab.translation}
        </h1>

        {wordCount >= 2 ? (
          <p className="mt-0.5 text-xs font-semibold text-slate-500">
            {fichasEs.study.write.multiWordHint(wordCount)}
          </p>
        ) : null}

        {!outcome && showExampleFront && vocab.example_es ? (
          <p className="mt-2 text-xs italic text-slate-500">
            {vocab.example_es}
          </p>
        ) : null}
      </div>

      {!outcome ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitCheck();
          }}
          className="mx-auto mt-3 w-full max-w-md space-y-1.5 sm:mt-5 sm:space-y-2.5"
        >
          <input
            ref={inputRef}
            type="text"
            value={typedAnswer}
            onChange={(e) => onChangeInput(e.target.value)}
            placeholder={fichasEs.study.write.inputPlaceholder}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            aria-label={fichasEs.study.write.promptLabel}
            className="min-h-13 w-full rounded-2xl border-2 border-slate-300 bg-white px-4 py-3 text-center text-lg font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
          />

          <div className="flex items-center justify-center">
            {hintText ? (
              <p
                role="status"
                className="font-mono text-xs font-bold text-amber-800"
              >
                {fichasEs.study.write.hintAppliedNote(hintText)}
              </p>
            ) : (
              <button
                type="button"
                onClick={onRequestHint}
                className="inline-flex min-h-12 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <Lightbulb aria-hidden="true" className="h-4 w-4 text-amber-600" />
                <span>{fichasEs.study.write.hintButton}</span>
              </button>
            )}
          </div>
        </form>
      ) : (
        /* Graded Feedback Panel with aria-live and ICON + TEXT */
        <div
          role="status"
          aria-live="polite"
          className={`mx-auto mt-5 w-full max-w-md rounded-2xl border p-4 ${
            outcome.grade.status === 'perfect'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : outcome.grade.status === 'near'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-rose-200 bg-rose-50 text-rose-950'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {outcome.grade.status === 'perfect' ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 text-emerald-600"
                  />
                ) : outcome.grade.status === 'near' ? (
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
                <p className="text-sm font-extrabold sm:text-base">
                  {outcome.grade.status === 'perfect'
                    ? fichasEs.study.write.correctTitle
                    : outcome.grade.status === 'near'
                      ? fichasEs.study.write.nearTitle(vocab.lemma)
                      : fichasEs.study.write.wrongTitle}
                </p>
              </div>

              {outcome.grade.status === 'perfect' ? (
                <p className="mt-1.5 text-xl font-extrabold text-emerald-900">
                  {vocab.lemma}
                </p>
              ) : outcome.dontKnow ? (
                <div className="mt-2">
                  <p className="text-[11px] font-bold uppercase text-rose-800">
                    {fichasEs.study.write.correctAnswerLabel}
                  </p>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-900">
                    {vocab.lemma}
                  </p>
                </div>
              ) : diff ? (
                <div className="mt-2.5 space-y-1.5 text-sm">
                  {typedAnswer.trim().length > 0 ? (
                    <div>
                      <span className="mr-2 text-xs font-semibold text-slate-600">
                        {fichasEs.study.write.youWroteLabel}:
                      </span>
                      <HighlightedDiffText
                        segments={diff.givenSegments}
                        highlightClassName={
                          outcome.grade.status === 'near'
                            ? 'bg-amber-100 text-amber-950 decoration-amber-600'
                            : 'bg-rose-100 text-rose-950 decoration-rose-600'
                        }
                      />
                    </div>
                  ) : null}
                  <div>
                    <span className="mr-2 text-xs font-semibold text-slate-600">
                      {fichasEs.study.write.correctAnswerLabel}:
                    </span>
                    <HighlightedDiffText
                      segments={diff.expectedSegments}
                      highlightClassName="bg-emerald-100 text-emerald-950 decoration-emerald-600"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onSpeakWord}
              aria-label={fichasEs.study.listenWordAria}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/85 text-emerald-700 shadow-2xs transition hover:bg-white focus-visible:outline-2 focus-visible:outline-emerald-600"
            >
              <Volume2 aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          {vocab.example_en ? (
            <div className="mt-3 border-t border-slate-200/70 pt-2.5 text-xs">
              <p className="font-semibold text-slate-800">{vocab.example_en}</p>
              {vocab.example_es ? (
                <p className="mt-0.5 text-slate-600">{vocab.example_es}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Full Interactive Study Mode Screen (/fichas/estudiar)
// =============================================================================

export interface FlashcardsStudyClientProps {
  userId: string | null;
  studyDayKey: string;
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

export function FlashcardsStudyClient({
  userId,
  studyDayKey,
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
}: FlashcardsStudyClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deckUnitFilter = searchParams.get('mazo');
  const startAhead = searchParams.get('adelantar') === '1';

  const [guestCompletedIds, setGuestCompletedIds] = useState<string[]>([]);
  const [srsByVocabId, setSrsByVocabId] =
    useState<Record<string, InitialSrsRecord>>(initialSrsMap);
  const [newStudiedToday, setNewStudiedToday] = useState(initialNewStudiedToday);
  const [reviewsDoneToday, setReviewsDoneToday] = useState(
    initialReviewsDoneToday
  );
  const [extraBatchLimit, setExtraBatchLimit] = useState(0);

  const [settings, setSettings] = useState<FlashcardStudySettings>(() => ({
    studyHowMode: 'mixed',
    autoplayAudio,
    showExampleFront,
    autoGradeOnCorrect: true,
    newCardsPerDay,
  }));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [markedIds, setMarkedIds] = useState<Set<string>>(() => new Set());

  // Session metrics
  const sessionStartedAtRef = useRef<number>(Date.now());
  const [sessionReviewedCount, setSessionReviewedCount] = useState(0);
  const [sessionNonAgainCount, setSessionNonAgainCount] = useState(0);
  const [forceAheadNowMs, setForceAheadNowMs] = useState<number | null>(() =>
    startAhead ? Date.now() + 11 * 60_000 : null
  );
  const [clockTickMs, setClockTickMs] = useState<number>(() => Date.now());

  // Active card interaction states
  const [flipRevealed, setFlipRevealed] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [hintUsed, setHintUsed] = useState(false);
  const [writeOutcome, setWriteOutcome] = useState<WriteGradedOutcome | null>(
    null
  );
  const [manualGradePickerOpen, setManualGradePickerOpen] = useState(false);
  const [countdownActive, setCountdownActive] = useState(false);
  const [savingRating, setSavingRating] = useState(false);

  // Undo state (5-second toast + Z shortcut + menu option)
  const [lastUndo, setLastUndo] =
    useState<UndoReviewSnapshot<InitialSrsRecord> | null>(null);
  const [undoToastVisible, setUndoToastVisible] = useState(false);

  // Mobile visualViewport keyboard inset tracking (keeps header + center + action bar pinned inside visible area)
  const [visualBox, setVisualBox] = useState<{
    height: number;
    offsetTop: number;
  } | null>(null);

  const cardShownAtRef = useRef<number>(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const changeGradeBtnRef = useRef<HTMLButtonElement | null>(null);
  const autoPlayedCardIdRef = useRef<string | null>(null);

  useEffect(() => {
    warmUpSpeechVoices();
    setSettings(
      readFlashcardStudySettings({
        autoplayAudio,
        showExampleFront,
        newCardsPerDay,
      })
    );
    setMarkedIds(readMarkedVocabIds());
    setExtraBatchLimit(readTodayExtraBatch(studyDayKey));
    return () => {
      stopAudio();
    };
  }, [autoplayAudio, newCardsPerDay, showExampleFront, studyDayKey]);

  // Track mobile virtual keyboard & window resizes via window.visualViewport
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
        setVisualBox({
          height: window.innerHeight,
          offsetTop: 0,
        });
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

  // Hydrate guest SRS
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
      // Ignore
    }
  }, [userId]);

  const persistGuestMap = useCallback(
    (nextMap: Record<string, InitialSrsRecord>) => {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(
          GUEST_SRS_STORAGE_KEY,
          JSON.stringify(nextMap)
        );
      } catch {
        // Ignore
      }
    },
    []
  );

  const effectiveCompletedSet = useMemo(() => {
    const ids = userId ? completedLessonIds : guestCompletedIds;
    return new Set(ids);
  }, [completedLessonIds, guestCompletedIds, userId]);

  const usingStarterPack = effectiveCompletedSet.size === 0;

  const unlockedDeck = useMemo(() => {
    return vocabCatalog.filter((item) => {
      if (deckUnitFilter && !item.unitIds.includes(deckUnitFilter)) {
        return false;
      }
      if (srsByVocabId[item.id]) return true;
      if (usingStarterPack) return item.isStarterLesson;
      return item.lessonIds.some((lid) => effectiveCompletedSet.has(lid));
    });
  }, [
    deckUnitFilter,
    effectiveCompletedSet,
    srsByVocabId,
    usingStarterPack,
    vocabCatalog,
  ]);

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

  const effectiveQueueNow = useMemo(() => {
    const baseMs = Math.max(clockTickMs, Date.now());
    if (forceAheadNowMs && forceAheadNowMs > baseMs) {
      return new Date(forceAheadNowMs);
    }
    return new Date(baseMs);
  }, [clockTickMs, forceAheadNowMs]);

  const queue = useMemo(() => {
    return buildDailyStudyQueue(studyItems, {
      newCardsPerDay: settings.newCardsPerDay + extraBatchLimit,
      maxReviewsPerDay: maxReviewsPerDay + extraBatchLimit,
      newStudiedToday,
      reviewsDoneToday,
      mixNewWithReviews,
      now: effectiveQueueNow,
    });
  }, [
    effectiveQueueNow,
    extraBatchLimit,
    maxReviewsPerDay,
    mixNewWithReviews,
    newStudiedToday,
    reviewsDoneToday,
    settings.newCardsPerDay,
    studyItems,
  ]);

  const ankiCounts = useMemo(() => computeAnkiBucketCounts(queue), [queue]);
  const currentItem = queue[0] ?? null;

  const activeCardMode: ActiveCardInteractionMode = useMemo(() => {
    if (!currentItem) return 'flip';
    return resolveCardStudyMode(settings.studyHowMode, currentItem.state);
  }, [currentItem, settings.studyHowMode]);

  const activeBucket: AnkiCounterBucket | null = useMemo(() => {
    if (!currentItem) return null;
    return getActiveCounterBucket(currentItem.state);
  }, [currentItem]);

  const upcomingInfo = useMemo(
    () => findUpcomingDueInfo(studyItems, new Date(clockTickMs), 10),
    [clockTickMs, studyItems]
  );

  // Tick every 15s when waiting for a soon-due learning card
  useEffect(() => {
    if (queue.length > 0 || !upcomingInfo.soonLearningItem) return;
    const id = window.setInterval(() => {
      setClockTickMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(id);
  }, [queue.length, upcomingInfo.soonLearningItem]);

  const resetCardInteraction = useCallback(() => {
    setFlipRevealed(false);
    setTypedAnswer('');
    setHintUsed(false);
    setWriteOutcome(null);
    setManualGradePickerOpen(false);
    setCountdownActive(false);
    setMenuOpen(false);
    cardShownAtRef.current = Date.now();
  }, []);

  // Autoplay English word on Flip front if `autoplayAudio` is enabled
  useEffect(() => {
    if (!currentItem) return;
    if (activeCardMode !== 'flip') return;
    if (!settings.autoplayAudio) return;
    if (autoPlayedCardIdRef.current === currentItem.id) return;

    autoPlayedCardIdRef.current = currentItem.id;
    playEnglishAudio({
      text: currentItem.payload.vocab.lemma,
      audioAssetId: currentItem.payload.vocab.audio_asset_id,
    });
  }, [activeCardMode, currentItem, settings.autoplayAudio]);

  // Focus text input automatically on Write cards
  useEffect(() => {
    if (!currentItem || activeCardMode !== 'write' || writeOutcome) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 25);
    return () => window.clearTimeout(timer);
  }, [activeCardMode, currentItem, writeOutcome]);

  const speakWord = useCallback((vocab: FlashcardVocabItem) => {
    playEnglishAudio({
      text: vocab.lemma,
      audioAssetId: vocab.audio_asset_id,
    });
  }, []);

  const speakExample = useCallback((vocab: FlashcardVocabItem) => {
    if (!vocab.example_en) return;
    playEnglishAudio({ text: vocab.example_en });
  }, []);

  const commitCardRating = useCallback(
    async (rawRating: FsrsRating) => {
      if (!currentItem || savingRating) return;
      setSavingRating(true);
      setCountdownActive(false);

      const rating = clampRatingWithHint(rawRating, hintUsed);
      const now = new Date();
      const vocabId = currentItem.payload.vocab.id;
      const hadPrev = Boolean(srsByVocabId[vocabId]);
      const prevRecord = srsByVocabId[vocabId] ?? null;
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

      setSessionReviewedCount((c) => c + 1);
      if (rating !== 1) {
        setSessionNonAgainCount((c) => c + 1);
      }

      const reviewedAtIso = now.toISOString();
      let insertedLogId: number | null = null;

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
          supabase
            .from('review_logs')
            .insert({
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
              reviewed_at: reviewedAtIso,
            })
            .select('id')
            .maybeSingle(),
        ]);

        if (logRes.data?.id !== undefined) {
          insertedLogId = logRes.data.id;
        }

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
              reviewed_at: reviewedAtIso,
            });
            window.localStorage.setItem(
              PENDING_REVIEWS_STORAGE_KEY,
              JSON.stringify(existing)
            );
          } catch {
            // Ignore
          }
        }
      }

      setLastUndo({
        vocabId,
        hadPreviousRecord: hadPrev,
        previousRecord: prevRecord,
        wasNewCard: wasNew,
        rating,
        reviewLogId: insertedLogId,
        reviewedAtIso,
      });
      setUndoToastVisible(true);
      setClockTickMs(Date.now());
      autoPlayedCardIdRef.current = null;
      setSavingRating(false);
      resetCardInteraction();
    },
    [
      currentItem,
      hintUsed,
      persistGuestMap,
      resetCardInteraction,
      savingRating,
      srsByVocabId,
      userId,
    ]
  );

  // Hide 5-second Undo toast automatically
  useEffect(() => {
    if (!undoToastVisible || !lastUndo) return;
    const timer = window.setTimeout(() => {
      setUndoToastVisible(false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [lastUndo, undoToastVisible]);

  const handleUndo = useCallback(async () => {
    if (!lastUndo) return;
    const snapshot = lastUndo;
    setLastUndo(null);
    setUndoToastVisible(false);
    setMenuOpen(false);

    const restored = applyUndoReviewSnapshot({
      srsMap: srsByVocabId,
      newStudiedToday,
      reviewsDoneToday,
      snapshot,
    });

    setSrsByVocabId(restored.srsMap);
    if (!userId) {
      persistGuestMap(restored.srsMap);
    }
    setNewStudiedToday(restored.newStudiedToday);
    setReviewsDoneToday(restored.reviewsDoneToday);
    setSessionReviewedCount((c) => Math.max(0, c - 1));
    if (snapshot.rating !== 1) {
      setSessionNonAgainCount((c) => Math.max(0, c - 1));
    }
    autoPlayedCardIdRef.current = null;
    resetCardInteraction();

    if (userId) {
      const supabase = createClient();
      const prev = snapshot.previousRecord;
      if (snapshot.hadPreviousRecord && prev) {
        await supabase.from('user_vocab_srs').upsert(
          {
            user_id: userId,
            vocab_item_id: snapshot.vocabId,
            kind: 'reverse',
            due: prev.due,
            stability: prev.stability,
            difficulty: prev.difficulty,
            elapsed_days: prev.elapsed_days,
            scheduled_days: prev.scheduled_days,
            learning_steps: prev.learning_steps,
            reps: prev.reps,
            lapses: prev.lapses,
            state: prev.state,
            last_review: prev.last_review,
            suspended: prev.suspended,
            buried_until: prev.buried_until,
          },
          { onConflict: 'user_id,vocab_item_id' }
        );
      } else {
        const empty = createEmptyFsrsCard(new Date(0));
        await supabase.from('user_vocab_srs').upsert(
          {
            user_id: userId,
            vocab_item_id: snapshot.vocabId,
            kind: 'reverse',
            due: empty.due,
            stability: 0,
            difficulty: 0,
            elapsed_days: 0,
            scheduled_days: 0,
            learning_steps: 0,
            reps: 0,
            lapses: 0,
            state: 0,
            last_review: null,
            buried_until: null,
          },
          { onConflict: 'user_id,vocab_item_id' }
        );
      }

      if (snapshot.reviewLogId !== null) {
        await supabase
          .from('review_logs')
          .delete()
          .eq('id', snapshot.reviewLogId)
          .eq('user_id', userId);
      } else {
        await supabase
          .from('review_logs')
          .delete()
          .eq('user_id', userId)
          .eq('vocab_item_id', snapshot.vocabId)
          .eq('reviewed_at', snapshot.reviewedAtIso);
      }
    }
  }, [
    lastUndo,
    newStudiedToday,
    persistGuestMap,
    resetCardInteraction,
    reviewsDoneToday,
    srsByVocabId,
    userId,
  ]);

  // 1.5s Auto-grade countdown in Write mode when correct/near and autoGradeOnCorrect is active
  useEffect(() => {
    if (!countdownActive || !writeOutcome) return;
    const timer = window.setTimeout(() => {
      void commitCardRating(writeOutcome.autoRating);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [commitCardRating, countdownActive, writeOutcome]);

  const handleWriteCheck = useCallback(() => {
    if (!currentItem || writeOutcome) return;
    if (!typedAnswer.trim()) return;

    const evaluated = gradeWrittenFlashcardAnswer(
      typedAnswer,
      currentItem.payload.vocab.lemma,
      currentItem.payload.vocab.pos_type
    );
    const autoRating = computeAutoWriteRating({
      status: evaluated.status,
      usedHint: hintUsed,
      dontKnow: false,
    });

    const outcome: WriteGradedOutcome = {
      grade: evaluated,
      dontKnow: false,
      usedHint: hintUsed,
      autoRating,
    };
    setWriteOutcome(outcome);

    if (settings.autoplayAudio) {
      speakWord(currentItem.payload.vocab);
    }

    const isSuccess =
      evaluated.status === 'perfect' || evaluated.status === 'near';
    if (isSuccess && settings.autoGradeOnCorrect) {
      setCountdownActive(true);
      window.setTimeout(() => {
        changeGradeBtnRef.current?.focus();
      }, 25);
    } else if (!isSuccess) {
      window.setTimeout(() => {
        continueBtnRef.current?.focus();
      }, 25);
    }
  }, [
    currentItem,
    hintUsed,
    settings.autoGradeOnCorrect,
    settings.autoplayAudio,
    speakWord,
    typedAnswer,
    writeOutcome,
  ]);

  const handleDontKnow = useCallback(() => {
    if (!currentItem || writeOutcome) return;
    const outcome: WriteGradedOutcome = {
      grade: {
        status: 'wrong',
        isGreen: false,
        showCorrection: true,
        editDistance: currentItem.payload.vocab.lemma.length,
        normalizedGiven: '',
        normalizedExpected: currentItem.payload.vocab.lemma.toLowerCase(),
        suggestedRating: 1,
      },
      dontKnow: true,
      usedHint: hintUsed,
      autoRating: 1,
    };
    setWriteOutcome(outcome);

    if (settings.autoplayAudio) {
      speakWord(currentItem.payload.vocab);
    }

    window.setTimeout(() => {
      continueBtnRef.current?.focus();
    }, 25);
  }, [currentItem, hintUsed, settings.autoplayAudio, speakWord, writeOutcome]);

  const handleBury = useCallback(async () => {
    if (!currentItem) return;
    setMenuOpen(false);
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

    autoPlayedCardIdRef.current = null;
    resetCardInteraction();
  }, [currentItem, persistGuestMap, resetCardInteraction, userId]);

  const handleSuspend = useCallback(async () => {
    if (!currentItem) return;
    setMenuOpen(false);
    const vocabId = currentItem.payload.vocab.id;
    const prevSrs = currentItem.payload.srs;

    const updatedRecord: InitialSrsRecord = {
      ...prevSrs,
      vocab_item_id: vocabId,
      suspended: true,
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
          suspended: true,
        },
        { onConflict: 'user_id,vocab_item_id' }
      );
    }

    autoPlayedCardIdRef.current = null;
    resetCardInteraction();
  }, [currentItem, persistGuestMap, resetCardInteraction, userId]);

  const handleToggleMark = useCallback(() => {
    if (!currentItem) return;
    setMenuOpen(false);
    toggleMarkedVocabId(currentItem.id);
    setMarkedIds(readMarkedVocabIds());
  }, [currentItem]);

  // Desktop keyboard shortcuts:
  // - Z: Undo (when not typing inside an active input)
  // - Space / Enter: Show answer in Flip front
  // - 1..4: Rate when 4 buttons are visible
  // - Enter: Continue on wrong/don't-know panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen) return;
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (
        (e.key === 'z' || e.key === 'Z') &&
        !isInputFocused &&
        !e.metaKey &&
        !e.ctrlKey &&
        lastUndo
      ) {
        e.preventDefault();
        void handleUndo();
        return;
      }

      if (!currentItem) return;

      if (activeCardMode === 'flip') {
        if (!flipRevealed && (e.key === ' ' || e.key === 'Enter')) {
          if (target?.tagName === 'BUTTON') return;
          e.preventDefault();
          setFlipRevealed(true);
          return;
        }
        if (
          flipRevealed &&
          (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4')
        ) {
          e.preventDefault();
          void commitCardRating(Number(e.key) as FsrsRating);
        }
        return;
      }

      // Write mode after checking
      if (writeOutcome) {
        const isWrong = writeOutcome.grade.status === 'wrong';
        const showFourButtons =
          !isWrong &&
          (!settings.autoGradeOnCorrect || manualGradePickerOpen);

        if (
          showFourButtons &&
          (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4')
        ) {
          const num = Number(e.key) as FsrsRating;
          const maxAllowed: FsrsRating = hintUsed ? 2 : 4;
          if (num <= maxAllowed) {
            e.preventDefault();
            void commitCardRating(num);
          }
          return;
        }

        if (isWrong && e.key === 'Enter') {
          e.preventDefault();
          void commitCardRating(1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCardMode,
    commitCardRating,
    currentItem,
    flipRevealed,
    handleUndo,
    hintUsed,
    lastUndo,
    manualGradePickerOpen,
    settings.autoGradeOnCorrect,
    settingsOpen,
    writeOutcome,
  ]);

  const intervalPreviews = useMemo(() => {
    if (!currentItem) return null;
    return previewFsrsIntervals(currentItem.payload.srs);
  }, [currentItem]);

  const sessionTotalTarget = sessionReviewedCount + queue.length;
  const unstudiedRemainingInDeck = useMemo(
    () => studyItems.filter((i) => !i.suspended && i.state === 0).length,
    [studyItems]
  );

  const exitToSummary = () => {
    stopAudio();
    router.push('/fichas');
    router.refresh();
  };

  const handleExtraStudyInSession = () => {
    const nextExtra = extraBatchLimit + 10;
    setExtraBatchLimit(nextExtra);
    writeTodayExtraBatch(studyDayKey, nextExtra);
  };

  const elapsedMinutesLabel = useMemo(() => {
    const secs = Math.max(
      1,
      Math.round((Date.now() - sessionStartedAtRef.current) / 1000)
    );
    if (secs < 60) return `${secs} s`;
    const mins = Math.round(secs / 60);
    return `${mins} min`;
  }, [sessionReviewedCount, queue.length]);

  const accuracyPct =
    sessionReviewedCount > 0
      ? Math.round((sessionNonAgainCount / sessionReviewedCount) * 100)
      : 100;

  const nextDueText = formatNextDueRelativeEs(upcomingInfo.nextDueIso);
  const hintString =
    hintUsed && currentItem
      ? buildFirstLetterHint(currentItem.payload.vocab.lemma)
      : null;
  const isCurrentMarked = currentItem ? markedIds.has(currentItem.id) : false;

  return (
    <div
      style={
        visualBox
          ? {
              height: `${visualBox.height}px`,
              top: `${visualBox.offsetTop}px`,
            }
          : undefined
      }
      className="fixed inset-x-0 top-0 flex h-dvh flex-col overflow-hidden bg-slate-50"
    >
      <StudyHeaderBar
        doneCount={sessionReviewedCount}
        totalCount={sessionTotalTarget}
        counts={ankiCounts}
        activeBucket={activeBucket}
        menuOpen={menuOpen}
        canUndo={Boolean(lastUndo)}
        isMarked={isCurrentMarked}
        lessonSlug={currentItem?.payload.vocab.firstLessonSlug ?? null}
        onExit={exitToSummary}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onUndo={() => void handleUndo()}
        onBury={() => void handleBury()}
        onSuspend={() => void handleSuspend()}
        onToggleMark={handleToggleMark}
        onOpenSettings={() => {
          setMenuOpen(false);
          setSettingsOpen(true);
        }}
      />

      {/* Center Stage */}
      <main className="mx-auto flex min-h-0 w-full max-w-[640px] flex-1 flex-col overflow-y-auto">
        {currentItem ? (
          activeCardMode === 'flip' ? (
            <FlipStudyBody
              vocab={currentItem.payload.vocab}
              revealed={flipRevealed}
              showExampleFront={settings.showExampleFront}
              isMarked={isCurrentMarked}
              onReveal={() => setFlipRevealed(true)}
              onSpeakWord={() => speakWord(currentItem.payload.vocab)}
              onSpeakExample={() => speakExample(currentItem.payload.vocab)}
            />
          ) : (
            <WriteStudyBody
              vocab={currentItem.payload.vocab}
              typedAnswer={typedAnswer}
              showExampleFront={settings.showExampleFront}
              hintText={hintString}
              outcome={writeOutcome}
              isMarked={isCurrentMarked}
              inputRef={inputRef}
              onChangeInput={setTypedAnswer}
              onSubmitCheck={handleWriteCheck}
              onRequestHint={() => {
                setHintUsed(true);
                inputRef.current?.focus();
              }}
              onSpeakWord={() => speakWord(currentItem.payload.vocab)}
            />
          )
        ) : upcomingInfo.soonLearningItem &&
          upcomingInfo.soonMinutes !== null ? (
          /* Learning card due within < 10 minutes */
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <Clock aria-hidden="true" className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
              {fichasEs.study.soonDue.title(upcomingInfo.soonMinutes)}
            </h1>
            <p className="mt-1.5 max-w-sm text-sm text-slate-600">
              {fichasEs.study.soonDue.subtitle}
            </p>
            <div className="mt-6 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => setClockTickMs(Date.now())}
                className="flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                {fichasEs.study.soonDue.waitButton}
              </button>
              <button
                type="button"
                onClick={() => setForceAheadNowMs(Date.now() + 11 * 60_000)}
                className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {fichasEs.study.soonDue.studyAnywayButton}
              </button>
            </div>
          </div>
        ) : (
          /* End of Session View */
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 aria-hidden="true" className="h-9 w-9" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              {fichasEs.study.finished.title}
            </h1>

            <div className="mt-6 grid w-full max-w-md grid-cols-3 divide-x divide-slate-200 py-2">
              <div className="px-2">
                <p className="text-2xl font-extrabold tabular-nums text-slate-900">
                  {sessionReviewedCount}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-500">
                  {fichasEs.study.finished.cardsReviewedLabel}
                </p>
              </div>
              <div className="px-2">
                <p className="text-2xl font-extrabold tabular-nums text-slate-900">
                  {elapsedMinutesLabel}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-500">
                  {fichasEs.study.finished.elapsedLabel}
                </p>
              </div>
              <div className="px-2">
                <p className="text-2xl font-extrabold tabular-nums text-emerald-600">
                  {accuracyPct}%
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-500">
                  {fichasEs.study.finished.accuracyLabel}
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs font-medium text-slate-500">
              {nextDueText
                ? fichasEs.study.finished.nextDueLine(nextDueText)
                : fichasEs.study.finished.noNextDueLine}
            </p>

            <div className="mt-6 w-full max-w-sm space-y-2.5">
              <button
                type="button"
                onClick={exitToSummary}
                className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {fichasEs.study.finished.backToSummaryButton}
              </button>

              {unstudiedRemainingInDeck > 0 ? (
                <button
                  type="button"
                  onClick={handleExtraStudyInSession}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  <span>{fichasEs.study.finished.extraStudyButton}</span>
                </button>
              ) : null}
            </div>
          </div>
        )}
      </main>

      {/* Brief 5-second Undo Toast above the fixed action bar */}
      {undoToastVisible && lastUndo ? (
        <div
          role="status"
          aria-live="polite"
          className="mx-auto mb-2 flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 shadow-md"
        >
          <span>
            {fichasEs.study.undoToast(fichasEs.study.ratings[lastUndo.rating])}
          </span>
          <button
            type="button"
            onClick={() => void handleUndo()}
            className="min-h-8 rounded-lg px-2 py-1 font-extrabold text-emerald-700 underline focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            {fichasEs.study.undoAction}
          </button>
        </div>
      ) : null}

      {/* Fixed Bottom Action Bar — stays visible above mobile virtual keyboard + safe-area */}
      {currentItem && intervalPreviews ? (
        <footer
          data-testid="study-action-bar"
          className="shrink-0 border-t border-slate-200/80 bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="mx-auto w-full max-w-[640px] px-4 pt-2.5">
            {activeCardMode === 'flip' ? (
              !flipRevealed ? (
                <button
                  type="button"
                  onClick={() => setFlipRevealed(true)}
                  className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.99]"
                >
                  {fichasEs.study.flip.showAnswerButton}
                </button>
              ) : (
                <FsrsFourRatingButtons
                  intervals={intervalPreviews}
                  disabled={savingRating}
                  onRate={(r) => void commitCardRating(r)}
                />
              )
            ) : !writeOutcome ? (
              /* Write mode prompt actions: primary "Comprobar" + discreet secondary "No lo sé" */
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDontKnow}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-2xl px-4 py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                >
                  {fichasEs.study.write.dontKnowButton}
                </button>
                <button
                  type="button"
                  disabled={!typedAnswer.trim()}
                  onClick={handleWriteCheck}
                  className="flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {fichasEs.study.write.checkButton}
                </button>
              </div>
            ) : writeOutcome.grade.status === 'wrong' ? (
              /* Wrong or "No lo sé": auto-applies Otra vez on Continue + discreet "Estaba casi bien" */
              <div className="space-y-2">
                <button
                  ref={continueBtnRef}
                  type="button"
                  disabled={savingRating}
                  onClick={() => void commitCardRating(1)}
                  className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  {fichasEs.study.write.continueButton}
                </button>
                {!writeOutcome.dontKnow ? (
                  <div className="text-center">
                    <button
                      type="button"
                      disabled={savingRating}
                      onClick={() => void commitCardRating(2)}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-500 underline transition hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
                    >
                      {fichasEs.study.write.almostRightLink}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : countdownActive && !manualGradePickerOpen ? (
              /* Auto-grade 1.5s visible countdown bar + "Cambiar nota" button */
              <div className="space-y-2.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full origin-left bg-emerald-600"
                    style={{
                      animation: 'fichasCountdownShrink 1.5s linear forwards',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600">
                    {fichasEs.study.write.autoRateLabel(
                      fichasEs.study.ratings[writeOutcome.autoRating]
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      ref={changeGradeBtnRef}
                      type="button"
                      onClick={() => {
                        setCountdownActive(false);
                        setManualGradePickerOpen(true);
                      }}
                      className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
                    >
                      {fichasEs.study.write.changeGradeButton}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void commitCardRating(writeOutcome.autoRating)
                      }
                      className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600"
                    >
                      {fichasEs.study.write.continueButton}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Auto-grade off OR "Cambiar nota" clicked -> show rating buttons (capped at Difícil if hint used) */
              <FsrsFourRatingButtons
                intervals={intervalPreviews}
                maxRating={hintUsed ? 2 : 4}
                disabled={savingRating}
                onRate={(r) => void commitCardRating(r)}
              />
            )}
          </div>
        </footer>
      ) : null}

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
