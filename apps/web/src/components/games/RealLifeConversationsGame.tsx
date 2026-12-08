'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Coffee,
  Dumbbell,
  Languages,
  MessageCircle,
  MessageSquare,
  Send,
  ShoppingBag,
  Users,
  Utensils,
  Volume2,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  CONVERSATION_SCENARIOS,
  computeGameSessionScore,
  evaluateConversationTurn,
  getConversationScenarioBySlug,
  getConversationTurnsForLevel,
  type ComputedGameScore,
  type ConversationScenario,
  type ConversationScenarioSlug,
  type ConversationTurnRound,
  type GameHistoryEntry,
  type GameLevelCode,
} from '@duolanguage/shared';
import { playEnglishAudio, stopAudio, warmUpSpeechVoices } from '@/lib/audio';
import {
  clearActiveGameCheckpoint,
  persistCompletedGameSession,
  readActiveGameCheckpoint,
  saveActiveGameCheckpoint,
} from '@/lib/games-storage';
import { RichText } from '@/components/RichText';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { juegosEs } from '@/i18n/juegos-es';
import { GameResultsView, GameTopHud } from './GameShell';

const SCENARIO_ICONS: Record<ConversationScenarioSlug, LucideIcon> = {
  'meeting-someone': Users,
  'at-the-gym': Dumbbell,
  'ordering-food': Utensils,
  shopping: ShoppingBag,
  'making-plans': Calendar,
  'talking-with-friends': Coffee,
};

interface CompletedChatMessage {
  turnId: string;
  speakerName: string;
  npcLineEn: string;
  npcLineEs: string;
  userReplyEn: string;
  isCorrect: boolean;
  npcFollowUpEn: string;
  npcFollowUpEs: string;
}

export interface RealLifeConversationsGameProps {
  levelCode: GameLevelCode;
  userId: string | null;
  cloudHistory: ReadonlyArray<GameHistoryEntry>;
  initialScenarioSlug?: string | null;
}

export function RealLifeConversationsGame({
  levelCode,
  userId,
  cloudHistory,
  initialScenarioSlug = null,
}: RealLifeConversationsGameProps) {
  const [activeScenario, setActiveScenario] =
    useState<ConversationScenario | null>(() => {
      if (!initialScenarioSlug) return null;
      return getConversationScenarioBySlug(initialScenarioSlug);
    });

  const [turns, setTurns] = useState<ConversationTurnRound[]>(() =>
    activeScenario ? getConversationTurnsForLevel(activeScenario, levelCode) : []
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedChat, setCompletedChat] = useState<CompletedChatMessage[]>(
    []
  );

  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [writtenReply, setWrittenReply] = useState('');
  const [visibleTranslations, setVisibleTranslations] = useState<Set<string>>(
    () => new Set()
  );

  const [turnEvaluation, setTurnEvaluation] = useState<{
    isCorrect: boolean;
    userReplyEn: string;
    feedbackEs: string;
    modelAnswerEn: string;
    npcFollowUpEn: string;
    npcFollowUpEs: string;
  } | null>(null);

  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [currentCombo, setCurrentCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resumedNotice, setResumedNotice] = useState(false);

  const [finishedScore, setFinishedScore] =
    useState<ComputedGameScore | null>(null);
  const [savedToCloud, setSavedToCloud] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    warmUpSpeechVoices();
    return () => {
      stopAudio();
    };
  }, []);

  const startScenario = useCallback(
    (scenario: ConversationScenario) => {
      stopAudio();
      const saved = readActiveGameCheckpoint<ConversationTurnRound>(
        'real-life-conversations',
        levelCode,
        scenario.slug
      );

      const levelTurns = getConversationTurnsForLevel(scenario, levelCode);
      setActiveScenario(scenario);

      if (saved && saved.rounds.length > 0) {
        setTurns(saved.rounds);
        setCurrentIndex(saved.currentIndex);
        setCorrectCount(saved.correctCount);
        setIncorrectCount(saved.incorrectCount);
        setCurrentCombo(saved.currentCombo);
        setMaxCombo(saved.maxCombo);
        setElapsedSeconds(saved.elapsedSeconds);
        setResumedNotice(true);
      } else {
        setTurns(levelTurns);
        setCurrentIndex(0);
        setCorrectCount(0);
        setIncorrectCount(0);
        setCurrentCombo(0);
        setMaxCombo(0);
        setElapsedSeconds(0);
        setResumedNotice(false);
      }

      setCompletedChat([]);
      setSelectedChoiceId(null);
      setWrittenReply('');
      setTurnEvaluation(null);
      setFinishedScore(null);
    },
    [levelCode]
  );

  // Cronómetro mientras hay escenario activo
  useEffect(() => {
    if (!activeScenario || finishedScore) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeScenario, finishedScore]);

  // Guardar checkpoint por escenario
  useEffect(() => {
    if (!activeScenario || finishedScore || turns.length === 0) return;
    saveActiveGameCheckpoint({
      version: 1,
      gameId: 'real-life-conversations',
      levelCode,
      scenarioSlug: activeScenario.slug,
      rounds: turns,
      currentIndex,
      correctCount,
      incorrectCount,
      currentCombo,
      maxCombo,
      elapsedSeconds,
      updatedAt: new Date().toISOString(),
    });
  }, [
    activeScenario,
    levelCode,
    turns,
    currentIndex,
    correctCount,
    incorrectCount,
    currentCombo,
    maxCombo,
    elapsedSeconds,
    finishedScore,
  ]);

  const currentTurn = turns[currentIndex];

  // Escuchar automáticamente la intervención del personaje y desplazar vista
  useEffect(() => {
    if (!activeScenario || !currentTurn || finishedScore) return;
    const timer = window.setTimeout(() => {
      playEnglishAudio({ text: currentTurn.npcLineEn });
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [activeScenario, currentIndex, currentTurn, finishedScore]);

  const liveScore = useMemo(
    () =>
      computeGameSessionScore({
        gameId: 'real-life-conversations',
        levelCode,
        correctCount,
        incorrectCount,
        totalRounds: Math.max(1, correctCount + incorrectCount),
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo,
      }),
    [levelCode, correctCount, incorrectCount, elapsedSeconds, maxCombo]
  );

  const toggleTranslation = (key: string) => {
    setVisibleTranslations((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const canSubmitTurn =
    currentTurn?.mode === 'choice'
      ? Boolean(selectedChoiceId)
      : writtenReply.trim().length > 0;

  const handleEvaluateTurn = () => {
    if (!currentTurn || turnEvaluation || !canSubmitTurn) return;

    const evaluated = evaluateConversationTurn({
      turn: currentTurn,
      selectedChoiceId,
      writtenText: writtenReply,
    });

    const userText =
      currentTurn.mode === 'choice'
        ? (currentTurn.choices.find((c) => c.id === selectedChoiceId)?.textEn ??
          evaluated.modelAnswerEn)
        : writtenReply.trim();

    setTurnEvaluation({
      ...evaluated,
      userReplyEn: userText,
    });
    setResumedNotice(false);

    if (evaluated.isCorrect) {
      const nextCombo = currentCombo + 1;
      setCorrectCount((c) => c + 1);
      setCurrentCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
    } else {
      setIncorrectCount((w) => w + 1);
      setCurrentCombo(0);
    }

    // Reproducir la continuación contextual del personaje
    playEnglishAudio({ text: evaluated.npcFollowUpEn });
  };

  const handleFinishConversation = useCallback(
    async (finalCorrect: number, finalIncorrect: number, finalMaxCombo: number) => {
      if (!activeScenario) return;
      const finalScore = computeGameSessionScore({
        gameId: 'real-life-conversations',
        levelCode,
        correctCount: finalCorrect,
        incorrectCount: finalIncorrect,
        totalRounds: turns.length,
        durationSeconds: Math.max(1, elapsedSeconds),
        maxCombo: finalMaxCombo,
      });

      clearActiveGameCheckpoint(
        'real-life-conversations',
        levelCode,
        activeScenario.slug
      );
      setFinishedScore(finalScore);

      const entry: GameHistoryEntry = {
        id: `rlc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        gameId: 'real-life-conversations',
        levelCode,
        scenarioId: activeScenario.slug,
        xpEarned: finalScore.xpEarned,
        scorePoints: finalScore.scorePoints,
        correctCount: finalCorrect,
        incorrectCount: finalIncorrect,
        totalRounds: turns.length,
        accuracyPct: finalScore.accuracyPct,
        durationSeconds: Math.max(1, elapsedSeconds),
        playedAt: new Date().toISOString(),
      };

      const persisted = await persistCompletedGameSession({
        userId,
        entry,
        cloudHistory,
      });
      setSavedToCloud(persisted.savedToCloud);
    },
    [activeScenario, levelCode, turns.length, elapsedSeconds, userId, cloudHistory]
  );

  const handleContinueConversation = () => {
    if (!currentTurn || !turnEvaluation) return;
    stopAudio();

    setCompletedChat((prev) => [
      ...prev,
      {
        turnId: currentTurn.id,
        speakerName: currentTurn.speakerName,
        npcLineEn: currentTurn.npcLineEn,
        npcLineEs: currentTurn.npcLineEs,
        userReplyEn: turnEvaluation.userReplyEn,
        isCorrect: turnEvaluation.isCorrect,
        npcFollowUpEn: turnEvaluation.npcFollowUpEn,
        npcFollowUpEs: turnEvaluation.npcFollowUpEs,
      },
    ]);

    if (currentIndex + 1 >= turns.length) {
      void handleFinishConversation(correctCount, incorrectCount, maxCombo);
      return;
    }

    setCurrentIndex((idx) => idx + 1);
    setSelectedChoiceId(null);
    setWrittenReply('');
    setTurnEvaluation(null);
  };

  // 1. Pantalla de selección de las 6 situaciones reales
  if (!activeScenario) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2.5">
              <Link
                href={`/juegos?nivel=${levelCode}`}
                aria-label={juegosEs.hud.exitAria}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800">
                    {levelCode}
                  </span>
                  <span className="text-base font-extrabold text-slate-900">
                    {juegosEs.cards['real-life-conversations'].title}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-500">
                  6 escenarios cotidianos interactivos
                </p>
              </div>
            </div>
            <ThemeToggleButton />
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 py-7 sm:px-6 sm:py-10">
          <div className="mb-6">
            <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">
              {juegosEs.conversations.chooseScenarioHeading}
            </h1>
            <p className="mt-1.5 text-sm font-medium text-slate-600 sm:text-base">
              {juegosEs.conversations.chooseScenarioSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {CONVERSATION_SCENARIOS.map((scenario) => {
              const Icon = SCENARIO_ICONS[scenario.slug] ?? MessageCircle;
              return (
                <article
                  key={scenario.slug}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-500/60 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                        <Icon aria-hidden="true" className="h-6 w-6" />
                      </div>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-600">
                        {scenario.characterName} · {scenario.characterRoleEs}
                      </span>
                    </div>

                    <h2 className="mt-4 text-lg font-extrabold text-slate-900">
                      {scenario.titleEn}{' '}
                      <span className="text-sm font-bold text-emerald-700">
                        ({scenario.titleEs})
                      </span>
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {scenario.contextEs}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => startScenario(scenario)}
                    className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                  >
                    <MessageSquare aria-hidden="true" className="h-4 w-4" />
                    <span>{juegosEs.conversations.startScenarioCta}</span>
                  </button>
                </article>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  // 2. Pantalla de resultados al terminar los turnos de la situación
  if (finishedScore) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <GameResultsView
          gameTitle={`${activeScenario.titleEn} (${activeScenario.titleEs})`}
          levelCode={levelCode}
          score={finishedScore}
          correctCount={correctCount}
          incorrectCount={incorrectCount}
          durationSeconds={elapsedSeconds}
          savedToCloud={savedToCloud}
          isAuthenticated={Boolean(userId)}
          lobbyHref={`/juegos?nivel=${levelCode}`}
          onPlayAgain={() => setActiveScenario(null)}
        />
      </div>
    );
  }

  if (!currentTurn) {
    return null;
  }

  const activeTranslationShown = visibleTranslations.has(currentTurn.id);

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <GameTopHud
        gameTitle={`${activeScenario.titleEn} · ${activeScenario.titleEs}`}
        levelCode={levelCode}
        currentRound={currentIndex + 1}
        totalRounds={turns.length}
        liveXp={correctCount > 0 ? liveScore.xpEarned : 0}
        correctCount={correctCount}
        incorrectCount={incorrectCount}
        elapsedSeconds={elapsedSeconds}
        showStopwatch
        resumedFromCheckpoint={resumedNotice}
        exitHref={`/juegos?nivel=${levelCode}`}
        onRestart={() => {
          clearActiveGameCheckpoint(
            'real-life-conversations',
            levelCode,
            activeScenario.slug
          );
          setActiveScenario(null);
        }}
      />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Tarjeta de contexto de la situación */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs">
          <div className="min-w-0 flex-1">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              {juegosEs.conversations.contextLabel}
            </span>
            <p className="mt-0.5 text-sm font-medium text-slate-700">
              {activeScenario.contextEs}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveScenario(null)}
            className="min-h-11 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            {juegosEs.conversations.changeScenarioButton}
          </button>
        </div>

        {/* Hilo de conversación previo */}
        {completedChat.length > 0 ? (
          <div className="mb-5 space-y-3">
            {completedChat.map((msg) => (
              <div
                key={`hist-${msg.turnId}`}
                className="space-y-2 rounded-2xl border border-slate-200 bg-white/80 p-4 opacity-85"
              >
                <p className="text-xs font-bold text-slate-500">
                  {msg.speakerName}:{' '}
                  <span className="font-semibold text-slate-800">
                    “{msg.npcLineEn}”
                  </span>
                </p>
                <p className="text-xs font-bold text-emerald-700">
                  Tú ({msg.isCorrect ? '✓ Natural' : '✗ Revisada'}):{' '}
                  <span className="font-semibold text-slate-900">
                    “{msg.userReplyEn}”
                  </span>
                </p>
                <p className="text-xs font-medium text-slate-600 italic">
                  {msg.speakerName}: “{msg.npcFollowUpEn}”
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {/* Turno activo */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          {/* Mensaje del personaje */}
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-base font-extrabold text-emerald-800">
              {currentTurn.speakerName.slice(0, 1)}
            </div>

            <div className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700">
                  {currentTurn.speakerName} ·{' '}
                  <span className="font-medium text-slate-500">
                    {currentTurn.speakerRoleEs}
                  </span>
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      playEnglishAudio({ text: currentTurn.npcLineEn })
                    }
                    aria-label="Escuchar al personaje"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
                  >
                    <Volume2
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                    <span>Audio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTranslation(currentTurn.id)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
                  >
                    <Languages
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                    <span>
                      {activeTranslationShown
                        ? juegosEs.conversations.hideTranslation
                        : juegosEs.conversations.showTranslation}
                    </span>
                  </button>
                </div>
              </div>

              <p className="mt-2 text-base font-extrabold text-slate-900 sm:text-lg">
                “{currentTurn.npcLineEn}”
              </p>

              {activeTranslationShown ? (
                <p className="mt-1.5 border-t border-slate-200 pt-1.5 text-sm font-medium text-slate-600">
                  {currentTurn.npcLineEs}
                </p>
              ) : null}
            </div>
          </div>

          {/* Instrucción y respuesta del usuario */}
          <div className="mt-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                {juegosEs.conversations.yourResponseHeading}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {currentTurn.mode === 'choice'
                  ? 'Elige una respuesta'
                  : 'Escribe tu respuesta'}
              </span>
            </div>

            <p className="mt-1 text-sm font-bold text-slate-800 sm:text-base">
              {currentTurn.promptHintEs}
            </p>

            {currentTurn.mode === 'choice' ? (
              <div className="mt-3.5 space-y-2.5" role="radiogroup">
                {currentTurn.choices.map((choice) => {
                  const isSelected = selectedChoiceId === choice.id;
                  let cls =
                    'border-slate-200 bg-white text-slate-900 hover:border-emerald-500 hover:bg-emerald-50/40';
                  if (turnEvaluation) {
                    if (choice.isCorrect) {
                      cls =
                        'border-emerald-500 bg-emerald-50 text-emerald-900';
                    } else if (isSelected && !turnEvaluation.isCorrect) {
                      cls = 'border-rose-400 bg-rose-50 text-rose-900';
                    } else {
                      cls = 'border-slate-200 bg-slate-50 text-slate-500';
                    }
                  } else if (isSelected) {
                    cls =
                      'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/20';
                  }

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={Boolean(turnEvaluation)}
                      onClick={() => setSelectedChoiceId(choice.id)}
                      className={`flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:text-base ${cls}`}
                    >
                      <span>“{choice.textEn}”</span>
                      {isSelected ? (
                        <Check
                          aria-hidden="true"
                          className="h-5 w-5 shrink-0 text-emerald-600"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <form
                className="mt-3.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (turnEvaluation) {
                    handleContinueConversation();
                  } else {
                    handleEvaluateTurn();
                  }
                }}
              >
                <input
                  type="text"
                  value={writtenReply}
                  disabled={Boolean(turnEvaluation)}
                  onChange={(e) => setWrittenReply(e.target.value)}
                  placeholder={juegosEs.conversations.writeInputPlaceholder}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="min-h-13 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:opacity-75"
                />
              </form>
            )}
          </div>

          {/* Enviar respuesta o Evaluación gramatical + continuación del diálogo */}
          {!turnEvaluation ? (
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                disabled={!canSubmitTurn}
                onClick={handleEvaluateTurn}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
              >
                <Send aria-hidden="true" className="h-4 w-4" />
                <span>{juegosEs.feedback.checkButton}</span>
              </button>
            </div>
          ) : (
            <section
              role="status"
              aria-live="polite"
              className={`mt-6 space-y-3 rounded-2xl border p-4 sm:p-5 ${
                turnEvaluation.isCorrect
                  ? 'border-emerald-200 bg-emerald-50'
                  : 'border-rose-200 bg-rose-50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {turnEvaluation.isCorrect ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-emerald-600"
                  />
                ) : (
                  <XCircle
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 text-rose-600"
                  />
                )}
                <h3
                  className={`text-base font-extrabold ${
                    turnEvaluation.isCorrect
                      ? 'text-emerald-900'
                      : 'text-rose-900'
                  }`}
                >
                  {turnEvaluation.isCorrect
                    ? '¡Respuesta natural y gramaticalmente correcta!'
                    : 'Revisemos la expresión más natural'}
                </h3>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 text-sm">
                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Respuesta recomendada:
                  </span>
                  <p className="mt-0.5 font-extrabold text-slate-900">
                    “{turnEvaluation.modelAnswerEn}”
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-2 text-slate-700">
                  <RichText markdown={turnEvaluation.feedbackEs} />
                </div>
              </div>

              {/* Continuación dinámica de la conversación según la respuesta */}
              <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-800">
                    {currentTurn.speakerName} continúa la conversación:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      playEnglishAudio({ text: turnEvaluation.npcFollowUpEn })
                    }
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <Volume2
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                    <span>Escuchar</span>
                  </button>
                </div>
                <p className="mt-1 text-sm font-extrabold text-slate-900 sm:text-base">
                  “{turnEvaluation.npcFollowUpEn}”
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {turnEvaluation.npcFollowUpEs}
                </p>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleContinueConversation}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:w-auto"
                >
                  <span>
                    {currentIndex + 1 >= turns.length
                      ? juegosEs.feedback.finishButton
                      : 'Continuar diálogo'}
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </section>
          )}
          <div ref={chatEndRef} />
        </div>
      </main>
    </div>
  );
}
