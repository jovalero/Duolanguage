import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { WordNoteRecord } from '@duolanguage/shared';
import { NotesHomeClient } from '../components/NotesHomeClient';
import { NotesListClient } from '../components/NotesListClient';
import { WordNoteModal } from '../components/WordNoteModal';
import { NotePracticeFeedbackPanel } from '../components/NotesPracticeClient';

const sampleNote: WordNoteRecord = {
  id: 'note-1',
  word: 'excuse me',
  translation: 'disculpa, con permiso',
  example: 'Excuse me, where is the station?',
  times_correct: 2,
  times_wrong: 1,
  streak_correct: 1,
  last_practiced_at: null,
  created_at: new Date().toISOString(),
};

const noop = () => undefined;

describe('Notas UI components', () => {
  it('renders NotesHomeClient empty and populated states', () => {
    const emptyHtml = renderToStaticMarkup(
      <NotesHomeClient
        userId="u1"
        timeZone="America/Argentina/Buenos_Aires"
        dayStartsAtHour={4}
        initialNotes={[]}
      />
    );
    assert.match(emptyHtml, /Agrega tu primera palabra para practicar/);
    assert.match(emptyHtml, /Todavía no agregaste palabras hoy/);

    const populatedHtml = renderToStaticMarkup(
      <NotesHomeClient
        userId="u1"
        timeZone="America/Argentina/Buenos_Aires"
        dayStartsAtHour={4}
        initialNotes={[sampleNote]}
      />
    );
    assert.match(populatedHtml, /excuse me/);
    assert.match(populatedHtml, /disculpa, con permiso/);
    assert.match(populatedHtml, /Iniciar práctica/);
  });

  it('renders WordNoteModal with Save and Save & Add Another buttons', () => {
    const html = renderToStaticMarkup(
      <WordNoteModal
        open={true}
        userId="u1"
        existingNotes={[]}
        onClose={noop}
        onSaved={noop}
      />
    );
    assert.match(html, /Palabra en inglés/);
    assert.match(html, /Traducción en español/);
    assert.match(html, /Guardar y agregar otra/);
  });

  it('renders NotesListClient with two columns and search/filter controls', () => {
    const html = renderToStaticMarkup(
      <NotesListClient
        userId="u1"
        timeZone="America/Argentina/Buenos_Aires"
        dayStartsAtHour={4}
        initialNotes={[sampleNote]}
      />
    );
    assert.match(html, /Mis palabras/);
    assert.match(html, /Inglés/);
    assert.match(html, /Español/);
    assert.match(html, /Últimos 7 días/);
    assert.match(html, /Difíciles/);
  });

  it('renders all 3 practice feedback states: ¡Good!, Casi, and Incorrecto', () => {
    const goodHtml = renderToStaticMarkup(
      <NotePracticeFeedbackPanel
        note={sampleNote}
        typedAnswer="disculpa"
        dontKnow={false}
        direction="en-es"
        onSpeakWord={noop}
        result={{
          status: 'correct',
          isAccepted: true,
          matchedExpected: 'disculpa',
          allAccepted: ['disculpa', 'con permiso'],
          accentOnlyDiff: false,
        }}
      />
    );
    assert.match(goodHtml, /¡Good!/);

    const nearHtml = renderToStaticMarkup(
      <NotePracticeFeedbackPanel
        note={sampleNote}
        typedAnswer="disclpa"
        dontKnow={false}
        direction="en-es"
        onSpeakWord={noop}
        result={{
          status: 'near',
          isAccepted: true,
          matchedExpected: 'disculpa',
          allAccepted: ['disculpa', 'con permiso'],
          accentOnlyDiff: false,
        }}
      />
    );
    assert.match(nearHtml, /Casi: se escribe «disculpa»/);

    const wrongHtml = renderToStaticMarkup(
      <NotePracticeFeedbackPanel
        note={sampleNote}
        typedAnswer="hola"
        dontKnow={false}
        direction="en-es"
        onSpeakWord={noop}
        result={{
          status: 'wrong',
          isAccepted: false,
          matchedExpected: 'disculpa',
          allAccepted: ['disculpa', 'con permiso'],
          accentOnlyDiff: false,
        }}
      />
    );
    assert.match(wrongHtml, /Incorrecto/);
  });
});
