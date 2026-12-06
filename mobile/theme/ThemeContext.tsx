import React, { createContext, useContext, useCallback, useMemo, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Colors, type ColorScheme, READER_THEMES, type ReaderThemePalette } from './Colors';
import { useSettingsStore, type AppThemeOption } from '@/state/settingsStore';

export type ThemeColors = { [K in keyof typeof Colors.dark]: string };

export interface ThemeContextValue {
  scheme: ColorScheme;
  appTheme: AppThemeOption;
  colors: ThemeColors;
  setScheme: (scheme: ColorScheme) => void;
  setAppThemeMode: (mode: AppThemeOption) => void;
  toggleScheme: () => void;
  getReaderPalette: (themeName: string) => ReaderThemePalette;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  // The persisted preference is the source of truth. Previously the scheme was
  // local state seeded to 'dark' and only ever set imperatively, so the saved
  // choice was silently lost on every app restart.
  const appTheme = useSettingsStore((state) => state.appTheme);
  const accentColor = useSettingsStore((state) => state.accentColor);
  const setAppTheme = useSettingsStore((state) => state.setAppTheme);
  const accessibility = useSettingsStore((state) => state.accessibility);

  const scheme: ColorScheme =
    appTheme === 'system'
      ? systemScheme === 'light'
        ? 'light'
        : 'dark'
      : appTheme === 'light'
      ? 'light'
      : 'dark';

  const setScheme = useCallback(
    (next: ColorScheme) => {
      void setAppTheme(next as AppThemeOption);
    },
    [setAppTheme]
  );

  const setAppThemeMode = useCallback(
    (mode: AppThemeOption) => {
      void setAppTheme(mode);
    },
    [setAppTheme]
  );

  const toggleScheme = useCallback(() => {
    void setAppTheme(scheme === 'dark' ? 'light' : 'dark');
  }, [scheme, setAppTheme]);

  const getReaderPalette = useCallback(
    (themeName: string): ReaderThemePalette => {
      return READER_THEMES[themeName] || READER_THEMES.sepia;
    },
    []
  );

  const value: ThemeContextValue = useMemo(() => {
    const baseColors = Colors[scheme] as ThemeColors;
    const isCustomAccent = /^#[\da-f]{6}$/i.test(accentColor) && accentColor.toUpperCase() !== '#EEECF8';
    const resolvedAccent = isCustomAccent ? accentColor : baseColors.accent;
    const baseWithAccent = {
      ...baseColors,
      accent: resolvedAccent,
      accentSoft: isCustomAccent ? `${resolvedAccent}26` : baseColors.accentSoft,
      accentPressed: baseColors.accentPressed,
      accentForeground: (() => {
        const hex = resolvedAccent.slice(1);
        const channels = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
        const luminance = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
          .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
        return luminance > 0.42 ? '#1A1A1D' : '#FFFFFF';
      })(),
    };
    const computedColors = accessibility.highContrast
      ? {
          ...baseWithAccent,
          border: scheme === 'dark' ? '#888892' : '#6A6A64',
          borderSubtle: scheme === 'dark' ? '#62626C' : '#8A8A84',
          textSecondary: scheme === 'dark' ? '#E6E6E0' : '#262624',
          textMuted: scheme === 'dark' ? '#B8B8B0' : '#52524E',
        }
      : baseWithAccent;

    return {
      scheme,
      appTheme,
      colors: computedColors,
      setScheme,
      setAppThemeMode,
      toggleScheme,
      getReaderPalette,
    };
  }, [scheme, appTheme, accentColor, accessibility.highContrast, setScheme, setAppThemeMode, toggleScheme, getReaderPalette]);

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeContext must be used within a ThemeProvider');
  }
  return context;
}
