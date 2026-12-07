'use client';

import React from 'react';
import { X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { StudyHowMode } from '@/lib/flashcards';
import {
  clampNewCardsPerDay,
  writeFlashcardStudySettings,
  type FlashcardStudySettings,
} from '@/lib/flashcard-settings';
import { fichasEs } from '@/i18n/fichas-es';

export interface FlashcardSettingsSheetProps {
  open: boolean;
  userId: string | null;
  settings: FlashcardStudySettings;
  onChange: (next: FlashcardStudySettings) => void;
  onClose: () => void;
}

const HOW_MODES: readonly StudyHowMode[] = ['flip', 'write', 'mixed'];

export function FlashcardSettingsSheet({
  open,
  userId,
  settings,
  onChange,
  onClose,
}: FlashcardSettingsSheetProps) {
  if (!open) return null;

  const persist = (partial: Partial<FlashcardStudySettings>) => {
    const merged: FlashcardStudySettings = {
      ...settings,
      ...partial,
      newCardsPerDay: clampNewCardsPerDay(
        partial.newCardsPerDay ?? settings.newCardsPerDay
      ),
    };
    const savedLocal = writeFlashcardStudySettings(merged);
    onChange(savedLocal);

    if (userId) {
      const supabase = createClient();
      void Promise.all([
        supabase.from('user_profiles').upsert(
          {
            user_id: userId,
            new_cards_per_day: savedLocal.newCardsPerDay,
            autoplay_audio: savedLocal.autoplayAudio,
            show_example_front: savedLocal.showExampleFront,
            reverse_cards_enabled: savedLocal.studyHowMode !== 'flip',
          },
          { onConflict: 'user_id' }
        ),
        supabase.auth.updateUser({
          data: {
            flashcard_study_how: savedLocal.studyHowMode,
            flashcard_auto_grade: savedLocal.autoGradeOnCorrect,
          },
        }),
      ]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={fichasEs.settingsSheet.title}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-safe shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-900">
            {fichasEs.settingsSheet.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={fichasEs.settingsSheet.closeAria}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {/* Cómo estudiar */}
          <fieldset>
            <legend className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {fichasEs.settingsSheet.howLabel}
            </legend>
            <div className="mt-2 space-y-2">
              {HOW_MODES.map((mode) => {
                const selected = settings.studyHowMode === mode;
                const copy = fichasEs.settingsSheet.howOptions[mode];
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => persist({ studyHowMode: mode })}
                    className={`flex min-h-12 w-full flex-col items-start justify-center rounded-2xl border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-extrabold">{copy.label}</span>
                    <span className="text-xs text-slate-600">{copy.hint}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Switches */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {fichasEs.settingsSheet.autoplayLabel}
                </p>
                <p className="text-xs text-slate-500">
                  {fichasEs.settingsSheet.autoplayDesc}
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoplayAudio}
                onChange={(e) => persist({ autoplayAudio: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-emerald-600"
              />
            </label>

            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {fichasEs.settingsSheet.exampleFrontLabel}
                </p>
                <p className="text-xs text-slate-500">
                  {fichasEs.settingsSheet.exampleFrontDesc}
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.showExampleFront}
                onChange={(e) =>
                  persist({ showExampleFront: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-emerald-600"
              />
            </label>

            <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3.5 py-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {fichasEs.settingsSheet.autoGradeLabel}
                </p>
                <p className="text-xs text-slate-500">
                  {fichasEs.settingsSheet.autoGradeDesc}
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoGradeOnCorrect}
                onChange={(e) =>
                  persist({ autoGradeOnCorrect: e.target.checked })
                }
                className="h-5 w-5 shrink-0 accent-emerald-600"
              />
            </label>
          </div>

          {/* Nuevas por día (5..50) */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="sheet-new-cards-range"
                className="text-sm font-bold text-slate-900"
              >
                {fichasEs.settingsSheet.newPerDayLabel(settings.newCardsPerDay)}
              </label>
              <span className="text-xs font-semibold text-slate-500">
                5 – 50
              </span>
            </div>
            <input
              id="sheet-new-cards-range"
              type="range"
              min={5}
              max={50}
              step={5}
              value={settings.newCardsPerDay}
              onChange={(e) =>
                persist({ newCardsPerDay: Number(e.target.value) })
              }
              className="mt-2 h-12 w-full cursor-pointer accent-emerald-600"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            {fichasEs.settingsSheet.doneButton}
          </button>
        </div>
      </div>
    </div>
  );
}
