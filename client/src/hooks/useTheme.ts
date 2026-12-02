import { useCallback, useEffect, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

const readPref = (): ThemePref => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
};

const apply = (dark: boolean, animate: boolean) => {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 250);
  }
  root.classList.toggle('dark', dark);
};

// Тема: вибір користувача зберігається в localStorage; «system» стежить за ОС.
export const useTheme = () => {
  const [pref, setPref] = useState<ThemePref>(readPref);
  const [systemDark, setSystemDark] = useState(() => media().matches);
  const isDark = pref === 'dark' || (pref === 'system' && systemDark);

  useEffect(() => {
    const m = media();
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    m.addEventListener('change', onChange);
    return () => m.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    apply(isDark, document.documentElement.classList.contains('dark') !== isDark);
  }, [isDark]);

  const toggle = useCallback(() => {
    const next: ThemePref = isDark ? 'light' : 'dark';
    // Якщо вибір збігається з ОС — повертаємось до «system».
    const value: ThemePref = next === (systemDark ? 'dark' : 'light') ? 'system' : next;
    try {
      if (value === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* приватний режим — просто не зберігаємо */
    }
    setPref(value);
  }, [isDark, systemDark]);

  return { isDark, toggle };
};
