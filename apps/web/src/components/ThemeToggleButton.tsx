'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  applyThemePreference,
  readLocalPreferences,
  subscribeLocalPreferences,
  toggleThemePreference,
  type ThemeMode,
} from '@/lib/preferences';
import { es } from '@/i18n/es';

export interface ThemeToggleButtonProps {
  variant?: 'icon' | 'menu-item';
  className?: string;
  onToggle?: (nextTheme: ThemeMode) => void;
}

export function ThemeToggleButton({
  variant = 'icon',
  className = '',
  onToggle,
}: ThemeToggleButtonProps) {
  const [theme, setTheme] = useState<ThemeMode>('light');

  useEffect(() => {
    const initial = readLocalPreferences().theme;
    setTheme(initial);
    applyThemePreference(initial);
    return subscribeLocalPreferences((prefs) => {
      setTheme(prefs.theme);
    });
  }, []);

  const isDark = theme === 'dark';

  const handleClick = () => {
    const next = toggleThemePreference();
    setTheme(next);
    onToggle?.(next);
  };

  if (variant === 'menu-item') {
    return (
      <button
        role="menuitemcheckbox"
        aria-checked={isDark}
        type="button"
        onClick={handleClick}
        className={`flex min-h-11 w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600 ${className}`}
      >
        <span className="flex items-center gap-2.5">
          {isDark ? (
            <Sun aria-hidden="true" className="h-4 w-4 text-amber-500" />
          ) : (
            <Moon aria-hidden="true" className="h-4 w-4 text-slate-500" />
          )}
          <span>{es.header.darkModeLabel}</span>
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
            isDark
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          {isDark ? es.header.darkModeOn : es.header.darkModeOff}
        </span>
      </button>
    );
  }

  const label = isDark ? es.header.darkModeDisable : es.header.darkModeEnable;

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={label}
      title={label}
      aria-pressed={isDark}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-95 ${className}`}
    >
      {isDark ? (
        <Sun aria-hidden="true" className="h-5 w-5 text-amber-400" />
      ) : (
        <Moon aria-hidden="true" className="h-5 w-5" />
      )}
    </button>
  );
}
