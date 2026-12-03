'use client';

import { readLocalPreferences, type PreferredVoice } from './preferences';

let activeAudio: HTMLAudioElement | null = null;

export function getEffectiveVoiceAccent(
  preferredVoice?: PreferredVoice
): 'en-US' | 'en-GB' {
  const voice = preferredVoice ?? readLocalPreferences().preferredVoice;
  return voice === 'uk' ? 'en-GB' : 'en-US';
}

function pickBestEnglishVoice(
  accent: 'en-US' | 'en-GB' = 'en-US'
): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;

  const targetPrefix = accent.toLowerCase();
  const accentPreferredNames =
    accent === 'en-GB'
      ? ['Google UK English', 'Daniel', 'Serena', 'Martha', 'Microsoft Libby', 'Microsoft Ryan']
      : ['Google US English', 'Samantha', 'Microsoft Aria Online', 'Microsoft Jenny Online'];

  for (const name of accentPreferredNames) {
    const match = voices.find(
      (v) => v.name.includes(name) && v.lang.toLowerCase().startsWith(targetPrefix)
    );
    if (match) return match;
  }

  for (const name of accentPreferredNames) {
    const match = voices.find((v) => v.name.includes(name));
    if (match) return match;
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === targetPrefix) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

export function stopAudio(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export interface SpeakOptions {
  text: string;
  audioAssetId?: string | null;
  slow?: boolean;
  accent?: 'en-US' | 'en-GB';
  onEnd?: () => void;
}

/**
 * Plays pre-generated MP3 from public Supabase Storage bucket `audio-lessons`
 * when `audioAssetId` is populated; falls back to browser Web Speech TTS.
 */
export function playEnglishAudio({
  text,
  audioAssetId,
  slow = false,
  accent,
  onEnd,
}: SpeakOptions): void {
  const effectiveAccent = accent ?? getEffectiveVoiceAccent();
  stopAudio();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (audioAssetId && supabaseUrl) {
    const cleanPath = audioAssetId.replace(/^\/+/, '');
    const publicUrl = `${supabaseUrl}/storage/v1/object/public/audio-lessons/${cleanPath}`;
    const audio = new Audio(publicUrl);
    audio.playbackRate = slow ? 0.75 : 1.0;
    activeAudio = audio;
    audio.onended = () => {
      activeAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      activeAudio = null;
      speakWithWebTts(text, slow, effectiveAccent, onEnd);
    };
    void audio.play().catch(() => {
      activeAudio = null;
      speakWithWebTts(text, slow, effectiveAccent, onEnd);
    });
    return;
  }

  speakWithWebTts(text, slow, effectiveAccent, onEnd);
}

export function testEnglishVoice(
  phrase: string,
  preferredVoice: PreferredVoice,
  onEnd?: () => void
): void {
  playEnglishAudio({
    text: phrase,
    accent: getEffectiveVoiceAccent(preferredVoice),
    onEnd,
  });
}

function speakWithWebTts(
  text: string,
  slow: boolean,
  accent: 'en-US' | 'en-GB',
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = accent;
  utterance.rate = slow ? 0.68 : 0.94;
  utterance.pitch = 1.0;

  const voice = pickBestEnglishVoice(accent);
  if (voice) {
    utterance.voice = voice;
  }

  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
}
