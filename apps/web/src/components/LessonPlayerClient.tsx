'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Lightbulb,
  RotateCcw,
  Turtle,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  checkAnswer,
  normalizeAnswer,
  normalizeMatchPair,
  type DictationContent,
  type ErrorCorrectionContent,
  type ExerciseType,
  type FillBlankContent,
  type ListenChooseContent,
  type MatchPairsContent,
  type ReadingComprehensionContent,
  type RephraseContent,
  type TranslateWriteContent,
  type WordOrderContent,
  type WritingPromptContent,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { playEnglishAudio, stopAudio } from '@/lib/audio';
import { recordGuestLessonCompletion } from '@/lib/guest-progress';
import { computeNextStreak, getLocalIsoDate } from '@/lib/streak';
import { RichText } from './RichText';

export interface PlayableExercise {
  id: string;
  position: number;
  type: ExerciseType;
  prompt: string;
  content: Record<string, unknown>;
  answer: string | null;
  accepted_answers: string[];
  explanation_md: string;
}

interface LessonPlayerProps {
  levelCode?: string;
  lesson: {
    id: string;
    slug: string;
    title: string;
    intro_md: string;
    is_level_exam: boolean;
    unitPosition: number;
    lessonPosition: number;
  };
  passingScore: number;
  exercises: PlayableExercise[];
  nextLesson: {
    id: string;
    slug: string;
    title: string;
  } | null;
  userContext: {
    userId: string;
    streakCount: number;
    longestStreak: number;
    lastActivityDate: string | null;
    timezone: string;
  } | null;
}

interface WordToken {
  idx: number;
  word: string;
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function LessonPlayerClient({
  levelCode = 'A1',
  lesson,
  passingScore,
  exercises,
  nextLesson,
  userContext,
}: LessonPlayerProps) {
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [status, setStatus] = useState<'answering' | 'correct' | 'wrong'>(
    'answering'
  );
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newStreak, setNewStreak] = useState<number | null>(null);

  // Per-exercise input states
  const [textInput, setTextInput] = useState('');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedTokens, setSelectedTokens] = useState<WordToken[]>([]);
  const [readingAnswers, setReadingAnswers] = useState<Record<number, string>>(
    {}
  );

  // Match-pairs states
  const [matchedEn, setMatchedEn] = useState<Set<string>>(new Set());
  const [pickedEn, setPickedEn] = useState<string | null>(null);
  const [pickedEs, setPickedEs] = useState<string | null>(null);
  const [mismatchPair, setMismatchPair] = useState<{
    en: string;
    es: string;
  } | null>(null);
  const [pairMistakes, setPairMistakes] = useState(0);

  const currentExercise = exercises[currentIndex];
  const totalExercises = exercises.length;

  // Reset per-exercise state whenever currentIndex changes
  useEffect(() => {
    setTextInput('');
    setSelectedOption(null);
    setSelectedTokens([]);
    setReadingAnswers({});
    setMatchedEn(new Set());
    setPickedEn(null);
    setPickedEs(null);
    setMismatchPair(null);
    setPairMistakes(0);
    setStatus('answering');

    return () => {
      stopAudio();
    };
  }, [currentIndex]);

  // Auto-play audio on listen_choose and dictation after the user has started interacting
  useEffect(() => {
    if (!currentExercise || currentIndex === 0) return;
    if (
      currentExercise.type === 'listen_choose' ||
      currentExercise.type === 'dictation'
    ) {
      const c = currentExercise.content as unknown as
        | ListenChooseContent
        | DictationContent;
      if (c.audio_text) {
        const timer = window.setTimeout(() => {
          playEnglishAudio({
            text: c.audio_text,
            audioAssetId: c.audio_asset_id,
          });
        }, 220);
        return () => window.clearTimeout(timer);
      }
    }
  }, [currentExercise, currentIndex]);

  // Shuffled word bank for word_order
  const wordBankTokens = useMemo<WordToken[]>(() => {
    if (!currentExercise || currentExercise.type !== 'word_order') return [];
    const c = currentExercise.content as unknown as WordOrderContent;
    const rawTokens = (c.words ?? []).map((word, idx) => ({ idx, word }));
    const shuffled = deterministicShuffle(rawTokens, currentExercise.id);
    // Ensure shuffled order isn't accidentally identical to the answer
    if (
      shuffled.length > 1 &&
      currentExercise.answer &&
      shuffled.map((t) => t.word).join(' ').toLowerCase() ===
        currentExercise.answer.toLowerCase()
    ) {
      return [...shuffled.slice(1), shuffled[0]!];
    }
    return shuffled;
  }, [currentExercise]);

  // Shuffled columns for match_pairs
  const matchColumns = useMemo(() => {
    if (!currentExercise || currentExercise.type !== 'match_pairs') {
      return { enList: [], esList: [], mapEnToEs: new Map<string, string>() };
    }
    const c = currentExercise.content as unknown as MatchPairsContent;
    const rawPairs = c.pairs ?? [];
    const pairs = rawPairs
      .map((p) => normalizeMatchPair(p))
      .filter((p): p is { en: string; es: string } => p !== null);
    const mapEnToEs = new Map<string, string>();
    for (const p of pairs) {
      mapEnToEs.set(p.en, p.es);
    }
    return {
      enList: deterministicShuffle(
        pairs.map((p) => p.en),
        `${currentExercise.id}-en`
      ),
      esList: deterministicShuffle(
        pairs.map((p) => p.es),
        `${currentExercise.id}-es`
      ),
      mapEnToEs,
    };
  }, [currentExercise]);

  // Handle pair matching click logic
  const tryMatchPair = useCallback(
    (enVal: string, esVal: string) => {
      const expectedEs = matchColumns.mapEnToEs.get(enVal);
      if (expectedEs === esVal) {
        const nextSet = new Set(matchedEn);
        nextSet.add(enVal);
        setMatchedEn(nextSet);
        setPickedEn(null);
        setPickedEs(null);

        if (nextSet.size === matchColumns.enList.length) {
          const cleanRun = pairMistakes <= 1;
          if (cleanRun) {
            setCorrectCount((prev) => prev + 1);
            setStatus('correct');
          } else {
            setStatus('wrong');
          }
          if (userContext) {
            const supabase = createClient();
            void supabase.rpc('register_attempt', {
              p_exercise_id: currentExercise.id,
              p_answer: `pairs_mistakes:${pairMistakes}`,
              p_is_correct: cleanRun,
            });
          }
        }
      } else {
        setPairMistakes((m) => m + 1);
        setMismatchPair({ en: enVal, es: esVal });
        window.setTimeout(() => {
          setMismatchPair(null);
          setPickedEn(null);
          setPickedEs(null);
        }, 500);
      }
    },
    [matchColumns, matchedEn, pairMistakes]
  );

  const canCheck = useMemo(() => {
    if (!currentExercise || status !== 'answering') return false;
    switch (currentExercise.type) {
      case 'translate_write':
      case 'dictation':
        return textInput.trim().length > 0;
      case 'fill_blank': {
        const c = currentExercise.content as unknown as FillBlankContent;
        return Array.isArray(c.options) && c.options.length > 0
          ? Boolean(selectedOption)
          : textInput.trim().length > 0;
      }
      case 'listen_choose':
        return Boolean(selectedOption);
      case 'word_order':
        return selectedTokens.length > 0;
      case 'match_pairs':
        return false; // Auto-completes when all pairs are matched
      case 'reading_comprehension': {
        const c =
          currentExercise.content as unknown as ReadingComprehensionContent;
        const qs = c.questions ?? [];
        return (
          qs.length > 0 &&
          qs.every((_, idx) => Boolean(readingAnswers[idx]?.trim()))
        );
      }
      case 'error_correction':
      case 'rephrase':
        return textInput.trim().length > 0;
      case 'writing_prompt': {
        const c = currentExercise.content as unknown as WritingPromptContent;
        const wordCount = textInput.trim().split(/\s+/).filter(Boolean).length;
        return wordCount >= Math.max(10, Math.floor((c.min_words || 40) * 0.6));
      }
      default:
        return textInput.trim().length > 0;
    }
  }, [
    currentExercise,
    status,
    textInput,
    selectedOption,
    selectedTokens,
    readingAnswers,
  ]);

  const recordExerciseAttempt = useCallback(
    (exerciseId: string, givenAnswer: string, isCorrect: boolean) => {
      if (!userContext) return;
      const supabase = createClient();
      void supabase.rpc('register_attempt', {
        p_exercise_id: exerciseId,
        p_answer: givenAnswer,
        p_is_correct: isCorrect,
      });
    },
    [userContext]
  );

  const handleCheck = () => {
    if (!currentExercise || status !== 'answering') return;

    if (currentExercise.type === 'reading_comprehension') {
      const c =
        currentExercise.content as unknown as ReadingComprehensionContent;
      const allOk = (c.questions ?? []).every(
        (q, idx) =>
          normalizeAnswer(readingAnswers[idx] ?? '') ===
          normalizeAnswer(q.answer)
      );
      if (allOk) {
        setCorrectCount((prev) => prev + 1);
        setStatus('correct');
      } else {
        setStatus('wrong');
      }
      recordExerciseAttempt(
        currentExercise.id,
        JSON.stringify(readingAnswers),
        allOk
      );
      return;
    }

    if (currentExercise.type === 'writing_prompt') {
      setCorrectCount((prev) => prev + 1);
      setStatus('correct');
      recordExerciseAttempt(currentExercise.id, textInput, true);
      return;
    }

    let candidate = '';
    if (
      currentExercise.type === 'translate_write' ||
      currentExercise.type === 'dictation' ||
      currentExercise.type === 'error_correction' ||
      currentExercise.type === 'rephrase'
    ) {
      candidate = textInput;
    } else if (currentExercise.type === 'fill_blank') {
      const c = currentExercise.content as unknown as FillBlankContent;
      candidate =
        Array.isArray(c.options) && c.options.length > 0
          ? (selectedOption ?? '')
          : textInput;
    } else if (currentExercise.type === 'listen_choose') {
      candidate = selectedOption ?? '';
    } else if (currentExercise.type === 'word_order') {
      candidate = selectedTokens.map((t) => t.word).join(' ');
    }

    const ok = checkAnswer(candidate, currentExercise);
    if (ok) {
      setCorrectCount((prev) => prev + 1);
      setStatus('correct');
    } else {
      setStatus('wrong');
    }
    recordExerciseAttempt(currentExercise.id, candidate, ok);
  };

  const persistCompletion = useCallback(
    async (finalScore: number) => {
      const passed = finalScore >= passingScore;
      setSaving(true);

      try {
        if (!userContext) {
          if (passed) {
            const updatedGuest = recordGuestLessonCompletion(
              lesson.id,
              lesson.slug,
              finalScore
            );
            setNewStreak(updatedGuest.streakCount);
          }
          return;
        }

        const supabase = createClient();
        const { data: existing } = await supabase
          .from('user_lesson_progress')
          .select('status, score')
          .eq('user_id', userContext.userId)
          .eq('lesson_id', lesson.id)
          .maybeSingle();

        const bestScore =
          existing?.score !== null && existing?.score !== undefined
            ? Math.max(existing.score, finalScore)
            : finalScore;

        const nextStatus =
          passed || existing?.status === 'completed' ? 'completed' : 'unlocked';

        await supabase.from('user_lesson_progress').upsert(
          {
            user_id: userContext.userId,
            lesson_id: lesson.id,
            status: nextStatus,
            score: bestScore,
            completed_at:
              nextStatus === 'completed' ? new Date().toISOString() : null,
          },
          { onConflict: 'user_id,lesson_id' }
        );

        if (passed && nextLesson) {
          const { data: nextExisting } = await supabase
            .from('user_lesson_progress')
            .select('status')
            .eq('user_id', userContext.userId)
            .eq('lesson_id', nextLesson.id)
            .maybeSingle();

          if (!nextExisting) {
            await supabase.from('user_lesson_progress').insert({
              user_id: userContext.userId,
              lesson_id: nextLesson.id,
              status: 'unlocked',
            });
          }
        }

        if (passed) {
          const todayIso = getLocalIsoDate(userContext.timezone);
          const computed = computeNextStreak(
            userContext.streakCount,
            userContext.lastActivityDate,
            todayIso
          );
          await supabase.from('user_profiles').upsert(
            {
              user_id: userContext.userId,
              streak_count: computed.streakCount,
              longest_streak: Math.max(userContext.longestStreak, computed.streakCount),
              last_activity_date: computed.lastActivityDate,
            },
            { onConflict: 'user_id' }
          );
          setNewStreak(computed.streakCount);
        }
      } finally {
        setSaving(false);
      }
    },
    [lesson.id, lesson.slug, nextLesson, passingScore, userContext]
  );

  const handleContinue = async () => {
    stopAudio();
    if (currentIndex + 1 < totalExercises) {
      setCurrentIndex((i) => i + 1);
      return;
    }

    const finalScore =
      totalExercises > 0
        ? Math.round((correctCount / totalExercises) * 100)
        : 100;
    setFinished(true);
    await persistCompletion(finalScore);
  };

  const handleRetry = () => {
    setCurrentIndex(0);
    setCorrectCount(0);
    setFinished(false);
    setNewStreak(null);
    setStatus('answering');
  };

  // =========================================================================
  // Completion Celebration View
  // =========================================================================
  if (finished) {
    const finalScore =
      totalExercises > 0
        ? Math.round((correctCount / totalExercises) * 100)
        : 100;
    const passed = finalScore >= passingScore;

    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 pb-safe">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div
            className={`mx-auto flex h-20 w-20 items-center justify-center rounded-3xl ${
              passed
                ? 'bg-emerald-100 text-emerald-600'
                : 'bg-amber-100 text-amber-600'
            }`}
          >
            <Award className="h-11 w-11" />
          </div>

          <h1 className="mt-5 text-2xl font-extrabold text-slate-900">
            {passed
              ? lesson.is_level_exam
                ? `¡Nivel ${levelCode} Certificado!`
                : '¡Lección Completada!'
              : '¡Buen intento!'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {passed
              ? `Superaste el mínimo de ${passingScore}% con excelente precisión.`
              : `Necesitás al menos ${passingScore}% para desbloquear la siguiente lección.`}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase text-slate-500">
                Puntaje
              </p>
              <p
                className={`mt-1 text-2xl font-extrabold ${
                  passed ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {finalScore}%
              </p>
              <p className="text-[11px] text-slate-500">
                {correctCount} de {totalExercises} correctas
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="text-xs font-semibold uppercase text-amber-700">
                Racha activa
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-2xl font-extrabold text-amber-600">
                <Flame className="h-6 w-6 fill-amber-500 text-amber-500" />
                {newStreak ?? userContext?.streakCount ?? 0}
              </p>
              <p className="text-[11px] text-amber-700/80">días seguidos</p>
            </div>
          </div>

          {!userContext && passed ? (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-left text-xs text-emerald-900">
              <strong>Modo Invitado:</strong> tu progreso quedó guardado en este dispositivo.{' '}
              <Link href="/login" className="font-bold underline">
                Creá tu cuenta gratis
              </Link>{' '}
              para respaldarlo en la nube.
            </div>
          ) : null}

          <div className="mt-6 space-y-2.5">
            {passed && nextLesson ? (
              <Link
                href={`/lesson/${nextLesson.slug}`}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99]"
              >
                Siguiente: {nextLesson.title}
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : null}

            {!passed ? (
              <button
                type="button"
                onClick={handleRetry}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow-xs transition hover:bg-emerald-700"
              >
                <RotateCcw className="h-4 w-4" />
                Intentar de nuevo
              </button>
            ) : null}

            <button
              type="button"
              disabled={saving}
              onClick={() => {
                router.push('/');
                router.refresh();
              }}
              className="w-full rounded-2xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Volver a la ruta de aprendizaje
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!currentExercise) {
    return null;
  }

  const progressPct = Math.round(
    ((currentIndex + (status !== 'answering' ? 1 : 0)) / totalExercises) * 100
  );

  // =========================================================================
  // Active Exercise View
  // =========================================================================
  return (
    <div className="flex min-h-dvh flex-col justify-between bg-slate-50">
      {/* Top Progress Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 pt-safe backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link
            href="/"
            onClick={() => stopAudio()}
            aria-label="Salir de la lección"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </Link>

          <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <span className="text-xs font-bold tabular-nums text-slate-500">
            {currentIndex + 1}/{totalExercises}
          </span>
        </div>
      </header>

      {/* Exercise Body */}
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
        <div className="mb-1 flex items-center gap-2">
          <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            {lesson.is_level_exam
              ? `Examen Final ${levelCode}`
              : `Lección ${lesson.unitPosition}.${lesson.lessonPosition}`}
          </span>
          <span className="truncate text-xs font-medium text-slate-500">
            {lesson.title}
          </span>
        </div>

        {currentIndex === 0 && lesson.intro_md.trim() ? (
          <div className="mt-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5">
            <RichText markdown={lesson.intro_md} />
          </div>
        ) : null}

        <h1 className="mt-2.5 text-lg font-extrabold leading-snug text-slate-900 sm:text-xl">
          {currentExercise.prompt}
        </h1>

        <div className="mt-6">
          {/* 1. translate_write */}
          {currentExercise.type === 'translate_write' ? (
            <TranslateWriteRenderer
              content={
                currentExercise.content as unknown as TranslateWriteContent
              }
              prompt={currentExercise.prompt}
              value={textInput}
              disabled={status !== 'answering'}
              onChange={setTextInput}
              onSubmit={handleCheck}
            />
          ) : null}

          {/* 2. fill_blank */}
          {currentExercise.type === 'fill_blank' ? (
            <FillBlankRenderer
              content={currentExercise.content as unknown as FillBlankContent}
              selectedOption={selectedOption}
              textInput={textInput}
              disabled={status !== 'answering'}
              onSelectOption={setSelectedOption}
              onChangeText={setTextInput}
              onSubmit={handleCheck}
            />
          ) : null}

          {/* 3. word_order */}
          {currentExercise.type === 'word_order' ? (
            <WordOrderRenderer
              content={currentExercise.content as unknown as WordOrderContent}
              bankTokens={wordBankTokens}
              selectedTokens={selectedTokens}
              disabled={status !== 'answering'}
              onSelectToken={(token) =>
                setSelectedTokens((prev) => [...prev, token])
              }
              onRemoveToken={(token) =>
                setSelectedTokens((prev) =>
                  prev.filter((t) => t.idx !== token.idx)
                )
              }
            />
          ) : null}

          {/* 4. listen_choose */}
          {currentExercise.type === 'listen_choose' ? (
            <ListenChooseRenderer
              content={
                currentExercise.content as unknown as ListenChooseContent
              }
              selectedOption={selectedOption}
              disabled={status !== 'answering'}
              onSelectOption={(opt) => {
                setSelectedOption(opt);
              }}
            />
          ) : null}

          {/* 5. dictation */}
          {currentExercise.type === 'dictation' ? (
            <DictationRenderer
              content={currentExercise.content as unknown as DictationContent}
              value={textInput}
              disabled={status !== 'answering'}
              onChange={setTextInput}
              onSubmit={handleCheck}
            />
          ) : null}

          {/* 6. match_pairs */}
          {currentExercise.type === 'match_pairs' ? (
            <MatchPairsRenderer
              enList={matchColumns.enList}
              esList={matchColumns.esList}
              mapEnToEs={matchColumns.mapEnToEs}
              matchedEn={matchedEn}
              pickedEn={pickedEn}
              pickedEs={pickedEs}
              mismatchPair={mismatchPair}
              disabled={status !== 'answering'}
              onPickEn={(enVal) => {
                playEnglishAudio({ text: enVal });
                if (pickedEs) {
                  tryMatchPair(enVal, pickedEs);
                } else {
                  setPickedEn(enVal === pickedEn ? null : enVal);
                }
              }}
              onPickEs={(esVal) => {
                if (pickedEn) {
                  tryMatchPair(pickedEn, esVal);
                } else {
                  setPickedEs(esVal === pickedEs ? null : esVal);
                }
              }}
            />
          ) : null}

          {/* 7. reading_comprehension */}
          {currentExercise.type === 'reading_comprehension' ? (
            <ReadingComprehensionRenderer
              content={
                currentExercise.content as unknown as ReadingComprehensionContent
              }
              answers={readingAnswers}
              status={status}
              onSelect={(qIdx, opt) =>
                setReadingAnswers((prev) => ({ ...prev, [qIdx]: opt }))
              }
            />
          ) : null}

          {/* 8. error_correction */}
          {currentExercise.type === 'error_correction' ? (
            <ErrorCorrectionRenderer
              content={
                currentExercise.content as unknown as ErrorCorrectionContent
              }
              value={textInput}
              disabled={status !== 'answering'}
              onChange={setTextInput}
              onSubmit={handleCheck}
            />
          ) : null}

          {/* 9. rephrase */}
          {currentExercise.type === 'rephrase' ? (
            <RephraseRenderer
              content={currentExercise.content as unknown as RephraseContent}
              value={textInput}
              disabled={status !== 'answering'}
              onChange={setTextInput}
              onSubmit={handleCheck}
            />
          ) : null}

          {/* 10. writing_prompt */}
          {currentExercise.type === 'writing_prompt' ? (
            <WritingPromptRenderer
              content={
                currentExercise.content as unknown as WritingPromptContent
              }
              value={textInput}
              status={status}
              onChange={setTextInput}
            />
          ) : null}
        </div>
      </main>

      {/* Bottom Sticky Action & Pedagogical Feedback Sheet */}
      <footer
        className={`sticky bottom-0 z-20 border-t pb-safe transition-colors ${
          status === 'correct'
            ? 'border-emerald-200 bg-emerald-50'
            : status === 'wrong'
              ? 'border-rose-200 bg-rose-50'
              : 'border-slate-200 bg-white'
        }`}
      >
        <div className="mx-auto max-w-xl px-4 pt-4">
          {status !== 'answering' ? (
            <div className="mb-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {status === 'correct' ? (
                    <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="h-6 w-6 shrink-0 text-rose-600" />
                  )}
                  <span
                    className={`text-base font-extrabold ${
                      status === 'correct'
                        ? 'text-emerald-800'
                        : 'text-rose-800'
                    }`}
                  >
                    {status === 'correct' ? '¡Excelente!' : 'Revisemos este punto'}
                  </span>
                </div>

                {currentExercise.answer ? (
                  <button
                    type="button"
                    onClick={() =>
                      playEnglishAudio({ text: currentExercise.answer! })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-white"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
                    Escuchar
                  </button>
                ) : null}
              </div>

              {status === 'wrong' && currentExercise.answer ? (
                <p className="text-sm font-semibold text-rose-900">
                  Respuesta esperada:{' '}
                  <span className="underline decoration-rose-400">
                    {currentExercise.answer}
                  </span>
                </p>
              ) : null}

              {currentExercise.explanation_md.trim() ? (
                <div className="rounded-2xl bg-white/85 p-3">
                  <RichText markdown={currentExercise.explanation_md} />
                </div>
              ) : null}
            </div>
          ) : null}

          {status === 'answering' ? (
            currentExercise.type === 'match_pairs' ? (
              <p className="py-2 text-center text-xs font-semibold text-slate-500">
                Tocá una tarjeta en inglés y luego su traducción en español ({matchedEn.size}/
                {matchColumns.enList.length} pares)
              </p>
            ) : (
              <button
                type="button"
                disabled={!canCheck}
                onClick={handleCheck}
                className="w-full rounded-2xl bg-emerald-600 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-400"
              >
                Comprobar
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              className={`w-full rounded-2xl py-3.5 text-base font-extrabold text-white shadow-xs transition active:scale-[0.99] ${
                status === 'correct'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {currentIndex + 1 < totalExercises ? 'Continuar' : 'Ver resultado'}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

// =============================================================================
// Sub-renderers for the 6 Exercise Types
// =============================================================================

function TranslateWriteRenderer({
  content,
  prompt,
  value,
  disabled,
  onChange,
  onSubmit,
}: {
  content: TranslateWriteContent;
  prompt: string;
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
  onSubmit: () => void;
}) {
  const colonIdx = prompt.indexOf(':');
  const source =
    content.source_text ||
    (colonIdx !== -1 ? prompt.slice(colonIdx + 1).trim() : '');

  return (
    <div className="space-y-4">
      {source ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {content.direction === 'en-es' ? 'Inglés → Español' : 'Español → Inglés'}
          </span>
          <p className="mt-1 text-base font-semibold text-slate-900">{source}</p>
        </div>
      ) : null}

      <textarea
        rows={3}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (value.trim()) onSubmit();
          }
        }}
        placeholder={
          content.direction === 'en-es'
            ? 'Escribí la traducción en español...'
            : 'Write the sentence in English...'
        }
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className="w-full resize-none rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
      />
    </div>
  );
}

function FillBlankRenderer({
  content,
  selectedOption,
  textInput,
  disabled,
  onSelectOption,
  onChangeText,
  onSubmit,
}: {
  content: FillBlankContent;
  selectedOption: string | null;
  textInput: string;
  disabled: boolean;
  onSelectOption: (opt: string) => void;
  onChangeText: (val: string) => void;
  onSubmit: () => void;
}) {
  const parts = content.sentence.split('___');
  const hasOptions = Array.isArray(content.options) && content.options.length > 0;
  const activeFill = hasOptions ? selectedOption : textInput;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <p className="text-lg font-semibold leading-relaxed text-slate-900">
          {parts[0]}
          <span
            className={`mx-1 inline-block min-w-[76px] rounded-xl border-b-2 px-3 py-0.5 text-center font-bold ${
              activeFill
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-slate-100 text-slate-400'
            }`}
          >
            {activeFill || '___'}
          </span>
          {parts.slice(1).join('___')}
        </p>

        {content.hint ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
            <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
            Pista: {content.hint}
          </p>
        ) : null}
      </div>

      {hasOptions ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {content.options!.map((opt) => {
            const isSelected = selectedOption === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={disabled}
                onClick={() => onSelectOption(opt)}
                className={`min-h-[52px] rounded-2xl border-2 px-4 py-3 text-base font-bold transition active:scale-[0.98] ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <input
          type="text"
          disabled={disabled}
          value={textInput}
          onChange={(e) => onChangeText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && textInput.trim()) onSubmit();
          }}
          placeholder="Escribí la palabra faltante..."
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
      )}
    </div>
  );
}

function WordOrderRenderer({
  content,
  bankTokens,
  selectedTokens,
  disabled,
  onSelectToken,
  onRemoveToken,
}: {
  content: WordOrderContent;
  bankTokens: WordToken[];
  selectedTokens: WordToken[];
  disabled: boolean;
  onSelectToken: (t: WordToken) => void;
  onRemoveToken: (t: WordToken) => void;
}) {
  const usedIndices = new Set(selectedTokens.map((t) => t.idx));

  return (
    <div className="space-y-5">
      {content.translation ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Significado objetivo
          </span>
          <p className="mt-0.5 text-base font-semibold text-slate-900">
            {content.translation}
          </p>
        </div>
      ) : null}

      {/* Assembled Sentence Tray */}
      <div className="min-h-[76px] rounded-2xl border-2 border-dashed border-slate-300 bg-white p-3.5">
        {selectedTokens.length === 0 ? (
          <p className="py-3 text-center text-xs font-medium text-slate-400">
            Tocá las fichas de abajo en orden para armar la frase
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedTokens.map((token) => (
              <button
                key={token.idx}
                type="button"
                disabled={disabled}
                onClick={() => onRemoveToken(token)}
                className="rounded-xl border-2 border-emerald-600 bg-emerald-50 px-3.5 py-2 text-sm font-bold text-emerald-900 shadow-2xs transition active:scale-95"
              >
                {token.word}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Shuffled Word Bank */}
      <div className="flex flex-wrap justify-center gap-2.5 pt-1">
        {bankTokens.map((token) => {
          const isUsed = usedIndices.has(token.idx);
          return (
            <button
              key={token.idx}
              type="button"
              disabled={disabled || isUsed}
              onClick={() => onSelectToken(token)}
              className={`min-h-[44px] rounded-xl border-2 px-4 py-2 text-sm font-bold transition ${
                isUsed
                  ? 'border-slate-200 bg-slate-100 text-transparent'
                  : 'border-slate-200 bg-white text-slate-800 shadow-2xs hover:border-slate-300 active:scale-95'
              }`}
            >
              {token.word}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AudioPromptControls({
  audioText,
  audioAssetId,
}: {
  audioText: string;
  audioAssetId?: string | null;
}) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs">
      <button
        type="button"
        onClick={() => playEnglishAudio({ text: audioText, audioAssetId })}
        className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 active:scale-95"
        aria-label="Reproducir audio a velocidad normal"
      >
        <Volume2 className="h-8 w-8" />
      </button>

      <button
        type="button"
        onClick={() =>
          playEnglishAudio({ text: audioText, audioAssetId, slow: true })
        }
        className="flex h-16 flex-col items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 active:scale-95"
        aria-label="Reproducir audio lento"
      >
        <Turtle className="h-5 w-5 text-emerald-700" />
        <span className="mt-0.5 text-[11px] font-bold">Lento</span>
      </button>
    </div>
  );
}

function ListenChooseRenderer({
  content,
  selectedOption,
  disabled,
  onSelectOption,
}: {
  content: ListenChooseContent;
  selectedOption: string | null;
  disabled: boolean;
  onSelectOption: (opt: string) => void;
}) {
  return (
    <div className="space-y-5">
      <AudioPromptControls
        audioText={content.audio_text}
        audioAssetId={content.audio_asset_id}
      />

      <div className="space-y-2.5">
        {content.options.map((opt) => {
          const isSelected = selectedOption === opt;
          return (
            <button
              key={opt}
              type="button"
              disabled={disabled}
              onClick={() => onSelectOption(opt)}
              className={`w-full rounded-2xl border-2 p-4 text-left text-sm font-semibold transition active:scale-[0.99] sm:text-base ${
                isSelected
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DictationRenderer({
  content,
  value,
  disabled,
  onChange,
  onSubmit,
}: {
  content: DictationContent;
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-5">
      <AudioPromptControls
        audioText={content.audio_text}
        audioAssetId={content.audio_asset_id}
      />

      {content.hint ? (
        <p className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
          <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
          Pista: {content.hint}
        </p>
      ) : null}

      <textarea
        rows={3}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (value.trim()) onSubmit();
          }
        }}
        placeholder="Escribí exactamente lo que escuchás en inglés..."
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className="w-full resize-none rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
      />
    </div>
  );
}

function MatchPairsRenderer({
  enList,
  esList,
  mapEnToEs,
  matchedEn,
  pickedEn,
  pickedEs,
  mismatchPair,
  disabled,
  onPickEn,
  onPickEs,
}: {
  enList: string[];
  esList: string[];
  mapEnToEs: Map<string, string>;
  matchedEn: Set<string>;
  pickedEn: string | null;
  pickedEs: string | null;
  mismatchPair: { en: string; es: string } | null;
  disabled: boolean;
  onPickEn: (enVal: string) => void;
  onPickEs: (esVal: string) => void;
}) {
  const matchedEs = useMemo(() => {
    const s = new Set<string>();
    for (const en of matchedEn) {
      const es = mapEnToEs.get(en);
      if (es) s.add(es);
    }
    return s;
  }, [matchedEn, mapEnToEs]);

  return (
    <div className="grid grid-cols-2 gap-3">
      {/* Left Column: English */}
      <div className="space-y-2.5">
        {enList.map((enVal) => {
          const isMatched = matchedEn.has(enVal);
          const isPicked = pickedEn === enVal;
          const isMismatch = mismatchPair?.en === enVal;

          return (
            <button
              key={enVal}
              type="button"
              disabled={disabled || isMatched}
              onClick={() => onPickEn(enVal)}
              className={`flex min-h-[54px] w-full items-center justify-center rounded-2xl border-2 px-3 py-2.5 text-center text-sm font-bold transition ${
                isMatched
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-600 opacity-65'
                  : isMismatch
                    ? 'border-rose-500 bg-rose-50 text-rose-800'
                    : isPicked
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 active:scale-95'
              }`}
            >
              {enVal}
            </button>
          );
        })}
      </div>

      {/* Right Column: Spanish */}
      <div className="space-y-2.5">
        {esList.map((esVal) => {
          const isMatched = matchedEs.has(esVal);
          const isPicked = pickedEs === esVal;
          const isMismatch = mismatchPair?.es === esVal;

          return (
            <button
              key={esVal}
              type="button"
              disabled={disabled || isMatched}
              onClick={() => onPickEs(esVal)}
              className={`flex min-h-[54px] w-full items-center justify-center rounded-2xl border-2 px-3 py-2.5 text-center text-sm font-bold transition ${
                isMatched
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-600 opacity-65'
                  : isMismatch
                    ? 'border-rose-500 bg-rose-50 text-rose-800'
                    : isPicked
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 active:scale-95'
              }`}
            >
              {esVal}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReadingComprehensionRenderer({
  content,
  answers,
  status,
  onSelect,
}: {
  content: ReadingComprehensionContent;
  answers: Record<number, string>;
  status: 'answering' | 'correct' | 'wrong';
  onSelect: (qIdx: number, opt: string) => void;
}) {
  return (
    <div className="space-y-5">
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
          Reading Passage
        </span>
        <RichText markdown={content.passage_md} className="mt-2" />
      </article>

      <div className="space-y-4">
        {content.questions.map((q, qIdx) => {
          const chosen = answers[qIdx];
          return (
            <div
              key={qIdx}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <p className="text-sm font-bold text-slate-900">
                {qIdx + 1}. {q.prompt}
              </p>
              <div className="mt-3 space-y-2">
                {q.options.map((opt) => {
                  const isPicked = chosen === opt;
                  const isAnswer =
                    normalizeAnswer(opt) === normalizeAnswer(q.answer);
                  let style =
                    'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300';
                  if (status === 'answering' && isPicked) {
                    style = 'border-emerald-600 bg-emerald-50 text-emerald-900';
                  } else if (status !== 'answering') {
                    if (isAnswer) {
                      style =
                        'border-emerald-600 bg-emerald-50 text-emerald-900';
                    } else if (isPicked) {
                      style = 'border-rose-500 bg-rose-50 text-rose-900';
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={status !== 'answering'}
                      onClick={() => onSelect(qIdx, opt)}
                      className={`w-full rounded-xl border-2 px-3.5 py-2.5 text-left text-sm font-semibold transition ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ErrorCorrectionRenderer({
  content,
  value,
  disabled,
  onChange,
  onSubmit,
}: {
  content: ErrorCorrectionContent;
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
          Oración con error
        </span>
        <p className="mt-1 text-base font-semibold text-rose-950 line-through decoration-rose-400/70">
          {content.incorrect_sentence}
        </p>
        {content.hint ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
            <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
            Pista: {content.hint}
          </p>
        ) : null}
      </div>

      <textarea
        rows={3}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (value.trim()) onSubmit();
          }
        }}
        placeholder="Escribí la oración corregida en inglés..."
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className="w-full resize-none rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
      />
    </div>
  );
}

function RephraseRenderer({
  content,
  value,
  disabled,
  onChange,
  onSubmit,
}: {
  content: RephraseContent;
  value: string;
  disabled: boolean;
  onChange: (val: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Oración original
        </span>
        <p className="mt-1 text-base font-semibold text-slate-900">
          {content.original_sentence}
        </p>
        <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800">
          <span>PALABRA CLAVE OBLIGATORIA:</span>
          <span className="rounded bg-indigo-600 px-2 py-0.5 text-white uppercase">
            {content.keyword}
          </span>
        </div>
      </div>

      <textarea
        rows={3}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (value.trim()) onSubmit();
          }
        }}
        placeholder={`Reescribí la oración incluyendo "${content.keyword}"...`}
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        className="w-full resize-none rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
      />
    </div>
  );
}

function WritingPromptRenderer({
  content,
  value,
  status,
  onChange,
}: {
  content: WritingPromptContent;
  value: string;
  status: 'answering' | 'correct' | 'wrong';
  onChange: (val: string) => void;
}) {
  const words = value.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-emerald-700">
            Criterios de evaluación ({content.target_level})
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {content.min_words}–{content.max_words} palabras
          </span>
        </div>
        <ul className="mt-2 space-y-1 text-xs text-slate-600">
          {content.rubric_focus.map((criterion, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
              <span>{criterion}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <textarea
          rows={6}
          disabled={status !== 'answering'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Write your response in English..."
          className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-base text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-slate-100"
        />
        <p className="mt-1 text-right text-xs font-semibold text-slate-500">
          {words} palabras escritas
        </p>
      </div>

      {status !== 'answering' && content.sample_answer ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
            Respuesta modelo de referencia
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
            {content.sample_answer}
          </p>
        </div>
      ) : null}
    </div>
  );
}
