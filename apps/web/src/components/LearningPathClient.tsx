'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Award,
  BookOpen,
  Check,
  ChevronRight,
  Flame,
  Lock,
  LogOut,
  Play,
  UserCheck,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import type { GrammarExampleJson } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { readGuestState } from '@/lib/guest-progress';
import { playEnglishAudio } from '@/lib/audio';
import { RichText } from './RichText';
import { PwaInstallBanner } from './PwaInstallBanner';

export interface PathLessonItem {
  id: string;
  slug: string;
  position: number;
  title: string;
  intro_md: string;
  is_level_exam: boolean;
}

export interface PathGrammarItem {
  id: string;
  slug: string;
  title: string;
  explanation_md: string;
  examples: GrammarExampleJson[];
}

export interface PathUnitItem {
  id: string;
  slug: string;
  position: number;
  title: string;
  description: string;
  lessons: PathLessonItem[];
  grammarPoints: PathGrammarItem[];
}

export interface InitialProgressMap {
  [lessonId: string]: {
    status: 'unlocked' | 'completed';
    score: number | null;
  };
}

interface Props {
  levelCode: string;
  requestedLevelCode?: string;
  guestRequiresAuthForLevel?: boolean;
  availableLevels?: string[];
  levelTitle: string;
  passingScore: number;
  canDo: string[];
  units: PathUnitItem[];
  userEmail: string | null;
  initialStreak: number;
  initialProgress: InitialProgressMap;
}

const ALL_CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;

export function LearningPathClient({
  levelCode,
  requestedLevelCode,
  guestRequiresAuthForLevel = false,
  levelTitle,
  passingScore,
  canDo,
  units,
  userEmail,
  initialStreak,
  initialProgress,
}: Props) {
  const router = useRouter();
  const [guestLoaded, setGuestLoaded] = useState(Boolean(userEmail));
  const [guestStreak, setGuestStreak] = useState(0);
  const [guestProgress, setGuestProgress] = useState<InitialProgressMap>({});
  const [activeGrammarUnit, setActiveGrammarUnit] =
    useState<PathUnitItem | null>(null);

  useEffect(() => {
    if (userEmail) return;
    const guest = readGuestState();
    const mapped: InitialProgressMap = {};
    for (const [lessonId, rec] of Object.entries(guest.completedLessons)) {
      mapped[lessonId] = {
        status: 'completed',
        score: rec.score,
      };
    }
    setGuestStreak(guest.streakCount);
    setGuestProgress(mapped);
    setGuestLoaded(true);
  }, [userEmail]);

  const effectiveProgress = userEmail ? initialProgress : guestProgress;
  const effectiveStreak = userEmail ? initialStreak : guestStreak;

  // Ordered flat list of all lessons to compute sequential unlocking cleanly
  const orderedLessons = useMemo(
    () => units.flatMap((u) => u.lessons),
    [units]
  );

  const lessonStateById = useMemo(() => {
    const map = new Map<
      string,
      { state: 'completed' | 'current' | 'locked'; score: number | null }
    >();

    let foundCurrent = false;
    orderedLessons.forEach((ls, idx) => {
      const rec = effectiveProgress[ls.id];
      const prevLesson = idx > 0 ? orderedLessons[idx - 1] : null;
      const prevCompleted = prevLesson
        ? effectiveProgress[prevLesson.id]?.status === 'completed'
        : true;

      if (rec?.status === 'completed') {
        map.set(ls.id, { state: 'completed', score: rec.score });
        return;
      }

      if (!foundCurrent && (idx === 0 || rec?.status === 'unlocked' || prevCompleted)) {
        foundCurrent = true;
        map.set(ls.id, { state: 'current', score: rec?.score ?? null });
        return;
      }

      map.set(ls.id, { state: 'locked', score: null });
    });

    return map;
  }, [orderedLessons, effectiveProgress]);

  const totalLessons = orderedLessons.length;
  const completedCount = useMemo(
    () =>
      orderedLessons.filter(
        (ls) => effectiveProgress[ls.id]?.status === 'completed'
      ).length,
    [orderedLessons, effectiveProgress]
  );

  const completionPct =
    totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
  };

  return (
    <div className="min-h-dvh bg-slate-50 pb-safe">
      {/* Sticky Mobile-First Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 pt-safe backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/icons/icon-192.png"
              alt="Duolanguage"
              className="h-9 w-9 rounded-xl shadow-xs"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  {levelCode}
                </span>
                <span className="text-sm font-bold text-slate-900">
                  Duolanguage
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {completedCount}/{totalLessons} lecciones · {completionPct}%
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Daily Streak Pill */}
            <div
              title="Racha de días seguidos practicando"
              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800"
            >
              <Flame
                className={`h-4 w-4 ${
                  effectiveStreak > 0
                    ? 'fill-amber-500 text-amber-500'
                    : 'text-amber-400'
                }`}
              />
              <span>{guestLoaded ? effectiveStreak : initialStreak}</span>
            </div>

            {userEmail ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden max-w-[130px] truncate rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 sm:inline-flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {userEmail}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Cerrar sesión"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Salir</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Guardar progreso
              </Link>
            )}
          </div>
        </div>

        {/* Course Progress Bar */}
        <div className="h-1 w-full bg-slate-100">
          <div
            className="h-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-5 pb-12">
        <PwaInstallBanner />

        {/* CEFR Level Switcher (A1 -> C1) */}
        <nav
          aria-label="Selector de nivel MCER"
          className="mb-4 grid grid-cols-5 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
        >
          {ALL_CEFR_LEVELS.map((code) => {
            const isSelected = (requestedLevelCode ?? levelCode) === code;
            const lockedForGuest = !userEmail && code !== 'A1';
            return (
              <Link
                key={code}
                href={`/?level=${code}`}
                className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-extrabold transition ${
                  isSelected
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{code}</span>
                {lockedForGuest ? (
                  <Lock className="h-3 w-3 opacity-70" />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {guestRequiresAuthForLevel ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <div>
              <p className="font-bold">
                El nivel {requestedLevelCode} requiere iniciar sesión
              </p>
              <p className="text-xs text-amber-800">
                El Modo Invitado incluye acceso libre a A1. Creá una cuenta gratis para desbloquear de A2 a C1.
              </p>
            </div>
            <Link
              href="/login"
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-amber-700"
            >
              Iniciar sesión / Crear cuenta
            </Link>
          </div>
        ) : null}

        {/* Level Overview Hero */}
        <section className="mb-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Ruta Oficial · Examen {passingScore}% · Lecciones 70%
              </p>
              <h1 className="mt-0.5 text-xl font-extrabold text-slate-900">
                {levelTitle}
              </h1>
            </div>
            {!userEmail ? (
              <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                Modo Invitado Activo
              </span>
            ) : null}
          </div>

          <details className="group mt-3">
            <summary className="cursor-pointer list-none text-xs font-semibold text-slate-600 hover:text-emerald-700">
              <span className="inline-flex items-center gap-1">
                Ver objetivos comunicativos MCER ({canDo.length})
                <ChevronRight className="h-3.5 w-3.5 transition group-open:rotate-90" />
              </span>
            </summary>
            <ul className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
              {canDo.map((objective, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{objective}</span>
                </li>
              ))}
            </ul>
          </details>
        </section>

        {/* Units & Lessons Path */}
        <div className="space-y-6">
          {units.map((unit) => {
            const unitCompleted = unit.lessons.filter(
              (l) => lessonStateById.get(l.id)?.state === 'completed'
            ).length;

            return (
              <section
                key={unit.id}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs"
              >
                {/* Unit Banner */}
                <div className="border-b border-slate-100 bg-gradient-to-br from-slate-900 to-slate-800 p-5 text-white">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-block rounded-lg bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                        Unidad {unit.position} · {unitCompleted}/{unit.lessons.length}
                      </span>
                      <h2 className="mt-1.5 text-lg font-bold leading-snug">
                        {unit.title}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {unit.description}
                      </p>
                    </div>

                    {unit.grammarPoints.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setActiveGrammarUnit(unit)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20 active:scale-95"
                      >
                        <BookOpen className="h-4 w-4 text-emerald-300" />
                        Guía gramatical ({unit.grammarPoints.length})
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Lesson List */}
                <div className="divide-y divide-slate-100">
                  {unit.lessons.map((lesson) => {
                    const statusInfo = lessonStateById.get(lesson.id) ?? {
                      state: 'locked',
                      score: null,
                    };
                    const isLocked = statusInfo.state === 'locked';
                    const isCompleted = statusInfo.state === 'completed';
                    const isCurrent = statusInfo.state === 'current';

                    const content = (
                      <div
                        className={`flex items-center justify-between gap-3.5 p-4 transition ${
                          isLocked
                            ? 'opacity-55'
                            : 'hover:bg-slate-50 active:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          {/* Status Circle */}
                          <div
                            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-bold transition ${
                              lesson.is_level_exam
                                ? isCompleted
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : isCurrent
                                    ? 'bg-amber-100 text-amber-700 ring-2 ring-amber-400'
                                    : 'bg-slate-100 text-slate-400'
                                : isCompleted
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : isCurrent
                                    ? 'bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500'
                                    : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            {lesson.is_level_exam ? (
                              <Award className="h-6 w-6" />
                            ) : isCompleted ? (
                              <Check className="h-6 w-6 stroke-[2.5]" />
                            ) : isCurrent ? (
                              <Play className="h-5 w-5 fill-current" />
                            ) : (
                              <Lock className="h-5 w-5" />
                            )}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                                {lesson.is_level_exam
                                  ? 'Certificación'
                                  : `Lección ${unit.position}.${lesson.position}`}
                              </span>
                              {statusInfo.score !== null ? (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                                  {statusInfo.score}%
                                </span>
                              ) : null}
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                              {lesson.title}
                            </h3>
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                              {lesson.intro_md.replace(/\*\*/g, '').replace(/\*/g, '')}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-xs">
                              Practicar
                              <ChevronRight className="h-3.5 w-3.5" />
                            </span>
                          ) : isCompleted ? (
                            <span className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600">
                              Repasar
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );

                    if (isLocked) {
                      return <div key={lesson.id}>{content}</div>;
                    }

                    return (
                      <Link
                        key={lesson.id}
                        href={`/lesson/${lesson.slug}`}
                        className="block"
                      >
                        {content}
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {/* Unit Grammar Guide Slide-Over Modal */}
      {activeGrammarUnit ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                  Unidad {activeGrammarUnit.position} · Guía Gramatical
                </p>
                <h3 className="text-base font-bold text-slate-900">
                  {activeGrammarUnit.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveGrammarUnit(null)}
                aria-label="Cerrar guía"
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5 pb-safe">
              {activeGrammarUnit.grammarPoints.map((gp) => (
                <article
                  key={gp.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <h4 className="text-sm font-bold text-slate-900">{gp.title}</h4>
                  <RichText markdown={gp.explanation_md} className="mt-2" />

                  {gp.examples.length > 0 ? (
                    <div className="mt-3 space-y-2 border-t border-slate-200/80 pt-3">
                      {gp.examples.map((ex, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 shadow-2xs"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {ex.en}
                            </p>
                            <p className="text-xs text-slate-500">{ex.es}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => playEnglishAudio({ text: ex.en })}
                            aria-label={`Escuchar: ${ex.en}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 active:scale-95"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
