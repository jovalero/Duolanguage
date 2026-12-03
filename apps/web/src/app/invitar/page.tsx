import React from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { AppNavigation } from '@/components/AppNavigation';
import { AccountGateCard } from '@/components/AccountGateCard';
import { InviteClient } from '@/components/InviteClient';
import { accountEs } from '@/i18n/account-es';

export const metadata: Metadata = {
  title: accountEs.invite.title,
};

export default async function InvitarPage() {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !navData.userEmail) {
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
        <main className="mx-auto max-w-2xl px-4 pt-8 pb-28 md:pb-14">
          <AccountGateCard title={accountEs.invite.title} />
        </main>
      </div>
    );
  }

  const [codeRes, statsRes] = await Promise.all([
    supabase.rpc('get_or_create_referral_code'),
    supabase.rpc('get_referral_stats'),
  ]);

  const referralCode = typeof codeRes.data === 'string' ? codeRes.data : '';
  const invitedCount = typeof statsRes.data === 'number' ? statsRes.data : 0;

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
        timeZone={navData.timeZone}
      />
      <main className="mx-auto max-w-2xl px-4 pt-6 pb-28 md:pb-14">
        <InviteClient
          referralCode={referralCode}
          invitedCount={invitedCount}
        />
      </main>
    </div>
  );
}
