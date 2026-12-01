import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'dark' | 'light';

const dark = {
  mode: 'dark' as ThemeMode,
  bg: '#070B14',
  bgAccent: '#0E1629',
  card: '#111827',
  cardElevated: '#162033',
  cardBorder: 'rgba(148, 163, 184, 0.14)',
  text: '#F8FAFC',
  sub: '#94A3B8',
  faint: '#64748B',
  border: 'rgba(148, 163, 184, 0.12)',
  grid: 'rgba(148, 163, 184, 0.10)',
  input: '#0B1220',
  primary: '#38BDF8',
  accent: '#A78BFA',
  green: '#34D399',
  red: '#FB7185',
  amber: '#FBBF24',
  chip: 'rgba(148, 163, 184, 0.12)',
  goodBg: 'rgba(52, 211, 153, 0.16)',
  badBg: 'rgba(251, 113, 133, 0.16)',
  tabBarBg: 'rgba(17, 24, 39, 0.94)',
  tabBarBorder: 'rgba(148, 163, 184, 0.18)',
  tabActiveBg: 'rgba(56, 189, 248, 0.16)',
};

const light: typeof dark = {
  mode: 'light' as ThemeMode,
  bg: '#F1F5F9',
  bgAccent: '#E2E8F0',
  card: '#FFFFFF',
  cardElevated: '#FFFFFF',
  cardBorder: 'rgba(15, 23, 42, 0.06)',
  text: '#0F172A',
  sub: '#475569',
  faint: '#94A3B8',
  border: 'rgba(15, 23, 42, 0.08)',
  grid: 'rgba(15, 23, 42, 0.07)',
  input: '#F8FAFC',
  primary: '#2563EB',
  accent: '#7C3AED',
  green: '#10B981',
  red: '#EF4444',
  amber: '#F59E0B',
  chip: '#EEF2F6',
  goodBg: '#DCFCE7',
  badBg: '#FEE2E2',
  tabBarBg: 'rgba(255, 255, 255, 0.95)',
  tabBarBorder: 'rgba(15, 23, 42, 0.08)',
  tabActiveBg: 'rgba(37, 99, 235, 0.12)',
};

export type Theme = typeof dark;

const ThemeCtx = createContext<{ theme: Theme; toggleTheme: () => void }>({
  theme: dark,
  toggleTheme: () => {},
});

const STORAGE_KEY = 'pref:theme_mode';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('dark');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((v) => {
      if (v === 'light' || v === 'dark') setMode(v);
    });
  }, []);

  const toggleTheme = () => {
    setMode((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      return next;
    });
  };

  return <ThemeCtx.Provider value={{ theme: mode === 'dark' ? dark : light, toggleTheme }}>{children}</ThemeCtx.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeCtx).theme;
}

export function useThemeControl() {
  return useContext(ThemeCtx);
}

/** 霓虹运动风图表配色 */
export const CHART = {
  resting: '#A78BFA',
  active: '#FBBF24',
  intake: '#38BDF8',
  deficitPos: '#34D399',
  deficitNeg: '#FB7185',
  protein: '#34D399',
  carbs: '#FBBF24',
  ref: '#94A3B8',
  weight: '#A78BFA',
  ma: '#38BDF8',
  bodyFat: '#FB7185',
  lean: '#34D399',
  fatMass: '#FB7185',
};
