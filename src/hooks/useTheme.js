import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'haberportali_theme';

function readInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export function applyThemeToDom(theme) {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

export function useTheme() {
  const [theme, setTheme] = useState(() => readInitialTheme());

  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    const sync = () => setTheme(readInitialTheme());
    window.addEventListener('theme-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('theme-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleTheme = useCallback(() => {
    const current = readInitialTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
    applyThemeToDom(next);
    setTheme(next);
    window.dispatchEvent(new Event('theme-change'));
  }, []);

  return { theme, isDark: theme === 'dark', toggleTheme };
}
