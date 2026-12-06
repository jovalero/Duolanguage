'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Gift,
  Globe,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  Target,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { syncGuestProgressToAccount } from '@/lib/guest-progress';
import {
  isValidBirthDate,
  isValidLearningGoal,
  normalizeReferralCode,
  PENDING_REFERRAL_STORAGE_KEY,
  type LearningGoalCode,
} from '@/lib/account';
import { COUNTRY_OPTIONS, LEARNING_GOAL_OPTIONS } from '@/i18n/account-es';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [countryCode, setCountryCode] = useState('AR');
  const [learningGoal, setLearningGoal] = useState<LearningGoalCode>('travel');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rawRef = params.get('ref');
    if (rawRef) {
      const clean = normalizeReferralCode(rawRef);
      if (clean.length === 8) {
        setReferralCode(clean);
        setMode('signup');
        try {
          window.localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
        } catch {
          // Ignore
        }
        return;
      }
    }
    try {
      const saved = window.localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY);
      if (saved && saved.length === 8) {
        setReferralCode(saved);
      }
    } catch {
      // Ignore
    }
  }, []);

  const claimPendingReferralIfAny = async (
    supabase: ReturnType<typeof createClient>
  ) => {
    const codeToClaim =
      referralCode ??
      (typeof window !== 'undefined'
        ? window.localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY)
        : null);
    if (!codeToClaim) return;
    await supabase.rpc('claim_referral', { p_code: codeToClaim });
    try {
      window.localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    const supabase = createClient();

    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(
            error.message.includes('Invalid login credentials')
              ? 'Correo o contraseña incorrectos.'
              : error.message
          );
          return;
        }
        if (data.user) {
          await syncGuestProgressToAccount(supabase, data.user.id);
          await claimPendingReferralIfAny(supabase);
        }
        router.push('/');
        router.refresh();
      } else {
        const cleanName = fullName.trim().slice(0, 40);
        if (!cleanName) {
          setErrorMsg('Por favor ingresa tu nombre y apellido.');
          return;
        }
        if (!birthDate || !isValidBirthDate(birthDate)) {
          setErrorMsg('Por favor ingresa una fecha de nacimiento válida.');
          return;
        }

        const selectedCountry = COUNTRY_OPTIONS.find((c) => c.code === countryCode);
        const suggestedTz =
          selectedCountry?.defaultTimezone ?? 'America/Argentina/Buenos_Aires';
        const safeGoal: LearningGoalCode = isValidLearningGoal(learningGoal)
          ? learningGoal
          : 'travel';

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              display_name: cleanName,
              full_name: cleanName,
              birth_date: birthDate,
              country_code: countryCode,
              learning_goal: safeGoal,
              timezone: suggestedTz,
            },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.user && data.session) {
          await supabase.from('user_profiles').upsert(
            {
              user_id: data.user.id,
              display_name: cleanName,
              birth_date: birthDate,
              country_code: countryCode,
              learning_goal: safeGoal,
              timezone: suggestedTz,
            },
            { onConflict: 'user_id' }
          );
          await syncGuestProgressToAccount(supabase, data.user.id);
          await claimPendingReferralIfAny(supabase);
          router.push('/');
          router.refresh();
          return;
        }
        setInfoMsg(
          '¡Cuenta creada! Revisá tu bandeja de correo para confirmar tu cuenta y guardar tu progreso en la nube.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col justify-between bg-slate-50 px-4 py-6 pb-safe">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-200/60"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al curso
          </Link>
          <ThemeToggleButton />
        </div>

        <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="Duolanguage"
              className="h-12 w-12 rounded-2xl shadow-xs"
            />
            <div>
              <h1 className="text-xl font-bold text-slate-900">Duolanguage</h1>
              <p className="text-xs text-slate-500">
                Sincronizá tus rachas, repasos y certificaciones MCER
              </p>
            </div>
          </div>

          {referralCode ? (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
              <Gift className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>Invitación aplicada · Código {referralCode}</span>
            </div>
          ) : null}

          <div className="mt-6 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' ? (
              <>
                <div>
                  <label
                    htmlFor="full-name"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Nombre y apellido
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="full-name"
                      type="text"
                      required
                      maxLength={40}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ej.: Juan Valero"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-4 pl-10 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="birth-date"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Fecha de nacimiento
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
                      <input
                        id="birth-date"
                        type="date"
                        required
                        min="1910-01-01"
                        max={new Date().toISOString().slice(0, 10)}
                        autoComplete="bday"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-3 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="country-code"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                    >
                      País
                    </label>
                    <div className="relative">
                      <Globe className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
                      <select
                        id="country-code"
                        required
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-3 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                      >
                        {COUNTRY_OPTIONS.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="learning-goal"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Objetivo principal
                  </label>
                  <div className="relative">
                    <Target className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
                    <select
                      id="learning-goal"
                      value={learningGoal}
                      onChange={(e) =>
                        setLearningGoal(e.target.value as LearningGoalCode)
                      }
                      className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-3 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                    >
                      {LEARNING_GOAL_OPTIONS.map((g) => (
                        <option key={g.code} value={g.code}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            ) : null}

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-4 pl-10 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-4 pl-10 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            {errorMsg ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {errorMsg}
              </div>
            ) : null}

            {infoMsg ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{infoMsg}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              {mode === 'signin' ? 'Entrar a mi cuenta' : 'Crear cuenta gratis'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
            >
              <Sparkles className="h-4 w-4" />
              Practicar Nivel A1 en Modo Invitado
            </Link>
            <p className="mt-1 text-xs text-slate-500">
              Si ya avanzaste como invitado, tu progreso se migrará automáticamente al iniciar sesión.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
