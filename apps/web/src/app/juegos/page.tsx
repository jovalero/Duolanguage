import type { Metadata } from 'next';
import { AppNavigation } from '@/components/AppNavigation';
import { GamesHubClient } from '@/components/GamesHubClient';
import { loadGamesContext } from '@/lib/games-server';
import { juegosEs } from '@/i18n/juegos-es';

export const metadata: Metadata = {
  title: `${juegosEs.pageTitle} — Duolanguage`,
};

export const dynamic = 'force-dynamic';

export default async function JuegosPage({
  searchParams,
}: {
  searchParams: Promise<{ nivel?: string }>;
}) {
  const resolvedParams = await searchParams;
  const ctx = await loadGamesContext(resolvedParams?.nivel);

  return (
    <div className="min-h-dvh bg-slate-50">
      <AppNavigation {...ctx.navData} />
      <GamesHubClient
        profileLevelCode={ctx.profileLevelCode}
        activeLevelCode={ctx.activeLevelCode}
        cloudHistory={ctx.cloudHistory}
      />
    </div>
  );
}
