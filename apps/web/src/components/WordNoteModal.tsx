'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Volume2, X } from 'lucide-react';
import {
  cleanNoteText,
  findDuplicateNote,
  mergeTranslations,
  parseBulkNotesInput,
  type WordNoteRecord,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { playEnglishAudio } from '@/lib/audio';
import { notasEs } from '@/i18n/notas-es';

export interface WordNoteModalProps {
  open: boolean;
  userId: string;
  existingNotes: ReadonlyArray<WordNoteRecord>;
  editingNote?: WordNoteRecord | null;
  onClose: () => void;
  onSaved: (note: WordNoteRecord, mode: 'create' | 'update') => void;
  onBulkSaved?: (notes: WordNoteRecord[]) => void;
}

export function WordNoteModal({
  open,
  userId,
  existingNotes,
  editingNote = null,
  onClose,
  onSaved,
  onBulkSaved,
}: WordNoteModalProps) {
  const isEdit = Boolean(editingNote);
  const [tab, setTab] = useState<'single' | 'bulk'>('single');

  const [word, setWord] = useState('');
  const [translation, setTranslation] = useState('');
  const [example, setExample] = useState('');
  const [bulkText, setBulkText] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [duplicateTarget, setDuplicateTarget] =
    useState<WordNoteRecord | null>(null);

  const wordInputRef = useRef<HTMLInputElement | null>(null);
  const translationInputRef = useRef<HTMLInputElement | null>(null);
  const exampleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab('single');
    setErrorMsg(null);
    setSavedBanner(false);
    setDuplicateTarget(null);
    if (editingNote) {
      setWord(editingNote.word);
      setTranslation(editingNote.translation);
      setExample(editingNote.example ?? '');
    } else {
      setWord('');
      setTranslation('');
      setExample('');
      setBulkText('');
    }
    const timer = window.setTimeout(() => {
      wordInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [editingNote, open]);

  const bulkParsed = useMemo(
    () => parseBulkNotesInput(bulkText, existingNotes),
    [bulkText, existingNotes]
  );
  const bulkValid = useMemo(
    () => bulkParsed.filter((l) => l.status === 'valid'),
    [bulkParsed]
  );
  const bulkInvalidCount = useMemo(
    () => bulkParsed.filter((l) => l.status === 'invalid').length,
    [bulkParsed]
  );
  const bulkDupCount = useMemo(
    () =>
      bulkParsed.filter(
        (l) =>
          l.status === 'duplicate_existing' || l.status === 'duplicate_in_batch'
      ).length,
    [bulkParsed]
  );

  if (!open) return null;

  const validateSingle = (): {
    cleanWord: string;
    cleanTranslation: string;
    cleanExample: string | null;
  } | null => {
    const cleanWord = cleanNoteText(word);
    const cleanTranslation = cleanNoteText(translation);
    const cleanEx = cleanNoteText(example);

    if (!cleanWord) {
      setErrorMsg(notasEs.modal.errors.emptyWord);
      wordInputRef.current?.focus();
      return null;
    }
    if (cleanWord.length > 60) {
      setErrorMsg(notasEs.modal.errors.wordTooLong);
      wordInputRef.current?.focus();
      return null;
    }
    if (!cleanTranslation) {
      setErrorMsg(notasEs.modal.errors.emptyTranslation);
      translationInputRef.current?.focus();
      return null;
    }
    if (cleanTranslation.length > 100) {
      setErrorMsg(notasEs.modal.errors.translationTooLong);
      translationInputRef.current?.focus();
      return null;
    }
    if (cleanEx.length > 200) {
      setErrorMsg(notasEs.modal.errors.exampleTooLong);
      exampleInputRef.current?.focus();
      return null;
    }

    return {
      cleanWord,
      cleanTranslation,
      cleanExample: cleanEx.length > 0 ? cleanEx : null,
    };
  };

  const saveSingle = async (keepOpenForAnother: boolean) => {
    setErrorMsg(null);
    setSavedBanner(false);
    const validated = validateSingle();
    if (!validated) return;

    const dup = findDuplicateNote(
      existingNotes,
      validated.cleanWord,
      editingNote?.id ?? null
    );
    if (dup) {
      setDuplicateTarget(dup);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(notasEs.modal.errors.offline);
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      if (editingNote) {
        const { data, error } = await supabase
          .from('user_word_notes')
          .update({
            word: validated.cleanWord,
            translation: validated.cleanTranslation,
            example: validated.cleanExample,
          })
          .eq('id', editingNote.id)
          .eq('user_id', userId)
          .select('*')
          .single();

        if (error || !data) {
          setErrorMsg(error?.message ?? notasEs.modal.errors.generic);
          return;
        }
        onSaved(data as WordNoteRecord, 'update');
        onClose();
        return;
      }

      const { data, error } = await supabase
        .from('user_word_notes')
        .insert({
          user_id: userId,
          word: validated.cleanWord,
          translation: validated.cleanTranslation,
          example: validated.cleanExample,
        })
        .select('*')
        .single();

      if (error || !data) {
        setErrorMsg(error?.message ?? notasEs.modal.errors.generic);
        return;
      }

      onSaved(data as WordNoteRecord, 'create');

      if (keepOpenForAnother) {
        setWord('');
        setTranslation('');
        setExample('');
        setSavedBanner(true);
        window.setTimeout(() => {
          wordInputRef.current?.focus();
        }, 20);
        window.setTimeout(() => setSavedBanner(false), 2200);
      } else {
        onClose();
      }
    } catch {
      setErrorMsg(notasEs.modal.errors.offline);
    } finally {
      setSaving(false);
    }
  };

  const handleMergeDuplicate = async () => {
    if (!duplicateTarget) return;
    const merged = mergeTranslations(duplicateTarget.translation, translation);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(notasEs.modal.errors.offline);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('user_word_notes')
        .update({ translation: merged })
        .eq('id', duplicateTarget.id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error || !data) {
        setErrorMsg(error?.message ?? notasEs.modal.errors.generic);
        return;
      }

      onSaved(data as WordNoteRecord, 'update');
      setDuplicateTarget(null);
      onClose();
    } catch {
      setErrorMsg(notasEs.modal.errors.offline);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBulk = async () => {
    setErrorMsg(null);
    if (bulkValid.length === 0) {
      setErrorMsg(notasEs.modal.bulk.noneValid);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setErrorMsg(notasEs.modal.errors.offline);
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('user_word_notes')
        .insert(
          bulkValid.map((item) => ({
            user_id: userId,
            word: item.word,
            translation: item.translation,
          }))
        )
        .select('*');

      if (error || !data) {
        setErrorMsg(error?.message ?? notasEs.modal.errors.generic);
        return;
      }

      onBulkSaved?.(data as WordNoteRecord[]);
      onClose();
    } catch {
      setErrorMsg(notasEs.modal.errors.offline);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? notasEs.modal.editTitle : notasEs.modal.addTitle}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-safe shadow-xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-900">
            {isEdit ? notasEs.modal.editTitle : notasEs.modal.addTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={notasEs.modal.closeAria}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {!isEdit ? (
          <div className="mt-3 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('single');
                setErrorMsg(null);
              }}
              className={`min-h-11 rounded-xl text-xs font-extrabold transition ${
                tab === 'single'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {notasEs.modal.singleTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('bulk');
                setErrorMsg(null);
              }}
              className={`min-h-11 rounded-xl text-xs font-extrabold transition ${
                tab === 'bulk'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {notasEs.modal.bulkTab}
            </button>
          </div>
        ) : null}

        {tab === 'single' ? (
          <div className="mt-4 space-y-3.5">
            {savedBanner ? (
              <p
                role="status"
                aria-live="polite"
                className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-800"
              >
                <Check aria-hidden="true" className="h-4 w-4" />
                <span>{notasEs.modal.savedTick}</span>
              </p>
            ) : null}

            {/* Palabra en inglés */}
            <div>
              <label
                htmlFor="note-word-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                {notasEs.modal.wordLabel}
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={wordInputRef}
                  id="note-word-input"
                  type="text"
                  maxLength={60}
                  value={word}
                  onChange={(e) => {
                    setWord(e.target.value);
                    setDuplicateTarget(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      translationInputRef.current?.focus();
                    }
                  }}
                  placeholder={notasEs.modal.wordPlaceholder}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  className="min-h-12 flex-1 rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  disabled={!cleanNoteText(word)}
                  onClick={() =>
                    playEnglishAudio({ text: cleanNoteText(word) })
                  }
                  aria-label={notasEs.modal.listenWordAria}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-emerald-700 transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-40"
                >
                  <Volume2 aria-hidden="true" className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Traducción en español */}
            <div>
              <label
                htmlFor="note-translation-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                {notasEs.modal.translationLabel}
              </label>
              <input
                ref={translationInputRef}
                id="note-translation-input"
                type="text"
                maxLength={100}
                value={translation}
                onChange={(e) => setTranslation(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    exampleInputRef.current?.focus();
                  }
                }}
                placeholder={notasEs.modal.translationPlaceholder}
                enterKeyHint="next"
                className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {notasEs.modal.translationHelper}
              </p>
            </div>

            {/* Ejemplo opcional */}
            <div>
              <label
                htmlFor="note-example-input"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                {notasEs.modal.exampleLabel}
              </label>
              <input
                ref={exampleInputRef}
                id="note-example-input"
                type="text"
                maxLength={200}
                value={example}
                onChange={(e) => setExample(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void saveSingle(false);
                  }
                }}
                placeholder={notasEs.modal.examplePlaceholder}
                enterKeyHint="done"
                className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {/* Duplicate warning */}
            {duplicateTarget ? (
              <div
                role="alert"
                className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950"
              >
                <p className="font-bold">
                  {notasEs.modal.duplicateTitle(
                    duplicateTarget.word,
                    duplicateTarget.translation
                  )}
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleMergeDuplicate()}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-amber-600 px-3 py-2 font-extrabold text-white transition hover:bg-amber-700"
                  >
                    {notasEs.modal.duplicateMergeButton}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setDuplicateTarget(null)}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-amber-300 bg-white px-3 py-2 font-bold text-amber-900 transition hover:bg-amber-100"
                  >
                    {notasEs.modal.duplicateCancelButton}
                  </button>
                </div>
              </div>
            ) : null}

            {errorMsg ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
              >
                {errorMsg}
              </p>
            ) : null}

            <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSingle(false)}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{notasEs.modal.savingButton}</span>
                  </>
                ) : (
                  notasEs.modal.saveButton
                )}
              </button>

              {!isEdit ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveSingle(true)}
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-60"
                >
                  {notasEs.modal.saveAndAnotherButton}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          /* Bulk ("Varias") tab */
          <div className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="note-bulk-textarea"
                className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-600"
              >
                {notasEs.modal.bulk.label}
              </label>
              <textarea
                id="note-bulk-textarea"
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={notasEs.modal.bulk.placeholder}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                {notasEs.modal.bulk.helper}
              </p>
            </div>

            {bulkParsed.length > 0 ? (
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-800">
                  {notasEs.modal.bulk.previewValid(bulkValid.length)}
                </span>
                {bulkInvalidCount > 0 ? (
                  <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-800">
                    {notasEs.modal.bulk.previewInvalid(bulkInvalidCount)}
                  </span>
                ) : null}
                {bulkDupCount > 0 ? (
                  <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-800">
                    {notasEs.modal.bulk.previewDuplicate(bulkDupCount)}
                  </span>
                ) : null}
              </div>
            ) : null}

            {errorMsg ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
              >
                {errorMsg}
              </p>
            ) : null}

            <button
              type="button"
              disabled={saving || bulkValid.length === 0}
              onClick={() => void handleSaveBulk()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                notasEs.modal.bulk.saveBulkButton(bulkValid.length)
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
