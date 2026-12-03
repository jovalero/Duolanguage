'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, History, Loader2, Sparkles, Ticket } from 'lucide-react';
import type { EntitlementCode } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { isEntitlementActive, normalizeCouponCode } from '@/lib/account';
import { accountEs } from '@/i18n/account-es';

export interface CouponEntitlementItem {
  entitlement: EntitlementCode;
  expires_at: string | null;
  source: string;
  created_at: string;
}

export interface CouponRedemptionItem {
  coupon_id: string;
  redeemed_at: string;
}

interface CouponClientProps {
  initialEntitlements: CouponEntitlementItem[];
  initialRedemptions: CouponRedemptionItem[];
}

export function CouponClient({
  initialEntitlements,
  initialRedemptions,
}: CouponClientProps) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeCouponCode(code);
    if (!normalized) {
      setFeedback({ type: 'err', text: accountEs.coupon.invalidGenericError });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    const supabase = createClient();

    try {
      const { data, error } = await supabase.rpc('redeem_coupon', {
        p_code: normalized,
      });

      if (error || !data || typeof data !== 'object') {
        setFeedback({ type: 'err', text: accountEs.coupon.invalidGenericError });
        return;
      }

      const res = data as {
        ok?: boolean;
        reason?: string;
        entitlement?: EntitlementCode;
      };

      if (!res.ok) {
        if (res.reason === 'too_many_attempts') {
          setFeedback({
            type: 'err',
            text: accountEs.coupon.tooManyAttemptsError,
          });
        } else {
          // Intentionally neutral: never reveals expired, exhausted, unknown, or already redeemed
          setFeedback({
            type: 'err',
            text: accountEs.coupon.invalidGenericError,
          });
        }
        return;
      }

      const entLabel =
        (res.entitlement && accountEs.coupon.entitlementLabels[res.entitlement]) ??
        res.entitlement ??
        '';
      setCode('');
      setFeedback({
        type: 'ok',
        text: accountEs.coupon.successMessage(entLabel),
      });
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {accountEs.coupon.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {accountEs.coupon.subtitle}
        </p>
      </header>

      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="coupon-code-input"
              className="block text-xs font-bold uppercase tracking-wide text-slate-600"
            >
              {accountEs.coupon.inputLabel}
            </label>
            <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Ticket
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="coupon-code-input"
                  type="text"
                  maxLength={32}
                  autoComplete="off"
                  spellCheck={false}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder={accountEs.coupon.inputPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 font-mono text-sm font-bold tracking-wider text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 placeholder:normal-case focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                {submitting ? (
                  <>
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    <span>{accountEs.coupon.submitting}</span>
                  </>
                ) : (
                  <span>{accountEs.coupon.submitButton}</span>
                )}
              </button>
            </div>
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
        </form>
      </section>

      {/* Active/Expired Entitlements */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2">
          <Sparkles aria-hidden="true" className="h-5 w-5 text-emerald-700" />
          <h2 className="text-base font-extrabold text-slate-900">
            {accountEs.coupon.entitlementsTitle}
          </h2>
        </div>

        {initialEntitlements.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            {accountEs.coupon.noEntitlements}
          </p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {initialEntitlements.map((item) => {
              const active = isEntitlementActive(item.expires_at);
              const label =
                accountEs.coupon.entitlementLabels[item.entitlement] ??
                item.entitlement;
              const dateText = item.expires_at
                ? new Date(item.expires_at).toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : null;

              return (
                <li
                  key={item.entitlement}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 px-4 py-3"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2
                      aria-hidden="true"
                      className={`h-5 w-5 shrink-0 ${
                        active ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">{label}</p>
                      <p className="text-xs text-slate-500">
                        {dateText
                          ? accountEs.coupon.expiresOn(dateText)
                          : accountEs.coupon.noExpiration}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {active
                      ? accountEs.coupon.activeBadge
                      : accountEs.coupon.expiredBadge}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Redemption History */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2">
          <History aria-hidden="true" className="h-5 w-5 text-slate-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            {accountEs.coupon.historyTitle}
          </h2>
        </div>

        {initialRedemptions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            {accountEs.coupon.noHistory}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {initialRedemptions.map((r) => (
              <li
                key={r.coupon_id}
                className="flex items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span className="font-semibold text-slate-800">
                  {accountEs.coupon.historyEntry}
                </span>
                <span className="text-xs text-slate-500">
                  {new Date(r.redeemed_at).toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
