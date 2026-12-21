'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Accessibility,
  Bell,
  Clock,
  Download,
  Info,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shield,
  Smartphone,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import { LEVEL_CODES, type LevelCode } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { testEnglishVoice } from '@/lib/audio';
import {
  subscribeToStudyPush,
  unsubscribeFromStudyPush,
} from '@/lib/push-notifications';
import { clearUserLocalData } from '@/lib/account';
import {
  applyAccessibilityPreferences,
  normalizeDailyGoalLessons,
  normalizePreferredVoice,
  normalizeTextSize,
  readLocalPreferences,
  subscribeLocalPreferences,
  writeLocalPreferences,
  type PreferredVoice,
  type TextSizeOption,
  type ThemeMode,
} from '@/lib/preferences';
import { COMMON_TIMEZONES, accountEs } from '@/i18n/account-es';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type SettingsTabId =
  | 'account'
  | 'study'
  | 'cards'
  | 'audio'
  | 'accessibility'
  | 'privacy'
  | 'about';

export interface SettingsClientProps {
  userId: string | null;
  userEmail: string | null;
  initialDailyGoal: number;
  initialTimezone: string;
  initialReminderEnabled: boolean;
  initialReminderHour: number;
  initialDayStartsAt: number;
  initialNewCardsPerDay: number;
  initialMaxReviewsPerDay: number;
  initialAutoplayAudio: boolean;
  initialShowExampleFront: boolean;
  initialReverseCardsEnabled: boolean;
  initialMixNewWithReviews: boolean;
  initialPreferredVoice: PreferredVoice;
  initialReduceMotion: boolean;
  initialTextSize: TextSizeOption;
}

const TABS: ReadonlyArray<{
  id: SettingsTabId;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'account', icon: User },
  { id: 'study', icon: Clock },
  { id: 'cards', icon: Layers },
  { id: 'audio', icon: Volume2 },
  { id: 'accessibility', icon: Accessibility },
  { id: 'privacy', icon: Shield },
  { id: 'about', icon: Info },
];

export function SettingsClient(props: SettingsClientProps) {
  const router = useRouter();
  const isSignedIn = Boolean(props.userId && props.userEmail);

  const [activeTab, setActiveTab] = useState<SettingsTabId>(
    isSignedIn ? 'account' : 'audio'
  );
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Account section
  const [newEmail, setNewEmail] = useState(props.userEmail ?? '');
  const [savingEmail, setSavingEmail] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [deleteWord, setDeleteWord] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Study section
  const [dailyGoal, setDailyGoal] = useState(
    normalizeDailyGoalLessons(props.initialDailyGoal)
  );
  const [timezone, setTimezone] = useState(props.initialTimezone);
  const [reminderEnabled, setReminderEnabled] = useState(
    props.initialReminderEnabled
  );
  const [reminderHour, setReminderHour] = useState(props.initialReminderHour);
  const [dayStartsAt, setDayStartsAt] = useState(props.initialDayStartsAt);
  const [savingStudy, setSavingStudy] = useState(false);

  // Flashcards section
  const [newCardsPerDay, setNewCardsPerDay] = useState(
    props.initialNewCardsPerDay
  );
  const [maxReviewsPerDay, setMaxReviewsPerDay] = useState(
    props.initialMaxReviewsPerDay
  );
  const [autoplayAudio, setAutoplayAudio] = useState(props.initialAutoplayAudio);
  const [showExampleFront, setShowExampleFront] = useState(
    props.initialShowExampleFront
  );
  const [reverseCardsEnabled, setReverseCardsEnabled] = useState(
    props.initialReverseCardsEnabled
  );
  const [mixNewWithReviews, setMixNewWithReviews] = useState(
    props.initialMixNewWithReviews
  );
  const [savingCards, setSavingCards] = useState(false);

  // Audio section
  const [preferredVoice, setPreferredVoice] = useState<PreferredVoice>(
    normalizePreferredVoice(props.initialPreferredVoice)
  );
  const [testingVoice, setTestingVoice] = useState(false);

  // Accessibility section
  const [reduceMotion, setReduceMotion] = useState(props.initialReduceMotion);
  const [textSize, setTextSize] = useState<TextSizeOption>(
    normalizeTextSize(props.initialTextSize)
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');

  // Privacy section
  const [exporting, setExporting] = useState(false);
  const [resetLevel, setResetLevel] = useState<LevelCode>('A1');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingLevel, setResettingLevel] = useState(false);

  // About / PWA section
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [showManualInstall, setShowManualInstall] = useState(false);

  // Hydrate local preferences for guests & keep DOM synced
  useEffect(() => {
    const currentLocal = readLocalPreferences();
    setThemeMode(currentLocal.theme);
    if (!isSignedIn) {
      setPreferredVoice(currentLocal.preferredVoice);
      setReduceMotion(currentLocal.reduceMotion);
      setTextSize(currentLocal.textSize);
      setDailyGoal(currentLocal.dailyGoalLessons);
      applyAccessibilityPreferences(currentLocal);
    } else {
      const synced = writeLocalPreferences({
        preferredVoice: props.initialPreferredVoice,
        reduceMotion: props.initialReduceMotion,
        textSize: props.initialTextSize,
        dailyGoalLessons: props.initialDailyGoal,
      });
      applyAccessibilityPreferences(synced);
    }
    return subscribeLocalPreferences((prefs) => {
      setThemeMode(prefs.theme);
    });
  }, [
    isSignedIn,
    props.initialDailyGoal,
    props.initialPreferredVoice,
    props.initialReduceMotion,
    props.initialTextSize,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);
    setIsIos(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const switchTab = (id: SettingsTabId) => {
    setActiveTab(id);
    setStatusMsg(null);
    setConfirmResetOpen(false);
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!props.userId || !newEmail.trim()) return;
    setSavingEmail(true);
    setStatusMsg(null);
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.updateUser({
        email: newEmail.trim(),
      });
      if (error) {
        setStatusMsg({ type: 'err', text: error.message });
        return;
      }
      setStatusMsg({ type: 'ok', text: accountEs.settings.account.emailSent });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (newPassword.length < 8) {
      setStatusMsg({
        type: 'err',
        text: accountEs.settings.account.passwordShort,
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatusMsg({
        type: 'err',
        text: accountEs.settings.account.passwordMismatch,
      });
      return;
    }
    setSavingPassword(true);
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setStatusMsg({ type: 'err', text: error.message });
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setStatusMsg({
        type: 'ok',
        text: accountEs.settings.account.passwordUpdated,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeletingAccount(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: deleteWord.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setStatusMsg({
          type: 'err',
          text: json.error ?? accountEs.genericError,
        });
        return;
      }

      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
        const sub = await reg?.pushManager?.getSubscription().catch(() => null);
        if (sub) await sub.unsubscribe().catch(() => undefined);
      }
      clearUserLocalData();
      router.push('/');
      router.refresh();
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleSaveStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!props.userId) return;
    setSavingStudy(true);
    setStatusMsg(null);
    const safeGoal = normalizeDailyGoalLessons(dailyGoal);
    writeLocalPreferences({ dailyGoalLessons: safeGoal });
    const supabase = createClient();
    try {
      const [profileRes, userRes] = await Promise.all([
        supabase.from('user_profiles').upsert(
          {
            user_id: props.userId,
            timezone,
            reminder_enabled: reminderEnabled,
            reminder_hour: Math.max(0, Math.min(23, Math.round(reminderHour))),
            day_starts_at: Math.max(0, Math.min(6, Math.round(dayStartsAt))),
          },
          { onConflict: 'user_id' }
        ),
        supabase.auth.updateUser({
          data: { daily_goal_lessons: safeGoal },
        }),
      ]);
      if (profileRes.error || userRes.error) {
        setStatusMsg({
          type: 'err',
          text:
            profileRes.error?.message ??
            userRes.error?.message ??
            accountEs.genericError,
        });
        return;
      }
      setStatusMsg({ type: 'ok', text: accountEs.saveSuccess });
      router.refresh();
    } finally {
      setSavingStudy(false);
    }
  };

  const handleSaveCards = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!props.userId) return;
    setSavingCards(true);
    setStatusMsg(null);
    const supabase = createClient();
    try {
      const { error } = await supabase.from('user_profiles').upsert(
        {
          user_id: props.userId,
          new_cards_per_day: Math.max(5, Math.min(50, Math.round(newCardsPerDay))),
          max_reviews_per_day: Math.max(20, Math.min(999, Math.round(maxReviewsPerDay))),
          autoplay_audio: autoplayAudio,
          show_example_front: showExampleFront,
          reverse_cards_enabled: reverseCardsEnabled,
          mix_new_with_reviews: mixNewWithReviews,
        },
        { onConflict: 'user_id' }
      );
      if (error) {
        setStatusMsg({ type: 'err', text: error.message });
        return;
      }
      setStatusMsg({ type: 'ok', text: accountEs.saveSuccess });
      router.refresh();
    } finally {
      setSavingCards(false);
    }
  };

  const handleVoiceChange = async (voice: PreferredVoice) => {
    setPreferredVoice(voice);
    setStatusMsg(null);
    writeLocalPreferences({ preferredVoice: voice });
    if (props.userId) {
      const supabase = createClient();
      const { error } = await supabase.from('user_profiles').upsert(
        {
          user_id: props.userId,
          preferred_voice: voice,
        },
        { onConflict: 'user_id' }
      );
      if (error) {
        setStatusMsg({ type: 'err', text: error.message });
        return;
      }
    }
    setStatusMsg({ type: 'ok', text: accountEs.saveSuccess });
  };

  const handleTestVoice = () => {
    setStatusMsg(null);
    setTestingVoice(true);
    testEnglishVoice(
      accountEs.settings.audio.testPhrase,
      preferredVoice,
      () => {
        setTestingVoice(false);
      },
      (msg) => {
        setStatusMsg({ type: 'err', text: msg });
      }
    );
  };

  const handleAccessibilityChange = async (
    nextMotion: boolean,
    nextSize: TextSizeOption
  ) => {
    setReduceMotion(nextMotion);
    setTextSize(nextSize);
    setStatusMsg(null);
    writeLocalPreferences({
      reduceMotion: nextMotion,
      textSize: nextSize,
    });
    if (props.userId) {
      const supabase = createClient();
      await supabase.auth.updateUser({
        data: { reduce_motion: nextMotion, text_size: nextSize },
      });
    }
    setStatusMsg({ type: 'ok', text: accountEs.saveSuccess });
  };

  const handleExportJson = async () => {
    setExporting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/account/export');
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: accountEs.genericError });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `duolanguage-datos-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleResetLevel = async () => {
    setResettingLevel(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/account/reset-level', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ levelCode: resetLevel }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setStatusMsg({
          type: 'err',
          text: json.error ?? accountEs.genericError,
        });
        return;
      }
      setConfirmResetOpen(false);
      setStatusMsg({
        type: 'ok',
        text: accountEs.settings.privacy.resetDone(resetLevel),
      });
      router.refresh();
    } finally {
      setResettingLevel(false);
    }
  };

  const handleUpdatePwa = async () => {
    setUpdatingApp(true);
    setStatusMsg(null);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      setStatusMsg({ type: 'ok', text: accountEs.settings.about.updateDone });
      router.refresh();
    } finally {
      setUpdatingApp(false);
    }
  };

  const handleInstallPwa = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        setIsStandalone(true);
      }
      return;
    }
    setShowManualInstall((prev) => !prev);
  };

  const timezoneChoices = Array.from(
    new Set([timezone, ...COMMON_TIMEZONES])
  ).filter(Boolean);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {accountEs.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {accountEs.settings.subtitle}
        </p>
      </header>

      {!isSignedIn ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed font-medium text-emerald-900 sm:text-sm">
            {accountEs.settings.signInNotice}
          </p>
          <Link
            href="/login"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            {accountEs.authRequiredCta}
          </Link>
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        {/* 7 Section Navigation Pills */}
        <nav
          aria-label={accountEs.settings.title}
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:flex md:flex-col md:gap-1"
        >
          {TABS.map(({ id, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 sm:text-sm ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-900 md:bg-transparent md:ring-0'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{accountEs.settings.tabs[id]}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Panel */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          {statusMsg ? (
            <p
              role="status"
              className={`mb-5 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                statusMsg.type === 'ok'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {statusMsg.text}
            </p>
          ) : null}

          {activeTab === 'account' ? (
            isSignedIn ? (
              <div className="space-y-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {accountEs.settings.account.heading}
                  </h2>
                  <Link
                    href="/perfil"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>Editar nombre, país y fecha de nacimiento</span>
                  </Link>
                </div>

                <form onSubmit={handleUpdateEmail} className="space-y-3">
                  <label
                    htmlFor="settings-email"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                  >
                    {accountEs.settings.account.emailLabel}
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="settings-email"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingEmail}
                      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {savingEmail ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        accountEs.settings.account.emailButton
                      )}
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={handleUpdatePassword}
                  className="space-y-3 border-t border-slate-100 pt-6"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="settings-password"
                        className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                      >
                        {accountEs.settings.account.passwordLabel}
                      </label>
                      <input
                        id="settings-password"
                        type="password"
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={accountEs.settings.account.passwordPlaceholder}
                        className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="settings-password-confirm"
                        className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                      >
                        {accountEs.settings.account.passwordConfirmLabel}
                      </label>
                      <input
                        id="settings-password-confirm"
                        type="password"
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={accountEs.settings.account.passwordPlaceholder}
                        className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingPassword
                      ? accountEs.settings.saving
                      : accountEs.settings.account.passwordButton}
                  </button>
                </form>

                <form
                  onSubmit={handleDeleteAccount}
                  className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/50 p-4"
                >
                  <div className="flex items-center gap-2 text-rose-800">
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <h3 className="text-sm font-extrabold">
                      {accountEs.settings.account.dangerHeading}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-rose-900/90">
                    {accountEs.settings.account.dangerDescription}
                  </p>
                  <div>
                    <label
                      htmlFor="settings-delete-confirm"
                      className="block text-xs font-bold text-rose-900"
                    >
                      {accountEs.settings.account.dangerConfirmHint}
                    </label>
                    <input
                      id="settings-delete-confirm"
                      type="text"
                      value={deleteWord}
                      onChange={(e) => setDeleteWord(e.target.value)}
                      placeholder={accountEs.settings.account.dangerConfirmWord}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-rose-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={
                      deletingAccount ||
                      deleteWord.trim() !==
                        accountEs.settings.account.dangerConfirmWord
                    }
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-800 disabled:opacity-50"
                  >
                    {deletingAccount
                      ? accountEs.settings.account.deleting
                      : accountEs.settings.account.dangerButton}
                  </button>
                </form>
              </div>
            ) : (
              <SettingsSignInPrompt />
            )
          ) : null}

          {activeTab === 'study' ? (
            isSignedIn ? (
              <form onSubmit={handleSaveStudy} className="space-y-5">
                <h2 className="text-lg font-extrabold text-slate-900">
                  {accountEs.settings.study.heading}
                </h2>

                <div>
                  <label
                    htmlFor="settings-daily-goal"
                    className="block text-sm font-bold text-slate-800"
                  >
                    {accountEs.settings.study.dailyGoalLabel}: {dailyGoal}
                  </label>
                  <p className="text-xs text-slate-500">
                    {accountEs.settings.study.dailyGoalHelper}
                  </p>
                  <input
                    id="settings-daily-goal"
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={Math.min(5, dailyGoal)}
                    onChange={(e) => setDailyGoal(Number(e.target.value))}
                    className="mt-2 h-11 w-full accent-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-timezone"
                    className="block text-sm font-bold text-slate-800"
                  >
                    {accountEs.settings.study.timezoneLabel}
                  </label>
                  <select
                    id="settings-timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    {timezoneChoices.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-emerald-900">
                        Plan de estudio, días y cronómetro
                      </p>
                      <p className="text-[11px] text-emerald-800">
                        Elige tus días de la semana, minuto exacto, notificaciones push en el celular y duración del cronómetro.
                      </p>
                    </div>
                    <Link
                      href="/plan"
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                    >
                      Abrir Plan de estudio
                    </Link>
                  </div>

                  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                    <div>
                      <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                        <Bell className="h-4 w-4 text-emerald-700" />
                        {accountEs.settings.study.reminderLabel}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {accountEs.settings.study.reminderHelper}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={reminderEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        if (next) {
                          void subscribeToStudyPush().then((res) => {
                            if (res.ok) {
                              setReminderEnabled(true);
                            } else {
                              setReminderEnabled(false);
                              setStatusMsg({
                                type: 'err',
                                text: res.message,
                              });
                            }
                          });
                        } else {
                          setReminderEnabled(false);
                          void unsubscribeFromStudyPush();
                        }
                      }}
                      className="h-5 w-5 rounded accent-emerald-600"
                    />
                  </label>

                  {reminderEnabled ? (
                    <div>
                      <label
                        htmlFor="settings-reminder-hour"
                        className="block text-xs font-bold text-slate-600"
                      >
                        {accountEs.settings.study.reminderHourLabel}
                      </label>
                      <select
                        id="settings-reminder-hour"
                        value={reminderHour}
                        onChange={(e) => setReminderHour(Number(e.target.value))}
                        className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        {Array.from({ length: 24 }, (_, hour) => (
                          <option key={hour} value={hour}>
                            {String(hour).padStart(2, '0')}:00
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="settings-day-starts"
                    className="block text-sm font-bold text-slate-800"
                  >
                    {accountEs.settings.study.dayStartsAtLabel} ({dayStartsAt}:00)
                  </label>
                  <p className="text-xs text-slate-500">
                    {accountEs.settings.study.dayStartsAtHelper}
                  </p>
                  <select
                    id="settings-day-starts"
                    value={dayStartsAt}
                    onChange={(e) => setDayStartsAt(Number(e.target.value))}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={savingStudy}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingStudy
                    ? accountEs.settings.saving
                    : accountEs.settings.saveButton}
                </button>
              </form>
            ) : (
              <SettingsSignInPrompt />
            )
          ) : null}

          {activeTab === 'cards' ? (
            isSignedIn ? (
              <form onSubmit={handleSaveCards} className="space-y-5">
                <h2 className="text-lg font-extrabold text-slate-900">
                  {accountEs.settings.cards.heading}
                </h2>

                <div>
                  <label
                    htmlFor="settings-new-cards"
                    className="block text-sm font-bold text-slate-800"
                  >
                    {accountEs.settings.cards.newPerDayLabel}: {newCardsPerDay}
                  </label>
                  <p className="text-xs text-slate-500">
                    {accountEs.settings.cards.newPerDayHelper}
                  </p>
                  <input
                    id="settings-new-cards"
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={newCardsPerDay}
                    onChange={(e) => setNewCardsPerDay(Number(e.target.value))}
                    className="mt-2 h-11 w-full accent-emerald-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-max-reviews"
                    className="block text-sm font-bold text-slate-800"
                  >
                    {accountEs.settings.cards.maxReviewsLabel}
                  </label>
                  <p className="text-xs text-slate-500">
                    {accountEs.settings.cards.maxReviewsHelper}
                  </p>
                  <input
                    id="settings-max-reviews"
                    type="number"
                    min={20}
                    max={999}
                    value={maxReviewsPerDay}
                    onChange={(e) => setMaxReviewsPerDay(Number(e.target.value))}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4">
                  <ToggleRow
                    label={accountEs.settings.cards.autoplayLabel}
                    helper={accountEs.settings.cards.autoplayHelper}
                    checked={autoplayAudio}
                    onChange={setAutoplayAudio}
                  />
                  <ToggleRow
                    label={accountEs.settings.cards.showExampleLabel}
                    helper={accountEs.settings.cards.showExampleHelper}
                    checked={showExampleFront}
                    onChange={setShowExampleFront}
                  />
                  <ToggleRow
                    label={accountEs.settings.cards.reverseLabel}
                    helper={accountEs.settings.cards.reverseHelper}
                    checked={reverseCardsEnabled}
                    onChange={setReverseCardsEnabled}
                  />
                  <ToggleRow
                    label={accountEs.settings.cards.mixNewLabel}
                    helper={accountEs.settings.cards.mixNewHelper}
                    checked={mixNewWithReviews}
                    onChange={setMixNewWithReviews}
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingCards}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {savingCards
                    ? accountEs.settings.saving
                    : accountEs.settings.saveButton}
                </button>
              </form>
            ) : (
              <SettingsSignInPrompt />
            )
          ) : null}

          {activeTab === 'audio' ? (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-slate-900">
                {accountEs.settings.audio.heading}
              </h2>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {accountEs.settings.audio.voiceLabel}
              </p>

              <div className="space-y-2.5">
                {(['auto', 'us', 'uk'] as const).map((voiceKey) => {
                  const opt = accountEs.settings.audio.voices[voiceKey];
                  const selected = preferredVoice === voiceKey;
                  return (
                    <button
                      key={voiceKey}
                      type="button"
                      onClick={() => void handleVoiceChange(voiceKey)}
                      aria-pressed={selected}
                      className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold">{opt.label}</p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {opt.description}
                        </p>
                      </div>
                      <span
                        className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                          selected
                            ? 'border-emerald-700 bg-emerald-600'
                            : 'border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium italic text-slate-600">
                  &ldquo;{accountEs.settings.audio.testPhrase}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={handleTestVoice}
                  className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>
                    {testingVoice
                      ? accountEs.settings.audio.testing
                      : accountEs.settings.audio.testButton}
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          {activeTab === 'accessibility' ? (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-slate-900">
                {accountEs.settings.accessibility.heading}
              </h2>

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4">
                <ToggleRow
                  label={accountEs.settings.accessibility.darkModeLabel}
                  helper={accountEs.settings.accessibility.darkModeHelper}
                  checked={themeMode === 'dark'}
                  onChange={(checked) => {
                    const nextTheme: ThemeMode = checked ? 'dark' : 'light';
                    setThemeMode(nextTheme);
                    setStatusMsg(null);
                    writeLocalPreferences({ theme: nextTheme });
                    setStatusMsg({ type: 'ok', text: accountEs.saveSuccess });
                  }}
                />
                <ToggleRow
                  label={accountEs.settings.accessibility.reduceMotionLabel}
                  helper={accountEs.settings.accessibility.reduceMotionHelper}
                  checked={reduceMotion}
                  onChange={(checked) =>
                    void handleAccessibilityChange(checked, textSize)
                  }
                />
              </div>

              <div>
                <p className="text-sm font-bold text-slate-800">
                  {accountEs.settings.accessibility.textSizeLabel}
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['normal', 'large', 'xlarge'] as const).map((size) => {
                    const active = textSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() =>
                          void handleAccessibilityChange(reduceMotion, size)
                        }
                        aria-pressed={active}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-emerald-600 sm:text-sm ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {accountEs.settings.accessibility.textSizes[size]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === 'privacy' ? (
            isSignedIn ? (
              <div className="space-y-6">
                <h2 className="text-lg font-extrabold text-slate-900">
                  {accountEs.settings.privacy.heading}
                </h2>

                <div className="rounded-2xl border border-slate-200 p-4">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {accountEs.settings.privacy.exportTitle}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {accountEs.settings.privacy.exportDescription}
                  </p>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    disabled={exporting}
                    className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {exporting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>
                      {exporting
                        ? accountEs.settings.privacy.exporting
                        : accountEs.settings.privacy.exportButton}
                    </span>
                  </button>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {accountEs.settings.privacy.resetTitle}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-700">
                    {accountEs.settings.privacy.resetDescription}
                  </p>
                  <div>
                    <label
                      htmlFor="settings-reset-level"
                      className="block text-xs font-bold text-slate-700"
                    >
                      {accountEs.settings.privacy.resetLevelLabel}
                    </label>
                    <select
                      id="settings-reset-level"
                      value={resetLevel}
                      onChange={(e) => {
                        setResetLevel(e.target.value as LevelCode);
                        setConfirmResetOpen(false);
                      }}
                      className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                    >
                      {LEVEL_CODES.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!confirmResetOpen ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(true)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-bold text-amber-900 transition hover:bg-amber-100"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{accountEs.settings.privacy.resetButton}</span>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-amber-300 bg-white p-3">
                      <p className="text-xs font-bold text-slate-900">
                        {accountEs.settings.privacy.resetConfirmTitle(resetLevel)}
                      </p>
                      <p className="text-xs text-slate-600">
                        {accountEs.settings.privacy.resetConfirmBody}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleResetLevel}
                          disabled={resettingLevel}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-700 disabled:opacity-60"
                        >
                          {resettingLevel
                            ? accountEs.settings.saving
                            : accountEs.settings.privacy.resetConfirmButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetOpen(false)}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          {accountEs.signOutModal.cancel}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <SettingsSignInPrompt />
            )
          ) : null}

          {activeTab === 'about' ? (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-slate-900">
                {accountEs.settings.about.heading}
              </h2>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {accountEs.settings.about.versionLabel}
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {accountEs.settings.about.versionValue}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {accountEs.settings.about.updateTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {accountEs.settings.about.updateDescription}
                </p>
                <button
                  type="button"
                  onClick={handleUpdatePwa}
                  disabled={updatingApp}
                  className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${updatingApp ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {updatingApp
                      ? accountEs.settings.about.updating
                      : accountEs.settings.about.updateButton}
                  </span>
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-emerald-700" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {accountEs.settings.about.installTitle}
                  </h3>
                </div>

                {isStandalone ? (
                  <p className="mt-2 inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                    {accountEs.settings.about.installInstalled}
                  </p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleInstallPwa}
                      className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-800"
                    >
                      <Download className="h-4 w-4" />
                      <span>{accountEs.settings.about.installButton}</span>
                    </button>
                    {showManualInstall ? (
                      isIos ? (
                        <ol className="mt-3 list-inside list-decimal space-y-1 text-xs text-slate-700">
                          {accountEs.settings.about.installIosSteps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      ) : (
                        <p className="mt-3 text-xs text-slate-600">
                          {accountEs.settings.about.installGenericHint}
                        </p>
                      )
                    ) : null}
                  </>
                )}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function SettingsSignInPrompt() {
  return (
    <div className="py-6 text-center">
      <p className="text-sm font-semibold text-slate-700">
        {accountEs.authRequiredTitle}
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {accountEs.authRequiredDescription}
      </p>
      <Link
        href="/login"
        className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white transition hover:bg-slate-800"
      >
        {accountEs.authRequiredCta}
      </Link>
    </div>
  );
}

function ToggleRow({
  label,
  helper,
  checked,
  onChange,
}: {
  label: string;
  helper: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-3">
      <div>
        <span className="block text-sm font-bold text-slate-800">{label}</span>
        <span className="block text-xs text-slate-500">{helper}</span>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 shrink-0 rounded accent-emerald-600"
      />
    </label>
  );
}
