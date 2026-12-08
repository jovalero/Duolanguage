import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidGameId } from '@duolanguage/shared';
import { loadGamesContext } from '@/lib/games-server';
import { juegosEs } from '@/i18n/juegos-es';
import { SentenceBuilderGame } from '@/components/games/SentenceBuilderGame';
import { ListeningChallengeGame } from '@/components/games/ListeningChallengeGame';
import { WordMatchGame } from '@/components/games/WordMatchGame';
import { RealLifeConversationsGame } from '@/components/games/RealLifeConversationsGame';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ gameId: string }>;
}): Promise<Metadata> {
  const { gameId } = await params;
  if (!isValidGameId(gameId)) {
    return { title: juegosEs.pageTitle };
  }
  return {
    title: `${juegosEs.cards[gameId].title} · ${juegosEs.pageTitle} — Duolanguage`,
  };
}

export default async function GamePlayPage({
  params,
  searchParams,
}: {
  params: Promise<{ gameId: string }>;
  searchParams: Promise<{ nivel?: string; escenario?: string }>;
}) {
  const [{ gameId }, query] = await Promise.all([params, searchParams]);

  if (!isValidGameId(gameId)) {
    notFound();
  }

  const ctx = await loadGamesContext(query?.nivel);

  if (gameId === 'sentence-builder') {
    return (
      <SentenceBuilderGame
        levelCode={ctx.activeLevelCode}
        userId={ctx.userId}
        cloudHistory={ctx.cloudHistory}
        dbExercises={ctx.dbExercises}
      />
    );
  }

  if (gameId === 'listening-challenge') {
    return (
      <ListeningChallengeGame
        levelCode={ctx.activeLevelCode}
        userId={ctx.userId}
        cloudHistory={ctx.cloudHistory}
        dbExercises={ctx.dbExercises}
      />
    );
  }

  if (gameId === 'word-match') {
    return (
      <WordMatchGame
        levelCode={ctx.activeLevelCode}
        userId={ctx.userId}
        cloudHistory={ctx.cloudHistory}
        dbExercises={ctx.dbExercises}
        dbVocab={ctx.dbVocab}
      />
    );
  }

  return (
    <RealLifeConversationsGame
      levelCode={ctx.activeLevelCode}
      userId={ctx.userId}
      cloudHistory={ctx.cloudHistory}
      initialScenarioSlug={query?.escenario ?? null}
    />
  );
}
