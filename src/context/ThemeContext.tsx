'use client';

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { logger } from '@/lib/logger';
import {
  applyThemeClass,
  parseThemePreference,
  resolveTheme,
  THEME_CHANGED_KEY,
  THEME_STORAGE_KEY,
  type ThemeName,
  type ThemePreference,
} from '@/lib/theme';

const AUTO_THEME_CHECK_MS = 60_000;

type Theme = ThemePreference;

interface ThemeContextType {
  theme: Theme;
  actualTheme: ThemeName;
  isDay: boolean;
  setTheme: (theme: Theme) => void;
  colors: {
    primary: string;
    secondary: string;
    background: string;
    text: string;
    formBg: string;
    inputBg: string;
    inputBorder: string;
    tabActive: string;
    tabInactive: string;
    buttonHover: string;
    divider: string;
  };
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

function getStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'auto';
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch (error) {
    logger.warn('Error reading theme from localStorage', { error: String(error) });
    return 'auto';
  }
}

function setStoredTheme(theme: Theme): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    localStorage.setItem(THEME_CHANGED_KEY, Date.now().toString());
  } catch (error) {
    logger.warn('Error saving theme to localStorage', { error: String(error) });
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('auto');
  const [actualTheme, setActualTheme] = useState<ThemeName>('day');
  const [mounted, setMounted] = useState(false);

  const applyPreference = useCallback((preference: Theme): void => {
    const resolved = resolveTheme(preference, new Date().getHours());
    setThemeState(preference);
    setActualTheme(resolved);
    applyThemeClass(document.documentElement, resolved);
  }, []);

  useEffect(() => {
    applyPreference(getStoredTheme());
    setMounted(true);
  }, [applyPreference]);

  useEffect(() => {
    if (!mounted || theme !== 'auto') return;
    const interval = setInterval(() => applyPreference('auto'), AUTO_THEME_CHECK_MS);
    return () => clearInterval(interval);
  }, [theme, mounted, applyPreference]);

  const setTheme = (newTheme: Theme): void => {
    setStoredTheme(newTheme);
    applyPreference(newTheme);
  };

  useEffect(() => {
    if (!mounted) return;
    const handleStorageChange = (e: StorageEvent): void => {
      if (e.key === THEME_CHANGED_KEY) applyPreference(getStoredTheme());
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [mounted, applyPreference]);

  // Generate colors based on actual theme
  const isDay = actualTheme === 'day';
  const colors = {
    primary: 'rgb(var(--ink-rgb))',
    secondary: 'rgb(var(--canvas-rgb))',
    background: 'rgb(var(--canvas-rgb))',
    text: 'rgb(var(--ink-rgb))',
    formBg: 'rgb(var(--canvas-rgb))',
    inputBg: 'rgb(var(--field-rgb))',
    inputBorder: 'rgb(var(--ink-rgb))',
    tabActive: 'rgb(var(--ink-rgb))',
    tabInactive: 'rgb(var(--canvas-rgb))',
    buttonHover: 'rgb(var(--ink-hover-rgb))',
    divider: 'rgb(var(--ink-rgb) / 0.1)',
  };

  // Don't render until mounted to avoid hydration issues
  if (!mounted) {
    return null;
  }

  return (
    <ThemeContext.Provider value={{
      theme,
      actualTheme,
      isDay,
      setTheme,
      colors
    }}>
      {children}
    </ThemeContext.Provider>
  );
}