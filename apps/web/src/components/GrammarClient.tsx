'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  Clock,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import {
  LEVEL_CODES,
  computeCurriculumOrder,
  computeGrammarSummary,
  computeMasteryState,
  filterAndSortGrammarPoints,
  formatRelativeTimeEs,
  normalizeGrammarExample,
  normalizeGrammarFilter,
  normalizeGrammarSort,
  selectGrammarPracticeExercises,
  type CurriculumLessonGrammarLink,
  type CurriculumLessonMeta,
  type CurriculumUnitMeta,
  type ExerciseType,
  type GrammarExampleJson,
  type GrammarFilter,
  type GrammarLevelSummary,
  type GrammarPointInput,
  type GrammarSortOrder,
  type MasteryState,
  type OrderedGrammarPoint,
} from '@duolanguage/shared';
import { createClient } from '../lib/supabase/client';
import {
  GRAMMAR_UPDATED_EVENT,
  readLocalExerciseOutcomes,
} from '../lib/attempt-queue';
import { readGuestState } from '../lib/guest-progress';
import type { NavHeaderData } from '../lib/nav-server';
import { grammarEs } from '../i18n/grammar-es';
import { AppNavigation } from './AppNavigation';
import { GrammarExplanationCard } from './GrammarExplanationCard';
import {
  LessonPlayerClient,
  type PlayableExercise,
  type PracticeSessionSummary,
} from './LessonPlayerClient';

const GRAMMAR_SNAPSHOT_PREFIX = 'duolanguage:grammar-cache:v1:';

export interface GrammarPointDetailData {
  id: string;
  explanationMd: string;
  examples: GrammarExampleJson[];
}

export function isMissingRpcError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof rec.code === 'string' ? rec.code : '';
  const msg = `${typeof rec.message === 'string' ? rec.message : ''} ${
    typeof rec.details === 'string' ? rec.details : ''
  }`.toLowerCase();

  if (code === 'PGRST202' || code === '42883') {
    return true;
  }
  return (
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

interface CachedLevelSnapshot {
  levelCode: string;
  savedAt: string;
  points: OrderedGrammarPoint[];
  summary: GrammarLevelSummary;
}

function saveLevelSnapshot(
  levelCode: string,
  points: OrderedGrammarPoint[],
  summary: GrammarLevelSummary
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: CachedLevelSnapshot = {
      levelCode,
      savedAt: new Date().toISOString(),
      points,
      summary,
    };
    window.localStorage.setItem(
      `${GRAMMAR_SNAPSHOT_PREFIX}${levelCode}`,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore quota errors
  }
}

function readLevelSnapshot(levelCode: string): CachedLevelSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(
      `${GRAMMAR_SNAPSHOT_PREFIX}${levelCode}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLevelSnapshot;
    if (!parsed || !Array.isArray(parsed.points) || !parsed.summary) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function MasteryStatusBadge({
  state,
  size = 'sm',
}: {
  state: MasteryState;
  size?: 'sm' | 'md';
}) {
  const label = grammarEs.states[state];
  const sizeCls =
    size === 'md'
      ? 'px-3 py-1.5 text-xs gap-1.5'
      : 'px-2.5 py-1 text-[11px] gap-1';

  if (state === 'mastered') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 font-bold whitespace-nowrap text-emerald-800 ${sizeCls}`}
      >
        <CheckCircle2
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-emerald-600"
        />
        <span>{label}</span>
      </span>
    );
  }

  if (state === 'learning') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-amber-200 bg-amber-50 font-bold whitespace-nowrap text-amber-800 ${sizeCls}`}
      >
        <CircleDot
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-amber-600"
        />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border border-slate-200 bg-slate-100 font-bold whitespace-nowrap text-slate-700 ${sizeCls}`}
    >
      <CircleDashed
        aria-hidden="true"
        className="h-3.5 w-3.5 shrink-0 text-slate-500"
      />
      <span>{label}</span>
    </span>
  );
}

export interface GrammarSummaryCardProps {
  summary: GrammarLevelSummary;
}

export function GrammarSummaryCard({ summary }: GrammarSummaryCardProps) {
  const total = Math.max(0, summary.total);
  const masteredPct = total > 0 ? (summary.mastered / total) * 100 : 0;
  const learningPct = total > 0 ? (summary.learning / total) * 100 : 0;
  const notStartedPct = Math.max(0, 100 - masteredPct - learningPct);

  return (
    <section
      aria-label={grammarEs.summaryHeading}
      className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {grammarEs.summaryHeading}
        </h2>
        <p className="text-base font-extrabold text-slate-900 sm:text-lg">
          {grammarEs.summaryMasteredOfTotal(summary.mastered, summary.total)}
        </p>
      </div>

      {/* Segmented 3-part progress bar */}
      <div
        role="img"
        aria-label={grammarEs.summaryBarAria(
          summary.mastered,
          summary.learning,
          summary.not_started,
          summary.total
        )}
        className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        {summary.mastered > 0 ? (
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${masteredPct}%` }}
          />
        ) : null}
        {summary.learning > 0 ? (
          <div
            className="h-full bg-amber-500 transition-all duration-300"
            style={{ width: `${learningPct}%` }}
          />
        ) : null}
        {summary.not_started > 0 ? (
          <div
            className="h-full bg-slate-200 transition-all duration-300"
            style={{ width: `${notStartedPct}%` }}
          />
        ) : null}
      </div>

      {/* Legend with ICON + TEXT + count */}
      <div className="mt-3.5 grid grid-cols-3 gap-1.5 text-xs sm:gap-2">
        <div className="flex flex-col items-start gap-1 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-2.5 py-2 sm:flex-row sm:items-center sm:gap-1.5">
          <div className="flex items-center gap-1">
            <CheckCircle2
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-emerald-600 sm:h-4 sm:w-4"
            />
            <span className="font-extrabold text-emerald-900 sm:hidden">
              {summary.mastered}
            </span>
          </div>
          <div className="min-w-0">
            <p className="hidden font-extrabold text-emerald-900 sm:block">
              {summary.mastered}
            </p>
            <p className="text-[10px] font-semibold leading-tight text-emerald-800 sm:text-[11px]">
              {grammarEs.summarySegments.mastered}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-1 rounded-2xl border border-amber-200/80 bg-amber-50/60 px-2.5 py-2 sm:flex-row sm:items-center sm:gap-1.5">
          <div className="flex items-center gap-1">
            <CircleDot
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-amber-600 sm:h-4 sm:w-4"
            />
            <span className="font-extrabold text-amber-900 sm:hidden">
              {summary.learning}
            </span>
          </div>
          <div className="min-w-0">
            <p className="hidden font-extrabold text-amber-900 sm:block">
              {summary.learning}
            </p>
            <p className="text-[10px] font-semibold leading-tight text-amber-800 sm:text-[11px]">
              {grammarEs.summarySegments.learning}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-slate-50 px-2.5 py-2 sm:flex-row sm:items-center sm:gap-1.5">
          <div className="flex items-center gap-1">
            <CircleDashed
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-500 sm:h-4 sm:w-4"
            />
            <span className="font-extrabold text-slate-900 sm:hidden">
              {summary.not_started}
            </span>
          </div>
          <div className="min-w-0">
            <p className="hidden font-extrabold text-slate-900 sm:block">
              {summary.not_started}
            </p>
            <p className="text-[10px] font-semibold leading-tight text-slate-600 sm:text-[11px]">
              {grammarEs.summarySegments.not_started}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function GrammarLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando puntos de gramática"
      className="space-y-4"
    >
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <div className="h-4 w-32 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-5 w-36 animate-pulse rounded-lg bg-slate-200" />
        </div>
        <div className="mt-3 h-3.5 w-full animate-pulse rounded-full bg-slate-200" />
        <div className="mt-3.5 grid grid-cols-3 gap-2">
          <div className="h-12 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-12 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-12 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="h-5 w-48 animate-pulse rounded-lg bg-slate-200" />
                <div className="h-6 w-24 animate-pulse rounded-full bg-slate-100" />
              </div>
              <div className="mt-3 flex gap-3">
                <div className="h-3.5 w-24 animate-pulse rounded-md bg-slate-100" />
                <div className="h-3.5 w-24 animate-pulse rounded-md bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden lg:col-span-5 lg:block">
          <div className="h-96 animate-pulse rounded-3xl border border-slate-200 bg-white p-6" />
        </div>
      </div>
    </div>
  );
}

export interface GrammarPointListViewProps {
  points: ReadonlyArray<OrderedGrammarPoint>;
  summary: GrammarLevelSummary;
  filter: GrammarFilter;
  sort: GrammarSortOrder;
  selectedPointId: string | null;
  isGuest: boolean;
  isOfflineSnapshot: boolean;
  errorKind: 'none' | 'generic' | 'missing_rpc';
  loading: boolean;
  nowDate?: Date;
  onChangeFilter: (next: GrammarFilter) => void;
  onChangeSort: (next: GrammarSortOrder) => void;
  onSelectPoint: (point: OrderedGrammarPoint) => void;
  onRetry: () => void;
}

export function GrammarPointListView({
  points,
  summary,
  filter,
  sort,
  selectedPointId,
  isGuest,
  isOfflineSnapshot,
  errorKind,
  loading,
  nowDate,
  onChangeFilter,
  onChangeSort,
  onSelectPoint,
  onRetry,
}: GrammarPointListViewProps) {
  const visiblePoints = useMemo(
    () => filterAndSortGrammarPoints(points, filter, sort),
    [points, filter, sort]
  );

  const hasZeroPracticeOverall =
    points.length > 0 && summary.mastered === 0 && summary.learning === 0;

  return (
    <div className="space-y-4">
      {isGuest ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 sm:text-sm">
          <div className="flex items-center gap-2.5">
            <UserPlus
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-emerald-700"
            />
            <p className="font-semibold">{grammarEs.guestRibbonText}</p>
          </div>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold whitespace-nowrap text-white shadow-2xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            {grammarEs.guestRibbonCta}
          </Link>
        </div>
      ) : null}

      {isOfflineSnapshot ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950 sm:text-sm"
        >
          <WifiOff
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-amber-600"
          />
          <span>{grammarEs.offlineBanner}</span>
        </div>
      ) : null}

      {loading ? (
        <GrammarLoadingSkeleton />
      ) : errorKind !== 'none' ? (
        <div
          role="alert"
          className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center shadow-xs"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-rose-600 shadow-2xs">
            <AlertTriangle aria-hidden="true" className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-rose-950">
            {errorKind === 'missing_rpc'
              ? grammarEs.missingDbBanner
              : grammarEs.errorTitle}
          </h2>
          {errorKind === 'generic' ? (
            <p className="mt-1 text-xs text-rose-900 sm:text-sm">
              {grammarEs.errorBody}
            </p>
          ) : null}
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            <span>{grammarEs.retryButton}</span>
          </button>
        </div>
      ) : (
        <>
          <GrammarSummaryCard summary={summary} />

          {hasZeroPracticeOverall ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs text-slate-700 shadow-2xs sm:text-sm"
            >
              <BookOpen
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              />
              <p className="font-medium leading-relaxed">
                {grammarEs.emptyPracticeBanner}
              </p>
            </div>
          ) : null}

          {/* Filter & Sort Controls */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label={grammarEs.filtersAria}
              className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs"
            >
              {(['todos', 'pendientes', 'dominados'] as const).map((key) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeFilter(key)}
                    className={`min-h-11 rounded-xl px-2.5 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:px-3.5 ${
                      active
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {grammarEs.filters[key]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="grammar-sort-select"
                className="text-xs font-bold whitespace-nowrap text-slate-600"
              >
                {grammarEs.sortLabel}
              </label>
              <select
                id="grammar-sort-select"
                aria-label={grammarEs.sortAria}
                value={sort}
                onChange={(e) =>
                  onChangeSort(normalizeGrammarSort(e.target.value))
                }
                className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-2xs outline-none transition focus:border-emerald-500 focus-visible:outline-2 focus-visible:outline-emerald-600 sm:flex-initial"
              >
                <option value="curriculo">{grammarEs.sorts.curriculo}</option>
                <option value="debiles">{grammarEs.sorts.debiles}</option>
              </select>
            </div>
          </div>

          {visiblePoints.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm font-medium text-slate-600 shadow-2xs">
              {grammarEs.noFilteredPoints[filter]}
            </div>
          ) : (
            <ul className="space-y-2.5" role="list">
              {visiblePoints.map((pt) => {
                const isSelected = selectedPointId === pt.grammar_point_id;
                const relativeLast = formatRelativeTimeEs(
                  pt.last_practiced,
                  nowDate
                );

                return (
                  <li key={pt.grammar_point_id}>
                    <button
                      type="button"
                      onClick={() => onSelectPoint(pt)}
                      aria-pressed={isSelected}
                      className={`w-full rounded-2xl border p-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/60 shadow-xs'
                          : 'border-slate-200 bg-white shadow-2xs hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                            {pt.unitPosition !== null &&
                            pt.lessonPosition !== null
                              ? `Unidad ${pt.unitPosition} · Lección ${pt.unitPosition}.${pt.lessonPosition}`
                              : grammarEs.detail.curriculumBadge(
                                  pt.curriculumOrder
                                )}
                          </span>
                          <h3 className="mt-0.5 text-sm font-extrabold leading-snug text-slate-900 sm:text-base">
                            {pt.title}
                          </h3>
                        </div>
                        <MasteryStatusBadge state={pt.state} />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold text-slate-600">
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                          {grammarEs.accuracyValue(pt.accuracyPct)}
                        </span>
                        <span>{grammarEs.hitsTowardsMastery(pt.correct)}</span>
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>
                            {grammarEs.lastPracticedPrefix(relativeLast)}
                          </span>
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

interface GrammarPointDetailPanelProps {
  point: OrderedGrammarPoint | null;
  detail: GrammarPointDetailData | null;
  detailLoading: boolean;
  detailError: boolean;
  practiceLoading: boolean;
  noExercisesForPoint: boolean;
  onCloseMobile?: () => void;
  onStartPractice: (point: OrderedGrammarPoint) => void;
}

function GrammarPointDetailContent({
  point,
  detail,
  detailLoading,
  detailError,
  practiceLoading,
  noExercisesForPoint,
  onCloseMobile,
  onStartPractice,
}: GrammarPointDetailPanelProps) {
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [point?.grammar_point_id]);

  if (!point) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <BookOpen aria-hidden="true" className="h-6 w-6" />
        </div>
        <h3 className="mt-3 text-base font-extrabold text-slate-900">
          {grammarEs.detail.selectPromptTitle}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {grammarEs.detail.selectPromptBody}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col rounded-t-3xl border border-slate-200 bg-white shadow-xs lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-hidden lg:rounded-3xl">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <MasteryStatusBadge state={point.state} size="md" />
            <span className="text-xs font-bold text-slate-500">
              {grammarEs.hitsTowardsMastery(point.correct)}
            </span>
          </div>
          <h2 className="mt-2 text-lg font-extrabold leading-snug text-slate-900">
            {point.title}
          </h2>
        </div>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={grammarEs.detail.closeAria}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-600 lg:hidden"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <div
        ref={scrollBodyRef}
        className="space-y-4 p-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
      >
        {/* Stats grid */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {grammarEs.detail.statsCorrect}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-emerald-700">
              {point.correct}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {grammarEs.detail.statsIncorrect}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-rose-700">
              {point.incorrect}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              {grammarEs.detail.statsAccuracy}
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-slate-900">
              {grammarEs.accuracyShort(point.accuracyPct)}
            </p>
          </div>
        </div>

        {/* Mastery rule line */}
        <p className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
          {grammarEs.detail.masteryRule}
        </p>

        {/* Primary CTA + Lesson Link */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={practiceLoading}
            onClick={() => onStartPractice(point)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.99] disabled:opacity-60"
          >
            <Play aria-hidden="true" className="h-4 w-4 fill-current" />
            <span>
              {practiceLoading
                ? grammarEs.detail.loadingPracticeButton
                : grammarEs.detail.practiceButton}
            </span>
          </button>

          {noExercisesForPoint ? (
            <p
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-900"
            >
              {grammarEs.detail.noExercisesNotice}
            </p>
          ) : null}

          {point.firstLessonSlug ? (
            <Link
              href={`/lesson/${point.firstLessonSlug}`}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <span className="truncate">
                {grammarEs.detail.viewInLesson}
                {point.firstLessonTitle
                  ? ` · ${grammarEs.detail.viewInLessonSub(
                      point.unitPosition,
                      point.lessonPosition,
                      point.firstLessonTitle
                    )}`
                  : ''}
              </span>
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            </Link>
          ) : null}
        </div>

        {/* Reusable Grammar Guide Explanation + Audio Examples */}
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            {grammarEs.detail.explanationHeading}
          </h3>

          {detailLoading ? (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
              <div className="mt-3 h-12 w-full animate-pulse rounded-xl bg-slate-200" />
            </div>
          ) : detailError ? (
            <p className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
              {grammarEs.detail.detailError}
            </p>
          ) : detail ? (
            <GrammarExplanationCard
              explanationMd={detail.explanationMd}
              examples={detail.examples}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export interface GrammarClientProps {
  navData: NavHeaderData;
  initialLevelParam?: string;
  initialFilterParam?: string;
  initialSortParam?: string;
  userId: string | null;
}

export function GrammarClient({
  navData,
  initialLevelParam,
  initialFilterParam,
  initialSortParam,
  userId,
}: GrammarClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawNivelFromUrl = searchParams.get('nivel') ?? initialLevelParam;
  const rawFiltroFromUrl = searchParams.get('filtro') ?? initialFilterParam;
  const rawOrdenFromUrl = searchParams.get('orden') ?? initialSortParam;

  const requestedLevel = useMemo(() => {
    const upper = rawNivelFromUrl?.toUpperCase();
    if (upper && (LEVEL_CODES as readonly string[]).includes(upper)) {
      return upper;
    }
    return navData.levelCode || 'A1';
  }, [rawNivelFromUrl, navData.levelCode]);

  const isGuest = !userId && !navData.userEmail;
  const guestLockedLevel = isGuest && requestedLevel !== 'A1';
  const effectiveLevel = guestLockedLevel ? 'A1' : requestedLevel;

  const activeFilter = useMemo(
    () => normalizeGrammarFilter(rawFiltroFromUrl),
    [rawFiltroFromUrl]
  );
  const activeSort = useMemo(
    () => normalizeGrammarSort(rawOrdenFromUrl),
    [rawOrdenFromUrl]
  );

  const [points, setPoints] = useState<OrderedGrammarPoint[]>([]);
  const [summary, setSummary] = useState<GrammarLevelSummary>({
    total: 0,
    mastered: 0,
    learning: 0,
    not_started: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isOfflineSnapshot, setIsOfflineSnapshot] = useState(false);
  const [errorKind, setErrorKind] = useState<'none' | 'generic' | 'missing_rpc'>(
    'none'
  );

  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const detailCacheRef = useRef<Map<string, GrammarPointDetailData>>(new Map());
  const [activeDetail, setActiveDetail] =
    useState<GrammarPointDetailData | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);

  const [practiceLoading, setPracticeLoading] = useState(false);
  const [noExercisesPointId, setNoExercisesPointId] = useState<string | null>(
    null
  );
  const [activePractice, setActivePractice] = useState<{
    point: OrderedGrammarPoint;
    initialState: MasteryState;
    initialCorrect: number;
    initialIncorrect: number;
    exercises: PlayableExercise[];
    sessionId: number;
  } | null>(null);

  const updateUrlParams = useCallback(
    (next: {
      nivel?: string;
      filtro?: GrammarFilter;
      orden?: GrammarSortOrder;
    }) => {
      const params = new URLSearchParams(searchParams.toString());
      const targetNivel = next.nivel ?? requestedLevel;
      const targetFiltro = next.filtro ?? activeFilter;
      const targetOrden = next.orden ?? activeSort;

      params.set('nivel', targetNivel);
      params.set('filtro', targetFiltro);
      if (targetOrden === 'curriculo') {
        params.delete('orden');
      } else {
        params.set('orden', targetOrden);
      }

      router.push(`/gramatica?${params.toString()}`, { scroll: false });
    },
    [activeFilter, activeSort, requestedLevel, router, searchParams]
  );

  const loadGrammarData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setErrorKind('none');

      // Check immediate offline state before hitting network
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const cached = readLevelSnapshot(effectiveLevel);
        if (cached) {
          setPoints(cached.points);
          setSummary(cached.summary);
          setIsOfflineSnapshot(true);
          setLoading(false);
          return;
        }
      }

      try {
        const supabase = createClient();

        const levelRes = await supabase
          .from('levels')
          .select('id, code')
          .eq('code', effectiveLevel)
          .maybeSingle();

        if (levelRes.error) {
          throw levelRes.error;
        }

        const levelId = levelRes.data?.id;
        if (!levelId) {
          setPoints([]);
          setSummary({ total: 0, mastered: 0, learning: 0, not_started: 0 });
          setLoading(false);
          return;
        }

        const unitsRes = await supabase
          .from('units')
          .select('id, position')
          .eq('level_id', levelId)
          .order('position', { ascending: true });

        if (unitsRes.error) {
          throw unitsRes.error;
        }

        const units: CurriculumUnitMeta[] = unitsRes.data ?? [];
        const unitIds = units.map((u) => u.id);

        const lessonsRes =
          unitIds.length > 0
            ? await supabase
                .from('lessons')
                .select('id, unit_id, slug, title, position, is_level_exam')
                .in('unit_id', unitIds)
                .order('position', { ascending: true })
            : { data: [], error: null };

        if (lessonsRes.error) {
          throw lessonsRes.error;
        }

        const lessons: CurriculumLessonMeta[] = lessonsRes.data ?? [];
        const lessonIds = lessons.map((l) => l.id);

        const lessonGrammarRes =
          lessonIds.length > 0
            ? await supabase
                .from('lesson_grammar')
                .select('lesson_id, grammar_point_id')
                .in('lesson_id', lessonIds)
            : { data: [], error: null };

        if (lessonGrammarRes.error) {
          throw lessonGrammarRes.error;
        }

        const lessonGrammar: CurriculumLessonGrammarLink[] =
          lessonGrammarRes.data ?? [];

        let rawPointInputs: GrammarPointInput[] = [];
        let rpcSummaryRow: GrammarLevelSummary | null = null;

        if (!isGuest) {
          const [progressRpc, summaryRpc] = await Promise.all([
            supabase.rpc('get_grammar_progress', {
              p_level_code: effectiveLevel,
            }),
            supabase.rpc('get_level_grammar_summary', {
              p_level_code: effectiveLevel,
            }),
          ]);

          if (progressRpc.error) {
            throw progressRpc.error;
          }
          if (summaryRpc.error) {
            throw summaryRpc.error;
          }

          rawPointInputs = (progressRpc.data ?? []).map((row) => ({
            grammar_point_id: row.grammar_point_id,
            slug: row.slug,
            title: row.title,
            state: row.state as MasteryState,
            correct: row.correct ?? 0,
            incorrect: row.incorrect ?? 0,
            accuracy:
              row.accuracy !== null && row.accuracy !== undefined
                ? Number(row.accuracy)
                : null,
            last_practiced: row.last_practiced,
          }));

          const sRow = summaryRpc.data?.[0];
          if (sRow) {
            rpcSummaryRow = {
              total: sRow.total ?? 0,
              mastered: sRow.mastered ?? 0,
              learning: sRow.learning ?? 0,
              not_started: sRow.not_started ?? 0,
            };
          }
        } else {
          // Guest mode: fetch public level grammar_points and overlay local counters
          const gpRes = await supabase
            .from('grammar_points')
            .select('id, slug, title')
            .eq('level_id', levelId);

          if (gpRes.error) {
            throw gpRes.error;
          }

          const guest = readGuestState();
          const guestMap = guest.grammarMastery ?? {};

          rawPointInputs = (gpRes.data ?? []).map((gp) => {
            const localRec = guestMap[gp.slug];
            const c = localRec?.correct ?? 0;
            const inc = localRec?.incorrect ?? 0;
            return {
              grammar_point_id: gp.id,
              slug: gp.slug,
              title: gp.title,
              state: computeMasteryState(c, inc),
              correct: c,
              incorrect: inc,
              last_practiced: localRec?.lastPracticed ?? null,
            };
          });
        }

        const ordered = computeCurriculumOrder({
          points: rawPointInputs,
          units,
          lessons,
          lessonGrammar,
        });

        const computedSum = computeGrammarSummary(ordered);
        const finalSummary =
          rpcSummaryRow &&
          rpcSummaryRow.mastered +
            rpcSummaryRow.learning +
            rpcSummaryRow.not_started ===
            ordered.length
            ? rpcSummaryRow
            : computedSum;

        setPoints(ordered);
        setSummary(finalSummary);
        setIsOfflineSnapshot(false);
        saveLevelSnapshot(effectiveLevel, ordered, finalSummary);

        setSelectedPointId((prev) => {
          if (prev && ordered.some((p) => p.grammar_point_id === prev)) {
            return prev;
          }
          return ordered[0]?.grammar_point_id ?? null;
        });
      } catch (err) {
        if (isMissingRpcError(err)) {
          setErrorKind('missing_rpc');
          setIsOfflineSnapshot(false);
        } else {
          const cached = readLevelSnapshot(effectiveLevel);
          if (cached) {
            setPoints(cached.points);
            setSummary(cached.summary);
            setIsOfflineSnapshot(true);
            setErrorKind('none');
          } else {
            setErrorKind('generic');
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [effectiveLevel, isGuest]
  );

  useEffect(() => {
    void loadGrammarData();
  }, [loadGrammarData]);

  // Live refresh without full page reload when attempts or guest grammar update
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let timer: number | null = null;

    const scheduleSilentRefresh = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(() => {
        void loadGrammarData({ silent: true });
      }, 220);
    };

    const handleOnline = () => {
      void loadGrammarData({ silent: true });
    };

    window.addEventListener(GRAMMAR_UPDATED_EVENT, scheduleSilentRefresh);
    window.addEventListener('online', handleOnline);

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
      window.removeEventListener(GRAMMAR_UPDATED_EVENT, scheduleSilentRefresh);
      window.removeEventListener('online', handleOnline);
    };
  }, [loadGrammarData]);

  const selectedPoint = useMemo(
    () =>
      points.find((pt) => pt.grammar_point_id === selectedPointId) ?? null,
    [points, selectedPointId]
  );

  // Lazy-load explanation_md + examples from `grammar_points` when detail opens
  useEffect(() => {
    if (!selectedPointId) {
      setActiveDetail(null);
      setDetailError(false);
      return;
    }

    const cached = detailCacheRef.current.get(selectedPointId);
    if (cached) {
      setActiveDetail(cached);
      setDetailLoading(false);
      setDetailError(false);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setDetailError(false);

    void (async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('grammar_points')
          .select('id, explanation_md, examples')
          .eq('id', selectedPointId)
          .maybeSingle();

        if (cancelled) return;
        if (error || !data) {
          setDetailError(true);
          setDetailLoading(false);
          return;
        }

        const parsedExamples = Array.isArray(data.examples)
          ? (data.examples as Array<Record<string, unknown>>).map((ex) =>
              normalizeGrammarExample(ex)
            )
          : [];

        const detailObj: GrammarPointDetailData = {
          id: data.id,
          explanationMd: data.explanation_md,
          examples: parsedExamples,
        };
        detailCacheRef.current.set(selectedPointId, detailObj);
        setActiveDetail(detailObj);
      } catch {
        if (!cancelled) {
          setDetailError(true);
        }
      } finally {
        if (!cancelled) {
          setDetailLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedPointId]);

  const handleSelectPoint = (point: OrderedGrammarPoint) => {
    setNoExercisesPointId(null);
    setSelectedPointId(point.grammar_point_id);
    setMobileSheetOpen(true);
  };

  const startPointPractice = useCallback(
    async (point: OrderedGrammarPoint) => {
      setPracticeLoading(true);
      setNoExercisesPointId(null);

      try {
        const supabase = createClient();
        const { data: exRows, error: exErr } = await supabase
          .from('exercises')
          .select(
            'id, position, type, prompt, content, answer, accepted_answers, explanation_md, grammar_point_id'
          )
          .eq('grammar_point_id', point.grammar_point_id)
          .order('position', { ascending: true });

        if (exErr) {
          throw exErr;
        }

        const candidates = exRows ?? [];
        if (candidates.length === 0) {
          setNoExercisesPointId(point.grammar_point_id);
          return;
        }

        const lastOutcomeMap = readLocalExerciseOutcomes();

        if (!isGuest && userId) {
          const candidateIds = candidates.map((c) => c.id);
          const { data: attemptRows } = await supabase
            .from('exercise_attempts')
            .select('exercise_id, is_correct, created_at')
            .eq('user_id', userId)
            .in('exercise_id', candidateIds)
            .order('created_at', { ascending: false });

          const seenFromDb = new Set<string>();
          for (const att of attemptRows ?? []) {
            if (!seenFromDb.has(att.exercise_id)) {
              seenFromDb.add(att.exercise_id);
              lastOutcomeMap.set(att.exercise_id, att.is_correct);
            }
          }
        }

        const selectedRaw = selectGrammarPracticeExercises(
          candidates.map((row) => ({
            ...row,
            type: row.type as ExerciseType,
          })),
          lastOutcomeMap,
          { targetCount: 10 }
        );

        const playable: PlayableExercise[] = selectedRaw.map((ex, idx) => ({
          id: ex.id,
          position: idx + 1,
          type: ex.type,
          prompt: ex.prompt,
          content:
            ex.content && typeof ex.content === 'object'
              ? (ex.content as Record<string, unknown>)
              : {},
          answer: ex.answer,
          accepted_answers: ex.accepted_answers ?? [],
          explanation_md: ex.explanation_md,
          grammarPointId: point.grammar_point_id,
          grammarSlug: point.slug,
        }));

        setMobileSheetOpen(false);
        setActivePractice({
          point,
          initialState: point.state,
          initialCorrect: point.correct,
          initialIncorrect: point.incorrect,
          exercises: playable,
          sessionId: Date.now(),
        });
      } catch {
        setNoExercisesPointId(point.grammar_point_id);
      } finally {
        setPracticeLoading(false);
      }
    },
    [isGuest, userId]
  );

  // =========================================================================
  // Active Targeted Practice Session View (reuses LessonPlayerClient)
  // =========================================================================
  if (activePractice) {
    const {
      point,
      initialState,
      initialCorrect,
      initialIncorrect,
      exercises,
      sessionId,
    } = activePractice;

    return (
      <LessonPlayerClient
        key={sessionId}
        levelCode={effectiveLevel}
        lesson={{
          id: `grammar-practice-${point.grammar_point_id}`,
          slug: point.slug,
          title: point.title,
          intro_md: '',
          is_level_exam: false,
          unitPosition: point.unitPosition ?? 1,
          lessonPosition: point.lessonPosition ?? 1,
        }}
        passingScore={70}
        exercises={exercises}
        nextLesson={null}
        userContext={
          userId
            ? {
                userId,
                streakCount: navData.streakCount,
                longestStreak: navData.longestStreak,
                lastActivityDate: null,
                timezone: navData.timeZone,
              }
            : null
        }
        practiceMode={{
          badgeLabel: grammarEs.practice.badgeLabel,
          pointTitle: point.title,
          onExit: () => {
            setActivePractice(null);
            void loadGrammarData({ silent: true });
          },
          onSessionFinish: () => {
            void loadGrammarData({ silent: true });
          },
          renderCompletion: (summaryStats: PracticeSessionSummary) => {
            const livePoint = points.find(
              (p) => p.grammar_point_id === point.grammar_point_id
            );
            const projectedCorrect =
              initialCorrect + summaryStats.correctAttempts;
            const projectedIncorrect =
              initialIncorrect + summaryStats.incorrectAttempts;
            const projectedState = computeMasteryState(
              projectedCorrect,
              projectedIncorrect
            );
            const afterState =
              livePoint &&
              livePoint.correct + livePoint.incorrect >=
                projectedCorrect + projectedIncorrect
                ? livePoint.state
                : projectedState;

            const stateChanged = initialState !== afterState;

            return (
              <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 pb-safe">
                <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700">
                    <CheckCircle2 aria-hidden="true" className="h-9 w-9" />
                  </div>

                  <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
                    {grammarEs.practice.completedTitle}
                  </h1>
                  <p className="mt-1 text-sm font-bold text-slate-700">
                    {point.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                    {grammarEs.practice.completedSubtitle(
                      summaryStats.correctAttempts,
                      summaryStats.totalAttempts
                    )}
                  </p>

                  {/* State transition card */}
                  <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {stateChanged
                        ? grammarEs.practice.stateChangedLabel
                        : grammarEs.practice.stateUnchangedLabel}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                      <MasteryStatusBadge state={initialState} size="md" />
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 text-slate-500"
                      />
                      <MasteryStatusBadge state={afterState} size="md" />
                    </div>
                  </div>

                  <div className="mt-6 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const refreshedPoint =
                          points.find(
                            (p) => p.grammar_point_id === point.grammar_point_id
                          ) ?? {
                            ...point,
                            state: afterState,
                            correct: projectedCorrect,
                            incorrect: projectedIncorrect,
                          };
                        void startPointPractice(refreshedPoint);
                      }}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      <RotateCcw aria-hidden="true" className="h-4 w-4" />
                      <span>{grammarEs.practice.practiceAgainButton}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActivePractice(null);
                        void loadGrammarData({ silent: true });
                      }}
                      className="flex min-h-11 w-full items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      {grammarEs.practice.backToListButton}
                    </button>
                  </div>
                </div>
              </main>
            );
          },
        }}
      />
    );
  }

  // =========================================================================
  // Main /gramatica Screen
  // =========================================================================
  return (
    <div className="min-h-dvh bg-slate-50">
      <AppNavigation
        levelCode={effectiveLevel}
        completedCount={navData.completedCount}
        totalLessons={navData.totalLessons}
        streakCount={navData.streakCount}
        completedToday={navData.completedToday}
        dailyTarget={navData.dailyTarget}
        userEmail={navData.userEmail}
        displayName={navData.displayName}
        avatarKey={navData.avatarKey}
        hydrateGuestLessonIds={navData.lessonIds}
        timeZone={navData.timeZone}
      />

      <main className="mx-auto w-full max-w-6xl px-3.5 pt-5 pb-28 sm:px-4 md:pb-12 lg:px-6">
        {/* Header & Level Selector */}
        <header className="mb-5 space-y-3.5">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {grammarEs.pageTitle}
            </h1>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              {grammarEs.pageSubtitle}
            </p>
          </div>

          <nav
            aria-label={grammarEs.levelSelectorAria}
            className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs sm:gap-1.5"
          >
            {LEVEL_CODES.map((code) => {
              const isSelected = requestedLevel === code;
              const lockedForGuest = isGuest && code !== 'A1';
              const isOfficial = code === 'A1';

              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateUrlParams({ nivel: code })}
                  className={`flex min-h-11 flex-col items-center justify-center rounded-xl px-1 py-1.5 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold leading-none sm:text-sm">
                    <span>{code}</span>
                    {lockedForGuest ? (
                      <Lock aria-hidden="true" className="h-3 w-3 opacity-80" />
                    ) : null}
                  </span>
                  <span
                    className={`mt-0.5 text-[10px] font-bold leading-none ${
                      isSelected
                        ? 'text-emerald-50'
                        : isOfficial
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {isOfficial ? grammarEs.officialBadge : grammarEs.betaBadge}
                  </span>
                </button>
              );
            })}
          </nav>

          {guestLockedLevel ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <div>
                <p className="font-bold">
                  {grammarEs.guestLockedLevelTitle(requestedLevel)}
                </p>
                <p className="mt-0.5 text-xs text-amber-800">
                  {grammarEs.guestLockedLevelBody}
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              >
                {grammarEs.guestLockedLevelCta}
              </Link>
            </div>
          ) : null}
        </header>

        {/* Responsive 1-column (<1024px) / 2-column (>=1024px) layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="min-w-0 lg:col-span-7">
            <GrammarPointListView
              points={points}
              summary={summary}
              filter={activeFilter}
              sort={activeSort}
              selectedPointId={selectedPointId}
              isGuest={isGuest}
              isOfflineSnapshot={isOfflineSnapshot}
              errorKind={errorKind}
              loading={loading}
              onChangeFilter={(nextFilter) =>
                updateUrlParams({ filtro: nextFilter })
              }
              onChangeSort={(nextSort) => updateUrlParams({ orden: nextSort })}
              onSelectPoint={handleSelectPoint}
              onRetry={() => void loadGrammarData()}
            />
          </div>

          {/* Right sticky detail panel on >= 1024px */}
          <aside
            aria-label="Detalle del punto de gramática"
            className="hidden min-w-0 lg:sticky lg:top-24 lg:col-span-5 lg:block"
          >
            {!loading && errorKind === 'none' ? (
              <GrammarPointDetailContent
                point={selectedPoint}
                detail={activeDetail}
                detailLoading={detailLoading}
                detailError={detailError}
                practiceLoading={practiceLoading}
                noExercisesForPoint={
                  Boolean(selectedPoint) &&
                  noExercisesPointId === selectedPoint?.grammar_point_id
                }
                onStartPractice={(pt) => void startPointPractice(pt)}
              />
            ) : null}
          </aside>
        </div>
      </main>

      {/* Mobile Bottom Sheet (< 1024px) */}
      {mobileSheetOpen && selectedPoint ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedPoint.title}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileSheetOpen(false);
            }
          }}
        >
          <div className="max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-white pb-safe shadow-2xl">
            <GrammarPointDetailContent
              point={selectedPoint}
              detail={activeDetail}
              detailLoading={detailLoading}
              detailError={detailError}
              practiceLoading={practiceLoading}
              noExercisesForPoint={
                noExercisesPointId === selectedPoint.grammar_point_id
              }
              onCloseMobile={() => setMobileSheetOpen(false)}
              onStartPractice={(pt) => void startPointPractice(pt)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
