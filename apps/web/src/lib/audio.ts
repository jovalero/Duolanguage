'use client';

import { readLocalPreferences, type PreferredVoice } from './preferences';

let activeAudio: HTMLAudioElement | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let pendingSpeakTimer: number | null = null;
let startWatchdogTimer: number | null = null;
let voicesWarmed = false;

export function isIosDevice(
  userAgent?: string,
  platform?: string,
  maxTouchPoints?: number
): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/iphone|ipad|ipod/i.test(ua)) {
    return true;
  }
  const plat =
    platform ?? (typeof navigator !== 'undefined' ? navigator.platform : '');
  const touchPoints =
    maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0);
  return plat === 'MacIntel' && touchPoints > 1;
}

function clearStartWatchdog(): void {
  if (startWatchdogTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(startWatchdogTimer);
    startWatchdogTimer = null;
  }
}

function getTtsErrorMessage(errCode: string, isIos: boolean): string {
  if (errCode === 'not-allowed') {
    return isIos
      ? 'Toca el botón verde para activar la voz en tu iPhone (revisa también el interruptor lateral de silencio).'
      : 'Toca el botón verde para activar el sonido en este dispositivo.';
  }
  return isIos
    ? 'Sin sonido en iPhone: desactiva el modo silencio (interruptor lateral) y vuelve a tocar el botón verde.'
    : 'No se pudo reproducir la voz en este navegador. Revisa el volumen o Configuración › Audio.';
}

export function warmUpSpeechVoices(): void {
  if (voicesWarmed || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  voicesWarmed = true;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // Ignore browser quirks
  }
}

export function getEffectiveVoiceAccent(
  preferredVoice?: PreferredVoice
): 'en-US' | 'en-GB' {
  const voice = preferredVoice ?? readLocalPreferences().preferredVoice;
  return voice === 'uk' ? 'en-GB' : 'en-US';
}

function normVoiceLang(lang: string | undefined): string {
  return (lang ?? '').replace(/_/g, '-').toLowerCase();
}

export interface VoiceCandidate {
  name: string;
  lang: string;
  localService: boolean;
}

export function selectVoiceFromList<T extends VoiceCandidate>(
  voices: readonly T[],
  accent: 'en-US' | 'en-GB' = 'en-US'
): T | null {
  if (voices.length === 0) return null;

  const target = accent.toLowerCase();
  const localPreferredNames =
    accent === 'en-GB'
      ? ['Daniel', 'Serena', 'Martha', 'Microsoft Hazel', 'Microsoft George', 'Microsoft Susan']
      : ['Samantha', 'Alex', 'Microsoft Zira', 'Microsoft David', 'Microsoft Mark'];

  // 1. Prefer offline/local voices for exact accent first (avoid blocked remote voices)
  for (const name of localPreferredNames) {
    const match = voices.find(
      (v) => v.localService && normVoiceLang(v.lang).startsWith(target) && v.name.includes(name)
    );
    if (match) return match;
  }

  const anyLocalExact = voices.find(
    (v) => v.localService && normVoiceLang(v.lang) === target
  );
  if (anyLocalExact) return anyLocalExact;

  const anyLocalTargetPrefix = voices.find(
    (v) => v.localService && normVoiceLang(v.lang).startsWith(target)
  );
  if (anyLocalTargetPrefix) return anyLocalTargetPrefix;

  const anyLocalEnglish = voices.find(
    (v) => v.localService && normVoiceLang(v.lang).startsWith('en')
  );
  if (anyLocalEnglish) return anyLocalEnglish;

  // 2. Fallback to any matching accent voice (including network voices)
  return (
    voices.find((v) => normVoiceLang(v.lang) === target) ||
    voices.find((v) => normVoiceLang(v.lang).startsWith(target)) ||
    voices.find((v) => normVoiceLang(v.lang).startsWith('en')) ||
    null
  );
}

export function pickBestEnglishVoice(
  accent: 'en-US' | 'en-GB' = 'en-US'
): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  return selectVoiceFromList(window.speechSynthesis.getVoices(), accent);
}

/**
 * Stops active HTMLAudio / SpeechSynthesis playback.
 * Returns true when an active SpeechSynthesis utterance was cancelled so callers
 * can defer the next `.speak()` call by one tick to avoid Chromium's cancel+speak bug.
 */
export function stopAudio(): boolean {
  clearStartWatchdog();
  if (pendingSpeakTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }

  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }

  let cancelledSpeech = false;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        cancelledSpeech = true;
      }
    } catch {
      // Ignore speechSynthesis errors
    }
  }
  activeUtterance = null;
  return cancelledSpeech;
}

export interface SpeakOptions {
  text: string;
  audioAssetId?: string | null;
  slow?: boolean;
  accent?: 'en-US' | 'en-GB';
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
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
  onStart,
  onEnd,
  onError,
}: SpeakOptions): void {
  warmUpSpeechVoices();
  const effectiveAccent = accent ?? getEffectiveVoiceAccent();
  const cancelledSpeech = stopAudio();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (audioAssetId && supabaseUrl) {
    const cleanPath = audioAssetId.replace(/^\/+/, '');
    const publicUrl = `${supabaseUrl}/storage/v1/object/public/audio-lessons/${cleanPath}`;
    const audio = new Audio(publicUrl);
    audio.playbackRate = slow ? 0.75 : 1.0;
    activeAudio = audio;
    audio.onplay = () => onStart?.();
    audio.onended = () => {
      activeAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      activeAudio = null;
      speakWithWebTts(text, slow, effectiveAccent, false, onStart, onEnd, onError);
    };
    void audio.play().catch(() => {
      activeAudio = null;
      speakWithWebTts(text, slow, effectiveAccent, false, onStart, onEnd, onError);
    });
    return;
  }

  speakWithWebTts(
    text,
    slow,
    effectiveAccent,
    cancelledSpeech,
    onStart,
    onEnd,
    onError
  );
}

export function testEnglishVoice(
  phrase: string,
  preferredVoice: PreferredVoice,
  onEnd?: () => void,
  onError?: (message: string) => void
): void {
  playEnglishAudio({
    text: phrase,
    accent: getEffectiveVoiceAccent(preferredVoice),
    onEnd,
    onError,
  });
}

function speakWithWebTts(
  text: string,
  slow: boolean,
  accent: 'en-US' | 'en-GB',
  delayAfterCancel: boolean,
  onStart?: () => void,
  onEnd?: () => void,
  onError?: (message: string) => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError?.('Tu navegador no soporta audio por voz.');
    onEnd?.();
    return;
  }

  const trimmed = text.trim();
  if (!trimmed) {
    onEnd?.();
    return;
  }

  const isIos = isIosDevice();

  const dispatch = (useSpecificVoice: boolean, retriedFallback: boolean) => {
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // Ignore resume quirk
    }

    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = accent;
    utterance.rate = slow ? 0.7 : 0.95;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    let selectedVoice: SpeechSynthesisVoice | null = null;
    if (useSpecificVoice) {
      selectedVoice = pickBestEnglishVoice(accent);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
    }

    let started = false;
    let settled = false;
    activeUtterance = utterance;
    clearStartWatchdog();

    utterance.onstart = () => {
      if (settled || activeUtterance !== utterance) return;
      started = true;
      clearStartWatchdog();
      onStart?.();
    };

    utterance.onend = () => {
      clearStartWatchdog();
      const isCurrent = activeUtterance === utterance;
      if (isCurrent) {
        activeUtterance = null;
      }
      if (settled || !isCurrent) return;
      settled = true;
      onEnd?.();
    };

    utterance.onerror = (event) => {
      clearStartWatchdog();
      const isCurrent = activeUtterance === utterance;
      if (isCurrent) {
        activeUtterance = null;
      }
      if (settled || !isCurrent) return;

      const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error ?? '';
      if (errCode === 'canceled' || errCode === 'interrupted') {
        settled = true;
        return;
      }
      if (selectedVoice && !retriedFallback) {
        // Retry once letting OS/browser pick its default voice for `lang`
        settled = true;
        dispatch(false, true);
        return;
      }
      settled = true;
      onError?.(getTtsErrorMessage(errCode, isIos));
      onEnd?.();
    };

    const watchdogMs = isIos ? 1200 : 1800;
    startWatchdogTimer = window.setTimeout(() => {
      startWatchdogTimer = null;
      if (settled || started || activeUtterance !== utterance) {
        return;
      }
      const synth = window.speechSynthesis;
      if (synth.speaking) {
        // Browser is actively speaking without having fired `onstart`.
        return;
      }
      try {
        if (synth.pending) {
          synth.cancel();
        }
      } catch {
        // Ignore cancel failure on stalled queue
      }
      if (selectedVoice && !retriedFallback) {
        settled = true;
        dispatch(false, true);
        return;
      }
      settled = true;
      if (activeUtterance === utterance) {
        activeUtterance = null;
      }
      onError?.(getTtsErrorMessage('stalled', isIos));
      onEnd?.();
    }, watchdogMs);

    window.speechSynthesis.speak(utterance);
  };

  // Defer only off iOS to work around Chromium's cancel+speak bug;
  // iOS Safari/PWA drops `.speak()` unless invoked synchronously in the tap gesture.
  if (delayAfterCancel && !isIos) {
    pendingSpeakTimer = window.setTimeout(() => {
      pendingSpeakTimer = null;
      dispatch(true, false);
    }, 40);
    return;
  }

  dispatch(true, false);
}
