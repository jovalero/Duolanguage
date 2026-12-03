'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Loader2,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import type { SupportCategory, SupportStatus } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { filterFaqItems } from '@/lib/account';
import { HELP_FAQS, accountEs } from '@/i18n/account-es';

export interface HelpSupportMessageItem {
  id: number;
  category: SupportCategory;
  message: string;
  status: SupportStatus;
  created_at: string;
}

interface HelpClientProps {
  userId: string | null;
  userEmail: string | null;
  initialMessages: HelpSupportMessageItem[];
}

const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  'cuenta',
  'lecciones',
  'fichas',
  'audio',
  'instalacion',
  'sugerencia',
  'otro',
] as const;

export function HelpClient({
  userId,
  userEmail,
  initialMessages,
}: HelpClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>(HELP_FAQS[0]?.id ?? null);

  const [category, setCategory] = useState<SupportCategory>('cuenta');
  const [contactEmail, setContactEmail] = useState(userEmail ?? '');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const filteredFaqs = useMemo(
    () => filterFaqItems(HELP_FAQS, searchQuery),
    [searchQuery]
  );

  const handleSubmitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setFeedback(null);

    const trimmed = message.trim();
    if (trimmed.length < 10) {
      setFeedback({ type: 'err', text: accountEs.help.minLengthError });
      return;
    }

    setSending(true);
    const supabase = createClient();

    try {
      const cleanEmail = contactEmail.trim();
      const { error } = await supabase.from('support_messages').insert({
        user_id: userId,
        email: cleanEmail.length > 0 ? cleanEmail : null,
        category,
        message: trimmed,
      });

      if (error) {
        const isRateLimit = error.message
          .toLowerCase()
          .includes('demasiados mensajes');
        setFeedback({
          type: 'err',
          text: isRateLimit ? accountEs.help.rateLimitError : error.message,
        });
        return;
      }

      setMessage('');
      setFeedback({ type: 'ok', text: accountEs.help.sentSuccess });
      router.refresh();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {accountEs.help.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{accountEs.help.subtitle}</p>
      </header>

      {/* Search + 17 FAQs */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={accountEs.help.searchPlaceholder}
            aria-label={accountEs.help.searchPlaceholder}
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <p className="mt-3 text-xs font-bold text-slate-500">
          {accountEs.help.faqCount(filteredFaqs.length, HELP_FAQS.length)}
        </p>

        {filteredFaqs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            {accountEs.help.noFaqResults}
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
                  >
                    <div className="min-w-0">
                      <span className="inline-block rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        {faq.category}
                      </span>
                      <p className="mt-0.5 text-sm font-bold text-slate-900">
                        {faq.question}
                      </p>
                    </div>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen ? (
                    <p className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-sm leading-relaxed text-slate-700">
                      {faq.answer}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Support Contact Form (rate-limited to 5/hour) */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2">
          <MessageSquare aria-hidden="true" className="h-5 w-5 text-emerald-700" />
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {accountEs.help.contactTitle}
            </h2>
            <p className="text-xs text-slate-500">
              {accountEs.help.contactSubtitle}
            </p>
          </div>
        </div>

        {!userId ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
            <p className="text-sm text-slate-700">
              {accountEs.help.contactSignInNote}
            </p>
            <Link
              href="/login"
              className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              {accountEs.authRequiredCta}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmitContact} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="help-category"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  {accountEs.help.categoryLabel}
                </label>
                <select
                  id="help-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportCategory)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {SUPPORT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {accountEs.help.categories[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="help-email"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600"
                >
                  {accountEs.help.emailLabel}
                </label>
                <input
                  id="help-email"
                  type="email"
                  maxLength={254}
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="help-message"
                className="block text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                {accountEs.help.messageLabel}
              </label>
              <textarea
                id="help-message"
                rows={4}
                minLength={10}
                maxLength={2000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={accountEs.help.messagePlaceholder}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {feedback ? (
              <p
                role="status"
                className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                  feedback.type === 'ok'
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {feedback.text}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {sending ? (
                <>
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  <span>{accountEs.help.sending}</span>
                </>
              ) : (
                <>
                  <Send aria-hidden="true" className="h-4 w-4" />
                  <span>{accountEs.help.submitButton}</span>
                </>
              )}
            </button>
          </form>
        )}

        {userId ? (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-extrabold text-slate-900">
              {accountEs.help.myMessagesTitle}
            </h3>
            {initialMessages.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                {accountEs.help.noMessages}
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {initialMessages.map((msg) => (
                  <li
                    key={msg.id}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        {accountEs.help.categories[msg.category] ?? msg.category}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200">
                        {accountEs.help.statusLabels[msg.status] ?? msg.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                      {msg.message}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
