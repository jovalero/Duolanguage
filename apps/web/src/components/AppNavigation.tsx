'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Check,
  Flame,
  Gamepad2,
  Gift,
  HelpCircle,
  Layers,
  LogOut,
  NotebookPen,
  Settings,
  Ticket,
  Timer,
  User,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { flushPendingAttemptsInBackground } from '@/lib/attempt-queue';
import {
  readGuestState,
  syncGuestProgressToAccount,
} from '@/lib/guest-progress';
import {
  clearUserLocalData,
  getDisplayInitials,
  inspectUnsyncedLocalData,
  isValidAvatarKey,
  PENDING_REFERRAL_STORAGE_KEY,
  resolveAccountName,
  type UnsyncedLocalSummary,
} from '@/lib/account';
import {
  NAV_ITEMS,
  computeDailyGoalProgress,
  formatLevelProgress,
  isNavRouteActive,
  type NavTabId,
} from '@/lib/navigation';
import { es } from '@/i18n/es';
import { AVATAR_OPTIONS, accountEs } from '@/i18n/account-es';
import { ThemeToggleButton } from './ThemeToggleButton';

const TAB_ICONS: Record<NavTabId, LucideIcon> = {
  learn: BookOpen,
  cards: Layers,
  notes: NotebookPen,
  grammar: BookMarked,
  games: Gamepad2,
};

export interface AppNavigationProps {
  levelCode: string;
  completedCount: number;
  totalLessons: number;
  streakCount: number;
  completedToday: number;
  dailyTarget?: number;
  userEmail: string | null;
  displayName?: string | null;
  avatarKey?: string | null;
  /**
   * Optional list of lesson IDs in the active level so non-path pages
   * (/fichas, /gramatica, /juegos) also hydrate guest localStorage progress.
   */
  hydrateGuestLessonIds?: string[];
  timeZone?: string;
}

export function AppNavigation({
  levelCode,
  completedCount,
  totalLessons,
  streakCount,
  completedToday,
  dailyTarget: dailyTargetProp = 1,
  userEmail,
  displayName = null,
  avatarKey = null,
  hydrateGuestLessonIds,
  timeZone = 'America/Argentina/Buenos_Aires',
}: AppNavigationProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [guestHydrated, setGuestHydrated] = useState<{
    completedCount: number;
    streakCount: number;
    completedToday: number;
  } | null>(null);

  const [goalPopoverOpen, setGoalPopoverOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [unsyncedSummary, setUnsyncedSummary] = useState<UnsyncedLocalSummary>({
    unsyncedReviewsCount: 0,
    guestLessonsCount: 0,
    hasAnyUnsynced: false,
  });
  const [signingOut, setSigningOut] = useState(false);

  const goalRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (userEmail || !hydrateGuestLessonIds) {
      setGuestHydrated(null);
      return;
    }
    const guest = readGuestState();
    const completedSet = new Set(Object.keys(guest.completedLessons));
    const guestCompleted = hydrateGuestLessonIds.filter((id) =>
      completedSet.has(id)
    ).length;

    const goal = computeDailyGoalProgress({
      completedTimestamps: Object.values(guest.completedLessons).map(
        (r) => r.completedAt
      ),
      lastActivityDate: guest.lastActivityDate,
      timeZone,
      dailyTarget: 1,
    });

    setGuestHydrated({
      completedCount: guestCompleted,
      streakCount: guest.streakCount,
      completedToday: goal.completedToday,
    });
  }, [userEmail, hydrateGuestLessonIds, timeZone]);

  useEffect(() => {
    if (!goalPopoverOpen && !accountMenuOpen && !signOutConfirmOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (goalPopoverOpen && goalRef.current && !goalRef.current.contains(target)) {
        setGoalPopoverOpen(false);
      }
      if (
        accountMenuOpen &&
        accountRef.current &&
        !accountRef.current.contains(target)
      ) {
        setAccountMenuOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGoalPopoverOpen(false);
        setAccountMenuOpen(false);
        if (!signingOut) setSignOutConfirmOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [goalPopoverOpen, accountMenuOpen, signOutConfirmOpen, signingOut]);

  useEffect(() => {
    if (!userEmail || typeof window === 'undefined') return;
    const supabase = createClient();

    void (async () => {
      const { data } = await supabase.auth.getUser().catch(() => ({
        data: { user: null },
      }));
      if (data.user?.id) {
        await syncGuestProgressToAccount(supabase, data.user.id);
      }
      await flushPendingAttemptsInBackground();
    })();

    const handleOnline = () => {
      void flushPendingAttemptsInBackground();
    };
    window.addEventListener('online', handleOnline);

    const pendingRef = window.localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY);
    if (pendingRef) {
      window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      void supabase.rpc('claim_referral', { p_code: pendingRef });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [userEmail]);

  const effectiveCompleted = guestHydrated
    ? guestHydrated.completedCount
    : completedCount;
  const effectiveStreak = guestHydrated
    ? guestHydrated.streakCount
    : streakCount;
  const effectiveCompletedToday = guestHydrated
    ? guestHydrated.completedToday
    : completedToday;

  const progress = useMemo(
    () =>
      formatLevelProgress(
        effectiveCompleted,
        totalLessons,
        es.header.lessonsWord
      ),
    [effectiveCompleted, totalLessons]
  );

  const dailyTarget = Math.max(1, dailyTargetProp);
  const dailyGoalPct = Math.min(
    100,
    Math.round((Math.min(effectiveCompletedToday, dailyTarget) / dailyTarget) * 100)
  );
  const dailyGoalCompleted = effectiveCompletedToday >= dailyTarget;

  const ringRadius = 12.5;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - dailyGoalPct / 100);

  const initials = useMemo(
    () => getDisplayInitials(displayName, userEmail),
    [displayName, userEmail]
  );
  const avatarOption = isValidAvatarKey(avatarKey)
    ? AVATAR_OPTIONS.find((opt) => opt.key === avatarKey)
    : undefined;
  const accountName = useMemo(
    () => resolveAccountName(displayName, userEmail),
    [displayName, userEmail]
  );

  const openSignOutPrompt = () => {
    setAccountMenuOpen(false);
    setUnsyncedSummary(inspectUnsyncedLocalData());
    setSignOutConfirmOpen(true);
  };

  const executeSignOut = async () => {
    setSigningOut(true);
    const supabase = createClient();
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker
          .getRegistration()
          .catch(() => undefined);
        const sub = await reg?.pushManager?.getSubscription().catch(() => null);
        if (sub) {
          await sub.unsubscribe().catch(() => undefined);
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      if (user) {
        await supabase
          .from('user_profiles')
          .update({ push_subscription: null })
          .eq('user_id', user.id);
      }

      clearUserLocalData();
      await supabase.auth.signOut();
      setSignOutConfirmOpen(false);
      router.push('/');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      {/* Top Bar: Compact on <768px, Full-Width Busuu-style ~72px on >=768px */}
      <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white pt-safe">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-4 md:h-[72px] md:gap-3 lg:px-6">
          {/* LEFT: Existing Level Header preserved cleanly across breakpoints */}
          <Link
            href="/"
            aria-label={es.nav.homeAriaLabel(levelCode, progress.shortText)}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl py-1 pr-1 transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:gap-2.5"
          >
            <img
              src="/icons/icon-192.png"
              alt=""
              aria-hidden="true"
              className="h-9 w-9 shrink-0 rounded-xl shadow-xs"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  {levelCode}
                </span>
                <span className="hidden text-sm font-bold text-slate-900 lg:inline">
                  {es.appName}
                </span>
              </div>
              <p className="mt-0.5 whitespace-nowrap text-[11px] leading-tight text-slate-600">
                <span className="lg:hidden">{progress.shortText}</span>
                <span className="hidden lg:inline">{progress.fullText}</span>
              </p>
            </div>
          </Link>

          {/* CENTER (>=768px): 4 Main Navigation Tabs */}
          <nav
            aria-label={es.nav.mainAriaLabel}
            className="hidden md:flex md:items-center md:gap-1 lg:gap-1.5"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = TAB_ICONS[item.id];
              const active = isNavRouteActive(pathname, item.href);
              const label = es.nav.tabs[item.id];

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:px-4 lg:text-sm ${
                    active
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  />
                  <span>
                    <span className={active ? 'inline' : 'hidden lg:inline'}>
                      {label}
                    </span>
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* RIGHT: Streak + Daily Goal Ring + Theme Toggle + Account Menu (or Save Progress for Guest) */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 lg:gap-2">
            {/* Streak Pill */}
            <div
              role="status"
              title={es.header.streakTitle}
              aria-label={es.header.streakAriaLabel(effectiveStreak)}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-amber-800 lg:px-3"
            >
              <Flame
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 ${
                  effectiveStreak > 0
                    ? 'fill-amber-500 text-amber-500'
                    : 'text-amber-500'
                }`}
              />
              <span>{effectiveStreak}</span>
            </div>

            {/* Small Daily Goal Ring (1 lesson completed today = 100%) */}
            <div ref={goalRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setGoalPopoverOpen((prev) => !prev);
                  setAccountMenuOpen(false);
                }}
                title={es.header.dailyGoalCounter(
                  Math.min(effectiveCompletedToday, dailyTarget),
                  dailyTarget,
                  dailyGoalPct
                )}
                aria-label={es.header.dailyGoalAriaLabel(
                  Math.min(effectiveCompletedToday, dailyTarget),
                  dailyTarget,
                  dailyGoalPct
                )}
                aria-expanded={goalPopoverOpen}
                className="flex h-11 w-11 items-center justify-center rounded-xl transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <span className="relative flex h-8 w-8 items-center justify-center">
                  <svg
                    viewBox="0 0 32 32"
                    aria-hidden="true"
                    className="h-8 w-8 -rotate-90"
                  >
                    <circle
                      cx="16"
                      cy="16"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="3"
                      className="stroke-slate-200"
                    />
                    <circle
                      cx="16"
                      cy="16"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="stroke-emerald-600 transition-all duration-500"
                    />
                  </svg>
                  {dailyGoalCompleted ? (
                    <Check
                      aria-hidden="true"
                      className="absolute h-3.5 w-3.5 stroke-[2.75] text-emerald-700"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="absolute text-[9px] font-extrabold text-slate-700"
                    >
                      {Math.min(effectiveCompletedToday, dailyTarget)}/{dailyTarget}
                    </span>
                  )}
                </span>
              </button>

              {goalPopoverOpen ? (
                <div
                  role="dialog"
                  aria-label={es.header.dailyGoalTitle}
                  className="absolute top-full right-0 z-50 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">
                      {es.header.dailyGoalTitle}
                    </p>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                      {dailyGoalPct}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {dailyGoalCompleted
                      ? es.header.dailyGoalCompleted
                      : es.header.dailyGoalPending}
                  </p>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                      style={{ width: `${dailyGoalPct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
                    {es.header.dailyGoalCounter(
                      Math.min(effectiveCompletedToday, dailyTarget),
                      dailyTarget,
                      dailyGoalPct
                    )}
                  </p>
                  <Link
                    href="/plan"
                    onClick={() => setGoalPopoverOpen(false)}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
                  >
                    <Timer aria-hidden="true" className="h-4 w-4" />
                    <span>Plan de estudio y cronómetro</span>
                  </Link>
                </div>
              ) : null}
            </div>

            {/* Quick Study Plan & Timer link */}
            <Link
              href="/plan"
              aria-label="Plan de estudio y cronómetro"
              title="Plan de estudio y cronómetro"
              className="hidden h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:inline-flex"
            >
              <Timer aria-hidden="true" className="h-5 w-5" />
            </Link>

            {/* Dark/Light Theme Quick Toggle */}
            <ThemeToggleButton />

            {/* Account Menu (Authenticated) OR "Guardar progreso" Button (Guest) */}
            {userEmail ? (
              <div ref={accountRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((prev) => !prev);
                    setGoalPopoverOpen(false);
                  }}
                  aria-label={es.header.accountMenuAriaLabel(accountName.name)}
                  aria-haspopup="menu"
                  aria-expanded={accountMenuOpen}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-1.5 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:pr-2.5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-100 text-xs font-extrabold text-emerald-800">
                    {avatarOption ? (
                      <span aria-hidden="true" className="text-base">
                        {avatarOption.symbol}
                      </span>
                    ) : (
                      initials
                    )}
                  </span>
                  <span className="hidden max-w-28 truncate text-xs font-bold text-slate-800 sm:inline">
                    {accountName.name}
                  </span>
                </button>

                {accountMenuOpen ? (
                  <div
                    role="menu"
                    aria-label={es.header.accountMenuAriaLabel(accountName.name)}
                    className="absolute top-full right-0 z-50 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg"
                  >
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <p className="truncate text-sm font-extrabold text-slate-900">
                        {accountName.name}
                      </p>
                      <p className="truncate text-[11px] font-medium text-slate-500">
                        {userEmail}
                      </p>
                      {!accountName.hasCustomName ? (
                        <Link
                          href="/perfil"
                          onClick={() => setAccountMenuOpen(false)}
                          className="mt-1.5 inline-block text-[11px] font-bold text-emerald-700 underline"
                        >
                          {accountEs.profile.addNameMenuCta}
                        </Link>
                      ) : null}
                    </div>

                    <div className="mt-1 space-y-0.5">
                      <Link
                        role="menuitem"
                        href="/perfil"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <User aria-hidden="true" className="h-4 w-4 text-slate-500" />
                        <span>{accountEs.menu.profile}</span>
                      </Link>

                      <Link
                        role="menuitem"
                        href="/plan"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <Timer
                          aria-hidden="true"
                          className="h-4 w-4 text-slate-500"
                        />
                        <span>Plan de estudio</span>
                      </Link>

                      <Link
                        role="menuitem"
                        href="/ajustes"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <Settings
                          aria-hidden="true"
                          className="h-4 w-4 text-slate-500"
                        />
                        <span>{accountEs.menu.settings}</span>
                      </Link>

                      <ThemeToggleButton variant="menu-item" />

                      <Link
                        role="menuitem"
                        href="/cupon"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <Ticket
                          aria-hidden="true"
                          className="h-4 w-4 text-slate-500"
                        />
                        <span>{accountEs.menu.coupon}</span>
                      </Link>

                      <Link
                        role="menuitem"
                        href="/ayuda"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <HelpCircle
                          aria-hidden="true"
                          className="h-4 w-4 text-slate-500"
                        />
                        <span>{accountEs.menu.help}</span>
                      </Link>

                      <Link
                        role="menuitem"
                        href="/invitar"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <Gift
                          aria-hidden="true"
                          className="h-4 w-4 text-slate-500"
                        />
                        <span>{accountEs.menu.invite}</span>
                      </Link>

                      <button
                        role="menuitem"
                        type="button"
                        onClick={openSignOutPrompt}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-rose-700 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
                      >
                        <LogOut
                          aria-hidden="true"
                          className="h-4 w-4 text-rose-600"
                        />
                        <span>{accountEs.menu.signOut}</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <Link
                href="/login"
                aria-label={es.header.saveProgress}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:scale-95 lg:px-3"
              >
                <UserPlus
                  aria-hidden="true"
                  className="hidden h-3.5 w-3.5 shrink-0 lg:inline"
                />
                <span className="lg:hidden">Guardar</span>
                <span className="hidden lg:inline">
                  {es.header.saveProgress}
                </span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation (<768px) with safe-area-inset-bottom */}
      <nav
        aria-label={es.nav.mobileAriaLabel}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-5 gap-0.5 px-1.5 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = TAB_ICONS[item.id];
            const active = isNavRouteActive(pathname, item.href);
            const label = es.nav.tabs[item.id];

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                  active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-5 w-5 shrink-0 ${
                    active ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Sign-out confirmation modal (checks unsynced local reviews & cleans device data) */}
      {signOutConfirmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-dialog-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2
              id="signout-dialog-title"
              className="text-lg font-extrabold text-slate-900"
            >
              {accountEs.signOutModal.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {accountEs.signOutModal.description}
            </p>

            {unsyncedSummary.hasAnyUnsynced ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950">
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
                />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold">
                    {accountEs.signOutModal.unsyncedWarningTitle}
                  </p>
                  <p className="mt-0.5">
                    {accountEs.signOutModal.unsyncedWarningBody(
                      unsyncedSummary.unsyncedReviewsCount,
                      unsyncedSummary.guestLessonsCount
                    )}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                onClick={() => void executeSignOut()}
                disabled={signingOut}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-rose-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-800 disabled:opacity-60"
              >
                {signingOut
                  ? accountEs.signOutModal.signingOut
                  : unsyncedSummary.hasAnyUnsynced
                    ? accountEs.signOutModal.confirm
                    : accountEs.signOutModal.confirmClean}
              </button>
              <button
                type="button"
                onClick={() => setSignOutConfirmOpen(false)}
                disabled={signingOut}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                {accountEs.signOutModal.cancel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
