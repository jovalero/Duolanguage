'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Gift,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  buildReferralShareTargets,
  buildReferralShareUrl,
  normalizeReferralCode,
} from '@/lib/account';
import { accountEs } from '@/i18n/account-es';

interface InviteClientProps {
  referralCode: string;
  invitedCount: number;
}

export function InviteClient({
  referralCode,
  invitedCount,
}: InviteClientProps) {
  const [origin, setOrigin] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const [friendCode, setFriendCode] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  const shareUrl = origin
    ? buildReferralShareUrl(origin, referralCode)
    : `/login?ref=${encodeURIComponent(referralCode)}`;

  const targets = buildReferralShareTargets({
    shareUrl,
    code: referralCode,
    messageText: accountEs.invite.shareMessage,
    emailSubject: accountEs.invite.shareSubject,
  });

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({
          title: accountEs.invite.shareSubject,
          text: `${accountEs.invite.shareMessage} (${referralCode})`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported -> fallback to copy
      }
    }
    await handleCopy(shareUrl, 'link');
  };

  const handleClaimReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeReferralCode(friendCode);
    if (clean.length !== 8) {
      setClaimFeedback({ type: 'err', text: accountEs.invite.claimInvalid });
      return;
    }

    setClaiming(true);
    setClaimFeedback(null);
    const supabase = createClient();

    try {
      const { data, error } = await supabase.rpc('claim_referral', {
        p_code: clean,
      });

      if (error || !data || typeof data !== 'object') {
        setClaimFeedback({ type: 'err', text: accountEs.invite.claimInvalid });
        return;
      }

      const res = data as { ok?: boolean; reason?: string };
      if (!res.ok) {
        if (res.reason === 'too_late') {
          setClaimFeedback({
            type: 'err',
            text: accountEs.invite.claimTooLate,
          });
        } else {
          setClaimFeedback({
            type: 'err',
            text: accountEs.invite.claimInvalid,
          });
        }
        return;
      }

      setFriendCode('');
      setClaimFeedback({ type: 'ok', text: accountEs.invite.claimSuccess });
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">
          {accountEs.invite.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {accountEs.invite.subtitle}
        </p>
      </header>

      {/* Anonymous Count Card */}
      <section className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
              {accountEs.invite.statsLabel}
            </p>
            <p className="mt-1 text-4xl font-extrabold text-slate-900">
              {invitedCount}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-700">
              {accountEs.invite.statsHelper(invitedCount)}
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-xs">
            <Users aria-hidden="true" className="h-6 w-6" />
          </div>
        </div>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-slate-600">
          <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
          <span>{accountEs.invite.privacyBadge}</span>
        </div>
      </section>

      {/* Personal Code & Share Links */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {accountEs.invite.codeLabel}
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="font-mono text-lg font-extrabold tracking-widest text-slate-900">
              {referralCode}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(referralCode, 'code')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              {copiedType === 'code' ? (
                <>
                  <Check className="h-4 w-4 text-emerald-700" />
                  <span className="text-emerald-700">{accountEs.invite.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>{accountEs.invite.copyCode}</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {accountEs.invite.linkLabel}
          </p>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label={accountEs.invite.linkLabel}
              className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700"
            />
            <button
              type="button"
              onClick={() => void handleCopy(shareUrl, 'link')}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span>{accountEs.invite.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>{accountEs.invite.copyLink}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Share Channels: Share, WhatsApp, Telegram, Email */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
          >
            <Share2 className="h-4 w-4" />
            <span>{accountEs.invite.shareNative}</span>
          </button>

          <a
            href={targets.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
          >
            <MessageCircle className="h-4 w-4 text-emerald-700" />
            <span>{accountEs.invite.shareWhatsApp}</span>
          </a>

          <a
            href={targets.telegramHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
          >
            <Send className="h-4 w-4 text-slate-700" />
            <span>{accountEs.invite.shareTelegram}</span>
          </a>

          <a
            href={targets.mailtoHref}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
          >
            <Mail className="h-4 w-4 text-slate-700" />
            <span>{accountEs.invite.shareEmail}</span>
          </a>
        </div>
      </section>

      {/* Claim a Friend's Code */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2">
          <Gift aria-hidden="true" className="h-5 w-5 text-emerald-700" />
          <h2 className="text-base font-extrabold text-slate-900">
            {accountEs.invite.claimTitle}
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {accountEs.invite.claimDescription}
        </p>

        <form onSubmit={handleClaimReferral} className="mt-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              maxLength={8}
              value={friendCode}
              onChange={(e) =>
                setFriendCode(normalizeReferralCode(e.target.value))
              }
              placeholder={accountEs.invite.claimPlaceholder}
              aria-label={accountEs.invite.claimPlaceholder}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm font-bold tracking-widest text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={claiming}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {claiming ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{accountEs.invite.claiming}</span>
                </>
              ) : (
                <span>{accountEs.invite.claimButton}</span>
              )}
            </button>
          </div>

          {claimFeedback ? (
            <p
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                claimFeedback.type === 'ok'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {claimFeedback.text}
            </p>
          ) : null}
        </form>
      </section>
    </div>
  );
}
