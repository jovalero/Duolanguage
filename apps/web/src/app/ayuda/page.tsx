import React from 'react';
import type { Metadata } from 'next';
import type { SupportCategory, SupportStatus } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { AppNavigation } from '@/components/AppNavigation';
import {
  HelpClient,
  type HelpSupportMessageItem,
} from '@/components/HelpClient';
import { accountEs } from '@/i18n/account-es';

export const metadata: Metadata = {
  title: accountEs.help.title,
};

export default async function AyudaPage() {
  const [navData, supabase] = await Promise.all([
    loadNavHeaderData(),
    createClient(),
  ]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const messagesRes = user
    ? await supabase
        .from('support_messages')
        .select('id, category, message, status, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10)
    : { data: [] };

  const initialMessages: HelpSupportMessageItem[] = (messagesRes.data ?? []).map(
    (m) => ({
      id: m.id,
      category: m.category as SupportCategory,
      message: m.message,
      status: m.status as SupportStatus,
      created_at: m.created_at,
    })
  );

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

      <main className="mx-auto max-w-3xl px-4 pt-6 pb-28 md:pb-14">
        <HelpClient
          userId={user?.id ?? null}
          userEmail={user?.email ?? navData.userEmail}
          initialMessages={initialMessages}
        />
      </main>
    </div>
  );
}
