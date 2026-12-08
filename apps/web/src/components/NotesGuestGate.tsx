'use client';

import React from 'react';
import Link from 'next/link';
import { NotebookPen } from 'lucide-react';
import { notasEs } from '@/i18n/notas-es';

export function NotesGuestGate() {
  return (
    <section className="mx-auto mt-6 max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-8">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
        <NotebookPen aria-hidden="true" className="h-7 w-7" />
      </div>
      <h1 className="mt-4 text-xl font-extrabold text-slate-900">
        {notasEs.guest.title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {notasEs.guest.subtitle}
      </p>
      <Link
        href="/login"
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        {notasEs.guest.cta}
      </Link>
    </section>
  );
}
