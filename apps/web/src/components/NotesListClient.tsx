'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  filterAndSortNotes,
  groupNotesByStudyDay,
  type NoteListFilter,
  type NoteListSort,
  type WordNoteRecord,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { playEnglishAudio } from '@/lib/audio';
import { notasEs } from '@/i18n/notas-es';
import { NotesGuestGate } from './NotesGuestGate';
import { WordNoteModal } from './WordNoteModal';

export interface NotesListClientProps {
  userId: string | null;
  timeZone: string;
  dayStartsAtHour: number;
  initialNotes: WordNoteRecord[];
}

const PAGE_SIZE = 100;

export function NotesListClient({
  userId,
  timeZone,
  dayStartsAtHour,
  initialNotes,
}: NotesListClientProps) {
  const [notes, setNotes] = useState<WordNoteRecord[]>(initialNotes);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<NoteListFilter>('all');
  const [sort, setSort] = useState<NoteListSort>('recent');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<WordNoteRecord | null>(null);

  // Pending 5-second undoable delete
  const [pendingDelete, setPendingDelete] = useState<{
    note: WordNoteRecord;
    timerId: number;
  } | null>(null);
  const pendingDeleteRef = useRef<{
    note: WordNoteRecord;
    timerId: number;
  } | null>(null);

  const commitDeleteToDb = useCallback(
    async (noteId: string) => {
      if (!userId) return;
      const supabase = createClient();
      await supabase
        .from('user_word_notes')
        .delete()
        .eq('id', noteId)
        .eq('user_id', userId);
    },
    [userId]
  );

  // Flush any pending deletion before unmounting / leaving screen
  useEffect(() => {
    return () => {
      const pending = pendingDeleteRef.current;
      if (pending) {
        window.clearTimeout(pending.timerId);
        void commitDeleteToDb(pending.note.id);
      }
    };
  }, [commitDeleteToDb]);

  const filteredNotes = useMemo(
    () =>
      filterAndSortNotes({
        notes,
        search,
        filter,
        sort,
        timeZone,
        dayStartsAtHour,
      }),
    [dayStartsAtHour, filter, notes, search, sort, timeZone]
  );

  const visibleNotes = useMemo(
    () => filteredNotes.slice(0, visibleLimit),
    [filteredNotes, visibleLimit]
  );

  const dayGroups = useMemo(() => {
    if (sort === 'alpha') return null;
    return groupNotesByStudyDay(visibleNotes, timeZone, dayStartsAtHour);
  }, [dayStartsAtHour, sort, timeZone, visibleNotes]);

  if (!userId) {
    return <NotesGuestGate />;
  }

  const handleScheduleDelete = (note: WordNoteRecord) => {
    if (pendingDeleteRef.current) {
      window.clearTimeout(pendingDeleteRef.current.timerId);
      void commitDeleteToDb(pendingDeleteRef.current.note.id);
    }

    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    if (expandedId === note.id) setExpandedId(null);

    const timerId = window.setTimeout(() => {
      pendingDeleteRef.current = null;
      setPendingDelete(null);
      void commitDeleteToDb(note.id);
    }, 5000);

    const entry = { note, timerId };
    pendingDeleteRef.current = entry;
    setPendingDelete(entry);
  };

  const handleUndoDelete = () => {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timerId);
    pendingDeleteRef.current = null;
    setPendingDelete(null);
    setNotes((prev) => [pending.note, ...prev]);
  };

  const handleSaved = (saved: WordNoteRecord, mode: 'create' | 'update') => {
    setNotes((prev) => {
      if (mode === 'create') return [saved, ...prev];
      return prev.map((n) => (n.id === saved.id ? saved : n));
    });
  };

  const renderRow = (note: WordNoteRecord) => {
    const isExpanded = expandedId === note.id;
    return (
      <li key={note.id} className="bg-white">
        <div className="flex items-center gap-1 px-3 py-1.5 sm:px-4">
          <button
            type="button"
            onClick={() => setExpandedId(isExpanded ? null : note.id)}
            aria-expanded={isExpanded}
            className="grid min-h-12 min-w-0 flex-1 grid-cols-2 items-center gap-3 rounded-xl px-1.5 py-2 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <span className="truncate text-sm font-extrabold text-slate-900">
              {note.word}
            </span>
            <span className="truncate text-right text-sm text-slate-600">
              {note.translation}
            </span>
          </button>

          <button
            type="button"
            onClick={() => playEnglishAudio({ text: note.word })}
            aria-label={notasEs.home.listenAria(note.word)}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <Volume2 aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {isExpanded ? (
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs">
            {note.example ? (
              <p className="mb-2 italic text-slate-700">“{note.example}”</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 font-bold">
                <span className="text-emerald-700">
                  {notasEs.list.statsCorrect(note.times_correct)}
                </span>
                <span className="text-rose-700">
                  {notasEs.list.statsWrong(note.times_wrong)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingNote(note);
                    setModalOpen(true);
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{notasEs.home.editAction}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleScheduleDelete(note)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>{notasEs.home.deleteAction}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/notas"
            aria-label={notasEs.list.backAria}
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600"
          >
            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              {notasEs.list.title}
            </h1>
            <p className="text-xs font-semibold text-slate-500">
              {notasEs.list.totalBadge(notes.length)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingNote(null);
            setModalOpen(true);
          }}
          className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span className="hidden sm:inline">{notasEs.home.addWord}</span>
          <span className="sm:hidden">Agregar</span>
        </button>
      </header>

      {/* Search + Filter Chips + Sort */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            placeholder={notasEs.list.searchPlaceholder}
            aria-label={notasEs.list.searchAria}
            className="min-h-12 w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 outline-none focus:border-emerald-600"
          />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'today', 'last7', 'difficult'] as const).map((key) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(key);
                    setVisibleLimit(PAGE_SIZE);
                  }}
                  className={`min-h-11 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {notasEs.list.filters[key]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="notes-sort-select"
              className="text-xs font-bold text-slate-600"
            >
              {notasEs.list.sortLabel}
            </label>
            <select
              id="notes-sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as NoteListSort)}
              className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-emerald-600"
            >
              <option value="recent">{notasEs.list.sorts.recent}</option>
              <option value="alpha">{notasEs.list.sorts.alpha}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Empty state or 2-column table */}
      {notes.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
          <p className="text-sm font-bold text-slate-700">
            {notasEs.list.emptyTitle}
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingNote(null);
              setModalOpen(true);
            }}
            className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>{notasEs.list.addWordCta}</span>
          </button>
        </div>
      ) : visibleNotes.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500">
          {notasEs.list.emptyFiltered}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Two-column header */}
          <div className="grid grid-cols-2 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>{notasEs.list.colEnglish}</span>
            <span className="pr-11 text-right">{notasEs.list.colSpanish}</span>
          </div>

          {dayGroups ? (
            dayGroups.map((group) => (
              <section key={group.dayKey} className="space-y-1.5">
                <h2 className="px-2 text-xs font-extrabold text-slate-600">
                  {group.heading}
                </h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs">
                  {group.items.map(renderRow)}
                </ul>
              </section>
            ))
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs">
              {visibleNotes.map(renderRow)}
            </ul>
          )}

          {filteredNotes.length > visibleLimit ? (
            <button
              type="button"
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
              className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {notasEs.list.loadMore}
            </button>
          ) : null}
        </div>
      )}

      {/* 5-second Undo Delete Toast */}
      {pendingDelete ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-20 z-40 mx-auto flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-lg md:bottom-6"
        >
          <span>{notasEs.list.deletedToast}</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="min-h-8 rounded-lg px-2 py-1 font-extrabold text-emerald-700 underline"
          >
            {notasEs.list.undoDelete}
          </button>
        </div>
      ) : null}

      <WordNoteModal
        open={modalOpen}
        userId={userId}
        existingNotes={notes}
        editingNote={editingNote}
        onClose={() => {
          setModalOpen(false);
          setEditingNote(null);
        }}
        onSaved={handleSaved}
      />
    </div>
  );
}
