/**
 * Lirune Reader Mobile — Focused Full-Screen Reader Screen
 * Dispatches to format-specific engines and handles Android back navigation,
 * canonical source resolution, error boundaries, and edge-to-edge safe areas.
 */

import React, { useEffect, useCallback, useState, useRef, useMemo } from 'react';
import {
  View,
  StyleSheet,
  BackHandler,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  AccessibilityInfo,
  Alert,
  AppState,
  useWindowDimensions,
} from 'react-native';
import { useStableInsets } from '@/hooks/useStableInsets';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { useReaderStore } from '@/state/readerStore';
import { useLibraryStore } from '@/state/libraryStore';
import { useSettingsStore } from '@/state/settingsStore';
import { SourceResolver } from '@/services/storage/SourceResolver';
import { fontService } from '@/services/fonts/FontService';
import { ReaderErrorBoundary } from '@/components/reader/ReaderErrorBoundary';
import { EpubReaderView } from '@/components/reader/EpubReaderView';
import { PdfReaderView } from '@/components/reader/PdfReaderView';
import { TxtReaderView } from '@/components/reader/TxtReaderView';
import { HtmlReaderView } from '@/components/reader/HtmlReaderView';
import { Fb2ReaderView } from '@/components/reader/Fb2ReaderView';
import { CbzReaderView } from '@/components/reader/CbzReaderView';
import { MobiReaderView } from '@/components/reader/MobiReaderView';
import { DocxReaderView } from '@/components/reader/DocxReaderView';
import { OdtReaderView } from '@/components/reader/OdtReaderView';
import { RtfReaderView } from '@/components/reader/RtfReaderView';
import { DocReaderView } from '@/components/reader/DocReaderView';
import { ChmReaderView } from '@/components/reader/ChmReaderView';
import { DjvuReaderView } from '@/components/reader/DjvuReaderView';
import { CbrReaderView } from '@/components/reader/CbrReaderView';
import { MdReaderView } from '@/components/reader/MdReaderView';
import { ImageReaderView } from '@/components/reader/ImageReaderView';
import { SpreadsheetReaderView } from '@/components/reader/SpreadsheetReaderView';
import { PresentationReaderView } from '@/components/reader/PresentationReaderView';
import { EmailReaderView } from '@/components/reader/EmailReaderView';
import { StructuredTextReaderView } from '@/components/reader/StructuredTextReaderView';
import { IWorkReaderView } from '@/components/reader/IWorkReaderView';
import { VCardCalendarReaderView } from '@/components/reader/VCardCalendarReaderView';
import { XpsReaderView } from '@/components/reader/XpsReaderView';
import { ReaderControls } from '@/components/reader/ReaderControls';
import { AutoScrollBar } from '@/components/reader/AutoScrollBar';
import { BrightnessEdgeOverlay } from '@/components/reader/BrightnessEdgeOverlay';
import { WarmFilterOverlay } from '@/components/reader/WarmFilterOverlay';
import { LiruneToast } from '@/components/LiruneToast';
import { ChapterSheet } from '@/components/reader/ChapterSheet';
import { SearchSheet } from '@/components/reader/SearchSheet';
import { SettingsSheet } from '@/components/reader/SettingsSheet';
import { AnnotationsSheet } from '@/components/reader/AnnotationsSheet';
import { TtsControlsSheet } from '@/components/reader/TtsControlsSheet';
import { DictionaryModal } from '@/components/reader/DictionaryModal';
import { ThumbnailsSheet } from '@/components/reader/ThumbnailsSheet';
import { ReaderTabsSheet } from '@/components/reader/ReaderTabsSheet';
import { ttsService } from '@/services/tts/TtsService';
import { parseSpineTarget, classifyReadingUnitType, extractExplicitChapterNumber } from '@/services/epub/navigation';
import { READER_THEMES, isDarkReaderTheme } from '@/theme/Colors';
import { useThemeContext } from '@/theme/ThemeContext';
import { nativeVolumeKeys } from '@/services/native/NativeVolumeKeyBridge';
import { emitPageNavigation, mapVolumeKeyToDirection } from '@/services/reader/pageNavigationBus';
import { Bookmark, TOCItem, SearchResult, Book, clampReaderBrightness } from '@/models/Book';
import {
  type AutoScrollCommand,
  type AutoScrollStatus,
  type AutoScrollWebViewEvent,
  clampAutoScrollSpeed,
  getMobileAutoScrollCapability,
  toggleAutoScrollStatus,
} from '@/services/reader/autoScroll';
import type { SelectionPayload } from '@/services/reader/selectionBridge';
import { SourceUnavailableError, UnsupportedFormatError } from '@/utils/errors';
import { getBookRepository } from '@/repositories';
import { logger, toUserErrorMessage } from '@/utils/logger';
import { perf } from '@/utils/perf';

const TAG = 'ReaderScreen';
const HIGHLIGHT_COLORS = ['#FFEB3B', '#4ECDC4', '#FF8A80', '#A8E6CF', '#FFD3B6', '#DED2F9'];
const SELF_INSETTED_FORMATS = new Set([
  'epub',
  'kepub',
  'pdf',
  'cbz',
  'cbr',
  'cb7',
  'cbt',
  'jpg',
  'png',
  'webp',
  'tiff',
  'bmp',
  'gif',
  'avif',
  'svg',
  'heic',
  'heif',
  'xml',
  'json',
  'yaml',
  'yml',
  'log',
]);

type ReaderResolutionStatus = 'resolving' | 'loading' | 'ready' | 'failed' | 'unavailable' | 'unsupported';

export default function ReaderScreen() {
  const router = useRouter();
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const { colors } = useThemeContext();
  const insets = useStableInsets();
  const { width: windowWidth } = useWindowDimensions();
  const isExitingRef = useRef(false);

  const { books, bookOverrides, setBookOverride, clearBookOverride } = useLibraryStore();
  const { readerSettings, updateReaderSettings, resetReaderSettings, accessibility } = useSettingsStore();

  const {
    currentBook,
    progressPercent,
    currentCfi,
    currentChapter,
    toc,
    bookmarks,
    highlights,
    notes,
    isControlsVisible,
    isTOCVisible,
    isSearchVisible,
    isSettingsVisible,
    isAnnotationsVisible,
    dailyGoalReachedToday,
    consumeGoalToast,
    searchResults,
    searchQuery,
    isSearching,
    openBook,
    closeBook,
    updateProgress,
    toggleBookmark,
    deleteBookmark,
    deleteHighlight,
    addNote,
    deleteNote,
    setTOC,
    setTOCVisible,
    setSearchVisible,
    setSettingsVisible,
    setAnnotationsVisible,
    toggleControls,
    setSearchResults,
    setSearchQuery,
    setIsSearching,
    addHighlight,
  } = useReaderStore();

  const currentBookId = currentBook?.id;
  const hasBookOverride = Boolean(currentBookId && bookOverrides[currentBookId]);
  const baseReaderSettings = useMemo(() => {
    const override = currentBookId ? bookOverrides[currentBookId] : undefined;
    return override ? { ...readerSettings, ...override } : readerSettings;
  }, [currentBookId, bookOverrides, readerSettings]);
  const effectiveSettings = useMemo(
    () => ({
      ...baseReaderSettings,
      fontSize: Math.round(baseReaderSettings.fontSize * (accessibility.readerFontScaling || 1.0)),
    }),
    [baseReaderSettings, accessibility.readerFontScaling]
  );
  const handleReaderSettingsChange = useCallback((patch: Partial<typeof readerSettings>) => {
    if (currentBookId && hasBookOverride) {
      void setBookOverride(currentBookId, { ...baseReaderSettings, ...patch });
    } else {
      void updateReaderSettings(patch);
    }
  }, [currentBookId, hasBookOverride, setBookOverride, baseReaderSettings, updateReaderSettings]);
  const handleResetReaderSettings = useCallback(() => {
    if (currentBookId && hasBookOverride) void clearBookOverride(currentBookId);
    else void resetReaderSettings();
  }, [currentBookId, hasBookOverride, clearBookOverride, resetReaderSettings]);

  const [resolutionStatus, setResolutionStatus] = useState<ReaderResolutionStatus>('resolving');
  const [epubNavigation, setEpubNavigation] = useState<{ target: string; id: number; bookId: string } | null>(null);
  const navigationSequence = useRef(0);
  // The resolved path is bound to the book it was resolved for. Without this binding a
  // book switch can render the new book's engine with the previous book's file path,
  // because the store's currentBook updates one render before resolution completes.
  const [resolvedSource, setResolvedSource] = useState<{ bookId: string; path: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selection, setSelection] = useState<SelectionPayload>({ text: '', top: 0 });
  const [clearSelectionTick, setClearSelectionTick] = useState(0);
  const [readerContentText, setReaderContentText] = useState('');
  const [readerContentRevision, setReaderContentRevision] = useState(0);
  const ttsAutoAdvancePendingRef = useRef(false);
  const [isTtsVisible, setIsTtsVisible] = useState(false);
  const [isDictionaryVisible, setIsDictionaryVisible] = useState(false);
  const [isThumbnailsVisible, setIsThumbnailsVisible] = useState(false);
  const [isTabsVisible, setIsTabsVisible] = useState(false);
  const [fontCssVersion, setFontCssVersion] = useState(0);
  const [autoScrollStatus, setAutoScrollStatus] = useState<AutoScrollStatus>('inactive');
  const autoScrollStatusRef = useRef<AutoScrollStatus>('inactive');
  const setAutoScrollStatusSynced = useCallback((status: AutoScrollStatus) => {
    autoScrollStatusRef.current = status;
    setAutoScrollStatus(status);
  }, []);
  const [autoScrollReadiness, setAutoScrollReadiness] = useState<{
    bookId: string | null;
    flow: typeof effectiveSettings.flow;
    ready: boolean;
  }>({ bookId: null, flow: effectiveSettings.flow, ready: false });
  const autoScrollReadinessRef = useRef(autoScrollReadiness);
  const updateAutoScrollReadiness = useCallback((ready: boolean) => {
    const next = {
      bookId: currentBook?.id || null,
      flow: effectiveSettings.flow,
      ready,
    };
    const previous = autoScrollReadinessRef.current;
    if (previous.bookId === next.bookId && previous.flow === next.flow && previous.ready === next.ready) return;
    autoScrollReadinessRef.current = next;
    setAutoScrollReadiness(next);
    setAutoScrollRevision((revision) => revision + 1);
  }, [currentBook?.id, effectiveSettings.flow]);
  const autoScrollReady =
    autoScrollReadiness.bookId === currentBook?.id &&
    autoScrollReadiness.flow === effectiveSettings.flow &&
    autoScrollReadiness.ready;
  const [isAutoScrollBarVisible, setIsAutoScrollBarVisible] = useState(false);
  const [autoScrollPauseReason, setAutoScrollPauseReason] = useState('');
  const [autoScrollRevision, setAutoScrollRevision] = useState(0);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState(() =>
    clampAutoScrollSpeed(baseReaderSettings.autoScrollSpeed)
  );
  const defaultAutoScrollSpeedRef = useRef(clampAutoScrollSpeed(baseReaderSettings.autoScrollSpeed));
  defaultAutoScrollSpeedRef.current = clampAutoScrollSpeed(baseReaderSettings.autoScrollSpeed);
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);

  const reducedMotion = Boolean(accessibility.reduceMotion || systemReduceMotion);
  const autoScrollCapability = useMemo(
    () => getMobileAutoScrollCapability(currentBook?.format, effectiveSettings.flow),
    [currentBook?.format, effectiveSettings.flow]
  );
  const autoScrollAvailable = autoScrollCapability.supported && autoScrollReady;
  const autoScrollUnavailableReason = autoScrollCapability.reason
    || 'Waiting for scrollable content.';

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setSystemReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setSystemReduceMotion(Boolean(enabled));
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (autoScrollStatus === 'inactive') {
      setAutoScrollSpeed(clampAutoScrollSpeed(baseReaderSettings.autoScrollSpeed));
    }
  }, [baseReaderSettings.autoScrollSpeed, autoScrollStatus]);

  useEffect(() => {
    setAutoScrollStatusSynced('inactive');
    setIsAutoScrollBarVisible(false);
    setAutoScrollPauseReason('');
    setAutoScrollSpeed(defaultAutoScrollSpeedRef.current);
  }, [currentBook?.id, setAutoScrollStatusSynced]);

  useEffect(() => {
    updateAutoScrollReadiness(false);
  }, [currentBook?.id, effectiveSettings.flow, updateAutoScrollReadiness]);

  useEffect(() => {
    if ((!autoScrollCapability.supported || !autoScrollReady) && autoScrollStatus !== 'inactive') {
      setAutoScrollStatusSynced('inactive');
      setIsAutoScrollBarVisible(false);
      setAutoScrollPauseReason('');
      setAutoScrollRevision((r) => r + 1);
    }
  }, [autoScrollCapability.supported, autoScrollReady, autoScrollStatus, setAutoScrollStatusSynced]);

  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setIsAppActive(nextState === 'active');
      if (nextState === 'active') {
        ttsService.checkSleepTimerExpired(Date.now());
      }
      if (nextState !== 'active' && autoScrollStatusRef.current === 'running') {
        setAutoScrollStatusSynced('paused');
        setAutoScrollPauseReason('Paused in background');
        setAutoScrollRevision((r) => r + 1);
      }
    });
    return () => sub.remove();
  }, [setAutoScrollStatusSynced]);

  useEffect(() => {
    const hasOverlay =
      isTOCVisible ||
      isSearchVisible ||
      isSettingsVisible ||
      isAnnotationsVisible ||
      isTtsVisible ||
      isDictionaryVisible ||
      isThumbnailsVisible ||
      isTabsVisible ||
      selection.text.trim().length > 0;
    if (hasOverlay && autoScrollStatus === 'running') {
      setAutoScrollStatusSynced('paused');
      setAutoScrollPauseReason('Paused while panel is open');
      setAutoScrollRevision((r) => r + 1);
    }
  }, [
    isTOCVisible,
    isSearchVisible,
    isSettingsVisible,
    isAnnotationsVisible,
    isTtsVisible,
    isDictionaryVisible,
    isThumbnailsVisible,
    isTabsVisible,
    selection.text,
    autoScrollStatus,
    setAutoScrollStatusSynced,
  ]);

  const shouldCaptureVolumeKeys = Boolean(
    effectiveSettings.volumeKeyPageTurn &&
      currentBook &&
      isAppActive &&
      !(
        isTOCVisible ||
        isSearchVisible ||
        isSettingsVisible ||
        isAnnotationsVisible ||
        isTtsVisible ||
        isDictionaryVisible ||
        isThumbnailsVisible ||
        isTabsVisible
      )
  );

  useEffect(() => {
    void nativeVolumeKeys.setCaptureVolumeKeys(shouldCaptureVolumeKeys);
    return () => {
      void nativeVolumeKeys.setCaptureVolumeKeys(false);
    };
  }, [shouldCaptureVolumeKeys]);

  useEffect(() => {
    if (!shouldCaptureVolumeKeys || !currentBook?.id) return;
    const bookIdTarget = currentBook.id;
    const reverse = Boolean(effectiveSettings.volumeKeyReverse);
    let lastTurnAt = 0;
    return nativeVolumeKeys.subscribe((ev) => {
      const now = Date.now();
      if (ev.repeatCount > 0 && now - lastTurnAt < 200) return;
      lastTurnAt = now;
      emitPageNavigation({
        bookId: bookIdTarget,
        direction: mapVolumeKeyToDirection(ev.key, reverse),
        source: 'volume',
      });
    });
  }, [shouldCaptureVolumeKeys, currentBook?.id, effectiveSettings.volumeKeyReverse]);

  const handleAutoScrollEvent = useCallback((event: AutoScrollWebViewEvent) => {
    if (event.type === 'autoScrollReady') {
      updateAutoScrollReadiness(event.ready);
      return;
    }
    if (event.status === 'paused') {
      setAutoScrollStatusSynced('paused');
      setAutoScrollPauseReason(event.reason || 'Paused');
    } else if (event.status === 'ended') {
      setAutoScrollStatusSynced('inactive');
      setIsAutoScrollBarVisible(false);
      setAutoScrollPauseReason('');
      Alert.alert('Auto-Scroll', event.reason || 'Reached the end of the document.');
    }
  }, [setAutoScrollStatusSynced, updateAutoScrollReadiness]);

  const handleToggleAutoScrollToolbar = useCallback(() => {
    if (!autoScrollAvailable) {
      Alert.alert(
        'Auto-Scroll Unavailable',
        autoScrollUnavailableReason
      );
      return;
    }
    const nextStatus = toggleAutoScrollStatus(autoScrollStatusRef.current);
    if (nextStatus === 'running') {
      ttsService.stop();
      setAutoScrollPauseReason('');
    } else {
      setAutoScrollPauseReason('Paused');
    }
    setAutoScrollStatusSynced(nextStatus);
    setIsAutoScrollBarVisible(true);
    setAutoScrollRevision((r) => r + 1);
  }, [autoScrollAvailable, autoScrollUnavailableReason, setAutoScrollStatusSynced, setAutoScrollRevision]);

  const handleToggleAutoScrollPlayPause = useCallback(() => {
    if (!autoScrollAvailable) return;
    const nextStatus = toggleAutoScrollStatus(autoScrollStatusRef.current);
    if (nextStatus === 'running') {
      ttsService.stop();
      setAutoScrollPauseReason('');
    } else {
      setAutoScrollPauseReason('Paused');
    }
    setAutoScrollStatusSynced(nextStatus);
    setIsAutoScrollBarVisible(true);
    setAutoScrollRevision((r) => r + 1);
  }, [autoScrollAvailable, setAutoScrollStatusSynced, setAutoScrollRevision]);

  const handleStopAutoScroll = useCallback(() => {
    setAutoScrollStatusSynced('inactive');
    setIsAutoScrollBarVisible(false);
    setAutoScrollPauseReason('');
    if (baseReaderSettings.autoScrollRememberSpeed === false) {
      setAutoScrollSpeed(clampAutoScrollSpeed(baseReaderSettings.autoScrollSpeed));
    }
    setAutoScrollRevision((r) => r + 1);
  }, [
    baseReaderSettings.autoScrollRememberSpeed,
    baseReaderSettings.autoScrollSpeed,
    setAutoScrollStatusSynced,
    setAutoScrollRevision,
  ]);

  const handleAutoScrollSpeedChange = useCallback(
    (nextSpeed: number) => {
      const clamped = clampAutoScrollSpeed(nextSpeed);
      setAutoScrollSpeed(clamped);
      setAutoScrollRevision((r) => r + 1);
      if (baseReaderSettings.autoScrollRememberSpeed !== false) {
        handleReaderSettingsChange({ autoScrollSpeed: clamped });
      }
    },
    [baseReaderSettings.autoScrollRememberSpeed, handleReaderSettingsChange, setAutoScrollRevision]
  );

  const autoScrollCommand: AutoScrollCommand = useMemo(
    () => ({
      status: autoScrollStatus,
      speed: autoScrollSpeed,
      reducedMotion,
      revision: autoScrollRevision,
    }),
    [autoScrollStatus, autoScrollSpeed, reducedMotion, autoScrollRevision]
  );

  useEffect(() => {
    if (!effectiveSettings.fontFamily.startsWith('custom-font:')) return;
    let active = true;
    void fontService.prepareFontForReader(effectiveSettings.fontFamily).then((ready) => {
      if (active && ready) setFontCssVersion((version) => version + 1);
    }).catch((err) => {
      logger.warn(TAG, 'Could not load selected custom font', err);
    });
    return () => { active = false; };
  }, [effectiveSettings.fontFamily, currentBook?.id]);

  const handleSelectionChange = useCallback((next: SelectionPayload) => {
    setSelection((prev) => (prev.text === next.text && prev.locator === next.locator ? prev : next));
  }, []);

  const handleReaderContentTextChange = useCallback((content: string) => {
    setReaderContentText(content);
    setReaderContentRevision((revision) => revision + 1);
  }, []);

  const handleOpenTTS = useCallback(() => {
    if (!currentBook) return;
    if (autoScrollStatusRef.current === 'running') {
      setAutoScrollStatusSynced('paused');
      setAutoScrollPauseReason('Paused for Read Aloud');
      setAutoScrollRevision((r) => r + 1);
    }
    const textToSpeak = selection.text.trim() || readerContentText.trim();

    ttsService.loadText(textToSpeak || `${currentBook.title}. By ${currentBook.author || 'Unknown'}.`);
    setIsTtsVisible(true);
  }, [currentBook, readerContentText, selection.text, setAutoScrollStatusSynced, setAutoScrollRevision]);

  const handleCreateHighlight = useCallback(
    async (color: string) => {
      const text = selection.text.trim();
      if (!text) return;
      const locator = selection.locator || '';
      const chapterMatch = /^spine:(\d+)/.exec(currentCfi || '');
      const stableLocator = locator.startsWith('text:v1:body:') && chapterMatch
        ? locator.replace('text:v1:body:', `text:v1:${chapterMatch[1]}:`)
        : locator || currentCfi || '';
      await addHighlight(text, color, stableLocator, undefined);
      setSelection({ text: '', top: 0 });
    },
    [selection.text, selection.locator, currentCfi, addHighlight]
  );

  // 1. Initialize book from ID if not already loaded in store (do not depend on currentBook so
  // switching books cleanly via openBook + setParams never bounces back to the previous route param).
  useEffect(() => {
    let cancelled = false;
    async function initBook() {
      if (isExitingRef.current || !bookId) return;
      const activeCurrentBook = useReaderStore.getState().currentBook;
      if (!activeCurrentBook || activeCurrentBook.id !== bookId) {
        setResolutionStatus('resolving');
        setResolvedSource(null);
        resolvedBookKeyRef.current = null;
        let bookToOpen = useLibraryStore.getState().books.find((b) => b.id === bookId);
        if (!bookToOpen) {
          try {
            const repo = getBookRepository();
            const found = await repo.getBook(bookId);
            if (found) bookToOpen = found;
          } catch (err) {
            logger.warn(TAG, `Failed to load book ${bookId} from repo`, err);
          }
        }
        if (!cancelled && bookToOpen) {
          void openBook(bookToOpen);
        } else if (!cancelled && !bookToOpen && useLibraryStore.getState().books.length > 0) {
          setResolutionStatus('failed');
          setErrorMessage('Book not found in library.');
        }
      }
    }
    void initBook();
    return () => {
      cancelled = true;
    };
  }, [bookId, openBook]);

  // Safety net: ensure resolving never hangs indefinitely
  useEffect(() => {
    if (resolutionStatus === 'resolving') {
      const timer = setTimeout(() => {
        if (resolutionStatus === 'resolving') {
          logger.warn(TAG, 'Document resolution timed out after 15s');
          setResolutionStatus('failed');
          setErrorMessage('Document took too long to prepare. Please tap Retry or return to Library.');
        }
      }, 15000);
      return () => clearTimeout(timer);
    }
  }, [resolutionStatus]);

  // 2. Canonical Source Resolution
  //
  // The engine is mounted only once resolution is ready, and it must stay
  // mounted: resolving again for a *same* book would unmount the reader and
  // throw away its WebView, its scroll position and its hydration. Only the
  // book's identity decides whether a resolve is needed — a chapter count
  // arriving from the engine must not restart it.
  const resolvedBookKeyRef = useRef<string | null>(null);
  const bookSourceKey = currentBook
    ? `${currentBook.id}|${currentBook.uri}|${currentBook.filePath || ''}`
    : null;

  const resolveCurrentBook = useCallback(async (book: Book) => {
    perf.mark('waterfall-resolve-start');
    perf.measure('waterfall-1-tapToResolveStart', 'waterfall-tap');
    setResolutionStatus('resolving');
    setResolvedSource(null);
    setErrorMessage(null);
    try {
      logger.debug(TAG, `Resolving source for book (${book.id})`);
      const resolved = await SourceResolver.resolve(book);
      if (useReaderStore.getState().currentBook?.id !== book.id) return;
      setResolvedSource({ bookId: book.id, path: resolved.localPath });
      setResolutionStatus('ready');
      perf.mark('waterfall-resolve-end');
      perf.measure('waterfall-2-resolveSource', 'waterfall-resolve-start');
      logger.debug(TAG, `Source ready for book (${book.id})`);
    } catch (err: any) {
      logger.error(TAG, `Source resolution error for book (${book.id})`, err);
      if (err instanceof UnsupportedFormatError || err.name === 'UnsupportedFormatError') {
        setResolutionStatus('unsupported');
        setErrorMessage(toUserErrorMessage(err, 'This document format is not supported.'));
      } else if (err instanceof SourceUnavailableError || err.name === 'SourceUnavailableError') {
        setResolutionStatus('unavailable');
        setErrorMessage(toUserErrorMessage(err, 'Original file is no longer accessible at this location.'));
      } else {
        setResolutionStatus('failed');
        setErrorMessage(toUserErrorMessage(err, 'Could not load document.'));
      }
    }
  }, []);

  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    setRetryCount(0);
  }, [currentBook?.id]);

  const handleUpdateChapterCount = useCallback(
    async (count: number) => {
      const latestBook = useReaderStore.getState().currentBook;
      if (!latestBook || latestBook.chapterCount === count || count <= 0) return;
      const updatedBook: Book = { ...latestBook, chapterCount: count };
      // The live stores are updated before the write is awaited: the reader's own
      // footer already knows this count, and a header that lagged behind it for
      // the length of a database write is exactly the "two different chapter
      // numbers" report this ordering removes.
      useReaderStore.setState({ currentBook: updatedBook, chapterCount: count });
      if (latestBook.isDirectOpen) return;
      try {
        await useLibraryStore.getState().updateBook(updatedBook);
      } catch (err) {
        logger.warn(TAG, 'Failed to persist document chapter/page count', err);
      }
    },
    []
  );

  useEffect(() => {
    if (!currentBook || !bookSourceKey) return;
    if (resolvedBookKeyRef.current === bookSourceKey) return;
    resolvedBookKeyRef.current = bookSourceKey;
    void resolveCurrentBook(currentBook);
  }, [currentBook, bookSourceKey, resolveCurrentBook]);

  // 3. Android Hardware & Gesture Back Button Handling
  const handleExitReader = useCallback(async () => {
    if (isExitingRef.current) return true;
    isExitingRef.current = true;

    try {
      if (isTOCVisible) {
        setTOCVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isSearchVisible) {
        setSearchVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isSettingsVisible) {
        setSettingsVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isAnnotationsVisible) {
        setAnnotationsVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isTtsVisible) {
        setIsTtsVisible(false);
        ttsService.stop();
        isExitingRef.current = false;
        return true;
      }
      if (isDictionaryVisible) {
        setIsDictionaryVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isThumbnailsVisible) {
        setIsThumbnailsVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isTabsVisible) {
        setIsTabsVisible(false);
        isExitingRef.current = false;
        return true;
      }
      if (isAutoScrollBarVisible) {
        setIsAutoScrollBarVisible(false);
        isExitingRef.current = false;
        return true;
      }

      setAutoScrollStatusSynced('inactive');
      ttsService.stop();
      try {
        await closeBook();
      } catch (closeErr) {
        logger.warn(TAG, 'Error during closeBook on exit', closeErr);
      }

      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({ pathname: '/(tabs)' });
      }
      return true;
    } finally {
      setTimeout(() => {
        isExitingRef.current = false;
      }, 300);
    }
  }, [
    isTOCVisible,
    isSearchVisible,
    isSettingsVisible,
    isAnnotationsVisible,
    isTtsVisible,
    isDictionaryVisible,
    isThumbnailsVisible,
    isTabsVisible,
    isAutoScrollBarVisible,
    closeBook,
    router,
    setAutoScrollStatusSynced,
    setTOCVisible,
    setSearchVisible,
    setSettingsVisible,
    setAnnotationsVisible,
  ]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleExitReader();
      return true;
    });
    return () => subscription.remove();
  }, [handleExitReader]);

  // Re-link missing file handler
  const handleRelinkFile = useCallback(async () => {
    if (!currentBook) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: false,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const newAsset = result.assets[0];
        const updatedBook = await SourceResolver.relinkSource(
          currentBook,
          newAsset.uri,
          newAsset.name,
          newAsset.size
        );
        openBook(updatedBook);
        resolveCurrentBook(updatedBook);
      }
    } catch (err) {
      logger.error(TAG, 'Error during re-link picker', err);
    }
  }, [currentBook, openBook, resolveCurrentBook]);

  const palette = READER_THEMES[effectiveSettings.theme] || READER_THEMES.sepia;
  const isThemeDark = isDarkReaderTheme(effectiveSettings.theme);

  // Declared with the other hooks: this screen returns early for every
  // resolution state, so a hook below those returns would run only sometimes.
  const handleBrightnessChange = useCallback(
    (next: number) => {
      void updateReaderSettings({ brightness: next });
    },
    [updateReaderSettings]
  );

  // Jump handlers
  const handleSelectChapter = (item: TOCItem, index: number) => {
    if (item.unavailable) return;
    const totalChapters = currentBook?.chapterCount || toc.length || 1;
    const estimatedPercent = Math.min(100, Math.max(0, Math.round((index / totalChapters) * 100)));
    const targetHref = item.href || ('spine:' + index);
    if (currentBook && (currentBook.format === 'epub' || currentBook.format === 'kepub')) {
      setEpubNavigation({ target: targetHref, id: ++navigationSequence.current, bookId: currentBook.id });
    }
    updateProgress(estimatedPercent, targetHref, item.label);
  };

  const handleSelectBookmark = (bookmark: Bookmark) => {
    updateProgress(progressPercent, bookmark.cfi, bookmark.chapter);
  };

  const handleSelectSearchResult = (result: SearchResult) => {
    setSearchVisible(false);
    updateProgress(progressPercent, result.cfi, result.label);
  };

  const handleSearchResults = useCallback(
    (results: SearchResult[]) => {
      setSearchResults(results);
      setIsSearching(false);
    },
    [setSearchResults, setIsSearching]
  );

  const handleSwitchBook = useCallback(
    async (nextBook: Book) => {
      setIsTabsVisible(false);
      if (!currentBook || nextBook.id === currentBook.id) return;
      try {
        await useReaderStore.getState().flushPendingProgress();
        await openBook(nextBook);
        router.replace({
          pathname: '/reader',
          params: { bookId: nextBook.id },
        });
      } catch (err) {
        logger.error(TAG, 'Failed switching reading tab to book', err);
      }
    },
    [currentBook, openBook, router]
  );

  // Keep the Library record available to the reader controls while its local path resolves.
  const loadingBook = currentBook || (
    resolutionStatus === 'resolving' && bookId ? books.find((book) => book.id === bookId) || null : null
  );
  const resolvedPath =
    resolvedSource && loadingBook && resolvedSource.bookId === loadingBook.id ? resolvedSource.path : null;
  const activeBook: Book | null = useMemo(() => {
    if (!loadingBook) return null;
    return {
      ...loadingBook,
      filePath: resolvedPath || loadingBook.filePath || loadingBook.uri,
    };
  }, [loadingBook, resolvedPath]);
  const isResolvingBook = !activeBook
    ? false
    : resolutionStatus === 'resolving' || resolvedSource?.bookId !== activeBook.id;

  const ttsAdvanceContextRef = useRef({ activeBook, currentCfi, updateProgress });
  ttsAdvanceContextRef.current = { activeBook, currentCfi, updateProgress };

  useEffect(() => {
    ttsService.setAutoAdvanceHandler(() => {
      const { activeBook: book, currentCfi: cfi, updateProgress: saveProgress } = ttsAdvanceContextRef.current;
      if (!book || (book.format !== 'epub' && book.format !== 'kepub')) return false;
      const currentSpine = cfi ? parseSpineTarget(cfi) : null;
      const chapterCount = book.chapterCount || 0;
      const nextChapter = (currentSpine?.spineIndex ?? -1) + 1;
      if (nextChapter < 0 || nextChapter >= chapterCount) return false;

      ttsAutoAdvancePendingRef.current = true;
      const progress = Math.min(100, Math.round(((nextChapter + 1) / chapterCount) * 100));
      void saveProgress(progress, `spine:${nextChapter}`, `Chapter ${nextChapter + 1}`);
      return true;
    });
    ttsService.setSleepExpireHandler(() => {
      void useReaderStore.getState().flushPendingProgress();
    });
    return () => {
      ttsService.setAutoAdvanceHandler(undefined);
      ttsService.setSleepExpireHandler(undefined);
    };
  }, []);

  useEffect(() => {
    if (!ttsAutoAdvancePendingRef.current || !readerContentText.trim()) return;
    ttsAutoAdvancePendingRef.current = false;
    ttsService.loadText(readerContentText);
    void ttsService.play();
  }, [readerContentRevision, readerContentText]);

  // No book record is available yet, so only the centered minimal loading state can be shown.
  if (!activeBook) {
    return (
      <View style={[styles.statusContainer, { backgroundColor: palette.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <ActivityIndicator size="small" color={palette.link || colors.accent} />
        <Text style={[styles.statusSubtitle, { color: palette.muted, marginTop: 12 }]}>Opening book...</Text>
      </View>
    );
  }

  // Status Screen: Source Unavailable (Permissions lost / File moved)
  if (resolutionStatus === 'unavailable') {
    return (
      <View style={[styles.statusContainer, { backgroundColor: palette.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.errorIconOrb}>
          <Ionicons name="folder-open-outline" size={42} color={colors.warning} />
        </View>
        <Text style={[styles.statusTitle, { color: palette.text }]}>{activeBook.title}</Text>
        <Text style={[styles.statusSubtitle, { color: palette.muted }]}>
          Source File Unavailable
        </Text>
        <Text style={[styles.errorDescription, { color: palette.muted }]}>
          The original file could not be accessed. Permissions may have expired or the file was moved from its original folder.
        </Text>

        <View style={styles.recoveryBtnRow}>
          <TouchableOpacity
            style={[styles.primaryRecoveryBtn, { backgroundColor: palette.link || colors.accent }]}
            onPress={handleRelinkFile}
            activeOpacity={0.8}
          >
            <Ionicons name="link-outline" size={18} color={isThemeDark ? colors.background : '#FFFFFF'} style={{ marginRight: 6 }} />
            <Text style={[styles.primaryRecoveryBtnText, { color: isThemeDark ? colors.background : '#FFFFFF' }]}>Re-link File</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryRecoveryBtn, { borderColor: isThemeDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)' }]}
            onPress={handleExitReader}
            activeOpacity={0.7}
          >
            <Ionicons name="library-outline" size={18} color={palette.text} style={{ marginRight: 6 }} />
            <Text style={[styles.secondaryRecoveryBtnText, { color: palette.text }]}>Library</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Status Screen: Format Unsupported
  if (resolutionStatus === 'unsupported') {
    return (
      <View style={[styles.statusContainer, { backgroundColor: palette.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.errorIconOrb, { backgroundColor: 'rgba(255, 171, 0, 0.12)' }]}>
          <Ionicons name="document-text-outline" size={42} color={colors.warning} />
        </View>
        <Text style={[styles.statusTitle, { color: palette.text }]}>{activeBook.title}</Text>
        <Text style={[styles.statusSubtitle, { color: palette.muted }]}>
          Document Format Unsupported
        </Text>
        <Text style={[styles.errorDescription, { color: palette.muted }]}>
          {errorMessage || 'This file format is not supported by Lirune Reader.'}
        </Text>

        <View style={styles.recoveryBtnRow}>
          <TouchableOpacity
            style={[styles.primaryRecoveryBtn, { backgroundColor: palette.link || colors.accent }]}
            onPress={handleExitReader}
            activeOpacity={0.8}
          >
            <Ionicons name="library-outline" size={18} color={isThemeDark ? colors.background : '#FFFFFF'} style={{ marginRight: 6 }} />
            <Text style={[styles.primaryRecoveryBtnText, { color: isThemeDark ? colors.background : '#FFFFFF' }]}>Back to Library</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Status Screen: General Failure
  if (resolutionStatus === 'failed') {
    const canRetry = retryCount < 3;
    return (
      <View style={[styles.statusContainer, { backgroundColor: palette.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.errorIconOrb, { backgroundColor: 'rgba(255, 107, 107, 0.12)' }]}>
          <Ionicons name="alert-circle-outline" size={42} color={colors.error} />
        </View>
        <Text style={[styles.statusTitle, { color: palette.text }]}>{activeBook.title}</Text>
        <Text style={[styles.statusSubtitle, { color: palette.muted }]}>
          Unable to Open Document
        </Text>
        {errorMessage ? (
          <Text style={[styles.errorDescription, { color: palette.muted }]} numberOfLines={3}>
            {errorMessage}
          </Text>
        ) : null}

        <View style={styles.recoveryBtnRow}>
          {canRetry ? (
            <TouchableOpacity
              style={[styles.primaryRecoveryBtn, { backgroundColor: palette.link || colors.accent }]}
              onPress={() => {
                setRetryCount((prev) => prev + 1);
                resolveCurrentBook(activeBook);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={18} color={isThemeDark ? colors.background : '#FFFFFF'} style={{ marginRight: 6 }} />
              <Text style={[styles.primaryRecoveryBtnText, { color: isThemeDark ? colors.background : '#FFFFFF' }]}>
                Retry ({3 - retryCount} left)
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.errorDescription, { marginBottom: 12 }]}>
              Maximum retry attempts reached.
            </Text>
          )}

          <TouchableOpacity
            style={[styles.secondaryRecoveryBtn, { borderColor: isThemeDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)' }]}
            onPress={handleExitReader}
            activeOpacity={0.7}
          >
            <Ionicons name="library-outline" size={18} color={palette.text} style={{ marginRight: 6 }} />
            <Text style={[styles.secondaryRecoveryBtnText, { color: palette.text }]}>Library</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!activeBook) return null;

  /**
   * The one chapter position every surface reads from.
   *
   * Header, footer and TOC respect logical reading units.
   * Front matter (Cover, Synopsis, Intro) does not falsely report as "Chapter 6 of 1923".
   */
  const spineTarget = currentCfi ? parseSpineTarget(currentCfi) : null;
  const isFrontOrBackMatter =
    spineTarget !== null &&
    (classifyReadingUnitType(currentChapter) !== 'chapter' ||
      /^(?:cover|title|copyright|synopsis|info|intro|preface|foreword|contents|toc)/i.test(
        (currentChapter || '').trim()
      ));

  const explicitNumber = currentChapter ? extractExplicitChapterNumber(currentChapter) : null;
  const rawChapterNumber = spineTarget ? spineTarget.spineIndex + 1 : 0;
  const chapterNumber = isFrontOrBackMatter ? 0 : (explicitNumber ?? rawChapterNumber);
  const chapterCount = Math.max(activeBook.chapterCount || 0, spineTarget ? spineTarget.spineIndex + 1 : 0);
  const hasChapterNumber = !isFrontOrBackMatter && chapterNumber > 0 && chapterCount > 0;

  const isBookmarked = bookmarks.some((b) => b.cfi === currentCfi);
  const brightness = clampReaderBrightness(effectiveSettings.brightness);
  const isSheetOpen =
    isTOCVisible || isSearchVisible || isSettingsVisible || isAnnotationsVisible || isTabsVisible;

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <ReaderErrorBoundary
        key={`${activeBook.id}-${fontCssVersion}`}
        themeBg={palette.bg}
        textColor={palette.text}
        accentColor={palette.link}
        onRetry={() => resolveCurrentBook(activeBook)}
        onExit={handleExitReader}
      >
        {!isResolvingBook && (
          <View
            style={{
              flex: 1,
              paddingTop: SELF_INSETTED_FORMATS.has(activeBook.format) ? 0 : insets.top,
            }}
          >
        {/* Format-Specific Engine View */}
        {(activeBook.format === 'epub' || activeBook.format === 'kepub') && (
          <EpubReaderView
            key={activeBook.id}
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onChapterCountLoaded={handleUpdateChapterCount}
            onTOCLoaded={setTOC}
            targetCfi={currentCfi}
            navigationRequest={epubNavigation?.bookId === activeBook.id ? epubNavigation : null}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            clearSelectionTick={clearSelectionTick}
            highlights={highlights.filter((highlight) => highlight.bookId === activeBook.id)}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {activeBook.format === 'pdf' && (
          <PdfReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onTotalPagesLoaded={handleUpdateChapterCount}
            onTOCLoaded={setTOC}
            targetCfi={currentCfi}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            highlights={highlights.filter((highlight) => highlight.bookId === activeBook.id)}
            searchQuery={searchQuery}
          />
        )}

        {activeBook.format === 'txt' && (
          <TxtReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
            onAutoScrollReady={updateAutoScrollReadiness}
          />
        )}

        {activeBook.format === 'html' && (
          <HtmlReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onTOCLoaded={setTOC}
            targetCfi={currentCfi}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {(activeBook.format === 'fb2' || activeBook.format === 'fbz') && (
          <Fb2ReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onTOCLoaded={setTOC}
            targetCfi={currentCfi}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {(activeBook.format === 'cbz' || activeBook.format === 'cbt') && (
          <CbzReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi}
          />
        )}

        {(activeBook.format === 'mobi' || activeBook.format === 'azw' || activeBook.format === 'azw3') && (
          <MobiReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onTOCLoaded={setTOC}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {activeBook.format === 'docx' && (
          <DocxReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onChapterCountLoaded={handleUpdateChapterCount}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {activeBook.format === 'odt' && (
          <OdtReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {activeBook.format === 'rtf' && (
          <RtfReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['doc', 'ppt', 'pps', 'wps'].includes(activeBook.format) && (
          <DocReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {activeBook.format === 'chm' && (
          <ChmReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {activeBook.format === 'djvu' && (
          <DjvuReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi || undefined}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
          />
        )}

        
        {activeBook.format === 'md' && (
          <MdReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onChapterCountLoaded={handleUpdateChapterCount}
            onTOCLoaded={setTOC}
            targetCfi={currentCfi}
            onSearchResults={handleSearchResults}
            onSelectionChange={handleSelectionChange}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}
        {['cbr', 'cb7', 'zip', 'rar'].includes(activeBook.format) && (
          <CbrReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            targetCfi={currentCfi || undefined}
          />
        )}

        {['jpg', 'png', 'webp', 'tiff', 'bmp', 'gif', 'avif', 'svg', 'heic', 'heif'].includes(activeBook.format) && (
          <ImageReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
          />
        )}

        {['csv', 'tsv', 'xlsx', 'xls', 'xlsm', 'xlsb', 'xltx', 'xltm', 'ods'].includes(activeBook.format) && (
          <SpreadsheetReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            targetCfi={currentCfi}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'odp'].includes(activeBook.format) && (
          <PresentationReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['eml', 'msg', 'mbox', 'mht', 'mhtml'].includes(activeBook.format) && (
          <EmailReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['xml', 'json', 'yaml', 'yml', 'log'].includes(activeBook.format) && (
          <StructuredTextReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['pages', 'numbers', 'key'].includes(activeBook.format) && (
          <IWorkReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['vcf', 'ics'].includes(activeBook.format) && (
          <VCardCalendarReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}

        {['xps', 'oxps'].includes(activeBook.format) && (
          <XpsReaderView
            book={activeBook}
            settings={effectiveSettings}
            onToggleControls={toggleControls}
            onProgressChange={updateProgress}
            onSearchResults={handleSearchResults}
            onContentTextChange={handleReaderContentTextChange}
            searchQuery={searchQuery}
            autoScroll={autoScrollCommand}
            onAutoScrollEvent={handleAutoScrollEvent}
          />
        )}
          </View>
        )}
      </ReaderErrorBoundary>

      {isResolvingBook && (
        <View style={[styles.statusContainer, { backgroundColor: palette.bg }]}>
          <ActivityIndicator size="small" color={palette.link || colors.accent} />
          <Text style={[styles.statusSubtitle, { color: palette.muted, marginTop: 12 }]}>Opening book...</Text>
        </View>
      )}

      {/* Highlight action bar, shown while text is selected */}
      {selection.text.trim().length > 0 && (
        <View
          style={[
            styles.highlightBar,
            {
              backgroundColor: palette.surface ?? colors.surface,
              borderColor: palette.muted ? `${palette.muted}33` : colors.borderSubtle,
              bottom: isControlsVisible ? insets.bottom + 68 : Math.max(insets.bottom, 16) + 16,
              left: Math.max(12, insets.left),
              right: Math.max(12, insets.right),
              maxWidth: 520,
              alignSelf: windowWidth > 544 ? 'center' : undefined,
            },
          ]}
        >
          <View style={styles.highlightSwatchesRow}>
            {HIGHLIGHT_COLORS.map((color) => (
              <TouchableOpacity
                key={color}
                accessibilityRole="button"
                accessibilityLabel={`Highlight in ${color}`}
                style={[styles.highlightSwatch, { backgroundColor: color }]}
                hitSlop={{ top: 7, bottom: 7, left: 7, right: 7 }}
                onPress={() => handleCreateHighlight(color)}
              />
            ))}
          </View>
          <View style={styles.highlightActionsRow}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Look up word definition"
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => setIsDictionaryVisible(true)}
              style={[
                styles.defineActionBtn,
                { backgroundColor: isDarkReaderTheme(effectiveSettings.theme) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)' },
              ]}
              activeOpacity={0.7}
            >
              <Ionicons name="book-outline" size={15} color={palette.text} style={{ marginRight: 4 }} />
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: '600' }}>Define</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Dismiss selection"
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={() => {
                setSelection({ text: '', top: 0 });
                setClearSelectionTick((n) => n + 1);
              }}
              style={[
                styles.highlightCancel,
                { borderColor: palette.muted ? `${palette.muted}40` : colors.borderSubtle },
              ]}
              activeOpacity={0.7}
            >
              <Text style={{ color: palette.text ?? colors.text, fontSize: 13, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Edge brightness gesture + screen wake lock. Rendered before the
          navigation bars so those stay on top and fully tappable. */}
      <BrightnessEdgeOverlay
        isReading={!isSheetOpen && !isResolvingBook}
        brightness={brightness}
        onBrightnessChange={handleBrightnessChange}
        keepAwake={effectiveSettings.keepScreenAwake !== false}
        accentColor={palette.link || colors.accent}
        textColor={palette.text}
      />

      <WarmFilterOverlay settings={effectiveSettings} />

      {/* Floating Auto-Scroll Controller */}
      <AutoScrollBar
        visible={isAutoScrollBarVisible && autoScrollAvailable && !isSheetOpen}
        status={autoScrollStatus}
        speed={autoScrollSpeed}
        reducedMotion={reducedMotion}
        pauseReason={autoScrollPauseReason}
        themeName={effectiveSettings.theme}
        controlsVisible={isControlsVisible}
        largeTouchTargets={accessibility.largeTouchTargets}
        onTogglePlayPause={handleToggleAutoScrollPlayPause}
        onStop={handleStopAutoScroll}
        onChangeSpeed={handleAutoScrollSpeedChange}
        onDismiss={() => setIsAutoScrollBarVisible(false)}
      />

      {/* Overlay Navigation Controls */}
      {(isControlsVisible || isResolvingBook) && (
        <ReaderControls
          book={activeBook}
          themeName={effectiveSettings.theme}
          progressPercent={progressPercent}
          currentChapter={currentChapter}
          chapterNumber={hasChapterNumber ? chapterNumber : 0}
          chapterCount={chapterCount}
          isBookmarked={isBookmarked}
          onBack={handleExitReader}
          onToggleBookmark={toggleBookmark}
          onOpenTOC={() => setTOCVisible(true)}
          onOpenSearch={() => setSearchVisible(true)}
          onOpenSettings={() => setSettingsVisible(true)}
          onOpenAnnotations={() => setAnnotationsVisible(true)}
          onOpenTabs={() => setIsTabsVisible(true)}
          onToggleAutoScroll={handleToggleAutoScrollToolbar}
          autoScrollStatus={autoScrollAvailable ? autoScrollStatus : 'disabled'}
          autoScrollReason={autoScrollUnavailableReason}
          onOpenTTS={
            ['epub', 'kepub', 'txt', 'md', 'html', 'fb2', 'fbz', 'mobi', 'azw', 'azw3', 'docx', 'odt', 'rtf', 'doc', 'ppt', 'pps', 'wps', 'chm', 'djvu', 'csv', 'tsv', 'xlsx', 'xls', 'xlsb', 'xlsm', 'xltx', 'xltm', 'ods', 'pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm', 'odp', 'xml', 'json', 'yaml', 'yml', 'log', 'eml', 'msg', 'mbox', 'mht', 'mhtml', 'vcf', 'ics', 'pages', 'numbers', 'key', 'xps', 'oxps'].includes(activeBook.format)
              ? handleOpenTTS
              : undefined
          }
          onOpenThumbnails={
            ['pdf', 'djvu', 'cbz', 'cbr', 'cbt', 'jpg', 'png', 'webp', 'bmp', 'gif'].includes(activeBook.format)
              ? () => setIsThumbnailsVisible(true)
              : undefined
          }
        />
      )}

      {/* Chapter Sheet (TOC) */}
      <ChapterSheet
        visible={isTOCVisible}
        onClose={() => setTOCVisible(false)}
        toc={toc}
        currentCfi={currentCfi}
        currentChapter={currentChapter}
        onSelectChapter={handleSelectChapter}
        themeName={effectiveSettings.theme}
      />

      {/* In-Book Search Sheet */}
      <SearchSheet
        visible={isSearchVisible}
        onClose={() => {
          setSearchVisible(false);
          setSearchQuery('');
          setIsSearching(false);
        }}
        results={searchResults}
        isSearching={isSearching}
        onSearch={(q) => {
          setSearchQuery(q);
          setIsSearching(q.trim().length > 0);
        }}
        onSelectResult={handleSelectSearchResult}
        themeName={effectiveSettings.theme}
      />

      {/* Reader Display Settings Sheet */}
      <SettingsSheet
        visible={isSettingsVisible}
        onClose={() => setSettingsVisible(false)}
        settings={baseReaderSettings}
        onUpdateSettings={handleReaderSettingsChange}
        onResetSettings={handleResetReaderSettings}
        bookOverrideEnabled={hasBookOverride}
        format={activeBook.format}
        onToggleBookOverride={() => {
          if (!currentBook) return;
          if (hasBookOverride) void clearBookOverride(currentBook.id);
          else void setBookOverride(currentBook.id, baseReaderSettings);
        }}
      />

      {/* Bookmarks, Highlights & Notes Sheet */}
      <AnnotationsSheet
        visible={isAnnotationsVisible}
        onClose={() => setAnnotationsVisible(false)}
        bookmarks={bookmarks}
        highlights={highlights}
        notes={notes}
        format={activeBook.format}
        onSelectBookmark={handleSelectBookmark}
        onDeleteBookmark={deleteBookmark}
        onDeleteHighlight={deleteHighlight}
        onAddNote={(text) => addNote(text, currentCfi || '', currentChapter)}
        onDeleteNote={deleteNote}
        themeName={effectiveSettings.theme}
      />

      {/* Offline TTS Controls Sheet */}
      <TtsControlsSheet
        visible={isTtsVisible}
        themeName={effectiveSettings.theme}
        bookTitle={activeBook.title}
        onClose={() => setIsTtsVisible(false)}
      />

      {/* Offline Dictionary Lookup Modal */}
      <DictionaryModal
        visible={isDictionaryVisible}
        word={selection.text}
        contextText={selection.text}
        bookId={activeBook.id}
        bookTitle={activeBook.title}
        themeName={effectiveSettings.theme}
        onClose={() => setIsDictionaryVisible(false)}
      />

      {/* Page Thumbnails Sheet (PDF, DJVU, CBZ, CBR) */}
      <ThumbnailsSheet
        visible={isThumbnailsVisible}
        totalPages={activeBook.chapterCount || 1}
        currentPage={Math.max(1, Math.round((progressPercent / 100) * (activeBook.chapterCount || 1)))}
        themeName={effectiveSettings.theme}
        bookTitle={activeBook.title}
        onSelectPage={(pageNum) => {
          const percent = Math.round(((pageNum - 1) / Math.max(1, activeBook.chapterCount || 1)) * 100);
          updateProgress(percent, `page:${pageNum}`);
        }}
        onClose={() => setIsThumbnailsVisible(false)}
      />

      {/* Reading Tabs Sheet (Fast switching between books) */}
      <ReaderTabsSheet
        visible={isTabsVisible}
        onClose={() => setIsTabsVisible(false)}
        currentBook={activeBook}
        onSelectBook={handleSwitchBook}
        onExitToLibrary={handleExitReader}
        themeName={effectiveSettings.theme}
      />

      <LiruneToast
        visible={dailyGoalReachedToday}
        message="Daily reading goal reached"
        variant="success"
        icon="trophy-outline"
        onDismiss={consumeGoalToast}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  statusContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  statusTitle: {
    marginTop: 20,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  statusSubtitle: {
    marginTop: 6,
    fontSize: 14,
    textAlign: 'center',
  },
  errorIconOrb: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 167, 38, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  errorDescription: {
    marginTop: 12,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 320,
  },
  recoveryBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 28,
    width: '100%',
    maxWidth: 320,
  },
  primaryRecoveryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryRecoveryBtnText: {
    fontWeight: '600',
    fontSize: 15,
  },
  secondaryRecoveryBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryRecoveryBtnText: {
    fontWeight: '600',
    fontSize: 15,
  },
  highlightBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'column',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  highlightSwatchesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  highlightActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  highlightSwatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  defineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
  },
  highlightCancel: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
  },
});
