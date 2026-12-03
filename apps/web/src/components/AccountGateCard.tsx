import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock, UserPlus } from 'lucide-react';
import { accountEs } from '@/i18n/account-es';

interface AccountGateCardProps {
  title: string;
  description?: string;
}

export function AccountGateCard({
  title,
  description = accountEs.authRequiredDescription,
}: AccountGateCardProps) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-10">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700">
        <Lock aria-hidden="true" className="h-7 w-7" />
      </div>
      <h1 className="mt-4 text-xl font-extrabold text-slate-900 sm:text-2xl">
        {title}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        {accountEs.authRequiredTitle}. {description}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 active:scale-95"
        >
          <UserPlus aria-hidden="true" className="h-4 w-4" />
          <span>{accountEs.authRequiredCta}</span>
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>{accountEs.backToLearn}</span>
        </Link>
      </div>
    </section>
  );
}
