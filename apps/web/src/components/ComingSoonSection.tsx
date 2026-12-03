import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookMarked,
  Gamepad2,
  Layers,
  Settings,
  User,
  type LucideIcon,
} from 'lucide-react';
import { AppNavigation } from './AppNavigation';
import type { NavHeaderData } from '@/lib/nav-server';
import { es } from '@/i18n/es';

export type ComingSoonSectionKey = keyof typeof es.comingSoon.sections;

const SECTION_ICONS: Record<ComingSoonSectionKey, LucideIcon> = {
  cards: Layers,
  grammar: BookMarked,
  games: Gamepad2,
  profile: User,
  settings: Settings,
};

interface ComingSoonSectionProps {
  sectionKey: ComingSoonSectionKey;
  navData: NavHeaderData;
}

export function ComingSoonSection({
  sectionKey,
  navData,
}: ComingSoonSectionProps) {
  const copy = es.comingSoon.sections[sectionKey];
  const Icon = SECTION_ICONS[sectionKey];

  return (
    <div className="min-h-dvh bg-slate-50">
      <AppNavigation
        levelCode={navData.levelCode}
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

      <main className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 pt-12 pb-28 md:pt-20 md:pb-16">
        <section className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700">
            <Icon aria-hidden="true" className="h-8 w-8" />
          </div>

          <span className="mt-5 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            {es.comingSoon.badge}
          </span>

          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
            {copy.title}
          </h1>

          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            {copy.description}
          </p>

          <div className="mt-7 flex justify-center">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>{es.comingSoon.backToLearn}</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
