'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  List,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  getStudyDayKey,
  type WordNoteRecord,
} from '@duolanguage/shared';
import { createClient } from '@/lib/supabase/client';
import { playEnglishAudio } from '@/lib/audio';
import { flushPendingNoteResults } from '@/lib/notes-queue';
import { notasEs } from '@/i18n/notas-es';
import { NotesGuestGate } from './NotesGuestGate';
import { WordNoteModal } from './WordNoteModal';

export interface NotesHomeClientProps {
  userId: string | null;
  timeZone: string;
  dayStartsAtHour: number;
  initialNotes: WordNoteRecord[];
}

export function NotesHomeClient({
  userId,
  timeZone,
  dayStartsAtHour,
  initialNotes,
}: NotesHomeClientProps) {
  const [notes, setNotes] = useState<WordNoteRecord[]>(initialNotes);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<WordNoteRecord | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    void flushPendingNoteResults();
    const onOnline = () => {
      void flushPendingNoteResults();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [userId]);

  const todayKey = useMemo(
    () => getStudyDayKey(new Date(), timeZone, dayStartsAtHour),
    [dayStartsAtHour, timeZone]
  );

  const todayNotes = useMemo(
    () =>
      notes.filter(
        (n) => getStudyDayKey(n.created_at, timeZone, dayStartsAtHour) === todayKey
      ),
    [dayStartsAtHour, notes, timeZone, todayKey]
  );

  if (!userId) {
    return <NotesGuestGate />;
  }

  const handleSaved = (saved: WordNoteRecord, mode: 'create' | 'update') => {
    setNotes((prev) => {
      if (mode === 'create') {
        return [saved, ...prev];
      }
      return prev.map((n) => (n.id === saved.id ? saved : n));
    });
  };

  const handleBulkSaved = (created: WordNoteRecord[]) => {
    setNotes((prev) => [...created, ...prev]);
  };

  const handleDelete = async (noteId: string) => {
    setOpenMenuId(null);
    const prev = notes;
    setNotes((curr) => curr.filter((n) => n.id !== noteId));
    const supabase = createClient();
    const { error } = await supabase
      .from('user_word_notes')
      .delete()
      .eq('id', noteId)
      .eq('user_id', userId);
    if (error) {
      setNotes(prev);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {notasEs.pageTitle}
        </h1>
        <p className="mt-1 text-xs font-semibold text-slate-500 sm:text-sm">
          {notasEs.home.statsLine(todayNotes.length, notes.length)}
        </p>
      </header>

      {/* 3 Big Action Buttons: stacked on mobile, 3 cards in a row from 768px */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {notes.length > 0 ? (
          <Link
            href="/notas/practicar"
            className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:flex-col md:py-5 md:text-center"
          >
            <Play aria-hidden="true" className="h-5 w-5 fill-current" />
            <span>{notasEs.home.startPractice}</span>
          </Link>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl bg-slate-200 px-5 py-3.5 text-center text-slate-500 md:py-5"
          >
            <span className="inline-flex items-center gap-2 text-sm font-extrabold">
              <Play aria-hidden="true" className="h-4 w-4" />
              <span>{notasEs.home.startPractice}</span>
            </span>
            <span className="text-[11px] font-medium">
              {notasEs.home.startPracticeEmptyHint}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setEditingNote(null);
            setModalOpen(true);
          }}
          className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-extrabold text-slate-800 shadow-2xs transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:flex-col md:py-5"
        >
          <Plus aria-hidden="true" className="h-5 w-5 text-emerald-600" />
          <span>{notasEs.home.addWord}</span>
        </button>

        <Link
          href="/notas/lista"
          className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-extrabold text-slate-800 shadow-2xs transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:flex-col md:py-5"
        >
          <List aria-hidden="true" className="h-5 w-5 text-emerald-600" />
          <span>{notasEs.home.viewFullList}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
            {notasEs.home.viewFullListCount(notes.length)}
          </span>
        </Link>
      </section>

      {/* Agregadas hoy */}
      <section aria-label={notasEs.home.addedTodayHeading}>
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          {notasEs.home.addedTodayHeading}
        </h2>

        {todayNotes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-medium text-slate-500 shadow-2xs">
            {notasEs.home.addedTodayEmpty}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-3xl border border-slate-200 bg-white shadow-2xs">
            {todayNotes.map((note) => {
              const menuOpen = openMenuId === note.id;
              return (
                <li
                  key={note.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5"
                >
                  <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-3">
                    <span className="truncate text-sm font-extrabold text-slate-900">
                      {note.word}
                    </span>
                    <span className="truncate text-right text-sm text-slate-600">
                      {note.translation}
                    </span>
                  </div>

                  <div className="relative flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => playEnglishAudio({ text: note.word })}
                      aria-label={notasEs.home.listenAria(note.word)}
                      className="flex h-12 w-12 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600"
                    >
                      <Volume2 aria-hidden="true" className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuId(menuOpen ? null : note.id)
                      }
                      aria-label={notasEs.home.moreActionsAria(note.word)}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600"
                    >
                      <MoreHorizontal aria-hidden="true" className="h-4 w-4" />
                    </button>

                    {menuOpen ? (
                      <div
                        role="menu"
                        className="absolute top-full right-0 z-30 mt-1 w-40 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuId(null);
                            setEditingNote(note);
                            setModalOpen(true);
                          }}
                          className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{notasEs.home.editAction}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleDelete(note.id)}
                          className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{notasEs.home.deleteAction}</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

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
        onBulkSaved={handleBulkSaved}
      />
    </div>
  );
}
