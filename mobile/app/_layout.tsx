/**
 * Lirune Reader Mobile — Root App Navigation Layout
 * Handles app state initialization and Android incoming file intents (open with / share).
 */

import React, { useEffect, useRef, useState } from 'react';
import { Stack, usePathname, useRouter } from 'expo-router';
import { AppState, Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';

import { ThemeProvider, useThemeContext } from '@/theme/ThemeContext';
import { READER_THEMES } from '@/theme/Colors';
import { useSettingsStore } from '@/state/settingsStore';
import { useLibraryStore } from '@/state/libraryStore';
import { useReaderStore } from '@/state/readerStore';
import { fileStorage, toFileUri } from '@/services/storage/FileStorage';
import { nativeStorage } from '@/services/storage/NativeStorageBridge';
import { ImportService } from '@/services/import/ImportService';
import { DictionaryService } from '@/services/dictionary/DictionaryService';
import { getDatabase } from '@/services/database/Database';
import { useImportQueueStore } from '@/state/importQueueStore';
import { BlockedFileModal, BlockedFileInfo } from '@/components/modals/BlockedFileModal';
import {
  beginExternalIntent,
  canHideSplashScreen,
  endExternalIntent,
} from '@/utils/initGating';
import { logger, toUserErrorMessage } from '@/utils/logger';
import { scheduleAfterPaint } from '@/utils/perf';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

// Prevent splash screen from auto-hiding until critical launch state is loaded
void SplashScreen.preventAutoHideAsync().catch(() => {});

const TAG = 'RootLayout';

function AppInitializer({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);
  const { loadSettings, isLoaded: settingsLoaded } = useSettingsStore();
  const { loadLibrary, hasLoaded: libraryLoaded } = useLibraryStore();

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const webDoc = (globalThis as {
      document?: {
        getElementById?: (id: string) => unknown;
        createElement?: (tag: string) => { id: string; textContent: string };
        head?: { appendChild?: (node: unknown) => void };
      };
    }).document;
    if (!webDoc?.getElementById || !webDoc.createElement || !webDoc.head?.appendChild) return;
    if (webDoc.getElementById('lirune-web-focus-reset')) return;
    const style = webDoc.createElement('style');
    style.id = 'lirune-web-focus-reset';
    style.textContent = [
      '* { -webkit-tap-highlight-color: transparent; }',
      'input:focus, input:focus-visible, textarea:focus, textarea:focus-visible, select:focus, select:focus-visible { outline: none; }',
      ':focus:not(:focus-visible) { outline: none; }',
    ].join('\n');
    webDoc.head.appendChild(style);
  }, []);

  useEffect(() => {
    void loadSettings();
    void loadLibrary();
    void DictionaryService.hydrateUserDictionaries();
  }, [loadSettings, loadLibrary]);

  const isReady = canHideSplashScreen({ settingsLoaded, libraryLoaded });

  // Hide splash screen once settings & library are loaded, and run secondary housekeeping off the critical path
  useEffect(() => {
    if (!isReady) return;

    void SplashScreen.hideAsync().catch(() => {});

    const cancelHousekeeping = scheduleAfterPaint(() => {
      // Housekeeping off critical path: clean partial imports & validate SAF grants
      void fileStorage.cleanupPartialImports();

      void (async () => {
        try {
          const db = await getDatabase();
          if (db) {
            const rows = await db.getAllAsync<{ id: number; tree_uri: string }>('SELECT id, tree_uri FROM sources');
            if (rows.length > 0) {
              const uris = rows.map((r) => r.tree_uri).filter(Boolean);
              const res = await nativeStorage.validatePersistedGrants(uris);
              const revokedSet = new Set(res.revokedUris);
              for (const r of rows) {
                const isValid = revokedSet.has(r.tree_uri) ? 0 : 1;
                await db.runAsync('UPDATE sources SET grant_valid = ? WHERE id = ?', [isValid, r.id]);
              }
            }
          }
          await useImportQueueStore.getState().recoverJournalOnLaunch();
        } catch (err) {
          logger.warn(TAG, 'Launch grant validation or journal recovery failed', err);
        }
      })();
    });

    return cancelHousekeeping;
  }, [isReady]);

  /**
   * Reading progress must reach the database before the app can be killed.
   *
   * Android gives a backgrounded process no warning, so a position that was still
   * queued when the user swiped the app away was a page the reader lost.
   */
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const store = useReaderStore.getState();
      if (state === 'active') {
        void (async () => {
          try {
            await store.setReadingSessionActive(true);
          } catch (err) {
            logger.warn(TAG, 'Failed to mark reading session active', err);
          }
        })();
        return;
      }

      // Start flushing reading progress immediately without awaiting anything first.
      void (async () => {
        try {
          await store.flushPendingProgress();
        } catch (err) {
          logger.warn(TAG, 'Failed to flush pending progress on background transition', err);
        }
        try {
          await store.setReadingSessionActive(false);
        } catch (err) {
          logger.warn(TAG, 'Failed to mark reading session inactive', err);
        }
      })();
    });
    return () => subscription.remove();
  }, []);

  const lastHandledRef = useRef<{ url: string; time: number } | null>(null);
  const incomingQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingIntentUrlRef = useRef<string | null>(null);
  const isReadyRef = useRef(isReady);
  isReadyRef.current = isReady;
  const handleIncomingUriRef = useRef<((url: string | null) => Promise<void>) | null>(null);
  const [blockedInfo, setBlockedInfo] = useState<BlockedFileInfo | null>(null);

  useEffect(() => {
    async function processIncomingUri(url: string | null) {
      if (!url) return;
      if (!isReadyRef.current) {
        pendingIntentUrlRef.current = url;
        return;
      }
      const now = Date.now();
      if (lastHandledRef.current?.url === url && now - lastHandledRef.current.time < 800) {
        return;
      }
      // Check if it is a content:// or file:// URI for an ebook or document
      if (url.startsWith('content://') || url.startsWith('file://')) {
        lastHandledRef.current = { url, time: now };
        beginExternalIntent();
        let fileName = 'book';
        let targetUri = url;
        try {
          const cleanUrl = url.split('?')[0].split('#')[0];

          // Prefer the display name from ContentResolver for content:// URIs
          // so that opaque document IDs like "msf:1000000034" never become the
          // filename. Fallback to path parsing for file:// and when native is unavailable.
          if (cleanUrl.startsWith('content://')) {
            const resolved = await nativeStorage.getFileName(cleanUrl);
            if (resolved && resolved.includes('.')) {
              fileName = resolved;
            } else {
              const decoded = decodeURIComponent(cleanUrl);
              const parts = decoded.split('/');
              fileName = parts[parts.length - 1] || resolved || 'book';
            }
          } else {
            const decoded = decodeURIComponent(cleanUrl);
            const parts = decoded.split('/');
            fileName = parts[parts.length - 1] || 'book';
          }
          logger.debug(TAG, 'Received external file intent');

          targetUri = toFileUri(targetUri);

          // Pre-sniff content to detect blocked app packages (.apk, .jar, .aab) or containers (.zip)
          const sniff = await nativeStorage.sniff(targetUri, fileName);
          logger.info(
            TAG,
            `Sniffed incoming intent: format=${sniff.format}, kind=${sniff.kind}, reason=${sniff.reason}`
          );

          if (sniff.kind === 'blocked') {
            void nativeStorage.clearCurrentIntent();
            setBlockedInfo({
              fileName,
              reason: sniff.reason || 'It looks like an Android app package (.apk)',
              uri: targetUri,
            });
            return;
          }

          if (sniff.format === 'unknown' && sniff.kind !== 'container') {
            void nativeStorage.clearCurrentIntent();
            setBlockedInfo({
              fileName,
              reason: sniff.reason || 'This file format is not supported by Lirune.',
              uri: targetUri,
            });
            return;
          }

          // If the filename has no extension, append the detected format extension
          if (!fileName.includes('.') && sniff.format && sniff.format !== 'unknown') {
            fileName = `${fileName}.${sniff.format}`;
          }

          if (
            sniff.kind === 'container' &&
            (['zip', '7z'].includes(sniff.format || '') || /\.(zip|7z)$/i.test(fileName))
          ) {
            void nativeStorage.clearCurrentIntent();
            router.push({
              pathname: '/folders',
              params: { archiveUri: targetUri, archiveName: fileName },
            });
            return;
          }

          const res = await ImportService.importFile(targetUri, fileName);
          // Immediately clear the native intent data on MainActivity so cold relaunches
          // and multitasking do not repeatedly open this same book.
          void nativeStorage.clearCurrentIntent();

          if (res.success && res.book) {
            await loadLibrary();
            await useReaderStore.getState().openBook(res.book);
            const params = { bookId: res.book.id, t: String(Date.now()) };
            if (pathnameRef.current === '/reader') {
              router.setParams(params);
            } else {
              router.push({ pathname: '/reader', params });
            }
          } else if (res.success && res.archive) {
            await loadLibrary();
            router.replace({
              pathname: '/(tabs)',
              params: { openArchiveId: res.archive.id },
            });
          } else if (!res.success && !res.cancelled) {
            setBlockedInfo({
              fileName,
              reason: toUserErrorMessage(res.error, 'This file could not be opened by Lirune.'),
              uri: targetUri,
            });
          }
        } catch (err) {
          logger.error(TAG, 'Failed processing incoming external file intent', err);
          void nativeStorage.clearCurrentIntent();
          setBlockedInfo({
            fileName,
            reason: toUserErrorMessage(err, 'Unable to open the incoming file.'),
            uri: targetUri,
          });
        } finally {
          endExternalIntent();
        }
      }
    }

    async function handleIncomingUri(url: string | null) {
      incomingQueueRef.current = incomingQueueRef.current
        .then(() => processIncomingUri(url))
        .catch((err) => {
          logger.error(TAG, 'Queued incoming file intent failed', err);
        });
      return incomingQueueRef.current;
    }

    handleIncomingUriRef.current = handleIncomingUri;

    // Cold launch check (queued until settings & library stores finish hydrating)
    Linking.getInitialURL().then((url) => {
      if (url && (url.startsWith('content://') || url.startsWith('file://'))) {
        if (!isReadyRef.current) {
          pendingIntentUrlRef.current = url;
          beginExternalIntent();
          return;
        }
        void handleIncomingUri(url);
      }
    });

    // Warm launch / foreground event listener
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (url) void handleIncomingUri(url);
    });

    return () => {
      handleIncomingUriRef.current = null;
      subscription.remove();
    };
  }, [loadLibrary, router]);

  useEffect(() => {
    if (!isReady || !pendingIntentUrlRef.current) return;
    const queued = pendingIntentUrlRef.current;
    pendingIntentUrlRef.current = null;
    void (async () => {
      try {
        await handleIncomingUriRef.current?.(queued);
      } finally {
        endExternalIntent();
      }
    })();
  }, [isReady]);

  return (
    <>
      {children}
      <BlockedFileModal
        info={blockedInfo}
        onDismiss={() => setBlockedInfo(null)}
      />
    </>
  );
}

function ThemedStack() {
  const { colors } = useThemeContext();
  const readerTheme = useSettingsStore((s) => s.readerSettings.theme);
  const readerPalette = READER_THEMES[readerTheme] || READER_THEMES.neutral;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="collection/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="legal-notices" options={{ headerShown: false }} />
      <Stack.Screen
        name="reader"
        options={{
          headerShown: false,
          presentation: 'fullScreenModal',
          animation: 'fade',
          contentStyle: { backgroundColor: readerPalette.bg },
        }}
      />
    </Stack>
  );
}

function ThemedRoot({ children }: { children: React.ReactNode }) {
  const { colors } = useThemeContext();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      {children}
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ThemedRoot>
        <AppInitializer>
          <ThemedStack />
        </AppInitializer>
      </ThemedRoot>
    </ThemeProvider>
  );
}
