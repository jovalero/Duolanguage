'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Award,
  BookMarked,
  BookOpen,
  Check,
  Flame,
  Layers,
  Loader2,
  Pencil,
  Target,
  Trophy,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  getDisplayInitials,
  isValidAvatarKey,
  type ActivityDayCell,
} from '@/lib/account';
import { AVATAR_OPTIONS, accountEs } from '@/i18n/account-es';

export interface ProfileLevelProgressItem {
  code: string;
  title: string;
  completed: number;
  total: number;
  pct: number;
}

export interface ProfileClientProps {
  userId: string;
  userEmail: string;
  initialDisplayName: string | null;
  initialAvatarKey: string | null;
  streakCount: number;
  longestStreak: number;
  completedLessonsCount: number;
  wordsCount: number;
  grammarMasteredCount: number;
  grammarTotalCount: number;
  accuracyPct: number | null;
  heatmapCells: ActivityDayCell[];
  activeDays90: number;
  totalActions90: number;
  levelsProgress: ProfileLevelProgressItem[];
}

export function ProfileClient({
  userId,
  userEmail,
  initialDisplayName,
  initialAvatarKey,
  streakCount,
  longestStreak,
  completedLessonsCount,
  wordsCount,
  grammarMasteredCount,
  grammarTotalCount,
  accuracyPct,
  heatmapCells,
  activeDays90,
  totalActions90,
  levelsProgress,
}: ProfileClientProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(initialDisplayName ?? '');
  const [avatarKey, setAvatarKey] = useState<string | null>(
    isValidAvatarKey(initialAvatarKey) ? initialAvatarKey : null
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const selectedAvatarObj = AVATAR_OPTIONS.find((a) => a.key === avatarKey);
  const initials = getDisplayInitials(displayName || initialDisplayName, userEmail);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const cleanName = displayName.trim();
    const supabase = createClient();

    try {
      const { error } = await supabase.from('user_profiles').upsert(
        {
          user_id: userId,
          display_name: cleanName.length > 0 ? cleanName.slice(0, 40) : null,
          avatar_key: isValidAvatarKey(avatarKey) ? avatarKey : null,
        },
        { onConflict: 'user_id' }
      );

      if (error) {
        setFeedback({ type: 'err', text: accountEs.genericError });
        return;
      }

      setFeedback({ type: 'ok', text: accountEs.saveSuccess });
      setEditing(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Identity Card + Edit Toggle */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-100 text-2xl font-extrabold text-emerald-800">
              {selectedAvatarObj ? (
                <span aria-hidden="true">{selectedAvatarObj.symbol}</span>
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-extrabold text-slate-900 sm:text-2xl">
                {(displayName || initialDisplayName)?.trim() || userEmail}
              </h1>
              <p className="truncate text-sm text-slate-600">{userEmail}</p>
              <p className="mt-0.5 text-xs font-medium text-slate-500">
                {accountEs.profile.memberSince}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditing((prev) => !prev);
              setFeedback(null);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <Pencil aria-hidden="true" className="h-4 w-4 text-slate-500" />
            <span>{accountEs.profile.editProfile}</span>
          </button>
        </div>

        {feedback ? (
          <p
            role="status"
            className={`mt-4 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </p>
        ) : null}

        {editing ? (
          <form
            onSubmit={handleSaveProfile}
            className="mt-5 space-y-4 border-t border-slate-100 pt-5"
          >
            <div>
              <label
                htmlFor="profile-display-name"
                className="block text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                {accountEs.profile.displayNameLabel}
              </label>
              <input
                id="profile-display-name"
                type="text"
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={accountEs.profile.displayNamePlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {accountEs.profile.avatarLabel}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                <button
                  type="button"
                  onClick={() => setAvatarKey(null)}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                    avatarKey === null
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{accountEs.profile.useInitials}</span>
                </button>
                {AVATAR_OPTIONS.map((opt) => {
                  const selected = avatarKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setAvatarKey(opt.key)}
                      aria-label={opt.label}
                      aria-pressed={selected}
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span aria-hidden="true" className="text-base">
                        {opt.symbol}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {saving ? (
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <Check aria-hidden="true" className="h-4 w-4" />
                )}
                <span>
                  {saving
                    ? accountEs.profile.saving
                    : accountEs.profile.saveProfile}
                </span>
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* Streaks: Current + Longest */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
          <div className="flex items-center gap-2 text-amber-800">
            <Flame aria-hidden="true" className="h-5 w-5 fill-amber-500 text-amber-500" />
            <span className="text-xs font-bold uppercase tracking-wide">
              {accountEs.profile.currentStreakLabel}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {accountEs.profile.daysUnit(streakCount)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center gap-2 text-slate-700">
            <Trophy aria-hidden="true" className="h-5 w-5 text-amber-600" />
            <span className="text-xs font-bold uppercase tracking-wide">
              {accountEs.profile.longestStreakLabel}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {accountEs.profile.daysUnit(Math.max(longestStreak, streakCount))}
          </p>
        </div>
      </section>

      {/* 4 Core Stats */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-extrabold text-slate-900">
          {accountEs.profile.statsHeading}
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1.5 text-emerald-700">
              <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="text-xs font-bold text-slate-600">
                {accountEs.profile.statLessons}
              </span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900">
              {completedLessonsCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1.5 text-emerald-700">
              <Layers aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="text-xs font-bold text-slate-600">
                {accountEs.profile.statWords}
              </span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900">
              {wordsCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1.5 text-emerald-700">
              <BookMarked aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="text-xs font-bold text-slate-600">
                {accountEs.profile.statGrammar}
              </span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900">
              {grammarMasteredCount}/{grammarTotalCount}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
            <div className="flex items-center gap-1.5 text-emerald-700">
              <Target aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="text-xs font-bold text-slate-600">
                {accountEs.profile.statAccuracy}
              </span>
            </div>
            <p className="mt-1.5 text-xl font-extrabold text-slate-900">
              {accuracyPct === null
                ? accountEs.profile.noAttemptsYet
                : `${accuracyPct}%`}
            </p>
          </div>
        </div>
      </section>

      {/* 90-day Activity Heatmap */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {accountEs.profile.heatmapHeading}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {accountEs.profile.heatmapSummary(activeDays90, totalActions90)}
            </p>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <span>{accountEs.profile.heatmapLess}</span>
            <span className="h-3 w-3 rounded-[3px] bg-slate-100 dark:bg-slate-800" aria-hidden="true" />
            <span className="h-3 w-3 rounded-[3px] bg-emerald-200 dark:bg-emerald-900" aria-hidden="true" />
            <span className="h-3 w-3 rounded-[3px] bg-emerald-400 dark:bg-emerald-700" aria-hidden="true" />
            <span className="h-3 w-3 rounded-[3px] bg-emerald-700 dark:bg-emerald-500" aria-hidden="true" />
            <span>{accountEs.profile.heatmapMore}</span>
          </div>
        </div>

        <div
          className="mt-4 grid grid-cols-15 gap-1 sm:grid-cols-18 sm:gap-1.5"
          role="img"
          aria-label={`${accountEs.profile.heatmapHeading}: ${accountEs.profile.heatmapSummary(activeDays90, totalActions90)}`}
        >
          {heatmapCells.map((cell) => {
            const colorClass =
              cell.intensity === 0
                ? 'bg-slate-100 dark:bg-slate-800'
                : cell.intensity === 1
                  ? 'bg-emerald-200 dark:bg-emerald-900'
                  : cell.intensity === 2
                    ? 'bg-emerald-500 dark:bg-emerald-700'
                    : 'bg-emerald-700 dark:bg-emerald-500';

            return (
              <div
                key={cell.dateIso}
                title={`${cell.dateIso}: ${cell.count}`}
                className={`aspect-square w-full rounded-[4px] ${colorClass}`}
              />
            );
          })}
        </div>
      </section>

      {/* Level Progress (A1 -> C1) */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2">
          <Award aria-hidden="true" className="h-5 w-5 text-emerald-700" />
          <h2 className="text-base font-extrabold text-slate-900">
            {accountEs.profile.levelsHeading}
          </h2>
        </div>

        <div className="mt-4 space-y-3.5">
          {levelsProgress.map((lvl) => (
            <div key={lvl.code} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    {lvl.code}
                  </span>
                  <span className="truncate font-semibold text-slate-800">
                    {lvl.title}
                  </span>
                </div>
                {lvl.total > 0 ? (
                  <span className="shrink-0 text-xs font-bold text-slate-600">
                    {lvl.completed}/{lvl.total} · {lvl.pct}%
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {accountEs.profile.comingSoonTag}
                  </span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${lvl.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
