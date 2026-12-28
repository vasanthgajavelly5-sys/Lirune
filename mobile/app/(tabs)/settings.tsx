/**
 * Lirune Reader Mobile — Settings Screen
 * Organized into: General, Appearance, Reading Defaults, Accessibility, Library, Storage & Data, About & Support.
 * Single source of truth backed by SQLite preferences & useSettingsStore.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  TextInput,
  Alert,
  Platform,
  Modal,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import {
  useSettingsStore,
  AppThemeOption,
} from '@/state/settingsStore';
import { useLibraryStore } from '@/state/libraryStore';
import { useAnnotationStore } from '@/state/annotationStore';
import { useScanStore } from '@/state/scanStore';
import { useImportQueueStore } from '@/state/importQueueStore';
import { useThemeContext } from '@/theme/ThemeContext';
import { ACCENT_PRESET_SWATCHES, READER_THEMES } from '@/theme/Colors';
import { READER_FONTS, getNativeFontFamily } from '@/theme/Typography';
import { ReaderThemeName } from '@/models/Book';
import { fileStorage, type StorageIntegrityReport } from '@/services/storage/FileStorage';
import { BackupService } from '@/services/storage/BackupService';
import { getBookRepository } from '@/repositories';
import { nativeStorage } from '@/services/storage/NativeStorageBridge';
import { logger } from '@/utils/logger';
import { LiruneNavButton } from '@/components/navigation/LiruneSideNav';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useScrollShadow } from '@/hooks/useScrollShadow';
import { LiruneDialog } from '@/components/LiruneDialog';
import { LiruneToast } from '@/components/LiruneToast';
import { ScrollEdgeFade } from '@/components/ScrollEdgeFade';
import { WelcomeGuideModal } from '@/components/WelcomeGuideModal';
import { fontService, type CustomFont } from '@/services/fonts/FontService';
import { DictionaryService, resetUserDictionariesCache } from '@/services/dictionary/DictionaryService';
import {
  DEFAULT_DAILY_GOAL_MINUTES,
  MAX_DAILY_GOAL_MINUTES,
  MIN_DAILY_GOAL_MINUTES,
  clampDailyGoalMinutes,
} from '@/services/reading/readingStats';
import { LANGUAGE_OPTIONS } from '@/i18n';
import { useTranslation } from '@/i18n/useTranslation';
import {
  MAX_TAP_ZONE_WIDTH_PERCENT,
  MIN_TAP_ZONE_WIDTH_PERCENT,
  clampTapZoneWidthPercent,
} from '@/services/reader/tapZones';

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, scheme } = useThemeContext();
  const layout = useResponsiveLayout();
  const { isScrolling, scrollProps } = useScrollShadow();
  const isDark = scheme === 'dark';

  const {
    appTheme,
    accentColor,
    language,
    readerSettings,
    accessibility,
    setAppTheme,
    setAccentColor,
    setLanguage,
    updateReaderSettings,
    resetReaderSettings,
    updateAccessibility,
    hasCompletedWelcome,
    hasSeenPermissionPrompt,
    setHasSeenPermissionPrompt,
  } = useSettingsStore();
  const { t } = useTranslation();

  const { books, viewMode, setViewMode, sortCriterion, setSortCriterion, loadLibrary } =
    useLibraryStore();

  const [storageStats, setStorageStats] = useState<{ totalBytes: number; bookCount: number }>({
    totalBytes: 0,
    bookCount: 0,
  });

  // Modal & Dialog States
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [dialogInfo, setDialogInfo] = useState<{
    visible: boolean;
    title: string;
    message: string;
    confirmText?: string;
  }>({
    visible: false,
    title: '',
    message: '',
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(DEFAULT_DAILY_GOAL_MINUTES);

  useEffect(() => {
    void getBookRepository()
      .getPreference<number>('dailyGoalMinutes', DEFAULT_DAILY_GOAL_MINUTES)
      .then((value) => setDailyGoalMinutes(clampDailyGoalMinutes(value)));
  }, []);

  const handleAdjustDailyGoal = async (delta: number) => {
    const next = clampDailyGoalMinutes(dailyGoalMinutes + delta);
    setDailyGoalMinutes(next);
    await getBookRepository().setPreference('dailyGoalMinutes', next);
  };
  const [accentDraft, setAccentDraft] = useState(accentColor);
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  const [userDictionaries, setUserDictionaries] = useState<{ id: string; name: string; entryCount: number }[]>([]);
  const [integrityReport, setIntegrityReport] = useState<StorageIntegrityReport | null>(null);
  const [dailyTotals, setDailyTotals] = useState<Record<string, number>>({});
  const [dailyProgress, setDailyProgress] = useState<Record<string, { pages: number; words: number }>>({});

  useEffect(() => setAccentDraft(accentColor), [accentColor]);

  useEffect(() => {
    async function fetchStorage() {
      const stats = await fileStorage.getStorageUsage();
      setStorageStats(stats);
      const fonts = await fontService.getCustomFonts();
      setCustomFonts(fonts);
      await DictionaryService.hydrateUserDictionaries();
      setUserDictionaries(DictionaryService.getUserDictionaries());
      const repo = getBookRepository();
      const [totals, progress] = await Promise.all([
        repo.getPreference<Record<string, number>>('readingDailyTotals', {}).catch(() => ({})),
        repo.getPreference<Record<string, { pages: number; words: number }>>('readingDailyProgress', {}).catch(() => ({})),
      ]);
      setDailyTotals(totals || {});
      setDailyProgress(progress || {});
    }
    fetchStorage();
  }, []);

  const handleImportDictionary = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'application/zip', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const bytes = new Uint8Array(await fileStorage.readAsArrayBuffer(asset.uri));
      const pack = await DictionaryService.importDictionaryPack(asset.name || 'dictionary.json', bytes);
      setUserDictionaries(DictionaryService.getUserDictionaries());
      setToastMessage(`Imported dictionary "${pack.name}" (${pack.entryCount} entries).`);
    } catch (err) {
      logger.error('SettingsScreen', 'Dictionary import failed', err);
      setToastMessage(err instanceof Error ? err.message : 'Could not import dictionary pack.');
    }
  };

  const handleRemoveDictionary = async (id: string) => {
    await DictionaryService.removeUserDictionary(id);
    setUserDictionaries(DictionaryService.getUserDictionaries());
  };

  const handleImportFont = async () => {
    try {
      const font = await fontService.importFont();
      if (!font) return;
      setCustomFonts(await fontService.getCustomFonts());
      await fontService.prepareFontForReader(font.id);
      await updateReaderSettings({ fontFamily: `custom-font:${font.id}` });
      setToastMessage(`“${font.name}” is now the reader typeface.`);
    } catch (err) {
      logger.error('SettingsScreen', 'Custom font import failed', err);
      setToastMessage(err instanceof Error ? err.message : 'Could not import that font.');
    }
  };

  const handleRemoveFont = (font: CustomFont) => {
    Alert.alert('Remove custom font?', `Remove “${font.name}” from this device?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        void (async () => {
          await fontService.removeFont(font.id);
          const fonts = await fontService.getCustomFonts();
          setCustomFonts(fonts);
          if (readerSettings.fontFamily === `custom-font:${font.id}`) await updateReaderSettings({ fontFamily: 'Serif' });
        })().catch((err) => {
          logger.error('SettingsScreen', 'Custom font removal failed', err);
          setToastMessage('Could not remove that font.');
        });
      } },
    ]);
  };

  const handleSelectFont = async (font: CustomFont) => {
    try {
      await fontService.prepareFontForReader(font.id);
      await updateReaderSettings({ fontFamily: `custom-font:${font.id}` });
    } catch (err) {
      logger.error('SettingsScreen', 'Custom font could not be loaded', err);
      setToastMessage(err instanceof Error ? err.message : 'Could not load that font.');
    }
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const handleExportData = async () => {
    try {
      const repo = getBookRepository();
      const exportedJson = await repo.exportData();
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const path = await fileStorage.writeTextFile(
        `lirune-library-${stamp}.json`,
        exportedJson
      );
      const size = await fileStorage.getFileSize(path);
      setDialogInfo({
        visible: true,
        title: 'Library Exported',
        message: `Saved ${formatBytes(size)} of library data to:\n\n${path}`,
        confirmText: 'Done',
      });
    } catch {
      setToastMessage('Failed to export library data.');
    }
  };

  const handleExportZipBackup = async () => {
    try {
      const fonts = await fontService.getCustomFonts();
      const { zipBase64, bundle } = await BackupService.exportOfflineBundleZip({
        readBookBytes: async (book) => {
          const source = book.filePath || book.uri;
          if (!source) return null;
          return new Uint8Array(await fileStorage.readAsArrayBuffer(source));
        },
        listCustomFonts: async () => fonts,
        readFontBase64: async (fontUri) => fileStorage.readAsBase64(fontUri),
      });
      const stamp = new Date().toISOString().slice(0, 10);
      const path = await fileStorage.writeBase64ExportFile(`lirune-full-backup-${stamp}.zip`, zipBase64);
      const size = await fileStorage.getFileSize(path);
      setDialogInfo({
        visible: true,
        title: 'Full Backup Exported',
        message: `Saved ${formatBytes(size)} (${bundle.bookFiles.length} books, ${bundle.fontFiles.length} fonts) to:\n\n${path}`,
        confirmText: 'Done',
      });
    } catch (err) {
      logger.error('SettingsScreen', 'Full ZIP backup failed', err);
      setToastMessage(err instanceof Error ? err.message : 'Failed to create full ZIP backup.');
    }
  };

  const handleImportData = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'application/zip', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
        base64: false,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }
      const asset = result.assets[0];
      if (/\.zip$/i.test(asset.name || '')) {
        const bytes = new Uint8Array(await fileStorage.readAsArrayBuffer(asset.uri));
        const restored = await BackupService.importOfflineBundleZip(bytes, {
          createBookStreamWriter: (bookId, ext) => fileStorage.createRestoredBookWriter(bookId, ext),
          deleteBookFile: (destPath) => fileStorage.deleteBookFiles(destPath),
          saveCustomFont: async (id, name, ext, base64) => {
            await fontService.importFontFromBase64(id, name, ext, base64);
          },
          deleteCustomFont: (id) => fontService.removeFont(id),
        });
        setCustomFonts(await fontService.getCustomFonts());
        await loadLibrary();
        setToastMessage(`Restored ${restored.filesRestored} books, ${restored.fontsRestored} fonts.`);
        return;
      }
      const json = await fileStorage.readAsString(asset.uri);
      const repo = getBookRepository();
      await repo.importData?.(json);
      await loadLibrary();
      setToastMessage('Library data restored successfully.');
    } catch (err) {
      logger.error('SettingsScreen', 'Import failed', err);
      setToastMessage('That file could not be restored as library data.');
    }
  };

  const handleScanStorage = async () => {
    try {
      const report = await fileStorage.scanStorageIntegrity();
      setIntegrityReport(report);
      const orphanCount = report.orphanBookFiles.length + report.orphanCoverFiles.length;
      Alert.alert(
        'Storage check complete',
        `${report.missingBookIds.length} missing book files and ${orphanCount} orphaned files found.`
      );
    } catch (err) {
      logger.error('SettingsScreen', 'Storage integrity scan failed', err);
      setToastMessage('Could not scan managed storage.');
    }
  };

  const handleCleanupStorage = () => {
    if (!integrityReport) return;
    const candidateCount = integrityReport.orphanBookFiles.length + integrityReport.orphanCoverFiles.length;
    if (candidateCount === 0) {
      setToastMessage('No orphaned files to remove.');
      return;
    }
    Alert.alert('Remove orphaned files?', `Delete ${candidateCount} unreferenced book and cover files?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        void (async () => {
          const removed = await fileStorage.cleanupStorageOrphans(integrityReport);
          setIntegrityReport(null);
          setStorageStats(await fileStorage.getStorageUsage());
          setToastMessage(`Removed ${removed} orphaned files.`);
        })().catch((err) => {
          logger.error('SettingsScreen', 'Storage cleanup failed', err);
          setToastMessage('Could not clean up orphaned files.');
        });
      } },
    ]);
  };

  const handleClearDataConfirmed = async () => {
    setShowClearDialog(false);
    try {
      const repo = getBookRepository();
      const [savedWelcome, savedPermissionPrompt, allFilesAccessGranted] = await Promise.all([
        repo.getPreference<boolean>('hasCompletedWelcome', hasCompletedWelcome),
        repo.getPreference<boolean>('hasSeenPermissionPrompt', hasSeenPermissionPrompt),
        nativeStorage.hasAllFilesAccess(),
      ]);
      await repo.clearAllData();
      // Clearing the user's library does not revoke Android's app permission or undo onboarding.
      if (savedWelcome) await repo.setPreference('hasCompletedWelcome', true);
      const permissionPromptSeen = Boolean(savedPermissionPrompt || allFilesAccessGranted);
      if (permissionPromptSeen) {
        await repo.setPreference('hasSeenPermissionPrompt', true);
        await setHasSeenPermissionPrompt(true);
      }
      await fileStorage.ensureDirectories();
      useLibraryStore.setState({
        books: [],
        archives: [],
        collections: [],
        hasLoaded: true,
        filter: 'all',
        selectedCollectionId: 'all',
        searchQuery: '',
      });
      useAnnotationStore.setState({
        annotations: [],
        isLoading: false,
        hasLoaded: true,
        error: null,
      });
      useScanStore.getState().clearEntries();
      useImportQueueStore.setState({ items: [], isProcessing: false });
      fontService.resetCache();
      resetUserDictionariesCache();
      setCustomFonts([]);
      setUserDictionaries([]);
      setIntegrityReport(null);
      const stats = await fileStorage.getStorageUsage();
      setStorageStats(stats);
      setToastMessage('All local library data, archives, fonts, saved words, and caches have been cleared.');
    } catch (err) {
      logger.error('SettingsScreen', 'Failed to clear all local data', err);
      const msg = err instanceof Error && err.message ? err.message : 'Unknown storage error';
      setToastMessage(`Could not clear all library data: ${msg}`);
    }
  };

  const alignments: ('left' | 'center' | 'right' | 'justify')[] = [
    'left',
    'center',
    'right',
    'justify',
  ];

  const marginOptions = [
    { label: 'Compact', value: 12 },
    { label: 'Standard', value: 20 },
    { label: 'Wide', value: 28 },
  ];

  const sortOptions = [
    { id: 'recent', label: 'Recent' },
    { id: 'title', label: 'Title' },
    { id: 'author', label: 'Author' },
    { id: 'added', label: 'Date Added' },
    { id: 'progress', label: 'Progress' },
    { id: 'format', label: 'Format' },
  ] as const;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {/* Top Header with Side Nav Button */}
      <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.headerLeft}>
          <LiruneNavButton />
          <Text style={[styles.title, { color: colors.text }]}>{t('settings.title')}</Text>
        </View>
      </View>

      <View style={{ flex: 1 }}>
        <ScrollView
          style={styles.scrollContent}
          contentContainerStyle={layout.pageContainerStyle}
          showsVerticalScrollIndicator={false}
          fadingEdgeLength={isScrolling ? { start: 16, end: 22 } : 0}
          keyboardShouldPersistTaps="handled"
          {...scrollProps}
        >
        {/* 1. GENERAL */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('settings.sectionGeneral')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => setShowWelcomeGuide(true)}
            activeOpacity={0.7}
          >
            <View style={styles.actionRowLeft}>
              <Ionicons name="sparkles-outline" size={20} color={colors.accent} />
              <View>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{t('settings.welcomeGuide')}</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                  {t('ui.guideHint')}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <Text style={[styles.rowLabel, { color: colors.text }]}>{t('settings.languageLabel')}</Text>
          <Text style={[styles.rowSubtitle, { color: colors.textSecondary, marginBottom: 8 }]}>
            {t('settings.languageSubtitle')}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setShowLanguagePicker(true)}
            style={styles.actionRow}
          >
            <Text style={[styles.rowLabel, { color: colors.text }]}>
              {t(`common.${LANGUAGE_OPTIONS.find(opt => opt.id === language)?.labelKey || 'system'}`)}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <Modal visible={showLanguagePicker} transparent animationType="fade" onRequestClose={() => setShowLanguagePicker(false)}>
            <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.48)' }}>
              <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowLanguagePicker(false)} accessibilityLabel={t('common.close')} />
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
                <Text accessibilityRole="header" style={[styles.rowLabel, { color: colors.text, marginBottom: 8 }]}>{t('ui.chooseLanguage')}</Text>
                <ScrollView style={{ flexGrow: 0 }}>
                  {LANGUAGE_OPTIONS.map(opt => {
                    const selected = language === opt.id;
                    return (
                      <TouchableOpacity key={opt.id} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                        style={styles.actionRow} onPress={() => { setShowLanguagePicker(false); void setLanguage(opt.id); }}>
                        <Text style={[styles.rowLabel, { color: colors.text, flex: 1 }]}>{t(`common.${opt.labelKey}`)}</Text>
                        {selected && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity accessibilityRole="button" onPress={() => setShowLanguagePicker(false)} style={styles.actionRow}>
                  <Text style={[styles.rowLabel, { color: colors.accent }]}>{t('common.cancel')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </View>

        {/* 2. APPEARANCE */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('settings.sectionAppearance')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.appTheme')}</Text>
          <View style={styles.segmentedRow}>
            {(['dark', 'light', 'system'] as AppThemeOption[]).map((theme) => {
              const isSelected = appTheme === theme;
              return (
                <TouchableOpacity
                  key={theme}
                  style={[
                    styles.segmentOption,
                    isSelected && { backgroundColor: colors.accent },
                  ]}
                  onPress={() => setAppTheme(theme)}
                >
                  <Text
                    style={[
                      styles.segmentOptionText,
                      {
                        color: isSelected ? colors.accentForeground : colors.textSecondary,
                        fontWeight: isSelected ? '700' : '500',
                      },
                    ]}
                  >
                    {t(theme === 'dark' ? 'ui.themeDark' : theme === 'light' ? 'ui.themeLight' : 'ui.themeSystem')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
          <Text style={[styles.rowLabel, { color: colors.text, marginBottom: 8 }]}>{t('ui.accentColor')}</Text>
          <View style={styles.accentPickerRow}>
            {ACCENT_PRESET_SWATCHES.map((color) => {
              const selected = accentColor.toLowerCase() === color.toLowerCase();
              return (
                <TouchableOpacity
                  key={color}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Accent ${color}`}
                  style={[styles.accentSwatch, { backgroundColor: color, borderColor: selected ? colors.text : colors.borderSubtle }]}
                  onPress={() => void setAccentColor(color)}
                >
                  {selected && <Ionicons name="checkmark" size={16} color={colors.accentForeground} />}
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.accentCustomRow}>
            <TextInput
              value={accentDraft}
              onChangeText={setAccentDraft}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={7}
              placeholder="#RRGGBB"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="Custom accent hex color"
              style={[styles.accentInput, { color: colors.text, backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}
            />
            <TouchableOpacity
              style={[styles.accentApplyButton, { backgroundColor: /^#[\da-f]{6}$/i.test(accentDraft) ? colors.accent : colors.surfaceElevated }]}
              disabled={!/^#[\da-f]{6}$/i.test(accentDraft)}
              onPress={() => void setAccentColor(accentDraft.toUpperCase())}
            >
              <Text style={{ color: /^#[\da-f]{6}$/i.test(accentDraft) ? colors.accentForeground : colors.textMuted, fontWeight: '700', fontSize: 12 }}>{t('ui.apply')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 3. READING DEFAULTS */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('settings.sectionReaderDefaults')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          {/* Default Flow Mode */}
          <View style={styles.infoRow}>
            <View>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.readingFlow')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                {readerSettings.flow === 'paginated' ? 'Discrete horizontal pages' : 'Continuous vertical scroll'}
              </Text>
            </View>
            <View style={styles.segmentedRowSmall}>
              {(['paginated', 'scrolled'] as const).map((flow) => {
                const isSelected = readerSettings.flow === flow;
                return (
                  <TouchableOpacity
                    key={flow}
                    style={[
                      styles.segmentOptionSmall,
                      isSelected && { backgroundColor: colors.accent },
                    ]}
                    onPress={() => updateReaderSettings({ flow })}
                  >
                    <Text
                      style={[
                        styles.segmentOptionText,
                        {
                          color: isSelected ? colors.accentForeground : colors.textSecondary,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      {t(flow === 'paginated' ? 'ui.flowPage' : 'ui.flowScroll')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Default Typeface Selection */}
          <Text style={[styles.rowLabel, { color: colors.text, marginBottom: 8 }]}>{t('ui.defaultTypeface')}</Text>
          <View style={styles.fontGrid}>
            {READER_FONTS.map((font) => {
              const isSelected =
                readerSettings.fontFamily === font.name ||
                readerSettings.fontFamily.toLowerCase() === font.id.toLowerCase() ||
                (font.id === 'serif' && readerSettings.fontFamily.toLowerCase() === 'serif') ||
                (font.id === 'sans' && readerSettings.fontFamily.toLowerCase() === 'sans-serif') ||
                (font.id === 'mono' && readerSettings.fontFamily.toLowerCase() === 'monospace');

              const nativeFamily = getNativeFontFamily(font.name);

              return (
                <TouchableOpacity
                  key={font.id}
                  style={[
                    styles.fontChip,
                    {
                      backgroundColor: isSelected
                        ? isDark
                          ? 'rgba(238, 236, 248, 0.14)'
                          : 'rgba(76, 70, 102, 0.1)'
                        : colors.surfaceElevated,
                      borderColor: isSelected ? colors.accent : colors.borderSubtle,
                      borderWidth: isSelected ? 1.5 : 1,
                    },
                  ]}
                  onPress={() => updateReaderSettings({ fontFamily: font.name })}
                >
                  <Text
                    style={[
                      styles.fontChipText,
                      {
                        color: isSelected ? colors.accent : colors.text,
                        fontFamily: nativeFamily,
                        fontWeight: isSelected ? '700' : '500',
                      },
                    ]}
                  >
                    {font.name}
                  </Text>
                  <Text style={[styles.fontChipCat, { color: colors.textMuted }]}>
                    {font.preview}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.customFontHeader}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.myFonts')}</Text>
            <TouchableOpacity
              style={[styles.importFontButton, { borderColor: colors.borderSubtle }]}
              onPress={() => void handleImportFont()}
              accessibilityLabel="Import a TTF or OTF font"
            >
              <Ionicons name="add" size={16} color={colors.accent} />
              <Text style={[styles.fontChipText, { color: colors.accent }]}>{t('ui.importBook')}</Text>
            </TouchableOpacity>
          </View>
          {customFonts.length > 0 ? customFonts.map((font) => {
            const selected = readerSettings.fontFamily === `custom-font:${font.id}`;
            return (
              <View key={font.id} style={[styles.customFontRow, { borderColor: selected ? colors.accent : colors.borderSubtle }]}>
                <TouchableOpacity style={styles.customFontSelect} onPress={() => void handleSelectFont(font)}>
                  <Ionicons name="text-outline" size={17} color={selected ? colors.accent : colors.textMuted} />
                  <Text style={[styles.rowLabel, { color: selected ? colors.accent : colors.text }]} numberOfLines={1}>{font.name}</Text>
                  {selected && <Ionicons name="checkmark-circle" size={17} color={colors.accent} />}
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleRemoveFont(font)} accessibilityLabel={`Remove ${font.name}`} hitSlop={8}>
                  <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            );
          }) : <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>{t('ui.fontHint')}</Text>}

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Default Theme Palette */}
          <Text style={[styles.rowLabel, { color: colors.text, marginBottom: 8 }]}>{t('ui.themePalette')}</Text>
          <View style={styles.themePaletteRow}>
            {Object.values(READER_THEMES).slice(0, 5).map((theme) => {
              const isSelected = readerSettings.theme === theme.id;
              return (
                <TouchableOpacity
                  key={theme.id}
                  style={[
                    styles.miniSwatch,
                    {
                      backgroundColor: theme.bg,
                      borderColor: isSelected ? colors.accent : colors.borderSubtle,
                      borderWidth: isSelected ? 2.5 : 1,
                    },
                  ]}
                  onPress={() => updateReaderSettings({ theme: theme.id as ReaderThemeName })}
                >
                  <Text style={[styles.miniSwatchText, { color: theme.text }]}>Aa</Text>
                  <Text style={[styles.miniSwatchLabel, { color: theme.muted }]} numberOfLines={1}>
                    {theme.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Font Size */}
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.fontSize')}</Text>
            <View style={styles.stepperMini}>
              <TouchableOpacity
                onPress={() =>
                  updateReaderSettings({
                    fontSize: Math.max(12, readerSettings.fontSize - 2),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.miniValue, { color: colors.text }]}>
                {readerSettings.fontSize} px
              </Text>
              <TouchableOpacity
                onPress={() =>
                  updateReaderSettings({
                    fontSize: Math.min(36, readerSettings.fontSize + 2),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Line Spacing */}
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.lineSpacing')}</Text>
            <View style={styles.stepperMini}>
              <TouchableOpacity
                onPress={() =>
                  updateReaderSettings({
                    lineHeight: Number(Math.max(1.2, readerSettings.lineHeight - 0.2).toFixed(1)),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.miniValue, { color: colors.text }]}>
                {readerSettings.lineHeight}x
              </Text>
              <TouchableOpacity
                onPress={() =>
                  updateReaderSettings({
                    lineHeight: Number(Math.min(2.4, readerSettings.lineHeight + 0.2).toFixed(1)),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Paragraph Spacing */}
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.paragraphGap')}</Text>
            <View style={styles.stepperMini}>
              <TouchableOpacity
                onPress={() =>
                  updateReaderSettings({
                    paragraphSpacing: Math.max(0.5, Math.round((readerSettings.paragraphSpacing - 0.25) * 100) / 100),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.miniValue, { color: colors.text }]}>
                {readerSettings.paragraphSpacing} em
              </Text>
              <TouchableOpacity
                onPress={() =>
                  updateReaderSettings({
                    paragraphSpacing: Math.min(2.5, Math.round((readerSettings.paragraphSpacing + 0.25) * 100) / 100),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Margins */}
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.margins')}</Text>
            <View style={styles.segmentedRowSmall}>
              {marginOptions.map((opt) => {
                const isSelected = readerSettings.margin === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.segmentOptionSmall,
                      isSelected && { backgroundColor: colors.accent },
                    ]}
                    onPress={() => updateReaderSettings({ margin: opt.value })}
                  >
                    <Text
                      style={[
                        styles.segmentOptionText,
                        {
                          color: isSelected ? colors.accentForeground : colors.textSecondary,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Alignment */}
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.alignment')}</Text>
            <View style={styles.segmentedRowSmall}>
              {alignments.map((align) => {
                const isSelected = readerSettings.alignment === align;
                let iconName: any = 'reorder-three-outline';
                if (align === 'center') iconName = 'reorder-two-outline';
                if (align === 'justify') iconName = 'menu-outline';

                return (
                  <TouchableOpacity
                    key={align}
                    style={[
                      styles.segmentOptionSmall,
                      isSelected && { backgroundColor: colors.accent },
                    ]}
                    onPress={() => updateReaderSettings({ alignment: align })}
                  >
                    <Ionicons
                      name={iconName}
                      size={16}
                      color={isSelected ? colors.accentForeground : colors.textSecondary}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.infoRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.volumeKeys')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Use Android volume buttons to navigate while reading
              </Text>
            </View>
            <Switch
              value={Boolean(readerSettings.volumeKeyPageTurn)}
              onValueChange={(val) => updateReaderSettings({ volumeKeyPageTurn: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={readerSettings.volumeKeyPageTurn ? colors.accentForeground : colors.surface}
              accessibilityLabel="Volume Keys Turn Pages"
            />
          </View>

          {readerSettings.volumeKeyPageTurn ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
              <View style={styles.infoRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.reverseKeys')}</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                    Volume up moves forward instead of backward
                  </Text>
                </View>
                <Switch
                  value={Boolean(readerSettings.volumeKeyReverse)}
                  onValueChange={(val) => updateReaderSettings({ volumeKeyReverse: val })}
                  trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
                  thumbColor={readerSettings.volumeKeyReverse ? colors.accentForeground : colors.surface}
                  accessibilityLabel="Reverse Volume Keys"
                />
              </View>
            </>
          ) : null}

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('settings.tapZonesLabel')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                {t('settings.tapZonesSubtitle')}
              </Text>
            </View>
            <Switch
              value={readerSettings.tapZonesEnabled !== false}
              onValueChange={(val) => updateReaderSettings({ tapZonesEnabled: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={readerSettings.tapZonesEnabled !== false ? colors.accentForeground : colors.surface}
              accessibilityLabel={t('settings.tapZonesLabel')}
            />
          </View>

          {readerSettings.tapZonesEnabled !== false ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{t('settings.tapZonesSwapLabel')}</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                    {t('settings.tapZonesSwapSubtitle')}
                  </Text>
                </View>
                <Switch
                  value={Boolean(readerSettings.tapZonesSwapped)}
                  onValueChange={(val) => updateReaderSettings({ tapZonesSwapped: val })}
                  trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
                  thumbColor={readerSettings.tapZonesSwapped ? colors.accentForeground : colors.surface}
                  accessibilityLabel={t('settings.tapZonesSwapLabel')}
                />
              </View>

              <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
              <View style={styles.toggleRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{t('settings.tapZonesWidthLabel')}</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                    {clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent)}%
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Decrease tap zone width"
                    disabled={clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent) <= MIN_TAP_ZONE_WIDTH_PERCENT}
                    onPress={() =>
                      updateReaderSettings({
                        tapZoneWidthPercent: clampTapZoneWidthPercent(
                          clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent) - 5
                        ),
                      })
                    }
                    style={[
                      styles.segmentOptionSmall,
                      {
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                        opacity:
                          clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent) <= MIN_TAP_ZONE_WIDTH_PERCENT
                            ? 0.45
                            : 1,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '600' }}>- 5%</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Increase tap zone width"
                    disabled={clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent) >= MAX_TAP_ZONE_WIDTH_PERCENT}
                    onPress={() =>
                      updateReaderSettings({
                        tapZoneWidthPercent: clampTapZoneWidthPercent(
                          clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent) + 5
                        ),
                      })
                    }
                    style={[
                      styles.segmentOptionSmall,
                      {
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                        opacity:
                          clampTapZoneWidthPercent(readerSettings.tapZoneWidthPercent) >= MAX_TAP_ZONE_WIDTH_PERCENT
                            ? 0.45
                            : 1,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '600' }}>+ 5%</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          ) : null}

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.dailyGoal')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                {dailyGoalMinutes} min/day
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Decrease daily reading goal"
                disabled={dailyGoalMinutes <= MIN_DAILY_GOAL_MINUTES}
                onPress={() => void handleAdjustDailyGoal(-5)}
                style={[styles.segmentOptionSmall, { borderWidth: 1, borderColor: colors.borderSubtle, opacity: dailyGoalMinutes <= MIN_DAILY_GOAL_MINUTES ? 0.45 : 1 }]}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>- 5m</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Increase daily reading goal"
                disabled={dailyGoalMinutes >= MAX_DAILY_GOAL_MINUTES}
                onPress={() => void handleAdjustDailyGoal(5)}
                style={[styles.segmentOptionSmall, { borderWidth: 1, borderColor: colors.borderSubtle, opacity: dailyGoalMinutes >= MAX_DAILY_GOAL_MINUTES ? 0.45 : 1 }]}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>+ 5m</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              resetReaderSettings();
              setToastMessage('Reader appearance reset to defaults');
            }}
          >
            <Text style={{ color: colors.textSecondary }}>{t('ui.resetAppearance')}</Text>
            <Ionicons name="refresh-outline" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* 4. ACCESSIBILITY */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('settings.sectionAccessibility')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          {/* High Contrast */}
          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.highContrast')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Increases contrast for reading palettes, borders, and controls
              </Text>
            </View>
            <Switch
              value={accessibility.highContrast}
              onValueChange={(val) => updateAccessibility({ highContrast: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={accessibility.highContrast ? colors.accentForeground : colors.surface}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Large Touch Targets */}
          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.touchTargets')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Expands button sizes and hit areas for easier navigation
              </Text>
            </View>
            <Switch
              value={accessibility.largeTouchTargets}
              onValueChange={(val) => updateAccessibility({ largeTouchTargets: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={accessibility.largeTouchTargets ? colors.accentForeground : colors.surface}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Reduced Motion */}
          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.reducedMotion')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Minimizes slide and drawer animations throughout the app
              </Text>
            </View>
            <Switch
              value={accessibility.reduceMotion}
              onValueChange={(val) => updateAccessibility({ reduceMotion: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={accessibility.reduceMotion ? colors.accentForeground : colors.surface}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Screen Reader Optimization */}
          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.screenReader')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Enhanced descriptive labels and reading announcements for TalkBack
              </Text>
            </View>
            <Switch
              value={accessibility.screenReaderOptimized}
              onValueChange={(val) => updateAccessibility({ screenReaderOptimized: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={accessibility.screenReaderOptimized ? colors.accentForeground : colors.surface}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Reader Font Scaling */}
          <View style={styles.infoRow}>
            <View>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.textScaling')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Proportional text scale multiplier ({Math.round(accessibility.readerFontScaling * 100)}%)
              </Text>
            </View>
            <View style={styles.stepperMini}>
              <TouchableOpacity
                onPress={() =>
                  updateAccessibility({
                    readerFontScaling: Math.max(1.0, Math.round((accessibility.readerFontScaling - 0.1) * 10) / 10),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="remove" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.miniValue, { color: colors.text }]}>
                {Math.round(accessibility.readerFontScaling * 100)}%
              </Text>
              <TouchableOpacity
                onPress={() =>
                  updateAccessibility({
                    readerFontScaling: Math.min(1.5, Math.round((accessibility.readerFontScaling + 0.1) * 10) / 10),
                  })
                }
                hitSlop={8}
                style={[styles.miniBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Ionicons name="add" size={16} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* 5. LIBRARY */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('ui.library')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.defaultView')}</Text>
            <View style={styles.segmentedRowSmall}>
              {(['grid', 'list'] as const).map((mode) => {
                const isSelected = viewMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    style={[
                      styles.segmentOptionSmall,
                      isSelected && { backgroundColor: colors.accent },
                    ]}
                    onPress={() => setViewMode(mode)}
                  >
                    <Text
                      style={[
                        styles.segmentOptionText,
                        {
                          color: isSelected ? colors.accentForeground : colors.textSecondary,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      {mode.charAt(0).toUpperCase() + mode.slice(1)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          {/* Sort Selection */}
          <Text style={[styles.rowLabel, { color: colors.text, marginBottom: 8 }]}>{t('ui.defaultSort')}</Text>
          <View style={styles.sortRow}>
            {sortOptions.map((opt) => {
              const isSelected = sortCriterion === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.sortChip,
                    {
                      backgroundColor: isSelected ? colors.accent : colors.surfaceElevated,
                      borderColor: isSelected ? colors.accent : colors.borderSubtle,
                    },
                  ]}
                  onPress={() => setSortCriterion(opt.id as any)}
                >
                  <Text
                    style={[
                      styles.sortChipText,
                      {
                        color: isSelected ? colors.accentForeground : colors.textSecondary,
                        fontWeight: isSelected ? '700' : '500',
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 6. READING STATISTICS */}
        {/* Reading Statistics */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('ui.readingStatistics')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          {(() => {
            const pad2 = (n: number) => String(n).padStart(2, '0');
            const dayKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
            const now = new Date();
            const todayKey = dayKey(now);
            const currentYear = now.getFullYear();
            const finishedCount = books.filter(
              (b) => !b.isArchiveEntry && b.progress >= 100 && b.lastReadDate && new Date(b.lastReadDate).getFullYear() === currentYear
            ).length;
            const validPages = (ms: number, rawPages?: number) => {
              const p = Math.max(0, Number(rawPages) || 0);
              return ms <= 0 && p > 20 ? 0 : p;
            };
            const formatDuration = (ms: number) => {
              const secs = Math.floor(ms / 1000);
              if (secs <= 0) return '0m';
              if (secs < 60) return `${secs}s`;
              const mins = Math.floor(secs / 60);
              const hrs = Math.floor(mins / 60);
              return hrs ? `${hrs}h ${mins % 60}m` : `${mins}m`;
            };
            const days = Array.from({ length: 7 }, (_, i) => {
              const d = new Date(now);
              d.setDate(d.getDate() - (6 - i));
              const key = dayKey(d);
              const ms = Math.max(0, Number(dailyTotals[key]) || 0);
              const pages = validPages(ms, dailyProgress[key]?.pages);
              return { key, label: d.toLocaleDateString(undefined, { weekday: 'short' }), ms, pages };
            });
            const totalMs = Object.values(dailyTotals).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
            const todayPages = validPages(Math.max(0, Number(dailyTotals[todayKey]) || 0), dailyProgress[todayKey]?.pages);
            const maxDayMs = Math.max(1, ...days.map((d) => d.ms));
            const hasActivity = totalMs > 0 || days.some((d) => d.pages > 0);
            return (
              <>
                <View style={styles.statsKpiGrid}>
                  <View style={[styles.statsKpiTile, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
                    <Text style={[styles.statsKpiValue, { color: colors.text }]}>{formatDuration(totalMs)}</Text>
                    <Text style={[styles.statsKpiLabel, { color: colors.textMuted }]}>{t('ui.activeTime')}</Text>
                  </View>
                  <View style={[styles.statsKpiTile, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
                    <Text style={[styles.statsKpiValue, { color: colors.text }]}>{finishedCount}</Text>
                    <Text style={[styles.statsKpiLabel, { color: colors.textMuted }]}>{t('ui.finishedYear', { year: currentYear })}</Text>
                  </View>
                  <View style={[styles.statsKpiTile, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
                    <Text style={[styles.statsKpiValue, { color: colors.text }]}>{todayPages}</Text>
                    <Text style={[styles.statsKpiLabel, { color: colors.textMuted }]}>{t('ui.pagesToday')}</Text>
                  </View>
                </View>
                <View style={{ gap: 7 }}>
                  {days.map((day) => (
                    <View key={day.key} style={styles.statsDayRow}>
                      <Text style={[styles.statsDayLabel, { color: colors.textSecondary }]}>{day.label}</Text>
                      <View style={[styles.statsDayTrack, { backgroundColor: colors.surfaceElevated }]}>
                        <View style={[styles.statsDayFill, { width: `${Math.min(100, Math.round((day.ms / maxDayMs) * 100))}%`, backgroundColor: colors.accent }]} />
                      </View>
                      <Text style={[styles.statsDayMeta, { color: colors.textSecondary }]}>
                        {formatDuration(day.ms)}{day.pages ? ` · ${day.pages}p` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
                {!hasActivity && (
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    No reading activity recorded in the last 7 days.
                  </Text>
                )}
              </>
            );
          })()}
        </View>

        {/* 7. STORAGE & DATA */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('ui.storageData')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.booksInStorage')}</Text>
            <Text style={[styles.rowValue, { color: colors.textSecondary }]}>
              {storageStats.bookCount} books
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.diskUsed')}</Text>
            <Text style={[styles.rowValue, { color: colors.textSecondary }]}>
              {formatBytes(storageStats.totalBytes)}
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity style={styles.actionRow} onPress={() => void handleScanStorage()}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text }}>{t('ui.checkIntegrity')}</Text>
              {integrityReport && <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                {integrityReport.missingBookIds.length} missing · {integrityReport.orphanBookFiles.length + integrityReport.orphanCoverFiles.length} orphaned
              </Text>}
            </View>
            <Ionicons name="scan-outline" size={18} color={colors.accent} />
          </TouchableOpacity>
          {integrityReport && (integrityReport.orphanBookFiles.length + integrityReport.orphanCoverFiles.length > 0) && (
            <TouchableOpacity style={styles.actionRow} onPress={handleCleanupStorage}>
              <Text style={{ color: colors.error }}>{t('ui.removeOrphans')}</Text>
              <Ionicons name="trash-outline" size={18} color={colors.error} />
            </TouchableOpacity>
          )}

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity style={styles.actionRow} onPress={handleExportData}>
            <Text style={{ color: colors.text }}>{t('ui.exportMetadata')}</Text>
            <Ionicons name="download-outline" size={18} color={colors.accent} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity style={styles.actionRow} onPress={() => void handleExportZipBackup()}>
            <Text style={{ color: colors.text }}>{t('ui.fullBackup')}</Text>
            <Ionicons name="archive-outline" size={18} color={colors.accent} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity style={styles.actionRow} onPress={handleImportData}>
            <Text style={{ color: colors.text }}>{t('ui.restoreBackup')}</Text>
            <Ionicons name="cloud-upload-outline" size={18} color={colors.accent} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity style={styles.actionRow} onPress={() => void handleImportDictionary()}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text }}>{t('ui.importDictionary')}</Text>
              {userDictionaries.length > 0 && (
                <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                  {userDictionaries.length} custom pack{userDictionaries.length === 1 ? '' : 's'} installed
                </Text>
              )}
            </View>
            <Ionicons name="book-outline" size={18} color={colors.accent} />
          </TouchableOpacity>

          {userDictionaries.map((pack) => (
            <TouchableOpacity key={pack.id} style={styles.actionRow} onPress={() => void handleRemoveDictionary(pack.id)}>
              <Text style={{ color: colors.textSecondary }}>{pack.name} ({pack.entryCount.toLocaleString()} words)</Text>
              <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ))}

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.infoRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.volumeKeys')}</Text>
              <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                Use Android volume buttons to navigate while reading
              </Text>
            </View>
            <Switch
              value={Boolean(readerSettings.volumeKeyPageTurn)}
              onValueChange={(val) => updateReaderSettings({ volumeKeyPageTurn: val })}
              trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
              thumbColor={readerSettings.volumeKeyPageTurn ? colors.accentForeground : colors.surface}
              accessibilityLabel="Volume Keys Turn Pages"
            />
          </View>

          {readerSettings.volumeKeyPageTurn ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
              <View style={styles.infoRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.reverseKeys')}</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                    Volume up moves forward instead of backward
                  </Text>
                </View>
                <Switch
                  value={Boolean(readerSettings.volumeKeyReverse)}
                  onValueChange={(val) => updateReaderSettings({ volumeKeyReverse: val })}
                  trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
                  thumbColor={readerSettings.volumeKeyReverse ? colors.accentForeground : colors.surface}
                  accessibilityLabel="Reverse Volume Keys"
                />
              </View>
            </>
          ) : null}

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => setShowClearDialog(true)}
          >
            <Text style={{ color: colors.error }}>{t('ui.clearLibrary')}</Text>
            <Ionicons name="trash-outline" size={18} color={colors.error} />
          </TouchableOpacity>
        </View>


        {/* 8. ABOUT */}
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{t('ui.about')}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.application')}</Text>
            <Text style={[styles.rowValue, { color: colors.textSecondary }]}>Lirune Reader</Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.infoRow}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{t('ui.version')}</Text>
            <Text style={[styles.rowValue, { color: colors.textSecondary }]}>
              {Platform.OS === 'ios' ? '5.1.0' : (Constants.expoConfig?.version ?? '5.1.4')} ({Platform.OS === 'ios' ? 'iOS' : 'Android'})
            </Text>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <TouchableOpacity
            testID="settings-about-btn"
            style={styles.actionRow}
            onPress={() => router.push('/about')}
            accessibilityRole="button"
            accessibilityLabel="About & Acknowledgements"
          >
            <Text style={{ color: colors.text }}>{t('ui.acknowledgements')}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />

          <View style={styles.privacyBox}>
            <View style={styles.privacyHeader}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.success} />
              <Text style={[styles.privacyTitle, { color: colors.text }]}>
                100% Private &amp; Offline
              </Text>
            </View>
            <Text style={[styles.privacyDesc, { color: colors.textSecondary }]}>
              Lirune Reader does not collect telemetry, require accounts, or send book contents to the cloud. All reading progress, annotations, and files remain on your device.
            </Text>
          </View>
        </View>

        <View style={{ height: 48 }} />
        </ScrollView>
        <ScrollEdgeFade edge="top" color={colors.background} height={16} visible={isScrolling} />
        <ScrollEdgeFade edge="bottom" color={colors.background} height={22} visible={isScrolling} />
      </View>

      {/* Clear Library Dialog */}
      <LiruneDialog
        visible={showClearDialog}
        title="Clear All Local Data?"
        message="This will permanently delete all imported books, archives, collections, reading progress, bookmarks, highlights, notes, saved vocabulary words, custom fonts, scanned folder links, app preferences, and local caches from this device. Your completed welcome tour and Android permissions will remain."
        confirmText="Clear All Data"
        cancelText="Cancel"
        isDestructive={true}
        onConfirm={handleClearDataConfirmed}
        onCancel={() => setShowClearDialog(false)}
      />

      {/* Info Dialog */}
      <LiruneDialog
        visible={dialogInfo.visible}
        title={dialogInfo.title}
        message={dialogInfo.message}
        confirmText={dialogInfo.confirmText || 'OK'}
        onConfirm={() => setDialogInfo((d) => ({ ...d, visible: false }))}
      />

      {/* Welcome Guide Modal */}
      <WelcomeGuideModal
        visible={showWelcomeGuide}
        onClose={() => setShowWelcomeGuide(false)}
      />

      {/* Toast */}
      {toastMessage && (
        <LiruneToast
          visible={!!toastMessage}
          message={toastMessage}
          onDismiss={() => setToastMessage(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  actionRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  rowValue: {
    fontSize: 13,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  segmentedRow: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    backgroundColor: 'rgba(0,0,0,0.04)',
    marginTop: 4,
  },
  segmentOption: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 8,
  },
  accentPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  accentSwatch: {
    width: 30,
    height: 30,
    borderWidth: 2,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accentCustomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accentInput: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  accentApplyButton: {
    minWidth: 64,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedRowSmall: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 2,
    backgroundColor: 'rgba(0,0,0,0.04)',
  },
  segmentOptionSmall: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOptionText: {
    fontSize: 12,
  },
  fontGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fontChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fontChipText: {
    fontSize: 12,
  },
  fontChipCat: {
    fontSize: 9,
    textTransform: 'uppercase',
  },
  customFontHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  importFontButton: {
    minHeight: 32,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customFontRow: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  customFontSelect: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    marginRight: 8,
  },
  themePaletteRow: {
    flexDirection: 'row',
    gap: 8,
  },
  miniSwatch: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  miniSwatchText: {
    fontSize: 14,
    fontWeight: '700',
  },
  miniSwatchLabel: {
    fontSize: 8,
    marginTop: 1,
  },
  stepperMini: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    height: 32,
    paddingHorizontal: 2,
  },
  miniBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniValue: {
    fontSize: 12,
    fontWeight: '700',
    minWidth: 46,
    textAlign: 'center',
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  sortChipText: {
    fontSize: 11,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
  },
  supportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  supportLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  supportTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  supportSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  privacyBox: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.03)',
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  privacyTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  privacyDesc: {
    fontSize: 11,
    lineHeight: 15,
  },
  statsKpiGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  statsKpiTile: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  statsKpiValue: { fontSize: 16, fontWeight: '700' },
  statsKpiLabel: { fontSize: 10.5 },
  statsDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statsDayLabel: { width: 34, fontSize: 11 },
  statsDayTrack: { flex: 1, height: 6, borderRadius: 99, overflow: 'hidden' },
  statsDayFill: { height: '100%', borderRadius: 99 },
  statsDayMeta: { minWidth: 48, textAlign: 'right', fontSize: 11 },
});
