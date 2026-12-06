import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { loadNavHeaderData } from '@/lib/nav-server';
import { GrammarClient } from '@/components/GrammarClient';
import { grammarEs } from '@/i18n/grammar-es';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: grammarEs.pageTitle,
};

export default async function GramaticaPage({
  searchParams,
}: {
  searchParams: Promise<{
    nivel?: string;
    filtro?: string;
    orden?: string;
  }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const [claimsRes, navData] = await Promise.all([
    supabase.auth.getClaims(),
    loadNavHeaderData(params.nivel),
  ]);

  const userId =
    typeof claimsRes.data?.claims?.sub === 'string'
      ? claimsRes.data.claims.sub
      : null;

  return (
    <Suspense fallback={null}>
      <GrammarClient
        navData={navData}
        initialLevelParam={params.nivel}
        initialFilterParam={params.filtro}
        initialSortParam={params.orden}
        userId={userId}
      />
    </Suspense>
  );
}
