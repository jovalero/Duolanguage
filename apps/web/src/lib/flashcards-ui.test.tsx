import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FlipStudyBody,
  FsrsFourRatingButtons,
  StudyHeaderBar,
  WriteStudyBody,
} from '../components/FlashcardsStudyClient';
import type { FlashcardVocabItem } from './flashcards-server';
import { gradeWrittenFlashcardAnswer } from './flashcards';

const samplePhraseVocab: FlashcardVocabItem = {
  id: 'v-excuse-me',
  lemma: 'excuse me',
  translation: 'disculpa / con permiso',
  pos_type: 'phrase',
  example_en: 'Excuse me, where is the station?',
  example_es: 'Disculpa, ¿dónde está la estación?',
  audio_asset_id: null,
  lessonIds: ['l-1'],
  unitIds: ['u-1'],
  firstLessonSlug: 'u1-l1',
  isStarterLesson: true,
};

const sampleNounVocab: FlashcardVocabItem = {
  id: 'v-apartment',
  lemma: 'apartment',
  translation: 'departamento',
  pos_type: 'noun',
  example_en: 'My apartment is near the park.',
  example_es: 'Mi departamento está cerca del parque.',
  audio_asset_id: null,
  lessonIds: ['l-2'],
  unitIds: ['u-1'],
  firstLessonSlug: 'u1-l2',
  isStarterLesson: false,
};

const noop = () => undefined;

describe('FlashcardsStudyClient component views', () => {
  it('renders Flip flow front and back with example sentence directly visible and 4 FSRS rating buttons', () => {
    const frontHtml = renderToStaticMarkup(
      <FlipStudyBody
        vocab={samplePhraseVocab}
        revealed={false}
        showExampleFront={false}
        isMarked={false}
        onReveal={noop}
        onSpeakWord={noop}
        onSpeakExample={noop}
      />
    );

    assert.ok(frontHtml.includes('excuse me'));
    assert.ok(!frontHtml.includes('disculpa / con permiso'));
    assert.ok(!frontHtml.includes('Ver oración de contexto'));

    const backHtml = renderToStaticMarkup(
      <div>
        <FlipStudyBody
          vocab={samplePhraseVocab}
          revealed={true}
          showExampleFront={false}
          isMarked={true}
          onReveal={noop}
          onSpeakWord={noop}
          onSpeakExample={noop}
        />
        <FsrsFourRatingButtons
          intervals={{ 1: '<1 min', 2: '6 min', 3: '1 d', 4: '4 d' }}
          onRate={noop}
        />
      </div>
    );

    assert.ok(backHtml.includes('disculpa / con permiso'));
    assert.ok(backHtml.includes('Expresión'));
    assert.ok(backHtml.includes('Excuse me, where is the station?'));
    assert.ok(backHtml.includes('Disculpa, ¿dónde está la estación?'));
    assert.ok(backHtml.includes('Marcada'));
    assert.ok(backHtml.includes('Otra vez'));
    assert.ok(backHtml.includes('&lt;1 min'));
    assert.ok(backHtml.includes('Difícil'));
    assert.ok(backHtml.includes('Bien'));
    assert.ok(backHtml.includes('Fácil'));
    assert.ok(backHtml.includes('4 d'));
  });

  it('renders Write flow prompt (with multi-word hint) and all 4 outcomes: Correcto, Casi, Incorrecto, and No lo sé', () => {
    // 0. Prompt view indicates 2-word expression
    const promptHtml = renderToStaticMarkup(
      <WriteStudyBody
        vocab={samplePhraseVocab}
        typedAnswer=""
        showExampleFront={false}
        hintText={null}
        outcome={null}
        isMarked={false}
        onChangeInput={noop}
        onSubmitCheck={noop}
        onRequestHint={noop}
        onSpeakWord={noop}
      />
    );
    assert.match(promptHtml, /Escribe en inglés/);
    assert.match(promptHtml, /Expresión de 2 palabras/);
    assert.match(promptHtml, /Pista/);

    // 1. Correcto
    const perfectGrade = gradeWrittenFlashcardAnswer(
      'apartment',
      'apartment',
      'noun'
    );
    const correctHtml = renderToStaticMarkup(
      <WriteStudyBody
        vocab={sampleNounVocab}
        typedAnswer="apartment"
        showExampleFront={false}
        hintText={null}
        outcome={{
          grade: perfectGrade,
          dontKnow: false,
          usedHint: false,
          autoRating: 3,
        }}
        isMarked={false}
        onChangeInput={noop}
        onSubmitCheck={noop}
        onRequestHint={noop}
        onSpeakWord={noop}
      />
    );
    assert.match(correctHtml, /aria-live="polite"/);
    assert.match(correctHtml, /Correcto/);
    assert.match(correctHtml, /My apartment is near the park\./);

    // 2. Casi (minor typo highlighted)
    const nearGrade = gradeWrittenFlashcardAnswer(
      'apartmant',
      'apartment',
      'noun'
    );
    const nearHtml = renderToStaticMarkup(
      <WriteStudyBody
        vocab={sampleNounVocab}
        typedAnswer="apartmant"
        showExampleFront={false}
        hintText={null}
        outcome={{
          grade: nearGrade,
          dontKnow: false,
          usedHint: false,
          autoRating: 3,
        }}
        isMarked={false}
        onChangeInput={noop}
        onSubmitCheck={noop}
        onRequestHint={noop}
        onSpeakWord={noop}
      />
    );
    assert.match(nearHtml, /Casi: la respuesta es «apartment»/);
    assert.match(nearHtml, /<mark/);

    // 3. Incorrecto (diff highlighted)
    const wrongGrade = gradeWrittenFlashcardAnswer(
      'house',
      'apartment',
      'noun'
    );
    const wrongHtml = renderToStaticMarkup(
      <WriteStudyBody
        vocab={sampleNounVocab}
        typedAnswer="house"
        showExampleFront={false}
        hintText={null}
        outcome={{
          grade: wrongGrade,
          dontKnow: false,
          usedHint: false,
          autoRating: 1,
        }}
        isMarked={false}
        onChangeInput={noop}
        onSubmitCheck={noop}
        onRequestHint={noop}
        onSpeakWord={noop}
      />
    );
    assert.match(wrongHtml, /Incorrecto/);
    assert.match(wrongHtml, /Escribiste/);
    assert.match(wrongHtml, /Respuesta correcta/);

    // 4. "No lo sé" (same as error, without comparing user text)
    const dontKnowHtml = renderToStaticMarkup(
      <WriteStudyBody
        vocab={sampleNounVocab}
        typedAnswer=""
        showExampleFront={false}
        hintText={null}
        outcome={{
          grade: wrongGrade,
          dontKnow: true,
          usedHint: false,
          autoRating: 1,
        }}
        isMarked={false}
        onChangeInput={noop}
        onSubmitCheck={noop}
        onRequestHint={noop}
        onSpeakWord={noop}
      />
    );
    assert.match(dontKnowHtml, /Incorrecto/);
    assert.ok(!dontKnowHtml.includes('Escribiste:'));
    assert.match(dontKnowHtml, /apartment/);
  });

  it('renders StudyHeaderBar with progress bar, underlined active counter, and ⋯ menu options', () => {
    const html = renderToStaticMarkup(
      <StudyHeaderBar
        doneCount={3}
        totalCount={10}
        counts={{
          newCount: 4,
          learningCount: 2,
          reviewCount: 1,
          totalToday: 7,
        }}
        activeBucket="learning"
        menuOpen={true}
        canUndo={true}
        isMarked={false}
        lessonSlug="u1-l1"
        onExit={noop}
        onToggleMenu={noop}
        onUndo={noop}
        onBury={noop}
        onSuspend={noop}
        onToggleMark={noop}
        onOpenSettings={noop}
      />
    );

    assert.match(html, /3 \/ 10/);
    // Learning counter has data-active="true" and underline class
    assert.match(
      html,
      /data-active="true"[^>]*>Aprendiendo 2/
    );
    // Menu options inside ⋯
    assert.match(html, /Deshacer/);
    assert.match(html, /Dejar para mañana/);
    assert.match(html, /Suspender/);
    assert.match(html, /Marcar/);
    assert.match(html, /Ver lección/);
    assert.match(html, /Ajustes de estudio/);
  });
});
