import React from 'react';
import type { Metadata } from 'next';
import type { EntitlementCode } from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { AppNavigation } from '@/components/AppNavigation';
import { AccountGateCard } from '@/components/AccountGateCard';
import {
  CouponClient,
  type CouponEntitlementItem,
  type CouponRedemptionItem,
} from '@/components/CouponClient';
import { accountEs } from '@/i18n/account-es';

export const metadata: Metadata = {
  title: accountEs.coupon.title,
};

export default async function CuponPage() {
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
          <AccountGateCard title={accountEs.coupon.title} />
        </main>
      </div>
    );
  }

  const [entitlementsRes, redemptionsRes] = await Promise.all([
    supabase
      .from('user_entitlements')
      .select('entitlement, expires_at, source, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('coupon_redemptions')
      .select('coupon_id, redeemed_at')
      .eq('user_id', user.id)
      .order('redeemed_at', { ascending: false }),
  ]);

  const entitlements: CouponEntitlementItem[] = (entitlementsRes.data ?? []).map(
    (row) => ({
      entitlement: row.entitlement as EntitlementCode,
      expires_at: row.expires_at,
      source: row.source,
      created_at: row.created_at,
    })
  );

  const redemptions: CouponRedemptionItem[] = (redemptionsRes.data ?? []).map(
    (row) => ({
      coupon_id: row.coupon_id,
      redeemed_at: row.redeemed_at,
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
        timeZone={navData.timeZone}
      />
      <main className="mx-auto max-w-2xl px-4 pt-6 pb-28 md:pb-14">
        <CouponClient
          initialEntitlements={entitlements}
          initialRedemptions={redemptions}
        />
      </main>
    </div>
  );
}
