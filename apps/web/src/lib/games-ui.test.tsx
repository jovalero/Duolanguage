import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GamesHubClient } from '../components/GamesHubClient';
import { SentenceBuilderGame } from '../components/games/SentenceBuilderGame';
import { ListeningChallengeGame } from '../components/games/ListeningChallengeGame';
import { WordMatchGame } from '../components/games/WordMatchGame';
import { RealLifeConversationsGame } from '../components/games/RealLifeConversationsGame';
import { GameResultsView } from '../components/games/GameShell';

describe('Juegos UI components', () => {
  it('renders GamesHubClient with all 4 games, level selector A1-C2, stats, and match history', () => {
    const html = renderToStaticMarkup(
      <GamesHubClient
        profileLevelCode="A2"
        activeLevelCode="B1"
        cloudHistory={[
          {
            id: 'hist-1',
            gameId: 'sentence-builder',
            levelCode: 'B1',
            xpEarned: 145,
            scorePoints: 860,
            correctCount: 7,
            incorrectCount: 1,
            totalRounds: 8,
            accuracyPct: 88,
            durationSeconds: 82,
            playedAt: '2026-12-08T14:00:00.000Z',
          },
        ]}
      />
    );

    assert.match(html, /Sentence Builder/);
    assert.match(html, /Listening Challenge/);
    assert.match(html, /Word Match/);
    assert.match(html, /Real Life Conversations/);
    assert.match(html, /Tu nivel: A2/);
    assert.match(html, /145 XP/);
    assert.match(html, /C2/);
    assert.match(html, /Historial de partidas/);
    assert.doesNotMatch(html, /Próximamente/);
  });

  it('renders SentenceBuilderGame initial exercise with Spanish meaning and selectable words', () => {
    const html = renderToStaticMarkup(
      <SentenceBuilderGame
        levelCode="A1"
        userId={null}
        cloudHistory={[]}
        dbExercises={[]}
      />
    );

    assert.match(html, /Sentence Builder/);
    assert.match(html, /Ordena las palabras para formar una oración correcta/);
    assert.match(html, /Palabras disponibles/);
    assert.match(html, /Comprobar/);
  });

  it('renders ListeningChallengeGame with real normal & slow audio buttons', () => {
    const html = renderToStaticMarkup(
      <ListeningChallengeGame
        levelCode="B1"
        userId={null}
        cloudHistory={[]}
        dbExercises={[]}
      />
    );

    assert.match(html, /Listening Challenge/);
    assert.match(html, /Repetir/);
    assert.match(html, /Lento/);
    assert.match(html, /Comprobar/);
  });

  it('renders WordMatchGame board with stopwatch, score badge, and pair columns', () => {
    const html = renderToStaticMarkup(
      <WordMatchGame
        levelCode="A2"
        userId={null}
        cloudHistory={[]}
        dbExercises={[]}
        dbVocab={[]}
      />
    );

    assert.match(html, /Word Match/);
    assert.match(html, /00:00/);
    assert.match(html, /0 pts/);
    assert.match(html, /Inglés/);
  });

  it('renders RealLifeConversationsGame scenario picker with all 6 situations and active turn view', () => {
    const pickerHtml = renderToStaticMarkup(
      <RealLifeConversationsGame
        levelCode="B2"
        userId={null}
        cloudHistory={[]}
      />
    );

    assert.match(pickerHtml, /Meeting someone/);
    assert.match(pickerHtml, /At the gym/);
    assert.match(pickerHtml, /Ordering food/);
    assert.match(pickerHtml, /Shopping/);
    assert.match(pickerHtml, /Making plans/);
    assert.match(pickerHtml, /Talking with friends/);

    const activeHtml = renderToStaticMarkup(
      <RealLifeConversationsGame
        levelCode="B2"
        userId={null}
        cloudHistory={[]}
        initialScenarioSlug="ordering-food"
      />
    );

    assert.match(activeHtml, /Chloe/);
    assert.match(activeHtml, /Ver traducción/);
    assert.match(activeHtml, /Tu respuesta en inglés/);
  });

  it('renders GameResultsView summary metrics', () => {
    const html = renderToStaticMarkup(
      <GameResultsView
        gameTitle="Sentence Builder"
        levelCode="C1"
        score={{
          xpEarned: 190,
          accuracyPct: 100,
          speedBonusXp: 15,
          comboBonusXp: 15,
          perfectBonusXp: 25,
          scorePoints: 1200,
        }}
        correctCount={8}
        incorrectCount={0}
        durationSeconds={64}
        savedToCloud={true}
        isAuthenticated={true}
        onPlayAgain={() => undefined}
      />
    );

    assert.match(html, /\+190 XP/);
    assert.match(html, /100%/);
    assert.match(html, /Jugar otra partida/);
    assert.match(html, /Volver a Juegos/);
  });
});
