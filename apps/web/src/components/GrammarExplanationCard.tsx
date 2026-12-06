'use client';

import React from 'react';
import { Volume2 } from 'lucide-react';
import type { GrammarExampleJson } from '@duolanguage/shared';
import { playEnglishAudio } from '../lib/audio';
import { RichText } from './RichText';

export interface GrammarExplanationCardProps {
  title?: string;
  explanationMd: string;
  examples: ReadonlyArray<GrammarExampleJson>;
  className?: string;
}

export function GrammarExplanationCard({
  title,
  explanationMd,
  examples,
  className = '',
}: GrammarExplanationCardProps) {
  return (
    <article
      className={`rounded-2xl border border-slate-200 bg-slate-50/70 p-4 ${className}`}
    >
      {title ? (
        <h4 className="text-sm font-bold text-slate-900">{title}</h4>
      ) : null}

      <RichText
        markdown={explanationMd}
        className={title ? 'mt-2' : undefined}
      />

      {examples.length > 0 ? (
        <div className="mt-3 space-y-2 border-t border-slate-200/80 pt-3">
          {examples.map((ex, idx) => (
            <div
              key={`${ex.en}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 shadow-2xs"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{ex.en}</p>
                <p className="text-xs text-slate-500">{ex.es}</p>
              </div>
              <button
                type="button"
                onClick={() => playEnglishAudio({ text: ex.en })}
                aria-label={`Escuchar: ${ex.en}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}
