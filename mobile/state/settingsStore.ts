/**
 * Lirune Reader Mobile — Settings State Store (Zustand)
 * Single source of truth for: App Theme, Accent, Reader Defaults, Accessibility, and Storage SAF authorization.
 */

import { create } from 'zustand';
import {
  ReaderSettings,
  DEFAULT_READER_SETTINGS,
  AccessibilitySettings,
  DEFAULT_ACCESSIBILITY,
  AppThemeOption,
  validateReaderSettings,
  validateAccessibilitySettings,
  validateAppTheme,
} from '@/models/Book';
import { getBookRepository } from '@/repositories';
import { logger } from '@/utils/logger';
import { ttsService } from '@/services/tts/TtsService';
import {
  type LanguagePreference,
  normalizeLanguagePreference,
  setLanguagePreference,
} from '@/i18n';

const TAG = 'SettingsStore';

export type { AppThemeOption, AccessibilitySettings };
export { DEFAULT_ACCESSIBILITY, validateReaderSettings, validateAccessibilitySettings, validateAppTheme };

interface SettingsState {
  appTheme: AppThemeOption;
  accentColor: string;
  language: LanguagePreference;
  readerSettings: ReaderSettings;
  profiles: Record<string, ReaderSettings>;
  accessibility: AccessibilitySettings;
  lastAuthorizedFolderUri: string | null;
  /** Every folder the user authorised with Scan Folder; all are re-scanned. */
  authorizedFolderUris: string[];
  /**
   * True once the user chose "Not now" on the All files access explanation, so
   * the dialog is not shown on every tap of Scan Phone. The Settings screen's
   * explicit "Enable full scan" row resets it.
   */
  scanAccessDismissed: boolean;
  hasCompletedWelcome: boolean;
  /**
   * True once the storage-permission prompt (shown after intro) has been seen.
   * Prevents showing it again on every cold launch.
   */
  hasSeenPermissionPrompt: boolean;
  isLoaded: boolean;

  // Actions
  loadSettings: () => Promise<void>;
  setAppTheme: (theme: AppThemeOption) => Promise<void>;
  setAccentColor: (color: string) => Promise<void>;
  setLanguage: (language: LanguagePreference) => Promise<void>;
  updateReaderSettings: (partial: Partial<ReaderSettings>) => Promise<void>;
  resetReaderSettings: () => Promise<void>;
  updateAccessibility: (partial: Partial<AccessibilitySettings>) => Promise<void>;
  setLastAuthorizedFolderUri: (uri: string | null) => Promise<void>;
  addAuthorizedFolderUri: (uri: string) => Promise<void>;
  removeAuthorizedFolderUri: (uri: string) => Promise<void>;
  setScanAccessDismissed: (dismissed: boolean) => Promise<void>;
  setHasCompletedWelcome: (completed: boolean) => Promise<void>;
  setHasSeenPermissionPrompt: (seen: boolean) => Promise<void>;
  // New profile actions
  saveProfile: (name: string) => Promise<void>;
  loadProfile: (name: string) => Promise<void>;
  deleteProfile: (name: string) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  appTheme: 'system',
  accentColor: '#EEECF8',
  language: 'system',
  readerSettings: DEFAULT_READER_SETTINGS,
  accessibility: DEFAULT_ACCESSIBILITY,
  lastAuthorizedFolderUri: null,
  authorizedFolderUris: [],
  profiles: {} as Record<string, ReaderSettings>,
  scanAccessDismissed: false,
  hasCompletedWelcome: false,
  hasSeenPermissionPrompt: false,
  isLoaded: false,

  loadSettings: async () => {
    const repo = getBookRepository();
    try {
      const [
        savedAppTheme,
        savedAccent,
        savedLanguage,
        savedReaderSettings,
        savedAccessibility,
        savedFolderUri,
        savedFolderUris,
        savedScanAccessDismissed,
        savedWelcome,
        savedSeenPerm,
        savedProfiles,
      ] = await Promise.all([
        repo.getPreference?.('appTheme', 'system'),
        repo.getPreference?.('accentColor', '#EEECF8'),
        repo.getPreference?.('appLanguage', 'system'),
        repo.getPreference?.('readerSettings', DEFAULT_READER_SETTINGS),
        repo.getPreference?.('accessibility', DEFAULT_ACCESSIBILITY),
        repo.getPreference?.('lastAuthorizedFolderUri', null),
        repo.getPreference?.('authorizedFolderUris', [] as string[]),
        repo.getPreference?.('scanAccessDismissed', false),
        repo.getPreference?.('hasCompletedWelcome', false),
        repo.getPreference?.('hasSeenPermissionPrompt', false),
        repo.getPreference?.<Record<string, ReaderSettings>>('readingProfiles', {}),
      ]);

      const folderUris: string[] = Array.isArray(savedFolderUris) ? savedFolderUris.filter(Boolean) : [];
      const validatedReaderSettings = validateReaderSettings(savedReaderSettings);
      const validatedAccessibility = validateAccessibilitySettings(savedAccessibility);
      const validatedTheme = validateAppTheme(savedAppTheme);
      const normalizedLanguage = normalizeLanguagePreference(savedLanguage);
      setLanguagePreference(normalizedLanguage);

      set({
        appTheme: validatedTheme,
        accentColor: typeof savedAccent === 'string' && savedAccent.trim() ? savedAccent : '#EEECF8',
        language: normalizedLanguage,
        readerSettings: validatedReaderSettings,
        accessibility: validatedAccessibility,
        lastAuthorizedFolderUri: savedFolderUri || folderUris[0] || null,
        authorizedFolderUris: folderUris,
        scanAccessDismissed: !!savedScanAccessDismissed,
        hasCompletedWelcome: !!savedWelcome,
        hasSeenPermissionPrompt: !!savedSeenPerm,
        profiles: (savedProfiles && typeof savedProfiles === 'object') ? savedProfiles : {},
        isLoaded: true,
      });
      await ttsService.hydrateVoiceSelection();
    } catch (err) {
      logger.error(TAG, 'Error loading settings', err);
      set({ isLoaded: true });
    }
  },

  setAppTheme: async (appTheme: AppThemeOption) => {
    const valid = validateAppTheme(appTheme);
    set({ appTheme: valid });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('appTheme', valid);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist appTheme', err);
    }
  },

  setAccentColor: async (accentColor: string) => {
    set({ accentColor });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('accentColor', accentColor);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist accentColor', err);
    }
  },

  setLanguage: async (language: LanguagePreference) => {
    const normalized = normalizeLanguagePreference(language);
    set({ language: normalized });
    setLanguagePreference(normalized);
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('appLanguage', normalized);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist appLanguage', err);
    }
  },

  updateReaderSettings: async (partial: Partial<ReaderSettings>) => {
    const merged: ReaderSettings = validateReaderSettings({ ...get().readerSettings, ...partial });
    set({ readerSettings: merged });

    const repo = getBookRepository();
    try {
      await repo.setPreference?.('readerSettings', merged);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist readerSettings', err);
    }
  },

  resetReaderSettings: async () => {
    set({ readerSettings: DEFAULT_READER_SETTINGS });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('readerSettings', DEFAULT_READER_SETTINGS);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist reset readerSettings', err);
    }
  },

  updateAccessibility: async (partial: Partial<AccessibilitySettings>) => {
    const updated = { ...get().accessibility, ...partial };
    set({ accessibility: updated });

    const repo = getBookRepository();
    try {
      await repo.setPreference?.('accessibility', updated);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist accessibility settings', err);
    }
  },

  setLastAuthorizedFolderUri: async (uri: string | null) => {
    set({ lastAuthorizedFolderUri: uri });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('lastAuthorizedFolderUri', uri);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist lastAuthorizedFolderUri', err);
    }
  },

  addAuthorizedFolderUri: async (uri: string) => {
    if (!uri) return;
    const existing = get().authorizedFolderUris;
    // A user can pick the same folder twice; the re-scan would then list every
    // book in it twice.
    const next = existing.includes(uri) ? existing : [...existing, uri];
    set({ authorizedFolderUris: next, lastAuthorizedFolderUri: uri });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('authorizedFolderUris', next);
      await repo.setPreference?.('lastAuthorizedFolderUri', uri);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist authorizedFolderUris', err);
    }
  },

  removeAuthorizedFolderUri: async (uri: string) => {
    const next = get().authorizedFolderUris.filter((candidate) => candidate !== uri);
    set({
      authorizedFolderUris: next,
      lastAuthorizedFolderUri: next[next.length - 1] ?? null,
    });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('authorizedFolderUris', next);
      await repo.setPreference?.('lastAuthorizedFolderUri', next[next.length - 1] ?? null);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist authorizedFolderUris', err);
    }
  },

  setScanAccessDismissed: async (dismissed: boolean) => {
    set({ scanAccessDismissed: dismissed });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('scanAccessDismissed', dismissed);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist scanAccessDismissed', err);
    }
  },

  setHasCompletedWelcome: async (hasCompletedWelcome: boolean) => {
    set({ hasCompletedWelcome });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('hasCompletedWelcome', hasCompletedWelcome);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist hasCompletedWelcome', err);
    }
  },

  setHasSeenPermissionPrompt: async (hasSeenPermissionPrompt: boolean) => {
    set({ hasSeenPermissionPrompt });
    const repo = getBookRepository();
    try {
      await repo.setPreference?.('hasSeenPermissionPrompt', hasSeenPermissionPrompt);
    } catch (err) {
      logger.warn(TAG, 'Failed to persist hasSeenPermissionPrompt', err);
    }
  },

  saveProfile: async (name: string) => {
    const current = get().readerSettings;
    const updated = { ...get().profiles, [name]: current };
    set({ profiles: updated });
    const repo = getBookRepository();
    try { await repo.setPreference?.('readingProfiles', updated); }
    catch (err) { logger.warn(TAG, 'Failed to persist profiles', err); }
  },

  loadProfile: async (name: string) => {
    const profile = get().profiles[name];
    if (!profile) return;
    const valid = validateReaderSettings(profile);
    set({ readerSettings: valid });
    const repo = getBookRepository();
    try { await repo.setPreference?.('readerSettings', valid); }
    catch (err) { logger.warn(TAG, 'Failed to persist loaded profile', err); }
  },

  deleteProfile: async (name: string) => {
    const updated = { ...get().profiles };
    delete updated[name];
    set({ profiles: updated });
    const repo = getBookRepository();
    try { await repo.setPreference?.('readingProfiles', updated); }
    catch (err) { logger.warn(TAG, 'Failed to persist profiles after delete', err); }
  },
}));
